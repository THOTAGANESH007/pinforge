// ---------- the student's own projects (25 Dec 2026): the code and the circuit, saved in the student's account by themselves
// /simulator/?project=<id>   one of the student's projects; every change is saved 1.5 s later (on a plain static host, with no
//                            account server, in this browser instead: localStorage pf-projs = the list, pf-proj:<id> = each one)
// /simulator/?shared=<id>    a project another student shared on the Community page; &remix=1 makes it the student's own copy
// start=blank (New project)  a new project: its id goes into the address, so a reload opens it again
// An example, a lesson or the playground is not a project until "Save as my project". A practice problem keeps its own code (problem-mode.js).
let PJ=null;   // {id, own, name, ready, saved (what was saved last), sid (its Community share), busy, err}
const PJAPI='/api/account/projects';
function pjNewId(){const a=new Uint8Array(10);try{crypto.getRandomValues(a)}catch(e){for(let i=0;i<10;i++)a[i]=Math.random()*256|0}
 let s='';for(const x of a)s+='abcdefghijklmnopqrstuvwxyz0123456789'[x%36];return s}
// who keeps the projects: 'acc' (signed in), 'local' (no account server), 'guest' (accounts on, not signed in) or 'wait'
function pjWho(){const A=window.PFACC;if(!A||!A.ready)return 'wait';if(!A.on)return 'local';return A.user?'acc':'guest'}
function pjCircuit(){return{parts:parts.map(p=>{const o={id:p.id,type:p.type,x:p.x,y:p.y,rot:p.rot||0,attrs:{...(p.attrs||{})}};if(p.val!=null&&p.val!==2048)o.val=p.val;if(p.pos)o.pos=p.pos;return o}),
 wires:wires.map(w=>{const n=[w[0],w[1],w[2]||'green'];if(w.pts&&w.pts.length)n.push(w.pts.map(q=>q.slice()));return n})}}
function pjDoc(){return{name:PJ.name,board:BRD.id,code:FW&&FW.src!=null?FW.src:'',circuit:pjCircuit(),baud:MONB}}
function pjApply(d){
 if(run)stopSim();
 if(BOARDS[d.board]&&d.board!==BRD.id)setBoard(d.board);
 EXCUR=-1;const c=d.circuit||{};
 applyCircuit({parts:(c.parts||[]).filter(p=>p&&D[p.type]),wires:(c.wires||[]).filter(w=>Array.isArray(w)&&w.length>=2).map(w=>{const n=[w[0],w[1],w[2]||'green'];if(Array.isArray(w[3]))n.pts=w[3];return n})});
 setFw({name:'main.c',bytes:null,src:typeof d.code=='string'&&d.code?d.code:(BRD.blank||LPC_BLANK),dirty:true,used:0});
 if(d.baud)setBaud(d.baud)}
// this browser's copies (only without an account server)
const pjLocal={
 list(){try{const l=JSON.parse(localStorage.getItem('pf-projs')||'[]');return Array.isArray(l)?l:[]}catch(e){return[]}},
 get(id){try{return JSON.parse(localStorage.getItem('pf-proj:'+id)||'null')}catch(e){return null}},
 put(id,d){const t=new Date().toISOString(),old=this.get(id)||{};const doc={...d,created:old.created||t,updated:t,shared:null};
  localStorage.setItem('pf-proj:'+id,JSON.stringify(doc));
  const l=this.list().filter(x=>x.id!==id);l.push({id,name:doc.name,board:doc.board,parts:doc.circuit.parts.length,created:doc.created,updated:t,shared:null});
  localStorage.setItem('pf-projs',JSON.stringify(l))}};
function pjStatus(t,title){const b=$('pjSave');if(!b)return;b.textContent=t;b.title=title||''}
function pjShow(){
 const bar=$('pjBar');if(!bar)return;
 const inLab=typeof PB!='undefined'&&!!PB,who=pjWho();
 bar.hidden=inLab||who=='guest';
 const own=!!(PJ&&PJ.own);
 $('pjShare').hidden=!(own&&PJ.ready&&who=='acc');
 try{$('pname').contentEditable=own&&PJ.ready?'plaintext-only':'false'}catch(e){$('pname').contentEditable=own&&PJ.ready?'true':'false'}
 $('pname').title=own?'Click to rename the project':'';
 if(!own){pjStatus('Save as my project','Keep a copy of this code and circuit in your projects');return}
 if(!PJ.ready)return pjStatus('Opening…');
 if(PJ.err)return pjStatus('Not saved',PJ.err);
 const same=PJ.saved===JSON.stringify(pjDoc());
 pjStatus(PJ.busy?'Saving…':same?'Saved':'Saving…',who=='local'?'Saved in this browser':'Saved in your account')}
// save now if anything changed since the last save
function pjSave(force){
 if(!PJ||!PJ.own||!PJ.ready||PJ.busy)return Promise.resolve();
 const who=pjWho(),d=pjDoc(),j=JSON.stringify(d);
 if(j===PJ.saved&&!force)return Promise.resolve();
 if(who=='local'){try{pjLocal.put(PJ.id,d);PJ.saved=j;PJ.err=''}catch(e){PJ.err='This browser could not save it (storage full?)'}pjShow();return Promise.resolve()}
 if(who!='acc')return Promise.resolve();
 PJ.busy=true;pjShow();const pj=PJ;
 return fetch(PJAPI+'/'+pj.id,{method:'PUT',credentials:'same-origin',headers:{'Content-Type':'application/json','X-PF':'1'},body:j})
  .then(r=>r.json().catch(()=>({})).then(o=>{if(!r.ok)throw new Error(o.error||('error '+r.status));return o}))
  .then(()=>{pj.saved=j;pj.err=''})
  .catch(e=>{pj.err=e.message==='Failed to fetch'?'No connection: it is saved again once the connection is back':e.message})
  .finally(()=>{pj.busy=false;pjShow()})}
function pjOpen(id){
 PJ={id,own:true,name:'',ready:false,saved:null,sid:null,busy:false,err:''};pfProjectName('Opening your project…');pjShow();
 const got=d=>{if(!d)return pjMissing();pjApply(d);PJ.name=d.name||'My project';PJ.sid=d.shared||null;pfProjectName(PJ.name);PJ.ready=true;PJ.saved=JSON.stringify(pjDoc());pjShow();
  blog('Your project "'+PJ.name+'" is open. Changes are saved by themselves.',true)};
 pjWhen(who=>{
  if(who=='local')return got(pjLocal.get(id));
  if(who!='acc')return;
  fetch(PJAPI+'/'+id,{credentials:'same-origin'}).then(r=>r.ok?r.json():null).then(o=>got(o&&o.project)).catch(()=>{PJ.err='Could not open it: check the connection and reload';pfProjectName('Project');pjShow()})})}
function pjMissing(){PJ=null;pfProjectName('Project not found');pjShow();blog('That project is not in your projects (it was deleted, or it belongs to another account). Start a new one from Projects.',true)}
function pjNew(name,from){   // make what is on screen the student's own project
 PJ={id:pjNewId(),own:true,name:String(name||'My project').trim().slice(0,60)||'My project',ready:true,saved:null,sid:null,busy:false,err:''};
 pfProjectName(PJ.name);
 try{history.replaceState(null,'','/simulator/?project='+PJ.id)}catch(e){}
 if(from)fetch('/api/community/'+from+'/remix',{method:'POST',credentials:'same-origin',headers:{'X-PF':'1'}}).catch(()=>{});
 pjShow();return pjSave(true)}
function pjOpenShared(sid,remix){
 pfProjectName('Opening the shared project…');
 fetch('/api/community/'+encodeURIComponent(sid),{credentials:'same-origin'}).then(r=>r.ok?r.json():Promise.reject(new Error(r.status==404?'it is not shared any more':'error '+r.status))).then(o=>{
  const d=o.project;pjApply(d);PJ={id:null,own:false,shared:sid,name:d.title,ready:true};
  pfProjectName(d.title+' · by '+d.author);
  blog('"'+d.title+'" by '+d.author+(d.about?': '+d.about:'')+'\nPress Run to try it. "Save as my project" gives you your own copy to change.',true);
  if(remix)pjWhen(who=>{if(who=='acc'||who=='local')pjNew(d.title,sid).then(()=>blog('This is now your own copy of "'+d.title+'". Change it as you like: it is saved by itself.',true))});
  pjShow()}).catch(e=>{pfProjectName('Shared project');log('Could not open the shared project: '+e.message)})}
// run f(who) once the account script knows who is here
function pjWhen(f){const w=pjWho();if(w!='wait')return f(w);let done=false;const go=()=>{if(done)return;const v=pjWho();if(v=='wait')return;done=true;f(v)};
 addEventListener('pf-account',go);const t=setInterval(()=>{go();if(done)clearInterval(t)},300);setTimeout(()=>{if(!done){done=true;clearInterval(t);f(window.PFACC?pjWho():'local')}},8000)}
// ---------- the Share box ----------
function pjShareOpen(){
 const dl=$('pjDlg');dl.hidden=false;$('pjTitle').value=PJ.name;$('pjAbout').value=$('pjAbout').value||'';
 $('pjUnshare').hidden=!PJ.sid;$('pjGo').textContent=PJ.sid?'Share the new version':'Share on Community';$('pjMsg').innerHTML=PJ.sid?'This project is on the <a href="/community/#shared" target="_blank" rel="noopener">Community page</a>. Changes show there after you share again.':'Anyone can see a shared project, run it and remix it. Your name shows as your first name and the first letter of your last name.';
 $('pjTitle').focus()}
function pjShareGo(off){
 const msg=$('pjMsg');msg.textContent=off?'Taking it off…':'Sharing…';
 pjSave().then(()=>fetch(PJAPI+'/'+PJ.id+'/share',{method:off?'DELETE':'POST',credentials:'same-origin',headers:{'Content-Type':'application/json','X-PF':'1'},
  body:off?undefined:JSON.stringify({title:$('pjTitle').value,about:$('pjAbout').value})})).then(r=>r.json().then(o=>{if(!r.ok)throw new Error(o.error||'error '+r.status);return o}))
  .then(o=>{PJ.sid=o.shared||null;$('pjUnshare').hidden=!PJ.sid;$('pjGo').textContent=PJ.sid?'Share the new version':'Share on Community';
   msg.innerHTML=PJ.sid?'Shared. See it on the <a href="/community/#shared" target="_blank" rel="noopener">Community page</a>.':'It is no longer on the Community page.'})
  .catch(e=>{msg.textContent='Could not do it: '+e.message})}
(function pjStart(){
 const bar=$('pjBar');if(!bar)return;
 $('pjSave').addEventListener('click',()=>{if(PJ&&PJ.own){PJ.err='';pjSave(true);return}
  const who=pjWho();if(who=='guest'){location.href=window.PFACC.signinUrl();return}
  pjNew(PJ&&PJ.shared?PJ.name:$('pname').textContent,PJ&&PJ.shared).then(()=>blog('Saved in your projects as "'+PJ.name+'". From now on every change is saved by itself.',true))});
 $('pjShare').addEventListener('click',()=>{const dl=$('pjDlg');if(!dl.hidden){dl.hidden=true;return}pjShareOpen()});
 $('pjGo').addEventListener('click',()=>pjShareGo(false));$('pjUnshare').addEventListener('click',()=>pjShareGo(true));$('pjClose').addEventListener('click',()=>{$('pjDlg').hidden=true});
 const pn=$('pname');
 pn.addEventListener('keydown',e=>{if(e.key=='Enter'){e.preventDefault();pn.blur()}if(e.key=='Escape'){pn.textContent=PJ&&PJ.name||pn.textContent;pn.blur()}});
 pn.addEventListener('blur',()=>{if(!PJ||!PJ.own)return;const n=pn.textContent.replace(/\s+/g,' ').trim().slice(0,60);if(n){PJ.name=n;pfProjectName(n)}else pn.textContent=PJ.name});
 setInterval(()=>{if(PJ&&PJ.own&&PJ.ready&&!PJ.busy){if(PJ.saved!==JSON.stringify(pjDoc()))pjSave();else if(!PJ.err)pjShow()}},1500);
 addEventListener('pagehide',()=>{if(!PJ||!PJ.own||!PJ.ready)return;const d=pjDoc(),j=JSON.stringify(d);if(j===PJ.saved)return;const who=pjWho();
  if(who=='local'){try{pjLocal.put(PJ.id,d)}catch(e){}}else if(who=='acc'&&j.length<60000){try{fetch(PJAPI+'/'+PJ.id,{method:'PUT',keepalive:true,credentials:'same-origin',headers:{'Content-Type':'application/json','X-PF':'1'},body:j})}catch(e){}}});
 addEventListener('beforeunload',e=>{if(PJ&&PJ.own&&PJ.ready&&(PJ.busy||PJ.saved!==JSON.stringify(pjDoc()))&&pjWho()=='acc'){e.preventDefault();e.returnValue=''}});
 addEventListener('pf-account',pjShow);
 const q=new URLSearchParams(location.search),pid=q.get('project'),sid=q.get('shared');
 if(pid&&/^[a-z0-9]{6,16}$/.test(pid))pjOpen(pid);
 else if(sid&&/^[a-f0-9]{12}$/.test(sid))pjOpenShared(sid,q.get('remix')=='1');
 else if(q.get('start')=='blank')pjWhen(who=>{if(who=='acc'||who=='local')pjNew(q.get('name')||'Blank project')});
 pjShow()})();
