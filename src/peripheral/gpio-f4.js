/* GPIO and SYSCFG, STM32F4 layout (RM0383 chapters 8 and 7): MODER / OTYPER / OSPEEDR / PUPDR / IDR / ODR / BSRR / LCKR / AFRL / AFRH.
   cfg: {base, ports: [port numbers present, A = 0 ... H = 7], enabled: p => its AHB1ENR bit, af: {pin: {signal: AF}}, pins: {pin: package pin}}
   - Reset state: every pin an input, except the debug pins (port A: PA13 SWDIO pull-up, PA14 SWCLK pull-down, PA15 JTDI pull-up; port B: PB3 JTDO,
     PB4 NJTRST pull-up) which start in alternate-function mode with AF0. Unlike the STM32F1 nothing locks them: a program that sets their MODER
     takes them over (and a debugger loses the chip).
   - Without the port clock (RCC_AHB1ENR GPIOxEN) the registers read 0 and ignore writes (reported).
   - An alternate function reaches a pin only when the pin is in alternate-function mode (MODER 10) and its AFRL / AFRH field holds that function's
     number (data sheet table 9): T.pinsOf('usart2') gives, for each signal (tx, rx, ...), the pin set up that way, or null. Inputs too: a timer
     capture input, SPI MISO or USART RX see their pin only through the alternate-function selection (RM0383 8.3.2).
   - IDR: an input reads the pin (with its pull-up / pull-down, PUPDR); a push-pull output its own level; an open-drain output the pin
     while released; an alternate-function output the level its peripheral drives (T.afLevel); an analog pin reads 0.
   - The host sees each pin as the STM32F1 model describes it ({mode, cnf, odr}): an open-drain output released with its pull-up on shows as an
     input with pull-up (the pin is high), the same for the reader.
   - LCKR: the lock key sequence (LCKK 1, 0, 1, then a read) freezes MODER / OTYPER / OSPEEDR / PUPDR / AFR of the pins locked until the next reset.
   - SYSCFG (0x40013800, RCC_APB2ENR bit 14): MEMRMP, PMC, EXTICR1-4 (which port each EXTI line 0-15 listens to; written without the SYSCFG
     clock they stay 0 = port A, the classic F4 mistake, reported), CMPCR. T.afio.exticr is the same array (the EXTI model reads it). */
function GpioF4(T,c){
 const NP=8,PORTS=c.ports;T.hostPorts=NP;
 const RST={0:{moder:0xA8000000,ospeedr:0x0C000000,pupdr:0x64000000},1:{moder:0x280,ospeedr:0xC0,pupdr:0x100}};
 const port=p=>({moder:0,otyper:0,ospeedr:0,pupdr:0,odr:0,afr:[0,0],lck:0,lckk:0,seq:0,...(RST[p]||{})});
 T.gp=[...Array(NP).keys()].map(p=>PORTS.includes(p)?port(p):null);
 T.shadow=[...Array(NP).keys()].map(()=>new Int32Array(16).fill(-1));
 const L='ABCDEFGH',name=(p,i)=>'P'+L[p]+i;
 T.pinName=pp=>pp?name(pp[0],pp[1]):'(no pin: none has this alternate function selected)';
 const en=p=>!!T.gp[p]&&c.enabled(p);
 const md=(g,i)=>(g.moder>>>(2*i))&3,ot=(g,i)=>(g.otyper>>i)&1,pu=(g,i)=>(g.pupdr>>>(2*i))&3,afn=(g,i)=>(g.afr[i>>3]>>>((i&7)*4))&15;
 T.pinMode=(p,i)=>T.gp[p]?md(T.gp[p],i):0;
 T.pinAFn=(p,i)=>{const g=T.gp[p];return g&&md(g,i)==2?afn(g,i):null};   // the AF number while the pin is in alternate-function mode
 T.pinAF=(p,i)=>{const g=T.gp[p];return !!g&&md(g,i)==2};
 // the STM32F1 nibble that describes the pin the same way (the shared peripheral models use it): 0 analog, 4 floating input, 8 input with pull,
 // 1 / 5 output push-pull / open-drain, 9 / 0xD alternate function push-pull / open-drain
 T.pinCfg=(p,i)=>{const g=T.gp[p];if(!g)return 4;const m=md(g,i),o=ot(g,i);return m==3?0:m==0?(pu(g,i)?8:4):m==1?(o?5:1):(o?0xD:9)};
 // ---- alternate functions: signal -> candidate pins
 const SIG={};for(const pin in c.af)for(const s in c.af[pin]){const m=/^P([A-H])(\d+)$/.exec(pin);(SIG[s]=SIG[s]||[]).push([L.indexOf(m[1]),+m[2],c.af[pin][s]])}
 T.afPins=s=>SIG[s]||[];
 let ver=0;const cache={};
 // e.g. pinsOf('usart2') -> {tx:[0,2], rx:null, ...}; pinsOf('tim1') -> {ch1, ch2, ch3, ch4, ch1n, ch2n, ch3n, etr, bkin}
 const KEYS={usart:['tx','rx','ck','cts','rts'],spi:['sck','miso','mosi','nss'],i2c:['scl','sda','smba'],tim:['ch1','ch2','ch3','ch4','ch1n','ch2n','ch3n','etr','bkin']};
 const sigName=(inst,k)=>inst.toUpperCase()+'_'+(k=='bkin'?'BKIN':k.toUpperCase());
 T.pinsOf=inst=>{const h=cache[inst];if(h&&h.v===ver)return h.r;const kind=inst.replace(/\d+$/,''),r={};   // 'i2c1' -> 'i2c' (a /^[a-z]+/ match stopped at the 2 of i2c)
  for(const k of KEYS[kind]||[]){const sn=sigName(inst,k);let hit=null;for(const[p,i,a]of SIG[sn]||[]){if(en(p)&&T.pinAFn(p,i)===a){hit=[p,i];break}}r[k]=hit}
  cache[inst]={v:ver,r};return r};
 // the pins a signal could use, for the messages: "PA2 (AF7)" or "PA9 or PB6 (AF7)"
 T.afHint=s=>{const l=SIG[s]||[];if(!l.length)return s;return l.map(([p,i,a])=>name(p,i)+' (AF'+a+')').join(' or ')};
 const dbgPin=(p,i)=>null;T.dbgPin=dbgPin;
 // ---- the host: each pin as an STM32F1-style {mode, cnf, odr}
 const view=(g,i)=>{const m=md(g,i),o=ot(g,i),u=pu(g,i),d=(g.odr>>i)&1;
  if(m==3)return[0,0,0];if(m==0)return u==1?[0,2,1]:u==2?[0,2,0]:[0,1,0];
  if(m==1){if(!o)return[1,0,d];if(d&&u==1)return[0,2,1];return[1,1,d]}
  return[1,o?3:2,0]};
 T.gpioSync=function(p){if(!T.host.gpio||!T.gp[p])return;const g=T.gp[p],sh=T.shadow[p];
  for(let i=0;i<16;i++){const[mode,cnf,odr]=view(g,i),u=pu(g,i),key=mode|(cnf<<2)|(odr<<4)|32|(u<<6);if(sh[i]!==key){sh[i]=key;T.host.gpio(p,i,{mode,cnf,odr,pu:u})}}};   // pu: PUPDR (1 = pull-up), for an alternate-function pin too
 const ext=(p,i,u)=>T.host.readPin?T.host.readPin(p,i,u?2:1,u==1?1:0):(u==1?1:0);
 T.pinIn=function(p,i){const g=T.gp[p];if(!g)return 0;const m=md(g,i),u=pu(g,i),d=(g.odr>>i)&1;
  if(m==3)return 0;if(m==0)return ext(p,i,u);
  if(m==1){if(!ot(g,i))return d;return d?ext(p,i,u):0}
  const af=T.afLevel?T.afLevel(p,i):null;if(af==null)return ext(p,i,u);return ot(g,i)&&af?ext(p,i,u||1):af};
 // an output change reaches IDR a little later: a read right after a BSRR / ODR write still sees the old level, the next one the new
 // (NUCLEO-F411RE board, part 3 G3: of 4 back-to-back reads after BSRR, the first misses the change)
 const IDRLAG=c.idrLag||0;
 const idr=(p,g)=>{let v=0;for(let i=0;i<16;i++)v|=T.pinIn(p,i)<<i;return v};
 const lockMask=g=>g.lckk?g.lck:0;
 const keep2=m=>{let k=0;for(let i=0;i<16;i++)if((m>>i)&1)k|=3<<(2*i);return k>>>0},keep4=(m,hi)=>{let k=0;for(let i=0;i<8;i++)if((m>>(i+(hi?8:0)))&1)k|=15<<(4*i);return k>>>0};
 const lockedW=(g,cur,v,keep,what)=>{if(keep&&((cur^v)&keep)&&T.diag)T.diag('lck'+what,'GPIO: a write to '+what+' tried to change pins that LCKR has locked: they keep their configuration until the next reset.');return((cur&keep)|(v&~keep))>>>0};
 const off=(p,how)=>{if(T.diag)T.diag('gpioclk'+p,'GPIO'+L[p]+' was '+how+' while its clock is off: set RCC->AHB1ENR bit '+p+' (GPIO'+L[p]+'EN) first. Until then its registers read 0 and ignore writes.')};
 T.afio={exticr:[0,0,0,0]};   // (the EXTI model's name for SYSCFG_EXTICR1-4)
 const sc={memrmp:0,pmc:0,cmpcr:0};T.syscfg=sc;
 T.attach({name:'syscfg',regions:[[0x40013800,0x40013C00]],
  rd(a){if(!T.clkOn(2,14))return 0;const o=a-0x40013800;if(o==0)return sc.memrmp;if(o==4)return sc.pmc;if(o>=8&&o<=0x14)return T.afio.exticr[(o-8)>>2];if(o==0x20)return sc.cmpcr;return 0},
  wr(a,n,v){const o=a-0x40013800;
   if(!T.clkOn(2,14)){if(T.diag)T.diag('syscfgclk','SYSCFG was written while its clock is off: set RCC->APB2ENR bit 14 (SYSCFGEN) first. The write is ignored, so the EXTI lines keep listening to port A (EXTICR = 0).');return}
   if(o==0)sc.memrmp=v&3;else if(o==4)sc.pmc=v&0x10000;else if(o>=8&&o<=0x14){T.afio.exticr[(o-8)>>2]=v&0xFFFF;if(T.extiSel)T.extiSel()}
   else if(o==0x20){sc.cmpcr=v&1;if(v&1)sc.cmpcr|=0x100}},
  reset(){sc.memrmp=0;sc.pmc=0;sc.cmpcr=0;T.afio.exticr=[0,0,0,0]},post(){}});
 return{name:'gpio',regions:[[c.base,c.base+0x400*NP]],
  rd(a){const p=(a-c.base)>>10,o=(a-c.base)&0x3FF,g=T.gp[p];if(!g)return 0;if(!c.enabled(p)){if(!T.peeking)off(p,'read');return 0}
   const sh=(a&3)*8,w=o&~3;let v=0;
   switch(w){case 0:v=g.moder;break;case 4:v=g.otyper;break;case 8:v=g.ospeedr;break;case 0xC:v=g.pupdr;break;case 0x10:v=(g.odrCy!=null&&T.cy-g.odrCy<IDRLAG)?g.idrOld:idr(p,g);break;case 0x14:v=g.odr;break;
    case 0x1C:if(!T.peeking){if(g.seq==3){g.seq=0;g.lckk=1}}v=(g.lckk<<16)|g.lck;break;case 0x20:v=g.afr[0];break;case 0x24:v=g.afr[1];break}
   return(v>>>sh)>>>0},
  wr(a,n,v){const p=(a-c.base)>>10,o=(a-c.base)&0x3FF,g=T.gp[p];if(!g)return;if(!c.enabled(p)){off(p,'written');return}v>>>=0;const w=o&~3;
   if(w==0x18||w==0x14){g.idrOld=idr(p,g);g.odrCy=T.cy}   // what IDR shows for the next cycles (see IDRLAG)
   if(w==0x18){const sh=(a&3)*8;v=(v<<sh)>>>0;g.odr=((g.odr&~(v>>>16))|(v&0xFFFF))&0xFFFF;T.gpioSync(p);T.fire('gpio',p);return}   // BSRR (a halfword at 0x1A is BRy): BSy has priority
   if(n<4){const sh=(a&3)*8,m=(n==1?0xFF:0xFFFF)<<sh;const cur=this.rd(c.base+(p<<10)+w);v=((cur&~m)|((v<<sh)&m))>>>0}
   const lm=lockMask(g);let cfg=true;
   switch(w){
    case 0:g.moder=lockedW(g,g.moder,v,keep2(lm),'MODER');break;case 4:g.otyper=lockedW(g,g.otyper,v&0xFFFF,lm,'OTYPER');break;
    case 8:g.ospeedr=lockedW(g,g.ospeedr,v,keep2(lm),'OSPEEDR');break;case 0xC:g.pupdr=lockedW(g,g.pupdr,v,keep2(lm),'PUPDR');break;
    case 0x14:g.odr=v&0xFFFF;cfg=false;break;
    case 0x1C:{if(g.lckk)return;const k=(v>>16)&1,l=v&0xFFFF;
     if(g.seq==0&&k){g.seq=1;g.lck=l}else if(g.seq==1&&!k&&l==g.lck)g.seq=2;else if(g.seq==2&&k&&l==g.lck)g.seq=3;else{g.seq=k?1:0;g.lck=l}return}
    case 0x20:g.afr[0]=lockedW(g,g.afr[0],v,keep4(lm,0),'AFRL');break;case 0x24:g.afr[1]=lockedW(g,g.afr[1],v,keep4(lm,1),'AFRH');break;
    default:return}
   if(cfg)ver++;T.gpioSync(p);T.fire('gpio',p);if(cfg)T.fire('gpiocfg',p)},
  reset(){T.gp=T.gp.map((g,p)=>g?port(p):null);T.shadow.forEach(x=>x.fill(-1));ver++},
  post(){for(let p=0;p<NP;p++)if(T.gp[p])T.gpioSync(p)}}}
