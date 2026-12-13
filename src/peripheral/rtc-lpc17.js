/* LPC17xx real-time clock (UM10360 chapter 27), clocked by the 32.768 kHz RTC oscillator. Byte / halfword registers as in NXP's CMSIS header:
   ILR 0x00, CCR 0x08, CIIR 0x0C, AMR 0x10, CTIME0-2 0x14-0x1C (read only), SEC MIN HOUR DOM DOW DOY MONTH YEAR 0x20-0x3C, CALIBRATION 0x40, GPREG0-4 0x44-0x54,
   RTC_AUXEN 0x58, RTC_AUX 0x5C, alarm registers ALSEC..ALYEAR 0x60-0x7C.
   - CCR bit 0 CLKEN runs the time counters, bit 1 CTCRST holds the 32768 divider in reset (the next second comes a full second after it is released),
     bits 3:2 are test bits that must stay 0, bit 4 CCALEN = 1 turns calibration OFF.
   - Every second SEC counts and carries into MIN, HOUR, then DOM + DOW + DOY, MONTH, YEAR (leap year = YEAR divisible by 4). A counter whose increment is
     selected in CIIR sets ILR bit 0 (RTCCIF); when every alarm register not masked in AMR equals its time counter, ILR bit 1 (RTCALF) is set (on the change to
     a match). ILR bits are cleared by writing 1. The RTC interrupt is a level: ILR bits, or RTC_AUX.RTC_OSCF with RTC_AUXEN bit 4.
   - The RTC is in the battery domain: it keeps counting and keeps every register (GPREG included) through a chip reset; only power-on (a new simulation)
     changes it. Power-on (UM10360 tables 508-521): ILR, CIIR, AMR, CTCRST and RTC_AUXEN are 0 and RTC_AUX.RTC_OSCF = 1 ("set ... when RTC power is
     first turned on"); CLKEN, CCALEN and CALIBRATION are "NC", and the time counters, alarm registers and GPREG have no reset value ("must be correctly
     initialized in order to be meaningful"). So here they power on with arbitrary values (seeded like RAM: the same on every run; in range, so the
     calendar still counts sensibly), and a program that forgets to set one of them sees a wrong time, a missed alarm or a drifting clock, as on a board.
     T.ramZero (reference tests) powers on with all of them 0 instead.
   - PCONP bit 9 only gates register access; the counters run regardless.
   - Calibration (CCALEN = 0, CALVAL > 0): once every CALVAL + 1 seconds one extra second is added (CALDIR = 0, forward) or one is skipped (CALDIR = 1,
     backward). The + 1 comes from NXP's LPC17xx driver library (RTC_CalibConfig writes CALVAL = period - 1, and its Calibration example, tested on boards,
     adjusts every 5 s with CALVAL = 4). Not checked on our board yet (tests/hw-validation lines A*), like the exact moment of the first second after CTCRST.
   - The RTC does not check written values; the model reports values out of range, and treats a counter at or past its top as rolling over. */
function RtcLpc17(T,c){
 const NAMES=['SEC','MIN','HOUR','DOM','DOW','DOY','MONTH','YEAR'],MASK=[0x3F,0x3F,0x1F,0x1F,7,0x1FF,0xF,0xFFF],LO=[0,0,0,1,0,1,1,0],HI=[59,59,23,31,6,366,12,4095];
 const r={};
 const por=()=>{let s=((T.ramSeed||1)^0x52544321)>>>0||1;const rnd=n=>{s^=s<<13;s^=s>>>17;s^=s<<5;s>>>=0;return n?s%n:s},z=!!T.ramZero;
  const any=()=>NAMES.map((_,i)=>z?0:LO[i]+rnd((i==3?28:HI[i])-LO[i]+1));   // DOM up to 28 so that every month accepts it
  Object.assign(r,{ilr:0,ccr:z?0:rnd(4)==3?0x11:rnd(2)?0x10:rnd(2),ciir:0,amr:0,t:any(),al:any(),cal:z?0:rnd()&0x3FFFF,gp:[0,0,0,0,0].map(()=>z?0:rnd()),auxen:0,oscf:1,sub:0,calc:0,match:false,stopAt:0})};
 por();
 const leap=()=>(r.t[7]&3)==0;
 const mdays=()=>{const m=r.t[6];return m==2?(leap()?29:28):m==4||m==6||m==9||m==11?30:31};
 const irqOn=()=>(r.ilr&3)||((r.auxen&0x10)&&r.oscf);
 const alarm=()=>{const m=(r.amr&0xFF)!=0xFF&&r.t.every((v,i)=>((r.amr>>i)&1)||v==r.al[i]);
  if(m&&!r.match){r.ilr|=2;T.irq(c.irq)}r.match=m};
 const inc=()=>{const t=r.t;let s=1;   // s = CIIR bits of the counters that were incremented
  if(++t[0]>59){t[0]=0;s|=2;if(++t[1]>59){t[1]=0;s|=4;if(++t[2]>23){t[2]=0;s|=8|16|32;
   t[4]=(t[4]+1)%7;if(++t[5]>(leap()?366:365))t[5]=1;
   if(++t[3]>mdays()){t[3]=1;s|=64;if(++t[6]>12){t[6]=1;s|=128;t[7]=(t[7]+1)&0xFFF}}}}}
  if(s&r.ciir){r.ilr|=1;T.irq(c.irq)}};
 const second=()=>{let n=1;
  if(!(r.ccr&0x10)){const cv=r.cal&0x1FFFF;if(cv&&++r.calc>cv){r.calc=0;n=(r.cal>>17)&1?0:2}}   // once every CALVAL + 1 seconds: NXP's own driver writes CALVAL = period - 1
  while(n--)inc();alarm()};
 const check=(i,v,al)=>{if(v<LO[i]||v>HI[i])T.diag('rtcrange'+i+(al?'a':''),'RTC '+(al?'AL':'')+NAMES[i]+' = '+v+' is out of range ('+LO[i]+'-'+HI[i]+'): the RTC does not check, so counting and alarms will misbehave')};
 const reg=o=>o==0?r.ilr:o==8?r.ccr:o==0xC?r.ciir:o==0x10?r.amr
  :o==0x14?(r.t[0]|r.t[1]<<8|r.t[2]<<16|r.t[4]<<24)>>>0:o==0x18?(r.t[3]|r.t[6]<<8|r.t[7]<<16)>>>0:o==0x1C?r.t[5]
  :o>=0x20&&o<=0x3C?r.t[(o-0x20)>>2]:o==0x40?r.cal:o>=0x44&&o<=0x54?r.gp[(o-0x44)>>2]:o==0x58?r.auxen:o==0x5C?(r.oscf?0x10:0)
  :o>=0x60&&o<=0x7C?r.al[(o-0x60)>>2]:0;
 const on=()=>T.pconpOn(c.pbit,'RTC');
 T.rtcAlarm=()=>(r.ilr&2)!=0;   // the alarm flag: wakes the chip from Deep power-down (lpc1768.js)
 return{name:'rtc',regions:[[c.base,c.base+0x1000]],
  runsIn:()=>true,   // the RTC has its own 32.768 kHz oscillator and power domain: it runs in every reduced power mode
  rd(a,n){if(!on())return 0;const o=a&0xFFC,sh=(a&3)*8;
   if(o>=0x14&&o<=0x3C&&!(r.ccr&1)&&(T.cy-r.stopAt)>1.5*T.cclk())T.diag('rtcstopped','The RTC time is read but the RTC is not running: set CCR bit 0 (CLKEN) to start it (it is off after power-on)');
   const v=reg(o)>>>sh;return n==1?v&255:n==2?v&0xFFFF:v>>>0},
  wr(a,n,v){if(!on())return;const o=a&0xFFC,sh=(a&3)*8;
   if(n<4){const m=(n==1?0xFF:0xFFFF)<<sh;v=((reg(o)&~m)|((v<<sh)&m))>>>0}
   if(o==0)r.ilr&=~(v&3);
   else if(o==8){const was=r.ccr;r.ccr=v&0x13;if(v&0xC)T.diag('rtctest','RTC CCR bits 3:2 are test bits and must be 0');
    if(r.ccr&2)r.sub=0;if(!(r.ccr&1)&&(was&1))r.stopAt=T.cy;if(r.ccr&0x10)r.calc=0}
   else if(o==0xC)r.ciir=v&0xFF;else if(o==0x10){r.amr=v&0xFF;alarm()}
   else if(o>=0x20&&o<=0x3C){const i=(o-0x20)>>2;r.t[i]=v&MASK[i];check(i,r.t[i]);alarm()}
   else if(o==0x40)r.cal=v&0x3FFFF;else if(o>=0x44&&o<=0x54)r.gp[(o-0x44)>>2]=v>>>0;
   else if(o==0x58)r.auxen=v&0x10;else if(o==0x5C){if(v&0x10)r.oscf=0}
   else if(o>=0x60&&o<=0x7C){const i=(o-0x60)>>2;r.al[i]=v&MASK[i];check(i,r.al[i],1);alarm()}
   T.level()},
  tick(cyc){if((r.ccr&3)!==1)return;r.sub+=cyc*32768/T.cclk();while(r.sub>=32768){r.sub-=32768;second()}},
  reset(kind){if(kind=='por')por()},   // battery domain: a chip reset keeps everything
  level(){if(irqOn())T.irq(c.irq)}}}
