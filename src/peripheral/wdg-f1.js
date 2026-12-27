/* Independent and window watchdogs of the STM32F1 (RM0008 chapters 19 and 20).
   IWDG (0x40003000): clocked by the LSI (40 kHz; real chips 30-60 kHz, data sheet table 26), KR 0xCCCC starts it (it cannot be stopped,
   and it forces the LSI on), 0x5555 opens PR / RLR, 0xAAAA reloads; PR /4../256, RLR 12 bits; a write to PR or RLR takes 5 LSI cycles to
   reach the LSI domain (SR.PVU / RVU stay set meanwhile; another write then is lost). It keeps counting in Stop and Standby. Reaching 0 resets
   the chip (RCC_CSR.IWDGRSTF + PINRSTF; RAM and the backup domain survive).
   WWDG (0x40002C00, clock enable RCC_APB1ENR bit 11): counter T[6:0] counts down every 4096 x 2^WDGTB PCLK1 cycles once WDGA is set (only a
   reset clears WDGA); the chip resets when T6 becomes 0 (0x40 -> 0x3F) or when CR is written while the counter is above the window W; EWI
   gives the early-wakeup interrupt (WWDG_IRQn 0) at 0x40. */
function WdgF1(T,c){
 const I={},W={};
 const freshI=()=>Object.assign(I,{on:0,acc:0,unlock:0,pr:0,rlr:0xFFF,cnt:0xFFF,pvuTo:0,rvuTo:0,pendPr:null,pendRlr:null,lastCy:T.cy,gen:(I.gen||0)+1,due:null});   // gen goes on: an event from before a reset never matches
 const freshW=()=>Object.assign(W,{cr:0x7F,cfr:0x7F,ewif:0,acc:0,lastCy:T.cy,gen:0});
 freshI();freshW();
 const diag=(k,m,n)=>{if(T.diag)T.diag(k,m,n)};
 const LSI=c.lsi||40000,lsiCy=n=>Math.max(1,Math.round(n/LSI*T.sysclk()));
 const lsiRun=()=>!T.lsiOn||T.lsiOn();
 // PR / RLR writes held while the LSI was off go across once it starts (15 us start-up, then 5 LSI cycles)
 const flushPend=()=>{const at=T.cy+Math.round(15e-6*T.sysclk())+lsiCy(5);
  if(I.pendPr!=null){const nv=I.pendPr;I.pendPr=null;I.pvuTo=at;T.sched(at,()=>{isync();I.pr=nv;iplan()})}
  if(I.pendRlr!=null){const nv=I.pendRlr;I.pendRlr=null;I.rvuTo=at;T.sched(at,()=>{I.rlr=nv})}};
 T.lsiBusy=()=>!!I.on;
 // ---- IWDG: the reset comes at a known time; one scheduled event, re-planned at every reload / clock change
 const div=()=>4<<Math.min(6,I.pr);
 const isync=()=>{if(!I.on){I.lastCy=T.cy;return}const dc=T.cy-I.lastCy;I.lastCy=T.cy;if(dc<=0)return;I.acc+=dc/T.sysclk()*LSI/div();const n=Math.floor(I.acc);if(n){I.acc-=n;I.cnt=Math.max(0,I.cnt-n)}};
 // A reload only moves the time-out later, so the event already waiting stays: when it comes early it finds the counter above 0 and plans
 // again. Only an earlier time-out (a shorter PR / RLR, a faster clock) schedules a new event. A program that reloads in a tight loop
 // would otherwise queue one stale event per reload.
 const iplan=()=>{if(!I.on){++I.gen;I.due=null;return}const left=(I.cnt+1-I.acc)*div()/LSI,at=T.cy+Math.max(1,Math.ceil(left*T.sysclk()));
  if(I.due!=null&&I.due<=at&&I.due>T.cy)return;const g=++I.gen;I.due=at;(T.schedExt||T.sched)(at,()=>{if(I.gen!==g)return;I.due=null;isync();if(I.cnt<=0){
   if(T.diag)T.diag('iwdgrst','IWDG: the independent watchdog was not reloaded in time (KR = 0xAAAA): the chip resets (RCC_CSR.IWDGRSTF).',true);T.chipReset(0,'iwdg')}else iplan()})};
 T.hook('clockpre',()=>{isync();wsync()});T.hook('clock',()=>{isync();iplan();wsync();wplan()});
 // ---- WWDG
 const wdiv=()=>4096*(1<<((W.cfr>>7)&3));
 const won=()=>T.clkOn(1,11)&&(W.cr&0x80);
 const wsync=()=>{const dc=T.cy-W.lastCy;W.lastCy=T.cy;if(!won()||dc<=0)return;W.acc+=dc*(T.pclk1()/T.sysclk())/wdiv();let n=Math.floor(W.acc);if(!n)return;W.acc-=n;
  while(n-->0){const t=W.cr&0x7F,nt=(t-1)&0x7F;W.cr=(W.cr&0x80)|nt;if(nt==0x40){W.ewif=1;T.level()}if(!(nt&0x40)){wreset('the counter reached 0x3F (T6 = 0)');return}}};
 const wreset=why=>{if(T.diag)T.diag('wwdgrst','WWDG: '+why+': the chip resets (RCC_CSR.WWDGRSTF).',true);T.chipReset(0,'wwdg')};
 // the next WWDG event (EWI at 0x40 or the reset at 0x3F) at a known time
 const wplan=()=>{const g=++W.gen;if(!won())return;const t=W.cr&0x7F,steps=t>0x40?t-0x40:1,cyc=Math.ceil((steps-W.acc)*wdiv()*T.sysclk()/T.pclk1());
  T.sched(T.cy+Math.max(1,cyc),()=>{if(W.gen!==g)return;wsync();wplan()})};
 return{name:'wdg',regions:[[0x40002C00,0x40003400]],
  rd(a){if(a>=0x40003000){const o=a-0x40003000;isync();return o==4?I.pr:o==8?I.rlr:o==0xC?((T.cy<I.pvuTo?1:0)|(T.cy<I.rvuTo?2:0)):0}
   if(!T.clkOn(1,11))return 0;wsync();const o=a-0x40002C00;return o==0?W.cr:o==4?W.cfr:o==8?W.ewif:0},
  wr(a,n,v){v>>>=0;
   if(a>=0x40003000){const o=a-0x40003000;isync();
    if(o==0){const k=v&0xFFFF;if(k==0xCCCC){if(!I.on){I.on=1;I.cnt=I.rlr;I.acc=0;if(T.forceLsi)T.forceLsi();flushPend()}iplan()}else if(k==0xAAAA){I.cnt=I.rlr;I.acc=0;iplan()}else if(k==0x5555)I.unlock=1;else I.unlock=0;return}
    if(!I.unlock){diag('iwdgkey','IWDG: PR / RLR are write-protected: write 0x5555 to KR first (RM0008 19.3.4).');return}
    // the value crosses into the LSI domain: 5 LSI cycles, and only while the LSI runs (STM32F411: with the LSI off, PVU / RVU stay set until the
    // IWDG is started and the LSI with it; board part 3 W1 waited 2 s)
    if(o==4){if(T.cy<I.pvuTo){diag('pvu','IWDG: PR was written while SR.PVU = 1 (the last value still on its way): the write is lost.');return}const nv=v&7;if(c.lsiGate&&!lsiRun()){I.pvuTo=Infinity;I.pendPr=nv;return}I.pvuTo=T.cy+lsiCy(5);T.sched(I.pvuTo,()=>{isync();I.pr=nv;iplan()});return}
    if(o==8){if(T.cy<I.rvuTo){diag('rvu','IWDG: RLR was written while SR.RVU = 1: the write is lost.');return}const nv=v&0xFFF;if(c.lsiGate&&!lsiRun()){I.rvuTo=Infinity;I.pendRlr=nv;return}I.rvuTo=T.cy+lsiCy(5);T.sched(I.rvuTo,()=>{I.rlr=nv});return}
    return}
   if(!T.clkOn(1,11))return;const o=a-0x40002C00;wsync();
   if(o==0){const t=W.cr&0x7F;if((W.cr&0x80)&&t>(W.cfr&0x7F)){wreset('CR was written while the counter ('+t+') was above the window ('+(W.cfr&0x7F)+')');return}
    W.cr=(W.cr&0x80)|(v&0xFF);W.acc=0;if(!(W.cr&0x40)&&(W.cr&0x80))wreset('it was started with T6 = 0');wplan();return}
   if(o==4){W.cfr=(W.cfr&0x200)|(v&0x3FF);wplan();return}
   if(o==8){if(!(v&1))W.ewif=0;T.level()}},
  reset(kind){freshI();freshW()},
  runsIn:lp=>true,
  unitReset(){freshW()},
  level(){if(W.ewif&&(W.cfr&0x200))T.irq(0)}}}
