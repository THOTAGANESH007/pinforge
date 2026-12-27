// Builds nucleo_validate3w.c, runs it on the simulated NUCLEO-F411RE in the page (with the six wires of the board run) and writes what it
// prints on the Serial Monitor (USART2) to expected_sim_f411_3w.txt.   usage: node tests/hw-validation/run-sim-f411-3w.js
const fs=require('fs'),cp=require('child_process'),path=require('path');
const {load}=require('../harness');
const root=path.join(__dirname,'../..'),tc=path.join(root,'toolchain'),elf='/tmp/nucleo_validate3w.elf',bin='/tmp/nucleo_validate3w.bin';
cp.execFileSync('arm-none-eabi-gcc',['-mcpu=cortex-m4','-mthumb','-mfpu=fpv4-sp-d16','-mfloat-abi=hard','-Os','-Wall','-Wextra','-nostdlib','-ffreestanding','-ffunction-sections','-fdata-sections',...(process.env.CFLAGS||'').split(' ').filter(Boolean),
 '-I',tc,'-T',path.join(tc,'f411.ld'),'-Wl,--gc-sections',path.join(tc,'startup_f411.c'),path.join(__dirname,'nucleo_validate3w.c'),'-o',elf,'-lgcc'],{stdio:'inherit'});
cp.execFileSync('arm-none-eabi-objcopy',['-O','binary',elf,bin]);
fs.copyFileSync(bin,path.join(__dirname,'nucleo_validate3w.bin'));cp.execFileSync('arm-none-eabi-objcopy',['-O','ihex',elf,path.join(__dirname,'nucleo_validate3w.hex')]);
const N=x=>'nucleo:'+x;
const WIRES=[[N('PA5'),N('PB3'),'yellow'],[N('PA7'),N('PB5'),'green'],[N('PA6'),N('PB4'),'blue'],[N('PB10'),N('PA8'),'orange'],[N('PB9'),N('PB8'),'white'],[N('PA9'),N('PC7'),'red']];
(async()=>{
 const T=await load();T.ev('HTMLCanvasElement.prototype.getContext=function(){return null}');
 T.ev('setBoard("nucleo")');const PU=process.env.PULLUPS?{parts:[{id:'rp1',type:'res',x:560,y:80,attrs:{value:'4700'}},{id:'rp2',type:'res',x:560,y:120,attrs:{value:'4700'}}],
  wires:[['rp1:1',N('PB10'),'green'],['rp1:2',N('3V3.7'),'red'],['rp2:1',N('PB9'),'blue'],['rp2:2',N('3V3.7'),'red']]}:{parts:[],wires:[]};   // (check only: external pull-ups)
 T.ev(`applyCircuit(${JSON.stringify({parts:PU.parts,wires:WIRES.concat(PU.wires)})})`);
 const b=fs.readFileSync(bin);
 T.ev(`(()=>{const im=parseFw(b64("${b.toString('base64')}"));setFw({name:"nucleo_validate3w.bin",bytes:im,src:null,dirty:false,used:${b.length}})})()`);
 T.ev('$("con").textContent=""');T.ev('doRun();clearInterval(fwTimer)');
 const con=()=>T.ev('$("con").textContent');
 const t0=Date.now();let last='';
 for(let i=0;i<400000&&T.ev('simT')<300&&!T.ev('M.halted');i++){T.ev('fwTick()');if(i%50==0){const c=con();if(/END\s*$/.test(c))break;if(process.env.V&&c!==last){process.stderr.write(c.slice(last.length));last=c}}}
 const text=con();
 if(!/END\s*$/.test(text)){console.error('firmware did not finish (sim time '+T.ev('simT').toFixed(2)+' s, halted '+T.ev('M&&M.halted')+', run '+T.ev('run')+'); output so far:\n'+text.slice(-600));console.error('[page log]\n'+T.ev('$("log")?$("log").textContent:""').slice(-3000));process.exit(1)}
 fs.writeFileSync(path.join(__dirname,'expected_sim_f411_3w.txt'),text.replace(/\r/g,''));
 process.stdout.write(text.replace(/\r/g,''));
 console.log('\n[sim time '+T.ev('simT').toFixed(2)+' s, '+((Date.now()-t0)/1000).toFixed(0)+' s real]');
 const lg=T.ev('$("log")?$("log").textContent:""');if(lg)console.log('[page log]\n'+lg.slice(-4000));
 process.exit(0);
})();
