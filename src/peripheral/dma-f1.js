/* DMA1 of the STM32F1 (RM0008 chapter 13): 7 channels, base 0x40020000, clock RCC_AHBENR.DMA1EN; IRQs DMA1_Channel1..7 = 11..17.
   Registers: ISR (GIF, TCIF, HTIF, TEIF per channel), IFCR (write 1 to clear), CCRx (EN, TCIE, HTIE, TEIE, DIR, CIRC, PINC, MINC, PSIZE,
   MSIZE, PL, MEM2MEM), CNDTRx, CPARx, CMARx. CNDTR / CPAR / CMAR can only be written while the channel is off (EN = 0).
   Requests (Table 78): each channel ORs the requests of its peripherals; a peripheral only requests when its own DMA bit is set
   (USART CR3.DMAT / DMAR, SPI CR2.TXDMAEN / RXDMAEN, I2C CR2.DMAEN, ADC1 CR2.DMA, TIM DIER.UDE / CCxDE / TDE). Level requests (a TX buffer
   empty, an RX buffer full: T.dmaLevel(name, f)) stay while the peripheral needs data; event requests (a timer update, a capture, an ADC
   conversion: T.fire('dmareq', name)) ask for one transfer each. MEM2MEM channels run without a request as soon as EN = 1.
   Arbitration: the highest PL first, then the lowest channel number; one transfer at a time, each costing 5 AHB cycles (an estimate;
   board line BP-D*). Data sizes (Table 79): a narrower source is zero-extended, a wider one is truncated; addresses step by their own size
   with PINC / MINC. CNDTR counts down; HTIF at half, TCIF at 0; CIRC reloads CNDTR and the addresses. A transfer to an address nothing
   answers (reserved space) sets TEIF and turns the channel off, as on the chip. */
function DmaF1(T,c){
 const CH=7,MAP=[['ADC1','TIM2_CH3','TIM4_CH1'],['SPI1_RX','USART3_TX','TIM1_CH1','TIM2_UP','TIM3_CH3'],['SPI1_TX','USART3_RX','TIM1_CH2','TIM3_CH4','TIM3_UP'],
  ['SPI2_RX','USART1_TX','I2C2_TX','TIM1_CH4','TIM1_TRIG','TIM1_COM','TIM4_CH2'],['SPI2_TX','USART1_RX','I2C2_RX','TIM1_UP','TIM2_CH1','TIM4_CH3'],
  ['USART2_RX','I2C1_TX','TIM1_CH3','TIM3_CH1','TIM3_TRIG'],['USART2_TX','I2C1_RX','TIM2_CH2','TIM2_CH4','TIM4_UP']];
 const chOf={};MAP.forEach((l,i)=>l.forEach(n=>chOf[n]=i));
 const fresh=()=>({ccr:0,ndt:0,par:0,mar:0,ndt0:0,pa:0,ma:0,flags:0});
 const D=[...Array(CH)].map(fresh);T.dma1=D;
 const lv={},ev={};T.dmaLevel=(n,f)=>{lv[n]=f};
 const on=()=>T.clkOn('ahb',0);
 const diag=(k,m,n)=>{if(T.diag)T.diag(k,m,n)};
 // a request is a line held until the DMA answers it: while its channel is off (or has nothing left to move) at most one waits; a timer burst (DCR)
 // asks several times in a row for a channel that is serving
 T.hook('dmareq',n=>{const ch=chOf[n];if(ch==null)return;const d=D[ch];ev[n]=(d.ccr&1)&&d.ndt?(ev[n]||0)+1:1;kick()});
 const want=i=>{const d=D[i];if(!(d.ccr&1)||!d.ndt)return null;if(d.ccr&0x4000)return 'm2m';for(const n of MAP[i]){if(ev[n])return n;if(lv[n]&&lv[n]())return n}return null};
 const valid=a=>(a>=0x08000000&&a<0x08010000)||(a>=0x20000000&&a<0x20005000)||(a>=0x40000000&&a<0x40024000)||(a<0x10000);
 const SZ=[1,2,4,4];
 const xfer=(i,src)=>{const d=D[i],ps=SZ[(d.ccr>>8)&3],ms=SZ[(d.ccr>>10)&3],dir=(d.ccr>>4)&1,m2m=src=='m2m';
  const fromP=!dir,ra=fromP?d.pa:d.ma,wa=fromP?d.ma:d.pa,rs=fromP?ps:ms,ws=fromP?ms:ps;
  if(!valid(ra>>>0)||!valid(wa>>>0)){d.flags|=9;d.ccr&=~1;diag('dmate'+i,'DMA1 channel '+(i+1)+': a transfer to / from 0x'+((valid(ra>>>0)?wa:ra)>>>0).toString(16)+', where nothing answers: TEIF, and the channel was turned off.');T.level();return}
  let v=T.rd(ra>>>0,rs)>>>0;if(ws<rs)v&=ws==1?0xFF:0xFFFF;T.wr(wa>>>0,ws,v);
  if(src&&src!='m2m'&&ev[src]){ev[src]--}
  if(d.ccr&0x40)d.pa+=ps;if(d.ccr&0x80)d.ma+=ms;d.ndt--;
  if(d.ndt0>1&&d.ndt===Math.floor(d.ndt0/2))d.flags|=5;if(d.ndt==0){d.flags|=3;if(d.ccr&0x20){d.ndt=d.ndt0;d.pa=d.par;d.ma=d.mar}}
  T.level()};
 let busy=false;
 const round=()=>{busy=false;if(!on())return;let best=-1,bp=-1,src=null;for(let i=0;i<CH;i++){const s=want(i);if(!s)continue;const p=(D[i].ccr>>12)&3;if(p>bp){bp=p;best=i;src=s}}
  if(best<0)return;busy=true;xfer(best,src);T.sched(T.cy+5,round)};   // busy first: a kick from inside the transfer (T.level) must not start a second chain
 const kick=()=>{if(!busy){busy=true;T.sched(T.cy+1,round)}};
 T.dmaKick=kick;
 return{name:'dma',regions:[[0x40020000,0x40020400]],
  rd(a){if(!on())return 0;const o=a-0x40020000;if(o==0){let v=0;D.forEach((d,i)=>{const f=d.flags&0xE;v|=(f|(f?1:0))<<(4*i)});return v>>>0}if(o==4)return 0;
   const i=Math.floor((o-8)/20),r=(o-8)%20;if(i<0||i>=CH)return 0;const d=D[i];return r==0?d.ccr:r==4?d.ndt:r==8?d.par:r==12?d.mar:0},
  wr(a,n,v){if(!on()){diag('dmaclk','DMA1 was written while its clock is off: set RCC->AHBENR bit 0 (DMA1EN) first.');return}v>>>=0;const o=a-0x40020000;
   if(o==4){for(let i=0;i<CH;i++){const m=(v>>(4*i))&15;if(m&1)D[i].flags=0;else D[i].flags&=~m}T.level();return}
   const i=Math.floor((o-8)/20),r=(o-8)%20;if(i<0||i>=CH)return;const d=D[i];
   if(r==0){const was=d.ccr&1;d.ccr=v&0x7FFF;if(!was&&(v&1)){d.ndt0=d.ndt;d.pa=d.par;d.ma=d.mar;
     if(!d.ndt)diag('dmandt'+i,'DMA1 channel '+(i+1)+' was enabled with CNDTR = 0: it does nothing.');
     const ps=(v>>8)&3,ms=(v>>10)&3;if(ps==3||ms==3)diag('dmasz'+i,'DMA1 channel '+(i+1)+': PSIZE / MSIZE = 11 is reserved.');
     kick()}T.level();return}
   if(d.ccr&1){diag('dmaen'+i,'DMA1 channel '+(i+1)+': CNDTR / CPAR / CMAR were written while the channel is on (EN = 1): the write is ignored (RM0008 13.4). Clear EN first.');return}
   if(r==4)d.ndt=v&0xFFFF;else if(r==8)d.par=v;else if(r==12)d.mar=v},
  reset(){D.forEach((d,i)=>Object.assign(d,fresh()));for(const k in ev)delete ev[k];busy=false},
  level(){for(let i=0;i<CH;i++){const d=D[i],f=d.flags;if(((d.ccr&2)&&(f&2))||((d.ccr&4)&&(f&4))||((d.ccr&8)&&(f&8)))T.irq(11+i)}}}}
