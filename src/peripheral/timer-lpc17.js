/* LPC17xx Timer0-3 (32-bit timer/counter with prescaler, 4 match registers, 2 capture inputs), timer and counter mode.
   cfg: {base:[..], irq:[..], on:k=>bool (PCONP gate, reports use of an unpowered block), div:k=>PCLK divider}
   External match outputs: EMR (EM bits + EMC actions none / clear / set / toggle on a match) drive the MATk.n pins when the pin function selects them.
   cfg.mat[k][n] = list of [port, pin, function] of MATk.n.
   DMA requests: a match of MR0 / MR1 (see below).
   Capture (UM10360 21.6.11): CCR picks, per input CAPk.0 / CAPk.1, rising and / or falling edges that copy TC into CR0 / CR1, and whether that sets IR bit 4 / 5 (interrupt).
   Counter mode (CTCR): the selected CAP input's edges clock the counter instead of PCLK, through the prescaler as PCLK does in timer mode.
   cfg.cap[k][n] = list of [port, pin, function] of CAPk.n. The inputs are sampled whenever the host reports a pin change (T.setPin), so an edge is seen
   within one instruction of when it happens. Not checked on a board yet (tests/hw-validation lines C*): whether a stopped timer still captures (modelled: yes,
   the frozen TC), and whether counter mode goes through the prescaler (modelled: yes); the real input sync delay (a few PCLK) is not modelled. */
function TimerLpc17(T,c){
 const fresh=()=>({dreq:0,ir:0,tcr:0,tc:0,pr:0,pc:0,mcr:0,mr:[0,0,0,0],ccr:0,cr:[0,0],emr:0,ctcr:0,acc:0,rst:false});
 T.tmr=c.base.map(fresh);
 const kOf=a=>c.base.findIndex(b=>a>=b&&a<b+0x1000);
 // DMA request lines (UM10360 21.6.12): every match of MR0 / MR1 sets a DMA request flag (no MCR bit needed, not tied to EMR) that the GPDMA sees when SC.DMAREQSEL selects the timer for that line.
 // Burst requests only (Table 544). The flag is cleared when the GPDMA acts on it and also by writing 1 to the IR bit of that match ("clearing an interrupt for a timer match also clears any corresponding DMA request").
 if(c.dma&&T.dmaPut)c.dma.forEach(([l0,l1],k)=>[l0,l1].forEach((ln,m)=>T.dmaPut(ln,{name:'Timer'+k+' match MR'+m,hint:'Set the bit for this line in SC->DMAREQSEL (1 = timer match instead of UART), enable the timer and set MR'+m+' so that it matches (TCR = 1).',
  b:()=>((T.tmr[k].dreq>>m)&1)!=0,s:()=>false,ack(){T.tmr[k].dreq&=~(1<<m)}},1)));
 const sent={};   // last level sent to the host per pin, so that a pin function change can re-send the level
 const ADCSRC={'0.1':4,'0.3':5,'1.0':6,'1.1':7};   // the match signals that can start the ADC (AD0CR.START)
 const emit=(k,n,force)=>{if(T.adcStart&&!force){const s=ADCSRC[k+'.'+n];if(s)T.adcStart(s,(T.tmr[k].emr>>n)&1)}if(!T.host.pwmEdge||!c.mat)return;const lv=(T.tmr[k].emr>>n)&1;
  for(const [p,i,f] of c.mat[k][n]){if(T.pinFn(p,i)!=f)continue;const key=p+'.'+i;if(!force&&sent[key]===lv)continue;sent[key]=lv;T.host.pwmEdge(p,i,lv)}};
 // the match output pins, looked up once: a FIOPIN read asks every peripheral about every pin
 const matOf=new Map();if(c.mat)for(let k=0;k<c.mat.length;k++)for(let n=0;n<4;n++)for(const [pp,ii,ff] of c.mat[k][n])if(!matOf.has(pp*128+ii*4+ff))matOf.set(pp*128+ii*4+ff,[k,n]);
 T.afLv.push((p,i,f)=>{const m=matOf.get(p*128+i*4+f);return m?(T.tmr[m[0]].emr>>m[1])&1:null});
 T.matSync=()=>{for(let k=0;k<T.tmr.length;k++)for(let n=0;n<4;n++){if(!c.mat)return;for(const [p,i,f] of c.mat[k][n])if(T.pinFn(p,i)!=f)delete sent[p+'.'+i];emit(k,n)}};
 const match=(k,t)=>{const prev=t.ir;for(let i=0;i<4;i++)if(t.tc===(t.mr[i]>>>0)&&!(i==0&&(t.mcr&2)&&t.tc===0)){if(i<2){t.dreq|=1<<i;if(T.dmaKick)T.dmaKick()}const m=(t.mcr>>(3*i))&7;if(m&1)t.ir|=1<<i;if(m&2)t.rst=true;if(m&4)t.tcr&=~1;
   const e=(t.emr>>(4+2*i))&3;if(e){const was=(t.emr>>i)&1,now=e==1?0:e==2?1:was^1;if(now!=was){t.emr=(t.emr&~(1<<i))|now<<i;emit(k,i)}}}
  if(t.ir&~prev)T.irq(c.irq[k])};   // edge only: a still-set flag re-pends on exception return (T.level), not while the handler runs
 // TC only changes when the prescaler wraps; a pending reset (MCR.MRnR) is applied on that same boundary, so the period is (MR+1) x (PR+1) PCLK cycles.
 // (To be confirmed on silicon: tests/hw-validation, question H1.)
 // MR0 = 0 with reset on MR0 (MCR bit 1): the counter stays at 0 and MR0 never matches, no flag, no output change (LPC1768 board, 27 Dec 2026, N2101-N2103)
 const held=t=>(t.mcr&2)&&(t.mr[0]>>>0)===0;
 const step=(k,t)=>{if(held(t)){t.pc=0;t.tc=0;t.rst=false;return}if(t.pc>=t.pr){t.pc=0;if(t.rst){t.rst=false;t.tc=0}else{const v=t.tc=(t.tc+1)>>>0,m=t.mr;if(v===m[0]>>>0||v===m[1]>>>0||v===m[2]>>>0||v===m[3]>>>0)match(k,t)}}else t.pc++};   // (match() only where TC equals a match register)/* a reset to 0 does not re-trigger a match (confirmed on a real board: MR0 = 0 with reset gives no periodic flags) */
 const cap=LpcCapture(T,{n:c.base.length,st:k=>T.tmr[k],pins:k=>c.cap?c.cap[k]:[],on:k=>((T.pconp()>>c.pbit[k])&1)==1,step:k=>step(k,T.tmr[k]),irq:k=>T.irq(c.irq[k])});
 const ctrCheck=(k,t)=>{const m=t.ctcr&3,n=(t.ctcr>>2)&3;if(!m)return;
  if(n>1)T.diag('tmrctrsel'+k,'Timer'+k+' CTCR bits 3:2 = '+n+' is reserved: use 0 (CAP'+k+'.0) or 1 (CAP'+k+'.1)');
  else if((t.ccr>>(3*n))&7)T.diag('tmrctrccr'+k,'Timer'+k+' counts edges on CAP'+k+'.'+n+' (CTCR), so the 3 CCR bits of that input must be 0 (UM10360): capture on the other input only')};
 return{name:'timer',regions:c.base.map(b=>[b,b+0x1000]),
  rd(a){const k=kOf(a);if(!c.on(k))return 0;const t=T.tmr[k],o=a-c.base[k];
   return o==0?t.ir:o==4?t.tcr:o==8?t.tc:o==0xC?t.pr:o==0x10?t.pc:o==0x14?t.mcr:o>=0x18&&o<=0x24?t.mr[(o-0x18)>>2]>>>0:o==0x28?t.ccr:o==0x2C?t.cr[0]:o==0x30?t.cr[1]:o==0x3C?t.emr:o==0x70?t.ctcr:0},
  wr(a,n,v){const k=kOf(a);if(!c.on(k))return;const t=T.tmr[k],o=a-c.base[k];
   if(o==0){t.ir&=~v;t.dreq&=~(v&3)}else if(o==4){const was=t.tcr&1;t.tcr=v&3;if(v&2){t.tc=0;t.pc=0;t.acc=0;t.rst=false}else if((v&1)&&!was)match(k,t)}/* the comparator also sees TC == MRn at the moment counting starts */else if(o==8)t.tc=v>>>0;else if(o==0xC)t.pr=v>>>0;else if(o==0x10)t.pc=v>>>0;
   else if(o==0x14)t.mcr=v&0xFFF;else if(o>=0x18&&o<=0x24)t.mr[(o-0x18)>>2]=v>>>0;else if(o==0x28){t.ccr=v&0x3F;ctrCheck(k,t)}else if(o==0x3C){const old=t.emr;t.emr=v&0xFFF;for(let n=0;n<4;n++)if(((old^t.emr)>>n)&1)emit(k,n)}
   else if(o==0x70){t.ctcr=v&0xF;ctrCheck(k,t)}
   T.level()},
  reset(){T.tmr.forEach((t,k)=>Object.assign(t,fresh()));for(const key in sent)delete sent[key];cap.reset()},
  tick(cy){for(let k=0;k<T.tmr.length;k++){const t=T.tmr[k];if((t.tcr&3)!==1||(t.ctcr&3))continue;if(!((T.pconp()>>c.pbit[k])&1))continue;
    t.acc+=cy;const d=c.div(k);while(t.acc>=d){t.acc-=d;step(k,t)}}},
  level(){for(let k=0;k<T.tmr.length;k++)if(T.tmr[k].ir)T.irq(c.irq[k])}}}
// Capture inputs shared by Timer0-3 and PWM1: watches the CAP pins and, on an edge, counts (counter mode) and / or captures TC.
// u = {n: number of units, st:k=>state {ccr, ctcr, tcr, tc, cr[], ir}, pins:k=>[[[port,pin,fn],..] per input], on:k=>powered, step:k=>one counter event, irq:k=>raise}
function LpcCapture(T,u){
 const last=[...Array(u.n)].map(()=>[-1,-1]);
 const pinOf=(k,n)=>{for(const [p,i,f] of u.pins(k)[n]||[])if(T.pinFn(p,i)==f)return [p,i];return null};
 const edge=(k,n,rise)=>{const t=u.st(k),m=t.ctcr&3;
  if(m&&((t.ctcr>>2)&3)==n&&(m==3||(m==1)==rise)&&(t.tcr&3)==1)u.step(k);
  const cc=(t.ccr>>(3*n))&7;
  if(cc&(rise?1:2)){t.cr[n]=t.tc>>>0;if(cc&4){const prev=t.ir;t.ir|=1<<(4+n);if(t.ir&~prev)u.irq(k)}}};
 const sample=()=>{for(let k=0;k<u.n;k++){const on=u.on(k);
   for(let n=0;n<2;n++){const pp=on&&pinOf(k,n);if(!pp){last[k][n]=-1;continue}
    const v=T.pinIn(pp[0],pp[1])?1:0,l=last[k][n];last[k][n]=v;if(l>=0&&l!==v)edge(k,n,v===1)}}};
 const reset=()=>last.forEach(a=>a.fill(-1));
 T.capSamplers=T.capSamplers||[];T.capSamplers.push(sample);
 return{sample,reset}}
