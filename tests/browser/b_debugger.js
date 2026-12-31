// The source-level debugger in real Chrome against the real compile server (started here, compiling open): Debug builds with debug information
// (-O0 by default, -Os with "Like Run"), line breakpoints, steps, Watch, hover values, the call stack, and Run rebuilding the normal program after.
// Not part of run-all.sh: it needs Chrome, playwright-core and the ARM toolchain.  node tests/browser/b_debugger.js  (screenshots go to /tmp/shots)
const {chromium}=require('playwright-core');const path=require('path');require('fs').mkdirSync('/tmp/shots',{recursive:true});const cp=require('child_process');
const PORT=3400+Math.floor(Math.random()*300);
(async()=>{const srv=cp.spawn('node',['server.js'],{cwd:path.join(__dirname,'../..'),env:{...process.env,PORT:String(PORT),PF_OPEN_COMPILE:'1',PF_ADMIN:'off'},stdio:'ignore'});
 await new Promise(r=>setTimeout(r,1500));let fails=0;const ck=(n,c,x)=>{console.log((c?'PASS ':'FAIL ')+n+(c?'':' got '+String(x).slice(0,300)));if(!c)fails++};
 const b=await chromium.launch({executablePath:process.env.CHROME||'/usr/bin/google-chrome',args:['--no-sandbox']});
 try{for(const [ex,bpl,inl,tag] of [['heater_pid',77,36,'bp'],['lpc_heater_pid',null,null,'lpc']]){
  const pg=await (await b.newContext({viewport:{width:1440,height:900}})).newPage();const errs=[];pg.on('pageerror',e=>errs.push(e.message));
  await pg.goto(`http://localhost:${PORT}/simulator/`);await pg.waitForTimeout(800);
  await pg.evaluate(id=>loadExample(EXS.findIndex(e=>e.id==id)),ex);
  const src=await pg.evaluate(()=>FW.src);const L=src.split('\n');
  const line=bpl||L.findIndex(l=>/float e = SETPOINT - t/.test(l))+1,rline=inl||L.findIndex(l=>/for \(int i = 0; i < 2; i\+\+\) t -=/.test(l))+1;
  await pg.click('#bDebug');await pg.waitForFunction(()=>DBG.on&&DBG.paused&&FW.dbg,null,{timeout:20000});
  const st=()=>pg.evaluate(()=>({why:DBG.why,line:(srcLineAt(M.r[15]>>>0)||{}).line,fn:(FW.dbg.funcAt(M.r[15]>>>0)||{}).name,status:$('dbgSt').textContent}));
  let s=await st();ck(tag+': Debug builds with debug information and runs to main()',s.fn==='main'&&/Run to main/.test(s.why),JSON.stringify(s));
  ck(tag+': the debug build is -O0 by default ("All variables" chosen)',await pg.evaluate(()=>FW.opt==='O0'&&dwMenu('debug').find(i=>i.t=='All variables (-O0)').on===true&&/-O0/.test($('blog').textContent)));
  await pg.locator('#gut .gl').nth(line-1).click();await pg.keyboard.press('F5');await pg.waitForFunction(()=>DBG.paused,null,{timeout:20000});s=await st();
  ck(tag+': margin click on line '+line+' then F5: stops there',s.line===line,JSON.stringify(s));
  await pg.keyboard.press('F10');await pg.waitForFunction(()=>DBG.paused);await pg.keyboard.press('F10');await pg.waitForFunction(()=>DBG.paused);s=await st();
  ck(tag+': F10 twice: two lines further, still in main',s.fn==='main'&&s.line>line,JSON.stringify(s));
  await pg.click('#dwt2 .dwtab[data-w="w1"]');for(const e of ['ms','integ','duty','t * 10','e']){await pg.fill('#w1List input.wadd',e);await pg.press('#w1List input.wadd','Enter')}
  const wt=await pg.evaluate(()=>$('w1List').innerText);console.log(wt.split('\n').slice(0,8).join(' / '));ck(tag+': Watch 1 shows ms, integ, duty, t * 10, e',/ms\t\d+/.test(wt)&&/integ\t/.test(wt)&&/t \* 10\t/.test(wt),wt);
  await pg.screenshot({path:`/tmp/shots/src-${tag}-watch.png`});
  ck(tag+': at -O0 integ and duty have values (not optimized out)',/integ\t-?\d/.test(wt)&&/duty\t\d/.test(wt),wt);
  await pg.click('#dwt2 .dwtab[data-w="stack"]');
  // hover over "integ" in the editor
  const pos=await pg.evaluate(l=>{const ta=$('code'),r=ta.getBoundingClientRect(),cs=getComputedStyle(ta),lh=parseFloat(cs.lineHeight),cw=srcCharW(cs);const line=ta.value.split('\n')[l-1];const c=line.indexOf('integ');srcReveal(l);
   return{x:r.left+12+(c+2)*cw-ta.scrollLeft,y:r.top+12+(l-1)*lh-ta.scrollTop+lh/2}},line+1);
  await pg.mouse.move(pos.x,pos.y);await pg.waitForTimeout(500);const tip=await pg.evaluate(()=>$('dbgTip')&&$('dbgTip').style.display!='none'?$('dbgTip').textContent:'');
  ck(tag+': hovering over a variable in the code shows its value',/^integ = /.test(tip),tip);
  await pg.screenshot({path:`/tmp/shots/src-${tag}-locals.png`});await pg.mouse.move(5,5);
  await pg.locator('#gut .gl').nth(rline-1).click();await pg.keyboard.press('F5');await pg.waitForFunction(()=>DBG.paused,null,{timeout:20000});s=await st();
  const stk=await pg.evaluate(()=>SRC.stack.map(F=>F.marker?'<irq>':F.name).join(' < '));
  ck(tag+': a breakpoint inside rtd_temp (inlined into main): the call stack is rtd_temp < main < Reset_Handler',/^rtd_temp < main < Reset_Handler/.test(stk),stk+' '+JSON.stringify(s));
  await pg.screenshot({path:`/tmp/shots/src-${tag}-stack.png`});
  await pg.click('.dm[data-m="debug"]');await pg.click('.dmd .dmi:has-text("Like Run (-Os)")');await pg.waitForFunction(()=>DBG.on&&DBG.paused&&FW.opt==='Os',null,{timeout:20000});
  ck(tag+': "Like Run" rebuilds at -Os and starts again at main(), the line breakpoints kept',await pg.evaluate(()=>DBG.bps.filter(b=>b.line).length===2&&/Run to main/.test(DBG.why)));
  await pg.click('.dm[data-m="debug"]');await pg.click('.dmd .dmi:has-text("All variables (-O0)")');await pg.waitForFunction(()=>DBG.on&&DBG.paused&&FW.opt==='O0',null,{timeout:20000});
  await pg.click('#dbStop');await pg.click('#bRun');await pg.waitForFunction(()=>run&&FW.opt==='Os',null,{timeout:20000});
  ck(tag+': after debugging, Run builds the normal -Os program again and runs it',await pg.evaluate(()=>run&&!DBG.on&&FW.opt==='Os'));
  if(tag==='bp')await pg.evaluate(()=>{stopSim()});
  ck(tag+': no page errors',errs.length===0,errs);await pg.close()}}
 finally{await b.close();srv.kill()}console.log(fails?fails+' FAILED':'all passed');process.exit(fails?1:0)})();
