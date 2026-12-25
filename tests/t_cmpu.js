// The Cortex-M3 MPU of the LPC1768 (ARMv7-M B3.5): regions, access permissions, subregions, the background map, privilege, execute-never,
// escalation, the alias registers (25 Dec 2026), checked with real firmware (tests/fw/lpc/t_cmpu.c). The STM32F103 has no MPU: its MPU_TYPE reads 0.
const fs=require('fs'),cp=require('child_process'),path=require('path');
const HTML=process.env.PF_HTML||path.join(__dirname,'../public/simulator/index.html');
const {LPC1768,CM3,STM32F411}=new Function(fs.readFileSync(HTML,'utf8').match(/<script>\n([\s\S]*?)<\/script>/)[1]+';return {LPC1768,CM3,STM32F411}')();
const out=n=>path.join(__dirname,'fw/out/'+n);
const sym=(n,name)=>{const m=cp.execSync('arm-none-eabi-nm '+out(n)+'.elf').toString().match(new RegExp('^([0-9a-f]+) \\w '+name+'$','m'));return m?parseInt(m[1],16):null};
let P=0,F=0;const ok=(name,cond,detail)=>{if(cond){P++;console.log('PASS '+name)}else{F++;console.log('FAIL '+name+(detail!==undefined?'  -> '+detail:''))}};
const hex=v=>'0x'+(v>>>0).toString(16).toUpperCase();
const diag=[];const host={gpio(){},pwm(){},pwmEdge(){},uartTx(){},serial(){},diag:m=>diag.push(m),analog:()=>0,readPin:(p,i,cnf,odr)=>cnf==2?odr:1};
const M=new LPC1768(host);M.load(fs.readFileSync(out('t_cmpu')+'.bin'));M.reset();const ra=sym('t_cmpu','res'),r=i=>M.rd(ra+4*i,4)>>>0;
for(let i=0;i<4e6&&!M.halted&&r(63)!=0xC0DE;i++)M.step();
ok('t_cmpu runs to the end without stopping or locking up',r(63)==0xC0DE&&!M.halted&&!M.locked,hex(r(63))+' '+(M.halted||''));
ok('MPU_TYPE: 8 data regions (0x800); MPU_CTRL 0 after reset; with the MPU off a forbidden region reads normally',r(0)==0x800&&r(1)==0&&r(2)==1&&r(35)==0,[0,1,2,35].map(i=>hex(r(i))).join());
ok('RNR, and RBAR with VALID = 1 selects the region it names; RBAR reads base | RNR',r(3)==7&&r(4)==5&&r(5)==0x20080005&&r(6)==0x40000002&&r(7)==0x13000027,[3,4,5,6,7].map(i=>hex(r(i))).join());
ok('a read from a no-access region: MemManage, CFSR = DACCVIOL | MMARVALID (0x82), MMFAR = the address',r(8)==1&&r(9)==4&&r(10)==0x82&&r(11)==0x20080004,[8,9,10,11].map(i=>hex(r(i))).join());
ok('a write to a read-only region (the flash, AP 6) faults the same way, MMFAR 0x1000',r(12)==1&&r(13)==0x82&&r(14)==0x1000,[12,13,14].map(i=>hex(r(i))).join());
ok('allowed reads (flash, local RAM) do not fault',r(15)==0,r(15));
ok('the highest region wins, but a disabled subregion (SRD) passes the address down to the region below',r(16)==0&&r(17)==0xAB&&r(18)==1&&r(19)==0x2007C800,[16,17,18,19].map(i=>hex(r(i))).join());
ok('no region: a fault without PRIVDEFENA, the default map with it (privileged)',r(20)==1&&r(21)==0x50004000&&r(22)==0,[20,21,22].map(i=>hex(r(i))).join());
ok('unprivileged code: a privileged-only region (AP 1) faults, a full-access one does not; SVC restores privilege',r(23)==1&&r(24)==0x82&&r(25)==1&&r(26)==0,[23,24,25,26].map(i=>hex(r(i))).join());
ok('code in an execute-never region: IACCVIOL (CFSR 0x01), no MMARVALID, the function never ran',r(27)==1&&r(28)==0x01&&r(29)==0,[27,28,29].map(i=>hex(r(i))).join());
ok('MemManage not enabled in SHCSR: it escalates to HardFault, HFSR.FORCED, CFSR still 0x82',r(30)==3&&r(31)==0x40000000&&r(32)==0x82,[30,31,32].map(i=>hex(r(i))).join());
ok('the alias registers RBAR_A1 / RASR_A1 reach the region RNR selects',r(33)==1&&r(34)==0x20080004,[33,34].map(i=>hex(r(i))).join());
ok('the MemManage message names MMFAR',diag.some(m=>/MemManage: a read from 0x20080004 that MPU region 4 does not allow.*MMFAR 0x20080004/.test(m)),diag.filter(m=>/MemManage/.test(m))[0]);
{const f1=new CM3(host),f4=STM32F411(host);ok('STM32F103: no MPU (MPU_TYPE reads 0, MPU_CTRL ignores writes); STM32F411: 8 regions',f1.rd(0xE000ED90,4)==0&&(f1.wr(0xE000ED94,4,1),f1.rd(0xE000ED94,4)==0)&&f4.rd(0xE000ED90,4)==0x800,[f1.rd(0xE000ED90,4),f4.rd(0xE000ED90,4)].map(hex).join())}
console.log(`\n${P} passed, ${F} failed`);process.exit(F?1:0);
