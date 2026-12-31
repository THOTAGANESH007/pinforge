// ---------- debugger, stage 3: the hardware views. Memory 1-4 (bottom panel), and the System Viewer windows under the circuit (Keil's
// Peripherals menu): one window per peripheral (every register, down to its bits, from the chip maker's SVD description:
// public/simulator/svd/<chip>.json, see tools/build-svd.js), "Peripherals in use", and the core's: NVIC, System Control and Configuration
// (SCB), System Tick Timer, Fault Reports, Memory Protection Unit (their registers from the ARMv7-M Architecture Reference Manual, chapter B3).
// Every read goes through M.peek, which has no side effect (a status flag is not cleared, a FIFO is not popped); a change typed here is a
// real bus write, as a debug probe makes it. HW.tab is the System Viewer window shown (debugger-ui.js keeps the list of open ones).
const HW={svd:{},load:{},tab:'per',per:null,open:new Set(),prev:new Map(),vals:new Map(),mem:[0,1,2,3].map(()=>({expr:'0x20000000',fmt:'b8'})),mprev:[0,1,2,3].map(()=>new Map()),stamp:null,allIrq:false,q:{}};
const hwChip=()=>BRD.id==='lpc1768'?'lpc1768':BRD.id==='nucleo'?'stm32f411':'stm32f103';
const hwH=(v,n)=>'0x'+(v>>>0).toString(16).toUpperCase().padStart(n||8,'0');
const hwPeek=(a,n)=>M&&M.peek?M.peek(a>>>0,n||4):0;
// ---- the register descriptions: fetched once per chip (window.PF_SVD can hold them already); "~n" texts are expanded from the table S
function hwSvd(){const c=hwChip();if(HW.svd[c])return HW.svd[c];if(HW.load[c])return null;
 const done=j=>{const S=j.S||[],x=v=>typeof v=='string'&&v[0]==='~'?S[+v.slice(1)]:v;for(const p of j.p)for(const r of p.r){r.d=x(r.d);for(const f of r.f){f[3]=x(f[3]);if(f[5])f[5]=x(f[5])}}HW.svd[c]=j;hwShow()};
 if(window.PF_SVD&&window.PF_SVD[c]){done(JSON.parse(JSON.stringify(window.PF_SVD[c])));return HW.svd[c]}
 HW.load[c]=fetch('svd/'+c+'.json').then(r=>{if(!r.ok)throw Error(r.status);return r.json()}).then(done).catch(e=>{HW.load[c]='err';hwShow()});return null}
// ---- Peripherals
// "in use": its clock (power) is on and some register differs from its reset value
const HW_CLK_F1={DMA1:['ahb',0],CRC:['ahb',6],AFIO:[2,0],GPIOA:[2,2],GPIOB:[2,3],GPIOC:[2,4],GPIOD:[2,5],ADC1:[2,9],ADC2:[2,10],TIM1:[2,11],SPI1:[2,12],USART1:[2,14],
 TIM2:[1,0],TIM3:[1,1],TIM4:[1,2],WWDG:[1,11],SPI2:[1,14],USART2:[1,17],USART3:[1,18],I2C1:[1,21],I2C2:[1,22],USB:[1,23],CAN:[1,25],BKP:[1,27],PWR:[1,28],RTC:[1,27]};
const HW_PCONP={TIMER0:1,TIMER1:2,UART0:3,UART1:4,PWM1:6,I2C0:7,SPI:8,RTC:9,SSP1:10,ADC:12,CAN1:13,CAN2:14,CANAF:13,CCAN:13,GPIO:15,RITIMER:16,MCPWM:17,QEI:18,I2C1:19,SSP0:21,TIMER2:22,TIMER3:23,UART2:24,UART3:25,I2C2:26,I2S:27,GPDMA:29,EMAC:30,USB:31};
// STM32F411: RCC_AHB1ENR ('ahb1'), APB1ENR (1), APB2ENR (2)
const HW_CLK_F4={GPIOA:['ahb1',0],GPIOB:['ahb1',1],GPIOC:['ahb1',2],GPIOD:['ahb1',3],GPIOE:['ahb1',4],GPIOH:['ahb1',7],CRC:['ahb1',12],DMA1:['ahb1',21],DMA2:['ahb1',22],
 TIM2:[1,0],TIM3:[1,1],TIM4:[1,2],TIM5:[1,3],WWDG:[1,11],SPI2:[1,14],SPI3:[1,15],USART2:[1,17],I2C1:[1,21],I2C2:[1,22],I2C3:[1,23],PWR:[1,28],
 TIM1:[2,0],USART1:[2,4],USART6:[2,5],ADC1:[2,8],ADC_Common:[2,8],SPI1:[2,12],SPI4:[2,13],SYSCFG:[2,14],TIM9:[2,16],TIM10:[2,17],TIM11:[2,18],SPI5:[2,20]};
function hwClk(p){if(BRD.id==='lpc1768'){const b=HW_PCONP[p.n];return b==null||!M.pconp||((M.pconp()>>>b)&1)===1}const c=(BRD.id==='nucleo'?HW_CLK_F4:HW_CLK_F1)[p.n];return!c||!M.clkOn||!!M.clkOn(c[0],c[1])}
function hwInUse(p){if(!M||!M.mapped(p.b)||!hwClk(p))return false;for(const r of p.r){if(r.a==='w'||r.a==='w1'||r.s>32)continue;if((hwPeek(p.b+r.o,r.s>>3)>>>0)!==(r.v>>>0))return true}return false}
function hwFieldVal(v,f){return Math.floor((v>>>0)/Math.pow(2,f[1]))%Math.pow(2,f[2])}
function hwPerHtml(){const j=hwSvd(),c=hwChip();if(!j)return'<p class="dbe">'+(HW.load[c]==='err'?'The register descriptions could not be loaded (svd/'+c+'.json).':'Loading the register descriptions…')+'</p>';
 if(!M)return'<p class="dbe">Start debugging to see the peripheral registers.</p>';
 const use=j.p.filter(hwInUse);// until one is chosen, the first one in use that is not the clock / system block
 if(!HW.perUser||!j.p.find(p=>p.n===HW.per))HW.per=(use.find(p=>!/^(RCC|FLASH|SYSCON|PINCONNECT|PWR|DBG)$/.test(p.n))||use[0]||j.p[0]).n;const P=j.p.find(p=>p.n===HW.per);const sim=M.mapped(P.b);
 let h='<div class="hwbar"><span class="mu">In use:</span>'+(use.length?use.map(p=>'<button class="hwp'+(p.n===P.n?' a':'')+'" data-per="'+p.n+'">'+p.n+'</button>').join(''):'<span class="mu">none yet</span>')
  +'<select id="hwAll" aria-label="Every peripheral"><option value="">All peripherals ▾</option>'+j.p.map(p=>'<option value="'+p.n+'"'+(p.n===P.n?' selected':'')+'>'+p.n+' · '+srcEsc(p.d)+'</option>').join('')+'</select></div>';
 return h+hwPerTable(P)}
// one peripheral's registers (the rows: name, address, value, description; a register opens to its fields). o.only: just these registers;
// o.q: just the registers whose name or a field's name holds this text
function hwPerTable(P,o){o=o||{};const sim=M.mapped(P.b),core=P.b>=0xE0000000,q=(o.q||'').trim().toUpperCase();
 let h='<div class="hwtitle"><b>'+P.n+'</b> '+srcEsc(P.d)+' · base '+hwH(P.b)+(core?'':sim?(hwClk(P)?'':' · <span class="warn">its clock is off: it reads 0 and ignores writes</span>'):' · <span class="warn">not simulated: reads 0</span>')+'</div><table class="vt hwr"><colgroup><col style="width:27%"><col style="width:17%"><col style="width:17%"><col></colgroup><tbody>';
 let shown=0;for(const r of P.r){if(o.only&&!o.only.includes(r.n))continue;if(q&&!r.n.toUpperCase().includes(q)&&!r.f.some(f=>f[0].toUpperCase().includes(q)))continue;shown++;const a=P.b+r.o,key=P.n+'.'+r.n,open=HW.open.has(key),wo=r.a==='w'||r.a==='w1',v=wo||r.s>32?null:hwPeek(a,r.s>>3)>>>0;HW.vals.set(key,v);const old=HW.prev.get(key),chg=old!=null&&v!=null&&old!==v;
  h+='<tr class="hrg" data-reg="'+key+'"><td class="vn"><i class="tw'+(open?' o':'')+'">'+(r.f.length?'▸':'')+'</i>'+r.n+'</td><td class="mono mu">'+hwH(a)+'</td><td class="vv mono'+(chg?' chg':'')+'"'+(r.a!=='r'&&sim?' data-wr="'+key+'" title="Double-click to change"':'')+'>'+(wo?'<span class="mu">write-only</span>':hwH(v,r.s/4))+'</td><td class="vty">'+srcEsc(r.d)+'</td></tr>';
  if(open&&!wo)for(const f of r.f){const fv=hwFieldVal(v,f),en=f[5],ro=r.a==='r'||f[4]==='r'||!sim,ofv=old!=null?hwFieldVal(old,f):null;
   const bits=f[2]>1?(f[1]+f[2]-1)+':'+f[1]:String(f[1]),w1c=f[4]==='c'&&!ro;   // w1c: write 1 to clear (a fault status bit): it can only be cleared
   const val=f[2]==1?'<input type="checkbox" '+(w1c?'data-fc="'+key+'|'+f[1]+'" title="Untick to clear it (writes 1 to this bit)"':'data-fb="'+key+'|'+f[1]+'|1"')+(fv?' checked':'')+(ro||(w1c&&!fv)?' disabled':'')+' aria-label="'+f[0]+'">':'<span'+(ro||f[4]==='c'?'':' data-fe="'+key+'|'+f[1]+'|'+f[2]+'" title="Double-click to change"')+'>'+(f[2]>8?hwH(fv,Math.ceil(f[2]/4)):fv)+'</span>';
   h+='<tr class="fd"><td class="vn" style="padding-left:28px">'+f[0]+' <span class="mu">['+bits+']</span></td><td></td><td class="vv'+(ofv!=null&&ofv!==fv?' chg':'')+'">'+val+'</td><td class="vty">'+srcEsc(en&&en[fv]!=null?en[fv]:f[3])+'</td></tr>'}}
 if(!shown)h+='<tr><td class="vn" colspan="4"><span class="mu">'+(q?'No register or field named like "'+srcEsc(o.q)+'".':'No registers.')+'</span></td></tr>';
 return h+'</tbody></table>'}
// a peripheral by name: the core's (hwCore) or the chip's (SVD)
function hwPerByName(n){const c=hwCore();if(c[n])return c[n];const j=hwSvd();return j&&j.p.find(p=>p.n===n)||null}
// change a register or a field: a bus write (the peripheral reacts, as with a probe); a field is a read-modify-write of its register
function hwWrite(key,lsb,w,val){const [pn,rn]=key.split('.');const P=hwPerByName(pn),r=P&&P.r.find(x=>x.n===rn);if(!r||!M)return;const a=P.b+r.o,n=r.s>>3;
 let v=w==null?val:(()=>{const cur=hwPeek(a,n)>>>0,m=(Math.pow(2,w)-1)*Math.pow(2,lsb);return((cur-(cur&m>>>0))+((val%Math.pow(2,w))*Math.pow(2,lsb)))>>>0})();
 const ie=M.inExec;M.inExec=false;try{M.wr(a,n,v>>>0)}finally{M.inExec=ie}ver++;dbgShow()}
// ---- Core: interrupts (NVIC and the system exceptions), SysTick, faults
const HW_EXC={2:'NMI',3:'HardFault',4:'MemManage',5:'BusFault',6:'UsageFault',11:'SVCall',12:'DebugMon',14:'PendSV',15:'SysTick'};
function hwExcName(e){if(e<16)return HW_EXC[e]||('exception '+e);const j=HW.svd[hwChip()];const n=j&&j.irq[e-16];return(n||'IRQ')+' ('+(e-16)+')'}
// the NVIC window: every interrupt that is on, waiting, active or has a priority (all of them with "show all"); tick to enable or set waiting
function hwNvicHtml(){if(!M)return'<p class="dbe">Start debugging to see the NVIC.</p>';hwSvd();
 const nIrq=BRD.id==='lpc1768'?35:BRD.id==='nucleo'?86:43,rows=[];const en=i=>(M.nvEn[i>>5]>>>(i&31))&1,pd=i=>(M.nvPend[i>>5]>>>(i&31))&1,ac=e=>M.act.includes(e)?1:0;
 for(const e of[3,4,5,6,11,14,15]){const sys=e>3&&e<7?(M.scb.shcsr>>>(e+12))&1:1;const pend=M.pend.includes(e)?1:0;if(HW.allIrq||e===15||e===3||pend||ac(e)||(e>3&&e<7&&sys))rows.push([e,sys,pend,ac(e),M.prio(e)])}
 for(let i=0;i<nIrq;i++){const e=16+i;if(HW.allIrq||en(i)||pd(i)||ac(e)||M.ipr[i])rows.push([e,en(i),pd(i),ac(e),M.prio(e)])}
 let h='<div class="hwsec">Interrupts <label class="mu"><input type="checkbox" id="hwAllIrq"'+(HW.allIrq?' checked':'')+'> show all</label></div><table class="vt hwi"><thead><tr><th>Interrupt</th><th>On</th><th>Waiting</th><th>Active</th><th>Priority</th></tr></thead><tbody>';
 for(const [e,o,p,a,pr] of rows){const irq=e>=16;h+='<tr data-exc="'+e+'"><td class="vn">'+srcEsc(hwExcName(e))+'</td><td><input type="checkbox" data-ion="'+e+'"'+(o?' checked':'')+(irq?'':' disabled')+' aria-label="enabled"></td><td><input type="checkbox" data-ipd="'+e+'"'+(p?' checked':'')+(irq?'':' disabled')+' aria-label="pending"></td><td>'+(a?'<b>yes</b>':'no')+'</td><td>'+pr+'</td></tr>'}
 return h+'</tbody></table>'}
// the System Tick Timer window: its registers and the period they give
function hwStHtml(){if(!M)return'<p class="dbe">Start debugging to see SysTick.</p>';const s=M.st,clk=(s.ctrl&4)?M.sysclk():M.sysclk()/8,per=(s.load+1)/clk;
 return'<div class="hwtitle">'+(s.ctrl&1?'Counting: one period = '+(per>=1e-3?+(per*1e3).toFixed(3)+' ms':+(per*1e6).toFixed(3)+' µs')+' ('+(s.load+1)+' clocks at '+ +(clk/1e6).toFixed(3)+' MHz)':'Stopped (CTRL.ENABLE = 0).')+(s.ctrl&2?' The SysTick exception is on.':' No exception (TICKINT = 0).')+'</div>'+hwPerTable(hwCore().SysTick)}
// Fault Reports: what happened in words, then the fault status registers (a status bit is cleared by unticking it: a write of 1)
function hwFaultView(){if(!M)return'<p class="dbe">Start debugging to see the fault registers.</p>';
 return'<div class="hwsec">Faults</div>'+hwFaultHtml()+hwPerTable(hwCore().SCB,{only:['CFSR','HFSR','MMFAR','BFAR','AFSR']})}
// System Control and Configuration
function hwScbHtml(){if(!M)return'<p class="dbe">Start debugging to see the system control block.</p>';
 const c=M.peek(0xE000ED00)>>>0,part={0xC23:'Cortex-M3',0xC24:'Cortex-M4'}[(c>>>4)&0xFFF]||'core part 0x'+((c>>>4)&0xFFF).toString(16).toUpperCase();
 return'<div class="hwtitle">'+part+' r'+((c>>>20)&15)+'p'+(c&15)+' · priority bits used: '+hwPrioBits()+' (levels 0 to '+((1<<hwPrioBits())-1)+')</div>'+hwPerTable(hwCore().SCB,{only:['CPUID','ICSR','VTOR','AIRCR','SCR','CCR','SHPR1','SHPR2','SHPR3','SHCSR']})}
// Memory Protection Unit: CTRL / TYPE / RNR, then every region from the MPU itself (no RNR change: the program's RNR stays as it is)
const MPU_AP=['no access','privileged read/write only','privileged read/write, unprivileged read-only','read/write for all','reserved (no access here)','privileged read-only only','read-only for all','read-only for all'];
function mpuType(tex,c,b,sh){const S=sh?', shareable':'';if(tex===0)return c?(b?'Normal, write-back, no write-allocate'+S:'Normal, write-through, no write-allocate'+S):(b?'Device, shareable':'Strongly-ordered');
 if(tex===1)return!c&&!b?'Normal, not cacheable'+S:c&&b?'Normal, write-back, write and read allocate'+S:c?'implementation defined':'reserved';if(tex===2)return!c&&!b?'Device, not shareable':'reserved';if(tex===3)return'reserved';
 // TEX 1BB: Normal memory, outer policy BB, inner policy CB (ARMv7-M table B3-13)
 const pol=['not cacheable','write-back, write and read allocate','write-through, no write-allocate','write-back, no write-allocate'];return'Normal, outer '+pol[tex&3]+', inner '+pol[(c<<1)|b]+S}
function hwMpuHtml(){if(!M)return'<p class="dbe">Start debugging to see the MPU.</p>';const T=M.peek(0xE000ED90)>>>0,n=(T>>>8)&255;
 if(!n)return'<div class="hwtitle">This chip ('+srcEsc(BRD.status.split(' · ')[0])+') has no MPU: MPU_TYPE reads 0, the other MPU registers read 0 and ignore writes.</div>';
 const m=M.mpu;let h='<div class="hwtitle">'+n+' regions · the MPU is '+(m.ctrl&1?'<b>on</b>':'off')+(m.ctrl&4?' · privileged code may use the default map outside the regions':'')+'</div>'+hwPerTable(hwCore().MPU,{only:['TYPE','CTRL','RNR']});
 h+='<div class="hwsec">Regions</div><table class="vt hwm"><thead><tr><th>#</th><th>On</th><th>Start</th><th>Size</th><th>Access</th><th>XN</th><th>Memory type</th><th>Subregions off</th></tr></thead><tbody>';
 for(let r=0;r<n;r++){const A=m.rasr[r]>>>0,B=(m.rbar[r]&~31)>>>0,sz=(A>>>1)&31,len=Math.pow(2,sz+1),on=A&1,base=sz>=31?0:B-(B%len);
  const sizeT=sz<4?'invalid (SIZE '+sz+' &lt; 4): ignored':len>=1073741824?len/1073741824+' GB':len>=1048576?len/1048576+' MB':len>=1024?len/1024+' KB':len+' bytes';
  const srd=(A>>>8)&255;h+='<tr'+(on?'':' class="mu"')+'><td>'+r+'</td><td>'+(on?'yes':'no')+'</td><td class="mono">'+hwH(base)+'</td><td>'+sizeT+'</td><td>'+MPU_AP[(A>>>24)&7]+'</td><td>'+((A>>>28)&1?'yes':'no')+'</td><td>'+mpuType((A>>>19)&7,(A>>>17)&1,(A>>>16)&1,(A>>>18)&1)+'</td><td>'+(srd?(len<256?'ignored (region under 256 bytes)':[0,1,2,3,4,5,6,7].filter(i=>(srd>>>i)&1).join(', ')):'none')+'</td></tr>'}
 return h+'</tbody></table>'}
// the priority bits a chip implements (the STM32F103 and F411: 4, the LPC1768: 5)
const hwPrioBits=()=>{let n=0,m=M?M.pmask:0xF0;while(m&0x80){n++;m=(m<<1)&0xFF}return n};
// the core's registers, described like an SVD peripheral (ARMv7-M Architecture Reference Manual B3.2 (SCB), B3.3 (SysTick), B3.5 (MPU)).
// A field's access: 'r' read-only here, 'c' write 1 to clear. Built once per chip.
function hwCore(){const k=BRD.id+'|'+(M?M.pmask+'|'+M.m4:'');if(HW.coreK===k)return HW.core;HW.coreK=k;
 const R=(n,o,a,d,f)=>({n,o,s:32,a,v:0,d,f}),pb=hwPrioBits(),sh=8-pb,PRI=(e,l)=>['PRI_'+e,l,8,'priority of '+HW_EXC[e]+' ('+pb+' bits used: the level is the value >> '+sh+'; 0 is the most urgent)'];
 const GRP={};for(let p=0;p<8;p++)GRP[p]=p===7?'no group priority: bits 7:0 are all subpriority (interrupts never pre-empt each other)':'group priority = bits 7:'+(p+1)+', subpriority = bit'+(p?'s '+p+':0':' 0');
 const lpc=BRD.id==='lpc1768',C=(n,b,d)=>[n,b,1,d,'c'];
 const cfsr=[C('DIVBYZERO',25,'UsageFault: a division by zero (CCR.DIV_0_TRP = 1)'),C('UNALIGNED',24,'UsageFault: an unaligned access (CCR.UNALIGN_TRP = 1, or LDM / STM / LDRD / STRD)'),C('NOCP',19,'UsageFault: a coprocessor instruction (no FPU, or the FPU is off)'),
  C('INVPC',18,'UsageFault: a bad exception return (EXC_RETURN)'),C('INVSTATE',17,'UsageFault: a jump to ARM state (bit 0 of the address was 0)'),C('UNDEFINSTR',16,'UsageFault: an undefined instruction'),
  C('BFARVALID',15,'BFAR holds the address of the bus fault'),...(M&&M.m4?[C('LSPERR',13,'BusFault while saving the FPU registers lazily')]:[]),C('STKERR',12,'BusFault while stacking on exception entry'),C('UNSTKERR',11,'BusFault while unstacking on exception return'),
  C('IMPRECISERR',10,'BusFault: a write error, found a little later (the address is not known)'),C('PRECISERR',9,'BusFault: a data access error at the address in BFAR'),C('IBUSERR',8,'BusFault: an instruction fetch error'),
  C('MMARVALID',7,'MMFAR holds the address of the MemManage fault'),...(M&&M.m4?[C('MLSPERR',5,'MemManage while saving the FPU registers lazily')]:[]),C('MSTKERR',4,'MemManage while stacking on exception entry'),C('MUNSTKERR',3,'MemManage while unstacking on exception return'),
  C('DACCVIOL',1,'MemManage: a data access the MPU forbids (the address is in MMFAR)'),C('IACCVIOL',0,'MemManage: an instruction fetch the MPU forbids, or from an execute-never region')];
 HW.core={
  SCB:{n:'SCB',d:'System control block',b:0xE000ED00,r:[
   R('CPUID',0,'r','CPUID base register: the core and its revision',[['Implementer',24,8,'who designed the core','r',{0x41:'0x41: ARM'}],['Variant',20,4,'the N of rNpM (major revision)','r'],['Constant',16,4,'reads 0xF (ARMv7-M)','r'],['PartNo',4,12,'the core','r',{0xC23:'Cortex-M3',0xC24:'Cortex-M4'}],['Revision',0,4,'the M of rNpM (minor revision)','r']]),
   R('ICSR',4,'r','Interrupt control and state (read-only here: the NVIC window makes interrupts waiting)',[['NMIPENDSET',31,1,'1 = NMI is waiting'],['PENDSVSET',28,1,'1 = PendSV is waiting'],['PENDSTSET',26,1,'1 = the SysTick exception is waiting'],['ISRPENDING',22,1,'1 = an interrupt (IRQ) is waiting'],['VECTPENDING',12,9,'the number of the most urgent waiting exception (0 = none)'],['RETTOBASE',11,1,'in a handler: 1 = no other exception is active'],['VECTACTIVE',0,9,'the number of the active exception (0 = Thread mode), as in IPSR']]),
   R('VTOR',8,'rw','Vector table offset: the address of the vector table',[['TBLOFF',7,23,'bits 29:7 of the table\'s address']]),
   R('AIRCR',0xC,'r','Application interrupt and reset control (read-only here: a write needs the key 0x05FA in bits 31:16)',[['VECTKEY',16,16,'reads 0xFA05'],['ENDIANNESS',15,1,'byte order',undefined,{0:'little-endian'}],['PRIGROUP',8,3,'how each priority splits into group priority (pre-emption) and subpriority',undefined,GRP]]),
   R('SCR',0x10,'rw','System control: sleep',[['SEVONPEND',4,1,'1 = an interrupt that becomes waiting wakes WFE, even when it is not enabled'],['SLEEPDEEP',2,1,'1 = WFI and WFE enter the chip\'s deep sleep mode'],['SLEEPONEXIT',1,1,'1 = the core sleeps again when the last handler returns to Thread mode']]),
   R('CCR',0x14,'rw','Configuration and control',[['STKALIGN',9,1,'1 = the stack is aligned to 8 bytes on exception entry'],['BFHFNMIGN',8,1,'1 = handlers at priority -1 and -2 ignore data bus faults'],['DIV_0_TRP',4,1,'1 = a division by zero is a UsageFault (0 = the result is 0)'],['UNALIGN_TRP',3,1,'1 = every unaligned access is a UsageFault'],['USERSETMPEND',1,1,'1 = unprivileged code may write STIR'],['NONBASETHRDENA',0,1,'1 = an exception return may enter Thread mode while other exceptions are active']]),
   R('SHPR1',0x18,'rw','System handler priority 1',[PRI(6,16),PRI(5,8),PRI(4,0)]),R('SHPR2',0x1C,'rw','System handler priority 2',[PRI(11,24)]),R('SHPR3',0x20,'rw','System handler priority 3',[PRI(15,24),PRI(14,16)]),
   R('SHCSR',0x24,'rw','System handler control and state',[['USGFAULTENA',18,1,'1 = the UsageFault handler is on (0: a UsageFault is a HardFault)'],['BUSFAULTENA',17,1,'1 = the BusFault handler is on (0: a BusFault is a HardFault)'],['MEMFAULTENA',16,1,'1 = the MemManage handler is on (0: a MemManage fault is a HardFault)'],
    ['SVCALLPENDED',15,1,'1 = SVCall is waiting','r'],['BUSFAULTPENDED',14,1,'1 = BusFault is waiting','r'],['MEMFAULTPENDED',13,1,'1 = MemManage is waiting','r'],['USGFAULTPENDED',12,1,'1 = UsageFault is waiting','r'],['SYSTICKACT',11,1,'1 = the SysTick handler is active','r'],['PENDSVACT',10,1,'1 = PendSV is active','r'],['MONITORACT',8,1,'1 = the debug monitor is active','r'],['SVCALLACT',7,1,'1 = SVCall is active','r'],['USGFAULTACT',3,1,'1 = UsageFault is active','r'],['BUSFAULTACT',1,1,'1 = BusFault is active','r'],['MEMFAULTACT',0,1,'1 = MemManage is active','r']]),
   R('CFSR',0x28,'rw','Configurable fault status: MMFSR (bits 7:0), BFSR (15:8), UFSR (31:16). Untick a bit to clear it',cfsr),
   R('HFSR',0x2C,'rw','HardFault status. Untick a bit to clear it',[C('DEBUGEVT',31,'a debug event (a BKPT instruction) while halting debug was off'),C('FORCED',30,'a fault escalated to HardFault: its own handler is off or could not run'),C('VECTTBL',1,'a bus fault while reading the vector table')]),
   R('MMFAR',0x34,'rw','MemManage fault address (valid when MMFSR.MMARVALID = 1)',[]),R('BFAR',0x38,'rw','BusFault address (valid when BFSR.BFARVALID = 1)',[]),R('AFSR',0x3C,'rw','Auxiliary fault status (the chip maker\'s; nothing sets it on this chip)',[])]},
  SysTick:{n:'SysTick',d:'System timer',b:0xE000E010,r:[
   R('CTRL',0,'rw','Control and status',[['COUNTFLAG',16,1,'1 = the count reached 0 since the program last read CTRL (the program\'s read clears it; the debugger\'s does not)','r'],['CLKSOURCE',2,1,'the clock it counts',undefined,{0:lpc?'the STCLK pin (P3.26) on the LPC1768; this simulator counts the core clock / 8 instead':'the core clock / 8 (HCLK / 8)',1:'the core clock'}],['TICKINT',1,1,'1 = reaching 0 raises the SysTick exception'],['ENABLE',0,1,'1 = counting']]),
   R('LOAD',4,'rw','Reload value',[['RELOAD',0,24,'the count starts again from this: the period is RELOAD + 1 clocks']]),
   R('VAL',8,'rw','Current value (any write sets it to 0 and clears COUNTFLAG)',[['CURRENT',0,24,'the count now']]),
   R('CALIB',0xC,'r','Calibration',[['NOREF',31,1,'1 = no reference clock','r'],['SKEW',30,1,'1 = TENMS is not exact','r'],['TENMS',0,24,'the reload value the chip maker gives for 10 ms (0 = none given)','r']])]},
  MPU:{n:'MPU',d:'Memory protection unit',b:0xE000ED90,r:[
   R('TYPE',0,'r','What the MPU has',[['IREGION',16,8,'instruction regions (0: the data regions cover both)','r'],['DREGION',8,8,'number of regions','r'],['SEPARATE',0,1,'0 = one map for instructions and data','r']]),
   R('CTRL',4,'rw','Control',[['PRIVDEFENA',2,1,'1 = privileged code may use the default memory map outside the regions'],['HFNMIENA',1,1,'1 = the MPU also works in HardFault and NMI handlers'],['ENABLE',0,1,'1 = the MPU is on']]),
   R('RNR',8,'rw','Region number: the region RBAR and RASR show and change',[['REGION',0,8,'the region number']]),
   R('RBAR',0xC,'rw','Region base address (the region RNR selects)',[['ADDR',5,27,'bits 31:5 of the base address'],['REGION',0,4,'reads the region number']]),
   R('RASR',0x10,'rw','Region attributes and size (the region RNR selects)',[['XN',28,1,'1 = no instructions run from it'],['AP',24,3,'access',undefined,Object.fromEntries(MPU_AP.map((t,i)=>[i,t]))],['TEX',19,3,'memory type (with S, C, B)'],['S',18,1,'shareable'],['C',17,1,'cacheable'],['B',16,1,'bufferable'],['SRD',8,8,'1 bits turn subregions (eighths) off'],['SIZE',1,5,'the size is 2 to the power (SIZE + 1) bytes'],['ENABLE',0,1,'1 = the region is on']])]}};
 return HW.core}
const CFSR_TXT=[[0,'MemManage: an instruction fetch from a no-execute region (IACCVIOL)'],[1,'MemManage: a data access the MPU forbids (DACCVIOL)'],[3,'MemManage on unstacking (MUNSTKERR)'],[4,'MemManage on stacking (MSTKERR)'],[7,'MMFAR holds the address (MMARVALID)'],
 [8,'BusFault: an instruction fetch error (IBUSERR)'],[9,'BusFault: a data access error, the address is known (PRECISERR)'],[10,'BusFault: a write error, found a little later (IMPRECISERR)'],[11,'BusFault on unstacking (UNSTKERR)'],[12,'BusFault on stacking (STKERR)'],[15,'BFAR holds the address (BFARVALID)'],
 [16,'UsageFault: an undefined instruction (UNDEFINSTR)'],[17,'UsageFault: a jump to ARM state, bit 0 of the address was 0 (INVSTATE)'],[18,'UsageFault: a bad exception return (INVPC)'],[19,'UsageFault: a coprocessor instruction, there is no FPU (NOCP)'],[24,'UsageFault: an unaligned access (UNALIGNED)'],[25,'UsageFault: a division by zero (DIVBYZERO)']];
function hwFaultHtml(){const B=M.scb,F=M.lastFault;if(!B.cfsr&&!B.hfsr&&!F&&!M.locked)return'<p class="hwok">No fault.</p>';
 let h='';if(F){const D=srcD(),r=D&&D.lineAt(F.ret),fn=D&&(D.funcAt(F.ret)||D.symAt(F.ret));
  h+='<p class="hwf">'+(F.lockup?'The core locked up':(F.e===3?'HardFault':HW_EXC[F.e]||'Fault'))+(F.e===3&&F.kind!==3?' (from a '+(HW_EXC[F.kind]||'fault')+' that is not enabled)':'')+': '+srcEsc(F.what)+', by the instruction at '+hwH(F.ret)+(r&&D?' in '+srcEsc(fn?fn.name:'?')+', '+D.files[r.file].base+' line '+r.line:fn?' in '+srcEsc(fn.name):'')+'.</p>'}
 const bits=CFSR_TXT.filter(([b])=>(B.cfsr>>>b)&1).map(([,t])=>t);if(B.hfsr&(1<<30))bits.push('HardFault: a fault escalated because its own handler is off or could not run (FORCED)');if(B.hfsr&2)bits.push('HardFault: a bad vector table read (VECTTBL)');
 if(bits.length)h+='<ul class="hwfl">'+bits.map(t=>'<li>'+srcEsc(t)+'</li>').join('')+'</ul>';return h}
// ---- Memory 1-4: an address (or any C expression: &x, buf, p) and a format; "??" where nothing answers; changed values turn green
const HW_FMT={b8:['Bytes (hex)',1],h16:['16-bit (hex)',2],w32:['32-bit (hex)',4],d32:['32-bit (signed)',4],u32:['32-bit (unsigned)',4],f32:['float',4],txt:['Text (bytes)',1]};
function hwMemBase(m){const e=(m.expr||'').trim();if(/^0x[0-9a-f]+$/i.test(e))return parseInt(e,16)>>>0;if(/^\d+$/.test(e))return+e>>>0;
 const D=srcD();if(!D)throw Error('use a hex address (no debug information for names)');const S=SRC.stack||[],F=DBG.paused?S[DBG.frame]:null;const n=srcExpr(e,F&&!F.marker?F:null);const s=D.strip(n.t);
 if(s&&(s.k=='ptr'||(s.k=='base'&&s.enc!=4)))return(n.v>>>0);if(n.addr!=null)return n.addr>>>0;throw Error('"'+e+'" has no address')}
function hwMemHtml(k){const m=HW.mem[k];let base,err='';try{base=hwMemBase(m)}catch(e){err=e.message}
 let h='<div class="hwbar"><label class="mu">Address <input class="mono memAddr" data-mk="'+k+'" value="'+srcEsc(m.expr)+'" aria-label="Memory address or expression" placeholder="0x20000000 or &amp;name"></label><select class="memFmt" data-mk="'+k+'" aria-label="Format">'
  +Object.entries(HW_FMT).map(([f,[t]])=>'<option value="'+f+'"'+(f===m.fmt?' selected':'')+'>'+t+'</option>').join('')+'</select>'+(err?'<span class="warn">'+srcEsc(err)+'</span>':'<span class="mu">'+hwH(base)+'</span>')+'</div>';
 if(err||!M)return h+(M?'':'<p class="dbe">Start debugging to see memory.</p>');
 const sz=HW_FMT[m.fmt][1],per=16,rows=64,pv=HW.mprev[k]||(HW.mprev[k]=new Map()),nv=new Map();base=(base&~(sz-1))>>>0;
 h+='<table class="vt mem"><tbody>';for(let r=0;r<rows;r++){const ra=(base+r*per)>>>0;let cells='',txt='';
  for(let o=0;o<per;o+=sz){const a=(ra+o)>>>0;if(!M.mapped(a)){cells+='<span class="mc mu">'+'?'.repeat(m.fmt==='txt'?1:sz*2)+'</span>';txt+=' ';continue}
   const v=hwPeek(a,sz)>>>0;nv.set(a,v);const chg=pv.has(a)&&pv.get(a)!==v;let t;
   if(m.fmt==='b8'||m.fmt==='h16'||m.fmt==='w32')t=v.toString(16).toUpperCase().padStart(sz*2,'0');else if(m.fmt==='d32')t=String(v|0);else if(m.fmt==='u32')t=String(v);
   else if(m.fmt==='f32'){const f=new DataView(new Uint32Array([v]).buffer).getFloat32(0,true);t=String(parseFloat(f.toPrecision(7)))}else t=v>=32&&v<127?String.fromCharCode(v):'·';
   cells+='<span class="mc'+(chg?' chg':'')+'" data-ma="'+a+'" data-mz="'+sz+'">'+srcEsc(t)+'</span>';
   if(sz===1)txt+=v>=32&&v<127?String.fromCharCode(v):'.'}
  h+='<tr><td class="mono mu">'+ra.toString(16).toUpperCase().padStart(8,'0')+'</td><td class="mono mcs">'+cells+'</td>'+(sz===1&&m.fmt!=='txt'?'<td class="mono mtx">'+srcEsc(txt)+'</td>':'')+'</tr>'}
 HW.mcur=HW.mcur||[];HW.mcur[k]=nv;return h+'</tbody></table>'}
function hwMemEdit(a,sz,fmt){const cur=hwPeek(a,sz)>>>0;const v=prompt('New value at '+hwH(a)+' ('+sz+' byte'+(sz>1?'s':'')+'):',fmt==='f32'?String(new DataView(new Uint32Array([cur]).buffer).getFloat32(0,true)):'0x'+cur.toString(16).toUpperCase());if(v==null)return;
 let x;if(fmt==='f32'){const b=new DataView(new ArrayBuffer(4));b.setFloat32(0,parseFloat(v),true);x=b.getUint32(0,true)}else x=/^-?0x/i.test(v.trim())?parseInt(v,16):parseInt(v,10);if(isNaN(x)){log('Not a number: '+v);return}
 if(!M.mapped(a)){log('Nothing answers at '+hwH(a)+'.');return}if(a>=BRD.flashBase&&a<BRD.flashBase+BRD.flashSize){log('Flash cannot be changed from the debugger (the program is in it).');return}
 const ie=M.inExec;M.inExec=false;try{M.wr(a,sz,x>>>0)}finally{M.inExec=ie}ver++;dbgShow()}
// one System Viewer window: "per" (in use), "p:NAME" (a peripheral, with a search box), nvic, scb, systick, fault, mpu
function hwSvHtml(t){if(t==='per')return hwPerHtml();if(t==='nvic')return hwNvicHtml();if(t==='scb')return hwScbHtml();if(t==='systick')return hwStHtml();if(t==='fault')return hwFaultView();if(t==='mpu')return hwMpuHtml();
 if(/^p:/.test(t)){const j=hwSvd(),c=hwChip();if(!j)return'<p class="dbe">'+(HW.load[c]==='err'?'The register descriptions could not be loaded (svd/'+c+'.json).':'Loading the register descriptions…')+'</p>';if(!M)return'';
  const P=j.p.find(p=>p.n===t.slice(2));if(!P)return'<p class="dbe">'+srcEsc(t.slice(2))+' is not on this chip.</p>';
  return'<div class="hwbar"><input class="hwq" data-hq="'+srcEsc(t)+'" value="'+srcEsc(HW.q[t]||'')+'" placeholder="Search registers and fields…" aria-label="Search the registers"></div>'+hwPerTable(P,{q:HW.q[t]})}
 return''}
// ---- showing (called by dbgShow and while running); the previous values roll over when the program moves
function hwShow(){if(!DBG.on||!M)return;const moved=HW.stamp!==M.cy;if(moved&&DBG.paused){HW.prev=HW.vals;HW.vals=new Map();HW.stamp=M.cy;HW.mcur&&HW.mcur.forEach((m,k)=>{if(m)HW.mprev[k]=m})}
 const p=$('hwBody');if(p&&dwSvOn()&&(!p.contains(document.activeElement)||document.activeElement===document.body))p.innerHTML=hwSvHtml(HW.tab);
 for(let k=0;k<4;k++)if(dwVis('m'+k)){const el=$('memList'+k);const keep=el.contains(document.activeElement)&&document.activeElement.tagName==='INPUT';if(!keep)el.innerHTML=hwMemHtml(k)}}
// ---- the controls
$('hwBody').addEventListener('click',e=>{const pb=e.target.closest('button[data-per]');if(pb){HW.per=pb.dataset.per;HW.perUser=true;hwShow();return}
 const cb=e.target.closest('input[data-fb]');if(cb){const [k,l]=cb.dataset.fb.split('|');hwWrite(k,+l,1,cb.checked?1:0);return}
 const fc=e.target.closest('input[data-fc]');if(fc){const [k,l]=fc.dataset.fc.split('|'),[pn,rn]=k.split('.'),P=hwPerByName(pn),r=P&&P.r.find(x=>x.n===rn);if(!r||!M)return;
  const ie=M.inExec;M.inExec=false;try{M.wr(P.b+r.o,4,Math.pow(2,+l)>>>0)}finally{M.inExec=ie}ver++;dbgShow();return}
 const on=e.target.closest('input[data-ion],input[data-ipd]');if(on){const ex=+(on.dataset.ion||on.dataset.ipd)-16;if(ex<0)return;const w=ex>>5,bit=1<<(ex&31);const a=(on.dataset.ion?(on.checked?0xE000E100:0xE000E180):(on.checked?0xE000E200:0xE000E280))+w*4;
  const ie=M.inExec;M.inExec=false;try{M.wr(a,4,bit>>>0)}finally{M.inExec=ie}ver++;dbgShow();return}
 if(e.target.id==='hwAllIrq'){HW.allIrq=e.target.checked;hwShow();return}
 const tr=e.target.closest('tr.hrg');if(tr&&!e.target.closest('[data-wr]')){const k=tr.dataset.reg;if(HW.open.has(k))HW.open.delete(k);else HW.open.add(k);hwShow()}});
$('hwBody').addEventListener('change',e=>{if(e.target.id==='hwAll'&&e.target.value){HW.per=e.target.value;HW.perUser=true;hwShow()}});
$('hwBody').addEventListener('input',e=>{const q=e.target.closest('input[data-hq]');if(!q)return;HW.q[q.dataset.hq]=q.value;const pos=q.selectionStart;$('hwBody').innerHTML=hwSvHtml(HW.tab);const n=$('hwBody').querySelector('input[data-hq]');if(n){n.focus();n.setSelectionRange(pos,pos)}});
$('hwBody').addEventListener('dblclick',e=>{const w=e.target.closest('[data-wr]');if(w){const [pn,rn]=w.dataset.wr.split('.'),P=hwPerByName(pn),r=P&&P.r.find(x=>x.n===rn);if(!r)return;
  const v=prompt(pn+'->'+rn+' (at '+hwH(P.b+r.o)+'):','0x'+(hwPeek(P.b+r.o,r.s>>3)>>>0).toString(16).toUpperCase());if(v==null)return;const x=/^0x/i.test(v.trim())?parseInt(v,16):parseInt(v,10);if(!isNaN(x))hwWrite(w.dataset.wr,null,null,x>>>0);return}
 const f=e.target.closest('[data-fe]');if(f){const [k,l,w2]=f.dataset.fe.split('|');const v=prompt('New value of the field ('+w2+' bits):',f.textContent);if(v==null)return;const x=/^0x/i.test(v.trim())?parseInt(v,16):parseInt(v,10);if(!isNaN(x))hwWrite(k,+l,+w2,x)}});
for(let k=0;k<4;k++){const el=$('memList'+k);
 el.addEventListener('keydown',e=>{if(e.target.classList.contains('memAddr')&&e.key==='Enter'){HW.mem[k].expr=e.target.value.trim();HW.mprev[k]=new Map();e.target.blur();hwShow()}});
 el.addEventListener('change',e=>{if(e.target.classList.contains('memFmt')){HW.mem[k].fmt=e.target.value;hwShow()}});
 el.addEventListener('dblclick',e=>{const c=e.target.closest('[data-ma]');if(c)hwMemEdit(+c.dataset.ma,+c.dataset.mz,HW.mem[k].fmt)})}
// while running: the views follow the hardware 5 times a second (Keil's periodic update); the field being edited is left alone
setInterval(()=>{if(DBG.on&&!DBG.paused&&run&&DW.pwu)hwShow()},200);
