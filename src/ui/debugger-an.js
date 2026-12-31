// ---------- debugger, analysis windows (Keil's View > Analysis Windows and View > Trace): Execution Profiling (the time and count of every C line
// in the code margin and of every instruction in the Disassembly), Trace Exceptions (per exception: count, time in, time out, first and last),
// and the System Analyzer (a timeline of Thread mode, every exception and the Logic Analyzer variables). The data comes from dxCollect
// (debugger-x.js): DX.col.cnt / pt per instruction, DX.col.xs per exception, DX.col.ev the event ring.
// A time: 3 significant figures, in ns, µs, ms or s
function dxFmtT(t){if(!(t>0))return'0';const u=t<1e-6?[1e9,'ns']:t<1e-3?[1e6,'µs']:t<1?[1e3,'ms']:[1,'s'];const v=t*u[0];return(v>=100?v.toFixed(0):v>=10?v.toFixed(1):v.toFixed(2))+' '+u[1]}
const dxCnt=a=>{const C=DX.col;if(!C)return 0;const o=((a>>>0)-C.FB)>>>1;return o<C.cnt.length?C.cnt[o]:0};
function dxFnTime(f){const C=DX.col;let t=0;for(let a=f.lo;a<f.hi;a+=2){const o=(a-C.FB)>>>1;if(o<C.pt.length)t+=C.pt[o]}return t}
// ---- Execution Profiling: per C line of the shown file, the time of all its instructions and the most times any of them ran
// (a loop's line shows how often its test ran); per instruction in the Disassembly, its own time and count
function dxProfLines(){const C=DX.col,D=srcD(),m=new Map();if(!C||!D)return m;const sf=srcFile();
 for(const f of C.funcs){let a=f.lo,it=0;while(a<f.hi){const d=DIS.one(dbgPeek16,a,it);it=d.it;const r=D.lineAt(a);if(r&&r.file===sf){const o=(a-C.FB)>>>1;if(o<C.cnt.length){const v=m.get(r.line)||{t:0,n:0};v.t+=C.pt[o];if(C.cnt[o]>v.n)v.n=C.cnt[o];m.set(r.line,v)}}a+=d.size}}
 return m}
// the margin left of the line numbers (the editor's #prof column); called by srcMarks
function dxProfMargin(n){const el=$('prof');if(!el)return;const on=DBG.on&&DX.prof&&srcHas();document.body.classList.toggle('dw-prof',on);if(!on){el.textContent='';return}
 const m=dxProfLines();let h='';for(let i=1;i<=n;i++){const v=m.get(i);h+=(v&&(v.n||v.t)?'<span title="line '+i+': '+escH(dxFmtT(v.t))+' in all its instructions; its instructions ran up to '+v.n.toLocaleString('en')+' times">'+escH(dxFmtT(v.t).padStart(9))+' '+escH(String(v.n).padStart(8))+'</span>':'')+'\n'}
 el.innerHTML=h;el.scrollTop=$('code').scrollTop}
$('code').addEventListener('scroll',()=>{const el=$('prof');if(el)el.scrollTop=$('code').scrollTop});
function dxProfToggle(){DX.prof=!DX.prof;if(DBG.on){srcMarks();dbgShow()}}
// ---- Trace Exceptions
function dxTexcHtml(){const C=DX.col;if(!C)return'<p class="dbe">Debug a program and let it run: every exception and interrupt it takes shows here.</p>';
 const rows=[...C.xs].sort((a,b)=>a[0]-b[0]);
 let h='<div class="hwbar"><span class="mu">Every exception and interrupt since debugging started (or Reset)</span><span class="sp"></span><button class="gh" id="texcReset">Reset</button></div>';
 if(!rows.length)return h+'<p class="dbe">No exception or interrupt has run yet.</p>';
 h+='<table class="vt texc"><thead><tr><th>Num</th><th>Name</th><th>Count</th><th>Total time</th><th>Min time in</th><th>Max time in</th><th>Min time out</th><th>Max time out</th><th>First</th><th>Last</th></tr></thead><tbody>';
 const T=t=>t===Infinity?'–':dxFmtT(t),S=t=>t.toFixed(6)+' s';
 for(const [e,x] of rows){const nm=hwExcName(e).replace(/ \(\d+\)$/,'');h+='<tr><td>'+e+'</td><td class="vn">'+srcEsc(nm)+(x.tin!=null?' <span class="mu">(running)</span>':'')+'</td><td>'+x.n.toLocaleString('en')+'</td><td>'+(x.tot?dxFmtT(x.tot):'–')+'</td><td>'+T(x.inMin)+'</td><td>'+(x.inMax?dxFmtT(x.inMax):'–')+'</td><td>'+T(x.outMin)+'</td><td>'+(x.outMax?dxFmtT(x.outMax):'–')+'</td><td>'+S(x.first)+'</td><td>'+S(x.last)+'</td></tr>'}
 return h+'</tbody></table><p class="rgn">Time in: from the start of its entry (stacking) to the end of the instruction that returns from it, with any interrupt that pre-empted it; a handler that chains straight into the next one ends where the next one starts. Time out: from a return to the next entry. First and Last: when it was entered, in simulated time.</p>'}
$('p-texc').addEventListener('click',e=>{if(e.target.id==='texcReset'&&DX.col){const C=DX.col;C.xs=new Map();C.ev.i=C.ev.n=0;C.t0s=simNow();dxAnShow()}});
// ---- System Analyzer: a timeline. Thread mode (no exception active), each exception that ran, and the Logic Analyzer variables
const SA={a:null,b:null,all:true,cur:null,drag:null};
const SA_COL=['#16a34a','#d97706','#2563eb','#db2777','#0891b2','#7c3aed','#65a30d','#dc2626'];
// the intervals in the event ring, oldest first: per exception [[in, out|null], ...]; thread: [[from, to], ...]; the time of the oldest event
function saIntervals(){const C=DX.col,V=C.ev,n=V.n,lost=n>=DXR,start=lost?V.i:0,rows=new Map(),thread=[],t0=lost?V.t[start]:C.t0s;
 // what was active at t0: an exception whose first event in the ring is its return, or one active now with no entry in the ring
 const seen=new Set(),init=[];for(let j=0;j<n;j++){const i=(start+j)%DXR,e=V.e[i];if(!seen.has(e)){seen.add(e);if(!V.k[i])init.push(e)}}for(const e of M?M.act:[])if(!seen.has(e)&&!init.includes(e))init.push(e);
 const stack=init.slice();for(const e of init)rows.set(e,[[t0,null]]);let th=stack.length?null:t0;
 for(let j=0;j<n;j++){const i=(start+j)%DXR,t=V.t[i],e=V.e[i];
  if(V.k[i]){if(!stack.length&&th!=null&&t>th)thread.push([th,t]);th=null;stack.push(e);if(!rows.has(e))rows.set(e,[]);rows.get(e).push([t,null])}
  else{const L=rows.get(e);if(L&&L.length&&L[L.length-1][1]==null)L[L.length-1][1]=t;const k2=stack.lastIndexOf(e);if(k2>=0)stack.splice(k2,1);if(!stack.length)th=t}}
 const now=simNow();if(!stack.length&&th!=null&&now>th)thread.push([th,now]);
 return{rows,thread,t0,now,lost}}
function saDraw(){const c=$('saCv');if(!c||!dwVis('sysa'))return;const C=DX.col;const W=c.clientWidth,H=c.clientHeight;if(!W||!H)return;const dpr=devicePixelRatio||1;if(c.width!=W*dpr||c.height!=H*dpr){c.width=W*dpr;c.height=H*dpr}
 const x=c.getContext('2d');x.setTransform(dpr,0,0,dpr,0,0);const cs=getComputedStyle(document.body),fg=cs.getPropertyValue('--tx')||'#10201a',mu=cs.getPropertyValue('--mu')||'#4b5b55',bd=cs.getPropertyValue('--bd')||'#dce4e0';
 x.clearRect(0,0,W,H);x.font='12px Inter, system-ui, sans-serif';
 if(!C){x.fillStyle=mu;x.fillText('Debug a program and let it run: its exceptions and variables show here over time.',12,24);return}
 const I=saIntervals(),vars=DX.laVars;if(SA.all||SA.a==null){SA.a=I.t0;SA.b=Math.max(I.now,I.t0+1e-6)}const a=SA.a,b=SA.b,LW=150,X=t=>LW+(t-a)/(b-a)*(W-LW-8);
 const exc=[...I.rows.keys()].sort((p,q)=>p-q),rows=[['Thread mode',null]].concat(exc.map(e=>[hwExcName(e).replace(/ \(\d+\)$/,''),e])).concat(vars.map(v=>[v.expr+' (var)','v',v]));
 const rh=Math.max(22,Math.min(40,(H-28)/Math.max(1,rows.length))),top=22;
 // time ticks
 // ticks about every 110 px, on 1 / 2 / 5 steps
 x.fillStyle=mu;x.strokeStyle=bd;x.lineWidth=1;const span=b-a,raw=span/Math.max(1,(W-LW-8)/110),p10=Math.pow(10,Math.floor(Math.log10(raw))),st=raw/p10<=1?p10:raw/p10<=2?2*p10:raw/p10<=5?5*p10:10*p10;
 for(let t=Math.ceil(a/st)*st;t<=b;t+=st){const px=X(t);x.beginPath();x.moveTo(px,top-4);x.lineTo(px,H);x.stroke();x.fillText(dxFmtT(t).replace(/\.0+ /,' '),px+2,12)}
 rows.forEach(([nm,k,v],r)=>{const y=top+r*rh;x.fillStyle=fg;x.fillText(nm.length>20?nm.slice(0,19)+'…':nm,8,y+rh/2+4);x.strokeStyle=bd;x.beginPath();x.moveTo(0,y+rh);x.lineTo(W,y+rh);x.stroke();
  const col=k===null?'#a8a29e':SA_COL[r%SA_COL.length];x.fillStyle=col;
  // the share of each pixel column the row was running: a column it fully covers is solid, a short visit is drawn faint, never wider than it is
  if(k===null||typeof k==='number'){const L=k===null?I.thread:I.rows.get(k),NC=Math.max(1,Math.floor(W-LW-8)),px=(b-a)/NC,cov=new Float64Array(NC);
   for(const [p,q] of L){const q2=q==null?I.now:q;if(q2<=a||p>=b)continue;const s0=Math.max(p,a),e0=Math.min(q2,b);let c0=Math.min(NC-1,Math.floor((s0-a)/px)),c1=Math.min(NC-1,Math.floor((e0-a)/px));
    if(c0===c1)cov[c0]+=e0-s0;else{cov[c0]+=a+(c0+1)*px-s0;for(let c=c0+1;c<c1;c++)cov[c]+=px;cov[c1]+=e0-(a+c1*px)}}
   const al=c=>cov[c]>0?Math.round((0.3+0.7*Math.min(1,cov[c]/px))*20)/20:0;   // columns of the same shade drawn as one rectangle (no seams)
   for(let c=0;c<NC;){const v=al(c);let e=c+1;while(e<NC&&al(e)===v)e++;if(v){x.globalAlpha=v;x.fillRect(LW+c,y+5,e-c,rh-10)}c=e}x.globalAlpha=1}
  else{const S=v.ser;if(!S.length)return;let lo=Infinity,hi=-Infinity;for(const [,y2] of S){if(y2<lo)lo=y2;if(y2>hi)hi=y2}if(hi===lo){hi=lo+1}const Y=val=>y+rh-4-(val-lo)/(hi-lo)*(rh-8);
   x.strokeStyle=col;x.lineWidth=1.6;x.beginPath();let px=LW,py=null;for(const [t,val] of S){if(t>b)break;const xx=Math.max(LW,X(t)),yy=Y(val);if(py==null)x.moveTo(xx,yy);else{x.lineTo(xx,py);x.lineTo(xx,yy)}px=xx;py=yy}if(py!=null)x.lineTo(Math.min(W-8,X(I.now)),py);x.stroke();x.lineWidth=1}});
 if(SA.cur!=null&&SA.cur>=a&&SA.cur<=b){x.strokeStyle='#d97706';x.beginPath();x.moveTo(X(SA.cur),top-6);x.lineTo(X(SA.cur),H);x.stroke()}
 $('saInfo').textContent=(I.lost?'oldest events dropped · ':'')+'shown: '+dxFmtT(a)+' to '+dxFmtT(b)+(SA.cur!=null?' · cursor '+SA.cur.toFixed(6)+' s: '+saAt(I,SA.cur):'')}
// what ran at time t
function saAt(I,t){let best=null;for(const [e,L] of I.rows)for(const [p,q] of L)if(p<=t&&(q==null||t<q)&&(best==null||p>best[1]))best=[e,p];return best?hwExcName(best[0]).replace(/ \(\d+\)$/,''):'Thread mode'}
function saZoom(f,at){const C=DX.col;if(!C)return;const I=saIntervals();if(SA.a==null){SA.a=I.t0;SA.b=I.now}const a=SA.a,b=SA.b,m=at!=null?at:(a+b)/2;let na=m-(m-a)*f,nb=m+(b-m)*f;if(nb-na<1e-7)return;
 SA.all=false;SA.a=Math.max(I.t0,na);SA.b=Math.min(Math.max(I.now,I.t0+1e-6),nb);saDraw()}
$('p-sysa').addEventListener('click',e=>{const z=e.target.closest('[data-saz]');if(!z)return;const k=z.dataset.saz;if(k==='all'){SA.all=true;saDraw()}else saZoom(k==='in'?0.5:2,SA.cur)});
const saTime=e=>{const c=$('saCv'),r=c.getBoundingClientRect(),LW=150;if(e.clientX-r.left<LW||SA.a==null)return null;return SA.a+(e.clientX-r.left-LW)/(r.width-LW-8)*(SA.b-SA.a)};
$('saCv').addEventListener('wheel',e=>{e.preventDefault();saZoom(e.deltaY<0?0.8:1.25,saTime(e))},{passive:false});
$('saCv').addEventListener('pointerdown',e=>{SA.drag={x:e.clientX,a:SA.a,b:SA.b,moved:false}});
addEventListener('pointermove',e=>{const d=SA.drag;if(!d)return;const c=$('saCv'),w=c.getBoundingClientRect().width-158;if(Math.abs(e.clientX-d.x)>3)d.moved=true;if(!d.moved||w<=0)return;const I=saIntervals(),dt=(e.clientX-d.x)/w*(d.b-d.a);
 let a=d.a-dt,b=d.b-dt;if(a<I.t0){b+=I.t0-a;a=I.t0}if(b>I.now){a-=b-I.now;b=I.now}SA.all=false;SA.a=Math.max(I.t0,a);SA.b=b;saDraw()});
addEventListener('pointerup',e=>{const d=SA.drag;SA.drag=null;if(d&&!d.moved&&e.target===$('saCv')){const t=saTime(e);if(t!=null){SA.cur=t;saDraw()}}});
// ---- showing: called with dxShow
function dxAnShow(){if(dwVis('texc'))$('p-texc').querySelector('.texcb').innerHTML=dxTexcHtml();if(dwVis('sysa'))saDraw()}
function dxAnStart(){SA.a=SA.b=null;SA.all=true;SA.cur=null}
