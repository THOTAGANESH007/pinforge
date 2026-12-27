/* NXP LPC1768: Cortex-M3 core + memory map + System Control (clocking, PLL0, power control, flash timing) + the LPC17xx peripheral set.
   Memory: 512 KB flash at 0, 32 KB local SRAM at 0x10000000, two 16 KB AHB SRAM banks at 0x2007C000 / 0x20080000.
   Like the real chip it only starts user code whose vector table checksum is valid (boot ROM), runs from the 4 MHz IRC after reset and
   gates every peripheral by PCONP. Things that real silicon does silently wrong (flash timing too short for CCLK, unpowered peripherals,
   UART pins not selected ...) are reported through host.diag(msg). opt: {xtal: main oscillator Hz (default 12 MHz)}. */
function LPC1768(host,opt){
 const XT=(opt&&opt.xtal)||12e6;
 const T=new CortexM(host,{flashBase:0,flashSize:0x80000,ramBase:0x10000000,ramSize:0x8000,ramBanks:[{base:0x2007C000,size:0x4000},{base:0x20080000,size:0x4000}],
  periphRanges:[[0x2009C000,0x2009C0A0]],prioBits:5,irqCount:35,cpuid:0x412FC230,ids:{0xE000ED50:0x30,0xE000ED58:0,0xE000ED70:0x01310102},mpu:true,   /* ID_MMFR0 / ID_MMFR2 / ID_ISAR4 as an LPC1768 board reads them (25 Dec 2026, B9, B11, B17) */   // the LPC1768's Cortex-M3 has the 8-region MPU (UM10360 34.4.5)
 
  // an address in the peripheral space that no block answers is a bus error (a BusFault for the CPU); these blocks exist but are not simulated yet
  periphBusErr:true,unmodelled:[[0x40038000,0x4004C000,'CAN (CAN1, CAN2 and the acceptance filter)'],[0x400A8000,0x400AC000,'I2S'],
   [0x400B8000,0x400BC000,'MCPWM (motor control PWM)'],[0x400BC000,0x400C0000,'QEI (quadrature encoder)'],
   [0x50000000,0x50004000,'Ethernet'],[0x5000C000,0x50010000,'USB']]});
 T.xtal=XT;
 const oscStart=()=>{sc.osc=false;const g=++sc.oscGen;T.sched(T.cy+Math.round(T.cclk()*340e-6),()=>{if(sc.oscGen===g&&(sc.scs&0x20)){sc.osc=true;clkUpd()}})};
 // ---- reduced power modes (UM10360 4.8): WFI / WFE with SCR.SLEEPDEEP and PCON PM1:PM0. Sleep: only the core stops. Deep-sleep: the main oscillator
 // and every clock but the IRC and the RTC stop, the PLLs are turned off and disconnected. Power-down: the IRC and the flash too. Deep power-down:
 // everything but the RTC is off; the chip restarts when the RTC alarm comes (or on a reset), RAM is lost, PCON.DPDFLAG tells it was there.
 T.onSleep=()=>{const deep=T.scb.scr&4,pm=sc.pcon&3;let mode='sleep';
  if(!deep){sc.pcon|=1<<8}else if(pm==1){mode='pd';sc.pcon|=1<<10}else if(pm==3){mode='dpd';sc.pcon|=1<<11}else{mode='deep';sc.pcon|=1<<9}
  if(mode!='sleep'){sc.con=sc.conW=0;sc.lock=false;sc.gen++;sc.p1con=sc.p1conW=0;sc.p1lock=false;sc.p1gen++;sc.osc=false;sc.oscGen++}
  return mode};
 const WAKE=[18,19,20,21,17,23,28,33,34];   // EINT0-3 (EINT3 also carries the GPIO interrupts), RTC, BOD, Ethernet wake-on-LAN, USB / CAN activity
 T.wakeOk=e=>{if(!T.lp||e==2)return true;if(T.lp=='dpd')return false;const n=e-16;return WAKE.includes(n)||(n==0&&T.lp=='deep'&&T.periph.some(m=>m.name=='wdt'&&m.runsIn('deep')))};
 T.onWake=lp=>{if(lp=='deep'||lp=='pd'){if(sc.scs&0x20)oscStart();if(lp=='pd')T.adv(Math.round(T.cclk()*60e-6))}};   // Power-down: about 60 us to wake (IRC and flash start)
 T.dpdWake=()=>!!(T.rtcAlarm&&T.rtcAlarm());
 // note = true: a hint that is often fine on purpose (lab checks and tests see it, the page shows only real mistakes)
 const dg={};T.diag=(key,msg,note)=>{if(dg[key])return;dg[key]=1;if(T.host.diag)T.host.diag(msg,!!note)};
 const sc={};const scInit=()=>{for(const k in dg)delete dg[k];if(T.ifl)T.ifl.reset();Object.assign(sc,{oscGen:0,flashcfg:0x303A,conW:0,cfgW:0,con:0,cfg:0,lock:false,gen:0,feed:0,pcon:0,pconp:0x042887DE,cclkcfg:0,usbclk:0,clksrc:0,scs:0,osc:false,pcsel0:0,pcsel1:0,rsid:1,dmareqsel:0,p1conW:0,p1cfgW:0,p1con:0,p1cfg:0,p1lock:false,p1gen:0,p1feed:0,cansleep:0,canwake:0,irctrim:0x97,usbint:0x80000000,clkout:0})};
 const clkUpd=()=>{if(T.clkoutUpd)T.clkoutUpd();T.clkCheck()};
 scInit();T.sc=sc;
 // ---- clocks
 const src=()=>{const s=sc.clksrc&3;return s==0?4e6:s==1?(sc.scs&0x20?XT:0):32768};
 const fcco=()=>{const M=(sc.cfg&0x7FFF)+1,N=((sc.cfg>>16)&0xFF)+1;return 2*M*src()/N};
 const fccoOk=()=>{const f=fcco(),fin=src();return fin>=32e3&&fin<=50e6&&f>=275e6&&f<=550e6};
 const connected=()=>(sc.con&3)==3&&sc.lock;
 T.cclk=()=>{let f=connected()?fcco():src();if(!f)f=4e6;return f/((sc.cclkcfg&255)+1)};
 T.sysclk=T.cclk;
 T.pconp=()=>sc.pconp;
 T.pconpOn=(bit,name)=>{if((sc.pconp>>bit)&1)return true;T.diag('pcon'+bit,name+' was accessed while its power bit PCONP['+bit+'] is 0: the block ignores reads and writes. Set the bit in LPC_SC->PCONP first.');return false};
 const pdiv=(reg,sh)=>[4,1,2,8][((reg>>sh)&3)];
 // A CPU read of an APB register (0x40000000-0x400FFFFF) waits for the peripheral's clock: measured on an LPC1768 board (26 Dec 2026, tests/hw-validation
 // board2_1.txt M1-M25): 16 reads of Timer0 TC or SSP0 SR took 168 / 232 / 392 cycles with PCLK = CCLK / CCLK/2 / CCLK/4, against 19 for RAM and 26 for the
 // AHB GPIO. APB_EXTRA is what a read costs on top of a plain load, by PCLK divider. Writes are buffered and cost nothing extra here (not measured).
 // At CCLK = 100 MHz (27 Dec 2026, two runs: board3_1.txt / board3_2.txt N501-N504) 163-168 / 163-227 / 375-387 / 647: the same within the
 // run-to-run spread (the phase of PCLK against the reads), and PCLK = CCLK/8 costs 38 more.
 const APB_EXTRA={1:8,2:12,4:22,8:38};
 const APB_SEL=(()=>{const t={},P0=0,P1=32;   // 16 KB slot -> PCLKSEL register (0 or 1) * 32 + bit position
  Object.assign(t,{0:P0+0,1:P0+2,2:P0+4,3:P0+6,4:P0+8,6:P0+12,7:P0+14,8:P0+16,9:P0+18,10:P1+2,11:P1+0,12:P0+20,13:P0+24,14:P0+30,15:P0+30,16:P0+26,17:P0+26,18:P0+28,23:P1+6,
   34:P1+10,35:P0+22,36:P1+12,37:P1+14,38:P1+16,39:P1+18,40:P1+20,42:P1+22,44:P1+26,46:P1+30,47:P1+0,63:P1+28});return t})();
 T.busRd=a=>{if(a<0x40000000||a>=0x40100000)return;const f=APB_SEL[(a-0x40000000)>>>14];const d=f===undefined?4:pdiv(f>=32?sc.pcsel1:sc.pcsel0,f&31);for(let r=APB_EXTRA[d];r>0;r-=4)T.adv(r<4?r:4)};   // in steps of 4 cycles, so that timers and PWM see the time pass as finely as with short instructions
 // ---- flash accelerator timing (UM10360 chapter 5; measured on an LPC1768 board, 27 Dec 2026: tests/hw-validation/board3_1.txt N100-N176, N400-N411).
 // A flash line is 16 bytes; reading one takes FLASHTIM + 1 CPU clocks and the flash reads one line at a time. The accelerator keeps eight 128-bit
 // lines (instructions and data, the most recently used). Entering a line starts reading the next one (prefetch), so straight code of 16-bit
 // instructions never waits, 32-bit code waits when a line takes longer than its 4 instructions, a jump to a line that is not kept waits for it,
 // and a loop inside the kept lines runs at full speed. A load from flash takes 2 cycles, or until its line arrives. An interrupt reads its vector
 // from flash and then the handler's first line. The model is the core's T.flashTiming (cortex-m.js).
 T.flashTiming({line:16,bufs:()=>8,ahead:2,waits:()=>((sc.flashcfg>>>12)&15)+1,prefetch:()=>true});
 const checkSpeed=()=>{const f=T.cclk(),tim=(sc.flashcfg>>12)&15,max=[20,40,60,80,100,120][Math.min(tim,5)]*1e6;
  if(f>100e6)T.diag('cclkmax','CCLK is '+(f/1e6)+' MHz: the LPC1768 is specified up to 100 MHz');
  else if(f>max)T.diag('flashtim','CCLK is '+(f/1e6)+' MHz but FLASHCFG.FLASHTIM='+tim+' allows only '+(max/1e6)+' MHz: set FLASHTIM before raising the clock (4 for up to 100 MHz). Real silicon may misbehave, more often when warm.')};
 const apply=()=>{const wasOn=sc.con&1,oldCfg=sc.cfg,oldSrc=sc.clksrc;sc.con=sc.conW;sc.cfg=sc.cfgW;
  // lock is only lost when PLL0 is switched off or reconfigured; changing just the connect bit keeps it
  if(!(sc.con&1)){sc.lock=false;sc.gen++}else if(!wasOn||oldCfg!==sc.cfg){sc.lock=false;sc.gen++;sc.pend=true}else sc.pend=false;
  const g=sc.gen;
  if((sc.con&1)&&sc.pend){if(!fccoOk()){T.diag('pllrange','PLL0 is configured for Fcco = '+(fcco()/1e6)+' MHz from '+(src()/1e6)+' MHz: it must be 275-550 MHz (and the input 32 kHz-50 MHz), so PLL0 never locks');}
   // lock about 45 us after enabling; then PLOCK reads 0 again for about 13 us, starting 21 us after it was first set, and stays 1 from then on (an LPC1768 board,
   // 25 Dec 2026, Q11-Q46: the edges at 4 MHz were 172-208 / 256-292 / 307-343 cycles, the same in all four starts). The PLL itself stays locked: connecting during the dip works (P4).
   // On the chip the dip does not come every time (board 26 Dec 2026, M51-M80: 5 of 10 starts, 13 us after lock for 11 us); the model always shows it, so code that waits for PLOCK is tested against it.
   else{const hz=T.cclk();T.sched(T.cy+Math.round(hz*45e-6),()=>{if(sc.gen===g&&(sc.con&1)){sc.lock=true;sc.dip=false;checkSpeed();clkUpd();
    T.sched(T.cy+Math.round(T.cclk()*21e-6),()=>{if(sc.gen===g)sc.dip=true});T.sched(T.cy+Math.round(T.cclk()*34e-6),()=>{if(sc.gen===g)sc.dip=false})}})}}
  if((sc.con&2)&&!(sc.con&1))T.diag('pllconn','PLL0 connect was set without enabling PLL0 (PLL0CON bit 0)');
  checkSpeed()};
 // PLL1 (the USB clock PLL, UM10360 4.6): only its registers and lock bit matter here (USB is not modelled), but the standard CMSIS SystemInit()
 // (Keil's default project) waits for PLOCK1, so without it such programs hang. Input = main oscillator (10-25 MHz), M = MSEL1 + 1, P = 2^PSEL1,
 // Fcco = Fosc x M x 2 x P must be 156-320 MHz, output Fosc x M (48 MHz for USB). Lock time: 50 us as PLL0 (not checked on a board).
 const apply1=()=>{const was=sc.p1con&1,oldCfg=sc.p1cfg;sc.p1con=sc.p1conW;sc.p1cfg=sc.p1cfgW;
  if(!(sc.p1con&1)){sc.p1lock=false;sc.p1gen++;return}
  if(was&&oldCfg===sc.p1cfg)return;
  sc.p1lock=false;const g=++sc.p1gen,M=(sc.p1cfg&31)+1,P=1<<((sc.p1cfg>>5)&3),fin=(sc.scs&0x20)&&sc.osc?XT:0,f=fin*M*2*P;
  if(!fin){T.diag('pll1src','PLL1 (USB PLL) was enabled but the main oscillator is not running (SCS.OSCEN / OSCSTAT): PLL1 only runs from the main oscillator, so it never locks');return}
  if(fin<10e6||fin>25e6||f<156e6||f>320e6){T.diag('pll1range','PLL1 is configured for Fcco = '+(f/1e6)+' MHz from '+(fin/1e6)+' MHz: it must be 156-320 MHz (input 10-25 MHz), so PLL1 never locks');return}
  T.sched(T.cy+Math.round(T.cclk()*50e-6),()=>{if(sc.p1gen===g&&(sc.p1con&1)){sc.p1lock=true;clkUpd()}})};
 T.attach({name:'sc',regions:[[0x400FC000,0x400FD000]],
  rd(a){const o=a-0x400FC000;
   switch(o){case 0x000:return sc.flashcfg;case 0x080:return sc.con;case 0x084:return sc.cfg;
    case 0x088:return(sc.cfg&0x7FFF)|((sc.cfg&0xFF0000))|((sc.con&1)<<24)|((sc.con&3)==3?1<<25:0)|(sc.lock&&!sc.dip?1<<26:0);
    case 0x0A0:return sc.p1con;case 0x0A4:return sc.p1cfg;case 0x0A8:return(sc.p1cfg&0x7F)|((sc.p1con&1)<<8)|((sc.p1con&3)==3?1<<9:0)|(sc.p1lock?1<<10:0);
    case 0x0C0:return sc.pcon;case 0x0C4:return sc.pconp;case 0x104:return sc.cclkcfg;case 0x108:return sc.usbclk;case 0x10C:return sc.clksrc;
    case 0x140:case 0x148:case 0x14C:return T.eintRd(o);case 0x180:return sc.rsid;case 0x1A0:return(sc.scs&0x3F)|(sc.osc?0x40:0);
    case 0x1A8:return sc.pcsel0;case 0x1AC:return sc.pcsel1;case 0x1C4:return sc.dmareqsel;
    case 0x110:return sc.cansleep;case 0x114:return sc.canwake;case 0x1A4:return sc.irctrim;case 0x1C0:return sc.usbint;case 0x1C8:return sc.clkout|((sc.clkout&0x100)?0x200:0)}return 0},
  wr(a,n,v){this.wr0(a,n,v);T.clkCheck()},   // CCLKCFG, CLKSRCSEL, the PLL feed ... may change the CPU clock
  wr0(a,n,v){const o=a-0x400FC000;
   if(o==0x08C){v&=255;sc.p1feed=0;if(v==0xAA)sc.feed=1;else{if(v==0x55&&sc.feed)apply();sc.feed=0}return}
   if(o==0x0AC){v&=255;sc.feed=0;if(v==0xAA)sc.p1feed=1;else{if(v==0x55&&sc.p1feed)apply1();sc.p1feed=0}return}
   sc.feed=0;sc.p1feed=0;
   switch(o){case 0x000:sc.flashcfg=v;checkSpeed();break;case 0x080:sc.conW=v&3;break;case 0x084:sc.cfgW=v&0xFF7FFF;break;case 0x0A0:sc.p1conW=v&3;break;case 0x0A4:sc.p1cfgW=v&0x7F;break;
    case 0x0C0:sc.pcon=((v&0x1F)|(sc.pcon&0xF00&~v))>>>0;if((v&3)==2)T.diag('pcon10','PCON PM1:PM0 = 10 is reserved (UM10360 table 45: "should not be used"): use 00 (Sleep / Deep-sleep), 01 (Power-down) or 11 (Deep power-down).');break;/* SMFLAG..DPDFLAG: write 1 to clear */case 0x0C4:sc.pconp=v>>>0;if(T.capAll)T.capAll();T.level();break;
    case 0x104:sc.cclkcfg=v&255;checkSpeed();break;case 0x108:sc.usbclk=v;break;
    case 0x10C:if((sc.con&1)||(sc.con&2))T.diag('clksrc','CLKSRCSEL changed while PLL0 is enabled: disable and disconnect PLL0 first');
     // UM10360 SCS: OSCSTAT = 0 "the main oscillator is not ready to be used as a clock source". The model then runs on as if it were ready (on a
     // board the clock is missing or unstable until it starts, and a program that waits for PLOCK usually gets away with it), so it is reported.
     if((v&3)==1&&!sc.osc)T.diag('oscstat',(sc.scs&0x20?'CLKSRCSEL selects the main oscillator while it is still starting (SCS.OSCSTAT = 0)':'CLKSRCSEL selects the main oscillator but it is not enabled (SCS.OSCEN = 0)')+': UM10360 says OSCSTAT = 0 means it "is not ready to be used as a clock source". Set SCS.OSCEN, wait for SCS.OSCSTAT, then set CLKSRCSEL.');
     sc.clksrc=v&3;break;
    case 0x140:case 0x148:case 0x14C:T.eintWr(o,v);break;case 0x180:sc.rsid&=~v;break;
    case 0x1A0:{const was=sc.scs&0x20;sc.scs=v&0x3F;if((v&0x20)&&!was)oscStart();else if(!(v&0x20))sc.osc=false;clkUpd();break}
    case 0x1A8:sc.pcsel0=v>>>0;break;case 0x1AC:sc.pcsel1=v>>>0;break;case 0x1C4:sc.dmareqsel=v&255;T.level();break;
    // CAN sleep / wake flags (UM10360 16.7.17-18): write 1 to clear; set only by a CAN controller in sleep mode (CAN is not modelled, so they stay 0)
    case 0x110:sc.cansleep&=~(v&6);break;case 0x114:sc.canwake&=~(v&6);break;
    case 0x1A4:sc.irctrim=v&255;T.diag('irctrim','IRCTRIM (0x400FC1A4) was written. It is in NXP\'s LPC17xx.h but UM10360 does not describe it, so what it does on the chip is not documented (on the older LPC23xx it trims the 4 MHz IRC). The simulator only stores the value; the IRC stays at 4 MHz.');break;
    case 0x1C0:sc.usbint=(sc.usbint&0x7FFFFFFF)|(v&0x80000000);break;   // USBIntSt: only EN_USB_INTS (bit 31) is writable
    case 0x1C8:{sc.clkout=v&0x1FF;const sel=v&15,dv=((v>>4)&15)+1;
     if(sel>4)T.diag('clkoutsel','CLKOUTCFG CLKOUTSEL = '+sel+' is reserved (UM10360 table 47: "do not use these settings"): CLKOUT gives no clock. Use 0 cclk, 1 main oscillator, 2 IRC, 3 USB clock or 4 RTC oscillator.');
     else if(v&0x100){const f=T.clkoutHz();
      if(sel==0&&f>50e6)T.diag('clkoutfast','CLKOUT gives the CPU clock at '+(f/1e6)+' MHz: UM10360 4.10.1 says that above about 50 MHz the output must be divided (CLKOUTDIV, bits 7:4) so the pin can switch with reasonable logic levels.');
      if(!f)T.diag('clkoutoff','CLKOUT is enabled but its source ('+['','the main oscillator','','the USB clock'][sel]+') is not running, so the pin stays low.')}
     clkUpd();break}}},
  reset(kind){const rs=sc.rsid;scInit();if(kind=='dpd')sc.pcon|=1<<11;   // woken from Deep power-down: PCON.DPDFLAG
   if(kind!='por'){sc.rsid=(rs|T.rsidPend|(kind=='sys'?16:0))&0x1F;   // RSID keeps its bits through a chip reset and gains the cause; a system reset (SYSRESETREQ) sets bit 4 (LPC1768 board, 25 Dec 2026: RSID = 16, B33; not in UM10360 rev 2)
   if(kind=='wdt'&&!wdtNoted){wdtNoted=true;if(T.host.diag)T.host.diag('The watchdog timed out and reset the chip (RSID bit 2 = WDTR; WDMOD reads 0 again, WDTOF too): the program starts again from the beginning; RAM and the RTC keep their contents.')}}
   else wdtNoted=false;T.rsidPend=0},
  post(){}});
 // a reset from inside the chip (watchdog): done between instructions; bit = the RSID bit of the cause
 let wdtNoted=false;T.rsidPend=0;T.chipReset=(bit,kind)=>{T.rsidPend|=bit;if(!T.resetReq)T.resetReq=kind};
 // ---- boot ROM: user code runs only if the sum of the first eight vectors is zero
 T.attach({name:'boot',regions:[],reset(){},post(){let s=0;for(let i=0;i<8;i++)s=(s+T.rd32(4*i))>>>0;
  if(s!==0)T.halted='Boot ROM: the vector table checksum is invalid (the sum of vectors 0-7 must be 0), so the real chip would stay in its ISP bootloader and never start this program. Rebuild with PinForge, or run toolchain/lpc-checksum.js on the .bin.'}});
 // ---- DMA request lines (UM10360 table 'DMA connections'): 0-4 SSP0 TX / RX, SSP1 TX / RX, ADC; 5-6 I2S (not modelled); 7 DAC; 8-15 UART TX / RX or timer MAT0 / MAT1 chosen by SC.DMAREQSEL. The peripherals put their request sources on these lines.
 T.afAn=[];T.pinAn=(p,i)=>{for(const f of T.afAn){const v=f(p,i);if(v!=null)return v}return null};   // analog levels that a peripheral drives on a pin (the DAC)
 T.dmaSrc=Array.from({length:16},(_,i)=>i<8?null:[null,null]);T.dmaPut=(line,src,alt)=>{if(line<8)T.dmaSrc[line]=src;else T.dmaSrc[line][alt||0]=src};
 // ---- peripherals
 const on=(bit,name)=>(k,quiet)=>quiet?((sc.pconp>>bit[k])&1)!=0:T.pconpOn(bit[k],name+k);
 T.attach(GpioLpc17(T,{fio:0x2009C000,pincon:0x4002C000,gpioint:0x40028080,irq:21,eintIrq:[18,19,20,21]}));
 const UTX=[[[0,2,1]],[[0,15,1],[2,0,2]],[[0,10,1],[2,8,2]],[[0,0,2],[0,25,3],[4,28,3]]],URX=[[[0,3,1]],[[0,16,1],[2,1,2]],[[0,11,1],[2,9,2]],[[0,1,2],[0,26,3],[4,29,3]]];
 UTX.forEach((l,k)=>l.forEach(([p,i,f])=>T.afOut.set(p+'.'+i+'.'+f,2)));
 [[0,27,1],[0,28,1],[0,0,3],[0,1,3],[0,19,3],[0,20,3],[0,10,2],[0,11,2]].forEach(([p,i,f])=>T.afOut.set(p+'.'+i+'.'+f,3));   // SDA0 SCL0 SDA1 SCL1 (two pairs) SDA2 SCL2: open drain
 const UMOD={cts:[[0,17,1],[2,2,2]],dcd:[[0,18,1],[2,3,2]],dsr:[[0,19,1],[2,4,2]],ri:[[0,21,1],[2,6,2]],dtr:[[0,20,1],[2,5,2]],rts:[[0,22,1],[2,7,2]]};   // UART1 modem lines (PINSEL tables 80 and 84)
 [...UMOD.dtr,...UMOD.rts].forEach(([p,i,f])=>T.afOut.set(p+'.'+i+'.'+f,2));
 const ub=[3,4,24,25];
 T.attach(UartLpc17(T,{base:[0x4000C000,0x40010000,0x40098000,0x4009C000],irq:[5,6,7,8],pbit:ub,tx:UTX,rx:URX,
  dma:[[8,9],[10,11],[12,13],[14,15]],on:on(ub,'UART'),modemK:1,modem:UMOD,div:k=>k==0?pdiv(sc.pcsel0,6):k==1?pdiv(sc.pcsel0,8):k==2?pdiv(sc.pcsel1,16):pdiv(sc.pcsel1,18)}));
 T.attach(AdcLpc17(T,{base:0x40034000,irq:22,dma:4,on:q=>q?((sc.pconp>>12)&1)!=0:T.pconpOn(12,'ADC'),div:()=>pdiv(sc.pcsel0,24),pins:[[0,23,1],[0,24,1],[0,25,1],[0,26,1],[1,30,3],[1,31,3],[0,3,2],[0,2,2]]}));
 // ---- CLKOUT on P1.27 (function 1): the selected clock divided by CLKOUTDIV + 1. The pin is shown at 50 % (its average); T.clkoutHz() gives the frequency.
 {const usbClk=()=>{if((sc.p1con&3)==3&&sc.p1lock)return((sc.scs&0x20)&&sc.osc?XT:0)*((sc.p1cfg&31)+1);if(sc.lock&&(sc.con&1))return fcco()/((sc.usbclk&15)+1);return 0};
  const srcHz=()=>{const s=sc.clkout&15;return s==0?T.cclk():s==1?(sc.osc?XT:0):s==2?4e6:s==3?usbClk():s==4?32768:0};
  T.clkoutHz=()=>(sc.clkout&0x100)?srcHz()/(((sc.clkout>>4)&15)+1):0;
  T.afOut.set('1.27.1',2);
  T.afLv.push((p,i,f)=>{if(p!=1||i!=27||f!=1)return null;const hz=T.clkoutHz();return hz?Math.floor(T.cy*2*hz/T.cclk())&1:0});
  let sent;T.clkoutUpd=()=>{const v=T.pinFn(1,27)===1?(T.clkoutHz()>0?0.5:0):null;if(v===sent)return;const was=sent;sent=v;if(T.host.pwm&&(v!==null||was!==undefined))T.host.pwm(1,27,v)}}
 const ib=[7,19,26];
 T.attach(I2cLpc17(T,{base:[0x4001C000,0x4005C000,0x400A0000],irq:[10,11,12],pbit:ib,on:on(ib,'I2C'),div:k=>k==0?pdiv(sc.pcsel0,14):k==1?pdiv(sc.pcsel1,6):pdiv(sc.pcsel1,20)}));
 const sb=[21,10];
 T.attach(SspLpc17(T,{base:[0x40088000,0x40030000],irq:[14,15],dma:[[0,1],[2,3]],pbit:sb,on:on(sb,'SSP'),div:k=>k==0?pdiv(sc.pcsel1,10):pdiv(sc.pcsel0,20),
  sck:[[[0,15,2],[1,20,3]],[[0,7,2],[1,31,2]]],ssel:[[[0,16,2],[1,21,3]],[[0,6,2]]],miso:[[[0,17,2],[1,23,3]],[[0,8,2]]],mosi:[[[0,18,2],[1,24,3]],[[0,9,2]]]}));
 // legacy SPI (SPI0): PCONP bit 8 (on after reset), PCLKSEL0 bits 17:16, IRQ 13; RIT: PCONP bit 16 (off after reset), PCLKSEL1 bits 27:26, IRQ 29
 T.attach(SpiLpc17(T,{base:0x40020000,irq:13,on:q=>q?((sc.pconp>>8)&1)!=0:T.pconpOn(8,'SPI'),div:()=>pdiv(sc.pcsel0,16)}));
 T.attach(RitLpc17(T,{base:0x400B0000,irq:29,on:q=>q?((sc.pconp>>16)&1)!=0:T.pconpOn(16,'RIT'),div:()=>pdiv(sc.pcsel1,26)}));
 const MATP0=[[[[1,28,3],[3,25,2]],[[1,29,3],[3,26,2]],[],[]],[[[1,22,3]],[[1,25,3]],[],[]],[[[0,6,3],[4,28,2]],[[0,7,3],[4,29,2]],[[0,8,3]],[[0,9,3]]],[[[0,10,3]],[[0,11,3]],[],[]]];
 const tb=[1,2,22,23];
 // capture inputs CAPk.0 / CAPk.1 (UM10360 pin tables, function 3)
 const CAPP=[[[[1,26,3]],[[1,27,3]]],[[[1,18,3]],[[1,19,3]]],[[[0,4,3]],[[0,5,3]]],[[[0,23,3]],[[0,24,3]]]];
 T.attach(TimerLpc17(T,{base:[0x40004000,0x40008000,0x40090000,0x40094000],irq:[1,2,3,4],dma:[[8,9],[10,11],[12,13],[14,15]],pbit:tb,on:on(tb,'Timer'),mat:MATP0,cap:CAPP,
  div:k=>k==0?pdiv(sc.pcsel0,2):k==1?pdiv(sc.pcsel0,4):k==2?pdiv(sc.pcsel1,12):pdiv(sc.pcsel1,14)}));
 T.attach(DacLpc17(T,{base:0x4008C000,dma:7,div:()=>pdiv(sc.pcsel0,22)}));
 // ---- GPDMA: the AHB bus master that moves data between memory and the peripherals above (PCONP bit 29, IRQ 26)
 T.attach(GpdmaLpc17(T,{base:0x50004000,irq:26,sel:()=>sc.dmareqsel,on:q=>q?((sc.pconp>>29)&1)!=0:T.pconpOn(29,'GPDMA')}));
 // ---- PWM1 and the timer match outputs: pins that a peripheral drives, and a refresh when a pin function (PINSEL) changes
 const PWMP={1:[[2,0,1],[1,18,2]],2:[[2,1,1],[1,20,2]],3:[[2,2,1],[1,21,2]],4:[[2,3,1],[1,23,2]],5:[[2,4,1],[1,24,2]],6:[[2,5,1],[1,26,2]]};
 const MATP=MATP0;
 Object.values(PWMP).forEach(l=>l.forEach(([p,i,f])=>T.afOut.set(p+'.'+i+'.'+f,2)));
 MATP.forEach(t=>t.forEach(l=>l.forEach(([p,i,f])=>T.afOut.set(p+'.'+i+'.'+f,2))));
 T.attach(WdtLpc17(T,{base:0x40000000,irq:0,pclk:()=>T.cclk()/pdiv(sc.pcsel0,0)}));
 T.attach(RtcLpc17(T,{base:0x40024000,irq:17,pbit:9}));
 T.attach(PwmLpc17(T,{base:0x40018000,irq:9,pbit:6,on:()=>T.pconpOn(6,'PWM1'),div:()=>pdiv(sc.pcsel0,12),pins:PWMP,cap:[[[1,28,2],[2,6,1]],[[1,29,2]]]}));
 // the capture inputs look at their pins whenever the host reports a pin change, the pin functions change or a block is powered on
 {const sp=T.setPin,capAll=()=>{for(const f of T.capSamplers||[])f()};T.setPin=function(){sp();capAll()};T.pinSelChanged=capAll;T.capAll=capAll}
 {const gs=T.gpioSync;T.gpioSync=function(p){gs(p);if(T.matSync)T.matSync();if(T.pwm1Sync)T.pwm1Sync();if(T.uartSync)T.uartSync();if(T.clkoutUpd)T.clkoutUpd()}}
 return T}
