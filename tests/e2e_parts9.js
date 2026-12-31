// Parts group 9 (1 Jan 2027): the 15 parts the user chose from the "coming soon" list (Keypad 4x3, traffic light module, KY-023 joystick, LM35,
// Sharp GP2Y0A21, FSR 402, TM1637, DRV8825, APA102, SHT31, PCF8574, SH1106, MPR121, QMC5883L, ST7789), checked against their data sheets with
// real Blue Pill firmware (tests/fw/bp/bp_gpio9.c, bp_drv9.c, bp_i2c9.c, bp_spi9.c), what goes wrong when a part is used wrongly, the parts library
// (no "coming soon" parts any more) and the drawings' scale (1 mm = 7.874 px, the same for width and height).
const {load}=require('./harness');
let fails=0;const ck=(n,c,x)=>{console.log((c?'PASS ':'FAIL ')+n+(c?'':'   got '+String(x).slice(0,400)));if(!c)fails++};
(async()=>{
 const T=await load();const ev=s=>T.ev(s),J=s=>JSON.parse(T.ev('JSON.stringify('+s+')'));
 const con=()=>ev('$("con").textContent');
 const runTo=s=>ev(`(()=>{const end=${s};while(simNow()<end&&!M.halted){simT=simNow();tickC0=M.cy;tickClk=M.sysclk();const e2=Math.min(end,simNow()+0.01);btnTick();M.setPin();let n=0;while(simNow()<e2&&!M.halted){M.step();if(!(++n&1023))M.setPin()}devStep(simNow());termPoll(simNow())}if(sbuf){$('con').textContent+=sbuf;sbuf=''}return simNow()})()`);
 const start=()=>ev('$("con").textContent="";doRun();clearInterval(fwTimer);tickC0=M.cy;tickClk=M.sysclk()');
 const act=js=>ev(`(()=>{${js}})();ver++`);
 const warned=(id,k)=>ev(`!!(devOf(part("${id}")).w||{})["${k}"]`);
 const warns=id=>J(`Object.keys(devOf(part("${id}")).w||{})`);
 const noWarn=()=>J(`parts.map(p=>[p.id,Object.keys(devOf(p).w||{})]).filter(x=>x[1].length)`);
 let SYM=null;
 const fwLoad=(board,fw,circ)=>{const fs=require('fs'),path=require('path'),cp=require('child_process'),out=path.join(__dirname,'fw/out/'+fw),nm=cp.execSync('arm-none-eabi-nm '+out+'.elf').toString(),
   sym=x=>parseInt(nm.match(new RegExp('^([0-9a-f]+) \\w '+x+'$','m'))[1],16);SYM=sym;
  ev('if(run)stopSim()');ev(`setBoard("${board}")`);ev(`applyCircuit(${JSON.stringify(circ)})`);const b=fs.readFileSync(out+'.bin');
  ev(`(()=>{const im=parseFw(b64("${b.toString('base64')}"));setFw({name:"${fw}.bin",bytes:im,src:null,dirty:false,used:${b.length}})})()`);
  start();return{w:(x,i)=>ev(`M.rd(${sym(x)+(i||0)*4},4)>>>0`)}};
 const W=a=>a.map(w=>w.concat(['blue']));
 const NEW=['kp3','traffic','joy','lm35','gp2y0a21','fsr','tm1637','drv8825','apa102','sht31','pcf8574','sh1106','mpr121','qmc5883l','tft7789'];

 // ================= the parts library =================
 {const r=J(`(()=>{const r=run;run=false;apOpen();Object.assign(AP,{cat:"all",q:"",iface:"any"});apDraw();const cs=[...document.querySelectorAll("#apList .ap-cd")],ty=cs.map(c=>c.dataset.ty||''),txt=document.querySelector('#addp').textContent,badge=document.querySelectorAll('#addp .ap-soon').length,count=$('apCount').textContent;apClose();run=r;
   return{n:cs.length,noTy:ty.filter(t=>!t).length,soon:/Coming soon|Show coming soon/.test(txt),badge,count,missing:${JSON.stringify(NEW)}.filter(t=>!ty.includes(t))}})()`);
  ck('the parts library lists the 15 new parts, ready to add',r.missing.length===0,r.missing);
  ck('  no "coming soon" parts and no "Show coming soon" switch any more: every card is a part that can be added',r.noTy===0&&!r.soon&&r.badge===0&&r.count==r.n+' parts',JSON.stringify(r));}
 ck('every new part draws without an error and has its pins',J(`${JSON.stringify(NEW)}.every(t=>{applyCircuit({parts:[{id:'x1',type:t,x:400,y:300}],wires:[]});draw();return Object.keys(D[t].pins).length>=2&&document.querySelector('#cvd [data-p="x1"]')})`)===true&&T.errs.length===0,T.errs);
 {const p=J('[D.kp3.pins.R2[0]-D.kp3.pins.R1[0],D.traffic.pins.Y[0]-D.traffic.pins.G[0],D.joy.pins.VRx[0]-D.joy.pins["+5V"][0],D.tm1637.pins.DIO[1]-D.tm1637.pins.CLK[1],D.drv8825.pins.M0[1]-D.drv8825.pins.EN[1],D.drv8825.pins.VMOT[0]-D.drv8825.pins.EN[0],D.sht31.pins.GND[0]-D.sht31.pins.VIN[0],D.pcf8574.pins.P1[0]-D.pcf8574.pins.P0[0],D.tft7789.pins.VCC[0]-D.tft7789.pins.GND[0]]');
  ck('drawing scale: header pins 2.54 mm = 20 px apart; the DRV8825 rows 12.7 mm (100 px) apart, as on the carrier',p.join()=='20,20,20,20,20,100,20,20,20',p.join());}
 {const r=J(`(()=>{const o={};for(const [t,w,h] of [['traffic',21,56],['joy',26,34],['tm1637',42,24],['drv8825',15.24,20.32],['pcf8574',48,17],['sh1106',35.4,33.5],['tft7789',32,44],['qmc5883l',14.5,13.5],['mpr121',30,20]]){applyCircuit({parts:[{id:'x1',type:t,x:400,y:300}],wires:[]});draw();const g=document.querySelector('#cvd [data-p="x1"]');const rs=[...g.querySelectorAll('rect')].map(r=>[+r.getAttribute('width'),+r.getAttribute('height')]);o[t]=[rs.some(([a,b])=>Math.abs(a-mm6(w))<1&&Math.abs(b-mm6(h))<1)]}return o})()`);
  ck('  the boards at their real size, one scale for width and height: traffic light 21 x 56, joystick 26 x 34, TM1637 42 x 24, DRV8825 15.24 x 20.32, PCF8574 48 x 17, SH1106 35.4 x 33.5, ST7789 32 x 44, GY-271 14.5 x 13.5, MPR121 30 x 20 mm',Object.values(r).every(([a])=>a),JSON.stringify(r));}

 // ================= the models against their documents =================
 ck('Sharp GP2Y0A21 typical curve: 2.3 V at 10 cm, 0.4 V at 80 cm (data sheet: 0.4 V typ. at 80 cm, 1.9 V more at 10 cm), 3.15 V peak at 6 cm',J('[sharpV(10),sharpV(80),sharpV(6),sharpV(30)].map(v=>+v.toFixed(2))').join()=='2.3,0.4,3.15,0.92',J('[sharpV(10),sharpV(80),sharpV(6),sharpV(30)]'));
 ck('FSR 402: about 30 k at 0.2 N, 6 k at 1 N, 1 k at 10 N, 250 ohm at 100 N, open (10 Mohm) below 0.1 N',J('[fsrOhmN(0.2),fsrOhmN(1),fsrOhmN(10),fsrOhmN(100),fsrOhmN(0.05)].map(v=>Math.round(v))').join()=='30000,6000,1000,250,10000000',J('[fsrOhmN(0.2),fsrOhmN(1),fsrOhmN(10),fsrOhmN(100)]'));
 ck('Sensirion CRC-8 (polynomial 31h, init FFh): BEEFh gives 92h (the data sheet example)',J('crc31([0xBE,0xEF])')===0x92,J('crc31([0xBE,0xEF])'));

 // ================= GPIO and analog parts on the Blue Pill =================
 const G9={parts:[{id:'kp1',type:'kp3',x:120,y:420},{id:'tl1',type:'traffic',x:560,y:700},{id:'joy1',type:'joy',x:760,y:420},{id:'lm1',type:'lm35',x:980,y:420},
   {id:'ir1',type:'gp2y0a21',x:1120,y:420,attrs:{distance:'20'}},{id:'fsr1',type:'fsr',x:1400,y:420},{id:'r1',type:'res',x:1420,y:520,attrs:{value:'10000'}},{id:'tm1',type:'tm1637',x:900,y:120}],
  wires:W([['kp1:R1','bluepill:PA8'],['kp1:R2','bluepill:PA9'],['kp1:R3','bluepill:PA10'],['kp1:R4','bluepill:PA11'],['kp1:C1','bluepill:PB12'],['kp1:C2','bluepill:PB13'],['kp1:C3','bluepill:PB14'],
   ['tl1:G','bluepill:PB5'],['tl1:Y','bluepill:PB8'],['tl1:R','bluepill:PB9'],['tl1:GND','bluepill:GND.1'],
   ['joy1:GND','bluepill:GND.2'],['joy1:+5V','bluepill:3V3.1'],['joy1:VRx','bluepill:PA0'],['joy1:VRy','bluepill:PA1'],['joy1:SW','bluepill:PB15'],
   ['lm1:+Vs','bluepill:5V'],['lm1:VOUT','bluepill:PA2'],['lm1:GND','bluepill:GND.2'],
   ['ir1:VCC','bluepill:5V'],['ir1:GND','bluepill:GND.2'],['ir1:VO','bluepill:PA3'],
   ['fsr1:1','bluepill:3V3.1'],['fsr1:2','bluepill:PA4'],['r1:1','bluepill:PA4'],['r1:2','bluepill:GND.2'],
   ['tm1:CLK','bluepill:PB10'],['tm1:DIO','bluepill:PB11'],['tm1:VCC','bluepill:5V'],['tm1:GND','bluepill:GND.1']])};
 {const f=fwLoad('bluepill','bp_gpio9',G9);runTo(0.25);
  ck('TM1637: start, 0x40, 0xC0 + four digits, 0x8F: the display shows "12:34" at full brightness, every byte acknowledged',J('Array.from(devOf(part("tm1")).ram.slice(0,4))').join()=='6,219,79,102'&&J('devOf(part("tm1")).on')&&J('devOf(part("tm1")).pw')===7&&f.w('res',9)===1&&f.w('res',7)===0,J('[Array.from(devOf(part("tm1")).ram),devOf(part("tm1")).on,devOf(part("tm1")).pw]')+' miss '+f.w('res',7));
  ck('  no key: the scan reads 0; the joystick at rest gives half of 3.3 V (2048 ± 2), SW high (pull-up)',f.w('res',0)===0&&Math.abs(f.w('res',1)-2048)<=2&&Math.abs(f.w('res',2)-2048)<=2&&f.w('res',6)===1,[f.w('res',0),f.w('res',1),f.w('res',2),f.w('res',6)]);
  ck('  LM35 at 25 °C on 5 V: 250 mV = ADC 310; Sharp at 20 cm: 1.3 V = ADC 1613; FSR with no force: over 10 Mohm against the 10 k pull-down, 3 mV (ADC about 4)',Math.abs(f.w('res',3)-310)<=2&&Math.abs(f.w('res',4)-1613)<=3&&f.w('res',5)<=6,[f.w('res',3),f.w('res',4),f.w('res',5)]);
  act('kp3Press(part("kp1"),7,true)');runTo(0.3);
  ck('Keypad 4×3: key 8 (row 3, column 2) pressed: the program scanning the rows reads key 8',f.w('res',0)===8,f.w('res',0));
  act('part("kp1").kd=[9]');runTo(0.35);ck('  key * (row 4, column 1)',f.w('res',0)===10,f.w('res',0));
  act('part("kp1").kd=[]');runTo(0.4);ck('  released: none',f.w('res',0)===0,f.w('res',0));
  act('part("joy1").attrs.x="100";part("joy1").attrs.y="-100";part("joy1").jsw=1');runTo(0.45);
  ck('Joystick pushed right and down, stick pressed: VRx full scale, VRy 0, SW low',f.w('res',1)>=4090&&f.w('res',2)<=5&&f.w('res',6)===0,[f.w('res',1),f.w('res',2),f.w('res',6)]);
  act('part("lm1").attrs.temperature="100"');act('part("ir1").attrs.distance="10"');act('part("fsr1").attrs.force="102"');runTo(0.55);
  const fsr=J('fsrOhm(part("fsr1"))'),exp=Math.round(3.3*10000/(10000+fsr)/3.3*4095);
  ck('LM35 at 100 °C: 1.00 V (ADC 1241); Sharp at 10 cm: 2.3 V (ADC 2854); FSR at 102 g (1 N, 6 k) with 10 k to GND: 2.06 V (ADC '+exp+')',Math.abs(f.w('res',3)-1241)<=2&&Math.abs(f.w('res',4)-2854)<=3&&Math.abs(f.w('res',5)-exp)<=3,[f.w('res',3),f.w('res',4),f.w('res',5)]);
  act('part("fsr1").attrs.force="10200"');runTo(0.6);
  ck('  FSR at 10.2 kg (100 N, 250 ohm): 3.22 V, read exactly (a resistor divider above 2.31 V no longer reads full scale)',Math.abs(f.w('res',5)-Math.round(10000/10250*4095))<=3,f.w('res',5));
  act('part("ir1").attrs.distance="50"');runTo(0.6+0.004);const a=f.w('res',4);runTo(0.65);
  ck('Sharp: the output changes only at the next measurement (one every 38.3 ms): just after the change it still reads the old value',a>2800&&f.w('res',4)<800,[a,f.w('res',4)]);
  // traffic lights: phase and current
  const ph=()=>[f.w('res',8),J('devOf(part("tl1")).I.map(x=>+(x*1000).toFixed(1))')];runTo(0.7);let q=ph();
  ck('Traffic light module: the lamp of each phase lit from a 3.3 V pin through 330 ohm (red about 3.4 mA, green 2.9 mA), the others off',(q[0]===0?q[1][0]>2.5&&q[1][1]===0&&q[1][2]===0:q[0]===1?q[1][1]>2.5&&q[1][0]===0:q[1][2]>2.5&&q[1][0]===0)&&J('Math.max(...devOf(part("tl1")).I)')<0.004,JSON.stringify(q));
  runTo(1.2);const n0=f.w('res',10);runTo(1.5);
  ck('TM1637: the count is updated every 100 ms (three updates in 0.3 s) and shown: '+J('Array.from(devOf(part("tm1")).ram.slice(0,4)).map(x=>hex2(x)).join(" ")'),f.w('res',10)-n0===3&&f.w('res',7)===0,f.w('res',10)-n0);
  ck('  no warnings in a correct circuit (TM1637 at 5 V: open-drain pins, so no 0.7 x VDD problem)',noWarn().length===0,JSON.stringify(noWarn()));}
 {fwLoad('bluepill','bp_gpio9_pp',G9);runTo(0.2);
  ck('wrong: DIO push-pull: the pin drives high while the TM1637 pulls DIO low for the ACK, and the part says so',warned('tm1','ackc'),JSON.stringify(warns('tm1')));}
 {fwLoad('bluepill','bp_gpio9_fast',G9);runTo(0.2);
  ck('wrong: no delays at 72 MHz: CLK high / low far below 400 ns, the part warns that a real chip can miss bits',warned('tm1','hi')||warned('tm1','lo'),JSON.stringify(warns('tm1')));}

 // ================= DRV8825 =================
 const until=(f,i,tmax)=>{let t=+ev('simNow()');while(f.w('res',i)!==1&&t<tmax)t=runTo(t+0.0005);return f.w('res',i)===1};
 const DRV={parts:[{id:'drv1',type:'drv8825',x:500,y:300},{id:'m1',type:'nema17',x:760,y:420},{id:'ps1',type:'dcsup',x:500,y:600,attrs:{volts:'12'}}],
  wires:W([['drv1:STEP','bluepill:PA0'],['drv1:DIR','bluepill:PA1'],['drv1:SLP','bluepill:PA2'],['drv1:RST','bluepill:PA2'],['drv1:M0','bluepill:PA3'],['drv1:M1','bluepill:PA4'],['drv1:M2','bluepill:PA5'],['drv1:EN','bluepill:PA6'],
   ['drv1:VMOT','ps1:+'],['drv1:GND','ps1:-'],['drv1:GND.2','bluepill:GND.1'],['drv1:A1','m1:A+'],['drv1:A2','m1:A-'],['drv1:B1','m1:B+'],['drv1:B2','m1:B-']])};
 {const f=fwLoad('bluepill','bp_drv9',DRV),E=()=>J('devOf(part("drv1")).e'),out=[];
  for(let i=0;i<=7;i++){until(f,i,0.2);out.push(E())}
  ck('DRV8825: SLP and RST low (or open: the chip pulls them low): STEP ignored, and the part says why',out[0]===0&&warned('drv1','slp'),out[0]+' '+warns('drv1'));
  ck('  pulses within 1.7 ms of SLP going high are lost (tWAKE)',out[1]===0&&warned('drv1','wake'),out[1]+' '+warns('drv1'));
  ck('  then ten pulses at full step (M2-M0 = 000): +10 full steps',out[2]===160,out[2]);
  ck('  M2-M0 = 101 (1/32 step): 32 pulses = one full step',out[3]-out[2]===16,out[3]-out[2]);
  ck('  STEP high for only 1 us (1.9 us needed): not seen, with a note',out[4]===out[3]&&warned('drv1','hi'),out[4]-out[3]);
  ck('  EN high: outputs off and STEP ignored (unlike the A4988, which keeps counting)',out[5]===out[4]&&warned('drv1','en'),out[5]-out[4]);
  ck('  EN low, DIR low, 16 pulses at 1/32: half a full step back',out[6]-out[5]===-8,out[6]-out[5]);
  ck('  DIR changed about 150 ns before the STEP edge: the 650 ns set-up time is reported',warned('drv1','ds'),warns('drv1'));
  runTo(0.25);const m=J('devOf(part("m1"))');
  const nw=J('(()=>{const w=nemaWiring(part("m1"));return w&&[w.drv.id,w.bad||"",w.sign]})()');
  ck('  the NEMA 17 on A1 / A2 / B1 / B2 is driven by the DRV8825 (its coil pins found); pulses 13 us apart (77 000 full steps a second) are far too fast, so it stalls and says so',nw&&nw[0]=='drv1'&&nw[1]===''&&m.pos!==0&&warned('m1','fast'),JSON.stringify([nw,m.pos,warns('m1')]));
  ck('  I = 2 x Vref on the carrier: 0.50 V gives 1.00 A a coil',J('I2CD.drv8825.amps(part("drv1"))')===1,J('I2CD.drv8825.amps(part("drv1"))'));}
 {const C=JSON.parse(JSON.stringify(DRV));C.parts[2].attrs.volts='6';const f=fwLoad('bluepill','bp_drv9',C);until(f,7,0.2);
  ck('wrong: VMOT at 6 V (the DRV8825 needs 8.2-45 V, no logic supply): it stays off and says so',J('devOf(part("drv1")).e')===0&&warned('drv1','vm'),warns('drv1'));}

 // ================= I2C parts: SHT31, PCF8574, MPR121, QMC5883L, SH1106 on one bus =================
 const I9={parts:[{id:'sht1',type:'sht31',x:500,y:200},{id:'pcf1',type:'pcf8574',x:760,y:200},{id:'btn1',type:'btn',x:900,y:420,attrs:{bounce:'none'}},{id:'mpr1',type:'mpr121',x:500,y:480},
   {id:'qmc1',type:'qmc5883l',x:760,y:520},{id:'sh1',type:'sh1106',x:1100,y:220}],
  wires:W([['sht1:VIN','bluepill:3V3.1'],['sht1:GND','bluepill:GND.1'],['sht1:SCL','bluepill:PB6'],['sht1:SDA','bluepill:PB7'],
   ['pcf1:VCC','bluepill:3V3.1'],['pcf1:GND','bluepill:GND.1'],['pcf1:SCL','bluepill:PB6'],['pcf1:SDA','bluepill:PB7'],['pcf1:INT','bluepill:PB0'],['pcf1:P4','btn1:1.l'],['btn1:2.l','bluepill:GND.2'],
   ['mpr1:VCC','bluepill:3V3.2'],['mpr1:GND','bluepill:GND.2'],['mpr1:SCL','bluepill:PB6'],['mpr1:SDA','bluepill:PB7'],['mpr1:ADD','bluepill:GND.2'],
   ['qmc1:VCC','bluepill:3V3.2'],['qmc1:GND','bluepill:GND.2'],['qmc1:SCL','bluepill:PB6'],['qmc1:SDA','bluepill:PB7'],
   ['sh1:VDD','bluepill:3V3.2'],['sh1:GND','bluepill:GND.2'],['sh1:SCL','bluepill:PB6'],['sh1:SDA','bluepill:PB7']])};
 {const f=fwLoad('bluepill','bp_i2c9',I9),r=i=>f.w('res',i);let t=0;while(r(20)!==1&&t<1.2)t=runTo(t+0.01);runTo(t+0.06);
  ck('SHT31: a read header 1 ms after 2400h (single shot, no clock stretching) is not acknowledged: the sensor is still measuring (up to 15 ms), and the part says so',r(0)===1&&warned('sht1','early'),r(0)+' '+warns('sht1'));
  ck('  16 ms later: 25.0 °C (raw 26214) and 50.0 %RH (raw 32768), both CRCs right',r(1)===26214&&r(2)===32768&&r(3)===1,[r(1),r(2),r(3)]);
  ck('  2C06h (clock stretching): the read is held until the measurement is done, 15-16 ms after the command, with the right data',r(4)>=15&&r(4)<=17&&r(5)===26214,[r(4),r(5)]);
  ck('  status F32Dh: 8010h (alert pending and reset detected after power-up, last command fine), CRC right',r(6)===0x8010&&r(7)===1,[r(6).toString(16),r(7)]);
  ck('  periodic mode (2737h, 10 a second): Fetch Data gives a result; a second fetch at once is not acknowledged (no new measurement yet)',r(8)===1&&r(9)===1,[r(8),r(9)]);
  ck('PCF8574: F0h written (P0-P3 low, P4-P7 weak high as inputs): the port reads F0h, INT high',r(10)===0xF0&&r(11)===1,[r(10).toString(16),r(11)]);
  ck('MPR121: after the soft reset AFE 2 reads 24h (the data sheet reset value)',r(12)===0x24,r(12).toString(16));
  ck('  auto-configuration brings pad 0 near the target level (TL 180 = 720), the baseline follows it, nothing touched',Math.abs(r(14)-720)<=12&&r(13)===0&&Math.abs(r(15)*4-r(14))<=24,[r(13),r(14),r(15)]);
  ck('QMC5883L at heading 0 (50 µT, 60° down, 2 G range = 12000 counts per gauss): X 3000, Y 0, Z -5196',r(16)===3000&&r(17)===0&&r(18)===65536-5196,[r(16),r(17),r(18)-65536]);
  const sf=J('(()=>{const F=sh6Frame(devOf(part("sh1")));let n=0,top=0;for(let i=0;i<F.length;i++)if(F[i]){n++;if(((i/128)|0)<8)top++}return[n,top]})()');
  ck('SH1106: page 0 written from column 2 (the 1.3" glass shows columns 2-129): a bar 8 dots high across the whole glass, nothing else',sf[0]===1024&&sf[1]===1024,sf);
  t=+ev('simNow()');act('part("btn1").down=true');runTo(t+0.0005);const i0=J('devOf(part("pcf1")).int');runTo(t+0.03);
  ck('  PCF8574: the button on P4 pulls the weak high low: INT goes low at once, and the next read gives E0h (INT high again)',i0===1&&r(10)===0xE0&&J('devOf(part("pcf1")).int')===0,[i0,r(10).toString(16)]);
  act('part("btn1").down=false;part("mpr1").touch=[3];part("qmc1").attrs.heading="90"');runTo(t+0.06);
  ck('MPR121: pad 3 touched (+5 pF): its data falls far below the baseline, touch status bit 3 set, IRQ low until the status is read',(r(13)&0xFFF)===8,r(13));
  ck('QMC5883L turned to 90°: X 0, Y 3000 (heading = atan2(Y, X))',r(16)===0&&r(17)===3000,[r(16),r(17)]);
  ck('  no warnings except the SHT31 read made too early on purpose',JSON.stringify(noWarn())===JSON.stringify([['sht1',['early']]]),JSON.stringify(noWarn()));}
 ck('SH1106: an SSD1306 set-up (20h 00h horizontal addressing, 8Dh 14h charge pump) is not SH1106: the unknown bytes do nothing, and their parameters act as commands (14h sets the column to 64), with a note',
  J('(()=>{applyCircuit({parts:[{id:"o1",type:"sh1106",x:300,y:300}],wires:[]});const p=part("o1"),L=devOf(p);[0x00,0x20,0x00,0x8D,0x14].forEach(b=>sh6Write(p,L,b));return[L.col,Object.keys(L.w||{}).sort().join()]})()').join('|')=='64|cmd141,cmd32',
  J('(()=>{const p=part("o1"),L=devOf(p);return[L.col,Object.keys(L.w||{})]})()'));

 // ================= SPI parts: APA102 (SPI and bit-banged), ST7789 =================
 const S9={parts:[{id:'apa1',type:'apa102',x:300,y:620,attrs:{leds:'3'}},{id:'apa2',type:'apa102',x:300,y:780,attrs:{leds:'3'}},{id:'st1',type:'tft7789',x:900,y:200}],
  wires:W([['apa1:5V','bluepill:5V'],['apa1:GND','bluepill:GND.1'],['apa1:CI','bluepill:PA5'],['apa1:DI','bluepill:PA7'],
   ['apa2:5V','bluepill:5V'],['apa2:GND','bluepill:GND.1'],['apa2:CI','bluepill:PB0'],['apa2:DI','bluepill:PB1'],
   ['st1:GND','bluepill:GND.2'],['st1:VCC','bluepill:3V3.1'],['st1:SCL','bluepill:PB13'],['st1:SDA','bluepill:PB15'],['st1:CS','bluepill:PB12'],['st1:DC','bluepill:PA8'],['st1:RES','bluepill:PA9'],['st1:BLK','bluepill:PA10']])};
 const LEDS=id=>J(`(()=>{const st=devOf(part("${id}"));return [0,1,2].map(i=>st.col[i]?st.col[i].concat([st.gb[i]]):null)})()`);
 const runS=f=>{let t=0;while(f.w('res',2)!==1&&t<0.6)t=runTo(t+0.01);return f};
 {const f=runS(fwLoad('bluepill','bp_spi9',S9));
  ck('APA102 on SPI1 (mode 0, 4 MHz): start frame, three LED frames, end frame: red at brightness 31, blue at 16, green at 1',JSON.stringify(LEDS('apa1'))=='[[255,0,0,31],[0,0,255,16],[0,255,0,1]]',JSON.stringify(LEDS('apa1')));
  ck('  the same bytes bit-banged on two GPIO pins (DI read on each CI rising edge): the same colours',JSON.stringify(LEDS('apa2'))=='[[255,0,0,31],[0,0,255,16],[0,255,0,1]]',JSON.stringify(LEDS('apa2')));
  ck('  the 3.3 V signals on a 5 V strip (0.7 x VDD = 3.5 V) are reported as outside the data sheet',warned('apa1','vih'),warns('apa1'));
  const st=J('(()=>{const p=part("st1"),st=devOf(p),m=TFTM.tft7789;tftRgba(st,m,true);return[st.fb[20*240+10],st.fb[29*240+19],st.rgba[20*240+10]>>>0,st.colmod,st.inv,st.on,st.sleep,st.rgba.length]})()');
  ck('ST7789: the start-up (RES, SWRESET, SLPOUT, COLMOD 55h, INVON, DISPON) and a 10 x 10 RGB565 red square at column 10, row 20: red on the glass (240 x 240 shown of the 240 x 320 memory)',st[0]===0xF800&&st[1]===0xF800&&st[2]===0xFF0000FF&&st[3]===0x55&&st[4]&&st[5]&&!st[6]&&st[7]===240*240,JSON.stringify(st));
  ck('  no warnings on the ST7789',warns('st1').length===0,warns('st1'));}
 {const f=runS(fwLoad('bluepill','bp_spi9_noend',S9));
  ck('APA102 without the end frame: LEDs 1 and 2 show their colours (the next LED\'s frame clocks them in), the last LED lacks the extra half-clock edge that carries its last bit',JSON.stringify(LEDS('apa1'))=='[[255,0,0,31],[0,0,255,16],null]',JSON.stringify(LEDS('apa1')));}
 {const f=runS(fwLoad('bluepill','bp_spi9_noinv',S9));const c=J('(()=>{const st=devOf(part("st1"));tftRgba(st,TFTM.tft7789,true);return st.rgba[20*240+10]>>>0})()');
  ck('wrong: no INVON on the IPS panel: the red square shows cyan (the panel inverts the colours unless INVON is sent)',c===0xFFFFFF00,c.toString(16));}
 {const f=runS(fwLoad('bluepill','bp_spi9_my',S9));const c=J('(()=>{const st=devOf(part("st1"));return[st.fb[319*240+10],st.fb[310*240+19],st.fb[9*240+10]===0xF800]})()');
  ck('ST7789 with MADCTL MY (rows bottom to top): rows 0-9 of the window land in memory rows 319-310, below the 240 shown rows (the 80-row offset)',c[0]===0xF800&&c[1]===0xF800&&c[2]===false,JSON.stringify(c));}

 console.log(fails?fails+' FAILED':'all passed');process.exit(fails?1:0)})();
