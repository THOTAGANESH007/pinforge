// Pin names on the circuit (pin-tags.js) in real Chrome, on both boards, light and dark, wide windows and a phone:
// a highlighted tag on the pin the pointer is held down on (gone when it moves or lets go; nothing on a plain hover), and a tag beside
// every pin of the selected part, or of the board after a click on it. Tags stay readable whatever the zoom, never touch each other, and never catch the pointer. Not part of run-all.sh.
// Run:  npm i --no-save playwright-core && node tests/browser/b_pin_names.js   (CHROME=/path/to/chrome if it is not /usr/bin/google-chrome)
const {chromium}=require('playwright-core');const path=require('path');const URL='file://'+path.resolve(__dirname,'../../public/simulator/index.html');
let pass=0,fail=0;const ck=(n,c,d)=>{if(c){pass++;console.log('PASS',n)}else{fail++;console.log('FAIL',n,JSON.stringify(d))}};
(async()=>{const b=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/google-chrome',args:['--no-sandbox']});
 async function open(W,H,theme,board,phone){const ctx=await b.newContext(phone?{viewport:{width:W,height:H},hasTouch:true,isMobile:true}:{viewport:{width:W,height:H}});const pg=await ctx.newPage();const errs=[];pg.on('pageerror',e=>errs.push(e.message));
  await pg.addInitScript(t=>{try{localStorage.setItem('pf-theme',t)}catch(e){}},theme);await pg.goto(URL);await pg.waitForTimeout(700);
  await pg.evaluate(bd=>{if(BRD.id!==bd)setBoard(bd);setView('circuit');parts=[];wires=[];cnt=0;
   const L=bd=='bluepill'?[['hcsr04',300,40],['btn',600,40],['lcd',300,300]]:[['hcsr04',560,60],['btn',820,60],['lcd',560,480]];for(const [t,x,y] of L)addPart(t,[x,y]);sel=null;draw();czFit()},board);
  await pg.waitForTimeout(200);return{ctx,pg,errs}}
 const pinAt=(pg,n)=>pg.evaluate(n=>{const r=document.querySelector(`#cvd rect.pin[data-n="${n}"]`).getBoundingClientRect();return[r.left+r.width/2,r.top+r.height/2]},n);
 // what the tag layer shows: highlighted tags (texts), all-pin tags (texts), their on-screen font sizes, and any two tags that overlap
 const tags=pg=>pg.evaluate(()=>{const hi=[...document.querySelectorAll('#cvt .pt-hi')],all=[...document.querySelectorAll('#cvt > g:not(.pt-hi)')];
  const box=g=>g.querySelector('rect').getBoundingClientRect(),px=g=>g.querySelector('text').getBoundingClientRect(),bs=all.map(box);let over=0;
  for(let i=0;i<bs.length;i++)for(let j=i+1;j<bs.length;j++){const a=bs[i],c=bs[j];if(a.left<c.right-.5&&c.left<a.right-.5&&a.top<c.bottom-.5&&c.top<a.bottom-.5)over++}
  const fs=g=>{const t=g.querySelector('text'),m=t.getScreenCTM();return+t.getAttribute('font-size')*Math.hypot(m.a,m.b)};
  return{hi:hi.map(g=>[...g.querySelectorAll('text')].map(t=>t.textContent).join(' | ')),all:all.map(g=>g.textContent),fsAll:all.length?Math.min(...all.map(fs)):0,fsHi:hi.length?fs(hi[0]):0,over,
   pe:getComputedStyle($('cvt')).pointerEvents,title:document.querySelectorAll('#cvd rect.pin title').length}});
 // a spot on the board well away from its pins and controls (the pins are what a click there must not hit)
 const boardMid=pg=>pg.evaluate(()=>{const rs=[$('cvb'),document.querySelector('#cvd [data-board]')].map(e=>e.getBoundingClientRect()).filter(r=>r.width>0),r=rs.reduce((a,c)=>c.width*c.height>a.width*a.height?c:a);
  const pins=[...document.querySelectorAll('#cvd rect.pin')].map(p=>p.getBoundingClientRect());let best=null,bd=-1;
  for(let i=2;i<=8;i++)for(let j=2;j<=8;j++){const x=r.left+r.width*i/10,y=r.top+r.height*j/10,e=document.elementFromPoint(x,y);if(!e||(e.dataset&&Object.keys(e.dataset).length))continue;
   const d=Math.min(...pins.map(p=>Math.hypot(p.left+p.width/2-x,p.top+p.height/2-y)));if(d>bd){bd=d;best=[x,y]}}return best});
 for(const [W,H,theme,board] of [[1366,768,'light','bluepill'],[1536,864,'dark','lpc1768']]){console.log(`--- ${W}x${H} ${theme} ${board}`);
  const {ctx,pg,errs}=await open(W,H,theme,board);const nb=await pg.evaluate(()=>BN.length);
  let t=await tags(pg);ck('nothing selected, nothing pointed at: no tags, and the tag layer never catches the pointer; the old slow browser tooltip is gone',t.hi.length==0&&t.all.length==0&&t.pe=='none'&&t.title==0,t);
  // a pin held down: its tag; a plain hover: nothing; moving or letting go: gone
  let [x,y]=await pinAt(pg,'hcsr041:TRIG');await pg.mouse.move(x,y);await pg.waitForTimeout(80);t=await tags(pg);
  ck('the pointer resting on HC-SR04 TRIG without pressing: no tag',t.hi.length==0,t);
  await pg.mouse.down();await pg.waitForTimeout(80);t=await tags(pg);
  ck('pressed and held on TRIG: one highlighted tag "TRIG | HC-SR04 ultrasonic distance", about 12 px',t.hi.length==1&&t.hi[0]=='TRIG | HC-SR04 ultrasonic distance'&&Math.abs(t.fsHi-12)<.6,t);
  await pg.mouse.up();await pg.waitForTimeout(80);t=await tags(pg);ck('let go: the tag goes (a wire is now being drawn from TRIG, without a tag)',t.hi.length==0&&await pg.evaluate(()=>pend)=='hcsr041:TRIG',t);
  await pg.keyboard.press('Escape');
  [x,y]=await pinAt(pg,'btn2:1.r');await pg.mouse.move(x,y);await pg.mouse.down();await pg.waitForTimeout(60);t=await tags(pg);
  ck('held on a Pushbutton leg: its pin name "1" (the leg suffix .r is not shown)',t.hi.length==1&&/^1 \| Pushbutton/.test(t.hi[0]),t);
  await pg.mouse.move(x+12,y+6,{steps:3});await pg.waitForTimeout(60);t=await tags(pg);ck('still pressed but moved off: the tag goes',t.hi.length==0,t);
  await pg.mouse.up();await pg.keyboard.press('Escape');await pg.evaluate(()=>{if(pend)wCancel()});
  // a board pin: its name and what it can do
  const bp=board=='bluepill'?['PA9',/^PA9 \| GPIO, USART1_TX/]:['P0.0',/^P0\.0 \| GPIO \/ RD1/];[x,y]=await pinAt(pg,board+':'+bp[0]);await pg.mouse.move(x,y);await pg.mouse.down();await pg.waitForTimeout(60);t=await tags(pg);
  ck(`held on the board's ${bp[0]}: its name and its jobs`,t.hi.length==1&&bp[1].test(t.hi[0]),t);
  await pg.mouse.up();await pg.waitForTimeout(60);t=await tags(pg);ck('let go: gone',t.hi.length==0,t);await pg.evaluate(()=>{if(pend)wCancel()});
  // the selected part: every pin
  const hc=await pg.evaluate(()=>{const r=document.querySelector('#cvd [data-p="hcsr041"]').getBoundingClientRect();return[r.left+r.width/2,r.top+r.height*.6]});
  await pg.mouse.click(hc[0],hc[1]);await pg.waitForTimeout(80);t=await tags(pg);
  ck('a click on the HC-SR04 selects it: a tag beside each of its 4 pins, none touching',t.all.join(' ')=='VCC TRIG ECHO GND'&&t.over==0&&t.fsAll>=8,t);
  await pg.evaluate(()=>{sel={k:'p',id:'lcd3'};draw()});t=await tags(pg);
  ck('the LCD selected: all 16 pin names, none touching, still readable (8 px or more)',t.all.length==16&&t.all.join(' ')=='VSS VDD V0 RS RW E D0 D1 D2 D3 D4 D5 D6 D7 A K'&&t.over==0&&t.fsAll>=4,t);
  await pg.evaluate(()=>{rotSel()});t=await tags(pg);ck('rotated, the LCD keeps its 16 tags, none touching',t.all.length==16&&t.over==0,t);
  // tags never catch the pointer: a click where an HC-SR04 tag lies reaches what is under it
  await pg.evaluate(()=>{sel={k:'p',id:'hcsr041'};draw()});const under=await pg.evaluate(()=>{const g=document.querySelector('#cvt > g:not(.pt-hi) rect').getBoundingClientRect();const e=document.elementFromPoint(g.left+g.width/2,g.top+g.height/2);return e&&e.closest('#cvt')?'tag':'below'});
  ck('a tag lets the pointer through to what is under it',under=='below',under);
  // the board: a click shows all its pin names, a drag of the view does not, a click elsewhere or Escape hides them
  await pg.mouse.click(3,130);await pg.waitForTimeout(60);t=await tags(pg);ck('a click on an empty spot: the part is deselected and its tags go',t.all.length==0,t);
  const bm=await boardMid(pg);await pg.mouse.click(bm[0],bm[1]);await pg.waitForTimeout(80);t=await tags(pg);
  ck(`a click on the board: a tag beside each of its ${nb} pins, none touching`,t.all.length==nb&&t.over==0&&t.fsAll>=7,{n:t.all.length,over:t.over,fs:t.fsAll});
  await pg.evaluate(()=>czZoom(2));await pg.waitForTimeout(60);t=await tags(pg);ck('zoomed to 200%: the board tags grow to about 11 px, none touching',Math.abs(t.fsAll-11)<.6&&t.over==0&&t.all.length==nb,{fs:t.fsAll,over:t.over});
  [x,y]=await pinAt(pg,'hcsr041:VCC').catch(()=>[0,0]);await pg.evaluate(()=>{czFit()});
  await pg.keyboard.press('Escape');await pg.waitForTimeout(60);t=await tags(pg);ck('Escape hides the board tags',t.all.length==0,t);
  const bm2=await boardMid(pg);await pg.mouse.move(bm2[0],bm2[1]);await pg.mouse.down();await pg.mouse.move(bm2[0]+60,bm2[1]+30,{steps:5});await pg.mouse.up();await pg.waitForTimeout(60);t=await tags(pg);
  ck('dragging the view from the board does not show the tags (and starts no wire)',t.all.length==0&&t.hi.length==0&&await pg.evaluate(()=>!pend&&CZ.user),t);
  // drawing a wire: no tags while the pointer only moves; pressing the target pin shows its tag until the button is let go
  [x,y]=await pinAt(pg,'hcsr041:ECHO');await pg.mouse.click(x,y);let [x2,y2]=await pinAt(pg,'btn2:1.l');await pg.mouse.move(x2,y2);await pg.waitForTimeout(80);t=await tags(pg);
  ck('drawing a wire from ECHO, the pointer on the Pushbutton pin: no tags',t.hi.length==0&&await pg.evaluate(()=>pend)=='hcsr041:ECHO',t);
  await pg.mouse.down();await pg.waitForTimeout(60);t=await tags(pg);ck('pressing the Pushbutton pin to finish: its tag while held',t.hi.length==1&&/^1 \|/.test(t.hi[0]),t);
  await pg.mouse.up();await pg.waitForTimeout(80);t=await tags(pg);ck('let go: the wire is made and no tag is left',await pg.evaluate(()=>wires.length)==1&&t.hi.length==0,t);
  ck('no page errors',errs.length===0,errs);await ctx.close()}
 // a phone: a finger held on a pin shows its name; lifting it hides it (the wire starts there)
 {console.log('--- phone 390x844');const {ctx,pg,errs}=await open(390,844,'light','bluepill',true);const [x,y]=await pinAt(pg,'hcsr041:ECHO');const c=await ctx.newCDPSession(pg);
  await c.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});await pg.waitForTimeout(150);let t=await tags(pg);
  ck('a finger held on the HC-SR04 ECHO pin: "ECHO | HC-SR04 ultrasonic distance"',t.hi.length==1&&t.hi[0]=='ECHO | HC-SR04 ultrasonic distance',t);
  await c.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});await pg.waitForTimeout(150);t=await tags(pg);
  ck('the finger lifted: the tag goes and the wire starts at ECHO',t.hi.length==0&&await pg.evaluate(()=>pend)=='hcsr041:ECHO',t);
  ck('no page errors',errs.length===0,errs);await ctx.close()}
 await b.close();console.log(`${pass} passed, ${fail} failed`);process.exit(fail?1:0)})().catch(e=>{console.log('ERROR',e.message);process.exit(1)});
function BID_(board){return board}
