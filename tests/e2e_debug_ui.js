// The debugger shell (src/ui/debugger-ui.js, Keil µVision style): the menu bar and its keys, windows that close and open again from View,
// the three tab groups of the bottom panel (a tab dragged to another group), the layout kept for the next session and Reset View, the
// UART windows (exactly what each USART sends; typed text reaches its receiver), Show Next Statement, Keil's breakpoint keys, the status bar
// (stopwatch t1, line and column, Periodic Window Update), the System Viewer windows of the core (SCB, SysTick, Fault Reports, MPU)
// with their writes, and the FPU registers of the Cortex-M4F. Programs: tests/fw/dbg/uarts.c, fault.c, f4_float.c, built here with -g.
const {load}=require('./harness');const fs=require('fs'),path=require('path'),os=require('os'),cp=require('child_process');
let fails=0,P=0;const ck=(n,c,x)=>{console.log((c?'PASS ':'FAIL ')+n+(c?'':'   got '+String(x).slice(0,400)));if(c)P++;else fails++};
const TC=path.join(__dirname,'../toolchain'),SVD=path.join(__dirname,'../public/simulator/svd'),FW=path.join(__dirname,'fw/dbg');
function build(file,board,opt){const d=fs.mkdtempSync(path.join(os.tmpdir(),'pfui-'));fs.copyFileSync(file,path.join(d,'main.c'));
 const cmd=board=='nucleo'?`arm-none-eabi-gcc -mcpu=cortex-m4 -mfpu=fpv4-sp-d16 -mfloat-abi=hard -mthumb -${opt} -g -nostdlib -ffreestanding -ffunction-sections -fdata-sections -I${TC} -T ${TC}/f411.ld -Wl,--gc-sections ${TC}/startup_f411.c main.c -o main.elf -lgcc`
  :`arm-none-eabi-gcc -mcpu=cortex-m3 -mthumb -${opt} -g -nostdlib -ffreestanding -ffunction-sections -fdata-sections ${board=='lpc1768'?'-DBOARD_LPC':''} -I${TC} -T ${TC}/${board=='lpc1768'?'lpc17xx.ld':'link.ld'} -Wl,--gc-sections ${TC}/${board=='lpc1768'?'lpc17xx_startup.c':'startup.c'} main.c -o main.elf -lgcc`;
 cp.execSync(cmd,{cwd:d});const b=fs.readFileSync(path.join(d,'main.elf'));fs.rmSync(d,{recursive:true,force:true});return b}
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
(async()=>{
 const T=await load();const ev=s=>T.ev(s),J=s=>JSON.parse(T.ev('JSON.stringify('+s+')'));
 T.w.PF_SVD={};for(const c of['stm32f103','lpc1768','stm32f411'])T.w.PF_SVD[c]=JSON.parse(fs.readFileSync(path.join(SVD,c+'.json'),'utf8'));
 ev('localStorage.removeItem("pf-dbg-ui");localStorage.removeItem("pf-dbg-tools");localStorage.removeItem("pf-dbg-main")');
 const until=()=>{for(let i=0;i<800&&!ev('DBG.paused');i++)ev('fwTick()')};
 const ticks=n=>{for(let i=0;i<n;i++)ev('fwTick()')};
 const key=(k,o)=>ev(`dispatchEvent(new KeyboardEvent('keydown',Object.assign({key:${JSON.stringify(k)},bubbles:true,cancelable:true},${JSON.stringify(o||{})})))`);
 const menu=(...path)=>ev(`(()=>{dmOpen(${JSON.stringify(path[0])});for(const t of ${JSON.stringify(path.slice(1))}){const P=[...document.querySelectorAll('.dmd')].pop();const b=P&&[...P.querySelectorAll('.dmi')].find(x=>x.querySelector('.lb').textContent===t);if(!b){dmClose();return 'no item '+t}b.click()}return 'ok'})()`);
 const items=m=>J(`dwMenu(${JSON.stringify(m)}).filter(i=>i.t).map(i=>i.t)`);
 const start=(file,board,opt)=>{ev('if(DBG.on)dbgStop();if(run)stopSim()');ev(`setBoard("${board}")`);T.w.__elf=build(file,board,opt||'O0');T.w.__src=fs.readFileSync(file,'utf8');
  ev('setFw({name:"main.c",bytes:parseFw(new Uint8Array(window.__elf)),src:window.__src,dirty:false,dbg:DWF.parse(new Uint8Array(window.__elf)),opt:"O0"});showFile("c")');ev('DBG.bps=[]');ev('dbgStart()');until()};
 const lineOf=(file,t)=>fs.readFileSync(file,'utf8').split('\n').findIndex(l=>l.includes(t))+1;
 const caret=(line,col)=>ev(`(()=>{const ta=$("code"),L=ta.value.split("\\n");let i=0;for(let k=0;k<${line}-1;k++)i+=L[k].length+1;i+=${col||1}-1;ta.selectionStart=ta.selectionEnd=i;SRC.focus="src";ta.dispatchEvent(new Event("keyup"))})()`);
 const UA=path.join(FW,'uarts.c');

 // ---------- 1. the shell: menu bar, toolbar, default windows (Blue Pill)
 start(UA,'bluepill');
 ck('Debug starts paused at main(), with the menu bar and the Keil-style toolbar',ev('DBG.on&&DBG.paused&&document.body.classList.contains("dbg")')&&ev('[...document.querySelectorAll("#dmenu .dm")].map(b=>b.textContent).join()')==='Debug,Peripherals,View,Window,Help'&&ev('!!$("dbNext")&&!!$("dbBp")'));
 ck('  the menu bar names the session: chip, board, simulated',ev('$("dmNote").textContent')==='Debug session · STM32F103C8 (STM32 Blue Pill) · simulated',ev('$("dmNote").textContent'));
 const dbgItems=items('debug');
 ck('Debug menu: Keil\'s entries',['Start/Stop Debug Session','Reset CPU','Run','Stop','Step','Step Over','Step Out','Run to Cursor Line','Show Next Statement','Breakpoints…','Insert/Remove Breakpoint','Enable/Disable Breakpoint','Disable All Breakpoints','Kill All Breakpoints'].every(t=>dbgItems.includes(t)),dbgItems.join(', '));
 ck('  while paused Run is on and Stop is off (button and menu)',!ev('$("dbCont").disabled')&&ev('$("dbPause").disabled')&&J('dwMenu("debug").find(i=>i.t=="Stop").dis')===true&&J('dwMenu("debug").find(i=>i.t=="Run").dis')===false);
 ck('  their keys are written next to them (F5, F11, F10, Ctrl+F11, Ctrl+F10, F9, Ctrl+F9, Ctrl+Shift+F9, Ctrl+B, Ctrl+F5)',J('dwMenu("debug").filter(i=>i.k).map(i=>i.k)').join()==='Ctrl+F5,F5,F11,F10,Ctrl+F11,Ctrl+F10,Ctrl+B,F9,Ctrl+F9,Ctrl+Shift+F9');
 ck('Default windows: Command, USART1, Debug (printf) | Call Stack, Watch 1, Memory 1, Breakpoints | Serial Monitor, I²C Monitor; System Viewer: in use + NVIC',J('DW.G')&&JSON.stringify(J('DW.G'))==='{"g1":["cmd","u0","itm"],"g2":["stack","w1","m0","bp"],"g3":["serial","i2c"]}'&&J('DW.sv').join()==='per,nvic',JSON.stringify(J('DW.G')));
 ck('  each group shows its first window; the Signals button and the panes of group 3 are in group 3; the panel text size is in the status bar',ev('dwVis("cmd")&&dwVis("stack")&&dwVis("serial")')&&ev('$("dxtabs").contains($("sgBtn"))&&$("dxp").contains($("p-serial"))&&$("dxp").contains($("p-logic"))&&$("status").contains($("zmDock"))'));
 ck('  Peripherals menu: System Viewer, in use, the core peripherals; the MPU says this chip has none',items('per').join()==='System Viewer,Peripherals in use,Nested Vectored Interrupt Controller,System Control and Configuration,System Tick Timer,Fault Reports,Memory Protection Unit'&&J('dwMenu("per").find(i=>i.t=="Memory Protection Unit").nt')==='none on this chip');
 const sv=J('dwSvMenu().map(i=>i.t||i.hd)');ck('  System Viewer lists the chip\'s peripherals from its SVD, numbered ones grouped (TIM1 … TIM4, USART1 … USART3)',sv[0]==='STM32F103C8'&&sv.includes('TIM1 … TIM4')&&sv.includes('USART1 … USART3')&&sv.includes('GPIOC')&&sv.includes('ADC1, ADC2'),sv.join(', '));
 ck('  a peripheral the simulator does not model says so (CAN, USB)',J('dwSvMenu().filter(i=>i.nt=="not simulated").map(i=>i.t)').join()==='CAN,USB',J('dwSvMenu().filter(i=>i.nt).map(i=>i.t)'));

 // ---------- 2. the menus by keyboard
 key('v',{altKey:true,code:'KeyV'});ck('Alt+V opens View, the first item chosen',ev('DM.open')==='view'&&ev('document.querySelector(".dmd .dmi.hov").textContent')==='✓Status Bar');
 key('ArrowDown');key('ArrowDown');ck('  arrow down moves the choice (Toolbar, Command Window)',ev('document.querySelector(".dmd .dmi.hov").textContent')==='✓Command Window');
 key('ArrowRight');ck('  arrow right on an item without a submenu goes to the next menu (Window)',ev('DM.open')==='win');
 key('ArrowLeft');key('ArrowLeft');ck('  arrow left twice: back to View, then Peripherals',ev('DM.open')==='per');
 key('ArrowRight');ck('  arrow right on "System Viewer" opens its submenu',ev('document.querySelectorAll(".dmd").length')===2);
 key('Escape');ck('  Esc closes the submenu',ev('document.querySelectorAll(".dmd").length')===1&&ev('DM.open')==='per');
 key('Escape');ck('  Esc again closes the menu',ev('DM.open')===null&&ev('document.querySelectorAll(".dmd").length')===0);
 menu('help','Keyboard Shortcuts');ck('Help > Keyboard Shortcuts lists the keys; Esc closes it',/Run to Cursor LineCtrl\+F10/.test(ev('document.querySelector(".dwdlg").textContent')));key('Escape');ck('  (closed)',!ev('document.querySelector(".dwdlg")'));

 // ---------- 3. Show Next Statement, F9 / Ctrl+F9 / Ctrl+Shift+F9 / Ctrl+B
 const LPUT=lineOf(UA,'static void put(');caret(LPUT,40);key('F9');
 ck('F9 at the cursor line sets a breakpoint (on put())',J('DBG.bps.length')===1&&J('DBG.bps[0].line')===LPUT);
 key('F5');until();ck('  F5 runs to it: put() called by say() called by main()',ev('DBG.paused')&&J('SRC.stack.filter(f=>!f.marker).map(f=>f.name)').slice(0,3).join()==='put,say,main',J('SRC.stack.map(f=>f.name)'));
 ev('DBG.frame=2;srcShow();dbgShow()');ev('$("dbNext").click()');ck('Next Statement (toolbar): after choosing main\'s frame, back to frame 0 (put) at the stop line',J('DBG.frame')===0&&ev('$("curBand").dataset.l')===String(J('(srcLineAt(M.r[15]>>>0)||{}).line')));
 key('F9',{ctrlKey:true});ck('Ctrl+F9 disables the breakpoint at the cursor; the Command window writes BD 1',J('DBG.bps[0].on')===false&&/> BD 1/.test(ev('$("cmdOut").textContent')));
 key('F9',{ctrlKey:true});ck('  and again enables it (BE 1)',J('DBG.bps[0].on')===true);
 key('F9',{ctrlKey:true,shiftKey:true});ck('Ctrl+Shift+F9 kills all breakpoints (BK *)',J('DBG.bps.length')===0&&/> BK \*/.test(ev('$("cmdOut").textContent')));
 key('b',{ctrlKey:true,code:'KeyB'});ck('Ctrl+B shows the Breakpoints window',ev('dwVis("bp")'));

 // ---------- 4. the UART windows: what each USART sent, exactly; typed text reaches the receiver at the USART's own rate
 key('F5');ticks(60);key('F5');ck('F5 runs, F5 stops',ev('DBG.paused')&&/you pressed Pause/.test(ev('DBG.why')));
 const vu=J('dwMenu("view").find(i=>i.t=="Serial Windows").sub().map(i=>i.t)');ck('View > Serial Windows: one window per USART, and Debug (printf)',vu.join()==='USART1 window,USART2 window,USART3 window,Debug (printf) Viewer',vu.join());
 menu('view','Serial Windows','USART2 window');ck('  USART2 window: "two" and a new line, at 115942 baud 8N1 from PA2',ev('dwVis("u1")')&&ev('$("uOut1").textContent')==='two\n'&&ev('$("uInfo1").textContent')==='USART2 · 115942 baud · 8N1 · TX pin PA2',ev('$("uOut1").textContent')+' | '+ev('$("uInfo1").textContent'));
 menu('view','Serial Windows','USART3 window');ck('  USART3 window: "three", the byte 0x01 shown as <01>, a new line',ev('$("uOut2").textContent')==='three<01>\n',ev('$("uOut2").textContent'));
 ev('dwAct("u0")');ck('  USART1 window: "one"',ev('$("uOut0").textContent')==='one\n');
 ev('dwAct("u1")');ev('const i=$("uIn1");i.value="abc";i.dispatchEvent(new KeyboardEvent("keydown",{key:"Enter",bubbles:true}))');key('F5');ticks(40);key('F5');ev('dwUartShow(1)');
 ck('Typing "abc" + Enter in the USART2 window: the program receives it and sends back "ABC"',ev('$("uOut1").textContent')==='two\nABC\n',ev('$("uOut1").textContent'));
 ev('const f=document.querySelector(".uFmt[data-uk=\\"1\\"]");f.value="h";f.dispatchEvent(new Event("change",{bubbles:true}))');ck('  shown as hex: 74 77 6F 0A 41 42 43 0A',ev('$("uOut1").textContent').trim()==='74 77 6F 0A 41 42 43 0A',ev('$("uOut1").textContent'));
 ck('  the Serial Monitor (USART1 at its own baud rate) is not changed by the windows',/one/.test(ev('$("con").textContent')));

 // ---------- 5. windows: close, open again, drag to another group, the top windows
 ev('document.querySelector(\'#dwt2 [data-twx="w1"]\').click()');ck('✕ on the Watch 1 tab closes it; View shows it unticked',!J('DW.G.g2').includes('w1')&&J('dwMenu("view").find(i=>i.t=="Watch Windows").sub()[0].on')===false);
 menu('view','Watch Windows','Watch 1');ck('  View > Watch Windows > Watch 1 opens it again, shown',J('DW.G.g2').includes('w1')&&ev('dwVis("w1")'));
 ev('SRC.watch.w1=["2+3"];srcShow()');
 ev(`(()=>{const e=new Event('drop',{bubbles:true,cancelable:true});Object.defineProperty(e,'dataTransfer',{value:{getData:()=>'pfw:w1'}});$('dxp').dispatchEvent(e)})()`);
 ck('Dragging the Watch 1 tab onto group 3 moves it there, shown, and it still works (2+3 = 5)',J('DW.G.g3').includes('w1')&&!J('DW.G.g2').includes('w1')&&ev('$("dxp").contains($("dr-w1"))&&dwVis("w1")')&&/2\+35/.test(ev('$("w1List").textContent')),ev('$("w1List").textContent'));
 const shown=ev('DW.A.g1');ev('document.querySelector(\'.dgx[data-gx="g1"]\').click()');ck('The group ✕ closes the window it shows ('+shown+'), the next one is shown',!J('DW.G.g1').includes(shown)&&J('DW.G.g1').includes(ev('DW.A.g1')),J('DW.G.g1'));
 ev('document.querySelector(\'.dwx[data-wx="reg"]\').click()');ev('document.querySelector(\'.dwx[data-wx="dis"]\').click()');
 ck('✕ on Registers and Disassembly closes them',ev('document.body.classList.contains("dw-x-reg")&&document.body.classList.contains("dw-x-dis")'));
 menu('view','Registers Window');ck('  View > Registers Window opens it again',!ev('document.body.classList.contains("dw-x-reg")'));
 ev('document.querySelector(\'.dwx[data-wx="circ"]\').click()');ev('dwSvClose("per");dwSvClose("nvic")');ck('Circuit ✕ and every System Viewer tab closed: the whole right column goes',ev('document.body.classList.contains("dw-x-circ")&&document.body.classList.contains("dw-x-sv")'));
 menu('per','System Control and Configuration');const scb=ev('$("hwBody").textContent');
 ck('Peripherals > System Control and Configuration: Cortex-M3 r1p1, 4 priority bits, CPUID and CCR read from the core',ev('HW.tab')==='scb'&&!ev('document.body.classList.contains("dw-x-sv")')&&/Cortex-M3 r1p1 · priority bits used: 4 \(levels 0 to 15\)/.test(scb)&&scb.includes('CPUID0xE000ED000x'+J('M.peek(0xE000ED00)').toString(16).toUpperCase().padStart(8,'0')),scb.slice(0,300));
 ev('document.querySelector(\'#hwBody tr.hrg[data-reg="SCB.CCR"]\').click()');ev('document.querySelector(\'#hwBody input[data-fb="SCB.CCR|4|1"]\').click()');
 ck('  ticking CCR.DIV_0_TRP writes the core: a division by 0 becomes a UsageFault',(J('M.scb.ccr')>>>4&1)===1);
 ev('document.querySelector(\'#hwBody input[data-fb="SCB.CCR|4|1"]\').click()');ck('  and unticking clears it',(J('M.scb.ccr')>>>4&1)===0);
 T.w.prompt=()=>'0x40000000';ev(`document.querySelector('#hwBody td[data-wr="SCB.SHPR3"]').dispatchEvent(new MouseEvent('dblclick',{bubbles:true}))`);ck('  double-clicking SHPR3 writes it: SysTick priority 0x40 (level 4)',J('M.prio(15)')===0x40);
 T.w.prompt=()=>'0';ev(`document.querySelector('#hwBody td[data-wr="SCB.SHPR3"]').dispatchEvent(new MouseEvent('dblclick',{bubbles:true}))`);
 menu('per','System Tick Timer');const stk=ev('$("hwBody").textContent');ck('System Tick Timer: CALIB as the chip gives it (TENMS 9000 = 0x00002328), CLKSOURCE 0 = HCLK / 8',/CALIB0xE000E01C0x00002328/.test(stk),stk.slice(0,400));
 ev('HW.open.add("SysTick.CTRL");hwShow()');ck('  (its fields: COUNTFLAG read-only, CLKSOURCE explained)',/CLKSOURCE \[2\]/.test(ev('$("hwBody").textContent'))&&ev('document.querySelector(\'#hwBody input[data-fb="SysTick.CTRL|16|1"]\').disabled')&&/the core clock \/ 8 \(HCLK \/ 8\)/.test(ev('$("hwBody").textContent')));
 menu('per','System Viewer','GPIOC');ck('Peripherals > System Viewer > GPIOC opens its own window with its registers',ev('HW.tab')==='p:GPIOC'&&J('DW.sv').includes('p:GPIOC')&&/GPIOC General purpose I\/O · base 0x40011000/.test(ev('$("hwBody").textContent')));
 ev('const q=document.querySelector("#hwBody input[data-hq]");q.value="odr";q.dispatchEvent(new Event("input",{bubbles:true}))');ck('  its search box keeps just the matching registers (odr: ODR)',J('[...document.querySelectorAll("#hwBody tr.hrg")].map(t=>t.dataset.reg)').join()==='GPIOC.ODR'&&ev('document.activeElement.dataset.hq')==='p:GPIOC');
 menu('per','System Viewer','TIM1 … TIM4','TIM2');ck('  a grouped one: System Viewer > TIM1 … TIM4 > TIM2',ev('HW.tab')==='p:TIM2'&&/TIM2 General purpose timer/.test(ev('$("hwBody").textContent')));
 menu('per','System Viewer','GPIOC');ck('  choosing an open one again closes it (it is ticked in the menu)',!J('DW.sv').includes('p:GPIOC'));
 menu('per','Memory Protection Unit');ck('Memory Protection Unit on the STM32F103: it has none, says so',/has no MPU: MPU_TYPE reads 0/.test(ev('$("hwBody").textContent')));
 menu('view','Periodic Window Update');ck('View > Periodic Window Update off: the status bar says so',J('DW.pwu')===0&&ev('$("stPwu").textContent')==='Periodic window update: off');
 ev('dwAct("stack")');key('F5');await sleep(500);const r0=ev('$("regsDbg").innerHTML');await sleep(600);
 ck('  while the program runs the Registers window stays as it was',ev('!DBG.paused')&&ev('$("regsDbg").innerHTML')===r0);
 menu('view','Periodic Window Update');await sleep(600);ck('  on again: it follows the program 5 times a second',ev('$("regsDbg").innerHTML')!==r0);key('F5');
 ev('$("stT1").click()');ck('Clicking t1 in the status bar resets the stopwatch',ev('$("stT1").textContent')==='t1: 0.00000000 sec',ev('$("stT1").textContent'));
 caret(3,5);ck('The status bar shows the cursor\'s line and column (L:3 C:5)',ev('$("stLC").textContent')==='L:3 C:5',ev('$("stLC").textContent'));

 // ---------- 6. the layout is kept; Reset View; leaving the debugger puts the panel back
 const G1=JSON.stringify(J('DW.G'));ev('dbgStop()');
 ck('Stop debugging: the bottom panel is one group again, Serial Monitor shown, the Signals button and the text size back in it',!ev('DW.on')&&ev('$("dp").contains($("p-serial"))&&$("dp").contains($("p-logic"))&&$("dtabs").contains($("sgBtn"))&&$("dtabs").contains($("zmDock"))&&dkOn("serial")')&&!ev('document.body.classList.contains("dw-x-circ")'));
 ev('dbgStart()');until();ck('Debugging again: the windows are where they were (Watch 1 in group 3, USART1 closed)',JSON.stringify(J('DW.G'))===G1&&ev('document.body.classList.contains("dw-x-circ")&&document.body.classList.contains("dw-x-dis")'),JSON.stringify(J('DW.G')));
 menu('win','Reset View to Defaults');ck('Window > Reset View to Defaults: the first layout again',JSON.stringify(J('DW.G'))==='{"g1":["cmd","u0","itm"],"g2":["stack","w1","m0","bp"],"g3":["serial","i2c"]}'&&!ev('document.body.classList.contains("dw-x-circ")||document.body.classList.contains("dw-x-dis")')&&J('DW.sv').join()==='per,nvic');
 // Memory Map, Toolbox, Debug Settings
 menu('debug','Memory Map…');const mm=ev('$("p-mmap").textContent');
 ck('Debug > Memory Map…: flash, SRAM, bit-band, every peripheral block, the core\'s; USB / CAN not simulated; gaps in peripheral space read 0 on the F103',ev('dwVis("mmap")')&&mm.includes('0x080000000x0800FFFF64 KBFlash: the programread · run · writes go to the flash controller')&&mm.includes('0x200000000x20004FFF20 KBSRAM')&&/0x22000000.*Bit-band alias of 0x20000000-0x200FFFFF/.test(mm)&&mm.includes('GPIOA, GPIOB, GPIOC, GPIOD')&&mm.includes('0x1FFFF0000x1FFFF80F2064 BSystem memory and option bytes (flash size, unique ID)read · writes are ignored')&&/USB: not simulated/.test(mm)&&/System Control Space/.test(mm)&&/reads 0 and ignores writes/.test(mm),mm.slice(0,600));
 ck('  every register block of the chip model is listed, and each listed block answers (M.mapped)',J('M.regions.every(g=>$("p-mmap").textContent.includes(hwH(g.lo)))')&&J('[...document.querySelectorAll("#p-mmap tbody tr")].filter(r=>r.cells[4].textContent!=="—").every(r=>M.mapped(parseInt(r.cells[0].textContent,16)))'));
 const mb=ev('(()=>{const i=$("cmdIn");i.value="DEFINE BUTTON \\"Step 3\\", \\"T 3\\"";i.dispatchEvent(new KeyboardEvent("keydown",{key:"Enter",bubbles:true}));return DX.log.slice(-1)[0]})()');
 ck('DEFINE BUTTON "Step 3", "T 3" adds a Toolbox button',J('DXB.length')===1&&/Button 1 "Step 3" added/.test(mb),mb);
 menu('view','Toolbox Window');ck('  View > Toolbox Window: Update Windows and "Step 3"',ev('dwVis("tbox")')&&J('[...document.querySelectorAll("#p-tbox button[data-tb]")].map(b=>b.textContent)').join()==='Update Windows,Step 3');
 const pc0=J('M.r[15]>>>0');ev('document.querySelector(\'#p-tbox button[data-tb="1"]\').click()');for(let i=0;i<200&&!ev('DBG.paused');i++)ev('fwTick()');
 ck('  clicking it runs T 3 (logged in the Command window; the program moved)',/> T 3/.test(ev('$("cmdOut").textContent'))&&J('M.r[15]>>>0')!==pc0);
 ev('(()=>{const i=$("cmdIn");i.value="KILL BUTTON 4";i.dispatchEvent(new KeyboardEvent("keydown",{key:"Enter",bubbles:true}))})()');ck('  KILL BUTTON 4: there is no button 4, says so',/there is no button 4 \(1 to 1\)/.test(ev('DX.log.slice(-1)[0]')));
 ev('(()=>{const i=$("cmdIn");i.value="KILL BUTTON 1";i.dispatchEvent(new KeyboardEvent("keydown",{key:"Enter",bubbles:true}))})()');ck('  KILL BUTTON 1 removes it',J('DXB.length')===0&&J('[...document.querySelectorAll("#p-tbox button[data-tb]")].length')===1);
 menu('debug','Debug Settings…');ck('Debug > Debug Settings… opens the dialog: Run to main() ticked',ev('!!document.querySelector(".dwdlg #dsMain:checked")'));
 ev('const c=$("dsMain");c.checked=false;c.dispatchEvent(new Event("change",{bubbles:true}))');key('Escape');ev('dbgStop()');ev('dbgStart()');for(let i=0;i<50;i++)ev('fwTick()');
 ck('  untick Run to main(): debugging starts on the first instruction after reset',ev('DBG.paused')&&/^Reset: stopped at the first instruction/.test(ev('DBG.why'))&&J('M.r[15]>>>0')===(J('M.peek(0x08000004)')&~1),ev('DBG.why'));
 menu('debug','Debug Settings…');ev('const c=$("dsMain");c.checked=true;c.dispatchEvent(new Event("change",{bubbles:true}))');key('Escape');ck('  (ticked again)',ev('dbgToMain')===true);
 key('F5',{ctrlKey:true});ck('Ctrl+F5 stops debugging',!ev('DBG.on'));

 // ---------- 7. Fault Reports: the fault in words, its status bits; unticking one clears only it (write 1 to clear)
 start(path.join(FW,'fault.c'),'bluepill');ev('dbgCont()');until();
 ck('A fault stops the program and opens Fault Reports',/^HardFault/.test(ev('DBG.why'))&&ev('HW.tab')==='fault'&&J('DW.sv').includes('fault'));
 ev('document.querySelector(\'#hwBody tr.hrg[data-reg="SCB.CFSR"]\').click()');const cf0=J('M.scb.cfsr');
 ck('  CFSR shows INVSTATE (bit 17) ticked; bits that are 0 cannot be ticked',(cf0>>>17&1)===1&&ev('document.querySelector(\'#hwBody input[data-fc="SCB.CFSR|17"]\').checked')&&ev('document.querySelector(\'#hwBody input[data-fc="SCB.CFSR|16"]\').disabled'));
 ev('document.querySelector(\'#hwBody input[data-fc="SCB.CFSR|17"]\').click()');ck('  unticking INVSTATE clears just that bit',J('M.scb.cfsr')===((cf0&~(1<<17))>>>0),J('M.scb.cfsr'));
 ev('dbgStop()');

 // ---------- 8. LPC1768: four UART windows, the MPU's regions, SysTick's STCLK note
 start(path.join(FW,'fault.c'),'lpc1768');
 ck('LPC1768: View > Serial Windows lists UART0 to UART3',J('dwMenu("view").find(i=>i.t=="Serial Windows").sub().map(i=>i.t)').join()==='UART0 window,UART1 window,UART2 window,UART3 window,Debug (printf) Viewer');
 for(const c of['E INT 0xE000ED98 = 0','E INT 0xE000ED9C = 0x10000000','E INT 0xE000EDA0 = 0x0302001B','E INT 0xE000ED94 = 5'])ev(`(()=>{const i=$("cmdIn");i.value=${JSON.stringify(c)};i.dispatchEvent(new KeyboardEvent("keydown",{key:"Enter",bubbles:true}))})()`);
 menu('per','Memory Protection Unit');const mp=ev('$("hwBody").textContent');
 ck('  Memory Protection Unit: 8 regions, on, region 0 at 0x10000000, 16 KB, read/write for all, Normal write-through',/8 regions · the MPU is on · privileged code may use the default map/.test(mp)&&/0yes0x1000000016 KBread\/write for allnoNormal, write-through, no write-allocatenone/.test(mp),mp.slice(0,600));
 ck('  the memory type names follow ARMv7-M table B3-13 (TEX, C, B)',J('[mpuType(0,0,0,0),mpuType(0,0,1,0),mpuType(1,1,1,1),mpuType(3,0,0,0),mpuType(5,1,0,0),mpuType(1,1,0,0),mpuType(2,0,0,0)]').join('|')==='Strongly-ordered|Device, shareable|Normal, write-back, write and read allocate, shareable|reserved|Normal, outer write-back, write and read allocate, inner write-through, no write-allocate|implementation defined|Device, not shareable');
 menu('per','System Tick Timer');ev('HW.open.add("SysTick.CTRL");hwShow()');ck('  System Tick Timer: CLKSOURCE 0 on the LPC1768 is the STCLK pin, and the simulator says what it counts',/the STCLK pin \(P3\.26\) on the LPC1768; this simulator counts the core clock \/ 8 instead/.test(ev('$("hwBody").textContent')));
 menu('debug','Memory Map…');const ml=ev('$("p-mmap").textContent');ck('  Memory Map: flash at 0 (writes ignored: IAP does it), local SRAM at 0x10000000, the two AHB SRAM banks, gaps in peripheral space are BusFaults',ml.includes('0x000000000x0007FFFF512 KBFlash: the programread · run · writes are ignored')&&ml.includes('0x100000000x10007FFF32 KBSRAM')&&ml.includes('0x2007C0000x2007FFFF16 KBSRAM')&&ml.includes('0x200800000x20083FFF16 KBSRAM')&&/is a BusFault too/.test(ml),ml.slice(0,500));
 menu('per','System Control and Configuration');ck('  SCB: 5 priority bits (levels 0 to 31)',/priority bits used: 5 \(levels 0 to 31\)/.test(ev('$("hwBody").textContent')));
 ev('dbgStop()');

 // ---------- 9. NUCLEO-F411RE: the FPU registers in the Registers window
 start(path.join(FW,'f4_float.c'),'nucleo');
 ck('NUCLEO-F411RE: the Registers window has an FPU group, S0-S31 and FPSCR',/▾ FPU/.test(ev('$("regsDbg").textContent'))&&ev('!!document.querySelector(\'#regsDbg .rg[data-r="95"]\')&&!!document.querySelector(\'#regsDbg .rg[data-r="fpscr"]\')'));
 T.w.prompt=()=>'2.5';ev(`document.querySelector('#regsDbg .rg[data-r="64"]').dispatchEvent(new MouseEvent('dblclick',{bubbles:true}))`);
 ck('  double-clicking S0 and typing 2.5 stores the float 2.5 (0x40200000), shown as 2.5',J('M.fpu.S[0]>>>0')===0x40200000&&ev('document.querySelector(\'#regsDbg .rg[data-r="64"] .v\').textContent')==='2.5');
 menu('debug','Memory Map…');ck('  Memory Map: 0x60000000 to 0xDFFFFFFF is a BusFault on the F411 (no FSMC)',ev('$("p-mmap").textContent').includes('0x600000000xDFFFFFFF2048 MBNothing here on this chipa BusFault'));
 ck('  View > Serial Windows: USART1, USART2, USART6',J('dwMenu("view").find(i=>i.t=="Serial Windows").sub().map(i=>i.t)').join()==='USART1 window,USART2 window,USART6 window,Debug (printf) Viewer');
 ev('dbgStop()');

 ck('no script errors',T.errs.length===0,T.errs.join(' | '));
 console.log(fails?fails+' FAILED':'all passed');process.exit(fails?1:0)})().catch(e=>{console.log(e);process.exit(1)});
