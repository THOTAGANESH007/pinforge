// Parts group 2 (16 Dec 2026), from the PinForge parts list. Each part is run by its examples (real firmware on both boards) in the page, and its
// behaviour is checked against the module's data: what it does when used right and what goes wrong when it is used wrongly.
const {load}=require('./harness');
let fails=0;const ck=(n,c,x)=>{console.log((c?'PASS ':'FAIL ')+n+(c?'':'   got '+String(x).slice(0,300)));if(!c)fails++};
(async()=>{
 const T=await load();const ev=s=>T.ev(s),J=s=>JSON.parse(T.ev('JSON.stringify('+s+')'));
 const con=()=>ev('$("con").textContent');
 // as fwTick does: time kept with the clock in use now (a program may switch to the PLL), button bounce, the chip samples its input pins (GPIO interrupt
 // edges) at the start and every 1024 instructions, then parts and the Serial Monitor
 const runFor=s=>ev(`(()=>{simT=simNow();tickC0=M.cy;tickClk=M.sysclk();const end=simNow()+${s};btnTick();M.setPin();let n=0;while(simNow()<end&&!M.halted){M.step();if(!(++n&1023))M.setPin()}devStep(simNow());termPoll(simNow());if(sbuf){$('con').textContent+=sbuf;sbuf=''}return simNow()})()`);
 // load an example as a user does, run it without the page's timer (the test drives the clock)
 const example=id=>{ev('if(run)stopSim()');ev(`loadExample(EXS.findIndex(e=>e.id=="${id}"))`);ev('$("con").textContent="";doRun();clearInterval(fwTimer);tickC0=M.cy;tickClk=M.sysclk()')};
 const act=(id,a)=>ev(`I2CD[part("${id}").type].act(part("${id}"),devOf(part("${id}")),"${a}")`);
 const setA=(id,k,v)=>ev(`(()=>{const t=part("${id}");(t.attrs=t.attrs||{})["${k}"]="${v}";ver++;if(M&&M.setPin)M.setPin()})()`);
 const lv=n=>ev(`lvl("${n}")`);
 // a test program from tests/fw/out on a board with a circuit: R.w(symbol, i) reads word i of a global of the program
 const fwLoad=(board,fw,circ)=>{const fs=require('fs'),path=require('path'),cp=require('child_process'),out=path.join(__dirname,'fw/out/'+fw),nm=cp.execSync('arm-none-eabi-nm '+out+'.elf').toString(),
   sym=x=>parseInt(nm.match(new RegExp('^([0-9a-f]+) \\w '+x+'$','m'))[1],16);
  ev('if(run)stopSim()');ev(`setBoard("${board}")`);ev(`applyCircuit(${JSON.stringify(circ)})`);const b=fs.readFileSync(out+'.bin');
  ev(`(()=>{const im=parseFw(b64("${b.toString('base64')}"));setFw({name:"${fw}.bin",bytes:im,src:null,dirty:false,used:${b.length}})})()`);
  ev('$("con").textContent="";doRun();clearInterval(fwTimer);tickC0=M.cy;tickClk=M.sysclk()');runFor(0.002);   // RAM is random at power-up: let the start-up code clear it first
  return{w:(x,i)=>ev(`M.rd(${sym(x)+(i||0)*4},4)>>>0`),sym}};
 const menuText=ev("(()=>{const r=run;run=false;apOpen();Object.assign(AP,{cat:\"all\",q:\"\",iface:\"any\",soon:false});apDraw();const s=[...document.querySelectorAll(\"#apList .ap-cd\")].map(c=>c.textContent).join(\" | \");apClose();AP.soon=true;run=r;return s})()");   // the ready parts' cards in the parts library

 // ================= IR obstacle sensor =================
 ck('the parts library lists the IR obstacle sensor',/IR obstacle sensor/.test(menuText),menuText.slice(-300));
 example('irobst_counter');runFor(0.3);
 ck('Blue Pill example: banner on USART1, OUT high with nothing in front, on-board LED off',/IR obstacle counter on PA0/.test(con())&&lv('ir1:OUT')===1&&J('S.PC13.o')===1,con()+' OUT '+lv('ir1:OUT'));
 act('ir1','pass');runFor(0.05);
 ck('  "Pass an object": OUT goes low, the LED (PC13, active low) lights',lv('ir1:OUT')===0&&J('S.PC13.o')===0,lv('ir1:OUT')+' '+J('S.PC13'));
 runFor(0.3);
 ck('  0.2 s later the object has gone: OUT high again, EXTI0 counted one object',lv('ir1:OUT')===1&&/objects: 1\r?\n/.test(con()),con());
 for(let i=0;i<3;i++){act('ir1','pass');runFor(0.3)}
 ck('  three more objects: objects: 4',/objects: 4\r?\n/.test(con())&&!/objects: 5/.test(con()),con().slice(-120));
 setA('ir1','object','yes');setA('ir1','distance','20');setA('ir1','range','15');runFor(0.01);
 ck('range: a white object at 20 cm with the trimmer at 15 cm is not seen',lv('ir1:OUT')===1);
 setA('ir1','range','25');runFor(0.01);ck('  trimmer turned up to 25 cm: seen (OUT low)',lv('ir1:OUT')===0);
 setA('ir1','surface','grey');runFor(0.01);ck('  a grey object at 20 cm is not seen (grey reflects about half as much: range 12.5 cm)',lv('ir1:OUT')===1);
 setA('ir1','surface','black');setA('ir1','distance','5');setA('ir1','range','30');runFor(0.01);
 ck('  a black object at 5 cm is not seen even at the 30 cm setting (black reflects little IR)',lv('ir1:OUT')===1);
 setA('ir1','distance','3');runFor(0.01);ck('  ... at 3 cm it is',lv('ir1:OUT')===0);
 setA('ir1','object','no');setA('ir1','surface','white');setA('ir1','range','15');runFor(0.01);
 ck('sensor drawing: power LED on, obstacle LED off, no damage tag',/#ff3b30/.test(ev('DEVDRAW.irobst(part("ir1"))'))&&!/#3dff6e/.test(ev('DEVDRAW.irobst(part("ir1"))')));
 // wrong wiring: no supply -> OUT not driven; 5 V supply -> OUT is a 5 V high through 10 k on PA0 (not 5 V tolerant): a note, no damage (current-limited)
 ev('if(run)stopSim()');ev(`applyCircuit({parts:[{id:"ir1",type:"irobst",x:300,y:340,rot:1,attrs:{object:"no",distance:"10",surface:"white",range:"15"}}],wires:[["ir1:GND","bluepill:GND.3","black"],["ir1:OUT","bluepill:PA0","green"]]})`);
 ev('$("con").textContent="";doRun();clearInterval(fwTimer);tickC0=M.cy;tickClk=M.sysclk()');runFor(0.05);
 ck('without VCC the module does not drive OUT (floating)',lv('ir1:OUT')===null,lv('ir1:OUT'));ev('stopSim()');
 ev(`applyCircuit({parts:[{id:"ir1",type:"irobst",x:300,y:340,rot:1,attrs:{object:"no",distance:"10",surface:"white",range:"15"}}],wires:[["ir1:VCC","bluepill:5V","red"],["ir1:GND","bluepill:GND.3","black"],["ir1:OUT","bluepill:PA0","green"]]})`);
 ev('$("con").textContent="";doRun();clearInterval(fwTimer);tickC0=M.cy;tickClk=M.sysclk()');runFor(0.2);
 ck('VCC on 5 V: OUT idles at 5 V through the 10 k pull-up on PA0, which is not 5 V tolerant: a note, but the board is not damaged (current-limited)',!/board damaged/.test(con())&&/PA0/.test(con())&&!J('M.halted'),con().slice(-400));

 example('lpc_irobst');runFor(0.3);
 ck('LPC1768 example: banner on UART0, OUT high',/IR obstacle counter on P2\.11/.test(con())&&lv('ir1:OUT')===1,con());
 act('ir1','pass');runFor(0.05);ck('  "Pass an object": OUT low, the program sees it',lv('ir1:OUT')===0&&/object in front/.test(con()),con());
 runFor(0.3);ck('  the GPIO interrupt counted one object, then "clear"',/objects: 1\r?\n/.test(con())&&/clear/.test(con()),con());
 act('ir1','pass');runFor(0.3);act('ir1','pass');runFor(0.3);ck('  two more: objects: 3',/objects: 3\r?\n/.test(con()),con().slice(-100));


 // ================= EC11 rotary encoder =================
 ck('the parts library lists the EC11 rotary encoder',/Rotary encoder \(EC11\)/.test(menuText));
 // the (S1, S2) levels during a slow click, sampled every 2 ms; a state counts once it has held 10 ms (bounce left out)
 const cycle=(id,a)=>{setA(id,'speed','1');act(id,a);const seen=[];let cur=null,since=0;
  for(let i=0;i<650;i++){runFor(0.002);const v=''+lv(id+':S1')+lv(id+':S2');if(v!==cur){cur=v;since=0}else if(++since===5&&seen[seen.length-1]!==v)seen.push(v)}setA(id,'speed','8');return seen.join(' ')};
 example('ec11_encoder');runFor(0.2);
 ck('Blue Pill example: banner, both outputs high at rest, KEY not driven by the module (no pull-up on it)',/EC11 on PA0 \/ PA1/.test(con())&&lv('enc1:S1')===1&&lv('enc1:S2')===1&&lv('enc1:KEY')===null,con()+lv('enc1:KEY'));
 ck('  one clockwise click is a full cycle with S1 leading: 11 01 00 10 11',cycle('enc1','cw1')==='11 01 00 10 11',cycle);
 ck('  anticlockwise: S2 leads: 11 10 00 01 11',cycle('enc1','ccw1')==='11 10 00 01 11');
 ev('$("con").textContent=""');act('enc1','cw1');runFor(0.4);
 ck('  TIM2 encoder mode counts one click (4 counts) with the contacts bouncing',/position: 1\r?\n/.test(con())&&!/position: 2/.test(con()),con());
 act('enc1','cw10');runFor(1.6);ck('  10 more clicks at 8 a second: position 11',/position: 11\r?\n/.test(con()),con().slice(-80));
 act('enc1','ccw1');act('enc1','ccw1');act('enc1','ccw1');runFor(0.6);ck('  3 back: position 8',/position: 8\r?\n/.test(con().slice(-14)),con().slice(-60));
 ck('  the knob is drawn turned by 8 clicks of 20 (144°)',/rotate\(144\.0 40 -70\)/.test(ev('DEVDRAW.ec11(part("enc1"))')));
 act('enc1','press');runFor(0.4);ck('  Press: KEY pulls PA2 low (its pull-up on), the program sets the position to 0',/KEY: position set to 0/.test(con()),con().slice(-80));
 act('enc1','cw1');runFor(0.4);ck('  and counts from there: position 1',/position: 1\r?\n$/.test(con()),con().slice(-40));
 // the contacts' chatter after each edge, timed exactly (every instruction): Alps EC11E allows 3 ms
 {const r=J(`(()=>{const p=part("enc1"),st=devOf(p);p.attrs.speed="1";I2CD.ec11.act(p,st,"cw1");const ev=[];let a=st.a,b=st.b;const end=simNow()+1.1;
   let n=0;while(simNow()<end&&!M.halted){M.step();if(!(++n&1023))M.setPin();if(st.a!==a||st.b!==b){ev.push(simNow());a=st.a;b=st.b}}p.attrs.speed="8";return ev})()`);
  const bursts=[];for(const t of r){const B=bursts[bursts.length-1];if(B&&t-B[B.length-1]<0.05)B.push(t);else bursts.push([t])}
  const longest=Math.max(...bursts.map(B=>B[B.length-1]-B[0]));
  ck('  one slow click: 4 contact changes, each with its chatter over within 3 ms (data sheet: chattering 3 ms max), some of them bouncing',bursts.length===4&&longest<=0.003&&bursts.some(B=>B.length>1),JSON.stringify(bursts.map(B=>[B.length,+((B[B.length-1]-B[0])*1e3).toFixed(2)])));}
 setA('enc1','detents','30');ck('30-detent version: one click is half a cycle (15 pulses a turn): 11 01 00',cycle('enc1','cw1')==='11 01 00');
 ck('  the next click finishes the cycle: 00 10 11',cycle('enc1','cw1')==='00 10 11');setA('enc1','detents','20');
 example('lpc_ec11');runFor(0.2);
 ck('LPC1768 example: banner',/EC11 on P2\.13 \/ P2\.12/.test(con()),con());
 act('enc1','cw1');act('enc1','cw1');runFor(0.6);ck('  GPIO interrupts + state table: 2 clicks clockwise = position 2 (bounce cancels out)',/position: 2\r?\n$/.test(con()),con());
 act('enc1','ccw10');runFor(1.6);ck('  10 anticlockwise: position -8',/position: -8\r?\n$/.test(con()),con().slice(-80));
 act('enc1','press');runFor(0.4);ck('  Press: position set to 0',/KEY: position set to 0/.test(con()),con().slice(-60));


 // ================= YF-S201 flow sensor =================
 ck('the parts library lists the YF-S201 flow sensor',/YF-S201/.test(menuText));
 const lastFlow=()=>{const m=[...con().matchAll(/flow (\d+\.\d) L\/min, total (\d+\.\d+) L/g)];return m.length?[+m[m.length-1][1],+m[m.length-1][2]]:[null,null]};
 example('flow_meter');runFor(2.05);
 ck('Blue Pill example: 12 L/min -> 90 pulses a second, TIM4 (external clock mode 1 on PB6) counts them: about 12.0 L/min',Math.abs(lastFlow()[0]-12)<=0.3,con().slice(-120));
 {const n0=J('devOf(part("flow1")).n');runFor(1.0);const n1=J('devOf(part("flow1")).n');ck('  the sensor itself at 12 L/min: 90.2 pulses a second (the maker\'s table; = 7.5 x 12) (90 +-1 in one second)',Math.abs(n1-n0-90)<=1,n1-n0);}
 setA('flow1','flow','6');runFor(0.2);{const n0=J('devOf(part("flow1")).n');runFor(1.0);const n1=J('devOf(part("flow1")).n');ck('  at 6 L/min: 49.3 pulses a second, as in the maker\'s table (not 45 = 7.5 x 6)',Math.abs(n1-n0-49.3)<=1,n1-n0);}
 setA('flow1','flow','12');
 setA('flow1','flow','30');runFor(2.05);ck('  30 L/min (the top of the range): 225 pulses a second, about 30.0',Math.abs(lastFlow()[0]-30)<=0.6,con().slice(-80));
 setA('flow1','flow','0.6');runFor(2.05);ck('  below about 1 L/min the turbine does not turn: 0.0 L/min',lastFlow()[0]===0,con().slice(-80));
 {const tot=lastFlow()[1];ck('  the total follows the pulses: 12 L/min for about 3 s, 6 for 1.2 s and 30 for 2 s = about 1.7 L',tot>1.6&&tot<1.85,tot);}
 setA('flow1','flow','35');runFor(1.0);ck('  above 30 L/min it still pulses, with a note that it is outside the rated range',/flow1 \(YF-S201\): 35 L\/min is above the rated 30 L\/min/.test(con()),con().slice(-200));
 ev('if(run)stopSim()');ev(`applyCircuit({parts:[{id:"flow1",type:"yfs201",x:-260,y:520,attrs:{flow:"12"}}],wires:[["flow1:VCC","bluepill:3V3.1","red"],["flow1:GND","bluepill:GND.1","black"],["flow1:OUT","bluepill:PB6","yellow"]]})`);
 ev('$("con").textContent="";doRun();clearInterval(fwTimer);tickC0=M.cy;tickClk=M.sysclk()');runFor(2.05);
 ck('on 3.3 V the sensor gives no pulses, and a note says it needs 4.5 V',lastFlow()[0]===0&&/needs at least 4\.5 V/.test(con()),con().slice(-300));
 example('lpc_flow');runFor(2.05);
 ck('LPC1768 example (5 V supply part, Timer2 counter mode on CAP2.0 = P0.4): about 12.0 L/min',/flow meter on P0\.4/.test(con())&&Math.abs(lastFlow()[0]-12)<=0.3,con().slice(-160));
 setA('flow1','flow','4.5');runFor(2.05);ck('  4.5 L/min: the maker\'s table gives 36.7 pulses a second, so a program using / 7.5 shows about 4.9 (8 % high, as a real one: calibrate)',Math.abs(lastFlow()[0]-4.89)<=0.2,con().slice(-80));


 // ================= DS18B20 probe (1-Wire) =================
 ck('the parts library lists the DS18B20 probe',/DS18B20/.test(menuText));
 example('ds18b20_temp');runFor(2.4);
 ck('Blue Pill example (1-Wire in software on PB11, 4.7 k pull-up): the ROM code starts with the family code 28h and its CRC checks',/ROM 28[0-9A-F]{14} \(CRC ok\)/.test(con()),con());
 ck('  temperature 22.5000 C',/temperature 22\.5000 C/.test(con()),con());
 setA('ds1','temperature','-10.125');runFor(1.6);ck('  set to -10.125 C: the next reading is -10.1250 C',/temperature -10\.1250 C\r?\n$/.test(con()),con().slice(-60));
 example('lpc_ds18b20');runFor(2.4);ck('LPC1768 example (P0.9, direction switching as open drain): ROM and 22.5000 C',/ROM 28[0-9A-F]{14} \(CRC ok\)/.test(con())&&/temperature 22\.5000 C/.test(con()),con());
 // the data-sheet rules, with a test program (tests/fw/bp/bp_ow.c)
 {const fs=require('fs'),path=require('path'),cp=require('child_process'),out=n=>path.join(__dirname,'fw/out/'+n);
  const sym=(n,name)=>parseInt(cp.execSync('arm-none-eabi-nm '+out(n)+'.elf').toString().match(new RegExp('^([0-9a-f]+) \\w '+name+'$','m'))[1],16);
  const owRun=(fw,circ,secs)=>{ev('if(run)stopSim()');ev(`setBoard("bluepill")`);ev(`applyCircuit(${JSON.stringify(circ)})`);const b=fs.readFileSync(out(fw)+'.bin');
   ev(`(()=>{const im=parseFw(b64("${b.toString('base64')}"));setFw({name:"${fw}.bin",bytes:im,src:null,dirty:false,used:${b.length}})})()`);
   ev('$("con").textContent="";doRun();clearInterval(fwTimer);tickC0=M.cy;tickClk=M.sysclk()');const R=sym(fw,'res');
   for(let k=0;k<Math.ceil(secs/0.1);k++){runFor(0.1);if(ev(`M.rd(${R+60},4)>>>0`)==99)break}return i=>ev(`M.rd(${R+i*4},4)>>>0`)};
  const probe=(id,x,T,vcc)=>({id,type:'ds18b20',x,y:320,attrs:{temperature:T}});
  const circ=(extra,par)=>({parts:[probe('ds1',420,'22.5625'),{id:'res1',type:'res',x:260,y:220,attrs:{value:'4700'}},...extra],
   wires:[['ds1:VCC',par?'bluepill:GND.2':'bluepill:3V3.2'],['ds1:GND','bluepill:GND.3'],['ds1:DQ','bluepill:PB11'],['res1:1','bluepill:3V3.2'],['res1:2','ds1:DQ'],
    ...extra.flatMap(q=>[[q.id+':VCC','bluepill:3V3.2'],[q.id+':GND','bluepill:GND.3'],[q.id+':DQ','ds1:DQ']])].map(w=>[...w,'green'])});
  let r=owRun('bp_ow',circ([]),5);
  ck('test program finished',r(15)==99,r(15));
  ck('  a 300 us low is not a reset: no presence pulse (data sheet: at least 480 us), with a note',r(0)==0&&/held low for 30\d us: too long for a time slot/.test(con()),r(0)+con().slice(-300));
  ck('  a 500 us reset: presence pulse',r(1)==1);
  ck('  READ POWER SUPPLY (B4h) with VDD wired: 1',r(2)==1);
  ck('  before any conversion the scratchpad holds +85 C (0550h), configuration 7Fh (12 bits), and its CRC checks',r(3)==0x0550&&r(4)==0x7F&&r(5)==1,[r(3).toString(16),r(4).toString(16),r(5)]);
  ck('  WRITE SCRATCHPAD 9 bits: configuration reads back 1Fh',r(6)==0x1F,r(6).toString(16));
  // the program polls with a read slot and a 1 ms wait: 1.067 ms a poll
  ck('  9-bit conversion: done after about 88 polls = 93.75 ms (data sheet maximum), and 22.5625 C reads 22.5 (0168h: the 3 low bits are not converted)',Math.abs(r(7)*1.067-93.75)<=3&&r(8)==0x0168,r(7)+' polls '+r(8).toString(16));
  ck('  12-bit: 750 ms (about 703 polls) and 22.5625 C exactly (0169h)',Math.abs(r(9)*1.067-750)<=10&&r(10)==0x0169,r(9)+' polls '+r(10).toString(16));
  ck('  write-1 slots held 40 us low read as 0s: SKIP ROM is lost, nothing answers (FFh), and a note names the 15 us / 60 us rule',r(11)==0xFF&&/a write slot held DQ low for 4\d\.\d us/.test(con()),r(11).toString(16));
  ck('  COPY SCRATCHPAD then RECALL E2: TH comes back from the EEPROM (33h written, 20h recalled)',r(12)==0x33&&r(13)==0x20,[r(12),r(13)]);
  ck('  SEARCH ROM finds the one probe, with a valid CRC, the same code as READ ROM, and MATCH ROM selects it',r(14)==1&&r(16)==1&&r(18)==1&&r(19)==0x0169,[r(14),r(16),r(18),r(19).toString(16)]);
  ck('  alarm flag (data sheet: only whole degrees are compared, T <= TL or T >= TH): 22.5 C with TH 22 alarms, with TH 23 not, with TL 22 alarms',r(22)==1&&r(23)==0&&r(24)==1,[r(22),r(23),r(24)]);
  r=owRun('bp_ow',circ([probe('ds2',560,'30')]),6);
  ck('two probes on one wire: SEARCH ROM finds both (wired-AND bus), both codes valid',r(14)==2&&r(16)==1&&r(17)==1,[r(14),r(16),r(17)]);
  r=owRun('bp_ow_par',circ([],true),4);
  ck('parasite power (VDD on GND): READ POWER SUPPLY answers 0',r(15)==99&&r(2)==0,r(2));
  ck('  a conversion with only the 4.7 k resistor: the read slots cannot show it (parasite: they read 1 at once), the program reads the power-up 85 C, and a note asks for the strong pull-up (read after 750 ms it is 07FFh: e2e_sensor_libs)',r(20)==0x0550&&/needs a strong pull-up during a conversion/.test(con()),r(20).toString(16));
  ck('  with DQ driven high during the conversion: 22.5625 C',r(21)==0x0169,r(21).toString(16));
  ck('  COPY SCRATCHPAD without the strong pull-up: the EEPROM keeps its old TH (4Bh), and a note says so',r(25)==0x4B&&/while Copy Scratchpad \(48h\) writes the EEPROM/.test(con()),r(25).toString(16));
  ck('  with DQ driven high for the 10 ms: TH 66h is saved and comes back with RECALL E2',r(26)==0x66,r(26).toString(16));
  ck('  a 500 us reset keeps the scratchpad (TH 77h); a reset held 1000 us restarts the probe (data sheet note 13): TH 66h from the EEPROM and +85 C, with a note',r(29)==0x77&&r(27)==0x66&&r(28)==0x0550&&/can run out of power and restart \(data sheet, note 13\)/.test(con()),[r(29),r(27),r(28)].map(v=>v.toString(16)));
  setA("ds1","temperature","110");runFor(0.05);
  ck('  parasite power at 110 C: a note says the data sheet does not recommend it above +100 C',/parasite power above \+100 °C is not recommended/.test(con()),con().slice(-200));
  ev('if(run)stopSim()');ev(`applyCircuit(${JSON.stringify({parts:[probe('ds1',420,'22.5')],wires:[['ds1:VCC','bluepill:3V3.2','red'],['ds1:GND','bluepill:GND.3','black'],['ds1:DQ','bluepill:PB11','yellow']]})})`);
  ev(`(()=>{const e=EXS.find(e=>e.id=="ds18b20_temp");const im=parseFw(b64(e.b64));setFw({name:"x.bin",bytes:im,src:null,dirty:false,used:im.length})})()`);
  ev('$("con").textContent="";doRun();clearInterval(fwTimer);tickC0=M.cy;tickClk=M.sysclk()');runFor(1.5);
  ck('without the 4.7 k pull-up the example does not read a temperature, and a note asks for the resistor',!/temperature 22\.5/.test(con())&&/DQ has no pull-up/.test(con()),con().slice(-300));}

 // the maker's own code: Dallas Semiconductor's "Public Domain 1-Wire Net Functions" kit (tests/fw/maker/dallas1w) on both boards: its search
 // (owFirst / owNext), MATCH ROM (owAccess), owVerify, ALARM SEARCH, CRC and its bit-banged reset / bit / byte code from the DS87C520 port
 {const dal=(B,fw,dq,v3,g)=>{
   const R=fwLoad(B,fw,{parts:[{id:'ds1',type:'ds18b20',x:420,y:320,attrs:{temperature:'22.5625'}},{id:'ds2',type:'ds18b20',x:560,y:320,attrs:{temperature:'30'}},{id:'res1',type:'res',x:260,y:220,attrs:{value:'4700'}}],
    wires:[['ds1:VCC',B+':'+v3],['ds1:GND',B+':'+g],['ds1:DQ',B+':'+dq],['ds2:VCC',B+':'+v3],['ds2:GND',B+':'+g],['ds2:DQ','ds1:DQ'],['res1:1',B+':'+v3],['res1:2','ds1:DQ']].map(w=>[...w,'green'])});
   for(let k=0;k<60&&R.w('res',15)!=99;k++)runFor(0.1);
   const r=i=>R.w('res',i),rom=id=>J(`dsRom(part("${id}"))`),w4=(b,o)=>((b[o]|b[o+1]<<8|b[o+2]<<16|b[o+3]<<24)>>>0);
   const want={ds1:{rom:rom('ds1'),raw:0x0169},ds2:{rom:rom('ds2'),raw:0x01E0}};
   const dev=[0,1].map(i=>{const d={lo:r(1+i*4),hi:r(2+i*4),t:r(3+i*4),ver:r(4+i*4)};d.id=(Object.entries(want).find(([k,v])=>w4(v.rom,0)==d.lo&&w4(v.rom,4)==d.hi)||[null])[0];return d});
   return{done:r(15),n:r(0),dev,alarmN:r(9),alarmIsDs2:r(10)==w4(want.ds2.rom,0),polls:r(11),want,notes:con()}};
  const okAll=a=>a.done==99&&a.n==2&&a.dev[0].id&&a.dev[1].id&&a.dev[0].id!=a.dev[1].id;
  const okT=a=>a.dev.every(d=>d.t==((1<<16)|a.want[d.id].raw)&&d.ver==1);
  let a=dal('bluepill','bp_ds_dallas','PB0','3V3.1','GND.1');
  ck('Dallas\'s 1-Wire kit on the Blue Pill (DQ PB0, 72 MHz): its search finds both probes on one wire, with the model\'s ROM codes (CRC checked by owNext)',okAll(a),JSON.stringify(a).slice(0,600));
  ck('  MATCH ROM (owAccess) + CONVERT T + READ SCRATCHPAD: 22.5625 C (0169h) and 30 C (01E0h), CRC good; owVerify finds each probe',okT(a),JSON.stringify(a.dev));
  ck('  the 12-bit conversion is done after about 750 ms of read slots (data sheet maximum)',a.polls>=650&&a.polls<=760,a.polls);
  ck('  TH 25 C, TL 10 C, a conversion, then ALARM SEARCH (owFirst with alarm_only): only the 30 C probe answers; no DS18B20 timing notes',a.alarmN==1&&a.alarmIsDs2&&!/\(DS18B20\)/.test(a.notes),[a.alarmN,a.alarmIsDs2,a.notes.slice(-300)]);
  a=dal('lpc1768','t_ds_dallas','P2.0','3V3.1','GND.1');
  ck('  the same kit on the LPC1768 (DQ P2.0, open drain through PINMODE_OD2, 100 MHz; the Dallas file used exactly as it is): both probes, both temperatures, the alarm search, no notes',okAll(a)&&okT(a)&&a.alarmN==1&&a.alarmIsDs2&&!/\(DS18B20\)/.test(a.notes),JSON.stringify(a).slice(0,700));}

 // ================= HX711 + load cell =================
 ck('the parts library lists the HX711 and the load cell',/HX711/.test(menuText)&&/Load cell/.test(menuText));
 const lastKg=()=>{const m=[...con().matchAll(/weight (-?\d+\.\d{3}) kg/g)];return m.length?+m[m.length-1][1]:null};
 example('hx711_scale');runFor(1.7);
 ck('Blue Pill example: tares, then reads 0.000 kg with nothing on the cell',/ready/.test(con())&&Math.abs(lastKg())<=0.003,con().slice(-120));
 {const raw=J('devOf(part("hx1")).data');ck('  with nothing on it the reading is not 0 counts (the cell\'s zero balance and the HX711\'s input offset, hence the tare)',Math.abs(((raw<<8)>>8))>1000,raw);}
 setA('lc1','weight','12.5');runFor(0.35);ck('  12.5 kg on the cell: 12.500 kg (+-3 g of noise)',Math.abs(lastKg()-12.5)<=0.003,con().slice(-60));
 {const n0=(con().match(/weight /g)||[]).length;runFor(1.0);const n1=(con().match(/weight /g)||[]).length;ck('  10 readings a second (RATE low on the module)',n1-n0>=9&&n1-n0<=11,n1-n0);}
 setA('lc1','weight','-2');runFor(0.35);ck('  pulled upwards by 2 kg: -2.000 kg (two\'s complement)',Math.abs(lastKg()+2)<=0.003,con().slice(-40));
 setA('lc1','weight','50');runFor(0.35);ck('  the rated 50 kg: 50.000 kg',Math.abs(lastKg()-50)<=0.005,con().slice(-40));
 {const n0=(con().match(/weight /g)||[]).length;ev('(()=>{const st=devOf(part("hx1"));st.sh=27})()');runFor(0.3);const n1=(con().match(/weight /g)||[]).length;runFor(0.2);
 ck('  27 pulses after a reading choose gain 64: no reading for the 400 ms settling time (data sheet), then half the counts, so the program (made for gain 128) shows about 25 kg',n1-n0<=1&&/weight 2[45]\.\d{3} kg/.test(con().slice(-80)),[n0,n1]+con().slice(-80));}
 runFor(0.55);ck('  its next 25 pulses go back to gain 128 (again after 400 ms): 50.000 kg',Math.abs(lastKg()-50)<=0.005,con().slice(-40));
 ck('  E+ is about 3.15 V on a 3.3 V supply (S8550 regulator out of headroom)',Math.abs(J('I2CD.hx711.avdd(part("hx1"))')-3.15)<0.01);
 // SCK held high for more than 60 us: the chip powers down; SCK low again resets it (the program's next reading comes after the 400 ms settling)
 // force it between two readings (the program then only polls DT and leaves SCK alone)
 for(let k=0;k<200&&!(J('devOf(part("hx1")).sh')===25&&!J('devOf(part("hx1")).ready'));k++)runFor(0.001);runFor(0.005);
 ev('(()=>{S.PB9.o=1;ver++;devStep(simNow())})()');runFor(0.0002);
 ck('SCK held high 200 us: the HX711 powers down, with a note to keep pulses short',J('devOf(part("hx1")).down')===1&&/SCK stayed high for more than 60 us/.test(con()),con().slice(-200));
 ev('(()=>{S.PB9.o=0;ver++;devStep(simNow())})()');{const n0=(con().match(/weight /g)||[]).length;runFor(0.35);const n1=(con().match(/weight /g)||[]).length;runFor(0.25);const n2=(con().match(/weight /g)||[]).length;
  ck('  SCK low again: it resets and needs 400 ms to settle before the next reading',n1===n0&&n2>n1&&J('devOf(part("hx1")).down')===0,[n0,n1,n2]);}
 setA('lc1','weight','70');runFor(0.2);ck('load cell at 70 kg (140 % of 50 kg): a note about the safe overload (120 %, TAL220B data sheet)',/lc1 \(load cell\): 70 kg is more than 120 %/.test(con())&&!J('!!devOf(part("lc1")).burnt'),con().slice(-200));
 setA('lc1','weight','80');runFor(0.2);ck('  80 kg (160 %, above the 150 % ultimate overload): ruined for the run',J('devOf(part("lc1")).burnt')===true&&/bent for good/.test(con()));
 ev('if(run)stopSim()');ev(`loadExample(EXS.findIndex(e=>e.id=="hx711_scale"))`);
 ev(`(()=>{const w=wires.find(w=>w[0]=="lc1:A-");w[0]="lc1:A+";const v=wires.find(w=>w[0]=="lc1:A+"&&w[1]=="hx1:A+");v[0]="lc1:A-";ver++})()`);
 ev('$("con").textContent="";doRun();clearInterval(fwTimer);tickC0=M.cy;tickClk=M.sysclk()');runFor(1.7);setA('lc1','weight','10');runFor(0.35);
 ck('green and white swapped (A+ / A-): the weight reads negative (-10.000 kg)',Math.abs(lastKg()+10)<=0.003,con().slice(-60));
 example('lpc_hx711');runFor(1.7);setA('lc1','weight','3.25');runFor(0.35);
 ck('LPC1768 example: tares, then 3.250 kg',/ready/.test(con())&&Math.abs(lastKg()-3.25)<=0.003,con().slice(-80));
 // the maker's own code: Avia's "Reference Driver (C)" from the HX711 data sheet, unchanged (tests/fw/maker/avia_hx711.c), on both boards
 {const avia=(board,fw,sck,dt,v3,g)=>{const B=board=='bluepill'?'bluepill':'lpc1768';
   const R=fwLoad(board,fw,{parts:[{id:'hx1',type:'hx711',x:-220,y:320,attrs:{rate:'10'}},{id:'lc1',type:'loadcell',x:-280,y:320,attrs:{weight:'0',capacity:'50',sens:'1.0'}}],
    wires:[['hx1:VCC',B+':'+v3,'red'],['hx1:GND',B+':'+g,'black'],['hx1:SCK',B+':'+sck,'orange'],['hx1:DT',B+':'+dt,'blue'],['lc1:E+','hx1:E+','red'],['lc1:E-','hx1:E-','black'],['lc1:A-','hx1:A-','white'],['lc1:A+','hx1:A+','green']]});
   const n=()=>R.w('n'),r=i=>R.w('res',i),want=()=>J('(()=>{const p=part("hx1"),v=hxBridge(p),fs=0.5*I2CD.hx711.avdd(p)/128;return Math.round((v.A+I2CD.hx711.off(p,{gain:128,ch:"A"}))/fs*8388608)})()');
   for(let k=0;k<40&&n()<3;k++)runFor(0.05);const w0=want(),c0=[1,2].map(i=>(r(i)^0x800000)<<8>>8);
   setA('lc1','weight','25');for(let k=0;k<40&&n()<7;k++)runFor(0.05);const w1=want(),c1=[5,6].map(i=>(r(i)^0x800000)<<8>>8);
   return{w0,c0,w1,c1,notes:con()}};
  let a=avia('bluepill','bp_hx711_avia','PB0','PB8','3V3.1','GND.1');
  ck('Avia\'s reference driver from the HX711 data sheet, unchanged, on the Blue Pill (SCK PB0, DOUT PB8): at 0 kg it reads the model\'s counts (+-150 for the 50 nV noise)',a.c0.every(c=>Math.abs(c-a.w0)<=150),JSON.stringify(a));
  ck('  with 25 kg on the cell: the counts for 25 kg (offset binary, as the driver returns them: Count ^ 0x800000), no timing notes',a.c1.every(c=>Math.abs(c-a.w1)<=150)&&a.w1-a.w0>1e6&&!/HX711\)/.test(a.notes),JSON.stringify(a));
  a=avia('lpc1768','t_hx711_avia','P2.0','P0.23','3V3.1','GND.1');
  ck('  the same driver on the LPC1768 (SCK P2.0 through FIO2MASK, DOUT P0.23): the same counts for 0 and 25 kg, no timing notes',a.c0.every(c=>Math.abs(c-a.w0)<=150)&&a.c1.every(c=>Math.abs(c-a.w1)<=150)&&!/HX711\)/.test(a.notes),JSON.stringify(a));}



 // ================= IR receiver + remote =================
 ck('the parts library lists the IR receiver and the IR remote',/IR receiver/.test(menuText)&&/IR remote/.test(menuText));
 example('ir_remote');runFor(0.2);
 act('rem1','CH+');runFor(0.0005);const lv0=lv('ir1:S');runFor(0.0085);const lv1=lv('ir1:S');runFor(0.0007);const lv2=lv('ir1:S');runFor(0.0023);const lv3=lv('ir1:S');runFor(0.0018);const lv4=lv('ir1:S');
 ck('the receiver\'s S: low for the 9 ms start burst (stretched about 80 us), then high for the 4.5 ms space, then the first bit\'s burst',lv0===0&&lv1===0&&lv2===1&&lv3===1&&lv4===0,[lv0,lv1,lv2,lv3,lv4]);
 act('rem1','up:CH+');runFor(0.2);
 // one frame timed exactly (every instruction): 1838-type sheets let a 600 us burst come out 500-700 us long (TL1838; 500-800 PL-IRM1838B)
 {const e=J(`(()=>{const st=devOf(part("ir1"));I2CD.irremote.act(part("rem1"),devOf(part("rem1")),"CH");const ev=[];let o=st.out;const end=simNow()+0.075;
   let n=0;while(simNow()<end&&!M.halted){M.step();if(!(++n&1023))M.setPin();if(st.out!==o){o=st.out;ev.push([simNow(),o])}}I2CD.irremote.act(part("rem1"),devOf(part("rem1")),"up:CH");return ev})()`);
  const lows=[],per=[];for(let i=0;i+1<e.length;i++)if(e[i][1]===0)lows.push((e[i+1][0]-e[i][0])*1e6);for(let i=2;i+2<e.length;i+=2)per.push((e[i+2][0]-e[i][0])*1e6);
  ck('  one frame timed exactly: the 9 ms start burst comes out 9.08 ms, every 562.5 us burst 642 us (inside 500-700 us), falling edges 1125 / 2250 us apart',
   e.length===68&&Math.abs(lows[0]-9080)<3&&lows.slice(1).every(w=>w>500&&w<700)&&per.slice(1).every(d=>Math.abs(d-1125)<3||Math.abs(d-2250)<3),JSON.stringify({n:e.length,l0:lows[0],lmin:Math.min(...lows.slice(1)),lmax:Math.max(...lows.slice(1))}));}
 runFor(0.2);
 ck('Blue Pill example (EXTI0 + TIM2 decoder): CH+ = code 47h, address 00h',/key CH\+ \(code 47h, address 00h\)/.test(con()),con());
 act('rem1','5');runFor(0.45);act('rem1','up:5');runFor(0.2);
 ck('  key 5 held for 0.45 s: the frame, then a repeat code every 108 ms (4 of them)',/key 5 \(code 1Ch/.test(con())&&(con().match(/\(held\)/g)||[]).length===4,con().slice(-120));
 {let ok=0;ev('$("con").textContent=""');for(const [k,c] of [['CH-','45'],['CH','46'],['|◀◀','44'],['▶▶|','40'],['▶||','43'],['−','07'],['+','15'],['EQ','09'],['0','16'],['100+','19'],['200+','0D'],['1','0C'],['2','18'],['3','5E'],['4','08'],['6','5A'],['7','42'],['8','52'],['9','4A']]){act('rem1',k);runFor(0.02);act('rem1','up:'+k);runFor(0.08);if(new RegExp('code '+c+'h').test(con()))ok++}
  ck('  the other 19 keys give their NEC codes',ok===19,ok+' '+con().slice(-200));}
 setA('rem1','address','7');ev('$("con").textContent=""');act('rem1','EQ');runFor(0.08);act('rem1','up:EQ');runFor(0.05);
 ck('  a remote set to address 07h: the frame carries it',/key EQ \(code 09h, address 07h\)/.test(con()),con());setA('rem1','address','0');
 // a click on the drawn key (the canvas), as a user presses it
 ev('$("con").textContent=""');ev(`(()=>{const k=document.querySelector('#cv [data-pact="rem1|CH-"]');k.dispatchEvent(new Event('pointerdown',{bubbles:true}));})()`);runFor(0.08);
 ev(`(()=>{const e=new Event('pointerup',{bubbles:true});e.clientX=0;e.clientY=0;(window.dispatchEvent(e))})()`);runFor(0.2);
 ck('  clicking a key drawn on the remote sends it (pointer down = press, up = release: no repeats)',/key CH- \(code 45h/.test(con())&&!/held/.test(con()),con());
 // a key pressed 76.8 ms after the last edge of a frame: 65.5 ms (TIM2's 16 bits) + 11.25 ms, the repeat code's length. The example clears TIM2 at each
 // edge and treats an overflow (UIF) as a pause, so this is a new key, not "(held)" (timing it with "now - last" alone would alias)
 example('ir_remote');runFor(0.2);
 J(`(()=>{const R=part("rem1"),rs=devOf(R),A=k=>I2CD.irremote.act(R,rs,k);let n=0;const run=t=>{const end=simNow()+t;while(simNow()<end&&!M.halted){M.step();if(!(++n&1023))M.setPin()}};
   A("CH");const t0=simNow();run(0.075);A("up:CH");run(0.0669375+0.0655360+0.01125-0.075);A("1");run(0.1);A("up:1");return 1})()`);runFor(0.1);
 ck('  a key pressed when the pause since the last frame is 65.5 ms + 11.25 ms: read as a new key, not as a repeat (TIM2 overflow handled)',/key CH \(code 46h/.test(con())&&/key 1 \(code 0Ch/.test(con())&&!/held/.test(con()),con());
 ev('if(run)stopSim()');ev(`loadExample(EXS.findIndex(e=>e.id=="ir_remote"))`);ev('wires=wires.filter(w=>w[0]!="ir1:VCC");ver++');ev('$("con").textContent="";doRun();clearInterval(fwTimer);tickC0=M.cy;tickClk=M.sysclk()');
 runFor(0.2);act('rem1','CH');runFor(0.1);act('rem1','up:CH');runFor(0.1);ck('without power (+ not wired) the receiver gives nothing',!/key \S+ \(code/.test(con())&&lv('ir1:S')===null,con()+' S='+lv('ir1:S'));
 example('lpc_ir_remote');runFor(0.2);act('rem1','200+');runFor(0.08);act('rem1','up:200+');runFor(0.2);
 ck('LPC1768 example (GPIO interrupt + Timer0): 200+ = code 0Dh',/key 200\+ \(code 0Dh, address 00h\)/.test(con()),con());

 // ================= A4988 stepper driver + NEMA 17 stepper motor =================
 ck('the parts library lists the A4988 driver board and the NEMA 17 motor',/A4988 stepper driver/.test(menuText)&&/NEMA 17 stepper motor/.test(menuText),menuText.slice(-400));
 {const mot=()=>J('(s=>({pos:s.pos,E:s.E,E0:s.E0,stall:s.stall}))(devOf(part("mot1")))'),drv=()=>J('(s=>({e:s.e,hot:s.hot,burnt:!!s.burnt}))(devOf(part("drv1")))'),
   lost=m=>Math.round((m.E-m.E0-m.pos)/16),
   // the stepper example with a change made before Run (a DIP switch setting, Vref, the supply, the wiring)
   stepEx=(id,mod)=>{ev('if(run)stopSim()');ev(`loadExample(EXS.findIndex(e=>e.id=="${id}"))`);if(mod)ev(`(()=>{${mod};ver++})()`);ev('$("con").textContent="";doRun();clearInterval(fwTimer);tickC0=M.cy;tickClk=M.sysclk()')},
   rew=(a,b)=>`wires.forEach(w=>{if(w[0]=="${a}")w[1]="${b}"})`;
  stepEx('stepper_a4988');runFor(1.3);let m=mot();
  ck('Blue Pill example: 5 turns forward with the ramp (16000 microsteps at 1/16); the motor follows every step, no notes',/position 16000 microsteps/.test(con())&&m.pos==16000&&lost(m)==0&&!/⚠/.test(con()),JSON.stringify(m)+con());
  ck('  the motor drawing shows 5.00 turns',/5\.00 turns/.test(ev('DEVDRAW.nema17(part("mot1"))')));
  runFor(1.7);m=mot();ck('  and 5 turns back: position 0, the shaft is back where it started, no notes (DIR is changed well before the next STEP)',/position 0 microsteps/.test(con())&&m.pos==0&&lost(m)==0&&!/⚠/.test(con()),JSON.stringify(m)+con().slice(-80));
  example('lpc_stepper_a4988');runFor(1.35);m=mot();
  ck('LPC1768 example (P2.11-P2.13, Timer0): 5 turns forward, every step followed',/position 16000 microsteps/.test(con())&&m.pos==16000&&lost(m)==0&&!/⚠/.test(con()),JSON.stringify(m)+con());
  // microsteps: the same program with the DIP switch at 1/2 moves 8 times as far and as fast; at 1/4 it starts too fast and stalls
  stepEx('stepper_a4988','part("drv1").attrs.ms="1/8"');runFor(1.3);m=mot();
  ck('DIP switch at 1/8: the same 16000 steps are 10 turns, 600 up to 2400 full steps a second, all followed; switches 1 and 2 drawn on',m.pos==32000&&lost(m)==0&&/10\.00 turns/.test(ev('DEVDRAW.nema17(part("mot1"))'))&&(ev('DEVDRAW.a4988(part("drv1"))').match(/y="-59"/g)||[]).length==2,JSON.stringify(m));
  stepEx('stepper_a4988','part("drv1").attrs.ms="1/4"');runFor(1.3);m=mot();
  ck('DIP switch at 1/4: the program\'s first steps are 1200 full steps a second, more than it follows from standstill: it stalls, a note, steps lost',/stalls/.test(con())&&/from standstill/.test(con())&&lost(m)>1000&&m.stall==0&&(m.E-m.pos)%64==0,JSON.stringify(m)+con().slice(-400));
  ck('  at rest again the rotor lines up with the coils (a multiple of 4 full steps lost)',lost(m)%4==0,lost(m));
  // too little current, motor supply too low or too high
  stepEx('stepper_a4988','part("drv1").attrs.vref="0.05"');runFor(0.6);m=mot();
  ck('Vref 0.05 V (0.06 A a coil): too little torque, the motor does not turn, a note',/too little torque/.test(con())&&Math.abs(m.pos)<64,JSON.stringify(m)+con().slice(-300));
  stepEx('stepper_a4988','part("sup1").attrs.volts="6"');runFor(0.6);m=mot();
  ck('motor supply 6 V: the A4988 does not drive the coils (VMOT 8-35 V), the motor stays, its step counter still counts',/needs 8-35 V/.test(con())&&m.pos==0&&drv().e>5000,JSON.stringify(m)+' '+JSON.stringify(drv())+con().slice(-300));
  stepEx('stepper_a4988','wires=wires.filter(w=>w[0]!="drv1:VDD")');runFor(0.3);
  ck('VDD not connected: the driver\'s logic is off, it counts no steps and the motor stays',drv().e==0&&mot().pos==0,JSON.stringify(drv()));
  // EN high, wiring mistakes
  stepEx('stepper_a4988',rew('drv1:EN','bluepill:3V3.1'));runFor(0.6);m=mot();
  ck('EN tied high: outputs off, the motor does not turn though the counter moves, a note says why',/EN is high/.test(con())&&m.pos==0&&drv().e>5000,JSON.stringify(m)+con().slice(-300));
  stepEx('stepper_a4988',rew('mot1:A-','drv1:1A')+';'+rew('mot1:B+','drv1:2A'));runFor(0.6);m=mot();
  ck('coils split across the two outputs (A- on 1A, B+ on 2A): only shakes, a note',/split across/.test(con())&&m.pos==0,JSON.stringify(m)+con().slice(-300));
  stepEx('stepper_a4988',rew('mot1:A+','drv1:2A')+';'+rew('mot1:A-','drv1:2B'));runFor(1.3);m=mot();
  ck('the two wires of coil A swapped: the motor turns the other way (-5 turns)',m.pos==-16000&&lost(m)==0&&!/⚠/.test(con()),JSON.stringify(m)+con().slice(-300));
  stepEx('stepper_a4988','wires=wires.filter(w=>w[0]!="mot1:B-")');runFor(0.6);m=mot();
  ck('blue wire not connected (coil B open): does not turn, a note',/not all four wires/.test(con())&&m.pos==0,JSON.stringify(m)+con().slice(-300));
  // current limit too high: hot motor, then the chip's thermal shutdown
  stepEx('stepper_a4988','part("drv1").attrs.vref="1.6"');runFor(4);m=mot();
  ck('Vref 1.6 V (2 A a coil): notes for the motor\'s 1.7 A rating (17HS4401 data) and the chip\'s thermal shutdown; the outputs switch off and the motor stops following',/above the motor's 1\.7 A rating/.test(con())&&/thermal shutdown/.test(con())&&drv().hot===1&&lost(m)>0,JSON.stringify(m)+JSON.stringify(drv())+con().slice(-400));
  stepEx('stepper_a4988','part("drv1").attrs.vref="1.45"');runFor(0.6);
  ck('Vref 1.45 V (1.81 A a coil): within 10 % of the motor\'s 1.7 A, no current note',!/above the motor's/.test(con()),con().slice(-300));
  stepEx('stepper_a4988','part("drv1").attrs.vref="1.6"');runFor(4);
  ck('  the board drawing shows "thermal shutdown"',/thermal shutdown/.test(ev('DEVDRAW.a4988(part("drv1"))')));
  // 3.3 V logic with VDD on 5 V
  stepEx('stepper_a4988',rew('drv1:VDD','bluepill:5V'));runFor(0.1);
  ck('VDD on 5 V with 3.3 V STEP pulses: a note (a high needs 0.7 x VDD = 3.5 V)',/0\.7 x VDD = 3\.5 V/.test(con()),con().slice(-300));
  ck('  5 V is inside VDD\'s 3.0-5.5 V: the driver is fine',drv().burnt===false,JSON.stringify(drv()));
  stepEx('stepper_a4988',rew('drv1:VDD','sup1:+'));runFor(0.05);
  ck('VDD wired to the 12 V motor supply: above the 5.5 V absolute maximum (data sheet), the driver is destroyed',drv().burnt===true&&/12 V on VDD, above the A4988's 5\.5 V absolute maximum/.test(con()),JSON.stringify(drv())+con().slice(-300));
  stepEx('stepper_a4988',rew('drv1:EN','sup1:+'));runFor(0.05);
  ck('EN wired to 12 V: logic inputs are 5.5 V at most, the driver is destroyed',drv().burnt===true&&/12 V on EN, above the 5\.5 V absolute maximum of the A4988's logic inputs/.test(con()),JSON.stringify(drv())+con().slice(-300));}
 // STEP timing rules with a test program (tests/fw/bp/bp_step.c, 72 MHz): pulses right after power-up, pulse high and low at least 1 us, DIR and its
 // 200 ns setup and hold; then VDD from a bench supply: the undervoltage lockout (on at 2.8 V, off below 2.71 V) and the translator back at Home
 {const fs=require('fs'),path=require('path'),cp=require('child_process'),out=n=>path.join(__dirname,'fw/out/'+n);
  const R=parseInt(cp.execSync('arm-none-eabi-nm '+out('bp_step')+'.elf').toString().match(/^([0-9a-f]+) \w res$/m)[1],16);
  ev('if(run)stopSim()');ev('setBoard("bluepill")');
  ev(`applyCircuit(${JSON.stringify({parts:[{id:'drv1',type:'a4988',x:400,y:420,attrs:{ms:'1/16',vref:'0.60'}},{id:'sup1',type:'dcsup',x:720,y:760,attrs:{volts:'12'}}],
   wires:[['drv1:GND','bluepill:GND.3','black'],['drv1:VDD','sup2:+','red'],['sup2:-','bluepill:GND.1','black'],['drv1:EN','bluepill:PA2','orange'],['drv1:DIR','bluepill:PA1','blue'],['drv1:STEP','bluepill:PA0','yellow'],['sup1:+','drv1:VMOT','red'],['sup1:-','drv1:GND.2','black']]})})`);
  ev('parts.push({id:"sup2",type:"dcsup",x:900,y:760,attrs:{volts:"3.3"}});ver++');
  const b=fs.readFileSync(out('bp_step')+'.bin');ev(`(()=>{const im=parseFw(b64("${b.toString('base64')}"));setFw({name:"bp_step.bin",bytes:im,src:null,dirty:false,used:${b.length}})})()`);
  ev('$("con").textContent="";doRun();clearInterval(fwTimer);tickC0=M.cy;tickClk=M.sysclk()');
  const at=[null,null,null,null,null,null,null];for(let k=0;k<400&&at[6]==null;k++){runFor(0.0005);for(let i=0;i<7;i++)if(at[i]==null&&ev(`M.rd(${R+i*4},4)>>>0`)==1)at[i]=J('devOf(part("drv1")).e')}
  ck('five pulses right after power-up: counted (+5; the data sheet asks for 1 ms only after leaving Sleep, and SLEEP is tied high on this board)',at[0]===5&&!/within 1 ms/.test(con()),at+con());
  ck('pulses high for only a few cycles (under 1 us): not counted, a note',at[1]===5&&/STEP was high for only 0\.\d+ us/.test(con()),at+con());
  ck('ten good pulses (3 us high): +10 microsteps',at[2]===15,at);
  ck('STEP low for only a few cycles between two pulses: the second rising edge is not seen (+10 for ten pairs), a note',at[3]===25&&/STEP was low for only 0\.\d+ us/.test(con()),at+con());
  ck('DIR low: ten pulses step back (-10)',at[4]===15,at);
  ck('DIR set high in the same write as the STEP rising edge (data sheet: set 200 ns before, held 200 ns after): the step goes the old way (-1), a note',at[5]===14&&/DIR changed at the same moment as the STEP rising edge/.test(con()),at+con().slice(-300));
  ck('DIR changed a few cycles after the rising edge (hold under 200 ns): a note; the step goes the way DIR was at the edge (+1)',at[6]===15&&/DIR changed only \d+ ns after the STEP rising edge/.test(con()),at+con().slice(-300));
  const lon=()=>!!J('devOf(part("drv1")).lon'),e=()=>J('devOf(part("drv1")).e');
  setA('sup2','volts','2.75');runFor(0.002);ck('VDD down to 2.75 V: still on (it switches off below about 2.71 V: 90 mV hysteresis), position kept',lon()&&e()==15,[lon(),e()]);
  setA('sup2','volts','2.5');runFor(0.002);ck('  2.5 V: off (undervoltage lockout)',!lon(),lon());
  setA('sup2','volts','2.75');runFor(0.002);ck('  back to 2.75 V: stays off (it switches on at 2.8 V)',!lon(),lon());
  setA('sup2','volts','2.9');runFor(0.002);ck('  2.9 V: on again, the translator back at Home (position 15 -> 0), a note that VDD is below 3.0 V',lon()&&e()==0&&/below the A4988's 3\.0-5\.5 V range/.test(con()),[lon(),e(),con().slice(-200)]);}

 // ================= RC522 RFID reader (MFRC522) + MIFARE Classic card and key tag =================
 ck('the parts library lists the RC522 RFID reader',/RC522 RFID reader/.test(menuText),menuText.slice(-400));
 {const tag=a=>act('rf1',a),taps=()=>(con().match(/tapped \d+ times?/g)||[]);
  ev('delete RCMEM["rf1/card"];delete RCMEM["rf1/keytag"]');
  example('rfid_rc522');runFor(0.4);
  ck('Blue Pill example: the reader answers (version 92h) and nothing is read without a tag',/MFRC522 version 92h/.test(con())&&!/tag [0-9A-F]{2} /.test(con()),con());
  tag('card');runFor(0.4);
  ck('  card held over the reader (click on the drawn card): UID 93 4E 1B A6, SAK 08, tapped 1 time',/tag 93 4E 1B A6, SAK 08 \(MIFARE Classic 1K\)\r?\n  tapped 1 time\r?\n/.test(con()),con());
  ck('  the drawing shows the card on the reader',/card in the field/.test(ev('DEVDRAW.rc522(part("rf1"))')));
  runFor(0.5);ck('  the card stays: it was halted, so it is not counted again',taps().length===1,taps());
  tag('card');runFor(0.3);tag('card');runFor(0.4);
  ck('  taken away and held again: tapped 2 times (the count is kept on the card, block 4)',/tapped 2 times/.test(con())&&taps().length===2,taps());
  tag('keytag');runFor(0.4);
  ck('  the key tag instead: its own UID C2 7D 45 0E, tapped 1 time',/tag C2 7D 45 0E, SAK 08/.test(con())&&/tapped 1 time\r?\n$/.test(con()),con().slice(-120));
  example('rfid_rc522');runFor(0.3);tag('card');runFor(0.4);
  ck('Stop and Run again: the card still has its count (tapped 3 times)',/tapped 3 times/.test(con()),con().slice(-120));
  tag('factory');tag('card');runFor(0.3);tag('card');runFor(0.4);
  ck('  "Factory data" in the inspector: back to tapped 1 time',/tapped 1 time\r?\n$/.test(con()),con().slice(-120));
  // the tag answers only to the right key
  ev('rcMem(part("rf1"),"card").set([1,2,3,4,5,6],7*16)');tag('card');runFor(0.3);tag('card');runFor(0.4);
  ck('key A of sector 1 changed on the card: the program\'s FF FF FF FF FF FF fails, a note says why',/authentication failed \(key A of sector 1\)/.test(con())&&/authentication of block 4 with key A failed/.test(con()),con().slice(-400));
  tag('factory');
  example('lpc_rfid_rc522');runFor(0.4);tag('keytag');runFor(0.4);
  ck('LPC1768 example (SSP1, P0.6-P0.9): version 92h, key tag C2 7D 45 0E tapped 1 time',/MFRC522 version 92h/.test(con())&&/tag C2 7D 45 0E, SAK 08/.test(con())&&/tapped 1 time/.test(con()),con());
  // wiring mistakes
  ev('if(run)stopSim()');ev(`loadExample(EXS.findIndex(e=>e.id=="rfid_rc522"))`);ev('wires=wires.filter(w=>w[0]!="rf1:RST");ver++');ev('$("con").textContent="";doRun();clearInterval(fwTimer);tickC0=M.cy;tickClk=M.sysclk()');runFor(0.4);
  ck('RST not connected: the chip stays in power-down, a note says to wire RST (version not 92h)',/RST is not connected/.test(con())&&!/version 92h/.test(con()),con().slice(-300));
  ev('if(run)stopSim()');ev(`loadExample(EXS.findIndex(e=>e.id=="rfid_rc522"))`);ev('wires.forEach(w=>{if(w[0]=="rf1:VCC")w[1]="bluepill:5V"});ver++');ev('$("con").textContent="";doRun();clearInterval(fwTimer);tickC0=M.cy;tickClk=M.sysclk()');runFor(0.2);
  ck('3.3V pin on 5 V: above the 4.0 V absolute maximum, the module is destroyed',/destroyed/.test(con())&&!/version 92h/.test(con()),con().slice(-300));}
 // register-level rules with a test program (tests/fw/bp/bp_rc522.c), the card over the reader
 {const fs=require('fs'),path=require('path'),cp=require('child_process'),out=n=>path.join(__dirname,'fw/out/'+n);
  const R=parseInt(cp.execSync('arm-none-eabi-nm '+out('bp_rc522')+'.elf').toString().match(/^([0-9a-f]+) \w res$/m)[1],16);
  ev('if(run)stopSim()');ev('setBoard("bluepill")');ev('delete RCMEM["rf1/card"]');
  ev(`applyCircuit(${JSON.stringify({parts:[{id:'rf1',type:'rc522',x:420,y:560,attrs:{tag:'card'}}],
   wires:[['rf1:SDA','bluepill:PA4','orange'],['rf1:SCK','bluepill:PA5','yellow'],['rf1:MOSI','bluepill:PA7','green'],['rf1:MISO','bluepill:PA6','blue'],['rf1:GND','bluepill:GND.3','black'],['rf1:RST','bluepill:PB0','white'],['rf1:VCC','bluepill:3V3.2','red'],['rf1:IRQ','bluepill:PB1','purple']]})})`);
  const b=fs.readFileSync(out('bp_rc522')+'.bin');ev(`(()=>{const im=parseFw(b64("${b.toString('base64')}"));setFw({name:"bp_rc522.bin",bytes:im,src:null,dirty:false,used:${b.length}})})()`);
  ev('$("con").textContent="";doRun();clearInterval(fwTimer);tickC0=M.cy;tickClk=M.sysclk()');
  for(let k=0;k<40&&ev(`M.rd(${R+124},4)>>>0`)!=99;k++)runFor(0.05);const r=i=>ev(`M.rd(${R+i*4},4)>>>0`),hx=v=>v.toString(16);
  ck('test program finished',r(31)==99,r(31));
  ck('after SoftReset: VersionReg 92h, ModeReg 3Fh, TxControlReg 80h (antenna off), ComIrqReg 14h, CommandReg 20h',r(0)==0x92&&r(1)==0x3F&&r(2)==0x80&&r(3)==0x14&&r(4)==0x20,[0,1,2,3,4].map(i=>hx(r(i))));
  ck('CalcCRC: 50 00 with ModeReg 3Dh (preset 6363h) gives CRC_A 57 CD; with the reset value 3Fh (preset FFFFh) another CRC',r(5)==0xCD57&&r(6)==((c=>(c&255)|((c>>8)<<8))(ev('rcCrc([0x50,0],0xFFFF)')))&&r(6)!=0xCD57,hx(r(5))+' '+hx(r(6)));
  ck('FIFO: 70 bytes written, it holds 64 and ErrorReg.BufferOvfl is set',r(7)==64&&r(8)==0x10,r(7)+' '+r(8));
  ck('antenna off (TxControlReg = 80h): REQA gets no answer, the timer ends it (TimerIRq), a note',r(28)==0x01&&/antenna off/.test(con()),hx(r(28)));
  ck('REQA sent as 8 bits: the tag ignores it (TimerIRq), a note about the 7-bit short frame',r(9)==0x01&&/7-bit short frame/.test(con()),hx(r(9)));
  ck('REQA as 7 bits: ATQA 04 00',r(10)==2&&r(11)==0x0004,r(10)+' '+hx(r(11)));
  ck('anticollision 93 20: the UID 93 4E 1B A6 and its BCC',r(12)==0xA61B4E93&&r(29)==(0x93^0x4E^0x1B^0xA6),hx(r(12))+' '+hx(r(29)));
  ck('SELECT without CRC_A is ignored (timeout), a note; with the CRC: SAK 08 (+ CRC, 3 bytes)',r(13)==0x01&&r(14)==0x308&&/SELECT \(93 70 \.\.\.\) without a correct CRC_A/.test(con()),hx(r(13))+' '+hx(r(14)));
  ck('READ before authentication: NAK (1 byte of 4 bits, value 4h), a note',r(15)==0x144&&/READ \/ WRITE before authentication/.test(con()),hx(r(15)));
  ck('MFAuthent with key A FF FF FF FF FF FF: MFCrypto1On set; READ block 4 gives 16 bytes + CRC',r(16)==8&&r(17)==18,r(16)+' '+r(17));
  ck('READ of the sector trailer: key A reads as 00, the access bytes FF 07 80, key B (readable) FF',r(19)==0xFFFF00,hx(r(19)));
  ck('READ of block 8 (another sector) and WRITE of block 0 (read-only): NAK',r(20)==0x144&&r(18)==0x144,hx(r(20))+' '+hx(r(18)));
  ck('key B readable (factory access bits): authentication accepted but every access refused (NAK), a note',r(21)==8&&r(22)==0x144&&/key B of sector 1 can be read/.test(con()),r(21)+' '+hx(r(22)));
  ck('wrong key: no MFCrypto1On, TimerIRq; the tag then answers nothing until woken again',r(23)==1&&r(24)==0,r(23)+' '+r(24));
  ck('after HLTA: REQA gets no answer, WUPA wakes the tag (ATQA)',r(25)==0x02,hx(r(25)));
  ck('timer (TStartNow): TRunning (Status1Reg bit 3) while it counts down from 1000, then TimerIRq after 25 ms',r(26)==0x31,hx(r(26)));
  ck('Status1Reg after a reset: 21h (data sheet: CRCReady and LoAlert); after a CRC over a frame and its own CRC: 61h (CRCOk, bit 6)',(r(30)&0xFF)==0x21&&(r(30)>>8)==0x61,hx(r(30)));
  ck('IRQ pin (ComIEnReg 81h): pulled low while TimerIRq is set, released when it is cleared',r(27)==2,r(27));}

 // ================= NEO-M8N GPS (NMEA at 9600 baud into a UART) =================
 ck('the parts library lists the NEO-M8N GPS',/NEO-M8N GPS/.test(menuText),menuText.slice(-400));
 {const gpsEx=(id,mod)=>{ev('if(run)stopSim()');ev(`loadExample(EXS.findIndex(e=>e.id=="${id}"))`);ev(`(()=>{part("gps1").attrs.utc="2026-12-16 08:30:00";${mod||''};ver++})()`);ev('$("con").textContent="";doRun();clearInterval(fwTimer);tickC0=M.cy;tickClk=M.sysclk()')},
   last=()=>ev('devOf(part("gps1")).last||""'),lines=()=>con().split(/\r?\n/).filter(l=>/UTC|no fix/.test(l));
  gpsEx('gps_neom8n');runFor(0.7);
  ck('Blue Pill example: the first sentences (0.5 s after power-up) have no fix yet',/no fix yet/.test(con())&&!/UTC/.test(con()),con());
  ck('  before the fix (receiver description): empty fields, RMC status V and mode N, GGA quality 0, GSA mode 1, GSV with no satellites',/\$GNRMC,,V,,,,,,,,,,N\*/.test(last())&&/\$GNGGA,,,,,,0,00,99\.99,/.test(last())&&/\$GNGSA,A,1,/.test(last())&&/\$GPGSV,1,1,00\*/.test(last())&&/\$GLGSV,1,1,00\*/.test(last()),last());
  runFor(1.0);
  ck('  hot start: 1 s later a fix: time, date, 12.97160 N, 77.59460 E, 920.0 m, 8 satellites, 0.0 km/h',/08:30:01 UTC 16\/12\/26  12\.97160 N, 77\.59460 E  height 920\.0 m  8 satellites  0\.0 km\/h/.test(con()),con());
  const L=last().split('\r\n').filter(Boolean),ok=L.every(s=>{const m=/^\$([^*]*)\*([0-9A-F]{2})$/.exec(s);if(!m)return false;let x=0;for(const ch of m[1])x^=ch.charCodeAt(0);return x===parseInt(m[2],16)});
  ck('  each second (NEO-M8N default, GPS + GLONASS): RMC, VTG, GGA, GSA for GPS and for GLONASS, GPGSV x 2 (5 GPS satellites), GLGSV (3), GLL, every checksum right, lines end in CR LF',ok&&L.map(s=>s.slice(1,6)).join(' ')=='GNRMC GNVTG GNGGA GNGSA GNGSA GPGSV GPGSV GLGSV GNGLL'&&/\$GPGSV,2,1,05,/.test(last())&&/\$GLGSV,1,1,03,65,/.test(last()),L.join(' | '));
  ck('  NMEA 4.0 fields (the M8 default): RMC ends with the mode (A), no navStatus; GSA has no system ID',L.every(s=>!/^\$GNRMC/.test(s)||/,A\*[0-9A-F]{2}$/.test(s))&&L.filter(s=>/^\$GNGSA/.test(s)).every(s=>s.split(',').length==18),L.join(' | '));
  ck('  the logic analyzer shows the frames on PA3',J('(LA.PA3||[]).length')>200,J('(LA.PA3||[]).length'));
  setA('gps1','lat','-33.8568');setA('gps1','lon','151.2153');setA('gps1','alt','58');setA('gps1','speed','36');setA('gps1','course','90');runFor(1.2);
  ck('  position changed while running (Sydney, 36 km/h east): 33.85680 S, 151.21530 E, 58.0 m, 36.0 km/h; RMC course 90.00',/33\.85680 S, 151\.21530 E  height 58\.0 m  8 satellites  36\.0 km\/h/.test(con())&&/^\$GNRMC,[^,]*,A,3351\.40800,S,15112\.91800,E,19\.438,90\.00,/.test(last()),con().slice(-200)+last().slice(0,80));
  gpsEx('gps_neom8n','part("gps1").attrs.sky="indoors"');runFor(3.2);
  ck('indoors: no fix at all (every line "no fix yet")',lines().length>=3&&lines().every(l=>/no fix yet/.test(l)),lines());
  gpsEx('gps_neom8n','part("gps1").attrs.start="cold"');runFor(25.3);const n0=lines().filter(l=>/UTC/.test(l)).length;runFor(2);
  ck('cold start: no fix for 25 s, a fix within about 26 s',n0===0&&/08:30:26 UTC/.test(con()),n0+' '+con().slice(-200));
  // wiring and setup mistakes
  gpsEx('gps_neom8n','wires.forEach(w=>{if(w[0]=="gps1:TX")w[1]="bluepill:PA2";if(w[0]=="gps1:RX")w[1]="bluepill:PA3"})');runFor(1.6);
  ck('TX and RX swapped (module TX on the board\'s TX pin PA2): nothing received, a note says to cross them',!/UTC|no fix/.test(con())&&/TX to TX/.test(con()),con().slice(-300));
  gpsEx('gps_neom8n','wires.forEach(w=>{if(w[0]=="gps1:TX")w[1]="bluepill:PA0"})');runFor(1.6);
  ck('module TX on PA0 (not a receive pin): a note lists the USART RX pins',/not a UART receive pin/.test(con())&&/USART2 RX PA3/.test(con()),con().slice(-300));
  gpsEx('gps_neom8n');runFor(0.2);ev('M.wr(0x40004408,4,416)');runFor(2);
  ck('USART2 set to 19200 baud: the program gets only wrong characters (no sentence comes through), a note names both rates',/sends at 9600 baud but USART2 listens at 19\d\d\d baud/.test(con())&&!/UTC|no fix/.test(con()),con().slice(-300));
  gpsEx('gps_neom8n','wires=wires.filter(w=>w[0]!="gps1:VCC")');runFor(1.6);
  ck('VCC not wired: the module sends nothing',!/UTC|no fix/.test(con()),con());
  gpsEx('lpc_gps_neom8n');runFor(2.0);
  ck('LPC1768 example (UART1, RXD1 on P0.16): the fix line',/08:30:01 UTC 16\/12\/26  12\.97160 N, 77\.59460 E  height 920\.0 m  8 satellites  0\.0 km\/h/.test(con()),con());
  gpsEx('lpc_gps_neom8n');runFor(0.2);ev('M.wr(0x4002C004,4,M.rd(0x4002C004,4)&~3)');runFor(1.5);
  ck('  P0.16 switched back to GPIO (PINSEL1): UART1 receives nothing, a note',/P0\.16 is not switched to RXD1/.test(con())&&!/UTC|no fix/.test(con().split('\n').slice(2).join('\n')),con().slice(-300));}

 // ================= HC-05 Bluetooth module + phone terminal app =================
 ck('the parts library lists the HC-05 Bluetooth module',/HC-05 Bluetooth/.test(menuText),menuText.slice(-400));
 {const ph=a=>act('bt1',a),plog=()=>J('(devOf(part("bt1")).log||[]).map(l=>l.who+":"+l.t)'),led=()=>J('S.PC13.o');
  ev('delete HCMEM["bt1"]');example('bt_hc05');runFor(0.2);
  ck('Blue Pill example: banner; no phone connected: STATE low, LED off',/HC-05 Bluetooth LED/.test(con())&&lv('bt1:STATE')===0&&led()===1,con()+lv('bt1:STATE'));
  ph('send:1');runFor(0.1);ck('  the phone cannot send before it is connected (a note), the LED stays off',/connect the phone first/.test(con())&&led()===1);
  ph('conn');runFor(0.2);
  ck('  phone connects (the drawn Connect key): STATE goes high, the program sees it and greets the phone',lv('bt1:STATE')===1&&/phone connected/.test(con())&&plog().includes('in:Hello from the Blue Pill. Send 1 or 0.'),plog());
  ck('  the phone screen shows the module\'s name and the greeting (long lines wrap at a space)',/● HC-05/.test(ev('DEVDRAW.hc05(part("bt1"))'))&&/>Hello from the Blue</.test(ev('DEVDRAW.hc05(part("bt1"))'))&&/>Pill\. Send 1 or 0\.</.test(ev('DEVDRAW.hc05(part("bt1"))')));
  ph('send:1');runFor(0.2);ck('  phone sends "1": the LED (PC13) lights, the phone shows "LED on"',led()===0&&plog().includes('in:LED on')&&/phone sent 1: LED on/.test(con()),plog());
  ph('send:0');runFor(0.2);ck('  phone sends "0": LED off, "LED off" on the phone',led()===1&&plog().includes('in:LED off'),plog());
  ph('send:x');runFor(0.2);ck('  anything else: "send 1 or 0"',plog().includes('in:send 1 or 0'),plog());
  ph('conn');runFor(0.2);ck('  disconnect: STATE low, the program sees it',lv('bt1:STATE')===0&&/phone disconnected/.test(con()),con().slice(-100));
  example('lpc_bt_hc05');runFor(0.2);ph('conn');runFor(0.3);ph('send:1');runFor(0.3);
  ck('LPC1768 example (UART1, 5 V supply, STATE on P0.17): greeting, "1" lights the LED on P2.0',plog().includes('in:Hello from the LPC1768. Send 1 or 0.')&&plog().includes('in:LED on')&&J('S["P2.0"].o')===1,plog());
  ev('if(run)stopSim()');ev(`loadExample(EXS.findIndex(e=>e.id=="bt_hc05"))`);ev('wires.forEach(w=>{if(w[0]=="bt1:VCC")w[1]="bluepill:3V3.1"});ver++');ev('$("con").textContent="";doRun();clearInterval(fwTimer);tickC0=M.cy;tickClk=M.sysclk()');runFor(0.2);ph('conn');runFor(0.1);
  ck('VCC on 3.3 V (the module needs 3.6-6 V): it does not run, the phone finds nothing to connect to',/is not powered/.test(con())&&lv('bt1:STATE')!==1,con().slice(-200));
  // AT mode: EN high at power-up, 38400 baud, with a test program (tests/fw/bp/bp_hc05.c)
  {const fs=require('fs'),path=require('path'),cp=require('child_process'),out=n=>path.join(__dirname,'fw/out/'+n),nm=cp.execSync('arm-none-eabi-nm '+out('bp_hc05')+'.elf').toString(),sym=s=>parseInt(nm.match(new RegExp('^([0-9a-f]+) \\w '+s+'$','m'))[1],16);
   ev('if(run)stopSim()');ev('setBoard("bluepill")');ev('delete HCMEM["bt1"]');
   ev(`applyCircuit(${JSON.stringify({parts:[{id:'bt1',type:'hc05',x:240,y:240,attrs:{key:'released',eol:'crlf'}}],wires:[['bt1:VCC','bluepill:5V','red'],['bt1:GND','bluepill:GND.3','black'],['bt1:TXD','bluepill:PA3','yellow'],['bt1:RXD','bluepill:PA2','green'],['bt1:EN','bluepill:3V3.2','orange']]})})`);
   const b=fs.readFileSync(out('bp_hc05')+'.bin');ev(`(()=>{const im=parseFw(b64("${b.toString('base64')}"));setFw({name:"bp_hc05.bin",bytes:im,src:null,dirty:false,used:${b.length}})})()`);
   ev('$("con").textContent="";doRun();clearInterval(fwTimer);tickC0=M.cy;tickClk=M.sysclk()');
   for(let k=0;k<40&&ev(`M.rd(${sym('done')},4)>>>0`)!=99;k++)runFor(0.1);
   const n=ev(`M.rd(${sym('n')},4)>>>0`),mk=ev(`M.rd(${sym('mark')},4)>>>0`),R=sym('rx'),all=Array.from({length:n},(_,i)=>String.fromCharCode(ev(`M.rd(${R+i},1)`))).join(''),txt=all.slice(0,mk),txt2=all.slice(mk);
   ck('AT mode (EN high at power-up, 38400 baud): AT, AT+VERSION?, AT+NAME=ROBOT, AT+NAME?, AT+PSWD? answered',txt.startsWith('OK\r\n+VERSION:2.0-20100601\r\nOK\r\nOK\r\n+NAME:ROBOT\r\nOK\r\n+PSWD:1234\r\nOK\r\n'),JSON.stringify(txt));
   ck('  AT+UART=115200,0,0 then AT+UART? gives +UART:115200,0,0; a rate it does not have: ERROR:(12) (the command set\'s code for a bad baud rate); an unknown command: ERROR:(0)',txt.includes('OK\r\n+UART:115200,0,0\r\nOK\r\nERROR:(12)\r\nERROR:(0)\r\n'),JSON.stringify(txt));
   ck('  "AT" ended with LF only: no answer, a note asks for CR LF; then AT+ROLE? answers',txt.endsWith('ERROR:(0)\r\n+ROLE:0\r\nOK\r\n')&&/must end with CR LF/.test(con()),JSON.stringify(txt.slice(-40))+con().slice(-200));
   ck('  the command set\'s error codes: bad stop bit (13), bad parity (14), empty PIN (F), PIN over 16 (10), empty name (4), name over 32 (3), bad role (11)',txt2.startsWith('ERROR:(13)\r\nERROR:(14)\r\nERROR:(F)\r\nERROR:(10)\r\nERROR:(4)\r\nERROR:(3)\r\nERROR:(11)\r\n'),JSON.stringify(txt2));
   ck('  its own examples work: AT+UART=115200,1,2, (trailing comma) then +UART:115200,1,2; lower case at+name= "Beijin" then +NAME:Beijin',txt2.endsWith('OK\r\n+UART:115200,1,2\r\nOK\r\nOK\r\n+NAME:Beijin\r\nOK\r\nOK\r\nOK\r\n'),JSON.stringify(txt2));
   ph('conn');ck('  in AT mode a phone cannot connect (a note)',/AT mode/.test(con())&&lv('bt1:STATE')!==1,con().slice(-200));}
  example('bt_hc05');runFor(0.2);ph('conn');runFor(0.3);ph('send:1');runFor(0.3);
  ck('the module kept its new settings: the phone sees "ROBOT"; at 115200 baud the 9600-baud program gets wrong characters (LED stays off), notes name both rates for both directions',
   plog().includes('sys:connected to ROBOT')&&led()===1&&/sends at 115200 baud but USART2 listens at 96\d\d baud/.test(con())&&/USART2 sends at 96\d\d baud but the module listens at 115200 baud/.test(con()),plog()+con().slice(-300));
  ph('factory');example('bt_hc05');runFor(0.2);ph('conn');runFor(0.3);ph('send:1');runFor(0.3);
  ck('  "Factory settings" in the inspector: HC-05 at 9600 baud again, the LED lights',plog().includes('sys:connected to HC-05')&&led()===0,plog());}

 console.log(fails?fails+' FAILED':'all passed');process.exit(fails?1:0);
})().catch(e=>{console.error(e);process.exit(1)});
