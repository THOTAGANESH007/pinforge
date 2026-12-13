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
   - T.uartFmt(k): {n: data bits, par: 'N' / 'E' / 'O', sb: stop bits}; host.uartTx(k, data, bitCycles, format); T.rxByte(k, data, parityBit, framingError). */
function UsartV1(T,c){
 const fresh=()=>({brr:0,cr1:0,cr2:0,cr3:0,tdr:-1,shift:false,tc:true,rdr:0,rxne:false,ore:false,pe:false,fe:false,srRead:false,gen:0});
 T.us=c.base.map(fresh);
 const kOf=a=>c.base.indexOf(a&~0x3FF),name=k=>'USART'+(k+1);
 const on=k=>c.on?c.on(k):true;
 const diag=(key,m)=>{if(T.diag)T.diag(key,m)};
 const bitCy=k=>{const u=T.us[k];return u.brr?u.brr*T.sysclk()/(c.pclk?c.pclk(k):T.sysclk()):0};
 T.uartBit=k=>on(k)&&(T.us[k].cr1&0x2000)?bitCy(k):0;
 const wordBits=u=>(u.cr1&0x1000)?9:8,stopB=u=>[1,0.5,2,1.5][(u.cr2>>12)&3];
 const fmt=u=>({n:wordBits(u)-((u.cr1&0x400)?1:0),par:(u.cr1&0x400)?((u.cr1&0x200)?'O':'E'):'N',sb:stopB(u)});
 const parity=(d,n,odd)=>{let x=0;for(let i=0;i<n;i++)x^=(d>>i)&1;return odd?x^1:x};
 T.uartFmt=k=>fmt(T.us[k]);
 const send=k=>{const u=T.us[k];if(u.shift||u.tdr<0)return;
  const f=fmt(u),ch=u.tdr&((1<<f.n)-1),bc=bitCy(k),fb=1+wordBits(u)+f.sb;u.tdr=-1;u.shift=true;u.tc=false;
  if(!c.txOk||c.txOk(k)){if(T.host.serial)T.host.serial(k,ch);if(T.host.uartTx)T.host.uartTx(k,ch,bc,f)}
  else diag('ustx'+k,name(k)+' is transmitting but '+c.txName(k)+' is not set to an alternate-function output (MODE not 00, CNF 10: for example 0xB in its GPIO CRH/CRL nibble, with the port clock on): nothing appears on the pin.');
  const g=u.gen;T.sched(T.cy+Math.max(1,Math.round(fb*bc)),()=>{if(u.gen!==g)return;u.shift=false;if(u.tdr<0)u.tc=true;send(k);T.level()})};
 T.rxByte=function(k,ch,p9,fe){const u=T.us[k];
  if(!on(k)||(u.cr1&0x2004)!==0x2004){diag('usrx'+k,name(k)+' received a character but its receiver is off (CR1: UE bit 13 and RE bit 2): the character is lost.');return}
  if(u.rxne){u.ore=true;diag('usore'+k,name(k)+' overrun: a character arrived before the previous one was read from DR (SR.ORE is set): it is lost, as on the chip. Read DR as soon as RXNE is set, or use the RXNE interrupt.')}
  else{const f=fmt(u),d=ch&((1<<f.n)-1);let w=d,pe=false;
   if(f.par!='N'){const want=parity(d,f.n,f.par=='O');if(p9===undefined)p9=want;pe=p9!==want;w|=p9<<f.n}   // the parity bit stays in DR (bit 7 or 8)
   u.rdr=w;u.rxne=true;u.pe=pe;u.fe=!!fe}T.level()};
 const sr=u=>(u.tdr<0?0x80:0)|(u.tc?0x40:0)|(u.rxne?0x20:0)|(u.ore?8:0)|(u.fe?2:0)|(u.pe?1:0);
 const off=(k,how)=>diag('usclk'+k,name(k)+' was '+how+' while its clock is off: set '+(k==0?'RCC->APB2ENR bit 14 (USART1EN)':'RCC->APB1ENR bit '+(16+k)+' (USART'+(k+1)+'EN)')+' first. Until then it reads 0 and ignores writes.');
 return{name:'usart',regions:c.base.map(b=>[b,b+0x400]),
  rd(a){const k=kOf(a),u=T.us[k],o=a&0x3FF;if(!on(k)){off(k,'read');return 0}
   if(o==0){u.srRead=true;return sr(u)}
   if(o==4){const v=u.rdr;u.rxne=false;if(u.srRead){u.ore=false;u.pe=false;u.fe=false}u.srRead=false;T.level();return v}
   u.srRead=false;return o==8?u.brr:o==0xC?u.cr1:o==0x10?u.cr2:o==0x14?u.cr3:0},
  wr(a,n,v){const k=kOf(a),u=T.us[k],o=a&0x3FF;if(!on(k)){off(k,'written');return}
   if(o==4){if((u.cr1&0x2008)!==0x2008){diag('uste'+k,name(k)+': DR was written but the transmitter is off (CR1: UE bit 13 and TE bit 3): nothing is sent.');return}
    if(u.tdr>=0)diag('ustxe'+k,name(k)+': DR was written while TXE = 0 (the previous character was still waiting): it replaced that character, which is lost. Wait for SR.TXE (bit 7) before each write.');
    u.tdr=v&0x1FF;if(u.srRead)u.tc=false;u.srRead=false;send(k);T.level();return}
   u.srRead=false;
   if(o==0){if(!(v&0x20))u.rxne=false;if(!(v&0x40))u.tc=false;T.level()}
   else if(o==8)u.brr=v&0xFFFF;else if(o==0xC){u.cr1=v&0x3FFF;T.level()}else if(o==0x10)u.cr2=v;else if(o==0x14)u.cr3=v},
  reset(){T.us.forEach((u,k)=>{u.gen++;Object.assign(u,fresh(),{gen:u.gen})})},
  level(){for(let i=0;i<T.us.length;i++){const u=T.us[i];if(!(u.cr1&0x2000))continue;
   if(((u.cr1&0x20)&&(u.rxne||u.ore))||((u.cr1&0x80)&&u.tdr<0)||((u.cr1&0x40)&&u.tc)||((u.cr1&0x100)&&u.pe))T.irq(c.irq[i])}}}}
