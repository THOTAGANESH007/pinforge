// ---------- debugger shell, Keil µVision style (the user's approved design, 1 Jan 2027: white, the site's green, amber for the menus, the step
// buttons, the shortcut keys and the line where the program stopped). While debugging:
// - a menu bar: Debug, Peripherals, View, Window, Help (Alt + the underlined letter opens one; arrows, Enter and Esc work in them);
// - windows that close (✕) and open again from View; the bottom panel has three tab groups (g1 #dl, g2 #dr, g3 #dx) and a tab can be
//   dragged from one group to another; the System Viewer windows (one per peripheral, and the core's) are tabs under the circuit;
// - one window per UART of the chip (what it sends, exactly; typed text goes to its receiver at its own rate);
// - the status bar (stopwatch t1, the cursor's line and column, Periodic Window Update) and Keil's keys.
// The layout is kept for the next debug session (localStorage pf-dbg-ui).
const DWD={cmd:['Command','>','g1'],itm:['Debug (printf) Viewer','P','g1'],trace:['Instruction Trace','T','g1'],perf:['Performance Analyzer','%','g1'],cov:['Code Coverage','C','g1'],texc:['Trace Exceptions','!','g1'],sysa:['System Analyzer','▤','g1'],mmap:['Memory Map','▥','g2'],tbox:['Toolbox','▦','g3'],
 stack:['Call Stack + Locals','≡','g2'],w1:['Watch 1','W','g2'],w2:['Watch 2','W','g2'],m0:['Memory 1','M','g2'],m1:['Memory 2','M','g2'],m2:['Memory 3','M','g2'],m3:['Memory 4','M','g2'],
 bp:['Breakpoints','●','g2'],sym:['Symbols','S','g2'],serial:['Serial Monitor','⇄','g3'],i2c:['I²C Monitor','I','g3'],dma:['DMA','D','g3'],build:['Build Output','B','g3'],
 u0:[null,'U','g1'],u1:[null,'U','g1'],u2:[null,'U','g1'],u3:[null,'U','g1']};   // u<k>: UART k of the board (its name from the board)
const DWG=['g1','g2','g3'],DWB={g1:'dp',g2:'drp',g3:'dxp'},DWT={g1:'dwt1',g2:'dwt2',g3:'dwt3'},DWC={g1:'dl',g2:'dr',g3:'dx'};
const dwPane=id=>$(/^(stack|w1|w2|m\d|bp|sym)$/.test(id)?'dr-'+id:'p-'+id);
const dwTitle=id=>/^u\d$/.test(id)?uartName(+id[1]):DWD[id][0];
const dwValid=id=>!!DWD[id]&&(!/^u\d$/.test(id)||+id[1]<(BRD.utx||[]).length)&&(id!=='dma'||BRD.id==='lpc1768');
const SV_T={per:['Peripherals in use','●'],nvic:['NVIC','N'],scb:['System Control and Configuration','S'],systick:['SysTick','T'],fault:['Fault Reports','!'],mpu:['MPU','M']};
const svTitle=t=>/^p:/.test(t)?t.slice(2):(SV_T[t]||[t])[0],svIcon=t=>/^p:/.test(t)?t[2]:(SV_T[t]||['','•'])[1];
function dwDefault(){return{G:{g1:['cmd','u0','itm'],g2:['stack','w1','m0','bp'],g3:['serial','i2c']},A:{g1:'cmd',g2:'stack',g3:'serial'},x:{reg:0,dis:0,circ:0},sv:['per','nvic'],svA:'per',tb:1,sb:1,pwu:1}}
let DW=Object.assign(dwDefault(),{on:false,sig:null,t1:0});
function dwLoad(){let j=null;try{j=JSON.parse(localStorage.getItem('pf-dbg-ui')||'null')}catch(e){}const d=dwDefault();
 if(j&&j.G&&j.A&&j.x){for(const k of Object.keys(d))if(j[k]!==undefined)DW[k]=j[k]}else Object.assign(DW,d);dwFix()}
function dwSave(){try{localStorage.setItem('pf-dbg-ui',JSON.stringify({G:DW.G,A:DW.A,x:DW.x,sv:DW.sv,svA:DW.svA,tb:DW.tb,sb:DW.sb,pwu:DW.pwu}))}catch(e){}}
// a saved layout may name windows this board has not (UART #4 on the Blue Pill, DMA off the LPC1768): they are left out
function dwFix(){const seen=new Set();for(const g of DWG){DW.G[g]=(Array.isArray(DW.G[g])?DW.G[g]:[]).filter(id=>dwValid(id)&&!seen.has(id)&&seen.add(id));if(!DW.G[g].includes(DW.A[g]))DW.A[g]=DW.G[g][0]||null}
 DW.x=Object.assign({reg:0,dis:0,circ:0},DW.x);DW.sv=(Array.isArray(DW.sv)?DW.sv:[]).filter(t=>SV_T[t]||/^p:\w+$/.test(t));if(!DW.sv.includes(DW.svA))DW.svA=DW.sv[0]||null;HW.tab=DW.svA}
const dwGroupOf=id=>DWG.find(g=>DW.G[g].includes(id))||null;
// is window id on screen: its tab chosen in its group, not covered by a signal screen, the panel open
function dwVis(id){if(!DW.on)return false;const g=dwGroupOf(id);return!!g&&DW.A[g]===id&&!(g==='g3'&&DW.sig)&&!$('dock').classList.contains('min')}
const dwSvOn=()=>DW.on&&DW.sv.length>0;
// ---- entering and leaving
function dwEnter(sig){dwLoad();DW.on=true;dwOn=true;DW.sig=sig||null;DW.t1=simNow();for(let k=0;k<4;k++){DWU.raw[k]=[];DWU.dirty[k]=1;DWU.note[k]=''}
 const tb=$('dxtabs');tb.insertBefore(document.querySelector('.sgw'),tb.querySelector('.sp'));const st=$('status');st.insertBefore($('zmDock'),$('stRun'));st.insertBefore($('dmin'),$('stRun'));for(const id of['logic','scope'])$('dxp').appendChild($('p-'+id));   // (the panel's text size and collapse buttons go in the status bar)
 $('dmNote').textContent='Debug session · '+BRD.status.split(' · ')[0]+' ('+BRD.name+') · simulated';
 dwRender();const tall=!!DW.sig;$('dock').classList.toggle('tall',tall);for(const g of DWG)if(DW.A[g])dwDraw(DW.A[g]);relayout()}
function dwLeave(){if(!DW.on)return;dmClose();dwSave();const g3=DW.A.g3,sig=DW.sig;DW.on=false;dwOn=false;DW.sig=null;
 for(const p of document.querySelectorAll('#dp>.dpane,#drp>.dpane,#dxp>.dpane')){const home=$(p.id.startsWith('dr-')?'drp':'dp');if(p.parentElement!==home)home.appendChild(p)}
 const tb=$('dtabs'),gx=tb.querySelector('.dgx');tb.insertBefore(document.querySelector('.sgw'),tb.querySelector('.sp'));tb.insertBefore($('zmDock'),gx);tb.insertBefore($('dmin'),gx);
 for(const g of DWG)$(DWC[g]).classList.remove('dwempty');const dk=$('dock');dk.classList.remove('dwnone');
 document.body.classList.remove('dw-x-reg','dw-x-dis','dw-x-circ','dw-x-sv','dw-notb','dw-nosb');
 setDock(sig||(dkPlain(g3)?g3:'serial'));relayout()}
// ---- placing the windows: each group's panes in its body, its tabs, its chosen window; groups with no window are hidden
function dwRender(){if(!DW.on)return;let any=false;
 for(const g of DWG){const body=$(DWB[g]),L=DW.G[g],sg=g==='g3'&&DW.sig;
  for(const id of L){const p=dwPane(id);if(p&&p.parentElement!==body)body.appendChild(p)}
  const act=sg?'p-'+DW.sig:L.includes(DW.A[g])?dwPane(DW.A[g]).id:null;
  for(const p of body.children)if(p.classList.contains('dpane'))p.classList.toggle('a',p.id===act);
  $(DWT[g]).innerHTML=L.map(id=>{const on=!sg&&DW.A[g]===id,t=escH(dwTitle(id));return'<button type="button" class="dwtab'+(on?' a':'')+'" data-w="'+id+'" draggable="true" role="tab" aria-selected="'+on+'" title="'+t+' · drag the tab to another group to move it"><i class="wi">'+escH(DWD[id][1])+'</i>'+t+'<span class="twx" data-twx="'+id+'" role="button" title="Close '+t+'" aria-label="Close '+t+'">✕</span></button>'}).join('');
  const empty=!L.length&&!sg;$(DWC[g]).classList.toggle('dwempty',empty);if(!empty)any=true;dwTabInView($(DWT[g]))}
 const dk=$('dock');dk.classList.toggle('dwnone',!any);dk.classList.toggle('tall',!!DW.sig);if(!DW.sig)dk.classList.remove('full');
 const sb=$('sgBtn');if(sb)sb.classList.toggle('a',!!DW.sig);
 const b=document.body;for(const k of['reg','dis','circ'])b.classList.toggle('dw-x-'+k,!!DW.x[k]);b.classList.toggle('dw-x-sv',!DW.sv.length);b.classList.toggle('dw-notb',!DW.tb);b.classList.toggle('dw-nosb',!DW.sb);
 dwSvTabs();dwStatus();dwSave()}
// what a window shows when it comes on screen
function dwDraw(id){if(!DBG.on)return;
 if(/^u\d$/.test(id))dwUartShow(+id[1]);else if(id==='i2c')i2cMonDraw();else if(id==='dma')dmaDraw();else if(id==='cmd')dxCmdShow();
 else if(id==='itm')DX.itmDirty=true;else if(id==='sym'){$('symList').dataset.done='';srcShow()}else if(/^(stack|w1|w2)$/.test(id))srcShow();else if(/^m\d$/.test(id))hwShow();
 else if(id==='bp')$('bpList').innerHTML=dbgBpHtml();else if(id==='mmap')$('p-mmap').innerHTML=dxMmapHtml();else if(id==='tbox')dxTboxShow();
 dxShow();if(id==='sysa')setTimeout(saDraw,30)}
// open (in its own group if it is closed) and show a window
function dwAct(id){if(!DW.on||!dwValid(id))return;let g=dwGroupOf(id);if(!g){g=DWD[id][2];DW.G[g].push(id)}DW.A[g]=id;
 if(g==='g3'&&DW.sig){sgFull(false);DW.sig=null}if(!/^(logic|scope)$/.test(id))dockT=dkPlain(id)?id:dockT;dwRender();dwDraw(id);relayout()}
function dwClose(id){const g=dwGroupOf(id);if(!g)return;const L=DW.G[g],i=L.indexOf(id);L.splice(i,1);if(DW.A[g]===id)DW.A[g]=L[Math.min(i,L.length-1)]||null;dwRender();if(DW.A[g])dwDraw(DW.A[g]);dxShow();relayout()}
const dwToggle=id=>dwGroupOf(id)?dwClose(id):dwAct(id);
// a tab dropped on another group moves there (before the tab it was dropped on, or at the end)
function dwMove(id,g,before){const og=dwGroupOf(id);if(!og||!DW.G[g]||(og===g&&before===id))return;const L=DW.G[og];L.splice(L.indexOf(id),1);if(DW.A[og]===id)DW.A[og]=L[0]||null;
 const T=DW.G[g],i=before?T.indexOf(before):-1;if(i>=0)T.splice(i,0,id);else T.push(id);DW.A[g]=id;if(g==='g3'&&DW.sig){sgFull(false);DW.sig=null}dwRender();dwDraw(id);if(DW.A[og])dwDraw(DW.A[og]);relayout()}
// setDock while debugging (layout.js): signal screens open in the third group; other windows open where they belong
function dwSetDock(d){if(d==='logic'||d==='scope'){if(!DW.sig)sgPrev=DW.A.g3||'serial';DW.sig=d;dockT=d;dwRender();
  if(d==='logic')setTimeout(()=>{if(!laFitted&&(run||simT>0))laAutoFit();else laDraw()},30);else setTimeout(()=>scDraw(true),30);return true}
 if(dwValid(d))dwAct(d);return true}
function dwSigClose(){if(!DW.sig)return;sgFull(false);DW.sig=null;dwRender();if(DW.A.g3)dwDraw(DW.A.g3);relayout()}
// the windows of the top row: Registers, Disassembly, Circuit
function dwTop(k){DW.x[k]=DW.x[k]?0:1;dwRender();if(!DW.x[k]&&DBG.on)dbgShow();relayout();if(k==='circ')setTimeout(()=>{if(typeof czAuto=='function')czAuto();draw()},40)}
function dwResetView(){const d=dwDefault();for(const k of Object.keys(d))DW[k]=d[k];dwFix();if(DW.sig){sgFull(false);DW.sig=null}dwRender();for(const g of DWG)if(DW.A[g])dwDraw(DW.A[g]);if(DBG.on)dbgShow();relayout()}
// ---- System Viewer windows (under the circuit)
// the chosen tab scrolled into sight in its tab strip
function dwTabInView(t){const a=t&&t.querySelector('.dwtab.a');if(!a)return;const r=a.getBoundingClientRect(),q=t.getBoundingClientRect();if(r.left<q.left)t.scrollLeft-=q.left-r.left;else if(r.right>q.right)t.scrollLeft+=r.right-q.right}
function dwSvTabs(){const t=$('hwtabs');if(!t)return;t.innerHTML=DW.sv.map(id=>{const on=id===DW.svA,n=escH(svTitle(id));return'<button type="button" class="dwtab'+(on?' a':'')+'" data-hw="'+escH(id)+'" role="tab" aria-selected="'+on+'"><i class="wi">'+escH(svIcon(id))+'</i>'+n+'<span class="twx" data-svx="'+escH(id)+'" role="button" title="Close '+n+'" aria-label="Close '+n+'">✕</span></button>'}).join('');dwTabInView(t)}
function dwSvShow(id){if(!DW.sv.includes(id))DW.sv.push(id);DW.svA=HW.tab=id;if(!DW.on)return;dwRender();hwShow();relayout()}
function dwSvClose(id){const i=DW.sv.indexOf(id);if(i<0)return;DW.sv.splice(i,1);if(DW.svA===id)DW.svA=DW.sv[Math.min(i,DW.sv.length-1)]||null;HW.tab=DW.svA;dwRender();hwShow();relayout()}
const dwSvToggle=id=>DW.sv.includes(id)?dwSvClose(id):dwSvShow(id);
$('hwtabs').addEventListener('click',e=>{const x=e.target.closest('[data-svx]');if(x){dwSvClose(x.dataset.svx);return}const b=e.target.closest('.dwtab[data-hw]');if(b)dwSvShow(b.dataset.hw)});
// ---- the bottom groups' tabs: click, ✕, drag to another group; the group's ✕ closes the window shown
for(const g of DWG){const c=$(DWC[g]),tb=$(DWT[g]);
 tb.addEventListener('click',e=>{const x=e.target.closest('[data-twx]');if(x){dwClose(x.dataset.twx);return}const b=e.target.closest('.dwtab[data-w]');if(b)dwAct(b.dataset.w)});
 tb.addEventListener('dragstart',e=>{const b=e.target.closest('.dwtab[data-w]');if(!b)return;e.dataTransfer.setData('text/plain','pfw:'+b.dataset.w);e.dataTransfer.effectAllowed='move';b.classList.add('drag')});
 tb.addEventListener('dragend',e=>{const b=e.target.closest('.dwtab');if(b)b.classList.remove('drag');document.querySelectorAll('.dwdrop').forEach(x=>x.classList.remove('dwdrop'))});
 c.addEventListener('dragover',e=>{if(!DW.on)return;e.preventDefault();e.dataTransfer.dropEffect='move';c.classList.add('dwdrop')});
 c.addEventListener('dragleave',e=>{if(!c.contains(e.relatedTarget))c.classList.remove('dwdrop')});
 c.addEventListener('drop',e=>{c.classList.remove('dwdrop');const t=e.dataTransfer.getData('text/plain');if(!/^pfw:/.test(t))return;e.preventDefault();const on=e.target.closest('.dwtab[data-w]');dwMove(t.slice(4),g,on?on.dataset.w:null)})}
document.querySelectorAll('.dgx[data-gx]').forEach(b=>b.onclick=()=>{const g=b.dataset.gx;if(g==='g3'&&DW.sig)dwSigClose();else if(DW.A[g])dwClose(DW.A[g])});
document.querySelectorAll('.dwx[data-wx]').forEach(b=>b.onclick=()=>dwTop(b.dataset.wx));
// ---- UART windows: the characters a UART sends, exactly as the chip sends them (no baud rate to match: like Keil's UART windows);
// text typed there goes to that UART's receiver one character time apart at the UART's own rate and format
const DWU={raw:[[],[],[],[]],dirty:[0,0,0,0],fmt:['t','t','t','t'],note:['','','','']};
function dwUartTx(k,c,fmt){const r=DWU.raw[k];if(!r)return;r.push(c&((1<<(fmtOf(fmt).n||8))-1));if(r.length>60000)r.splice(0,20000);DWU.dirty[k]=1}
function dwUartInfo(k){if(!M||!M.uartBit)return'';const bc=M.uartBit(k);if(!bc)return uartName(k)+' is not set up yet (not enabled, no clock or no baud rate)';const f=M.uartFmt?fmtOf(M.uartFmt(k)):fmtOf('8N1');
 return uartName(k)+' · '+(M.sysclk()/bc).toFixed(0)+' baud · '+fmtName(f)+(UTX&&UTX[k]?' · TX pin '+UTX[k]:'')}
function dwUartShow(k){const o=$('uOut'+k);if(!o)return;const r=DWU.raw[k];DWU.dirty[k]=0;$('uInfo'+k).textContent=dwUartInfo(k)+(DWU.note[k]?' · '+DWU.note[k]:'');
 const L=r.length>20000?r.slice(-20000):r;let h='';
 if(DWU.fmt[k]==='h'){for(let i=0;i<L.length;i++)h+=L[i].toString(16).toUpperCase().padStart(2,'0')+((i&15)==15?'\n':' ')}
 else for(const c of L)h+=c===10?'\n':c===13?'':c===9?'\t':c>=32&&c<127?(c===60?'&lt;':c===62?'&gt;':c===38?'&amp;':String.fromCharCode(c)):'<span class="ux" title="a character that cannot be shown: its value">&lt;'+c.toString(16).toUpperCase().padStart(2,'0')+'&gt;</span>';
 o.innerHTML=h||'<span class="mu">Nothing sent yet.</span>';o.scrollTop=o.scrollHeight;
 const i=$('uIn'+k);if(i)i.placeholder='Type, then Enter: the text and a newline go to '+uartName(k)+'\'s receiver'}
function dwUartSend(k,text){if(!M||!run){DWU.note[k]='start the program first: it receives what you send';dwUartShow(k);return}const bc=M.uartBit?M.uartBit(k):0;
 if(!bc){DWU.note[k]=uartName(k)+' is not set up to receive, so the characters are lost';dwUartShow(k);return}DWU.note[k]='';
 const f=M.uartFmt?fmtOf(M.uartFmt(k)):fmtOf('8N1'),len=fBits(f)*bc,start=M.cy,at=M.schedRT||M.schedExt||M.sched;
 [...text].forEach((ch,i)=>{const c=ch.charCodeAt(0)&((1<<f.n)-1);at(start+Math.max(1,Math.round((i+1)*len)),()=>{if(M)M.rxByte(k,c,f.par!='N'?parBit(c,f.n,f.par):undefined)})});dwUartShow(k)}
for(let k=0;k<4;k++){$('uIn'+k).addEventListener('keydown',e=>{if(e.key==='Enter'){const v=e.target.value;e.target.value='';dwUartSend(k,v+'\n');e.preventDefault()}});
 $('p-u'+k).addEventListener('change',e=>{if(e.target.classList.contains('uFmt')){DWU.fmt[k]=e.target.value;dwUartShow(k)}});
 $('p-u'+k).addEventListener('click',e=>{if(e.target.classList.contains('uClr')){DWU.raw[k]=[];dwUartShow(k)}})}
// ---- the status bar: stopwatch t1 (click resets it), the cursor's line and column, Periodic Window Update
function dwStatus(){if(!DW.on)return;$('stT1').textContent='t1: '+Math.max(0,simNow()-DW.t1).toFixed(8)+' sec';const ta=$('code'),i=ta.selectionStart||0,v=ta.value;
 $('stLC').textContent='L:'+(v.slice(0,i).split('\n').length)+' C:'+(i-v.lastIndexOf('\n',i-1));$('stPwu').textContent='Periodic window update: '+(DW.pwu?'on':'off')}
$('stT1').onclick=()=>{DW.t1=simNow();dwStatus()};
['keyup','click','select'].forEach(ev=>$('code').addEventListener(ev,()=>{if(DW.on)dwStatus()}));
setInterval(()=>{if(!DW.on)return;dwStatus();for(let k=0;k<4;k++)if(DWU.dirty[k]&&dwVis('u'+k))dwUartShow(k)},150);
// ---- actions the menus, the toolbar and the keys share
function dwBpHere(){if(!DBG.on)return;if(SRC.focus==='src'&&srcHas()){const ta=$('code');srcBpToggle(ta.value.slice(0,ta.selectionStart).split('\n').length)}else if(DBG.sel!=null)dbgBpToggle(DBG.sel);else log('Put the cursor on a line of code (or select a Disassembly line) first.')}
function dwBpEnHere(){if(!DBG.on)return;let b=null,where='';
 if(SRC.focus==='src'&&srcHas()){const ta=$('code'),ln=ta.value.slice(0,ta.selectionStart).split('\n').length,r=srcBpAddrs(ln);where='line '+ln;b=r&&DBG.bps.find(x=>x.line===r.line)}
 else if(DBG.sel!=null){where=hx8(DBG.sel);b=DBG.bps.find(x=>!x.line&&(!x.kind||x.kind==='exec')&&x.a===DBG.sel)}
 if(!b){log('No breakpoint at '+(where||'the cursor')+'.');return}b.on=!b.on;dxCmdLog((b.on?'BE ':'BD ')+b.id);dbgBpIndex();dbgShow()}
function dwNext(){if(!DBG.on||!DBG.paused)return;DBG.frame=0;DBG.sel=null;DBG.view=0;SRC.focus='src';dbgShow();const F=(SRC.stack||[]).find(x=>!x.marker);if(F&&F.file===srcFile()&&F.line&&srcHas())srcReveal(F.line);srcMarks()}
const dwStepBy=v=>{if(v==='line'&&!srcHas())return;DBG.stepBy=v;srcShow()};
$('dbNext').onclick=dwNext;$('dbBp').onclick=dwBpHere;
// ---- the menus. An item: {t: text, ic: icon, k: key, on: ticked (true / false; radio: a dot), dis, run, sub: () => items, nt: note}; {hr}; {hd: heading}
function dwMenu(m){const P=DBG.paused,R=DBG.on&&!DBG.paused,sh=srcHas(),bld=!!(FW&&FW.src!=null&&CAN),op=id=>!!dwGroupOf(id);
 const W=(id,t)=>({t:t||dwTitle(id),on:op(id),run:()=>dwToggle(id)});
 if(m==='debug')return[{t:'Start/Stop Debug Session',ic:'⏻',k:'Ctrl+F5',run:()=>DBG.on?dbgStop():dbgStart()},{t:'Reset CPU',ic:'↺',dis:!DBG.on,run:uiReset},{hr:1},
  {t:'Run',ic:'▶',k:'F5',dis:!P,run:uiCont},{t:'Stop',ic:'■',dis:!R,run:uiBreak},{t:'Step',ic:'↓',k:'F11',dis:!P,run:uiInto},{t:'Step Over',ic:'↷',k:'F10',dis:!P,run:uiOver},
  {t:'Step Out',ic:'↑',k:'Ctrl+F11',dis:!P,run:uiOut},{t:'Run to Cursor Line',ic:'⇥',k:'Ctrl+F10',dis:!P,run:uiCur},{t:'Show Next Statement',ic:'→',dis:!P,run:dwNext},{hr:1},
  {t:'Breakpoints…',ic:'◉',k:'Ctrl+B',run:()=>dwAct('bp')},{t:'Insert/Remove Breakpoint',ic:'●',k:'F9',run:dwBpHere},{t:'Enable/Disable Breakpoint',ic:'◐',k:'Ctrl+F9',run:dwBpEnHere},
  {t:'Disable All Breakpoints',ic:'○',dis:!DBG.bps.some(b=>b.on),run:()=>dxCmd('BD *')},{t:'Kill All Breakpoints',ic:'✕',k:'Ctrl+Shift+F9',dis:!DBG.bps.length,run:()=>dxCmd('BK *')},{hr:1},{t:'Memory Map…',ic:'▥',run:()=>dwAct('mmap')},{t:'Debug Settings…',ic:'⚙',run:dwSettings},{hr:1},
  {hd:'Step by'},{t:'C line',radio:1,on:DBG.stepBy==='line',dis:!sh,run:()=>dwStepBy('line')},{t:'Instruction',radio:1,on:DBG.stepBy==='inst',run:()=>dwStepBy('inst')},{hr:1},
  {hd:'Debug build (starts the session again)'},{t:'All variables (-O0)',radio:1,on:DBG.opt==='O0',dis:!bld,run:()=>srcSetOpt('O0')},{t:'Like Run (-Os)',radio:1,on:DBG.opt==='Os',dis:!bld,run:()=>srcSetOpt('Os')}];
 if(m==='per'){const mpu=M&&((M.peek(0xE000ED90)>>>8)&255);return[{t:'System Viewer',ic:'▦',sub:dwSvMenu},{t:'Peripherals in use',on:DW.sv.includes('per'),run:()=>dwSvToggle('per')},{hr:1},{hd:'Core Peripherals'},
  {t:'Nested Vectored Interrupt Controller',on:DW.sv.includes('nvic'),run:()=>dwSvToggle('nvic')},{t:'System Control and Configuration',on:DW.sv.includes('scb'),run:()=>dwSvToggle('scb')},
  {t:'System Tick Timer',on:DW.sv.includes('systick'),run:()=>dwSvToggle('systick')},{t:'Fault Reports',on:DW.sv.includes('fault'),run:()=>dwSvToggle('fault')},
  {t:'Memory Protection Unit',on:DW.sv.includes('mpu'),nt:mpu===0?'none on this chip':'',run:()=>dwSvToggle('mpu')}]}
 if(m==='view'){const U=[...Array((BRD.utx||[]).length).keys()].sort((a,b)=>uartName(a).localeCompare(uartName(b),'en',{numeric:true})).map(k=>W('u'+k,uartName(k)+' window'));
  return[{t:'Status Bar',on:!!DW.sb,run:()=>{DW.sb=DW.sb?0:1;dwRender();relayout()}},{t:'Toolbar',on:!!DW.tb,run:()=>{DW.tb=DW.tb?0:1;dwRender();relayout()}},{hr:1},
  W('cmd','Command Window'),{t:'Disassembly Window',on:!DW.x.dis,run:()=>dwTop('dis')},W('sym','Symbols Window'),{t:'Registers Window',on:!DW.x.reg,run:()=>dwTop('reg')},W('stack','Call Stack Window'),W('bp','Breakpoints Window'),
  {t:'Watch Windows',sub:()=>[W('w1'),W('w2')]},{t:'Memory Windows',sub:()=>['m0','m1','m2','m3'].map(id=>W(id))},{t:'Serial Windows',sub:()=>U.concat([W('itm')])},
  {t:'Analysis Windows',sub:()=>[{t:'Logic Analyzer',on:DW.sig==='logic',run:()=>DW.sig==='logic'?dwSigClose():sgShow('la')},W('perf'),W('cov'),{t:'Execution Profiling',on:!!DX.prof,nt:'time and count per line',run:dxProfToggle},W('sysa')]},{t:'Trace',sub:()=>[W('trace'),W('texc')]},{t:'System Viewer',sub:dwSvMenu},W('tbox','Toolbox Window'),{hr:1},
  {t:'Circuit',on:!DW.x.circ,run:()=>dwTop('circ')},W('serial'),W('i2c'),...(dwValid('dma')?[W('dma')]:[]),W('build'),{hr:1},
  {t:'Periodic Window Update',on:!!DW.pwu,run:()=>{DW.pwu=DW.pwu?0:1;dwRender();if(DW.pwu&&DBG.on)dbgShow()}}]}
 if(m==='win'){const open=DWG.flatMap(g=>DW.G[g]).map(id=>({t:dwTitle(id),on:dwVis(id),run:()=>dwAct(id)}));
  return[{t:'Reset View to Defaults',ic:'↺',run:dwResetView},{hr:1},{hd:'Layout'},{t:'Code and Circuit',radio:1,on:view==='split',run:()=>setView('split')},{t:'Code only',radio:1,on:view==='code',run:()=>setView('code')},{t:'Circuit only',radio:1,on:view==='circuit',run:()=>setView('circuit')},
  {hr:1},{hd:'Windows in the bottom panel'},...(open.length?open:[{t:'none open (View opens them)',dis:1}])]}
 if(m==='help')return[{t:'Keyboard Shortcuts',ic:'⌨',run:dwKeys},{t:'Debugger Commands',ic:'>',run:()=>{dwAct('cmd');dxCmd('HELP')}},{t:'About the Debugger',ic:'?',run:dwAbout}];
 return[]}
// System Viewer: every peripheral of the chip from its SVD file, those with a number grouped (TIM1 … TIM4)
function dwSvMenu(){const j=hwSvd();if(!j)return[{t:HW.load[hwChip()]==='err'?'The register descriptions could not be loaded':'Loading the register descriptions…',dis:1}];
 const it=p=>({t:p.n,on:DW.sv.includes('p:'+p.n),nt:M&&!M.mapped(p.b)?'not simulated':'',run:()=>dwSvToggle('p:'+p.n)});
 const by=new Map();for(const p of j.p){const b=p.n.replace(/\d+$/,'');if(!by.has(b))by.set(b,[]);by.get(b).push(p)}
 const out=[{hd:BRD.status.split(' · ')[0]}];for(const [b,L] of[...by].sort((x,y)=>x[0].localeCompare(y[0]))){if(L.length===1||b===''){L.forEach(p=>out.push(it(p)));continue}
  L.sort((x,y)=>x.n.localeCompare(y.n,'en',{numeric:true}));out.push({t:L.length>2?L[0].n+' … '+L[L.length-1].n:L.map(p=>p.n).join(', '),sub:()=>L.map(it)})}
 return out}
const DM={open:null,stack:[],hov:null};
function dmItemHtml(it,i){if(it.hr)return'<div class="dmhr" role="separator"></div>';if(it.hd)return'<div class="dmhd">'+escH(it.hd)+'</div>';
 const role=it.on===undefined?'menuitem':it.radio?'menuitemradio':'menuitemcheckbox';
 return'<button type="button" class="dmi" role="'+role+'" data-i="'+i+'"'+(it.on!==undefined?' aria-checked="'+!!it.on+'"':'')+(it.sub?' aria-haspopup="menu"':'')+(it.dis?' disabled':'')+'><span class="ic">'+(it.on===true?(it.radio?'●':'✓'):it.on===false?'':escH(it.ic||''))+'</span><span class="lb">'+escH(it.t)+'</span>'
  +(it.nt?'<span class="nt">'+escH(it.nt)+'</span>':'')+(it.sub?'<span class="sub">▸</span>':it.k?'<span class="sc">'+escH(it.k)+'</span>':'')+'</button>'}
// a menu panel at level n (0 = the menu, 1+ = submenus); deeper panels close
function dmPanel(items,x,y,n,flipX){while(DM.stack.length>n)DM.stack.pop().el.remove();const el=document.createElement('div');el.className='dmd';el.setAttribute('role','menu');
 el.innerHTML=items.map(dmItemHtml).join('');document.body.appendChild(el);const w=el.offsetWidth,h=el.offsetHeight;
 let l=x;if(l+w>innerWidth-8)l=flipX!=null?Math.max(8,flipX-w):Math.max(8,innerWidth-w-8);el.style.left=l+'px';el.style.top=Math.max(8,Math.min(y,innerHeight-h-8))+'px';
 const P={el,items,n};DM.stack.push(P);
 el.addEventListener('click',e=>{const b=e.target.closest('.dmi');if(!b||b.disabled)return;dmChoose(P,+b.dataset.i,b)});
 el.addEventListener('mousemove',e=>{const b=e.target.closest('.dmi');if(!b||b.classList.contains('hov'))return;dmHover(P,b);clearTimeout(DM.t);
  const it=P.items[+b.dataset.i];DM.t=setTimeout(()=>{if(it.sub&&!b.disabled)dmSub(P,b);else while(DM.stack.length>P.n+1)DM.stack.pop().el.remove()},160)});
 return P}
function dmHover(P,b){P.el.querySelectorAll('.dmi.hov').forEach(x=>x.classList.remove('hov'));if(b){b.classList.add('hov');b.focus({preventScroll:true})}}
function dmSub(P,b){const it=P.items[+b.dataset.i];if(!it.sub)return null;const r=b.getBoundingClientRect();return dmPanel(it.sub(),r.right-2,r.top-6,P.n+1,r.left+2)}
function dmChoose(P,i,b){const it=P.items[i];if(!it||it.dis)return;if(it.sub){const S=dmSub(P,b);if(S){const f=S.el.querySelector('.dmi:not(:disabled)');dmHover(S,f)}return}dmClose();const a=document.activeElement;if(a&&a.closest&&a.closest('.dm'))a.blur();it.run&&it.run()}
function dmOpen(m,kb){dmClose();const b=document.querySelector('.dm[data-m="'+m+'"]');if(!b||!DBG.on)return;DM.open=m;b.classList.add('open');b.setAttribute('aria-expanded','true');
 const r=b.getBoundingClientRect(),P=dmPanel(dwMenu(m),r.left,r.bottom+4,0);if(kb)dmHover(P,P.el.querySelector('.dmi:not(:disabled)'))}
function dmClose(){clearTimeout(DM.t);while(DM.stack.length)DM.stack.pop().el.remove();document.querySelectorAll('.dm.open').forEach(b=>{b.classList.remove('open');b.setAttribute('aria-expanded','false')});DM.open=null}
document.querySelectorAll('.dm[data-m]').forEach(b=>{b.onclick=()=>DM.open===b.dataset.m?dmClose():dmOpen(b.dataset.m);b.onmouseenter=()=>{if(DM.open&&DM.open!==b.dataset.m)dmOpen(b.dataset.m)}});
addEventListener('pointerdown',e=>{if(DM.open&&!e.target.closest('.dmd')&&!e.target.closest('.dm'))dmClose()},true);
addEventListener('resize',()=>{if(DM.open)dmClose()});
const DMK=['debug','per','view','win','help'];
function dmKey(e){const k=e.key,P=DM.stack[DM.stack.length-1];if(!P)return false;const bs=[...P.el.querySelectorAll('.dmi:not(:disabled)')],cur=P.el.querySelector('.dmi.hov'),i=bs.indexOf(cur);
 if(k==='Escape'){if(DM.stack.length>1){DM.stack.pop().el.remove();const T=DM.stack[DM.stack.length-1];dmHover(T,T.el.querySelector('.dmi.hov'))}else{const m=DM.open;dmClose();const b=document.querySelector('.dm[data-m="'+m+'"]');if(b)b.focus()}return true}
 if(k==='ArrowDown'||k==='ArrowUp'){if(bs.length)dmHover(P,bs[(i+(k==='ArrowDown'?1:-1)+bs.length)%bs.length]);return true}
 if(k==='ArrowRight'){if(cur&&P.items[+cur.dataset.i].sub){const S=dmSub(P,cur);if(S)dmHover(S,S.el.querySelector('.dmi:not(:disabled)'))}else dmOpen(DMK[(DMK.indexOf(DM.open)+1)%DMK.length],true);return true}
 if(k==='ArrowLeft'){if(DM.stack.length>1){DM.stack.pop().el.remove();const T=DM.stack[DM.stack.length-1];dmHover(T,T.el.querySelector('.dmi.hov'))}else dmOpen(DMK[(DMK.indexOf(DM.open)+DMK.length-1)%DMK.length],true);return true}
 if(k==='Enter'||k===' '){if(cur)dmChoose(P,+cur.dataset.i,cur);return true}
 if(k==='Tab'){dmClose();return false}return true}
// ---- Help: the keys and a short note
function dwDlg(title,html,ic){const d=document.createElement('div');d.className='dwdlg';d.setAttribute('role','dialog');d.setAttribute('aria-label',title);
 d.innerHTML='<div><h3><i class="wi">'+(ic||'?')+'</i>'+escH(title)+'<button type="button" class="dwx" aria-label="Close">✕</button></h3>'+html+'</div>';document.body.appendChild(d);
 const close=()=>{d.remove();removeEventListener('keydown',kd,true)},kd=e=>{if(e.key==='Escape'){e.preventDefault();e.stopPropagation();close()}};
 d.addEventListener('click',e=>{if(e.target===d||e.target.closest('.dwx'))close()});addEventListener('keydown',kd,true);d.querySelector('.dwx').focus()}
function dwKeys(){const K=[['Run, or Stop while running','F5'],['Step (into)','F11'],['Step Over','F10'],['Step Out','Ctrl+F11 · Shift+F11'],['Run to Cursor Line','Ctrl+F10'],['Insert / Remove Breakpoint','F9'],['Enable / Disable Breakpoint','Ctrl+F9'],
  ['Kill All Breakpoints','Ctrl+Shift+F9'],['Breakpoints window','Ctrl+B'],['Stop Debugging','Ctrl+F5'],['Open a menu','Alt + the underlined letter'],['Move in a menu','arrow keys, Enter, Esc'],['Command window: history, complete a name','Up / Down, Tab']];
 dwDlg('Keyboard Shortcuts','<table>'+K.map(([a,b])=>'<tr><td>'+escH(a)+'</td><td>'+b.split(' · ').map(x=>'<kbd>'+escH(x)+'</kbd>').join(' ')+'</td></tr>').join('')+'</table><p>The keys work while debugging, also when the cursor is in the code or a text box.</p>')}
function dwAbout(){dwDlg('About the Debugger','<p>PinForge\'s debugger works like the Keil µVision debugger. Your program runs on the simulated '+escH(BRD.status.split(' · ')[0])+', instruction by instruction.</p>'
 +'<p>Every window reads the simulated chip the way a debug probe does, without disturbing it: a read here never clears a status flag or takes a byte out of a FIFO. A value you change is written to the chip as the probe would write it.</p>'
 +'<p>Close windows with ✕ and bring them back from <b>View</b>. Drag a tab of the bottom panel to another group to move it. <b>Window › Reset View to Defaults</b> puts everything back. The layout is kept for your next debug session.</p>')}
// ---- the keys while debugging (Keil's): menus first, then the shortcuts
addEventListener('keydown',e=>{if(!DBG.on)return;if(DM.open&&dmKey(e)){e.preventDefault();e.stopPropagation();return}
 if(document.querySelector('.dwdlg'))return;const k=e.key,c=e.ctrlKey||e.metaKey,s=e.shiftKey;let f=null;
 if(e.altKey&&!c&&!s&&/^Key[DPVWH]$/.test(e.code)){f=()=>dmOpen({KeyD:'debug',KeyP:'per',KeyV:'view',KeyW:'win',KeyH:'help'}[e.code],true)}
 else if(k==='F5'&&c)f=dbgStop;else if(k==='F5'&&!s)f=DBG.paused?uiCont:uiBreak;
 else if(k==='F10')f=c?uiCur:uiOver;else if(k==='F11')f=c||s?uiOut:uiInto;
 else if(k==='F9')f=c&&s?()=>dxCmd('BK *'):c?dwBpEnHere:dwBpHere;
 else if(c&&!s&&!e.altKey&&(k==='b'||k==='B'))f=()=>dwAct('bp');
 if(f){e.preventDefault();e.stopPropagation();f()}},true);
