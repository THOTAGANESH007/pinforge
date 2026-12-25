/* ADC1 / ADC2, STM32F1 (RM0008 chapter 11, data sheet DS5319 tables 45-49). cfg: {base:[ADC1, ADC2], irq (ADC1_2: 18), bit:[9,10] (RCC_APB2ENR)}
   - Power: ADON 0 -> 1 wakes the ADC (tSTAB 1 us); a conversion starts when ADON is written 1 again while it is 1 (and no other CR2 bit changes),
     by SWSTART only with EXTTRIG = 1 and EXTSEL = 111 (otherwise SWSTART stays set and nothing happens, as on the chip), or by an external
     trigger (EXTSEL / JEXTSEL: TIM1_CC1-3, TIM2_CC2, TIM3_TRGO, TIM4_CC4, EXTI11; TIM1_TRGO, TIM1_CC4, TIM2_TRGO, TIM2_CC1, TIM3_CC4,
     TIM4_TRGO, EXTI15; rising edge only).
   - Timing: each conversion takes (sample time SMPx + 12.5) ADC clock cycles (ADCCLK = PCLK2 / ADCPRE, at most 14 MHz); EOC / JEOC / STRT /
     JSTRT come at those times; calibration (CAL) takes 83 ADC clocks and leaves the calibration code in DR; RSTCAL.
   - Groups: regular sequence (SQR1-3, L), scan, continuous, discontinuous (DISCNUM); injected sequence (JSQR, JL), triggered injection that
     interrupts the regular group, auto-injection (JAUTO), JDISCEN; offsets (JOFRx, signed results); right / left alignment; analog watchdog
     (HTR / LTR, AWDSGL / AWDCH, AWDEN / JAWDEN); EOC at the end of the regular group (or of each conversion in discontinuous mode), EOC is
     cleared by reading DR. DMA requests after each regular conversion (DMA bit, ADC1 only) go out through T.fire('dmareq', 'ADC1').
   - The input: the 8 pF sample-and-hold capacitor charges through the source resistance (host.analogR) + 1 kOhm for the sample time, from the
     level of the previous conversion: a high-impedance source with a short sample time reads wrong, an open input reads what the capacitor
     held (data sheet equation 1, table 47). Channel 16 = temperature sensor (V25 1.43 V, 4.3 mV / degC), 17 = VREFINT (1.20 V), both only with
     TSVREFE on ADC1. Without calibration the result has an offset (an estimate until checked on a board: line BP-A*).
   - Dual mode (DUALMOD != 0) is not modelled: reported. */
function AdcF1(T,c){
 const NA=c.base.length,SMP=[1.5,7.5,13.5,28.5,41.5,55.5,71.5,239.5];
 const fresh=k=>({sr:0,cr1:0,cr2:0,smpr1:0,smpr2:0,jofr:[0,0,0,0],htr:0xFFF,ltr:0,sqr:[0,0,0],jsqr:0,jdr:[0,0,0,0],dr:0,
  pon:0,stab:0,busy:null,rseq:0,jseq:0,dseq:0,rpend:0,jpend:0,cal:0,calOk:0,vcap:0,gen:0,ponCy:0});
 const A=c.base.map((b,k)=>fresh(k));T.adcs=A;T.adc=A[0];
 // offset of an uncalibrated converter (seeded, the same on every run): estimate, to be measured on a board
 const UNCAL=[13,-9];
 const on=k=>T.clkOn(2,c.bit[k]);
 const diag=(key,m,n)=>{if(T.diag)T.diag(key,m,n)};
 const name=k=>'ADC'+(k+1);
 const adcCy=n=>Math.max(1,Math.round(n/T.adcclk()*T.sysclk()));
 const smp=(a,ch)=>SMP[ch<10?(a.smpr2>>(ch*3))&7:(a.smpr1>>((ch-10)*3))&7];
 const L=a=>((a.sqr[0]>>20)&15)+1,JL=a=>((a.jsqr>>20)&3)+1;
 const sq=(a,i)=>{const r=i<6?a.sqr[2]:i<12?a.sqr[1]:a.sqr[0],s=(i%6)*5;return (r>>s)&31};
 const jsq=(a,i)=>(a.jsqr>>((4-JL(a)+i)*5))&31;   // JSQ4 is the last of the group; a group of JL+1 starts at JSQ(4-JL) (RM0008 11.12.12); results go to JDR1.. in conversion order
 // the voltage on the sample capacitor at the end of the sample time, as a 12-bit code
 const sampleCode=(k,ch)=>{const a=A[k];let v,r;
  if(T.adcclk()>14e6)diag('adcclk','ADC: ADCCLK is '+T.adcclk()/1e6+' MHz, above its 14 MHz maximum (RM0008 11.1): set ADCPRE in RCC_CFGR so that PCLK2 / ADCPRE is at most 14 MHz (at 72 MHz: /6).');
  if(ch==16||ch==17){if(k!=0||!(A[0].cr2&(1<<23))){diag('tsv'+ch,name(k)+': channel '+ch+' ('+(ch==16?'temperature sensor':'VREFINT')+') needs TSVREFE (ADC1->CR2 bit 23) and exists on ADC1 only: it reads 0.');return 0}
   const t=T.host&&T.host.dieTemp?T.host.dieTemp():25;   // the chip's temperature (the simulator's "chip temperature" control, 25 C by default)
  v=ch==16?(1.43+(t-25)*-0.0043)/3.3*4095:1.20/3.3*4095;r=ch==16?10e3:1e3;
   if(ch==16&&smp(a,ch)/T.adcclk()<17.1e-6)diag('tsmp','ADC: the temperature sensor needs a sample time of at least 17.1 us (data sheet: TS_temp); with '+smp(a,ch)+' cycles at '+(T.adcclk()/1e6)+' MHz it is shorter. A real chip can read too low then; the simulator does not model that error.')}
  else if(ch>17){return 0}
  else{v=T.host.analog?T.host.analog(ch):0;r=T.host.analogR?T.host.analogR(ch):0;
   if(ch<10&&T.pinCfg){const pp=ch<8?[0,ch]:[1,ch-8];if(T.pinCfg(pp[0],pp[1])!==0)diag('adcpin'+ch,name(k)+': channel '+ch+' (P'+'AB'[pp[0]]+pp[1]+') is converted while its pin is not in analog mode: the digital input stays connected and loads it. Set the pin to analog (gpio_cfg(..., GPIO_ANALOG), CNF/MODE = 0000).',true)}}
  const ts=smp(a,ch)/T.adcclk(),tau=((isFinite(r)?r:1e12)+1e3)*8e-12;
  a.vcap=isFinite(r)?v+(a.vcap-v)*Math.exp(-ts/tau):a.vcap;
  let code=Math.round(a.vcap);if(!a.calOk)code+=UNCAL[k]||0;return Math.max(0,Math.min(4095,code))};
 const awd=(k,ch,code,inj)=>{const a=A[k],c1=a.cr1;if(!(inj?(c1&(1<<22)):(c1&(1<<23))))return;if((c1&(1<<9))&&(c1&31)!=ch)return;if(code>a.htr||code<a.ltr){a.sr|=1;T.level()}};
 // ---- conversions
 const startRegular=(k,why)=>{const a=A[k];if(!a.pon)return;if(a.cal){diag('adccalbusy'+k,name(k)+': a conversion was started during the calibration: it is ignored.',true);return}
  if(a.busy){if(a.busy.inj){a.rpend=1;return}return}a.cr2&=~(1<<22);a.sr|=0x10;a.dseq=0;
  const n=(a.cr1&(1<<11))?Math.min(L(a),((a.cr1>>13)&7)+1):(a.cr1&(1<<8))?L(a):1;run(k,{inj:0,left:n})};
 const startInjected=k=>{const a=A[k];if(!a.pon)return;if(a.busy&&a.busy.inj){return}
  const resume=a.busy&&!a.busy.inj?{...a.busy,left:a.busy.left}:null;if(a.busy){a.gen++;a.busy=null}
  a.cr2&=~(1<<21);a.sr|=8;const n=(a.cr1&(1<<12))?1:(a.cr1&(1<<8))||JL(a)>1?JL(a):1;run(k,{inj:1,left:n,resume})};
 const run=(k,job)=>{const a=A[k];a.busy=job;const g=++a.gen;
  if(!a.stab){T.sched(Math.max(T.cy+1,a.ponCy),()=>{if(a.gen===g)run(k,job)});diag('adcstab'+k,name(k)+': a conversion was started before the ADC finished powering up (tSTAB, 1 us after the first ADON): it starts once the ADC is ready.',true);return}
  const ch=job.inj?jsq(a,a.jseq):sq(a,a.rseq),sc=smp(a,ch);
  T.sched(T.cy+adcCy(sc),()=>{if(a.gen===g)job.code=sampleCode(k,ch)});
  T.sched(T.cy+adcCy(sc+12.5),()=>{if(a.gen!==g)return;a.busy=null;done(k,job,ch,job.code==null?sampleCode(k,ch):job.code)})};
 const done=(k,job,ch,code)=>{const a=A[k],left=a.cr2&(1<<11);
  if(job.inj){const i=a.jseq,val=code-(a.jofr[i]&0xFFF),s=(val<<16)>>16;a.jdr[i]=(left?(s<<3)&0xFFFF|(s<0?0x8000:0):s&0xFFFF);
   awd(k,ch,code,1);a.jseq++;const last=a.jseq>=JL(a);if(last)a.jseq=0;job.left--;
   if(last){a.sr|=6;T.level()}                                                   // RM0008 11.12.1: EOC is set at the end of a group, injected too
   if(job.left>0&&!last){run(k,job);return}
   if(job.resume){run(k,job.resume);return}if(a.rpend){a.rpend=0;startRegular(k)}
   else if(job.auto&&(a.cr2&2))startRegular(k);return}       // JAUTO + CONT: regular, injected, regular... (RM0008 11.3.8)
  a.dr=left?(code<<4)&0xFFFF:code;awd(k,ch,code,0);if((a.cr2&(1<<8))&&k==0)T.fire('dmareq','ADC1');else if(a.cr2&(1<<8))diag('adc2dma','ADC2 cannot make DMA requests (RM0008: only ADC1 and ADC3): the DMA bit has no effect.');
  a.rseq++;const lastR=a.rseq>=L(a);if(lastR)a.rseq=0;job.left--;
  const disc=a.cr1&(1<<11);if(disc||lastR||!(a.cr1&(1<<8))){a.sr|=2;T.level()}
  if(job.left>0&&!lastR&&!disc){run(k,job);return}
  if(job.left>0&&disc&&!lastR){run(k,job);return}
  if(disc){return}
  if((a.cr1&(1<<10))&&lastR){startInjected(k);A[k].busy&&(A[k].busy.auto=1);return}
  if(a.cr2&2){if((a.cr1&(1<<8))&&!lastR){run(k,{inj:0,left:L(a)-a.rseq});return}startRegular(k)}};
 // ---- external triggers (rising edge of the selected event)
 const REG=['TIM1_CC1','TIM1_CC2','TIM1_CC3','TIM2_CC2','TIM3_TRGO','TIM4_CC4','EXTI11',null],INJ=['TIM1_TRGO','TIM1_CC4','TIM2_TRGO','TIM2_CC1','TIM3_CC4','TIM4_TRGO','EXTI15',null];
 T.hook('trig',ev=>{for(let k=0;k<NA;k++){const a=A[k];if(!on(k)||!a.pon)continue;
   if((a.cr2&(1<<20))&&REG[(a.cr2>>17)&7]===ev)startRegular(k);
   if((a.cr2&(1<<15))&&INJ[(a.cr2>>12)&7]===ev&&!(a.cr1&(1<<10)))startInjected(k)}});
 const calib=k=>{const a=A[k];if(!a.pon){diag('calon'+k,name(k)+': CAL was set while the ADC is off (ADON = 0): calibration does not run.');a.cr2&=~4;return}
  if(T.cy-a.ponT<adcCy(2))diag('calsoon'+k,name(k)+': calibration was started less than 2 ADC clock cycles after ADON was set (RM0008 11.4): wait a little after power-up.');
  a.cal=1;const early=T.cy-a.ponT<adcCy(2),g=++a.gen;T.sched(T.cy+adcCy(83),()=>{if(a.gen!==g)return;a.cal=0;a.calOk=early?0:1;a.dr=early?0x3F:0x2A})};
 const kOf=a=>c.base.findIndex(b=>a>=b&&a<b+0x400);
 return{name:'adc',regions:c.base.map(b=>[b,b+0x400]),
  rd(ad){const k=kOf(ad);if(!on(k))return 0;const a=A[k],o=ad-c.base[k];
   switch(o){case 0:return a.sr;case 4:return a.cr1;case 8:return a.cr2|(a.cal?4:0)|(a.pon?1:0);case 0xC:return a.smpr1;case 0x10:return a.smpr2;
    case 0x14:case 0x18:case 0x1C:case 0x20:return a.jofr[(o-0x14)>>2];case 0x24:return a.htr;case 0x28:return a.ltr;case 0x2C:return a.sqr[0];case 0x30:return a.sqr[1];case 0x34:return a.sqr[2];
    case 0x38:return a.jsqr;case 0x3C:case 0x40:case 0x44:case 0x48:return a.jdr[(o-0x3C)>>2];
    case 0x4C:{if(!T.peeking){a.sr&=~2;T.level()}if(k==0&&(a.cr1>>16)&15)return a.dr|(A[1].dr<<16);return a.dr}}return 0},
  wr(ad,n,v){const k=kOf(ad);if(!on(k)){diag('adcclk'+k,name(k)+' was written while its clock is off: set RCC->APB2ENR bit '+c.bit[k]+' ('+name(k)+'EN) first.');return}
   const a=A[k],o=ad-c.base[k];v>>>=0;
   if(o==0){a.sr&=v|~0x1F;T.level();return}
   if(o==4){a.cr1=v&(k==0?0xCFFFFF:0xC0FFFF);if(k==0&&(a.cr1>>16)&15)diag('dual','ADC1 DUALMOD = '+((a.cr1>>16)&15)+': the dual ADC modes are not simulated yet; the ADCs run independently.');T.level();return}
   if(o==8){const old=a.cr2,CMP=0x9EF902;
    if(!(v&1)){a.pon=0;a.stab=0;a.gen++;a.busy=null;a.cal=0;a.cr2=v&0xFEF902;return}   // SWSTART / JSWSTART written while off stay set: nothing to start
    const wake=!(old&1);
    a.cr2=(v&0x9EF903)|(old&0x600000);
    if(wake){a.pon=1;a.stab=0;a.ponT=T.cy;a.ponCy=T.cy+Math.max(1,Math.round(1e-6*T.sysclk()));T.sched(a.ponCy,()=>{if(a.pon)a.stab=1});return}   // RM0008 11.3.1: the first ADON only wakes the ADC
    if(v&4){if(!a.cal)calib(k)}
    if(v&8){/* RSTCAL: the calibration registers are cleared in a few cycles */a.calOk=0}
    if(!(v&0xC)&&!(v&0x600000&~old)&&((v^old)&CMP)===0)startRegular(k,'adon');   // ADON written 1 again, nothing else changed: a regular conversion
    if(v&(1<<22)&&!(old&(1<<22))){a.cr2|=1<<22;if((a.cr2&(1<<20))&&((a.cr2>>17)&7)==7)startRegular(k,'sw');else diag('swstart'+k,name(k)+': SWSTART was set, but it only starts a conversion when EXTTRIG = 1 and EXTSEL = 111 (RM0008 11.12.3): nothing is converted and SWSTART stays set. Set CR2 bits 20 and 19:17 too, or start with a second write of ADON = 1.')}
    if(v&(1<<21)&&!(old&(1<<21))){a.cr2|=1<<21;if((a.cr2&(1<<15))&&((a.cr2>>12)&7)==7)startInjected(k);else diag('jswstart'+k,name(k)+': JSWSTART only starts the injected group with JEXTTRIG = 1 and JEXTSEL = 111 (RM0008 11.12.3).')}
    return}
   if(o==0xC){a.smpr1=v&0xFFFFFF;return}if(o==0x10){a.smpr2=v&0x3FFFFFFF;return}
   if(o>=0x14&&o<=0x20){a.jofr[(o-0x14)>>2]=v&0xFFF;return}if(o==0x24){a.htr=v&0xFFF;return}if(o==0x28){a.ltr=v&0xFFF;return}
   if(o>=0x2C&&o<=0x34){a.sqr[(o-0x2C)>>2]=v&(o==0x2C?0xFFFFFF:0x3FFFFFFF);a.rseq=0;if(a.busy&&!a.busy.inj){a.gen++;a.busy=null;startRegular(k)}return}
   if(o==0x38){a.jsqr=v&0x3FFFFF;a.jseq=0;return}},
  reset(){A.forEach((a,k)=>Object.assign(a,fresh(k)))},
  unitReset(k){Object.assign(A[k],fresh(k))},
  level(){for(let k=0;k<NA;k++){const a=A[k];if(((a.sr&2)&&(a.cr1&0x20))||((a.sr&4)&&(a.cr1&0x80))||((a.sr&1)&&(a.cr1&0x40))){T.irq(c.irq);return}}}}}
