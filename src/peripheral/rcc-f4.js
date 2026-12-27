/* RCC and PWR, STM32F411 (RM0383 chapters 5 and 6; timings and limits from the STM32F411xC/xE data sheet DS10314, section 6.3).
   cfg: {base: 0x40023800, hse: HSE input Hz, hseBypass: true when the board has no crystal (NUCLEO: the ST-LINK's 8 MHz MCO on OSC_IN), lse: LSE Hz, irq: 5}
   Clocks:   SYSCLK = HSI (16 MHz) / HSE / PLL (VCO = input / PLLM x PLLN, output VCO / PLLP); HCLK = SYSCLK / HPRE (T.sysclk());
             PCLK1 = HCLK / PPRE1 (APB1, at most 50 MHz), PCLK2 = HCLK / PPRE2 (APB2, at most 100 MHz); the timers run at PCLKx when its prescaler
             is 1, else at 2 x PCLKx (DCKCFGR.TIMPRE = 1: HCLK while the prescaler is 1, 2 or 4, else 4 x PCLKx) (T.timclk(apb)).
   Limits (reported once each): PLL input 0.95-2.1 MHz (2 MHz recommended), VCO 100-432 MHz, PLLM 2-63, PLLN 50-432; SYSCLK at most 100 MHz,
             and the voltage scale (PWR_CR.VOS, applied while the PLL runs) allows 64 / 84 / 100 MHz (scale 3 / 2 / 1).
   Oscillators take their data sheet start-up time: HSI 2.2 us, HSE (crystal) 2 ms or (bypass) 1 us, PLL lock 100 us, LSI 15 us; LSE 125 ms (board).
   A switch (CFGR.SW) happens once the new source is ready (SWS); PLLCFGR can change only while the PLL is off; an oscillator in use stays on.
   CIR: ready flags (while their interrupt is enabled) and the RCC interrupt; CSR: LSI and the reset flags (power-on: BORRSTF PINRSTF PORRSTF;
   an internal reset also sets PINRSTF); BDCR (backup domain, writable only with PWR_CR.DBP = 1): LSE, RTCSEL (set once until BDRST), RTCEN.
   AHB1RSTR / APB1RSTR / APB2RSTR: a peripheral whose bit is 1 is held in reset (T.unitReset(bus, bit)); clock enables: T.clkOn(bus, bit) with
   bus 'ahb1', 'ahb2', 1 (APB1) or 2 (APB2).
   PWR (0x40007000): CR (LPDS, PDDS, CWUF, CSBF, PVDE, PLS, DBP, FPDS, VOS), CSR (WUF, SBF, PVDO, BRR, EWUP, BRE, VOSRDY). WFI / WFE with
   SCR.SLEEPDEEP: Stop (PDDS = 0: any EXTI line wakes it; then the HSI runs the chip) or Standby (PDDS = 1: the WKUP pin PA0 with EWUP, or an
   RTC event, restarts the chip; RAM is lost, CSR.SBF tells it was there). */
function RccF4(T,c){
 const XT=c.hse||8e6,LSE=c.lse||32768,R={};T.rcc=R;
 const HSI_T=2.2e-6,HSE_T=c.hseBypass?1e-6:2e-3,PLL_T=100e-6,LSI_T=15e-6,LSE_T=0.125;   // LSE: 125 ms as the NUCLEO-F411RE's 32.768 kHz crystal started (board part 3 R2; the data sheet's typical value is 2 s)
 const P={cr:0x8000,wuf:0,sbf:0,ewup:0,bre:0};T.pwrc=P;
 let pendFlags=0;
 const fresh=()=>Object.assign(R,{hsion:1,hsirdy:1,hsitrim:16,hsical:0x5D,hseon:0,hsebyp:0,hserdy:0,csson:0,pllon:0,pllrdy:0,i2son:0,i2srdy:0,
  pllcfgr:0x24003010,cfgr:0,sws:0,cie:0,cif:0,ahb1rst:0,ahb2rst:0,apb1rst:0,apb2rst:0,ahb1:0,ahb2:0,apb1:0,apb2:0,
  ahb1lp:0x0061900F,ahb2lp:0x80,apb1lp:0x10E2C80F,apb2lp:0x00077930,lsion:0,lsirdy:0,sscgr:0,plli2s:0x24003000,dckcfgr:0,gen:{hsi:0,hse:0,pll:0,lsi:0,i2s:0}});
 fresh();R.csrf=0x0E000000;
 const bd={lseon:0,lserdy:0,lsebyp:0,lsemod:0,rtcsel:0,rtcen:0,gen:0};R.bd=bd;T.rccBd=bd;
 // ---- clock tree
 const HPRE=h=>h<8?1:[2,4,8,16,64,128,256,512][h-8],PP=p=>p<4?1:[2,4,8,16][p-4];
 const pm=()=>R.pllcfgr&63,pn=()=>(R.pllcfgr>>6)&511,pp=()=>2*(((R.pllcfgr>>16)&3)+1),pq=()=>(R.pllcfgr>>24)&15,psrc=()=>(R.pllcfgr>>22)&1;
 T.pllIn=()=>psrc()?(R.hserdy?XT:0):(R.hsirdy?16e6:0);
 T.vcoHz=()=>pm()>=2?T.pllIn()/pm()*pn():0;
 T.pllHz=()=>T.vcoHz()/pp();
 T.pll48=()=>pq()>=2?T.vcoHz()/pq():0;
 T.sysclkHz=()=>R.sws==0?16e6:R.sws==1?XT:T.pllHz();
 const hpre=()=>(R.cfgr>>4)&15,ppre1=()=>(R.cfgr>>10)&7,ppre2=()=>(R.cfgr>>13)&7;
 T.sysclk=()=>T.sysclkHz()/HPRE(hpre());   // HCLK: the CPU clock (and SysTick's, the AHB, the DMA)
 T.pclk1Div=()=>PP(ppre1());T.pclk2Div=()=>PP(ppre2());
 T.pclk1=()=>T.sysclk()/PP(ppre1());T.pclk2=()=>T.sysclk()/PP(ppre2());
 T.timclk=apb=>{const d=PP(apb==1?ppre1():ppre2()),p=apb==1?T.pclk1():T.pclk2();if(R.dckcfgr&(1<<24))return d<=4?T.sysclk():4*p;return d==1?p:2*p};
 T.lsiOn=()=>!!R.lsirdy;
 T.forceLsi=()=>{if(!R.lsion){R.lsion=1;startLsi()}};   // the IWDG forces the LSI on
 T.lseOn=()=>!!bd.lserdy;T.lseHz=LSE;
 // leaving Stop mode (RM0383 5.3.5): the PLL and the HSE are off and the HSI is the system clock
 T.rccStopWake=()=>{T.fire('clockpre');R.hseon=0;R.hserdy=0;R.gen.hse++;R.pllon=0;R.pllrdy=0;R.gen.pll++;R.hsion=1;R.hsirdy=1;R.cfgr&=~3;R.sws=0;clkChanged()};
 const EN={ahb1:()=>[R.ahb1,R.ahb1rst],ahb2:()=>[R.ahb2,R.ahb2rst],1:()=>[R.apb1,R.apb1rst],2:()=>[R.apb2,R.apb2rst]};
 T.clkOn=(bus,bit)=>{const e=EN[bus];if(!e)return false;const[en,rs]=e();return((en>>bit)&1)&&!((rs>>bit)&1)};
 const after=(s,f)=>T.sched(T.cy+Math.max(1,Math.round(s*T.sysclk())),f);
 const diag=(k,m,n)=>{if(T.diag)T.diag(k,m,n)};
 const ready=bit=>{if(R.cie&(1<<(bit+8)))R.cif|=1<<bit;if(bit==2||bit==3)plls();trySwitch();T.level()};
 const startHsi=()=>{const g=++R.gen.hsi;after(HSI_T,()=>{if(R.gen.hsi===g&&R.hsion){R.hsirdy=1;ready(2)}})};
 const startHse=()=>{const g=++R.gen.hse;
  if(c.hseBypass&&!R.hsebyp){diag('hsebyp','RCC: HSEON without HSEBYP. '+(c.board||'This board')+' has no HSE crystal: its OSC_IN gets an 8 MHz clock from the ST-LINK (MCO), which runs only in bypass mode. HSERDY never comes. Set RCC->CR HSEBYP (bit 18) while HSEON = 0, then HSEON.');return}
  after(HSE_T,()=>{if(R.gen.hse===g&&R.hseon){R.hserdy=1;ready(3)}})};
 const pllOk=()=>{const m=pm(),n=pn(),fin=T.pllIn();
  if(m<2){diag('pllm','RCC: PLLM = '+m+' in PLLCFGR: the PLL input divider must be 2-63 (RM0383 6.3.2), so the PLL does not run. A typical setting: PLLM = 16 with the 16 MHz HSI (or 8 with the 8 MHz HSE) for a 1 MHz input, 8 / 4 for 2 MHz.');return false}
  if(n<50||n>432){diag('plln','RCC: PLLN = '+n+' in PLLCFGR: it must be 50-432 (RM0383 6.3.2), so the PLL does not run.');return false}
  const vin=fin/m,vco=vin*n;
  if(vin<0.95e6||vin>2.1e6)diag('pllin','RCC: the PLL input (source / PLLM) is '+(vin/1e6)+' MHz: it must be 0.95-2.1 MHz (data sheet DS10314: 2 MHz recommended to limit jitter). Change PLLM.');
  if(vco<100e6||vco>432e6)diag('pllvco','RCC: the PLL VCO runs at '+(vco/1e6)+' MHz (input / PLLM x PLLN): it must be 100-432 MHz (RM0383 6.3.2). The PLL may not lock or may be unstable on a real chip.');
  return true};
 const plls=()=>{if(!R.pllon||R.pllrdy)return;const g=++R.gen.pll;if(!T.pllIn())return;   // no input clock yet: locks once its source runs (called again then)
  if(!pllOk())return;after(PLL_T,()=>{if(R.gen.pll===g&&R.pllon&&T.pllIn()){R.pllrdy=1;vosrdy();ready(4)}})};
 const startLsi=()=>{const g=++R.gen.lsi;after(LSI_T,()=>{if(R.gen.lsi===g&&R.lsion){R.lsirdy=1;ready(0)}})};
 const srcReady=s=>s==0?R.hsirdy:s==1?R.hserdy:s==2?R.pllrdy:0;
 const trySwitch=()=>{const sw=R.cfgr&3;if(sw!=R.sws&&sw<3&&srcReady(sw)){T.fire('clockpre');R.sws=sw;clkChanged()}};
 // the regulator's voltage scale: VOS takes effect while the PLL runs; with the PLL off the regulator is in scale 3 (RM0383 5.4.1)
 const vos=()=>R.pllon?((P.cr>>14)&3):1,vosMax=()=>[0,64e6,84e6,100e6][vos()];
 const vosrdy=()=>{P.vosrdy=R.pllrdy?1:0};
 const clkChanged=()=>{T.fire('clock');const f=T.sysclk(),s=T.sysclkHz();
  if(s>100e6)diag('sysmax','RCC: SYSCLK is '+(s/1e6)+' MHz, above the STM32F411\'s 100 MHz maximum (data sheet DS10314). It may run on one board and fail on another.');
  else if(R.sws==2&&f>vosMax())diag('vos','RCC: HCLK is '+(f/1e6)+' MHz but the voltage scale (PWR_CR.VOS = '+((P.cr>>14)&3)+') allows only '+(vosMax()/1e6)+' MHz (scale 3: 64, scale 2: 84, scale 1: 100 MHz; RM0383 5.4.1). Set VOS to 11 (scale 1) with the PLL off, before switching to it.');
  if(T.pclk1()>50e6)after(20e-6,()=>{if(T.pclk1()>50e6)diag('pclk1','RCC: PCLK1 (APB1) is '+(T.pclk1()/1e6)+' MHz, above its 50 MHz maximum: set PPRE1 to divide HCLK by 2 or more (at 100 MHz: /2).')});   // 20 us later: a divider set right after the switch is fine
  if(T.pclk2()>100e6)diag('pclk2','RCC: PCLK2 (APB2) is '+(T.pclk2()/1e6)+' MHz, above its 100 MHz maximum.');
  mcoOut()};
 const usesHsi=()=>R.sws==0||(R.sws==2&&!psrc()),usesHse=()=>R.sws==1||(R.sws==2&&psrc());
 // ---- MCO1 (PA8, AF0) and MCO2 (PC9, AF0): T.mcoHz(k)
 const MP=n=>n<4?1:n-2;
 T.mcoHz=k=>{if(k==1){const s=R.cfgr>>>30,f=s==0?T.sysclkHz():s==1?0:s==2?(R.hserdy?XT:0):(R.pllrdy?T.pllHz():0);return f/MP((R.cfgr>>27)&7)}
  const s=(R.cfgr>>21)&3,f=s==0?(R.hsirdy?16e6:0):s==1?(bd.lserdy?LSE:0):s==2?(R.hserdy?XT:0):(R.pllrdy?T.pllHz():0);return f/MP((R.cfgr>>24)&7)};
 const mcoSent=[undefined,undefined];const mcoOut=()=>{if(!T.host.pwm||!T.pinAFn)return;[[0,8,0],[2,9,1]].forEach(([p,i,k])=>{const on=T.pinAFn(p,i)===0,f=T.mcoHz(k),v=on&&f?0.5:null;if(v===mcoSent[k]||(v===null&&mcoSent[k]===undefined))return;mcoSent[k]=v;T.host.pwm(p,i,v)})};
 T.mcoSync=mcoOut;
 // ---- registers
 const CR=()=>(R.i2srdy<<27)|(R.i2son<<26)|(R.pllrdy<<25)|(R.pllon<<24)|(R.csson<<19)|(R.hsebyp<<18)|(R.hserdy<<17)|(R.hseon<<16)|(R.hsical<<8)|(R.hsitrim<<3)|(R.hsirdy<<1)|R.hsion;
 const AHB1M=0x0060109F,AHB2M=0x80,APB1M=0x10E2C80F,APB2M=0x00177931;
 T.rstFlag=kind=>{pendFlags|=({sys:1<<28,iwdg:1<<29,wwdg:1<<30,pin:0,lpwr:1<<31})[kind]||0;pendFlags|=1<<26};
 const lsiOff=()=>{if(T.lsiBusy&&T.lsiBusy()){diag('lsioff','RCC: LSION cannot be cleared while the independent watchdog runs (it keeps the LSI on).');return}R.lsion=0;R.lsirdy=0;R.gen.lsi++};
 const dbp=()=>!!(P.cr&0x100);
 const bdWr=v=>{if(!dbp()){diag('dbp','RCC: BDCR (the backup domain: LSE, RTC clock) was written while PWR_CR.DBP = 0: the backup domain is write-protected after reset, so the write is ignored. Enable the PWR clock (RCC->APB1ENR bit 28) and set PWR->CR DBP (bit 8) first.');return}
  if(v&0x10000){Object.assign(bd,{lseon:0,lserdy:0,lsebyp:0,lsemod:0,rtcsel:0,rtcen:0,gen:bd.gen+1});T.fire('bdreset');return}
  bd.lsebyp=(v>>2)&1;bd.lsemod=(v>>3)&1;
  if((v&1)&&!bd.lseon){bd.lseon=1;const g=++bd.gen;T.sched(T.cy+Math.round(LSE_T*T.sysclk()),()=>{if(bd.gen===g&&bd.lseon){bd.lserdy=1;ready(1);T.fire('lse')}})}
  else if(!(v&1)&&bd.lseon){bd.lseon=0;bd.lserdy=0;bd.gen++}
  const sel=(v>>8)&3;if(sel&&!bd.rtcsel)bd.rtcsel=sel;else if(sel!==bd.rtcsel)diag('rtcsel','RCC: RTCSEL can be set only once (until a backup domain reset with BDCR.BDRST): the new value was ignored (RM0383 6.3.20).');
  bd.rtcen=(v>>15)&1;T.fire('rtcclk')};
 const BDCR=()=>(bd.rtcen<<15)|(bd.rtcsel<<8)|(bd.lsemod<<3)|(bd.lsebyp<<2)|(bd.lserdy<<1)|bd.lseon;
 const pwrOn=()=>T.clkOn(1,28);
 T.attach({name:'pwr',regions:[[0x40007000,0x40007400]],
  rd(a){if(!pwrOn())return 0;const o=a-0x40007000;return o==0?P.cr&0xEFFF:o==4?(P.wuf|(P.sbf<<1)|((P.bre?1:0)<<3)|(P.ewup<<8)|(P.bre<<9)|((P.vosrdy?1:0)<<14)):0},
  wr(a,n,v){if(!pwrOn()){diag('pwrclk','PWR was written while its clock is off: set RCC->APB1ENR bit 28 (PWREN) first (the write is ignored).');return}const o=a-0x40007000;
   if(o==0){if(v&4)P.wuf=0;if(v&8)P.sbf=0;const old=P.cr;let nv=v&0xEFF3;
    if(R.pllon&&((nv^old)&0xC000)){nv=(nv&~0xC000)|(old&0xC000);diag('vospll','PWR: VOS can be changed only while the PLL is off (RM0383 5.4.1): the new voltage scale was ignored. Set PWR->CR VOS before RCC->CR PLLON.')}
    P.cr=nv}
   else if(o==4){P.ewup=(v>>8)&1;P.bre=(v>>9)&1}},
  reset(){},post(){}});
 // ---- low-power modes
 T.f4Sleep=()=>{if(!(T.scb.scr&4))return 'sleep';
  if(P.cr&2){if(P.wuf)diag('wuf','PWR: Standby was entered with WUF set (clear it with PWR->CR CWUF first): the chip may restart at once.',true);return 'dpd'}
  return 'stop'};
 return{name:'rcc',regions:[[c.base,c.base+0x400]],
  rd(a){const o=a-c.base;switch(o){
   case 0x00:return CR();case 0x04:return R.pllcfgr;case 0x08:return((R.cfgr&~0xC)|(R.sws<<2))>>>0;
   case 0x0C:return((R.cie&0x3F00)|(R.cif&0xBF))>>>0;
   case 0x10:return R.ahb1rst;case 0x14:return R.ahb2rst;case 0x20:return R.apb1rst;case 0x24:return R.apb2rst;
   case 0x30:return R.ahb1;case 0x34:return R.ahb2;case 0x40:return R.apb1;case 0x44:return R.apb2;
   case 0x50:return R.ahb1lp;case 0x54:return R.ahb2lp;case 0x60:return R.apb1lp;case 0x64:return R.apb2lp;
   case 0x70:return BDCR();case 0x74:return(R.csrf|(R.lsirdy<<1)|R.lsion)>>>0;case 0x80:return R.sscgr;case 0x84:return R.plli2s;case 0x8C:return R.dckcfgr}return 0},
  wr(a,n,v){const o=a-c.base;v>>>=0;
   if(n<4){const sh=(a&3)*8,m=(n==1?0xFF:0xFFFF)<<sh;const cur=this.rd(a&~3);v=((cur&~m)|((v<<sh)&m))>>>0;a&=~3}
   switch(a-c.base){
    case 0x00:{R.hsitrim=(v>>3)&31;R.csson=(v>>19)&1;
     if((v&1)&&!R.hsion){R.hsion=1;startHsi()}else if(!(v&1)&&R.hsion){if(usesHsi()||(R.pllon&&!psrc()))diag('hsioff','RCC: HSION cannot be cleared while the HSI is in use (system clock or PLL source).');else{R.hsion=0;R.hsirdy=0;R.gen.hsi++}}
     if(!R.hseon)R.hsebyp=(v>>18)&1;else if(((v>>18)&1)!==R.hsebyp)diag('hsebypon','RCC: HSEBYP can be changed only while the HSE is off (HSEON = 0).');
     if((v&0x10000)&&!R.hseon){R.hseon=1;startHse()}else if(!(v&0x10000)&&R.hseon){if(usesHse())diag('hseoff','RCC: HSEON cannot be cleared while the HSE is in use (system clock or PLL source).');else{R.hseon=0;R.hserdy=0;R.gen.hse++}}
     if((v&0x1000000)&&!R.pllon){R.pllon=1;plls()}else if(!(v&0x1000000)&&R.pllon){if(R.sws==2)diag('plloff','RCC: PLLON cannot be cleared while the PLL is the system clock.');else{R.pllon=0;R.pllrdy=0;R.gen.pll++;vosrdy()}}
     if((v&0x4000000)&&!R.i2son){R.i2son=1;const g=++R.gen.i2s;after(PLL_T,()=>{if(R.gen.i2s===g&&R.i2son){R.i2srdy=1;ready(5)}})}else if(!(v&0x4000000)){R.i2son=0;R.i2srdy=0;R.gen.i2s++}
     break}
    case 0x04:if(R.pllon){diag('pllcfg','RCC: PLLCFGR was written while the PLL is on: the new PLL settings are ignored (RM0383 6.3.2: write it only while PLLON = 0).');break}
     R.pllcfgr=(v&0x0F437FFF)>>>0;break;
    case 0x08:{const old=R.cfgr;R.cfgr=(v&0xFFFFFFF3)>>>0;if(((old^R.cfgr)&0xFCF0))clkChanged();trySwitch();if((old^R.cfgr)&0xFFE00000)mcoOut();break}
    case 0x0C:R.cie=v&0x3F00;R.cif&=~((v>>16)&0xBF);T.level();break;
    case 0x10:{const ch=(R.ahb1rst^v)&AHB1M;R.ahb1rst=v&AHB1M;for(let b=0;b<32;b++)if((ch>>b)&1&&((v>>b)&1))T.unitReset('ahb1',b);break}
    case 0x14:R.ahb2rst=v&AHB2M;break;
    case 0x20:{const ch=(R.apb1rst^v)&APB1M;R.apb1rst=v&APB1M;for(let b=0;b<32;b++)if((ch>>b)&1&&((v>>b)&1))T.unitReset(1,b);break}
    case 0x24:{const ch=(R.apb2rst^v)&APB2M;R.apb2rst=v&APB2M;for(let b=0;b<32;b++)if((ch>>b)&1&&((v>>b)&1))T.unitReset(2,b);break}
    case 0x30:{const ch=R.ahb1^(v&AHB1M);R.ahb1=v&AHB1M;T.fire('clken','ahb1',ch);break}
    case 0x34:R.ahb2=v&AHB2M;break;
    case 0x40:{const ch=R.apb1^(v&APB1M);R.apb1=v&APB1M;T.fire('clken',1,ch);break}
    case 0x44:{const ch=R.apb2^(v&APB2M);R.apb2=v&APB2M;T.fire('clken',2,ch);break}
    case 0x50:R.ahb1lp=v&AHB1M;break;case 0x54:R.ahb2lp=v&AHB2M;break;case 0x60:R.apb1lp=v&APB1M;break;case 0x64:R.apb2lp=v&APB2M;break;
    case 0x70:bdWr(v);break;
    case 0x74:if(v&(1<<24))R.csrf=0;if((v&1)&&!R.lsion){R.lsion=1;startLsi()}else if(!(v&1)&&R.lsion)lsiOff();break;
    case 0x80:R.sscgr=v&0xCFFFFFFF;break;case 0x84:R.plli2s=v&0x70007FFF;break;case 0x8C:R.dckcfgr=v&0x01000000;clkChanged();break}},
  // waking from Standby (an RTC event or the WKUP pin): PWR_CSR SBF and WUF set, no new RCC_CSR reset flag (NUCLEO-F411RE board part 3 P8, P9)
  reset(kind){const csr=R.csrf;fresh();if(kind=='por'||kind=='dpd'){Object.assign(P,{cr:0x8000,wuf:kind=='dpd'?1:0,sbf:kind=='dpd'?1:0,ewup:0,bre:0,vosrdy:0});
    if(kind=='por'){R.csrf=0x0E000000;Object.assign(bd,{lseon:0,lserdy:0,lsebyp:0,lsemod:0,rtcsel:0,rtcen:0,gen:bd.gen+1})}else R.csrf=csr>>>0}
   else R.csrf=(csr|pendFlags)>>>0;pendFlags=0},
  post(){clkChanged()},
  level(){if(R.cif&0x3F)T.irq(c.irq)}}}
