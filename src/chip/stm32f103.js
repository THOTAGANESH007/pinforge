/* STM32F103 (Blue Pill, medium density): Cortex-M3 core + memory map + the F1 peripheral set (RM0008).
   Memory: 64 KB flash at 0x08000000 (aliased at 0), 20 KB SRAM at 0x20000000.
   Blocks talk to each other through named hooks: T.hook(name, f) / T.fire(name, ...): 'clock' (a clock frequency changed), 'clken' (an RCC
   enable bit changed), 'gpio' (a GPIO register was written), 'gpiocfg' (a CRL / CRH changed), 'remap' (AFIO_MAPR changed), 'trig' (a timer or EXTI
   event an ADC can be triggered by: 'TIM3_TRGO', 'TIM1_CC1', 'EXTI11' ...), 'dmareq' (a DMA request: 'ADC1', 'TIM2_UP', 'USART1_TX' ...).
   Internal resets (SYSRESETREQ, watchdogs) go through T.chipReset(bit, kind): RAM and the backup domain survive, RCC_CSR records the cause. */
function CM3(host){
 const T=new CortexM(host,{flashBase:0x08000000,flashSize:0x10000,flashAlias:0,ramBase:0x20000000,ramSize:0x5000,cpuid:0x411FC231,irqCount:43,
  periphRanges:[[0x1FFFF000,0x1FFFF810]],
  unmodelled:[[0x40005C00,0x40006400,'USB'],[0x40006400,0x40006800,'CAN']]});   // system memory: option bytes, flash size, unique ID (flash-f1.js)
 const hk={};T.hook=(n,f)=>{(hk[n]=hk[n]||[]).push(f)};T.fire=(n,...a)=>{const l=hk[n];if(l)for(const f of l)f(...a)};T.hook('clock',()=>T.clkCheck());
 // the chip's notes on mistakes the real STM32 punishes (shown in the Serial Monitor); each once per run. note = true: a hint, shown only to lab checks
 const dg={};T.diag=(key,msg,note)=>{if(dg[key])return;dg[key]=1;if(T.host.diag)T.host.diag(msg,!!note)};
 T.stCalib=9000;   // SysTick CALIB: TENMS = 9000, 1 ms at 9 MHz = the largest HCLK / 8 (RM0008 10.1.1, PM0056 4.5.4: 0x0000 2328)
 T.chipReset=(bit,kind)=>{if(T.rstFlag)T.rstFlag(kind);if(!T.resetReq)T.resetReq=kind};
 const rcc=T.attach(RccF1(T,{base:0x40021000,hse:8e6,irq:5}));
 T.gate=[2,3,4,5,6];
 T.attach(GpioF1(T,{base:0x40010800,ports:5,hostPorts:3,enabled:p=>T.clkOn(2,2+p)}));
 T.attach(AfioF1(T,{base:0x40010000,ports:5,clk:()=>T.clkOn(2,0)}));
 T.attach(ExtiF1(T,{base:0x40010400,ports:5,irqOf:l=>l<5?6+l:l<10?23:l<16?40:[1,41,42][l-16]}));
 const dma=T.attach(DmaF1(T,{}));            // first: the peripherals below register their DMA requests with it
 // USART1 on APB2 (PCLK2), USART2 / USART3 on APB1 (PCLK1); pins from AFIO_MAPR. TX must be an alternate-function output on a port whose clock is on.
 const usPin=k=>T.pinsOf('usart'+(k+1)).tx;
 T.attach(UsartV1(T,{base:[0x40013800,0x40004400,0x40004800],irq:[37,38,39],pins:k=>T.pinsOf('usart'+(k+1)),
  on:k=>k==0?T.clkOn(2,14):T.clkOn(1,16+k),pclk:k=>k==0?T.pclk2():T.pclk1(),
  txName:k=>T.pinName(usPin(k)),txOk:k=>{const pp=usPin(k);return !!pp&&pp[0]<3&&T.pinAF(pp[0],pp[1])&&!(T.dbgPin&&T.dbgPin(pp[0],pp[1]))}}));
 const adc=T.attach(AdcF1(T,{base:[0x40012400,0x40012800],irq:18,bit:[9,10]}));
 const tim=T.attach(TimerF1(T,{units:[
  {name:'TIM1',base:0x40012C00,apb:2,bit:11,adv:1,irq:{brk:24,up:25,trg:26,cc:27},itr:['TIM5','TIM2','TIM3','TIM4'],pins:'tim1'},
  {name:'TIM2',base:0x40000000,apb:1,bit:0,irq:28,itr:['TIM1','TIM8','TIM3','TIM4'],pins:'tim2'},
  {name:'TIM3',base:0x40000400,apb:1,bit:1,irq:29,itr:['TIM1','TIM2','TIM5','TIM4'],pins:'tim3'},
  {name:'TIM4',base:0x40000800,apb:1,bit:2,irq:30,itr:['TIM1','TIM2','TIM3','TIM8'],pins:'tim4'}]}));
 T.attach(I2CModule(T,{base:[0x40005400,0x40005800],size:0x400,evIrq:[31,33],erIrq:[32,34],enabled:k=>T.clkOn(1,21+k)}));
 const spi=T.attach(SpiF1(T,{base:[0x40013000,0x40003800],irq:[35,36],apb:[2,1],bit:[12,14],pins:['spi1','spi2']}));
 T.attach(FlashF1(T,{base:0x40022000,page:1024}));
 T.attach(RtcF1(T,{}));
 const wdg=T.attach(WdgF1(T,{}));
 T.attach(MiscF1(T,{}));
 // reduced power modes (RM0008 5.3): Sleep, Stop (any EXTI line wakes it; then the HSI runs the chip), Standby (WKUP pin or RTC alarm restart it)
 T.onSleep=()=>T.f1Sleep();
 const WAKE=[6,7,8,9,10,23,40,41,1,42];   // EXTI lines 0-4, 9:5, 15:10, RTC alarm (17), PVD (16), USB wake-up (18)
 T.wakeOk=e=>{if(!T.lp||e==2)return true;if(T.lp=='dpd')return false;return WAKE.includes(e-16)};
 T.onWake=lp=>{if(lp=='stop'){T.rccStopWake();T.adv(Math.round(((T.pwrc.cr&1)?5.4e-6:3.6e-6)*T.sysclk()))}};
 T.dpdWake=()=>T.f1Wake();
 // a peripheral whose RCC_APBxRSTR bit is set goes back to its reset state
 const gpioReset=p=>{const g=T.gp[p];Object.assign(g,{crl:0x44444444,crh:0x44444444,odr:0,lck:0,lckk:0,seq:0});T.shadow[p].fill(-1);T.gpioSync(p)};
 T.unitReset=(bus,b)=>{if(bus==2){if(b==0){T.afio.evcr=0;T.afio.mapr=0;T.afio.swj=0;T.afio.swjw=0;T.afio.exticr=[0,0,0,0]}else if(b>=2&&b<=6)gpioReset(b-2);else if(b==9||b==10)adc.unitReset(b-9);
   else if(b==11)tim.unitReset('TIM1');else if(b==12)spi.unitReset(0);else if(b==14&&T.usReset)T.usReset(0)}
  else{if(b<=2)tim.unitReset('TIM'+(b+2));else if(b==11)wdg.unitReset();else if(b==14)spi.unitReset(1);else if((b==17||b==18)&&T.usReset)T.usReset(b-16);else if(b==21||b==22)T.i2c[b-21].init()}
  T.fire('unitreset',bus,b)};
 // pins changed outside the chip (parts, buttons): EXTI edges and the timers' capture inputs
 T.setPin=function(){T.extiScan();for(const f of T.capSamplers||[])f()};
 T.hook('gpiocfg',()=>{tim.resync();if(T.mcoSync)T.mcoSync()});T.hook('remap',()=>tim.resync());
 // the old name of the timer state (dock-registers, tests): TIM2-4
 Object.defineProperty(T,'tim',{get:()=>T.tims.slice(1)});
 const r0=T.reset;T.reset=function(kind){r0.call(T,kind);for(const k in dg)delete dg[k]};
 return T}
