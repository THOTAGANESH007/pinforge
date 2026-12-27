/* LPC17xx pin connect block (PINSEL / PINMODE / PINMODE_OD), fast GPIO (FIODIR/FIOMASK/FIOPIN/FIOSET/FIOCLR), GPIO interrupts (ports 0 and 2)
   and the external interrupts EINT0-3 (P2.10-P2.13, function 1).
   Host interface is the same as for the F1 GPIO: host.gpio(port, pin, {mode, cnf, odr}) with mode 0 = input, 3 = output, cnf 0 push-pull / 1 open-drain (or floating input) / 2 pull or alternate function.
   cfg: {fio, pincon, gpioint, irq (shared GPIO irq), eintIrq:[..]} */
function GpioLpc17(T,c){
 const NP=5,z=n=>new Uint32Array(n);
 const st=T.gp={sel:z(11),mode:z(10),od:z(5),dir:z(5),mask:z(5),out:z(5)};
 const gi={enR:[0,0],enF:[0,0],stR:[0,0],stF:[0,0]};   // GPIOINT state for port 0 and port 2
 const ei={flags:0,mode:0,pol:0,last:[-1,-1,-1,-1]};
 const lastIn=[...Array(NP)].map(()=>new Int8Array(32).fill(-1));
 const shadow=[...Array(NP)].map(()=>new Int32Array(32).fill(-1));
 T.i2cPad=()=>st.pad||0;   // I2CPADCFG (UM10360 8.5.21): SDADRV0, SDAI2C0, SCLDRV0, SCLI2C0 for the I2C0 pads P0.27 / P0.28
 T.afLv=[];                                  // level getters of peripherals that drive pins (PWM1, timer match outputs): (port, pin, function) -> 0 / 1, or null if not theirs
 T.afOut=new Map();                          // "port.pin.function" -> cnf of pins a peripheral drives (2 = push-pull UART TXD, 3 = open-drain I2C), registered by the chip
 const fn=T.pinFn=(p,i)=>(st.sel[p*2+(i>>4)]>>>((i&15)*2))&3;
 const pm=T.pinMode=(p,i)=>(st.mode[p*2+(i>>4)]>>>((i&15)*2))&3;
 const inQ=(p,i)=>{const m=pm(p,i);return m==0?{mode:0,cnf:2,odr:1}:m==3?{mode:0,cnf:2,odr:0}:{mode:0,cnf:1,odr:0}};
 T.gpioSync=function(p){if(!T.host.gpio)return;const sh=shadow[p];
  for(let i=0;i<32;i++){const f=fn(p,i);let mode=0,cnf,odr;   // (as inQ for an input; the setting object is made only when it changed)
   if(f==0&&((st.dir[p]>>>i)&1)){mode=3;cnf=(st.od[p]>>>i)&1?1:0;odr=(st.out[p]>>>i)&1}
   else{const a=f!=0?T.afOut.get(p+'.'+i+'.'+f):undefined;if(a!==undefined){mode=3;cnf=a;odr=0}else{const m=pm(p,i);cnf=m==0||m==3?2:1;odr=m==0?1:0}}
   const key=1<<20|mode<<8|cnf<<4|odr;
   if(sh[i]!==key){sh[i]=key;T.host.gpio(p,i,{mode,cnf,odr})}}};
 T.pinIn=function(p,i){const f=fn(p,i);
  if(f!=0)for(const lv of T.afLv){const v=lv(p,i,f);if(v!=null)return v}   // FIOPIN shows the level the peripheral drives on the pin
  if(f==0&&((st.dir[p]>>>i)&1)){const l=(st.out[p]>>>i)&1;if(!((st.od[p]>>>i)&1)||!l)return l}
  const q=inQ(p,i);return T.host.readPin?T.host.readPin(p,i,q.cnf,q.odr):0};   // (the pin's input setting only when the outside is read: a FIOPIN read asks 32 pins)
 const fioRd=(p,o,lm=0xFFFFFFFF)=>{if(o==0)return st.dir[p];if(o==0x10)return st.mask[p];
  if(o==0x14){let v=0;const want=lm&~st.mask[p];for(let i=0;i<32;i++)if((want>>>i)&1)v|=T.pinIn(p,i)<<i;return v>>>0}   // (a byte or halfword read asks only its own pins)
  if(o==0x18)return st.out[p];return 0};
 // lm: the bits this access covers. UM10360 tables 104-110: every FIO register can also be accessed as bytes (FIOxDIR0-3, FIOxPIN0-3...) or
 // halfwords (FIOxDIRL / H...); such an access changes only its own lane, the other bits keep their value.
 const fioWr=(p,o,v,lm=0xFFFFFFFF)=>{const m=st.mask[p]|~lm;v&=lm;
  if(o==0)st.dir[p]=((st.dir[p]&~lm)|v)>>>0;else if(o==0x10){st.mask[p]=((st.mask[p]&~lm)|v)>>>0;return}
  else if(o==0x14)st.out[p]=((st.out[p]&m)|(v&~m))>>>0;else if(o==0x18)st.out[p]=(st.out[p]|(v&~m))>>>0;else if(o==0x1C)st.out[p]=(st.out[p]&~(v&~m))>>>0;else return;
  T.gpioSync(p);if(gi.enR[0]|gi.enF[0]|gi.enR[1]|gi.enF[1])scanInt()};
 const lane=(a,n)=>{const o=(a-c.fio)&0x1F,sh=(o&3)*8;return{p:(a-c.fio)>>5,o:o&~3,sh,lm:n==1?0xFF<<sh:n==2?0xFFFF<<sh:0xFFFFFFFF}};
 // ---- edge / level detection, called by the host whenever a pin level may have changed
 const evalEint=()=>{for(let e=0;e<4;e++){const pin=10+e;if(fn(2,pin)!=1){ei.last[e]=-1;continue}
   const v=T.pinIn(2,pin)?1:0,bit=1<<e,pol=(ei.pol>>e)&1;   // the pin with its own PINMODE pull (board part 6 E15-E17: a pull-down holds EINT3 low)
   if((ei.mode>>e)&1){if(ei.last[e]>=0&&ei.last[e]!=v&&(pol?v:!v))ei.flags|=bit}
   else{if(v==pol)ei.flags|=bit;else ei.flags&=~bit}
   ei.last[e]=v}};
 // GPIO interrupts see a pin's level whatever drives it: the outside, its pull resistor, or the pin itself as an output (LPC1768 board,
 // part 6 E9: an output pin set high sets IO0IntStatR)
 const scanInt=()=>{
  for(const[p,k]of[[0,0],[2,1]])for(let i=0;i<32;i++){
   if(fn(p,i)!=0||!(((gi.enR[k]|gi.enF[k])>>>i)&1)){lastIn[p][i]=-1;continue}   // (a pin with no edge enabled is not looked at)
   const v=T.pinIn(p,i)?1:0,l=lastIn[p][i];
   if(l>=0&&l!=v){if(v&&((gi.enR[k]>>>i)&1))gi.stR[k]|=1<<i;if(!v&&((gi.enF[k]>>>i)&1))gi.stF[k]|=1<<i}
   lastIn[p][i]=v}
  evalEint();T.level()};
 T.setPin=scanInt;
 T.eintRd=o=>o==0x140?ei.flags:o==0x148?ei.mode:o==0x14C?ei.pol:0;
 T.eintWr=(o,v)=>{if(o==0x140){ei.flags&=~(v&0xF);evalEint()}else if(o==0x148){ei.mode=v&0xF;evalEint()}else if(o==0x14C){ei.pol=v&0xF;evalEint()}T.level()};
 const pcon=()=>(T.pconpOn?T.pconpOn(15,'GPIO / pin connect block / GPIO interrupts'):true);
 return{name:'gpio',regions:[[c.fio,c.fio+0x20*NP],[c.pincon,c.pincon+0x80],[c.gpioint,c.gpioint+0x40]],
  rd(a,n=4){
   if(a>=c.fio&&a<c.fio+0x20*NP){if(!pcon())return 0;const L=lane(a,n);return((fioRd(L.p,L.o,L.lm)&L.lm)>>>L.sh)>>>0}
   if(a>=c.pincon){if(!pcon())return 0;const o=a-c.pincon;if(o<0x2C)return st.sel[o>>2];if(o>=0x40&&o<0x68)return st.mode[(o-0x40)>>2];if(o>=0x68&&o<0x7C)return st.od[(o-0x68)>>2];if(o==0x7C)return st.pad;return 0}
   if(!pcon())return 0;const o=a-c.gpioint;
   if(o==0)return((gi.stR[0]|gi.stF[0])?1:0)|((gi.stR[1]|gi.stF[1])?4:0);
   if(o==4)return gi.stR[0];if(o==8)return gi.stF[0];if(o==0x10)return gi.enR[0];if(o==0x14)return gi.enF[0];
   if(o==0x24)return gi.stR[1];if(o==0x28)return gi.stF[1];if(o==0x30)return gi.enR[1];if(o==0x34)return gi.enF[1];return 0},
  wr(a,n,v){
   if(a>=c.fio&&a<c.fio+0x20*NP){if(pcon()){const L=lane(a,n);fioWr(L.p,L.o,(v<<L.sh)>>>0,L.lm>>>0)}return}
   if(a>=c.pincon){if(!pcon())return;const o=a-c.pincon;
    if(o<0x2C){st.sel[o>>2]=v;T.gpioSync((o>>2)>>1)}else if(o>=0x40&&o<0x68){st.mode[(o-0x40)>>2]=v;T.gpioSync(((o-0x40)>>2)>>1)}else if(o>=0x68&&o<0x7C){st.od[(o-0x68)>>2]=v;T.gpioSync((o-0x68)>>2)}else if(o==0x7C)st.pad=v&15
    if(o<0x68){T.pinSelChanged&&T.pinSelChanged();scanInt()}return}   // PINSEL or PINMODE: a pin function or pull change can be an edge for a capture input
   if(!pcon())return;const o=a-c.gpioint;
   if(o==0x0C){gi.stR[0]&=~v;gi.stF[0]&=~v}else if(o==0x2C){gi.stR[1]&=~v;gi.stF[1]&=~v}   // IOnIntClr: write 1 to clear
   else if(o==0x10||o==0x14||o==0x30||o==0x34){const k=o>=0x30?1:0,p=k?2:0,was=gi.enR[k]|gi.enF[k];if(o&4)gi.enF[k]=v;else gi.enR[k]=v;
    const nw=(gi.enR[k]|gi.enF[k])&~was;   // an edge enabled now is seen from the level the pin has now
    if(nw)for(let i=0;i<32;i++)if(((nw>>>i)&1)&&fn(p,i)==0)lastIn[p][i]=T.pinIn(p,i)?1:0}
   T.level()},
  reset(){for(const k of['sel','mode','od','dir','mask','out'])st[k].fill(0);st.pad=0;gi.enR=[0,0];gi.enF=[0,0];gi.stR=[0,0];gi.stF=[0,0];ei.flags=ei.mode=ei.pol=0;ei.last=[-1,-1,-1,-1];lastIn.forEach(a=>a.fill(-1));shadow.forEach(a=>a.fill(-1))},
  post(){for(let p=0;p<NP;p++)T.gpioSync(p)},
  level(){if(!pcon())return;if(gi.stR[0]|gi.stF[0]|gi.stR[1]|gi.stF[1])T.irq(c.irq);for(let e=0;e<4;e++)if((ei.flags>>e)&1)T.irq(c.eintIrq[e])}}}
