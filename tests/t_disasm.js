// The debugger's Thumb-2 disassembler (src/ui/disasm.js) against GNU objdump: every instruction of the given ELF files must read the same.
// node tests/t_disasm.js [elf ...]   (default: every program in tests/fw/out, plus the example programs compiled at -O0, -Os and -O2 if
// PF_DIS_CORPUS names a folder of .elf files; and fw/dis/isa.S, every Cortex-M3 instruction form, and fw/dis/isa_m4.S, every Cortex-M4F
// DSP and floating-point instruction form, with the NUCLEO-F411RE's FPv4-SP)
const fs=require('fs'),path=require('path'),cp=require('child_process'),DIS=require('../src/ui/disasm.js');
let files=process.argv.slice(2);
if(!files.length){files=fs.readdirSync(path.join(__dirname,'fw/out')).filter(f=>f.endsWith('.elf')).map(f=>path.join(__dirname,'fw/out',f));
 // plus fw/dis/isa.S: one of every Cortex-M3 instruction form, assembled here
 const isa=path.join(require('os').tmpdir(),'pf_dis_isa.elf');cp.execSync('arm-none-eabi-gcc -mcpu=cortex-m3 -mthumb -nostdlib -Ttext=0x08000000 -o '+JSON.stringify(isa)+' '+JSON.stringify(path.join(__dirname,'fw/dis/isa.S')));if(!files.includes(isa))files.push(isa);
 const isa4=path.join(require('os').tmpdir(),'pf_dis_isa_m4.elf');cp.execSync('arm-none-eabi-gcc -mcpu=cortex-m4 -mthumb -mfpu=fpv4-sp-d16 -mfloat-abi=hard -nostdlib -Ttext=0x08000000 -o '+JSON.stringify(isa4)+' '+JSON.stringify(path.join(__dirname,'fw/dis/isa_m4.S')));if(!files.includes(isa4))files.push(isa4);
 if(process.env.PF_DIS_CORPUS)files=files.concat(fs.readdirSync(process.env.PF_DIS_CORPUS).filter(f=>f.endsWith('.elf')).map(f=>path.join(process.env.PF_DIS_CORPUS,f)))}
const norm=(mn,ops)=>{ops=(ops||'').replace(/\s*[@;].*$/,'').replace(/\s*<[^>]*>/g,'').replace(/\bCPSR_f\b/,'APSR_nzcvq').replace(/\bCPSR\b/,'APSR').trim();   // objdump calls the M-profile APSR 'CPSR'
 if(/^(b|bl|cbn?z)/.test(mn)&&!/^(bx|blx|bic|bfi|bfc|bkpt)/.test(mn)){ops=ops.replace(/(0x)?([0-9a-f]+)$/,(m,x,hx)=>'@'+parseInt(hx,16).toString(16))}
 return(mn+' '+ops).trim()};
let n=0,bad=0;const seen={};
for(const f of files){const out=cp.execSync('arm-none-eabi-objdump -d '+JSON.stringify(f),{maxBuffer:1<<28}).toString().split('\n');
 const rows=[];for(const ln of out){const m=ln.match(/^ *([0-9a-f]+):\t([0-9a-f]{4}(?: [0-9a-f]{4})?|[0-9a-f]{8}) *\t(\S+)\s*(.*)$/);if(m)rows.push({a:parseInt(m[1],16),hx:m[2],mn:m[3],ops:m[4]})}
 const mem=new Map();for(const r of rows){if(r.mn[0]=='.')continue;const w=r.hx.split(' ');w.forEach((x,i)=>mem.set(r.a+i*2,parseInt(x,16)))}
 const rd=a=>mem.has(a)?mem.get(a):0xFFFF;let it=0,prev=-1;
 for(const r of rows){if(r.mn[0]=='.'){it=0;prev=-1;continue}if(prev>=0&&r.a!=prev)it=0;
  const d=DIS.one(rd,r.a,it);it=d.it;prev=r.a+d.size;n++;
  const want=norm(r.mn,r.ops),got=norm(d.mn,d.ops);
  if(want!==got){bad++;const k=r.mn;seen[k]=(seen[k]||0)+1;if(seen[k]<=3)console.log('DIFF '+path.basename(f)+' '+r.a.toString(16)+' '+r.hx+'\n   objdump: '+want+'\n   ours:    '+got)}}}
console.log((bad?'FAIL ':'PASS ')+'disassembler: '+(n-bad)+' of '+n+' instructions match objdump in '+files.length+' files');
console.log(bad?bad+' FAILED':'all passed');process.exit(bad?1:0);
