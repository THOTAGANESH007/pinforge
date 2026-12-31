// ---------- debugger: Debug runs the program under control, on the same page (approved layout, 17 Dec 2026)
// Stage 1: pause / continue, step by instruction (into, over, out), run to cursor, reset, stop; instruction breakpoints; the registers panel
// (Keil's set: core, banked, system, internal); the Disassembly window; cycles and time. The run loop is fwTick (firmware.js): while debugging
// it runs dbgLoop, which checks the breakpoints before each instruction and the stepping goal (DBG.until) after it.
// Stage 2 (debugger-src.js): the C source level, from the build's debug information (FW.dbg): line breakpoints and steps, call stack, locals, watches.
let dbgOpt0='O0';try{dbgOpt0=localStorage.getItem('pf-dbg-opt')==='Os'?'Os':'O0'}catch(e){}
const DBG={opt:dbgOpt0,on:false,paused:false,why:'',bps:[],bpm:null,bpr:new Set(),skip:false,until:null,prev:null,view:0,cur:null,sel:null,nid:1,stepBy:'line',ui:0,frame:0};
// ---- reading memory for the windows: flash, its alias, RAM and the RAM banks only (never the bus: a peripheral read has side effects)
function dbgPeek8(a){if(!M)return null;a>>>=0;const c=M.cfg;let o=(a-c.flashBase)>>>0;if(o<M.flash.length)return M.flash[o];
 if(c.flashAlias!=null){o=(a-c.flashAlias)>>>0;if(o<M.flash.length)return M.flash[o]}
 o=(a-c.ramBase)>>>0;if(o<M.ram.length)return M.ram[o];for(const b of M.banks){o=(a-b.base)>>>0;if(o<b.size)return b.data[o]}return null}
const dbgPeek16=a=>{const l=dbgPeek8(a),h=dbgPeek8(a+1);return l==null||h==null?0xFFFF:l|h<<8};
const dbgPeek32=a=>{const b=[0,1,2,3].map(i=>dbgPeek8(a+i));return b.some(x=>x==null)?null:(b[0]|b[1]<<8|b[2]<<16|b[3]<<24)>>>0};
const hx8=v=>'0x'+((v>>>0).toString(16).toUpperCase().padStart(8,'0'));
// ---- breakpoints: one flag per halfword of flash for speed, a set for addresses in RAM
// a breakpoint: {id, a, as (every address it stops at: a C line can have code in several places), file, line (a line breakpoint), on, hits}
const bpAs=b=>b.kind&&b.kind!=='exec'?[]:b.as||[b.a];// (a watchpoint stops on a data access, not at an address of code)
function dbgBpIndex(){const fs=BRD.flashSize;DBG.bpm=new Uint8Array(fs>>1);DBG.bpr=new Set();for(const b of DBG.bps)if(b.on)for(const a of bpAs(b)){const o=(a-BRD.flashBase)>>>0;if(o<fs)DBG.bpm[o>>1]=1;else DBG.bpr.add(a>>>0)};if(M&&typeof dbgWatchInstall=='function')dbgWatchInstall()}
const dbgBpAt=pc=>{const o=(pc-BRD.flashBase)>>>0;return o<BRD.flashSize?DBG.bpm[o>>1]===1:DBG.bpr.has(pc)};
function dbgBpToggle(a){a=(a&~1)>>>0;const i=DBG.bps.findIndex(b=>!b.line&&b.a===a);if(i>=0)DBG.bps.splice(i,1);else DBG.bps.push({id:DBG.nid++,a,on:true,hits:0});dbgBpIndex();dbgShow()}
// ---- the run loop while debugging (called by fwTick)
const dbgSP=()=>M.r[13]>>>0;
// a return or a call, for step out: decided on the instruction about to run; whether it really branched is seen after it
function dbgKind(pc){const h=dbgPeek16(pc);if(h==0x4770||h==0x46F7||(h&0xFF00)==0xBD00)return'ret';if((h&0xFF87)==0x4780)return'call';
 if((h>>11)>=0x1D){const h2=dbgPeek16(pc+2);if(h==0xE8BD&&(h2&0x8000))return'ret';if(h==0xF85D&&h2==0xFB04)return'ret';if((h&0xF800)==0xF000&&(h2&0xD000)==0xD000)return'call'}return null}
function dbgLoop(want,w0){let n=0;const u=DBG.until;
 while(M.cy-tickC0<want&&!M.halted){const pc=M.r[15]>>>0;
  if(!DBG.skip&&!M.sleeping&&!M.locked&&dbgBpAt(pc)){const b=DBG.bps.find(x=>x.on&&bpAs(x).includes(pc));if(b&&dbgBpTest(b)){dbgPause('Breakpoint '+b.id+(b.line?' at line '+b.line:' at '+dbgWhere(pc)));return}}
  DBG.skip=false;
  const lvl=M.act.length,k=u&&u.kind=='out'&&lvl==u.lvl?dbgKind(pc):null,lc=u&&u.kind=='line'&&lvl==u.lvl&&!u.ret?dbgKind(pc):null,cy0=M.cy,s0=DX.col?simNow():0,aw=!M.sleeping&&!M.locked,it0=M.it;M.step();
  if(DX.col)dxCollect(pc,cy0,s0,lvl,aw,it0);
  if(DBG.wpHit){const h=DBG.wpHit;DBG.wpHit=null;if(dbgBpTest(h.b)){const D=srcD();dbgPause('Watchpoint '+h.b.id+': '+h.b.expr+' '+(h.w?'written':'read')+' by the instruction at '+dbgWhere(pc));return}}
  // a fault stops the program where the fault handler starts (the Core window says why), as a fault breakpoint does in an IDE
  if(M.lastFault&&M.lastFault!==DBG.fault){const F=DBG.fault=M.lastFault;dwSvShow('fault');dbgPause((F.lockup?'Lockup':F.e===3?'HardFault':HW_EXC[F.e]||'Fault')+': '+F.what+' at '+dbgWhere(F.ret));return}
  if(u){const awake=!M.sleeping&&!M.locked;
   if(u.kind=='inst'&&awake){dbgPause('Step');return}
   if(u.kind=='addr'&&awake&&(M.r[15]>>>0)===u.addr&&dbgSP()>=u.sp&&M.act.length<=u.lvl){dbgPause(u.why);return}
   if(u.kind=='out'){if(k&&(M.r[15]>>>0)!==(pc+(dbgPeek16(pc)>>11>=0x1D?4:2))>>>0){if(k=='call')u.depth++;else u.depth--}
    if((u.depth<0&&M.act.length==u.lvl)||M.act.length<u.lvl){dbgPause('Step out');return}}
   if(u.kind=='addrs'&&awake&&u.set.has(M.r[15]>>>0)){dbgPause(u.why);return}
   if(u.kind=='line'&&awake&&srcStepDone(u,pc,lc)){dbgPause(u.why);return}}
  if(!(++n&1023)){M.setPin();if(performance.now()-w0>8)break}}}
function dbgPause(why){DBG.paused=true;DBG.why=why;DBG.until=null}
// ---- commands
async function dbgStart(o){if(DBG.on||building)return;if(run)stopSim();if(!FW||!FW.bytes){blog('Nothing to debug: load an example or build your program first.',true);setDock('build');return}
 // the C source level needs the build's debug information: Debug builds first when the source changed or the program has none (a prebuilt example)
 // (the debug build: -O0 keeps every variable visible, -Os is the same program as Run; the Build switch in the debug toolbar chooses)
 if(FW.src!=null&&CAN&&(FW.dirty||!FW.dbg||(FW.opt||'Os')!==DBG.opt)){const f0=FW;await doBuild(DBG.opt);if(FW!==f0||DBG.on||!FW.bytes)return;if(FW.dirty){setDock('build');return}}
 if(FW.dirty){blog('Source changed since the last build — press Build first.',false);setDock('build');chips();return}
 DBG.on=true;DBG.paused=true;DBG.fault=null;DBG.why='Reset: stopped at the first instruction';DBG.until=null;DBG.skip=false;DBG.prev=null;DBG.view=0;DBG.cur=null;DBG.bps.forEach(b=>b.hits=0);
 bootFw();if(!run){DBG.on=false;return}srcStart();dxStart();dwEnter(dockT=='logic'||dockT=='scope'?dockT:null);   // the windows as they were last time (debugger-ui.js); a signal screen that is open stays open
 document.body.classList.add('dbg');$('code').readOnly=true;
 // with the C source, the program first runs to main() (Keil's "Run to main()"); without it, it stays on the first instruction
 const mf=!(o&&o.reset)&&dbgToMain&&srcHas()?FW.dbg.funcs.find(f=>f.name==='main'):null,ma=mf?srcPostPrologue(mf):null;   // (Debug Settings: Run to main())
 log('Debugging '+FW.name+': '+(ma!=null?'running to main().':'paused at reset.')+' F5 runs, F10 / F11 step.'+(srcHas()?' Click the code margin for a breakpoint.':FW.src!=null?' No debug information in this build: steps go by instruction.':''));
 if(ma!=null)dbgGo({kind:'addrs',set:new Set([ma]),why:'Run to main()'});else dbgShow()}
function dbgEnd(){if(!DBG.on)return;DBG.on=false;DBG.paused=false;DBG.until=null;document.body.classList.remove('dbg');
 dwLeave();   // the bottom panel shows one tab again
 $('code').readOnly=!codeEditable();srcMarks();srcTip(null)}
function dbgGo(until){if(!DBG.on||!run)return;DBG.until=until||null;DBG.paused=false;DBG.skip=true;DBG.prev=dbgSnap();fwTick();dbgShow()}
function dbgCont(){dbgGo(null)}
function dbgBreak(){if(!DBG.on||DBG.paused)return;dbgPause('you pressed Pause');dbgShow()}
function dbgStepInto(){if(!DBG.paused)return;if(srcCan())return srcStep('into');dbgGo({kind:'inst'})}
function dbgStepOver(){if(!DBG.paused)return;if(srcCan())return srcStep('over');const pc=M.r[15]>>>0,d=DIS.one(dbgPeek16,pc,M.it);if(d.call)dbgGo({kind:'addr',addr:(pc+d.size)>>>0,sp:dbgSP(),lvl:M.act.length,why:'Step over'});else dbgGo({kind:'inst'})}
function dbgStepOut(){if(!DBG.paused)return;dbgGo({kind:'out',depth:0,lvl:M.act.length})}
function dbgRunTo(a){if(!DBG.paused||a==null)return;dbgGo({kind:'addr',addr:a>>>0,sp:0,lvl:99,why:'Run to cursor'})}
function dbgReset(){if(!DBG.on)return;const keep=DBG.bps;dbgEnd();stopSim();DBG.bps=keep;dbgStart({reset:true})}
function dbgStop(){if(!DBG.on)return;stopSim();log('Debugging stopped.')}
// ---- where an address is: a symbol + offset when the program has symbols (stage 2), else the address
function dbgWhere(a){const D=FW&&FW.dbg;if(D){const f=D.funcAt(a)||D.symAt(a);if(f){const lo=f.lo!=null?f.lo:f.a;return f.name+(a>lo?'+'+(a-lo):'')}}return hx8(a)}
// ---- the registers: Keil's grouping
function dbgSnap(){if(!M)return null;const r=[...M.r].map(x=>x>>>0),useP=M.ipsr==0&&(M.control&2)!=0;
 return{r,xpsr:M.xpsr(),msp:(useP?M.msp:M.r[13])>>>0,psp:(useP?M.r[13]:M.psp)>>>0,primask:M.primask,basepri:M.basepri,faultmask:M.faultmask,control:M.control,ipsr:M.ipsr,s:M.fpu?[...M.fpu.S].map(x=>x>>>0):null,fpscr:M.fpu?M.fpu.fpscr>>>0:0}}
const f32=v=>{const f=new DataView(new Uint32Array([v>>>0]).buffer).getFloat32(0,true);return isNaN(f)?'nan':!isFinite(f)?(f<0?'-inf':'inf'):String(parseFloat(f.toPrecision(7)))};
const RNAME=['R0','R1','R2','R3','R4','R5','R6','R7','R8','R9','R10','R11','R12','R13 (SP)','R14 (LR)','R15 (PC)'];
function dbgRegsHtml(){const s=dbgSnap(),p=DBG.prev||s,ch=(a,b)=>a!==b?' chg':'',row=(k,lab,v,pv,hex)=>'<div class="rg" data-r="'+k+'"><span>'+lab+'</span><span class="v'+ch(v,pv)+'">'+(hex===false?v:hx8(v))+'</span></div>';
 let h='<div class="rgh">▾ Core</div>';for(let i=0;i<16;i++)h+=row(i,RNAME[i],s.r[i],p.r[i]);
 const f=s.xpsr,fl=['N','Z','C','V','Q'].map((n,i)=>n+((f>>>(31-i))&1)).join(' ')+' T'+((f>>>24)&1);
 h+=row('xpsr','xPSR',s.xpsr,p.xpsr)+'<div class="rg sub"><span>'+fl+'</span><span>'+(s.ipsr?'IRQ/exc '+s.ipsr:'')+'</span></div>';
 h+='<div class="rgh">▾ Banked</div>'+row('msp','MSP',s.msp,p.msp)+row('psp','PSP',s.psp,p.psp);
 h+='<div class="rgh">▾ System</div>'+row('basepri','BASEPRI',s.basepri,p.basepri)+row('primask','PRIMASK',s.primask,p.primask,false)+row('faultmask','FAULTMASK',s.faultmask,p.faultmask,false)+row('control','CONTROL',s.control,p.control);
 const mode=s.ipsr?'Handler':'Thread',priv=s.ipsr||!(s.control&1)?'Privileged':'Unprivileged';
 h+='<div class="rgh">▾ Internal</div><div class="rg"><span>Mode</span><span class="v">'+mode+'</span></div><div class="rg"><span>Privilege</span><span class="v">'+priv+'</span></div><div class="rg"><span>Stack</span><span class="v">'+(s.ipsr==0&&(s.control&2)?'PSP':'MSP')+'</span></div>'
  +'<div class="rg"><span>States</span><span class="v">'+M.cy.toLocaleString('en-US').replace(/,/g,' ')+'</span></div><div class="rg"><span>Sec</span><span class="v">'+simNow().toFixed(8)+'</span></div>';
 // the Cortex-M4F's FPU (NUCLEO-F411RE): S0-S31 as floats (the bits on hover), FPSCR
 if(s.s){h+='<div class="rgh">▾ FPU</div>';for(let i=0;i<32;i++){const v=s.s[i],pv=p.s?p.s[i]:v;h+='<div class="rg" data-r="'+(64+i)+'" title="'+hx8(v)+'"><span>S'+i+'</span><span class="v'+ch(v,pv)+'">'+f32(v)+'</span></div>'}h+=row('fpscr','FPSCR',s.fpscr,p.fpscr)}
 return h+'<p class="rgn">Green: changed by the last step. Double-click a value to change it.</p>'}
function dbgSetReg(k,v){if(!M)return;v>>>=0;const useP=M.ipsr==0&&(M.control&2)!=0;
 if((typeof k=='number'||/^\d+$/.test(k))&&+k>=64&&+k<96){if(M.fpu)M.fpu.S[+k-64]=v}   // S0-S31 (DWARF numbers 64-95)
 else if(typeof k=='number'||/^\d+$/.test(k)){const i=+k;if(i==15){M.r[15]=v&~1}else M.r[i]=v|0;if(i==13){if(useP)M.psp=v;else M.msp=v}}
 else if(k=='xpsr'){M.N=v>>>31;M.Z=(v>>>30)&1;M.C=(v>>>29)&1;M.V=(v>>>28)&1;M.Q=(v>>>27)&1}
 else if(k=='msp'){M.msp=v;if(!useP)M.r[13]=v|0}else if(k=='psp'){M.psp=v;if(useP)M.r[13]=v|0}
 else if(k=='fpscr'){if(M.fpu)M.fpu.fpscr=(v&0xF7C0009F)>>>0}
 else if(k=='primask')M.primask=v&1;else if(k=='faultmask')M.faultmask=v&1;else if(k=='basepri')M.basepri=v&0xFF;else if(k=='control')M.control=v&3;
 ver++;dbgShow()}
// ---- the Disassembly window: a sweep that starts on a known instruction boundary and passes through the PC
function dbgAnchor(pc){for(let back=40;back>=0;back-=2){let a=(pc-back)>>>0,ok=false;for(let i=0;i<24&&a<=pc;i++){if(a===pc){ok=true;break}a+=dbgPeek16(a)>>11>=0x1D?4:2}if(ok)return(pc-back)>>>0}return pc}
function dbgDisHtml(){const pc=M.r[15]>>>0,rows=34;
 if(!DBG.view||pc<DBG.view||pc>=DBG.viewEnd)DBG.view=dbgAnchor(pc);
 const list=DIS.range(dbgPeek16,DBG.view,rows,0);DBG.viewEnd=list.length?list[list.length-1].a:pc;
 // the IT state is right only from the PC on: redo the rows after the PC with the core's IT state
 const k=list.findIndex(d=>d.a===pc);if(k>=0){const tail=DIS.range(dbgPeek16,pc,rows-k,M.it);list.splice(k,rows-k,...tail)}
 // Keil's mixed view: the C line above its first instruction, and the function's name where it starts
 const D=FW&&FW.dbg,sf=D&&srcHas()?srcFile():null,SL=sf!=null?$('code').value.split('\n'):null;let lastL=null;
 let h='';for(const d of list){const bp=DBG.bps.find(b=>bpAs(b).includes(d.a)),cur=d.a===pc,sel=DBG.sel===d.a;let cm='';
  if(D){const f=D.funcAt(d.a);if(f&&f.lo===d.a)h+='<div class="dlab">'+escH(f.name)+':</div>';if(SL){const r=D.lineAt(d.a);if(r&&r.file===sf&&r.a===d.a&&r.line!==lastL){lastL=r.line;h+='<div class="dsrc"><span class="ln">'+r.line+':</span>'+escH((SL[r.line-1]||'').trim())+'</div>'}}}
  if(d.lit&&d.target!=null){const v=dbgPeek32(d.target);if(v!=null)cm='; = '+hx8(v)}else if(d.branch&&d.target!=null&&dbgWhere(d.target)!==hx8(d.target))cm='; '+dbgWhere(d.target);
  const cvc=SRC.covShow&&DX.col?(((d.a-DX.col.FB)>>>1)<DX.col.cov.length?(DX.col.cov[(d.a-DX.col.FB)>>>1]?' cvx':' cvo'):''):'';
  const pf=DX.prof&&DX.col?(()=>{const o=((d.a>>>0)-DX.col.FB)>>>1,n=o<DX.col.cnt.length?DX.col.cnt[o]:0,t=n?DX.col.pt[o]:0;return'<span class="pft">'+(n||t?dxFmtT(t):'')+'</span><span class="pfn">'+(n?n.toLocaleString('en'):'')+'</span>'})():'';
  h+='<div class="dr'+(cur?' cur':'')+(sel?' sel':'')+cvc+'" data-a="'+d.a+'"><span class="bpg" title="Click: breakpoint on this instruction">'+(bp?'<i class="bpd'+(bp.on?'':' off')+'"></i>':'')+'</span>'+pf+'<span class="ar">'+(cur?'➜':'')+'</span>'
   +'<span class="ad">'+hx8(d.a)+'</span><span class="hx">'+d.hex+'</span><span class="mn">'+d.mn+'</span><span class="op">'+escH(d.ops)+'</span><span class="cm">'+escH(cm)+'</span></div>'}
 return h}
const escH=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
function dbgBpHtml(){return dbgBpTable()}// (debugger-x.js: conditions, hit counts, watchpoints)
// ---- showing the state
function dbgShow(){if(!DBG.on||!M)return;const p=DBG.paused;
 $('dbgSt').textContent=p?'Paused · '+DBG.why:'Running…';$('dbgSt').classList.toggle('run',!p);
 $('dbgT').textContent='t = '+simNow().toFixed(6)+' s · '+M.cy.toLocaleString('en-US').replace(/,/g,' ')+' cycles';
 $('dbCont').disabled=p===false;$('dbPause').disabled=p;['dbInto','dbOver','dbOut','dbCur','dbNext'].forEach(i=>$(i).disabled=!p);
 $('regsDbg').innerHTML=dbgRegsHtml();
 $('disList').innerHTML=p?dbgDisHtml():'<p class="dbe">Running. Press Pause (F5) or wait for a breakpoint.</p>';
 if(p){const c=$('disList').querySelector('.dr.cur');if(c){const l=$('disList');if(c.offsetTop<l.scrollTop+40||c.offsetTop>l.scrollTop+l.clientHeight-80)l.scrollTop=Math.max(0,c.offsetTop-l.clientHeight/3)}}
 $('bpList').innerHTML=dbgBpHtml();$('stRun').textContent=p?'Paused (debug)':'Running (debug)';srcShow();hwShow();dwStatus();if(p)draw()}
// live values while the program runs (Keil's Periodic Window Update, View menu): 5 times a second; the time always
setInterval(()=>{if(DBG.on&&!DBG.paused&&run){if(DW.pwu)$('regsDbg').innerHTML=dbgRegsHtml();$('dbgT').textContent='t = '+simNow().toFixed(6)+' s · '+M.cy.toLocaleString('en-US').replace(/,/g,' ')+' cycles'}},200);
// ---- wiring the controls
$('bDebug').onclick=()=>{if(DBG.on)return;dbgStart()};
// every button and key is also written in the Command window as Keil's command
const dbgUi=(cmd,f)=>()=>{if(DBG.on&&(cmd==='STOP'||DBG.paused||cmd==='BREAK'))dxCmdLog(cmd);f()};
const uiCont=dbgUi('G',dbgCont),uiBreak=dbgUi('BREAK',dbgBreak),uiInto=dbgUi('T',dbgStepInto),uiOver=dbgUi('P',dbgStepOver),uiOut=dbgUi('O',dbgStepOut),uiCur=dbgUi('G (to the cursor)',()=>srcRunToCursor());
$('dbCont').onclick=uiCont;$('dbPause').onclick=uiBreak;$('dbInto').onclick=uiInto;$('dbOver').onclick=uiOver;$('dbOut').onclick=uiOut;
const uiReset=dbgUi('RESET',dbgReset);$('dbCur').onclick=uiCur;$('dbReset').onclick=uiReset;$('dbStop').onclick=dbgStop;
$('disList').addEventListener('click',e=>{const r=e.target.closest('.dr');if(!r)return;const a=+r.dataset.a;if(e.target.closest('.bpg')){dbgBpToggle(a);return}DBG.sel=a;dbgShow()});
$('disList').addEventListener('dblclick',e=>{const r=e.target.closest('.dr');if(r&&!e.target.closest('.bpg'))dbgBpToggle(+r.dataset.a)});
$('regsDbg').addEventListener('dblclick',e=>{const r=e.target.closest('.rg[data-r]');if(!r||!DBG.paused)return;const k=r.dataset.r,cur=r.querySelector('.v').textContent;const v=prompt('New value for '+r.firstChild.textContent+' (hex 0x… or decimal):',cur);
 if(v==null)return;let n;if(+k>=64&&+k<96&&!/^0x/i.test(v.trim())){const f=parseFloat(v);if(isNaN(f)&&!/^-?(nan|inf)/i.test(v.trim())){log('Not a number: '+v);return}const b=new DataView(new ArrayBuffer(4));b.setFloat32(0,/^-?inf/i.test(v.trim())?(v.trim()[0]=='-'?-Infinity:Infinity):isNaN(f)?NaN:f,true);n=b.getUint32(0,true)}   // an S register takes a float (or 0x… bits)
 else n=/^0x/i.test(v.trim())?parseInt(v.trim(),16):parseInt(v.trim(),10);if(isNaN(n)){log('Not a number: '+v);return}dbgSetReg(k,n)});
$('bpList').addEventListener('change',e=>{const tr=e.target.closest('tr[data-id]');if(!tr)return;const b=DBG.bps.find(x=>x.id==tr.dataset.id);if(b&&e.target.matches('[data-bpon]')){b.on=e.target.checked;dbgBpIndex();dbgShow()}});
$('bpList').addEventListener('click',e=>{const a=e.target.closest('[data-bpa]');if(a){if(a.dataset.bpa=='kill')DBG.bps=[];else DBG.bps.forEach(b=>b.on=false);dbgBpIndex();dbgShow();return}
 const d=e.target.closest('[data-bpdel]');if(d){const id=+d.closest('tr').dataset.id;DBG.bps=DBG.bps.filter(b=>b.id!==id);dbgBpIndex();dbgShow()}});
// (the keys: debugger-ui.js)
