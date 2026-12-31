// The debugger on the NUCLEO-F411RE (Cortex-M4F): C-line steps through float code, float locals (in RAM at -O0, in the FPU's S registers
// at -Os), the Disassembly showing the floating-point instructions, the CPU Registers tab with the FPU registers. The program is
// tests/fw/dbg/f4_float.c, compiled here with debug information the way the compile server does for the stm32f411 target.
const {load}=require('./harness');const fs=require('fs'),path=require('path'),os=require('os'),cp=require('child_process');
let fails=0,P=0;const ck=(n,c,x)=>{console.log((c?'PASS ':'FAIL ')+n+(c?'':'   got '+String(x).slice(0,400)));if(c)P++;else fails++};
const TC=path.join(__dirname,'../toolchain'),SRC=fs.readFileSync(path.join(__dirname,'fw/dbg/f4_float.c'),'utf8');
const lineOf=t=>SRC.split('\n').findIndex(l=>l.includes(t))+1;
function build(opt){const d=fs.mkdtempSync(path.join(os.tmpdir(),'pfdbg4-'));fs.writeFileSync(path.join(d,'main.c'),SRC);
 cp.execSync(`arm-none-eabi-gcc -mcpu=cortex-m4 -mfpu=fpv4-sp-d16 -mfloat-abi=hard -mthumb -${opt} -g -Wall -nostdlib -ffreestanding -ffunction-sections -fdata-sections -I${TC} -T ${TC}/f411.ld -Wl,--gc-sections ${TC}/startup_f411.c main.c -o main.elf -lgcc`,{cwd:d});
 const b=fs.readFileSync(path.join(d,'main.elf'));fs.rmSync(d,{recursive:true,force:true});return b}
(async()=>{
 const T=await load();const ev=s=>T.ev(s),J=s=>JSON.parse(T.ev('JSON.stringify('+s+')'));
 const until=()=>{for(let i=0;i<600&&!ev('DBG.paused');i++)ev('fwTick()')};
 const st=()=>J('{p:DBG.paused,why:DBG.why,pc:M.r[15]>>>0,line:(()=>{const r=srcLineAt(M.r[15]>>>0);return r?r.line:null})(),fn:(FW.dbg.funcAt(M.r[15]>>>0)||{}).name}');
 const key=(k,o)=>ev(`dispatchEvent(new KeyboardEvent('keydown',Object.assign({key:'${k}',bubbles:true},${JSON.stringify(o||{})})))`);
 const step=(k,o)=>{key(k,o);until();return st()};
 const frameVars=i=>J(`(()=>{const F=SRC.stack[${i}];const ctx=srcCtx();ctx.regs=F.regs;const o={};for(const v of FW.dbg.frameVars(F.look,F.k))o[v.name]=FW.dbg.varNode(v,F,ctx).value;return o})()`);
 const watch=e=>J(`(()=>{try{const S=SRC.stack||[],F=DBG.paused?S[DBG.frame]:null;return srcExpr(${JSON.stringify(e)},F&&!F.marker?F:null).value}catch(x){return '<'+x.message+'>'}})()`);
 const load1=opt=>{ev('if(DBG.on)dbgStop();if(run)stopSim()');ev('setBoard("nucleo")');T.w.__elf=build(opt);T.w.__src=SRC;
  ev('setFw({name:"main.c",bytes:parseFw(new Uint8Array(window.__elf)),src:window.__src,dirty:false,dbg:DWF.parse(new Uint8Array(window.__elf))});showFile("c")')};
 const L_CALL=lineOf('acc = scale('),L_MUL=lineOf('float y = x * k'),L_N=lineOf('n++;'),L_OUT=lineOf('out = acc;');

 // ---------- -O0: everything in RAM
 load1('O0');ev('DBG.bps=[]');await ev('dbgStart()');until();let s=st();
 ck('NUCLEO-F411RE, -O0: Debug runs to main() and stops on its first line',s.p&&s.fn==='main'&&s.line===lineOf('float acc = 0.0f'),JSON.stringify(s));
 ck('  the status line names the chip: STM32F411RE',/STM32F411RE/.test(J('DX.log.join("\\n")')),J('DX.log.join("\\n")'));
 ev(`$("gut").querySelectorAll(".gl")[${L_CALL-1}].click()`);s=step('F5');
 ck('a line breakpoint on "acc = scale(acc + 1.0f, 1.5f)" stops there; acc = 0, n = 0',s.line===L_CALL&&frameVars(0).acc==='0'&&frameVars(0).n==='0',JSON.stringify(s)+JSON.stringify(frameVars(0)));
 s=step('F11');ck('F11 steps into scale(): x = 1, k = 1.5 (float arguments passed in S0 / S1, hard-float)',s.fn==='scale'&&s.line===L_MUL&&frameVars(0).x==='1'&&frameVars(0).k==='1.5',JSON.stringify(s)+JSON.stringify(frameVars(0)));
 s=step('F10');ck('F10: y = x * k = 1.5',s.fn==='scale'&&frameVars(0).y==='1.5',JSON.stringify(s)+JSON.stringify(frameVars(0)));
 step('F11',{shiftKey:true});s=step('F10');
 ck('step out, then F10: back in main, acc = 2 (1.5 + 0.5), on "n++"',s.fn==='main'&&s.line===L_N&&frameVars(0).acc==='2',JSON.stringify(s)+JSON.stringify(frameVars(0)));
 s=step('F5');s=step('F5');s=step('F5');
 ck('F5 three more times round the loop: i = 3, acc = 9.5 (2, then (2+1)*1.5+0.5 = 5, then (5+1)*1.5+0.5 = 9.5)',s.line===L_CALL&&frameVars(0).i==='3'&&frameVars(0).acc==='9.5',JSON.stringify(s)+JSON.stringify(frameVars(0)));
 ck('  Watch: a float expression (acc * 2 + 1 = 20)',watch('acc * 2 + 1')==='20',watch('acc * 2 + 1'));
 ev('DBG.bps=[];dbgBpIndex();srcMarks()');ev(`$("gut").querySelectorAll(".gl")[${L_OUT-1}].click()`);s=step('F5');
 ck('run to "out = acc": acc = 16.25 after four rounds',s.line===L_OUT&&frameVars(0).acc==='16.25'&&frameVars(0).n==='4',JSON.stringify(s)+JSON.stringify(frameVars(0)));
 // the Disassembly shows the floating-point instructions, the same as objdump
 const dis=J(`(()=>{const f=FW.dbg.funcs.find(f=>f.name==='scale');return DIS.range(a=>dbgPeek16(a),f.lo,(f.hi-f.lo)/2).map(d=>d.text)})()`);
 ck('the Disassembly of scale() reads its float instructions (vmul.f32, vadd.f32, vstr / vldr), no unknown halfwords',dis.some(t=>/^vmul\.f32 s\d+, s\d+, s\d+/.test(t))&&dis.some(t=>/^vadd\.f32/.test(t))&&dis.some(t=>/^vstr s\d+, \[/.test(t))&&!dis.some(t=>/^\.short/.test(t)),dis.join(' | '));
 ev('dbgStop()');
 // ---------- -Os: the floats live in S registers
 load1('Os');ev('DBG.bps=[]');await ev('dbgStart()');until();
 const fl=J(`(()=>{const f=FW.dbg.funcs.find(f=>f.name==='scale');return f?f.lo:null})()`);
 ev(`dbgBpToggle(${fl})`);s=step('F5');
 const v=frameVars(0);
 ck('-Os: a breakpoint at scale(): x and k are read from the FPU registers S0 / S1 (DWARF registers 64 / 65): x = 1, k = 1.5',s.fn==='scale'&&v.x==='1'&&v.k==='1.5',JSON.stringify(s)+JSON.stringify(v));
 ev('$("p-regs").classList.add("a");dockT="regs"');ev('regsDraw()');ev('$("p-regs").classList.remove("a")');const regs=ev('$("regs").textContent');
 ck('  the CPU Registers tab shows the FPU registers, S0 = 1 and S1 = 1.5',/S0\s+1\b/.test(regs)&&/S1\s+1\.5\b/.test(regs),regs.slice(regs.indexOf('S0')-40,regs.indexOf('S0')+120));
 ev('dbgStop()');
 ck('no page errors',T.errs.length==0,T.errs.join('\n'));
 console.log(`${P} passed, ${fails} failed`);process.exit(fails?1:0)})();
