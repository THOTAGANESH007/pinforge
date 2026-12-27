/* ADC1, STM32F411 (RM0383 chapter 11, data sheet DS10314 tables 67-71). cfg: {base: 0x40012000, irq: 18, bit: 8 (RCC_APB2ENR ADC1EN)}
   - Power: ADON = 1 powers it up (tSTAB 3 us); SWSTART starts the regular group, JSWSTART the injected group (no EXTTRIG bit as on the F1);
     external triggers with EXTEN / JEXTEN (rising, falling or both edges of the selected timer event; the edge itself is the event here):
     EXTSEL TIM1_CC1-3, TIM2_CC2-4, TIM2_TRGO, TIM3_CC1, TIM3_TRGO, TIM4_CC4, TIM5_CC1-3, EXTI11; JEXTSEL TIM1_CC4, TIM1_TRGO, TIM2_CC1,
     TIM2_TRGO, TIM3_CC2, TIM3_CC4, TIM4_CC1-3, TIM4_TRGO, TIM5_CC4, TIM5_TRGO, EXTI15.
   - Timing: a conversion takes the sample time (SMPx: 3, 15, 28, 56, 84, 112, 144 or 480 cycles) + the resolution (CR1.RES: 12, 10, 8 or 6
     bits = cycles) of ADCCLK = PCLK2 / ADCPRE (ADC_CCR, at most 36 MHz). No calibration on this ADC.
   - Groups: regular sequence (SQR1-3, L), scan, continuous, discontinuous (DISCNUM); injected (JSQR, JL), JAUTO, offsets (JOFRx); alignment;
     the result is cut to RES bits; analog watchdog (HTR / LTR, AWDSGL / AWDCH, AWDEN / JAWDEN). EOC: at the end of the sequence (EOCS = 0) or of
     each conversion (EOCS = 1); reading DR clears it. OVR: a regular result lost (with DMA or EOCS = 1) stops the ADC until it is cleared (OVRIE).
     DMA requests after each regular conversion (DMA bit; DDS keeps them going after the last DMA transfer) go out through T.fire('dmareq', 'ADC1').
   - The input: the 4 pF sample-and-hold capacitor charges through the source resistance (host.analogR) + 6 kOhm (RADC) for the sample time,
     from the level of the previous conversion. Channels 0-7 PA0-PA7, 8-9 PB0-PB1, 10-15 PC0-PC5; 17 VREFINT (1.21 V), 18 the temperature sensor
     (0.76 V at 25 degC, 2.5 mV / degC; needs 10 us of sample time) with ADC_CCR.TSVREFE, or VBAT / 4 with VBATE (which wins). */
function AdcF4(T,c){
 const SMP=[3,15,28,56,84,112,144,480],A={};
 const fresh=()=>Object.assign(A,{sr:0,cr1:0,cr2:0,smpr1:0,smpr2:0,jofr:[0,0,0,0],htr:0xFFF,ltr:0,sqr:[0,0,0],jsqr:0,jdr:[0,0,0,0],dr:0,
  pon:0,stab:0,busy:null,rseq:0,jseq:0,rpend:0,vcap:0,gen:0,ponCy:0,ccr:A.ccr||0,ovr:0,dmaOff:0});
 fresh();A.ccr=0;T.adc=A;T.adcs=[A];
 const on=()=>T.clkOn(2,c.bit);
 const diag=(key,m,n)=>{if(T.diag)T.diag(key,m,n)};
 T.adcclk=()=>T.pclk2()/[2,4,6,8][(A.ccr>>16)&3];
 const adcCy=n=>Math.max(1,Math.round(n/T.adcclk()*T.sysclk()));
 const smp=ch=>SMP[ch<10?(A.smpr2>>(ch*3))&7:(A.smpr1>>((ch-10)*3))&7];
 const bits=()=>[12,10,8,6][(A.cr1>>24)&3];
 const L=()=>((A.sqr[0]>>20)&15)+1,JL=()=>((A.jsqr>>20)&3)+1;
 const sq=i=>{const r=i<6?A.sqr[2]:i<12?A.sqr[1]:A.sqr[0],s=(i%6)*5;return(r>>s)&31};
 const jsq=i=>(A.jsqr>>((4-JL()+i)*5))&31;
 const PIN=ch=>ch<8?[0,ch]:ch<10?[1,ch-8]:ch<16?[2,ch-10]:null;
 // the voltage on the sample capacitor at the end of the sample time, as a 12-bit code
 const sampleCode=ch=>{let v,r;
  if(ch==17||ch==18){const vb=A.ccr&(1<<22),ts=A.ccr&(1<<23);
   if(ch==17&&!ts||ch==18&&!vb&&!ts){diag('tsv'+ch,'ADC1: channel '+ch+' ('+(ch==17?'VREFINT':'the temperature sensor')+') needs ADC->CCR TSVREFE (bit 23): it reads 0.');return 0}
   if(ch==18&&vb){v=3.3/4/3.3*4095;r=1e3}
   else if(ch==18){const t=T.host&&T.host.dieTemp?T.host.dieTemp():25;v=(0.76+(t-25)*0.0025)/3.3*4095;r=10e3;
    if(smp(ch)/T.adcclk()<10e-6)diag('tsmp','ADC1: the temperature sensor needs a sample time of at least 10 us (data sheet DS10314: TS_temp); with '+smp(ch)+' cycles at '+(T.adcclk()/1e6)+' MHz it is shorter. A real chip can read too low then; the simulator does not model that error.')}
   else{v=1.21/3.3*4095;r=1e3}}
  else if(ch>15)return 0;
  else{v=T.host.analog?T.host.analog(ch):0;r=T.host.analogR?T.host.analogR(ch):0;const pp=PIN(ch);
   // a pin not in analog mode is cut off from the ADC: the NUCLEO-F411RE (board part 3 A1-A13) read 20-300 from a pin held at 3.3 V or 0 V
   // by its pull resistor in input mode, not the pin level; modelled as a weak path to 0 V
   if(pp&&T.pinMode&&T.pinMode(pp[0],pp[1])!==3){v=0;r=1e6;diag('adcpin'+ch,'ADC1: channel '+ch+' (P'+'ABC'[pp[0]]+pp[1]+') is converted while its pin is not in analog mode (GPIOx_MODER 11): the ADC does not see the pin and reads close to 0 (a NUCLEO-F411RE read 20-300). Set MODER to 11 for an ADC pin.',true)}}
  const ts=smp(ch)/T.adcclk(),tau=((isFinite(r)?r:1e12)+6e3)*4e-12;
  A.vcap=isFinite(r)?v+(A.vcap-v)*Math.exp(-ts/tau):A.vcap;
  return Math.max(0,Math.min(4095,Math.round(A.vcap)))>>(12-bits())};
 const awd=(ch,code,inj)=>{const c1=A.cr1;if(!(inj?(c1&(1<<22)):(c1&(1<<23))))return;if((c1&(1<<9))&&(c1&31)!=ch)return;const c12=code<<(12-bits());if(c12>A.htr||c12<A.ltr){A.sr|=1;T.level()}};
 const align=(v,left,n)=>left?(n==6?(v<<2)&0xFF:(v<<(16-n))&0xFFFF):v;
 // ---- conversions
 const startRegular=()=>{if(!A.pon||A.ovr)return;if(A.busy){if(A.busy.inj)A.rpend=1;return}A.cr2&=~(1<<30);A.sr|=0x10;
  const n=(A.cr1&(1<<11))?Math.min(L()-A.rseq,((A.cr1>>13)&7)+1):(A.cr1&(1<<8))?L():1;run({inj:0,left:n})};
 const startInjected=()=>{if(!A.pon)return;if(A.busy&&A.busy.inj)return;
  const resume=A.busy&&!A.busy.inj?{...A.busy}:null;if(A.busy){A.gen++;A.busy=null}
  A.cr2&=~(1<<22);A.sr|=8;const n=(A.cr1&(1<<12))?1:JL();run({inj:1,left:n,resume})};
 const run=job=>{A.busy=job;const g=++A.gen;
  if(!A.stab){T.sched(Math.max(T.cy+1,A.ponCy),()=>{if(A.gen===g)run(job)});diag('adcstab','ADC1: a conversion was started before the ADC finished powering up (tSTAB, 3 us after ADON): it starts once the ADC is ready.',true);return}
  const ch=job.inj?jsq(A.jseq):sq(A.rseq),sc=smp(ch);
  T.sched(T.cy+adcCy(sc),()=>{if(A.gen===g)job.code=sampleCode(ch)});
  // EOC comes about 1.5 ADCCLK + 8 HCLK after the end of the conversion (start and flag synchronisation; NUCLEO-F411RE board part 1 A1, A3, R8
  // and part 2 A1-A7, fitted over prescalers 2, 4 and 8)
  T.sched(T.cy+adcCy(sc+bits()+1.5)+8,()=>{if(A.gen!==g)return;A.busy=null;done(job,ch,job.code==null?sampleCode(ch):job.code)})};
 const done=(job,ch,code)=>{const left=A.cr2&(1<<11),n=bits();
  if(job.inj){const i=A.jseq,s=code-(A.jofr[i]&0xFFF);A.jdr[i]=left?(s<0?(align(s&((1<<n)-1),1,n)|0x8000):align(s,1,n))&0xFFFF:s&0xFFFF;
   awd(ch,code,1);A.jseq++;const last=A.jseq>=JL();if(last)A.jseq=0;job.left--;
   if(last){A.sr|=4;T.level()}
   if(job.left>0&&!last){run(job);return}
   if(job.resume){run(job.resume);return}if(A.rpend){A.rpend=0;startRegular()}else if(job.auto&&(A.cr2&2))startRegular();return}
  const dmaOn=(A.cr2&(1<<8))&&!A.dmaOff,eocs=A.cr2&(1<<10);
  if((A.sr&2)&&(dmaOn||eocs)){A.ovr=1;A.sr|=0x20;A.busy=null;A.gen++;T.level();diag('adcovr','ADC1: overrun (SR.OVR): a regular result came before the previous one was read from DR'+(dmaOn?' or taken by the DMA':'')+'. The ADC stops converting until OVR is cleared (and, with DMA, the DMA and ADC restarted).',true);return}
  A.dr=align(code,left,n);awd(ch,code,0);if(dmaOn)T.fire('dmareq','ADC1');
  A.rseq++;const lastR=A.rseq>=L();if(lastR)A.rseq=0;job.left--;
  const disc=A.cr1&(1<<11);if(eocs||lastR||!(A.cr1&(1<<8))){A.sr|=2;T.level()}
  if(job.left>0&&!lastR){run(job);return}
  if(disc)return;
  if((A.cr1&(1<<10))&&lastR){startInjected();A.busy&&(A.busy.auto=1);return}
  if(A.cr2&2)startRegular()};
 // the DMA finished its last transfer (NDTR = 0): without DDS the ADC makes no more requests until DMA is written again (RM0383 11.8.1)
 T.adcDmaDone=()=>{if(!(A.cr2&(1<<9)))A.dmaOff=1};
 // ---- external triggers
 const REG=['TIM1_CC1','TIM1_CC2','TIM1_CC3','TIM2_CC2','TIM2_CC3','TIM2_CC4','TIM2_TRGO','TIM3_CC1','TIM3_TRGO','TIM4_CC4','TIM5_CC1','TIM5_CC2','TIM5_CC3',null,null,'EXTI11'];
 const INJ=['TIM1_CC4','TIM1_TRGO','TIM2_CC1','TIM2_TRGO','TIM3_CC2','TIM3_CC4','TIM4_CC1','TIM4_CC2','TIM4_CC3','TIM4_TRGO','TIM5_CC4','TIM5_TRGO',null,null,null,'EXTI15'];
 T.hook('trig',ev=>{if(!on()||!A.pon)return;
  if(((A.cr2>>28)&3)&&REG[(A.cr2>>24)&15]===ev)startRegular();
  if(((A.cr2>>20)&3)&&INJ[(A.cr2>>16)&15]===ev&&!(A.cr1&(1<<10)))startInjected()});
 const C0=0x40012300;
 return{name:'adc',regions:[[c.base,c.base+0x100],[C0,C0+0x10]],
  rd(ad){if(!on())return 0;if(ad>=C0){const o=ad-C0;return o==0?A.sr:o==4?A.ccr:0}
   const o=ad-c.base;
   switch(o){case 0:return A.sr;case 4:return A.cr1;case 8:return A.cr2;case 0xC:return A.smpr1;case 0x10:return A.smpr2;
    case 0x14:case 0x18:case 0x1C:case 0x20:return A.jofr[(o-0x14)>>2];case 0x24:return A.htr;case 0x28:return A.ltr;case 0x2C:return A.sqr[0];case 0x30:return A.sqr[1];case 0x34:return A.sqr[2];
    case 0x38:return A.jsqr;case 0x3C:case 0x40:case 0x44:case 0x48:return A.jdr[(o-0x3C)>>2];
    case 0x4C:if(!T.peeking){A.sr&=~2;T.level()}return A.dr}return 0},
  wr(ad,n,v){if(!on()){diag('adcclk','ADC1 was written while its clock is off: set RCC->APB2ENR bit 8 (ADC1EN) first.');return}v>>>=0;
   if(ad>=C0){if(ad-C0==4){A.ccr=v&0xC30000;if(T.adcclk()>36e6)diag('adcclkmax','ADC: ADCCLK is '+(T.adcclk()/1e6)+' MHz, above its 36 MHz maximum (data sheet DS10314): set ADC->CCR ADCPRE so that PCLK2 / ADCPRE is at most 36 MHz.')}return}
   const o=ad-c.base;
   if(o==0){A.sr&=v|~0x3F;if(!(A.sr&0x20))A.ovr=0;T.level();return}
   if(o==4){A.cr1=v&0x7C0FFFF;T.level();return}
   if(o==8){const old=A.cr2;
    if(!(v&1)){A.pon=0;A.stab=0;A.gen++;A.busy=null;A.cr2=v&0x7F7F0F02;return}
    const wake=!(old&1);A.cr2=v&0x7F7F0F03;if((v&(1<<8))&&!(old&(1<<8)))A.dmaOff=0;
    if(wake){A.pon=1;A.stab=0;A.ponCy=T.cy+Math.max(1,Math.round(3e-6*T.sysclk()));T.sched(A.ponCy,()=>{if(A.pon)A.stab=1})}
    if(v&(1<<30))startRegular();else A.cr2&=~(1<<30);
    if(v&(1<<22))startInjected();
    return}
   if(o==0xC){A.smpr1=v&0x7FFFFFF;return}if(o==0x10){A.smpr2=v&0x3FFFFFFF;return}
   if(o>=0x14&&o<=0x20){A.jofr[(o-0x14)>>2]=v&0xFFF;return}if(o==0x24){A.htr=v&0xFFF;return}if(o==0x28){A.ltr=v&0xFFF;return}
   if(o>=0x2C&&o<=0x34){A.sqr[(o-0x2C)>>2]=v&(o==0x2C?0xFFFFFF:0x3FFFFFFF);A.rseq=0;return}
   if(o==0x38){A.jsqr=v&0x3FFFFF;A.jseq=0;return}},
  reset(){fresh();A.ccr=0},
  unitReset(){fresh();A.ccr=0},
  level(){if(((A.sr&2)&&(A.cr1&0x20))||((A.sr&4)&&(A.cr1&0x80))||((A.sr&1)&&(A.cr1&0x40))||((A.sr&0x20)&&(A.cr1&(1<<26))))T.irq(c.irq)}}}
