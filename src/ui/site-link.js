// ---------- the website around the simulator: theme switch, Debug (coming soon), the project name, and start settings from the URL
// /simulator/?board=lpc1768&example=lpc_start&name=my%20blinky    /simulator/?board=bluepill&start=blank    (?problem=… is problem-mode.js)
// The theme is html[data-pf-theme] = 'light' | 'dark', set before the page paints from localStorage 'pf-theme' (shared with the website pages).
// Not data-theme: a page viewer (the claude.ai preview) sets that attribute on every page it loads.
function pfToast(html){let t=$('pfToast');if(!t){t=document.createElement('div');t.id='pfToast';t.setAttribute('role','status');document.body.appendChild(t)}
 t.innerHTML=html;t.className='on';clearTimeout(pfToast.tm);pfToast.tm=setTimeout(()=>{t.className=''},4500)}
function pfTheme(){return document.documentElement.getAttribute('data-pf-theme')=='dark'?'dark':'light'}
function pfThemeLabel(){const b=$('thm');if(!b)return;const d=pfTheme()=='dark';b.setAttribute('aria-label',d?'Switch to the light theme':'Switch to the dark theme');b.title=d?'Light theme':'Dark theme'}
function pfSetTheme(t,keep){document.documentElement.setAttribute('data-pf-theme',t);if(keep!==false)try{localStorage.setItem('pf-theme',t)}catch(e){}pfThemeLabel();laDraw()}
if($('thm'))$('thm').addEventListener('click',()=>pfSetTheme(pfTheme()=='dark'?'light':'dark'));
addEventListener('storage',e=>{if(e.key=='pf-theme'&&(e.newValue=='light'||e.newValue=='dark'))pfSetTheme(e.newValue,false)});
pfThemeLabel();
if($('bDebug'))$('bDebug').addEventListener('click',()=>pfToast('Breakpoints and stepping are coming soon. <a href="/debugger/" target="_blank" rel="noopener">See the preview</a>'));

// a blank LPC1768 project (the Blue Pill has the 'blank' example)
const LPC_BLANK='#include <stdint.h>\n#include "lpc17xx.h"\n\nint main(void) {\n    /* your code here */\n    for (;;) {\n    }\n}\n';
function pfProjectName(n){n=String(n||'').trim().slice(0,60);if(!n)return;$('pname').textContent=n;document.title=n+' · PinForge'}
function urlStart(q){
 const want=q.get('board'),exId=q.get('example'),blank=q.get('start')=='blank';
 const ex=exId?EXS.findIndex(e=>e.id==exId):-1,exBoard=ex>=0?(EXS[ex].board||'bluepill'):null;
 const board=BOARDS[want]?want:exBoard;
 if(board&&board!=BRD.id)setBoard(board);
 if(blank){
  const i=EXS.findIndex(e=>e.id=='blank'&&(e.board||'bluepill')==BRD.id);
  if(i>=0)loadExample(i);
  else{EXCUR=-1;
   if(!run)applyCircuit({parts:[],wires:[]});setFw({name:'main.bin',bytes:null,src:LPC_BLANK,dirty:true,used:0});blog('Blank project: write main.c, then press Build.',true)}
 }else if(ex>=0&&exBoard==BRD.id)loadExample(ex);
 pfProjectName(q.get('name')||(blank?'Blank project':ex>=0?EXS[ex].title.split(': ')[0]:''));   // an example from Community shows its name
 const ls=q.get('lesson');if(ls&&/^[\w-]{1,80}$/.test(ls))pfOpenLesson(ls,q.get('draft')=='1');
}
// a course lesson's "Open in simulator" button: /simulator/?lesson=<id> loads its circuit and its code (the website writes /lessons/<id>.json
// for every published lesson). With &draft=1 the team sees a lesson that is not published yet (the admin's API, behind its sign-in).
function pfOpenLesson(id,draft){
 const url=draft?'/admin/api/articles/'+encodeURIComponent(id)+'/sim':'/lessons/'+encodeURIComponent(id)+'.json';
 fetch(url,{credentials:'same-origin'}).then(r=>{if(!r.ok)throw new Error(r.status==404?'it is not published yet':r.status==401?'sign in to the admin first':'error '+r.status);return r.json()}).then(L=>{
  if(L.lesson)L=L.lesson;
  if(BOARDS[L.board]&&L.board!=BRD.id)setBoard(L.board);
  EXCUR=-1;setBaud(L.baud||(BRD&&BRD.baud)||9600);setFmt('8N1');
  if(L.circuit&&!run)applyCircuit(L.circuit);
  setFw({name:'main.c',bytes:null,src:L.code||LPC_BLANK,dirty:true,used:0});
  pfProjectName((L.n?L.n+' ':'')+(L.title||'Lesson'));
  blog('The circuit and code of lesson '+(L.n||id)+' are loaded: press Build, then Run.',true);
 }).catch(e=>log('Could not open the lesson: '+e.message))}
try{urlStart(new URLSearchParams(location.search))}catch(e){log('Could not read the page address: '+e.message)}
