// ---------- Add a part (+): the parts library (the "Parts library" design of 15 Dec 2026)
// Wide windows: a dialog with the categories on the left, a card with a picture for every part in the middle and the chosen part on the right
// (Add to circuit, double-click a card, Enter, or drag a card onto the circuit). Narrow windows (phones, under 900 px): a bottom sheet with three
// screens: types -> a list -> one part, a round + on every row. The dialog stays open after an add, so several parts go in one visit.
// Ready parts are the ones in CAT (src/parts/*); the rest of the catalogue (parts-catalog.js) shows as "coming soon". The pictures are the
// simulator's own drawings (partSvg), made once per page, so a card always looks like the part on the circuit.
const AP={on:false,wide:true,cat:null,q:'',iface:'any',sel:'',added:'',scr:'home',from:'home',sub:'all',soon:true,drag:null,toastT:0};
try{AP.soon=localStorage.getItem('pf-parts-soon')!=='0'}catch(e){}
const AP_W=900,AP_START=['led','btn','oled','hcsr04','servo'],apPic={};let apAll=null;
const apRoot=document.createElement('div');apRoot.id='addp';apRoot.hidden=true;document.body.appendChild(apRoot);
const apE=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'})[c]);
const apIco=(d,s=16,w=2)=>`<svg width="${s}" height="${s}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;
const AP_I={find:'M4 11a7 7 0 1 0 14 0a7 7 0 1 0-14 0 M21 21l-5-5',x:'M6 6l12 12 M18 6L6 18',plus:'M12 5v14 M5 12h14',ok:'M5 12l5 5 9-10',back:'M15 5l-7 7 7 7',
 recent:'M3 12a9 9 0 1 0 18 0a9 9 0 1 0-18 0 M12 7v5l3 2',all:'M4 4h6v6H4z M14 4h6v6h-6z M4 14h6v6H4z M14 14h6v6h-6z'};
// ---- the catalogue: PK_ROWS + every CAT part without a row
function apParts(){if(apAll)return apAll;const used=new Set(),cm={};PK_CATS.forEach(c=>cm[c.id]=c);
 apAll=PK_ROWS.trim().split('\n').map((l,i)=>{const f=l.split('|'),ty=f[2]&&D[f[2]]?f[2]:'';if(ty)used.add(ty);
  return{key:ty||'soon'+i,cat:f[0],sub:f[1]||'',ty,name:f[3],what:f[4],ifaces:f[5]?f[5].split('+'):[],volts:f[6]||'',conn:f[7]||'',c:cm[f[0]]}});
 CAT.forEach(c=>{if(used.has(c[0])||!D[c[0]])return;const k=PK_GROUP[c[2]]||'chips',d=D[c[0]];
  apAll.push({key:c[0],cat:k,sub:k=='sensors'?'Other sensors':'',ty:c[0],name:c[1],what:c[2],ifaces:d.i2c?['I²C']:d.spi?['SPI']:['GPIO'],volts:'',conn:'',c:cm[k]})});
 apAll.forEach(p=>{p.ready=!!p.ty;p.long=p.ty?(CAT.find(c=>c[0]==p.ty)||[])[1]||'':''});return apAll}
const apBy=k=>apParts().find(p=>p.key==k);
const apOkOn=(b,t)=>!b.noParts.has(t)&&!(b.noI2C&&D[t]&&D[t].i2c)&&!(b.noSPI&&D[t]&&D[t].spi);
function apBoards(p){const BN2={bluepill:'Blue Pill',lpc1768:'LPC1768'},all=Object.values(BOARDS),nm=b=>BN2[b.id]||b.name;
 if(!p.ready)return p.ifaces.includes('I²S')?'LPC1768 only':all.length==2?all.map(nm).join(' and '):'All boards';
 const ok=all.filter(b=>apOkOn(b,p.ty)).map(nm);if(!ok.length)return'No board yet';
 if(ok.length==all.length)return ok.length<=3?ok.slice(0,-1).join(', ')+(ok.length>1?' and ':'')+ok[ok.length-1]:'All boards';return ok.join(', ')+' only'}
const apConn=p=>p.ifaces.length?p.ifaces.join(', '):p.conn||'Two or three legs';
const apTags=p=>p.ifaces.concat(p.volts?[p.volts]:[]);
const apWhere=p=>p.c.label+(p.sub?' · '+p.sub:'');
const apNorm=t=>String(t).toLowerCase().replace(/²/g,'2').replace(/₂/g,'2').replace(/×/g,'x');
function apMatch(p,q){const t=apNorm([p.name,p.what,p.sub,p.ifaces.join(' '),p.c.label,p.long,p.ty].join(' '));return apNorm(q).split(/\s+/).filter(Boolean).every(w=>t.includes(w))}
// ---- recently used (this browser)
function apRecent(){let r=[];try{r=JSON.parse(localStorage.getItem('pf-parts-recent')||'[]')}catch(e){}return Array.isArray(r)?r.filter(t=>typeof t=='string'&&D[t]):[]}
function apRemember(t){const r=apRecent().filter(x=>x!==t);r.unshift(t);try{localStorage.setItem('pf-parts-recent',JSON.stringify(r.slice(0,8)))}catch(e){}}
const apRecentParts=()=>{const r=apRecent();return(r.length?r:AP_START).map(apBy).filter(Boolean)};
// ---- pictures: each ready part drawn alone by partSvg, run-time notes ("no power", "stopped", …) left out, screens shown dark, then cut to its outline
const AP_ST=/^(no power|silent|stopped|\d+%|COM.NC closed|A: off · B: off|[\d.]+° · \d+ steps|\d+° no power|R 0  W 0  -|wire VCC to 3V3 and GND)$|not powered/;
function apPics(){const need=apParts().filter(p=>p.ready&&!(p.ty in apPic));if(!need.length)return;
 const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg');svg.setAttribute('style','position:absolute;left:-9999px;top:0;width:2000px;height:2000px;visibility:hidden');document.body.appendChild(svg);
 let f=null;try{f=netf()}catch(e){}
 for(const p of need){const t={id:'__ap_'+p.ty,type:p.ty,x:0,y:0,rot:0,val:2048,pos:0,kdown:[],down:false,attrs:defAttrs(p.ty)};let h='';
  try{h=partSvg(t,f)}catch(e){h=''}delete DV[t.id];apPic[p.ty]='';if(!h)continue;
  const g=document.createElementNS(ns,'g');try{g.innerHTML=h}catch(e){continue}svg.appendChild(g);
  g.querySelectorAll('text').forEach(x=>{if(!AP_ST.test(x.textContent.trim()))return;const pr=x.previousElementSibling;if(pr&&pr.tagName=='rect'&&pr.getAttribute('fill')=='#1e2228'&&pr.getAttribute('height')=='11')pr.remove();x.remove()});
  g.querySelectorAll('foreignObject').forEach(fo=>{const r=document.createElementNS(ns,'rect');['x','y','width','height'].forEach(a=>r.setAttribute(a,fo.getAttribute(a)||0));r.setAttribute('fill','#0b0f14');fo.replaceWith(r)});
  let bb=null;try{const r=g.getBBox();if(r&&r.width>0&&r.height>0)bb=[r.x,r.y,r.width,r.height]}catch(e){}
  if(!bb&&D[p.ty].box)bb=D[p.ty].box.slice(0,4);if(!bb)continue;
  const vb=[bb[0]-6,bb[1]-6,bb[2]+12,bb[3]+12].map(v=>Math.round(v*10)/10);let body='';
  try{const xs=new XMLSerializer();body=[...g.childNodes].map(n=>xs.serializeToString(n)).join('')}catch(e){}
  if(body)apPic[p.ty]='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="${vb.join(' ')}" font-family="Inter, Arial, sans-serif">${body}</svg>`)}
 svg.remove()}
// ---- pin names, as text (the pictures' own silkscreen is too small to read): the part's pins, without the ".l", ".r", ".2" that tell
// two legs of one pin apart (Pushbutton 1.l and 1.r are pin 1), each name once
const apPins=p=>{const d=p.ready&&D[p.ty];return d&&d.pins?[...new Set(Object.keys(d.pins).map(k=>k.replace(/\.(?:[lr]|\d+)$/,'')))]:[]};
const apImg=p=>{const u=p.ready&&apPic[p.ty];return u?`<img src="${u}" alt="" draggable="false">`:`<span class="ap-kic" data-pc="${p.cat}">${apIco(p.c.icon,24,1.8)}</span>`};
// ---- opening, closing, adding
function apOpen(){if(locked())return;if(AP.cat==null)AP.cat=apRecent().length?'recent':'all';
 Object.assign(AP,{on:true,q:'',added:'',drag:null,scr:'home',from:'home',sub:'all',wide:innerWidth>=AP_W});apPics();apBuild();apRoot.hidden=false;
 if(AP.wide)$('apQ').focus();else apRoot.querySelector('.ap-sheet').focus()}
function apClose(){if(!AP.on)return;if(AP.drag)apDragStop();AP.on=false;apRoot.hidden=true;apRoot.className='';apRoot.innerHTML='';clearTimeout(AP.toastT);try{$('plus').focus({preventScroll:true})}catch(e){}}
function addPart(ty,at){const id=ty+(++cnt);const pp=at||(BRD.addPos?BRD.addPos(ty,cnt):DEVPOS[ty]||[380+(cnt%2)*40,80+(cnt%5)*80]);
 parts.push({id,type:ty,x:pp[0],y:pp[1],rot:0,val:2048,pos:0,kdown:[],attrs:defAttrs(ty)});sel={k:'p',id};apRemember(ty);draw();if(ty=='dso'||ty=='cro')setDock('scope');return id}
function apAdd(k,at){const p=apBy(k);if(!p||!p.ready||!partOk(p.ty)||locked())return null;const id=addPart(p.ty,at);AP.added=p.name;
 if(AP.on){if(AP.wide){const o=$('apOk');if(o)o.innerHTML=`${apIco(AP_I.ok,16,2.4)} ${apE(p.name)} added to the circuit`}else apToast(p.name+' added to the circuit')}return id}
function apToast(m){const t=$('apToast');if(!t)return;t.innerHTML=`${apIco(AP_I.ok,18,2.6)}<span>${apE(m)}</span>`;t.hidden=false;clearTimeout(AP.toastT);AP.toastT=setTimeout(()=>{t.hidden=true},2600)}
function apBuild(){apRoot.className=AP.wide?'ap-w':'ap-n';apRoot.innerHTML=AP.wide?apShellW():apShellN();const q=$('apQ');if(q)q.value=AP.q;apDraw()}
function apDraw(){if(!AP.on)return;apKeep(()=>AP.wide?apDrawW():apDrawN())}
// redrawing replaces the buttons: the focus goes back to the same button (same data-…), else to the dialog itself, so the keys keep working
function apKeep(fn){const a=document.activeElement;let s=null;if(a&&a!==document.body&&apRoot.contains(a)&&a.id!='apQ'){const k=['cat','chip','key','tile','sub','open','add','soon','back','close'].find(k=>k in a.dataset);if(k)s=`[data-${k}="${CSS.escape(a.dataset[k])}"]`}
 fn();if(!AP.on)return;const now=document.activeElement;if(now&&now!==document.body&&apRoot.contains(now))return;const el=s&&apRoot.querySelector(s);
 if(el)el.focus({preventScroll:true});else{const d=apRoot.querySelector('.ap-dlg,.ap-sheet');if(d)d.focus({preventScroll:true})}}
function menu(){if(AP.on)apDraw()}   // the board changed (board-switch.js): what can be added may change
// ---- wide: the dialog
function apShellW(){return`<section class="ap-dlg" role="dialog" aria-modal="true" aria-labelledby="apT" tabindex="-1"><div class="ap-hd"><div class="ap-tt"><h1 id="apT">Add a part</h1><div class="ap-sub" id="apCount"></div></div>
<label class="ap-srch">${apIco(AP_I.find,18)}<span class="ap-sr">Search parts</span><input id="apQ" type="search" autocomplete="off" spellcheck="false" placeholder="Search by name, chip or job: temperature, I²C, motor…"></label>
<button class="ap-x" data-close aria-label="Close" title="Close (Esc)">${apIco(AP_I.x,18)}</button></div>
<div class="ap-bd"><nav class="ap-rail" id="apRail" aria-label="Part categories"></nav><div class="ap-main"><div class="ap-chips" id="apChips"></div><div class="ap-list" id="apList"></div></div><aside class="ap-side" id="apSide" aria-label="Selected part"></aside></div>
<div class="ap-ft"><span class="ap-ok" id="apOk" role="status"></span><span class="ap-keys"><kbd>Esc</kbd> close · <kbd>↑</kbd> <kbd>↓</kbd> move · <kbd>Enter</kbd> add the part</span></div></section>`}
function apListW(){const all=apParts(),q=AP.q.trim();let list=q?all.filter(p=>apMatch(p,q)):AP.cat=='recent'?apRecentParts():all.filter(p=>AP.cat=='all'||p.cat==AP.cat);
 if(AP.iface!='any')list=list.filter(p=>p.ifaces.includes(AP.iface));if(!AP.soon)list=list.filter(p=>p.ready);let g;
 if(q||AP.cat=='all')g=PK_CATS.map(c=>({t:c.label,items:list.filter(p=>p.cat==c.id)}));
 else if(AP.cat=='recent')g=[{t:apRecent().length?'Your last parts':'Good first parts',items:list}];
 else if(AP.cat=='sensors'){const s=[];list.forEach(p=>{if(!s.includes(p.sub))s.push(p.sub)});g=s.map(x=>({t:x||'Other sensors',items:list.filter(p=>p.sub==x)}))}
 else g=[{t:'Ready to use',items:list.filter(p=>p.ready)},{t:'Coming soon',items:list.filter(p=>!p.ready)}];
 return{list,groups:g.filter(x=>x.items.length)}}
const apN=n=>n+(n==1?' part':' parts');
function apDrawW(){const all=apParts(),q=AP.q.trim(),{list,groups}=apListW();
 if(list.length&&!list.some(p=>p.key==AP.sel))AP.sel=(list.find(p=>p.ready&&partOk(p.ty))||list[0]).key;
 $('apCount').textContent=`${all.length} parts · ${all.filter(p=>p.ready).length} ready to use`;
 const row=(id,label,n,icon,pc)=>`<button class="ap-rl" data-cat="${id}" aria-current="${!q&&AP.cat==id}"><span class="ap-ic" data-pc="${pc}">${apIco(icon)}</span><span class="ap-rlt">${label}</span><span class="ap-n">${n}</span></button>`;
 $('apRail').innerHTML=row('recent','Recently used',apRecentParts().length,AP_I.recent,'all')+row('all','All parts',all.length,AP_I.all,'all')+'<div class="ap-sep"></div><div class="ap-lab">Categories</div>'
  +PK_CATS.map(c=>row(c.id,c.label,all.filter(p=>p.cat==c.id).length,c.icon,c.id)).join('');
 $('apChips').innerHTML='<span class="ap-cb">Connects by</span>'+[['any','Any'],['GPIO','GPIO'],['Analog','Analog'],['PWM','PWM'],['I²C','I²C'],['SPI','SPI'],['UART','UART'],['1-Wire','1-Wire']]
  .map(c=>`<button class="ap-chip" data-chip="${c[0]}" aria-pressed="${AP.iface==c[0]}">${c[1]}</button>`).join('');
 const head=q?'Results for “'+apE(q)+'”':AP.cat=='recent'?'Recently used':AP.cat=='all'?'All parts':PK_CATS.find(c=>c.id==AP.cat).label;
 let h=`<div class="ap-h2row"><h2 id="apHead">${head}</h2><span class="ap-hc">${apN(list.length)}</span><button class="ap-sw" data-soon aria-pressed="${AP.soon}"><i><b></b></i>Show coming soon</button></div>`;
 if(!groups.length)h+=`<div class="ap-empty"><b>No parts match</b><span>Try another word, or clear the filters.</span><button data-reset>Clear search and filters</button></div>`;
 groups.forEach(g=>{h+=`<div class="ap-grp"><div class="ap-gh"><h3>${apE(g.t)}</h3><span>${apN(g.items.length)}</span></div><div class="ap-grid">`+g.items.map(apCard).join('')+'</div></div>'});
 $('apList').innerHTML=h;apSideW()}
function apCard(p){return`<button class="ap-cd" data-key="${p.key}" aria-pressed="${p.key==AP.sel}"${p.ready?` data-ty="${p.ty}"`:''}><span class="ap-pic">${apImg(p)}${p.ready?'':'<span class="ap-soon">Soon</span>'}</span>
<span class="ap-nm">${apE(p.name)}</span><span class="ap-wh">${apE(p.what)}</span>${apPins(p).length?`<span class="ap-pins" title="Pins: ${apE(apPins(p).join(', '))}"><span class="ap-sr">Pins: </span>${apPins(p).map(apE).join('\u00a0· ')}</span>`:''}<span class="ap-tags">${apTags(p).map(t=>`<span>${apE(t)}</span>`).join('')}</span></button>`}
function apSideW(){const p=apBy(AP.sel),s=$('apSide');if(!s)return;if(!p){s.innerHTML='<div class="ap-none">Pick a part to see it here.</div>';return}
 s.innerHTML=`<div class="ap-big">${apImg(p)}</div><div><div class="ap-where" data-pc="${p.cat}">${apE(apWhere(p))}</div><h2>${apE(p.name)}</h2><p>${apE(p.what)}</p></div>${apFacts(p)}<div class="ap-act">${apAct(p,true)}</div>`}
const apFacts=p=>`<dl class="ap-dl"><dt>Connects by</dt><dd>${apE(apConn(p))}</dd>${apPins(p).length?`<dt>Pins</dt><dd class="ap-pl">${apPins(p).map(x=>`<span>${apE(x)}</span>`).join('')}</dd>`:''}<dt>Supply</dt><dd>${apE(p.volts||'Not needed')}</dd><dt>Works on</dt><dd>${apE(apBoards(p))}</dd><dt>Status</dt><dd class="${p.ready?'ap-st1':'ap-st0'}">${p.ready?'Ready to use':'Coming soon'}</dd></dl>`;
function apAct(p,wide){if(!p.ready)return`<div class="ap-sbox">Coming soon${wide?'':' to the simulator'}</div>`+(wide?'<div class="ap-note">This part is planned for the simulator.</div>':'');
 if(!partOk(p.ty))return`<div class="ap-sbox">Not on this board</div><div class="ap-note">${apE(BRD.name)} cannot use this part.</div>`;
 const lk=locked();return`<button class="ap-add" data-add="${p.key}"${lk?' disabled':''}>${apIco(AP_I.plus,18,2.2)} Add to circuit</button>`+(wide?`<div class="ap-note">${lk?'Stop the simulation to add parts':'or drag the card onto the circuit'}</div>`:'')}
function apPick(k){AP.sel=k;apRoot.querySelectorAll('.ap-cd').forEach(c=>c.setAttribute('aria-pressed',c.dataset.key==k));apSideW()}
// ↑ ↓: the card above / below (nearest in the row it lands on), ← →: the one before / after
function apMove(dir){const cs=[...$('apList').querySelectorAll('.ap-cd')];if(!cs.length)return null;const cur=cs.find(c=>c.dataset.key==AP.sel);if(!cur)return cs[0];
 if(dir=='l'||dir=='r')return cs[Math.max(0,Math.min(cs.length-1,cs.indexOf(cur)+(dir=='r'?1:-1)))];
 const r=cur.getBoundingClientRect(),cx=r.left+r.width/2;let best=null,bs=1/0;
 for(const c of cs){if(c===cur)continue;const o=c.getBoundingClientRect(),dy=dir=='d'?o.top-r.bottom:r.top-o.bottom;if(dy<-1)continue;const sc=dy*10+Math.abs(o.left+o.width/2-cx);if(sc<bs){bs=sc;best=c}}
 return best||cur}
// ---- narrow: the bottom sheet
function apShellN(){return`<section class="ap-sheet" role="dialog" aria-modal="true" aria-labelledby="apT" tabindex="-1"><div class="ap-grab" aria-hidden="true"></div><div class="ap-shd" id="apHd"></div>
<div class="ap-psrch" id="apS"><label class="ap-srch">${apIco(AP_I.find,18)}<span class="ap-sr">Search parts</span><input id="apQ" type="search" autocomplete="off" spellcheck="false"></label></div>
<div class="ap-pchips" id="apChips"></div><div class="ap-pbody" id="apBody"></div><div class="ap-pft" id="apFt"></div><div class="ap-toast" id="apToast" role="status" hidden></div></section>`}
function apListN(){const all=apParts(),q=AP.q.trim();let list=AP.scr=='home'?all.filter(p=>apMatch(p,q)):all.filter(p=>AP.cat=='all'||p.cat==AP.cat);
 if(AP.scr=='list'&&q)list=list.filter(p=>apMatch(p,q));if(AP.sub=='ready')list=list.filter(p=>p.ready);else if(AP.sub!='all')list=list.filter(p=>p.sub==AP.sub);let g;
 if(AP.scr=='home'||AP.cat=='all')g=PK_CATS.map(c=>({t:c.label,items:list.filter(p=>p.cat==c.id)}));
 else if(AP.cat=='sensors'&&AP.sub=='all'){const s=[];list.forEach(p=>{if(!s.includes(p.sub))s.push(p.sub)});g=s.map(x=>({t:x||'Other sensors',items:list.filter(p=>p.sub==x)}))}
 else g=[{t:'',items:list}];return g.filter(x=>x.items.length)}
function apDrawN(){const all=apParts(),scr=AP.scr,q=AP.q.trim(),cat=PK_CATS.find(c=>c.id==AP.cat),cl=AP.cat=='all'||!cat?'All parts':cat.label,p=apBy(AP.sel)||all[0];
 const inCat=all.filter(x=>AP.cat=='all'||x.cat==AP.cat);
 $('apHd').className='ap-shd'+(scr=='home'?'':' ap-shd2');
 $('apHd').innerHTML=scr=='home'?`<div class="ap-tt"><h1 id="apT">Add a part</h1><div class="ap-sub">${all.length} parts · ${all.filter(x=>x.ready).length} ready to use</div></div><button class="ap-rx" data-close aria-label="Close">${apIco(AP_I.x,18)}</button>`
  :`<button class="ap-bk" data-back aria-label="Back">${apIco(AP_I.back,22,2.2)}</button><div class="ap-tt"><h1 id="apT">${apE(scr=='detail'?p.c.label:cl)}</h1><div class="ap-sub">${scr=='detail'?apE(p.sub||(p.ready?'Ready to use':'Coming soon')):inCat.length+' parts · '+inCat.filter(x=>x.ready).length+' ready'}</div></div><button class="ap-rx" data-close aria-label="Close">${apIco(AP_I.x,18)}</button>`;
 $('apS').hidden=scr=='detail';$('apQ').placeholder=scr=='list'?'Search '+cl.toLowerCase():'Search: temperature, I²C, motor…';
 const cd=[['all','All'],['ready','Ready now']];if(scr=='list'&&AP.cat=='sensors')all.forEach(x=>{if(x.cat=='sensors'&&x.sub&&!cd.some(c=>c[0]==x.sub))cd.push([x.sub,x.sub])});
 $('apChips').hidden=scr!='list';$('apChips').innerHTML=scr=='list'?cd.map(c=>`<button class="ap-chip" data-sub="${apE(c[0])}" aria-pressed="${AP.sub==c[0]}">${apE(c[1])}</button>`).join(''):'';
 let h='';
 if(scr=='home'&&!q){h=`<div class="ap-home"><h2>${apRecent().length?'Recently used':'Good first parts'}</h2><div class="ap-rec">`+apRecentParts().map(x=>`<button class="ap-rc" data-open="${x.key}"><span>${apImg(x)}</span>${apE(x.name.replace(/\s*\(.*\)$/,''))}</button>`).join('')
   +`</div><h2 class="ap-h2b">Browse by type</h2><div class="ap-tiles">`+[{id:'all',label:'All parts',icon:AP_I.all}].concat(PK_CATS).map(c=>`<button class="ap-tile" data-tile="${c.id}"><span class="ap-ic" data-pc="${c.id}">${apIco(c.icon,20,1.9)}</span><span class="ap-tx"><span class="ap-tl">${apE(c.label)}</span><span class="ap-tc">${apN(c.id=='all'?all.length:all.filter(x=>x.cat==c.id).length)}</span></span></button>`).join('')+'</div></div>'}
 else if(scr=='detail')h=`<div class="ap-det"><div class="ap-big">${apImg(p)}</div><div><h2>${apE(p.name)}</h2><p>${apE(p.what)}</p></div>${apFacts(p)}</div>`;
 else{const gs=apListN();h='<div class="ap-rows">'+(gs.length?'':'<div class="ap-empty"><b>No parts match</b><span>Try another word.</span></div>')
   +gs.map(g=>(g.t?`<h2>${apE(g.t)} <span>· ${g.items.length}</span></h2>`:'')+g.items.map(x=>`<div class="ap-row"><button class="ap-ro" data-open="${x.key}"><span class="ap-rp">${apImg(x)}</span><span class="ap-rt"><span class="ap-nm">${apE(x.name)}</span><span class="ap-wh">${apE(x.what)}</span><span class="ap-tg">${apE(apTags(x).join(' · '))}</span></span></button>`
    +(!x.ready?'<span class="ap-soon">Soon</span>':!partOk(x.ty)?'<span class="ap-soon">Not on this board</span>':`<button class="ap-plus" data-add="${x.key}" aria-label="Add ${apE(x.name)}"${locked()?' disabled':''}>${apIco(AP_I.plus,18,2.4)}</button>`)+'</div>').join('')).join('')+'</div>'}
 const b=$('apBody');b.innerHTML=h;b.scrollTop=0;
 $('apFt').hidden=scr!='detail';$('apFt').innerHTML=scr=='detail'?apAct(p,false):'';$('apToast').classList.toggle('ap-up',scr=='detail')}
function apBack(){if(AP.scr=='detail')AP.scr=AP.from;else{AP.scr='home';AP.q='';AP.sub='all';$('apQ').value=''}apDraw()}
// ---- drag a card onto the circuit (mouse or pen): the dialog fades away while the card's picture follows the pointer
function apOver(e){const r=$('cwrap').getBoundingClientRect();return r.width>0&&r.height>0&&e.clientX>=r.left&&e.clientX<=r.right&&e.clientY>=r.top&&e.clientY<=r.bottom}
function apDragStop(){const d=AP.drag;AP.drag=null;if(!d)return;if(d.g)d.g.remove();apRoot.classList.remove('ap-drag')}
function apDrop(e){const d=AP.drag,over=d&&d.on&&apOver(e);apDragStop();if(!over)return;const p=apBy(d.key),c=pt(e),b=D[p.ty].box||[0,0,0,0];
 const at=[Math.round((c[0]-b[0]-b[2]/2)/10)*10,Math.round((c[1]-b[1]-b[3]/2)/10)*10];
 // the click that ends the drag must not reach the circuit (it could start a wire on a pin under the pointer)
 const eat=ev=>{ev.stopPropagation();ev.preventDefault()};addEventListener('click',eat,true);setTimeout(()=>removeEventListener('click',eat,true),0);
 if(apAdd(p.key,at))apClose()}
apRoot.addEventListener('pointerdown',e=>{if(!AP.wide||e.button!==0||e.pointerType=='touch')return;const c=e.target.closest('.ap-cd');if(!c)return;const p=apBy(c.dataset.key);
 if(p&&p.ready&&partOk(p.ty)&&!locked())AP.drag={key:p.key,x:e.clientX,y:e.clientY,id:e.pointerId,on:false,g:null}});
addEventListener('pointermove',e=>{const d=AP.drag;if(!d||e.pointerId!==d.id)return;
 if(!d.on){if(Math.hypot(e.clientX-d.x,e.clientY-d.y)<8)return;d.on=true;const p=apBy(d.key);d.g=document.createElement('div');d.g.className='ap-ghost';d.g.innerHTML=apImg(p)+`<span>${apE(p.name)}</span>`;document.body.appendChild(d.g);apRoot.classList.add('ap-drag')}
 d.g.style.transform=`translate(${e.clientX}px,${e.clientY}px)`;d.g.classList.toggle('ap-in',apOver(e))});
addEventListener('pointerup',e=>{const d=AP.drag;if(!d||e.pointerId!==d.id)return;if(d.on)apDrop(e);else AP.drag=null});
addEventListener('pointercancel',e=>{if(AP.drag&&e.pointerId===AP.drag.id)apDragStop()});
// ---- events
apRoot.addEventListener('click',e=>{if(e.target===apRoot){apClose();return}
 const b=e.target.closest('[data-close],[data-cat],[data-chip],[data-soon],[data-reset],[data-key],[data-add],[data-open],[data-tile],[data-sub],[data-back]');if(!b||b.disabled)return;const ds=b.dataset;
 if('close' in ds)apClose();
 else if('add' in ds)apAdd(ds.add);
 else if('cat' in ds){AP.cat=ds.cat;AP.q='';$('apQ').value='';AP.added='';apDraw();$('apList').scrollTop=0}
 else if('chip' in ds){AP.iface=ds.chip;apDraw()}
 else if('soon' in ds){AP.soon=!AP.soon;try{localStorage.setItem('pf-parts-soon',AP.soon?'1':'0')}catch(_){}apDraw()}
 else if('reset' in ds){AP.q='';$('apQ').value='';AP.iface='any';AP.soon=true;try{localStorage.setItem('pf-parts-soon','1')}catch(_){}apDraw()}
 else if('key' in ds)apPick(ds.key);
 else if('open' in ds){AP.from=AP.scr;AP.sel=ds.open;AP.scr='detail';apDraw()}
 else if('tile' in ds){AP.cat=ds.tile;AP.scr='list';AP.sub='all';AP.q='';$('apQ').value='';apDraw()}
 else if('sub' in ds){AP.sub=ds.sub;apDraw()}
 else if('back' in ds)apBack()});
apRoot.addEventListener('dblclick',e=>{const c=AP.wide&&e.target.closest('.ap-cd');if(c)apAdd(c.dataset.key)});
apRoot.addEventListener('input',e=>{if(e.target.id!='apQ')return;AP.q=e.target.value;apDraw()});
apRoot.addEventListener('keydown',e=>{e.stopPropagation();   // keys typed here are not circuit shortcuts (Delete, R, Ctrl+Enter …)
 if(e.key=='Escape'){e.preventDefault();apEscape();return}
 if(e.key=='Tab'){const f=[...apRoot.querySelectorAll('button:not([disabled]),input')].filter(x=>x.getClientRects().length);if(!f.length)return;const a=f[0],z=f[f.length-1];
  if(e.shiftKey&&document.activeElement===a){e.preventDefault();z.focus()}else if(!e.shiftKey&&document.activeElement===z){e.preventDefault();a.focus()}return}
 if(!AP.wide)return;const inp=e.target.tagName=='INPUT',onCard=e.target.classList.contains('ap-cd');if(!inp&&!onCard)return;
 const dir={ArrowDown:'d',ArrowUp:'u',ArrowLeft:inp?'':'l',ArrowRight:inp?'':'r'}[e.key];
 if(dir){e.preventDefault();const c=apMove(dir);if(!c)return;apPick(c.dataset.key);c.scrollIntoView({block:'nearest'});if(onCard)c.focus();return}
 if(e.key=='Enter'){e.preventDefault();apAdd(AP.sel)}});
// keys while the library is open but the focus is outside it (it was clicked away): Escape closes, nothing else reaches the circuit
function apEscape(){if(AP.drag)apDragStop();else if(!AP.wide&&AP.scr!='home')apBack();else apClose()}
addEventListener('keydown',e=>{if(!AP.on||apRoot.contains(e.target))return;e.stopImmediatePropagation();if(e.key=='Escape'){e.preventDefault();apEscape()}},true);
addEventListener('resize',()=>{if(AP.on&&(innerWidth>=AP_W)!==AP.wide){AP.wide=innerWidth>=AP_W;if(AP.drag)apDragStop();apBuild()}});
$('plus').onclick=e=>{e.stopPropagation();if(AP.on)apClose();else apOpen()};
