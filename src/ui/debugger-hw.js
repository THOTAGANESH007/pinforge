// ---------- debugger, stage 3: the hardware views. Memory 1-4 (bottom right), and under the circuit: Peripherals (every register of every
// peripheral, down to its bits, from the chip maker's SVD description: public/simulator/svd/<chip>.json, see tools/build-svd.js) and
// Core (NVIC, SysTick, faults). Every read goes through M.peek, which has no side effect (a status flag is not cleared, a FIFO is not popped);
// a change typed here is a real bus write, as a debug probe makes it.
const HW={svd:{},load:{},tab:'per',per:null,open:new Set(),prev:new Map(),vals:new Map(),mem:[{expr:'0x20000000',fmt:'b8'}],mtab:0,mprev:[new Map()],stamp:null,allIrq:false};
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
 h+='<div class="hwtitle"><b>'+P.n+'</b> '+srcEsc(P.d)+' · base '+hwH(P.b)+(sim?(hwClk(P)?'':' · <span class="warn">its clock is off: it reads 0 and ignores writes</span>'):' · <span class="warn">not simulated: reads 0</span>')+'</div><table class="vt hwr"><colgroup><col style="width:27%"><col style="width:17%"><col style="width:17%"><col></colgroup><tbody>';
 for(const r of P.r){const a=P.b+r.o,key=P.n+'.'+r.n,open=HW.open.has(key),wo=r.a==='w'||r.a==='w1',v=wo||r.s>32?null:hwPeek(a,r.s>>3)>>>0;HW.vals.set(key,v);const old=HW.prev.get(key),chg=old!=null&&v!=null&&old!==v;
  h+='<tr class="hrg" data-reg="'+key+'"><td class="vn"><i class="tw'+(open?' o':'')+'">'+(r.f.length?'▸':'')+'</i>'+r.n+'</td><td class="mono mu">'+hwH(a)+'</td><td class="vv mono'+(chg?' chg':'')+'"'+(r.a!=='r'&&sim?' data-wr="'+key+'" title="Double-click to change"':'')+'>'+(wo?'<span class="mu">write-only</span>':hwH(v,r.s/4))+'</td><td class="vty">'+srcEsc(r.d)+'</td></tr>';
  if(open&&!wo)for(const f of r.f){const fv=hwFieldVal(v,f),en=f[5],ro=r.a==='r'||f[4]==='r'||!sim,ofv=old!=null?hwFieldVal(old,f):null;
   const bits=f[2]>1?(f[1]+f[2]-1)+':'+f[1]:String(f[1]),val=f[2]==1?'<input type="checkbox" data-fb="'+key+'|'+f[1]+'|1"'+(fv?' checked':'')+(ro?' disabled':'')+' aria-label="'+f[0]+'">':'<span'+(ro?'':' data-fe="'+key+'|'+f[1]+'|'+f[2]+'" title="Double-click to change"')+'>'+(f[2]>8?hwH(fv,Math.ceil(f[2]/4)):fv)+'</span>';
   h+='<tr class="fd"><td class="vn" style="padding-left:28px">'+f[0]+' <span class="mu">['+bits+']</span></td><td></td><td class="vv'+(ofv!=null&&ofv!==fv?' chg':'')+'">'+val+'</td><td class="vty">'+srcEsc(en&&en[fv]!=null?en[fv]:f[3])+'</td></tr>'}}
 return h+'</tbody></table>'}
// change a register or a field: a bus write (the peripheral reacts, as with a probe); a field is a read-modify-write of its register
function hwWrite(key,lsb,w,val){const j=hwSvd();const [pn,rn]=key.split('.');const P=j.p.find(p=>p.n===pn),r=P&&P.r.find(x=>x.n===rn);if(!r||!M)return;const a=P.b+r.o,n=r.s>>3;
 let v=w==null?val:(()=>{const cur=hwPeek(a,n)>>>0,m=(Math.pow(2,w)-1)*Math.pow(2,lsb);return((cur-(cur&m>>>0))+((val%Math.pow(2,w))*Math.pow(2,lsb)))>>>0})();
 const ie=M.inExec;M.inExec=false;try{M.wr(a,n,v>>>0)}finally{M.inExec=ie}ver++;dbgShow()}
// ---- Core: interrupts (NVIC and the system exceptions), SysTick, faults
const HW_EXC={2:'NMI',3:'HardFault',4:'MemManage',5:'BusFault',6:'UsageFault',11:'SVCall',12:'DebugMon',14:'PendSV',15:'SysTick'};
function hwExcName(e){if(e<16)return HW_EXC[e]||('exception '+e);const j=HW.svd[hwChip()];const n=j&&j.irq[e-16];return(n||'IRQ')+' ('+(e-16)+')'}
function hwCoreHtml(){if(!M)return'<p class="dbe">Start debugging to see the NVIC, SysTick and faults.</p>';hwSvd();
 const nIrq=BRD.id==='lpc1768'?35:BRD.id==='nucleo'?86:43,rows=[];const en=i=>(M.nvEn[i>>5]>>>(i&31))&1,pd=i=>(M.nvPend[i>>5]>>>(i&31))&1,ac=e=>M.act.includes(e)?1:0;
 for(const e of[3,4,5,6,11,14,15]){const sys=e>3&&e<7?(M.scb.shcsr>>>(e+12))&1:1;const pend=M.pend.includes(e)?1:0;if(HW.allIrq||e===15||e===3||pend||ac(e)||(e>3&&e<7&&sys))rows.push([e,sys,pend,ac(e),M.prio(e)])}
 for(let i=0;i<nIrq;i++){const e=16+i;if(HW.allIrq||en(i)||pd(i)||ac(e)||M.ipr[i])rows.push([e,en(i),pd(i),ac(e),M.prio(e)])}
 let h='<div class="hwsec">Interrupts <label class="mu"><input type="checkbox" id="hwAllIrq"'+(HW.allIrq?' checked':'')+'> show all</label></div><table class="vt hwi"><thead><tr><th>Interrupt</th><th>On</th><th>Waiting</th><th>Active</th><th>Priority</th></tr></thead><tbody>';
 for(const [e,o,p,a,pr] of rows){const irq=e>=16;h+='<tr data-exc="'+e+'"><td class="vn">'+srcEsc(hwExcName(e))+'</td><td><input type="checkbox" data-ion="'+e+'"'+(o?' checked':'')+(irq?'':' disabled')+' aria-label="enabled"></td><td><input type="checkbox" data-ipd="'+e+'"'+(p?' checked':'')+(irq?'':' disabled')+' aria-label="pending"></td><td>'+(a?'<b>yes</b>':'no')+'</td><td>'+pr+'</td></tr>'}
 h+='</tbody></table>';
 const s=M.st,clk=(s.ctrl&4)?M.sysclk():M.sysclk()/8,per=(s.load+1)/clk;
 h+='<div class="hwsec">SysTick</div><table class="vt hwk"><tbody><tr><td class="vn">CTRL</td><td class="mono">'+hwH(s.ctrl|(s.flag<<16))+'</td><td class="vty">'+(s.ctrl&1?'counting':'stopped')+(s.ctrl&2?', interrupt on':', no interrupt')+(s.ctrl&4?', core clock':', core clock / 8')+(s.flag?', COUNTFLAG set':'')+'</td></tr>'
  +'<tr><td class="vn">LOAD · VAL</td><td class="mono">'+s.load+' · '+s.val+'</td><td class="vty">'+(s.ctrl&1?'one period = '+(per>=1e-3?+(per*1e3).toFixed(3)+' ms':+(per*1e6).toFixed(3)+' µs')+' at '+ +(clk/1e6).toFixed(3)+' MHz':'')+'</td></tr></tbody></table>';
 h+='<div class="hwsec">Faults</div>'+hwFaultHtml();return h}
const CFSR_TXT=[[0,'MemManage: an instruction fetch from a no-execute region (IACCVIOL)'],[1,'MemManage: a data access the MPU forbids (DACCVIOL)'],[3,'MemManage on unstacking (MUNSTKERR)'],[4,'MemManage on stacking (MSTKERR)'],[7,'MMFAR holds the address (MMARVALID)'],
 [8,'BusFault: an instruction fetch error (IBUSERR)'],[9,'BusFault: a data access error, the address is known (PRECISERR)'],[10,'BusFault: a write error, found a little later (IMPRECISERR)'],[11,'BusFault on unstacking (UNSTKERR)'],[12,'BusFault on stacking (STKERR)'],[15,'BFAR holds the address (BFARVALID)'],
 [16,'UsageFault: an undefined instruction (UNDEFINSTR)'],[17,'UsageFault: a jump to ARM state, bit 0 of the address was 0 (INVSTATE)'],[18,'UsageFault: a bad exception return (INVPC)'],[19,'UsageFault: a coprocessor instruction, there is no FPU (NOCP)'],[24,'UsageFault: an unaligned access (UNALIGNED)'],[25,'UsageFault: a division by zero (DIVBYZERO)']];
function hwFaultHtml(){const B=M.scb,F=M.lastFault;if(!B.cfsr&&!B.hfsr&&!F&&!M.locked)return'<p class="hwok">No fault.</p>';
 let h='';if(F){const D=srcD(),r=D&&D.lineAt(F.ret),fn=D&&(D.funcAt(F.ret)||D.symAt(F.ret));
  h+='<p class="hwf">'+(F.lockup?'The core locked up':(F.e===3?'HardFault':HW_EXC[F.e]||'Fault'))+(F.e===3&&F.kind!==3?' (from a '+(HW_EXC[F.kind]||'fault')+' that is not enabled)':'')+': '+srcEsc(F.what)+', by the instruction at '+hwH(F.ret)+(r&&D?' in '+srcEsc(fn?fn.name:'?')+', '+D.files[r.file].base+' line '+r.line:fn?' in '+srcEsc(fn.name):'')+'.</p>'}
 const bits=CFSR_TXT.filter(([b])=>(B.cfsr>>>b)&1).map(([,t])=>t);if(B.hfsr&(1<<30))bits.push('HardFault: a fault escalated because its own handler is off or could not run (FORCED)');if(B.hfsr&2)bits.push('HardFault: a bad vector table read (VECTTBL)');
 h+='<table class="vt hwk"><tbody><tr><td class="vn">CFSR</td><td class="mono">'+hwH(B.cfsr)+'</td><td class="vty" rowspan="2">'+(bits.map(srcEsc).join('<br>')||'')+'</td></tr><tr><td class="vn">HFSR</td><td class="mono">'+hwH(B.hfsr)+'</td></tr>'
  +((B.cfsr>>>7)&1?'<tr><td class="vn">MMFAR</td><td class="mono">'+hwH(B.mmfar)+'</td><td></td></tr>':'')+((B.cfsr>>>15)&1?'<tr><td class="vn">BFAR</td><td class="mono">'+hwH(B.bfar)+'</td><td></td></tr>':'')+'</tbody></table>';return h}
// ---- Memory 1-4: an address (or any C expression: &x, buf, p) and a format; "??" where nothing answers; changed values turn blue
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
// ---- showing (called by dbgShow and while running); the previous values roll over when the program moves
function hwShow(){if(!DBG.on)return;const moved=HW.stamp!==M.cy;if(moved&&DBG.paused){HW.prev=HW.vals;HW.vals=new Map();HW.stamp=M.cy;HW.mcur&&HW.mcur.forEach((m,k)=>{if(m)HW.mprev[k]=m})}
 const p=$('hwBody');if(p&&!p.contains(document.activeElement)||p&&document.activeElement===document.body)p.innerHTML=HW.tab==='per'?hwPerHtml():hwCoreHtml();
 document.querySelectorAll('#hwtabs .tb').forEach(b=>b.classList.toggle('a',b.dataset.hw===HW.tab));
 const t=DBG.tab;if(/^m\d$/.test(t)){const k=+t[1];const el=$('memList');const keep=el.contains(document.activeElement)&&document.activeElement.tagName==='INPUT';if(!keep)el.innerHTML=hwMemHtml(k)}
 hwMemTabs()}
function hwMemTabs(){const tb=$('drtabs');if(!tb)return;tb.querySelectorAll('.tb[data-dr^="m"]').forEach(b=>b.remove());const plus=$('memPlus');
 HW.mem.forEach((m,k)=>{const b=document.createElement('button');b.className='tb'+(DBG.tab==='m'+k?' a':'');b.dataset.dr='m'+k;b.textContent='Memory '+(k+1);b.onclick=()=>{DBG.tab='m'+k;document.querySelectorAll('#drtabs .tb').forEach(x=>x.classList.toggle('a',x===b));document.querySelectorAll('#drp .dpane').forEach(p=>p.classList.toggle('a',p.id==='dr-mem'));hwShow()};tb.insertBefore(b,plus)});
 if(plus)plus.style.display=HW.mem.length<4?'':'none'}
// ---- the controls
$('hwtabs').addEventListener('click',e=>{const b=e.target.closest('.tb[data-hw]');if(b){HW.tab=b.dataset.hw;hwShow()}});
$('hwBody').addEventListener('click',e=>{const pb=e.target.closest('button[data-per]');if(pb){HW.per=pb.dataset.per;HW.perUser=true;hwShow();return}
 const cb=e.target.closest('input[data-fb]');if(cb){const [k,l]=cb.dataset.fb.split('|');hwWrite(k,+l,1,cb.checked?1:0);return}
 const on=e.target.closest('input[data-ion],input[data-ipd]');if(on){const ex=+(on.dataset.ion||on.dataset.ipd)-16;if(ex<0)return;const w=ex>>5,bit=1<<(ex&31);const a=(on.dataset.ion?(on.checked?0xE000E100:0xE000E180):(on.checked?0xE000E200:0xE000E280))+w*4;
  const ie=M.inExec;M.inExec=false;try{M.wr(a,4,bit>>>0)}finally{M.inExec=ie}ver++;dbgShow();return}
 if(e.target.id==='hwAllIrq'){HW.allIrq=e.target.checked;hwShow();return}
 const tr=e.target.closest('tr.hrg');if(tr&&!e.target.closest('[data-wr]')){const k=tr.dataset.reg;if(HW.open.has(k))HW.open.delete(k);else HW.open.add(k);hwShow()}});
$('hwBody').addEventListener('change',e=>{if(e.target.id==='hwAll'&&e.target.value){HW.per=e.target.value;HW.perUser=true;hwShow()}});
$('hwBody').addEventListener('dblclick',e=>{const w=e.target.closest('[data-wr]');if(w){const j=hwSvd(),[pn,rn]=w.dataset.wr.split('.'),P=j.p.find(p=>p.n===pn),r=P.r.find(x=>x.n===rn);
  const v=prompt(pn+'->'+rn+' (at '+hwH(P.b+r.o)+'):','0x'+(hwPeek(P.b+r.o,r.s>>3)>>>0).toString(16).toUpperCase());if(v==null)return;const x=/^0x/i.test(v.trim())?parseInt(v,16):parseInt(v,10);if(!isNaN(x))hwWrite(w.dataset.wr,null,null,x>>>0);return}
 const f=e.target.closest('[data-fe]');if(f){const [k,l,w2]=f.dataset.fe.split('|');const v=prompt('New value of the field ('+w2+' bits):',f.textContent);if(v==null)return;const x=/^0x/i.test(v.trim())?parseInt(v,16):parseInt(v,10);if(!isNaN(x))hwWrite(k,+l,+w2,x)}});
$('memList').addEventListener('keydown',e=>{if(e.target.classList.contains('memAddr')&&e.key==='Enter'){HW.mem[+e.target.dataset.mk].expr=e.target.value.trim();HW.mprev[+e.target.dataset.mk]=new Map();e.target.blur();hwShow()}});
$('memList').addEventListener('change',e=>{if(e.target.classList.contains('memFmt')){HW.mem[+e.target.dataset.mk].fmt=e.target.value;hwShow()}});
$('memList').addEventListener('dblclick',e=>{const c=e.target.closest('[data-ma]');if(c){const k=+DBG.tab.slice(1);hwMemEdit(+c.dataset.ma,+c.dataset.mz,HW.mem[k].fmt)}});
$('memPlus').addEventListener('click',()=>{if(HW.mem.length>=4)return;const D=srcD();HW.mem.push({expr:'0x'+((M&&M.cfg?M.cfg.ramBase:0x20000000)>>>0).toString(16).toUpperCase(),fmt:'b8'});HW.mprev.push(new Map());DBG.tab='m'+(HW.mem.length-1);
 document.querySelectorAll('#drtabs .tb').forEach(x=>x.classList.remove('a'));document.querySelectorAll('#drp .dpane').forEach(p=>p.classList.toggle('a',p.id==='dr-mem'));hwShow()});
// while running: the views follow the hardware 5 times a second (Keil's periodic update); the field being edited is left alone
setInterval(()=>{if(DBG.on&&!DBG.paused&&run){hwShow()}},200);
