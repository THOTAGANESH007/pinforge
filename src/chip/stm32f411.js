/* STM32F411RE (NUCLEO-F411RE): Cortex-M4F core (DSP + FPv4-SP FPU) + memory map + the STM32F411 peripheral set (RM0383, data sheet DS10314).
   Memory: 512 KB flash at 0x08000000 (aliased at 0), 128 KB SRAM at 0x20000000. Starts on the 16 MHz HSI; the board's HSE input is the
   ST-LINK's 8 MHz MCO (HSE bypass only, no crystal fitted), the LSE a 32.768 kHz crystal.
   Blocks talk through named hooks as on the STM32F1 (T.hook / T.fire: 'clock', 'clken', 'gpio', 'gpiocfg', 'trig', 'dmareq' ...).
   The STM32F1 models are shared where the IP is the same (USART, I2C, SPI, the timers, EXTI, the watchdogs); pins come from the
   alternate-function selection (GPIOx_MODER / AFR) instead of AFIO remaps (gpio-f4.js: T.pinsOf).
   Internal resets (SYSRESETREQ, watchdogs) go through T.chipReset(bit, kind): RAM and the backup domain survive, RCC_CSR records the cause. */
function STM32F411(host,opt){
 const T=new CortexM(host,{flashBase:0x08000000,flashSize:0x80000,flashAlias:0,ramBase:0x20000000,ramSize:0x20000,cpuid:0x410FC241,irqCount:86,mpu:true,
  periphRanges:[[0x1FFF7800,0x1FFF7A30],[0x1FFFC000,0x1FFFC010]],   // system memory: OTP, unique ID, flash size, option bytes (flash-f4.js)
  busErr:[[0x60000000,0xE0000000]],   // external memory / FSMC space: the F411 has no FSMC, a read there is a BusFault (NUCLEO-F411RE board, part 3 M13-M20)
  unmodelled:[[0x40012C00,0x40013000,'SDIO'],[0x40003400,0x40003800,'I2S2ext'],[0x40004000,0x40004400,'I2S3ext'],[0x50000000,0x50040000,'USB OTG FS']]});
 const hk={};T.hook=(n,f)=>{(hk[n]=hk[n]||[]).push(f)};T.fire=(n,...a)=>{const l=hk[n];if(l)for(const f of l)f(...a)};T.hook('clock',()=>T.clkCheck());
 const dg={};T.diag=(key,msg,note)=>{if(dg[key])return;dg[key]=1;if(T.host.diag)T.host.diag(msg,!!note)};
 T.fastIO=[0x40020000,0x40080000];   // AHB1 (GPIO, CRC, RCC, DMA): back-to-back accesses pipeline like SRAM (NUCLEO-F411RE board, part 2 G1-G4)
 T.stCalib=0x40002904;   // SysTick CALIB as the NUCLEO-F411RE board reads it (part 3 E11): SKEW = 1, TENMS = 10500 (0x2904)
 T.chipReset=(bit,kind)=>{if(T.rstFlag)T.rstFlag(kind);if(!T.resetReq)T.resetReq=kind};
 const B='The NUCLEO-F411RE';
 T.attach(RccF4(T,{base:0x40023800,hse:8e6,hseBypass:true,board:B,lse:32768,irq:5}));
 T.attach(GpioF4(T,{base:0x40020000,ports:[0,1,2,3,4,7],enabled:p=>T.clkOn('ahb1',p),af:F411_AF,pins:F411_PINS,idrLag:3}));
 T.attach(ExtiF1(T,{base:0x40013C00,ports:8,mask:0x67FFFF,irqOf:l=>l<5?6+l:l<10?23:l<16?40:({16:1,17:41,18:42,21:2,22:3})[l]}));
 T.attach(FlashF4(T,{base:0x40023C00}));
 const dma=T.attach(DmaF4(T,{}));            // before the peripherals below: they register their DMA requests with it
 // USART2 first: it is the ST-LINK virtual COM port (PA2 / PA3), the board's Serial Monitor; then USART1 (APB2) and USART6 (APB2)
 const UN=['usart2','usart1','usart6'],UNAME=['USART2','USART1','USART6'];
 T.attach(UsartV1(T,{base:[0x40004400,0x40011000,0x40011400],irq:[38,37,71],names:UNAME,over8:true,pins:k=>T.pinsOf(UN[k]),
  on:k=>k==0?T.clkOn(1,17):T.clkOn(2,k==1?4:5),pclk:k=>k==0?T.pclk1():T.pclk2(),
  clkMsg:k=>k==0?'RCC->APB1ENR bit 17 (USART2EN)':'RCC->APB2ENR bit '+(k==1?4:5)+' ('+UNAME[k]+'EN)',
  txName:k=>T.pinName(T.pinsOf(UN[k]).tx),txOk:k=>!!T.pinsOf(UN[k]).tx,
  txHint:k=>UNAME[k]+' is transmitting but no pin carries its TX: set '+T.afHint(UNAME[k]+'_TX')+' in GPIOx_AFR, and MODER to alternate function (10), with the port clock on. Nothing appears on a pin.'}));
 T.attach(I2CModule(T,{base:[0x40005400,0x40005800,0x40005C00],size:0x400,evIrq:[31,33,72],erIrq:[32,34,73],enabled:k=>T.clkOn(1,21+k),
  startTb:1,addrTb:8.5}));   // SB one bit time after START, ADDR / AF 8.5 bit times after the address write (board part 3 I2-I3, I14)
 const spi=T.attach(SpiF1(T,{base:[0x40013000,0x40003800,0x40003C00,0x40013400,0x40015000],irq:[35,36,51,84,85],apb:[2,1,1,2,2],bit:[12,14,15,13,20],pins:['spi1','spi2','spi3','spi4','spi5'],f4:1}));
 const tim=T.attach(TimerF1(T,{units:[
  {name:'TIM1',base:0x40010000,apb:2,bit:0,adv:1,irq:{brk:24,up:25,trg:26,cc:27},itr:['TIM5','TIM2','TIM3','TIM4'],pins:'tim1'},
  {name:'TIM2',base:0x40000000,apb:1,bit:0,irq:28,itr:['TIM1',null,'TIM3','TIM4'],pins:'tim2',w32:1},
  {name:'TIM3',base:0x40000400,apb:1,bit:1,irq:29,itr:['TIM1','TIM2','TIM5','TIM4'],pins:'tim3'},
  {name:'TIM4',base:0x40000800,apb:1,bit:2,irq:30,itr:['TIM1','TIM2','TIM3',null],pins:'tim4'},
  {name:'TIM5',base:0x40000C00,apb:1,bit:3,irq:50,itr:['TIM2','TIM3','TIM4',null],pins:'tim5',w32:1},
  {name:'TIM9',base:0x40014000,apb:2,bit:16,irq:24,itr:['TIM2','TIM3','TIM10','TIM11'],pins:'tim9'},
  {name:'TIM10',base:0x40014400,apb:2,bit:17,irq:25,itr:[null,null,null,null],pins:'tim10'},
  {name:'TIM11',base:0x40014800,apb:2,bit:18,irq:26,itr:[null,null,null,null],pins:'tim11'}],
  inLat:2,bgAlways:1,startLat:7}));   // a timer output reaches a capture on the same pin 2 cycles later (resynchronisation; the rest of the 25-34 measured is the TIx filter, which
   // keeps using CCMRx bits 7:4 even when that channel is an output: OC1M = 6 filters TI1 like IC1F = 6); BG clears MOE without BKE (board part 3 T1-T11, T22)
 const wdg=T.attach(WdgF1(T,{lsi:32000,lsiGate:1}));
 const adc=T.attach(AdcF4(T,{base:0x40012000,irq:18,bit:8}));
 T.attach(RtcF4(T,{}));
 // reduced power modes (RM0383 5.3): Sleep, Stop (any EXTI line wakes it; then the HSI runs the chip), Standby (WKUP pin PA0 or an RTC event restart it)
 T.onSleep=()=>T.f4Sleep();
 const WAKE=[6,7,8,9,10,23,40,41,1,42,2,3];
 T.wakeOk=e=>{if(!T.lp||e==2)return true;if(T.lp=='dpd')return false;return WAKE.includes(e-16)};
 T.onWake=lp=>{if(lp=='stop'){T.rccStopWake();T.adv(Math.round(((T.pwrc.cr&1)?(T.pwrc.cr&0x200?115e-6:15e-6):13.5e-6)*T.sysclk()))}};   // DS10314 table 22: wake-up from Stop
 T.dpdWake=()=>!!((T.pwrc.ewup&&T.pinIn&&T.pinIn(0,0))||(T.rtcWake&&T.rtcWake()));
 // a peripheral whose RCC reset bit is set goes back to its reset state
 const gpioReset=p=>{const g=T.gp[p];if(!g)return;const RST={0:{moder:0xA8000000,ospeedr:0x0C000000,pupdr:0x64000000},1:{moder:0x280,ospeedr:0xC0,pupdr:0x100}}[p]||{};
  Object.assign(g,{moder:0,otyper:0,ospeedr:0,pupdr:0,odr:0,afr:[0,0],lck:0,lckk:0,seq:0},RST);T.shadow[p].fill(-1);T.gpioSync(p)};
 T.unitReset=(bus,b)=>{
  if(bus=='ahb1'){if(b<=7)gpioReset(b)}
  else if(bus==2){if(b==0)tim.unitReset('TIM1');else if(b==4&&T.usReset)T.usReset(1);else if(b==5&&T.usReset)T.usReset(2);else if(b==12)spi.unitReset(0);else if(b==13)spi.unitReset(3);
   else if(b==20)spi.unitReset(4);else if(b==8)adc.unitReset();else if(b>=16&&b<=18)tim.unitReset('TIM'+(b-7));else if(b==14){T.afio.exticr=[0,0,0,0];T.syscfg.memrmp=0}}
  else if(bus==1){if(b<=3)tim.unitReset('TIM'+(b+2));else if(b==11)wdg.unitReset();else if(b==14)spi.unitReset(1);else if(b==15)spi.unitReset(2);
   else if(b==17&&T.usReset)T.usReset(0);else if(b>=21&&b<=23)T.i2c[b-21].init()}
  T.fire('unitreset',bus,b)};
 // pins changed outside the chip (parts, buttons): EXTI edges and the timers' capture inputs
 T.setPin=function(){T.extiScan();for(const f of T.capSamplers||[])f()};
 T.hook('gpiocfg',()=>{tim.resync();if(T.mcoSync)T.mcoSync()});
 // a pin the program changes itself (a pull resistor switched, an output written): the timers' inputs see it as well (board part 3 T7-T13, T23)
 T.hook('gpio',()=>{for(const f of T.capSamplers||[])f()});
 // APB write buffer: a store to an APB peripheral that lowers the running handler's own interrupt line lands a few cycles later; a handler that
 // returns right after it (str; bx lr) is re-entered once (board part 3: the RTC handlers that clear EXTI->PR last ran twice; TIM2's
 // handler, whose flag write is followed by a second peripheral store, and the EXTI handlers that clear first, ran once). T.wbLag is in cycles.
 T.wbLag=3;
 {const pw0=T.pwr,up=n=>{const s=T.irq;let u=false;T.irq=m=>{if(m===n)u=true};try{T.level()}finally{T.irq=s}return u};
  T.pwr=function(a,n,v){if(!T.inExec||T.ipsr<16||(a>>>0)>=0x40020000){pw0.call(T,a,n,v);return}
   T.wb=null;const q=T.ipsr-16,b=up(q);pw0.call(T,a,n,v);if(b&&!up(q))T.wb={e:T.ipsr,cy:T.cy}}}
 const r0=T.reset;T.reset=function(kind){r0.call(T,kind);for(const k in dg)delete dg[k]};
 return T}
