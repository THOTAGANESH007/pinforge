/* RTC of the STM32F411 (RM0383 chapter 17): a BCD calendar in the backup domain. Base 0x40002800, RTC_Alarm IRQ 41 (EXTI line 17),
   RTC_WKUP IRQ 3 (EXTI line 22); the clock is chosen in RCC_BDCR (RTCSEL: LSE 32.768 kHz, LSI 32 kHz, HSE / RTCPRE) and enabled by RTCEN.
   - Write protection: after a backup domain reset every RTC register is write-protected; 0xCA then 0x53 in WPR unlocks it (and PWR_CR.DBP
     must be 1 for any write to the backup domain). A locked write is ignored and reported.
   - Initialisation: ISR.INIT = 1 stops the calendar, INITF comes 2 RTCCLK periods later; TR, DR and PRER are written only while INITF = 1.
     INIT = 0 starts it again; RSF (shadow registers in step) comes 2 RTCCLK periods after that and after every second.
   - Calendar: ck_spre = RTCCLK / (PREDIV_A + 1) / (PREDIV_S + 1) (1 Hz with the reset values 127 and 255 from the LSE); 24 h or 12 h
     (CR.FMT, TR.PM); date with weekday, month lengths and leap years (2000-2099); SSR counts PREDIV_S down; ADD1H / SUB1H / BKP.
   - Alarms A and B (ALRMAR / ALRMBR with the MSK1-4 masks, WDSEL; ALRAE / ALRBE, ALRAWF / ALRBWF, ALRAF / ALRBF, ALRAIE / ALRBIE): the flag at
     the matching second, the interrupt through EXTI line 17. Wake-up timer (WUTR, WUCKSEL: RTCCLK / 16, 8, 4, 2 or ck_spre, WUTE, WUTWF,
     WUTF, WUTIE): every WUT + 1 periods, through EXTI line 22; both wake the chip from Stop and Standby.
   - The interrupts go through EXTI (line 17: alarms, 22: wake-up; the program sets IMR and RTSR for them, as HAL does).
   - Backup registers BKP0R-BKP19R keep their contents through resets and Standby. Stored only: tamper, time stamp, calibration, shift. */
function RtcF4(T,c){
 const R={},BK=new Uint32Array(20);T.rtcBkp=BK;
 const fresh=()=>Object.assign(R,{tr:0,dr:0x2101,cr:0,isr:0x07,prer:0x007F00FF,wutr:0xFFFF,calibr:0,alrm:[0,0],wp:0,wps:0,ssr:0,tafcr:0,alrmss:[0,0],calr:0,shiftr:0,
  secs:0,wdu:1,frac:0,last:T.cy,initGen:0,lk:0,shTR:0,shDR:0,rsfClr:null,wuGen:(R.wuGen||0)+1,secGen:(R.secGen||0)+1});
 fresh();
 const diag=(k,m,n)=>{if(T.diag)T.diag(k,m,n)};
 const bd=()=>T.rccBd||{};
 const clkHz=()=>{const b=bd();if(!b.rtcen)return 0;return b.rtcsel==1?(b.lserdy?32768:0):b.rtcsel==2?(T.lsiOn&&T.lsiOn()?32000:0):b.rtcsel==3?(T.rcc&&T.rcc.hserdy?8e6/Math.max(2,(T.rcc.cfgr>>16)&31):0):0};
 const pa=()=>((R.prer>>16)&0x7F)+1,ps=()=>(R.prer&0x7FFF)+1;
 const running=()=>clkHz()>0&&!(R.isr&0x80);
 // ---- the calendar as a second count from 2000-01-01 00:00:00
 const bcd=v=>((v>>4)&15)*10+(v&15),tob=v=>((Math.floor(v/10)%10)<<4)|(v%10);
 const dim=(y,m)=>[31,(y%4)?28:29,31,30,31,30,31,31,30,31,30,31][m-1];
 const toSecs=(tr,dr)=>{let h=bcd((tr>>16)&0x3F);if(R.cr&0x40){h=h%12+((tr>>22)&1?12:0)}const mi=bcd((tr>>8)&0x7F),s=bcd(tr&0x7F),y=bcd((dr>>16)&0xFF),mo=Math.max(1,bcd((dr>>8)&0x1F)),d=Math.max(1,bcd(dr&0x3F));
  let days=0;for(let yy=0;yy<y;yy++)days+=yy%4?365:366;for(let m=1;m<mo;m++)days+=dim(y,m);days+=d-1;return days*86400+h*3600+mi*60+s};
 const split=t=>{let days=Math.floor(t/86400),r=t-days*86400;let y=0;while(days>=(y%4?365:366)){days-=y%4?365:366;y++}let mo=1;while(days>=dim(y,mo)){days-=dim(y,mo);mo++}
  return{y,mo,d:days+1,h:Math.floor(r/3600),mi:Math.floor(r/60)%60,s:r%60}};
 const TR=()=>{const x=split(R.secs);let h=x.h,pm=0;if(R.cr&0x40){pm=h>=12?1:0;h=h%12;if(h==0)h=12}return(pm<<22)|(tob(h)<<16)|(tob(x.mi)<<8)|tob(x.s)};
 const DR=()=>{const x=split(R.secs);return(tob(x.y%100)<<16)|((R.wdu&7)<<13)|(tob(x.mo)<<8)|tob(x.d)};
 // ---- time goes on: whole seconds into the calendar, the alarms checked at each second, the wake-up timer counted
 const sync=()=>{const dc=T.cy-R.last;R.last=T.cy;if(dc<=0||!running())return;const f=clkHz();R.frac+=dc/T.sysclk()*f;const per=pa()*ps();
  while(R.frac>=per){R.frac-=per;const day0=Math.floor(R.secs/86400);R.secs++;if(R.secs>=100*36525*864){R.secs=0}if(Math.floor(R.secs/86400)!==day0)R.wdu=R.wdu%7+1;second()}
  R.ssr=ps()-1-Math.floor(R.frac/pa())};
 const almMatch=a=>{const v=R.alrm[a],x=split(R.secs);
  if(!(v&0x80)&&bcd(v&0x7F)!==x.s)return false;if(!(v&0x8000)&&bcd((v>>8)&0x7F)!==x.mi)return false;
  if(!(v&0x800000)){let h=bcd((v>>16)&0x3F);if(R.cr&0x40)h=h%12+((v>>22)&1?12:0);if(h!==x.h)return false}
  if(!(v&0x80000000)){if(v&0x40000000){if(((v>>24)&15)!==R.wdu)return false}else if(bcd((v>>24)&0x3F)!==x.d)return false}return true};
 const second=()=>{R.isr|=0x20;   // RSF
  for(let a=0;a<2;a++)if((R.cr&(0x100<<a))&&almMatch(a)){R.isr|=0x100<<a;if(R.cr&(0x1000<<a))T.extiLine&&(T.extiLine(17,1),T.extiLine(17,0));T.level()}};
 // the wake-up timer runs on its own schedule (it can be faster than once a second)
 const wuPeriod=()=>{const s=R.cr&7,f=clkHz();if(!f)return 0;const base=s<4?f/[16,8,4,2][s]:f/pa()/ps(),n=(R.wutr&0xFFFF)+1+(s==6||s==7?65536:0);return n/base};
 const wuPlan=()=>{const g=++R.wuGen;if(!(R.cr&0x400)||!running())return;const p=wuPeriod();if(!p)return;T.schedExt(T.cy+Math.max(1,Math.round(p*T.sysclk())),()=>{if(R.wuGen!==g)return;R.isr|=0x400;if(R.cr&0x4000&&T.extiLine){T.extiLine(22,1);T.extiLine(22,0)}T.level();wuPlan()})};
 // with an alarm enabled the calendar is brought up to date at every second (so the alarm comes on time without a register read)
 const secPlan=()=>{const g=++R.secGen;if(!(R.cr&0x300)||!running())return;const f=clkHz(),per=pa()*ps(),left=Math.max(1,per-R.frac);
  T.schedExt(T.cy+Math.max(1,Math.ceil(left/f*T.sysclk())),()=>{if(R.secGen!==g)return;sync();secPlan()})};
 T.rtcWake=()=>!!((R.isr&0x300)||(R.isr&0x400));
 const plan=()=>{wuPlan();secPlan()};
 T.hook('clockpre',sync);T.hook('clock',()=>{R.last=T.cy;plan()});T.hook('rtcclk',()=>{sync();R.last=T.cy;plan()});T.hook('lse',()=>{R.last=T.cy;plan()});
 T.hook('bdreset',()=>{fresh();BK.fill(0)});
 const locked=()=>R.wp!==2;
 const rtcCy=n=>{const f=clkHz()||32768;return Math.max(1,Math.round(n/f*T.sysclk()))};
 return{name:'rtc',regions:[[0x40002800,0x40002C00]],
  rd(a){const o=a-0x40002800;sync();
   const byp=R.cr&0x20;
   if(!byp&&!(R.isr&0x20)&&R.rsfClr!=null&&!(R.isr&0x80)&&T.cy-R.rsfClr>=rtcCy(2)){R.isr|=0x20;R.rsfClr=null}   // RSF: the shadow copy every 2 RTCCLK
   switch(o){case 0x00:{if(!byp&&R.lk>=2)return R.shTR;const v=TR();if(!byp&&!T.peeking){R.lk=1;R.shDR=DR()}return v}
    case 0x04:{if(!byp&&R.lk>=1){const v=R.shDR;if(!T.peeking)R.lk=0;return v}return DR()}
    case 0x08:return R.cr;
    case 0x0C:return(R.isr|((R.cr&0x100)?0:1)|((R.cr&0x200)?0:2)|((R.cr&0x400)?0:4)|(R.secs||R.dr!==0x2101?0x10:0))>>>0;
    case 0x10:return R.prer;case 0x14:return R.wutr;case 0x18:return R.calibr;case 0x1C:return R.alrm[0]>>>0;case 0x20:return R.alrm[1]>>>0;
    case 0x28:{if(!byp&&!T.peeking){R.lk=2;R.shTR=TR();R.shDR=DR()}return R.ssr}case 0x40:return R.tafcr;case 0x44:return R.alrmss[0];case 0x48:return R.alrmss[1];case 0x3C:return R.calr}
   if(o>=0x50&&o<0xA0)return BK[(o-0x50)>>2];return 0},
  wr(a,n,v){const o=a-0x40002800;v>>>=0;
   if(T.pwrc&&!(T.pwrc.cr&0x100)){diag('rtcdbp','RTC: a write while PWR_CR.DBP = 0: the backup domain is write-protected after reset, so it is ignored. Enable the PWR clock (RCC->APB1ENR bit 28) and set PWR->CR DBP (bit 8) first.');return}
   if(o>=0x50&&o<0xA0){BK[(o-0x50)>>2]=v;return}
   if(o==0x24){if(v==0xCA)R.wps=1;else if(v==0x53&&R.wps==1){R.wp=2;R.wps=0}else{R.wp=0;R.wps=0}return}
   if(locked()){diag('rtcwp','RTC: register 0x'+o.toString(16)+' was written while the RTC is write-protected: write 0xCA then 0x53 to RTC->WPR first (RM0383 17.3.5). The write is ignored.');return}
   sync();
   switch(o){
    case 0x00:case 0x04:if(!(R.isr&0x40)){diag('rtcinit','RTC: TR / DR were written outside initialisation mode (ISR.INITF = 0): set ISR.INIT and wait for INITF first. The write is ignored.');return}
     if(o==0)R.tr=v&0x7F7F7F;else R.dr=v&0xFFFF3F;R.secs=toSecs(o==0?R.tr:TR(),o==4?R.dr:DR());if(o==4)R.wdu=((v>>13)&7)||1;R.frac=0;return;
    case 0x08:{const old=R.cr;R.cr=v&0xFFFFFF;if(v&0x10000){R.secs+=3600;R.cr&=~0x10000}if(v&0x20000){R.secs=Math.max(0,R.secs-3600);R.cr&=~0x20000}
     for(let x=0;x<2;x++)if(!(v&(0x100<<x))&&(old&(0x100<<x))){/* ALRxWF comes back at once here */}
     if((old^v)&0x407){R.isr&=~0x400;wuPlan()}if((old^v)&0x300)secPlan();return}
    case 0x0C:{const was=R.isr&0x80;R.isr=(R.isr&~0x80)|(v&0x80);R.isr&=~(~v&0x3F20);   // RSF / ALRAF / ALRBF / WUTF / TSF... cleared by writing 0
     if(!(v&0x20))R.rsfClr=T.cy;
     if((v&0x80)&&!was){const g=++R.initGen;T.sched(T.cy+rtcCy(4.5),()=>{if(R.initGen===g&&(R.isr&0x80))R.isr|=0x40})}
     else if(!(v&0x80)&&was){R.isr&=~0x60;R.last=T.cy;R.frac=0;const g=++R.initGen;T.sched(T.cy+rtcCy(2),()=>{if(R.initGen===g)R.isr|=0x20});plan()}
     T.level();return}
    case 0x10:if(!(R.isr&0x40)){diag('rtcprer','RTC: PRER was written outside initialisation mode: ignored (RM0383 17.6.5).');return}R.prer=v&0x7F7FFF;return;
    case 0x14:if(R.cr&0x400){diag('rtcwut','RTC: WUTR was written while the wake-up timer runs (WUTE = 1): clear WUTE and wait for ISR.WUTWF first. Ignored.');return}R.wutr=v&0xFFFF;return;
    case 0x18:R.calibr=v&0xBF;return;
    case 0x1C:case 0x20:{const x=(o-0x1C)>>2;if(R.cr&(0x100<<x)){diag('rtcalrm','RTC: ALRM'+'AB'[x]+'R was written while alarm '+'AB'[x]+' is enabled: clear ALR'+'AB'[x]+'E first. Ignored.');return}R.alrm[x]=v;return}
    case 0x2C:R.shiftr=v;return;case 0x3C:R.calr=v&0xE1FF;return;case 0x40:R.tafcr=v&0xFFFFF;return;case 0x44:case 0x48:R.alrmss[(o-0x44)>>2]=v&0x0F007FFF;return}},
  reset(kind){if(kind=='por'){fresh();BK.fill(0)}else{sync();R.wp=0;R.wps=0;R.last=T.cy}},
  post(){plan()},
  level(){}}}   // the alarm and wake-up interrupts reach the NVIC only through EXTI lines 17 and 22 (IMR + RTSR), as on the chip
