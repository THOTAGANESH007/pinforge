// The NUCLEO-F411RE board in the page, used the way a person would: switch board, run the start-here example, watch LD2 blink, press the
// blue USER button B1 (PC13) and the black RESET button B2 with the pointer, wire an LED to a header pin, open a blank project from the website.
const {load}=require('./harness');
let fails=0,P=0;const ck=(n,c,x)=>{console.log((c?'PASS ':'FAIL ')+n+(c?'':'   got '+x));if(c)P++;else fails++};
const J=(T,s)=>JSON.parse(T.ev('JSON.stringify('+s+')'));
const upto=(T,t)=>{for(let i=0;i<40000&&T.ev('simT')<t&&!T.ev('M.halted');i++)T.ev('fwTick()')};
const con=T=>T.ev('$("con").textContent');
const ld2=T=>{T.ev('draw()');return /#3dff6a/.test(T.ev('boardSvg()'))};
const ptr=(T,type,sel)=>T.ev(`(()=>{const el=${sel?`document.querySelector('${sel}')`:'document.body'};el.dispatchEvent(new MouseEvent('${type}',{bubbles:true,clientX:1,clientY:1}))})()`);
(async()=>{
 const T=await load();
 // ---- the board
 ck('the board selector offers the NUCLEO-F411RE',T.ev('[...$("brd").options].map(o=>o.value).join()')=='bluepill,lpc1768,nucleo',T.ev('[...$("brd").options].map(o=>o.value).join()'));
 T.ev('$("brd").value="nucleo";$("brd").onchange()');
 ck('switching board: NUCLEO-F411RE with its status line, serial name (USART2 through the ST-LINK) and 115200 baud',T.ev('BRD.id')=='nucleo'&&/STM32F411RE · 16 MHz HSI/.test(T.ev('$("stChip").textContent'))&&/USART2 \(ST-LINK\)/.test(T.ev('$("si").placeholder'))&&T.ev('boardBaud()')==115200);
 ck('the board drawing is on the canvas at real size (70 x 82.5 mm), viewBox 0 0 760 720',/NUCLEO-F411RE/.test(T.ev('$("cvb").innerHTML'))&&/STM32F411RET6/.test(T.ev('$("cvb").innerHTML'))&&T.ev('cv.getAttribute("viewBox")')=='0 0 760 720');
 ck('108 header pins (Morpho CN7 / CN10 and Arduino CN5 / CN6 / CN8 / CN9) with unique ids',T.ev('BN.length')==108&&T.ev('new Set(BN.map(b=>b.id)).size')==108);
 ck('a pin found on two headers (PA5 = D13 on CN5 and on CN10) has two ids for one signal',T.ev('BN.filter(b=>b.l=="PA5").map(b=>b.id).join()')=='PA5.1,PA5.2'&&/D13/.test(T.ev('BN.find(b=>b.l=="PA5").tip'))&&/LD2/.test(T.ev('BN.find(b=>b.l=="PA5").tip')));
 ck('PA2 / PA3 (ST-LINK serial), PC14 / PC15 (32 kHz crystal) and PH0 / PH1 are not on the headers (solder bridges open, as shipped)',!T.ev('BN.some(b=>/^(PA2|PA3|PC14|PC15|PH0|PH1)$/.test(b.l))')&&T.ev('BN.filter(b=>b.l=="NC").length')>=10);
 ck('pins are on the 20 px grid',T.ev('BN.every(b=>b.x%20==0&&b.y%20==0)'));
 ck('the code is built for the STM32F411 (Cortex-M4F): 512 KB flash at 0x08000000',T.ev('BRD.target')=='stm32f411'&&T.ev('image().length')==524288&&T.ev('BRD.flashBase')==0x08000000);
 ck('switching loads the board\'s start-here example (nothing to wire: LD2, B1 and the serial port are on the board)',T.ev('FW.name')=='nuc_start.bin'&&T.ev('parts.length')==0&&/#include "stm32f4xx.h"/.test(T.ev('FW.src')));
 ck('the chip temperature slider is shown (ADC channel 18)',T.ev('sel=null;draw();!!document.querySelector("#insp input[data-ct]")')&&/channel 18/.test(T.ev('$("insp").innerHTML')));
 // ---- run it
 T.ev('doRun()');T.ev('clearInterval(fwTimer)');upto(T,0.3);
 ck('nuc_start runs on the STM32F411 model and prints its banner on the Serial Monitor (USART2)',/Hello from the NUCLEO-F411RE!/.test(con(T))&&!T.ev('M.halted'),con(T));
 ck('  PA5 (LD2) is an output driven by the program',T.ev('S.PA5.m')=='OUTPUT');
 const a=(upto(T,0.7),ld2(T)),b=(upto(T,1.2),ld2(T)),c=(upto(T,1.7),ld2(T)),d=(upto(T,2.2),ld2(T));
 ck('  LD2 blinks at 1 Hz in simulated time (500 ms on / 500 ms off)',a!==b&&b!==c&&c!==d,[a,b,c,d]);
 ck('  LD3 (power, red) is lit and LD1 (ST-LINK COM) shows green while running',/#ff3b30/.test(T.ev('boardSvg()'))&&/#3dd65a/.test(T.ev('boardSvg()')));
 ck('  "uptime 2 s" after two seconds',/uptime 2 s/.test(con(T)),con(T).slice(-80));
 ck('  the chip reads B1 (PC13) as 1 while it is up (the board\'s pull-up)',((T.ev('M.peek(0x40020810)')>>>13)&1)==1);
 // B1 with the pointer, as a person clicks it
 ptr(T,'pointerdown','[data-nb="B1"]');upto(T,2.4);
 ck('pressing B1 with the pointer: the chip reads PC13 = 0 and B1 is drawn pressed',((T.ev('M.peek(0x40020810)')>>>13)&1)==0&&/#1d5fcf/.test(T.ev('boardSvg()')));
 ptr(T,'pointerup');upto(T,2.6);
 ck('  after a 20 ms debounce the program counts it on the serial console',/B1 pressed, count = 1/.test(con(T)),con(T).slice(-100));
 ck('  released: PC13 reads 1 again',((T.ev('M.peek(0x40020810)')>>>13)&1)==1);
 ptr(T,'pointerdown','[data-nb="B1"]');upto(T,2.8);ptr(T,'pointerup');upto(T,3.0);
 ck('  a second press counts again',/count = 2/.test(con(T)),con(T).slice(-100));
 ck('  the logic analyzer records LD2 (PA5)',J(T,'(LA.PA5||[]).length')>=3,J(T,'(LA.PA5||[]).length'));
 // an LED on a header pin follows the same signal
 T.ev('stopSim()');
 T.ev('parts.push({id:"led1",type:"led",x:640,y:420,attrs:{color:"red"}});wires.push(["led1:A","nucleo:PA5.2","green"],["led1:C","nucleo:GND.6","black"]);ver++;draw()');
 T.ev('doRun()');T.ev('clearInterval(fwTimer)');
 const lo=[];for(const t of [0.7,1.2,1.7]){upto(T,t);lo.push([J(T,'[ledB(netf(),part("led1"))]')[0]>0,ld2(T)])}
 ck('an LED wired to D13 (PA5 on CN5) and GND lights together with LD2',lo.every(([x,y])=>x===y)&&lo[0][0]!==lo[1][0],JSON.stringify(lo));
 T.ev('wires[0][1]="nucleo:PA5.1";ver++');upto(T,2.2);const m1=J(T,'[ledB(netf(),part("led1"))]')[0]>0;
 ck('  the same LED on the Morpho pin PA5 (CN10) follows it too',m1===ld2(T),m1);
 // B2 RESET
 const n0=(con(T).match(/Hello from the NUCLEO/g)||[]).length;
 ptr(T,'pointerdown','[data-nb="B2"]');upto(T,2.3);ptr(T,'pointerup');upto(T,2.5);
 ck('B2 RESET restarts the chip: the banner prints again and RCC_CSR shows the pin reset (PINRSTF)',(con(T).match(/Hello from the NUCLEO/g)||[]).length==n0+1&&((T.ev('M.peek(0x40023874)')>>>26)&1)==1,con(T).slice(-160));
 T.ev('setDock("regs")');T.ev('regsDraw()');const regs=T.ev('$("regs").textContent');
 ck('the Registers tab shows the F411 view: GPIOA, RCC, FLASH ACR, USART2 and the FPU registers',/GPIOA/.test(regs)&&/RCC/.test(regs)&&/ACR/.test(regs)&&/USART2/.test(regs)&&/S0/.test(regs),regs.slice(0,200));
 T.ev('stopSim()');
 // a blank project from the website (New project -> NUCLEO-F411RE)
 T.ev('urlStart(new URLSearchParams("board=nucleo&start=blank&name=my%20nucleo"))');
 ck('/simulator/?board=nucleo&start=blank opens an empty NUCLEO project with stm32f4xx.h',T.ev('BRD.id')=='nucleo'&&/#include "stm32f4xx.h"/.test(T.ev('FW.src'))&&/your code here/.test(T.ev('FW.src'))&&T.ev('parts.length')==0&&T.ev('$("pname").textContent')=='my nucleo');
 T.ev('setBoard("bluepill")');
 ck('switching back to the Blue Pill works',T.ev('BRD.id')=='bluepill'&&/STM32F103/.test(T.ev('$("stChip").textContent')));
 ck('no page errors',T.errs.length==0,T.errs.join('\n'));
 console.log(`${P} passed, ${fails} failed`);process.exit(fails?1:0)})();
