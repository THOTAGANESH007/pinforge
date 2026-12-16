// Motors group (13 Dec 2026): DC supply, relay module, L298N + DC motor, 28BYJ-48 + ULN2003, vibration motor, run by real LPC1768 firmware
// (tests/fw/lpc/t_motors.c) in the page. Values checked against the data sheets (see src/parts/motors.js); wrong wiring must not work.
const {load}=require('./harness');const fs=require('fs'),path=require('path'),cp=require('child_process');
let fails=0,P=0;const ck=(n,c,x)=>{console.log((c?'PASS ':'FAIL ')+n+(c?'':'   got '+x));if(c)P++;else fails++};
const out=n=>path.join(__dirname,'fw/out/'+n);
const sym=(n,name)=>parseInt(cp.execSync('arm-none-eabi-nm '+out(n)+'.elf').toString().match(new RegExp('^([0-9a-f]+) \\w '+name+'$','m'))[1],16);
const PH=sym('t_motors','phase'),GO=sym('t_motors','go');
(async()=>{
 const T=await load();T.ev('setBoard("lpc1768")');
 const ev=s=>T.ev(s),J=s=>JSON.parse(T.ev('JSON.stringify('+s+')'));
 const loadBin=()=>{const b=fs.readFileSync(out('t_motors')+'.bin');ev(`(()=>{const im=parseFw(b64("${b.toString('base64')}"));setFw({name:"t_motors.bin",bytes:im,src:null,dirty:false,used:${b.length}})})()`)};
 const until=n=>ev(`(()=>{let k=0;while((M.rd(${PH},4)>>>0)!==${n}&&k<4e7&&!M.halted){M.step();k++}devStep(simNow());return (M.rd(${PH},4)>>>0)===${n}})()`);
 const cont=n=>ev(`M.wr(${GO},4,${n})`);
 const runFor=s=>ev(`(()=>{const end=simNow()+${s};while(simNow()<end&&!M.halted)M.step();devStep(simNow());termPoll(simNow());if(sbuf){$('con').textContent+=sbuf;sbuf=''}return simNow()})()`);   // as fwTick does: parts, then the Serial Monitor
 const st=id=>J(`devOf(part("${id}"))`),con=()=>ev('$("con").textContent');
 const P0=n=>'lpc1768:P0.'+n;
 const circuit=(extra,wires)=>({parts:[{id:'sup1',type:'dcsup',x:40,y:420,attrs:{volts:'7.9'}},{id:'psu1',type:'psu5',x:120,y:420},
   {id:'rly1',type:'relay',x:420,y:60,attrs:{trigger:'low',coil:'5V'}},{id:'drv1',type:'l298n',x:420,y:200,attrs:{enA:'jumper',enB:'jumper',reg:'on'}},
   {id:'mot1',type:'dcmotor',x:700,y:260},{id:'mot2',type:'dcmotor',x:700,y:100},{id:'stp1',type:'stepper',x:420,y:420},{id:'vib1',type:'vibmotor',x:700,y:420},...extra],
  wires:wires||[['sup1:-','lpc1768:GND.1'],['psu1:GND','lpc1768:GND.2'],
   ['rly1:VCC','psu1:5V'],['rly1:GND','lpc1768:GND.3'],['rly1:IN',P0(4)],['rly1:COM','sup1:+'],['rly1:NO','mot2:M1'],['mot2:M2','sup1:-'],
   ['drv1:12V','sup1:+'],['drv1:GND','sup1:-'],['drv1:ENA','lpc1768:P2.0'],['drv1:IN1',P0(0)],['drv1:IN2',P0(1)],['drv1:OUT1','mot1:M1'],['drv1:OUT2','mot1:M2'],
   ['stp1:IN1',P0(6)],['stp1:IN2',P0(7)],['stp1:IN3',P0(8)],['stp1:IN4',P0(9)],['stp1:VCC','psu1:5V'],['stp1:GND','psu1:GND'],
   ['vib1:IN',P0(5)],['vib1:VCC','lpc1768:3V3.1'],['vib1:GND','lpc1768:GND.1']].map(w=>[...w,'green'])});
 const start=c=>{ev('if(run)stopSim()');ev(`applyCircuit(${JSON.stringify(c)})`);loadBin();ev('doRun();clearInterval(fwTimer);tickC0=M.cy;tickClk=M.sysclk()')};   // the page's clock for simNow (fwTick sets it when it runs)

 // ---- menu
 const mb=ev("(()=>{const r=run;run=false;apOpen();Object.assign(AP,{cat:\"all\",q:\"\",iface:\"any\",soon:false});apDraw();const s=[...document.querySelectorAll(\"#apList .ap-cd\")].map(c=>c.textContent).join(\" | \");apClose();AP.soon=true;run=r;return s})()");
 ck('the parts library lists the motors group (relay, L298N, DC motor, 28BYJ-48 stepper, vibration motor) and the DC supply',['Relay module','L298N','DC motor','28BYJ-48','Vibration motor','DC supply / battery'].every(k=>mb.includes(k)),mb.slice(-400));

 start(circuit([]));
 ck('firmware reaches phase 1; relay off (IN high, low trigger): COM is on NC',until(1)&&!st('rly1').on&&!st('rly1').coil);
 ck('the 3.3 V-high on a 5 V low-trigger module is reported (it may not release on a real board)',/rly1 \(Relay module\): IN is driven high by a 3\.3 V pin/.test(con()),con().slice(-300));
 cont(1);until(2);
 {const ms=ev(`(()=>{const t0=simNow();let k=0;while(!devOf(part("rly1")).on&&k<1e6){M.step();k++}return (simNow()-t0)*1e3})()`);
  ck('relay: IN low -> contacts switch 8 ms later (data sheet: operate time at most 10 ms)',ms>7.5&&ms<8.6,ms.toFixed(3)+' ms');}
 runFor(1.0);
 ck('  a motor wired through COM-NO to the 7.9 V supply runs: (7.9 - 1) / (6 - 1) x 200 = 276 rpm',Math.abs(st('mot2').rpm-276)<8,st('mot2').rpm);
 cont(2);until(3);
 {const ms=ev(`(()=>{const t0=simNow();let k=0;while(devOf(part("rly1")).on&&k<1e6){M.step();k++}return (simNow()-t0)*1e3})()`);
  ck('  IN high -> released 4 ms later (data sheet: at most 5 ms)',ms>3.5&&ms<4.6,ms.toFixed(3)+' ms');}
 runFor(1.0);ck('  the motor runs down once the contact opens',Math.abs(st('mot2').rpm)<20,st('mot2').rpm);
 cont(3);until(4);runFor(1.0);
 ck('L298N forward (IN1 high, IN2 low, ENA jumper): 7.9 V - 1.9 V bridge drop = 6.0 V on a 6 V / 200 rpm motor: 200 rpm clockwise',Math.abs(st('mot1').rpm-200)<6,st('mot1').rpm);
 cont(4);until(5);runFor(1.0);ck('  reverse (IN1 low, IN2 high): -200 rpm',Math.abs(st('mot1').rpm+200)<6,st('mot1').rpm);
 cont(5);until(6);runFor(0.2);const brake=st('mot1').rpm;
 ck('  IN1 = IN2 (fast motor stop): under 25 rpm after 0.2 s',Math.abs(brake)<25,brake);
 ev('part("drv1").attrs.enA="pin";ver++');cont(6);until(7);runFor(1.0);ck('  ENA jumper off, ENA pin high: 200 rpm',Math.abs(st('mot1').rpm-200)<6,st('mot1').rpm);
 cont(7);until(8);runFor(0.2);const coast=st('mot1').rpm;
 ck('  ENA low (free-running stop): still above 60 rpm after 0.2 s, slower than the brake',coast>60&&coast>Math.abs(brake)*3,coast+' vs brake '+brake);
 cont(8);until(9);runFor(1.5);
 ck('  PWM 50 % at 1 kHz on ENA: about 3 V average: (3 - 1) / 5 x 200 = 80 rpm',Math.abs(st('mot1').rpm-80)<10,st('mot1').rpm);
 cont(9);until(10);runFor(1.0);ck('  PWM 100 %: 200 rpm',Math.abs(st('mot1').rpm-200)<8,st('mot1').rpm);
 cont(10);ck('stepper: 512 half steps 2 ms apart reach phase 11',until(11));
 ck('  shaft at 512 half steps = 45° (4096 per turn), none missed',st('stp1').pos==512&&st('stp1').missed==0,JSON.stringify(st('stp1')));
 cont(11);until(12);ck('  512 back: 0',st('stp1').pos==0&&st('stp1').missed==0,st('stp1').pos);
 cont(12);until(13);
 ck('  0.5 ms steps from standstill (2000 a second): it misses and stalls, and a note says why',st('stp1').missed>150&&Math.abs(st('stp1').pos)<20&&+((con().match(/stp1 \(28BYJ-48 stepper \+ ULN2003\): the coil pattern changes about (\d+) times a second/)||[0,0])[1])>1500,JSON.stringify(st('stp1'))+con().slice(-200));
 const p0=st('stp1').pos;cont(13);until(14);
 ck('  coils in the wrong order (A, C, B, D): it only shakes, and a note says so',Math.abs(st('stp1').pos-p0)<=4&&/jumped to the opposite coil/.test(con()),st('stp1').pos+' from '+p0);
 cont(14);until(15);runFor(0.3);ck('vibration module: IN high -> 100 %',st('vib1').m>0.95,st('vib1').m);
 cont(15);until(16);runFor(0.3);ck('  IN low -> stops',st('vib1').m<0.05,st('vib1').m);
 {const W=con().split('\n').filter(l=>/⚠/.test(l)),ok=[/rly1 .*3\.3 V pin/,/drv1 .*ENA is wired to the board but its jumper is still on/,/stp1 .*times a second/,/stp1 .*opposite coil/];
  ck('the normal run warns only about what it does on purpose (3.3 V on the relay IN, ENA wired with its jumper on, the two stepper mistakes)',W.length==4&&W.every(l=>ok.some(r=>r.test(l))),W.join(' | '));}

 // ---- wrong wiring
 start(circuit([{id:'mot3',type:'dcmotor',x:900,y:100}],[['psu1:GND','lpc1768:GND.2'],['mot3:M1',P0(0)],['mot3:M2','lpc1768:GND.1'],
  ['rly1:VCC','lpc1768:3V3.1'],['rly1:GND','lpc1768:GND.3'],['rly1:IN',P0(4)],
  ['drv1:12V','sup1:+'],['drv1:GND','sup1:-'],['drv1:IN1',P0(1)],['drv1:OUT1','mot1:M1'],['drv1:OUT2','mot1:M2']].map(w=>[...w,'green'])));
 until(1);cont(1);until(2);runFor(0.05);
 ck('relay on 3.3 V: reported (must-operate 3.75 V), the contacts do not switch',!st('rly1').on&&/rly1 \(Relay module\): VCC is 3\.3 V but the SRD-05VDC-SL-C needs at least 3\.75 V/.test(con()),con().slice(-300));
 cont(2);until(3);cont(3);until(4);runFor(0.5);
 ck('a motor straight on a GPIO pin does not turn, and a note says to use a driver',Math.abs(st('mot3').rpm)<1&&/mot3 \(DC motor\): connected straight to a GPIO pin \(P0\.0\)/.test(con()),st('mot3').rpm+con().slice(-200));
 cont(4);until(5);runFor(0.5);
 ck('L298N whose GND is not joined to the board GND: the motor does not respond, and a note says why',Math.abs(st('mot1').rpm)<1&&/drv1 \(L298N motor driver\): the module GND is not joined to the board GND/.test(con()),st('mot1').rpm+con().slice(-200));
 // ---- the six examples run clean on both boards
 for(const [brd,id,re,chk] of [['lpc1768','lpc_relay',/relay ON .*\n.*relay OFF/,'rly1'],['lpc1768','lpc_motor',/forward 80 %/,'mot1'],['lpc1768','lpc_stepper',/90 degrees clockwise/,'stp1'],
   ['bluepill','relay_module',/relay ON .*\n.*relay OFF/,'rly1'],['bluepill','motor_l298n',/forward 80 %/,'mot1'],['bluepill','stepper_28byj48',/90 degrees clockwise/,'stp1']]){
  ev('if(run)stopSim()');ev(`setBoard("${brd}");loadExample(EXS.findIndex(e=>e.id=="${id}"));doRun();clearInterval(fwTimer);tickC0=M.cy;tickClk=M.sysclk()`);
  runFor(2.2);const c=con(),d=st(chk),moved=chk=='rly1'?true:chk=='mot1'?d.rpm>100:d.pos>900;
  ck('example '+id+' ('+brd+'): runs, prints, no warnings'+(chk=='mot1'?', motor above 100 rpm':chk=='stp1'?', shaft past 900 steps':''),re.test(c)&&!/⚠/.test(c)&&moved,c.slice(0,200)+' '+JSON.stringify(d).slice(0,160));}
 ev('if(run)stopSim()');
 console.log(fails?'FAIL motors: '+fails:'PASS all '+P+' motor checks');process.exit(fails?1:0);
})().catch(e=>{console.log('FAIL e2e_motors crashed: '+e.stack);process.exit(1)});
