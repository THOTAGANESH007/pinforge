/* Power control, backup domain and RTC of the STM32F1 (RM0008 chapters 5, 6, 18 and 7.3.9; times from the data sheet DS5319).
   PWR (0x40007000): CR (LPDS, PDDS, CWUF, CSBF, PVDE, PLS, DBP), CSR (WUF, SBF, PVDO, EWUP). The low-power modes are chosen here (T.f1Sleep):
     Sleep (WFI / WFE), Stop (SLEEPDEEP, PDDS = 0: every clock of the 1.8 V domain stops, RAM and registers stay; any EXTI line wakes it, the
     chip then runs from the HSI, 3.6 us later, 5.4 us with LPDS), Standby (SLEEPDEEP, PDDS = 1: everything but the backup domain is off;
     the WKUP pin (PA0, EWUP) or the RTC alarm restart the chip like a reset, SBF tells it was in Standby; entering it with WUF set is reported).
     PVD: the board's supply is 3.3 V, above every PLS threshold: PVDO = 0.
   Backup domain (survives every reset but a power-on, BDRST or a tamper event): write-protected until PWR_CR.DBP = 1 (with the PWR and BKP
     clocks on). RCC_BDCR (LSEON: the 32.768 kHz crystal starts in 2.5 s (data sheet tSU(LSE), 25 C), LSEBYP, RTCSEL (writable once until
     BDRST), RTCEN, BDRST), BKP_DR1-10, BKP_RTCCR (CAL: removes CAL clock pulses every 2^20, CCO: RTCCLK / 64 on PC13, ASOE / ASOS alarm or
     second pulse on PC13), BKP_CR / BKP_CSR (tamper on PC13: TPE, TPAL, TPIE, TEF / TIF, CTE / CTI; a tamper event clears DR1-10).
   RTC (0x40002800): RTCCLK = LSE, LSI (40 kHz; real chips 30-60 kHz) or HSE / 128; prescaler PRL, divider DIV, counter CNT, alarm ALR;
     SECF / ALRF / OWF with SECIE / ALRIE / OWIE (RTC_IRQn 3), the alarm also on EXTI line 17 (RTC_Alarm_IRQn 41, wakes Stop and Standby).
     As on the chip: PRL / CNT / ALR are written only in configuration mode (CNF = 1) and the write lands when CNF is cleared, taking
     3 RTCCLK cycles (RTOFF = 0 meanwhile; writes then are lost); after a system reset the counter registers read stale values until RSF
     (cleared by software) is set again at the next RTCCLK edge. */
function RtcF1(T,c){
 const B={},P={};T.bkp=B;T.pwrc=P;
 const freshBd=()=>Object.assign(B,{lseon:0,lsebyp:0,lserdy:0,rtcsel:0,rtcen:0,dr:new Uint16Array(10),rtccr:0,cr:0,csr:0,
  crh:0,cnf:0,secf:0,alrf:0,owf:0,rsfGen:0,prl:0x8000,div:0x8000,cnt:0,alr:0xFFFFFFFF,rtoff:1,rsf:0,pend:null,gen:0,acc:0,lastCy:T.cy,lseGen:0,tampLast:-1});
 const freshP=()=>Object.assign(P,{cr:0,wuf:0,sbf:0,ewup:0});
 freshBd();freshP();
 const diag=(k,m,n)=>{if(T.diag)T.diag(k,m,n)};
 const dbp=()=>(P.cr&0x100)&&T.clkOn(1,28);
 const lock=what=>{diag('dbp','The backup domain is write-protected: '+what+' was ignored. Enable the PWR and BKP clocks (RCC->APB1ENR bits 28, 27) and set PWR->CR.DBP (bit 8) first (RM0008 5.4.1).');};
 // ---- RTC clock and counting
 const rtcHz=()=>{if(!B.rtcen)return 0;const s=B.rtcsel;const f=s==1?(B.lserdy?32768:0):s==2?(T.lsiOn&&T.lsiOn()?40000:0):s==3?(T.rcc.hserdy?8e6/128:0):0;return f*(1-(B.rtccr&0x7F)/1048576)};
 const sec=()=>{B.secf=1;if(B.rtccr&0x300)pulse(0x200)};
 const alarm=()=>{B.alrf=1;if(T.extiLine){T.extiLine(17,1);T.extiLine(17,0)}if(T.lp=='dpd'&&(P.cr&2))P.wuf=1;if((B.rtccr&0x300)==0x100)pulse(0x100)};
 // advance the prescaler by n RTCCLK cycles
 const adv=n=>{while(n>0){const step=Math.min(n,B.div+1);B.div-=step;n-=step;if(B.div<0){B.div=B.prl;B.cnt=(B.cnt+1)>>>0;if(B.cnt===0)B.owf=1;sec();if(B.cnt===(B.alr>>>0))alarm();T.level()}}};
 const sync=()=>{const dc=T.cy-B.lastCy;B.lastCy=T.cy;const f=rtcHz();if(dc<=0||!f)return;B.acc+=dc/T.sysclk()*f;const n=Math.floor(B.acc);if(n>0){B.acc-=n;adv(n)}};
 // the next second, alarm and overflow happen at known times: one scheduled event per second keeps flags and interrupts exact
 const plan=()=>{const g=++B.gen,f=rtcHz();if(!f)return;const left=(B.div+1-B.acc)/f;(T.schedExt||T.sched)(T.cy+Math.max(1,Math.ceil(left*T.sysclk())),()=>{if(B.gen!==g)return;sync();plan()})};
 T.hook('clockpre',()=>sync());T.hook('clock',()=>{sync();plan()});   // time is counted in CPU cycles: settle it before the CPU clock changes
 T.rtcAlarm=()=>!!B.alrf;
 // RSF comes back at the next RTCCLK edge (the APB side resynchronises) while the RTC clock runs
 const rsfSoon=()=>{const f=rtcHz();if(!f)return;const g=++B.rsfGen;(T.schedExt||T.sched)(T.cy+Math.max(1,Math.ceil(T.sysclk()/f)),()=>{if(B.rsfGen===g){B.rsf=1;B.snap=null}})};
 // ---- outputs on PC13 (TAMPER-RTC)
 const pulse=bit=>{if(!T.host.pwmEdge)return;T.host.pwmEdge(2,13,1);const at=T.cy+Math.max(1,Math.round(T.sysclk()/(rtcHz()||32768)));(T.schedExt||T.sched)(at,()=>T.host.pwmEdge(2,13,0))};
 const ccoSync=()=>{if(T.host.pwm)T.host.pwm(2,13,(B.rtccr&0x80)&&rtcHz()?0.5:null);if(B.rtccr&0x80)T.rtcCcoHz=rtcHz()/64};
 // ---- tamper pin PC13
 const tamper=()=>{if(!(B.cr&1))return;const v=T.pinIn?T.pinIn(2,13):1,act=(B.cr&2)?0:1;if(B.tampLast>=0&&v===act&&B.tampLast!==v){B.dr.fill(0);B.csr|=0x300;T.level()}B.tampLast=v};
 T.capSamplers=T.capSamplers||[];T.capSamplers.push(tamper);
 // ---- RCC_BDCR (reached through the RCC block)
 T.rccBd={rd:()=>(B.lseon)|(B.lserdy<<1)|(B.lsebyp<<2)|(B.rtcsel<<8)|(B.rtcen<<15)|((B.bdrst?1:0)<<16),
  wr(v){if(!dbp()){lock('a write to RCC->BDCR');return}
   if(v&(1<<16)){sync();freshBd();P.cr=P.cr;B.bdrst=1;return}B.bdrst=0;
   if(!B.lseon)B.lsebyp=(v>>2)&1;
   if((v&1)&&!B.lseon){B.lseon=1;const g=++B.lseGen;if(!B.lsebyp)(T.schedExt||T.sched)(T.cy+Math.round(2.5*T.sysclk()),()=>{if(B.lseGen===g&&B.lseon){B.lserdy=1;if(T.rcc.cie&2)T.rcc.cif|=2;sync();plan();rsfSoon();T.level()}});
    else diag('lsebyp','RCC: LSEBYP is set, but the Blue Pill has a 32.768 kHz crystal on OSC32_IN / OUT (PC14 / PC15), not an external clock: LSERDY never comes.')}
   else if(!(v&1)&&B.lseon){B.lseon=0;B.lserdy=0;B.lseGen++}
   const sel=(v>>8)&3;if(sel&&!B.rtcsel){sync();B.rtcsel=sel}else if(sel!==B.rtcsel)diag('rtcsel','RCC: RTCSEL can be set only once (until a backup domain reset with BDRST): the new value was ignored (RM0008 7.3.9).');
   sync();const en=(v>>15)&1;if(en&&!B.rtcen)rsfSoon();B.rtcen=en;plan();ccoSync()}};
 // ---- PWR + low-power modes
 T.f1Sleep=()=>{if(!(T.scb.scr&4))return 'sleep';
  if(P.cr&2){if(P.wuf)diag('wuf','PWR: Standby was entered with WUF set (clear it with PWR->CR.CWUF first): the chip may restart at once (RM0008 5.3.5).',true);return 'dpd'}
  return 'stop'};
 T.f1Wake=()=>(P.ewup&&T.pinIn&&T.pinIn(0,0))||!!B.alrf;
 const kOf=a=>a<0x40006C00?'rtc':a<0x40007000?'bkp':'pwr';
 return{name:'backup',regions:[[0x40002800,0x40002C00],[0x40006C00,0x40007400]],
  rd(a){const w=kOf(a);
   if(w=='pwr'){if(!T.clkOn(1,28))return 0;const o=a-0x40007000;return o==0?P.cr&0x1F3:o==4?(P.wuf|(P.sbf<<1)|(P.ewup<<8)):0}
   if(w=='bkp'){if(!T.clkOn(1,27))return 0;const o=a-0x40006C00;if(o>=4&&o<=0x28)return B.dr[(o-4)>>2];if(o==0x2C)return B.rtccr;if(o==0x30)return B.cr;if(o==0x34)return B.csr&0x304;return 0}
   const o=a-0x40002800;sync();
   // before RSF is set again after a reset, the APB side still shows the values it held then (RM0008 18.3.3: wait for RSF before reading)
   const sn=!B.rsf&&B.snap?B.snap:B;
   switch(o){case 0:return B.crh;case 4:return B.secf|(B.alrf<<1)|(B.owf<<2)|(B.rsf<<3)|(B.cnf<<4)|(B.rtoff<<5);case 8:case 0xC:return 0;   /* PRL is write-only (RM0008 18.4.3) */
    case 0x10:return (sn.div>>16)&15;case 0x14:return sn.div&0xFFFF;case 0x18:return sn.cnt>>>16;case 0x1C:return sn.cnt&0xFFFF;case 0x20:case 0x24:return 0}return 0},   /* ALR is write-only (18.4.6) */
  wr(a,n,v){const w=kOf(a);v>>>=0;
   if(w=='pwr'){if(!T.clkOn(1,28))return;const o=a-0x40007000;if(o==0){P.cr=v&0x1F3;if(v&4)P.wuf=0;if(v&8)P.sbf=0}
    else if(o==4){const e=(v>>8)&1;if(e&&!P.ewup&&T.pinIn&&T.pinIn(0,0))P.wuf=1;P.ewup=e}return}   // EWUP with WKUP already high: one more wake-up event (RM0008 5.4.2)
   if(w=='bkp'){if(!T.clkOn(1,27))return;if(!dbp()){lock('a write to the BKP registers');return}const o=a-0x40006C00;
    if(o>=4&&o<=0x28)B.dr[(o-4)>>2]=v&0xFFFF;else if(o==0x2C){B.rtccr=v&0x3FF;ccoSync()}else if(o==0x30){B.cr=v&3;B.tampLast=-1;tamper()}else if(o==0x34){B.csr=(B.csr&0x300)|(v&4);if(v&1)B.csr&=~0x100;if(v&2)B.csr&=~0x200;T.level()}return}
   const o=a-0x40002800;sync();
   if(o==4){if(!(v&8)){B.rsf=0;rsfSoon()}if(!(v&1))B.secf=0;if(!(v&2))B.alrf=0;if(!(v&4))B.owf=0;
    if(!dbp()){if((v>>4)&1)lock('setting RTC_CRL.CNF');T.level();return}
    const cnf=(v>>4)&1;if(B.cnf&&!cnf&&B.pend){if(!B.rtoff){diag('rtoff','RTC: a write came while RTOFF = 0 (the previous write still in progress): it was lost. Wait for RTOFF = 1 before each write (RM0008 18.3.4).');B.pend=null}else{const pd=B.pend;B.pend=null;B.rtoff=0;const f=rtcHz()||32768;
      T.sched(T.cy+Math.ceil(3/f*T.sysclk()),()=>{sync();Object.assign(B,pd);B.rtoff=1;plan();T.level()})}}
    B.cnf=cnf;T.level();return}
   if(o==0){B.crh=v&7;T.level();return}
   if(!dbp()){lock('a write to the RTC registers');return}
   if(!B.cnf){diag('rtccnf','RTC: PRL / CNT / ALR were written outside configuration mode (RTC_CRL.CNF = 0): the write is ignored (RM0008 18.3.4).');return}
   const p=B.pend=B.pend||{};const cur=k=>k in p?p[k]:B[k];
   if(o==8)p.prl=((v&15)<<16)|(cur('prl')&0xFFFF);else if(o==0xC)p.prl=(cur('prl')&0xF0000)|(v&0xFFFF);
   else if(o==0x18)p.cnt=(((v&0xFFFF)<<16)|(cur('cnt')&0xFFFF))>>>0;else if(o==0x1C)p.cnt=((cur('cnt')&0xFFFF0000)|(v&0xFFFF))>>>0;
   else if(o==0x20)p.alr=(((v&0xFFFF)<<16)|(cur('alr')&0xFFFF))>>>0;else if(o==0x24)p.alr=((cur('alr')&0xFFFF0000)|(v&0xFFFF))>>>0},
  reset(kind){if(kind=='por'){freshBd();freshP();B.rsf=0;return}
   // the backup domain keeps running through every other reset; the APB side must resynchronise (RSF)
   sync();B.snap={cnt:B.cnt,div:B.div};B.rsf=0;B.cnf=0;B.pend=null;B.rtoff=1;B.lastCy=T.cy;B.gen++;
   const sb=kind=='dpd';freshP();P.sbf=sb?1:0;P.wuf=sb?1:0;
   T.sched(T.cy+1,()=>{plan();rsfSoon()});
   ccoSync()},
  runsIn:lp=>true,
  level(){if(((B.crh&1)&&B.secf)||((B.crh&2)&&B.alrf)||((B.crh&4)&&B.owf))T.irq(3);if((B.csr&4)&&(B.csr&0x200))T.irq(2)}}}
