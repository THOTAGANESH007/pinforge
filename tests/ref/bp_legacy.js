// Frozen copy of the Blue Pill (STM32F103) chip and its F1 peripherals as they were before 13 Dec 2026 (git 6190080), when they were rebuilt from RM0008
// (RCC, GPIO, AFIO, EXTI, TIM1-4, ADC1/2: see tests/t_bp.js). Used only by t_equiv: the new core runs with these old peripherals, so that the
// comparison with the frozen reference keeps proving that the CPU core did not change. Never edit.
/* GPIO, STM32F1 layout (CRL/CRH/IDR/ODR/BSRR/BRR). cfg: {base, ports, enabled:p=>bool} */
function GpioF1L(T,c){
 T.gp=[...Array(c.ports).keys()].map(()=>({crl:0x44444444,crh:0x44444444,odr:0}));
 T.shadow=[...Array(c.ports).keys()].map(()=>new Int32Array(16).fill(-1));
 const cfgOf=(g,i)=>(i<8?g.crl>>>(i*4):g.crh>>>((i-8)*4))&15;
 T.gpioSync=function(p){if(!T.host.gpio)return;const g=T.gp[p],en=c.enabled(p),sh=T.shadow[p];
  for(let i=0;i<16;i++){const cfg=cfgOf(g,i),odr=(g.odr>>i)&1,key=en?(cfg|(odr<<4)|32):0;
   if(sh[i]!==key){sh[i]=key;T.host.gpio(p,i,en?{mode:cfg&3,cnf:cfg>>2,odr}:{mode:0,cnf:1,odr:0})}}};
 T.pinIn=function(p,i){const g=T.gp[p],cfg=cfgOf(g,i);if(cfg&3)return(g.odr>>i)&1;return T.host.readPin?T.host.readPin(p,i,cfg>>2,(g.odr>>i)&1):0};
 return{name:'gpio',regions:[[c.base,c.base+0x400*c.ports]],
  rd(a){const p=(a-c.base)>>10,o=(a-c.base)&0x3FF,g=T.gp[p];if(!c.enabled(p))return 0;
   if(o==0)return g.crl>>>0;if(o==4)return g.crh>>>0;if(o==8){let v=0;for(let i=0;i<16;i++)v|=T.pinIn(p,i)<<i;return v}if(o==12)return g.odr;return 0},
  wr(a,n,v){const p=(a-c.base)>>10,o=(a-c.base)&0x3FF,g=T.gp[p];if(!c.enabled(p))return;
   if(o==0)g.crl=v;else if(o==4)g.crh=v;else if(o==12)g.odr=v&0xFFFF;else if(o==0x10)g.odr=((g.odr|(v&0xFFFF))&~(v>>>16))&0xFFFF;else if(o==0x14)g.odr&=~(v&0xFFFF);else return;T.gpioSync(p)},
  reset(){T.gp.forEach(g=>{g.crl=g.crh=0x44444444;g.odr=0});T.shadow.forEach(x=>x.fill(-1))},
  post(){for(let p=0;p<c.ports;p++)T.gpioSync(p)}}}

/* AFIO (EXTI line selection, remap) + EXTI. cfg: {afio, exti, irqOf:line=>irq number, ports} */
function ExtiF1L(T,c){
 T.afio={exticr:[0,0,0,0],mapr:0};T.exti={imr:0,emr:0,rtsr:0,ftsr:0,pr:0};T.lastIn=new Array(16).fill(-1);
 T.setPin=function(){
  for(let i=0;i<16;i++){const sel=(T.afio.exticr[i>>2]>>((i&3)*4))&15;if(sel>=c.ports)continue;const g=T.gp[sel],cfg=(i<8?g.crl>>>(i*4):g.crh>>>((i-8)*4))&15;
   if(cfg&3){T.lastIn[i]=-1;continue}const v=T.host.readPin?T.host.readPin(sel,i,cfg>>2,(g.odr>>i)&1):0;
   if(T.lastIn[i]>=0&&T.lastIn[i]!=v){const e=T.exti;if(((e.rtsr>>i)&1&&v)||((e.ftsr>>i)&1&&!v)){if((e.imr>>i)&1){e.pr|=1<<i;T.irq(c.irqOf(i))}}}T.lastIn[i]=v}};
 T.extiIrq=function(){const e=T.exti;for(let l=0;l<16;l++)if((e.pr>>l)&1)T.irq(c.irqOf(l))};
 return{name:'exti',regions:[[c.afio,c.afio+0x400],[c.exti,c.exti+0x400]],
  rd(a){if(a<c.exti){const o=a&0xFF;return o==4?T.afio.mapr:o>=8&&o<=0x14?T.afio.exticr[(o-8)>>2]:0}
   const o=a&0xFF,e=T.exti;return o==0?e.imr:o==4?e.emr:o==8?e.rtsr:o==0xC?e.ftsr:o==0x14?e.pr:0},
  wr(a,n,v){if(a<c.exti){const o=a&0xFF;if(o==4)T.afio.mapr=v;else if(o>=8&&o<=0x14)T.afio.exticr[(o-8)>>2]=v;return}
   const o=a&0xFF,e=T.exti;if(o==0){e.imr=v;T.level()}else if(o==4)e.emr=v;else if(o==8)e.rtsr=v;else if(o==0xC)e.ftsr=v;else if(o==0x10){e.pr|=v&e.imr;T.level()}else if(o==0x14)e.pr&=~v},
  reset(){T.afio.exticr=[0,0,0,0];T.afio.mapr=0;T.exti={imr:0,emr:0,rtsr:0,ftsr:0,pr:0};T.lastIn.fill(-1)},
  level(){const e=T.exti,m=e.pr&e.imr;if(m)for(let l=0;l<16;l++)if((m>>l)&1)T.irq(c.irqOf(l))}}}

/* ADC1, STM32F1 (software-triggered single conversion). cfg: {base, irq} */
function AdcF1L(T,c){
 const fresh=()=>({sr:0,cr1:0,cr2:0,sqr3:0,dr:0,smpr1:0,smpr2:0,sqr1:0,sqr2:0});T.adc=fresh();
 return{name:'adc',regions:[[c.base,c.base+0x400]],
  rd(a){const o=a&0x3FF,d=T.adc;return o==0?d.sr:o==4?d.cr1:o==8?d.cr2:o==0x34?d.sqr3:o==0x4C?(d.sr&=~2,d.dr):o==0x10?d.smpr2:0},
  wr(a,n,v){const o=a&0x3FF,d=T.adc;
   if(o==4){d.cr1=v;T.level()}else if(o==8){d.cr2=v&~(1<<2)&~(1<<3);if((v&1)&&(v&(1<<22))){const ch=d.sqr3&31;d.dr=T.host.analog?T.host.analog(ch)&0xFFF:0;d.sr|=2;d.cr2&=~(1<<22);T.level()}}else if(o==0)d.sr=v;else if(o==0x34)d.sqr3=v;else if(o==0x10)d.smpr2=v},
  reset(){T.adc=fresh()},
  level(){if((T.adc.sr&2)&&(T.adc.cr1&0x20))T.irq(c.irq)}}}

/* General-purpose 16-bit timers (TIM2-4 style): update + compare interrupts, PWM modes 1/2. cfg: {base:[...], irq:[...], pins:[[[port,pin]x4] per timer]} */
function TimerGp16L(T,c){
 T.tim=c.base.map(()=>({cr1:0,psr:0,arr:0xFFFF,cnt:0,sr:0,dier:0,acc:0,ccr:[0,0,0,0],ccmr1:0,ccmr2:0,ccer:0,lv:[null,null,null,null]}));
 const TP=c.pins,tiOf=a=>c.base.indexOf(a&~0x3FF);
 T.pwmSync=function(ti){if(!T.host.pwm)return;const t=T.tim[ti];for(let k=0;k<4;k++){const m=k<2?t.ccmr1>>(k*8+4)&7:t.ccmr2>>((k-2)*8+4)&7,en=(t.ccer>>(k*4))&1;
  T.host.pwm(TP[ti][k][0],TP[ti][k][1],(en&&(m==6||m==7)&&(t.cr1&1))?Math.min(1,t.ccr[k]/(t.arr+1)):null)}};
 return{name:'timer',regions:[[Math.min(...c.base),Math.max(...c.base)+0x400]],
  rd(a){const ti=tiOf(a);if(ti<0)return 0;const o=a&0x3FF,t=T.tim[ti];return o==0?t.cr1:o==0xC?t.dier:o==0x10?t.sr:o==0x24?t.cnt:o==0x28?t.psr:o==0x2C?t.arr:o==0x34?t.ccr[0]:o==0x38?t.ccr[1]:o==0x3C?t.ccr[2]:o==0x40?t.ccr[3]:o==0x18?t.ccmr1:o==0x1C?t.ccmr2:o==0x20?t.ccer:0},
  wr(a,n,v){const ti=tiOf(a);if(ti<0)return;const o=a&0x3FF,t=T.tim[ti];if(o==0)t.cr1=v;else if(o==0xC){t.dier=v;T.level()}else if(o==0x10)t.sr&=v;else if(o==0x14){if(v&1){t.cnt=0;t.sr|=1}}else if(o==0x24)t.cnt=v&0xFFFF;else if(o==0x28)t.psr=v&0xFFFF;else if(o==0x2C)t.arr=v&0xFFFF;
   else if(o==0x34)t.ccr[0]=v&0xFFFF;else if(o==0x38)t.ccr[1]=v&0xFFFF;else if(o==0x3C)t.ccr[2]=v&0xFFFF;else if(o==0x40)t.ccr[3]=v&0xFFFF;else if(o==0x18)t.ccmr1=v;else if(o==0x1C)t.ccmr2=v;else if(o==0x20)t.ccer=v;
   T.pwmSync(ti)},
  reset(){T.tim.forEach(t=>{t.cr1=0;t.cnt=0;t.sr=0;t.dier=0;t.acc=0;t.ccr=[0,0,0,0];t.ccmr1=t.ccmr2=t.ccer=0;t.arr=0xFFFF;t.psr=0;t.lv=[null,null,null,null]})},
  tick(cy){for(let i=0;i<T.tim.length;i++){const t=T.tim[i];if(t.cr1&1){t.acc+=cy;const d=t.psr+1;while(t.acc>=d){t.acc-=d;if(t.cnt>=t.arr){t.cnt=0;t.sr|=1;if(t.dier&1)T.irq(c.irq[i])}else t.cnt++;for(let k=0;k<4;k++)if(t.cnt==t.ccr[k]){t.sr|=2<<k;if(t.dier&(2<<k))T.irq(c.irq[i])}
    if(t.ccer&0x1111&&T.host.pwmEdge)for(let k=0;k<4;k++){const m=k<2?(t.ccmr1>>(k*8+4))&7:(t.ccmr2>>((k-2)*8+4))&7;if(((t.ccer>>(k*4))&1)&&(m==6||m==7)){const hi=m==6?t.cnt<t.ccr[k]:t.cnt>=t.ccr[k];if(t.lv[k]!==hi){t.lv[k]=hi;T.host.pwmEdge(TP[i][k][0],TP[i][k][1],hi?1:0)}}else t.lv[k]=null}}}}},
  level(){for(let i=0;i<T.tim.length;i++){const t=T.tim[i];if(t.sr&t.dier&0x1F)T.irq(c.irq[i])}}}}

/* ---- I2C1 / I2C2 master (RM0008) with cycle-based timing and a physical-layer hook ----
   Slave devices:  T.host.i2c(k, op, x, hz)   op = addr | write | read | stop
   Physical layer: T.host.i2cPhy(k,{hz,bits,dir}) -> {f:'hang'|'arlo'|'garble'}   T.host.i2cRise(k) -> seconds   T.host.i2cLow(k) -> bool
   T.host.i2cStretch(k) -> extra CPU cycles a slave holds SCL low after a byte;  T.host.i2cEv(o) -> waveform / monitor / diagnostics */
function makeI2CL(T,k){
 const SB=1,ADDR=2,BTF=4,RXNE=64,TXE=128,ARLO=0x200,AF=0x400,I={k,ep:0};
 const div=()=>{const p=(T.rcc.cfgr>>8)&7;return p<4?1:[2,4,8,16][p-4]};
 I.pclk=()=>T.sysclk()/div();
 // why the peripheral cannot generate a clock at all ('' = fine)
 I.check=()=>{const f=I.cr2&63;if(f<2||f>50)return 'CR2.FREQ is '+f+' MHz: it must be set to the PCLK1 frequency in MHz (2 to 50)';
  const p=I.pclk(),fm=I.ccr&0x8000,du=I.ccr&0x4000,need=fm?(du?10e6:4e6):2e6;
  if(p<need)return 'PCLK1 is '+(p/1e6)+' MHz, but '+(fm?(du?'fast mode with DUTY=1':'fast mode'):'standard mode')+' needs at least '+need/1e6+' MHz';return ''};
 const base=()=>{const c=Math.max(1,I.ccr&0xFFF),f=(I.ccr&0x8000)?((I.ccr&0x4000)?25:3):2;return f*c*div()};
 const tbc=()=>base()+Math.round(((T.host.i2cRise?T.host.i2cRise(k):0)+25e-9)*T.sysclk());   // SCL period in CPU cycles, including rise + fall time
 const ev=o=>{o.k=k;if(T.host.i2cEv)T.host.i2cEv(o)};
 const diag=(key,msg)=>ev({ev:'diag',key,msg});
 const at=(dt,f)=>{const e=I.ep;T.sched(T.cy+Math.max(1,Math.round(dt)),()=>{if(e===I.ep)f()})};
 const host=(op,x)=>T.host.i2c?T.host.i2c(k,op,x,T.sysclk()/tbc()):(op=='read'?0xFF:false);
 const phy=(bits,dir)=>(T.host.i2cPhy?T.host.i2cPhy(k,{hz:T.sysclk()/tbc(),bits,dir}):null)||{};
 const stretch=f=>{const x=T.host.i2cStretch?T.host.i2cStretch(k):0;if(x>0)at(x,f);else f()};
 const firstOne=b=>{for(let i=7;i>=0;i--)if((b>>i)&1)return 7-i;return -1};
 I.hw=()=>{I.ep++;I.sr1=0;I.sr2=0;I.dr=0;I.sh=0;I.shFull=false;I.busy=false;I.mode='';I.addrRead=false;I.stopReq=false;I.startReq=false;I.rxIdx=0;I.cr1&=~0x300};
 I.init=()=>{I.cr1=I.cr2=I.oar1=I.oar2=I.ccr=0;I.trise=2;I.hw()};
 I.low=()=>!!(T.host.i2cLow&&T.host.i2cLow(k));
 I.after=()=>{I.tryStop();I.tryStart();T.level()};
 // a byte that cannot complete: SCL never rises (no pull-up) or arbitration is lost (SDA cannot be released high)
 I.fail=(p,bits,c0,tb,a)=>{I.busy=true;
  if(p.f=='hang'){ev({ev:'hang',c0,tb});diag('hang'+k,'SCL cannot rise: no pull-up resistor on SCL, so the peripheral waits forever (the firmware hangs, like real hardware)');return true}
  if(p.f=='arlo'){const bi=Math.max(0,p.bit!=null?p.bit:firstOne(bits));at((bi+1)*tb,()=>{I.busy=false;I.sr1|=ARLO;I.sr2&=~5;I.mode='arlo';ev({ev:'arlo',c0,tb,a:bits,bit:bi});
    diag('arlo'+k,'arbitration lost (ARLO): SDA cannot go high, so the bus has no working pull-up on SDA (or the rise time is far too slow). The peripheral dropped out of master mode');I.after()});return true}
  I.busy=false;return false};
 I.tryStart=()=>{if(!I.startReq||I.busy||!(I.cr1&1))return;
  const why=I.check();if(why){diag('chk'+k,'START ignored: '+why);return}
  if((I.sr2&2||I.low())&&!(I.sr2&1)){diag('busy'+k,'START waits: the bus is busy because SCL or SDA is held low (shorted to GND, or driven low by another pin)');return}
  I.startReq=false;const rep=!!(I.sr2&1),tb=tbc();I.busy=true;I.sr1&=~BTF;
  ev({ev:rep?'Sr':'S',c0:T.cy,tb});
  at(rep?tb*1.5:tb/2,()=>{I.busy=false;I.sr1|=SB;I.sr2|=3;I.cr1&=~0x100;I.mode='';I.rxIdx=0;T.level()})};
 I.tryStop=()=>{if(!I.stopReq||I.busy||!(I.cr1&1))return;if(!(I.sr2&1)){I.stopReq=false;I.cr1&=~0x200;return}
  if(I.mode=='tx'&&!(I.sr1&TXE))return;
  I.stopReq=false;const tb=tbc();I.busy=true;ev({ev:'P',c0:T.cy,tb});
  at(tb,()=>{I.busy=false;I.sr1&=~(BTF|SB);I.sr2&=~7;I.cr1&=~0x200;I.mode='';I.rxIdx=0;host('stop');I.after()})};
 I.sendAddr=a=>{const tb=tbc(),c0=T.cy,p=phy(a,'tx');if(I.fail(p,a,c0,tb,a))return;I.busy=true;
  at(9*tb,()=>{const ack=p.f!='garble'&&host('addr',a)!==false,rw=a&1;
   stretch(()=>{I.busy=false;ev({ev:'addr',c0,tb,a,ack});
    if(ack){I.sr1|=ADDR;I.mode=rw?'rx':'tx';I.sr2=(I.sr2&~4)|(rw?0:4);if(!rw)I.sr1|=TXE;I.rxIdx=0}else{I.sr1|=AF;I.mode='nak'}
    I.after()})})};
 I.pump=()=>{if(I.busy||I.mode!='tx'||(I.sr1&TXE)||(I.sr1&ADDR))return;const b=I.dr&255,tb=tbc(),c0=T.cy,p=phy(b,'tx');I.sr1|=TXE;
  if(I.fail(p,b,c0,tb,b)){T.level();return}I.busy=true;
  at(9*tb,()=>{const ack=p.f!='garble'&&host('write',b)!==false;
   stretch(()=>{I.busy=false;ev({ev:'wr',c0,tb,b,ack});
    if(!ack){I.sr1|=AF;I.mode='nak'}else if(!(I.sr1&TXE))I.pump();else I.sr1|=BTF;
    I.after()})});T.level()};
 I.startRx=()=>{if(I.busy||I.mode!='rx')return;const tb=tbc(),c0=T.cy,p=phy(0xFF,'rx');if(p.f=='hang'&&I.fail(p,0xFF,c0,tb,0xFF))return;I.busy=true;
  at(9*tb,()=>{const ackBit=((I.cr1&0x800)&&I.rxIdx==0)||(I.cr1&0x400)?1:0,b=p.f=='garble'?0xFF:host('read',ackBit)&255;
   stretch(()=>{I.busy=false;ev({ev:'rd',c0,tb,b,ack:ackBit});I.rxIdx++;
    if(!(I.sr1&RXNE)){I.dr=b;I.sr1|=RXNE}else{I.sh=b;I.shFull=true;I.sr1|=BTF}
    if(!ackBit)I.mode='rxdone';
    I.tryStop();if(I.mode=='rx'&&!I.shFull&&!I.stopReq)I.startRx();T.level()})})};
 I.clearAddr=()=>{I.sr1&=~ADDR;I.addrRead=false;if(I.mode=='tx')I.pump();else if(I.mode=='rx')I.startRx();T.level()};
 I.rd=o=>{switch(o){
  case 0:return I.cr1;case 4:return I.cr2;case 8:return I.oar1;case 0xC:return I.oar2;
  case 0x10:{const v=I.dr&255;if(I.mode=='rx'||I.mode=='rxdone'){if(I.shFull){I.dr=I.sh;I.shFull=false;I.sr1&=~BTF;I.startRx()}else I.sr1&=~RXNE}else I.sr1&=~RXNE;T.level();return v}
  case 0x14:if(I.sr1&ADDR)I.addrRead=true;return I.sr1;
  case 0x18:{const v=I.sr2|((!(I.sr2&1)&&I.low())?2:0);if(I.addrRead&&(I.sr1&ADDR))I.clearAddr();return v}
  case 0x1C:return I.ccr;case 0x20:return I.trise}return 0};
 I.wr=(o,v)=>{switch(o){
  case 0:{if(v&0x8000){I.cr1=0x8000;I.hw();T.level();return}
   const pe0=I.cr1&1;I.cr1=(v&~0x8000&~0x300)|(I.cr1&0x300);if(!(v&1)){if(pe0){I.hw();I.cr1&=~0x300}}
   if((v&1)){if(v&0x100){I.startReq=true;I.cr1|=0x100;I.tryStart()}if(v&0x200){I.stopReq=true;I.cr1|=0x200;I.tryStop()}}T.level();return}
  case 4:I.cr2=v&0x1FFF;T.level();return;
  case 8:I.oar1=v&0xFFFF;return;case 0xC:I.oar2=v&0xFF;return;
  case 0x10:if(!(I.cr1&1))return;I.dr=v&255;
   if(I.sr1&SB){I.sr1&=~SB;I.sendAddr(v&255)}else if(I.mode=='tx'){I.sr1&=~(TXE|BTF);I.pump()}T.level();return;
  case 0x14:{const m=0xDF00;I.sr1=(I.sr1&~m)|(I.sr1&v&m);T.level();return}
  case 0x1C:I.ccr=v&0xCFFF;return;case 0x20:I.trise=v&0x3F;return}};
 I.init();return I}

/* I2C master module (RM0008 / STM32F1 + F4 "v1" IP). cfg: {base:[...], size, evIrq:[..], erIrq:[..], enabled:k=>bool} */
function I2CModuleL(T,c){
 T.i2c=c.base.map((_,k)=>makeI2CL(T,k));
 T.i2cOn=c.enabled;
 const kOf=a=>{for(let k=0;k<c.base.length;k++)if(a>=c.base[k]&&a<c.base[k]+c.size)return k;return -1};
 return{name:'i2c',regions:c.base.map(b=>[b,b+c.size]),
  rd(a){const k=kOf(a);return T.i2cOn(k)?T.i2c[k].rd(a&0x3FF)>>>0:0},
  wr(a,n,v){const k=kOf(a);if(T.i2cOn(k))T.i2c[k].wr(a&0x3FF,v)},
  reset(){T.i2c.forEach(x=>x.init())},
  level(){for(let k=0;k<T.i2c.length;k++){const I=T.i2c[k];if((I.cr2&0x200)&&((I.sr1&0x1F)||((I.cr2&0x400)&&(I.sr1&0xC0))))T.irq(c.evIrq[k]);if((I.cr2&0x100)&&(I.sr1&0xF00))T.irq(c.erIrq[k])}}}}

/* STM32F103 (Blue Pill, medium density): Cortex-M3 core + memory map + RCC + the F1 peripheral set.
   Memory: 64 KB flash at 0x08000000 (aliased at 0), 20 KB SRAM at 0x20000000. */
function CM3L(host){
 const T=new CortexM(host,{flashBase:0x08000000,flashSize:0x10000,flashAlias:0,ramBase:0x20000000,ramSize:0x5000,cpuid:0x411FC231});
 T.gate=[0x4,0x8,0x10];                    // RCC_APB2ENR bits for GPIOA..C
 T.rcc={cr:0x83,cfgr:0,apb2:0,apb1:0,ahb:0x14};
 T.pclk1Div=()=>{const p=(T.rcc.cfgr>>8)&7;return p<4?1:[2,4,8,16][p-4]};
 T.sysclk=function(){const c=T.rcc.cfgr,sw=c&3;let f=8e6;if(sw==2){const mul=Math.min(16,((c>>18)&15)+2);f=((c>>16)&1)?(((c>>17)&1)?4e6:8e6)*mul:4e6*mul}const h=(c>>4)&15;return f/(h<8?1:[2,4,8,16,64,128,256,512][h-8])};
 T.pclk1=()=>T.sysclk()/T.pclk1Div();
 // the chip's notes on mistakes the real STM32 punishes (shown in the Serial Monitor); each once per run. note = true: a hint, shown only to lab checks
 const dg={};T.diag=(key,msg,note)=>{if(dg[key])return;dg[key]=1;if(T.host.diag)T.host.diag(msg,!!note)};
 // ---- RCC (clock tree, peripheral clock gates, APB1 reset)
 T.attach({name:'rcc',regions:[[0x40021000,0x40021400]],
  rd(a){const o=a-0x40021000;return o==0?T.rcc.cr|((T.rcc.cr&1)<<1)|(((T.rcc.cr>>16)&1)<<17)|(((T.rcc.cr>>24)&1)<<25):o==4?(T.rcc.cfgr&~0xC)|((T.rcc.cfgr&3)<<2):o==0x14?T.rcc.ahb:o==0x18?T.rcc.apb2:o==0x1C?T.rcc.apb1:o==0x24?0x0C000000:0},
  wr(a,n,v){const o=a-0x40021000,c=T.rcc;if(o==0)c.cr=v;else if(o==4)c.cfgr=v;else if(o==0x14)c.ahb=v;else if(o==0x10){for(let q=0;q<2;q++)if((v>>(21+q))&1)T.i2c[q].init()}else if(o==0x18){c.apb2=v;for(let p=0;p<3;p++)T.gpioSync(p)}else if(o==0x1C)c.apb1=v},
  reset(){T.rcc={cr:0x83,cfgr:0,apb2:0,apb1:0,ahb:0x14};for(const k in dg)delete dg[k]}});
 T.attach(GpioF1L(T,{base:0x40010800,ports:3,enabled:p=>(T.rcc.apb2&T.gate[p])!=0}));
 T.attach(ExtiF1L(T,{afio:0x40010000,exti:0x40010400,ports:3,irqOf:l=>l<5?6+l:l<10?23:40}));
 // USART1 on APB2 (RCC_APB2ENR bit 14, the model runs APB2 at SYSCLK), USART2 / USART3 on APB1 (RCC_APB1ENR bits 17 / 18). TX pins: USART1 PA9
 // (PB6 with AFIO_MAPR bit 2), USART2 PA2 (PD5 with remap: not on the Blue Pill), USART3 PB10 (PC10 / PD8 with remap): each must be an
 // alternate-function output (MODE not 00, CNF 1x) on a port whose clock is on.
 const usTx=k=>{const m=T.afio?T.afio.mapr:0;return k==0?((m>>2)&1?[1,6]:[0,9]):k==1?((m>>3)&1?[3,5]:[0,2]):[[1,10],[2,10],[1,10],[3,8]][(m>>4)&3]};
 T.attach(UsartV1Legacy(T,{base:[0x40013800,0x40004400,0x40004800],irq:[37,38,39],
  on:k=>k==0?((T.rcc.apb2>>14)&1)==1:((T.rcc.apb1>>(16+k))&1)==1,pclk:k=>k==0?T.sysclk():T.pclk1(),
  txName:k=>{const [p,i]=usTx(k);return 'P'+'ABCD'[p]+i},
  txOk:k=>{const [p,i]=usTx(k);if(p>2||!((T.rcc.apb2>>(2+p))&1))return false;const g=T.gp[p],cf=(i<8?g.crl>>>(i*4):g.crh>>>((i-8)*4))&15;return (cf&3)!==0&&(cf>>2)>=2}}));
 T.attach(AdcF1L(T,{base:0x40012400,irq:18}));
 T.attach(TimerGp16L(T,{base:[0x40000000,0x40000400,0x40000800],irq:[28,29,30],pins:[[[0,0],[0,1],[0,2],[0,3]],[[0,6],[0,7],[1,0],[1,1]],[[1,6],[1,7],[1,8],[1,9]]]}));
 T.attach(I2CModuleL(T,{base:[0x40005400,0x40005800],size:0x400,evIrq:[31,33],erIrq:[32,34],enabled:k=>(T.rcc.apb1&(1<<(21+k)))!=0}));
 return T}

