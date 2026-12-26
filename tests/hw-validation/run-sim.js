// Builds hw_validate.c with the PinForge toolchain, runs it on the simulated LPC1768 and writes the text it prints on UART0 to expected_sim.txt.
// usage: node tests/hw-validation/run-sim.js [hw_validate2.c] [-DTRY_UNPOWERED]   (part 2 writes hw_validate2.bin and expected_sim2.txt)
const fs=require('fs'),cp=require('child_process'),path=require('path');
const root=path.join(__dirname,'../..'),tc=path.join(root,'toolchain'),args=process.argv.slice(2),src=args.find(a=>/\.c$/.test(a))||'hw_validate.c',extra=args.filter(a=>!/\.c$/.test(a));
const base=src.replace(/\.c$/,''),part=(base.match(/(\d+)$/)||['',''])[1];
const elf='/tmp/'+base+'.elf',bin='/tmp/'+base+'.bin';
cp.execFileSync('arm-none-eabi-gcc',['-mcpu=cortex-m3','-mthumb','-Os','-Wall','-Wextra','-nostdlib','-ffreestanding','-ffunction-sections','-fdata-sections','-I',tc,'-T',path.join(tc,'lpc17xx.ld'),'-Wl,--gc-sections',...extra,path.join(tc,'lpc17xx_startup.c'),path.join(__dirname,src),'-o',elf,'-lgcc'],{stdio:'inherit'});
cp.execFileSync('arm-none-eabi-objcopy',['-O','binary',elf,bin]);cp.execFileSync('node',[path.join(tc,'lpc-checksum.js'),bin],{stdio:'ignore'});
fs.copyFileSync(bin,path.join(__dirname,base+'.bin'));cp.execFileSync('arm-none-eabi-objcopy',['-I','binary','-O','ihex',bin,path.join(__dirname,base+'.hex')]);
const {LPC1768}=new Function(fs.readFileSync(path.join(root,'public/simulator/index.html'),'utf8').match(/<script>\n([\s\S]*?)<\/script>/)[1]+';return {LPC1768}')();
let text='';const diag=[];const M=new LPC1768({serial:(k,c)=>{if(k==0)text+=String.fromCharCode(c)},uartTx:()=>{},gpio:()=>{},readPin:(p,i,cnf,odr)=>cnf==2?odr:0,diag:m=>diag.push(m),analogR:()=>Infinity});   // no wiring: every ADC input is an open pin
M.load(fs.readFileSync(bin));M.reset();
while(M.cy<1.5e9&&!M.halted&&!/END\r\n$/.test(text))M.step();
if(M.halted){console.error('halted: '+M.halted);process.exit(1)}
if(!/END\r\n$/.test(text)){console.error('firmware did not finish; output so far:\n'+text);process.exit(1)}
fs.writeFileSync(path.join(__dirname,'expected_sim'+part+'.txt'),text.replace(/\r/g,''));
process.stdout.write(text.replace(/\r/g,''));if(diag.length)console.log('\n[simulator warnings]\n'+diag.join('\n'));
