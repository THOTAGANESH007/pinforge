/* STM32F1 timers: TIM1 (advanced-control, RM0008 chapter 14) and TIM2-TIM4 (general-purpose, chapter 15), one model.
   cfg: {units:[{name, base, apb, bit (RCC enable bit), adv (TIM1), irq:{up,cc,trg,brk} or a number, itr:[ITR0..3 unit names], pins: AFIO name}]}
   Time base: CK_INT = T.timclk(apb) (PCLKx, or 2 x PCLKx when the APB prescaler is not 1); PSC and ARR (ARPE) are preloaded and take effect at the
   update event (UEV); counter modes up, down and the three center-aligned modes; UDIS, URS, OPM; UG / CCxG / TG / (TIM1) COMG, BG; the TIM1
   repetition counter (RCR).
   Channels: output compare (frozen, active / inactive / toggle on match, forced, PWM 1 / 2) with CCRx preload (OCxPE), polarity (CCxP) and
   enable (CCxE); input capture from TI1-TI4 (TI1S XOR input) with polarity, the input prescaler ICxPSC and the digital filter ICxF (an input must
   stay stable N samples at fSAMPLING: shorter pulses are ignored, accepted edges arrive that much later), CCxOF on a capture over an unread one;
   reading CCRx in capture mode clears CCxIF.
   Slave mode controller (SMS): encoder modes 1-3, reset, gated, trigger, external clock mode 1, and external clock mode 2 (SMCR.ECE, ETR pin
   with its polarity and prescaler); trigger inputs ITR0-3 (other timers' TRGO, Table 82 / 86), TI1F_ED, TI1FP1, TI2FP2, ETRF.
   Master mode (MMS): reset, enable, update, compare pulse, OC1REF-OC4REF on TRGO. Events for the ADC (TIMx_CCy, TIMx_TRGO) go out through
   T.fire('trig', name); DMA requests (UDE, CCxDE, TDE, CCDS) through T.fire('dmareq', name).
   TIM1 outputs: complementary outputs CHxN with dead time (DTG), main output enable MOE (none of TIM1's outputs is driven while MOE = 0, a
   common surprise), AOE, OSSR / OSSI, the break input (the BKIN pin with BKE / BKP, and BG; BIF; MOE held at 0 while the input is active),
   CCPC preloaded control bits with COM events. The PWM duty reported for TIM1's outputs subtracts the dead time when CHx and CHxN are both on.
   Output pins follow AFIO_MAPR (T.pinsOf); a channel drives its pin only when that pin is an alternate-function output. The counter is advanced
   lazily to T.cy (sync), so CNT reads and captures are exact to the cycle. */
function TimerF1(T,c){
 const U=c.units,N=U.length;
 const fresh=u=>({w:u.w32?0xFFFFFFFF:0xFFFF,nextCy:Infinity,dbi:0,cr1:0,cr2:0,smcr:0,dier:0,sr:0,ccmr:[0,0],ccer:0,cnt:0,psc:0,pscA:0,arr:u.w32?0xFFFFFFFF:0xFFFF,arrA:u.w32?0xFFFFFFFF:0xFFFF,rcr:0,rcrA:0,rep:0,ccr:[0,0,0,0],ccrA:[0,0,0,0],
  bdtr:0,dcr:0,dmar:0,pc:0,down:0,ref:[0,0,0,0],icn:[0,0,0,0],ti:[0,0,0,0],raw:[-1,-1,-1,-1],flt:[null,null,null,null],trgi:0,gate:1,etr:-1,etrn:0,lastCy:T.cy,r:1,
  ccerA:0,ccmrA:[0,0],brk:0,trgo:0});
 const tm=U.map(fresh);T.tims=tm;
 const cw=(t,x)=>t.w===0xFFFF?x&0xFFFF:x>>>0;   // the counter's width: 16 bits, or 32 (TIM2 and TIM5 of the STM32F4: unit.w32)
 const idx=n=>U.findIndex(u=>u.name==n);
 const on=k=>T.clkOn(U[k].apb,U[k].bit);
 const diag=(k,m,n)=>{if(T.diag)T.diag(k,m,n)};
 const irqOf=(k,what)=>{const q=U[k].irq;return typeof q=='number'?q:q[what]};
 const sms=t=>t.smcr&7,cms=t=>(t.cr1>>5)&3;
 const ocm=(t,k)=>(t.ccmr[k>>1]>>((k&1)*8+4))&7,ccs=(t,k)=>(t.ccmr[k>>1]>>((k&1)*8))&3;
 const ratio=k=>T.timclk(U[k].apb)/T.sysclk();
 // ---- interrupts and flags
 const flag=(k,bits)=>{const t=tm[k];t.sr|=bits;T.level()};
 // ---- outputs
 const sent={};
 // the CPU cycle of the counter step being processed (sync runs once per instruction; the edges get the exact cycle of their step)
 let evCy=null;
 const edgeOut=(p,i,v)=>{const sk=sent[p+'.'+i];if(sk)sk.pin=v;if(c.inLat)T.sched(Math.max(T.cy,(evCy==null?T.cy:evCy)+c.inLat),()=>sample());
  if(evCy==null||evCy>=T.cy){T.host.pwmEdge(p,i,v);return}const c0=T.cy;T.cy=evCy;try{T.host.pwmEdge(p,i,v)}finally{T.cy=c0}};
 const outPins=k=>T.pinsOf(U[k].pins);
 const mainOn=(k,t)=>!U[k].adv||((t.bdtr>>15)&1);
 const chLevel=(k,ch,neg)=>{const t=tm[k];if(ccs(t,ch))return null;   // a channel set as an input (CCxS != 0) drives nothing: CCxE then enables the capture
  const e=(t.ccer>>(ch*4))&1,ne=U[k].adv&&ch<3?(t.ccer>>(ch*4+2))&1:0,p=(t.ccer>>(ch*4+1))&1,np=(t.ccer>>(ch*4+3))&1;
  if(!mainOn(k,t)){const oss=U[k].adv?(t.bdtr>>10)&1:0;if(!oss)return null;return neg?((t.cr2>>(9+ch*2))&1):((t.cr2>>(8+ch*2))&1)}   // MOE = 0: disabled, or idle level (OSSI = 1)
  const r=t.ref[ch];if(!neg){if(!e)return (U[k].adv&&ne&&((t.bdtr>>11)&1))?p:null;if(!ne)return r^p;return r^p}
  if(!ne)return (U[k].adv&&e&&((t.bdtr>>11)&1))?np:null;return (r^1)^np};
 const pinOfCh=(k,ch,neg)=>{const pp=outPins(k);return pp[(neg?'ch'+(ch+1)+'n':'ch'+(ch+1))]};
 const emit=(k,ch,neg,force)=>{const pp=pinOfCh(k,ch,neg);if(!pp||!T.host.pwmEdge||pp[0]>=(T.hostPorts||99))return;const key=pp[0]+'.'+pp[1];
  // a timer whose clock is off drives nothing: an AF pin it shares with another peripheral (TIM4_CH1 / I2C1_SCL on PB6) belongs to that one (RM0008 9.1.4: enable one at a time)
  if(!T.pinAF(pp[0],pp[1])||!on(k)||(T.dbgPin&&T.dbgPin(pp[0],pp[1]))){if(sent[key]&&sent[key].k===k){delete sent[key];if(T.host.pwm)T.host.pwm(pp[0],pp[1],null)}return}
  const lv=chLevel(k,ch,neg),v=lv==null?0:lv,s=sent[key];if(!force&&s&&s.k===k&&s.v===v)return;
  const dtc=U[k].adv&&v&&(chLevel(k,ch,!neg)!=null)?deadCy(k):0;
  sent[key]={k,ch,neg,v,pin:s&&s.k===k?s.pin:undefined};if(dtc){const g=s?s.g=(s.g||0)+1:1,at=(evCy==null?T.cy:evCy)+dtc;sent[key].g=g;T.sched(at,()=>{const x=sent[key];if(x&&x.g===g&&x.v===v){const e0=evCy;evCy=at;edgeOut(pp[0],pp[1],v);evCy=e0}})}
  else edgeOut(pp[0],pp[1],v)};
 const deadCy=k=>{const d=tm[k].bdtr&0xFF,ckd=[1,2,4,1][(tm[k].cr1>>8)&3],tdts=ckd/T.timclk(U[k].apb);let n;
  if(!(d&0x80))n=d;else if((d&0xC0)==0x80)n=(64+(d&63))*2;else if((d&0xE0)==0xC0)n=(32+(d&31))*8;else n=(32+(d&31))*16;return Math.round(n*tdts*T.sysclk())};
 const dutyOf=(k,ch)=>{const t=tm[k],m=ocm(t,ch);if(!(t.cr1&1))return null;if(m==6||m==7){const c3=cms(t),a=t.arrA||1;let d=c3?Math.min(1,t.ccrA[ch]/a):Math.min(1,t.ccrA[ch]/(a+1));if(m==7)d=1-d;return d}
  if(m==3)return 0.5;return null};
 const duties=k=>{if(!T.host.pwm)return;const pp=outPins(k);for(let ch=0;ch<4;ch++)for(const neg of [0,1]){const p=pp[neg?'ch'+(ch+1)+'n':'ch'+(ch+1)];if(!p)continue;const key=p[0]+'.'+p[1],s=sent[key];
   if(!s||s.k!==k)continue;let d=dutyOf(k,ch);const lv=chLevel(k,ch,neg),t=tm[k];
   if(lv==null)d=0;else if(!mainOn(k,t))d=lv;   // TIM1 with MOE = 0 (stopped, or after a break): the idle level, steady
   else if(d!=null){const pol=neg?(((t.ccer>>(ch*4+3))&1)^1):((t.ccer>>(ch*4+1))&1);if(pol)d=1-d;
    // TIM1 with both CHx and CHxN on: each rising edge waits the dead time, so each output is high that much less per period
    if(U[k].adv&&ch<3&&chLevel(k,ch,!neg)!=null&&d>0&&d<1){const per=(cms(t)?2*t.arrA:t.arrA+1)*(t.pscA+1)/T.timclk(U[k].apb),dt=deadCy(k)/T.sysclk();d=Math.max(0,d-dt/per)}}
   T.host.pwm(p[0],p[1],d)}};
 const outAll=(k,force)=>{for(let ch=0;ch<4;ch++){emit(k,ch,0,force);if(U[k].adv&&ch<3)emit(k,ch,1,force)}duties(k)};
 // the level a timer drives on a pin: what was last put out there (a dead-time delayed edge counts only once it happened); null when the pin no
 // longer carries that channel or the channel's output is off (the pin then reads its pull resistor or what is wired to it)
 T.afLevel=(p,i)=>{const s=sent[p+'.'+i];if(!s)return null;const pp=pinOfCh(s.k,s.ch,s.neg);if(!pp||pp[0]!==p||pp[1]!==i||!on(s.k))return null;const lv=chLevel(s.k,s.ch,s.neg);if(lv==null)return null;return s.pin!=null?s.pin:lv};
 // ---- master mode: TRGO and the events other blocks listen to
 const trgoSet=(k,lv,pulse)=>{const t=tm[k];if(pulse){fireTrgo(k,1);fireTrgo(k,0);return}if(t.trgo!==lv)fireTrgo(k,lv)};
 const fireTrgo=(k,lv)=>{const t=tm[k];t.trgo=lv;if(lv)T.fire('trig',U[k].name+'_TRGO');
  for(let j=0;j<N;j++){const u=tm[j],ts=(u.smcr>>4)&7;if(ts<4&&U[j].itr[ts]===U[k].name)trgIn(j,lv)}};
 const mms=t=>(t.cr2>>4)&7;
 const refTrgo=(k)=>{const t=tm[k],m=mms(t);if(m==1)trgoSet(k,t.cr1&1);else if(m>=4)trgoSet(k,t.ref[m-4])};
 // ---- update event
 const uev=(k,src)=>{const t=tm[k];if(t.cr1&2)return;   // UDIS: no update event (UG and a slave reset still restart the counter and the prescaler)
  t.pscA=t.psc;t.arrA=t.arr;t.rcrA=t.rcr;for(let ch=0;ch<4;ch++)if(ccs(t,ch)==0&&((t.ccmr[ch>>1]>>((ch&1)*8+3))&1))t.ccrA[ch]=t.ccr[ch];
  if(U[k].adv&&(t.cr2&1)&&(t.cr2&4)&&src=='ovf')com(k);
  if(U[k].adv&&(t.bdtr&0x4000)&&!(t.bdtr&0x8000)&&!bkActive(k))t.bdtr|=0x8000;   // AOE: MOE back on at the update once the break input is inactive
  if(!(t.cr1&4)||src=='ovf'){t.sr|=1;if(t.dier&0x100)dreq(k,'_UP');if((t.dier&0x1000)===0&&(t.cr2&8))ccDmaUp(k)}
  if(mms(t)==2)trgoSet(k,0,true);if(mms(t)==0&&src=='ug')trgoSet(k,0,true);
  if(t.cr1&8&&src=='ovf'){t.cr1&=~1;refTrgo(k)}
  outAll(k);T.level()};
 // a DMA request: with DMAR in use (DCR.DBL) one request moves DBL + 1 words (RM0008 15.4.17-18)
 const dreq=(k,what)=>{const t=tm[k],n=((t.dcr>>8)&31)+1;t.dbi=0;for(let i=0;i<n;i++)T.fire('dmareq',U[k].name+what)};
 const ccDmaUp=k=>{const t=tm[k];for(let ch=0;ch<4;ch++)if(t.dier&(0x200<<ch))dreq(k,'_CH'+(ch+1))};
 const com=k=>{const t=tm[k];t.ccerA=t.ccer;t.sr|=0x20;T.level()};
 // ---- compare
 const pwmRef=(t,ch,cnt,down)=>{const m=ocm(t,ch),c=t.ccrA[ch];let a=down?!(cnt>c):cnt<c;if(!cms(t)&&!down&&c>t.arrA)a=true;return (m==6?a:!a)?1:0};
 const setRef=(k,ch,v)=>{const t=tm[k];if(t.ref[ch]===v)return;t.ref[ch]=v;emit(k,ch,0);if(U[k].adv&&ch<3)emit(k,ch,1);const m=mms(t);if(m>=4&&m-4==ch)trgoSet(k,v)};
 const match=(k,ch)=>{const t=tm[k],c3=cms(t);if(c3==1&&!t.down||c3==2&&t.down){}else{t.sr|=2<<ch;if(t.dier&(0x200<<ch)&&!(t.cr2&8))dreq(k,'_CH'+(ch+1));
   T.fire('trig',U[k].name+'_CC'+(ch+1));if(ch==0&&mms(t)==3)trgoSet(k,0,true);T.level()}   // CCxIE: the interrupt is requested at the match itself
  const m=ocm(t,ch);if(m==1)setRef(k,ch,1);else if(m==2)setRef(k,ch,0);else if(m==3)setRef(k,ch,t.ref[ch]^1)};
 // one counter step (CK_CNT): returns after flags / outputs are updated
 const step1=k=>{const t=tm[k],c3=cms(t);let ev=null;
  if(c3){if(!t.down){t.cnt=cw(t,t.cnt+1);if(t.cnt>=t.arrA){t.cnt=t.arrA;t.down=1;ev='ovf'}}else{t.cnt=cw(t,t.cnt-1);if(t.cnt==0||t.cnt==t.w){t.cnt=0;t.down=0;ev='ovf'}}}
  else if(!(t.cr1&0x10)){if(t.cnt==t.arrA){t.cnt=0;ev='ovf'}else t.cnt=cw(t,t.cnt+1)}
  else{if(t.cnt==0){t.cnt=t.arrA;ev='ovf'}else t.cnt=cw(t,t.cnt-1)}
  if(ev){if(U[k].adv){if(t.rep>0){t.rep--;ev=null}else t.rep=t.rcrA}if(ev){uev(k,'ovf');if(!c3&&(t.cr1&0x10))t.cnt=t.arrA}}
  for(let ch=0;ch<4;ch++)if(ccs(t,ch)==0){if(t.cnt===t.ccrA[ch])match(k,ch);const m=ocm(t,ch);if(m==6||m==7)setRef(k,ch,pwmRef(t,ch,t.cnt,c3?t.down:(t.cr1>>4)&1))}};
 // distance (counter steps) to the next step where anything can happen: a compare value or the end of the count
 const nextEv=t=>{const c3=cms(t),dn=c3?t.down:(t.cr1>>4)&1;let d=dn?t.cnt+1:(t.cnt<=t.arrA?t.arrA-t.cnt+1:t.w+1-t.cnt+t.arrA+1);
  if(c3)d=dn?t.cnt:Math.max(1,t.arrA-t.cnt);
  for(let ch=0;ch<4;ch++)if(ccs(t,ch)==0){const cv=t.ccrA[ch];let e=dn?t.cnt-cv:cv-t.cnt;if(e<=0)e+=t.w+1;if(e<d)d=e}return Math.max(1,d)};
 const advance=(k,n,at)=>{const t=tm[k];let m=0;if(!t.arrA)return;   // RM0008 15.4.12: the counter is blocked while the auto-reload value is 0
 while(n>0){const d=nextEv(t);if(d>n){const c3=cms(t),dn=c3?t.down:(t.cr1>>4)&1;t.cnt=cw(t,dn?t.cnt-n:t.cnt+n);return}
   if(d>1){const c3=cms(t),dn=c3?t.down:(t.cr1>>4)&1;t.cnt=cw(t,dn?t.cnt-(d-1):t.cnt+(d-1))}m+=d;evCy=at?at(m):null;step1(k);evCy=null;n-=d;if(!(t.cr1&1))return}};
 // prescaled clock: n CK_PSC edges
 const psclk=(k,n,c0)=>{const t=tm[k],pc0=t.pc,d=t.pscA+1,r=t.r;t.pc+=n;if(t.pc>=d){const c=Math.floor(t.pc/d);t.pc-=c*d;advance(k,c,c0==null?null:m=>Math.ceil(c0+(d*m-pc0)/r-1e-9))}};
 const internal=t=>{const s=sms(t);return !(t.smcr&0x4000)&&(s==0||s==4||s==5||s==6)};
 const sync=k=>{const t=tm[k];if(T.cy<t.lastCy){plan(k);return}const dc=T.cy-t.lastCy;t.lastCy=T.cy;if(dc>0&&(t.cr1&1)&&on(k)&&internal(t)&&!(sms(t)==5&&!t.gate))psclk(k,dc*t.r,T.cy-dc);plan(k)};
 // the CPU cycle of the next counter step at which something can happen (a compare value, the end of the count): tick() does nothing before it
 const plan=k=>{const t=tm[k];if(!(t.cr1&1)||!internal(t)||(sms(t)==5&&!t.gate)||!t.r||!t.arrA){t.nextCy=Infinity;return}const need=nextEv(t)*(t.pscA+1)-t.pc;t.nextCy=t.lastCy+Math.max(1,Math.ceil(need/t.r-1e-9))};
 T.timSync=k=>sync(k);
 const reclk=()=>{for(let k=0;k<N;k++){sync(k);tm[k].r=ratio(k);plan(k)}};
 T.hook('clock',reclk);
 // ---- counter (re)initialisation: UG or a slave-mode reset
 const reinit=(k,src)=>{const t=tm[k];sync(k);t.pc=0;const c3=cms(t);t.cnt=(t.cr1&0x10)&&!c3?t.arr:0;if(c3)t.down=0;if(U[k].adv)t.rep=t.rcr;
  uev(k,src);
  for(let ch=0;ch<4;ch++){const m=ocm(t,ch);if(m==6||m==7)setRef(k,ch,pwmRef(t,ch,t.cnt,c3?0:(t.cr1>>4)&1))}};
 // ---- inputs: TI1-TI4, the filter, capture, the slave mode controller
 const tiPin=(k,ch)=>outPins(k)['ch'+(ch+1)];
 const FLT=[[1,1],[1,2],[1,4],[1,8],[2,6],[2,8],[4,6],[4,8],[8,6],[8,8],[16,5],[16,6],[16,8],[32,5],[32,6],[32,8]];
 const fltCy=(k,f)=>{if(!f)return 0;const t=tm[k],ck=T.timclk(U[k].apb),dts=ck/[1,2,4,1][(t.cr1>>8)&3],[dv,n]=FLT[f],fs=f<4?ck:dts/dv;return Math.round(n/fs*T.sysclk())};
 const icf=(t,ch)=>(t.ccmr[ch>>1]>>((ch&1)*8+4))&15;
 const rawTi=(k,ch)=>{const pp=tiPin(k,ch);if(!pp||pp[0]>=T.gp.length)return 0;if(T.pinCfg(pp[0],pp[1])==0)return 0;return T.pinIn(pp[0],pp[1])?1:0};
 // TIM1's break input (BKIN pin, AFIO_MAPR picks PB12 or PA6): with BKE = 1 its active level (BKP) clears MOE at once and sets BIF;
 // while it stays active MOE cannot be set and BIF cannot be cleared (RM0008 14.3.12); AOE sets MOE again at the next update once it is inactive
 const bkActive=k=>{const t=tm[k];if(!U[k].adv||!(t.bdtr&0x1000))return false;const pp=outPins(k).bkin;if(!pp||pp[0]>=T.gp.length)return false;
  if(T.pinCfg(pp[0],pp[1])==0)return false;return (T.pinIn(pp[0],pp[1])?1:0)===((t.bdtr>>13)&1)};
 const bkSample=k=>{const t=tm[k];if(!bkActive(k))return;if((t.sr&0x80)&&!(t.bdtr&0x8000))return;t.sr|=0x80;if(t.bdtr&0x8000){t.bdtr&=~0x8000;outAll(k,true)}T.level()};
 const tiNow=(k,ch)=>{const t=tm[k];if(ch==0&&(t.cr2&0x80))return rawTi(k,0)^rawTi(k,1)^rawTi(k,2);return rawTi(k,ch)};
 // the TI inputs something listens to: a capture channel, the slave mode controller (TI1F_ED / TI1FP1 / TI2FP2, encoder), TI1S
 const tiUsed=(t,ch)=>{if(ccs(t,0)&&ch==0||ccs(t,1)&&ch==1||ccs(t,2)&&ch==2||ccs(t,3)&&ch==3)return true;const ts=(t.smcr>>4)&7,s=sms(t);
  if(ch==0&&(ts==4||ts==5)&&s)return true;if(ch==1&&ts==6&&s)return true;if(ch<2&&s>=1&&s<=3)return true;
  for(let c2=0;c2<4;c2++){const q=ccs(t,c2);if(q==2&&(c2^1)==ch)return true}if((t.cr2&0x80)&&ch<3&&ccs(t,0))return true;return false};
 const sample=()=>{for(let k=0;k<N;k++){if(!on(k))continue;const t=tm[k];for(let ch=0;ch<4;ch++){if(!tiUsed(t,ch)){t.raw[ch]=-1;continue}const v=tiNow(k,ch);if(t.raw[ch]<0){t.raw[ch]=v;t.ti[ch]=v;continue}if(v===t.raw[ch])continue;t.raw[ch]=v;
     const f=icf(t,ch),d=fltCy(k,f);if(!d){tiEdge(k,ch,v);continue}
     if(t.flt[ch]!=null&&t.flt[ch].v!==v){t.flt[ch]=null;continue}   // back to the old level before the filter accepted the change: a glitch
     const g={v};t.flt[ch]=g;T.sched(T.cy+d,()=>{if(t.flt[ch]===g){t.flt[ch]=null;tiEdge(k,ch,v)}})}
    etrSample(k);if(U[k].adv)bkSample(k)}};
 T.capSamplers=T.capSamplers||[];T.capSamplers.push(sample);
 // a TI input that starts being used takes the pin's level as its start (no edge)
 const primeTi=k=>{const t=tm[k];for(let ch=0;ch<4;ch++)if(tiUsed(t,ch)&&t.raw[ch]<0&&!t.flt[ch]){const v=tiNow(k,ch);t.raw[ch]=v;t.ti[ch]=v}};
 const etrSample=k=>{const t=tm[k];if(!(t.smcr&0x4000)&&((t.smcr>>4)&7)!=7)return;const pp=outPins(k).etr;if(!pp||pp[0]>=T.gp.length)return;const v=(T.pinIn(pp[0],pp[1])?1:0)^((t.smcr>>15)&1);
  if(t.etr<0){t.etr=v;return}if(v===t.etr)return;t.etr=v;if(!v)return;const ps=1<<((t.smcr>>12)&3);if(++t.etrn<ps)return;t.etrn=0;
  if(t.smcr&0x4000){sync(k);if(t.cr1&1)psclk(k,1)}else trgEdge(k,7,1)};
 // TIx edge after the filter (v = new level of TIx)
 const tiEdge=(k,ch,v)=>{tiEdge0(k,ch,v);plan(k)};
 const tiEdge0=(k,ch,v)=>{const t=tm[k];t.ti[ch]=v;sync(k);
  // capture on ICx: channels whose input is this TI
  for(let c2=0;c2<4;c2++){const s=ccs(t,c2);if(!s)continue;const src=s==1?c2:s==2?(c2^1):-1;if(src!==ch)continue;
   const pol=(t.ccer>>(c2*4+1))&1;if(v===pol)continue;   // CCxP: 0 = rising edge, 1 = falling edge
   const ps=1<<((t.ccmr[c2>>1]>>((c2&1)*8+2))&3);if(++t.icn[c2]<ps)continue;t.icn[c2]=0;capture(k,c2)}
  // slave mode controller
  const ts=(t.smcr>>4)&7;if(ts==4&&ch==0)trgEdge(k,4,1);
  if(ts==5&&ch==0)trgEdge(k,5,v^((t.ccer>>1)&1));if(ts==6&&ch==1)trgEdge(k,6,v^((t.ccer>>5)&1));
  const s=sms(t);if(s>=1&&s<=3&&(t.cr1&1)&&ch<2)encoder(k,ch,v)};
 const capture=(k,ch)=>{const t=tm[k];if(!((t.ccer>>(ch*4))&1))return;sync(k);if(t.sr&(2<<ch))t.sr|=0x200<<ch;t.ccr[ch]=t.ccrA[ch]=t.cnt;t.sr|=2<<ch;
  if(t.dier&(0x200<<ch))dreq(k,'_CH'+(ch+1));T.fire('trig',U[k].name+'_CC'+(ch+1));if(ch==0&&mms(t)==3)trgoSet(k,0,true);T.level()};
 const encoder=(k,ch,v)=>{const t=tm[k],s=sms(t),p1=(t.ccer>>1)&1,p2=(t.ccer>>5)&1,t1=t.ti[0]^p1,t2=t.ti[1]^p2;
  if(s==1&&ch!=1||s==2&&ch!=0)return;const rising=(ch==0?t1:t2);let up;
  if(ch==0)up=rising?!t2:t2;else up=rising?t1:!t1;   // RM0008 Table 83 / 87
  t.cr1=(t.cr1&~0x10)|(up?0:0x10);
  const a=t.arrA;if(!a)return;if(up){if(t.cnt>=a){t.cnt=0;uev(k,'ovf')}else t.cnt++}else{if(t.cnt==0){t.cnt=a;uev(k,'ovf')}else t.cnt--}
  for(let c2=0;c2<4;c2++)if(ccs(t,c2)==0&&t.cnt===t.ccrA[c2])match(k,c2)};
 // TRGI edge or level from source ts (lv = new TRGI level)
 const trgIn=(k,lv)=>{const t=tm[k],ts=(t.smcr>>4)&7;if(ts<4)trgEdge(k,ts,lv)};
 const trgEdge=(k,ts,lv)=>{trgEdge0(k,ts,lv);plan(k)};
 const trgEdge0=(k,ts,lv)=>{const t=tm[k];if(((t.smcr>>4)&7)!==ts)return;const s=sms(t);sync(k);const prev=t.trgi;t.trgi=lv;
  if(s==5){t.gate=lv;if(lv!=prev){t.sr|=0x40;tdma(k);T.level()}return}
  if(!lv||prev===lv&&ts!=4)return;
  if(ts==4)t.trgi=0;
  t.sr|=0x40;tdma(k);
  if(s==4)reinit(k,'slave');else if(s==6){if(!(t.cr1&1)){t.cr1|=1;t.lastCy=T.cy;refTrgo(k)}}else if(s==7){if(t.cr1&1)psclk(k,1)}
  T.level()};
 const tdma=k=>{if(tm[k].dier&0x4000)dreq(k,'_TRIG')};
 // ---- registers
 const R16=(o)=>o<0x50;
 const kOf=a=>U.findIndex(u=>a>=u.base&&a<u.base+0x400);
 const wrCcmr=(k,i,v)=>{const t=tm[k];for(let h=0;h<2;h++){const ch=i*2+h;if(((t.ccer>>(ch*4))&1)&&((v>>(h*8))&3)!==((t.ccmr[i]>>(h*8))&3)){diag('ccs'+U[k].name+ch,U[k].name+': CC'+(ch+1)+'S was changed while the channel is on (CCER.CC'+(ch+1)+'E = 1): RM0008 says CCxS can be written only while the channel is off; the write is ignored for those bits.');v=(v&~(3<<(h*8)))|(t.ccmr[i]&(3<<(h*8)))}}
  t.ccmr[i]=v&0xFFFF;for(let h=0;h<2;h++){const ch=i*2+h,m=ocm(t,ch);if(ccs(t,ch)==0){if(m==4)setRef(k,ch,0);else if(m==5)setRef(k,ch,1);else if(m==6||m==7)setRef(k,ch,pwmRef(t,ch,t.cnt,cms(t)?t.down:(t.cr1>>4)&1))}}duties(k)};
 return{name:'timer',regions:U.map(u=>[u.base,u.base+0x400]),
  rd(a){const k=kOf(a);if(k<0||!on(k))return 0;const t=tm[k],o=a-U[k].base,adv=U[k].adv;sync(k);
   switch(o){case 0:return t.cr1&0x3FF;case 4:return t.cr2&(adv?0x7FFD:0xF8);case 8:return t.smcr&0xFFF7;case 0xC:return t.dier&(adv?0x7FFF:0x5F5F);
    case 0x10:return t.sr&(adv?0x1EFF:0x1E5F);case 0x14:return 0;case 0x18:return t.ccmr[0];case 0x1C:return t.ccmr[1];case 0x20:return t.ccer&(adv?0xBFFF:0x3333);
    case 0x24:return t.cnt;case 0x28:return t.psc;case 0x2C:return t.arr;case 0x30:return adv?t.rcr:0;
    case 0x34:case 0x38:case 0x3C:case 0x40:{const ch=(o-0x34)>>2;if(ccs(t,ch)&&!T.peeking){t.sr&=~(2<<ch);T.level()}return ccs(t,ch)?t.ccr[ch]:t.ccr[ch]}
    case 0x44:return adv?t.bdtr:0;case 0x48:return t.dcr;case 0x4C:{const o2=((t.dcr&31)+t.dbi)*4;if(T.peeking)return o2<0x4C?this.rd(U[k].base+o2):0;t.dbi=(t.dbi+1)%(((t.dcr>>8)&31)+1);return o2<0x4C?this.rd(U[k].base+o2):0}}return 0},
  wr(a,n,v){if(kOf(a)<0)return;this.wrx(a,n,v);for(let j=0;j<N;j++)plan(j)},
  wrx(a,n,v){const k=kOf(a);if(k<0)return;if(!on(k)){diag('timclk'+k,U[k].name+' was written while its clock is off: set '+(U[k].apb==2?'RCC->APB2ENR':'RCC->APB1ENR')+' bit '+U[k].bit+' ('+U[k].name+'EN) first. Until then it ignores writes.');return}
   const t=tm[k],o=a-U[k].base,adv=U[k].adv;v>>>=0;sync(k);
   if(o==0){const was=t.cr1;let nv=v&0x3FF;if(cms(t)&&((nv>>5)&3))nv=(nv&~0x10)|(t.cr1&0x10);   // DIR is read-only in the center-aligned modes
    if(!(was&0x60)&&(nv&0x60)&&(was&1))diag('cms'+k,U[k].name+': CMS was changed from edge-aligned to center-aligned while the counter is enabled (RM0008: not allowed).');
    t.cr1=nv;
    if(!(nv&0x80))t.arrA=t.arr;if((nv^was)&1){t.lastCy=T.cy+((nv&1)&&c.startLat?c.startLat:0);refTrgo(k);/* c.startLat: a CEN write reaches the counter that much later (F411 board part 3 T14, T20) */if(nv&1){for(let ch=0;ch<4;ch++){const m=ocm(t,ch);if(m==6||m==7)setRef(k,ch,pwmRef(t,ch,t.cnt,cms(t)?t.down:(t.cr1>>4)&1))}}}
    duties(k);T.level();return}
   if(o==4){t.cr2=v&(adv?0x7FFD:0xF8);refTrgo(k);outAll(k);primeTi(k);return}
   if(o==8){const was=t.smcr;t.smcr=v&0xFFF7;if(((was>>4)&7)!=((t.smcr>>4)&7)){t.trgi=0;t.gate=sms(t)==5?0:1}if(sms(t)!=5)t.gate=1;
    primeTi(k);if(sms(t)==5){const ts=(t.smcr>>4)&7;if(ts<4){const src=idx(U[k].itr[ts]);t.gate=src>=0?tm[src].trgo:0}else if(ts==5)t.gate=t.ti[0]^((t.ccer>>1)&1);else if(ts==6)t.gate=t.ti[1]^((t.ccer>>5)&1)}t.etr=-1;etrSample(k);return}   // the ETR level is taken now: the first edge after this write counts (board part 3 T13)
   if(o==0xC){t.dier=v&(adv?0x7FFF:0x5F5F);T.level();return}
   if(o==0x10){t.sr&=v|~(adv?0x1EFF:0x1E5F);if(adv&&bkActive(k))t.sr|=0x80;T.level();return}
   if(o==0x14){if(v&1)reinit(k,'ug');for(let ch=0;ch<4;ch++)if(v&(2<<ch)){if(ccs(t,ch)){capture(k,ch)}else{if(t.sr&(2<<ch)&&0)t.sr|=0x200<<ch;t.sr|=2<<ch;if(t.dier&(0x200<<ch))dreq(k,'_CH'+(ch+1))}}
    if(v&0x40){t.sr|=0x40;tdma(k)}if(adv&&(v&0x20))com(k);if(adv&&(v&0x80)){t.sr|=0x80;brk(k)}T.level();return}
   if(o==0x18||o==0x1C){wrCcmr(k,(o-0x18)>>2,v);primeTi(k);return}
   if(o==0x20){t.ccer=v&(adv?0xBFFF:0x3333);for(let ch=0;ch<4;ch++){const m=ocm(t,ch);if(m==6||m==7)setRef(k,ch,pwmRef(t,ch,t.cnt,cms(t)?t.down:(t.cr1>>4)&1))}outAll(k);t.raw=[-1,-1,-1,-1];primeTi(k);return}
   if(o==0x24){t.cnt=cw(t,v);for(let ch=0;ch<4;ch++){const m=ocm(t,ch);if(m==6||m==7)setRef(k,ch,pwmRef(t,ch,t.cnt,cms(t)?t.down:(t.cr1>>4)&1))}return}
   if((o==0x28||((o==0x2C||(o>=0x34&&o<=0x40))&&t.w==0xFFFF))&&v>0xFFFF&&n==4)diag('tim16'+k+'_'+o,U[k].name+'_'+(o==0x28?'PSC':o==0x2C?'ARR':'CCR'+((o-0x30)>>2))+' is 16 bits wide (0 to 65535): '+v+' was cut to '+(v&0xFFFF)+'. Split the division between PSC and ARR, for example PSC + 1 = 7200 and ARR + 1 = 5000 for 0.5 s at 72 MHz.');
   if(o==0x28){t.psc=v&0xFFFF;return}
   if(o==0x2C){t.arr=cw(t,v);if(!(t.cr1&0x80))t.arrA=t.arr;duties(k);return}
   if(o==0x30){if(adv)t.rcr=v&0xFF;return}
   if(o>=0x34&&o<=0x40){const ch=(o-0x34)>>2;if(ccs(t,ch))return;t.ccr[ch]=cw(t,v);if(!((t.ccmr[ch>>1]>>((ch&1)*8+3))&1))t.ccrA[ch]=t.ccr[ch];
    const m=ocm(t,ch);if((m==6||m==7)&&!((t.ccmr[ch>>1]>>((ch&1)*8+3))&1))setRef(k,ch,pwmRef(t,ch,t.cnt,cms(t)?t.down:(t.cr1>>4)&1));duties(k);return}
   if(o==0x44){if(adv){const lock=(t.bdtr>>8)&3;if(lock==3)return;t.bdtr=v&0xFFFF;if(bkActive(k)){t.bdtr&=~0x8000;t.sr|=0x80;T.level()}outAll(k,true)}return}
   if(o==0x48){t.dcr=v&0x1F1F;return}
   if(o==0x4C){const o2=((t.dcr&31)+t.dbi)*4;t.dbi=(t.dbi+1)%(((t.dcr>>8)&31)+1);if(o2<0x4C)this.wrx(U[k].base+o2,4,v);return}},
  reset(){tm.forEach((t,k)=>Object.assign(t,fresh(U[k])));for(const key in sent)delete sent[key];reclk()},
  post(){reclk()},
  tick(){for(let k=0;k<N;k++){const t=tm[k];if(T.cy>=t.nextCy)sync(k);else if(!(t.cr1&1))t.lastCy=T.cy}},
  level(){for(let k=0;k<N;k++){const t=tm[k],m=t.sr&t.dier&0xFF;if(!m)continue;const q=U[k].irq;if(typeof q=='number'){T.irq(q);continue}
    if(m&1)T.irq(q.up);if(m&0x1E)T.irq(q.cc);if(m&0x60)T.irq(q.trg);if(m&0x80)T.irq(q.brk)}},
  unitReset(name){const k=idx(name);if(k<0)return;Object.assign(tm[k],fresh(U[k]));tm[k].r=ratio(k);tm[k].lastCy=T.cy;outAll(k,true);plan(k)},
  resync(){for(let k=0;k<N;k++)outAll(k,true)}};
 function brk(k){const t=tm[k];if(t.bdtr&0x1000||c.bgAlways){t.bdtr&=~0x8000;outAll(k,true)}}}
