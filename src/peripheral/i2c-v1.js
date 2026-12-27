/* ---- I2C1 / I2C2 (RM0008) with cycle-based timing and a physical-layer hook: master mode, and slave mode for a master that is another I2C of the same chip ----
   Slave devices:  T.host.i2c(k, op, x, hz)   op = addr | write | read | stop
   Slave mode (RM0008 26.3.2): I.slv(op, x) is called by the host when this peripheral is wired to the bus of another I2C of the chip that is master:
   own address OAR1 (7 bit; ENDUAL + OAR2; ENGC general call) with ACK = 1 -> ADDR, TRA, BUSY; received bytes -> RXNE (BTF when DR is still full);
   bytes to send come from DR (TXE); the master's NACK -> AF; STOP after a received byte -> STOPF (cleared by reading SR1, then writing CR1).
   While ADDR is set, while a received byte waits behind a full DR, or while a byte to send is missing, the slave holds SCL low: I.held(),
   T.host.i2cHeld(k) for the master, which then waits (clock stretching, NOSTRETCH = 0). 10-bit addressing is not modelled.
   Physical layer: T.host.i2cPhy(k,{hz,bits,dir}) -> {f:'hang'|'arlo'|'garble'}   T.host.i2cRise(k) -> seconds   T.host.i2cLow(k) -> bool
   T.host.i2cStretch(k) -> extra CPU cycles a slave holds SCL low after a byte;  T.host.i2cEv(o) -> waveform / monitor / diagnostics */
function makeI2C(T,k,c){c=c||{};
 const SB=1,ADDR=2,BTF=4,RXNE=64,TXE=128,ARLO=0x200,AF=0x400,I={k,ep:0};
 const div=()=>T.pclk1Div();
 I.pclk=()=>T.sysclk()/div();
 // why the peripheral cannot generate a clock at all ('' = fine)
 I.check=()=>{const f=I.cr2&63;if(f<2||f>50)return 'CR2.FREQ is '+f+' MHz: it must be set to the PCLK1 frequency in MHz (2 to 50)';
  const p=I.pclk(),fm=I.ccr&0x8000,du=I.ccr&0x4000,need=fm?(du?10e6:4e6):2e6;
  if(p<need)return 'PCLK1 is '+(p/1e6)+' MHz, but '+(fm?(du?'fast mode with DUTY=1':'fast mode'):'standard mode')+' needs at least '+need/1e6+' MHz';return ''};
 const base=()=>{const c=Math.max(1,I.ccr&0xFFF),f=(I.ccr&0x8000)?((I.ccr&0x4000)?25:3):2;return f*c*div()};
 // SCL period in CPU cycles (RM0008 26.3.3, SCL master clock generation): the high time counts from the moment the peripheral releases SCL;
 // TRISE PCLK1 periods later it looks at SCL, and if the line is still low (slow rise through the pull-up, or a slave stretching) the
 // count waits until SCL is seen high. So with TRISE right (max rise time + 1) the period is the CCR period whatever the rise time; with
 // TRISE too small a slow rise makes every clock longer. Seen high = rise time to VIH + about 25 ns (input filter, synchronisation).
 const tbc=()=>{const det=Math.round(((T.host.i2cRise?T.host.i2cRise(k):0)+25e-9)*T.sysclk());return base()+Math.max(0,det-(I.trise||0)*div())};
 const ev=o=>{o.k=k;if(T.host.i2cEv)T.host.i2cEv(o)};
 const diag=(key,msg)=>ev({ev:'diag',key,msg});
 // mistakes in the firmware's sequence (RM0008 26.3.3): a warning in the Serial Monitor like the other peripherals' (note: hidden note only)
 const cdiag=(key,msg,note)=>{if(T.diag)T.diag(key+k,'I2C'+(k+1)+': '+msg,note)};
 const at=(dt,f)=>{const e=I.ep;T.sched(T.cy+Math.max(1,Math.round(dt)),()=>{if(e===I.ep)f()})};
 const host=(op,x)=>T.host.i2c?T.host.i2c(k,op,x,T.sysclk()/tbc()):(op=='read'?0xFF:false);
 const phy=(bits,dir)=>(T.host.i2cPhy?T.host.i2cPhy(k,{hz:T.sysclk()/tbc(),bits,dir}):null)||{};
 const stretch=f=>{const x=T.host.i2cStretch?T.host.i2cStretch(k):0;if(x>0)at(x,f);else f()};
 // a slave of this chip holds SCL low: wait one bit time and look again
 const waitFree=f=>{if(T.host.i2cHeld&&T.host.i2cHeld(k))at(tbc(),()=>waitFree(f));else f()};
 const firstOne=b=>{for(let i=7;i>=0;i--)if((b>>i)&1)return 7-i;return -1};
 I.hw=()=>{I.ep++;I.sr1=0;I.sr2=0;I.dr=0;I.sh=0;I.shFull=false;I.busy=false;I.mode='';I.smode='';I.txFull=false;I.stopfRead=false;I.addrRead=false;I.stopReq=false;I.startReq=false;I.rxIdx=0;I.lastAck=0;I.cr1&=~0x300};
 I.init=()=>{I.cr1=I.cr2=I.oar1=I.oar2=I.ccr=0;I.trise=2;I.hw()};
 I.low=()=>!!(T.host.i2cLow&&T.host.i2cLow(k));
 I.after=()=>{I.tryStop();I.tryStart();T.level()};
 // a byte that cannot complete: SCL never rises (no pull-up) or arbitration is lost (SDA cannot be released high)
 I.fail=(p,bits,c0,tb,a)=>{I.busy=true;
  if(p.f=='hang'){ev({ev:'hang',c0,tb});diag('hang'+k,'SCL cannot rise: no pull-up resistor on SCL, so the peripheral waits forever (the firmware hangs, like real hardware)');return true}
  if(p.f=='arlo'){const bi=Math.max(0,p.bit!=null?p.bit:firstOne(bits));at((bi+1)*tb,()=>{I.busy=false;I.sr1|=ARLO;I.sr2&=~5;I.mode='arlo';ev({ev:'arlo',c0,tb,a:bits,bit:bi});
    if(p.pins)diag('arlopin'+k,'arbitration lost (ARLO): SCL and SDA are not set to alternate-function open-drain outputs (CNF = 11, MODE not 00: for example GPIO_AF_OD_2MHZ), so the I2C block\'s signals never reach the pins. The peripheral dropped out of master mode');
    else diag('arlo'+k,'arbitration lost (ARLO): SDA cannot go high, so the bus has no working pull-up on SDA (or the rise time is far too slow). The peripheral dropped out of master mode');I.after()});return true}
  I.busy=false;return false};
 I.tryStart=()=>{if(!I.startReq||I.busy||!(I.cr1&1))return;
  const why=I.check();if(why){diag('chk'+k,'START ignored: '+why);return}
  if((I.sr2&2||I.low())&&!(I.sr2&1)){if(I.low())diag('busy'+k,'START waits: the bus is busy because SCL or SDA is held low (shorted to GND, or driven low by another pin)');at(tbc(),()=>I.tryStart());return}   // as the chip: the START goes out by itself once the bus is free
  {const f=I.cr2&63,fm=I.ccr&0x8000,want=fm?Math.floor(0.3*f)+1:f+1;
   if(I.trise<want)cdiag('trise','TRISE is '+I.trise+', but RM0008 (26.6.9) wants the maximum SCL rise time of the bus in PCLK1 periods + 1: '+want+' here ('+(fm?'300 ns, fast mode':'1000 ns, standard mode')+', FREQ = '+f+' MHz). Too small, and a slow SCL rise makes every clock longer.',true)}
  I.startReq=false;const rep=!!(I.sr2&1),tb=tbc();I.busy=true;I.sr1&=~BTF;
  ev({ev:rep?'Sr':'S',c0:T.cy,tb});
  at(rep?tb*1.5:tb*(c.startTb||0.5),()=>{I.busy=false;I.sr1|=SB;I.sr2|=3;I.cr1&=~0x100;I.mode='';I.rxIdx=0;T.level()})};
 I.tryStop=()=>{if(!I.stopReq||I.busy||!(I.cr1&1))return;if(!(I.sr2&1)){I.stopReq=false;I.cr1&=~0x200;return}
  if(I.mode=='tx'&&!(I.sr1&TXE))return;
  if(I.mode=='rx'&&I.lastAck)cdiag('rxack','the last byte before the STOP was acknowledged (ACK = 1). A master receiver must answer the last byte with a NACK: clear ACK before that byte arrives (RM0008 26.3.3, EV7_1). After an ACK the slave starts sending another byte, and if its first bit is 0 it holds SDA low and the STOP cannot be made.');
  I.stopReq=false;const tb=tbc();I.busy=true;ev({ev:'P',c0:T.cy,tb});
  at(tb,()=>{I.busy=false;I.sr1&=~(BTF|SB);I.sr2&=~7;I.cr1&=~0x200;I.mode='';I.rxIdx=0;host('stop');I.after()})};
 I.sendAddr=a=>{const tb=tbc(),c0=T.cy,p=phy(a,'tx');if(I.fail(p,a,c0,tb,a))return;I.busy=true;
  at((c.addrTb||9)*tb,()=>{const ack=p.f!='garble'&&host('addr',a)!==false,rw=a&1;
   waitFree(()=>stretch(()=>{I.busy=false;ev({ev:'addr',c0,tb,a,ack});
    if(ack){I.sr1|=ADDR;I.mode=rw?'rx':'tx';I.sr2=(I.sr2&~4)|(rw?0:4);if(!rw)I.sr1|=TXE;I.rxIdx=0}else{I.sr1|=AF;I.mode='nak'}
    I.after()}))})};
 I.pump=()=>{if(I.busy||I.mode!='tx'||(I.sr1&TXE)||(I.sr1&ADDR))return;const b=I.dr&255,tb=tbc(),c0=T.cy,p=phy(b,'tx');I.sr1|=TXE;
  if(I.fail(p,b,c0,tb,b)){T.level();return}I.busy=true;
  at(9*tb,()=>{const ack=p.f!='garble'&&host('write',b)!==false;
   waitFree(()=>stretch(()=>{I.busy=false;ev({ev:'wr',c0,tb,b,ack});
    if(!ack){I.sr1|=AF;I.mode='nak'}else if(!(I.sr1&TXE))I.pump();else I.sr1|=BTF;
    I.after()}))});T.level()};
 I.startRx=()=>{if(I.busy||I.mode!='rx')return;const tb=tbc(),c0=T.cy,p=phy(0xFF,'rx');if(p.f=='hang'&&I.fail(p,0xFF,c0,tb,0xFF))return;I.busy=true;
  at(9*tb,()=>waitFree(()=>{const ackBit=((I.cr1&0x800)&&I.rxIdx==0)||(I.cr1&0x400)?1:0,b=p.f=='garble'?0xFF:host('read',ackBit)&255;
   stretch(()=>{I.busy=false;ev({ev:'rd',c0,tb,b,ack:ackBit});I.rxIdx++;I.lastAck=ackBit;
    if(!(I.sr1&RXNE)){I.dr=b;I.sr1|=RXNE}else{I.sh=b;I.shFull=true;I.sr1|=BTF}
    if(!ackBit)I.mode='rxdone';
    I.tryStop();if(I.mode=='rx'&&!I.shFull&&!I.stopReq)I.startRx();T.level()})}))};
 // ---- slave side (called by the host for the chip's own master on the same wires)
 I.slv=(op,x)=>{if(!(I.cr1&1))return op=='read'?0xFF:false;
  if(op=='addr'){const a=x>>1,own1=(I.oar1&0x8000)?-1:(I.oar1>>1)&0x7F,own2=(I.oar2&1)?(I.oar2>>1)&0x7F:-1,gc=!!(I.cr1&0x40)&&a==0;
   if(!(I.cr1&0x400)||(I.sr2&1))return false;   // ACK = 0 (the address is not acknowledged), or this I2C is a master itself
   if(a!==own1&&a!==own2&&!gc)return false;
   I.smode=(x&1)?'stx':'srx';I.txFull=false;I.shFull=false;I.sr1=(I.sr1&~(TXE|RXNE|BTF|0x10))|ADDR;I.sr2=(I.sr2&~0x95)|2|((x&1)?4:0)|(gc?0x10:0)|(a===own2&&a!==own1?0x80:0);T.level();return true}
  if(op=='write'){if(I.smode!='srx')return false;const ack=!!(I.cr1&0x400);if(!(I.sr1&RXNE)){I.dr=x&255;I.sr1|=RXNE}else{I.sh=x&255;I.shFull=true;I.sr1|=BTF}T.level();return ack}
  if(op=='read'){if(I.smode!='stx')return 0xFF;const b=I.txFull?I.dr&255:0xFF;I.txFull=false;I.sr1|=TXE;if(!x){I.sr1|=AF;I.smode='sdone'}T.level();return b}
  if(op=='stop'){const was=I.smode;if(!was)return;I.smode='';I.sr1&=~ADDR;if(!x){I.sr2&=~0x96;if(was=='srx')I.sr1|=0x10}T.level()}};   // x: a repeated START, not a STOP
 I.held=()=>I.smode!==''&&(!!(I.sr1&ADDR)||(I.smode=='srx'&&I.shFull)||(I.smode=='stx'&&!I.txFull));
 I.clearAddr=()=>{I.sr1&=~ADDR;I.addrRead=false;if(I.smode=='stx')I.sr1|=TXE;if(I.mode=='tx')I.pump();else if(I.mode=='rx')I.startRx();T.level()};
 I.rd=o=>{switch(o){
  case 0:return I.cr1;case 4:return I.cr2;case 8:return I.oar1;case 0xC:return I.oar2;
  case 0x10:{const v=I.dr&255;if(T.peeking)return v;if(I.smode=='srx'){if(I.shFull){I.dr=I.sh;I.shFull=false;I.sr1&=~BTF}else I.sr1&=~RXNE;T.level();return v}if(I.mode=='rx'||I.mode=='rxdone'){if(I.shFull){I.dr=I.sh;I.shFull=false;I.sr1&=~BTF;I.startRx()}else I.sr1&=~RXNE}else I.sr1&=~RXNE;T.level();return v}
  case 0x14:if(!T.peeking){if(I.sr1&ADDR)I.addrRead=true;if(I.sr1&0x10)I.stopfRead=true}return I.sr1;
  case 0x18:{const v=I.sr2|((!(I.sr2&1)&&I.low())?2:0);if(I.addrRead&&(I.sr1&ADDR)&&!T.peeking)I.clearAddr();return v}
  case 0x1C:return I.ccr;case 0x20:return I.trise}return 0};
 I.wr=(o,v)=>{switch(o){
  case 0:{if(v&0x8000){I.cr1=0x8000;I.hw();T.level();return}
   if(I.stopfRead){I.stopfRead=false;I.sr1&=~0x10;I.sr2&=~2}   // STOPF: read SR1, then write CR1
   if(I.cr1&0x1300)cdiag('cr1p','CR1 was written while START, STOP or PEC was still set. RM0008 (26.6.1, note): do not write CR1 until the hardware has cleared that bit, or a second START / STOP / PEC request can be made.',true);
   if((v&0x200)&&!(I.cr1&0x200)&&(I.cr1&1)&&I.mode=='tx'&&!(I.sr1&TXE))cdiag('stopdr','STOP was set while a byte was still waiting in DR (TxE = 0). The stop comes after the byte being sent now (RM0008 26.6.1), so the waiting byte may never go out: set STOP only when TxE = 1 or BTF = 1 (EV8_2, RM0008 26.3.3).');
   const pe0=I.cr1&1;I.cr1=(v&0xBFFB&~0x8000&~0x300)|(I.cr1&0x300);if(!(v&1)){if(pe0){I.hw();I.cr1&=~0x300}}
   if((v&1)){if(v&0x100){I.startReq=true;I.cr1|=0x100;I.tryStart()}if(v&0x200){I.stopReq=true;I.cr1|=0x200;I.tryStop()}}T.level();return}
  case 4:I.cr2=v&0x1F3F;T.level();return;
  case 8:I.oar1=v&0xC3FF;return;case 0xC:I.oar2=v&0xFF;return;
  case 0x10:if(!(I.cr1&1))return;I.dr=v&255;
   if(I.smode=='stx'||I.smode=='sdone'){I.txFull=true;I.sr1&=~(TXE|BTF);T.level();return}
   if(I.sr1&SB){I.sr1&=~SB;I.sendAddr(v&255)}else if(I.mode=='tx'){I.sr1&=~(TXE|BTF);I.pump()}T.level();return;
  case 0x14:{const m=0xDF00;I.sr1=(I.sr1&~m)|(I.sr1&v&m);T.level();return}
  case 0x1C:if(I.cr1&1)cdiag('ccrpe','CCR was written while the peripheral is enabled (PE = 1): RM0008 (26.6.8) allows it only with PE = 0.',true);I.ccr=v&0xCFFF;return;
  case 0x20:if(I.cr1&1)cdiag('trpe','TRISE was written while the peripheral is enabled (PE = 1): RM0008 (26.6.9) allows it only with PE = 0.',true);I.trise=v&0x3F;return}};
 I.init();return I}

/* I2C master module (RM0008 / STM32F1 + F4 "v1" IP). cfg: {base:[...], size, evIrq:[..], erIrq:[..], enabled:k=>bool} */
function I2CModule(T,c){
 T.i2c=c.base.map((_,k)=>makeI2C(T,k,c));
 T.i2cOn=c.enabled;
 // DMA requests (CR2.DMAEN, RM0008 26.3.7): TX while TXE in master transmitter mode, RX while RXNE; LAST is stored (the NACK after the last
 // DMA byte is not generated automatically yet: set ACK = 0 yourself before the last byte)
 if(T.dmaLevel)T.i2c.forEach((I,k)=>{T.dmaLevel('I2C'+(k+1)+'_TX',()=>T.i2cOn(k)&&(I.cr2&0x800)&&(I.sr1&0x80)&&(I.mode=='tx'||I.smode=='stx'));T.dmaLevel('I2C'+(k+1)+'_RX',()=>T.i2cOn(k)&&(I.cr2&0x800)&&(I.sr1&0x40))});
 const kOf=a=>{for(let k=0;k<c.base.length;k++)if(a>=c.base[k]&&a<c.base[k]+c.size)return k;return -1};
 return{name:'i2c',regions:c.base.map(b=>[b,b+c.size]),
  rd(a){const k=kOf(a);return T.i2cOn(k)?T.i2c[k].rd(a&0x3FF)>>>0:0},
  wr(a,n,v){const k=kOf(a);if(T.i2cOn(k))T.i2c[k].wr(a&0x3FF,v)},
  reset(){T.i2c.forEach(x=>x.init())},
  level(){for(let k=0;k<T.i2c.length;k++){const I=T.i2c[k];if(T.dmaKick&&(I.cr2&0x800)&&(I.sr1&0xC0))T.dmaKick();if((I.cr2&0x200)&&((I.sr1&0x1F)||((I.cr2&0x400)&&(I.sr1&0xC0))))T.irq(c.evIrq[k]);if((I.cr2&0x100)&&(I.sr1&0xF00))T.irq(c.erIrq[k])}}}}
