/* EXTI, STM32F1 (RM0008 chapter 10.2-10.3): IMR, EMR, RTSR, FTSR, SWIER, PR for lines 0-18 (19 exists on connectivity-line parts only).
   cfg: {base, ports, irqOf: line => IRQ number, mask: the lines that exist (default 0-18; the STM32F411: 0-18, 21, 22)}
   - Lines 0-15 follow the pin AFIO_EXTICRx selects. The EXTI sees the pin through its input Schmitt trigger, which also works for an output
     pin (toggling an output fires its line) but not for an analog pin.
   - An edge (or a 1 written to SWIER) sets PR only while the line's IMR bit is set (Figure 20); PR is cleared by writing 1. SWIER reads back
     and clears with its PR bit. The interrupt request is PR itself: clearing IMR afterwards does not remove it.
   - Event mode (EMR): the edge sends an event pulse (wakes WFE) without setting PR.
   - Lines 16-18 (PVD, RTC alarm, USB wake-up) are driven by those peripherals through T.extiLine(n, level). */
function ExtiF1(T,c){
 const M19=c.mask||0x7FFFF,NL=32-Math.clz32(M19);
 T.exti={imr:0,emr:0,rtsr:0,ftsr:0,swier:0,pr:0};T.lastIn=new Array(NL).fill(-1);
 const e=()=>T.exti;
 const edge=(l,v)=>{const x=e(),b=1<<l;if(!((x.rtsr&b)&&v)&&!((x.ftsr&b)&&!v))return;
  if(x.imr&b){x.pr|=b;T.irq(c.irqOf(l));const n=c.irqOf(l);if(T.diag&&T.nvEn&&!((T.nvEn[n>>5]>>(n&31))&1))T.diag('extinvic'+l,'EXTI line '+l+' saw its edge (PR'+l+' = 1), but its interrupt (IRQ '+n+') is not enabled in the NVIC, so no handler runs. For the interrupt, call NVIC_EnableIRQ() for it; for polling, read and clear EXTI->PR yourself.',true)}if(x.emr&b)T.event=1};
 const lvl=l=>{const sel=(T.afio.exticr[l>>2]>>((l&3)*4))&15;if(sel>=c.ports)return -1;const cfg=T.pinCfg(sel,l);if(cfg==0)return 0;return T.pinIn(sel,l)};
 // only lines that can do something (IMR or EMR, and an edge selected) are watched; a line starts from the level it has when it becomes active
 T.extiScan=function(port){const x=e(),act=(x.imr|x.emr)&(x.rtsr|x.ftsr);for(let l=0;l<16;l++){if(!((act>>l)&1)){T.lastIn[l]=-1;continue}
   if(port!=null&&((T.afio.exticr[l>>2]>>((l&3)*4))&15)!==port)continue;const v=lvl(l);if(T.lastIn[l]>=0&&v>=0&&T.lastIn[l]!=v)edge(l,v);T.lastIn[l]=v}};
 T.extiSel=()=>{for(let l=0;l<16;l++)T.lastIn[l]=lvl(l)};
 const prime=()=>{const x=e(),act=(x.imr|x.emr)&(x.rtsr|x.ftsr);for(let l=0;l<16;l++)if((act>>l)&1&&T.lastIn[l]<0)T.lastIn[l]=lvl(l)};
 T.extiLine=(l,v)=>{v=v?1:0;if(T.lastIn[l]>=0&&T.lastIn[l]!=v)edge(l,v);T.lastIn[l]=v};
 T.hook('gpio',p=>T.extiScan(p));
 T.extiIrq=function(){const x=e();for(let l=0;l<NL;l++)if((x.pr>>l)&1)T.irq(c.irqOf(l))};
 return{name:'exti',regions:[[c.base,c.base+0x400]],
  rd(a){const o=a-c.base,x=e();return o==0?x.imr:o==4?x.emr:o==8?x.rtsr:o==0xC?x.ftsr:o==0x10?x.swier:o==0x14?x.pr:0},
  wr(a,n,v){const o=a-c.base,x=e();v=(v>>>0)&M19;
   if(o<=0xC){if(o==0){x.imr=v;T.level()}else if(o==4)x.emr=v;else if(o==8)x.rtsr=v;else x.ftsr=v;prime()}
   else if(o==0x10){const nw=v&~x.swier;x.swier|=v;if(nw&x.imr){x.pr|=nw&x.imr;T.level()}if(nw&x.emr)T.event=1}
   else if(o==0x14){x.pr&=~v;x.swier&=~v}},
  reset(){T.exti={imr:0,emr:0,rtsr:0,ftsr:0,swier:0,pr:0};T.lastIn.fill(-1);for(let l=16;l<NL;l++)T.lastIn[l]=0},   // the internal lines (PVD, RTC alarm, USB wake-up) are low
  post(){T.extiSel()},
  // the request to the NVIC is the pending bit itself (RM0008 figure 21: the mask gates what sets PR, not PR's output): a handler that only
  // masks the line in IMR and leaves PR set is entered again and again
  level(){const m=e().pr;if(m)for(let l=0;l<NL;l++)if((m>>l)&1)T.irq(c.irqOf(l))}}}
