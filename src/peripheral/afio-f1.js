/* AFIO, STM32F1 (RM0008 9.3-9.4): EVCR (Cortex EVENTOUT on a pin), MAPR (remaps, SWJ_CFG), EXTICR1-4 (EXTI line to port), MAPR2.
   cfg: {base, ports, clk:()=>bool (RCC_APB2ENR.AFIOEN)}
   - Like the chip, AFIO registers need the AFIO clock: without it they read 0 and writes are lost (the classic "EXTI on PB5 never fires"
     because EXTICR2 was written before RCC_APB2ENR.AFIOEN). The program is told once.
   - MAPR2 (TIM9-14, FSMC remaps) does not exist on the medium-density parts: reads 0. SWJ_CFG is write-only: RM0008 says a read gives
     an undefined value; here it reads back the last value written, because ST's own LL examples poll it (SPI_OneBoard: "while
     ((AFIO->MAPR & SWJ_CFG_JTAGDISABLE) != JTAGDISABLE)"). Writing 011, 101, 110 or 111 changes nothing (ST's LL remap calls write 111 so that a
     read-modify-write of MAPR cannot change the debug port).
   - T.dbgPin(p, i): {pull} while the debug port (JTAG / SWD) owns the pin, per SWJ_CFG: 000 all five, 001 all but PB4 (NJTRST), 010 SWD only
     (PA13, PA14), 100 none. Pulls at reset (RM0008 9.3.5): PA15 JTDI up, PA13 JTMS/SWDIO up, PA14 JTCK/SWCLK down, PB4 NJTRST up, PB3 JTDO none.
   - T.remap(name) -> the remap field of a peripheral; T.pinsOf(name) -> its pins as [port, pin] by function name. */
function AfioF1(T,c){
 const A={evcr:0,mapr:0,swj:0,swjw:0,exticr:[0,0,0,0]};T.afio=A;
 const on=()=>c.clk();
 const warned={};const off=how=>{if(!warned[how]&&T.diag){warned[how]=1;T.diag('afioclk'+how,'AFIO was '+how+' while its clock is off: set RCC->APB2ENR bit 0 (AFIOEN) first. Until then AFIO reads 0 and ignores writes (EXTI line selection and remaps stay at their reset value).')}};
 const DBG={'0.13':1,'0.14':0,'0.15':1,'1.3':-1,'1.4':1};
 // the quick test first: an IDR read asks for all 16 pins
 const DBGO={'0.13':{pull:1},'0.14':{pull:0},'0.15':{pull:1},'1.3':{pull:-1},'1.4':{pull:1}};   // made once: an IDR read asks 16 times
 T.dbgPin=(p,i)=>{if(!((p===0&&i>=13)||(p===1&&(i===3||i===4))))return null;const s=A.swj;if(s>=4)return null;
  if(s==2&&!(p==0&&(i==13||i==14)))return null;if(s==1&&p==1&&i==4)return null;return DBGO[p===0?(i===13?'0.13':i===14?'0.14':'0.15'):(i===3?'1.3':'1.4')]};
 const F={spi1:[0,1],i2c1:[1,1],usart1:[2,1],usart2:[3,1],usart3:[4,3],tim1:[6,3],tim2:[8,3],tim3:[10,3],tim4:[12,1],can:[13,3],pd01:[15,1],adc1inj:[17,1],adc1reg:[18,1],adc2inj:[19,1],adc2reg:[20,1]};
 T.remap=n=>{const f=F[n];return f?(A.mapr>>f[0])&f[1]:0};
 const P=s=>s?['ABCDE'.indexOf(s[1]),+s.slice(2)]:null;
 const TAB={
  spi1:r=>r?{nss:'PA15',sck:'PB3',miso:'PB4',mosi:'PB5'}:{nss:'PA4',sck:'PA5',miso:'PA6',mosi:'PA7'},
  spi2:()=>({nss:'PB12',sck:'PB13',miso:'PB14',mosi:'PB15'}),
  i2c1:r=>r?{scl:'PB8',sda:'PB9'}:{scl:'PB6',sda:'PB7'},i2c2:()=>({scl:'PB10',sda:'PB11'}),
  usart1:r=>r?{tx:'PB6',rx:'PB7',ck:'PA8',cts:'PA11',rts:'PA12'}:{tx:'PA9',rx:'PA10',ck:'PA8',cts:'PA11',rts:'PA12'},
  usart2:r=>r?{tx:'PD5',rx:'PD6',ck:'PD7',cts:'PD3',rts:'PD4'}:{tx:'PA2',rx:'PA3',ck:'PA4',cts:'PA0',rts:'PA1'},
  usart3:r=>[{tx:'PB10',rx:'PB11',ck:'PB12',cts:'PB13',rts:'PB14'},{tx:'PC10',rx:'PC11',ck:'PC12',cts:'PB13',rts:'PB14'},{tx:'PB10',rx:'PB11',ck:'PB12',cts:'PB13',rts:'PB14'},{tx:'PD8',rx:'PD9',ck:'PD10',cts:'PD11',rts:'PD12'}][r],
  tim1:r=>[{etr:'PA12',ch1:'PA8',ch2:'PA9',ch3:'PA10',ch4:'PA11',bkin:'PB12',ch1n:'PB13',ch2n:'PB14',ch3n:'PB15'},{etr:'PA12',ch1:'PA8',ch2:'PA9',ch3:'PA10',ch4:'PA11',bkin:'PA6',ch1n:'PA7',ch2n:'PB0',ch3n:'PB1'},
   {etr:'PA12',ch1:'PA8',ch2:'PA9',ch3:'PA10',ch4:'PA11',bkin:'PB12',ch1n:'PB13',ch2n:'PB14',ch3n:'PB15'},{etr:'PE7',ch1:'PE9',ch2:'PE11',ch3:'PE13',ch4:'PE14',bkin:'PE15',ch1n:'PE8',ch2n:'PE10',ch3n:'PE12'}][r],
  tim2:r=>[{etr:'PA0',ch1:'PA0',ch2:'PA1',ch3:'PA2',ch4:'PA3'},{etr:'PA15',ch1:'PA15',ch2:'PB3',ch3:'PA2',ch4:'PA3'},{etr:'PA0',ch1:'PA0',ch2:'PA1',ch3:'PB10',ch4:'PB11'},{etr:'PA15',ch1:'PA15',ch2:'PB3',ch3:'PB10',ch4:'PB11'}][r],
  tim3:r=>[{etr:'PD2',ch1:'PA6',ch2:'PA7',ch3:'PB0',ch4:'PB1'},{etr:'PD2',ch1:'PA6',ch2:'PA7',ch3:'PB0',ch4:'PB1'},{etr:'PD2',ch1:'PB4',ch2:'PB5',ch3:'PB0',ch4:'PB1'},{etr:'PD2',ch1:'PC6',ch2:'PC7',ch3:'PC8',ch4:'PC9'}][r],
  tim4:r=>r?{etr:'PE0',ch1:'PD12',ch2:'PD13',ch3:'PD14',ch4:'PD15'}:{etr:'PE0',ch1:'PB6',ch2:'PB7',ch3:'PB8',ch4:'PB9'},
  can:r=>r==2?{rx:'PB8',tx:'PB9'}:r==3?{rx:'PD0',tx:'PD1'}:{rx:'PA11',tx:'PA12'}};
 T.pinsOf=n=>{const t=TAB[n];if(!t)return {};const o=t(T.remap(n)),r={};for(const k in o)r[k]=P(o[k]);return r};
 T.pinName=pp=>pp?'P'+'ABCDE'[pp[0]]+pp[1]:'?';
 const sync=()=>{if(T.gpioSync)for(let p=0;p<c.ports;p++)T.gpioSync(p);T.fire('remap')};
 // Cortex EVENTOUT: with EVOE set, an SEV instruction gives a one-cycle pulse on the selected pin (alternate-function output)
 T.onSev=()=>{if(!(A.evcr&0x80)||!T.host.pwmEdge)return;const p=(A.evcr>>4)&7,i=A.evcr&15;if(p<c.ports&&T.pinAF&&T.pinAF(p,i)){T.host.pwmEdge(p,i,1);T.sched(T.cy+1,()=>T.host.pwmEdge(p,i,0))}};
 return{name:'afio',regions:[[c.base,c.base+0x400]],
  rd(a){const o=a-c.base;if(!on()){off('read');return 0}
   if(o==0)return A.evcr;if(o==4)return (A.mapr|(A.swjw<<24))>>>0;if(o>=8&&o<=0x14&&!(o&3))return A.exticr[(o-8)>>2];return 0},
  wr(a,n,v){const o=a-c.base;if(!on()){off('written');return}v>>>=0;
   if(o==0)A.evcr=v&0xFF;
   else if(o==4){A.mapr=v&0x001FFFFF;const s=(v>>24)&7;A.swjw=s;if(s==0||s==1||s==2||s==4)A.swj=s;sync()}
   else if(o>=8&&o<=0x14&&!(o&3)){A.exticr[(o-8)>>2]=v&0xFFFF;if(T.extiSel)T.extiSel()}},
  reset(){A.evcr=0;A.mapr=0;A.swj=0;A.swjw=0;A.exticr=[0,0,0,0];for(const k in warned)delete warned[k]}}}
