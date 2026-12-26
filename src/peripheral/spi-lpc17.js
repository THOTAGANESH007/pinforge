/* LPC17xx legacy SPI (SPI0, UM10360 chapter 17): master mode, 8 to 16 bit transfers, CPOL / CPHA, LSB first, SPIF / WCOL / ROVR / MODF / ABRT, S0SPINT.
   Registers: S0SPCR 0x00 (BitEnable 2, CPHA 3, CPOL 4, MSTR 5, LSBF 6, SPIE 7, BITS 11:8), S0SPSR 0x04 (read only: ABRT 3, MODF 4, ROVR 5, WCOL 6, SPIF 7),
   S0SPDR 0x08 (16 bit), S0SPCCR 0x0C (clock counter: SCK = PCLK_SPI / S0SPCCR, even and >= 8 in master mode), S0SPINT 0x1C (bit 0, write 1 to clear).
   Master transfer (manual 17.7.2): a write to S0SPDR starts it; SPIF is set when it is done; SPIF (and WCOL) clear by reading S0SPSR and then
   accessing S0SPDR. A write to S0SPDR while a transfer runs is a write collision (WCOL): the data is ignored. A transfer that completes while SPIF is
   still set (the last data was not read) is a read overrun (ROVR). Mode fault: SSEL (P0.16 with its SSEL function) driven low while the SPI is a
   master sets MODF, clears MSTR and stops the drivers; MODF clears by reading S0SPSR and then writing S0SPCR. With SPIE = 1, SPIF or MODF set
   S0SPINT, which requests the SPI interrupt (IRQ 13) until it is cleared by writing 1.
   Pins (PINSEL function 3): SCK P0.15, SSEL P0.16, MISO P0.17, MOSI P0.18; SSP0 uses the same pins with function 2, so only one of them works at a time.
   The bus: host.spiXfer(2, ...), the same as SSP0 / SSP1 (k = 0, 1); the legacy SPI is "SPI port 2" there. It does not drive SSEL (an input).
   Not modelled: slave mode (it needs an SPI master part on the bus; reported), the test registers SPTCR / SPTSR.
   Checked on an LPC1768 board (25 Dec 2026, J lines): SPIF about 7 PCLK + 8 bits after the write (with register reads 5 PCLK slower, as for the SSP); a write to S0SPDR
   while SPIF from the last transfer is still set is a write collision (WCOL), not a read overrun. Not settled: MODF (P0.16 pulled down as SSEL gave no mode fault on that
   board), and what an odd or too small S0SPCCR does ("unpredictable": the model warns and runs). */
function SpiLpc17(T,c){
 const s={cr:0,sr:0,dr:0,ccr:0,int:0,busy:false,gen:0,srRead:false,modfRead:false};
 // APB timing measured on an LPC1768 board (25 Dec 2026, J11, as for the SSP: Z1-Z7): a CPU read of an SPI register takes RDC PCLK cycles more, a transfer starts SYNC PCLK cycles after the S0SPDR write
 const SYNC=7;   // (the slower register reads: the chip's APB timing, T.busRd in lpc1768.js)
 const K=2,pinOk=(p,i)=>T.pinFn(p,i)===3;
 const bits=()=>(s.cr&4)?(((s.cr>>8)&15)||16):8;
 const rev=(v,n)=>{let o=0;for(let i=0;i<n;i++)o|=((v>>i)&1)<<(n-1-i);return o};
 const setDirs=()=>{let ch=false;for(const [p,i] of [[0,15],[0,18]]){const key=p+'.'+i+'.3',m=(s.cr&0x20)!=0,has=T.afOut.has(key);if(m&&!has){T.afOut.set(key,2);ch=true}else if(!m&&has){T.afOut.delete(key);ch=true}}if(ch)T.gpioSync(0)};
 const flag=b=>{s.sr|=b;if(s.cr&0x80)s.int|=1;T.level()};   // S0SPINT: set when an interrupt is generated, i.e. with SPIE = 1 (UM10360 17.7.1 / 17.7.7; board line J12)
 const modfCheck=()=>{if((s.cr&0x20)&&pinOk(0,16)&&T.pinIn(0,16)===0){s.gen++;s.busy=false;s.cr&=~0x20;setDirs();flag(0x10);
  T.diag('spimodf','SPI mode fault: P0.16 is set to SSEL (PINSEL1 bits 1:0 = 11) and is driven low while the SPI is a master, so the SPI switched itself to slave (MSTR = 0) and stops (MODF). In master mode set P0.16 to GPIO and use it as the chip select, or keep it high.');return true}return false};
 const start=v=>{
  if(!(s.cr&0x20)){T.diag('spislave','SPI (legacy SPI0) S0SPDR was written in slave mode (S0SPCR.MSTR = 0): a slave only sends when a master clocks it, and PinForge has no SPI master part yet, so nothing happens. Set MSTR (bit 5) for master mode.');return}
  if(modfCheck())return;
  if(!pinOk(0,15))T.diag('spisck','SPI is sending but P0.15 is not set to SCK (PINSEL0 bits 31:30 = 11): no clock appears on a pin.');
  if(!pinOk(0,18))T.diag('spimosi','SPI is sending but P0.18 is not set to MOSI (PINSEL1 bits 5:4 = 11): the data does not reach a pin.');
  if(!pinOk(0,17))T.diag('spimiso','SPI is reading but P0.17 is not set to MISO (PINSEL1 bits 3:2 = 11): the chip does not see the device.',true);
  const n=bits();if(s.cr&4&&((s.cr>>8)&15)>0&&((s.cr>>8)&15)<8)T.diag('spibits','SPI S0SPCR BITS = '+((s.cr>>8)&15)+' is reserved: use 8 (1000) to 15 (1111), or 0 for 16 bits.');
  if(s.ccr<8||(s.ccr&1))T.diag('spiccr','SPI S0SPCCR = '+s.ccr+': in master mode it must be an even number of 8 or more (UM10360 17.7.4; otherwise "unpredictable behavior"). SCK = PCLK / S0SPCCR.');
  const bc=c.div()*Math.max(2,s.ccr);if(!s.ccr)return;
  const cpol=(s.cr>>4)&1,cpha=(s.cr>>3)&1,lsb=(s.cr>>6)&1,mask=n>=16?0xFFFF:(1<<n)-1,out=lsb?rev(v&mask,n):v&mask;
  let r;if(pinOk(0,15)&&pinOk(0,18)&&T.host.spiXfer)r=T.host.spiXfer(K,{cy:T.cy,cpol,cpha,frf:0,bits:n,bc,out,cont:false});
  let inw=r===undefined||r===null?(pinOk(0,17)&&T.host.readPin&&T.pinIn(0,17)?mask:0):r&mask;if(lsb)inw=rev(inw,n);
  s.busy=true;const g=++s.gen;
  T.sched(T.cy+SYNC*c.div()+n*bc,()=>{if(s.gen!==g)return;s.busy=false;if(s.sr&0x80)s.sr|=0x20;s.dr=inw;flag(0x80)})};
 return{name:'spi',regions:[[c.base,c.base+0x1000]],
  rd(a){if(!c.on())return 0;const o=a-c.base;
   switch(o){
    case 0x00:return s.cr;
    case 0x04:{const v=s.sr;if(T.peeking)return v;s.srRead=(v&0xC0)!=0;s.modfRead=(v&0x10)!=0;s.sr&=~0x28;return v}   // ABRT and ROVR clear on this read
    case 0x08:if(s.srRead&&!T.peeking){s.sr&=~0xC0;s.srRead=false}return s.dr;
    case 0x0C:return s.ccr;case 0x1C:return s.int}
   return 0},
  wr(a,n,v){if(!c.on())return;const o=a-c.base;
   switch(o){
    case 0x00:{s.cr=v&0xFFC;if(s.modfRead){s.sr&=~0x10;s.modfRead=false}setDirs();modfCheck();break}
    case 0x08:{const sr0=s.srRead;if(sr0){s.sr&=~0xC0;s.srRead=false}
     if(s.busy||(s.sr&0x80)){s.sr|=0x40;T.diag('spiwcol','SPI write collision (WCOL): S0SPDR was written while a transfer was still running, or before SPIF from the last one was cleared (read S0SPSR, then S0SPDR): the new data is ignored. Wait for S0SPSR.SPIF (bit 7), read S0SPDR, then write the next byte.');break}
     start(v&0xFFFF);break}
    case 0x0C:s.ccr=v&255;break;
    case 0x1C:if(v&1)s.int=0;break}
   T.level()},
  reset(){s.gen++;Object.assign(s,{cr:0,sr:0,dr:0,ccr:0,int:0,busy:false,srRead:false,modfRead:false});T.afOut.delete('0.15.3');T.afOut.delete('0.18.3')},
  level(){if(c.on(true)&&(s.cr&0x80)&&(s.int&1))T.irq(c.irq)}}}
