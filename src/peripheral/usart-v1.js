/* USART, SR/DR/BRR/CR1-3 layout (STM32F1, RM0008 chapter 27).
   cfg: {base:[...], irq:[...], on:k=>bus clock enabled (RCC), pclk:k=>Hz of its bus clock, txOk:k=>its TX pin is an alternate-function output, txName:k=>pin name}
   - Without its clock enabled in RCC the USART reads 0 and ignores writes (a warning says so).
   - Transmit (UE and TE): a DR write loads TDR (TXE = 0); TDR moves into the shift register as soon as that is empty (TXE = 1 again) and leaves in 10 bit
     times for 8N1 (bit time = BRR bus-clock cycles); TC = 1 when the shift register is done with TDR empty. A DR write while TXE = 0 replaces the waiting byte
     (it is lost, as on the chip). Only a TX pin set to alternate-function output carries it.
   - Receive (UE and RE): one byte in DR (RXNE); a byte that completes while RXNE is set is lost and sets ORE (cleared by reading SR then DR).
   - Frame format (RM0008 27.3.1-27.3.3): CR1.M 8 or 9 bits on the wire, CR1.PCE / PS parity (the top bit of the word is the parity bit, replaced on
     transmit and kept in DR on receive), CR2.STOP 1 / 0.5 / 2 / 1.5 stop bits. A frame takes (1 + 8 or 9 + stop bits) bit times.
     Receive errors: SR.PE (parity, interrupt with CR1.PEIE) and SR.FE (stop bit low), cleared like ORE by reading SR then DR.
   - T.uartBit(k): CPU cycles per bit while the USART is on, 0 otherwise (the Serial Monitor compares it with its own baud rate).
   - (14 Dec 2026, RM0008 27.3-27.6) IDLE (idle line after a character, IDLEIE), mute mode (RWU with WAKE = idle line or address mark, ADD),
     LIN break detection (LINEN: a received all-zero frame with a framing error sets LBD, LBDIE), hardware flow control (CTSE: the
     transmitter waits while CTS is high, the CTS flag and CTSIE; RTSE: RTS high while RXNE is set), EIE (FE / ORE with DMAR), SBK clears
     itself after a frame, DMA requests (CR3.DMAT: TXE, CR3.DMAR: RXNE). Single-wire half-duplex (CR3.HDSEL): the receiver hears each byte the transmitter sends (TX and RX joined inside
     the chip), so with RE = 1 every byte sent comes back in DR. Stored only: IrDA, smartcard, the synchronous clock.
   - T.uartFmt(k): {n: data bits, par: 'N' / 'E' / 'O', sb: stop bits}; host.uartTx(k, data, bitCycles, format); T.rxByte(k, data, parityBit, framingError). */
function UsartV1(T,c){
 const fresh=()=>({brr:0,cr1:0,cr2:0,cr3:0,gtpr:0,tdr:-1,shift:false,tc:true,rdr:0,rxne:false,ore:false,pe:false,fe:false,idle:false,idleArm:false,lbd:false,cts:false,ctsLv:-1,rxGen:0,srRead:false,gen:0,rts:-1});
 T.us=c.base.map(fresh);
 T.usReset=k=>{const u=T.us[k];u.gen++;Object.assign(u,fresh(),{gen:u.gen})};
 const kOf=a=>c.base.indexOf(a&~0x3FF),name=k=>c.names?c.names[k]:'USART'+(k+1);
 const on=k=>c.on?c.on(k):true;
 const diag=(key,m)=>{if(T.diag)T.diag(key,m)};
 const bitCy=k=>{const u=T.us[k];if(!u.brr)return 0;const d=c.over8&&(u.cr1&0x8000)?((u.brr>>4)<<3)|(u.brr&7):u.brr;return d*T.sysclk()/(c.pclk?c.pclk(k):T.sysclk())};   // CR1.OVER8 (STM32F4): 8 samples per bit, BRR[2:0] is the fraction
 T.uartBit=k=>on(k)&&(T.us[k].cr1&0x2000)?bitCy(k):0;
 const wordBits=u=>(u.cr1&0x1000)?9:8,stopB=u=>[1,0.5,2,1.5][(u.cr2>>12)&3];
 const fmt=u=>({n:wordBits(u)-((u.cr1&0x400)?1:0),par:(u.cr1&0x400)?((u.cr1&0x200)?'O':'E'):'N',sb:stopB(u)});
 const parity=(d,n,odd)=>{let x=0;for(let i=0;i<n;i++)x^=(d>>i)&1;return odd?x^1:x};
 T.uartFmt=k=>fmt(T.us[k]);
 const pinOf=(k,f)=>c.pins?c.pins(k)[f]:null;
 const ctsHigh=k=>{const u=T.us[k];if(!(u.cr3&0x200))return false;const pp=pinOf(k,'cts');return !!(pp&&T.pinIn&&T.pinIn(pp[0],pp[1]))};
 const send=k=>{const u=T.us[k];if(u.shift||u.tdr<0)return;if(ctsHigh(k))return;   // CTSE: the transmitter waits while CTS is high
  const f=fmt(u),ch=u.tdr&((1<<f.n)-1),bc=bitCy(k),fb=1+wordBits(u)+f.sb;u.tdr=-1;u.shift=true;u.tc=false;
  if(!c.txOk||c.txOk(k)){if(T.host.serial)T.host.serial(k,ch);if(T.host.uartTx)T.host.uartTx(k,ch,bc,f)}
  else diag('ustx'+k,c.txHint?c.txHint(k):name(k)+' is transmitting but '+c.txName(k)+' is not set to an alternate-function output (MODE not 00, CNF 10: for example 0xB in its GPIO CRH/CRL nibble, with the port clock on): nothing appears on the pin.');
  const g=u.gen;T.sched(T.cy+Math.max(1,Math.round(fb*bc)),()=>{if(u.gen!==g)return;u.shift=false;
   if((u.cr3&8)&&(u.cr1&0x2004)===0x2004)T.rxByte(k,ch);   // HDSEL: TX and RX are joined inside the chip, so the receiver hears every byte sent (RM0008 27.3.10)
   if(u.tdr<0)u.tc=true;send(k);T.level();if(T.dmaKick)T.dmaKick()})};
 if(T.dmaLevel)c.base.forEach((b,k)=>{const u=()=>T.us[k];T.dmaLevel(name(k)+'_TX',()=>on(k)&&(u().cr3&0x80)&&u().tdr<0&&(u().cr1&0x2008)===0x2008);T.dmaLevel(name(k)+'_RX',()=>on(k)&&(u().cr3&0x40)&&u().rxne)});
 // CTS input (flag + waiting transmitter) and RTS output
 const ctsSample=()=>{for(let k=0;k<T.us.length;k++){const u=T.us[k];if(!(u.cr3&0x200)||!on(k)){u.ctsLv=-1;continue}const pp=pinOf(k,'cts');if(!pp)continue;const v=T.pinIn(pp[0],pp[1])?1:0;if(u.ctsLv>=0&&v!==u.ctsLv){u.cts=true;T.level()}u.ctsLv=v;if(!v)send(k)}};
 T.capSamplers=T.capSamplers||[];T.capSamplers.push(ctsSample);
 const rtsOut=k=>{const u=T.us[k];if(!(u.cr3&0x100)||!T.host.pwmEdge)return;const pp=pinOf(k,'rts');if(!pp||pp[0]>=(T.hostPorts||99)||!T.pinAF(pp[0],pp[1]))return;const lv=u.rxne?1:0;if(u.rts!==lv){u.rts=lv;T.host.pwmEdge(pp[0],pp[1],lv)}};
 T.rxByte=function(k,ch,p9,fe){const u=T.us[k];
  if(!on(k)||(u.cr1&0x2004)!==0x2004){diag('usrx'+k,name(k)+' received a character but its receiver is off (CR1: UE bit 13 and RE bit 2): the character is lost.');return}
  const f0=fmt(u),fb=1+wordBits(u)+f0.sb,g=++u.rxGen;
  // idle line: the line stays high for a whole frame after a character (RM0008 27.3.3)
  T.sched(T.cy+Math.max(1,Math.round(fb*bitCy(k))),()=>{if(u.rxGen!==g)return;if(u.cr1&2){if(!(u.cr1&0x800))u.cr1&=~2;return}if(u.idleArm){u.idle=true;u.idleArm=false;T.level()}});
  if((u.cr2&0x4000)&&fe&&!(ch&0xFF)){u.lbd=true;T.level()}   // LIN mode: 10+ low bits = a break (LBD); it is also received as 0x00 with FE (NUCLEO-F411RE board part 3 U6)
  if(u.cr1&2){if(!(u.cr1&0x800))return;const d=ch&((1<<f0.n)-1),msb=(d>>(f0.n-1))&1;if(!msb||(d&15)!==(u.cr2&15))return;u.cr1&=~2}   // mute mode: woken by an idle line (WAKE = 0) or by its address mark (WAKE = 1)
  if(u.rxne){u.ore=true;diag('usore'+k,name(k)+' overrun: a character arrived before the previous one was read from DR (SR.ORE is set): it is lost, as on the chip. Read DR as soon as RXNE is set, or use the RXNE interrupt.')}
  else{const f=fmt(u),d=ch&((1<<f.n)-1);let w=d,pe=false;
   if(f.par!='N'){const want=parity(d,f.n,f.par=='O');if(p9===undefined)p9=want;pe=p9!==want;w|=p9<<f.n}   // the parity bit stays in DR (bit 7 or 8)
   u.rdr=w;u.rxne=true;u.pe=pe;u.fe=!!fe;u.idleArm=true}rtsOut(k);T.level();if(T.dmaKick)T.dmaKick()};
 const sr=u=>(u.cts?0x200:0)|(u.lbd?0x100:0)|(u.tdr<0?0x80:0)|(u.tc?0x40:0)|(u.rxne?0x20:0)|(u.idle?0x10:0)|(u.ore?8:0)|(u.fe?2:0)|(u.pe?1:0);
 T.usSr=k=>sr(T.us[k]);   // SR as the CPU would read it, without the read's side effect (the CPU Registers tab)
 const off=(k,how)=>diag('usclk'+k,name(k)+' was '+how+' while its clock is off: set '+(c.clkMsg?c.clkMsg(k):k==0?'RCC->APB2ENR bit 14 (USART1EN)':'RCC->APB1ENR bit '+(16+k)+' (USART'+(k+1)+'EN)')+' first. Until then it reads 0 and ignores writes.');
 return{name:'usart',regions:c.base.map(b=>[b,b+0x400]),
  rd(a){const k=kOf(a),u=T.us[k],o=a&0x3FF;if(!on(k)){off(k,'read');return 0}
   if(T.peeking)return o==0?sr(u):o==4?u.rdr:o==8?u.brr:o==0xC?u.cr1:o==0x10?u.cr2:o==0x14?u.cr3:o==0x18?u.gtpr:0;
   if(o==0){u.srRead=true;return sr(u)}
   if(o==4){const v=u.rdr;u.rxne=false;if(u.srRead){u.ore=false;u.pe=false;u.fe=false;u.idle=false}u.srRead=false;rtsOut(k);T.level();if(T.dmaKick)T.dmaKick();return v}
   u.srRead=false;return o==8?u.brr:o==0xC?u.cr1:o==0x10?u.cr2:o==0x14?u.cr3:o==0x18?u.gtpr:0},
  wr(a,n,v){const k=kOf(a),u=T.us[k],o=a&0x3FF;if(!on(k)){off(k,'written');return}
   if(o==4){if((u.cr1&0x2008)!==0x2008){diag('uste'+k,name(k)+': DR was written but the transmitter is off (CR1: UE bit 13 and TE bit 3): nothing is sent.');return}
    if(u.tdr>=0)diag('ustxe'+k,name(k)+': DR was written while TXE = 0 (the previous character was still waiting): it replaced that character, which is lost. Wait for SR.TXE (bit 7) before each write.');
    u.tdr=v&0x1FF;if(u.srRead)u.tc=false;u.srRead=false;send(k);T.level();if(T.dmaKick)T.dmaKick();return}
   u.srRead=false;
   if(o==0){if(!(v&0x20))u.rxne=false;if(!(v&0x40))u.tc=false;if(!(v&0x100))u.lbd=false;if(!(v&0x200))u.cts=false;rtsOut(k);T.level()}
   else if(o==8)u.brr=v&0xFFFF;else if(o==0xC){u.cr1=v&(c.over8?0xBFFF:0x3FFF);if(v&1){const g=u.gen;T.sched(T.cy+Math.max(1,Math.round((2+wordBits(u))*bitCy(k))),()=>{if(u.gen===g){u.cr1&=~1;if((u.cr3&8)&&(u.cr1&0x2004)===0x2004)T.rxByte(k,0,undefined,true)}})}/* a break: in half-duplex the receiver hears it */T.level();if(T.dmaKick)T.dmaKick()}else if(o==0x10)u.cr2=v&0x7F6F;else if(o==0x14){u.cr3=v&(c.over8?0xFFF:0x7FF);u.ctsLv=-1;ctsSample();rtsOut(k);if(v&0x36)diag('usmode'+k,name(k)+': IrDA and smartcard modes (CR3 IREN / IRLP / NACK / SCEN) are stored but not simulated yet.');if(T.dmaKick)T.dmaKick()}else if(o==0x18)u.gtpr=v&0xFFFF},
  reset(){T.us.forEach((u,k)=>{u.gen++;Object.assign(u,fresh(),{gen:u.gen})})},
  level(){for(let i=0;i<T.us.length;i++){const u=T.us[i];if(!(u.cr1&0x2000))continue;
   if(((u.cr1&0x20)&&(u.rxne||u.ore))||((u.cr1&0x80)&&u.tdr<0)||((u.cr1&0x40)&&u.tc)||((u.cr1&0x100)&&u.pe)||((u.cr1&0x10)&&u.idle)||((u.cr2&0x40)&&u.lbd)||((u.cr3&0x400)&&u.cts)||((u.cr3&1)&&(u.cr3&0x40)&&(u.fe||u.ore)))T.irq(c.irq[i])}}}}
