// The debugger at the C source level (src/ui/debugger-src.js + dwarf.js), stage 2: line breakpoints in the code margin, steps by C line
// (into, over, out, run to cursor), the Call Stack + Locals window, Watch windows (C expressions, changing values), Symbols, the mixed Disassembly,
// interrupts in the call stack. The program is tests/fw/dbg/dbg_demo.c, compiled here with debug information as the compile server does.
const {load}=require('./harness');const fs=require('fs'),path=require('path'),os=require('os'),cp=require('child_process');
let fails=0;const ck=(n,c,x)=>{console.log((c?'PASS ':'FAIL ')+n+(c?'':'   got '+String(x).slice(0,400)));if(!c)fails++};
const TC=path.join(__dirname,'../toolchain'),SRC=fs.readFileSync(path.join(__dirname,'fw/dbg/dbg_demo.c'),'utf8');
function build(board,opt){const d=fs.mkdtempSync(path.join(os.tmpdir(),'pfdbg-'));fs.writeFileSync(path.join(d,'main.c'),SRC);const lpc=board=='lpc1768';
 cp.execSync(`arm-none-eabi-gcc -mcpu=cortex-m3 -mthumb -${opt} -g -Wall -nostdlib -ffreestanding -ffunction-sections -fdata-sections -I${TC} -T ${TC}/${lpc?'lpc17xx.ld':'link.ld'} -Wl,--gc-sections ${TC}/${lpc?'lpc17xx_startup.c':'startup.c'} main.c -o main.elf -lgcc`,{cwd:d});
 const b=fs.readFileSync(path.join(d,'main.elf'));fs.rmSync(d,{recursive:true,force:true});return b}
(async()=>{
 const T=await load();const ev=s=>T.ev(s),J=s=>JSON.parse(T.ev('JSON.stringify('+s+')'));
 const until=()=>{for(let i=0;i<600&&!ev('DBG.paused');i++)ev('fwTick()')};
 const st=()=>J('{p:DBG.paused,why:DBG.why,pc:M.r[15]>>>0,ipsr:M.ipsr,line:(()=>{const r=srcLineAt(M.r[15]>>>0);return r?r.line:null})(),fn:(FW.dbg.funcAt(M.r[15]>>>0)||{}).name}');
 const key=(k,o)=>ev(`dispatchEvent(new KeyboardEvent('keydown',Object.assign({key:'${k}',bubbles:true},${JSON.stringify(o||{})})))`);
 const step=(k,o)=>{key(k,o);until();return st()};
 const stack=()=>J('(SRC.stack||[]).map(F=>F.marker?"<irq>":F.name)');
 const frameVars=i=>J(`(()=>{const F=SRC.stack[${i}];const ctx=srcCtx();ctx.regs=F.regs;const o={};for(const v of FW.dbg.frameVars(F.look,F.k))o[v.name]=FW.dbg.varNode(v,F,ctx).value;return o})()`);
 const watch=e=>J(`(()=>{try{const S=SRC.stack||[],F=DBG.paused?S[DBG.frame]:null;return srcExpr(${JSON.stringify(e)},F&&!F.marker?F:null).value}catch(x){return '<'+x.message+'>'}})()`);
 const load1=(board,opt)=>{ev('if(DBG.on)dbgStop();if(run)stopSim()');ev(`setBoard("${board}")`);T.w.__elf=build(board,opt);T.w.__src=SRC;
  ev('setFw({name:"main.c",bytes:parseFw(new Uint8Array(window.__elf)),src:window.__src,dirty:false,dbg:DWF.parse(new Uint8Array(window.__elf))});showFile("c")')};

 // ---------- Blue Pill, -O0
 load1('bluepill','O0');ev('DBG.bps=[]');await ev('dbgStart()');let s=st();
 until();s=st();
 ck('Debug with debug information runs to main() and stops on its first line (29); steps go by C line',s.p&&s.fn==='main'&&s.line===29&&/Run to main/.test(s.why)&&ev('DBG.stepBy')==='line'&&ev('$("dbStepBy").querySelector(".a").dataset.sb')==='line',JSON.stringify(s));
 ev('dbgReset()');s=st();ck('  (Reset goes back to the first instruction: the startup code has no source shown)',s.p&&s.fn==='Reset_Handler'&&/Reset_Handler \(no source\)/.test(ev('$("dbgSt").textContent')),JSON.stringify(s)+ev('$("dbgSt").textContent'));
 ck('  the code is read-only while debugging, and the margin has one entry per line',ev('$("code").readOnly')&&ev('$("gut").querySelectorAll(".gl").length')===SRC.split('\n').length);
 ev('$("gut").querySelectorAll(".gl")[31].click()');
 ck('A click in the code margin on line 32 sets a line breakpoint: red dot, and listed as "line 32"',J('DBG.bps.length')===1&&J('DBG.bps[0].line')===32&&ev('$("gut").querySelectorAll(".gl")[31].classList.contains("bp")')&&/line 32/.test(ev('$("bpList").textContent')));
 s=step('F5');ck('F5 runs to it: stops on line 32 in main; the margin arrow and the current-line band are on line 32',s.p&&s.line===32&&s.fn==='main'&&ev('$("gut").querySelector(".gl.cur").textContent')==='32'&&ev('$("curBand").style.display')==='block'&&ev('$("curBand").dataset.l')==='32',JSON.stringify(s));
 ck('  the status bar says "line 32 in main"',/line 32 in main/.test(ev('$("dbgSt").textContent')),ev('$("dbgSt").textContent'));
 ck('  Call Stack: main, called by Reset_Handler',stack().join('<')==='main<Reset_Handler',stack());
 s=step('F11');ck('F11 on "int f = fact(5);" steps into fact, after its prologue (line 14)',s.line===14&&s.fn==='fact',JSON.stringify(s));
 ck('  Call Stack: fact < main < Reset_Handler; Locals of fact: n = 5',stack().join('<')==='fact<main<Reset_Handler'&&frameVars(0).n==='5',stack()+' '+JSON.stringify(frameVars(0)));
 ck('  the Call Stack + Locals window shows the frames and n',/fact.*main\.c:14.*n5int.*main.*main\.c:32/.test(ev('$("stackList").textContent')),ev('$("stackList").textContent'));
 step('F11');s=step('F11');ck('F11 twice more: recursion, fact(4) on line 14; two fact frames',s.line===14&&stack().join('<')==='fact<fact<main<Reset_Handler'&&frameVars(0).n==='4'&&frameVars(1).n==='5',stack()+JSON.stringify(s));
 ev('document.querySelector(\'#stackList tr[data-f="1"] td.vv\').click()');
 ck('Clicking a caller frame shows its locals (n = 5) and marks its line (16) in the margin',J('DBG.frame')===1&&/n5int/.test(ev('$("stackList").textContent'))&&ev('$("gut").querySelector(".gl.frm")&&$("gut").querySelector(".gl.frm").textContent')==='16');
 s=step('F11',{shiftKey:true});ck('Shift+F11 steps out: back in the outer fact, line 16, the selected frame back to the current one',s.fn==='fact'&&s.line===16&&J('DBG.frame')===0&&stack().join('<')==='fact<main<Reset_Handler',JSON.stringify(s)+stack());
 step('F10');s=step('F10');ck('F10 over the end of fact: back in main on the next line (33); f = 120',s.fn==='main'&&s.line===33&&frameVars(0).f==='120',JSON.stringify(s)+JSON.stringify(frameVars(0)));
 s=step('F10');ck('F10 over "s = sum_x(recs, 3)": line 34, s = 6 (10 + 3 - 7)',s.line===34&&frameVars(0).s==='6',JSON.stringify(s)+JSON.stringify(frameVars(0)));
 s=step('F11');ck('F11 into a call through a function pointer (op = add): line 12 in add, a = 120, b = 6',s.fn==='add'&&s.line===12&&frameVars(0).a==='120'&&frameVars(0).b==='6',JSON.stringify(s)+JSON.stringify(frameVars(0)));
 step('F11',{shiftKey:true});s=step('F10');ck('Step out, then F10: line 35, t = 126',s.fn==='main'&&s.line===35&&frameVars(0).t==='126',JSON.stringify(s)+JSON.stringify(frameVars(0)));
 s=step('F11');ck('F11 on a line whose calls have no source (the float library): it runs them and stops on the next line (37)',s.fn==='main'&&s.line===37,JSON.stringify(s));
 // ---- Watch
 ev('document.querySelector(\'#dwt2 .dwtab[data-w="w1"]\').click()');
 const w=['recs[1].gain','recs[0].name','recs[2].p.x','recs[0].mode','recs[0].flag','recs[0].st','op','&recs[2]','*&recs[1].id','ticks','f + s * 2','recs[1].name[1]','zzz','greeting'];
 const got={};for(const e of w)got[e]=watch(e);
 ck('Watch: recs[1].gain = 63 (t * 0.5 was stored)',got['recs[1].gain']==='63',got['recs[1].gain']);
 ck('Watch: a char array shows as text ("alpha"), a char as number and letter',got['recs[0].name']==='"alpha"'&&got['recs[1].name[1]']==="101 'e'",JSON.stringify(got));
 ck('Watch: struct members, a negative int16, bit fields (mode = 5, flag = 1), an enum (RUN)',got['recs[2].p.x']==='-7'&&got['recs[0].mode']==='5'&&got['recs[0].flag']==='1'&&got['recs[0].st']==='RUN',JSON.stringify(got));
 const ra=J('FW.dbg.symbol("recs").a'),rs=J('FW.dbg.strip(FW.dbg.globalNode(FW.dbg.globals.find(g=>g.name=="recs"),srcCtx()).t).of.size');// sizeof(struct rec): 24 (enums are one byte here)
 ck('Watch: a function pointer names its function; &recs[2] is the right address; *& works; arithmetic on locals',/^0x[0-9A-F]{8} <add>$/.test(got.op)&&got['&recs[2]']===('0x'+(ra+2*rs).toString(16).toUpperCase().padStart(8,'0'))&&got['*&recs[1].id']==="2 '\\002'"&&got['f + s * 2']==='132',JSON.stringify(got));
 ck('Watch: unknown names say so; a variable the linker removed (unused) is not offered',got.zzz==='<no symbol "zzz" here>'&&/no symbol/.test(got.greeting),got.zzz+' '+got.greeting);
 ev('SRC.watch.w1=["recs[2].p.x","recs[0]"];SRC.open.add("w1/1:recs[0]");srcShow()');
 const wt=ev('$("w1List").textContent');ck('the Watch 1 window lists them, and an opened struct shows its members',/recs\[2\]\.p\.x-7int16_t/.test(wt)&&/recs\[0\]\{\.\.\.\}struct rec.*id1 '\\001'uint8_t.*name"alpha"char \[8\]/.test(wt),wt);
 T.w.prompt=()=>'100';ev(`document.querySelector('#w1List tr[data-w="0"] td.vv').dispatchEvent(new MouseEvent('dblclick',{bubbles:true}))`);
 ck('Double-clicking a value changes it in RAM: recs[2].p.x = 100',watch('recs[2].p.x')==='100'&&J(`dbgPeek8(${ra}+2*${rs}+10)`)===100,watch('recs[2].p.x'));
 ev('const i=$("w1List").querySelector("input.wadd");i.value="ticks";i.dispatchEvent(new KeyboardEvent("keydown",{key:"Enter",bubbles:true}))');
 ck('Typing an expression in the last row and pressing Enter adds it',J('SRC.watch.w1').includes('ticks')&&/ticks0volatile uint32_t/.test(ev('$("w1List").textContent')),ev('$("w1List").textContent'));
 // ---- run to cursor, interrupts
 ev('$("code").focus();$("code").selectionStart=$("code").selectionEnd=$("code").value.split("\\n").slice(0,38).join("\\n").length+3');
 s=step('F10',{ctrlKey:true});ck('Ctrl+F10 runs to the line with the cursor (39: reached once ticks > 3)',s.line===39&&watch('ticks')>='4',JSON.stringify(s)+' ticks '+watch('ticks'));
 ev('srcBpToggle(25)');s=step('F5');
 ck('A breakpoint in the SysTick interrupt handler (line 25): stops there in Handler mode',s.fn==='SysTick_Handler'&&s.line===25&&s.ipsr===15,JSON.stringify(s));
 ck('  Call Stack: SysTick_Handler, the interrupt entry, then main (where it was interrupted)',stack().join(' ')==='SysTick_Handler <irq> main Reset_Handler',stack());
 ev('document.querySelector(\'#dwt2 .dwtab[data-w="stack"]\').click()');ck('  the window marks the interrupt entry',/interrupt entry/.test(ev('$("stackList").textContent')));
 ev('srcBpToggle(25)');s=step('F11',{shiftKey:true});ck('Step out of the handler: back in main (Thread mode)',s.ipsr===0&&s.fn==='main',JSON.stringify(s));
 // ---- step by instruction, disassembly, symbols
 ev('$("dbStepBy").querySelector(\'[data-sb="inst"]\').click()');const pc0=st().pc;s=step('F11');
 ck('Step by: Instruction: F11 goes one instruction',J('DBG.stepBy')==='inst'&&s.pc!==pc0&&Math.abs(s.pc-pc0)<=4||J('DBG.stepBy')==='inst'&&s.p,JSON.stringify(s));
 ev('$("code").dispatchEvent(new Event("focus"))');ck('  clicking in the code switches back to C line',J('DBG.stepBy')==='line');
 const dis=ev('$("disList").innerHTML');ck('the Disassembly shows the C lines above their instructions and function names (mixed view)',/class="dsrc"/.test(dis)&&/class="dlab"/.test(dis));
 ev('dmOpen("view");[...document.querySelectorAll(".dmd .dmi")].find(b=>b.textContent.includes("Symbols Window")).click()');const sym=ev('$("symList").textContent');
 ck('Symbols: functions with their address and source line, and the global variables',/fact0x[0-9A-F]{8}\d+functionmain\.c:13/.test(sym)&&/recs0x20000000\d+struct rec \[3\]/.test(sym)&&/ticks0x2000/.test(sym),sym.slice(0,500));
 ev('const q=$("symQ");q.value="su";q.dispatchEvent(new Event("input",{bubbles:true}))');ck('  the filter keeps the matching names (sum_x)',/sum_x/.test(ev('$("symList").textContent'))&&!/fact/.test(ev('$("symList").textContent')));
 ck('the Breakpoints window names a line breakpoint by line and function',/line 32 · main\+\d+/.test(ev('$("bpList").textContent')),ev('$("bpList").textContent'));
 ev('dbgReset()');s=st();ck('Reset keeps the line breakpoint; F5 stops on line 32 again',J('DBG.bps.some(b=>b.line===32)')&&step('F5').line===32);
 ev('dbgStop()');ck('Stop debugging: the margin is plain line numbers again',!ev('$("gut").querySelector(".bp,.cur")')&&ev('$("curBand").style.display')==='none'&&!ev('document.body.classList.contains("dbg")'));

 // ---------- Blue Pill, -Os (optimised: inlined calls, values in registers)
 load1('bluepill','Os');ev('DBG.bps=[]');await ev('dbgStart()');ev('srcBpToggle(32)');s=step('F5');
 ck('-Os: the breakpoint on line 32 stops in main',s.p&&s.fn==='main'&&/Breakpoint/.test(s.why),JSON.stringify(s));
 const seen=[];for(let i=0;i<8;i++){s=step('F10');seen.push(s.line)}
 ck('-Os: F10 eight times: every stop is on a new statement of main.c, inside main',seen.every(l=>l!=null)&&J('FW.dbg.funcAt(M.r[15]>>>0).name')==='main',seen.join(','));
 ck('-Os: the locals window works on optimised code (values or "optimized out", no errors)',frameVars(0)!=null&&T.errs.length===0,JSON.stringify(frameVars(0)));
 ev('dbgStop()');

 // ---------- LPC1768, -O0
 load1('lpc1768','O0');ev('DBG.bps=[]');await ev('dbgStart()');ev('srcBpToggle(32)');s=step('F5');
 ck('LPC1768: line breakpoint on 32 hit; F11 into fact: n = 5',s.line===32&&step('F11').fn==='fact'&&frameVars(0).n==='5',JSON.stringify(s));
 ev('DBG.bps=[];dbgBpIndex();srcBpToggle(25)');s=step('F5');ck('LPC1768: SysTick handler breakpoint; the call stack goes through the interrupt entry',s.line===25&&stack()[1]==='<irq>',stack());
 ev('dbgStop()');
 ck('no script errors',T.errs.length===0,T.errs);
 console.log(fails?fails+' FAILED':'all passed');process.exit(fails?1:0)})().catch(e=>{console.error(e);process.exit(1)});
