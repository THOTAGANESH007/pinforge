// The debugger (src/ui/debugger.js), stage 1: run control, instruction stepping, instruction breakpoints, registers, Disassembly window.
// Prebuilt examples on both boards; addresses come from the program itself (vector table, the calls found by the disassembler).
const {load}=require('./harness');
let fails=0;const ck=(n,c,x)=>{console.log((c?'PASS ':'FAIL ')+n+(c?'':'   got '+String(x).slice(0,300)));if(!c)fails++};
(async()=>{
 const T=await load();const ev=s=>T.ev(s),J=s=>JSON.parse(T.ev('JSON.stringify('+s+')'));
 const st=()=>J('{p:DBG.paused,on:DBG.on,why:DBG.why,pc:M?M.r[15]>>>0:null,sp:M?M.r[13]>>>0:null,ipsr:M?M.ipsr:null,cy:M?M.cy:null}');
 const until=(n)=>{for(let i=0;i<(n||400)&&!ev('DBG.paused');i++)ev('fwTick()');return st()};
 const calls=(from,n)=>J(`(()=>{let a=${from},it=0;const o=[];for(let i=0;i<${n||80};i++){const d=DIS.one(dbgPeek16,a,it);it=d.it;if(d.call)o.push({a:d.a,t:d.target,size:d.size});a+=d.size}return o})()`);
 const ex=id=>{ev('if(DBG.on)dbgStop();if(run)stopSim()');ev(`loadExample(EXS.findIndex(e=>e.id=="${id}"))`)};

 // ---- Blue Pill: SysTick example
 ex('systick');ev('DBG.bps=[]');ev('dbgStart()');
 const rv=J('M.rd32(BRD.flashBase+4)')&~1,tv=J('M.rd32(BRD.flashBase+0x3C)')&~1;let s=st();
 ck('Debug starts the program paused at its first instruction (the reset vector), on the same page',s.on&&s.p&&s.pc===rv&&ev('document.body.classList.contains("dbg")')&&ev('run'),JSON.stringify(s));
 ck('  the debug toolbar, registers panel and Disassembly window are shown; the Run / Build buttons are hidden',ev('getComputedStyle($("dbar")).display')!=='none'&&ev('getComputedStyle($("regPane")).display')!=='none'&&ev('getComputedStyle($("disPane")).display')!=='none'&&ev('getComputedStyle(document.querySelector(".runbar")).display')==='none');
 ck('  the Disassembly window marks the current instruction',ev(`!!document.querySelector('#disList .dr.cur[data-a="${rv}"]')`));
 const c0=s.cy;ev('dbgStepInto()');s=st();const d0=J(`DIS.one(dbgPeek16,${rv},0)`);
 ck('Step into (F11) runs exactly one instruction',s.p&&s.pc===rv+d0.size&&s.cy>c0&&s.cy-c0<=4,JSON.stringify([s,d0.size]));
 const mainCall=calls(rv)[0];ck('  (the reset handler calls main: found by the disassembler)',!!mainCall,JSON.stringify(calls(rv)));
 const mainA=mainCall.t;ev(`dbgBpToggle(${mainA})`);ev('dbgCont()');s=until();
 ck('A breakpoint on main stops there, before its first instruction runs',s.p&&s.pc===mainA&&/Breakpoint 1/.test(s.why)&&J('DBG.bps[0].hits')===1,JSON.stringify(s));
 ck('  the Breakpoints window lists it with its hit count',/0x08000140|0x[0-9A-F]{8}/.test(ev('$("bpList").textContent'))&&ev('$("bpList").querySelectorAll("tr[data-id]").length')===1);
 ev(`dbgBpToggle(${tv})`);ev('dbgCont()');s=until();
 ck('A breakpoint in the SysTick interrupt handler: stops in Handler mode (IPSR 15)',s.p&&s.pc===tv&&s.ipsr===15&&/Handler/.test(ev('$("regsDbg").textContent')),JSON.stringify(s));
 ev(`dbgBpToggle(${tv})`);ev('dbgStepOut()');s=until();
 ck('Step out of the handler: back in the main program (Thread mode, IPSR 0)',s.p&&s.ipsr===0&&/Step out/.test(s.why)&&s.pc>=mainA,JSON.stringify(s));
 // the cursor on the SysTick handler's first instruction: surely reached within 1 ms (three instructions ahead in main may lie past a loop that
 // the program does not leave in time: it depends on where Step out stopped)
 const next=tv;
 ev('DBG.sel='+next);ev('dbgRunTo(DBG.sel)');s=until();
 ck('Run to cursor stops at the selected instruction',s.p&&s.pc===next&&/Run to cursor/.test(s.why),JSON.stringify(s));
 ev('DBG.bps.forEach(b=>b.on=false);dbgBpIndex()');ev('dbgCont()');for(let i=0;i<20;i++)ev('fwTick()');s=st();
 ck('Continue with every breakpoint off: the program runs',!s.p&&s.cy>c0+100000,JSON.stringify(s));
 ev('dbgBreak()');s=st();ck('  Pause stops it where it is',s.p&&/Pause/.test(s.why));
 ev('dbgSetReg(0,0x1234)');ck('Changing a register (R0 = 0x1234): the core has it and the panel shows it',J('M.r[0]')===0x1234&&/0x00001234/.test(ev('$("regsDbg").textContent')));
 ev('dbgStepInto()');ck('  after a step, the registers the step changed are marked',ev('$("regsDbg").querySelectorAll(".chg").length')>=1);
 ev('dbgReset()');s=st();ck('Reset: paused at the reset vector again, breakpoints kept (hit counts cleared)',s.on&&s.p&&s.pc===rv&&J('DBG.bps.length')===1&&J('DBG.bps[0].hits')===0,JSON.stringify([s,J('DBG.bps')]));

 // ---- a program with function calls: step over, step into, step out
 ex('heater_pid');ev('DBG.bps=[]');ev('dbgStart()');const rv2=J('M.rd32(BRD.flashBase+4)')&~1,m2=calls(rv2)[0].t;
 ev(`dbgBpToggle(${m2})`);ev('dbgCont()');until();const cs=calls(m2,120);const k=cs[0];
 ev('DBG.bps=[];dbgBpIndex()');ev(`dbgRunTo(${k.a})`);s=until();
 ck('heater_pid: run to the first call in main',s.p&&s.pc===k.a,JSON.stringify([s,k]));
 const sp0=s.sp,cy1=s.cy;ev('dbgStepOver()');s=until();
 ck('Step over (F10) a call: the whole function runs, stops on the next instruction with the same stack',s.p&&s.pc===k.a+k.size&&s.sp===sp0&&s.cy-cy1>10,JSON.stringify(s));
 const k2=cs[1];ev(`dbgRunTo(${k2.a})`);until();ev('dbgStepInto()');s=st();
 ck('Step into a call: stops on the first instruction of the function',s.p&&s.pc===k2.t,JSON.stringify([s,k2]));
 ev('dbgStepInto()');ev('dbgStepOut()');s=until();
 ck('Step out (Shift+F11): back right after the call',s.p&&s.pc===k2.a+k2.size,JSON.stringify([s,k2]));
 // a breakpoint inside the function stops a Step over there (as in Keil)
 const k3=cs.find((c,i)=>i>1&&c.t!==k2.t)||cs[2];ev(`dbgRunTo(${k3.a})`);until();ev(`dbgBpToggle(${k3.t})`);ev('dbgStepOver()');s=until();
 ck('Step over a call with a breakpoint inside the function: stops at that breakpoint',s.p&&s.pc===k3.t&&/Breakpoint/.test(s.why),JSON.stringify([s,k3]));
 // the mouse and the keyboard, as a user does it
 const key=(k,o)=>ev(`dispatchEvent(new KeyboardEvent('keydown',Object.assign({key:'${k}',bubbles:true},${JSON.stringify(o||{})})))`);
 let pc=st().pc;key('F11');ck('Keyboard: F11 steps one instruction',st().pc!==pc&&st().p);
 ev('document.querySelector(\'#bpList [data-bpa="off"]\').click()');ck('Breakpoints window: Disable all turns every breakpoint off (kept in the list)',J('DBG.bps.length')>0&&J('DBG.bps.every(b=>!b.on)')&&J('Array.from(DBG.bpm).every(x=>!x)'));
 key('F5');ck('  F5 continues: the program runs',!st().p&&ev('DBG.on'));key('F5');ck('  F5 again pauses it',st().p&&/Pause/.test(st().why));
 ev('$("dbInto").click()');ck('Toolbar: the Step into button steps',st().p);
 const row=ev(`(()=>{const r=document.querySelectorAll('#disList .dr')[6];return r?+r.dataset.a:-1})()`);
 ev(`document.querySelectorAll('#disList .dr')[6].dispatchEvent(new MouseEvent('dblclick',{bubbles:true}))`);
 ck('Double-click a Disassembly line: a breakpoint is set there and its red dot shows',J('DBG.bps.some(b=>b.a=='+row+')')&&ev(`!!document.querySelector('#disList .dr[data-a="${row}"] .bpd')`));
 ev(`document.querySelector('#disList .dr[data-a="${row}"]').click()`);ck('  a single click selects the line (for Run to cursor / F9)',J('DBG.sel')===row);
 key('F9');ck('  F9 on the selected line removes the breakpoint again',!J('DBG.bps.some(b=>b.a=='+row+')'));
 ev('document.querySelector(\'#bpList [data-bpa="kill"]\').click()');ck('Breakpoints window: Kill all removes every breakpoint',J('DBG.bps.length')===0&&J('Array.from(DBG.bpm).every(x=>!x)'));
 ev('dbgStop()');ck('Stop debugging: back to the normal page',!ev('DBG.on')&&!ev('run')&&!ev('document.body.classList.contains("dbg")'));
 ev('doRun()');for(let i=0;i<5;i++)ev('fwTick()');ck('  Run afterwards runs normally (no debugger in the loop)',ev('run')&&!ev('DBG.on')&&J('M.cy')>1000);ev('stopSim()');

 // ---- LPC1768
 ex('lpc_start');ev('DBG.bps=[]');ev('dbgStart()');const rv3=J('M.rd32(BRD.flashBase+4)')&~1;s=st();
 ck('LPC1768: Debug stops at its reset vector',s.on&&s.p&&s.pc===rv3,JSON.stringify(s));
 const m3=calls(rv3)[0];ev(`dbgBpToggle(${m3.t})`);ev('dbgCont()');s=until();
 ck('  a breakpoint on main stops there',s.p&&s.pc===m3.t,JSON.stringify(s));
 ck('  the Disassembly window shows the program',/ldr|mov|str|push|bl/.test(ev('$("disList").textContent')));
 ev('dbgStop()');
 ck('no script errors',T.errs.length===0,T.errs);
 console.log(fails?fails+' FAILED':'all passed');process.exit(fails?1:0);
})().catch(e=>{console.error(e);process.exit(1)});
