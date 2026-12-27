/* LPC17xx UART0-3 (16550-compatible, fractional baud-rate generator, 16-byte FIFOs).
   Baud = PCLK / (16 x (256 x DLM + DLL) x (1 + DIVADDVAL / MULVAL)).  A frame takes bitCycles x bits CPU cycles; an idle transmitter starts on the next edge of its bit clock.
   Modelled: DLAB, FIFO enable/reset/trigger level, THRE / RDA / character-timeout / RX-line (overrun, parity / framing error) interrupts, LSR (PE, FE, RXFE), TER,
   word length / parity / stop bits for timing, the parity bit of each frame, FIFOLVL (removed from UM10360 in rev 2, so the model warns).
   UART1 only (UM10360 chapter 15): the modem lines (CTS / DSR / RI / DCD in, DTR / RTS out, U1MSR with its delta bits and the modem interrupt, U1IER bits 3 and 7),
   loopback (U1MCR bit 4), auto-RTS and auto-CTS, and RS-485 (U1RS485CTRL: multidrop mode, receiver disable, auto address detect, auto direction control
   on RTS or DTR with U1RS485DLY and output inversion; U1RS485ADRMATCH).
   A received frame comes with its parity (9th) bit and stop-bit result: T.rxByte(k, byte, p9, fe); p9 left out means no parity error.
   T.uartFmt(k) gives the frame format {n, par, sb}; transmitted bytes go to host.uartTx(k, byte, bitCycles, format).
   Not modelled: break, auto-baud, IrDA.
   DMA requests: see below (FCR bit 3).
   A byte only leaves the chip if the TXD pin is selected in PINSEL and only arrives if the RXD pin is selected, like on the real part.
   cfg: {base:[..], irq:[..], pbit:[..], div:k=>PCLK divider, on:k=>bool, tx:[[[port,pin,func]..]..], rx:[..], modemK: the UART with modem lines,
         modem:{cts,dsr,ri,dcd,dtr,rts: [[port,pin,func]..]}} */
function UartLpc17(T,c){
 const mk=()=>({dll:1,dlm:0,ier:0,fcr:0,lcr:0,scr:0,acr:0,icr:0,fdr:0x10,ter:0x80,mcr:0,rx:[],q:[],busy:false,wait:false,bt0:0,oe:false,thrClr:false,cti:false,gen:0,
  msr:0,ms:0,rsc:0,adr:0,dly:0,dir:false,dirGen:0,rtsA:true,rxfe:false,lvlWarn:false});   // rx entries: byte | 0x100 if it has a parity error not yet reported by LSR
 T.uart=c.base.map(mk);
 const kOf=a=>c.base.findIndex(b=>a>=b&&a<b+0x1000);
 // UM10360 table 278: FCR bit 0 = 0 (FIFOs off, the reset value) "must not be used in the application"; the model then works with 1-byte buffers, but
 // what the chip does is not documented, so it is reported (hardware line U1 in tests/hw-validation looks at it)
 const fifoOff=k=>T.diag('uartfifo'+k,'UART'+k+' is used with its FIFOs switched off (U'+k+'FCR bit 0 = 0, the reset value). The manual (UM10360 table 278) says this mode "must not be used in the application": set FCR bit 0, for example U'+k+'FCR = 7 (FIFOs on and cleared).');
 const fifo=u=>(u.fcr&1)!=0, trig=u=>fifo(u)?[1,4,8,14][(u.fcr>>6)&3]:1, cap=u=>16;   // the TX FIFO holds 16 bytes even with FCR bit 0 = 0 (LPC1768 board, 25 Dec 2026, F1-F4: three quick writes are all sent)
 const bitCycles=(k,u)=>{const dl=(u.dlm<<8)|u.dll;if(!dl)return 0;const mul=(u.fdr>>4)&15||1,add=u.fdr&15;return Math.max(1,Math.round(c.div(k)*16*dl*(1+add/mul)))};
 const stopBits=u=>(u.lcr&4)?((u.lcr&3)==0?1.5:2):1;   // LCR bit 2: 2 stop bits (1.5 with 5-bit words)
 const frameBits=u=>1+5+(u.lcr&3)+((u.lcr&8)?1:0)+stopBits(u);
 // the frame format, for the host (Serial Monitor, logic analyzer): data bits, parity N / O / E / 1 / 0, stop bits
 const fmtOf=u=>({n:5+(u.lcr&3),par:(u.lcr&8)?['O','E','1','0'][(u.lcr>>4)&3]:'N',sb:stopBits(u)});
 T.uartFmt=k=>fmtOf(T.uart[k]);
 // DMA request lines (GPDMA), only in DMA mode (UnFCR bit 0 = FIFO enable and bit 3 = DMA mode). UM10360 14.4.6.1 / Table 544: the UARTs only make BURST requests (no single request).
 // TX: asserted when the transmit FIFO is not full ("transitioning to not full"), cleared by the DMA controller; RX: asserted when the receive FIFO reaches the trigger level or a character time-out occurs.
 // A burst moves DBSize / SBSize bytes, so a burst size above 1 can push more bytes than the FIFO has room for (they are lost, as on the chip) or read an empty RBR.
 // LPC1768 board (25 Dec 2026, D58 / D59 / D75): the TX request is there whenever the UART is powered and its FIFO is not full, with or without FCR bit 3 (DMA mode) and bit 0
if(c.dma&&T.dmaPut)c.dma.forEach(([tl,rl],k)=>{const u=()=>T.uart[k],dm=()=>c.on(k,true);
  T.dmaPut(tl,{name:'UART'+k+' TX',hint:'Write UART'+k+'FCR = 0x09 or more (bit 0 FIFO enable and bit 3 DMA mode) and make sure DMAREQSEL selects the UART (not the timer match) for this line.',b:()=>dm()&&u().q.length<((u().fcr&9)==9?16:1),s:()=>false,ack(){}},0);   // DMA mode: while the FIFO has room; otherwise only when it is empty (board 26 Dec 2026, M81-M88: 16 bytes vs 1)
  T.dmaPut(rl,{name:'UART'+k+' RX',hint:'Write UART'+k+'FCR = 0x09 or more (bit 0 FIFO enable and bit 3 DMA mode), select the UART in DMAREQSEL, and a byte has to arrive on RXD'+k+'.',b:()=>dm()&&(u().rx.length>=trig(u())||u().cti),s:()=>false,ack(){}},0)});
 const pinOk=(list,k)=>list[k].some(([p,i,f])=>T.pinFn(p,i)===f);
 const MK=c.modemK,MP=c.modem,isM=k=>k===MK&&!!MP;
 const lb=(k,u)=>isM(k)&&(u.mcr&0x10)!=0;                                   // UART1 loopback (U1MCR bit 4)
 const dbits=u=>5+(u.lcr&3);
 // the parity bit the frame carries (LCR bits 5:4 = 00 odd, 01 even, 10 forced 1, 11 forced 0), or undefined without parity (LCR bit 3 = 0)
 const parOf=(u,ch)=>{if(!(u.lcr&8))return undefined;const t=(u.lcr>>4)&3;if(t==2)return 1;if(t==3)return 0;let n=0;for(let x=ch&((1<<dbits(u))-1);x;x&=x-1)n++;return t==0?(n&1)^1:n&1};
 // ---- UART1 modem lines (UM10360 15.4.8-15.4.11). Inputs are active low; U1MSR bits 7:4 hold their complements. A pin not selected for the function reads inactive.
 const inAct=l=>{for(const [p,i,f] of l)if(T.pinFn(p,i)===f)return T.pinIn(p,i)===0?1:0;return 0};
 const msIn=(k,u)=>lb(k,u)?((u.mcr>>1&1)<<4|(u.mcr&1)<<5|(u.mcr>>2&1)<<6|(u.mcr>>3&1)<<7):(inAct(MP.cts)<<4|inAct(MP.dsr)<<5|inAct(MP.ri)<<6|inAct(MP.dcd)<<7);
 const msUpd=k=>{if(!isM(k))return;const u=T.uart[k],n=msIn(k,u),o=u.ms,x=n^o;if(!x)return;u.ms=n;
  u.msr|=(x>>4&1)|(x>>5&1)<<1|((o&0x40)&&!(n&0x40)?4:0)|(x>>7&1)<<3;   // delta CTS, delta DSR, trailing edge of RI (input low to high), delta DCD
  if((x&0x10)&&(n&0x10))pump(k,u);T.level()};
 const trigIdx=u=>fifo(u)?(u.fcr>>6)&3:0;
 // auto-RTS (15.4.9.1): RTS1 goes inactive when the receive FIFO reaches the trigger level and active again when it has drained to the previous trigger level
 const rxChanged=(k,u)=>{if(!isM(k)||!(u.mcr&0x40))return;const n=u.rx.length;
  if(u.rtsA&&n>=trig(u)){u.rtsA=false;outs(k)}else if(!u.rtsA&&n<=[0,1,4,8][trigIdx(u)]){u.rtsA=true;outs(k)}};
 // level (0 / 1) on the DTR or RTS pin
 const outLv=(k,w)=>{const u=T.uart[k];if(lb(k,u))return 1;                               // loopback: both outputs inactive
  if((u.rsc&0x10)&&((u.rsc>>3)&1)===(w=='dtr'?1:0))return (u.dir?1:0)^((u.rsc&0x20)?0:1);    // RS-485 direction control (OINV = bit 5)
  if(w=='rts')return ((u.mcr&0x40)?u.rtsA:(u.mcr&2))?0:1;
  return (u.mcr&1)?0:1};
 const sentO={};   // last level given to the host per pin (-1 = not driven)
 const outs=k=>{if(!isM(k))return;const pw=T.host.pwm,pe=T.host.pwmEdge;
  for(const w of ['dtr','rts'])for(const [p,i,f] of MP[w]){const key=p+'.'+i,sel=T.pinFn(p,i)===f,lv=sel?outLv(k,w):-1,was=sentO[key];if(was===lv)continue;sentO[key]=lv;
   if(lv<0){if(was!==undefined&&was>=0&&pw)pw(p,i,null);continue}if(pw)pw(p,i,lv);if(pe)pe(p,i,lv)}};
 if(MP){T.afLv.push((p,i,f)=>{for(const w of ['dtr','rts'])for(const [pp,ii,ff] of MP[w])if(pp==p&&ii==i&&ff==f)return outLv(MK,w);return null});
  T.uartSync=()=>outs(MK);
  T.capSamplers=T.capSamplers||[];T.capSamplers.push(()=>{if(c.on(MK,true))msUpd(MK);outs(MK)})}
 // RS-485 auto direction control (15.4.21): asserted when the CPU writes into the TX FIFO, released RS485DLY bit times after the last stop bit
 const dirIdle=(k,u,bc)=>{if(!isM(k)||!(u.rsc&0x10)||!u.dir)return;const g=++u.dirGen,d=u.dly*bc;
  if(!d){u.dir=false;outs(k);return}T.sched(T.cy+d,()=>{if(u.dirGen===g&&!u.q.length&&!u.busy){u.dir=false;outs(k)}})};
 // the fractional divider's rules (UM10360 14.4.12; UART1 15.4.16): 1 <= MULVAL <= 15, DIVADDVAL < MULVAL, and DLL >= 3 when DIVADDVAL > 0 and DLM = 0.
 // Outside them the manual gives no baud rate (the simulator keeps using its formula, with MULVAL 0 taken as 1); NXP notes the receiver can fail while sending still looks right.
 const fdrCheck=(k,u)=>{const mul=(u.fdr>>4)&15,add=u.fdr&15,sec=isM(k)?'15.4.16':'14.4.12';
  if(!mul)T.diag('uartmul'+k,'U'+k+'FDR has MULVAL = 0 (bits 7:4). The manual requires MULVAL from 1 to 15 for UART'+k+' to work properly (UM10360 '+sec+'), even when the fractional divider is not used: write FDR = 0x10 (MULVAL 1, DIVADDVAL 0) or a valid pair.');
  else if(add>=mul)T.diag('uartadd'+k,'U'+k+'FDR has DIVADDVAL = '+add+' and MULVAL = '+mul+': DIVADDVAL must be smaller than MULVAL (UM10360 '+sec+'). The baud rate is not defined.');
  else if(add&&!u.dlm&&u.dll<3)T.diag('uartdl3'+k,'UART'+k+' uses the fractional divider (DIVADDVAL = '+add+') with DLM = 0 and DLL = '+u.dll+'. The manual requires DLL to be 3 or more in this case (UM10360 '+sec+'): on the chip the receiver can fail even when sending looks right. Raise PCLK (PCLKSELx) so that DLL comes out larger, or choose another DLL and fraction.')};
 // an idle transmitter takes the next byte on the next edge of its bit clock, which runs from the last divisor write (LPC1768 board, 26 Dec 2026: THRE reads 0 right after
 // a write, F1, M90, M92; it comes 0.7-1.3 bit times later, M91, M93; at a very slow baud the first byte stays in the FIFO, M81, D57); back-to-back frames follow at once
 const pump=(k,u,now)=>{if(u.busy||u.wait||!u.q.length||!(u.ter&0x80))return;const bc=bitCycles(k,u);if(!bc){T.diag('uartdl'+k,'UART'+k+' divisor latch is 0 (DLL/DLM): the baud-rate generator is stopped and nothing is sent');return}fdrCheck(k,u);
  if(isM(k)&&(u.mcr&0x80)&&!(u.ms&0x10)){   // auto-CTS: the transmitter waits for CTS1 to be active (low) before each byte
   if(!lb(k,u)&&!MP.cts.some(([p,i,f])=>T.pinFn(p,i)===f))T.diag('uartcts','UART1 has auto-CTS on (U1MCR bit 7) but no CTS1 pin is selected in PINSEL (P0.17 function 1 or P2.2 function 2): the transmitter waits for CTS1 and nothing is sent. What the chip reads from an unselected CTS1 input is not documented.');
   return}
  if(!now){const t0=u.bt0||0,at=t0+Math.ceil((T.cy+1-t0)/bc)*bc;u.wait=true;const wu=u;T.sched(at,()=>{if(T.uart[k]!==wu||!wu.wait)return;wu.wait=false;pump(k,wu,true);T.level()});return}
  const b=u.q.shift(),ch=b&((1<<dbits(u))-1),p9=parOf(u,ch),loop=lb(k,u);u.thrClr=false;
  if(loop){}                                       // loopback: TXD1 stays high (marking); the frame goes to the receiver
  else if(pinOk(c.tx,k)){if(T.host.serial)T.host.serial(k,ch);if(T.host.uartTx)T.host.uartTx(k,ch,bc,fmtOf(u))}
  else T.diag('uarttx'+k,'UART'+k+' is transmitting but no TXD'+k+' pin is selected in PINSEL (e.g. '+c.tx[k].map(([p,i,f])=>'P'+p+'.'+i+' function '+f).join(' or ')+'): nothing appears on a pin');
  u.busy=true;T.sched(T.cy+frameBits(u)*bc,()=>{u.busy=false;if(loop&&c.on(k,true))rxIn(k,u,ch,p9);pump(k,u,true);if(!u.q.length&&!u.busy)dirIdle(k,u,bc);T.level()})};
 T.uartBit=k=>{const u=T.uart[k];return c.on(k,true)?bitCycles(k,u):0};   // CPU cycles per bit (0 = not set up): the Serial Monitor compares it with its baud rate
 // a frame has been received: RS-485 address filtering, parity check, FIFO
 const rxIn=(k,u,ch,p9,fe)=>{ch&=(1<<dbits(u))-1;const exp=parOf(u,ch);if(exp===undefined||p9===undefined)p9=exp;
  const pe=exp!==undefined&&p9!==exp,adr=exp!==undefined&&p9===1;
  if(isM(k)&&(u.rsc&1)){
   if(exp===undefined)T.diag('rs485par','UART1 is in RS-485 multidrop mode (U1RS485CTRL bit 0 = 1) but U1LCR has no parity bit, so the 9th (address) bit is not received and no byte can be recognised as an address. Enable parity with forced-0 stick parity, e.g. U1LCR = 0x3B (8 bits, parity forced to 0), as UM10360 15.4.21 describes.');
   if(u.rsc&4){if(adr){if((ch&255)===u.adr)u.rsc&=~2;else{u.rsc|=2;return}}else if(u.rsc&2)return}   // auto address detect: a matching address turns the receiver on, another address turns it off (not stored)
   else if((u.rsc&2)&&!adr)return}                                                                   // multidrop with the receiver off: only address bytes are stored
  else if(isM(k)&&(u.rsc&2))return;                                                                    // receiver disabled (RXDIS)
  if(u.rx.length>=cap(u)){u.oe=true}else{u.rx.push((ch&255)|(pe?0x100:0)|(fe?0x200:0));if(pe||fe)u.rxfe=true}
  rxChanged(k,u);
  const g=++u.gen,bc=bitCycles(k,u)||1;T.sched(T.cy+4*frameBits(u)*bc,()=>{if(u.gen===g&&u.rx.length&&u.rx.length<trig(u)){u.cti=true;T.level()}});T.level()};
 // the RXD pin itself (LPC1768 board, part 6 U4 / U5): a falling edge on the pin starts a frame, read from the pin level in the middle of each
 // bit; all zeros with a low stop bit is a break (BI + FE, one 0x00 character), after which the receiver waits for the line to go high again.
 // Only pin changes start this (the pin's pull switched, a wire from another pin); bytes from the Serial Monitor or a part come through T.rxByte.
 const rxPin=k=>{const l=c.rx[k].find(([p,i,f])=>T.pinFn(p,i)===f);return l?[l[0],l[1]]:null};
 const RXS=c.base.map(()=>({lv:-1,busy:false,brk:false}));
 const rxBreak=(k,u)=>{if(u.rx.length>=cap(u))u.oe=true;else{u.rx.push(0x600);u.rxfe=true}rxChanged(k,u);T.level()};
 const rxSample=()=>{for(let k=0;k<c.base.length;k++){const r=RXS[k],pp=rxPin(k);if(!pp||!c.on(k,true)){r.lv=-1;continue}
   const v=T.pinIn(pp[0],pp[1])?1:0;if(r.lv<0){r.lv=v;continue}if(v===r.lv)continue;r.lv=v;if(v){r.brk=false;continue}
   const u=T.uart[k];if(r.busy||r.brk||lb(k,u))continue;const bc=bitCycles(k,u);if(!bc)continue;
   r.busy=true;const n=dbits(u),par=(u.lcr&8)?1:0,t0=T.cy,st={ch:0,p9:0};
   for(let b=0;b<n+par;b++)T.sched(t0+Math.round((1.5+b)*bc),()=>{const x=T.pinIn(pp[0],pp[1])?1:0;if(b<n)st.ch|=x<<b;else st.p9=x});
   T.sched(t0+Math.round((1.5+n+par)*bc),()=>{r.busy=false;const stop=T.pinIn(pp[0],pp[1])?1:0;if(T.uart[k]!==u)return;
    if(!stop&&!st.ch&&(!par||!st.p9)){r.brk=true;rxBreak(k,u)}else rxIn(k,u,st.ch,par?st.p9:undefined,!stop)})}};
 T.capSamplers=T.capSamplers||[];T.capSamplers.push(rxSample);
 T.rxByte=function(k,ch,p9,fe){const u=T.uart[k];if(!c.on(k,true))return;fdrCheck(k,u);   // fe: the stop bit was low (framing error)
  if(lb(k,u))return;                               // loopback: RXD1 has no effect
  if(!pinOk(c.rx,k)){T.diag('uartrx'+k,'UART'+k+' received a byte but no RXD'+k+' pin is selected in PINSEL (e.g. '+c.rx[k].map(([p,i,f])=>'P'+p+'.'+i+' function '+f).join(' or ')+'): the byte is lost');return}
  rxIn(k,u,ch,p9,fe)};
 const rls=u=>u.oe||(u.rx.length>0&&(u.rx[0]&0x700)!=0);   // receive line status: overrun, or a parity / framing error on the character at the top of the FIFO
 // modem status interrupt (Table 301): delta DCD / DSR / trailing-edge RI always; delta CTS unless auto-CTS is on without U1IER bit 7
 const msInt=(k,u)=>isM(k)&&(u.ier&8)&&((u.msr&0xE)||((u.msr&1)&&(!(u.mcr&0x80)||(u.ier&0x80))));
 const pending=(k,u)=>((u.ier&4)&&rls(u))||((u.ier&1)&&(u.rx.length>=trig(u)||u.cti))||((u.ier&2)&&!u.q.length&&!u.thrClr)||msInt(k,u);
 const iir=(k,u)=>{let id=1;if((u.ier&4)&&rls(u))id=6;else if((u.ier&1)&&u.rx.length>=trig(u))id=4;else if((u.ier&1)&&u.cti)id=0xC;else if((u.ier&2)&&!u.q.length&&!u.thrClr)id=2;else if(msInt(k,u))id=0;return id|(fifo(u)?0xC0:0)};
 // FIFOLVL (offset 0x58) is in NXP's header but was removed from the user manual in rev 2 (2010): what the chip returns is not documented
 const lvlWarn=(k,u)=>{if(u.lvlWarn)return;u.lvlWarn=true;T.diag('uartlvl'+k,'UART'+k+' FIFOLVL was read. NXP removed this register from the user manual (UM10360 rev 2, 2010), so what it returns on the chip is not documented. The simulator gives the receive FIFO level in bits 3:0 and the transmit FIFO level in bits 11:8 (0xF = 15 or 16 bytes). Code that must work on every board should use LSR instead (bit 0 RDR = data waiting, bit 5 THRE = room to send).')};
 const mcrRd=(k,u)=>{if(lb(k,u))return u.mcr&0xD0;return (u.mcr&0xD1)|(((u.mcr&0x40)?u.rtsA:(u.mcr&2))?2:0)};   // DTR / RTS read 0 in loopback; with auto-RTS bit 1 shows RTS1; the reserved bits 3:2 read 0 (board L5: 0x1F reads back 0x10 in loopback) but still drive RI / DCD in loopback (MSR 0xF0)
 return{name:'uart',regions:c.base.map(b=>[b,b+0x1000]),
  rd(a){const k=kOf(a);if(!c.on(k))return 0;const u=T.uart[k],o=a-c.base[k],dlab=u.lcr&0x80,m=isM(k);
   if(o==0){if(dlab)return u.dll;if(T.peeking)return u.rx.length?u.rx[0]&0xFF:0;if(!fifo(u)&&u.rx.length)fifoOff(k);const v=u.rx.length?u.rx.shift()&0xFF:0;if(!u.rx.length)u.cti=false;rxChanged(k,u);T.level();return v}
   if(o==4)return dlab?u.dlm:u.ier;
   if(o==8){const v=iir(k,u);if((v&0xF)==2&&!T.peeking){u.thrClr=true;T.level()}return v}
   if(o==0xC)return u.lcr;if(o==0x10)return m?mcrRd(k,u):0;
   if(o==0x14){const top=u.rx.length?u.rx[0]:0,v=(u.rx.length?1:0)|(u.oe?2:0)|(top&0x100?4:0)|(top&0x200?8:0)|(top&0x400?0x10:0)|(!u.q.length?0x20:0)|(!u.q.length&&!u.busy?0x40:0)|(u.rxfe?0x80:0);if(T.peeking)return v;
    u.oe=false;if(top&0x700)u.rx[0]&=0xFF;if(!u.rx.some(e=>e&0x700))u.rxfe=false;T.level();return v}
   if(o==0x18){if(!m)return 0;if(T.peeking)return u.ms|u.msr;msUpd(k);const v=u.ms|u.msr;u.msr=0;T.level();return v}
   if(o==0x1C)return u.scr;if(o==0x20)return u.acr;if(o==0x24)return m?0:u.icr;if(o==0x28)return u.fdr;if(o==0x30)return u.ter;
   if(m&&o==0x4C)return u.rsc;if(m&&o==0x50)return u.adr;if(m&&o==0x54)return u.dly;
   if(o==0x58){lvlWarn(k,u);return u.rx.length|u.q.length<<8}   // a full FIFO reads 16 (0x10), the fields are wider than 4 bits (LPC1768 board, 25 Dec 2026: L8, L9)
   return 0},
  wr(a,n,v){const k=kOf(a);if(!c.on(k))return;const u=T.uart[k],o=a-c.base[k],dlab=u.lcr&0x80,m=isM(k);
   if(o==0){if(dlab){u.dll=v&255;u.bt0=T.cy}else{if(!fifo(u))fifoOff(k);if(u.q.length<cap(u))u.q.push(v&255);else T.diag('uartfull'+k,'UART'+k+': a byte was written to THR while the transmit FIFO was full ('+cap(u)+' byte'+(cap(u)>1?'s':'')+'): it is lost, as on the chip. Wait for LSR.THRE (bit 5) before writing'+((u.fcr&9)==9?'; with DMA use a destination burst size of 1 (DBSize = 000): the UART asks for a burst whenever its FIFO has room for one byte':'')+'.');
    u.thrClr=false;if(m&&(u.rsc&0x10)){u.dirGen++;if(!u.dir){u.dir=true;outs(k)}}pump(k,u)}}
   else if(o==4){if(dlab){u.dlm=v&255;u.bt0=T.cy}else{if((v&2)&&!(u.ier&2))u.thrClr=false;u.ier=v&(m?0x38F:0x307)}}
   else if(o==8){u.fcr=v&0xC9;if(v&2){u.rx.length=0;u.cti=false;rxChanged(k,u)}if(v&4)u.q.length=0}
   else if(o==0xC)u.lcr=v&255;
   else if(o==0x10){if(m){const was=u.mcr;u.mcr=v&0xDF;if((u.mcr&0x40)&&!(was&0x40))u.rtsA=u.rx.length<trig(u);msUpd(k);outs(k);pump(k,u)}}
   else if(o==0x1C)u.scr=v&255;else if(o==0x20)u.acr=v;else if(o==0x24){if(!m)u.icr=v&255}else if(o==0x28){u.fdr=v&255;u.bt0=T.cy}
   else if(o==0x30){u.ter=v&0x80;pump(k,u)}
   else if(m&&o==0x4C){const was=u.rsc;u.rsc=v&0x3F;if((u.rsc&0x10)&&!(was&0x10))u.dir=u.q.length>0||u.busy;outs(k)}
   else if(m&&o==0x50)u.adr=v&255;else if(m&&o==0x54)u.dly=v&255;
   T.level()},
  reset(){T.uart.forEach((u,k)=>Object.assign(u,mk()));outs(MK)},
  level(){for(let k=0;k<T.uart.length;k++){const u=T.uart[k];if(((T.pconp()>>c.pbit[k])&1)&&pending(k,u))T.irq(c.irq[k])}}}}
