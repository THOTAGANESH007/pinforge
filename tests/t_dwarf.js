// The debugger's reader of debug information (src/ui/dwarf.js) against gdb (gdb-multiarch), on the example programs compiled with -g at -O0 and -Os:
//  - the source line of every instruction, the functions, the variables in scope and their C types;
//  - running programs in the simulator and stopping them at many places: the call stack (inlined calls, interrupts and tail calls included)
//    and the value / address of every variable, compared with gdb reading a core file of the same state.
// Needs gdb-multiarch (apt install gdb-multiarch); skipped where it is missing.  node tests/t_dwarf.js [quick]
const fs=require('fs'),path=require('path'),os=require('os'),cp=require('child_process');const DWF=require('../src/ui/dwarf.js');
try{cp.execSync('gdb-multiarch --version',{stdio:'ignore'})}catch(e){console.log('SKIP gdb-multiarch is not installed: the debug information is not checked against gdb');process.exit(0)}
let fails=0;const ck=(n,c,x)=>{console.log((c?'PASS ':'FAIL ')+n+(c?'':'   got '+String(x).slice(0,600)));if(!c)fails++};
const R=path.join(__dirname,'..'),TC=path.join(R,'toolchain'),TMP=fs.mkdtempSync(path.join(os.tmpdir(),'pfdw-'));const QUICK=process.argv[2]==='quick';
const EXS=eval(fs.readFileSync(path.join(R,'src/ui/examples-data.js'),'utf8').replace(/^const EXS=/,'(').replace(/;\s*$/,'')+')').filter(e=>e.src&&fs.existsSync(path.join(R,'examples-src',e.id+'.c')));
const gdb=(cmds,f,core)=>{const cf=path.join(TMP,'cmds');fs.writeFileSync(cf,cmds.join('\n')+'\n');return cp.execSync(`gdb-multiarch -batch -nx -x ${cf} ${f}${core?' '+core:''} 2>&1 || true`,{maxBuffer:1<<27}).toString()};
function build(src,board,opt,name){const lpc=board=='lpc1768',out=path.join(TMP,name+'-'+opt+'.elf');
 cp.execSync(`arm-none-eabi-gcc -mcpu=cortex-m3 -mthumb -${opt} -g -nostdlib -ffreestanding -ffunction-sections -fdata-sections -I${TC} -T ${TC}/${lpc?'lpc17xx.ld':'link.ld'} -Wl,--gc-sections ${TC}/${lpc?'lpc17xx_startup.c':'startup.c'} ${src} -o ${out} -lgcc 2>/dev/null`);return out}
const list=QUICK?EXS.filter((e,i)=>i%6==0):EXS;const elfs=[];
for(const e of list)for(const o of['O0','Os'])elfs.push({id:e.id,opt:o,board:e.board||'bluepill',f:build(path.join(R,'examples-src',e.id+'.c'),e.board,o,e.id)});
// ---- lines, functions, scopes, types
let L={O0:[0,0],Os:[0,0]},Fn=[0,0],Sc={O0:[0,0],Os:[0,0]},Ty=[0,0];const bad={l:[],f:[],s:[],t:[]};const ns=x=>x.replace(/\s+/g,'');
for(const E of elfs){const D=DWF.parse(fs.readFileSync(E.f));
 const od=cp.execSync('arm-none-eabi-objdump -d '+E.f,{maxBuffer:1<<26}).toString().split('\n');const addrs=[];for(const l of od){const m=l.match(/^ *([0-9a-f]+):\t[0-9a-f ]+\t([a-z]\S*)/);if(m)addrs.push(parseInt(m[1],16))}
 const sample=addrs.filter((a,i)=>i%2==0).slice(0,500);
 const pts=[];for(const fn of D.funcs){const ls=D.lines.filter(x=>!x.e&&x.a>=fn.lo&&x.a<fn.hi&&x.s);for(let i=0;i<ls.length;i+=3)pts.push(ls[i].a)}const sp=pts.slice(0,250);
 const tq=[];for(const g of D.globals)tq.push([g.name,D.type(D.attr(g.die,0x49)&&D.attr(g.die,0x49).ref)]);
 for(const fn of D.funcs){if(D.funcs.filter(x=>x.name==fn.name).length>1)continue;const seen=new Set();(function w(d){for(const k of d.kids){if(k.tag==0x34||k.tag==0x05){const nm=D.name(k);if(nm&&!seen.has(nm)){seen.add(nm);tq.push([fn.name+'::'+nm,D.type(D.attr(k,0x49)&&D.attr(k,0x49).ref)])}}else if(k.tag==0x0b)w(k)}})(fn.die)}
 const out=gdb([...sample.map(a=>'info line *0x'+a.toString(16)),...sp.flatMap(a=>['echo @@S\\n','info scope *0x'+a.toString(16)]),...tq.flatMap(x=>['echo @@T\\n','whatis '+x[0]])],E.f);
 const lines=out.split('@@S')[0].split('\n').filter(l=>/^Line|^No line/.test(l));
 sample.forEach((a,i)=>{const g=lines[i]||'';const m=g.match(/^Line (\d+) of "([^"]+)"/);const d=D.lineAt(a);L[E.opt][1]++;
  const want=m?m[2].split('/').pop()+':'+m[1]:'none',got=d?D.files[d.file].base+':'+d.line:'none';if(want===got){L[E.opt][0]++;return}
  const k=d&&D.lines.filter(x=>x.a===d.a&&!x.e).map(x=>D.files[x.f].base+':'+x.l);if(k&&k.length>1&&k.includes(want)){L[E.opt][0]++;return}// several lines at one address: gdb may pick another
  bad.l.push(E.id+'-'+E.opt+' 0x'+a.toString(16)+' gdb '+want+' ours '+got)});
 for(const fn of D.funcs){Fn[1]++;if(D.syms.some(x=>x.a===fn.lo&&(x.name===fn.name||x.name.startsWith(fn.name+'.'))))Fn[0]++;else bad.f.push(E.id+' '+fn.name)}
 const sb=out.split('@@T')[0].split('@@S\n').slice(1);sp.forEach((a,i)=>{const g=sb[i]||'';const want=[...new Set([...g.matchAll(/^Symbol (\S+) is (?!a function)/gm)].map(m=>m[1]))].sort().join(',');const got=D.scopeVars(a).map(v=>v.name).sort().join(',');
  Sc[E.opt][1]++;if(want===got)Sc[E.opt][0]++;else bad.s.push(E.id+'-'+E.opt+' 0x'+a.toString(16)+' gdb ['+want+'] ours ['+got+']')});
 const tb=out.split('@@T\n').slice(1);tq.forEach((x,i)=>{const m=(tb[i]||'').match(/^type = (.*)$/m);if(!m)return;Ty[1]++;if(ns(m[1])===ns(x[1].name))Ty[0]++;else bad.t.push(E.id+' '+x[0]+' gdb ['+m[1]+'] ours ['+x[1].name+']')})}
const pc=x=>(100*x[0]/Math.max(1,x[1])).toFixed(2)+'%';
ck(`source line of every other instruction, -O0: ${L.O0[0]}/${L.O0[1]} the same as gdb`,L.O0[0]===L.O0[1],bad.l.filter(x=>/-O0 /.test(x)).slice(0,5));
ck(`source line, -Os: ${L.Os[0]}/${L.Os[1]} (${pc(L.Os)}; gdb drops repeated rows of a line, so a few differ)`,L.Os[0]>=0.995*L.Os[1],bad.l.filter(x=>/-Os /.test(x)).slice(0,5));
ck(`functions: ${Fn[0]}/${Fn[1]} at their symbol's address`,Fn[0]===Fn[1],bad.f.slice(0,5));
ck(`variables in scope, -O0: ${Sc.O0[0]}/${Sc.O0[1]} the same as gdb`,Sc.O0[0]===Sc.O0[1],bad.s.filter(x=>/-O0 /.test(x)).slice(0,5));
ck(`variables in scope, -Os: ${Sc.Os[0]}/${Sc.Os[1]} (${pc(Sc.Os)}; gdb also lists variables of code-less inlined blocks)`,Sc.Os[0]>=0.95*Sc.Os[1],bad.s.filter(x=>/-Os /.test(x)).slice(0,5));
ck(`C types of every variable: ${Ty[0]}/${Ty[1]} written as gdb writes them`,Ty[0]===Ty[1],bad.t.slice(0,5));

// ---- the call stack and the values, in running programs (core files for gdb)
function core(file,regs,xpsr,segs){const ph=[];let off=52+32*(segs.length+1);const note=Buffer.alloc(20+148);note.writeUInt32LE(5,0);note.writeUInt32LE(148,4);note.writeUInt32LE(1,8);note.write('CORE\0',12);
 for(let i=0;i<16;i++)note.writeUInt32LE(regs[i]>>>0,20+72+i*4);note.writeUInt32LE(((xpsr&0xF8000000)|0x20|0x13)>>>0,20+72+64);ph.push([4,off,0,note.length,0]);off+=note.length;for(const s of segs){ph.push([1,off,s.a,s.d.length,6]);off+=s.d.length}
 const h=Buffer.alloc(52);h.set([0x7f,0x45,0x4c,0x46,1,1,1,0]);h.writeUInt16LE(4,16);h.writeUInt16LE(40,18);h.writeUInt32LE(1,20);h.writeUInt32LE(52,28);h.writeUInt32LE(0x05000000,36);h.writeUInt16LE(52,40);h.writeUInt16LE(32,42);h.writeUInt16LE(ph.length,44);h.writeUInt16LE(40,46);
 const P=Buffer.alloc(32*ph.length);ph.forEach((p,i)=>{const o=i*32;P.writeUInt32LE(p[0],o);P.writeUInt32LE(p[1],o+4);P.writeUInt32LE(p[2],o+8);P.writeUInt32LE(p[2],o+12);P.writeUInt32LE(p[3],o+16);P.writeUInt32LE(p[3],o+20);P.writeUInt32LE(p[4],o+24);P.writeUInt32LE(4,o+28)});
 fs.writeFileSync(file,Buffer.concat([h,P,note,...segs.map(s=>Buffer.from(s.d))]))}
const gnum=s=>{s=(s||'').trim();let m;if(/^<optimized out>|<error|<synthetic/.test(s))return'OUT';if(m=s.match(/^\([^)]*\)\s*(0x[0-9a-f]+)/))return parseInt(m[1],16);if(m=s.match(/^(0x[0-9a-f]+)/))return parseInt(m[1],16);
 if(m=s.match(/^(-?\d+(\.\d+)?(e[-+]\d+)?)(\s|$)/))return Number(m[1]);if(s=='true')return 1;if(s=='false')return 0;return s.split(/\s/)[0]};
(async()=>{const {load}=require('./harness');const T=await load();const ev=s=>T.ev(s),J=s=>JSON.parse(T.ev('JSON.stringify('+s+')'));
 const demo=path.join(TMP,'demo');fs.mkdirSync(demo);fs.copyFileSync(path.join(__dirname,'fw/dbg/dbg_demo.c'),path.join(demo,'main.c'));
 const progs=[];for(const b of['bluepill','lpc1768'])for(const o of['O0','Os'])progs.push({id:null,board:b,opt:o,f:build(path.join(demo,'main.c'),b,o,'demo-'+b)});
 const pick=QUICK?['systick','lpc_spi_mcp3008']:['systick','irq','heater_pid','lpc_irq','lpc_spi_mcp3008','spi_tft','mpu6050_read','lpc_heater_pid'];
 for(const E of elfs)if(pick.includes(E.id))progs.push(E);
 let nF=0,bF=0,nV=0,bV=0,nA=0,bA=0,stops=0;const say=[];const cf=path.join(TMP,'core');
 for(const P of progs){const u8=fs.readFileSync(P.f),D=DWF.parse(u8);ev('if(DBG.on)dbgStop();if(run)stopSim()');
  if(P.id)ev(`loadExample(EXS.findIndex(e=>e.id==${JSON.stringify(P.id)}))`);else ev(`setBoard("${P.board}")`);
  T.w.__elf=u8;ev('setFw({name:"t.elf",bytes:parseFw(new Uint8Array(window.__elf)),src:null,dirty:false,dbg:null});DBG.bps=[];dbgStart()');
  const bpa=[];for(const fn of D.funcs){const ls=D.lines.filter(x=>!x.e&&x.s&&x.a>=fn.lo&&x.a<fn.hi);const as=[...new Set(ls.map(x=>x.a))].sort((a,b)=>a-b);if(as.length)bpa.push(as[Math.min(1,as.length-1)])}
  for(const a of bpa)ev(`dbgBpToggle(${a})`);
  for(let round=0;round<14;round++){
   if(round<10){ev('dbgCont()');for(let i=0;i<300&&!ev('DBG.paused');i++)ev('fwTick()');if(!ev('DBG.paused'))ev('dbgBreak()')}
   else{ev('DBG.bps.forEach(b=>b.on=false);dbgBpIndex();dbgCont()');for(let i=0;i<7+round*3;i++)ev('fwTick()');if(!ev('DBG.paused'))ev('dbgBreak()')}
   const pcv=J('M.r[15]>>>0');ev(`(()=>{const b=DBG.bps.find(b=>b.a===${pcv});if(b)b.on=false;dbgBpIndex()})()`);
   const s=J('{r:Array.from(M.r).map(x=>x>>>0),msp:M.msp>>>0,psp:M.psp>>>0,xpsr:M.xpsr()>>>0,ipsr:M.ipsr,ctl:M.control}');
   const regs=s.r.slice();regs.msp=s.ipsr||!(s.ctl&2)?regs[13]:s.msp;regs.psp=(!s.ipsr&&(s.ctl&2))?regs[13]:s.psp;
   const segs=J('[{a:M.cfg.ramBase,d:Array.from(M.ram)}].concat(M.banks.map(b=>({a:b.base,d:Array.from(b.data)}))).concat([{a:M.cfg.flashBase,d:Array.from(M.flash)}])').filter(x=>x.d.length);
   const rd8=a=>{for(const g of segs){const o=(a-g.a)>>>0;if(o<g.d.length)return g.d[o]}return null};const rd32=a=>{const b=[0,1,2,3].map(i=>rd8(a+i));return b.some(x=>x==null)?0:(b[0]|b[1]<<8|b[2]<<16|b[3]<<24)>>>0};
   const ctx={rd8,rd32,regs,hex:false};const S=D.stack(regs,rd32,20);stops++;core(cf,regs,s.xpsr,segs);
   const cmds=['set pagination off','set print frame-arguments none','set backtrace past-main on','echo @@BT\\n','bt 20'];
   S.forEach((F,i)=>{cmds.push('echo @@F'+i+'\\n','frame '+i);if(F.fn&&!F.marker&&!F.tail)for(const v of D.frameVars(F.look,F.k))cmds.push('echo @@V '+v.name+'\\n','output '+v.name,'echo \\n','output &'+v.name,'echo \\n')});
   const out=gdb(cmds,P.f,cf);const name=(P.id||'demo-'+P.board)+'-'+P.opt;
   const bt=[...out.split('@@F')[0].split('@@BT')[1].matchAll(/^#(\d+)\s+(?:0x[0-9a-f]+ in )?(\S+) .*?(?: at (\S+):(\d+))?$/gm)].map(m=>({name:m[2],file:m[3],line:m[4]&&+m[4]}));
   const n=Math.min(bt.length,S.length);for(let i=0;i<n;i++){nF++;const g=bt[i],o=S[i];
    if(o.marker){if(!/^<signal/.test(g.name)){bF++;say.push(name+' frame '+i+' gdb '+g.name+' ours: interrupt entry')}continue}
    const ol=o.file!=null?D.files[o.file].base+':'+o.line:null,gl=g.file?g.file.split('/').pop()+':'+g.line:null;const alias=g.name!==o.name&&D.syms.some(x=>x.name===g.name&&(x.a===(o.fn||{}).lo||D.syms.some(y=>y.name===o.name&&y.a===x.a)));// two names for one address (libgcc)
    const asm=gl&&gl===ol&&/\.S:/.test(gl);// libgcc's assembly: several names for one routine, gdb may pick another
    if((g.name!==o.name&&!alias&&!asm)||(gl&&ol!==gl)){bF++;say.push(name+' frame '+i+' gdb '+g.name+' '+gl+' ours '+o.name+' '+ol)}}
   const parts=out.split(/^@@F(\d+)$/m);for(let p=1;p<parts.length;p+=2){const fi=+parts[p],F=S[fi];if(!F||F.marker||F.tail||fi>=bt.length)continue;
    for(const blk of parts[p+1].split(/^@@V /m).slice(1)){const [nm,val,adr]=blk.split('\n');const v=D.frameVars(F.look,F.k).find(x=>x.name===nm);if(!v)continue;const node=D.varNode(v,F,ctx);
     const am=(adr||'').match(/(0x[0-9a-f]+)/);const ga=am&&!/register|optimized|Can't|can't|No symbol/.test(adr)?parseInt(am[1],16):null;
     if(ga!=null||node.addr!=null){nA++;if(ga!==node.addr&&!(ga==null&&/optimized|not known|not available|entry/.test(node.value))){bA++;say.push(name+' '+F.name+' &'+nm+' gdb '+adr+' ours '+node.addr)}}
     const top=fi===0||(F.k>0&&S[0].phys===F.phys);const t=D.strip(node.t);if(!top||!t||!(t.k=='base'||t.k=='ptr'||t.k=='enum'))continue;nV++;
     const g=gnum(val),ov=/^</.test(node.value)?'OUT':typeof node.v=='bigint'?Number(node.v):node.v;
     if(!(g===ov||(typeof g=='number'&&typeof ov=='number'&&Math.abs(g-ov)<=Math.abs(g)*1e-6)||(t.k=='enum'&&String(g)===node.value))){bV++;say.push(name+' '+F.name+' '+nm+' gdb '+JSON.stringify(val)+' ours '+node.value)}}}}}
 ck(`call stacks at ${stops} stops in ${progs.length} programs: ${nF-bF}/${nF} frames (function and line) the same as gdb`,bF===0,say.filter(x=>/frame/.test(x)).slice(0,6));
 ck(`variables' values in the current frame: ${nV-bV}/${nV} the same as gdb`,bV<=nV*0.005,say.filter(x=>/ gdb "/.test(x)).slice(0,6));
 ck(`variables' addresses in every frame: ${nA-bA}/${nA} the same as gdb`,bA===0,say.filter(x=>/ &/.test(x)).slice(0,6));
 fs.rmSync(TMP,{recursive:true,force:true});console.log(fails?fails+' FAILED':'all passed');process.exit(fails?1:0)})().catch(e=>{console.error(e);process.exit(1)});
