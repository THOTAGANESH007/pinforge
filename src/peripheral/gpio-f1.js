/* GPIO, STM32F1 layout (RM0008 chapter 9.2): CRL / CRH / IDR / ODR / BSRR / BRR / LCKR.  cfg: {base, ports, hostPorts, enabled:p=>bool}
   - Five ports (A-E) as on the medium-density die; only the first cfg.hostPorts reach the board (the Blue Pill brings out A, B and PC13-15;
     PD0 / PD1 carry the 8 MHz crystal).
   - Without the port clock (RCC_APB2ENR IOPxEN) the registers read 0 and ignore writes; the pins keep their reset state (floating inputs).
   - IDR (RM0008 9.1.1, Figure 13-16): an input reads the pin; a push-pull output reads its own level; an open-drain output reads the pin
     (0 while it pulls low, the bus level while released); an alternate-function output reads the level its peripheral drives (T.afLevel);
     an analog pin reads 0 (its Schmitt trigger is off).
   - LCKR (9.2.7): the lock key sequence (LCKK 1, 0, 1, then two reads) freezes the CRL / CRH nibbles of the pins locked until the next reset.
   - Pins that still belong to the debug port (AFIO_MAPR.SWJ_CFG, T.dbgPin: PA13 / PA14 SWD, PA15 / PB3 / PB4 JTAG after reset) ignore their
     GPIO setting: the pin shows the debug function (input with its pull) and a write to ODR does not reach it. */
function GpioF1(T,c){
 const NP=c.ports,HP=c.hostPorts==null?NP:c.hostPorts;T.hostPorts=HP;
 const port=()=>({crl:0x44444444,crh:0x44444444,odr:0,lck:0,lckk:0,seq:0,idc:null});
 T.gp=[...Array(NP).keys()].map(port);
 T.shadow=[...Array(NP).keys()].map(()=>new Int32Array(16).fill(-1));
 const cfgOf=(g,i)=>(i<8?g.crl>>>(i*4):g.crh>>>((i-8)*4))&15;
 T.pinCfg=(p,i)=>cfgOf(T.gp[p],i);
 T.pinAF=(p,i)=>{if(p>=NP||!c.enabled(p))return false;const f=cfgOf(T.gp[p],i);return (f&3)!==0&&(f>>2)>=2};   // alternate-function output
 const dbg=(p,i)=>T.dbgPin?T.dbgPin(p,i):null;   // {pull: 1 up / 0 down / -1 none} while the debug port owns the pin
 T.gpioSync=function(p){if(!T.host.gpio||p>=HP)return;const g=T.gp[p],en=c.enabled(p),sh=T.shadow[p];
  for(let i=0;i<16;i++){const d=dbg(p,i),cfg=cfgOf(g,i);let mode,cnf,odr;   // (the setting object is made only when it changed)
   if(d){mode=0;cnf=d.pull<0?1:2;odr=d.pull>0?1:0}else if(en){mode=cfg&3;cnf=cfg>>2;odr=(g.odr>>i)&1}else{mode=0;cnf=1;odr=0}
   const key=mode|(cnf<<2)|(odr<<4)|32|(d?64:0);
   if(sh[i]!==key){sh[i]=key;T.host.gpio(p,i,{mode,cnf,odr})}}};
 const ext=(p,i,cnf,odr)=>p<HP&&T.host.readPin?T.host.readPin(p,i,cnf,odr):(cnf==2?odr:0);
 T.pinIn=function(p,i){const g=T.gp[p],d=dbg(p,i);if(d)return ext(p,i,d.pull<0?1:2,d.pull>0?1:0);
  const cfg=cfgOf(g,i),mode=cfg&3,cnf=cfg>>2,odr=(g.odr>>i)&1;
  if(!mode){if(cnf==0)return 0;return ext(p,i,cnf,odr)}                                       // analog: 0;  floating / pull: the pin
  if(cnf==0)return odr;if(cnf==1)return odr?ext(p,i,1,1):0;                                      // push-pull: own level; open-drain: the pin while released
  const af=T.afLevel?T.afLevel(p,i):null;return af==null?(cnf==3?ext(p,i,1,1):odr):(cnf==3&&af?ext(p,i,1,1):af)};
 // IDR. A program that polls a pin reads it every few cycles: when the host says the outside has not changed (pinStamp) and the port's
 // setting is the same, the last value is given again, except for the alternate-function outputs (their level moves with their peripheral:
 // read every time)
 const afMask=g=>{let m=0;for(let i=0;i<16;i++){const f=cfgOf(g,i);if((f&3)&&(f>>2)>=2)m|=1<<i}return m};
 const idr=(p,g)=>{const st=p<HP&&T.host.pinStamp?T.host.pinStamp():null,dk=p<2&&T.dbgPin?(dbg(0,13)?4:0)|(dbg(0,15)?1:0)|(dbg(1,4)?2:0):0;
  const C=g.idc;if(st!=null&&C&&C.st===st&&C.crl===g.crl&&C.crh===g.crh&&C.odr===g.odr&&C.dk===dk){let v=C.v;const m=C.af;
   if(m)for(let i=0;i<16;i++)if((m>>i)&1)v|=T.pinIn(p,i)<<i;return v}
  let v=0;for(let i=0;i<16;i++)v|=T.pinIn(p,i)<<i;
  if(st!=null){const af=afMask(g);g.idc={st,crl:g.crl,crh:g.crh,odr:g.odr,dk,v:v&~af,af}}else g.idc=null;return v};
 const lockMask=g=>g.lckk?g.lck:0;
 const setCr=(g,hi,v)=>{const m=lockMask(g)>>(hi?8:0);let keep=0;for(let k=0;k<8;k++)if((m>>k)&1)keep|=15<<(k*4);
  if(hi)g.crh=((g.crh&keep)|(v&~keep))>>>0;else g.crl=((g.crl&keep)|(v&~keep))>>>0;
  if(m&&((v^(hi?g.crh:g.crl))&keep)&&T.diag)T.diag('lck'+hi,'GPIO: a write to CR'+(hi?'H':'L')+' tried to change pins that LCKR has locked: they keep their configuration until the next reset.')};
 const warnDbg=(p,i,v)=>{if(!T.diag)return;const f=v&3;if(f&&dbg(p,i))T.diag('dbg'+p+i,'P'+'ABCDE'[p]+i+' is set as an output, but it still belongs to the '+(p==0&&i>=13&&i<=14?'SWD':'JTAG')+' debug port after reset (RM0008 9.3.5): the pin ignores its GPIO setting. Enable the AFIO clock and set AFIO_MAPR.SWJ_CFG ('+(p==0&&i>=13&&i<=14?'100: JTAG and SWD off, which also stops a debugger':'010: JTAG off, SWD kept')+') first.')};
 return{name:'gpio',regions:[[c.base,c.base+0x400*NP]],
  rd(a){const p=(a-c.base)>>10,o=(a-c.base)&0x3FF,g=T.gp[p];if(!c.enabled(p))return 0;
   if(o==0)return g.crl>>>0;if(o==4)return g.crh>>>0;if(o==8)return idr(p,g);if(o==12)return g.odr;
   if(o==0x18){if(T.peeking){}else if(g.seq==3)g.seq=4;else if(g.seq==4){g.seq=0;g.lckk=1}return (g.lckk<<16)|g.lck}return 0},
  wr(a,n,v){const p=(a-c.base)>>10,o=(a-c.base)&0x3FF,g=T.gp[p];if(!c.enabled(p))return;v>>>=0;
   if(n<4){const sh=(a&3)*8,m=(n==1?0xFF:0xFFFF)<<sh;const cur=o<8?(o<4?g.crl:g.crh):o==12?g.odr:0;v=((cur&~m)|((v<<sh)&m))>>>0}   // byte / halfword writes (RM0008: word, half-word and byte access)
   const ow=o&~3;
   if(ow==0){for(let i=0;i<8;i++)if((v>>>(i*4))&3&&!((g.crl>>>(i*4))&3))warnDbg(p,i,(v>>>(i*4))&15);setCr(g,0,v)}
   else if(ow==4){for(let i=0;i<8;i++)if((v>>>(i*4))&3&&!((g.crh>>>(i*4))&3))warnDbg(p,i+8,(v>>>(i*4))&15);setCr(g,1,v)}
   else if(ow==12)g.odr=v&0xFFFF;else if(ow==0x10)g.odr=((g.odr&~(v>>>16))|(v&0xFFFF))&0xFFFF;   /* BSRR: a bit set in both halves is set (RM0008 9.2.5: BSx has priority) */else if(ow==0x14)g.odr&=~(v&0xFFFF);
   else if(ow==0x18){if(g.lckk)return;const k=(v>>16)&1,l=v&0xFFFF;
    if(g.seq==0&&k){g.seq=1;g.lck=l}else if(g.seq==1&&!k&&l==g.lck)g.seq=2;else if(g.seq==2&&k&&l==g.lck)g.seq=3;else{g.seq=k?1:0;g.lck=l}return}
   else return;T.gpioSync(p);T.fire('gpio',p);if(ow<8)T.fire('gpiocfg',p)},
  reset(){T.gp.forEach(g=>Object.assign(g,port()));T.shadow.forEach(x=>x.fill(-1))},
  post(){for(let p=0;p<HP;p++)T.gpioSync(p)}}}
