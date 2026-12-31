// ===== Signals ▾ (the user's design, 22 Dec 2026): one drop-down in the bottom panel, in Run and in the debugger, that opens the Logic Analyzer,
// each Oscilloscope (DSO) and each CRO on the circuit. Each item says in one line what it shows and which pins or probes feed it; an instrument
// that is not on the circuit says how to add one. The screens open big (#dock.tall), can go full screen (#dock.full, Esc leaves) and close back
// to the tab that was open before (sgPrev, kept by setDock).
const SG_ICON={la:'<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M3 7h3V4h4v3h4V4h4v3h3M3 17h5v-3h5v3h3v-3h5"/></svg>',
 dso:'<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M5 14c2 0 2-6 4-6s2 8 4 8 2-6 4-6 1 3 2 3"/></svg>',
 cro:'<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="8"/><path d="M6 13c2-4 4 2 6-2s4 2 6-1"/></svg>'};
// the probes of a scope, as board pins
const sgProbes=p=>[...Array(scN(p)).keys()].filter(k=>scWired(p,k)).map(k=>scWhere1(p,k).pin);
function sgItems(){const it=[],ch=laChannels(),pr=probes();
 it.push({k:'la',t:'Logic Analyzer',d:'On / off pins over time: timing, PWM, UART and I²C bytes.',s:pr.length?'Wired to '+parts.filter(q=>q.type=='la').map(q=>q.id).join(', ')+': '+ch.filter(c=>c.probe).map(c=>c.probe+' '+(c.pin||'–')).slice(0,4).join(', ')+(pr.length>4?' …':''):ch.length?ch.length+' pin'+(ch.length==1?'':'s')+' your program uses':'Shows the pins your program uses once it runs',on:true});
 const sc=scParts();
 sc.filter(q=>q.type=='dso').forEach(q=>{const pp=sgProbes(q);it.push({k:'dso',id:q.id,t:'Oscilloscope · '+q.id,d:'Real voltages on 4 channels, with frequency, duty and volts.',s:pp.length?'Probes on '+pp.join(', '):'No probe wired yet: wire CH1 to CH4 to the pins to measure',on:true})});
 if(!sc.some(q=>q.type=='dso'))it.push({k:'dso',t:'Oscilloscope',d:'Real voltages on 4 channels, with frequency, duty and volts.',s:'Not on the circuit yet: add one with + Add a part',on:false});
 sc.filter(q=>q.type=='cro').forEach(q=>{const pp=sgProbes(q);it.push({k:'cro',id:q.id,t:'CRO · '+q.id,d:'Analog-style screen, 2 channels and X-Y mode.',s:pp.length?'Probes on '+pp.join(', '):'No probe wired yet: wire CH1 and CH2',on:true})});
 if(!sc.some(q=>q.type=='cro'))it.push({k:'cro',t:'CRO',d:'Analog-style screen, 2 channels and X-Y mode.',s:'Not on the circuit yet: add one with + Add a part',on:false});
 return it}
let sgFrom=null;
function sgMenuOpen(btn){const m=$('sgMenu');if(!m.hidden&&sgFrom===btn){sgMenuClose();return}sgFrom=btn;const cur=dkOn('logic')?'la':dkOn('scope')&&scCur()?scCur().id:null;
 m.innerHTML='<span class="sgh">Show signals</span>'+sgItems().map(i=>`<button type="button" role="menuitem" data-sgk="${i.k}"${i.id?` data-sgid="${i.id}"`:''}${i.on?'':' aria-disabled="true"'} class="${(i.k=='la'&&cur=='la')||(i.id&&i.id==cur)?'cur':''}${i.on?'':' off'}"><span class="ic ${i.k}">${SG_ICON[i.k]}</span><span class="tx"><b>${escH(i.t)}</b><span class="d">${i.d}</span><span class="s">${escH(i.s)}</span></span></button>`).join('')
  +`<span class="f">${DBG.on?'The same menu is in the simulator (Run).':'The same menu is in the debugger.'}</span>`;
 m.hidden=false;btn.setAttribute('aria-expanded','true');
 const r=btn.getBoundingClientRect(),mh=m.offsetHeight,mw=m.offsetWidth,up=r.top-mh-8>=8;m.style.left=Math.max(8,Math.min(innerWidth-mw-8,r.left))+'px';m.style.top=(up?r.top-mh-6:Math.min(innerHeight-mh-8,r.bottom+6))+'px';
 (m.querySelector('button.cur:not(.off)')||m.querySelector('button:not(.off)')).focus()}
function sgMenuClose(){const m=$('sgMenu');if(m.hidden)return;m.hidden=true;if(sgFrom){sgFrom.setAttribute('aria-expanded','false');sgFrom.focus()}sgFrom=null}
function sgShow(k,id){if(k=='la')setDock('logic');else{if(id)scSel=id;$('scCtl').dataset.sig='';setDock('scope')}}
// an instrument not on the circuit opens the parts menu (it stays shut while the circuit is locked)
$('sgMenu').addEventListener('click',e=>{const b=e.target.closest('button[data-sgk]');if(!b)return;if(b.classList.contains('off')){sgMenuClose();apOpen();return}sgMenuClose();sgShow(b.dataset.sgk,b.dataset.sgid)});
$('sgMenu').addEventListener('keydown',e=>{const bs=[...$('sgMenu').querySelectorAll('button:not(.off)')],i=bs.indexOf(document.activeElement);
 if(e.key=='Escape'){e.preventDefault();sgMenuClose()}else if(e.key=='ArrowDown'||e.key=='ArrowUp'){e.preventDefault();bs[(i+(e.key=='ArrowDown'?1:-1)+bs.length)%bs.length].focus()}else if(e.key=='Tab')sgMenuClose()});
addEventListener('pointerdown',e=>{if(!$('sgMenu').hidden&&!e.target.closest('#sgMenu')&&!e.target.closest('[data-sgpick],#sgBtn'))sgMenuClose()},true);
$('sgBtn').onclick=()=>sgMenuOpen($('sgBtn'));
document.querySelectorAll('[data-sgpick]').forEach(b=>b.onclick=()=>sgMenuOpen(b));
// full screen and close
function sgFull(on){$('dock').classList.toggle('full',on);document.querySelectorAll('[data-sgfull]').forEach(b=>{b.setAttribute('aria-pressed',String(on));b.setAttribute('aria-label',on?'Leave full screen':'Full screen')});setTimeout(()=>{laDraw();scDraw(true)},30)}
document.querySelectorAll('[data-sgfull]').forEach(b=>b.onclick=()=>sgFull(!$('dock').classList.contains('full')));
document.querySelectorAll('[data-sgx]').forEach(b=>b.onclick=()=>{sgFull(false);if(dwOn){dwSigClose();return}setDock(sgPrev&&sgPrev!='logic'&&sgPrev!='scope'?sgPrev:'serial')});
addEventListener('keydown',e=>{if(e.key=='Escape'&&$('dock').classList.contains('full')&&$('sgMenu').hidden){sgFull(false)}});
