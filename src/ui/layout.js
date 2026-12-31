// ---------- tabs & layout
function setView(v){view=v;$('work').dataset.v=v;document.querySelectorAll('#views .tb').forEach(b=>b.classList.toggle('a',b.dataset.v==v));setTimeout(()=>{laDraw()},30)}
document.querySelectorAll('#views .tb').forEach(b=>b.onclick=()=>setView(b.dataset.v));addEventListener('resize',()=>setView(view));
// setDock(d) shows the bottom-panel window d (p-d). While debugging the panel has three tab groups and debugger-ui.js places it (dwSetDock).
// dkOn(d): is that window on screen (its tab chosen in its group, the panel open)? The windows draw only then.
let dwOn=false;
function dkOn(d){const p=$('p-'+d);if(!p||!p.classList.contains('a'))return false;const dk=$('dock');if(dk.classList.contains('min')&&!dk.classList.contains('full'))return false;const g=p.parentElement&&p.parentElement.parentElement;return!(g&&g.classList.contains('dwempty'))}
const dkPlain=d=>['serial','regs','dma','i2c','build','logic','scope'].includes(d);   // the windows of the panel outside the debugger
function setDock(d){if(dwOn&&dwSetDock(d))return;document.querySelectorAll('#dtabs .tb[data-d]').forEach(b=>b.classList.toggle('a',b.dataset.d==d));document.querySelectorAll('#dp .dpane').forEach(p=>p.classList.toggle('a',p.id=='p-'+d));$('dock').classList.remove('min');const sig=d=='scope'||d=='logic';$('dock').classList.toggle('tall',sig);const sb=$('sgBtn');if(sb)sb.classList.toggle('a',sig);if(!sig){sgPrev=d;$('dock').classList.remove('full')}dockT=d;if(d=='logic')setTimeout(()=>{if(!laFitted&&(run||simT>0))laAutoFit();else laDraw()},30);if(d=='scope')setTimeout(()=>scDraw(true),30);regsDraw();dmaDraw();i2cMonDraw();if(typeof dxShow=='function')dxShow()}
let dockT='serial',sgPrev='serial';   // sgPrev: the tab a signal screen's Close goes back to (signals.js)
document.querySelectorAll('#dtabs .tb[data-d]').forEach(b=>b.onclick=()=>setDock(b.dataset.d));
$('dmin').onclick=()=>{$('dock').classList.toggle('min');$('dmin').innerHTML=$('dock').classList.contains('min')?'&#9652;':'&#9662;';setTimeout(laDraw,30)};
// ---------- status / chips
function chips(){const m=$('chipMode'),b=$('chipBuild');m.className='chip'+(run?' run':'');m.textContent=run?'Running · circuit locked':'Edit mode';
 let t='Ready',c='chip';if(building){t='Building…';c='chip warn'}else if(FW&&FW.dirty){t='Code changed';c='chip warn'}else if(FW&&FW.info){t='Built · '+FW.info.size+' B';c='chip ok'}else if(FW&&FW.src==null){t='Binary loaded';c='chip ok'}
 b.className=c;b.textContent=t;$('circPane').classList.toggle('locked',run);$('sb').disabled=!run;$('sb').title=run?'':'Run the program first: it receives what you send';$('plus').disabled=run;$('plus').title=run?'Circuit is locked while running — press Stop to add parts':'Add a part';
 $('bBuild').disabled=building||!CAN||(FW&&FW.src==null);$('bBuild').title=CAN?'Compile main.c (Ctrl+B)':'Needs the hosted compile server';$('bRun').disabled=run||building;$('bStop').disabled=!run;
 $('stRun').textContent=run?'Running':'Stopped';$('stFlash').textContent=FW&&FW.bytes?'Flash '+(FW.info?FW.info.size:FW.used||'–')+' / '+BRD.flashSize+' B':'Flash –';$('code').readOnly=!codeEditable();$('brd').disabled=run;$('ld').disabled=run;noteUpdate();barKey='';bar()}
// ---------- build log / serial
const log=t=>{const c=$('con');c.textContent+=t+'\n';c.scrollTop=1e9};
const blog=(t,reset)=>{const b=$('blog');b.textContent=(reset?'':b.textContent+'\n')+t};
function sendSerial(){const v=$('si').value;if(!v||!(M&&run))return;rx+=v+'\n';   // (stopped: the text stays in the box; Send is off until Run)
 $('si').value='';if(M&&run){log('> '+v);termSend(v+'\n')}}
$('sb').onclick=sendSerial;$('si').addEventListener('keydown',e=>{if(e.key=='Enter')sendSerial()});
