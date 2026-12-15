// ---------- CPU registers tab
const hx=v=>'0x'+(v>>>0).toString(16).padStart(8,'0');
function regsDraw(){if(dockT!='regs')return;const el=$('regs');if(!M){el.textContent=run?'':'Not running. Press Run to see live CPU state.';return}const r=M.r;let t='';
 for(let i=0;i<13;i+=2)t+=('R'+i).padEnd(4)+hx(r[i])+(i<12?'   '+('R'+(i+1)).padEnd(4)+hx(r[i+1]):'')+'\n';
 t+='SP  '+hx(r[13])+'   LR  '+hx(r[14])+'\nPC  '+hx(r[15])+'   xPSR flags  N'+M.N+' Z'+M.Z+' C'+M.C+' V'+M.V+'   IPSR '+M.ipsr+'   PRIMASK '+(M.primask?1:0)+'   BASEPRI 0x'+((M.basepri||0)>>>0).toString(16)+'\n';
 t+='cycles '+M.cy+'   clock '+(M.sysclk()/1e6)+' MHz   SysTick '+(M.st.ctrl&1?'on':'off')+' load '+M.st.load+'\n\n';
 t+=BRD.id=='lpc1768'?lpcRegs():f1Regs();
 t+='\nNVIC enabled '+hx(M.nvEn[0])+' '+hx(M.nvEn[1])+'   pending '+hx(M.nvPend[0])+' '+hx(M.nvPend[1])+'   active '+(M.act.length?M.act.join(','):'none');el.textContent=t}
function f1Regs(){let t='';['A','B','C'].forEach((n,p)=>{const g=M.gp[p];t+='GPIO'+n+'  CRL '+hx(g.crl)+'  CRH '+hx(g.crh)+'  ODR 0x'+g.odr.toString(16).padStart(4,'0')+'  IDR 0x'+(()=>{let v=0;for(let i=0;i<16;i++)v|=M.pinIn(p,i)<<i;return v})().toString(16).padStart(4,'0')+(M.clkOn(2,2+p)?'':'   (clock off)')+'\n'});
 // the clock tree and the timers: registers whose reading changes nothing (no status registers with read-to-clear sequences)
 const R=a=>M.rd(a,4)>>>0,mhz=f=>+(f/1e6).toFixed(3)+' MHz';
 t+='\nRCC    CR '+hx(R(0x40021000))+'  CFGR '+hx(R(0x40021004))+'  AHBENR '+hx(R(0x40021014))+'  APB2ENR '+hx(R(0x40021018))+'  APB1ENR '+hx(R(0x4002101C))+'\n';
 if(M.pclk1)t+='       HCLK '+mhz(M.sysclk())+'  PCLK1 '+mhz(M.pclk1())+'  PCLK2 '+mhz(M.pclk2())+'  timers APB1 '+mhz(M.timclk(1))+'  APB2 '+mhz(M.timclk(2))+'\n';
 t+='FLASH  ACR '+hx(R(0x40022000))+'  (LATENCY '+(R(0x40022000)&7)+')  SR '+hx(R(0x4002200C))+'  CR '+hx(R(0x40022010))+'  OBR '+hx(R(0x4002201C))+'  WRPR '+hx(R(0x40022020))+'\n';
 [['TIM1',0x40012C00,2,11],['TIM2',0x40000000,1,0],['TIM3',0x40000400,1,1],['TIM4',0x40000800,1,2]].forEach(([n,b,bus,bit])=>{if(!M.clkOn(bus,bit))return;
  t+=n.padEnd(7)+'CR1 '+hx(R(b))+'  PSC '+R(b+0x28)+'  ARR '+R(b+0x2C)+'  CNT '+R(b+0x24)+'  SR '+hx(R(b+0x10))+'\n'});
 // the ADCs: read from the model's state, not through M.rd (reading ADC_DR would clear EOC)
 // the USARTs (SR without the read that starts the ORE / FE / NE / PE clearing sequence)
 if(M.us&&M.usSr)[[2,14],[1,17],[1,18]].forEach(([bus,bit],k)=>{const u=M.us[k];if(!u||!M.clkOn(bus,bit))return;t+=('USART'+(k+1)).padEnd(7)+'CR1 '+hx(u.cr1)+'  BRR '+u.brr+'  SR '+hx(M.usSr(k))+'  CR2 '+hx(u.cr2)+'  CR3 '+hx(u.cr3)+'\n'});
 if(M.adcs)M.adcs.forEach((a,k)=>{if(!M.clkOn(2,9+k))return;t+=('ADC'+(k+1)).padEnd(7)+'CR1 '+hx(a.cr1)+'  CR2 '+hx(a.cr2|(a.cal?4:0)|(a.pon?1:0))+'  SR '+hx(a.sr)+'  DR '+a.dr+'  HTR '+a.htr+'  LTR '+a.ltr+'  SQR3 '+hx(a.sqr[2])+'\n'});
 return t}
function lpcRegs(){const sc=M.sc;let t='SC    PCONP '+hx(sc.pconp)+'  PLL0STAT '+hx(M.rd(0x400FC088,4))+'  CCLKCFG '+sc.cclkcfg+'  FLASHCFG '+hx(sc.flashcfg)+'\n';
 for(let p=0;p<5;p++){let v=0;for(let i=0;i<32;i++)v|=M.pinIn(p,i)<<i;t+='FIO'+p+'  DIR '+hx(M.gp.dir[p])+'  PIN '+hx(v)+'  SET '+hx(M.gp.out[p])+'  MASK '+hx(M.gp.mask[p])+'\n'}
 M.tmr.forEach((x,k)=>{t+='TIMER'+k+'  TCR '+x.tcr+'  TC '+hx(x.tc)+'  PR '+x.pr+'  MCR '+x.mcr.toString(16)+'  IR '+x.ir.toString(16)+((sc.pconp>>[1,2,22,23][k])&1?'':'   (power off)')+'\n'});
 M.uart.forEach((u,k)=>{t+='UART'+k+'  LCR '+u.lcr.toString(16)+'  DL '+((u.dlm<<8)|u.dll)+'  IER '+u.ier.toString(16)+'  FIFO rx '+u.rx.length+((sc.pconp>>[3,4,24,25][k])&1?'':'   (power off)')+'\n'}); if(M.dac&&(M.dac.ctrl||M.dac.out))t+='DAC    DACR '+hx(M.dac.out)+'  CTRL '+hx(M.dac.ctrl)+'  CNTVAL '+M.dac.cnt+'\n';
 if((sc.pconp>>29)&1){const e=M.rd(0x5000401C,4);t+='GPDMA  Config '+hx(M.rd(0x50004030,4))+'  EnbldChns '+hx(e)+'  IntTCStat '+hx(M.rd(0x50004004,4))+'  IntErrStat '+hx(M.rd(0x5000400C,4))+'   (details: DMA tab)\n'}else t+='GPDMA  (power off, PCONP bit 29)\n';
return t}
