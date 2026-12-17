// Parts group 4 (18 Dec 2026): three projects from the PinForge parts list, each part checked against its data sheet in the page with real firmware on
// both boards (the project examples), what goes wrong when a part is used wrongly, and the movement of the parts that do not move by themselves.
//   tank filling:     float level switch (x2), 12 V diaphragm pump, 12 V solenoid valve, pressure transmitter 0-10 bar 4-20 mA, 4-20 mA receiver (ADS1115)
//   positioning axis: BTS7960 (IBT-2), incremental encoder 600 P/R, lever limit switch, DC motor
//   energy monitor:   PZEM-004T v3.0 (Modbus RTU), SSR-40DA
const {load}=require('./harness');
let fails=0;const ck=(n,c,x)=>{console.log((c?'PASS ':'FAIL ')+n+(c?'':'   got '+String(x).slice(0,400)));if(!c)fails++};
(async()=>{
 const T=await load();const ev=s=>T.ev(s),J=s=>JSON.parse(T.ev('JSON.stringify('+s+')'));
 const con=()=>ev('$("con").textContent');
 const runFor=s=>ev(`(()=>{simT=simNow();tickC0=M.cy;tickClk=M.sysclk();const end=simNow()+${s};btnTick();M.setPin();let n=0;while(simNow()<end&&!M.halted){M.step();if(!(++n&1023))M.setPin()}devStep(simNow());termPoll(simNow());if(sbuf){$('con').textContent+=sbuf;sbuf=''}return simNow()})()`);
 const runN=(s,step)=>{const n=Math.round(s/step);for(let i=0;i<n;i++)runFor(step)};   // parts tick between the steps, as the page's timer does
 const start=()=>ev('$("con").textContent="";doRun();clearInterval(fwTimer);tickC0=M.cy;tickClk=M.sysclk()');
 const example=id=>{ev('if(run)stopSim()');ev(`loadExample(EXS.findIndex(e=>e.id=="${id}"))`);start()};
 const exampleWith=(id,edit)=>{ev('if(run)stopSim()');ev(`loadExample(EXS.findIndex(e=>e.id=="${id}"))`);ev(`(()=>{${edit}})()`);start()};
 const circuit=c=>{ev('if(run)stopSim()');ev(`applyCircuit(${JSON.stringify(c)})`);start()};   // the program loaded before keeps running
 const act=(id,a)=>ev(`I2CD[part("${id}").type].act(part("${id}"),devOf(part("${id}")),"${a}")`);
 const setA=(id,k,v)=>ev(`(()=>{const t=part("${id}");(t.attrs=t.attrs||{})["${k}"]="${v}";ver++;if(M&&M.setPin)M.setPin()})()`);
 const st=id=>J(`devOf(part("${id}"))`),W=()=>J(`DV['~water']||{}`);
 const warned=(id,k)=>ev(`!!(devOf(part("${id}")).w||{})["${k}"]`);
 const unwire=(a,b)=>ev(`(()=>{const i=wires.findIndex(w=>(w[0]=="${a}"&&w[1]=="${b}")||(w[0]=="${b}"&&w[1]=="${a}"));if(i>=0){wires.splice(i,1);ver++;draw();if(M&&M.setPin)M.setPin()}return i})()`);
 const NEW=['floatsw','ptx420','rx420','pump12','valve12','enc600','limitsw','bts7960','ssr40da','pzem004t'];

 // ================= the parts library =================
 const menuText=ev("(()=>{const r=run;run=false;apOpen();Object.assign(AP,{cat:\"all\",q:\"\",iface:\"any\",soon:false});apDraw();const s=[...document.querySelectorAll(\"#apList .ap-cd\")].map(c=>c.textContent).join(\" | \");apClose();AP.soon=true;run=r;return s})()");
 const names=['Float level switch','Pressure transmitter 0–10 bar','4–20 mA receiver (ADS1115)','Diaphragm pump 12 V','Solenoid valve 12 V (NC)','Incremental encoder 600 P/R','Limit switch (lever)','BTS7960 motor driver (IBT-2)','Solid-state relay SSR-40DA','PZEM-004T v3.0'];
 ck('the parts library lists the 10 new parts as ready to add',names.every(n=>menuText.includes(n)),names.filter(n=>!menuText.includes(n)));
 ck('every new part draws without an error and has its pins',J(`${JSON.stringify(NEW)}.every(t=>{applyCircuit({parts:[{id:'x1',type:t,x:400,y:300}],wires:[]});draw();return Object.keys(D[t].pins).length>=2&&document.querySelector('#cvd [data-p="x1"]')})`)===true&&T.errs.length===0,T.errs);

 // ================= tank filling (Blue Pill) =================
 example('tank_fill');runN(3,0.02);
 ck('tank example: banner, "not full at start", the pump soft-starts to 100 % and the line settles at 0.50 bar (4.80 mA on the 4-20 mA loop)',/Tank filling: pump \+ valve/.test(con())&&/Not full at start: filling/.test(con())&&/P = 0\.50 bar \(4\.80 mA\)  pump 100 %/.test(con()),con().slice(-400));
 {const w=W(),rx=st('rx1');
  ck('  pump at 12 V: 1.28 L/min through the open valve (1.6 L/min open flow, 2.5 bar at most, 6 mm tube), the valve open, the water rising (minus the 0.5 L/min tap, in a 0.5 L tank)',Math.abs(w.q-1.278)<0.01&&w.x===1&&Math.abs(w.dh-(w.q-0.5)*1000/60/25)<0.002,JSON.stringify(w));
  ck('  ADS1115: single-shot conversions of AIN0 at +-2.048 V: 4.80 mA reads 7717 counts (NCD: 6430 at 4 mA, 32154 at 20 mA), config back to C583h idle',Math.abs(rx.res-Math.round(4.802*0.1005/2.048*32768))<=12&&rx.n>15,JSON.stringify(rx));
  ck('  pump current about 0.42 A at 0.5 bar (sellers: 0.5-0.7 A loaded), the MOSFETs on, no warnings',Math.abs(st('pump1').i-0.415)<0.02&&st('q1').on&&st('q2').on&&!J('parts.some(p=>Object.keys(devOf(p).w||{}).length)'),JSON.stringify([st('pump1').i,J('parts.filter(p=>Object.keys(devOf(p).w||{}).length).map(p=>p.id)')]));}
 // full: start near the HIGH switch; record the contact while the level passes it (the waves make it chatter)
 exampleWith('tank_fill','part("fl1").attrs.level="15.4"');
 {let flips=0,prev=null,first=null;for(let i=0;i<700;i++){runFor(0.005);const c=st('fl2').closed;if(prev!==null&&c!==prev){flips++;if(first==null)first=ev('simNow()')}prev=c}
  ck('HIGH float switch at 16 cm: the contact chatters while the water passes it (waves), then stays closed',flips>=5&&st('fl2').closed,flips);
  ck('  the program debounces it: one "tank full", the pump off and the valve closed',(con().match(/HIGH switch: tank full/g)||[]).length===1&&!st('q1').on&&!st('q2').on,con().slice(-300));
  runN(0.6,0.02);ck('  then the valve shuts (0.3 s), the flow stops and the line pressure falls',W().x===0&&W().q===0&&W().P<0.05,JSON.stringify(W()));}
 setA('fl1','drain','4');runN(4.5,0.02);
 ck('  tap open (4 L/min): the water falls below the LOW switch (6 cm) and the program fills again',/LOW switch: tank low, filling/.test(con()),con().slice(-300)+' h='+W().h);
 // blocked outlet: the valve's gate wire removed, so the valve stays shut and the pump pushes against it
 exampleWith('tank_fill','wires=wires.filter(w=>!(w[0]=="q2:G"&&w[1]=="bluepill:PA1"))');runN(2.5,0.02);
 ck('outlet blocked (the valve never opens): the line goes to 2.5 bar, the program stops the pump after 0.5 s above 2.0 bar',/STOP: pressure above 2\.0 bar: outlet blocked/.test(con())&&!st('q1').on,con().slice(-300));
 ck('  ... and before that the pump reported pushing against a closed outlet (near stall, 0.6 A)',warned('pump1','dead'),JSON.stringify(st('pump1').w));
 exampleWith('tank_fill','wires=wires.filter(w=>!(w[0]=="pt1:-"&&w[1]=="rx1:IN"))');runN(0.8,0.02);
 ck('broken transmitter wire: 0 mA on the loop, the receiver warns (below 4 mA) and the program stops the pump',/STOP: loop current below 3\.8 mA/.test(con())&&!st('q1').on,con().slice(-300));
 // the transmitter's loop supply
 exampleWith('tank_fill','part("sup2").attrs.volts="5"');runN(0.6,0.02);
 ck('4-20 mA loop from only 5 V: the transmitter warns (it needs 12-30 V) and gives no current',warned('pt1','low')&&st('pt1').ma===0,JSON.stringify(st('pt1')));
 // a valve on the tap, without a pump: it needs 0.2 bar to open
 circuit({parts:[{id:'v1',type:'valve12',x:400,y:300,attrs:{supply:'0.1'}},{id:'sup1',type:'dcsup',x:700,y:500,attrs:{volts:'12'}},{id:'fl1',type:'floatsw',x:900,y:100,attrs:{level:'2',at:'15'}}],
  wires:[['sup1:+','v1:T1','red'],['sup1:-','v1:T2','black'],['sup1:-','bluepill:GND.2','black']]});runN(1.5,0.02);
 ck('solenoid valve on a 0.1 bar head (gravity): the coil is on but the valve stays shut and warns (it needs 0.2 bar: not a gravity-feed valve)',st('v1').coil&&W().x===0&&warned('v1','press'),JSON.stringify([st('v1').coil,W()]));
 setA('v1','supply','2');runN(0.5,0.02);
 ck('  on 2 bar tap water it opens (0.15 s) and passes 12 x sqrt(2) = 17 L/min (the seller: 12 L/min at 0.1 MPa); the coil takes 0.42 A',W().x===1&&Math.abs(W().q-16.97)<0.05&&Math.abs(st('v1').i-0.42)<0.005,JSON.stringify([W(),st('v1').i]));
 const PA5=v=>ev(`M.wr(0x40010800,4,(M.rd(0x40010800,4)&~(15<<20))|(2<<20));M.wr(0x40010810,4,${v?'1<<5':'1<<21'})`);   // PA5 as an output, high or low
 circuit({parts:[{id:'pump1',type:'pump12',x:400,y:300}],wires:[['pump1:+','bluepill:PA5','red'],['pump1:-','bluepill:GND.2','black']]});runFor(0.01);PA5(1);runN(0.1,0.02);
 ck('pump wired straight to a pin: a warning (a pin gives 20 mA, the pump needs 0.5 A), it does not run',warned('pump1','gpio')&&st('pump1').s<0.01,JSON.stringify(st('pump1')));
 circuit({parts:[{id:'pump1',type:'pump12',x:400,y:300},{id:'sup1',type:'dcsup',x:700,y:500,attrs:{volts:'30'}}],wires:[['sup1:+','pump1:+','red'],['sup1:-','pump1:-','black']]});runN(12,0.1);
 ck('12 V pump on 30 V: an over-voltage warning, then its motor burns out within seconds (about 11 s)',warned('pump1','over')&&st('pump1').burnt,JSON.stringify(st('pump1')));
 // the LPC1768 version
 example('lpc_tank_fill');runN(3.6,0.05);
 ck('LPC1768 tank example (I2C2, PWM1.1): banner, filling, 0.50 bar (4.80 mA), pump at 100 %',/Tank filling: pump \+ valve, float switches LOW \(P2\.2\)/.test(con())&&/P = 0\.50 bar \(4\.80 mA\)  pump 100 %/.test(con()),con().slice(-300));

 // ================= positioning axis (Blue Pill) =================
 example('axis_home');let p0=null;for(let i=0;i<300&&p0==null;i++){runFor(0.02);if(/Homed/.test(con()))p0=st('enc1').pos}runN(6.1-ev('simNow()'),0.02);
 {const c=con(),m=c.match(/at (\d+\.\d+) mm \(count (\d+)\)/);
  ck('axis example: homing backwards to the switch, back off until it releases, zero, then the move to 40 mm ends within 0.5 mm',/Homing: backwards at 40 %/.test(c)&&/Home switch operated/.test(c)&&/Homed: position 0\.00 mm/.test(c)&&m&&Math.abs(+m[1]-40)<0.5,c.slice(-400));
  const e=st('enc1'),mo=st('mot1');ck('  the encoder follows the motor shaft exactly: 2400 edges a turn (600 P/R x 4)',Math.abs(e.pos-Math.round(mo.deg*2400/360))<=1,JSON.stringify([e.pos,mo.deg]));
  const tim=ev('M.rd(0x40000824,4)&0xFFFF');ck('  TIM4 in encoder mode counts every edge of A and B (its count = the encoder\'s edges since the zero point)',p0!=null&&Math.abs(tim-((e.pos-p0)&0xFFFF))<=4,JSON.stringify([tim,e.pos,p0]));
  const ls=st('ls1');ck('  the carriage is 40 mm from the switch\'s operating point (lead screw 8 mm a turn), the switch free (C-NC)',ls.d>39.5&&ls.d<41.5&&!ls.prs&&ls.nc&&!ls.no,JSON.stringify(ls));}
 {// the move to 100 mm: a jam (the motor's load raised) trips the current check (R_IS through the BTS7960's current sense)
  setA('mot1','load','95');runN(2,0.02);
  ck('  a jam (mechanical load 95 %): the BTS7960\'s current sense reads it, the program stops the motor ("JAM")',/JAM: motor current \d+\.\d+ A for 0\.3 s, motor stopped/.test(con())&&Math.abs(st('mot1').rpm)<1,con().slice(-300));}
 // the BTS7960 used wrongly
 const BT={id:'drv1',type:'bts7960',x:400,y:200,attrs:{}},MO={id:'mot1',type:'dcmotor',x:800,y:200,attrs:{rated:'24',rpm:'150',vstart:'1',stall:'2',load:'0'}};
 circuit({parts:[BT,MO,{id:'sup1',type:'dcsup',x:900,y:500,attrs:{volts:'30'}}],wires:[['sup1:+','drv1:B+','red'],['sup1:-','drv1:B-','black'],['drv1:M+','mot1:M1','orange'],['drv1:M-','mot1:M2','purple'],['drv1:GND','bluepill:GND.2','black'],
  ['drv1:VCC','bluepill:3V3.2','red'],['drv1:R_EN','bluepill:3V3.2','red'],['drv1:L_EN','bluepill:3V3.2','red'],['drv1:RPWM','bluepill:3V3.2','red'],['drv1:LPWM','bluepill:PA5','yellow']]});runFor(0.01);PA5(0);runN(0.3,0.02);
 ck('BTS7960 on 30 V: over-voltage lock out (both high sides on: the motor brakes) and a warning',warned('drv1','ov')&&J('[I2CD.bts7960.vout(part("drv1"),"M+"),I2CD.bts7960.vout(part("drv1"),"M-")]').join()=='30,30'&&Math.abs(st('mot1').rpm)<0.5,JSON.stringify(st('drv1').w));
 setA('sup1','volts','12');runN(0.6,0.02);
 ck('  on 12 V with RPWM high and LPWM low: M+ at 12 V, M- at 0 V, the motor runs forwards',J('[I2CD.bts7960.vout(part("drv1"),"M+"),I2CD.bts7960.vout(part("drv1"),"M-")]').join()=='12,0'&&st('mot1').rpm>50,st('mot1').rpm);
 ck('  R_IS gives the motor current / 8.5 A in volts (kILIS 8500 into 1 k), L_IS 0',Math.abs(st('drv1').isR-st('mot1').i/8.5)<0.002&&st('drv1').isL===0,JSON.stringify([st('drv1').isR,st('mot1').i]));
 unwire('drv1:VCC','bluepill:3V3.2');runN(0.3,0.02);
 ck('  VCC (header pin 7) unpowered: the 74HC244 is off, both outputs off (the motor coasts), a warning',warned('drv1','vcc')&&J('[I2CD.bts7960.vout(part("drv1"),"M+"),I2CD.bts7960.vout(part("drv1"),"M-")]').join()==',',JSON.stringify(st('drv1').w));
 // the encoder by itself: turned at 60 r/min, A leads B clockwise
 circuit({parts:[{id:'enc1',type:'enc600',x:400,y:300,attrs:{src:'hand',rpm:'60'}}],wires:[['enc1:VCC','bluepill:5V','red'],['enc1:GND','bluepill:GND.2','black'],['enc1:A','bluepill:PA2','green'],['enc1:B','bluepill:PA3','white']]});
 {runFor(0.1);const seq=[];let last=null;for(let i=0;i<40;i++){runFor(0.0001);const p=st('enc1').ph;if(p!==last){seq.push(J('ENCQ['+p+']').join(''));last=p}}
  runN(0.5,0.02);const n=st('enc1').pos,tn=ev('simNow()');
  ck('encoder at 60 r/min: 2400 edges a second (600 pulses a turn on each of A and B, 90° apart)',Math.abs(n-2400*tn)<=6,[n,tn]);
  const s=seq.join(' ');ck('  clockwise: A changes before B (00 10 11 01 ...)',/00 10 11 01|10 11 01 00|11 01 00 10|01 00 10 11/.test(s),s);
  ck('  A and B are open collector: on plain input pins without pull-ups they float, and the part says so',warned('enc1','pullA')&&warned('enc1','pullB'));
  setA('enc1','rpm','-60');runN(0.25,0.02);ck('  turned the other way the count goes down',st('enc1').pos<n,st('enc1').pos);}
 // the limit switch by hand: break before make, and the contact bounce
 circuit({parts:[{id:'ls1',type:'limitsw',x:400,y:300,attrs:{src:'hand'}}],wires:[['ls1:C','bluepill:GND.2','black'],['ls1:NO','bluepill:PB12','green'],['ls1:NC','bluepill:PB13','green']]});runFor(0.01);
 {act('ls1','toggle');const tr=[];for(let i=0;i<30;i++){const s=st('ls1');tr.push((s.nc?1:0)+''+(s.no?1:0));runFor(0.0001)}const s=tr.join(' ');
  ck('limit switch pressed: NC opens first, then NO closes and bounces for about 1.5 ms, then stays closed',/^00/.test(s)&&/01 (01 )*00/.test(s)&&/01$/.test(s),s);
  act('ls1','toggle');runFor(0.005);ck('  let go: back to C-NC',st('ls1').nc&&!st('ls1').no);}
 example('lpc_axis_home');runN(3.2,0.05);
 ck('LPC1768 axis example (PWM1.1 / 1.2, encoder by GPIO interrupts): homes and sets the zero point',/Homed: position 0\.00 mm/.test(con())&&Math.abs(st('enc1').pos-Math.round(st('mot1').deg*2400/360))<=1,con().slice(-300));
 runN(3.2,0.05);{const m=con().match(/at (\d+\.\d+) mm \(count (\d+)\)/);ck('  ... and reaches 40 mm (the interrupt count matches the shaft)',m&&Math.abs(+m[1]-40)<0.5,con().slice(-200));}

 // ================= energy monitor (Blue Pill) =================
 example('energy_meter');runN(3.2,0.05);
 ck('energy example: the meter answers Modbus RTU: alarm threshold written (06h), energy reset (42h), readings 230.0 V 4.348 A 1000.0 W 50.0 Hz PF 1.00',/Power alarm set to 1500 W/.test(con())&&/Energy counter reset/.test(con())&&/230\.0 V  4\.348 A  1000\.0 W  0\.000 kWh  50\.0 Hz  PF 1\.00/.test(con()),con().slice(-400));
 ck('  the meter\'s holding registers: threshold 1500 W, address 01h',st('pz1').thr===1500&&st('pz1').addr===1);
 {runN(2.7,0.05);let tc=null,to=null;for(let i=0;i<1200&&to==null;i++){runFor(0.0005);const s=st('ssr1');if(tc==null&&!s.cmd)tc=ev('simNow()');if(tc!=null&&!s.on)to=ev('simNow()')}
  const z=Math.floor(to*100+1e-6)/100;   // the last zero crossing before it was seen off (polled every 0.5 ms)
  ck('SSR-40DA switches off at the next zero crossing of 50 Hz mains (within 10 ms of its input going low)',tc!=null&&to!=null&&to-tc<=0.0106&&to-z<0.00051,JSON.stringify([tc,to]));}
 runN(1.2,0.05);ck('  heater off: the meter reads 0.000 A and 0.0 W (2 mA leakage is below its 0.02 A starting current)',/230\.0 V  0\.000 A  0\.0 W/.test(con()),con().slice(-200));
 for(let i=0;i<200&&(con().match(/Heater on/g)||[]).length<2;i++)runFor(0.05);runFor(0.02);
 {const e1=st('pz1').e;runN(2,0.05);const de=st('pz1').e-e1;
  ck('  heater on again: in 2 s the energy grows by 1000 W x 2 s = 0.556 Wh',Math.abs(de-2000/3600)<0.01,de);}
 setA('pz1','watts','2000');runN(1.2,0.05);
 ck('  a 2000 W load: the meter\'s alarm register (above 1500 W) and the program switches the SSR off for good',/ALARM: above 1500 W, heater switched off for good/.test(con())&&!st('ssr1').cmd,con().slice(-200));
 // Modbus details, sent to the meter's RX directly; its answers are taken from partSerial
 example('blink');circuit({parts:[{id:'pz1',type:'pzem004t',x:400,y:300,attrs:{volts:'230',hz:'50',watts:'1000',pf:'1.00'}}],wires:[['pz1:VCC','bluepill:5V','red'],['pz1:GND','bluepill:GND.2','black']]});runFor(0.01);
 {ev('window._sent=[];window._ps=partSerial;partSerial=(p,st,pin,b)=>_sent.push(b.slice())');
  const send=(b,crc)=>{ev(`(()=>{const p=part("pz1"),d=I2CD.pzem004t;for(const x of ${JSON.stringify(b)})d.serIn(p,devOf(p),x,false)})()`)},crcd=b=>J(`mbFrame(${JSON.stringify(b)})`);
  const ask=(b,bad)=>{ev('_sent.length=0');const f=crcd(b);if(bad)f[f.length-1]^=0xFF;send(f);runFor(0.02);return J('_sent[0]||null')};
  let r=ask([1,4,0,0,0,1]);ck('Modbus: 01 04 0000 0001 reads the voltage register: 01 04 02 08 FC + CRC (230.0 V = 2300 = 08FCh)',r&&r.slice(0,5).join()==[1,4,2,8,0xFC].join()&&J(`mbCrc(${JSON.stringify(r)})`)===0,JSON.stringify(r));
  r=ask([1,7,0,0,0,1]);ck('  an unknown function (07h): exception 87h, code 01 (illegal function)',r&&r.slice(0,3).join()=='1,135,1',JSON.stringify(r));
  r=ask([1,4,0,8,0,4]);ck('  registers past 0009h: exception 84h, code 02 (illegal address)',r&&r.slice(0,3).join()=='1,132,2',JSON.stringify(r));
  r=ask([1,4,0,0,0,1],true);ck('  a frame with a wrong CRC gets no answer',r===null,JSON.stringify(r));
  r=ask([0xF8,3,0,2,0,1]);ck('  the general address F8h reads holding register 0002h (the address, 01h)',r&&r.slice(0,5).join()=='248,3,2,0,1',JSON.stringify(r));
  r=ask([1,6,0,2,0,9]);ck('  06h writes a new address (09h): echoed, then it answers only to 09h',r&&r.slice(0,6).join()=='1,6,0,2,0,9'&&ask([1,4,0,0,0,1])===null&&ask([9,4,0,0,0,1])!==null);
  ev('partSerial=_ps');}
 exampleWith('energy_meter','part("pz1").attrs.volts="60"');runN(1.7,0.05);
 ck('meter on 60 V mains: its measuring side is not powered (80-260 V), so it does not answer, and it says so',/No answer from the meter/.test(con())&&/no answer/.test(con())&&warned('pz1','acv'),con().slice(-200));
 // the SSR on a DC load: it never turns off
 circuit({parts:[{id:'ssr1',type:'ssr40da',x:400,y:400},{id:'sup1',type:'dcsup',x:800,y:500,attrs:{volts:'12'}},{id:'heat1',type:'heater',x:700,y:200,attrs:{volts:'12',watts:'40',ambient:'25'}}],
  wires:[['sup1:+','ssr1:L1','red'],['ssr1:L2','heat1:H1','red'],['heat1:H2','sup1:-','black'],['ssr1:IN+','bluepill:PA5','orange'],['ssr1:IN-','bluepill:GND.2','black'],['sup1:-','bluepill:GND.3','black']]});
 runFor(0.01);PA5(1);runN(0.1,0.01);
 const hon=st('heat1').i;PA5(0);runN(0.1,0.01);
 ck('SSR-40DA on a DC load: it switches on, but once on it never turns off (a triac needs the current to pass zero), with a warning',hon>3&&st('ssr1').on&&st('heat1').i>3&&warned('ssr1','dc'),JSON.stringify([hon,st('ssr1'),st('heat1').i]));
 example('lpc_energy_meter');runN(2.4,0.05);
 ck('LPC1768 energy example (UART1): alarm set, energy reset, readings 230.0 V 4.348 A 1000.0 W',/Power alarm set to 1500 W/.test(con())&&/230\.0 V  4\.348 A  1000\.0 W/.test(con()),con().slice(-300));

 // ================= the parts move while the program runs =================
 {example('tank_fill');runN(2.6,0.02);ev('draw()');const d0=ev('DEVDRAW.floatsw(part("fl1"))+DEVDRAW.pump12(part("pump1"))+DEVDRAW.valve12(part("v1"))');runFor(0.13);ev('draw()');
  const d1=ev('DEVDRAW.floatsw(part("fl1"))+DEVDRAW.pump12(part("pump1"))+DEVDRAW.valve12(part("v1"))');
  ck('tank running: the water in the tank, the pump and the water in the tubes and the valve move (the drawing changes from one frame to the next)',d0!==d1&&/stroke-dashoffset/.test(d1),d1.length);
  const pills=[...d1.matchAll(/<text[^>]*>([^<]*·[^<]*)<\/text>/g)].map(m=>m[1]);
  ck('  the drawings say what happens: the level and the contact, the pump\'s flow and pressure, the valve open',pills.some(x=>/cm · contact (open|closed)/.test(x))&&pills.some(x=>/L\/min · 0\.\d\d bar · 0\.\d\d A/.test(x))&&pills.some(x=>/open · 1\.\d\d L\/min · coil on/.test(x)),JSON.stringify(pills));
  ev('stopSim()');const s0=ev('DEVDRAW.floatsw(part("fl1"))+DEVDRAW.pump12(part("pump1"))');const s1=ev('DEVDRAW.floatsw(part("fl1"))+DEVDRAW.pump12(part("pump1"))');ck('  stopped: nothing moves',s0===s1);}
 {example('axis_home');runN(1,0.02);const a=ev('DEVDRAW.enc600(part("enc1"))+DEVDRAW.limitsw(part("ls1"))');runFor(0.1);const b=ev('DEVDRAW.enc600(part("enc1"))+DEVDRAW.limitsw(part("ls1"))');
  ck('axis running: the encoder\'s pointer disc turns and the carriage moves towards the limit switch',a!==b&&/r\/min · -?\d+ pulses · A[01] B[01]/.test(b)&&/free: C-NC · \d+\.\d mm/.test(b),b.slice(-300));}
 {example('energy_meter');runN(1.2,0.05);const a=ev('DEVDRAW.pzem004t(part("pz1"))');runFor(0.1);const b=ev('DEVDRAW.pzem004t(part("pz1"))');
  ck('energy monitor running: the current moves along the mains wire through the CT, the readings on the meter',a!==b&&/230\.0 V · 4\.348 A · 1000\.0 W/.test(b),b.slice(-200));}
 ck('no page errors',T.errs.length===0,T.errs.join(' | '));
 console.log(fails?fails+' FAILED':'ALL PASS');process.exit(fails?1:0)})();
