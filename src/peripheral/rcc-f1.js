/* RCC, STM32F1 low- / medium-density (RM0008 chapter 7, timings from the STM32F103x8 data sheet DS5319 section 5.3).
   cfg: {base, hse: crystal Hz (Blue Pill: 8 MHz), irq: RCC interrupt (5)}
   Clocks:   SYSCLK = HSI (8 MHz) / HSE / PLL; HCLK = SYSCLK / HPRE (the CPU clock: T.sysclk()); PCLK1 = HCLK / PPRE1 (APB1, at most 36 MHz),
             PCLK2 = HCLK / PPRE2 (APB2); timers run at PCLKx when its prescaler is 1, else at 2 x PCLKx (T.timclk(apb)); ADCCLK = PCLK2 / ADCPRE.
   Oscillators take their real start-up time (data sheet): HSI 2 us, HSE 2 ms (8 MHz crystal, typical), PLL lock 200 us (maximum), LSI 85 us.
   A switch (CFGR.SW) happens only once the new source is ready (SWS shows the source in use); PLL settings are locked while the PLL is on;
   HSEBYP only while the HSE is off (the Blue Pill has a crystal, so a bypassed HSE never starts). An oscillator in use cannot be turned off.
   CIR: ready flags (set only while their interrupt is enabled), the RCC interrupt; CSR: LSI and the reset flags (power-on reset: PORRSTF + PINRSTF;
   every internal reset also pulses NRST, so PINRSTF is set with SFTRSTF / IWDGRSTF / WWDGRSTF, as RM0008 7.1.1 says).
   APB1RSTR / APB2RSTR: a peripheral whose bit is 1 is held in reset (T.unitReset(bus, bit)). BDCR (backup domain) is in the RTC module. */
function RccF1(T,c){
 const XT=c.hse||8e6,R={};T.rcc=R;
 const HSI_T=2e-6,HSE_T=2e-3,PLL_T=200e-6,LSI_T=85e-6;
 let pendFlags=0;
 const fresh=()=>Object.assign(R,{hsion:1,hsirdy:1,hsitrim:16,hsical:0x5D,hseon:0,hsebyp:0,hserdy:0,csson:0,pllon:0,pllrdy:0,
  sw:0,sws:0,hpre:0,ppre1:0,ppre2:0,adcpre:0,pllsrc:0,pllxtpre:0,pllmul:0,usbpre:0,mco:0,cie:0,cif:0,apb2rst:0,apb1rst:0,ahb:0x14,apb2:0,apb1:0,
  lsion:0,lsirdy:0,gen:{hsi:0,hse:0,pll:0,lsi:0}});
 fresh();R.csrf=0x0C000000;
 // ---- clock tree
 const HPRE=h=>h<8?1:[2,4,8,16,64,128,256,512][h-8],PP=p=>p<4?1:[2,4,8,16][p-4];
 T.pllIn=()=>R.pllsrc?(R.hserdy?XT/(R.pllxtpre?2:1):0):(R.hsirdy?4e6:0);
 T.pllHz=()=>T.pllIn()*Math.min(16,R.pllmul+2);
 T.sysclkHz=()=>R.sws==0?8e6:R.sws==1?XT:T.pllHz();
 T.sysclk=()=>T.sysclkHz()/HPRE(R.hpre);                       // HCLK: the CPU clock (and SysTick's, the AHB, the DMA)
 T.pclk1Div=()=>PP(R.ppre1);T.pclk2Div=()=>PP(R.ppre2);
 T.pclk1=()=>T.sysclk()/PP(R.ppre1);T.pclk2=()=>T.sysclk()/PP(R.ppre2);
 T.timclk=apb=>apb==1?T.pclk1()*(R.ppre1<4?1:2):T.pclk2()*(R.ppre2<4?1:2);
 T.adcclk=()=>T.pclk2()/[2,4,6,8][R.adcpre];
 T.lsiOn=()=>!!R.lsirdy;
 T.forceLsi=()=>{if(!R.lsion){R.lsion=1;startLsi()}};   // the IWDG forces the LSI on
 // leaving Stop mode (RM0008 5.3.4): the PLL and the HSE are off and the HSI is the system clock
 T.rccStopWake=()=>{T.fire('clockpre');R.hseon=0;R.hserdy=0;R.gen.hse++;R.pllon=0;R.pllrdy=0;R.gen.pll++;R.hsion=1;R.hsirdy=1;R.sw=0;R.sws=0;clkChanged()};
 T.clkOn=(bus,bit)=>((bus=='ahb'?R.ahb:bus==2?R.apb2:R.apb1)>>bit)&1&&!(((bus==2?R.apb2rst:bus==1?R.apb1rst:0)>>bit)&1);
 const after=(s,f)=>T.sched(T.cy+Math.max(1,Math.round(s*T.sysclk())),f);
 const diag=(k,m,n)=>{if(T.diag)T.diag(k,m,n)};
 const ready=bit=>{if(R.cie&(1<<bit))R.cif|=1<<bit;if(bit==2||bit==3)plls();trySwitch();T.level()};
 const startHsi=()=>{const g=++R.gen.hsi;after(HSI_T,()=>{if(R.gen.hsi===g&&R.hsion){R.hsirdy=1;ready(2)}})};
 const startHse=()=>{const g=++R.gen.hse;if(R.hsebyp){diag('hsebyp','RCC: HSEBYP is set, so the HSE expects an external clock on OSC_IN; the Blue Pill has an 8 MHz crystal there, which does not run in bypass mode: HSERDY never comes. Clear HSEBYP (with HSEON = 0) to use the crystal.');return}
  after(HSE_T,()=>{if(R.gen.hse===g&&R.hseon){R.hserdy=1;ready(3)}})};
 const plls=()=>{if(!R.pllon||R.pllrdy)return;const g=++R.gen.pll;if(!T.pllIn()){return}   // no input clock yet: locks once its source runs (called again then)
  after(PLL_T,()=>{if(R.gen.pll===g&&R.pllon&&T.pllIn()){R.pllrdy=1;ready(4);pllCheck()}})};
 const pllCheck=()=>{const f=T.pllHz(),fi=T.pllIn();if(f>72e6)diag('pllmax','RCC: the PLL runs at '+f/1e6+' MHz, above the STM32F103\'s 72 MHz maximum (data sheet: fPLL_OUT 16-72 MHz). It may work on one board and fail on another: use PLLMUL so that the PLL gives at most 72 MHz.');
  else if(f<16e6)diag('pllmin','RCC: the PLL output is '+f/1e6+' MHz, below the 16 MHz minimum in the data sheet.')};
 const startLsi=()=>{const g=++R.gen.lsi;after(LSI_T,()=>{if(R.gen.lsi===g&&R.lsion){R.lsirdy=1;ready(0)}})};
 const srcReady=s=>s==0?R.hsirdy:s==1?R.hserdy:s==2?R.pllrdy:0;
 const trySwitch=()=>{if(R.sw!=R.sws&&R.sw<3&&srcReady(R.sw)){T.fire('clockpre');R.sws=R.sw;clkChanged()}};
 const clkChanged=()=>{T.fire('clock');if(T.pclk1()>36e6)after(20e-6,()=>{if(T.pclk1()>36e6)diag('pclk1','RCC: PCLK1 (APB1) is '+T.pclk1()/1e6+' MHz, above its 36 MHz maximum: set PPRE1 to divide HCLK by 2 or more (at 72 MHz: /2).')});   // checked 20 us later: switching SYSCLK first and the APB1 divider next (as ST's own code does) is fine
  if(T.adcclk()>14e6&&(R.apb2&0x600))diag('adcclk','RCC: the ADC clock is '+T.adcclk()/1e6+' MHz, above its 14 MHz maximum (RM0008 11.1): set ADCPRE so that PCLK2 / ADCPRE is at most 14 MHz (at 72 MHz: /6).');
  mcoOut()};
 // in use (directly or through the PLL) and so not stoppable
 const usesHsi=()=>R.sws==0||(R.sws==2&&!R.pllsrc),usesHse=()=>R.sws==1||(R.sws==2&&R.pllsrc);
 // MCO on PA8 (alternate-function output): T.mcoHz() for the pin and the scope
 T.mcoHz=()=>R.mco<4?0:R.mco==4?T.sysclkHz():R.mco==5?(R.hsirdy?8e6:0):R.mco==6?(R.hserdy?XT:0):(R.pllrdy?T.pllHz()/2:0);
 const mcoOut=()=>{if(T.host.pwm&&T.gp){const f=T.mcoHz(),af=T.pinAF&&T.pinAF(0,8);T.host.pwm(0,8,af&&f?0.5:null)}};
 T.mcoSync=mcoOut;
 // ---- registers
 const CR=()=>(R.pllrdy<<25)|(R.pllon<<24)|(R.csson<<19)|(R.hsebyp<<18)|(R.hserdy<<17)|(R.hseon<<16)|(R.hsical<<8)|(R.hsitrim<<3)|(R.hsirdy<<1)|R.hsion;
 const CFGR=()=>(R.mco<<24)|(R.usbpre<<22)|(R.pllmul<<18)|(R.pllxtpre<<17)|(R.pllsrc<<16)|(R.adcpre<<14)|(R.ppre2<<11)|(R.ppre1<<8)|(R.hpre<<4)|(R.sws<<2)|R.sw;
 const APB2M=0x5E7D,APB1M=0x1AE64807,AHBM=0x55;
 T.rstFlag=kind=>{pendFlags|=({sys:1<<28,iwdg:1<<29,wwdg:1<<30,pin:0,lpwr:1<<31})[kind]||0;pendFlags|=1<<26};
 return{name:'rcc',regions:[[c.base,c.base+0x400]],
  rd(a){const o=a-c.base;switch(o){case 0:return CR();case 4:return CFGR();case 8:return (R.cie<<8)|R.cif;case 0xC:return R.apb2rst;case 0x10:return R.apb1rst;
   case 0x14:return R.ahb;case 0x18:return R.apb2;case 0x1C:return R.apb1;case 0x24:return (R.csrf|(R.lsirdy<<1)|R.lsion)>>>0}return T.rccBd&&o==0x20?T.rccBd.rd():0},
  wr(a,n,v){const o=a-c.base;v>>>=0;
   if(o==0){
    R.hsitrim=(v>>3)&31;
    if((v&1)&&!R.hsion){R.hsion=1;startHsi()}else if(!(v&1)&&R.hsion){if(usesHsi()||(R.sw==0))diag('hsioff','RCC: HSION cannot be cleared while the HSI is the system clock or the PLL source (RM0008 7.3.1): the write is ignored for that bit.',true);else{R.hsion=0;R.hsirdy=0;R.gen.hsi++}}
    if(!R.hseon)R.hsebyp=(v>>18)&1;else if(((v>>18)&1)!=R.hsebyp)diag('hsebypon','RCC: HSEBYP can only be changed while the HSE is off (HSEON = 0): the write is ignored for that bit.');
    if((v&(1<<16))&&!R.hseon){R.hseon=1;startHse()}
    else if(!(v&(1<<16))&&R.hseon){if(usesHse())diag('hseoff','RCC: HSEON cannot be cleared while the HSE is the system clock or feeds the PLL in use.',true);else{R.hseon=0;R.hserdy=0;R.gen.hse++}}
    R.csson=(v>>19)&1;
    if((v&(1<<24))&&!R.pllon){R.pllon=1;pllCheck();plls()}
    else if(!(v&(1<<24))&&R.pllon){if(R.sws==2)diag('plloff','RCC: PLLON cannot be cleared while the PLL is the system clock (switch SW to the HSI or HSE first).',true);else{R.pllon=0;R.pllrdy=0;R.gen.pll++}}
    return}
   if(o==4){T.fire('clockpre');const old=CFGR();
    if(!R.pllon){R.pllmul=(v>>18)&15;R.pllxtpre=(v>>17)&1;R.pllsrc=(v>>16)&1}
    else if(((v^old)>>16)&0x3F)diag('pllcfg','RCC: PLLMUL / PLLSRC / PLLXTPRE were written while the PLL is on: the chip ignores this (RM0008 7.3.2: "can be written only when PLL is disabled"). Turn the PLL off, set them, then turn it on.');
    if(!R.pllon)R.usbpre=(v>>22)&1;
    R.mco=(v>>24)&7;R.adcpre=(v>>14)&3;R.ppre2=(v>>11)&7;R.ppre1=(v>>8)&7;R.hpre=(v>>4)&15;R.sw=v&3;
    if(R.sw!=R.sws&&!srcReady(R.sw)&&R.sw<3)diag('swwait','RCC: SW selects '+['the HSI','the HSE','the PLL'][R.sw]+' before it is ready: the chip keeps the old clock until it is (SWS shows the clock in use).',true);
    trySwitch();clkChanged();return}
   if(o==8){R.cie=(v>>8)&0x1F;R.cif&=~((v>>16)&0x1F);if(v&(1<<23))R.cif&=~0x80;T.level();return}
   if(o==0xC||o==0x10){const bus=o==0xC?2:1,m=bus==2?APB2M:APB1M,old=bus==2?R.apb2rst:R.apb1rst;v&=m;if(bus==2)R.apb2rst=v;else R.apb1rst=v;
    for(let b=0;b<32;b++)if((v>>b)&1&&!((old>>b)&1)&&T.unitReset)T.unitReset(bus,b);if(T.gpioSync)for(let p=0;p<T.gp.length;p++)T.gpioSync(p);return}
   if(o==0x14){R.ahb=v&AHBM;return}
   if(o==0x18){R.apb2=v&APB2M;if(T.gpioSync)for(let p=0;p<T.gp.length;p++)T.gpioSync(p);T.fire('clken');mcoOut();return}
   if(o==0x1C){R.apb1=v&APB1M;T.fire('clken');return}
   if(o==0x20){if(T.rccBd)T.rccBd.wr(v);return}
   if(o==0x24){if(v&(1<<24))R.csrf=0;if((v&1)&&!R.lsion){R.lsion=1;startLsi()}else if(!(v&1)&&R.lsion){if(T.lsiBusy&&T.lsiBusy())diag('lsioff','RCC: LSION cannot be cleared while the independent watchdog runs (it forces the LSI on).',true);else{R.lsion=0;R.lsirdy=0;R.gen.lsi++}}return}},
  reset(kind){const f=R.csrf;fresh();R.csrf=kind=='por'?0x0C000000:(f|pendFlags)>>>0;pendFlags=0},
  level(){if(R.cie&R.cif&0x1F)T.irq(c.irq);if(R.cif&0x80)T.raise&&T.raise(2)}}}
