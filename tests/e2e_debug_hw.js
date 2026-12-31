// The debugger's hardware views (src/ui/debugger-hw.js), stage 3:
//  - the debugger's reads have no side effect: programs that use every kind of peripheral run exactly the same (same cycles, registers,
//    RAM and serial output) when every peripheral register is read through M.peek all along the way, and reading twice gives the same values;
//  - Peripherals (registers and bits from the chip maker's SVD, changes are bus writes), Core (NVIC, SysTick, faults), Memory 1-4,
//    and the stop on a fault with its explanation.
const {load}=require('./harness');const fs=require('fs'),path=require('path'),os=require('os'),cp=require('child_process');
let fails=0;const ck=(n,c,x)=>{console.log((c?'PASS ':'FAIL ')+n+(c?'':'   got '+String(x).slice(0,400)));if(!c)fails++};
const TC=path.join(__dirname,'../toolchain'),SVD=path.join(__dirname,'../public/simulator/svd');
function build(file,board,opt){const d=fs.mkdtempSync(path.join(os.tmpdir(),'pfhw-'));fs.copyFileSync(file,path.join(d,'main.c'));const lpc=board=='lpc1768';
 cp.execSync(`arm-none-eabi-gcc -mcpu=cortex-m3 -mthumb -${opt} -g -nostdlib -ffreestanding -ffunction-sections -fdata-sections -I${TC} -T ${TC}/${lpc?'lpc17xx.ld':'link.ld'} -Wl,--gc-sections ${TC}/${lpc?'lpc17xx_startup.c':'startup.c'} main.c -o main.elf -lgcc`,{cwd:d});
 const b=fs.readFileSync(path.join(d,'main.elf'));fs.rmSync(d,{recursive:true,force:true});return b}
(async()=>{
 const T=await load();const ev=s=>T.ev(s),J=s=>JSON.parse(T.ev('JSON.stringify('+s+')'));
 const menu=(...path)=>ev(`(()=>{dmOpen(${JSON.stringify(path[0])});for(const t of ${JSON.stringify(path.slice(1))}){const P=[...document.querySelectorAll('.dmd')].pop();const b=P&&[...P.querySelectorAll('.dmi')].find(x=>x.querySelector('.lb').textContent===t);if(!b){dmClose();return 'no item '+t}b.click()}return 'ok'})()`);
 T.w.PF_SVD={stm32f103:JSON.parse(fs.readFileSync(path.join(SVD,'stm32f103.json'),'utf8')),lpc1768:JSON.parse(fs.readFileSync(path.join(SVD,'lpc1768.json'),'utf8'))};
 // ---------- 1. reads without side effects
 // every register the SVD lists, and every word of the System Control Space; a run with these reads after every few hundred cycles must equal a run without
 ev(`window.__peekAll=()=>{const j=window.PF_SVD[hwChip()],o=[];for(const p of j.p)for(const r of p.r)if(r.s<=32)o.push(M.peek(p.b+r.o,r.s>>3));for(let a=0xE000E000;a<0xE000F000;a+=4)o.push(M.peek(a,4));return o}`);
 ev(`window.__runEx=(id,cyc,peekEvery)=>{if(run)stopSim();loadExample(EXS.findIndex(e=>e.id==id));bootFw();stopTimer&&0;const t0=M.cy;let next=t0+peekEvery,twice=true;
  while(M.cy-t0<cyc&&!M.halted){M.step();if(peekEvery&&M.cy>=next){next=M.cy+peekEvery;const a=__peekAll(),b=__peekAll();if(a.join()!==b.join())twice=false}}
  let h=0;const mix=u=>{for(let i=0;i<u.length;i++)h=(Math.imul(h,31)+u[i])|0};mix(M.ram);for(const b of M.banks)mix(b.data);
  const out={cy:M.cy,r:Array.from(M.r).join(),ram:h,con:$('con').textContent.length,twice,pend:M.nvPend.join(),en:M.nvEn.join()};stopSim();return JSON.stringify(out)}`);
 ev('window.stopTimer=null');
 const progs=[['heater_pid',3e6],['uart',3e6],['mpu6050_read',4e6],['spi_tft',3e6],['adc',3e6],['eeprom_counter',3e6],['rtc1',3e6],['lpc_heater_pid',2e6],['lpc_spi_mcp3008',2e6],['lpc_i2c_eeprom',2e6],['lpc_dma_uart',2e6],['lpc_adc',2e6],['lpc_wdt',2e6],['lpc_hcsr04_capture',2e6]];
 const diff=[],twice=[];for(const [id,cyc] of progs){if(J(`EXS.findIndex(e=>e.id=="${id}")`)<0){console.log('(no example '+id+')');continue}
  const a=JSON.parse(J(`__runEx("${id}",${cyc},0)`)),b=JSON.parse(J(`__runEx("${id}",${cyc},997)`));
  if(JSON.stringify({...a,twice:0})!==JSON.stringify({...b,twice:0}))diff.push(id+' '+JSON.stringify(a).slice(0,120)+' / '+JSON.stringify(b).slice(0,120));if(!b.twice)twice.push(id)}
 ck('the debugger reads every peripheral register over and over while '+progs.length+' programs run (UART, SPI, I2C, ADC, DMA, timers, RTC, watchdog; both boards): they run exactly as without',diff.length===0,diff);
 ck('  and reading twice in a row always gives the same values (no status flag cleared, no FIFO popped)',twice.length===0,twice);
 // the reads that do change things on the chip: SysTick COUNTFLAG, a USART's RXNE through DR
 ev('if(run)stopSim();loadExample(EXS.findIndex(e=>e.id=="heater_pid"));bootFw();for(let i=0;i<20;i++)fwTick()');
 ck('M.peek of SysTick CTRL keeps COUNTFLAG (a program read clears it)',J('(()=>{M.st.flag=1;const a=M.peek(0xE000E010)>>>16&1,b=M.peek(0xE000E010)>>>16&1,c=M.rd(0xE000E010,4)>>>16&1,d=M.peek(0xE000E010)>>>16&1;return[a,b,c,d].join()})()')==='1,1,1,0');
 ck('M.peek of USART1 DR keeps RXNE (a program read clears it)',J('(()=>{const u=M.us[0];u.rxne=true;u.rdr=0x41;const a=M.peek(0x40013804),b=M.usSr(0)&0x20;M.rd(0x40013804,4);return[a,b,M.usSr(0)&0x20].join()})()')==='65,32,0');
 ck('M.mapped: RAM, flash and simulated peripherals answer; an empty address does not',J('[M.mapped(0x20000000),M.mapped(0x08000000),M.mapped(0x40013800),M.mapped(0x60000000),M.mapped(0x30000000)].join()')==='true,true,true,false,false');
 ev('stopSim()');

 // ---------- 2. the windows, on the heater example (Blue Pill): no compile server here, so the prebuilt program, debugged by instruction
 ev('loadExample(EXS.findIndex(e=>e.id=="heater_pid"))');await ev('dbgStart()');ev('dbgCont()');for(let i=0;i<40;i++)ev('fwTick()');ev('dbgBreak()');
 ev('document.querySelector(\'#hwtabs .dwtab[data-hw="per"]\').click()');
 const use=J('[...document.querySelectorAll("#hwBody button[data-per]")].map(b=>b.dataset.per)');
 ck('Peripherals: the ones in use (clock on, registers set): TIM2, GPIOA, GPIOB, SPI1, USART1, RCC',['TIM2','GPIOA','GPIOB','SPI1','USART1','RCC'].every(n=>use.includes(n))&&!use.includes('I2C1')&&!use.includes('ADC2'),use);
 ck('  the first one is shown: TIM2 with its registers and addresses',/TIM2 General purpose timer · base 0x40000000/.test(ev('$("hwBody").textContent'))&&/CR10x40000000/.test(ev('$("hwBody").textContent')));
 ev('document.querySelector(\'#hwBody tr.hrg[data-reg="TIM2.CR1"]\').click()');
 ck('  opening CR1 shows its bits with their meaning; CEN (bit 0) is ticked: the timer counts',ev('!!document.querySelector(\'#hwBody input[data-fb="TIM2.CR1|0|1"]:checked\')')&&/CEN \[0\]/.test(ev('$("hwBody").textContent'))&&/Counter enable/.test(ev('$("hwBody").textContent')));
 const cnt0=J('M.peek(0x40000024)');ev('document.querySelector(\'#hwBody input[data-fb="TIM2.CR1|0|1"]\').click()');
 ck('Unticking CEN writes CR1: the timer stops (CEN = 0 in the register)',(J('M.peek(0x40000000)')&1)===0);
 const c1=J('M.peek(0x40000024)');ev('dbgCont()');for(let i=0;i<5;i++)ev('fwTick()');ev('dbgBreak()');ck('  and its counter does not move while the program runs on',J('M.peek(0x40000024)')===c1,[c1,J('M.peek(0x40000024)')]);
 T.w.prompt=()=>'0x1F3';ev(`document.querySelector('#hwBody td[data-wr="TIM2.ARR"]').dispatchEvent(new MouseEvent('dblclick',{bubbles:true}))`);
 ck('Double-clicking a register value changes it (TIM2 ARR = 0x1F3)',J('M.peek(0x4000002C)')===0x1F3);
 ev('document.querySelector(\'#hwBody button[data-per="USART1"]\').click()');ck('Clicking USART1 shows its registers (SR, DR, BRR...)',/USART1 Universal synchronous asynchronous receiver transmitter/.test(ev('$("hwBody").textContent'))&&/BRR0x40013808/.test(ev('$("hwBody").textContent')));
 ev('const s=$("hwAll");s.value="I2C1";s.dispatchEvent(new Event("change",{bubbles:true}))');ck('The list of all peripherals opens one that is not in use (I2C1: its clock is off, says so)',/I2C1 .*its clock is off/.test(ev('$("hwBody").textContent')));
 // Core
 ev('document.querySelector(\'#hwtabs .dwtab[data-hw="nvic"]\').click()');const core=ev('$("hwBody").textContent');
 ck('NVIC: the interrupts table with SysTick in it',/Interrupts/.test(core)&&/SysTick/.test(core),core.slice(0,300));
 menu('per','System Tick Timer');const stk=ev('$("hwBody").textContent');ck('Peripherals > System Tick Timer: counting, one period = 1 ms (8000 clocks at 8 MHz), its registers',ev('HW.tab')==='systick'&&/one period = 1 ms \(8000 clocks at 8 MHz\)/.test(stk)&&/CTRL0xE000E010/.test(stk)&&/LOAD0xE000E0140x00001F3F/.test(stk),stk.slice(0,300));
 menu('per','Fault Reports');ck('Peripherals > Fault Reports: no fault, CFSR and HFSR read 0',/No fault/.test(ev('$("hwBody").textContent'))&&/CFSR0xE000ED280x00000000/.test(ev('$("hwBody").textContent')));
 ev('document.querySelector(\'#hwtabs .dwtab[data-hw="nvic"]\').click()');
 ev('document.getElementById("hwAllIrq").click()');ck('  "show all" lists every interrupt with its name (TIM2 (28), USART1 (37))',/TIM2 \(28\)/.test(ev('$("hwBody").textContent'))&&/USART1 \(37\)/.test(ev('$("hwBody").textContent')));
 ev('document.querySelector(\'#hwBody input[data-ion="45"]\').click()');ck('  ticking "On" for TIM3 (29) enables it in the NVIC (ISER)',(J('M.nvEn[0]')>>>29&1)===1);
 ev('document.querySelector(\'#hwBody input[data-ion="45"]\').click()');ck('  and unticking disables it (ICER)',(J('M.nvEn[0]')>>>29&1)===0);
 // Memory
 ev('document.querySelector(\'#dwt2 .dwtab[data-w="m0"]\').click()');let mem=ev('$("memList0").textContent');
 ck('Memory 1: RAM from 0x20000000, 16 bytes a row with their text',/200000000x20000000|0x20000000/.test(mem)&&J('document.querySelectorAll("#memList0 .mc").length')===64*16,mem.slice(0,200));
 const b0=J('M.peek(0x20000000,1)');T.w.prompt=()=>'0x5A';ev(`document.querySelector('#memList0 .mc[data-ma="${0x20000000}"]').dispatchEvent(new MouseEvent('dblclick',{bubbles:true}))`);
 ck('Double-clicking a byte changes RAM (0x5A at 0x20000000)',J('M.peek(0x20000000,1)')===0x5A&&J('document.querySelector(\'#memList0 .mc[data-ma="536870912"]\').textContent')==='5A');
 ev('const i=document.querySelector("#memList0 .memAddr");i.value="0x40013800";i.dispatchEvent(new KeyboardEvent("keydown",{key:"Enter",bubbles:true}))');ev('const f=document.querySelector("#memList0 .memFmt");f.value="w32";f.dispatchEvent(new Event("change",{bubbles:true}))');
 ck('Address 0x40013800 as 32-bit words: USART1 registers (SR first; BRR at +8 = '+J('M.peek(0x40013808)')+')',J(`document.querySelector('#memList0 .mc[data-ma="${0x40013808}"]').textContent`)===J('M.peek(0x40013808)').toString(16).toUpperCase().padStart(8,'0'));
 ev('const i=document.querySelector("#memList0 .memAddr");i.value="0x60000000";i.dispatchEvent(new KeyboardEvent("keydown",{key:"Enter",bubbles:true}))');ck('Where nothing answers (0x60000000) it shows ??',/\?\?\?\?\?\?\?\?/.test(ev('$("memList0").textContent')));
 menu('view','Memory Windows','Memory 2');menu('view','Memory Windows','Memory 3');menu('view','Memory Windows','Memory 4');ck('View > Memory Windows opens Memory 2, 3 and 4, each its own window (Memory 4 shown)',J('[...document.querySelectorAll(\'#dwt2 .dwtab[data-w^="m"]\')].map(b=>b.title.split(" · ")[0])').join()==='Memory 1,Memory 2,Memory 3,Memory 4'&&ev('dwVis("m3")')&&J('document.querySelectorAll("#memList3 .mc").length')===64*16);
 ev('dbgStop()');

 // ---------- 3. a fault stops the program and the Core window says why, with the source line (Blue Pill and LPC1768)
 for(const board of['bluepill','lpc1768']){ev('if(DBG.on)dbgStop();if(run)stopSim()');ev(`setBoard("${board}")`);T.w.__elf=build(path.join(__dirname,'fw/dbg/fault.c'),board,'O0');T.w.__src=fs.readFileSync(path.join(__dirname,'fw/dbg/fault.c'),'utf8');
  ev('setFw({name:"main.c",bytes:parseFw(new Uint8Array(window.__elf)),src:window.__src,dirty:false,dbg:DWF.parse(new Uint8Array(window.__elf)),opt:"O0"});showFile("c")');await ev('dbgStart()');
  for(let i=0;i<50&&!ev('DBG.paused');i++)ev('fwTick()');ev('dbgCont()');for(let i=0;i<50&&!ev('DBG.paused');i++)ev('fwTick()');
  const why=ev('DBG.why');ck(board+': the fault stops the program: "'+why+'"',ev('DBG.paused')&&/^HardFault: /.test(why)&&J('M.ipsr')===3,why);
  const c=ev('$("hwBody").textContent');ck(board+': the Core window opens and explains it: HardFault from a UsageFault that is not enabled, ARM state (INVSTATE), the place',ev('HW.tab')==='fault'&&/HardFault \(from a UsageFault that is not enabled\)/.test(c)&&/INVSTATE/.test(c)&&/FORCED/.test(c),c.slice(0,600));
  const stk=J('(SRC.stack||[]).map(F=>F.marker?"<irq>":F.name).join(" ")');// (HardFault_Handler is the startup's weak alias of Default_Handler: one address, two names)
  ck(board+': the call stack shows the fault handler, the interrupt entry, then helper < main < Reset_Handler',/^(Default_Handler|HardFault_Handler) <irq> helper main Reset_Handler$/.test(stk),stk);
  ev('dbgStop()')}
 ck('no script errors',T.errs.length===0,T.errs);
 console.log(fails?fails+' FAILED':'all passed');process.exit(fails?1:0)})().catch(e=>{console.error(e);process.exit(1)});
