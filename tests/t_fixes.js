// Fixes from the vendor-code review (25 Dec 2026): checks on the chip models extracted from public/simulator/index.html.
//  - a timer whose auto-reload register is 0 does not count (RM0008 15.4.12, RM0383 13.4.12): STM32F103 and STM32F411
//  - the STM32F411 reports its device ID to software (RM0383 23.6.1; the read-0 errata ES096 is the F1's only)
const fs=require('fs'),path=require('path');
const HTML=process.env.PF_HTML||path.join(__dirname,'../public/simulator/index.html');
const {CM3,STM32F411}=new Function(fs.readFileSync(HTML,'utf8').match(/<script>\n([\s\S]*?)<\/script>/)[1]+';return {CM3,STM32F411}')();
let P=0,F=0;const ok=(name,cond,detail)=>{if(cond){P++;console.log('PASS '+name)}else{F++;console.log('FAIL '+name+(detail!==undefined?'  -> '+detail:''))}};
const hex=v=>'0x'+(v>>>0).toString(16).toUpperCase();
const host={gpio(){},pwm(){},pwmEdge(){},uartTx(){},serial(){},diag(){},analog:()=>0,readPin:(p,i,cnf,odr)=>cnf==2?odr:1,pinStamp:()=>0};
// firmware: the stack pointer, a reset vector, and "b ." (the CPU idles while the test drives the registers)
const fw=base=>{const b=Buffer.alloc(0x200);b.writeUInt32LE(0x20001000,0);b.writeUInt32LE((base+0x100)|1,4);b.writeUInt16LE(0xE7FE,0x100);return b};
function timer(M,rccEn,steps,arr){const T2=0x40000000;M.wr(rccEn,4,M.rd(rccEn,4)|1);M.wr(T2+0x28,4,0);M.wr(T2+0x2C,4,arr);M.wr(T2+0x10,4,0);M.wr(T2,4,1);
 const c0=M.rd(T2+0x24,4);for(let i=0;i<steps;i++)M.step();return{cnt:M.rd(T2+0x24,4)>>>0,c0,uif:M.rd(T2+0x10,4)&1}}
{const M=new CM3(host);M.load(fw(0x08000000),0x08000000);M.reset();
 const a=timer(M,0x4002101C,500,0);ok('STM32F103 TIM2 with ARR = 0: the counter stays blocked, no update (UIF = 0)',a.cnt==a.c0&&a.uif==0,JSON.stringify(a));
 const b=timer(M,0x4002101C,500,99);ok('  the same timer with ARR = 99 counts and wraps (UIF = 1)',b.uif==1,JSON.stringify(b));
 ok('STM32F103 DBGMCU_IDCODE still reads 0 without a debugger (errata ES096)',M.rd(0xE0042000,4)==0,hex(M.rd(0xE0042000,4)))}
{const M=STM32F411(host);M.load(fw(0x08000000),0x08000000);M.reset();
 const a=timer(M,0x40023840,500,0);ok('STM32F411 TIM2 with ARR = 0: blocked, no update',a.cnt==a.c0&&a.uif==0,JSON.stringify(a));
 const b=timer(M,0x40023840,500,99);ok('  ARR = 99: counts and wraps',b.uif==1,JSON.stringify(b));
 ok('STM32F411 DBGMCU_IDCODE = 0x10006431 (REV_ID 0x1000 revision A, DEV_ID 0x431)',(M.rd(0xE0042000,4)>>>0)==0x10006431,hex(M.rd(0xE0042000,4)))}
console.log(`\n${P} passed, ${F} failed`);process.exit(F?1:0);
