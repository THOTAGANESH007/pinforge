/* LPC17xx I2C0-2, master mode (UM10360 chapter 19): the classic status-code state machine.
   Software drives it through I2CONSET / I2CONCLR (AA, SI, STO, STA, I2EN) and I2DAT; every step ends with SI = 1 and a status code in I2STAT:
     0x08 START sent, 0x10 repeated START
     master transmit: 0x18 SLA+W acked, 0x20 SLA+W nacked, 0x28 data acked, 0x30 data nacked, 0x38 arbitration lost
     master receive:  0x40 SLA+R acked, 0x48 SLA+R nacked, 0x50 data received + ACK returned (AA = 1), 0x58 data received + NACK returned (AA = 0)
   Clearing SI starts the next step: STO = stop (then STA = start again), STA = (repeated) start, otherwise the byte in I2DAT is sent / the next byte is received.
   Bit period = (I2SCLH + I2SCLL) x PCLK divider CPU cycles (plus rise time); START takes one period, repeated START 1.5, a byte + ACK 9, STOP 2
   (START and STOP measured on an LPC1768 board, 27 Dec 2026: tests/hw-validation/board5_1.txt N2201-N2206).
   Same host interface and physical-layer behaviour as the STM32F1 I2C (see i2c-v1.js): slaves through host.i2c(k, addr | write | read | stop, x, hz), pull-ups / arbitration /
   hang through host.i2cPhy, clock stretching, host.i2cLow (bus held low), host.i2cEv for the waveform and monitor.
   I2DATA_BUFFER (offset 0x2C) holds each byte that has been on the bus (address, sent or received data) once its 9th bit is done.
   Rates above 400 kHz need Fast-mode Plus, which only I2C0 has, and only with SDADRV0 and SCLDRV0 set in I2CPADCFG (UM10360 19.4.1).
   Slave mode (UM10360 19.8.3 / 19.8.4), for a master that is another I2C of the chip wired to this one (the host calls I.slv): own addresses I2ADR0-3 with
   I2MASK0-3 (bit 0 = general call), AA = 1 -> 0x60 / 0x70 (SLA+W, general call), 0x80 / 0x88 / 0x90 / 0x98 (data received, ACK / NACK returned),
   0xA8 (SLA+R), 0xB8 / 0xC0 / 0xC8 (data sent: ACK, NACK, last byte with AA = 0), 0xA0 (STOP or repeated START while addressed). While SI is set
   for a slave event the slave holds SCL low (I.held(), host.i2cHeld for the master); an event that comes while SI is still set waits for it.
   Not modelled: arbitration lost into slave mode (0x68, 0x78, 0xB0), monitor mode.
   cfg: {base:[..], irq:[..], pbit:[..], div:k=>PCLK divider, on:(k,quiet)=>bool} */
function I2cLpc17(T,c){
 const AA=4,SI=8,STO=16,STA=32,EN=64;
 const mk=k=>{const I={k,ep:0};
  const tbc=()=>Math.max(1,I.sclh+I.scll)*c.div(k)+Math.round(((T.host.i2cRise?T.host.i2cRise(k):0)+25e-9)*T.sysclk());
  const ev=o=>{o.k=k;if(T.host.i2cEv)T.host.i2cEv(o)};
  const diag=(key,msg)=>ev({ev:'diag',key,msg});
  const at=(dt,f)=>{const e=I.ep;T.sched(T.cy+Math.max(1,Math.round(dt)),()=>{if(e===I.ep)f()})};
  const host=(op,x)=>T.host.i2c?T.host.i2c(k,op,x,T.sysclk()/tbc()):(op=='read'?0xFF:false);
  const phy=(bits,dir)=>(T.host.i2cPhy?T.host.i2cPhy(k,{hz:T.sysclk()/tbc(),bits,dir}):null)||{};
  const stretch=f=>{const x=T.host.i2cStretch?T.host.i2cStretch(k):0;if(x>0)at(x,f);else f()};
  // a slave of this chip holds SCL low: wait one bit time and look again
  const waitFree=f=>{if(T.host.i2cHeld&&T.host.i2cHeld(k))at(tbc(),()=>waitFree(f));else f()};
  const firstOne=b=>{for(let i=7;i>=0;i--)if((b>>i)&1)return 7-i;return -1};
  const done=st=>{I.busy=false;I.stat=st;I.con|=SI;T.level()};
  const check=()=>{if(!I.sclh||!I.scll){diag('scl'+k,'I2SCLH / I2SCLL are 0: no SCL clock can be generated');return false}
   const hz=T.cclk()/c.div(k)/(I.sclh+I.scll),pad=k==0&&T.i2cPad?T.i2cPad():0,fmp=k==0&&(pad&5)==5;
   if(hz>1e6||(hz>400e3&&!fmp))diag('rate'+k,'bit rate '+(hz/1e3|0)+' kHz is above the '+(fmp?'1 MHz Fast-mode Plus':'400 kHz I2C')+' maximum: raise I2SCLH + I2SCLL (bit rate = PCLK / (I2SCLH + I2SCLL))'+(fmp?'':k==0?'. Up to 1 MHz is possible on I2C0 only with Fast-mode Plus pads: set SDADRV0 and SCLDRV0 in I2CPADCFG (= 0x05, UM10360 8.5.21)':'. Fast-mode Plus (up to 1 MHz) exists only on I2C0 (P0.27 / P0.28)'));
   if(I.sclh<4||I.scll<4)diag('scl4'+k,'I2SCLH = '+I.sclh+' and I2SCLL = '+I.scll+': the manual requires each of them to be 4 or more (UM10360 chapter 19, I2SCLH and I2SCLL), so this clock is outside what the chip is specified for. For a faster bit rate raise PCLK (PCLKSEL) instead');
   if(k==0&&(pad&0xA))diag('pad'+k,'I2CPADCFG has SDAI2C0 / SCLI2C0 set (bits 1 / 3): the I2C glitch filter and slew-rate control of P0.27 / P0.28 are off. UM10360 8.5.21 says that is for non-I2C use of these pins; for I2C leave them 0.');
   return true};
  // a byte that cannot complete: SCL never rises (no pull-up) or arbitration is lost (SDA cannot be released high)
  const fail=(p,bits,c0,tb)=>{I.busy=true;
   if(p.f=='hang'){ev({ev:'hang',c0,tb});diag('hang'+k,'SCL cannot rise: no pull-up resistor on SCL, so the peripheral waits forever (the firmware hangs, like real hardware)');return true}
   if(p.f=='arlo'){const bi=Math.max(0,p.bit!=null?p.bit:firstOne(bits));at((bi+1)*tb,()=>{I.own=false;ev({ev:'arlo',c0,tb,a:bits,bit:bi});
     diag('arlo'+k,p.pins?'arbitration lost (status 0x38): the I2C'+k+' pins are not selected for I2C in PINSEL, so the block cannot see or move SDA and SCL. Select SDA'+k+' and SCL'+k+' in PINSEL first':'arbitration lost (status 0x38): SDA cannot go high, so the bus has no working pull-up on SDA (or the rise time is far too slow)');done(0x38)});return true}
   I.busy=false;return false};
  const stop=()=>{
   if(!I.own){I.con&=~STO;I.go();return}
   const tb=tbc();I.busy=true;ev({ev:'P',c0:T.cy,tb});
   at(2*tb,()=>{I.busy=false;I.own=false;I.con&=~STO;I.stat=0xF8;host('stop');T.level();I.go()})};
  const start=()=>{if(!check())return;
   if(!I.own&&T.host.i2cLow&&T.host.i2cLow(k)){diag('busy'+k,'START waits: the bus is busy because SCL or SDA is held low (shorted to GND, or driven low by another pin)');at(tbc(),()=>I.go());return}   // as the chip: it waits until the bus is free (a STOP), then sends the START by itself
   const rep=I.own,tb=tbc();I.busy=true;ev({ev:rep?'Sr':'S',c0:T.cy,tb});
   at(rep?tb*1.5:tb,()=>{I.own=true;done(rep?0x10:0x08)})};
  const sendByte=(b,addr)=>{const tb=tbc(),c0=T.cy,p=phy(b,'tx');if(fail(p,b,c0,tb))return;I.busy=true;
   at(9*tb,()=>{const ack=p.f!='garble'&&host(addr?'addr':'write',b)!==false;
    waitFree(()=>stretch(()=>{ev({ev:addr?'addr':'wr',c0,tb,a:b,b,ack});I.buf=b&255;done(addr?((b&1)?(ack?0x40:0x48):(ack?0x18:0x20)):(ack?0x28:0x30))}))})};
  const recv=()=>{const tb=tbc(),c0=T.cy,p=phy(0xFF,'rx'),ackBit=(I.con&AA)?1:0;if(p.f=='hang'&&fail(p,0xFF,c0,tb))return;I.busy=true;
   at(9*tb,()=>waitFree(()=>{const b=p.f=='garble'?0xFF:host('read',ackBit)&255;
    stretch(()=>{ev({ev:'rd',c0,tb,b,ack:ackBit});I.dat=b;I.buf=b;done(ackBit?0x50:0x58)})}))};
  // ---- slave side (the host calls it for a master of this chip on the same wires)
  const sdone=st=>{if(I.con&SI){I.pend.push(st);return}I.sev=true;done(st)};   // an event while SI is still set waits for it
  const own=a=>{for(let i=0;i<4;i++){const ad=I.adr[i]&0xFE,m=I.mask[i]&0xFE;if(!ad&&!m)continue;if(!(((a<<1)^ad)&~m&0xFE))return true}return false};   // an address register left at 0 is unused
  const gcOn=()=>(I.adr[0]&1)||(I.adr[1]&1)||(I.adr[2]&1)||(I.adr[3]&1);
  I.slv=(op,x)=>{if(!(I.con&EN))return op=='read'?0xFF:false;
   if(op=='addr'){if(!(I.con&AA)||I.own)return false;const a=x>>1,gc=a==0&&gcOn();if(!gc&&(a==0||!own(a)))return false;
    I.sl=(x&1)?'tx':'rx';I.gc=gc;sdone((x&1)?0xA8:gc?0x70:0x60);return true}
   if(op=='write'){if(I.sl!='rx')return false;const ack=!!(I.con&AA);I.dat=x&255;I.buf=x&255;sdone(I.gc?(ack?0x90:0x98):(ack?0x80:0x88));if(!ack)I.sl='';return ack}
   if(op=='read'){if(I.sl!='tx')return 0xFF;const b=I.dat&255,aa=!!(I.con&AA);I.buf=b;sdone(!x?0xC0:aa?0xB8:0xC8);if(!x||!aa)I.sl='';return b}
   if(op=='stop'){if(!I.sl)return;I.sl='';sdone(0xA0)}};
  I.held=()=>(I.sev&&!!(I.con&SI))||I.pend.length>0;
  // run the next step when SI is clear and nothing is in progress
  I.go=()=>{if(I.busy||!(I.con&EN)||(I.con&SI))return;
   if(I.pend.length){I.sev=true;done(I.pend.shift());return}
   if(I.con&STO){stop();return}
   if(I.con&STA){start();return}
   const s=I.stat;
   if(s==0x08||s==0x10)sendByte(I.dat&255,true);else if(s==0x18||s==0x28)sendByte(I.dat&255,false);else if(s==0x40||s==0x50)recv()};
  I.hw=()=>{I.ep++;I.busy=false;I.own=false;I.stat=0xF8;I.sl='';I.gc=false;I.pend=[];I.sev=false};
  I.init=()=>{I.con=0;I.dat=0;I.buf=0;I.adr=[0,0,0,0];I.sclh=4;I.scll=4;I.mask=[0,0,0,0];I.mm=0;I.hw()};
  I.init();return I};
 T.i2c=c.base.map((_,k)=>mk(k));
 const kOf=a=>c.base.findIndex(b=>a>=b&&a<b+0x1000);
 return{name:'i2c',regions:c.base.map(b=>[b,b+0x1000]),
  rd(a){const k=kOf(a);if(!c.on(k))return 0;const I=T.i2c[k],o=a-c.base[k];
   if(o==0)return I.con;if(o==4)return I.stat;if(o==8)return I.dat;if(o==0xC)return I.adr[0];if(o==0x10)return I.sclh;if(o==0x14)return I.scll;if(o==0x1C)return I.mm;if(o==0x2C)return I.buf;
   if(o>=0x20&&o<=0x28)return I.adr[1+((o-0x20)>>2)];if(o>=0x30&&o<=0x3C)return I.mask[(o-0x30)>>2];return 0},
  wr(a,n,v){const k=kOf(a);if(!c.on(k))return;const I=T.i2c[k],o=a-c.base[k];
   if(o==0){const was=I.con&EN;I.con|=v&0x74;if((I.con&EN)&&!was)I.hw();I.go()}
   else if(o==0x18){I.con&=~(v&0x6C);if(!(I.con&SI))I.sev=false;if(!(I.con&EN))I.hw();I.go()}
   else if(o==8)I.dat=v&255;else if(o==0xC)I.adr[0]=v&255;else if(o==0x10)I.sclh=v&0xFFFF;else if(o==0x14)I.scll=v&0xFFFF;else if(o==0x1C)I.mm=v&15;
   else if(o>=0x20&&o<=0x28)I.adr[1+((o-0x20)>>2)]=v&255;else if(o>=0x30&&o<=0x3C)I.mask[(o-0x30)>>2]=v&0xFE;
   T.level()},
  reset(){T.i2c.forEach(I=>I.init())},
  level(){for(let k=0;k<T.i2c.length;k++){const I=T.i2c[k];if((I.con&SI)&&(I.con&EN)&&c.on(k,true))T.irq(c.irq[k])}}}}
