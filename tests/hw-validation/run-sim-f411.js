// Builds nucleo_validate.c with the PinForge toolchain, runs it on the simulated STM32F411RE (NUCLEO-F411RE) and writes what it prints on
// USART2 to expected_sim_f411.txt. usage: node tests/hw-validation/run-sim-f411.js [nucleo_validate2.c]   (part 2 writes expected_sim_f411_2.txt)
const fs=require('fs'),cp=require('child_process'),path=require('path');
const src=process.argv.slice(2).find(a=>/\.c$/.test(a))||'nucleo_validate.c',base=src.replace(/\.c$/,''),part=(base.match(/(\d+)$/)||['',''])[1];
const root=path.join(__dirname,'../..'),tc=path.join(root,'toolchain'),elf='/tmp/'+base+'.elf',bin='/tmp/'+base+'.bin';
cp.execFileSync('arm-none-eabi-gcc',['-mcpu=cortex-m4','-mthumb','-mfpu=fpv4-sp-d16','-mfloat-abi=hard','-Os','-Wall','-Wextra','-nostdlib','-ffreestanding','-ffunction-sections','-fdata-sections',
 '-I',tc,'-T',path.join(tc,'f411.ld'),'-Wl,--gc-sections',path.join(tc,'startup_f411.c'),path.join(__dirname,src),'-o',elf,'-lgcc'],{stdio:'inherit'});
cp.execFileSync('arm-none-eabi-objcopy',['-O','binary',elf,bin]);
fs.copyFileSync(bin,path.join(__dirname,base+'.bin'));cp.execFileSync('arm-none-eabi-objcopy',['-O','ihex',elf,path.join(__dirname,base+'.hex')]);   // the .hex keeps the flash address 0x08000000
const {STM32F411}=new Function(fs.readFileSync(path.join(root,'public/simulator/index.html'),'utf8').match(/<script>\n([\s\S]*?)<\/script>/)[1]+';return {STM32F411}')();
let text='';const diag=[];
// no wiring: an open pin reads its pull resistor; the ST-LINK gives the 8 MHz HSE bypass clock as on the board
const M=STM32F411({uartTx:(k,c)=>{if(k==0)text+=String.fromCharCode(c)},serial(){},gpio(){},pwm(){},pwmEdge(){},readPin:(p,i,cnf,odr)=>cnf==2?odr:0,diag:m=>diag.push(m),analog:()=>0,analogR:()=>Infinity,dieTemp:()=>25});
M.load(fs.readFileSync(bin),0x08000000);M.reset();
while(M.cy<2e9&&!M.halted&&!/END\r\n$/.test(text))M.step();
if(M.halted){console.error('halted: '+M.halted+'\n'+text);process.exit(1)}
if(!/END\r\n$/.test(text)){console.error('firmware did not finish; output so far:\n'+text);process.exit(1)}
fs.writeFileSync(path.join(__dirname,'expected_sim_f411'+(part?'_'+part:'')+'.txt'),text.replace(/\r/g,''));
process.stdout.write(text.replace(/\r/g,''));if(diag.length)console.log('\n[simulator warnings]\n'+[...new Set(diag)].join('\n'));
