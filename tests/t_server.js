// Starts the real compile server and checks both targets end to end: HTTP compile -> firmware -> simulator.
const fs=require('fs'),cp=require('child_process'),path=require('path'),http=require('http');
const root=path.join(__dirname,'..'),PORT=3300+Math.floor(Math.random()*500);
const src=fs.readFileSync(path.join(root,'public/simulator/index.html'),'utf8').match(/<script>\n([\s\S]*?)<\/script>/)[1];
const {CM3,LPC1768,STM32F411}=new Function(src+';return {CM3,LPC1768,STM32F411}')();const {valid}=require('../toolchain/lpc-checksum.js');
let P=0,F=0;const ok=(n,c,d)=>{if(c){P++;console.log('PASS '+n)}else{F++;console.log('FAIL '+n+(d!==undefined?' -> '+d:''))}};
const post=(body)=>new Promise((res,rej)=>{const b=JSON.stringify(body),r=http.request({port:PORT,path:'/api/compile',method:'POST',headers:{'Content-Type':'application/json','Content-Length':Buffer.byteLength(b)}},x=>{let d='';x.on('data',c=>d+=c);x.on('end',()=>res(JSON.parse(d)))});r.on('error',rej);r.end(b)});
const LPC='#include "lpc17xx.h"\nint main(void){LPC_GPIO1->FIODIR=1u<<18;for(;;){LPC_GPIO1->FIOSET=1u<<18;for(volatile int i=0;i<2000;i++);LPC_GPIO1->FIOCLR=1u<<18;for(volatile int i=0;i<2000;i++);}}\n';
const F1='#include "stm32f1.h"\nint main(void){RCC->APB2ENR|=RCC_APB2ENR_IOPCEN;GPIOC->CRH=(GPIOC->CRH&~0xF00000)|0x200000;for(;;){GPIOC->ODR^=1<<13;for(volatile int i=0;i<2000;i++);}}\n';
(async()=>{
 const srv=cp.spawn('node',['server.js'],{cwd:root,env:{...process.env,PORT:String(PORT),PF_OPEN_COMPILE:'1'},stdio:'ignore'});
 try{for(let i=0;i<50;i++){try{await new Promise((r,j)=>http.get({port:PORT,path:'/api/health'},x=>{x.resume();x.on('end',r)}).on('error',j));break}catch(e){await new Promise(r=>setTimeout(r,100))}}
  let r=await post({code:LPC,opt:'Os',target:'lpc1768'});
  ok('server: LPC1768 program compiles',r.ok,r.log);
  {const DWF=require('../src/ui/dwarf.js');const D=r.dbg&&DWF.parse(Buffer.from(r.dbg,'base64'));const m=D&&D.funcs.find(f=>f.name==='main');
   ok('server: the build carries its debug information for the debugger (main and its C lines in main.c; '+(r.dbg?Math.round(r.dbg.length*3/4/1024):0)+' KB)',!!(m&&D.files[m.file].base==='main.c'&&D.lineAt(m.lo)&&D.symbol('main')),r.dbg?'parsed':'no dbg');}
  {const C=v=>'#include "lpc17xx.h"\nvolatile unsigned x;\nint main(void){'+v+'for(;;){}}\n';
   const a=await post({code:C('x=__get_PRIMASK();__set_BASEPRI(4<<3);x+=__get_CONTROL();x+=__LDREXW(&x);x+=__STREXW(1,&x);__enable_fault_irq();__asm volatile("svc #3");if(x==99)NVIC_SystemReset();'),opt:'Os',target:'lpc1768'});
   ok('server: the CMSIS core helpers of lpc17xx.h compile (MRS / MSR, LDREX / STREX, CPSIE f, SVC n, NVIC_SystemReset)',a.ok,a.log);
   const b=await post({code:C('unsigned v;__asm volatile("mov %0, #1" : "=r"(v));x=v;'),opt:'Os',target:'lpc1768'});
   ok('server: other inline assembly is still refused, also with operands',!b.ok&&/not on the allow list/.test(b.log||b.error||''),JSON.stringify(b).slice(0,200));
   const d=await post({code:C('__asm volatile(".incbin \\"x\\"" : : : "memory");'),opt:'Os',target:'lpc1768'});
   ok('server: assembler directives in inline assembly are refused',!d.ok,JSON.stringify(d).slice(0,200));}
  if(r.ok){const bin=Buffer.from(r.bin,'base64');ok('server: LPC1768 image has a valid boot checksum',valid(bin));ok('server: LPC1768 image vectors start at 0 with SP in local SRAM',bin.readUInt32LE(0)===0x10007FE0&&bin.readUInt32LE(4)>0&&bin.readUInt32LE(4)<0x1000);
   const ev=[];let M;const m=new LPC1768({gpio:(p,i,q)=>{if(p==1&&i==18&&q.mode==3)ev.push(q.odr)},readPin:()=>0});M=m;m.load(bin);m.reset();while(m.cy<200000&&!m.halted)m.step();
   ok('server: compiled LPC1768 firmware blinks P1.18 in the simulator',!m.halted&&ev.length>=6&&ev.slice(0,6).join()==='0,1,0,1,0,1',ev.slice(0,8)+' halted='+m.halted)}
  r=await post({code:F1,opt:'Os'});ok('server: default target is still STM32F103',r.ok&&Buffer.from(r.bin,'base64').readUInt32LE(0)===0x20005000,r.log);
  // STM32F411RE (NUCLEO-F411RE): Cortex-M4F with the FPU on (hard-float), 512 KB flash, 128 KB RAM
  {const F4=v=>'#include "stm32f4xx.h"\nvolatile float f=1.5f;volatile unsigned x;\nint main(void){RCC->AHB1ENR|=RCC_AHB1ENR_GPIOAEN;gpio_mode(GPIOA,5,GPIO_OUT);'+v+'for(;;){GPIOA->ODR^=1u<<5;f=f*1.25f;for(volatile int i=0;i<2000;i++);}}\n';
   const a=await post({code:F4(''),opt:'Os',target:'stm32f411'});
   ok('server: STM32F411 program compiles',a.ok,a.log);
   if(a.ok){const bin=Buffer.from(a.bin,'base64');ok('server: STM32F411 image: SP at the top of its 128 KB RAM, reset vector in flash',bin.readUInt32LE(0)===0x20020000&&bin.readUInt32LE(4)>0x08000000&&bin.readUInt32LE(4)<0x08080000,bin.readUInt32LE(0).toString(16));
    const ev=[];const m=STM32F411({gpio:(p,i,q)=>{if(p==0&&i==5)ev.push(q.odr)},readPin:()=>0,pinStamp:()=>0});m.load(bin,0x08000000);m.reset();while(m.cy<400000&&!m.halted)m.step();
    let fp=0;for(let o=0;o+4<=bin.length;o+=2){const h=bin.readUInt16LE(o),h2=bin.readUInt16LE(o+2);if((h&0xFFB0)===0xEE20&&(h2&0x0F50)===0x0A00)fp++}   // VMUL.F32 in the code
    ok('server: compiled STM32F411 firmware blinks PA5 and runs float code on the FPU (hard-float, no NOCP fault)',!m.halted&&ev.length>=6&&ev.slice(-6).every((v,i,a)=>!i||v!==a[i-1])&&fp,ev.slice(0,8)+' halted='+m.halted)}
   const b=await post({code:F4('float s;__asm volatile("vmrs %0, fpscr" : "=r"(x));x+=__get_CONTROL();'),opt:'Os',target:'stm32f411'});
   ok('server: the Cortex-M4 FPU / DSP helpers of stm32f4.h compile (VMRS FPSCR)',b.ok,b.log);
   const c=await post({code:'#include "stm32f1.h"\nvolatile unsigned x;\nint main(void){__asm volatile("vmrs %0, fpscr" : "=r"(x));for(;;){}}\n',opt:'Os',target:'stm32f103'});
   ok('server: the same FPU instruction is refused for the Blue Pill (Cortex-M3 has no FPU)',!c.ok,JSON.stringify(c).slice(0,160));}
  r=await post({code:'#include <stdio.h>\nint main(void){return 0;}\n',opt:'Os',target:'lpc1768'});ok('server: a header outside the toolchain is rejected for LPC1768 too',!r.ok,r.log)
  // website pages: folders with index.html; a path without the slash is redirected, the query kept
  const get=(u)=>new Promise((res,rej)=>http.get({port:PORT,path:u},x=>{let d='';x.on('data',c=>d+=c);x.on('end',()=>res({s:x.statusCode,loc:x.headers.location,t:x.headers['content-type'],d}))}).on('error',rej));
  let g=await get('/');ok('server: / is the website home page',g.s===200&&/html/.test(g.t)&&g.d.includes('Learn microcontrollers'),g.s);
  g=await get('/simulator/');ok('server: /simulator/ is the simulator app',g.s===200&&g.d.includes('id="codePane"'),g.s);
  g=await get('/courses/lpc1768?x=1');ok('server: /courses/lpc1768?x=1 redirects to /courses/lpc1768/?x=1',g.s===301&&g.loc==='/courses/lpc1768/?x=1',g.s+' '+g.loc);
  g=await get('/nope');ok('server: an unknown path is 404, not a redirect',g.s===404,g.s);
  g=await get('/../server.js');ok('server: paths outside public/ are refused',g.s===403||g.s===404,g.s);
 }finally{srv.kill()}
 console.log(F?'FAIL server: '+F+' failed':'PASS all '+P+' server checks');process.exit(F?1:0)})().catch(e=>{console.log('FAIL server test crashed: '+e.message);process.exit(1)});
