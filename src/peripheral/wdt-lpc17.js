/* LPC17xx watchdog timer (UM10360 chapter 28). Registers: WDMOD 0x00 (byte), WDTC 0x04, WDFEED 0x08 (byte, write only), WDTV 0x0C (read only), WDCLKSEL 0x10.
   - WDMOD: bit 0 WDEN and bit 1 WDRESET are set-only (writing 0 does nothing; only a reset clears them); bit 2 WDTOF (time-out flag) is cleared by writing 0
     and survives a watchdog reset (only a power-on / external reset clears it); bit 3 WDINT is read-only and only a reset clears it, so after a time-out in
     interrupt mode the WDT interrupt stays requested: the manual says to disable it in the NVIC once it is serviced.
   - The counter counts down once every 4 WDCLK; it starts only after WDEN is set AND a feed (0xAA then 0x55 to WDFEED) is done; a feed reloads it from WDTC.
     It times out when it would go below 0 (so (WDTC + 1) x 4 WDCLK periods): WDTOF is set, then a chip reset if WDRESET, otherwise WDINT + interrupt and the
     counter starts again from WDTC.
   - WDTC writes below 0xFF give 0xFF. WDCLKSEL bits 1:0: 0 = internal RC (4 MHz), 1 = the watchdog's peripheral clock (PCLKSEL0 bits 1:0), 2 = RTC oscillator
     (32.768 kHz), 3 = reserved; bit 31 WDLOCK (set-only) freezes bits 1:0.
   - After 0xAA is written to WDFEED, any other access to a WDT register than writing 0x55 to WDFEED is a feed error: once the watchdog runs, it times out at
     once (reset or interrupt as above); before that, feed errors are ignored.
   Not checked on a board yet (tests/hw-validation lines H*): the counter restarting from WDTC after an interrupt-mode time-out, a feed error setting WDTOF
   like a time-out, and whether the counter runs before the first feed (modelled: no). The real WDTV read lags a few clocks (not modelled).
   cfg: {base, irq, pclk: ()=>Hz of PCLK_WDT}. The chip provides T.chipReset(cause bit for RSID). */
function WdtLpc17(T,c){
 const w={};
 const fresh=kept=>Object.assign(w,{mod:kept&4,tc:0xFF,tv:0xFF,sel:0,run:false,aa:false,acc:0});
 fresh(0);
 const hz=()=>[4e6,c.pclk(),32768,0][w.sel&3];
 const timeout=()=>{w.mod|=4;
  if(w.mod&2){T.chipReset(4,'wdt');return}
  w.mod|=8;w.tv=w.tc;w.acc=0;T.irq(c.irq)};
 const feedErr=()=>{if(w.aa){w.aa=false;if(w.run){T.diag('wdtfeederr','Watchdog feed error: after 0xAA was written to WDFEED, another watchdog register was accessed before 0x55. On the chip this times the watchdog out at once (reset or interrupt). Write 0xAA and 0x55 back to back, with interrupts disabled.');timeout()}}};
 return{name:'wdt',regions:[[c.base,c.base+0x1000]],
  runsIn:lp=>lp=='deep'&&(w.sel&3)==0,   // UM10360 4.8.8: in Deep-sleep the watchdog keeps running (and can wake the chip) only when clocked by the IRC
  rd(a,n){const o=a&0xFFF;if(o!=8&&!T.peeking)feedErr();
   const v=o==0?w.mod:o==4?w.tc:o==0xC?w.tv:o==0x10?w.sel:0;return n==1?v&255:n==2?v&0xFFFF:v>>>0},
  wr(a,n,v){const o=a&0xFFF;
   if(o==8){v&=255;if(w.aa&&v==0x55){w.aa=false;w.tv=w.tc;w.acc=0;if(w.mod&1)w.run=true;return}
    if(w.aa){feedErr();return}if(v==0xAA)w.aa=true;return}
   feedErr();
   if(o==0){w.mod=(w.mod&(3|8))|(v&3)|(w.mod&v&4)}   // WDEN / WDRESET set-only, WDTOF cleared by a 0, WDINT read-only
   else if(o==4){v>>>=0;w.tc=v<0xFF?0xFF:v;if(v<0xFF)T.diag('wdtmin','WDTC = '+v+' is below the minimum: the watchdog uses 0xFF (255) instead')}
   else if(o==0x10){if(!(w.sel>>>31)){w.sel=(v&0x80000003)>>>0;if((v&3)==3)T.diag('wdtsel','WDCLKSEL bits 1:0 = 3 is reserved: use 0 (internal RC), 1 (PCLK) or 2 (RTC oscillator)')}}},
  tick(cyc){if(!w.run)return;const f=hz();if(!f)return;
   w.acc+=cyc*f/(4*T.cclk());if(w.acc<1)return;let k=Math.floor(w.acc);w.acc-=k;
   while(k>0){if(k<=w.tv){w.tv-=k;return}k-=w.tv+1;timeout();if(w.mod&2)return}},
  reset(kind){fresh(kind=='por'?0:w.mod)},   // WDTOF is kept by any reset other than power-on (the model has no external reset pin)
  level(){if(w.mod&8)T.irq(c.irq)}}}
