// Parts group 8 (23 Dec 2026): 9 parts the user chose from the PinForge parts list (11 part types: the LCD 20x4 also with an I2C backpack, the
// nRF24L01+ also as the PA + LNA board), checked against their data sheets with real firmware on both boards: the three project examples and
// their LPC1768 versions, two test programs (tests/fw/bp/bp_panel.c, bp_nrf.c), what goes wrong when a part is used wrongly, and the drawings'
// scale (1 mm = 7.874 px, the same for width and height).
//   furnace panel: MAX31856 + type K probe, LCD 20x4, 4-channel relay board, DIP switch;  radio cart: nRF24L01+, TB6612FNG;
//   bus hub: TCA9548A, BSS138 level shifter, LCD 20x4 I2C, MAX3232 with a PC.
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
 const warned=(id,k)=>ev(`!!(devOf(part("${id}")).w||{})["${k}"]`);
 const noWarn=()=>J(`parts.map(p=>[p.id,Object.keys(devOf(p).w||{})]).filter(x=>x[1].length)`);
 const rows=id=>J(`(()=>{const L=devOf(part("${id}"));return [0,1,2,3].map(r=>{let s='';for(let c=0;c<20;c++){const a=l4Addr(L,r,c);s+=a==null?'~':String.fromCharCode(L.dd[a&127])}return s})})()`);
 const fwLoad=(board,fw,circ)=>{const fs=require('fs'),path=require('path'),cp=require('child_process'),out=path.join(__dirname,'fw/out/'+fw),nm=cp.execSync('arm-none-eabi-nm '+out+'.elf').toString(),
   sym=x=>parseInt(nm.match(new RegExp('^([0-9a-f]+) \\w '+x+'$','m'))[1],16);
  ev('if(run)stopSim()');ev(`setBoard("${board}")`);ev(`applyCircuit(${JSON.stringify(circ)})`);const b=fs.readFileSync(out+'.bin');
  ev(`(()=>{const im=parseFw(b64("${b.toString('base64')}"));setFw({name:"${fw}.bin",bytes:im,src:null,dirty:false,used:${b.length}})})()`);
  start();return{w:(x,i)=>ev(`M.rd(${sym(x)+(i||0)*4},4)>>>0`)}};
 const NEW=['lcd2004','lcd2004i2c','dip8','relay4','tb6612','bss138','tca9548a','max3232','nrf24','nrf24pa','max31856'];

 // ================= the parts library, the drawings and their scale =================
 const menuText=ev("(()=>{const r=run;run=false;apOpen();Object.assign(AP,{cat:\"all\",q:\"\",iface:\"any\",soon:false});apDraw();const s=[...document.querySelectorAll(\"#apList .ap-cd\")].map(c=>c.textContent).join(\" | \");apClose();AP.soon=true;run=r;return s})()");
 const names=['LCD 20×4 (HD44780)','LCD 20×4 with I²C backpack','DIP switch (8-way)','4-channel relay module','TB6612FNG','Level shifter (BSS138)','TCA9548A I²C mux','MAX3232 RS-232 (DB9)','nRF24L01+ radio','nRF24L01+ PA + LNA radio','MAX31856 thermocouple + type K probe'];
 ck('the parts library lists the 11 new part types as ready to add',names.every(n=>menuText.includes(n)),names.filter(n=>!menuText.includes(n)));
 ck('every new part draws without an error and has its pins',J(`${JSON.stringify(NEW)}.every(t=>{applyCircuit({parts:[{id:'x1',type:t,x:400,y:300}],wires:[]});draw();return Object.keys(D[t].pins).length>=4&&document.querySelector('#cvd [data-p="x1"]')})`)===true&&T.errs.length===0,T.errs);
 {const p=J('[D.lcd2004.pins.D0[0]-D.lcd2004.pins.E[0],D.dip8.pins["1"][1]-D.dip8.pins["16"][1],D.relay4.pins.COM1[0]-D.relay4.pins.NO1[0],D.tb6612.pins.VCC[1]-D.tb6612.pins.VM[1],D.bss138.pins.HV2[0]-D.bss138.pins.HV1[0],D.tca9548a.pins.GND[1]-D.tca9548a.pins.VIN[1],D.max3232.pins.TXD[0]-D.max3232.pins.VCC[0],D.nrf24.pins.CE[1]-D.nrf24.pins.CSN[1],D.max31856.pins.SDO[0]-D.max31856.pins.SCK[0]]');
  ck('drawing scale: the 2.54 mm headers are 20 px apart (DIP rows 7.62 mm = 60 px, the relay terminals 5.08 mm = 40 px)',p.join()=='20,60,40,20,20,20,20,20,20',p.join());}
 {const r=J(`(()=>{const o={};for(const [t,w,h] of [['lcd2004',98,60],['relay4',75,55],['tb6612',20.3,21.6],['bss138',15.5,15.5],['max3232',33,31],['nrf24',15,29],['nrf24pa',16,41],['max31856',25,25],['dip8',21.2,9.9],['tca9548a',20.3,32]]){applyCircuit({parts:[{id:'x1',type:t,x:400,y:300}],wires:[]});draw();const g=document.querySelector('#cvd [data-p="x1"]');const rs=[...g.querySelectorAll('rect')].map(x=>[+x.getAttribute('width'),+x.getAttribute('height')]);const want=[mm6(w),mm6(h)];o[t]=[rs.find(([a,b])=>Math.abs(a-want[0])<1&&Math.abs(b-want[1])<1)||null,want]}return o})()`);
  ck('  the boards at their real size: LCD 98 x 60, relay board 75 x 55, TB6612 20.3 x 21.6, BSS138 15.5 x 15.5, MAX3232 33 x 31, nRF24L01 15 x 29 (PA + LNA 16 x 41), MAX31856 25 x 25, DIP 21.2 x 9.9, TCA9548A 20.3 x 32 mm',Object.values(r).every(([a])=>a),JSON.stringify(r));}

 // ================= the models against their documents =================
 ck('NIST ITS-90: type K 4.096 mV at 100 °C, 41.276 at 1000; J 5.269 at 100; T 4.279 at 100; E 6.319; N 2.774; R 0.647; S 0.646; B 4.834 at 1000',
  J('[tcEmf("K",100),tcEmf("K",1000),tcEmf("J",100),tcEmf("T",100),tcEmf("E",100),tcEmf("N",100),tcEmf("R",100),tcEmf("S",100),tcEmf("B",1000)].map(v=>+v.toFixed(3))').join()=='4.096,41.276,5.269,4.279,6.319,2.774,0.647,0.646,4.834',J('[tcEmf("K",100),tcEmf("K",1000),tcEmf("J",100)]'));
 ck('  and back: the linearization of 20.644 mV (type K) is 500.0 °C',Math.abs(J('tcTemp("K",20.644)')-500)<0.02,J('tcTemp("K",20.644)'));
 ck('HD44780 on a 20 x 4 glass: rows 1-4 start at DDRAM 00h, 40h, 14h, 54h (N = 1); with N = 0 rows 2 and 4 stay blank',J('(()=>{const L=l4New();L.n=1;const a=[0,1,2,3].map(r=>l4Addr(L,r,0));L.n=0;return a.concat([l4Addr(L,1,0)])})()').join()=='0,64,20,84,',J('(()=>{const L=l4New();L.n=1;return [0,1,2,3].map(r=>l4Addr(L,r,0))})()'));

 // ================= furnace panel (Blue Pill and LPC1768) =================
 for(const id of ['furnace_panel','lpc_furnace_panel']){
  example(id);runTo(3.0);const c3=J('devOf(part("tc1")).convs');runTo(4.0);const c4=J('devOf(part("tc1")).convs');
  ck(id+': the MAX31856 is set up (type K, automatic, 50 Hz) and gives a result every 98 ms (50 Hz filter)',/MAX31856 ready: type K, automatic, 50 Hz/.test(con())&&c4-c3>=10&&c4-c3<=11,c4-c3+' '+con().slice(0,200));
  runTo(9);const r=rows('lcd1'),T9=J('devOf(part("heat1")).T'),log=con().split('\n').filter(l=>/^PV /.test(l));
  const pv=log.slice(-6).map(l=>+/^PV ([\d.]+)/.exec(l)[1]);
  ck('  the block heats to the 40 °C set point (DIP 1-3 off) and is held there with the relay on / off (2 °C each side)',pv.every(v=>v>=37&&v<=43)&&Math.abs(T9-40)<3.5&&log.some(l=>/heater on/.test(l))&&log.slice(-6).some(l=>/heater off/.test(l)),pv.join()+' T '+T9);
  ck('  the LCD shows the set point, the reading and the cold junction (25.0), the heater and fan state and no fault',/^SP  40 C   RUN/.test(r[0])&&/^PV   [34]\d\.\d CJ  25\.0/.test(r[1])&&/^Heat (ON |off)  Fan off/.test(r[2])&&/^Faults: none/.test(r[3])&&J('devOf(part("lcd1")).lost')===0,JSON.stringify(r));
  ck('  no warnings',noWarn().length===0,JSON.stringify(noWarn()));
  act('I2CD.dip8.act(part("dip1"),devOf(part("dip1")),"1")');runTo(13);
  ck('  switch 1 on: set point 60 °C, the heater runs again and the block passes 50 °C',/^SP  60 C/.test(rows('lcd1')[0])&&J('devOf(part("heat1")).T')>50,rows('lcd1')[0]+' '+J('devOf(part("heat1")).T'));
  act('part("tc1").attrs.probe="open"');runTo(14.5);
  {const on=J('devOf(part("rl1")).on');ck('  the probe breaks: open-probe detection (OCFAULT) flags it, the heater (K1) goes off, the alarm lamp (K3) on, the fan (K2) cools the hot block',/ALARM: probe open/.test(rows('lcd1')[3])&&on.join()=='false,true,true,false'&&J('devOf(part("fan1")).rpm')>100,JSON.stringify(rows('lcd1'))+on);}}
 exampleWith('furnace_panel','part("tc1").attrs.tc="J"');runTo(9);
 {const r=rows('lcd1'),pv=+/PV\s+([\d.]+)/.exec(r[1])[1],T=J('devOf(part("heat1")).T');
  ck('wrong: a type J probe on a converter set to type K reads several degrees high, so the block is held too cold',pv>38&&T<38.5&&pv-T>2.5,pv+' '+T);}
 exampleWith('furnace_panel','part("pot1").val=4095');runTo(1);
 ck('wrong: the contrast pot turned to 5 V (VLCD = 0): the LCD works but the glass shows nothing',J('l4Ink(devPower(part("lcd1")).v-g7volt("lcd1:V0"))')===0&&/Furnace panel|SP/.test(rows('lcd1')[0]),J('g7volt("lcd1:V0")'));

 // ================= the panel test program: LCD rules, DIP switch, relays, TB6612FNG standby =================
 const PANEL={parts:[{id:'lcd1',type:'lcd2004',x:500,y:40},{id:'pot1',type:'pot',x:420,y:120,val:410},{id:'dip1',type:'dip8',x:200,y:420,attrs:{sw:'10100000'}},{id:'rl1',type:'relay4',x:560,y:620},
  {id:'tb1',type:'tb6612',x:1200,y:200},{id:'m1',type:'dcmotor',x:1450,y:220},{id:'ps1',type:'dcsup',x:1300,y:500,attrs:{volts:'6'}}],
  wires:[['lcd1:VSS','bluepill:GND.1'],['lcd1:VDD','bluepill:5V'],['lcd1:V0','pot1:SIG'],['pot1:VCC','bluepill:5V'],['pot1:GND','bluepill:GND.1'],['lcd1:RS','bluepill:PA0'],['lcd1:RW','bluepill:PA7'],['lcd1:E','bluepill:PA1'],
   ['lcd1:D4','bluepill:PA2'],['lcd1:D5','bluepill:PA3'],['lcd1:D6','bluepill:PA4'],['lcd1:D7','bluepill:PA5'],['lcd1:A','bluepill:5V'],['lcd1:K','bluepill:GND.1'],
   ['dip1:1','bluepill:PB12'],['dip1:2','bluepill:PB13'],['dip1:3','bluepill:PB14'],['dip1:4','bluepill:PB15'],['dip1:16','bluepill:GND.2'],['dip1:15','bluepill:GND.2'],['dip1:14','bluepill:GND.2'],['dip1:13','bluepill:GND.2'],
   ['rl1:GND','bluepill:GND.2'],['rl1:VCC','bluepill:5V'],['rl1:IN1','bluepill:PB5'],['rl1:IN2','bluepill:PB6'],['rl1:IN3','bluepill:PB7'],['rl1:IN4','bluepill:PB8'],
   ['tb1:VM','ps1:+'],['tb1:GND','ps1:-'],['tb1:GND.3','bluepill:GND.3'],['tb1:VCC','bluepill:3V3.1'],['tb1:STBY','bluepill:PB10'],['tb1:AI1','bluepill:PB0'],['tb1:AI2','bluepill:PB1'],['tb1:PWMA','bluepill:PA6'],['tb1:AO1','m1:M1'],['tb1:AO2','m1:M2']].map(w=>w.concat(['blue']))};
 fwLoad('bluepill','bp_panel',PANEL);runTo(0.6);
 ck('bp_panel: 4-bit LCD writes with the waits the data sheet asks for: all four rows right, nothing lost',rows('lcd1').join('|')=='PinForge LCD 20x4   |line 2 at 40h       |line 3 at 14h       |DIP: 0101           '&&J('devOf(part("lcd1")).lost')===0,rows('lcd1').join('|'));
 ck('  DIP switches 1 and 3 on read 0 through the pull-ups; relays K1 and K3 pull in (IN low)',J('devOf(part("rl1")).on').join()=='true,false,true,false',J('devOf(part("rl1")).on'));
 ck('  TB6612FNG: STBY high, AI1 high, AI2 low, PWMA 60 % at 20 kHz from 6 V: the motor gets 3.5 V and turns clockwise (about 98 rpm)',Math.abs(J('devOf(part("m1")).va')-3.54)<0.1&&J('devOf(part("m1")).rpm')>90,J('[devOf(part("m1")).va,devOf(part("m1")).rpm]'));
 act('I2CD.dip8.act(part("dip1"),devOf(part("dip1")),"2")');runTo(0.7);
 ck('  switch 2 flipped while running: the program sees it and relay K2 pulls in within 8 ms',J('devOf(part("rl1")).on').join()=='true,true,true,false'&&/DIP: 0111/.test(rows('lcd1')[3]),J('devOf(part("rl1")).on')+rows('lcd1')[3]);
 fwLoad('bluepill','bp_panel_bf',PANEL);runTo(0.6);
 ck('  the same with the busy flag read back (R/W high, two nibbles) instead of waiting: right, nothing lost',/^PinForge LCD 20x4/.test(rows('lcd1')[0])&&/^DIP: 0101/.test(rows('lcd1')[3])&&J('devOf(part("lcd1")).lost')===0,rows('lcd1').join('|'));
 fwLoad('bluepill','bp_panel_nodelay',PANEL);runTo(0.6);
 ck('wrong: no waits after the commands and characters: most writes are lost while the LCD is busy, and the part says why',J('devOf(part("lcd1")).lost')>100&&warned('lcd1','busy')&&!/^PinForge/.test(rows('lcd1')[0]),J('devOf(part("lcd1")).lost'));
 fwLoad('bluepill','bp_panel_nostby',PANEL);runTo(0.6);
 ck('wrong: STBY left low: the TB6612FNG stays in standby, the motor does not turn, and the part says STBY is low',J('devOf(part("m1")).rpm')===0&&warned('tb1','stby'),J('devOf(part("m1")).rpm'));
 {const W=PANEL.wires.filter(w=>w[0]!='lcd1:RW');fwLoad('bluepill','bp_panel',{parts:PANEL.parts,wires:W});runTo(0.4);
  ck('wrong: R/W left open: its pull-up holds the LCD in read mode, nothing is written',!/PinForge/.test(rows('lcd1')[0])&&warned('lcd1','rw'),rows('lcd1')[0]);}

 // ================= radio cart (Blue Pill and LPC1768) =================
 for(const id of ['radio_cart','lpc_radio_cart']){
  example(id);runTo(1.6);const c=con();
  ck(id+': the nRF24L01+ answers and listens on channel 76 at 1 Mbps; the remote\'s packets arrive every 100 ms',/nRF24L01 found: channel 76/.test(c)&&/speed 60 turn -20 -> left 40 right 80 \(1[0-9] packets\)/.test(c),c.slice(0,300));
  ck('  TB6612FNG: left motor 40 % of 7.4 V (about 78 rpm), right motor 80 % (about 196 rpm, wired the other way round)',Math.abs(J('devOf(part("m1")).rpm')-77)<4&&Math.abs(J('devOf(part("m2")).rpm')+194)<6,J('[devOf(part("m1")).rpm,devOf(part("m2")).rpm]'));
  ck('  no warnings',noWarn().length===0,JSON.stringify(noWarn()));
  act('part("nrf1").attrs.horn="on"');runTo(2.0);
  ck('  the remote\'s horn: the buzzer sounds at 500 Hz (SysTick toggling the pin)',Math.abs(J('devOf(part("bz1")).freq')-500)<20,J('devOf(part("bz1")).freq'));
  act('part("nrf1").attrs.peer="none"');runTo(3.3);   // the program prints every 500 ms; "lost" needs more than 500 ms without a packet
  ck('  the remote goes quiet: after 0.5 s both motors brake (no remote: stopped)',/no remote: stopped/.test(con().slice(-200))&&Math.abs(J('devOf(part("m1")).rpm'))<5,J('devOf(part("m1")).rpm'));}
 exampleWith('radio_cart','part("nrf1").attrs.fch="100"');runTo(1.2);
 ck('wrong: the remote on channel 100, the program on 76: nothing arrives and the cart stays stopped',/\(0 packets\)|no remote/.test(con())&&J('devOf(part("m1")).rpm')===0,con().slice(-200));
 exampleWith('radio_cart','part("nrf1").attrs.fpl="8"');runTo(1.2);
 ck('wrong: the remote sends 8 bytes, RX_PW_P1 = 4: the packets fail the length / CRC check and are dropped',J('devOf(part("m1")).rpm')===0,con().slice(-200));
 exampleWith('radio_cart','wires=wires.map(w=>w[0]=="nrf1:VCC"?["nrf1:VCC","bluepill:5V","red"]:w)');runTo(0.4);
 ck('wrong: the radio on 5 V (3.6 V absolute maximum) is destroyed and the program finds no radio',/nRF24L01: no answer/.test(con())&&J('devOf(part("nrf1")).burnt')===true,con().slice(0,300));
 exampleWith('radio_cart','part("nrf1").attrs.fdist="900"');runTo(1.2);
 ck('wrong: the remote 900 m away (the PCB antenna reaches about 60 m at 1 Mbps): no packets',J('devOf(part("m1")).rpm')===0,con().slice(-200));
 exampleWith('radio_cart','wires=wires.map(w=>w[0]=="tb1:VCC"?["tb1:VCC","bluepill:5V","red"]:w)');runTo(0.8);
 ck('wrong: the TB6612FNG\'s VCC on 5 V with 3.3 V inputs (0.7 x VCC = 3.5 V): the inputs are not sure highs, the part says so and the motors stay off',warned('tb1','vih')&&J('devOf(part("m1")).rpm')===0,JSON.stringify(noWarn()));

 // ================= two radios and the far receiver (bp_nrf) =================
 {const R=fwLoad('bluepill','bp_nrf',{parts:[{id:'ra',type:'nrf24',x:400,y:300,attrs:{peer:'receiver',fch:'76',frate:'1000000',faddr:'2Node',fpl:'5',fdist:'20'}},{id:'rb',type:'nrf24pa',x:700,y:300,attrs:{peer:'none'}}],
   wires:[['ra:VCC','bluepill:3V3.2'],['ra:GND','bluepill:GND.2'],['ra:SCK','bluepill:PA5'],['ra:MISO','bluepill:PA6'],['ra:MOSI','bluepill:PA7'],['ra:CSN','bluepill:PA4'],['ra:CE','bluepill:PB0'],
    ['rb:VCC','bluepill:3V3.2'],['rb:GND','bluepill:GND.2'],['rb:SCK','bluepill:PA5'],['rb:MISO','bluepill:PA6'],['rb:MOSI','bluepill:PA7'],['rb:CSN','bluepill:PA3'],['rb:CE','bluepill:PB10']].map(w=>w.concat(['blue']))});
  runTo(0.3);const r=[0,1,2,3,5,6,7,8,9].map(i=>R.w('res',i));
  ck('bp_nrf: radio A sends "HELLO" to radio B (channel 40, auto-ACK): A gets TX_DS, B RX_DR on pipe 0 and the five bytes',r[8]===1&&r[0]===0x2E&&r[1]===0x40&&r[2]===0x4C4C4548&&r[3]===0x4F,r.map(x=>x.toString(16)).join());
  ck('  to the far receiver (channel 76, 2Node): acknowledged; on channel 77 nobody answers: MAX_RT after 3 retries (OBSERVE_TX 13h)',r[4]===0x2E&&r[5]===0x1E&&r[6]===0x13&&J('devOf(part("ra")).heard').includes('HELLO'),r.map(x=>x.toString(16)).join());
  ck('  a CE pulse of a few us sends nothing, and the part says it needs 10 us',r[7]===0x0E&&warned('ra','ce'),r[7].toString(16));}

 // ================= bus hub (Blue Pill and LPC1768) =================
 for(const id of ['bus_hub','lpc_bus_hub']){
  example(id);runTo(2.3);const r=rows('lcd1'),pc=J('devOf(part("rs1")).log').map(l=>l.t).join('');
  ck(id+': the mux at 70h switches between the two BH1750 at 23h: 350 and 1200 lux, on the 5 V LCD behind the level shifter',r.join('|')=='I2C hub + RS-232 log|Light A    350 lx   |Light B   1200 lx   |PC log: line      2 ',r.join('|'));
  ck('  the PC on the MAX3232 gets the log at 9600 baud 8N1',/bus hub: mux 70h found, sensor A ok, sensor B ok\n1,350,1200\n2,350,1200\n/.test(pc),pc);
  ck('  no warnings, no I2C diagnostics',noWarn().length===0&&J('I2CDGL.length')===0,JSON.stringify(noWarn())+J('I2CDGL.map(e=>e.msg)'));
  act('I2CD.max3232.act(part("rs1"),devOf(part("rs1")),"send:p")');runTo(3.4);
  ck('  the PC sends "p" (through the MAX3232 into the UART\'s interrupt): the log pauses',/PC log: paused/.test(rows('lcd1')[3]),rows('lcd1')[3]);}
 exampleWith('bus_hub','wires=wires.filter(w=>!/bh[12]:(SCL|SDA)/.test(w[0])).concat([["bh1:SCL","bluepill:PB6","blue"],["bh1:SDA","bluepill:PB7","purple"],["bh2:SCL","bluepill:PB6","blue"],["bh2:SDA","bluepill:PB7","purple"]])');runTo(2.3);
 ck('wrong: both BH1750 on the main bus (no mux): they answer together at 23h, the readings are mixed, and the I2C monitor says so',J('I2CDGL.map(e=>e.msg)').some(m=>/both answer at address 0x23/.test(m))&&!/1200/.test(rows('lcd1')[2]),rows('lcd1').join('|'));
 exampleWith('bus_hub','part("bh2").attrs.pullups="off"');runTo(2.3);
 ck('wrong: sensor B\'s module without pull-ups behind the mux: its side of the bus cannot go high, so it never answers',/Light B   ---/.test(rows('lcd1')[2])&&J('I2CDGL.map(e=>e.msg)').some(m=>/no pull-up resistors/.test(m)),rows('lcd1')[2]);
 exampleWith('bus_hub','wires.push(["mux1:RST","bluepill:GND.1","black"])');runTo(1);
 ck('wrong: RST held low: the mux stays in reset and does not answer',/mux 70h NOT found/.test(con()+J('devOf(part("rs1")).log').map(l=>l.t).join('')),J('devOf(part("rs1")).log'));
 exampleWith('bus_hub','part("lcd1").attrs.pullups="off";wires=wires.filter(w=>!/ls1:HV[12]/.test(w[0])).concat([["lcd1:SCL","bluepill:PB6","blue"],["lcd1:SDA","bluepill:PB7","purple"]])');runTo(1);
 ck('wrong: the 5 V LCD straight on the 3.3 V bus (no level shifter, backpack pull-ups off): 3.3 V is below its 0.7 x 5 V input high, it does not answer',J('I2CDGL.map(e=>e.msg)').some(m=>/lcd1 .*below its 0.7xVDD/.test(m))&&!/I2C hub/.test(rows('lcd1')[0]),J('I2CDGL.map(e=>e.msg)'));
 exampleWith('bus_hub','part("rs1").attrs.baud="115200"');runTo(2.3);
 ck('wrong: the PC terminal at 115200 baud, the UART at 9600: the PC shows garbage',!/1,350,1200/.test(J('devOf(part("rs1")).log').map(l=>l.t).join(''))&&J('devOf(part("rs1")).rxn')>5,J('devOf(part("rs1")).log').map(l=>l.t).join('').slice(0,60));
 exampleWith('bus_hub','wires=wires.map(w=>w[0]=="rs1:TXD"?["rs1:TXD","bluepill:PA9","green"]:w[0]=="rs1:RXD"?["rs1:RXD","bluepill:PA10","yellow"]:w)');runTo(1.3);
 ck('wrong: TXD and RXD not crossed: the PC gets nothing and the board says which way they go',J('devOf(part("rs1")).rxn')===0&&warned('rs1','txtx')&&warned('rs1','rxrx'),J('devOf(part("rs1")).rxn'));

 // ================= the level shifter on its own: a 5 V HC-SR04 through it =================
 {const sh='parts.push({id:"ls1",type:"bss138",x:500,y:300,attrs:{}});wires=wires.filter(w=>!/hc1:(TRIG|ECHO)/.test(w[0])).concat([["ls1:LV","bluepill:3V3.2","red"],["ls1:HV","bluepill:5V","red"],["ls1:GND.2","bluepill:GND.2","black"],["ls1:LV1","bluepill:PB0","green"],["ls1:HV1","hc1:TRIG","green"],["hc1:ECHO","ls1:HV2","blue"],["ls1:LV2","bluepill:PB11","blue"]])';
  exampleWith('hcsr04_distance',sh);runTo(0.6);
  // (at power-up PB0 is still an input: the shifter's 10 k pulls TRIG high until the program drives it low, 8.6 us later; the sensor notes that short pulse, as a real one would see it,
  //  and the program's first TRIG may come while that phantom measurement still runs: 'busy', and the first reading is off; the next ones are 99.9 cm)
  ck('BSS138 level shifter: the HC-SR04 (5 V) through it: TRIG goes up, ECHO comes down at 3.3 V with its timing intact: 99.9 cm as without it',/distance = 99\.9 cm/.test(con())&&noWarn().every(([id,k])=>id=='hc1'&&k.every(x=>x=='short'||x=='busy')),con().slice(0,300)+JSON.stringify(noWarn()));
  exampleWith('hcsr04_distance',sh.replace('["ls1:LV","bluepill:3V3.2","red"],["ls1:HV","bluepill:5V","red"]','["ls1:LV","bluepill:5V","red"],["ls1:HV","bluepill:3V3.2","red"]'));runTo(0.6);
  ck('wrong: LV and HV swapped: the board says it is wired the wrong way round, nothing gets across',warned('ls1','swap')&&!/distance = 99/.test(con()),con().slice(0,200));}

 console.log(fails?'e2e_parts8: '+fails+' failed':'ALL PASSED');process.exit(fails?1:0)})();
