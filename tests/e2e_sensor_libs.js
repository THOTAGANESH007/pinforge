// Sensor parts driven by the real, unmodified open-source Arduino libraries (27 Dec 2026). tests/fw/arduino has a small Arduino core for the
// Blue Pill and the libraries (libs/SOURCES.txt says where each one comes from). Each sketch is built with build_ard.sh, run in the simulator with
// the part wired up, and its readings are compared with what the library must give for the part's settings; then the sketch is broken on purpose
// (wrong sensor type, wrong pin, wrong register, wrong SPI mode, wrong order of steps ...) and the simulator must answer as the real part would.
const {load}=require('./harness');
const fs=require('fs'),path=require('path'),cp=require('child_process');
let fails=0;const ck=(n,c,x)=>{console.log((c?'PASS ':'FAIL ')+n+(c?'':'   got '+String(x).slice(0,400)));if(!c)fails++};
const ARD=path.join(__dirname,'fw/arduino');
// build a sketch (once per name; the .bin/.elf are kept in tests/fw/out like the other test firmware)
const build=(sketch,name,flags)=>{const out=path.join(__dirname,'fw/out/'+name+'.bin'),src=path.join(ARD,'sketches',sketch);
 if(process.env.REBUILD||!fs.existsSync(out)||fs.statSync(out).mtimeMs<fs.statSync(src).mtimeMs)
  cp.execSync(`./build_ard.sh sketches/${sketch} ${name} ${flags||''}`,{cwd:ARD,stdio:'inherit'});return name};
const ONLY=process.env.ONLY?new RegExp(process.env.ONLY):null;
(async()=>{
 const T=await load();const ev=s=>T.ev(s),J=s=>JSON.parse(T.ev('JSON.stringify('+s+')'));
 const runTo=s=>ev(`(()=>{const end=${s};while(simNow()<end&&!M.halted){simT=simNow();tickC0=M.cy;tickClk=M.sysclk();const e2=Math.min(end,simNow()+0.01);btnTick();M.setPin();let n=0;while(simNow()<e2&&!M.halted){M.step();if(!(++n&1023))M.setPin()}devStep(simNow());termPoll(simNow())}if(sbuf){$('con').textContent+=sbuf;sbuf=''}return simNow()})()`);
 const start=()=>ev('$("con").textContent="";doRun();clearInterval(fwTimer);tickC0=M.cy;tickClk=M.sysclk()');
 const warns=id=>J(`Object.keys(devOf(part("${id}")).w||{})`);
 const setAttr=(id,k,v)=>ev(`(()=>{const p=part("${id}");p.attrs=p.attrs||{};p.attrs["${k}"]=${JSON.stringify(String(v))};ver++})()`);
 let R=null;
 const fwLoad=(fw,circ)=>{const out=path.join(__dirname,'fw/out/'+fw),nm=cp.execSync('arm-none-eabi-nm '+out+'.elf').toString(),
   sym=x=>parseInt(nm.match(new RegExp('^([0-9a-f]+) \\w '+x+'$','m'))[1],16);
  ev('if(run)stopSim()');ev(`setBoard("bluepill")`);ev(`applyCircuit(${JSON.stringify(circ)})`);const b=fs.readFileSync(out+'.bin');
  ev(`(()=>{const im=parseFw(b64("${b.toString('base64')}"));setFw({name:"${fw}.bin",bytes:im,src:null,dirty:false,used:${b.length}})})()`);
  start();const ra=sym('res');R={r:i=>ev(`M.rd(${ra+i*4},4)|0`),all:n=>J(`Array.from({length:${n}},(_,i)=>M.rd(${ra}+i*4,4)|0)`),set:(i,v)=>ev(`M.wr(${ra+i*4},4,${v})`)};return R};
 const waitRes=(i,v,t)=>{const lim=+ev('simNow()')+(t||5);while(R.r(i)!=v&&+ev('simNow()')<lim)runTo(+ev('simNow()')+0.05);return R.r(i)==v};
 const done=(t)=>{let s=simNow0();const lim=s+(t||10);while(R.r(63)!=0x600D&&simNow0()<lim)runTo(simNow0()+0.25);return R.r(63)==0x600D};
 const simNow0=()=>+ev('simNow()');
 const sec=(name,f)=>{if(ONLY&&!ONLY.test(name))return;console.log('--- '+name);f()};
 const NAN=-9999;
 // a sensor's power, ground and signal wires to the Blue Pill
 const W=(id,vcc,sig)=>[[id+':VCC','bluepill:'+vcc],[id+':GND','bluepill:GND.2'],...sig.map(([a,b])=>[id+':'+a,'bluepill:'+b])];

 // ================= DHT11 / DHT22 with Adafruit's DHT library =================
 sec('DHT',()=>{
  const C=(a1,a2,w)=>({parts:[{id:'d1',type:'dht11',x:300,y:300,attrs:Object.assign({temperature:'24',humidity:'50'},a1)},{id:'d2',type:'dht22',x:500,y:300,attrs:Object.assign({temperature:'21.7',humidity:'63.4'},a2)}],
   wires:w||[...W('d1','3V3.2',[['SDA','PA0']]),...W('d2','3V3.2',[['SDA','PA1']])]});
  const fw=m=>build('dht.cpp','ard_dht'+m,'-DMODE='+m);
  // 0: right
  fwLoad(fw(0),C());runTo(2.6);setAttr('d1','temperature',31);setAttr('d1','humidity',70);setAttr('d2','temperature',-12.3);setAttr('d2','humidity',99.9);done();
  let r=R.all(12);console.log('  mode 0',r.join());
  ck('DHT11 24 °C 50 % and DHT22 21.7 °C 63.4 % read right with the library (first read at 2 s)',r.slice(0,4).join()=='240,500,217,634',r);
  ck('  the values changed at 2.6 s: the read at 4 s still gives the measurement taken after the 2 s read (data sheet: always the last measurement)',r.slice(4,8).join()=='240,500,217,634',r.slice(4,8));
  ck('  the read at 6 s gives the new values: DHT11 31 °C 70 %, DHT22 -12.3 °C (sign bit) 99.9 %',r.slice(8,12).join()=='310,700,-123,999',r.slice(8,12));
  ck('  no warnings',warns('d1').length+warns('d2').length==0,warns('d1').concat(warns('d2')));
  // 1: types swapped
  fwLoad(fw(1),C());done();r=R.all(12);console.log('  mode 1',r.join(),warns('d1'),warns('d2'));
  ck('DHT22 code on a DHT11: a 1.1 ms start signal is too short (needs 18 ms), the DHT11 does not answer: NaN',r[0]==NAN&&r[1]==NAN,r);
  ck('  the DHT11 part says why (start signal too short)',warns('d1').includes('start'),warns('d1'));
  ck('DHT11 code on a DHT22: the DHT22 answers the 20 ms start and the bytes are decoded the DHT11 way: 21.7 °C (0x00D9) reads -0.1 °C, 63.4 % (0x027A) reads 14.2 %',r[2]==-1&&r[3]==142,r.slice(2,4));
  // 2: wrong pin
  fwLoad(fw(2),C());done();r=R.all(4);console.log('  mode 2',r.join());
  ck('DHT11 read on PA2 while it sits on PA0: no answer, NaN; the DHT22 on PA1 still reads',r.join()==[NAN,NAN,217,634].join(),r);
  // 3: no power-up wait
  fwLoad(fw(3),C());done();r=R.all(8);console.log('  mode 3',r.join(),warns('d1'),warns('d2'));
  ck('a read right after power-up: both sensors ignore it (DHT11 1 s, DHT22 2 s power-up time): NaN',r.slice(0,4).every(x=>x==NAN),r.slice(0,4));
  ck('  2 s later both read',r.slice(4,8).join()=='240,500,217,634',r.slice(4,8));
  ck('  the parts warn about the power-up time',warns('d1').includes('pow')&&warns('d2').includes('pow'),warns('d1').concat(warns('d2')));
  // 4: forced fast reads
  fwLoad(fw(4),C());runTo(2.9);setAttr('d1','temperature',30);setAttr('d2','temperature',30);done();r=R.all(30);console.log('  mode 4',r.join(),warns('d1'),warns('d2'));
  ck('  the sensors still answer every time, with the measurement taken after the read before: the read at about 3.0 s (after the change to 30 °C at 2.9 s) still gives 24 / 21.7, the next one 30',r[3]==240&&r[4]==300&&r[9]==300&&r[23]==217&&r[24]==300&&r[29]==300,r);
  ck('reads every 300 ms: the parts warn that they are read too often (DHT11 1 s, DHT22 2 s)',warns('d1').includes('often')&&warns('d2').includes('often'),warns('d1').concat(warns('d2')));
  // 5: no begin()
  fwLoad(fw(5),C());done();r=R.all(8);console.log('  mode 5',r.join());
  ck('without begin(): the library refuses to read before 2 s after start-up (its last-read time is 0), NaN at 1.5 s',r.slice(0,4).every(x=>x==NAN),r.slice(0,4));
  ck('  at 2.5 s it reads, but its pull time is 0 instead of 55 us: it counts the 80 us answer as the first bit, every bit moves one place, and the checksum still matches: DHT11 12.0 °C 25 %, DHT22 10.8 °C 31.7 % (wrong but believable numbers)',r.slice(4,8).join()=='120,250,108,317',r.slice(4,8));
  // the module's own pull-up off: the library uses INPUT_PULLUP, so the chip's 40 k pull-up keeps the line high
  fwLoad(fw(0),C({pullup:'off'},{pullup:'off'}));done();r=R.all(4);console.log('  pull-up off',r.join());
  ck('module pull-ups off: the library sets INPUT_PULLUP, the reads still work',r.join()=='240,500,217,634',r);
  // no power
  fwLoad(fw(0),C({},{},[[ 'd1:SDA','bluepill:PA0'],['d1:GND','bluepill:GND.2'],...W('d2','3V3.2',[['SDA','PA1']])]));done();r=R.all(4);console.log('  no VCC',r.join());
  ck('DHT11 without VCC: NaN',r[0]==NAN&&r[1]==NAN,r);
 });

 // ================= HC-SR04 with the gamegine HCSR04 library =================
 sec('HC-SR04',()=>{
  const C=(a,vcc,echo)=>({parts:[{id:'u1',type:'hcsr04',x:300,y:300,attrs:Object.assign({distance:'100'},a)}],wires:W('u1',vcc||'5V',[['TRIG','PB13'],['ECHO',echo||'PB12']])});
  const fw=m=>build('hcsr04.cpp','ard_hcsr04'+m,'-DMODE='+m);
  // the library divides the echo time by 58.8235 us/cm (340 m/s); the part sends 58.31 us per cm (343 m/s): it reads 0.87 % short
  const lib=d=>Math.round(d*58.31/58.8235*10);
  fwLoad(fw(0),C());
  const D=[100,10,2,250,395,450];for(let i=1;i<6;i++){runTo(0.16+0.272*i);setAttr('u1','distance',D[i])}
  runTo(1.76);setAttr('u1','distance',100);runTo(1.9);setAttr('u1','distance',450);done();
  let r=R.all(14);console.log('  mode 0',r.join(),warns('u1'));
  ck('100, 10, 2, 250 and 395 cm read as the library computes them (echo time / 58.8235): '+D.slice(0,5).map(lib).join(', ')+' (x10)',D.slice(0,5).every((d,i)=>Math.abs(r[i]-lib(d))<=2),r.slice(0,5));
  ck('  450 cm (out of range): the echo lasts 38 ms, longer than the library waits (23.5 ms), so it gives 0',r[5]==0,r[5]);
  ck('  two readings back to back at 100 cm: both right',Math.abs(r[10]-lib(100))<=2&&Math.abs(r[11]-lib(100))<=2,r.slice(10,12));
  ck('  nothing in range, then a new TRIG at once: the sensor is still sending its 38 ms echo, it ignores the TRIG (0) and the part warns',r[12]==0&&r[13]==0&&warns('u1').includes('busy'),r.slice(12,14)+' '+warns('u1'));
  fwLoad(fw(1),C());done();r=R.all(3);console.log('  mode 1',r.join(),warns('u1'));
  ck('own code with a 3 us TRIG pulse: no measurement (needs 10 us), pulseIn gives 0, the part warns',r.every(x=>x==0)&&warns('u1').includes('short'),r+' '+warns('u1'));
  fwLoad(fw(2),C());done();r=R.all(6);console.log('  mode 2',r.join(),warns('u1'),J('Object.keys(BWARN)'),ev('$("con").textContent').slice(-300));
  ck('TRIG and ECHO swapped in the constructor: no reading (0)',r.every(x=>x==0),r);
  fwLoad(fw(3),C({}, '5V','PA1'));done();r=R.all(6);console.log('  mode 3',r.join(),warns('u1'),J('Object.keys(BWARN)'),ev('$("con").textContent').slice(-300));
  fwLoad(fw(0),C({}, '3V3.2'));done();r=R.all(6);console.log('  3.3 V',r.join(),warns('u1'));
  ck('HC-SR04 on 3.3 V (it needs 4.5-5.5 V): no echo, 0',r.slice(0,5).every(x=>x==0),r);
  fwLoad(fw(0),C({model:'HC-SR04P'}, '3V3.2'));done();r=R.all(6);console.log('  3.3 V P',r.join(),warns('u1'));
  ck('HC-SR04P on 3.3 V works: 100 cm',Math.abs(r[0]-lib(100))<=2,r);
 });

 // ================= DS18B20 with OneWire + DallasTemperature =================
 sec('DS18B20',()=>{
  const C=(o)=>{o=o||{};const P=[{id:'t1',type:'ds18b20',x:300,y:300,attrs:{temperature:'23.4375'}},{id:'t2',type:'ds18b20',x:500,y:300,attrs:{temperature:'-10.0625'}}];if(!o.nores)P.push({id:'r1',type:'res',x:200,y:200,attrs:{value:'4700'}});
   const v=o.par?'GND.2':'3V3.2';
   return{parts:P,wires:[['t1:VCC','bluepill:'+v],['t1:GND','bluepill:GND.2'],['t1:DQ','bluepill:PB9'],['t2:VCC','bluepill:'+v],['t2:GND','bluepill:GND.2'],['t2:DQ','t1:DQ'],...(o.nores?[]:[['r1:1','bluepill:3V3.2'],['r1:2','t1:DQ']])]}};
  const fw=m=>build('ds18b20.cpp','ard_ds18b20'+m,'-DMODE='+m);
  const T=[234375,-100625];
  fwLoad(fw(0),C());done(8);let r=R.all(17);console.log('  mode 0',r.join(),warns('t1'),warns('t2'));
  ck('2 probes found, not parasite powered, first address has family 28h and a good CRC',r[0]==2&&r[1]==0&&r[2]==0x128,r.slice(0,3));
  ck('  12 bits: 23.4375 and -10.0625 °C exactly (in search order)',[r[4],r[5]].sort((a,b)=>a-b).join()==[...T].sort((a,b)=>a-b).join(),r.slice(4,6));
  ck('  the library waits for the conversion by polling: 12 bits 750 ms, 9 bits 94, 10 bits 188, 11 bits 375 (data sheet maximum times)',Math.abs(r[3]-750)<=3&&Math.abs(r[6]-94)<=3&&Math.abs(r[9]-188)<=3&&Math.abs(r[12]-375)<=3,[r[3],r[6],r[9],r[12]]);
  {const pos=r[4]>0,e=pos?[230000,232500,233750]:[-105000,-102500,-101250];
   ck('  9, 10, 11 bits drop the low bits: '+e.map(x=>x/1e4).join(', ')+' °C, and getResolution() says 9, 10, 11',r[7]==e[0]&&r[10]==e[1]&&r[13]==e[2]&&r[8]==9&&r[11]==10&&r[14]==11,[r[7],r[10],r[13],r[8],r[11],r[14]]);}
  ck('  no warnings (a 4.7 k pull-up)',warns('t1').length+warns('t2').length==0,warns('t1').concat(warns('t2')));
  {const lo=r[16]&15;ck('  scratchpad byte 6 after a good conversion: 10h minus the low 4 bits of the temperature ('+(0x10-lo)+'), as genuine parts do',r[15]==0x10-lo,[r[15],r[16]]);}
  fwLoad(fw(1),C());done(4);r=R.all(8);console.log('  mode 1',r.join());
  ck('read without asking for a conversion: the probe sends its power-up scratchpad (+85 °C, 0550h, byte 6 = 0Ch)',r[6]==0x0550&&r[7]==0x0C,r.slice(6,8));
  ck('  the library knows that pattern and gives -127 (DEVICE_DISCONNECTED_C) instead of a false +85 °C',r[4]==-1270000&&r[5]==-1270000,r.slice(4,6));
  fwLoad(fw(2),C());done(4);r=R.all(6);console.log('  mode 2',r.join());
  ck('setWaitForConversion(false) and read at once: the conversion is still running, the power-up value is read (-127 from the library); 800 ms later the real value',r[4]==-1270000&&T.includes(r[5]),r.slice(4,6));
  fwLoad(fw(3),C());done(4);r=R.all(8);console.log('  mode 3',r.join());
  ck('Write Scratchpad with the configuration byte first: the probe takes 46h as the configuration, so it runs at 11 bits, not 9',r[5]==11&&[233750,-101250].includes(r[4]),r.slice(4,6));
  ck('  and TH 1Fh (31 °C), TL 4Bh (75 °C): the alarm flag is set',r[6]==1,r[6]);
  fwLoad(fw(4),C({par:1}));done(4);r=R.all(8);console.log('  mode 4',r.join(),warns('t1'),warns('t2'));
  ck('parasite power, own code without the strong pull-up: the conversion fails, the probe reports 07FFh (127.94 °C) with byte 6 = 0Ch, the library gives -127 and the part warns',r[4]==0x07FF&&r[5]==0x0C&&r[6]==-1270000&&(warns('t1').includes('par')||warns('t2').includes('par')),r.slice(4,7)+' '+warns('t1'));
  fwLoad(fw(0),C({nores:1}));done(8);r=R.all(8);console.log('  no pull-up',r.join(),warns('t1'));
  ck('no pull-up resistor: no probe found, -127 °C (DEVICE_DISCONNECTED_C), and the part says DQ needs 4.7 k',r[0]==0&&r[4]==-1270000&&warns('t1').includes('pull'),r.slice(0,6)+' '+warns('t1'));
  fwLoad(fw(0),C({par:1}));done(8);r=R.all(8);console.log('  parasite',r.join(),warns('t1'),warns('t2'));
  ck('parasite power (VDD on GND): the library sees it, drives DQ high during the conversion and reads both probes right',r[0]==2&&r[1]==1&&[r[4],r[5]].sort((a,b)=>a-b).join()==[...T].sort((a,b)=>a-b).join()&&!warns('t1').includes('par'),r.slice(0,6)+' '+warns('t1'));
 });

 // ================= HX711 with bogde's HX711 library =================
 sec('HX711',()=>{
  const C=(w)=>({parts:[{id:'hx1',type:'hx711',x:300,y:300,attrs:{rate:'10'}},{id:'lc1',type:'loadcell',x:100,y:300,attrs:{weight:String(w||0),capacity:'50',sens:'1.0'}}],
   wires:[['hx1:VCC','bluepill:3V3.2'],['hx1:GND','bluepill:GND.2'],['hx1:SCK','bluepill:PA3'],['hx1:DT','bluepill:PA2'],['lc1:E+','hx1:E+'],['lc1:E-','hx1:E-'],['lc1:A-','hx1:A-'],['lc1:A+','hx1:A+']]});
  const fw=m=>build('hx711.cpp','ard_hx711'+m,'-DMODE='+m);
  fwLoad(fw(0),C());waitRes(60,1,6);setAttr('lc1','weight',10);R.set(60,2);
  done(8);let r=R.all(8);console.log('  mode 0',r.join(),warns('hx1'));
  ck('the first reading is ready 400 ms after power-up (4 output periods at 10 Hz, data sheet)',Math.abs(r[0]-400)<=5,r[0]);
  ck('  tare(10) with no weight, then get_units(10): 0 g (within 5 g)',Math.abs(r[2])<=5,r[2]);
  ck('  10 kg on the 50 kg cell (1 mV/V): get_units(10) gives 10.000 kg (within 5 g) with scale 42949.67 counts/kg',Math.abs(r[3]-10000)<=5,r[3]);
  ck('  raw gain 128 = offset + 429497 counts (0.2 mV/V x 2^24 x 128 / 2 ... 1 mV/V at 50 kg)',Math.abs(r[4]-(r[1]+429497))<=150,[r[4],r[1]+429497]);
  ck('  set_gain(64) only stores the gain: the read right after it is still a gain-128 reading',Math.abs(r[7]-r[4])<=150,[r[7],r[4]]);
  {const e=J(`(()=>{const p=part("hx1"),st={gain:64,ch:'A'};const v=hxBridge(p).A;return Math.round((v+I2CD.hx711.off(p,st))/(0.5*I2CD.hx711.avdd(p)/64)*8388608)})()`);
   ck('  the next reading waits 400 ms (a new gain needs 4 output periods) and is the gain-64 value ('+e+')',Math.abs(r[5]-400)<=5&&Math.abs(r[6]-e)<=150,[r[5],r[6]]);}
  ck('  no warnings',warns('hx1').length==0,warns('hx1'));
  fwLoad(fw(1),C(10));done(4);r=R.all(4);console.log('  mode 1',r.join(),warns('hx1'));
  ck('power_down() (SCK held high): no reading for 500 ms; power_up() (SCK low): ready again 400 ms later (reset, settling)',r[1]==0&&r[2]==1&&Math.abs(r[3]-400)<=5,r.slice(1,4));
  fwLoad(fw(2),C(10));done(4);r=R.all(4);console.log('  mode 2',r.join(),warns('hx1'));
  ck('own code with an 80 us SCK pulse: the chip powers down (over 60 us), DT goes high, the next reading 400 ms later, and the part says why',r[1]==1&&Math.abs(r[2]-400)<=5&&warns('hx1').includes('pd'),r.slice(1,3)+' '+warns('hx1'));
  fwLoad(fw(3),C(10));done(4);r=R.all(4);console.log('  mode 3',r.join(),warns('hx1'));
  ck('own code clocking again right after a reading (DT still high): DT stays high, the 24 bits read FFFFFFh, and the part notes 50 pulses after one reading (25-27 allowed, more is not defined)',(r[1]>>>0)==0xFFFFFF&&warns('hx1').includes('many'),(r[1]>>>0).toString(16)+' '+warns('hx1'));
 });

 // ================= IR receiver + NEC remote with TinyIRReceiver (IRremote) =================
 sec('IR',()=>{
  const C=(vcc,sig)=>({parts:[{id:'ir1',type:'irrecv',x:300,y:300,attrs:{}},{id:'rm1',type:'irremote',x:500,y:200,attrs:{address:'0'}}],wires:[['ir1:VCC','bluepill:'+(vcc||'3V3.2')],['ir1:GND','bluepill:GND.2'],['ir1:S','bluepill:'+(sig||'PB11')]]});
  const fw=m=>build('ir.cpp','ard_ir'+m,'-DMODE='+m);
  const key=k=>ev(`I2CD.irremote.act(part("rm1"),devOf(part("rm1")),${JSON.stringify(k)})`);
  const play=()=>{runTo(0.3);key('5');runTo(0.35);key('up:5');runTo(0.8);key('+');runTo(1.15);key('up:+');runTo(1.5);setAttr('rm1','address',0x5A);key('EQ');runTo(1.55);key('up:EQ')};
  const frames=()=>{const r=R.all(1+3*20),n=r[0],o=[];for(let i=0;i<n&&i<20;i++)o.push(r.slice(1+i*3,4+i*3).map(x=>x.toString(16)).join('/'));return o};
  fwLoad(fw(0),C());play();done(5);let f=frames();console.log('  mode 0',f.join(' '),warns('ir1'));
  ck('key 5 (1Ch), + (15h) held 350 ms, then EQ (09h) from address 5Ah: decoded 0/1c/0, 0/15/0, three repeats 0/15/1, 5a/9/0',f.join(' ')=='0/1c/0 0/15/0 0/15/1 0/15/1 0/15/1 5a/9/0',f.join(' '));
  fwLoad(fw(1),C());play();done(5);f=frames();console.log('  mode 1',f.join(' '));
  ck('the library told the wrong pin (PB10, the receiver is on PB11): nothing decoded',f.length==0,f.join(' '));
  fwLoad(fw(2),C());play();done(5);f=frames();console.log('  mode 2',f.join(' '));
  ck('own code that turns interrupts off for 3 ms at a time: the pin-change interrupt is held back and edges are lost, so frames are missed or wrong',f.join(' ')!='0/1c/0 0/15/0 0/15/1 0/15/1 0/15/1 5a/9/0',f.join(' '));
  fwLoad(fw(0),C('5V'));play();done(5);f=frames();console.log('  5 V',f.join(' '),J('Object.keys(BWARN)'));
  ck('receiver on 5 V, S on PB11 (5 V tolerant): decodes the same, no board warning',f.join(' ')=='0/1c/0 0/15/0 0/15/1 0/15/1 0/15/1 5a/9/0'&&J('Object.keys(BWARN)').length==0,f.join(' ')+' '+J('Object.keys(BWARN)'));
 });

 // ================= RC522 (MFRC522) with miguelbalboa's MFRC522 library =================
 sec('RC522',()=>{
  const C=(vcc)=>({parts:[{id:'rf1',type:'rc522',x:300,y:300,attrs:{tag:'none'}}],wires:[['rf1:VCC','bluepill:'+(vcc||'3V3.2')],['rf1:GND','bluepill:GND.2'],['rf1:SDA','bluepill:PA4'],['rf1:SCK','bluepill:PA5'],['rf1:MISO','bluepill:PA6'],['rf1:MOSI','bluepill:PA7'],['rf1:RST','bluepill:PB0']]});
  const fw=m=>build('rc522.cpp','ard_rc522'+m,'-DMODE='+m);
  const run1=(m,c)=>{fwLoad(fw(m),c||C());ev('I2CD.rc522.act(part("rf1"),devOf(part("rf1")),"factory")');waitRes(60,1,3);setAttr('rf1','tag','card');if(m==0){waitRes(61,1,5);setAttr('rf1','tag','keytag');R.set(61,2)}done(6);return R.all(21)};
  let r=run1(0);console.log('  mode 0',r.slice(0,18).map(x=>(x>>>0).toString(16)).join(','),warns('rf1'));
  ck('VersionReg 92h (MFRC522 version 2.0)',r[0]==0x92,r[0]);
  ck('  the card: 4-byte UID 93 4E 1B A6, SAK 08h (MIFARE Classic 1K)',r[1]==4&&(r[2]>>>0)==0x934E1BA6&&r[3]==8,[r[1],(r[2]>>>0).toString(16),r[3]]);
  ck('  key A FF..FF on block 4: authenticated, block 4 reads (factory: zeros), the write and the read back give "PinForge test 01"',r[4]==0&&r[5]==0&&r[6]==0&&r[7]==0&&r[8]==0&&r[9]==0&&(r[10]>>>0)==0x50696E46&&(r[11]>>>0)==0x74203031,r.slice(4,12));
  ck('  sector 0 authenticated, then a write to block 0 (UID and maker data, read-only): the card answers NAK, STATUS_MIFARE_NACK (FFh)',r[17]==0&&r[12]==0xFF,[r[17],r[12]]);
  ck('  after HLTA the card does not answer REQA (PICC_IsNewCardPresent false)',r[13]==0,r[13]);
  console.log('  read without authentication: status',r[14],'; wrong key: status',r[15]);
  ck('  woken with WUPA and selected, READ without authenticating first: the card refuses it (NAK, FFh)',r[14]==0xFF,r[14]);
  ck('  key A 00..00 (wrong): the card stops answering, the library times out (STATUS_TIMEOUT 3)',r[15]==3,r[15]);
  ck('  the key tag: UID C2 7D 45 0E',(r[16]>>>0)==0xC27D450E,(r[16]>>>0).toString(16));
  r=run1(1);console.log('  mode 1',r.slice(0,4).join(),warns('rf1'));
  ck('the library drives PB1 as RST while the module\'s RST (on PB0) is left floating: the chip stays powered down, VersionReg does not read 92h, no card, and the part says why',r[0]!=0x92&&r[1]==0&&warns('rf1').includes('rst'),r.slice(0,2)+' '+warns('rf1'));
  r=run1(2);console.log('  mode 2',r.slice(0,4).join(),warns('rf1'));
  ck('PCD_AntennaOff() after PCD_Init(): no RF field, no card',r[0]==0x92&&r[1]==0,r.slice(0,2));
  r=run1(3);console.log('  mode 3',r.slice(0,4).join(),warns('rf1'));
  ck('TReloadReg written 0: the time-out ends before the card can answer (87 us), no card',r[0]==0x92&&r[1]==0,r.slice(0,2));
  r=run1(4);console.log('  mode 4',r.slice(0,4).join(),(r[20]>>>0).toString(16),warns('rf1'));
  ck('VersionReg read in SPI mode 1 (the MFRC522 takes modes 0 and 3): not 92h, and the part says the mode is wrong',r[20]!=0x92&&warns('rf1').some(k=>/mode/.test(k)),(r[20]>>>0).toString(16)+' '+warns('rf1'));
  fwLoad(fw(0),C('5V'));runTo(0.5);console.log('  5 V',ev('$("con").textContent').slice(-300));
  ck('RC522 on 5 V (absolute maximum 4.0 V): the part is destroyed for the run and says so',/5 V on VCC, above its 4 V absolute maximum/.test(ev('$("con").textContent')),ev('$("con").textContent').slice(-200));
 });

 // ================= MAX31865 + PT100 with Adafruit's MAX31865 library =================
 sec('MAX31865',()=>{
  const C=(a)=>({parts:[{id:'pt1',type:'max31865',x:300,y:300,attrs:Object.assign({src:'slider',temperature:'25',wires:'3',probe:'ok',rref:'430'},a)}],wires:[['pt1:VCC','bluepill:3V3.2'],['pt1:GND','bluepill:GND.2'],['pt1:CLK','bluepill:PA5'],['pt1:SDO','bluepill:PA6'],['pt1:SDI','bluepill:PA7'],['pt1:CS','bluepill:PB12']]});
  const fw=m=>build('max31865.cpp','ard_max31865'+m,'-DMODE='+m);
  // the library's conversion (Adafruit_MAX31865::temperature): Callendar-Van Dusen solved for T >= 0, a polynomial below 0
  const libT=code=>{const A=3.9083e-3,B=-5.775e-7,Rt=code/32768*430;let t=(Math.sqrt(A*A-4*B+4*B/100*Rt)-A)/(2*B);if(t>=0)return t;let x=Rt,p=x;t=-242.02+2.2228*p;p*=x;t+=2.5859e-3*p;p*=x;t-=4.826e-6*p;p*=x;t-=2.8183e-8*p;p*=x;t+=1.5243e-10*p;return t};
  const code=(T,lead)=>Math.round((J(`ptR(${T})`)+(lead||0))*32768/430);
  fwLoad(fw(0),C());waitRes(60,1,3);setAttr('pt1','temperature',-50);R.set(60,2);done(3);let r=R.all(9);console.log('  mode 0',r.join(),warns('pt1'));
  ck('3-wire PT100 at 25 °C: RTD code '+code(25)+' (R x 2^15 / 430), the library gives '+libT(code(25)).toFixed(2)+' °C, no fault',r[0]==code(25)&&Math.abs(r[1]-Math.round(libT(code(25))*100))<=1&&r[2]==0,r.slice(0,3));
  ck('  readRTD() takes about 75 ms (10 ms for VBIAS, 65 ms for the 1-shot conversion)',r[3]>=75&&r[3]<=78,r[3]);
  ck('  at -50 °C: code '+code(-50)+', the library gives '+libT(code(-50)).toFixed(2)+' °C',r[4]==code(-50)&&Math.abs(r[5]-Math.round(libT(code(-50))*100))<=1,r.slice(4,6));
  fwLoad(fw(1),C());waitRes(60,1,3);setAttr('pt1','probe','open');R.set(60,2);done(3);r=R.all(9);console.log('  mode 1',r.join(),warns('pt1'));
  ck('begin(MAX31865_2WIRE) on a 3-wire probe: the two lead resistances are not taken out, code '+code(25,0.2)+', about +0.5 °C ('+libT(code(25,0.2)).toFixed(2)+')',r[0]==code(25,0.2),r.slice(0,2));
  ck('  probe open: code 7FFFh, fault D7 (RTD high threshold) set',r[4]==0x7FFF&&(r[6]&0x80)!=0,r.slice(4,7));
  ck('  clearFault(), then readFault() again: its fault-detection cycle still finds the open probe (D5, REFIN- > 0.85 x VBIAS)',r[8]==0x20,r[8]);
  fwLoad(fw(2),C());done(3);r=R.all(4);console.log('  mode 2',r.join(),warns('pt1'));
  {const e=Math.round(code(25)*(1-430*100e-9/0.052));
   ck('own code: 1-shot in the same write that switches VBIAS on: the 430 ohm x 100 nF input filter is still charging (10.5 time constants = 0.45 ms), the result reads a little low ('+e+' instead of '+code(25)+'), and the part warns',r[0]==e&&warns('pt1').includes('settle'),r.slice(0,2)+' '+warns('pt1'));}
  fwLoad(fw(3),C());done(3);r=R.all(22);console.log('  mode 3',(r[20]>>>0).toString(16),(r[21]>>>0).toString(16),warns('pt1'));
  ck('the configuration written and read in SPI mode 0 (the MAX31865 takes modes 1 and 3): the part says the mode is wrong',warns('pt1').some(k=>/mode/.test(k)),warns('pt1'));
 });

 // ================= MAX31856 + type K with Adafruit's MAX31856 library =================
 sec('MAX31856',()=>{
  const C=(a)=>({parts:[{id:'tc1',type:'max31856',x:300,y:300,attrs:Object.assign({src:'slider',temperature:'100',ambient:'25',tc:'K',probe:'ok'},a)}],wires:[['tc1:VIN','bluepill:3V3.2'],['tc1:GND','bluepill:GND.2'],['tc1:SCK','bluepill:PA5'],['tc1:SDO','bluepill:PA6'],['tc1:SDI','bluepill:PA7'],['tc1:CS','bluepill:PB13']]});
  const fw=m=>build('max31856.cpp','ard_max31856'+m,'-DMODE='+m);
  fwLoad(fw(0),C());waitRes(60,1,3);setAttr('tc1','probe','open');R.set(60,2);done(3);let r=R.all(8);console.log('  mode 0',r.join(),warns('tc1'));
  ck('type K at 100 °C, cold junction 25 °C: the library reads 100.00 °C and CJ 25.00 °C, no fault',r[0]==1&&r[1]==10000&&r[3]==2500&&r[4]==0,r.slice(0,5));
  ck('  a one-shot read waits for the conversion: 1SHOT stays set until it is done (143 ms at 60 Hz)',r[2]>=143&&r[2]<=160,r[2]);
  ck('  probe open: the open-circuit fault (bit 0) is set',(r[6]&1)==1,r.slice(5,7));
  fwLoad(fw(1),C());waitRes(60,1,3);R.set(60,2);done(3);r=R.all(8);console.log('  mode 1',r.join(),warns('tc1'));
  {const e=J(`Math.round(tcTemp("J",tcEmf("K",100)-tcEmf("K",25)+tcEmf("J",25))*128)/128`);
   ck('type J set for the type K probe: the chip linearizes the K voltage as J: '+e.toFixed(2)+' °C instead of 100',Math.abs(r[1]-Math.round(e*100))<=1,r[1]);}
  fwLoad(fw(2),C());done(3);r=R.all(4);console.log('  mode 2',r.join(),warns('tc1'));
  ck('continuous mode read at once: the first conversion is not done yet, the registers still hold 0 (0.00 °C); 300 ms later 100.00',r[1]==0&&r[2]==10000,r.slice(1,3));
  fwLoad(fw(3),C());waitRes(60,1,3);R.set(60,2);done(3);r=R.all(8);console.log('  mode 3',r.join(),warns('tc1'));
  ck('CR1 = 43h (16 samples averaged): a one-shot takes 143 + 15 x 33.3 = 643 ms, longer than the library waits (250 ms), so it returns NaN',r[1]==NAN&&r[2]>=250&&r[2]<=270,r.slice(1,3));
 });

 console.log(fails?fails+' FAILED':'all passed');process.exit(fails?1:0);
})().catch(e=>{console.error(e);process.exit(1)});
