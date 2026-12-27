/* SPI1 / SPI2 of the STM32F103 medium-density parts (RM0008 chapter 25; no I2S on these parts: I2SCFGR / I2SPR read 0).
   cfg: {base:[..], irq:[..], apb:[2,1], bit:[12,14] (RCC enable bits), pins:['spi1','spi2'] (AFIO names)}
   Master mode: SPE + MSTR; the NSS rules (25.3.1): with SSM = 1 the internal NSS is SSI and must be 1; with SSM = 0 and SSOE = 0 the NSS pin
   must be high; otherwise MODF: SPE and MSTR clear themselves (with ERRIE an interrupt). SSOE = 1 drives NSS low while SPE = 1. A DR write fills
   the TX buffer (TXE = 0); the shift register takes it when empty and shifts 8 or 16 bits (DFF), MSB or LSB first, at f_PCLK / 2^(BR+1)
   (PCLK2 for SPI1, PCLK1 for SPI2); the received frame lands in the RX buffer (RXNE) when the last bit is in; a frame that completes while RXNE
   is still set is lost and sets OVR (cleared by reading DR then SR). BSY is set while frames are shifted. Receive-only master (RXONLY, or
   BIDIMODE with BIDIOE = 0) clocks continuously while SPE = 1. Hardware CRC (CRCEN, CRCPR, CRCNEXT: the TX CRC goes out after the next
   frame; the received CRC is compared: CRCERR). The frame reaches the bus only if SCK and MOSI are alternate-function outputs (AFIO remap
   aware); otherwise the chip says so. The bus side is the page's SPI bus (host.spiXfer / host.spiEnd, the same as the LPC1768's SSP), with
   k = 0 / 1 for SPI1 / SPI2. DMA requests: TXE with TXDMAEN, RXNE with RXDMAEN (T.dmaLevel). Bidirectional mode (BIDIMODE, 25.3.4): one data line,
   MOSI on the master and MISO on the slave; with BIDIOE = 1 the SPI only sends (nothing is received, so no RXNE / OVR).
   Slave mode (SPE = 1, MSTR = 0): the slave is selected by SSI = 0 with SSM = 1, or by its NSS pin low with SSM = 0 (25.3.2). A master on the
   page bus clocks it: T.spiSlaveInfo(k) says which pin the slave reads and which it drives (null: not a selected slave), T.spiSlaveStart(k)
   hands over the frame the slave sends (its TX buffer, or the last frame again when nothing was written; UDR is an I2S flag, not set
   here), and T.spiSlaveEnd(k, word, rx, g) puts the received frame in the RX buffer (RXNE, or OVR when RXNE is still set). */
function SpiF1(T,c){
 const N=c.base.length;
 const fresh=()=>({cr1:0,cr2:0,crcpr:7,txb:null,rxb:0,rxne:0,ovr:0,modf:0,crcerr:0,udr:0,sh:false,txcrc:0,rxcrc:0,crcNext:0,gen:0,srRead:0,drRead:0,modfSr:0,sel:false,last:0});
 const S=c.base.map(fresh);T.spis=S;
 const on=k=>T.clkOn(c.apb[k],c.bit[k]);
 const diag=(key,m,n)=>{if(T.diag)T.diag(key,m,n)};
 const nm=k=>'SPI'+(k+1);
 const pins=k=>T.pinsOf(c.pins[k]);
 const pinOk=(pp)=>pp&&pp[0]<(T.hostPorts||99)&&T.pinAF(pp[0],pp[1])&&!(T.dbgPin&&T.dbgPin(pp[0],pp[1]));
 const bits=s=>(s.cr1&0x800)?16:8;
 const bitCy=(k,s)=>{const p=c.apb[k]==2?T.pclk2():T.pclk1();return (2<<((s.cr1>>3)&7))*T.sysclk()/p};
 const crcStep=(crc,w,n,poly)=>{for(let i=n-1;i>=0;i--){const b=((w>>i)&1)^((crc>>(n-1))&1);crc=(crc<<1)&((1<<n)-1);if(b)crc^=poly&((1<<n)-1)}return crc};
 const rev=(w,n)=>{let r=0;for(let i=0;i<n;i++)r|=((w>>i)&1)<<(n-1-i);return r};
 const master=s=>(s.cr1&0x44)==0x44;
 const nssOk=(k,s)=>{if(s.cr1&0x200)return !!(s.cr1&0x100);if(s.cr2&4)return true;const pp=pins(k).nss;return pp&&pp[0]<T.gp.length?!!T.pinIn(pp[0],pp[1]):true};
 const modf=(k,s)=>{s.modf=1;s.cr1&=~0x44;diag('modf'+k,nm(k)+': mode fault (MODF): the master saw its NSS low (RM0008 25.3.10), so SPE and MSTR were cleared. With software NSS set SSM = 1 and SSI = 1 (CR1 bits 9 and 8), or SSOE = 1 with NSS as an output.');T.level()};
 const rxOnly=s=>(s.cr1&0x400)||((s.cr1&0x8000)&&!(s.cr1&0x4000));
 const txOnly=s=>(s.cr1&0xC000)==0xC000;   // bidirectional, output enabled: the receiver is off
 // slave select: SSI with software NSS, else the NSS pin (low = selected)
 const slaveSel=(k,s)=>{if(s.cr1&0x200)return !(s.cr1&0x100);const pp=pins(k).nss;return !!(pp&&pp[0]<T.gp.length&&!T.pinIn(pp[0],pp[1]))};
 // start the next frame if the shift register is free
 const pump=k=>{const s=S[k];if(s.sh||!(s.cr1&0x40)||!master(s))return;
  if(!nssOk(k,s)){modf(k,s);return}
  let out;if(rxOnly(s))out=0;else if(s.crcNext&&s.txb==null){out=s.txcrc;s.crcNext=2}else{if(s.txb==null)return;out=s.txb;s.txb=null}
  const n=bits(s),bc=bitCy(k,s),lsb=s.cr1&0x80,pp=pins(k),cpol=(s.cr1>>1)&1,cpha=s.cr1&1;
  if(s.cr1&0x2000&&s.crcNext!==2)s.txcrc=crcStep(s.txcrc,out,n,s.crcpr);
  let r;const okPins=pinOk(pp.sck)&&(rxOnly(s)||pinOk(pp.mosi)),wasSel=s.sel;
  if(!okPins)diag('spipin'+k,nm(k)+' sends, but '+T.pinName(pp.sck)+' (SCK)'+(rxOnly(s)?'':' and '+T.pinName(pp.mosi)+' (MOSI)')+' must be alternate-function push-pull outputs (CRL/CRH nibble 0xB): nothing reaches the pins.');
  else if(T.host.spiXfer)r=T.host.spiXfer(k,{cy:T.cy,cpol,cpha,frf:0,bits:n,bc,out:lsb?rev(out,n):out,cont:s.sel,tx:!rxOnly(s),inPin:(s.cr1&0x8000)?'mosi':'miso'});
  s.sel=true;
  if(r===undefined){const mp=pp.miso;r=c.f4&&!pinOk(pp.sck)?0:mp&&mp[0]<T.gp.length&&T.pinIn(mp[0],mp[1])?(1<<n)-1:0}else if(lsb)r=rev(r,n);
  // STM32F411 (NUCLEO-F411RE board, part 3 S2-S22): the first frame after an idle bus starts 16 cycles after the DR write, RXNE comes when
  // the last bit is sampled (half a bit before the frame ends), and a master whose SCK is on no pin receives 0 (it samples through the SCK pad)
  const st=T.cy+(c.f4&&!wasSel?16:0),rxAt=c.f4?st+Math.max(1,Math.round((n-0.5)*bc)):0;
  s.sh=true;const g=s.gen,end=st+Math.max(1,Math.round(n*bc)),wasCrc=s.crcNext===2;
  const rxDone=()=>{
   if(s.cr1&0x2000){if(wasCrc){if(r!==s.rxcrc)s.crcerr=1;s.crcNext=0;s.cr1&=~0x1000}else s.rxcrc=crcStep(s.rxcrc,r,n,s.crcpr)}
   if(txOnly(s)){}else if(s.rxne){s.ovr=1;diag('spiovr'+k,nm(k)+': overrun (OVR): a frame came in before the last one was read from DR; it is lost. Read DR after every frame (also when only sending).',true)}else{s.rxb=r;s.rxne=1}};
  if(rxAt)T.sched(rxAt,()=>{if(s.gen!==g)return;rxDone();T.level();if(T.dmaKick)T.dmaKick()});
  T.sched(end,()=>{if(s.gen!==g)return;s.sh=false;
   if(!rxAt)rxDone();
   if(s.txb==null&&!s.crcNext&&!(rxOnly(s)&&(s.cr1&0x40))){s.sel=false;if(T.host.spiEnd)T.host.spiEnd(k,{cy:T.cy})}
   T.level();if(T.dmaKick)T.dmaKick();pump(k)})};
 T.spiSlaveInfo=k=>{const s=S[k];if(!on(k)||!(s.cr1&0x40)||master(s)||!slaveSel(k,s))return null;const bidi=s.cr1&0x8000,oe=s.cr1&0x4000;
  return{name:nm(k),inp:bidi?(oe?null:'miso'):'mosi',out:bidi?(oe?'miso':null):((s.cr1&0x400)?null:'miso'),cpol:(s.cr1>>1)&1,cpha:s.cr1&1,bits:bits(s),
   maxHz:(c.apb[k]==2?T.pclk2():T.pclk1())/2}};
 T.spiSlaveStart=(k,sends)=>{const s=S[k],n=bits(s);if(sends&&s.txb!=null){s.last=s.txb;s.txb=null}s.sh=true;T.level();if(T.dmaKick)T.dmaKick();
  const out=(s.last||0)&((1<<n)-1);return{out:(s.cr1&0x80)?rev(out,n):out,g:s.gen}};
 T.spiSlaveEnd=(k,w,rx,g)=>{const s=S[k];if(s.gen!==g)return;s.sh=false;
  if(rx){const n=bits(s);w&=(1<<n)-1;if(s.cr1&0x80)w=rev(w,n);if(s.cr1&0x2000)s.rxcrc=crcStep(s.rxcrc,w,n,s.crcpr);
   if(s.rxne){s.ovr=1;diag('spiovr'+k,nm(k)+': overrun (OVR): the master sent a frame before the last one was read from DR; it is lost. Read DR after every frame.',true)}else{s.rxb=w;s.rxne=1}}
  T.level();if(T.dmaKick)T.dmaKick()};
 if(T.dmaLevel)S.forEach((s,k)=>{T.dmaLevel(nm(k)+'_TX',()=>on(k)&&(s.cr2&2)&&s.txb==null&&(s.cr1&0x40));T.dmaLevel(nm(k)+'_RX',()=>on(k)&&(s.cr2&1)&&s.rxne)});
 const kOf=a=>c.base.findIndex(b=>a>=b&&a<b+0x400);
 return{name:'spi',regions:c.base.map(b=>[b,b+0x400]),
  rd(a){const k=kOf(a);if(!on(k))return 0;const s=S[k],o=a-c.base[k];
   if(o==8){const v=s.rxne|((s.txb==null?1:0)<<1)|(s.udr<<3)|(s.crcerr<<4)|(s.modf<<5)|(s.ovr<<6)|((s.sh||s.txb!=null&&master(s)?1:0)<<7);
    if(!T.peeking){s.srRead=1;if(s.modf)s.modfSr=1;if(s.drRead&&s.ovr){s.ovr=0;T.level()}s.drRead=0}return v}   // RM0383 / RM0008: OVR clears on a DR read followed by an SR read (board part 3 S9: that SR read still shows OVR)
   if(o==0xC){const v=s.rxb;if(T.peeking)return v;s.rxne=0;if(s.ovr)s.drRead=1;s.srRead=0;T.level();if(T.dmaKick)T.dmaKick();if(rxOnly(s)&&master(s))pump(k);return v}
   if(!T.peeking)s.srRead=0;return o==0?s.cr1:o==4?s.cr2:o==0x10?s.crcpr:o==0x14?s.rxcrc:o==0x18?s.txcrc:0},
  wr(a,n,v){const k=kOf(a);if(!on(k)){diag('spiclk'+k,nm(k)+' was written while its clock is off: set RCC->'+(c.apb[k]==2?'APB2ENR':'APB1ENR')+' bit '+c.bit[k]+' first.');return}
   const s=S[k],o=a-c.base[k];v>>>=0;s.srRead&&o!=0xC&&(s.srRead=0);
   if(o==0&&s.modfSr){s.modf=0;s.modfSr=0}   // MODF clears on an SR read (with MODF set) followed by a CR1 write
   if(o==0){const was=s.cr1;if(s.sh&&((v^was)&0xBB))diag('spibr'+k,nm(k)+': BR, CPOL, CPHA or LSBFIRST changed while a frame was being sent (BSY = 1). RM0008 (25.5.1): do not change them during a transfer; wait until BSY = 0.',true);
    if((v&0x2000)&&!(was&0x2000)){s.txcrc=0;s.rxcrc=0}if((was&0x40)&&((v^was)&0x800))diag('dff'+k,nm(k)+': DFF changed while SPE = 1 (RM0008: set DFF only while the SPI is disabled).');
    s.cr1=v&0xFFFF;if(v&0x1000)s.crcNext=1;
    if((s.cr1&0x40)&&master(s)&&!nssOk(k,s)){modf(k,s);return}
    if(!(s.cr1&0x40)&&(was&0x40)){if(s.sel&&!s.sh){s.sel=false;if(T.host.spiEnd)T.host.spiEnd(k,{cy:T.cy})}}
    if(s.cr2&4)nssOut(k);pump(k);T.level();return}
   if(o==4){s.cr2=v&0xE7;nssOut(k);T.level();if(T.dmaKick)T.dmaKick();return}
   if(o==8){if(!(v&0x10))s.crcerr=0;T.level();return}
   if(o==0xC){if(s.txb!=null&&(s.cr1&0x40))diag('spitxe'+k,nm(k)+': DR was written while TXE = 0: the waiting frame was overwritten. Wait for TXE before each write.',true);
    s.txb=v&((1<<bits(s))-1);pump(k);T.level();if(T.dmaKick)T.dmaKick();return}
   if(o==0x10){s.crcpr=v&0xFFFF;return}},
  reset(){S.forEach((s,k)=>{s.gen++;Object.assign(s,fresh(),{gen:s.gen})})},
  unitReset(k){const s=S[k];s.gen++;Object.assign(s,fresh(),{gen:s.gen})},
  level(){for(let k=0;k<N;k++){const s=S[k];if(((s.cr2&0x40)&&s.rxne)||((s.cr2&0x80)&&s.txb==null&&(s.cr1&0x40))||((s.cr2&0x20)&&(s.ovr||s.modf||s.crcerr)))T.irq(c.irq[k])}}};
 // NSS as an output (SSOE): low while SPE = 1
 function nssOut(k){const s=S[k],pp=pins(k).nss;if(!pp||!T.host.pwmEdge||pp[0]>=(T.hostPorts||99)||!T.pinAF(pp[0],pp[1]))return;const lv=(s.cr2&4)&&(s.cr1&0x40)?0:1;if(s.nssLv!==lv){s.nssLv=lv;T.host.pwmEdge(pp[0],pp[1],lv)}}}
