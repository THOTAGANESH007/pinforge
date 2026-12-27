/* DMA1 and DMA2 of the STM32F411 (RM0383 chapter 9): two controllers of 8 streams; each stream takes the request of one of 8 channels
   (SxCR.CHSEL, tables 27 and 28). Bases 0x40026000 / 0x40026400, clocks RCC_AHB1ENR bits 21 / 22; IRQs DMA1_Stream0-6 = 11-17,
   DMA1_Stream7 = 47, DMA2_Stream0-4 = 56-60, DMA2_Stream5-7 = 68-70.
   Registers: LISR / HISR (FEIF, DMEIF, TEIF, HTIF, TCIF of streams 0-3 / 4-7), LIFCR / HIFCR (write 1 to clear), SxCR (EN, the interrupt
   enables, DIR peripheral-to-memory / memory-to-peripheral / memory-to-memory, CIRC, PINC, MINC, PSIZE, MSIZE, PL, DBM, CT, CHSEL), SxNDTR,
   SxPAR, SxM0AR, SxM1AR, SxFCR (DMDIS: FIFO mode, FTH, FS). SxCR / NDTR / PAR / M0AR are written only while EN = 0 (else ignored, reported;
   with DBM the idle memory address may change). Clearing EN during a transfer stops the stream at the next item and sets TCIF.
   Requests: as on the F1 model, level requests (T.dmaLevel: a USART / SPI buffer) and event requests (T.fire('dmareq', name): a timer, the
   ADC). Direct mode moves PSIZE items; FIFO mode (DMDIS = 1, always for memory-to-memory) packs and unpacks between PSIZE and MSIZE through a
   4-word FIFO. NDTR counts PSIZE items. HTIF at half, TCIF at 0; CIRC reloads NDTR and the addresses; DBM swaps M0AR / M1AR (CT).
   Memory-to-memory runs on DMA2 only (DMA1 refuses it: reported). A transfer where nothing answers sets TEIF and stops the stream.
   Arbitration inside a controller: the highest PL, then the lowest stream number; one item every 3 AHB cycles (board-measured, see kick). */
function DmaF4(T,c){
 const MAP=[   // [controller][channel][stream]: the request name (RM0383 tables 27 and 28; I2S ext and SDIO requests are not modelled)
  [['SPI3_RX','I2C1_TX','SPI3_RX','SPI2_RX','SPI2_TX','SPI3_TX',null,'SPI3_TX'],
   ['I2C1_RX','I2C3_RX',null,null,null,'I2C1_RX','I2C1_TX','I2C1_TX'],
   ['TIM4_CH1',null,null,'TIM4_CH2',null,null,'TIM4_UP','TIM4_CH3'],
   [null,['TIM2_UP','TIM2_CH3'],'I2C3_RX',null,'I2C3_TX','TIM2_CH1',['TIM2_CH2','TIM2_CH4'],['TIM2_UP','TIM2_CH4']],
   [null,null,null,null,null,'USART2_RX','USART2_TX',null],
   [null,null,['TIM3_CH4','TIM3_UP'],null,['TIM3_CH1','TIM3_TRIG'],'TIM3_CH2',null,'TIM3_CH3'],
   [['TIM5_CH3','TIM5_UP'],['TIM5_CH4','TIM5_TRIG'],'TIM5_CH1',['TIM5_CH4','TIM5_TRIG'],'TIM5_CH2','I2C3_TX','TIM5_UP',null],
   [null,null,'I2C2_RX','I2C2_RX',null,null,null,'I2C2_TX']],
  [['ADC1',null,null,null,'ADC1',null,['TIM1_CH1','TIM1_CH2','TIM1_CH3'],null],
   [null,null,null,null,null,null,null,null],
   [null,null,'SPI1_TX','SPI5_RX','SPI5_TX',null,null,null],
   ['SPI1_RX',null,'SPI1_RX','SPI1_TX',null,'SPI1_TX',null,null],
   ['SPI4_RX','SPI4_TX','USART1_RX',null,'SPI4_RX','USART1_RX',null,'USART1_TX'],
   [null,'USART6_RX','USART6_RX','SPI4_RX','SPI4_TX','SPI5_TX','USART6_TX','USART6_TX'],
   ['TIM1_TRIG','TIM1_CH1','TIM1_CH2','TIM1_CH1',['TIM1_CH4','TIM1_TRIG','TIM1_COM'],'TIM1_UP','TIM1_CH3',null],
   [null,null,null,null,null,'SPI5_RX','SPI5_TX',null]]];
 const BASE=[0x40026000,0x40026400],IRQ=[[11,12,13,14,15,16,17,47],[56,57,58,59,60,68,69,70]];
 const fresh=()=>({cr:0,ndt:0,par:0,m0:0,m1:0,fcr:0x21,ndt0:0,pa:0,ma:0,flags:0,fifo:[],stop:0});
 const D=[0,1].map(()=>[...Array(8)].map(fresh));T.dmaF4=D;
 const lv={},ev={};T.dmaLevel=(n,f)=>{lv[n]=f};
 const on=k=>T.clkOn('ahb1',21+k);
 const diag=(k,m,n)=>{if(T.diag)T.diag(k,m,n)};
 const nm=(k,s)=>'DMA'+(k+1)+' stream '+s;
 const reqs=(k,s)=>{const r=MAP[k][(D[k][s].cr>>25)&7][s];return r==null?[]:Array.isArray(r)?r:[r]};
 // event requests wait for a stream that serves them (one per name until served)
 T.hook('dmareq',n=>{ev[n]=(ev[n]||0)+1;if(ev[n]>4)ev[n]=4;kick(0);kick(1)});
 const dirOf=d=>(d.cr>>6)&3;
 const want=(k,s)=>{const d=D[k][s];if(!(d.cr&1))return null;if(d.stop)return 'stop';if(dirOf(d)==2)return k==1?'m2m':null;for(const n of reqs(k,s)){if(ev[n])return n;if(lv[n]&&lv[n]())return n}return null};
 const valid=a=>(a<0x80000)||(a>=0x08000000&&a<0x08080000)||(a>=0x20000000&&a<0x20020000)||(a>=0x40000000&&a<0x40026800)||(a>=0x50000000&&a<0x50040000);
 const SZ=[1,2,4,4];
 const flagBit=(s,b)=>b<<([0,6,16,22][s&3]);
 const done=(k,s,src)=>{const d=D[k][s];d.flags|=0x20;if(d.cr&0x100){d.ndt=d.ndt0;d.pa=d.par;if(d.cr&0x40000)d.cr^=0x80000;d.ma=(d.cr&0x80000)?d.m1:d.m0}else{d.cr&=~1;if(src=='ADC1'&&T.adcDmaDone)T.adcDmaDone()}};
 const xfer=(k,s,src)=>{const d=D[k][s];
  if(src=='stop'){d.stop=0;d.cr&=~1;d.flags|=0x20;T.level();return}
  const dir=dirOf(d),ps=SZ[(d.cr>>11)&3],direct=!(d.fcr&4)&&dir!=2,ms=direct?ps:SZ[(d.cr>>13)&3];
  const fromP=dir!=1,ra=(fromP?d.pa:d.ma)>>>0,wa=(fromP?d.ma:d.pa)>>>0,rs=fromP?ps:ms,ws=fromP?ms:ps;
  const err=a=>{d.flags|=8;d.cr&=~1;diag('dmate'+k+s,nm(k,s)+': a transfer to / from 0x'+a.toString(16)+', where nothing answers: TEIF, and the stream was turned off.');T.level()};
  if(!valid(ra)){err(ra);return}if(!valid(wa)){err(wa);return}
  let x=0;if(T.ifl&&T.ifl.has(ra)){const c=T.ifl.dma(ra);if(c>1)x=Math.round((c-1)*(c-1)/5.15)}   // a new flash line
  if(ps==ms){T.wr(wa,ws,T.rd(ra,rs)>>>0);stepP(d,fromP,ps,ms,1,1)}
  else if(fromP){const v=T.rd(ra,ps)>>>0;for(let i=0;i<ps;i++)d.fifo.push((v>>>(8*i))&255);stepP(d,1,ps,ms,1,0);
   while(d.fifo.length>=ms){let w=0;for(let i=0;i<ms;i++)w|=d.fifo.shift()<<(8*i);if(!valid(d.ma>>>0)){err(d.ma>>>0);return}T.wr(d.ma>>>0,ms,w>>>0);if(d.cr&0x400)d.ma+=ms}}
  else{while(d.fifo.length<ps){if(!valid(d.ma>>>0)){err(d.ma>>>0);return}const v=T.rd(d.ma>>>0,ms)>>>0;for(let i=0;i<ms;i++)d.fifo.push((v>>>(8*i))&255);if(d.cr&0x400)d.ma+=ms}
   let w=0;for(let i=0;i<ps;i++)w|=d.fifo.shift()<<(8*i);T.wr(d.pa>>>0,ps,w>>>0);stepP(d,0,ps,ms,0,0)}
  if(src&&src!='m2m'&&ev[src])ev[src]--;
  d.ndt--;if(d.ndt0>1&&d.ndt===Math.floor(d.ndt0/2))d.flags|=0x10;if(d.ndt==0)done(k,s,src);T.level();return x};
 // address steps: the peripheral address by PSIZE (PINC; PINCOS: 4), the memory address by MSIZE (MINC)
 const stepP=(d,fromP,ps,ms,mem,both)=>{if(d.cr&0x200)d.pa+=(d.cr&0x8000)?4:ps;if(both&&(d.cr&0x400))d.ma+=ms};
 const busy=[false,false];
 const round=(k,at)=>{busy[k]=false;if(!on(k))return;let best=-1,bp=-1,src=null;for(let s=0;s<8;s++){const w=want(k,s);if(!w)continue;const p=(D[k][s].cr>>16)&3;if(p>bp){bp=p;best=s;src=w}}
  if(best<0)return;busy[k]=true;const x=xfer(k,best,src)|0;const nx=(at||T.cy)+3+x;T.sched(nx,()=>round(k,nx))};   // on the 3-cycle grid even when the CPU reaches an instruction boundary late
 // timing (NUCLEO-F411RE board, part 2 D1-D7, R4-R6): one item every 3 AHB cycles, whatever the size or the FIFO bursts, plus about 14 cycles
 // from enabling the stream to the first item; reading flash costs more for each new 16-byte line with wait states (fitted: W x W / 5.15 cycles,
 // W = LATENCY + 1: 3 at 3 WS, 12 at 7 WS). The next round is timed from the last one, not from the instruction that happened to run it.
 const kick=k=>{if(!busy[k]){busy[k]=true;const nx=T.cy+(on(k)&&D[k].some(d=>(d.cr&1)&&dirOf(d)==2)?14:1);T.sched(nx,()=>round(k,nx))}};
 T.dmaKick=()=>{kick(0);kick(1)};
 const rdF=k=>{let lo=0,hi=0;for(let s=0;s<8;s++){const f=D[k][s].flags&0x3D;if(s<4)lo|=flagBit(s,f);else hi|=flagBit(s,f)}return[lo>>>0,hi>>>0]};
 return{name:'dma',regions:BASE.map(b=>[b,b+0x400]),
  rd(a){const k=a>=BASE[1]?1:0,o=a-BASE[k];if(!on(k))return 0;if(o<8)return rdF(k)[o>>2];if(o<0x10)return 0;
   const s=Math.floor((o-0x10)/0x18),r=(o-0x10)%0x18;if(s>7)return 0;const d=D[k][s];
   switch(r){case 0:return d.cr>>>0;case 4:return d.ndt;case 8:return d.par>>>0;case 12:return d.m0>>>0;case 16:return d.m1>>>0;case 20:return(d.fcr&0x87)|(Math.min(4,Math.ceil(d.fifo.length/4))<<3)|(d.fifo.length?0:0x20)}return 0},
  wr(a,n,v){const k=a>=BASE[1]?1:0,o=a-BASE[k];v>>>=0;if(!on(k)){diag('dmaclk'+k,'DMA'+(k+1)+' was written while its clock is off: set RCC->AHB1ENR bit '+(21+k)+' (DMA'+(k+1)+'EN) first.');return}
   if(o==8||o==0xC){for(let s=(o==8?0:4);s<(o==8?4:8);s++){const m=(v>>>[0,6,16,22][s&3])&0x3D;D[k][s].flags&=~m}T.level();return}
   if(o<0x10)return;const s=Math.floor((o-0x10)/0x18),r=(o-0x10)%0x18;if(s>7)return;const d=D[k][s];
   if(r==0){const was=d.cr&1;
    if(was){if(!(v&1)){d.stop=1;kick(k)}else d.cr=(d.cr&~0x1E)|(v&0x1E);T.level();return}   // only EN and the interrupt enables change while it runs
    d.cr=v&0x0FEFFFFF;
    if(v&1){if(d.flags&0x3D)diag('dmaflg'+k+s,nm(k,s)+' was enabled with its flags in DMA_LISR / HISR still set: RM0383 9.3.17 says to clear them first (LIFCR / HIFCR).',true);
     if(dirOf(d)==3){d.cr&=~1;diag('dmadir'+k+s,nm(k,s)+': DIR = 11 is reserved.');return}
     if(dirOf(d)==2&&k==0){d.cr&=~1;diag('dmam2m',nm(k,s)+': memory-to-memory transfers work only on DMA2 (RM0383 9.3.1: the DMA1 peripheral port is not connected to the memory): the stream does nothing.');return}
     if(!d.ndt)diag('dmandt'+k+s,nm(k,s)+' was enabled with NDTR = 0: it does nothing.');
     d.ndt0=d.ndt;d.pa=d.par;d.ma=(d.cr&0x80000)&&(d.cr&0x40000)?d.m1:d.m0;d.fifo=[];d.stop=0;
     if(!reqs(k,s).length&&dirOf(d)!=2)diag('dmanoreq'+k+s,nm(k,s)+' channel '+((d.cr>>25)&7)+' has no request on the STM32F411 (RM0383 tables 27 / 28): the stream never moves anything. Check CHSEL and the stream for your peripheral.');
     kick(k)}
    T.level();return}
   if(d.cr&1){if(r==12&&(d.cr&0x40000)&&(d.cr&0x80000)){d.m0=v;return}if(r==16&&(d.cr&0x40000)&&!(d.cr&0x80000)){d.m1=v;return}
    diag('dmaen'+k+s,nm(k,s)+': a configuration register was written while the stream is on (EN = 1): the write is ignored (RM0383 9.3.17). Clear EN and wait for it to read 0 first.');return}
   if(r==4)d.ndt=v&0xFFFF;else if(r==8)d.par=v;else if(r==12)d.m0=v;else if(r==16)d.m1=v;else if(r==20)d.fcr=(d.fcr&0x38)|(v&0x87)},
  reset(){D.forEach(l=>l.forEach((d,i)=>Object.assign(d,fresh())));for(const x in ev)delete ev[x];busy[0]=busy[1]=false},
  level(){for(let k=0;k<2;k++)for(let s=0;s<8;s++){const d=D[k][s],f=d.flags;if(((d.cr&0x10)&&(f&0x20))||((d.cr&8)&&(f&0x10))||((d.cr&4)&&(f&8))||((d.cr&2)&&(f&4))||((d.fcr&0x80)&&(f&1)))T.irq(IRQ[k][s])}}}}
