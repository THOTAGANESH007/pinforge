/* LPC17xx 12-bit ADC, 8 channels AD0.0-AD0.7 (UM10360 chapter 29).
   AD0CR: SEL[7:0], CLKDIV[15:8], BURST[16], PDN[21], START[26:24].  One conversion takes 65 ADC clocks, ADC clock = PCLK / (CLKDIV + 1) (13 MHz maximum);
   a single conversion (not burst) 8 PCLK more (measured on a board).
   Modelled: software start (START = 001 written while PDN = 1), burst mode over the selected channels (lowest to highest, repeated), AD0DRn / AD0GDR with DONE and OVERRUN,
   AD0STAT, AD0INTEN (reset 0x100 = global DONE), the ADC interrupt, power gating by PCONP and PCLKSEL0, and the PINSEL check (a pin that is not switched to its AD0.n function reads 0).
   The pin's pull resistor (PINMODE) loads the source: see sample(). An input with nothing connected reads the pull level, or arbitrary values without a pull.
   Hardware start (START = 010 to 111, AD0CR.EDGE bit 27 picks the rising (0) or falling (1) edge; UM10360 table 532): 010 the P2.10 / EINT0 pin,
   011 the P1.27 / CAP0.1 pin, 100 MAT0.1, 101 MAT0.3, 110 MAT1.0, 111 MAT1.1. The match signals are the timers' external match outputs (EMR bits:
   the MAT pin need not be pinned out, so EMR must set / clear / toggle it); the two pins are sampled whenever an input changes. One conversion of
   the lowest selected channel starts at the edge. Not modelled: AD0TRM effects.  The voltage comes from host.analog(channel) as a 12-bit count of 0-3.3 V.
   cfg: {base, irq, on:quiet=>bool, pbit, div:()=>PCLK divider, pins:[[port,pin,function] per channel]} */
function AdcLpc17(T,c){
 const a=T.adc={cr:0,inten:0x100,res:new Uint16Array(8),done:new Uint8Array(8),over:new Uint8Array(8),gres:0,gchn:0,gdone:0,gover:0,trm:0,busy:false,gen:0,rep:new Uint16Array(8),ns:0x9E3779B9};
 const RPULL=50000;   // the pull-up / pull-down as a resistor: the LPC176x data sheet gives about 50 uA of pull current (3.3 V / 50 uA = 66 kOhm; 50 kOhm here)
 const sel=()=>a.cr&255,clkdiv=()=>(a.cr>>8)&255,burst=()=>(a.cr>>16)&1,pdn=()=>(a.cr>>21)&1,start=()=>(a.cr>>24)&7;
 const cycles=()=>65*(clkdiv()+1)*c.div();
 const lowest=m=>{for(let i=0;i<8;i++)if((m>>i)&1)return i;return -1};
 const nextSel=ch=>{for(let k=1;k<=8;k++){const i=(ch+k)&7;if((sel()>>i)&1)return i}return -1};
 const adint=()=>(a.inten&0x100)?a.gdone:((a.inten&0xFF)&doneBits())!=0?1:0;
 const doneBits=()=>{let v=0;for(let i=0;i<8;i++)v|=a.done[i]<<i;return v};
 const sample=ch=>{const[p,i,f]=c.pins[ch];
  if(T.pinFn(p,i)!==f){T.diag('adcpin'+ch,'AD0.'+ch+' was converted but P'+p+'.'+i+' is not switched to its ADC function in PINSEL (function '+f+'): the input is disconnected and reads 0');return 0}
  const m=T.pinMode(p,i),v=T.host.analog?(T.host.analog(ch)&0xFFF):0,rs=T.host.analogR?T.host.analogR(ch):0;
  if(m!==2)T.diag('adcpull'+ch,'P'+p+'.'+i+' is an ADC input with its pull resistor enabled (about 50 kOhm): with a high-impedance source it shifts the reading. The manual\'s advice: PINMODE bits 10 (neither pull-up nor pull-down).',true);   // a note: NXP\'s own examples leave the pull-up on and work with a pot
  // The pin's pull resistor stays connected in ADC mode. With the source resistance rs of what drives the pin (host.analogR; 0 = stiff) the pin
  // settles at v + (pull level - v) x rs / (rs + RPULL). Nothing connected: a pull-up reads 4095, a pull-down 0, the repeater keeps the level it
  // last had (starts low here), and no pull reads whatever charge the input picks up (arbitrary values, seeded: the same on every run).
  if(rs===Infinity){if(m===0)return 4095;if(m===3)return 0;if(m===1)return a.rep[ch];a.ns=(a.ns*1103515245+12345)>>>0;return(a.ns>>>16)&0xFFF}
  const k=rs>0?rs/(rs+RPULL):0,o=m===0?v+(4095-v)*k:m===3?v-v*k:v;a.rep[ch]=o>=2048?4095:0;return Math.max(0,Math.min(4095,Math.round(o)))};
 const finish=ch=>{a.busy=false;
  if(a.done[ch])a.over[ch]=1;a.res[ch]=sample(ch);a.done[ch]=1;
  if(a.gdone)a.gover=1;a.gres=a.res[ch];a.gchn=ch;a.gdone=1;
  T.level();
  if(burst()&&pdn()){const n=nextSel(ch);if(n>=0)begin(n)}};
 // a single conversion (START = 001 or a hardware start) takes 8 PCLK more than one in a burst: LPC1768 board, 27 Dec 2026 (board5_1.txt N2001-N2007:
 // 318 / 568 cycles at CLKDIV 0 / 1 against 65 ADC clocks = 260 / 520; a burst result every 260)
 const begin=(ch,extra)=>{a.busy=true;const g=++a.gen;T.sched(T.cy+cycles()+(extra||0),()=>{if(a.gen===g)finish(ch)})};
 // DMA request (GPDMA line c.dma, burst requests only: UM10360 29.6.4): asked while the ADC interrupt flag is set, i.e. a finished conversion nobody has read yet; reading AD0DRn clears it. With the global flag (ADGINTEN = 1, the reset state) a read of a channel register does not clear it and the request stays asserted.
 if(c.dma!=null&&T.dmaPut)T.dmaPut(c.dma,{name:'ADC',hint:'The ADC asks while its interrupt flag is set: clear AD0INTEN.ADGINTEN (bit 8), enable the DONE bit of the one channel in use and start conversions (START = 001 or BURST); reading AD0DRn clears the flag.',
  b:()=>c.on(true)&&adint()!=0,s:()=>false,ack(){if(c.irq!=null&&((T.nvEn[c.irq>>5]>>>(c.irq&31))&1))T.diag('adcdmanvic','The ADC feeds the DMA (request line 4) while its interrupt is enabled in the NVIC: UM10360 29.6.4 says "If the DMA is used, the ADC interrupt must be disabled in the NVIC" (an interrupt handler that reads the result competes with the DMA for it). Call NVIC_DisableIRQ(ADC_IRQn).')}});
 const control=()=>{
  if(!pdn()){a.gen++;a.busy=false;return}
  const pclk=T.cclk()/c.div(),aclk=pclk/(clkdiv()+1);
  if(aclk>13e6)T.diag('adcclk','ADC clock is '+(aclk/1e6).toFixed(1)+' MHz: it must not exceed 13 MHz, raise CLKDIV in AD0CR');
  if(burst()){
   if(start()!==0)T.diag('adcburst','BURST = 1 needs START = 000');
   else if(!a.busy&&sel()){begin(lowest(sel()))}}
  else if(start()===1){
   if(!sel()){T.diag('adcsel','AD0CR.SEL is 0: no channel selected, nothing is converted');return}
   if(sel()&(sel()-1))T.diag('adcmulti','Several channels are selected without BURST: in software-controlled mode only one SEL bit may be set, the lowest one is converted');
   a.gen++;begin(lowest(sel()),8*c.div())}
  else if(start()>1&&!sel())T.diag('adcsel','AD0CR.SEL is 0: no channel selected, nothing is converted')};
 // hardware start: src 2-7 as in START, lv the new level of that signal
 const edgeIn=(src,lv)=>{if(!c.on(true)||!pdn()||burst()||start()!==src||!sel())return;if(lv!==(((a.cr>>27)&1)?0:1))return;a.gen++;begin(lowest(sel()),8*c.div())};
 const matLv=[0,0,0,0,0,0,0,0];T.adcStart=(src,lv)=>{const l=matLv[src];matLv[src]=lv;if(l!==lv)edgeIn(src,lv)};   // match signals: only a change is an edge (EMR bits are 0 after reset)
 {const pinSrc=[[2,2,10],[3,1,27]],last=[-1,-1];T.capSamplers=T.capSamplers||[];
  T.capSamplers.push(()=>{for(let k=0;k<2;k++){const[src,p,i]=pinSrc[k];if(start()!==src){last[k]=-1;continue}const v=T.pinIn(p,i)?1:0,l=last[k];last[k]=v;if(l>=0&&l!==v)edgeIn(src,v)}})}
 return{name:'adc',regions:[[c.base,c.base+0x1000]],
  rd(x){if(!c.on())return 0;const o=x-c.base;
   if(o==0)return a.cr;
   if(o==4){const v=((a.gres<<4)|(a.gchn<<24)|(a.gover<<30)|(a.gdone<<31))>>>0;if(!T.peeking){a.gdone=0;a.gover=0;T.level()}return v}
   if(o==0xC)return a.inten;
   if(o>=0x10&&o<=0x2C){const n=(o-0x10)>>2,v=((a.res[n]<<4)|(a.over[n]<<30)|(a.done[n]<<31))>>>0;if(!T.peeking){a.done[n]=0;a.over[n]=0;T.level()}return v}
   if(o==0x30){let ov=0;for(let i=0;i<8;i++)ov|=a.over[i]<<i;return(doneBits()|(ov<<8)|(adint()<<16))>>>0}
   if(o==0x34)return a.trm;return 0},
  wr(x,n,v){if(!c.on())return;const o=x-c.base;
   if(o==0){a.cr=v&0x0F3FFFFF;a.gdone=0;a.gover=0;control();T.level()}
   else if(o==0xC){a.inten=v&0x1FF;T.level()}else if(o==0x34)a.trm=v},
  reset(){matLv.fill(0);a.cr=0;a.inten=0x100;a.rep.fill(0);a.ns=0x9E3779B9;a.res.fill(0);a.done.fill(0);a.over.fill(0);a.gres=a.gchn=a.gdone=a.gover=0;a.trm=0;a.busy=false;a.gen++},
  level(){if(c.on(true)&&adint())T.irq(c.irq)}}}
