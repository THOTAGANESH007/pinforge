// The debugger, stage 4 (src/ui/debugger-x.js): breakpoints with a condition or every Nth hit, watchpoints (a variable written or read),
// the Breakpoints window's New form, the Command window (Keil's commands; buttons are logged as commands), the instruction trace,
// the performance analyzer, code coverage (window, code margin, Disassembly), variables in the Logic Analyzer, and Debug (printf) through the ITM.
const {load}=require('./harness');const fs=require('fs'),path=require('path'),os=require('os'),cp=require('child_process');
let fails=0;const ck=(n,c,x)=>{console.log((c?'PASS ':'FAIL ')+n+(c?'':'   got '+String(x).slice(0,400)));if(!c)fails++};
const TC=path.join(__dirname,'../toolchain');
function build(file,board,opt){const d=fs.mkdtempSync(path.join(os.tmpdir(),'pfx-'));fs.copyFileSync(file,path.join(d,'main.c'));const lpc=board=='lpc1768';
 cp.execSync(`arm-none-eabi-gcc -mcpu=cortex-m3 -mthumb -${opt} -g -nostdlib -ffreestanding -ffunction-sections -fdata-sections ${lpc?'-DBOARD_LPC':''} -I${TC} -T ${TC}/${lpc?'lpc17xx.ld':'link.ld'} -Wl,--gc-sections ${TC}/${lpc?'lpc17xx_startup.c':'startup.c'} main.c -o main.elf -lgcc`,{cwd:d});
 const b=fs.readFileSync(path.join(d,'main.elf'));fs.rmSync(d,{recursive:true,force:true});return b}
(async()=>{
 const T=await load();const ev=s=>T.ev(s),J=s=>JSON.parse(T.ev('JSON.stringify('+s+')'));
 const menu=(...path)=>ev(`(()=>{dmOpen(${JSON.stringify(path[0])});for(const t of ${JSON.stringify(path.slice(1))}){const P=[...document.querySelectorAll('.dmd')].pop();const b=P&&[...P.querySelectorAll('.dmi')].find(x=>x.querySelector('.lb').textContent===t);if(!b){dmClose();return 'no item '+t}b.click()}return 'ok'})()`);
 const until=()=>{for(let i=0;i<800&&!ev('DBG.paused');i++)ev('fwTick()')};
 const st=()=>J('{p:DBG.paused,why:DBG.why,line:(()=>{const r=srcLineAt(M.r[15]>>>0);return r?r.line:null})(),fn:(FW.dbg.funcAt(M.r[15]>>>0)||{}).name}');
 const watch=e=>J(`(()=>{try{const S=SRC.stack||[],F=DBG.paused?S[DBG.frame]:null;return srcExpr(${JSON.stringify(e)},F&&!F.marker?F:null).value}catch(x){return '<'+x.message+'>'}})()`);
 const cmd=c=>{ev(`(()=>{const i=$("cmdIn");i.value=${JSON.stringify(c)};i.dispatchEvent(new KeyboardEvent("keydown",{key:"Enter",bubbles:true}))})()`);until();return ev('DX.log.slice(-1)[0]')};
 const start=(file,board,opt)=>{ev('if(DBG.on)dbgStop();if(run)stopSim()');ev(`setBoard("${board}")`);T.w.__elf=build(file,board,opt);T.w.__src=fs.readFileSync(file,'utf8');
  ev('setFw({name:"main.c",bytes:parseFw(new Uint8Array(window.__elf)),src:window.__src,dirty:false,dbg:DWF.parse(new Uint8Array(window.__elf)),opt:"O0"});showFile("c")');ev('DBG.bps=[]');ev('dbgStart()');until()};
 const DEMO=path.join(__dirname,'fw/dbg/dbg_demo.c'),ITM=path.join(__dirname,'fw/dbg/itm.c');

 // ---------- conditions, hit counts, watchpoints (Blue Pill)
 start(DEMO,'bluepill','O0');
 ck('Debug opens the Command window, which says the session started',ev('dwVis("cmd")')&&/Debug session started · STM32F103C8 · main\.c/.test(ev('$("cmdOut").textContent')));
 let b=J('dbgBpNew("14","n == 2",1).id');ev('dbgShow()');ev('dbgCont()');until();
 ck('A breakpoint on line 14 that stops only when n == 2: it stops in fact(2), with 1 hit counted',st().line===14&&watch('n')==='2'&&J(`DBG.bps.find(x=>x.id==${b}).hits`)===1,JSON.stringify(st())+watch('n'));
 ck('  the Breakpoints window shows the condition',new RegExp('line 14.*n == 2').test(ev('$("bpList").textContent')));
 ev('DBG.bps=[];dbgBpIndex();dbgReset()');b=J('dbgBpNew("14","",3).id');ev('dbgCont()');until();
 ck('A breakpoint that stops on every 3rd hit: fact(3) (calls 5, 4, 3)',st().line===14&&watch('n')==='3'&&J(`DBG.bps.find(x=>x.id==${b}).hits`)===3,watch('n'));
 ck('  shown as "every 3rd hit"',/every 3rd hit/.test(ev('$("bpList").textContent')));
 ev('DBG.bps=[];dbgBpIndex();dbgReset()');cmd('G main');// (from reset, the startup's copy of the initial data writes recs too: a watchpoint would stop there first)
 b=J('dbgWatchNew("write","recs[1].gain","",1).id');ev('dbgCont()');until();let s=st();
 ck('A watchpoint on recs[1].gain (written): stops right after the write on line 35, the new value 63 in place',s.p&&/^Watchpoint \d+: recs\[1\]\.gain written by the instruction at main\+\d+/.test(s.why)&&watch('recs[1].gain')==='63'&&(s.line===35||s.line===37||s.line===null),JSON.stringify(s)+watch('recs[1].gain'));
 ev('DBG.bps=[];dbgBpIndex()');b=J('dbgWatchNew("write","ticks","ticks == 3",1).id');ev('dbgCont()');until();s=st();
 ck('A watchpoint on ticks that stops only when ticks == 3: in SysTick_Handler, ticks = 3',s.fn==='SysTick_Handler'&&watch('ticks')==='3',JSON.stringify(s)+watch('ticks'));
 ev('DBG.bps=[];dbgBpIndex();dbgReset()');J('dbgWatchNew("read","op","",1).id');ev('dbgCont()');until();s=st();
 ck('A watchpoint on op (read): stops after the call through the pointer reads it (line 34)',/op read/.test(s.why)&&s.fn==='main'&&s.line==null||/op read/.test(s.why)&&s.line===34,JSON.stringify(s));
 ev('DBG.bps=[];dbgBpIndex();dbgShow()');
 // the New form
 ev('$("bpKind").value="exec";$("bpWhere").value="sum_x";$("bpCond").value="";$("bpCount").value="1";$("bpAdd").click()');
 ck('The New form: "sum_x" makes a breakpoint after sum_x\'s prologue',J('DBG.bps.length')===1&&/sum_x\+\d+/.test(ev('$("bpList").textContent')),ev('$("bpList").textContent'));
 T.w.prompt=()=>'r == recs';ev(`document.querySelector('#bpList td.bpw').dispatchEvent(new MouseEvent('dblclick',{bubbles:true}))`);
 ck('Double-clicking "Stops when" sets a condition',J('DBG.bps[0].cond')==='r == recs'&&/r == recs/.test(ev('$("bpList").textContent')));
 ev('$("bpKind").value="access";$("bpWhere").value="0xZZ";$("bpAdd").click()');ck('A wrong place is refused with a message',J('DBG.bps.length')===1&&/\*\*\*/.test(ev('DX.log.slice(-1)[0]')));
 // ---------- the Command window
 ev('DBG.bps=[];dbgBpIndex();dbgReset()');
 ck('BS 33 sets a breakpoint on line 33',/Breakpoint \d+ set/.test(cmd('BS 33'))&&J('DBG.bps.some(b=>b.line===33)'));
 ck('BL lists it',/line 33.*hits 0/.test(cmd('BL')),ev('DX.log.slice(-1)[0]'));
 cmd('G');ck('G runs to it (line 33)',st().line===33);
 ck('? f prints 120 with its type',/^120\s+\(int/.test(cmd('? f')),ev('DX.log.slice(-1)[0]'));
 ck('an expression alone is evaluated too: f + 1 = 121',/^121/.test(cmd('f + 1')));
 cmd('P');ck('P steps over a line (34)',st().line===34);
 ck('D &recs[0] dumps memory with its text ("alpha")',/alpha/.test(cmd('D &recs[0]')),ev('DX.log.slice(-1)[0]'));
 const ra=J('FW.dbg.symbol("recs").a');cmd('E CHAR 0x'+(ra+1).toString(16)+' = 0x41');ck('E CHAR address = 0x41 writes RAM (recs[0].name is now "Alpha")',watch('recs[0].name')==='"Alpha"',watch('recs[0].name'));
 ck('U main disassembles from main, naming it',/^0x[0-9A-F]{8}  push\s.*<main>/.test(cmd('U main')),ev('DX.log.slice(-1)[0]'));
 cmd('WS 1, ticks');ck('WS 1, ticks adds it to Watch 1',J('SRC.watch.w1').includes('ticks'));
 cmd('LA ticks');ck('LA ticks puts the variable in the Logic Analyzer',J('DX.laVars.length')===1&&J('laChannels().some(c=>c.name==="ticks")'));
 cmd('BK *');ck('BK * removes every breakpoint',J('DBG.bps.length')===0);
 ck('an unknown name says so',/\*\*\* no symbol "nosuch" here/.test(cmd('nosuch')));
 ev('$("cmdIn").value="BS fa";$("cmdIn").dispatchEvent(new KeyboardEvent("keydown",{key:"Tab",bubbles:true}))');ck('Tab completes a name (fa → fact)',ev('$("cmdIn").value')==='BS fact');ev('$("cmdIn").value=""');
 ev('$("dbOver").click()');until();ck('a button is written as its command (Step over → P)',ev('DX.log.slice(-1)[0]')==='> P');
 ck('HELP lists the commands',/BS where/.test(cmd('HELP')));
 // ---------- run on, then the trace, the performance analyzer, coverage, the Logic Analyzer variable
 ev('dbgCont()');for(let i=0;i<60;i++)ev('fwTick()');ev('dbgBreak()');
 menu('view','Trace','Instruction Trace');ev('const s=$("trN");s.value="10000";s.dispatchEvent(new Event("change",{bubbles:true}))');const tr=ev('$("p-trace").textContent');
 ck('View > Trace > Instruction Trace: the last instructions with cycle, address, instruction and place, and the interrupt entries',/SysTick entered/.test(tr)&&/0x08000[0-9A-F]{3}/.test(tr)&&J('document.querySelectorAll("#p-trace tr[data-tpc]").length')>=9000&&/main\.c:\d+/.test(tr),tr.slice(0,300));
 ck('  it opens as a tab of the first group, shown, ticked in the View menu',ev('dwVis("trace")&&DW.G.g1.includes("trace")')&&ev('!!document.querySelector(\'#dwt1 .dwtab.a[data-w="trace"]\')')&&J('dwMenu("view").find(i=>i.t=="Trace").sub()[0].on')===true);
 ev('document.querySelector("#p-trace tr[data-tpc]").click()');ck('  clicking an instruction selects it in the Disassembly',J('DBG.sel')===J('+document.querySelector("#p-trace tr[data-tpc]").dataset.tpc'));
 menu('view','Analysis Windows','Performance Analyzer');const pf=ev('$("p-perf").textContent');
 const calls=J('(()=>{const C=DX.col;const o={};C.funcs.forEach(f=>o[f.name]=dxCnt(f.lo));return o})()');
 ck('Performance analyzer: time per function; fact called 5 times, sum_x and add once each; SysTick_Handler many times',calls.fact===5&&calls.sum_x===1&&calls.add===1&&calls.SysTick_Handler>=3&&/main/.test(pf)&&/ms/.test(pf),JSON.stringify(calls));
 ev('$("perfReset").click()');ck('  Reset clears it',J('DX.col.pt.every(x=>x===0)&&DX.col.cnt.every(x=>x===0)'));
 menu('view','Analysis Windows','Code Coverage');const cv=ev('$("p-cov").textContent');
 const fs1=J('(()=>{const f=DX.col.funcs.find(f=>f.name=="fact");return dxCovStats(f)})()'),sx=J('(()=>{const f=DX.col.funcs.find(f=>f.name=="sum_x");return dxCovStats(f)})()');
 ck('Code coverage: fact ran completely and its branch went both ways; so did sum_x\'s loop',fs1.run===fs1.n&&fs1.br>=1&&fs1.both===fs1.br&&sx.run===sx.n&&sx.both===sx.br,JSON.stringify([fs1,sx]));
 ck('  the window lists the functions with instructions run and branches',/fact.*100 %/.test(cv)&&/both ways/.test(cv),cv.slice(0,300));
 ck('  the code margin colours the lines: line 14 (fact) ran completely, line 39 (now > 3) ran',ev('$("gut").querySelectorAll(".gl")[13].classList.contains("cv2")')&&ev('!!document.querySelector("#gut .gl.cv2")'));
 ck('  the Disassembly marks instructions run',ev('!!document.querySelector("#disList .dr.cvx")'));
 const ser=J('DX.laVars[0].ser.map(e=>e[1])');ck('Logic Analyzer: ticks recorded at every write, rising 1, 2, 3…',ser.length>=4&&ser.slice(1).every((v,i)=>v===ser[i]+1),ser.slice(0,8));
 ev('setDock("logic")');ck('  its channel shows in the Logic Analyzer with its value',J('laChannels().find(c=>c.name==="ticks").ser().length')===ser.length);
 ev('dbgStop()');

 // ---------- Debug (printf) through the ITM, both boards
 for(const board of['bluepill','lpc1768']){start(ITM,board,'O0');ev('dbgCont()');for(let i=0;i<30;i++)ev('fwTick()');ev('dbgBreak()');ev('setDock("itm")');
  ck(board+': Debug (printf) shows what ITM_SendChar sent: "loop 0", "loop 1", "loop 2"',ev('$("itmOut").textContent')==='loop 0\nloop 1\nloop 2\n',JSON.stringify(ev('$("itmOut").textContent')));
  ck(board+': the debugger turned the ITM on (DEMCR.TRCENA, TCR.ITMENA, TER port 0)',J('[(M.dwt.demcr>>>24)&1,M.itm.tcr&1,M.itm.ter&1].join()')==='1,1,1');ev('dbgStop()')}
 ev('doRun()');for(let i=0;i<10;i++)ev('fwTick()');ck('Run without the debugger: the ITM is off, the program runs on (no output, no error)',ev('run')&&(J('M.itm.tcr')&1)===0);ev('stopSim()');
 // ---------- LPC1768: a conditional breakpoint and a watchpoint
 start(DEMO,'lpc1768','O0');J('dbgBpNew("14","n == 1",1).id');ev('dbgCont()');until();ck('LPC1768: conditional breakpoint (n == 1) in fact',st().line===14&&watch('n')==='1');
 ev('DBG.bps=[];dbgBpIndex()');J('dbgWatchNew("write","ticks","",2).id');ev('dbgCont()');until();ck('LPC1768: watchpoint on ticks, every 2nd write',/ticks written/.test(st().why)&&st().fn==='SysTick_Handler',JSON.stringify(st()));
 ev('dbgStop()');
 ck('no script errors',T.errs.length===0,T.errs);
 console.log(fails?fails+' FAILED':'all passed');process.exit(fails?1:0)})().catch(e=>{console.error(e);process.exit(1)});
