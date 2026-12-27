// Parts group 3 (17 Dec 2026): three projects from the PinForge parts list, each part checked against its data sheet in the page with real firmware
// on both boards (the project examples), and what goes wrong when a part is used wrongly. Also the YF-S201's moving turbine.
//   conveyor sorting: E18-D80NK, LJ12A3-4-Z/BX + PC817 board, emergency stop, tower light, IRLZ44N, servo diverter
//   heater control:   MAX31865 + PT100, cartridge heater, IRLZ44N
//   motor health:     ACS712, ADXL345 (I2C and SPI), DC motor on an L298N
const {load}=require('./harness');
let fails=0;const ck=(n,c,x)=>{console.log((c?'PASS ':'FAIL ')+n+(c?'':'   got '+String(x).slice(0,400)));if(!c)fails++};
(async()=>{
 const T=await load();const ev=s=>T.ev(s),J=s=>JSON.parse(T.ev('JSON.stringify('+s+')'));
 const con=()=>ev('$("con").textContent');
 const runFor=s=>ev(`(()=>{simT=simNow();tickC0=M.cy;tickClk=M.sysclk();const end=simNow()+${s};btnTick();M.setPin();let n=0;while(simNow()<end&&!M.halted){M.step();if(!(++n&1023))M.setPin()}devStep(simNow());termPoll(simNow());if(sbuf){$('con').textContent+=sbuf;sbuf=''}return simNow()})()`);
 const runN=(s,step)=>{const n=Math.round(s/step);for(let i=0;i<n;i++)runFor(step)};   // parts tick between the steps, as the page's timer does
 const start=()=>ev('$("con").textContent="";doRun();clearInterval(fwTimer);tickC0=M.cy;tickClk=M.sysclk()');
 const example=id=>{ev('if(run)stopSim()');ev(`loadExample(EXS.findIndex(e=>e.id=="${id}"))`);start()};
 const circuit=c=>{ev('if(run)stopSim()');ev(`applyCircuit(${JSON.stringify(c)})`);start()};   // the program loaded before keeps running
 const act=(id,a)=>ev(`I2CD[part("${id}").type].act(part("${id}"),devOf(part("${id}")),"${a}")`);
 const setA=(id,k,v)=>ev(`(()=>{const t=part("${id}");(t.attrs=t.attrs||{})["${k}"]="${v}";ver++;if(M&&M.setPin)M.setPin()})()`);
 const st=id=>J(`devOf(part("${id}"))`);
 const warned=(id,k)=>ev(`!!(devOf(part("${id}")).w||{})["${k}"]`);
 const lv=n=>ev(`lvl("${n}")`),pin=n=>ev(`laLevel("${n}")`);   // pin: what the chip reads (its own pull-up included)
 const send=s=>ev(`$('si').value=${JSON.stringify(s)};sendSerial()`);
 const fwLoad=(board,fw,circ)=>{const fs=require('fs'),path=require('path'),cp=require('child_process'),out=path.join(__dirname,'fw/out/'+fw),nm=cp.execSync('arm-none-eabi-nm '+out+'.elf').toString(),
   sym=x=>parseInt(nm.match(new RegExp('^([0-9a-f]+) \\w '+x+'$','m'))[1],16);
  ev('if(run)stopSim()');ev(`setBoard("${board}")`);ev(`applyCircuit(${JSON.stringify(circ)})`);const b=fs.readFileSync(out+'.bin');
  ev(`(()=>{const im=parseFw(b64("${b.toString('base64')}"));setFw({name:"${fw}.bin",bytes:im,src:null,dirty:false,used:${b.length}})})()`);
  start();runFor(0.002);return{w:(x,i)=>ev(`M.rd(${sym(x)+(i||0)*4},4)>>>0`)}};

 // ================= the parts library =================
 const menuText=ev("(()=>{const r=run;run=false;apOpen();Object.assign(AP,{cat:\"all\",q:\"\",iface:\"any\",soon:false});apDraw();const s=[...document.querySelectorAll(\"#apList .ap-cd\")].map(c=>c.textContent).join(\" | \");apClose();AP.soon=true;run=r;return s})()");
 const names=['Emergency stop button','Tower light 24 V','MAX31865 + PT100','Photoelectric switch E18-D80NK','Inductive sensor LJ12A3','ADXL345','ACS712 (5 A)','Cartridge heater 12 V 40 W','PC817 4-channel optocoupler','N-MOSFET (IRLZ44N)'];
 ck('the parts library lists the 10 new parts as ready to add',names.every(n=>menuText.includes(n)),names.filter(n=>!menuText.includes(n)));
 ck('every new part draws without an error and has pins',J(`['estop','tower','max31865','e18d80nk','lj12a3','adxl345','acs712','heater','pc817','irlz44n'].every(t=>{applyCircuit({parts:[{id:'x1',type:t,x:400,y:300}],wires:[]});draw();return Object.keys(D[t].pins).length>=2&&document.querySelector('#cvd [data-p="x1"]')})`)===true&&T.errs.length===0,T.errs);

 // ================= YF-S201: the turbine turns and the water moves =================
 {example('flow_meter');runFor(0.05);ev('draw()');const a0=st('flow1').ang,w0=st('flow1').wph;runFor(0.2);ev('draw()');const a1=st('flow1').ang,w1=st('flow1').wph;
  ck('YF-S201 at 12 L/min: the turbine in the window turns and the water streaks move while the program runs',a1!==a0&&w1!==w0,[a0,a1,w0,w1]);
  const svg=ev('DEVDRAW.yfs201(part("flow1"))');ck('  the drawing has the see-through window with the rotated turbine',/rotate\(/.test(svg)&&/<circle cx="40" cy="-80" r="30"/.test(svg),svg.slice(0,200));
  setA('flow1','flow','0');runFor(0.05);ev('draw()');const b0=st('flow1').ang;runFor(0.2);ev('draw()');
  ck('  no flow: the turbine stands still',st('flow1').ang===b0,[b0,st('flow1').ang]);
  ev('stopSim()');ev('draw()');const c0=st('flow1').ang;setA('flow1','flow','12');ev('draw()');ck('  stopped: nothing moves',st('flow1').ang===c0);}

 // ================= heater control: MAX31865 + PT100, heater, IRLZ44N =================
 example('heater_pid');runN(0.6,0.02);
 ck('Blue Pill heater example: banner, a reading near room temperature (25 °C) and full power while cold',/Heater control: set point 60\.0 C/.test(con())&&/T = 2[5-9]\.\d C  set 60\.0 C  heater 100\.0 %/.test(con()),con());
 {let on=0,off=0,ion=0;for(let i=0;i<40;i++){runFor(0.0013);const q=st('q1');if(q.on){on++;ion=Math.max(ion,st('heat1').i)}else off++}
  ck('  full power: the IRLZ44N is on (gate 3.3 V from PA0), the heater draws 12 V / 3.6 ohm = 3.33 A',on>30&&Math.abs(ion-3.333)<0.02,[on,off,ion]);}
 ck('  the MAX31865 converts by itself every 16.7 ms (automatic mode, 3-wire)',st('rtd1').convs>=30&&st('rtd1').r[0]===0xC0+0x10,st('rtd1'));
 ck('  the block warms up (40 W into 12 J/K: about 3 °C a second)',st('heat1').T>26.5&&st('heat1').T<29,st('heat1').T);
 // near the set point the PI controller cuts the power back: start the block at 58 °C
 ev('if(run)stopSim()');ev('loadExample(EXS.findIndex(e=>e.id=="heater_pid"))');setA('heat1','ambient','58');start();runN(2.4,0.02);
 {const m=[...con().matchAll(/T = ([\d.]+) C  set 60\.0 C  heater ([\d.]+) %/g)].map(x=>[+x[1],+x[2]]),last=m[m.length-1];
  ck('  room at 58 °C: the block is held near 60 °C and the heater duty drops well below 100 %',m.length>=3&&last&&Math.abs(last[0]-60)<1.5&&last[1]<60,JSON.stringify(m));}
 setA('rtd1','src','slider');setA('rtd1','temperature','95');runN(0.1,0.02);
 ck('  the reading above 90 °C: OVER-TEMPERATURE, the heater stays off',/OVER-TEMPERATURE: heater off/.test(con())&&(runN(0.2,0.02),/heater 0\.0 %  \(off: cut-off\)/.test(con())),con().slice(-300));
 setA('rtd1','probe','open');runN(0.1,0.02);
 ck('  a broken probe wire: the fault flag, status 80h (high threshold), heater off',/PROBE FAULT \(status 0x80\)/.test(con())&&!st('q1').on,con().slice(-200));
 setA('rtd1','probe','short');ev('$("con").textContent=""');runN(0.1,0.02);
 ck('  a shorted probe: status 40h (low threshold)',/PROBE FAULT \(status 0x40\)/.test(con()),con().slice(-200));
 // the LPC1768 version
 example('lpc_heater_pid');runN(0.7,0.05);
 ck('LPC1768 heater example (SSP1, PWM1.1): banner, reading near 25 °C, heater at full power, the MOSFET on',/Heater control: set point 60\.0 C/.test(con())&&/T = 2[5-9]\.\d C  set 60\.0 C  heater 100\.0 %/.test(con())&&st('rtd1').convs>20,con());
 // MAX31865 model: 1-shot timing, VBIAS, 3-wire setting, thresholds, through its SPI functions
 {example('blink');circuit(J('EXS.find(e=>e.id=="heater_pid").circuit'));runFor(0.001);   // a program that leaves the SPI pins alone: the test talks to the chip itself
  const tx=b=>ev(`(()=>{const p=part("rtd1"),s=devOf(p),d=I2CD.max31865;d.csOn(p,s);const r=[];for(const w of ${JSON.stringify(b)}){r.push(d.reply(p,s,{}));d.recv(p,s,w,{})}d.csOff(p,s);return JSON.stringify(r)})()`);
  ev('$("con").textContent=""');
  ck('MAX31865: the power-on registers read 00 00 00 FF FF 00 00 00 except what the program wrote; an invalid address reads FFh',(()=>{const r=JSON.parse(tx([0x03,0,0,0,0]));const q=JSON.parse(tx([0x0A,0]));return r.slice(1).join()==='255,255,0,0'&&q[1]===255})(),tx([0x03,0,0,0,0]));
  tx([0x80,0x00]);setA('rtd1','src','slider');setA('rtd1','temperature','100');setA('rtd1','probe','ok');ev('$("con").textContent=""');
  tx([0x80,0xB0|0x20]);   // VBIAS on and a 1-shot in the same write: the 430 ohm x 100 nF input filter has not settled (10.5 time constants = 0.45 ms)
  runFor(0.06);let r=JSON.parse(tx([0x01,0,0]));const code=((r[1]<<8)|r[2])>>1,R=code*430/32768;
  ck('  a 1-shot in the same write that switches VBIAS on: a warning, and the result reads a little low (138.39 ohm instead of 138.51)',warned('rtd1','settle')&&R<138.45&&R>138.3,R);
  runFor(0.02);tx([0x80,0xB0|0x20]);runFor(0.03);r=JSON.parse(tx([0x01,0,0]));const c2=((r[1]<<8)|r[2])>>1;
  ck('  a 1-shot takes 52 ms (60 Hz filter): no new result after 30 ms',c2===code,[c2,code]);
  runFor(0.03);r=JSON.parse(tx([0x01,0,0]));const R3=(((r[1]<<8)|r[2])>>1)*430/32768;
  ck('  ... after 60 ms: 100 °C on a 3-wire probe set as 3-wire = 138.51 ohm',Math.abs(R3-138.51)<0.03,R3);
  tx([0x80,0xA0]);runFor(0.06);r=JSON.parse(tx([0x01,0,0]));const R4=(((r[1]<<8)|r[2])>>1)*430/32768;
  ck('  the same probe with D4 = 0 (2-wire setting): the leads add 0.2 ohm and a warning tells to set D4',warned('rtd1','wires')&&Math.abs(R4-138.71)<0.03,R4);
  tx([0x80,0x20]);ck('  a 1-shot with VBIAS off: a warning (the result means nothing)',warned('rtd1','nobias'));
  tx([0x85,0x60,0x00]);tx([0x80,0xB0]);runFor(0.015);tx([0x80,0xB0|0x20]);runFor(0.06);r=JSON.parse(tx([0x01,0,0]));const f=JSON.parse(tx([0x07,0]))[1];
  ck('  a low fault threshold above the reading: the fault bit in 02h and status 40h',(r[2]&1)===1&&(f&0x40)===0x40,[r,f]);
  tx([0x80,0xB2]);ck('  writing D1 (fault clear) clears the status',JSON.parse(tx([0x07,0]))[1]===0);}

 // IRLZ44N and heater used wrongly (the heater program keeps running; parts tick)
 const HB={id:'heat1',type:'heater',x:640,y:300,attrs:{volts:'12',watts:'40',ambient:'25'}},SB={id:'sup1',type:'dcsup',x:820,y:520,attrs:{volts:'12'}},QB={id:'q1',type:'irlz44n',x:560,y:520,attrs:{}};
 circuit({parts:[HB,SB,QB],wires:[['sup1:+','heat1:H1','red'],['heat1:H2','q1:D','orange'],['q1:S','sup1:-','black'],['sup1:-','bluepill:GND.2','black']]});runN(0.05,0.01);
 ck('IRLZ44N with its gate wired to nothing: a "floating gate" warning, and it stays off',warned('q1','float')&&!st('q1').on);
 circuit({parts:[HB,SB,QB,{id:'r1',type:'res',x:420,y:620,attrs:{value:'10000'}}],wires:[['sup1:+','heat1:H1','red'],['heat1:H2','q1:D','orange'],['q1:S','sup1:-','black'],['sup1:-','bluepill:GND.2','black'],['r1:1','q1:G','yellow'],['r1:2','q1:S','black']]});runN(0.05,0.01);
 ck('  a 10 k resistor from G to S holds it off: no warning, VGS = 0 V',!warned('q1','float')&&!st('q1').on&&st('q1').vgs===0,st('q1'));
 circuit({parts:[HB,SB,QB],wires:[['sup1:+','heat1:H1','red'],['heat1:H2','q1:D','orange'],['q1:S','sup1:-','black'],['sup1:-','bluepill:GND.2','black'],['q1:G','bluepill:3V3.2','yellow']]});runN(0.05,0.01);
 ck('  gate on 3.3 V: on, the heater gets 12 V and 3.33 A',st('q1').on&&Math.abs(st('heat1').i-3.333)<0.01,[st('q1'),st('heat1').i]);
 circuit({parts:[HB,SB,QB],wires:[['sup1:+','heat1:H1','red'],['heat1:H2','q1:D','orange'],['q1:S','bluepill:GND.2','black'],['q1:G','sup1:+','yellow'],['sup1:-','bluepill:GND.2','black']]});setA('sup1','volts','20');runN(0.05,0.01);
 ck('  gate on a 20 V supply: above its ±16 V gate rating, the MOSFET is damaged',st('q1').burnt===true||/gate oxide/.test(con()),con().slice(-300));
 circuit({parts:[HB,SB],wires:[['sup1:+','heat1:H1','red'],['heat1:H2','bluepill:PA0','orange'],['sup1:-','bluepill:GND.2','black']]});runN(0.05,0.01);
 ck('heater with a lead on a pin: a warning (a pin gives 20 mA, the heater needs 3.3 A), no current',warned('heat1','gpio')&&st('heat1').i===0);

 // ================= motor health: ACS712, ADXL345, DC motor on an L298N =================
 example('motor_health');runN(1.7,0.02);
 ck('Blue Pill motor health example: the ACS712 zero point is 2.50 V, then about 0.16 A (no-load TT motor) and 0.03 g RMS of vibration, OK',/ACS712 zero point 2\.50 V\. Motor on\./.test(con())&&/I = 0\.1[4-8] A  vibration = 0\.0[2-4] g RMS  OK/.test(con()),con());
 ck('  ADXL345 found on I2C2 (DEVID E5h), measuring at 400 samples a second, ±4 g full resolution',!/not found/.test(con())&&J('devOf(part("acc1")).r[0x2C]')===0x0C&&J('devOf(part("acc1")).r[0x31]')===0x09);
 setA('mot1','load','70');runN(1.2,0.02);
 ck('  a mechanical load of 70 %: the motor slows, draws more current, and the program trips it',/TRIP: current too high/.test(con())&&(runN(0.5,0.02),st('mot1').rpm<20),con().slice(-300)+' rpm '+st('mot1').rpm);
 example('motor_health');setA('acc1','vib','0.5');runN(1.8,0.02);
 ck('  vibration 0.5 g peak (0.35 g RMS): TRIP on vibration, motor stopped',/vibration = 0\.3[3-7] g RMS  TRIP: vibration too high/.test(con()),con().slice(-300));
 example('lpc_motor_health');runN(1.7,0.05);
 ck('LPC1768 motor health example (AD0.5, I2C2): zero point 2.50 V, about 0.16 A, 0.03 g RMS, OK',/ACS712 zero point 2\.50 V\. Motor on\./.test(con())&&/I = 0\.1[3-9] A  vibration = 0\.0[2-4] g RMS  OK/.test(con()),con());
 // ACS712: direction and size of the current, through a heater (12 V / 3.6 ohm = 3.33 A)
 {const A={id:'acs1',type:'acs712',x:460,y:380,attrs:{}},w=[['acs1:VCC','bluepill:5V','red'],['acs1:GND','bluepill:GND.3','black'],['sup1:-','bluepill:GND.2','black'],['heat1:H2','sup1:-','black']];
  ev('setBoard("bluepill")');circuit({parts:[A,HB,SB],wires:[...w,['sup1:+','acs1:IP+','red'],['acs1:IP-','heat1:H1','red']]});runN(0.03,0.01);
  const v1=ev('I2CD.acs712.avolt(part("acs1"),"OUT")');
  ck('ACS712: 3.33 A from IP+ to IP-: OUT = 2.5 V + 0.185 V/A x 3.33 A = 3.12 V',Math.abs(st('acs1').i-3.333)<0.01&&Math.abs(v1-3.117)<0.012,[st('acs1').i,v1]);
  circuit({parts:[A,HB,SB],wires:[...w,['sup1:+','acs1:IP-','red'],['acs1:IP+','heat1:H1','red']]});runN(0.03,0.01);const v2=ev('I2CD.acs712.avolt(part("acs1"),"OUT")');
  ck('  the other way round (IP- to IP+): OUT below 2.5 V (1.88 V)',st('acs1').i<-3.3&&Math.abs(v2-1.883)<0.012,[st('acs1').i,v2]);
  circuit({parts:[A,HB,SB],wires:[['acs1:GND','bluepill:GND.3','black'],['sup1:-','bluepill:GND.2','black'],['heat1:H2','sup1:-','black'],['sup1:+','acs1:IP+','red'],['acs1:IP-','heat1:H1','red']]});runN(0.03,0.01);
  ck('  without VCC the output gives nothing',ev('I2CD.acs712.avolt(part("acs1"),"OUT")')===null);
  circuit({parts:[A,HB,SB],wires:[...w,['sup1:+','acs1:IP+','red'],['acs1:IP-','heat1:H1','red']]});setA('sup1','volts','24');runN(0.03,0.01);
  ck('  24 V on the heater: 6.7 A, outside the ±5 A range: a warning',warned('acs1','range'));}
 // ADXL345 on SPI (mode 3), a test program
 {const R=fwLoad('bluepill','bp_adxl_spi',{parts:[{id:'acc1',type:'adxl345',x:300,y:20,attrs:{ax:'0',ay:'0',az:'1',vib:'0',vhz:'50',vaxis:'z'}}],
   wires:[['acc1:GND','bluepill:GND.2','black'],['acc1:VCC','bluepill:3V3.2','red'],['acc1:CS','bluepill:PA4','yellow'],['acc1:SCL','bluepill:PA5','orange'],['acc1:SDA','bluepill:PA7','blue'],['acc1:SDO','bluepill:PA6','green']]});
  runN(0.06,0.005);const r=i=>R.w('res',i),s16=(a,b)=>((r(b)<<8|r(a))<<16)>>16;
  ck('ADXL345 on 4-wire SPI (mode 3): DEVID E5h, BW_RATE 0Ah after reset, POWER_CTL reads back 08h',r(15)===0xAA&&r(0)===0xE5&&r(1)===0x0A&&r(2)===0x08,[0,1,2,15].map(r));
  ck('  a multi-byte read (MB = 1) of 32h-37h: X 0, Y 0, Z +1 g = 256 counts at full resolution',s16(4,5)===0&&s16(6,7)===0&&s16(8,9)===256,[s16(4,5),s16(6,7),s16(8,9)]);
  ck('  INT_SOURCE: DATA_READY set before the read (83h: with overrun, several samples were waiting), cleared by reading the data (02h)',r(3)===0x83&&r(10)===0x02,[r(3),r(10)]);
  ck('  without MB the address stays: 36h read twice',r(11)===r(12)&&r(11)===0x00,[r(11),r(12)]);}
 // ADXL345 model: I2C only with CS high, the address follows SDO
 ck('ADXL345: I2C address 53h with SDO low or open, 1Dh with SDO high; CS low (SPI mode) ignores I2C',J(`(()=>{const p=part("acc1"),d=I2CD.adxl345,o=[];o.push(d.match(p,0x53),d.match(p,0x1D));
   wires.push(['acc1:SDO','bluepill:3V3.1','red']);ver++;o.push(d.match(p,0x53),d.match(p,0x1D));wires.pop();wires=wires.filter(w=>!w.includes('acc1:CS'));wires.push(['acc1:CS','bluepill:GND.1','black']);ver++;o.push(d.match(p,0x53));return o})()`).join()==='x,,,x,',
  J(`(()=>{const p=part("acc1"),d=I2CD.adxl345;return [d.match(p,0x53),d.match(p,0x1D)]})()`));

 // ================= conveyor sorting: E18-D80NK, LJ12A3 + PC817, emergency stop, tower light, IRLZ44N, servo =================
 ev('setBoard("bluepill")');example('conveyor_sort');runN(0.3,0.02);
 const lamps=()=>st('tw1').lv.map(v=>v>0?1:0).join('');
 ck('Blue Pill conveyor example: RUNNING, the green lamp lit through the IRLZ44N on PB0, red off; no warnings',/RUNNING/.test(con())&&lamps()==='001'&&st('q1').on&&!st('q2').on&&J('parts.every(p=>!Object.keys(devOf(p).w||{}).length)'),con()+' '+lamps());
 ck('  the PC817 channel 1 is off (no metal), its jumper is removed, PA1 reads HIGH through its pull-up',!st('opt1').on[0]&&pin('PA1')===1,pin('PA1'));
 act('ir1','pass');runN(0.06,0.01);ck('  "Pass an object" on the E18-D80NK: OUT pulled low while it sees it',lv('ir1:OUT')===0);
 runN(0.3,0.02);ck('  ... the part is counted (EXTI0 falling edge)',/parts 1   metal \(diverted\) 0/.test(con()),con().slice(-200));
 act('ind1','pass');runN(0.05,0.01);
 ck('  "Pass a metal part" on the LJ12A3 (24 V): it pulls its black wire low, PC817 channel 1 turns on, PA1 reads LOW',st('ind1').on&&st('opt1').on[0]&&pin('PA1')===0,JSON.stringify([st('ind1'),st('opt1'),pin('PA1')]));
 runN(0.15,0.01);ck('  ... counted as metal and the servo swings to 90° (1.5 ms pulse)',/metal \(diverted\) 1/.test(con())&&Math.abs(st('sv1').pw*1e6-1500)<5,con().slice(-200)+' pw '+st('sv1').pw);
 runN(0.25,0.01);ck('  ... the servo (powered from 5 V) has turned to 90°',st('sv1').pwr===true&&Math.abs(st('sv1').angle-90)<3,JSON.stringify(st('sv1')));
 runN(0.8,0.02);ck('  0.8 s later the diverter is back at 0° (1.0 ms)',Math.abs(st('sv1').pw*1e6-1000)<5&&st('sv1').angle<3,JSON.stringify(st('sv1')));
 // the emergency stop: contacts bounce, the station stops, releasing it does not restart, 's' does
 {act('es1','press');const seen=[];for(let i=0;i<30;i++){runFor(0.0002);seen.push(pin('PA2'))}
  const flips=seen.reduce((n,v,i)=>n+(i&&v!==seen[i-1]?1:0),0);
  ck('Emergency stop pressed: the NC contact chatters for about 2 ms, then opens (PA2 HIGH)',flips>=2&&seen[seen.length-1]===1,seen.join(''));}
 runN(0.1,0.01);
 ck('  the program stops the station: EMERGENCY STOP, red lamp on, green off, diverter home',/EMERGENCY STOP: station stopped/.test(con())&&lamps()==='100'&&Math.abs(st('sv1').pw*1e6-1000)<5,con().slice(-200)+' '+lamps());
 act('ir1','pass');runN(0.3,0.02);ck('  while stopped, parts are not counted',!/parts 2/.test(con()));
 send('s');runN(0.1,0.02);ck('  "s" while it is still pressed: release it first',/release the emergency stop first/.test(con()));
 act('es1','release');runN(0.1,0.02);ck('  twisted free: the station stays stopped and asks for "s"',/emergency stop released: send 's' to start/.test(con())&&lamps()==='100',con().slice(-200));
 send('s');runN(0.1,0.02);ck('  "s": RUNNING again, green lamp',/RUNNING\r?\n[^]*RUNNING/.test(con())&&lamps()==='001',con().slice(-200));
 // the NO contact and a broken wire
 ck('  the NO contact 23-24 is open while released and the NC 11-12 closed',J('devOf(part("es1")).nc')===true&&J('devOf(part("es1")).no')===false);
 ev('wires=wires.filter(w=>!w.includes("es1:12"));ver++;M.setPin()');runN(0.1,0.02);
 ck('  a broken wire on the NC contact stops the station too (fail-safe)',/EMERGENCY STOP: station stopped[^]*EMERGENCY STOP: station stopped/.test(con()),con().slice(-200));
 // the PC817 jumper left on: the sensor's black wire is tied to the board's GND, the channel is always on
 example('conveyor_sort');setA('opt1','j1','on');runN(0.1,0.02);
 ck('PC817 with jumper 1 left on: the input G is on the board GND, so 24 V sits across IN1-G and the channel is always on',st('opt1').on[0]===true&&pin('PA1')===0);
 // the LPC1768 version
 example('lpc_conveyor');runN(0.3,0.05);
 ck('LPC1768 conveyor example: RUNNING, green lamp (P0.16)',/RUNNING/.test(con())&&lamps()==='001',con());
 act('ir1','pass');runN(0.3,0.05);act('ind1','pass');runN(0.15,0.05);
 ck('  an object and a metal part: counted, servo on P2.0 at 1.5 ms',/parts 1   metal \(diverted\) 1/.test(con())&&Math.abs(st('sv1').pw*1e6-1500)<5,con().slice(-200)+' '+st('sv1').pw);
 act('es1','press');runN(0.1,0.05);ck('  emergency stop on P0.9: stopped, red lamp',/EMERGENCY STOP/.test(con())&&lamps()==='100');
 ev('setBoard("bluepill")');

 // ================= sensors and outputs used wrongly =================
 const E={id:'ir1',type:'e18d80nk',x:260,y:140,attrs:{object:'yes',dist:'20',range:'30',surface:'white'}};
 example('blink');circuit({parts:[E],wires:[['ir1:VCC','bluepill:5V','red'],['ir1:GND','bluepill:GND.1','black'],['ir1:OUT','bluepill:PA0','yellow']]});runN(0.02,0.01);
 ck('E18-D80NK: a white object at 20 cm with the range set to 30 cm is seen (OUT low)',st('ir1').on===true);
 setA('ir1','surface','black');runN(0.02,0.01);ck('  a black one at 20 cm is not (black reflects 30 %: about 9 cm)',st('ir1').on===false);
 setA('ir1','dist','8');runN(0.02,0.01);ck('  ... at 8 cm it is',st('ir1').on===true);
 setA('ir1','object','no');runN(0.02,0.01);ck('  nothing in front: the output is open (not driven): the pin needs its pull-up',st('ir1').on===false&&ev('I2CD.e18d80nk.drive(part("ir1"),devOf(part("ir1")),"OUT")')===null);
 const L={id:'ind1',type:'lj12a3',x:700,y:140,attrs:{metal:'steel',dist:'3.9',out:'oc'}};
 circuit({parts:[L,SB],wires:[['ind1:VCC','sup1:+','red'],['ind1:GND','sup1:-','blue'],['sup1:-','bluepill:GND.1','black']]});setA('sup1','volts','24');runN(0.02,0.01);
 ck('LJ12A3: steel at 3.9 mm is seen (4 mm switching distance)',st('ind1').on===true);
 setA('ind1','dist','4.3');runN(0.02,0.01);ck('  moved to 4.3 mm: still on (10 % hysteresis: it lets go at 4.4 mm)',st('ind1').on===true);
 setA('ind1','dist','4.5');runN(0.02,0.01);ck('  at 4.5 mm: off',st('ind1').on===false);
 setA('ind1','metal','aluminium');setA('ind1','dist','2');runN(0.02,0.01);ck('  aluminium at 2 mm: not seen (factor 0.4: 1.6 mm)',st('ind1').on===false);
 setA('ind1','dist','1.5');runN(0.02,0.01);ck('  ... at 1.5 mm it is',st('ind1').on===true);
 circuit({parts:[L],wires:[['ind1:VCC','bluepill:5V','red'],['ind1:GND','bluepill:GND.1','black']]});runN(0.02,0.01);
 ck('  on the board\'s 5 V (it needs 6-36 V): a warning and it sees nothing',warned('ind1','low')&&st('ind1').on===false);
 const TW={id:'tw1',type:'tower',x:840,y:140,attrs:{volts:'24'}};
 circuit({parts:[TW,SB,QB],wires:[['tw1:COM','sup1:+','red'],['tw1:AMB','q1:D','orange'],['q1:S','sup1:-','black'],['sup1:-','bluepill:GND.1','black'],['q1:G','bluepill:3V3.2','yellow']]});setA('sup1','volts','24');runN(0.02,0.01);
 ck('Tower light: amber pulled to the 24 V − by the MOSFET: amber lit, the others dark',lamps()==='010',lamps());
 setA('sup1','volts','12');runN(0.02,0.01);ck('  on a 12 V supply: a warning (it needs 18 V or more) and nothing lights',warned('tw1','low')&&lamps()==='000',lamps());
 setA('sup1','volts','30');runN(0.02,0.01);ck('  30 V: above its +10 % range, a warning (the LEDs run hot)',warned('tw1','over')&&lamps()==='010',JSON.stringify(st('tw1')));
 circuit({parts:[TW,SB],wires:[['tw1:COM','sup1:+','red'],['tw1:RED','bluepill:PA0','red'],['sup1:-','bluepill:GND.1','black']]});setA('sup1','volts','24');runN(0.02,0.01);
 ck('  a colour wire straight on a pin: a warning (24 V would reach the pin)',warned('tw1','gpio'),ev('JSON.stringify(devOf(part("tw1")).w||null)'));
 const O={id:'opt1',type:'pc817',x:300,y:200,attrs:{j1:'off',j2:'on',j3:'on',j4:'on'}};
 circuit({parts:[O,SB],wires:[['opt1:IN2','sup1:+','red'],['opt1:GI2','sup1:-','black'],['sup1:-','bluepill:GND.1','black']]});setA('sup1','volts','2.5');runN(0.02,0.01);
 ck('PC817: 2.5 V on an input is too little to turn the channel on (LED + resistor)',st('opt1').on[1]===false);
 setA('sup1','volts','5');runN(0.02,0.01);ck('  5 V turns channel 2 on',st('opt1').on[1]===true);
 setA('sup1','volts','27');runN(0.02,0.01);ck('  27 V: above its 24 V input rating, a warning',warned('opt1','hv2'));
 ev('stopSim()');

 console.log(fails?fails+' FAILED':'all passed');process.exit(fails?1:0);
})().catch(e=>{console.error(e);process.exit(1)});
