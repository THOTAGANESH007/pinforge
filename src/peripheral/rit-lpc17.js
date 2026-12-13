/* LPC17xx Repetitive Interrupt Timer (UM10360 chapter 22): a 32-bit counter on PCLK_RIT that sets RITINT when (RICOUNTER & ~RIMASK) equals
   (RICOMPVAL & ~RIMASK) ("a 1 in RIMASK forces a compare on that bit": the bit is left out of the comparison), and clears to 0 on that clock when
   RITENCLR is set, so the period is RICOMPVAL + 1 clocks. Registers: RICOMPVAL 0x00 (reset 0xFFFFFFFF), RIMASK 0x04 (0), RICTRL 0x08 (RITINT 0 write 1
   to clear, RITENCLR 1, RITENBR 2, RITEN 3; reset 0xC: enabled), RICOUNTER 0x0C (0, writable). Interrupt: RIT_IRQn (29) while RITINT is set.
   Power: PCONP bit 16 (PCRIT, off after reset); clock: PCLKSEL1 bits 27:26. RITENBR (halt while the debugger halts the core): nothing to do here.
   NOT YET CHECKED ON A REAL BOARD: the exact period with RITENCLR (RICOMPVAL + 1 clocks, as the timers' match reset) and whether RICOUNTER reads
   RICOMPVAL for one clock before it clears (board lines J1-J6). */
function RitLpc17(T,c){
 const r={cmp:0xFFFFFFFF,mask:0,ctrl:0xC,cnt:0,acc:0};
 const hit=()=>(((r.cnt^r.cmp)&~r.mask)>>>0)===0;
 return{name:'rit',regions:[[c.base,c.base+0x1000]],
  rd(a){if(!c.on())return 0;const o=a-c.base;return o==0?r.cmp:o==4?r.mask:o==8?r.ctrl:o==0xC?r.cnt:0},
  wr(a,n,v){if(!c.on())return;const o=a-c.base;v>>>=0;
   if(o==0)r.cmp=v;else if(o==4)r.mask=v;else if(o==8)r.ctrl=(r.ctrl&~0xE&~(v&1))|(v&0xE);else if(o==0xC)r.cnt=v;T.level()},
  reset(){Object.assign(r,{cmp:0xFFFFFFFF,mask:0,ctrl:0xC,cnt:0,acc:0})},
  tick(cyc){if(!(r.ctrl&8)||!c.on(true))return;r.acc+=cyc;const d=c.div();
   while(r.acc>=d){r.acc-=d;if(hit()){if(!(r.ctrl&1)){r.ctrl|=1;T.level()}if(r.ctrl&2){r.cnt=0;continue}}r.cnt=(r.cnt+1)>>>0}},
  level(){if(c.on(true)&&(r.ctrl&1))T.irq(c.irq)}}}
