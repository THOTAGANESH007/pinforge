// The parts library (+, parts-menu.js) in real Chrome: the dialog on wide windows and the bottom sheet on phones, on both boards, light and dark.
// Every simulator part is listed once with its picture and can be added; search, filters, keyboard, drag onto the circuit, recently used. Not part of run-all.sh.
// Run:  npm i --no-save playwright-core && node tests/browser/b_parts_menu.js   (CHROME=/path/to/chrome if it is not /usr/bin/google-chrome)
const {chromium}=require('playwright-core');const path=require('path');const URL='file://'+path.resolve(__dirname,'../../public/simulator/index.html');
let pass=0,fail=0;const ck=(n,c,d)=>{if(c){pass++;console.log('PASS',n)}else{fail++;console.log('FAIL',n,JSON.stringify(d))}};
(async()=>{const b=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/google-chrome',args:['--no-sandbox']});
 async function open(W,H,theme,board){const ctx=await b.newContext({viewport:{width:W,height:H}});const pg=await ctx.newPage();const errs=[];pg.on('pageerror',e=>errs.push(e.message));
  await pg.addInitScript(t=>{try{localStorage.setItem('pf-theme',t)}catch(e){}},theme);await pg.goto(URL);await pg.waitForTimeout(700);
  await pg.evaluate(bd=>{if(BRD.id!==bd)setBoard(bd);setView('split')},board);await pg.waitForTimeout(150);return{ctx,pg,errs}}
 const keys=pg=>pg.evaluate(()=>[...document.querySelectorAll('#apList .ap-cd')].map(c=>c.dataset.key));
 // ================= wide windows: the dialog
 for(const [W,H,theme,board] of [[1400,860,'light','bluepill'],[1180,700,'dark','lpc1768']]){console.log(`--- dialog ${W}x${H} ${theme} ${board}`);
  const {ctx,pg,errs}=await open(W,H,theme,board);
  await pg.click('#plus');await pg.waitForTimeout(200);
  const g=await pg.evaluate(()=>{const d=document.querySelector('#addp .ap-dlg').getBoundingClientRect();return{open:!$('addp').hidden,wide:$('addp').classList.contains('ap-w'),t:d.top,b:d.bottom,l:d.left,r:d.right,W:innerWidth,H:innerHeight,focus:document.activeElement.id,bg:getComputedStyle(document.querySelector('#addp .ap-dlg')).backgroundColor}});
  ck('+ opens the dialog inside the window and the search box has the focus',g.open&&g.wide&&g.t>=0&&g.b<=g.H&&g.l>=0&&g.r<=g.W&&g.focus=='apQ',g);
  ck(`the dialog follows the ${theme} theme`,g.bg==(theme=='dark'?'rgb(17, 17, 20)':'rgb(255, 255, 255)'),g.bg);
  const all=await pg.evaluate(()=>{document.querySelector('#addp [data-cat=all]').click();const cs=[...document.querySelectorAll('#apList .ap-cd')],ty=cs.filter(c=>c.dataset.ty).map(c=>c.dataset.ty),cat=CAT.filter(c=>partOk(c[0])).map(c=>c[0]);
   return{n:cs.length,cat:cat.length,dup:ty.filter((t,i)=>ty.indexOf(t)!=i),miss:cat.filter(t=>!ty.includes(t)),extra:ty.filter(t=>!cat.includes(t)),count:$('apCount').textContent,soon:cs.filter(c=>!c.dataset.ty).length,soonBadge:document.querySelectorAll('#apList .ap-cd:not([data-ty]) .ap-soon').length}});
  ck(`All parts: each of the ${all.cat} simulator parts is a ready card, exactly once`,!all.dup.length&&!all.miss.length&&!all.extra.length,all);
  ck('the header counts them: "N parts · M ready to use"',all.count==`${all.n} parts · ${all.cat} ready to use`,all.count);
  ck('the planned parts show too, each marked Soon',all.soon>50&&all.soonBadge==all.soon,all);
  const pics=await pg.evaluate(async()=>{const im=[...document.querySelectorAll('#apList .ap-cd[data-ty] .ap-pic img')];await Promise.all(im.map(i=>i.decode().catch(()=>0)));return{n:im.length,bad:im.filter(i=>!i.naturalWidth).map(i=>i.closest('.ap-cd').dataset.ty)}});
  ck('every ready card shows the part\'s picture (drawn by the simulator)',pics.n==all.cat&&!pics.bad.length,pics);
  const cats=await pg.evaluate(()=>PK_CATS.map(c=>{document.querySelector(`#addp [data-cat=${c.id}]`).click();const n=+document.querySelector(`#addp [data-cat=${c.id}] .ap-n`).textContent,cs=[...document.querySelectorAll('#apList .ap-cd')];
   return[c.id,n,cs.length,cs.every(x=>apBy(x.dataset.key).cat==c.id),$('apHead').textContent==c.label,document.querySelector(`#addp [data-cat=${c.id}]`).getAttribute('aria-current')]}));
  ck('each of the 11 categories shows only its own parts, as many as its count, and is marked as the current one',cats.length==11&&cats.every(x=>x[1]==x[2]&&x[3]&&x[4]&&x[5]=='true'&&x[1]>0),cats.filter(x=>!(x[1]==x[2]&&x[3]&&x[4])));
  // search (from All parts)
  await pg.click('#addp [data-cat=all]');await pg.fill('#apQ','tft');await pg.waitForTimeout(60);let k=await keys(pg);const hd=await pg.textContent('#apHead');
  ck('search "tft": the two TFT screens (and the planned 3.5" one), under "Results for “tft”"',k.includes('tft7735')&&k.includes('tft9341')&&k.length<=3&&hd=='Results for “tft”',{k,hd});
  await pg.fill('#apQ','i2c temperature');await pg.waitForTimeout(60);k=await keys(pg);const i2c=await pg.evaluate(k=>k.every(x=>apBy(x).ifaces.includes('I²C')),k);
  ck('two words must both match: "i2c temperature" gives the BME280 and BMP280, and only I²C parts',k.includes('bme280')&&k.includes('bmp280')&&!k.includes('dht11')&&i2c,k);
  await pg.fill('#apQ','zzzz');await pg.waitForTimeout(60);const em=await pg.evaluate(()=>!!document.querySelector('#apList .ap-empty'));await pg.click('#apList [data-reset]');await pg.waitForTimeout(60);
  ck('no match: "No parts match" with a button that clears the search and the filters',em&&await pg.inputValue('#apQ')===''&&(await keys(pg)).length>50);
  // connects by
  await pg.click('#addp [data-chip="SPI"]');await pg.waitForTimeout(60);k=await keys(pg);const spi=await pg.evaluate(k=>k.every(x=>apBy(x).ifaces.includes('SPI')),k);
  ck('Connects by SPI: only SPI parts (TFTs, SD card, W25Q, RC522 …)',k.length>8&&spi&&k.includes('rc522')&&k.includes('sdcard'),k.length);
  await pg.click('#addp [data-chip="1-Wire"]');await pg.waitForTimeout(60);k=await keys(pg);ck('Connects by 1-Wire: the DS18B20',k.length==1&&k[0]=='ds18b20',k);
  await pg.click('#addp [data-chip="any"]');
  // the coming-soon switch
  await pg.click('#addp [data-soon]');await pg.waitForTimeout(60);const off=await pg.evaluate(()=>[document.querySelectorAll('#apList .ap-soon').length,document.querySelectorAll('#apList .ap-cd').length,localStorage.getItem('pf-parts-soon')]);
  ck('"Show coming soon" off: only the ready parts, and it is remembered',off[0]==0&&off[1]==all.cat&&off[2]=='0',off);
  await pg.click('#addp [data-soon]');await pg.waitForTimeout(60);
  // pick and add
  await pg.click('#addp [data-cat=sensors]');await pg.click('#apList .ap-cd[data-key=hcsr04]');await pg.waitForTimeout(60);
  const sd=await pg.evaluate(()=>({h:document.querySelector('#apSide h2').textContent,pr:document.querySelector('#apList .ap-cd[data-key=hcsr04]').getAttribute('aria-pressed'),dl:document.querySelector('#apSide .ap-dl').textContent,img:!!document.querySelector('#apSide .ap-big img')}));
  ck('a click on a card shows the part on the right: picture, connects by, supply, boards, status',sd.h=='HC-SR04'&&sd.pr=='true'&&/GPIO/.test(sd.dl)&&/5 V/.test(sd.dl)&&/Blue Pill and LPC1768/.test(sd.dl)&&/Ready to use/.test(sd.dl)&&sd.img,sd);
  let n0=await pg.evaluate(()=>parts.length);await pg.click('#apSide [data-add]');await pg.waitForTimeout(60);
  let a=await pg.evaluate(()=>({n:parts.length,ty:parts[parts.length-1].type,sel:sel&&sel.id==parts[parts.length-1].id,open:!$('addp').hidden,ok:$('apOk').textContent}));
  ck('Add to circuit adds it and selects it; the dialog stays open and says so',a.n==n0+1&&a.ty=='hcsr04'&&a.sel&&a.open&&/HC-SR04 added to the circuit/.test(a.ok),a);
  await pg.dblclick('#apList .ap-cd[data-key=dht22]');await pg.waitForTimeout(60);a=await pg.evaluate(()=>[parts.length,parts[parts.length-1].type]);
  ck('a double-click on a card adds it too',a[0]==n0+2&&a[1]=='dht22',a);
  await pg.click('#apList .ap-cd[data-key=soon'+await pg.evaluate(()=>apParts().findIndex(p=>p.name=='SHT31'))+']');await pg.waitForTimeout(60);
  const sh=await pg.evaluate(()=>({add:!!document.querySelector('#apSide [data-add]'),box:(document.querySelector('#apSide .ap-sbox')||{}).textContent,st:document.querySelector('#apSide .ap-st0').textContent}));
  ck('a planned part (SHT31): "Coming soon", nothing to add',!sh.add&&sh.box=='Coming soon'&&sh.st=='Coming soon',sh);
  // keyboard
  await pg.click('#addp [data-cat=all]');await pg.click('#apList .ap-cd[data-key=btn]');await pg.focus('#apQ');await pg.keyboard.press('ArrowDown');await pg.waitForTimeout(60);
  const kb=await pg.evaluate(()=>{const r=k=>document.querySelector(`#apList .ap-cd[data-key="${k}"]`).getBoundingClientRect();return{sel:AP.sel,a:r('btn'),b:r(AP.sel)}});
  ck('↓ in the search box moves to the card below',kb.sel!='btn'&&kb.b.top>kb.a.bottom&&Math.abs(kb.b.left-kb.a.left)<20,kb);
  n0=await pg.evaluate(()=>parts.length);await pg.keyboard.press('Enter');await pg.waitForTimeout(60);a=await pg.evaluate(()=>parts[parts.length-1].type);
  ck('Enter adds the chosen part',a==kb.sel&&await pg.evaluate(()=>parts.length)==n0+1,{a,sel:kb.sel});
  await pg.focus('#apList .ap-cd[data-key=led]');await pg.keyboard.press('ArrowRight');const fr=await pg.evaluate(()=>[document.activeElement.dataset.key,AP.sel]);
  ck('→ on a card moves the focus and the choice to the next card',fr[0]==fr[1]&&fr[0]!='led',fr);
  n0=await pg.evaluate(()=>parts.length);await pg.keyboard.press('Delete');await pg.keyboard.press('r');
  ck('Delete and R typed in the dialog do not delete or rotate the selected part on the circuit',await pg.evaluate(()=>parts.length)==n0&&await pg.evaluate(()=>parts[parts.length-1].rot||0)==0);
  // every ready part can be added on this board
  const every=await pg.evaluate(()=>{const n0=parts.length,bad=[];for(const p of apParts().filter(p=>p.ready)){const id=apAdd(p.key);if(!id||parts[parts.length-1].type!=p.ty)bad.push(p.ty)}return{n:parts.length-n0,bad}});
  await pg.waitForTimeout(100);ck(`every ready part (${all.cat}) can be added on the ${board} without errors`,every.n==all.cat&&!every.bad.length&&!errs.length,{every,errs});
  await pg.evaluate(()=>{parts=[];wires=[];sel=null;draw()});
  // Escape, focus back on +; a click beside the dialog closes it too
  await pg.focus('#apQ');await pg.keyboard.press('Escape');await pg.waitForTimeout(60);ck('Escape closes it and the focus goes back to +',await pg.evaluate(()=>$('addp').hidden&&document.activeElement.id=='plus'));
  await pg.click('#plus');await pg.waitForTimeout(100);await pg.mouse.click(6,Math.round(H/2));await pg.waitForTimeout(60);ck('a click beside the dialog closes it',await pg.evaluate(()=>$('addp').hidden));
  // the mouse wheel scrolls the list, not the circuit zoom
  await pg.click('#plus');await pg.waitForTimeout(100);await pg.click('#addp [data-cat=all]');const z0=await pg.textContent('#zmCircV');const lc=await pg.evaluate(()=>{const q=$('apList').getBoundingClientRect();return[q.x+q.width/2,q.y+q.height/2]});
  await pg.mouse.move(lc[0],lc[1]);await pg.mouse.wheel(0,400);await pg.waitForTimeout(200);ck('the mouse wheel over the cards scrolls them and does not zoom the circuit',await pg.evaluate(()=>$('apList').scrollTop)>100&&await pg.textContent('#zmCircV')===z0);
  // drag a card onto the circuit
  await pg.click('#addp [data-cat=sensors]');await pg.waitForTimeout(60);
  const cc=await pg.evaluate(()=>{const e=document.querySelector('#apList .ap-cd[data-key=pir]');e.scrollIntoView({block:'center'});const c=e.getBoundingClientRect(),w=$('cwrap').getBoundingClientRect();return{c:[c.x+c.width/2,c.y+40],to:[w.x+w.width*0.7,w.y+w.height*0.55]}});
  n0=await pg.evaluate(()=>parts.length);await pg.mouse.move(cc.c[0],cc.c[1]);await pg.mouse.down();await pg.mouse.move(cc.c[0]+30,cc.c[1]+10,{steps:3});await pg.waitForTimeout(250);
  const mid=await pg.evaluate(()=>({drag:$('addp').classList.contains('ap-drag'),ghost:!!document.querySelector('.ap-ghost'),op:getComputedStyle(document.querySelector('#addp .ap-dlg')).opacity}));
  await pg.mouse.move(cc.to[0],cc.to[1],{steps:8});const at=await pg.evaluate(to=>pt({clientX:to[0],clientY:to[1]}),cc.to);await pg.mouse.up();await pg.waitForTimeout(150);
  const dr=await pg.evaluate(c=>{const p=parts[parts.length-1],b=D[p.type].box;return{n:parts.length,ty:p.type,open:!$('addp').hidden,pend,ghost:!!document.querySelector('.ap-ghost'),dx:p.x+b[0]+b[2]/2-c[0],dy:p.y+b[1]+b[3]/2-c[1]}},at);
  ck('dragging a card hides the dialog and the picture follows the pointer',mid.drag&&mid.ghost&&mid.op=='0',mid);
  ck('dropped on the circuit: the part lands where it was dropped, the dialog closes, no wire is started',dr.n==n0+1&&dr.ty=='pir'&&!dr.open&&!dr.pend&&!dr.ghost&&Math.abs(dr.dx)<=6&&Math.abs(dr.dy)<=6,dr);
  await pg.click('#plus');await pg.waitForTimeout(100);await pg.click('#addp [data-cat=sensors]');n0=await pg.evaluate(()=>parts.length);
  const code=await pg.evaluate(()=>{const r=$('codePane').getBoundingClientRect();return[r.x+r.width/2,r.y+r.height/2]});const c2=await pg.evaluate(()=>{const e=document.querySelector('#apList .ap-cd[data-key=dht11]');e.scrollIntoView({block:'center'});const c=e.getBoundingClientRect();return[c.x+c.width/2,c.y+40]});
  await pg.mouse.move(c2[0],c2[1]);await pg.mouse.down();await pg.mouse.move(code[0],code[1],{steps:8});await pg.mouse.up();await pg.waitForTimeout(100);
  ck('dropped somewhere else (the code): nothing is added and the dialog comes back',await pg.evaluate(()=>parts.length)==n0&&await pg.evaluate(()=>!$('addp').hidden&&!$('addp').classList.contains('ap-drag')&&!document.querySelector('.ap-ghost')));
  // recently used, also after a reload
  await pg.click('#addp [data-cat=recent]');k=await keys(pg);ck('Recently used: the last added part (the PIR) comes first',k[0]=='pir'&&await pg.textContent('#apList .ap-gh h3')=='Your last parts',k);
  // remembered in the browser: another page of the simulator opens the library on Recently used (a new page and not a reload: a throw-away test
  // profile sometimes drops file:// storage over a reload; a real browser on the website keeps it)
  {const p2=await ctx.newPage();await p2.goto(URL);await p2.waitForTimeout(700);await p2.click('#plus');await p2.waitForTimeout(150);k=await keys(p2);
   ck('…and the simulator opened again starts the library on Recently used, the PIR first',await p2.evaluate(()=>document.querySelector('#addp [data-cat=recent]').getAttribute('aria-current'))=='true'&&k[0]=='pir',k.slice(0,3));await p2.close()}
  // running (circuit locked) and a part the board cannot use
  const lk=await pg.evaluate(()=>{run=true;apDraw();const b=document.querySelector('#apSide [data-add]'),r={dis:b&&b.disabled,note:document.querySelector('#apSide .ap-note').textContent,add:apAdd(AP.sel)};apClose();apOpen();r.reopen=!$('addp').hidden;run=false;return r});
  ck('while the simulation runs: Add is disabled, nothing can be added and + does not open the library',lk.dis&&/Stop the simulation/.test(lk.note)&&lk.add===null&&!lk.reopen,lk);
  const nb=await pg.evaluate(()=>{apOpen();BRD.noParts.add('oled');AP.cat='displays';AP.sel='oled';apDraw();const r={box:document.querySelector('#apSide .ap-sbox').textContent,add:apAdd('oled'),wo:document.querySelector('#apSide .ap-dl').textContent};BRD.noParts.delete('oled');apClose();return r});
  ck('a part this board cannot use: "Not on this board", it cannot be added, "Works on" names the other board',nb.box=='Not on this board'&&nb.add===null&&/Works on(Blue Pill|LPC1768) only/.test(nb.wo),nb);
  ck('no page errors',errs.length===0,errs);await ctx.close()}
 // ================= parts per row: 3 below 1280 px, 4 on small monitors (1280 px and up), 5 on big ones (1600 px and up); pin names readable as text
 for(const [W,H,want] of [[1180,720,3],[1280,720,4],[1366,768,4],[1536,864,4],[1600,900,5],[1920,1080,5],[2560,1440,5]]){
  const {ctx,pg,errs}=await open(W,H,'light','bluepill');await pg.click('#plus');await pg.waitForTimeout(150);
  const r=await pg.evaluate(()=>{document.querySelector('#addp [data-cat=all]').click();const cs=[...document.querySelectorAll('#apList .ap-grid')[0].querySelectorAll('.ap-cd')],tops=cs.map(c=>Math.round(c.getBoundingClientRect().top)),
   d=document.querySelector('#addp .ap-dlg').getBoundingClientRect(),all=[...document.querySelectorAll('#apList .ap-cd')];
   return{row:tops.filter(t=>t===tops[0]).length,inside:d.left>=0&&d.right<=innerWidth,over:all.filter(c=>c.scrollHeight>c.clientHeight+1||c.scrollWidth>c.clientWidth+1).map(c=>c.dataset.key),minW:Math.min(...all.map(c=>c.getBoundingClientRect().width))}});
  ck(`${W}x${H}: ${want} parts per row, the dialog inside the window, no card cut off`,r.row==want&&r.inside&&!r.over.length&&r.minW>=150,r);ck(`${W}x${H}: no page errors`,errs.length===0,errs);await ctx.close()}
 {const {ctx,pg}=await open(1366,768,'light','bluepill');await pg.click('#plus');await pg.waitForTimeout(150);
  const r=await pg.evaluate(()=>{document.querySelector('#addp [data-cat=all]').click();const card=t=>document.querySelector(`#apList .ap-cd[data-ty=${t}] .ap-pins`);
   const pins=t=>{AP.sel=apParts().find(p=>p.ty==t).key;apSideW();return[...document.querySelectorAll('#apSide .ap-pl span')].map(s=>s.textContent).join(' ')};
   const fs=parseFloat(getComputedStyle(card('hcsr04')).fontSize);
   return{hc:card('hcsr04').textContent.replace(/ /g,' '),btn:card('btn').textContent,fs,lcdClamp:card('lcd').scrollHeight>card('lcd').clientHeight,lcd:pins('lcd'),btnSide:pins('btn'),soon:document.querySelectorAll('#apList .ap-cd:not([data-ty]) .ap-pins').length}});
  ck('each ready card lists its pin names as readable text (HC-SR04: VCC · TRIG · ECHO · GND; Pushbutton: 1 · 2), at 11 px or more',/VCC · TRIG · ECHO · GND$/.test(r.hc)&&/1.·.2$/.test(r.btn)&&r.fs>=11,r);
  ck('a long pin list is cut to two lines on the card, and the details show every pin (LCD: all 16)',r.lcdClamp&&r.lcd=='VSS VDD V0 RS RW E D0 D1 D2 D3 D4 D5 D6 D7 A K'&&r.btnSide=='1 2',r);
  ck('a coming-soon part (no model yet) shows no pin line',r.soon===0,r);await ctx.close()}
 // ================= narrow windows: the bottom sheet
 for(const [W,H,theme,board] of [[390,844,'light','bluepill'],[768,1024,'dark','lpc1768']]){console.log(`--- sheet ${W}x${H} ${theme} ${board}`);
  const {ctx,pg,errs}=await open(W,H,theme,board);await pg.evaluate(()=>setView('circuit'));await pg.waitForTimeout(100);
  await pg.click('#plus');await pg.waitForTimeout(200);
  const s=await pg.evaluate(()=>{const r=document.querySelector('#addp .ap-sheet').getBoundingClientRect();return{n:$('addp').classList.contains('ap-n'),t:r.top,b:r.bottom,H:innerHeight,tiles:document.querySelectorAll('#addp .ap-tile').length,rec:[...document.querySelectorAll('#addp .ap-rc')].map(x=>x.dataset.open),h:document.querySelector('#addp h1').textContent,pics:[...document.querySelectorAll('#addp .ap-rc img')].every(i=>i.complete&&i.naturalWidth>0)}});
  ck('+ opens the bottom sheet: Add a part, good first parts with pictures, 12 type tiles',s.n&&s.t>0&&Math.abs(s.b-s.H)<1&&s.tiles==12&&s.rec.join()=='led,btn,oled,hcsr04,servo'&&s.pics&&s.h=='Add a part',s);
  await pg.click('#addp [data-tile=sensors]');await pg.waitForTimeout(80);
  const l=await pg.evaluate(()=>({h:document.querySelector('#addp h1').textContent,rows:document.querySelectorAll('#addp .ap-row').length,n:apParts().filter(p=>p.cat=='sensors').length,chips:[...document.querySelectorAll('#addp .ap-pchips .ap-chip')].map(c=>c.textContent)}));
  ck('a tile opens its list: Sensors, every sensor as a row, chips All / Ready now / the sensor groups',l.h=='Sensors'&&l.rows==l.n&&l.chips[0]=='All'&&l.chips[1]=='Ready now'&&l.chips.includes('Distance and motion'),l);
  await pg.click('#addp [data-sub=ready]');await pg.waitForTimeout(60);const rd=await pg.evaluate(()=>[document.querySelectorAll('#addp .ap-row').length,document.querySelectorAll('#addp .ap-row .ap-soon').length,apParts().filter(p=>p.cat=='sensors'&&p.ready).length]);
  ck('"Ready now": only the ready sensors',rd[0]==rd[2]&&rd[1]==0,rd);
  let n0=await pg.evaluate(()=>parts.length);const first=await pg.getAttribute('#addp .ap-row .ap-plus','data-add');await pg.click('#addp .ap-row .ap-plus');await pg.waitForTimeout(80);
  let a=await pg.evaluate(()=>({n:parts.length,ty:parts[parts.length-1].type,open:!$('addp').hidden,toast:!$('apToast').hidden&&$('apToast').textContent}));
  ck('the round + on a row adds the part; the sheet stays open and a note says it was added',a.n==n0+1&&a.ty==first&&a.open&&/added to the circuit/.test(a.toast),a);
  await pg.click('#addp [data-open=hcsr04]');await pg.waitForTimeout(80);
  const d=await pg.evaluate(()=>({h:document.querySelector('#addp .ap-det h2').textContent,t:document.querySelector('#addp h1').textContent,img:!!document.querySelector('#addp .ap-det .ap-big img'),add:!!document.querySelector('#apFt [data-add]'),srch:$('apS').hidden}));
  ck('a row opens the part: picture, facts and Add to circuit at the bottom; no search box',d.h=='HC-SR04'&&d.t=='Sensors'&&d.img&&d.add&&d.srch,d);
  n0=await pg.evaluate(()=>parts.length);await pg.click('#apFt [data-add]');await pg.waitForTimeout(80);a=await pg.evaluate(()=>[parts.length,parts[parts.length-1].type]);
  ck('Add to circuit on the part screen adds it',a[0]==n0+1&&a[1]=='hcsr04',a);
  await pg.click('#addp [data-back]');await pg.waitForTimeout(60);const b1=await pg.evaluate(()=>[document.querySelector('#addp h1').textContent,document.querySelectorAll('#addp .ap-row').length]);
  await pg.click('#addp [data-back]');await pg.waitForTimeout(60);const b2=await pg.evaluate(()=>[document.querySelector('#addp h1').textContent,document.querySelectorAll('#addp .ap-tile').length,document.querySelector('#addp .ap-rc').dataset.open,document.querySelector('#addp .ap-home h2').textContent]);
  ck('Back: part -> list -> types; the last added part now leads "Recently used"',b1[0]=='Sensors'&&b1[1]>0&&b2[0]=='Add a part'&&b2[1]==12&&b2[2]=='hcsr04'&&b2[3]=='Recently used',{b1,b2});
  await pg.fill('#apQ','relay');await pg.waitForTimeout(60);const sr=await pg.evaluate(()=>[...document.querySelectorAll('#addp [data-open]')].map(x=>x.dataset.open));
  ck('search on the first screen lists matching parts',sr.includes('relay')&&sr.length<=4,sr);await pg.fill('#apQ','');
  await pg.click('#addp [data-tile=displays]');await pg.keyboard.press('Escape');await pg.waitForTimeout(60);const e1=await pg.evaluate(()=>!$('addp').hidden&&document.querySelector('#addp h1').textContent);
  await pg.keyboard.press('Escape');await pg.waitForTimeout(60);ck('Escape goes back a screen, then closes',e1=='Add a part'&&await pg.evaluate(()=>$('addp').hidden),e1);
  await pg.click('#plus');await pg.waitForTimeout(100);await pg.mouse.click(W/2,15);await pg.waitForTimeout(60);ck('a tap above the sheet closes it',await pg.evaluate(()=>$('addp').hidden));
  const ok=await pg.evaluate(()=>{apOpen();const n0=parts.length,bad=[];for(const p of apParts().filter(p=>p.ready)){if(!apAdd(p.key))bad.push(p.ty)}apClose();return{n:parts.length-n0,bad}});
  await pg.waitForTimeout(100);ck('every ready part can be added from the sheet too',!ok.bad.length&&ok.n==await pg.evaluate(()=>CAT.length),ok);
  ck('no page errors',errs.length===0,errs);await ctx.close()}
 // ================= a window that changes width while the library is open
 {console.log('--- resize while open');const {ctx,pg,errs}=await open(1300,820,'light','bluepill');await pg.click('#plus');await pg.waitForTimeout(150);
  await pg.setViewportSize({width:600,height:820});await pg.waitForTimeout(150);const a=await pg.evaluate(()=>$('addp').className);
  await pg.setViewportSize({width:1300,height:820});await pg.waitForTimeout(150);const c=await pg.evaluate(()=>$('addp').className);
  ck('narrowing the window turns the dialog into the sheet and back',a=='ap-n'&&c=='ap-w',[a,c]);ck('no page errors',errs.length===0,errs);await ctx.close()}
 await b.close();console.log(`${pass} passed, ${fail} failed`);process.exit(fail?1:0)})().catch(e=>{console.log('ERROR',e.message);process.exit(1)});
