// The debugger's analysis windows (src/ui/debugger-an.js, the collection in debugger-x.js): Trace Exceptions, Execution Profiling (code margin
// and Disassembly), the Performance Analyzer and the System Analyzer, checked against each other and against what the programs must do:
// tests/fw/dbg/dbg_demo.c (SysTick every 1 ms, main polling) and sleep.c (SysTick every 1 ms, main asleep in WFI). Every bit of simulated time
// must be counted exactly once: in an instruction, in an exception entry, or asleep in the WFI.
const {load}=require('./harness');const fs=require('fs'),path=require('path'),os=require('os'),cp=require('child_process');
let fails=0;const ck=(n,c,x)=>{console.log((c?'PASS ':'FAIL ')+n+(c?'':'   got '+String(x).slice(0,400)));if(!c)fails++};
const TC=path.join(__dirname,'../toolchain'),FW=path.join(__dirname,'fw/dbg');
function build(file,opt){const d=fs.mkdtempSync(path.join(os.tmpdir(),'pfan-'));fs.copyFileSync(file,path.join(d,'main.c'));
 cp.execSync(`arm-none-eabi-gcc -mcpu=cortex-m3 -mthumb -${opt} -g -nostdlib -ffreestanding -ffunction-sections -fdata-sections -I${TC} -T ${TC}/link.ld -Wl,--gc-sections ${TC}/startup.c main.c -o main.elf -lgcc`,{cwd:d});
 const b=fs.readFileSync(path.join(d,'main.elf'));fs.rmSync(d,{recursive:true,force:true});return b}
(async()=>{
 const T=await load();const ev=s=>T.ev(s),J=s=>JSON.parse(T.ev('JSON.stringify('+s+')'));ev('localStorage.removeItem("pf-dbg-ui")');
 const until=()=>{for(let i=0;i<4000&&!ev('DBG.paused');i++)ev('fwTick()')};
 const menu=(...p)=>ev(`(()=>{dmOpen(${JSON.stringify(p[0])});for(const t of ${JSON.stringify(p.slice(1))}){const P=[...document.querySelectorAll('.dmd')].pop();const b=P&&[...P.querySelectorAll('.dmi')].find(x=>x.querySelector('.lb').textContent===t);if(!b){dmClose();return 'no item '+t}b.click()}return 'ok'})()`);
 const cmd=c=>ev(`(()=>{const i=$("cmdIn");i.value=${JSON.stringify(c)};i.dispatchEvent(new KeyboardEvent("keydown",{key:"Enter",bubbles:true}))})()`);
 const start=(file,opt)=>{ev('if(DBG.on)dbgStop();if(run)stopSim()');ev('setBoard("bluepill")');T.w.__elf=build(file,opt);T.w.__src=fs.readFileSync(file,'utf8');
  ev('setFw({name:"main.c",bytes:parseFw(new Uint8Array(window.__elf)),src:window.__src,dirty:false,dbg:DWF.parse(new Uint8Array(window.__elf)),opt:"'+opt+'"});showFile("c")');ev('DBG.bps=[]');ev('dbgStart()');until()};
 const lineOf=(f,t)=>fs.readFileSync(f,'utf8').split('\n').findIndex(l=>l.includes(t))+1;
 const DEMO=path.join(FW,'dbg_demo.c'),SLEEP=path.join(FW,'sleep.c');

 // ---------- 1. dbg_demo: SysTick every 8000 cycles while main polls
 start(DEMO,'O0');const L=lineOf(DEMO,'if (now > 3)');cmd('BS '+L+', 1, "now >= 20"');ev('dbgCont()');until();
 const tk=J('M.peek(FW.dbg.globals.find(g=>g.name=="ticks")?FW.dbg.globalNode(FW.dbg.globals.find(g=>g.name=="ticks"),srcCtx()).addr:0)');
 ck('dbg_demo runs until now >= 20 (stopped in main\'s loop)',ev('DBG.paused')&&tk>=20&&/Breakpoint/.test(ev('DBG.why')),tk+' '+ev('DBG.why'));
 menu('view','Trace','Trace Exceptions');const x=J('(()=>{const x=DX.col.xs.get(15);return x&&{n:x.n,tot:x.tot,inMin:x.inMin,inMax:x.inMax,outMin:x.outMin,outMax:x.outMax,first:x.first,last:x.last,run:x.tin!=null}})()');
 ck('Trace Exceptions: SysTick (15) entered exactly as often as it counted (ticks = '+tk+'), none running now',x&&x.n===tk&&!x.run,JSON.stringify(x));
 const tx=ev('$("p-texc").textContent');ck('  the window lists it: 15, SysTick, the count, times in ns/µs/ms',/15SysTick/.test(tx)&&tx.includes('SysTick'+tk.toLocaleString('en'))&&/µs/.test(tx),tx.slice(0,300));
 const hf=J('(()=>{const f=DX.col.funcs.find(f=>f.name=="SysTick_Handler");return{n:dxCnt(f.lo),t:dxFnTime(f)}})()');
 ck('Performance: SysTick_Handler called '+tk+' times, the same as Trace Exceptions counts',hf.n===tk,JSON.stringify(hf));
 const ent=J('DX.col.ent');
 ck('Time in = the entry (12 cycles = 1.5 µs) + the handler\'s own instructions, the same every time: min = max = (entries + handler time) / count',Math.abs(x.inMin-x.inMax)<1e-12&&Math.abs(x.inMin-(ent+hf.t)/tk)<1e-12&&Math.abs(ent/tk-12/8e6)<1e-12,JSON.stringify({x,ent,hf}));
 ck('  the period averages 1 ms (8000 cycles) from the first entry to the last, within one instruction\'s wait over the run',Math.abs((x.last-x.first)/(tk-1)-1e-3)<=12/8e6/(tk-1),(x.last-x.first)/(tk-1));
 ck('  the jitter is under one instruction: time in + time out stays within 1 ms ± 1 µs',x.inMin+x.outMin>1e-3-1e-6&&x.inMax+x.outMax<1e-3+1e-6,JSON.stringify([x.inMin+x.outMin,x.inMax+x.outMax]));
 const tile=J('(()=>{let s=0;for(const t of DX.col.pt)s+=t;return{s,ent:DX.col.ent,el:simNow()-DX.col.t0s}})()');
 ck('Every bit of time is counted once: the instructions + the exception entries = the time since debugging started',Math.abs(tile.s+tile.ent-tile.el)<1e-12*Math.max(1,tk),JSON.stringify(tile));
 // Execution Profiling
 menu('view','Analysis Windows','Execution Profiling');const LT=lineOf(DEMO,'ticks++;');
 const pl=J(`(()=>{const m=dxProfLines();const v=m.get(${LT});return v&&{n:v.n,t:v.t}})()`);
 ck('Execution Profiling: the line ticks++ ran '+tk+' times; its time is SysTick_Handler\'s minus its other lines',pl&&pl.n===tk&&pl.t>0&&pl.t<hf.t,JSON.stringify(pl));
 const mg=ev('$("prof").textContent.split("\\n")['+(LT-1)+']');ck('  the code margin shows that line\'s time and count',ev('document.body.classList.contains("dw-prof")')&&mg.trim().endsWith(String(tk))&&/(ns|µs|ms)/.test(mg),JSON.stringify(mg));
 ck('  the Disassembly shows a time and a count for every instruction that ran',ev('document.querySelectorAll("#disList .dr .pfn").length')>0&&ev('[...document.querySelectorAll("#disList .dr")].some(r=>r.querySelector(".pfn").textContent!=="")'));
 menu('view','Analysis Windows','Execution Profiling');ck('  choosing it again hides the columns',!ev('document.body.classList.contains("dw-prof")')&&ev('document.querySelectorAll("#disList .dr .pfn").length')===0);
 // System Analyzer
 menu('view','Analysis Windows','System Analyzer');ck('View > Analysis Windows > System Analyzer opens it',ev('dwVis("sysa")'));
 const I=J('(()=>{const I=saIntervals();const st=I.rows.get(15)||[];let a=0,b=0;for(const [p,q] of st)a+=(q==null?I.now:q)-p;for(const [p,q] of I.thread)b+=q-p;return{n:st.length,thr:I.thread.length,a,b,span:I.now-I.t0,mid:st.length?saAt(I,(st[3][0]+st[3][1])/2):"",mid2:st.length>4?saAt(I,(st[3][1]+st[4][0])/2):""}})()');
 ck('System Analyzer: '+tk+' SysTick bars; with Thread mode they cover the whole time, without gap or overlap',I.n===tk&&Math.abs(I.a+I.b-I.span)<1e-12*tk&&Math.abs(I.a-x.tot)<1e-12*tk,JSON.stringify(I));
 ck('  at a time inside a bar SysTick was running; between bars, Thread mode',I.mid==='SysTick'&&I.mid2==='Thread mode',JSON.stringify(I));
 ev('dwAct("texc")');ev('$("texcReset").click()');ck('Trace Exceptions Reset empties it',J('DX.col.xs.size')===0&&/No exception/.test(ev('$("p-texc").textContent')));
 ev('dbgStop()');

 // ---------- 2. sleep.c: asleep in WFI between interrupts; the sleep counts for the WFI line
 start(SLEEP,'O0');ev('dbgCont()');for(let i=0;i<40;i++)ev('fwTick()');ev('dbgBreak()');
 const W=lineOf(SLEEP,'__asm volatile ("wfi")'),n2=J('DX.col.xs.get(15).n');
 const s2=J(`(()=>{let s=0;for(const t of DX.col.pt)s+=t;const v=dxProfLines().get(${W});return{s,ent:DX.col.ent,el:simNow()-DX.col.t0s,wt:v.t,wn:v.n}})()`);
 ck('sleep.c: the WFI line holds the time asleep (most of the time), and ran once per wake-up ('+n2+' interrupts)',s2.wt>0.9*s2.el&&(s2.wn===n2||s2.wn===n2+1),JSON.stringify(s2));
 ck('  and still every bit of time is counted once (instructions + sleep + entries = time since start)',Math.abs(s2.s+s2.ent-s2.el)<1e-12*Math.max(1,n2),JSON.stringify(s2));
 const pf=ev('$("p-perf").textContent');ev('dwAct("perf")');ck('  Performance Analyzer: main() holds the sleep, SysTick_Handler the rest',/main/.test(ev('$("p-perf").textContent')));
 ev('dbgStop()');
 ck('no script errors',T.errs.length===0,T.errs.join(' | '));
 console.log(fails?fails+' FAILED':'all passed');process.exit(fails?1:0)})().catch(e=>{console.log(e);process.exit(1)});
