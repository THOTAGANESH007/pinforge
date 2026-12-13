/* STM32F103 (Blue Pill, medium density): Cortex-M3 core + memory map + RCC + the F1 peripheral set.
   Memory: 64 KB flash at 0x08000000 (aliased at 0), 20 KB SRAM at 0x20000000. */
function CM3(host){
 const T=new CortexM(host,{flashBase:0x08000000,flashSize:0x10000,flashAlias:0,ramBase:0x20000000,ramSize:0x5000,cpuid:0x411FC231});
 T.gate=[0x4,0x8,0x10];                    // RCC_APB2ENR bits for GPIOA..C
 T.rcc={cr:0x83,cfgr:0,apb2:0,apb1:0,ahb:0x14};
 T.pclk1Div=()=>{const p=(T.rcc.cfgr>>8)&7;return p<4?1:[2,4,8,16][p-4]};
 T.sysclk=function(){const c=T.rcc.cfgr,sw=c&3;let f=8e6;if(sw==2){const mul=Math.min(16,((c>>18)&15)+2);f=((c>>16)&1)?(((c>>17)&1)?4e6:8e6)*mul:4e6*mul}const h=(c>>4)&15;return f/(h<8?1:[2,4,8,16,64,128,256,512][h-8])};
 T.pclk1=()=>T.sysclk()/T.pclk1Div();
 // the chip's notes on mistakes the real STM32 punishes (shown in the Serial Monitor); each once per run. note = true: a hint, shown only to lab checks
 const dg={};T.diag=(key,msg,note)=>{if(dg[key])return;dg[key]=1;if(T.host.diag)T.host.diag(msg,!!note)};
 // ---- RCC (clock tree, peripheral clock gates, APB1 reset)
 T.attach({name:'rcc',regions:[[0x40021000,0x40021400]],
  rd(a){const o=a-0x40021000;return o==0?T.rcc.cr|((T.rcc.cr&1)<<1)|(((T.rcc.cr>>16)&1)<<17)|(((T.rcc.cr>>24)&1)<<25):o==4?(T.rcc.cfgr&~0xC)|((T.rcc.cfgr&3)<<2):o==0x14?T.rcc.ahb:o==0x18?T.rcc.apb2:o==0x1C?T.rcc.apb1:o==0x24?0x0C000000:0},
  wr(a,n,v){const o=a-0x40021000,c=T.rcc;if(o==0)c.cr=v;else if(o==4)c.cfgr=v;else if(o==0x14)c.ahb=v;else if(o==0x10){for(let q=0;q<2;q++)if((v>>(21+q))&1)T.i2c[q].init()}else if(o==0x18){c.apb2=v;for(let p=0;p<3;p++)T.gpioSync(p)}else if(o==0x1C)c.apb1=v},
  reset(){T.rcc={cr:0x83,cfgr:0,apb2:0,apb1:0,ahb:0x14};for(const k in dg)delete dg[k]}});
 T.attach(GpioF1(T,{base:0x40010800,ports:3,enabled:p=>(T.rcc.apb2&T.gate[p])!=0}));
 T.attach(ExtiF1(T,{afio:0x40010000,exti:0x40010400,ports:3,irqOf:l=>l<5?6+l:l<10?23:40}));
 // USART1 on APB2 (RCC_APB2ENR bit 14, the model runs APB2 at SYSCLK), USART2 / USART3 on APB1 (RCC_APB1ENR bits 17 / 18). TX pins: USART1 PA9
 // (PB6 with AFIO_MAPR bit 2), USART2 PA2 (PD5 with remap: not on the Blue Pill), USART3 PB10 (PC10 / PD8 with remap): each must be an
 // alternate-function output (MODE not 00, CNF 1x) on a port whose clock is on.
 const usTx=k=>{const m=T.afio?T.afio.mapr:0;return k==0?((m>>2)&1?[1,6]:[0,9]):k==1?((m>>3)&1?[3,5]:[0,2]):[[1,10],[2,10],[1,10],[3,8]][(m>>4)&3]};
 T.attach(UsartV1(T,{base:[0x40013800,0x40004400,0x40004800],irq:[37,38,39],
  on:k=>k==0?((T.rcc.apb2>>14)&1)==1:((T.rcc.apb1>>(16+k))&1)==1,pclk:k=>k==0?T.sysclk():T.pclk1(),
  txName:k=>{const [p,i]=usTx(k);return 'P'+'ABCD'[p]+i},
  txOk:k=>{const [p,i]=usTx(k);if(p>2||!((T.rcc.apb2>>(2+p))&1))return false;const g=T.gp[p],cf=(i<8?g.crl>>>(i*4):g.crh>>>((i-8)*4))&15;return (cf&3)!==0&&(cf>>2)>=2}}));
 T.attach(AdcF1(T,{base:0x40012400,irq:18}));
 T.attach(TimerGp16(T,{base:[0x40000000,0x40000400,0x40000800],irq:[28,29,30],pins:[[[0,0],[0,1],[0,2],[0,3]],[[0,6],[0,7],[1,0],[1,1]],[[1,6],[1,7],[1,8],[1,9]]]}));
 T.attach(I2CModule(T,{base:[0x40005400,0x40005800],size:0x400,evIrq:[31,33],erIrq:[32,34],enabled:k=>(T.rcc.apb1&(1<<(21+k)))!=0}));
 return T}
