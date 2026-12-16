// ---------- Problem mode (/simulator/?problem=<id>): the lab beside the code and the circuit. "Check my work" builds main.c, runs the build
// headless on a fresh emulator (its own host: nothing on the screen changes), and hands the record to the checks of PROBLEMS[id].
// Passing every check marks the lesson done on the website (localStorage pf-progress, the same store the course pages read).
function pbRunner(P,bytes){
 const B=BOARDS[P.board],opt=P.run||{},tmax=opt.tmax||1,R={ev:{},ser:'',serT:[],baud:[],dg:[],clk:[],t:0,halted:null,pw:{},duty:{},dac:[]};
 let t=0,c0=0,clk=1,m=null,H=null;const now=()=>m?t+(m.cy-c0)/clk:t,NM=[],nm=(p,i)=>NM[p*32+i]||(NM[p*32+i]=B.pn(p,i)),IN=opt.inputs||{},AN=opt.analog||{};
 // typed input (run.type: [[t, "text"], ...]): one character every 1.1 ms into UART0, as the Serial Monitor sends it at 9600 baud
 const TQ=[];for(const [t0,txt] of opt.type||[])[...txt].forEach((ch,k)=>TQ.push([t0+k*0.0011,ch.charCodeAt(0)]));TQ.sort((a,b)=>a[0]-b[0]);
 // an HC-SR04 (run.sonar: {trig, echo, dist: t => cm or null for nothing in range}): a TRIG pulse of 10 us or more starts a measurement;
 // 0.5 ms after its falling edge ECHO goes high for 58.3 us per cm (38 ms when nothing is in range), at exact CPU cycles
 const SN=opt.sonar?{echo:0,hi:null}:null;
 const sonar=(n,q)=>{if(!SN||n!==opt.sonar.trig)return;const v=q.mode>0?q.odr:0,t1=now();
  if(v&&SN.hi===null)SN.hi=t1;else if(!v&&SN.hi!==null){const w=t1-SN.hi;SN.hi=null;if(w<9e-6||SN.busy)return;
   const d=opt.sonar.dist(t1),wid=d==null?0.038:d*58.3e-6,f=clk,at=m.cy+Math.round(0.0005*f),sch=(m.schedExt||m.sched).bind(m);SN.busy=1;R.sonar=(R.sonar||[]).concat([[t1,d]]);
   sch(at,()=>{SN.echo=1;if(m.setPin)m.setPin()});sch(at+Math.round(wid*f),()=>{SN.echo=0;SN.busy=0;if(m.setPin)m.setPin()})}};
 // I2C devices (run.i2c: () => [{bus, addr, present(t), start(rw, t), write(byte, t), read(t), stop(t)}], made fresh for every run)
 const DEV=opt.i2c?opt.i2c():[];let cur=null;R.i2c=[];R.i2cDev=DEV;
 const i2c=(k,op,x)=>{const t1=now();
  if(op==='addr'){if(cur&&cur.stop)cur.stop(t1);cur=DEV.find(d=>d.bus===k&&d.addr===(x>>1)&&(!d.present||d.present(t1)))||null;R.i2c.push([t1,x,!!cur]);
   if(cur&&cur.start&&cur.start(x&1,t1)===false)cur=null;return !!cur}
  if(!cur)return op==='read'?0xFF:false;
  if(op==='write')return cur.write(x&255,t1)!==false;if(op==='read')return cur.read(t1)&255;if(op==='stop'){if(cur.stop)cur.stop(t1);cur=null}};
 // SPI devices (run.spi: () => [{bus, pin(name, level, t), xfer(byte, t) -> MISO byte}], made fresh for every run): pin() hears every GPIO change
 const SPI=opt.spi?opt.spi():[];R.spiDev=SPI;
 const host={gpio(p,i,q){const n=nm(p,i);(R.ev[n]=R.ev[n]||[]).push([now(),q.mode,q.cnf,q.odr]);sonar(n,q);for(const d of SPI)if(d.pin)d.pin(n,q.mode>0?q.odr:1,now())},i2c,
  spiXfer(k,f){let miso=0xFF;const t1=now(),end=t1+(f.bits||8)*(f.bc||0)/clk;for(const d of SPI)if(d.bus===k){const r=d.xfer(f.out&255,t1,end);if(r!=null)miso=r}return miso},
  readPin(p,i,cnf,odr){const n=nm(p,i);if(SN&&n===opt.sonar.echo)return SN.echo;const f=IN[n];if(f)return f(now(),H);return cnf==2?odr:0},
  serial(k,c){if(c==13)return;R.ser+=String.fromCharCode(c);R.serT.push(now())},
  uartTx(k,c,bc){if(bc)R.baud.push(m.sysclk()/bc)},
  pwm(p,i,d){const n=nm(p,i);(R.duty[n]=R.duty[n]||[]).push([now(),d])},
  pwmEdge(p,i,v){const n=nm(p,i);(R.pw[n]=R.pw[n]||[]).push([now(),v?1:0])},   // a PWM or match output pin changed: exact time
  analog(ch){const f=AN[ch];return f?Math.max(0,Math.min(4095,Math.round(f(now(),H)))):0},
  aout(){if(m&&m.dac)R.dac.push([now(),(m.dac.out>>6)&1023])},diag(s){R.dg.push(String(s))}};
 m=B.create(host);m.load(bytes,B.flashBase);
 H=pbHelpers(R,m);const sp=m.rd32(B.flashBase),rv=m.rd32(B.flashBase+4);
 if(!B.vecOk(sp,rv)){R.halted='The build has no valid vector table, so the CPU cannot start.';return{R,H,step:()=>true}}
 m.reset();clk=m.sysclk();R.clk.push([0,clk]);
 const over=()=>!!R.halted||t>=tmax||!!(opt.stop&&opt.stop(H));
 // run up to n more cycles; true when the run is over (time is up, the stop rule holds, or the CPU halted)
 function step(n){const end=m.cy+n;
  while(m.cy<end&&!over()){
   const ck=m.sysclk();if(ck!==clk){t=now();c0=m.cy;clk=ck;R.clk.push([t,ck])}
   if(m.setPin)m.setPin();
   // an input that says when it next changes (f.next(t)) ends the chunk there, so an edge interrupt comes as fast as on the chip
   const c1=m.cy;let chunk=Math.max(64,Math.round(clk*0.00025));const ni=pbNextIn(IN,t);if(ni!=null){const k=Math.ceil((ni-t)*clk)+1;if(k<chunk)chunk=Math.max(1,k)}
   while(m.cy-c1<chunk&&!m.halted)m.step();
   t=now();c0=m.cy;R.t=t;while(TQ.length&&TQ[0][0]<=t&&m.rxByte)m.rxByte(0,TQ.shift()[1]);if(m.halted)R.halted='The CPU stopped after '+Math.round(t*1000)+' ms: '+m.halted}
  return over()}
 return{R,H,step}}
function pbNextIn(IN,t){let n=null;for(const k in IN){const f=IN[k];if(f.next){const x=f.next(t);if(x!=null&&x>t&&(n==null||x<n))n=x}}return n}
// what the checks can ask about one run
function pbHelpers(R,m){
 const lv=e=>e[1]>0?(((e[2]&1)&&e[3])||e[2]>=2?null:e[3]):null;     // driven level of an output pin, null when it does not drive
 const series=n=>{const out=[];let last;for(const e of R.ev[n]||[]){const v=lv(e);if(v!==last){out.push([e[0],v]);last=v}}return out};
 const H={
  get tEnd(){return R.t},get ser(){return R.ser},get baud(){return R.baud},get halted(){return R.halted},
  isOut:n=>(R.ev[n]||[]).some(e=>e[1]>0),
  levelAt:(n,t)=>{let v=null;for(const [ts,x] of series(n)){if(ts>t)break;v=x}return v},
  edges:n=>{const s=series(n).filter(x=>x[1]!==null),e=[];for(let i=1;i<s.length;i++)if(s[i][1]!==s[i-1][1])e.push(s[i][0]);return e},
  halves:n=>{const e=H.edges(n),h=[];for(let i=1;i<e.length;i++)h.push(e[i]-e[i-1]);return h},
  serAt:s=>{const i=R.ser.indexOf(s);return i<0?null:R.serT[i+s.length-1]},
  serTime:i=>R.serT[i],                                               // when character i of the output was sent
  get clkMax(){return Math.max(...R.clk.map(c=>c[1]))},
  clkAt:t=>{let v=R.clk[0][1];for(const [ts,c] of R.clk){if(ts>t)break;v=c}return v},
  reg:a=>m.rd32(a)>>>0,
  pwmEdges:n=>(R.pw[n]||[]).slice(),                                  // [[t, level]] of a PWM / match output
  dutyAt:(n,t)=>{let v=null;for(const [ts,d] of R.duty[n]||[]){if(ts>t)break;v=d}return v},
  get dac(){return R.dac},
  get sonar(){return R.sonar||[]},
  get i2c(){return R.i2c},
  get i2cDev(){return R.i2cDev},                                     // the lab's I2C device models, to look into after the run
  get spiDev(){for(const d of R.spiDev)if(d.settle)d.settle(1e9);return R.spiDev},                                      // the lab's SPI device models, to look into after the run                                            // [[time, address byte, answered]] of every I2C address phase                                    // [[time of the TRIG pulse, distance]] the HC-SR04 answered
  diag:re=>R.dg.some(s=>re.test(s))};
 return H}
function pbEval(P,r){return{halted:r.R.halted,t:r.R.t,ser:r.R.ser,list:P.checks.map(c=>{let v;try{v=c.f(r.H)}catch(e){v='This check could not run ('+e.message+').'}return{t:c.t,ok:v===true,msg:v===true?'':String(v)}})}}
// whole run at once (tests) or in slices that keep the page responsive (the button)
function pfCheckBytes(id,bytes){const P=PROBLEMS[id],r=pbRunner(P,bytes);while(!r.step(5e6));return pbEval(P,r)}
async function pfCheckAsync(P,bytes,progress){const r=pbRunner(P,bytes),T=(P.run&&P.run.tmax)||1;
 for(;;){const done=r.step(1.5e6);progress(Math.min(1,r.R.t/T));if(done)break;await new Promise(z=>setTimeout(z,0))}return pbEval(P,r)}

// ---------- the panel
let PB=null;   // the open lab: {id, P, res, busy}
const pbEsc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'})[c]);
const PBI={ok:'<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="8" fill="currentColor" opacity=".16"/><path d="M4.8 8.2l2.1 2.1 4.3-4.5" stroke="currentColor" stroke-width="1.8" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>',
 no:'<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="8" fill="currentColor" opacity=".16"/><path d="M5.5 5.5l5 5M10.5 5.5l-5 5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>',
 dot:'<svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="7" fill="none" stroke="currentColor" stroke-width="1.4" opacity=".5"/></svg>',
 lock:'<svg width="12" height="12" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><rect x="3.5" y="7" width="9" height="7" rx="1.5"/><path d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2"/></svg>',
 check:'<svg width="15" height="15" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 8.5l3 3 6-7"/></svg>',
 reset:'<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" aria-hidden="true"><path d="M3 8a5 5 0 1 0 1.6-3.7M3 2.5v3h3"/></svg>'};
const pbStore={get(k){try{return localStorage.getItem(k)}catch(e){return null}},set(k,v){try{v==null?localStorage.removeItem(k):localStorage.setItem(k,v)}catch(e){}}};
const pbSolved=()=>{try{return JSON.parse(pbStore.get('pf-solved')||'[]')}catch(e){return[]}};
function pbBoardSwitch(P){const pr=P.practice;if(!pr)return '';
 return `<div class="pboard"><span id="pblab">Board</span><div class="pseg" role="group" aria-labelledby="pblab">${pr.boards.map(b=>`<a href="/simulator/?problem=${pr.base}&amp;board=${b}"${b===pr.board?' aria-current="true"':''} data-board="${b}">${pbEsc(PRB[b].short)}</a>`).join('')}</div></div>`+
  (pr.boards.length<2?`<p class="pnote">Only on ${pbEsc(PRB[pr.board].name)}: ${pbEsc(pr.why||'the other board does not have this hardware.')}</p>`:'')+
  `<div class="ppins"><b>Pins on ${pbEsc(PRB[pr.board].name)}</b>${(P.pins||[]).map(([k,v])=>`<span>${pbEsc(k)}</span><code>${pbEsc(v)}</code>`).join('')}</div>`}
function pbPanel(id,P){
 return `<div class="pscroll"><a class="pback" href="${P.practice?'/practice/':P.url||'/courses/'}">&larr; ${P.practice?'All practice problems':P.course?'Back to the lesson':'All courses and short labs'}</a>
<span class="pk">${P.practice?'Practice · '+P.practice.n+' · '+P.practice.diff:P.course?'Lesson '+P.lesson+' · Lab':'Short lab'}</span><h1>${pbEsc(P.title)}</h1><div class="ptags">${P.tags.map(t=>`<span>${pbEsc(t)}</span>`).join('')}</div>${pbBoardSwitch(P)}
<div class="ptabs" role="tablist"><button role="tab" data-pt="text" aria-selected="true">Problem</button><button role="tab" data-pt="hints" aria-selected="false">Hints (${P.hints.length})</button><button role="tab" data-pt="sol" aria-selected="false">${PBI.lock} Solution</button></div>
<div data-pp="text"><p>${P.text}</p><ol>${P.steps.map(s=>`<li>${s}</li>`).join('')}</ol>${P.expect?`<b class="psub">Expected Serial output</b><pre class="pexp">${pbEsc(P.expect)}</pre>`:''}${P.note?`<p class="pnote">${P.note}</p>`:''}</div>
<div data-pp="hints" hidden><ol>${P.hints.map(h=>`<li>${h}</li>`).join('')}</ol></div>
<div data-pp="sol" hidden><p class="plock">${PBI.lock} The solution opens when every check passes. Try the hints first.</p></div></div>
<div class="pchecks"><div class="phd"><b>Checks</b><span id="pstat">Not checked yet</span></div><div class="pbars" id="pbars"></div><ul id="plist"></ul>
<div class="pbtns"><button class="btn pgo" id="pcheck">${PBI.check}Check my work</button><button class="btn pghost" id="preset">${PBI.reset}Reset code</button></div></div>`}
function pbRender(){if(!PB)return;const r=PB.res,st=r?r.list:PB.P.checks.map(c=>({t:c.t,ok:null,msg:''})),n=st.filter(x=>x.ok).length;
 $('pbars').innerHTML=st.map(x=>`<span class="${x.ok===true?'ok':x.ok===false?'no':''}"></span>`).join('');
 $('plist').innerHTML=(r&&r.halted?`<li class="no">${PBI.no}<div><b>The program stopped</b><p>${pbEsc(r.halted)}</p></div></li>`:'')+
  st.map(x=>`<li class="${x.ok===true?'ok':x.ok===false?'no':''}">${x.ok===true?PBI.ok:x.ok===false?PBI.no:PBI.dot}<div><b>${pbEsc(x.t)}</b>${x.msg?`<p>${pbEsc(x.msg)}</p>`:''}</div></li>`).join('');
 $('pstat').textContent=PB.busy||(r?n+' of '+st.length+' passed':'Not checked yet');$('pcheck').disabled=!!PB.busy}
function pbTab(k){$('prob').querySelectorAll('[data-pt]').forEach(b=>b.setAttribute('aria-selected',b.dataset.pt==k?'true':'false'));$('prob').querySelectorAll('[data-pp]').forEach(d=>d.hidden=d.dataset.pp!=k)}
function pbUnlock(){const box=$('prob').querySelector('[data-pp="sol"]');box.innerHTML='<p class="plock">Loading the solution…</p>';
 fetch('/solutions/'+(PB.P.sol||PB.id)+'.c').then(r=>r.ok?r.text():Promise.reject(new Error(r.status))).then(t=>{box.innerHTML='<p>One way to solve it. Yours passes the same checks.</p><pre class="psol">'+pbEsc(t)+'</pre>'})
 .catch(()=>{box.innerHTML='<p class="plock">The solution could not be loaded on this page.</p>'})}
function pbPassed(){const P=PB.P,s=pbSolved();if(s.indexOf(PB.id)<0){s.push(PB.id);pbStore.set('pf-solved',JSON.stringify(s))}
 if(P.practice){pbPracticeSolved(P);pbUnlock();return}
 if(P.course){let p={},l={};try{p=JSON.parse(pbStore.get('pf-progress')||'{}');l=JSON.parse(pbStore.get('pf-last')||'{}')}catch(e){}
  const a=p[P.course.slug]||[];if(a.indexOf(P.lesson)<0)a.push(P.lesson);p[P.course.slug]=a;l.course=P.course.slug;pbStore.set('pf-progress',JSON.stringify(p));pbStore.set('pf-last',JSON.stringify(l))}
 pfToast('Every check passed'+(P.course?': lesson '+P.lesson+' is marked as done. <a href="'+P.url+'">Back to the lesson</a>':'. Well done.'));pbUnlock()}
async function pbCheck(){if(!PB||PB.busy||building)return;
 if(PB.P.practice){const d=pfPracticeGet();d.tries[PB.P.practice.base]=(d.tries[PB.P.practice.base]||0)+1;pfPracticeSet(d)}
 if(FW.dirty||!FW.bytes){
  if(!CAN){PB.res=null;pbRender();$('pstat').textContent='Checks build your code first, and the compile server cannot be reached from this page.';return}
  PB.busy='Building…';pbRender();await doBuild();
  if(FW.dirty||!FW.bytes){PB.busy=false;pbRender();$('pstat').textContent='The build failed: see the Build Log.';return}}
 PB.busy='Checking… 0 %';pbRender();
 let res;try{res=await pfCheckAsync(PB.P,FW.bytes,f=>{PB.busy='Checking… '+Math.round(f*100)+' %';$('pstat').textContent=PB.busy})}
 catch(e){res={halted:'The check run failed: '+e.message,list:PB.P.checks.map(c=>({t:c.t,ok:false,msg:''}))}}
 PB.busy=false;PB.res=res;pbRender();setDock('serial');
 if(!res.halted&&res.list.every(x=>x.ok))pbPassed()}
function pbReset(){if(!PB)return;const old=$('code').value;setFw({name:PB.id+'.bin',bytes:null,src:PB.P.starter,dirty:true,used:0});pbStore.set('pf-code:'+PB.id,null);PB.res=null;pbRender();
 pfToast('The starter code is back. <a href="#" id="pundo">Undo</a>');const u=$('pundo');if(u)u.onclick=e=>{e.preventDefault();setFw({name:PB.id+'.bin',bytes:null,src:old,dirty:true,used:0});pbStore.set('pf-code:'+PB.id,old);$('pfToast').className=''}}
// a practice problem is opened by its base id and a board: pr-blink + bluepill -> PROBLEMS['pr-blink--bluepill']
function pbResolve(id,board){if(PROBLEMS[id])return id;const vs=Object.keys(PROBLEMS).filter(k=>k.startsWith(id+'--'));if(!vs.length)return id;
 const want=board||pbStore.get('pf-board')||'lpc1768';return vs.includes(id+'--'+want)?id+'--'+want:vs[0]}
function pfOpenProblem(id){const P=PROBLEMS[id];if(!P){pfToast('There is no lab called "'+pbEsc(id)+'". <a href="/courses/">See the courses</a>');return false}
 PB={id,P,res:null,busy:false};document.body.classList.add('problem');
 if(BRD.id!=P.board)setBoard(P.board);
 if(!run)applyCircuit(P.circuit);
 EXCUR=-1;
 setFw({name:id+'.bin',bytes:null,src:pbStore.get('pf-code:'+id)||P.starter,dirty:true,used:0});
 blog('Lab: '+P.title+'. Edit main.c, then press Check my work: it builds the code and runs the checks.',true);
 const cr=$('top').querySelector('.crumb');if(cr){cr.firstElementChild.textContent=P.practice?'Practice':'Courses';cr.firstElementChild.href=P.practice?'/practice/':'/courses/';
  $('pname').innerHTML=P.practice?'Problem '+P.practice.n:P.course?`<a href="${P.course.url}" style="color:inherit;text-decoration:none">${pbEsc(P.course.title)}</a>`:'Short labs'}
 document.title=P.title+' · PinForge';
 const a=document.createElement('aside');a.id='prob';a.setAttribute('aria-label','Lab');a.innerHTML=pbPanel(id,P);
 // the lab runs the full height on the left; code, circuit and the bottom panel share the column beside it
 const row=document.createElement('div'),col=document.createElement('div');row.id='pbody';col.id='pcol';$('work').parentNode.insertBefore(row,$('work'));
 row.appendChild(a);row.appendChild(col);col.appendChild($('work'));col.appendChild($('dock'));
 const b=document.createElement('button');b.className='tb pv';b.dataset.v='problem';b.textContent='Lab';b.onclick=()=>setView('problem');$('views').insertBefore(b,$('views').firstChild);
 a.querySelectorAll('[data-pt]').forEach(x=>x.onclick=()=>pbTab(x.dataset.pt));$('pcheck').onclick=pbCheck;$('preset').onclick=pbReset;
 if(pbSolved().indexOf(id)>=0)pbUnlock();
 pbRender();if(matchMedia('(max-width:900px)').matches)setView('problem');return true}
$('code').addEventListener('input',()=>{if(PB&&fileTab=='c')pbStore.set('pf-code:'+PB.id,$('code').value)});
{const q=new URLSearchParams(location.search),id=q.get('problem');if(id){const r=pbResolve(id,q.get('board'));if(PROBLEMS[r]&&PROBLEMS[r].practice)pbStore.set('pf-board',PROBLEMS[r].board);pfOpenProblem(r)}}

// ---------- practice progress (kept in this browser until accounts exist): solved problems, days with a solve, tries
function pfPracticeGet(){let d;try{d=JSON.parse(pbStore.get('pf-practice')||'{}')}catch(e){d={}}d.solved=d.solved||{};d.days=d.days||{};d.tries=d.tries||{};return d}
function pfPracticeSet(d){pbStore.set('pf-practice',JSON.stringify(d))}
const pfDay=t=>{const x=new Date(t);return x.getFullYear()+'-'+String(x.getMonth()+1).padStart(2,'0')+'-'+String(x.getDate()).padStart(2,'0')};
// the current streak: days in a row with a solve, ending today (or yesterday, if today has none yet)
// the problem of the day: the same for everyone on a date, going round the list (site/practice.js has the same rule)
function pfPotd(day){const [y,m,dd]=day.split('-').map(Number);return PRACTICE_META[Math.floor(Date.UTC(y,m-1,dd)/864e5)%PRACTICE_META.length].id}
function pfStreak(days,now){let t=now||Date.now(),n=0;if(!days[pfDay(t)])t-=864e5;while(days[pfDay(t)]){n++;t-=864e5}return n}
function pbPracticeSolved(P){const pr=P.practice,d=pfPracticeGet(),before=Object.keys(d.solved).length,isNew=!d.solved[pr.base],today=pfDay(Date.now());
 const first=(d.tries[pr.base]||1)===1;
 if(isNew)d.solved[pr.base]={b:pr.board,at:today,first,diff:pr.diff,topic:pr.topic,boards:{[pr.board]:1}};
 else{const x=d.solved[pr.base];x.boards=Object.assign(x.boards||{[x.b]:1},{[pr.board]:1})}
 d.days[today]=(d.days[today]||0)+1;d.log=[{id:pr.base,b:pr.board,t:Date.now()}].concat(d.log||[]).slice(0,50);
 const potd=pfPotd(today)===pr.base;if(potd){d.potd=d.potd||{};d.potd[today]=1}
 pfPracticeSet(d);
 const year=today.slice(0,4),active=Object.keys(d.days).filter(k=>k.startsWith(year)).length,streak=pfStreak(d.days),total=PRACTICE_META.length;
 const ofDiff=Object.values(d.solved).filter(x=>x.diff===pr.diff).length,allDiff=PRACTICE_META.filter(x=>x.diff===pr.diff).length;
 const goal=active<50?50:active<100?100:300,next=PRACTICE_META.find(x=>!d.solved[x.id]&&x.boards.includes(pr.board))||PRACTICE_META.find(x=>!d.solved[x.id]);
 const old=$('pmodal');if(old)old.remove();
 const m=document.createElement('div');m.id='pmodal';m.innerHTML=`<div class="pm" role="dialog" aria-modal="true" aria-labelledby="pmt">
<div class="pmh"><span class="pmok">${PBI.check}</span><div><h2 id="pmt">All checks passed</h2><p>Solved on ${pbEsc(PRB[pr.board].name)}${first&&isNew?' · first try':''}</p></div></div>
<div class="pmbox">${isNew?`<div><span>Problems solved</span><span><i>${before} →</i> <b>${before+1}</b> <i>of ${total}</i></span></div><div><span>${pbEsc(pr.diff)} problems</span><span><b>${ofDiff}</b> <i>of ${allDiff}</i></span></div>`:`<div><span>Solved again</span><span><i>already counted, but it keeps your streak</i></span></div>`}
<div class="pmd"><div><span>Active days in ${year}</span><span><b>${active}</b> <i>of ${goal}</i></span></div><div class="pmbar"><span style="width:${Math.min(100,Math.round(active/goal*100))}%"></span></div><i>${goal-active>0?(goal-active)+' more days for the '+goal+' Days badge':'You earned the '+goal+' Days badge'}</i></div></div>
<div class="pmstreak"><b>${streak} day streak.</b> Today is done.${potd?' You solved the problem of the day.':''}</div>
<p class="pmnote">Practice does not change your contest rating. Weekly contests are coming soon.</p>
<div class="pmbtns">${next?`<a class="btn pgo" href="/simulator/?problem=${next.id}&amp;board=${next.boards.includes(pr.board)?pr.board:next.boards[0]}">Next problem</a>`:`<a class="btn pgo" href="/practice/">All problems</a>`}<a class="btn pghost" href="/practice/progress/">My progress</a><button class="btn pghost" type="button" id="pmclose">Back to code</button></div></div>`;
 document.body.appendChild(m);const c=$('pmclose');c.onclick=()=>m.remove();c.focus();m.addEventListener('keydown',e=>{if(e.key==='Escape')m.remove()})}
