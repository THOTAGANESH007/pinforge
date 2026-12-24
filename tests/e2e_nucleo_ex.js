// The NUCLEO-F411RE examples, run in the page the way a student uses them: each one's output, LEDs, buttons, knob and display.
const {load}=require('./harness');const fs=require('fs'),path=require('path');
let fails=0,P=0;const ck=(n,c,x)=>{console.log((c?'PASS ':'FAIL ')+n+(c?'':'   got '+String(x).slice(0,600)));if(c)P++;else fails++};
const upto=(T,t)=>{for(let i=0;i<80000&&T.ev('simT')<t&&!T.ev('M.halted');i++)T.ev('fwTick()')};
const con=T=>T.ev('$("con").textContent');
const start=(T,id)=>{T.ev('if(run)stopSim()');T.ev(`loadExample(EXS.findIndex(e=>e.id=="${id}"))`);T.ev('doRun()');T.ev('clearInterval(fwTimer)')};
const warn=T=>(con(T).match(/⚠[^\n]*/g)||[]).join(' / ');
// the 5 x 7 font of nuc_oled.c, to read the OLED's memory back as text
const FONT=(()=>{const s=fs.readFileSync(path.join(__dirname,'../examples-src/nuc_oled.c'),'utf8');const t=s.slice(s.indexOf('font5x7'),s.indexOf('};',s.indexOf('font5x7')));
 const b=(t.match(/0x[0-9a-f]{2}/g)||[]).map(x=>parseInt(x,16)),m=new Map();for(let i=0;i<95;i++)m.set(b.slice(i*5,i*5+5).join(),String.fromCharCode(32+i));return m})();
const oledLine=(T,page)=>{const ram=JSON.parse(T.ev('JSON.stringify(Array.from(devOf(part("oled1")).ram))'));let s='';
 for(let c=0;c+6<=128;c+=6){const g=ram.slice(page*128+c,page*128+c+5).join();s+=FONT.has(g)?FONT.get(g):'?'}return s.trimEnd()};
(async()=>{
 const T=await load();const J=s=>JSON.parse(T.ev('JSON.stringify('+s+')'));
 const nuc=J('EXS.filter(e=>e.board=="nucleo").map(e=>e.id)');
 ck('eight NUCLEO-F411RE examples, the start-here one first',nuc.join()=='nuc_start,nuc_button_irq,nuc_pwm_fade,nuc_pot,nuc_temp,nuc_fpu,nuc_100mhz,nuc_oled',nuc.join());

 // ---- B1 interrupt
 start(T,'nuc_button_irq');upto(T,0.2);
 ck('nuc_button_irq: starts, LD2 off, waiting for B1',/Press B1: the interrupt toggles LD2/.test(con(T))&&J('S.PA5.o')==0,con(T));
 // a press that chatters (contacts bouncing for 2.4 ms), held 150 ms, and a release that chatters too
 const at=(t,down)=>{upto(T,t);T.ev(`BRD.btn("B1",${down})`)};
 [[0.2,1],[0.2006,0],[0.2012,1],[0.2018,0],[0.2024,1],[0.35,0],[0.3506,1],[0.3512,0]].forEach(([t,d])=>at(t,!!d));upto(T,0.6);
 ck('  a press with 3 ms of chatter (and a chattering release) is one interrupt: LD2 on',/B1 interrupt #1: LD2 on/.test(con(T))&&!/#2/.test(con(T))&&J('S.PA5.o')==1,con(T));
 T.ev('BRD.btn("B1",true)');upto(T,0.7);T.ev('BRD.btn("B1",false)');upto(T,0.8);
 ck('  the next press: interrupt #2, LD2 off',/B1 interrupt #2: LD2 off/.test(con(T))&&J('S.PA5.o')==0,con(T));
 {let z=0;for(let k=1;k<=10;k++){upto(T,0.8+k*0.0137);if(T.ev('M.sleeping')=='wfi')z++}
  ck('  between interrupts the CPU sleeps in WFI (asleep at 9 of 10 random moments or more), no warnings',z>=9&&!warn(T),z+' '+warn(T))}

 // ---- PWM fade
 start(T,'nuc_pwm_fade');const pw=[];for(const t of [0.3,0.6,0.9,1.2,1.5])upto(T,t),pw.push(J('S.PA5.pw'));
 ck('nuc_pwm_fade: TIM2 PWM brightness on LD2 follows the breath (about 9 %, 36 %, 81 %, then down)',Math.abs(pw[0]-.09)<.03&&Math.abs(pw[1]-.36)<.03&&Math.abs(pw[2]-.81)<.03&&pw[3]<pw[2]&&pw[4]<pw[3],pw);
 upto(T,2.2);ck('  one breath in 2 s',/breath 1/.test(con(T))&&!/breath 2/.test(con(T)),con(T));

 // ---- potentiometer
 start(T,'nuc_pot');T.ev('part("pot1").val=1024;ver++');upto(T,0.5);
 let c=con(T).trim().split('\n').pop();
 ck('nuc_pot: knob at a quarter: A0 about 1024, 0.82 V, LD2 off',/A0 = 10(2[0-9]|1[0-9]|3[0-9])\s+\(0\.8[0-3] V\)/.test(c)&&J('S.PA5.o')==0,c);
 T.ev('part("pot1").val=3800;ver++');upto(T,0.9);c=con(T).trim().split('\n').pop();
 ck('  knob near the top: A0 about 3800, 3.06 V, LD2 on',/A0 = 3[78]\d\d\s+\(3\.0\d V\)/.test(c)&&J('S.PA5.o')==1,c);

 // ---- chip temperature
 start(T,'nuc_temp');upto(T,1.2);c=con(T);
 ck('nuc_temp: prints the factory calibration values (TS_CAL1, TS_CAL2, VREFINT_CAL) read from system memory',/TS_CAL1 = 959, TS_CAL2 = 1207, VREFINT_CAL = 1501/.test(c),c);
 const tAt=()=>{const m=con(T).match(/chip (-?[\d.]+) C\s+VDDA ([\d.]+) V/g);return m&&m.pop()};
 ck('  25 C chip: about 25 C, VDDA 3.30 V',/chip 2[3-6]\.\d C\s+VDDA 3\.30 V/.test(tAt()),tAt());
 T.ev('chipTemp=70');upto(T,3.2);
 const t70=+tAt().match(/chip (-?[\d.]+)/)[1];
 ck('  the board\'s chip temperature slider at 70 C: the reading follows (within 2 C)',Math.abs(t70-70)<2,tAt());
 T.ev('chipTemp=25');

 // ---- FPU
 start(T,'nuc_fpu');upto(T,0.6);c=con(T);
 let acc=0;for(let i=0;i<200;i++){const x=i*0.01,x2=x*x,s=x*(1-x2/6*(1-x2/20*(1-x2/42)));acc+=s*s}
 const d6=(Math.floor(acc)+'.'+String(Math.round((acc-Math.floor(acc))*1e6)).padStart(6,'0'));
 const mf=c.match(/float\s+\(FPU hardware\): ([\d.]+)\s+in (\d+) cycles/),md=c.match(/double \(software\)\s+: ([\d.]+)\s+in (\d+) cycles/);
 ck('nuc_fpu: the double sum (software, IEEE double) is exactly what a PC gets: '+d6,md&&md[1]===d6,c);
 ck('  the float sum (FPU, single precision) is close but not equal (float keeps about 7 digits)',mf&&Math.abs(+mf[1]-acc)<1e-3&&mf[1]!==d6,mf&&mf[1]);
 ck('  hardware float is more than 10x faster than software double',mf&&md&&+md[2]>10*+mf[2]&&/x faster/.test(c),mf&&md&&[mf[2],md[2]]);
 ck('  no UsageFault: the startup code switched the FPU on',!T.ev('M.halted')&&!/fault/i.test(c),c);

 // ---- 100 MHz
 start(T,'nuc_100mhz');upto(T,2.4);c=con(T);
 const a16=c.match(/16 MHz \(HSI\): 2,000,000 loop rounds take (\d+) ms/),a100=c.match(/the same loop takes (\d+) ms/);
 ck('nuc_100mhz: the loop runs about 6.25x faster after the switch (100 / 16 MHz)',a16&&a100&&Math.abs(+a16[1]/+a100[1]-6.25)<0.4,c);
 ck('  SYSCLK 100 MHz from the PLL, flash 3 wait states, regulator scale 1, HSE in bypass',J('M.sysclk()')==100e6&&(J('M.peek(0x40023C00)')&15)==3&&((J('M.peek(0x40007000)')>>14)&3)==3&&((J('M.peek(0x40023800)')>>18)&1)==1,[J('M.sysclk()'),J('M.peek(0x40023C00)')&15,J('M.peek(0x40007000)')>>14&3]);
 ck('  the serial text stays readable across the switch (BRR set again for PCLK1 = 50 MHz) and no warnings',/running at 100 MHz/.test(c)&&!warn(T),c+' '+warn(T));
 const blink=[];for(const t of [2.45,2.55,2.65])upto(T,t),blink.push(J('S.PA5.o'));
 ck('  LD2 blinks at 5 Hz',blink[0]!=blink[1]&&blink[1]!=blink[2],blink);

 // ---- OLED
 start(T,'nuc_oled');upto(T,2.3);
 const l0=oledLine(T,0),l2=oledLine(T,2),l3=oledLine(T,3),l5=oledLine(T,5);
 ck('nuc_oled: the OLED on I2C1 (D15 / D14) shows "NUCLEO-F411RE", "SSD1306 on I2C1", "D15 SCL  D14 SDA"',l0=='NUCLEO-F411RE'&&l2=='SSD1306 on I2C1'&&l3=='D15 SCL  D14 SDA',[l0,l2,l3].join(' | '));
 ck('  and the uptime: "Uptime: 2 s"',l5=='Uptime: 2 s',l5);
 ck('  "B1 presses: 0" at first',oledLine(T,7)=='B1 presses: 0',oledLine(T,7));
 T.ev('BRD.btn("B1",true)');upto(T,2.4);T.ev('BRD.btn("B1",false)');upto(T,2.5);
 ck('  a B1 press: "B1 presses: 1"',oledLine(T,7)=='B1 presses: 1',oledLine(T,7));
 ck('  the display is on (charge pump, display on) and no I2C warnings',J('devOf(part("oled1")).on')==1&&J('devOf(part("oled1")).pump')==1&&!warn(T),warn(T));
 T.ev('stopSim()');
 ck('no page errors',T.errs.length==0,T.errs.join('\n'));
 console.log(`${P} passed, ${fails} failed`);process.exit(fails?1:0)})();
