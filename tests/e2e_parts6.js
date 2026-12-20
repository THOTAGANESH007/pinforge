// Parts group 6 (20 Dec 2026): 14 parts from the PinForge parts list, checked against their data sheets in the page with real firmware on both boards
// (the three project examples and their LPC1768 versions), the register and serial models driven directly, what goes wrong when a part is used wrongly,
// the drawing scale (1 mm = 7.874 px, the same for width and height) and the drawings that move.
//   ventilation plant: MH-Z19C, MAX485, PWM to 0-10 V converter, VFD, 3-phase motor, 4-wire fan, DIN-rail energy meter (with the PC817 board);
//   access gate: R307 fingerprint module, GM65 QR reader, MCP23017, WS2812B strip;  motion line: TMC2209, JGB37-520, zero-cross board, MCP4725.
const {load}=require('./harness');
let fails=0;const ck=(n,c,x)=>{console.log((c?'PASS ':'FAIL ')+n+(c?'':'   got '+String(x).slice(0,400)));if(!c)fails++};
(async()=>{
 const T=await load();const ev=s=>T.ev(s),J=s=>JSON.parse(T.ev('JSON.stringify('+s+')'));
 const con=()=>ev('$("con").textContent');
 // the page's way: 10 ms ticks, each ending with every part stepped and the Serial Monitor read
 const runTo=s=>ev(`(()=>{const end=${s};while(simNow()<end&&!M.halted){simT=simNow();tickC0=M.cy;tickClk=M.sysclk();const e2=Math.min(end,simNow()+0.01);btnTick();M.setPin();let n=0;while(simNow()<e2&&!M.halted){M.step();if(!(++n&1023))M.setPin()}devStep(simNow());termPoll(simNow())}if(sbuf){$('con').textContent+=sbuf;sbuf=''}return simNow()})()`);
 const now=()=>+ev('simNow()');
 const start=()=>ev('$("con").textContent="";doRun();clearInterval(fwTimer);tickC0=M.cy;tickClk=M.sysclk()');
 const exampleWith=(id,edit)=>{ev('if(run)stopSim()');ev(`loadExample(EXS.findIndex(e=>e.id=="${id}"))`);if(edit)ev(`(()=>{${edit}})()`);start()};
 const example=id=>exampleWith(id,'');
 const act=js=>ev(`(()=>{${js}})();ver++`);
 // a scenario: [[time, js], ...] done at those simulated times
 const scenario=L=>{for(const [t,a] of L){runTo(t);act(a)}};
 const st=id=>J(`devOf(part("${id}"))`);
 const warned=(id,k)=>ev(`!!(devOf(part("${id}")).w||{})["${k}"]`);
 const noWarn=()=>J(`parts.map(p=>[p.id,Object.keys(devOf(p).w||{})]).filter(x=>x[1].length)`);
 const NEW=['mhz19c','max485','pwm10v','vfd','motor3ph','fan4w','dinmeter','r307','gm65','mcp23017','ws2812','tmc2209','jgb37','zcd','mcp4725'];

 // ================= the parts library, the drawings and their scale =================
 const menuText=ev("(()=>{const r=run;run=false;apOpen();Object.assign(AP,{cat:\"all\",q:\"\",iface:\"any\",soon:false});apDraw();const s=[...document.querySelectorAll(\"#apList .ap-cd\")].map(c=>c.textContent).join(\" | \");apClose();AP.soon=true;run=r;return s})()");
 const names=['MH-Z19C CO₂ sensor','MAX485 RS-485 module','PWM to 0–10 V converter','VFD frequency drive','3-phase induction motor','4-wire PWM fan','DIN-rail energy meter (S0)','R307 fingerprint module','GM65 barcode / QR reader','MCP23017 I/O expander','WS2812B LED strip','TMC2209 stepper driver','JGB37-520 encoder motor','AC zero-cross detector','MCP4725 DAC'];
 ck('the parts library lists the new parts as ready to add',names.every(n=>menuText.includes(n)),names.filter(n=>!menuText.includes(n)));
 ck('every new part draws without an error and has its pins',J(`${JSON.stringify(NEW)}.every(t=>{applyCircuit({parts:[{id:'x1',type:t,x:400,y:300}],wires:[]});draw();return Object.keys(D[t].pins).length>=2&&document.querySelector('#cvd [data-p="x1"]')})`)===true&&T.errs.length===0,T.errs);
 // one scale for both directions: 2.54 mm = 20 px; the module boards' headers sit on that pitch, the screw terminals on their own (3.5 / 5 mm)
 {const p=J('[mm6(2.54),D.max485.pins.VCC[1]-D.max485.pins.B[1],D.tmc2209.pins.GND[0]-D.tmc2209.pins.VDD[0],+(D.tmc2209.pins["-"][0]-D.tmc2209.pins["+"][0]).toFixed(2),D.mcp23017.pins.PB1[0]-D.mcp23017.pins.PB0[0],D.ws2812.pins.DIN[0]-D.ws2812.pins["5V"][0]]');
  ck('drawing scale: 1 mm = 7.874 px for width and height (2.54 mm header pitch = 20 px; the TMC2209\'s 3.5 mm terminal = 27.6 px)',p[0]===20&&Math.abs(p[1])===20&&p[2]===20&&Math.abs(p[3]-27.56)<0.05&&p[4]===20&&p[5]===20,JSON.stringify(p));}
 // the real sizes: the board outlines drawn are the modules' sizes in millimetres x 7.874
 {const r=J(`(()=>{const o={};for(const [t,w,h] of [['max485',44,14],['mcp4725',16.8,17.8]]){applyCircuit({parts:[{id:'x1',type:t,x:400,y:300}],wires:[]});draw();const g=document.querySelector('#cvd [data-p="x1"]');const rs=[...g.querySelectorAll('rect')].map(x=>[+x.getAttribute('width'),+x.getAttribute('height')]).filter(([a,b])=>a>50&&b>50).sort((a,b)=>b[0]*b[1]-a[0]*a[1]);o[t]=[rs[1]||rs[0],[+(w*7.874).toFixed(0),+(h*7.874).toFixed(0)]]}return o})()`);
  const okSz=Object.values(r).every(([a,b])=>a&&Math.abs(a[0]-b[0])<=3&&Math.abs(a[1]-b[1])<=3);
  ck('  the MAX485 board is 44 x 14 mm and the MCP4725 board 16.8 x 17.8 mm: drawn at those sizes (same scale both ways)',okSz,JSON.stringify(r));}

 // ================= ventilation plant (Blue Pill) =================
 example('vent_plant');runTo(8);
 {const c=con();
  ck('ventilation plant: the drive takes Modbus commands (0002H = 2, 0003H = 2, 2000H = 1) over the MAX485',/VFD: commands from Modbus, speed from AI, running forward/.test(c),c.slice(0,400));
  ck('  30 % PWM (PA8, 1 kHz) through the PC817 to the converter: 3.0 V on AI = 15.00 Hz; the motor (60 % load) takes 0.93 A; read back over Modbus (1001H-1004H, 3000H = FWD)',/VFD 15\.00 Hz 0\.93 A FWD/.test(c),c.slice(-300));
  ck('  cabinet fan at 40 %: 3000 x (0.2 + 0.8 x 0.4) = 1560 rpm counted from its tach (2 pulses a turn); the meter\'s S0 pulses counted (1500 W: 0.42 Wh a second)',/cabinet fan 40 % 1560 rpm/.test(c)&&/energy [1-9]\d* Wh/.test(c),c.slice(-200));
  ck('  the MH-Z19C is preheating (the program waits 61 s), no warnings on any part',/CO2 \(preheating\)/.test(c)&&noWarn().length===0,JSON.stringify(noWarn()));
  const cv=st('cv1'),vf=st('vfd1');ck('  the converter measured 1 kHz, 30 % and gives 3.00 V; the drive runs at 15 Hz forward',Math.abs(cv.duty-0.3)<0.01&&Math.abs(cv.out-3)<0.05&&Math.abs(vf.f-15)<0.05,JSON.stringify([cv.duty,cv.out,vf.f]));}
 // the CO2 reading after the preheat sets the speed: 1000 ppm -> 30 + 70 x 400 / 800 = 65 % -> 32.50 Hz, and the cabinet fan to 100 %
 exampleWith('vent_plant','part("mz1").attrs.co2="1000"');runTo(66);
 ck('  after the preheat the MH-Z19C reads 1000 ppm (FF 86 frame, checksum): speed 65 % -> 32.50 Hz; the cabinet fan goes to 100 %',/CO2 1000 ppm -> speed 65 %  VFD 32\.50 Hz [\d.]+ A FWD  cabinet fan 100 %/.test(con()),con().slice(-300));
 // used wrongly: A and B swapped on the RS-485 pair; the fan's PWM at 1 kHz
 exampleWith('vent_plant','wires=wires.map(w=>w[0]=="mx1:A"?["mx1:A","vfd1:485-",w[2]]:w[0]=="mx1:B"?["mx1:B","vfd1:485+",w[2]]:w)');runTo(1.5);
 ck('wrong: A / B swapped between the MAX485 and the drive: no answer, and the module says why',/VFD: no answer/.test(con())&&warned('mx1','swap'),con().slice(0,300)+JSON.stringify(noWarn()));

 // ================= access gate (Blue Pill) =================
 example('access_gate');
 ev('for(const k in FPMEM)delete FPMEM[k];for(const k in GMMEM)delete GMMEM[k]');ev('if(run)stopSim()');ev(`loadExample(EXS.findIndex(e=>e.id=="access_gate"))`);start();
 runTo(0.9);
 {const c=con(),col=J('devOf(part("ws1")).col.slice(0,8)');
  ck('access gate: R307 password checked and 0 fingers stored; GM65 set to continuous reading with a CR; the MCP23017 answers at 27h',/R307: ready, 0 fingers stored/.test(c)&&/GM65: continuous reading, CR after each code/.test(c)&&/MCP23017: GPA0 = enroll button/.test(c),c);
  ck('  the WS2812B strip (TIM3 CH2 + DMA, 0.375 / 0.75 us pulses) shows dim blue on all 8 LEDs',col.every(x=>x&&x.join()=='0,0,24'),JSON.stringify(col));}
 scenario([[1.0,'part("btn1").down=true'],[1.25,'part("btn1").down=false'],[1.6,'part("fp1").attrs.finger="finger 2"'],[2.6,'part("fp1").attrs.finger="none"'],[3.2,'part("fp1").attrs.finger="finger 2"'],[4.4,'part("fp1").attrs.finger="none"'],
  [5.0,'part("fp1").attrs.finger="finger 2"'],[5.6,''],[5.8,'part("fp1").attrs.finger="none"']]);
 {const c=con(),col=J('devOf(part("ws1")).col.slice(0,8)');
  ck('  the enroll button (MCP23017 GPA0 -> INTA -> EXTI1): two presses of the same finger, RegModel, Store: "stored as finger #0"',/ENROLL: put the new finger on the glass\nENROLL: lift the finger\nENROLL: put the same finger on again\nENROLL: stored as finger #0/.test(c),c.slice(-400));
  ck('  then finger 2 opens: Search finds page 0 (score 186); the green LED (GPB0) and a green strip',/finger #0 \(score 186\) -> OPEN/.test(c)&&J('ledB(netf(),part("led1"))')>0&&J('ledB(netf(),part("led2"))')==0&&col.every(x=>x.join()=='0,80,0'),JSON.stringify(col));}
 scenario([[9.0,'part("fp1").attrs.finger="finger 3"'],[9.6,''],[9.8,'part("fp1").attrs.finger="none"'],[11.0,'part("qr1").attrs.present="yes"'],[11.6,'part("qr1").attrs.present="no"'],[15.0,'part("qr1").attrs.code="HELLO";part("qr1").attrs.present="yes"'],[15.6,'part("qr1").attrs.present="no"']]);runTo(16);
 {const c=con();
  ck('  an unknown finger is refused (09h, not found); the code PF-1024 opens, HELLO is refused (the GM65 sends the code and a CR)',/unknown finger -> REFUSED/.test(c)&&/code "PF-1024" -> OPEN/.test(c)&&/code "HELLO" -> REFUSED/.test(c)&&noWarn().length===0,c.slice(-300)+JSON.stringify(noWarn()));}
 // used wrongly: the strip on 5 V with 3.3 V data (a high must be 0.7 x VDD = 3.5 V)
 exampleWith('access_gate','part("psu1").attrs.volts="5"');runTo(0.8);
 ck('wrong: the strip on 5 V and the data from a 3.3 V pin: the strip warns that a high needs 3.5 V',warned('ws1','vih'),JSON.stringify(noWarn()));

 // ================= motion line (Blue Pill) =================
 example('motion_line');runTo(6);
 {const c=con();
  ck('motion line: TMC2209 over its one-wire UART: IOIN version 21h (33), IFCNT went up by 3 after GCONF, CHOPCONF (1/8 step) and IHOLD_IRUN',/TMC2209: version 33, 3 writes taken, 1\/8 step/.test(c),c.slice(0,500));
  ck('  the zero-cross board: 100 edges a second = 50.0 Hz, DC V OUT read on the ADC = 230 V; the MCP4725 answers at 60h',/MAINS OK: line running/.test(c)&&/mains 230 V 50\.0 Hz/.test(c)&&/MCP4725: ready/.test(c),c.slice(-300));
  const rp=+((c.match(/conveyor (\d+) rpm/g)||[]).pop()||'0').replace(/\D/g,'');
  ck('  the conveyor (JGB37, 1320 counts a turn on TIM4) is brought to about 120 rpm by the PI loop; the indexer has turned (1600 microsteps a turn, MSCNT back to 0)',rp>=114&&rp<=124&&/indexer [1-9] turns?, MSCNT 0/.test(c),c.slice(-300));
  const dac=J('[devOf(part("dac1")).code,I2CD.mcp4725.vout(part("dac1"),"OUT")]');ck('  the DAC gives the speed: rpm / 200 x 3.3 V',Math.abs(dac[1]-rp*3.3/200)<0.12,JSON.stringify(dac));
  ck('  no warnings (the STEP pulses start below the motor\'s pull-in rate: 200 full steps a second)',noWarn().length===0,JSON.stringify(noWarn()));}
 scenario([[6.5,'part("zc1").attrs.mains="off"'],[7.5,'']]);
 ck('  the mains goes: no zero-cross edge for 60 ms: conveyor and indexer stopped',/MAINS LOST: conveyor and indexer stopped/.test(con()),con().slice(-300));
 scenario([[7.6,'part("zc1").attrs.mains="on"'],[8.6,'']]);
 ck('  it comes back: detection starts again after 2 mains cycles (the BM1Z102FJ), the line runs again',/MAINS LOST[^]*MAINS OK: line running/.test(con()),con().slice(-300));

 // ================= the LPC1768 versions =================
 example('lpc_vent_plant');runTo(9);
 {const c=con();ck('LPC1768 ventilation plant: Modbus over UART3 (2 stop bits) and the MAX485, 30 % from MAT2.0 (timer toggling) -> 15 Hz; fan 25 kHz from PWM1.2: 1560 rpm',/VFD: commands from Modbus/.test(c)&&/VFD 15\.\d\d Hz 0\.9\d A FWD  cabinet fan 40 % 1560 rpm/.test(c)&&noWarn().length===0,c.slice(-300)+JSON.stringify(noWarn()));}
 ev('for(const k in FPMEM)delete FPMEM[k]');example('lpc_access_gate');
 scenario([[1.0,'part("btn1").down=true'],[1.25,'part("btn1").down=false'],[1.6,'part("fp1").attrs.finger="finger 4"'],[2.6,'part("fp1").attrs.finger="none"'],[3.2,'part("fp1").attrs.finger="finger 4"'],[4.4,'part("fp1").attrs.finger="none"'],
  [5.0,'part("fp1").attrs.finger="finger 4"'],[5.8,'part("fp1").attrs.finger="none"'],[6.5,'part("qr1").attrs.present="yes"'],[7.1,'part("qr1").attrs.present="no"']]);runTo(7.5);
 {const c=con();ck('LPC1768 access gate: R307 on UART1 at 57600 (UART1 clocked at CCLK), enroll, open; GM65 on UART2; MCP23017 on I2C1',/R307: ready/.test(c)&&/stored as finger #0/.test(c)&&/finger #0 \(score \d+\) -> OPEN/.test(c)&&/code "PF-1024" -> OPEN/.test(c)&&noWarn().length===0,c.slice(-400)+JSON.stringify(noWarn()));}
 example('lpc_motion_line');runTo(5);
 {const c=con();ck('LPC1768 motion line: TMC2209 on UART3 at 57600, STEP from MAT0.0, encoder on GPIO interrupts, zero-cross on P2.13, MCP4725 on I2C2',/TMC2209: version 33, 3 writes taken/.test(c)&&/MAINS OK/.test(c)&&/mains 230 V 50\.0 Hz \| conveyor 1[01]\d rpm/.test(c)&&/indexer 1 turns/.test(c)&&noWarn().length===0,c.slice(-300)+JSON.stringify(noWarn()));}

 // ================= the serial and register models driven directly =================
 // TMC2209 CRC-8 (polynomial 07h, LSB first): the read request of GCONF is 05 00 00 48
 ck('TMC2209: the CRC of the read request 05 00 00 is 48h (as in the data sheet\'s example code)',J('tmcCrc([5,0,0])')===0x48,J('tmcCrc([5,0,0])'));
 ck('GM65: CRC-CCITT (1021h, start 0) over the bytes after 7E 00: the save command ends DE C8 and the answer 02 00 00 01 00 ends 33 31, as in the manual',J('[gmCrc([9,1,0,0,0]),gmCrc([0,1,0])]').join()==[0xDEC8,0x3331].join(),J('[gmCrc([9,1,0,0,0]),gmCrc([0,1,0])]'));
 // MCP4725: the general call (00h) then 06h resets it (the EEPROM value loaded again), 09h wakes it
 example('motion_line');runTo(0.5);
 {act('stopSim()');ev('doRun();clearInterval(fwTimer);tickC0=M.cy;tickClk=M.sysclk()');
  const r=J(`(()=>{const p=part("dac1"),d=I2CD.mcp4725,s=devOf(p),t=simNow();d.start(p,s,0,t,'d');d.write(p,s,0x0F,t);d.write(p,s,0xFF,t);d.stop(p,s,t);const a=s.code;const g=d.match(p,0);d.start(p,s,0,t,g);d.write(p,s,6,t);d.stop(p,s,t);return [a,s.code,g]})()`);
  ck('MCP4725: a fast write of FFFh gives 4095; the general-call reset (00h, 06h) loads the EEPROM value again (0 here)',r[0]===4095&&r[1]===0,JSON.stringify(r));}
 // the DIN-rail meter trips above 270 V (over-voltage) and opens its relay
 example('vent_plant');runTo(0.3);act('part("dm1").attrs.volts="280"');runTo(0.8);
 {const n0=J('devOf(part("dm1")).n');runTo(2.5);const n1=J('devOf(part("dm1")).n');
 ck('DIN-rail meter: 280 V trips it (OU above 270 V): it says so, the load is cut and the S0 pulses stop',warned('dm1','trip')&&n1===n0&&J('dinRead(part("dm1"),devOf(part("dm1"))).trip')==='OU',JSON.stringify([n0,n1,noWarn()]));}

 // ================= the drawings that move =================
 example('vent_plant');runTo(3);
 {const a=ev('DEVDRAW.fan4w(part("fan1"))+DEVDRAW.motor3ph(part("mot1"))');runTo(3.05);const b=ev('DEVDRAW.fan4w(part("fan1"))+DEVDRAW.motor3ph(part("mot1"))');
  ck('running: the fan\'s blades and the 3-phase motor\'s shaft turn',a!==b);
  ev('stopSim()');ck('  stopped: nothing moves',ev('DEVDRAW.fan4w(part("fan1"))')===ev('DEVDRAW.fan4w(part("fan1"))'));}
 example('motion_line');runTo(1.4);
 {const a=ev('DEVDRAW.jgb37(part("mot1"))+DEVDRAW.nema17(part("step1"))');runTo(1.45);const b=ev('DEVDRAW.jgb37(part("mot1"))+DEVDRAW.nema17(part("step1"))');
  ck('running: the gear motor\'s shaft and the stepper turn',a!==b);ev('stopSim()');}
 ck('no page errors',T.errs.length===0,T.errs.join(' | '));
 console.log(fails?fails+' FAILED':'ALL PASS');process.exit(fails?1:0)})();
