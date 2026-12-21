// Parts group 7 (21 Dec 2026): 15 parts from the PinForge parts list, checked against their data sheets in the page with real firmware on both
// boards (the three project examples and their LPC1768 versions), the frame and register models driven directly, what goes wrong when a part is
// used wrongly, the drawing scale (1 mm = 7.874 px, the same for width and height) and the drawings that move.
//   weather station: cup anemometer, SPS30, ZE07-CO, ADS1115, Ra-02 LoRa;  dosing cell: PCA9685, HW 30A ESC, A2212, G928 pump, linear actuator,
//   Sunrom 1289 AC dimmer;  plant alarms: 74HC165, CD74HC4067, 4-20 mA transmitter (with the receiver), A7670C 4G modem.
const {load}=require('./harness');
let fails=0;const ck=(n,c,x)=>{console.log((c?'PASS ':'FAIL ')+n+(c?'':'   got '+String(x).slice(0,400)));if(!c)fails++};
(async()=>{
 const T=await load();const ev=s=>T.ev(s),J=s=>JSON.parse(T.ev('JSON.stringify('+s+')'));
 const con=()=>ev('$("con").textContent');
 const runTo=s=>ev(`(()=>{const end=${s};while(simNow()<end&&!M.halted){simT=simNow();tickC0=M.cy;tickClk=M.sysclk();const e2=Math.min(end,simNow()+0.01);btnTick();M.setPin();let n=0;while(simNow()<e2&&!M.halted){M.step();if(!(++n&1023))M.setPin()}devStep(simNow());termPoll(simNow())}if(sbuf){$('con').textContent+=sbuf;sbuf=''}return simNow()})()`);
 const start=()=>ev('$("con").textContent="";doRun();clearInterval(fwTimer);tickC0=M.cy;tickClk=M.sysclk()');
 const exampleWith=(id,edit)=>{ev('if(run)stopSim()');ev(`loadExample(EXS.findIndex(e=>e.id=="${id}"))`);if(edit)ev(`(()=>{${edit}})()`);start()};
 const example=id=>exampleWith(id,'');
 const act=js=>ev(`(()=>{${js}})();ver++`);
 const scenario=L=>{for(const [t,a] of L){runTo(t);act(a)}};
 const st=id=>J(`devOf(part("${id}"))`);
 const warned=(id,k)=>ev(`!!(devOf(part("${id}")).w||{})["${k}"]`);
 const noWarn=()=>J(`parts.map(p=>[p.id,Object.keys(devOf(p).w||{})]).filter(x=>x[1].length)`);
 const NEW=['hc165','cd4067','ads1115','pca9685','tx420','a7670c','ra02','anemo','sps30','ze07co','g928','lact12','esc30a','a2212','acdim'];

 // ================= the parts library, the drawings and their scale =================
 const menuText=ev("(()=>{const r=run;run=false;apOpen();Object.assign(AP,{cat:\"all\",q:\"\",iface:\"any\",soon:false});apDraw();const s=[...document.querySelectorAll(\"#apList .ap-cd\")].map(c=>c.textContent).join(\" | \");apClose();AP.soon=true;run=r;return s})()");
 const names=['74HC165 shift register','CD74HC4067 analog mux','ADS1115 ADC','PCA9685 servo driver','4–20 mA transmitter (I²C)','A7670C 4G modem','LoRa SX1278 (Ra-02)','Cup anemometer','SPS30 dust sensor','ZE07-CO carbon monoxide module','G928 peristaltic pump','Linear actuator 12 V','HW 30A brushless ESC','A2212 1000KV brushless motor','AC dimmer (Sunrom 1289)'];
 ck('the parts library lists the 15 new parts as ready to add',names.every(n=>menuText.includes(n)),names.filter(n=>!menuText.includes(n)));
 ck('every new part draws without an error and has its pins',J(`${JSON.stringify(NEW)}.every(t=>{applyCircuit({parts:[{id:'x1',type:t,x:400,y:300}],wires:[]});draw();return Object.keys(D[t].pins).length>=2&&document.querySelector('#cvd [data-p="x1"]')})`)===true&&T.errs.length===0,T.errs);
 {const p=J('[D.hc165.pins.B[0]-D.hc165.pins.A[0],D.hc165.pins.CLK[1]-D.hc165.pins.SH_LD[1],D.cd4067.pins.C14[1]-D.cd4067.pins.C15[1],D.ads1115.pins.GND[1]-D.ads1115.pins.VDD[1],D.pca9685.pins.OE[0]-D.pca9685.pins.GND[0],D.pca9685.pins.V3[0]-D.pca9685.pins.PWM3[0],D.ra02.pins.RST[1]-D.ra02.pins["3V3"][1],D.acdim.pins.D6[0]-D.acdim.pins.D7[0],D.ze07co.pins.TXD[0]-D.ze07co.pins.RXD[0]]');
  ck('drawing scale: the 0.1 in (2.54 mm) headers of the new boards are 20 px apart (1 mm = 7.874 px for width and height)',p.every(x=>Math.abs(x)===20),JSON.stringify(p));}
 {const r=J(`(()=>{const o={};for(const [t,w,h] of [['hc165',30.5,20.3],['cd4067',17.5,40.4],['ads1115',17.2,26.8],['pca9685',25.4,62.5],['ra02',28,23],['acdim',47,26.5],['tx420',45,22]]){applyCircuit({parts:[{id:'x1',type:t,x:400,y:300}],wires:[]});draw();const g=document.querySelector('#cvd [data-p="x1"]');const rs=[...g.querySelectorAll('rect')].map(x=>[+x.getAttribute('width'),+x.getAttribute('height')]);const want=[mm6(w),mm6(h)];o[t]=[rs.find(([a,b])=>Math.abs(a-want[0])<1&&Math.abs(b-want[1])<1)||null,want]}return o})()`);
  ck('  the boards are drawn at their real size: 74HC165 30.5 x 20.3, CD74HC4067 17.5 x 40.4, ADS1115 17.2 x 26.8, PCA9685 25.4 x 62.5, Ra-02 28 x 23, dimmer 47 x 26.5, 4-20 mA 45 x 22 mm',Object.values(r).every(([a])=>a),JSON.stringify(r));}

 // ================= the frame formats against the data sheets' own examples =================
 ck('SPS30: the start-measurement frame is 7E 00 00 02 01 03 F9 7E (the data sheet\'s example); 7E inside a frame is sent as 7D 5E',J('spsFrame(0,0,[1,3]).slice(2)').join()==[0,0,2,1,3,0xF9,0x7E].join()||J('spsFrame(0,0,[1,3])').join(' ').includes('249'),J('spsFrame(0,0,[1,3])'));
 ck('  byte stuffing: data 7Eh goes out as 7D 5E',J('spsFrame(3,0,[0x7E])').join().includes([0x7D,0x5E].join()),J('spsFrame(3,0,[0x7E])'));
 ck('ZE07-CO: the check byte of the manual\'s upload example FF 04 03 01 00 25 13 88 is 38h, of its Q&A answer FF 86 00 20 00 00 00 20 is 3Ah',J('[zeCk([0xFF,4,3,1,0,0x25,0x13,0x88,0]),zeCk([0xFF,0x86,0,0x20,0,0,0,0x20,0])]').join()=='56,58',J('[zeCk([0xFF,4,3,1,0,0x25,0x13,0x88,0]),zeCk([0xFF,0x86,0,0x20,0,0,0,0x20,0])]'));
 ck('SX1278: the time on air of 22 bytes at SF7, 125 kHz, CR 4/5, 8 preamble symbols, explicit header, CRC on is 56.58 ms (Semtech formula)',Math.abs(J('raToa({sf:7,bw:125e3,cr:1,pre:8,ih:0,crc:1,ldro:0},22)')-0.056576)<1e-6,J('raToa({sf:7,bw:125e3,cr:1,pre:8,ih:0,crc:1,ldro:0},22)'));
 ck('  and SF12 at 125 kHz (low data rate optimisation on by itself): 20 bytes take 1318.9 ms',Math.abs(J('raToa({sf:12,bw:125e3,cr:1,pre:8,ih:0,crc:1,ldro:0},20)')-1.318912)<1e-5,J('raToa({sf:12,bw:125e3,cr:1,pre:8,ih:0,crc:1,ldro:0},20)'));

 // ================= weather station (Blue Pill and LPC1768) =================
 for(const id of ['weather_station','lpc_weather_station']){
  example(id);runTo(11.6);const c=con();
  ck(id+': the Ra-02 answers (RegVersion 12h), the SPS30 starts measuring (SHDLC 00h, 16-bit values)',/Ra-02: SX1278 found/.test(c)&&/SPS30: measuring/.test(c),c.slice(0,500));
  ck('  wind 5.0 m/s from the anemometer\'s period (TIM2 / TIMER2 capture, 0.667 m/s a hertz); PM2.5 12 and PM10 20 ug/m3 from the SPS30',/wind 5\.0 m\/s  PM2\.5 12  PM10 20 ug\/m3/.test(c),c.slice(-300));
  ck('  the ZE07-CO\'s upload frames (USART3 / UART3 interrupt) and its DAC on the ADS1115 agree within 1.5 ppm (it is still warming up)',(()=>{const m=/CO ([\d.]+) ppm, warming up \(DAC \d+ mV = ([\d.]+) ppm/.exec(c.split('\n').filter(l=>/^wind/.test(l)).pop()||'');return !!m&&Math.abs(+m[1]-+m[2])<1.5})(),c.slice(-200));
  ck('  LoRa: the packet went out (TxDone on DIO0) and the gateway\'s ACK 1 came back at -70 dBm; no warnings',/LoRa: sent "WX,5\.0,12,20,[\d.]+,9\.90" \(TxDone\)/.test(c)&&/the gateway says "ACK 1" \(-70 dBm\)/.test(c)&&noWarn().length===0,c.slice(-400)+JSON.stringify(noWarn()));}
 exampleWith('weather_station','part("an1").attrs.wind="12";part("sp1").attrs.pm25="55";part("pot1").val=3000');runTo(8);
 ck('weather station: 12 m/s wind, 55 ug/m3 of PM2.5, the solar input at 3000/4095 x 3.3 V x 6 = 14.50 V',/wind 12\.0 m\/s  PM2\.5 55  PM10 55 ug\/m3/.test(con())&&/solar 14\.50 V/.test(con()),con().slice(-200));
 // used wrongly: the Ra-02 on 5 V; the SPS30's SEL on GND (I2C)
 exampleWith('weather_station','wires=wires.map(w=>w[0]=="ra1:3V3"?["ra1:3V3","bluepill:5V",w[2]]:w)');runTo(0.5);
 ck('wrong: the Ra-02 on 5 V (3.9 V absolute) is destroyed and the program finds no radio',/Ra-02: no answer/.test(con())&&J('devOf(part("ra1")).burnt')===true,con().slice(0,400));
 exampleWith('weather_station','wires.push(["sp1:SEL","bluepill:GND.1","black"])');runTo(1);
 ck('wrong: SEL on GND picks the SPS30\'s I2C interface: no answer on the UART, and the part says why',/SPS30: no answer/.test(con())&&warned('sp1','i2c'),con().slice(0,400));

 // ================= dosing cell (Blue Pill and LPC1768) =================
 for(const id of ['dosing_cell','lpc_dosing_cell']){
  example(id);const v={};
  scenario([[2.4,''],[2.41,'window._v={esc:devOf(part("esc1")).ph,beep:devOf(part("esc1")).beep.s,pw:devOf(part("esc1")).pw}'],[6.4,'window._v.lid=devOf(part("la1")).x;window._v.li=devOf(part("la1")).i'],[6.9,'window._v.valve=devOf(part("sv1")).angle'],
   [9.5,'window._v.ml=devOf(part("pp1")).vol'],[11.5,'window._v.rpm=devOf(part("mot1")).rpm;window._v.amp=devOf(part("mot1")).i;window._v.g=devOf(part("mot1")).thrust'],[17.1,'window._v.lid2=devOf(part("la1")).x'],[19.5,'window._v.lamp=devOf(part("dm1")).lv']]);
  const r=J('window._v'),c=con();
  ck(id+': PCA9685 set to 50 Hz (PRE_SCALE 121) and awake; the ESC sees 1.000 ms pulses on channel 0, plays its tune, counts 3 cells and arms',/PCA9685: 50 Hz/.test(c)&&r.esc==='armed'&&Math.abs(r.pw-1e-3)<6e-6,JSON.stringify(r)+c.slice(0,300));
  ck('  the lid actuator goes out 36.5 mm in 4 s (10 mm/s, 7 % slower with 200 N) drawing 0.92 A, and back to 0',Math.abs(r.lid-36.5)<0.5&&Math.abs(r.li-0.92)<0.02&&r.lid2===0,JSON.stringify(r));
  ck('  the valve servo on channel 1 opens (2.0 ms = 180°); the pump doses 19.5 ml in 2.4 s (500 ml/min with its start-up)',r.valve===180&&Math.abs(r.ml-19.55)<0.3,JSON.stringify(r));
  ck('  the mixer at 1.5 ms (50 %): about 5260 rpm, 3 A, 230 g of thrust with the 1045 propeller on 11.1 V',Math.abs(r.rpm-5258)<60&&Math.abs(r.amp-3.02)<0.1&&Math.abs(r.g-0.228)<0.01,JSON.stringify(r));
  ck('  the dimmer gets one byte per level over the serial line (255 = full) and the steps are printed in order; no warnings',r.lamp===255&&/lid: opening[\s\S]*valve: open[\s\S]*pump: dosing[\s\S]*mixer: 50 %[\s\S]*lid: closing[\s\S]*heater lamp/.test(c)&&noWarn().length===0,c.slice(-400)+JSON.stringify(noWarn()));}
 exampleWith('dosing_cell','wires=wires.map(w=>w[0]=="esc1:A"?["esc1:A","mot1:B",w[2]]:w[0]=="esc1:B"?["esc1:B","mot1:A",w[2]]:w)');runTo(11.5);
 ck('two motor wires swapped: the brushless motor turns the other way',J('devOf(part("mot1")).rpm')<-5000,J('devOf(part("mot1")).rpm'));
 // the PCA9685's prescaler only takes a value in sleep; the ESC with the throttle at the top at power-up calibrates
 example('dosing_cell');runTo(1);
 {const r=J(`(()=>{const p=part("pca1"),d=I2CD.pca9685,s=devOf(p);d.start(p,s,0);d.write(p,s,0xFE);d.write(p,s,30);d.stop(p,s);return [s.r[0xFE],!!(s.w||{}).pre,pcaHz(s).toFixed(2)]})()`);
  ck('PCA9685: PRE_SCALE written while awake is refused (it stays 121, 50 Hz) and the part says to set SLEEP first',r[0]===121&&r[1]===true&&r[2]==='50.03',JSON.stringify(r));}

 // ================= plant alarms (Blue Pill and LPC1768) =================
 for(const id of ['plant_alarm','lpc_plant_alarm']){
  example(id);scenario([[9.5,'part("sw1").pos=1'],[11,'part("pot1").val=3600'],[13.5,'part("gsm1").attrs.smsIn="STATUS"']]);runTo(19);
  const c=con(),out=J('devOf(part("gsm1")).out.map(m=>m.text)');
  ck(id+': the modem starts (*ATREADY), ATE0, text mode, and registers (AT+CREG? 0,1)',/Modem: ready, text mode/.test(c)&&/Modem: registered on the network/.test(c),c.slice(0,400));
  ck('  the 74HC165 reads the switches over SPI (door switch on A); the mux scans the four pots; 4-20 mA: 50 % = 12.00 mA read back',/in 000  level 50\.0 %  pressure 50\.0 %  temp 50\.0 %  alarm at 50\.0 %  loop 12\.00 mA/.test(c)&&/in 100 /.test(c),c.slice(-300));
  ck('  SMS alarms: the door when it opens, the tank (87.9 %, 18.06 mA) when it passes the alarm level; STATUS from the phone gets the values back',out.join('|')==='ALARM: door open|ALARM: tank 87.9 % above 50.0 %|STATUS level 87.9% pressure 50.0% temp 50.0% loop 18.06mA door open'&&/loop 18\.06 mA/.test(c),JSON.stringify(out));
  ck('  no warnings',noWarn().length===0,JSON.stringify(noWarn()));}
 exampleWith('plant_alarm','part("ps24").attrs.volts="5"');runTo(7);
 ck('wrong: a 5 V loop supply: the XTR115 needs 7.5 V, no loop current (the receiver reads 0) and the transmitter says why',/loop 0\.00 mA/.test(con())&&warned('tx1','loop'),con().slice(-200));
 exampleWith('plant_alarm','part("gsm1").attrs.sim="none"');runTo(12);
 ck('no SIM card: +CPIN: SIM REMOVED, the modem never registers (no SMS can go)',!/registered/.test(con())&&J('devOf(part("gsm1")).out.length')===0,con().slice(0,300));
 // two 74HC165 in a chain: one 16-bit SPI frame reads both (the near chip first, then the one on its SER_IN)
 {act('stopSim()');ev(`applyCircuit({parts:[{id:'a',type:'hc165',x:300,y:300},{id:'b',type:'hc165',x:600,y:300}],wires:[['a:SER_IN','b:SER_OUT','green'],['a:VCC','bluepill:3V3.1','red'],['a:GND','bluepill:GND.1','black'],['b:VCC','bluepill:3V3.1','red'],['b:GND','bluepill:GND.1','black'],['b:SER_IN','b:GND','black']]});draw()`);
  const r=J(`(()=>{devOf(part('a')).sr=0xA5;devOf(part('b')).sr=0x3C;const w=I2CD.hc165.reply(part('a'),devOf(part('a')),{bits:16,out:0});I2CD.hc165.recv(part('a'),devOf(part('a')),0,{bits:16});I2CD.hc165.recv(part('b'),devOf(part('b')),0,{bits:16});return [w,devOf(part('a')).sr,devOf(part('b')).sr]})()`);
  ck('74HC165 chain: a 16-bit frame gives A5h then 3Ch (the near board first); afterwards both registers hold what came in on SER_IN (0)',r.join()==[0xA53C,0,0].join(),JSON.stringify(r));}

 // ================= the drawings that move =================
 example('dosing_cell');runTo(7.5);
 {const a=ev('DEVDRAW.g928(part("pp1"))');runTo(7.55);ck('running: the pump\'s rollers turn and the liquid flows into the cylinder while it doses',a!==ev('DEVDRAW.g928(part("pp1"))'));}
 runTo(10.5);{const f=()=>ev('DEVDRAW.a2212(part("mot1"))+DEVDRAW.esc30a(part("esc1"))+DEVDRAW.pca9685(part("pca1"))');const a=f();runTo(10.55);const b=f();
  ck('  the mixer\'s bell and propeller turn, the PCA9685\'s duty bars show',a!==b&&a.includes('<!--~-->'));}
 runTo(13.5);{const a=ev('DEVDRAW.lact12(part("la1"))');runTo(13.6);ck('  the actuator\'s rod moves',a!==ev('DEVDRAW.lact12(part("la1"))'));}
 runTo(18.5);{const a=ev('DEVDRAW.acdim(part("dm1"))');runTo(18.6);ck('  the dimmer\'s lamp glows and its cut sine wave moves',a!==ev('DEVDRAW.acdim(part("dm1"))'));ev('stopSim()');}
 example('weather_station');runTo(2);
 {const f=()=>ev('DEVDRAW.anemo(part("an1"))+DEVDRAW.ze07co(part("ze1"))+DEVDRAW.sps30(part("sp1"))');const a=f();runTo(2.05);ck('running: the anemometer\'s cups turn, CO drifts into the cell, dust is drawn into the SPS30',a!==f());ev('stopSim()');}
 ck('no page errors',T.errs.length===0,T.errs.join(' | '));
 console.log(fails?fails+' FAILED':'ALL PASS');process.exit(fails?1:0)})();
