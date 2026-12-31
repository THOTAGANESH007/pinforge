// ---------- debugger, stage 4: breakpoints that stop only when a condition holds or on every Nth hit, watchpoints (a variable read or
// written), the instruction trace (the last 100 000 instructions), the performance analyzer (time and calls per function), code coverage
// (instructions and branches run, also marked in the code and the Disassembly), Debug (printf) through the ITM, variables in the Logic
// Analyzer, and the Command window with Keil's short commands (every button is also written there as its command).
const DX={col:null,itm:'',log:[],hist:[],hi:-1,laVars:[],cov:false,ran:false,entN:0,entT:0,outQ:[],prof:false};
const TRN=100000;
// ---- conditions and hit counts: a hit counts when the condition holds; the program stops on every Nth counted hit
function dbgCtx0(){const S=srcStack();SRC.stack0=S;return S.find(x=>!x.marker)||null}
function dbgBpTest(b){if(b.cond){let ok;try{const F=dbgCtx0();const n=srcExpr(b.cond,F);ok=typeof n.v=='bigint'?n.v!==0n:!!n.v&&!/^</.test(n.value)}catch(e){b.err=e.message;ok=true}if(!ok)return false}
 b.hits++;return!(b.count>1)||b.hits%b.count===0}
const bpWhen=b=>(b.cond?srcEsc(b.cond):(b.kind&&b.kind!=='exec'?'every '+(b.kind==='read'?'read':b.kind==='write'?'write':'access'):'every time'))+(b.count>1?' · every '+b.count+(b.count==2?'nd':b.count==3?'rd':'th')+' hit':'')+(b.err?' <span class="warn">('+srcEsc(b.err)+')</span>':'');
// ---- watchpoints: {kind:'write'|'read'|'access', expr, lo, hi}; they stop after the instruction that made the access
function dbgWatchInstall(){if(!M||!M.watch)return;const L=[];
 for(const b of DBG.bps)if(b.on&&b.kind&&b.kind!=='exec')L.push({lo:b.lo,hi:b.hi,r:b.kind!=='write',w:b.kind!=='read',cb:(a,n,w,v)=>{if(!DBG.wpHit)DBG.wpHit={b,a,n,w,pc:DX.lastPc}}});
 for(const c of DX.laVars)L.push({lo:c.lo,hi:c.hi,r:false,w:true,cb:()=>laVarRec(c)});M.watch(L)}
function dbgWatchNew(kind,expr,cond,count){const D=srcD();let lo,size=4,label=expr;
 if(/^0x[0-9a-f]+$/i.test(expr.trim()))lo=parseInt(expr,16)>>>0;else{if(!D)throw Error('a variable name needs the debug information: use an address (0x…)');
  const S=srcStack(),F=S.find(x=>!x.marker);const n=srcExpr(expr,F);if(n.addr==null)throw Error('"'+expr+'" is not in memory (a register or a constant)');lo=n.addr;size=(D.strip(n.t)||{}).size||4}
 const b={id:DBG.nid++,kind,expr:label,lo,hi:lo+size,a:lo,on:true,hits:0,cond:cond||'',count:count||1};DBG.bps.push(b);dbgBpIndex();dbgWatchInstall();return b}
// a code breakpoint from text: a line number (or file:line, \line), a function name, or an address
function dbgBpNew(where,cond,count){where=where.trim();let b;const D=srcD();const m=where.match(/^(?:[\w.\/-]+[:\\])?(\d+)$/);
 if(m&&srcHas()){const r=srcBpAddrs(+m[1]);if(!r)throw Error('no code at line '+m[1]+' or after it');b=DBG.bps.find(x=>x.line===r.line);if(!b){b={id:DBG.nid++,a:r.as[0],as:r.as,line:r.line,on:true,hits:0};DBG.bps.push(b)}}
 else{let a=null;if(/^0x[0-9a-f]+$/i.test(where))a=parseInt(where,16);else if(D){const f=D.funcs.find(x=>x.name===where);if(f)a=srcPostPrologue(f);else{const s=D.symbol(where);if(s&&s.func)a=s.a}}
  if(a==null)throw Error('"'+where+'" is not a line, a function or an address');a=(a&~1)>>>0;b=DBG.bps.find(x=>!x.line&&x.a===a&&(!x.kind||x.kind==='exec'));if(!b){b={id:DBG.nid++,a,on:true,hits:0};DBG.bps.push(b)}}
 b.cond=cond||'';b.count=count||1;dbgBpIndex();return b}
function dbgBpTable(){const add='<div class="bph bpnew"><select id="bpKind" aria-label="Kind"><option value="exec">Code: line, function or address</option><option value="write">Variable written</option><option value="read">Variable read</option><option value="access">Variable read or written</option></select>'
 +'<input id="bpWhere" placeholder="line 66, main, 0x08000140 · or a variable" aria-label="Where"><input id="bpCond" placeholder="stop only when… (e.g. t > 85)" aria-label="Condition"><input id="bpCount" type="number" min="1" value="1" title="Stop on every Nth hit" aria-label="Every Nth hit"><button class="gh" id="bpAdd">+ New</button>'
 +'<span class="sp"></span><button class="gh" data-bpa="off">Disable all</button><button class="gh" data-bpa="kill">Kill all</button></div>';
 if(!DBG.bps.length)return add+'<p class="dbe">No breakpoints. Click the code margin next to a line number (or the Disassembly margin, or press F9), or make one above: a condition, every Nth hit, or a variable that is written or read.</p>';
 let h=add+'<table class="bpt"><thead><tr><th>On</th><th>#</th><th>Where / what</th><th>Stops when</th><th>Hits</th><th></th></tr></thead><tbody>';
 for(const b of DBG.bps){const w=b.kind&&b.kind!=='exec'?'<span class="wpk">'+(b.kind==='write'?'written':b.kind==='read'?'read':'read / written')+'</span> '+srcEsc(b.expr)+' · '+hwH(b.lo)+(b.hi-b.lo>1?' ('+(b.hi-b.lo)+' bytes)':''):(b.line?'line '+b.line+' · '+dbgWhere(b.a)+(b.as.length>1?' (+'+(b.as.length-1)+')':''):dbgWhere(b.a));
  h+='<tr data-id="'+b.id+'"><td><input type="checkbox" data-bpon'+(b.on?' checked':'')+' aria-label="Breakpoint '+b.id+' on"></td><td>'+b.id+'</td><td class="mono">'+w+'</td><td class="bpw" title="Double-click: stop only when a condition holds">'+bpWhen(b)+'</td><td class="bphits" title="Double-click: stop on every Nth hit">'+b.hits+'</td><td><button class="ib" data-bpdel aria-label="Remove breakpoint '+b.id+'">×</button></td></tr>'}
 return h+'</tbody></table>'}
$('bpList').addEventListener('click',e=>{if(e.target.id!=='bpAdd')return;const k=$('bpKind').value,wh=$('bpWhere').value,c=$('bpCond').value.trim(),n=Math.max(1,parseInt($('bpCount').value)||1);if(!wh.trim())return;
 try{const b=k==='exec'?dbgBpNew(wh,c,n):dbgWatchNew(k,wh,c,n);dxCmdLog((k==='exec'?'BS '+wh:'BS '+k.toUpperCase()+' '+wh)+(n>1||c?', '+n:'')+(c?', "'+c+'"':''),'Breakpoint '+b.id+' set.')}catch(x){dxCmdLog('BS '+wh,'*** '+x.message);log('Breakpoint not set: '+x.message);return}dbgShow()});
$('bpList').addEventListener('dblclick',e=>{const tr=e.target.closest('tr[data-id]');if(!tr)return;const b=DBG.bps.find(x=>x.id==tr.dataset.id);if(!b)return;
 if(e.target.closest('.bpw')){const v=prompt('Breakpoint '+b.id+': stop only when (a C expression; empty = every time):',b.cond||'');if(v==null)return;b.cond=v.trim();b.err=null;dbgShow()}
 else if(e.target.closest('.bphits')){const v=prompt('Breakpoint '+b.id+': stop on every Nth hit (1 = every time). Hits so far: '+b.hits,String(b.count||1));if(v==null)return;b.count=Math.max(1,parseInt(v)||1);dbgShow()}});
// ---- collecting while debugging: the trace ring, the time and count of every instruction (Execution Profiling, the Performance
// Analyzer), coverage, and every exception entry and return (Trace Exceptions, System Analyzer). dbgLoop calls dxCollect after every step.
// What a step was comes from three wrappers put on the core while debugging (dxHook): exec (an instruction ran), enter (an exception was
// entered: its cycles are the entry's, not the instruction's) and exret (a handler returned, or chained straight into the next one).
// Times are differences of simulated time (simNow, which follows every clock change), so they add up exactly to the time that passed.
const DXR=200000;   // exception events kept for the System Analyzer's timeline
function dxColNew(){if(!M)return null;const D=srcD(),FB=BRD.flashBase>>>0,hw=BRD.flashSize>>1;
 const C={FB,tpc:new Uint32Array(TRN),tcy:new Float64Array(TRN),ti:0,tn:0,cov:new Uint8Array(hw),br:new Uint8Array(hw),cond:new Uint8Array(hw),fmap:new Int16Array(hw).fill(-1),funcs:[],t0:M.cy,
  cnt:new Uint32Array(hw),pt:new Float64Array(hw),wfi:-1,ent:0,
  xs:new Map(),ev:{t:new Float64Array(DXR),e:new Int16Array(DXR),k:new Uint8Array(DXR),i:0,n:0},t0s:simNow()};
 const fl=D?D.funcs.map(f=>({name:f.name,lo:f.lo,hi:f.hi})):[];if(!fl.length&&FW&&FW.dbg)fl.push(...FW.dbg.syms.filter(s=>s.func&&s.size).map(s=>({name:s.name,lo:s.a,hi:s.a+s.size})));
 fl.forEach((f,i)=>{C.funcs.push(f);for(let a=f.lo;a<f.hi;a+=2){const o=(a-FB)>>>1;if(o<hw)C.fmap[o]=i}
  // the conditional branches of the function (B<cond>, CBZ, CBNZ), for branch coverage: the instruction's size, to tell taken from not taken
  let a=f.lo,it=0;while(a<f.hi){const d=DIS.one(dbgPeek16,a,it);it=d.it;const o=(a-FB)>>>1;if(o<hw&&d.branch&&!d.call&&(/^b(eq|ne|cs|hs|cc|lo|mi|pl|vs|vc|hi|ls|ge|lt|gt|le)(\.[nw])?$/.test(d.mn)||/^cbn?z$/.test(d.mn)))C.cond[o]=d.size;a+=d.size}});
 return C}
function dxHook(){const m=M;if(!m||m._dxh)return;m._dxh=1;const E=m.exec,N=m.enter,X=m.exret;
 m.exec=function(){const r=E.apply(m,arguments);DX.ran=true;return r};
 m.enter=function(exc,ret){const t0=simNow();N.call(m,exc,ret);if(DX.col&&m.act[m.act.length-1]===exc){DX.entN++;DX.entT+=simNow()-t0;dxExc(1,exc,t0)}};
 m.exret=function(er){const n=m.act.length,top=m.act[n-1];X.call(m,er);if(!DX.col)return;if(m.act.length===n-1)DX.outQ.push(top,0);else if(m.act.length===n)DX.outQ.push(top,m.act[n-1])}}
// an exception event: k 1 = entered, 0 = returned; per exception: count, time in (entry to return, with anything that pre-empted it),
// time out (return to the next entry), first and last entry
function dxExc(k,e,t){const C=DX.col,V=C.ev;V.t[V.i]=t;V.e[V.i]=e;V.k[V.i]=k;V.i=(V.i+1)%DXR;if(V.n<DXR)V.n++;
 let x=C.xs.get(e);if(!x){x={n:0,tot:0,inMin:Infinity,inMax:0,outMin:Infinity,outMax:0,first:t,last:t,tin:null,tout:null};C.xs.set(e,x)}
 if(k){x.n++;x.last=t;x.tin=t;if(x.tout!=null){const d=t-x.tout;if(d<x.outMin)x.outMin=d;if(d>x.outMax)x.outMax=d}
  if(C.tpc){C.tpc[C.ti]=0xFFFFFFFF;C.tcy[C.ti]=e;C.ti=(C.ti+1)%TRN;if(C.tn<TRN)C.tn++}}
 else if(x.tin!=null){const d=t-x.tin;x.tot+=d;if(d<x.inMin)x.inMin=d;if(d>x.inMax)x.inMax=d;x.tin=null;x.tout=t}}
// after a step: pc was the PC before it, cy0 / s0 the cycle count and the time, lvl the active exceptions, awake: not asleep / locked up,
// it0: the IT state. own: the time of the step without the exception entries in it
function dxCollect(pc,cy0,s0,lvl,awake,it0){const C=DX.col;if(!C)return;const own=simNow()-s0-DX.entT,o=(pc-C.FB)>>>1,inF=o<C.cov.length;
 const size=dbgPeek16(pc)>>11>=0x1D?4:2,ran=DX.ran||(awake&&!DX.entN&&(it0&0xF)!==0&&(M.r[15]>>>0)===((pc+size)>>>0));   // (a skipped instruction of an IT block runs as a no-op)
 if(ran){DX.lastPc=pc;C.tpc[C.ti]=pc;C.tcy[C.ti]=cy0;C.ti=(C.ti+1)%TRN;if(C.tn<TRN)C.tn++;
  if(inF){C.cov[o]=1;C.cnt[o]++;C.pt[o]+=own;const cs=C.cond[o];if(cs&&M.act.length===lvl&&!DX.entN)C.br[o]|=((M.r[15]>>>0)===((pc+cs)>>>0))?1:2}
  if(M.sleeping)C.wfi=inF?o:-1}   // this instruction (WFI / WFE) put the core to sleep: the sleep counts for it
 else if(!awake&&C.wfi>=0&&own>0)C.pt[C.wfi]+=own;
 if(DX.entN)C.ent+=DX.entT;
 if(DX.outQ.length){const t=simNow();for(let i=0;i<DX.outQ.length;i+=2){dxExc(0,DX.outQ[i],t);if(DX.outQ[i+1])dxExc(1,DX.outQ[i+1],t)}DX.outQ.length=0}
 DX.ran=false;DX.entN=0;DX.entT=0}
// ---- the windows Instruction Trace (View > Trace), Performance Analyzer and Code Coverage (View > Analysis Windows)
function dxTraceHtml(){const C=DX.col;if(!C||!C.tn)return'<p class="dbe">The trace fills as the program runs while debugging: the last '+TRN.toLocaleString('en')+' instructions.</p>';
 const n=Math.min(C.tn,DX.trN||500),D=srcD();let h='<div class="hwbar"><span class="mu">'+C.tn.toLocaleString('en')+' instructions kept · showing the last</span><select id="trN" aria-label="How many"><option>500</option><option>2000</option><option>10000</option></select><span class="mu">· newest at the bottom · click one to see it in the Disassembly</span></div><table class="vt trc"><colgroup><col style="width:16%"><col style="width:14%"><col style="width:40%"><col></colgroup><thead><tr><th>Cycle</th><th>Address</th><th>Instruction</th><th>Where</th></tr></thead><tbody>';
 const rows=[];for(let k=n;k>=1;k--){const i=(C.ti-k+TRN)%TRN,pc=C.tpc[i];if(pc===0xFFFFFFFF){rows.push('<tr class="trx"><td></td><td>—</td><td colspan="2">'+srcEsc(hwExcName(C.tcy[i]))+' entered</td></tr>');continue}
  const d=DIS.one(dbgPeek16,pc,0),r=D&&D.lineAt(pc),f=D&&(D.funcAt(pc)||D.symAt(pc));rows.push('<tr data-tpc="'+pc+'"><td class="mono mu">'+Math.round(C.tcy[i]).toLocaleString('en')+'</td><td class="mono">'+hwH(pc)+'</td><td class="mono">'+srcEsc(d.text)+'</td><td>'+(f?srcEsc(f.name):'')+(r?' · '+D.files[r.file].base+':'+r.line:'')+'</td></tr>')}
 return h+rows.join('')+'</tbody></table>'}
function dxPerfHtml(){const C=DX.col;if(!C||!C.funcs.length)return'<p class="dbe">'+(C?'No function information in this program (build it from source, or load an .elf with symbols).':'Debug a program and let it run: the time it spends in each function shows here.')+'</p>';
 const L=C.funcs.map(f=>({f,t:dxFnTime(f),n:dxCnt(f.lo)})).filter(x=>x.t>0).sort((a,b)=>b.t-a.t),tot=L.reduce((a,x)=>a+x.t,0)||1;
 return'<div class="hwbar"><span class="mu">Time spent in each function (its own instructions; time asleep counts for the WFI that slept) since the start or the last reset: '+dxFmtT(tot)+(C.ent?' · exception entries: '+dxFmtT(C.ent):'')+'</span><span class="sp"></span><button class="gh" id="perfReset">Reset</button></div><table class="vt prf"><colgroup><col style="width:30%"><col style="width:46%"><col></colgroup><thead><tr><th>Function</th><th>Time</th><th>Calls</th></tr></thead><tbody>'
  +L.map(x=>{const p=x.t/tot*100;return'<tr><td class="vn">'+srcEsc(x.f.name)+'</td><td><span class="trk"><span class="bar" style="width:'+Math.max(1,p).toFixed(1)+'%"></span></span> '+p.toFixed(1)+' % · '+dxFmtT(x.t)+'</td><td>'+x.n.toLocaleString('en')+'</td></tr>'}).join('')+'</tbody></table>'}
function dxCovStats(f){const C=DX.col;let n=0,run=0,br=0,both=0,one=0,a=f.lo,it=0;while(a<f.hi){const d=DIS.one(dbgPeek16,a,it);it=d.it;const o=(a-C.FB)>>>1;n++;if(C.cov[o])run++;if(C.cond[o]){br++;if(C.br[o]===3)both++;else if(C.br[o])one++}a+=d.size}return{n,run,br,both,one}}
function dxCovHtml(){const C=DX.col;if(!C||!C.funcs.length)return'<p class="dbe">'+(C?'No function information in this program.':'Debug a program and let it run: what has run shows here, and in the code margin and the Disassembly.')+'</p>';
 let h='<div class="hwbar"><span class="mu">What has run since debugging started. In the code: <b class="cvg">green</b> lines ran completely, <b class="cvp">amber</b> partly, <b class="cvn">grey</b> not at all. Branches: taken both ways / one way only.</span></div><table class="vt cov"><colgroup><col style="width:30%"><col style="width:40%"><col></colgroup><thead><tr><th>Function</th><th>Instructions run</th><th>Branches</th></tr></thead><tbody>';
 for(const f of C.funcs){const s=dxCovStats(f),p=s.n?s.run/s.n*100:0;h+='<tr><td class="vn">'+srcEsc(f.name)+'</td><td><span class="trk"><span class="bar'+(p>=100?'':p>0?' part':' none')+'" style="width:'+Math.max(1,p).toFixed(1)+'%"></span></span> '+s.run+' / '+s.n+' ('+p.toFixed(0)+' %)</td><td>'+(s.br?s.both+' of '+s.br+' both ways'+(s.one?', '+s.one+' one way':''):'—')+'</td></tr>'}
 return h+'</tbody></table>'}
// per C line: 2 = all its instructions ran, 1 = some, 0 = none (for the code margin)
function dxCovLines(){const C=DX.col,D=srcD();const m=new Map();if(!C||!D)return m;const sf=srcFile();
 for(const f of C.funcs){let a=f.lo,it=0;while(a<f.hi){const d=DIS.one(dbgPeek16,a,it);it=d.it;const r=D.lineAt(a);if(r&&r.file===sf){const o=(a-C.FB)>>>1,v=m.get(r.line)||{n:0,r:0};v.n++;if(C.cov[o])v.r++;m.set(r.line,v)}a+=d.size}}
 const o=new Map();for(const [l,v] of m)o.set(l,v.r===v.n?2:v.r?1:0);return o}
// ---- Debug (printf): text a program sends to ITM port 0 (ITM_SendChar); the other ports are shown as numbers
function dxItm(p,v,n){if(p===0){for(let i=0;i<n;i++)DX.itm+=String.fromCharCode((v>>>(8*i))&255)}else DX.itm+='['+p+': '+v+']\n';if(DX.itm.length>200000)DX.itm=DX.itm.slice(-150000);DX.itmDirty=true}
// ---- variables in the Logic Analyzer: their value at every write by the program (exact, from the data watch)
function laVarRec(c){const v=laVarVal(c);const s=c.ser;if(!s.length||s[s.length-1][1]!==v){s.push([simNow(),v]);if(s.length>90000)s.splice(0,30000)}}
function laVarVal(c){const D=srcD();const r=D.bytesOf({mem:c.lo},c.size,{rd8:dbgPeek8,regs:[]});if(r.err)return 0;const v=D.scalar(D.strip(c.t),r.b,{hex:false}).v;return typeof v=='bigint'?Number(v):+v}
function laVarAdd(expr){const D=srcD();if(!D)throw Error('variables need the debug information');const S=srcStack(),F=S.find(x=>!x.marker);const n=srcExpr(expr,F);const s=D.strip(n.t);
 if(n.addr==null)throw Error('"'+expr+'" is not in memory');if(!s||!(s.k=='base'||s.k=='enum'||s.k=='ptr'))throw Error('"'+expr+'" is not a number (a struct or an array): pick one member or element');
 const top=M.peek(BRD.flashBase)>>>0,onStack=n.addr>=(M.r[13]>>>0)&&n.addr<top;// a local lives on the stack: its old content is not a value yet
 const c={expr,lo:n.addr,hi:n.addr+s.size,size:s.size,t:n.t,ser:[]};DX.laVars.push(c);if(!onStack)laVarRec(c);dbgWatchInstall();if(typeof laDraw=='function')laDraw();return c}
// ---- the Command window: Keil's short commands
const DXH='G [,where] run (to a line, function or address) · T [n] step into · P [n] step over · O step out · RESET · BS where [,count] ["cond"] · BS WRITE|READ|ACCESS var · BL · BK n|* · BD n|* · BE n|* · WS 1|2, expr · D addr · E addr = value · U [addr] · ? expr (or just the expression) · LA expr · DEFINE BUTTON "label", "command" · KILL BUTTON n · CLS';
function dxCmdLog(cmd,out){DX.log.push('> '+cmd);if(out)DX.log.push(out);if(DX.log.length>2000)DX.log.splice(0,500);dxCmdShow()}
function dxCmdShow(){const o=$('cmdOut');if(!o)return;o.textContent=DX.log.join('\n');o.scrollTop=o.scrollHeight}
function dxCmd(line){line=line.trim();if(!line)return;DX.hist.push(line);DX.hi=DX.hist.length;const D=srcD();
 const out=t=>dxCmdLog(line,t);const [c0,...rest]=line.split(/\s+/);const c=c0.toUpperCase(),arg=line.slice(c0.length).trim();
 const need=()=>{if(!DBG.on)throw Error('start debugging first');if(!DBG.paused&&!/^(BL|BK|BD|BE|CLS|HELP|\?)$/.test(c))throw Error('the program is running: pause it first (or type BK, BL…)')};
 try{
  if(c==='HELP'){out(DXH);return}if(c==='CLS'){DX.log=[];dxCmdShow();return}
  if(c==='G'||c==='GO'){need();const w=arg.replace(/^,\s*/,'');out();if(!w){dbgCont();return}const m=w.match(/^(?:[\w.\/-]+[:\\])?(\d+)$/);if(m&&srcHas()){srcRunToLine(+m[1]);return}
   let a=/^0x/i.test(w)?parseInt(w,16):null;if(a==null&&D){const f=D.funcs.find(x=>x.name===w);if(f)a=srcPostPrologue(f)}if(a==null)throw Error('"'+w+'" is not a line, a function or an address');dbgGo({kind:'addrs',set:new Set([(a&~1)>>>0]),why:'Go to '+w});return}
  if(c==='T'||c==='P'){need();const n=Math.max(1,parseInt(arg)||1);out();let k=0;const f=()=>{if(!DBG.paused||k>=n)return;k++;c==='T'?dbgStepInto():dbgStepOver();if(k<n)setTimeout(f,0)};f();return}
  if(c==='O'||c==='OUT'){need();out();dbgStepOut();return}
  if(c==='RESET'){need();out();dbgReset();return}
  if(c==='BL'){out(DBG.bps.length?DBG.bps.map(b=>' '+b.id+': ('+(b.on?'E':'D')+') '+(b.kind&&b.kind!=='exec'?b.kind.toUpperCase()+' '+b.expr:b.line?'line '+b.line:dbgWhere(b.a))+(b.cond?', "'+b.cond+'"':'')+(b.count>1?', count '+b.count:'')+', hits '+b.hits).join('\n'):'no breakpoints');return}
  if(c==='BK'||c==='BD'||c==='BE'){const ids=arg==='*'?DBG.bps.map(b=>b.id):arg.split(/[\s,]+/).filter(Boolean).map(Number);if(!ids.length)throw Error(c+' needs a number or *');
   if(c==='BK')DBG.bps=DBG.bps.filter(b=>!ids.includes(b.id));else DBG.bps.forEach(b=>{if(ids.includes(b.id))b.on=c==='BE'});dbgBpIndex();dbgWatchInstall();out();dbgShow();return}
  if(c==='BS'){const m=arg.match(/^(?:(WRITE|READ|READWRITE|ACCESS)\s+)?([^,"]+?)\s*(?:,\s*(\d+))?\s*(?:,?\s*"([^"]*)")?\s*$/i);if(!m)throw Error('BS where [,count] ["condition"]');
   const kind=m[1]?({WRITE:'write',READ:'read',READWRITE:'access',ACCESS:'access'})[m[1].toUpperCase()]:'exec',n=+m[3]||1,cond=m[4]||'';
   const b=kind==='exec'?dbgBpNew(m[2],cond,n):dbgWatchNew(kind,m[2],cond,n);out('Breakpoint '+b.id+' set.');dbgShow();return}
  if(c==='WS'){const m=arg.match(/^([12])\s*,\s*(.+)$/);if(!m)throw Error('WS 1, expression');SRC.watch['w'+m[1]].push(m[2].trim());out();dbgShow();return}
  if(c==='LA'){const v=laVarAdd(arg);out('Logic Analyzer: '+v.expr+' added.');return}
  if(c==='D'){need();const a=dxAddr(arg);let t='';for(let r=0;r<4;r++){const ra=(a+r*16)>>>0;let hx='',tx='';for(let i=0;i<16;i++){const x=M.mapped(ra+i)?M.peek(ra+i,1):null;hx+=(x==null?'??':x.toString(16).toUpperCase().padStart(2,'0'))+' ';tx+=x!=null&&x>=32&&x<127?String.fromCharCode(x):'.'}t+=ra.toString(16).toUpperCase().padStart(8,'0')+': '+hx+' '+tx+(r<3?'\n':'')}out(t);return}
  if(c==='E'){need();const m=arg.match(/^(?:(CHAR|SHORT|INT|LONG)\s+)?(.+?)\s*=\s*(.+)$/i);if(!m)throw Error('E address = value');const sz={CHAR:1,SHORT:2,INT:4,LONG:4}[(m[1]||'INT').toUpperCase()];const a=dxAddr(m[2]);
   const vals=m[3].split(',').map(x=>x.trim());vals.forEach((x,i)=>{const v=/^0x/i.test(x)?parseInt(x,16):parseInt(x,10);if(isNaN(v))throw Error('not a number: '+x);const ie=M.inExec;M.inExec=false;try{M.wr(a+i*sz,sz,v>>>0)}finally{M.inExec=ie}});ver++;out();dbgShow();return}
  if(c==='U'){need();let a=((arg?dxAddr(arg):M.r[15])&~1)>>>0;const L=DIS.range(dbgPeek16,a,10,0);out(L.map(d=>hwH(d.a)+'  '+d.text+(D&&D.funcAt(d.a)&&D.funcAt(d.a).lo===d.a?'   <'+D.funcAt(d.a).name+'>':'')).join('\n'));return}
  if(c==='DEFINE'||c==='KILL'){const r=dxBtnCmd(line);if(r==null)throw Error('DEFINE BUTTON "label", "command" or KILL BUTTON n');out(r);return}
  // ? expression, EVAL expression, or just an expression
  const ex=c==='?'||c==='EVAL'?arg:line;if(!D)throw Error('unknown command; type HELP');const S=srcStack(),F=DBG.paused?S[DBG.frame]:null;const n=srcExpr(ex,F&&!F.marker?F:null);
  out(n.value+'   ('+n.type+(n.addr!=null?', at '+hwH(n.addr):'')+')')}
 catch(e){out('*** '+e.message)}}
function dxAddr(t){t=(t||'').trim();if(/^0x[0-9a-f]+$/i.test(t))return parseInt(t,16)>>>0;if(/^\d+$/.test(t))return+t>>>0;const D=srcD();if(!D)throw Error('use an address (0x…)');const S=srcStack(),F=S.find(x=>!x.marker);
 const n=srcExpr(t,F);const s=D.strip(n.t);if(s&&(s.k=='ptr'||s.k=='base')&&n.v!=null)return n.v>>>0;if(n.addr!=null)return n.addr;throw Error('"'+t+'" has no address')}
$('cmdIn').addEventListener('keydown',e=>{const i=e.target;
 if(e.key==='Enter'){dxCmd(i.value);i.value='';e.preventDefault()}
 else if(e.key==='ArrowUp'){if(DX.hi>0){DX.hi--;i.value=DX.hist[DX.hi]||''}e.preventDefault()}else if(e.key==='ArrowDown'){if(DX.hi<DX.hist.length){DX.hi++;i.value=DX.hist[DX.hi]||''}e.preventDefault()}
 else if(e.key==='Tab'){e.preventDefault();const m=i.value.match(/([A-Za-z_]\w*)$/);if(!m)return;const D=srcD();const pool=['HELP','BS','BK','BL','BD','BE','WS','RESET','EVAL','CLS'].concat(D?D.funcs.map(f=>f.name).concat(D.globals.map(g=>g.name)):[]);
  const hit=pool.filter(x=>x.toLowerCase().startsWith(m[1].toLowerCase()));if(hit.length===1)i.value=i.value.slice(0,i.value.length-m[1].length)+hit[0];else if(hit.length>1)dxCmdLog(i.value,hit.slice(0,30).join('  '))}});
$('p-trace').addEventListener('change',e=>{if(e.target.id==='trN'){DX.trN=+e.target.value;dxShow()}});
$('p-trace').addEventListener('click',e=>{const tr=e.target.closest('tr[data-tpc]');if(!tr)return;const pc=+tr.dataset.tpc;DBG.sel=pc;DBG.view=null;const r=srcD()&&srcLineAt(pc);if(r)srcReveal(r.line);dbgShow()});
$('p-perf').addEventListener('click',e=>{if(e.target.id==='perfReset'&&DX.col){DX.col.pt.fill(0);DX.col.cnt.fill(0);DX.col.ent=0;dxShow();if(DX.prof)dbgShow()}});   // (the same counts as Execution Profiling)
// ---- showing
function dxShow(){if(dwVis('trace')){$('p-trace').innerHTML=dxTraceHtml();const s=$('trN');if(s)s.value=String(DX.trN||500)}
 if(dwVis('perf'))$('p-perf').innerHTML=dxPerfHtml();if(dwVis('cov'))$('p-cov').innerHTML=dxCovHtml();dxAnShow();
 const it=$('itmOut');if(it&&DX.itmDirty){it.textContent=DX.itm||'';it.scrollTop=it.scrollHeight;DX.itmDirty=false}
 const cs=dwVis('cov');if(cs!==!!SRC.covShow){SRC.covShow=cs;if(DBG.on&&DBG.paused)dbgShow();else srcMarks()}}
function dxStart(){DX.col=dxColNew();dxAnStart();DX.ran=false;DX.entN=0;DX.entT=0;DX.outQ.length=0;dxHook();DX.itm='';DX.itmDirty=true;DX.laVars.forEach(c=>{c.ser=[]});
 // the debugger turns the trace port on, as a probe does: DEMCR.TRCENA, ITM TCR.ITMENA and port 0
 if(M){M.dwt.demcr|=1<<24;M.itm.tcr|=1;M.itm.ter|=1;M.onItm=dxItm}dbgWatchInstall();
 DX.log.push('Debug session started · '+(BRD.id==='lpc1768'?'LPC1768':BRD.id==='nucleo'?'STM32F411RE':'STM32F103C8')+' · '+FW.name+(FW.opt?' ('+'-'+FW.opt+')':''));dxCmdShow()}
setInterval(()=>{if(DBG.on&&!DBG.paused&&run&&DW.pwu&&(['trace','perf','cov','texc','sysa'].some(dwVis)||DX.prof))dxShow();if(DX.itmDirty)dxShow()},300);
