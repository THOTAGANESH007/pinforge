// Power-on RAM (12 Dec 2026): real SRAM does not start at zero, so the model fills it with a seeded pattern at power-on. A correct program never
// notices (the C startup code sets .data and clears .bss), but one that reads a variable it never wrote gets garbage instead of a lucky 0.
const fs=require('fs'),cp=require('child_process'),path=require('path');
const HTML=process.env.PF_HTML||path.join(__dirname,'../public/simulator/index.html');
const {LPC1768,STM32F103}=new Function(fs.readFileSync(HTML,'utf8').match(/<script>\n([\s\S]*?)<\/script>/)[1]+';return {LPC1768,STM32F103:CM3}')();   // the Blue Pill model is called CM3 in the page
const out=n=>path.join(__dirname,'fw/out/'+n);
const sym=(n,name)=>{const m=cp.execSync('arm-none-eabi-nm '+out(n)+'.elf').toString().match(new RegExp('^([0-9a-f]+) \\w '+name+'$','m'));return m?parseInt(m[1],16):null};
let P=0,F=0;const ok=(name,cond,detail)=>{if(cond){P++;console.log('PASS '+name)}else{F++;console.log('FAIL '+name+(detail!==undefined?'  -> '+detail:''))}};
const host={gpio(){},readPin:()=>1,diag(){},serial(){},uartTx(){},analog:()=>0};
const zeros=a=>a.every(v=>v===0);
const boot=n=>{const M=new LPC1768(host);M.load(fs.readFileSync(out(n)+'.bin'));M.reset();return M};
{const M=boot('t_idle'),a=Buffer.from(M.ram),b0=Buffer.from(M.banks[0].data),b1=Buffer.from(M.banks[1].data);
 const ones=[...a].reduce((s,v)=>{for(;v;v&=v-1)s++;return s},0)/(a.length*8);
 ok('LPC1768 power-on: main RAM is not all zeros, about half its bits are 1',!zeros([...a])&&ones>0.45&&ones<0.55,ones.toFixed(3));
 ok('  both AHB SRAM banks are not zeros either, and differ from main RAM and from each other',!zeros([...b0])&&!zeros([...b1])&&!b0.equals(b1)&&!b0.equals(a.subarray(0,b0.length)));
 const M2=boot('t_idle');ok('  the pattern is the same on every power-on (seeded): a run can be repeated exactly',Buffer.from(M2.ram).equals(a)&&Buffer.from(M2.banks[0].data).equals(b0));
 M.ram[100]=0xAB;M.chipReset(4,'wdt');M.step();ok('  an internal reset (watchdog) keeps RAM',M.ram[100]===0xAB&&M.resetKind==='wdt');
 M.reset();ok('  a new power-on brings the pattern back',Buffer.from(M.ram).equals(a));
 const Z=new LPC1768(host);Z.ramZero=true;Z.load(fs.readFileSync(out('t_idle')+'.bin'));Z.reset();ok('  ramZero (for reference tests only) starts with zeros',zeros([...Z.ram])&&zeros([...Z.banks[0].data]));}
{const M=boot('t_uninit'),ra=sym('t_uninit','res')-0x10000000,res=i=>(M.ram[ra+4*i]|M.ram[ra+4*i+1]<<8|M.ram[ra+4*i+2]<<16|M.ram[ra+4*i+3]<<24)>>>0;
 for(let i=0;i<2e6&&!M.halted;i++){M.step();if(M.r[15]>>>0===(sym('t_uninit','main')&~1))break}   // let the C startup run first
 for(let i=0;i<2e6&&!M.halted&&res(0)!==1;i++)M.step();
 ok('C program: a global without a value reads 0 (startup clears .bss)',res(0)===1&&res(1)===0,res(1));
 ok('  a global with a value has it (startup copies .data)',res(2)===1234,res(2));
 ok('  a local array read before it is written holds garbage, not 0 (the bug shows, as on a board)',res(3)!==0,res(3));
 ok('  the same array filled first sums to 0 (the fix works)',res(4)===0,res(4));}
if(STM32F103){const M=new STM32F103(host);M.load(fs.readFileSync(out('t_uidle')+'.bin'));M.reset();
 ok('Blue Pill power-on: its 20 KB RAM is not all zeros either',M.ram.length===0x5000&&!zeros([...M.ram]))}
else ok('Blue Pill model found in the page',false);
console.log(F?'FAILED '+F:'PASS all '+P+' power-on RAM checks');process.exit(F?1:0);
