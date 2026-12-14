// Over-voltage and over-current (13 Dec 2026, src/parts/damage.js). Above a part's operating maximum it still works and a note says so; above its
// absolute maximum it is damaged (chips at once; LEDs, coils and motors once they have heated up), stays dead for the run and shows a red tag. The
// board's own pins: a supply or driver output above a pin's absolute maximum stops the run (board damaged); a current-limited source only warns.
// Limits from the data sheets (see damage.js and the board files). Long heat-ups are stepped the way fwTick does (devStep every 10 ms) with the pins held.
const {boot}=require('./e2e_i2c');
let fails=0,P=0;const ck=(n,c,x)=>{console.log((c?'PASS ':'FAIL ')+n+(c?'':'   got '+x));if(c)P++;else fails++};
const W=(a,b)=>[a,b,'green'];
const run=async(id,circ,secs)=>{const T=await boot(id,secs,{mutate:ev=>ev(`applyCircuit(${JSON.stringify(circ)})`)});T.ev('if(run&&M&&M.halted)fwTick()');return T};   // the page's next tick stops a halted run
const more=(T,s)=>T.ev(`(()=>{const e=simT+${s};let k=0;while(run&&simT<e&&k<20000){fwTick();k++}return simT})()`);   // as the page runs it
const hold=(T,s)=>T.ev(`(()=>{const t0=Math.max(globalThis.__ht||0,simNow()),n=${Math.round(s*100)};for(let k=1;k<=n;k++)devStep(t0+k*0.01);globalThis.__ht=t0+n*0.01;return 1})()`);   // pins held, time goes on
const con=T=>T.ev('$("con").textContent'),dv=(T,id,k)=>T.ev(`devOf(part("${id}")).${k}`),canvas=T=>{T.ev('draw()');return T.ev('$("cvd").innerHTML')};
const BP=n=>'bluepill:'+n,LP=n=>'lpc1768:'+n;
(async()=>{
 // ---- modules: operating range, then absolute maximum
 {const c=v=>({parts:[{id:'rtc1',type:'ds1307',x:400,y:100},{id:'sup1',type:'dcsup',x:420,y:420,attrs:{volts:String(v)}}],wires:[W('rtc1:VCC','sup1:+'),W('rtc1:GND',BP('GND.1')),W('sup1:-',BP('GND.2'))]});
  let T=await run('blink',c(6),0.2);
  ck('DS1307 (4.5-5.5 V, absolute 7 V) on 6 V: still powered, a note says it is outside its operating range',T.ev('devPower(part("rtc1")).on')&&!dv(T,'rtc1','burnt')&&/rtc1 \(DS1307\): 6 V on VCC is above its 4\.5-5\.5 V operating range \(absolute maximum 7 V\)/.test(con(T)),con(T).slice(-300));
  T=await run('blink',c(9),0.2);
  ck('  on 9 V: destroyed for the run (no longer powered), the console says why (and not that it still works)',dv(T,'rtc1','burnt')&&!T.ev('devPower(part("rtc1")).on')&&/✖ rtc1 \(DS1307\): 9 V on VCC, above its 7 V absolute maximum/.test(con(T))&&!/It works here/.test(con(T)),con(T).slice(-300));
  ck('  the canvas shows a red "damaged" tag on it, with the reason on hover',/✖ damaged/.test(canvas(T))&&/<title>9 V on VCC/.test(canvas(T)),canvas(T).slice(-400));
  ck('  the board keeps running (only the part is damaged)',T.ev('run&&!BDMG'),T.ev('BDMG&&BDMG.msg'));}
 {const T=await run('blink',{parts:[{id:'bme1',type:'bme280',x:400,y:100,attrs:{regulator:'no'}}],wires:[W('bme1:VCC',BP('5V')),W('bme1:GND',BP('GND.1'))]},0.1);
  ck('bare BME280 (1.71-3.6 V, absolute 4.25 V) on 5 V: destroyed',dv(T,'bme1','burnt')&&/above its 4\.25 V absolute maximum/.test(con(T)),con(T).slice(-200));}
 {const T=await run('blink',{parts:[{id:'bme1',type:'bme280',x:400,y:100,attrs:{regulator:'yes'}}],wires:[W('bme1:VCC',BP('5V')),W('bme1:GND',BP('GND.1'))]},0.1);
  ck('  the module with its 3.3 V regulator on 5 V: fine, no note',!dv(T,'bme1','burnt')&&T.ev('devPower(part("bme1")).on')&&!/bme1/.test(con(T)),con(T).slice(-200));}

 // ---- LEDs
 {const T=await run('blink',{parts:[{id:'led1',type:'led',x:400,y:200,attrs:{color:'red'}}],wires:[W('led1:A',BP('5V')),W('led1:C',BP('GND.1'))]},0.3);
  ck('red LED straight on 5 V (no resistor): (5 - 2) / 15 ohm = 200 mA is reported',/led1 \(LED\): about 200 mA flows \(5 V with no resistor\)/.test(con(T))&&/at least 150 ohm/.test(con(T)),con(T).slice(-300));
  ck('  still lit after 0.3 s (it takes time to heat up)',!dv(T,'led1','burnt')&&T.ev('ledB(netf(),part("led1"))')>0);
  more(T,0.3);
  ck('  burnt out by 0.6 s (heat (200/30)^2 - 2 = 42 a second, out at 20: 0.47 s), dark, tagged',dv(T,'led1','burnt')&&T.ev('ledB(netf(),part("led1"))')===0&&/✖ led1 \(LED\): about 200 mA for too long: it burnt out/.test(con(T))&&/✖ damaged/.test(canvas(T)),con(T).slice(-300));}
 {const T=await run('blink',{parts:[{id:'led1',type:'led',x:400,y:200,attrs:{color:'red'}},{id:'r1',type:'res',x:300,y:300,attrs:{value:'220'}}],wires:[W('led1:A','r1:2'),W('r1:1',BP('3V3.1')),W('led1:C',BP('GND.1'))]},1);
  ck('red LED + 220 ohm on 3.3 V (6 mA): lit, no note, not damaged after 1 s',!dv(T,'led1','burnt')&&T.ev('ledB(netf(),part("led1"))')>0&&!/led1/.test(con(T)),con(T).slice(-200));}
 {const T=await run('blink',{parts:[{id:'led1',type:'led',x:400,y:200,attrs:{color:'red'}},{id:'r1',type:'res',x:300,y:300,attrs:{value:'22'}}],wires:[W('led1:C','r1:1'),W('r1:2',BP('GND.1')),W('led1:A',BP('3V3.1'))]},0.1);
  ck('red LED on 3.3 V with only 22 ohm (on its cathode side): (3.3 - 2) / 37 = 35 mA, reported, but it is not damaged (below 42 mA)',/about 35 mA flows \(3\.3 V through only 22 ohm\)/.test(con(T)),con(T).slice(-200));
  hold(T,30);ck('  after 30 s: still working',!dv(T,'led1','burnt'));}
 {const T=await run('blink',{parts:[{id:'led1',type:'led',x:400,y:200,attrs:{color:'red'}}],wires:[W('led1:A',BP('3V3.1')),W('led1:C',BP('GND.1'))]},0.1);
  hold(T,2.5);const a=dv(T,'led1','burnt');hold(T,1);
  ck('red LED straight on 3.3 V: 87 mA; still alive at 2.5 s, burnt out by 3.5 s (heat 6.4 a second: 3.1 s)',!a&&dv(T,'led1','burnt'),a);}
 {const T=await run('blink',{parts:[{id:'led1',type:'led',x:400,y:200,attrs:{color:'blue'}}],wires:[W('led1:A',BP('3V3.1')),W('led1:C',BP('GND.1'))]},0.1);
  hold(T,10);ck('blue LED (3.0 V) straight on 3.3 V: 20 mA, fine (as on a real board)',!dv(T,'led1','burnt')&&!/led1/.test(con(T)),con(T).slice(-200));}
 {const T=await boot('blink',2);
  ck('the blink example: an LED straight on a GPIO pin (about 20 mA through the pin\'s own resistance) lights and is not damaged, no note',!dv(T,'led1','burnt')&&!/led1/.test(con(T)),con(T).slice(-200));}
 {const T=await run('blink',{parts:[{id:'rgb1',type:'rgb',x:400,y:200,attrs:{common:'cathode'}},{id:'r1',type:'res',x:300,y:300,attrs:{value:'220'}}],wires:[W('rgb1:R',BP('5V')),W('rgb1:G','r1:2'),W('r1:1',BP('3V3.1')),W('rgb1:COM',BP('GND.1'))]},1);
  const d=JSON.parse(T.ev('JSON.stringify(devOf(part("rgb1")).dead||{})'));
  ck('RGB LED: red straight on 5 V burns out, green through 220 ohm keeps working',d.R===1&&!d.G&&T.ev('avg(devOf(part("rgb1")),"R",simNow())')<0.01&&T.ev('avg(devOf(part("rgb1")),"G",simNow())')>0.9&&/rgb1 \(RGB LED\): red \(pin R\): about 200 mA for too long/.test(con(T)),JSON.stringify(d)+con(T).slice(-200));}

 // ---- the board's own pins (Blue Pill: STM32F103)
 {const T=await run('blink',{parts:[],wires:[W(BP('5V'),BP('PA0'))]},0.2);
  ck('Blue Pill: 5 V wired to PA0 (not 5 V tolerant, absolute 4.0 V): the run stops, board damaged, the console says why (after "Running")',!T.ev('run')&&T.ev('!!BDMG')&&/Running blink\.bin\n✖ board damaged: 5 V from a supply or driver output reached PA0, above its 4 V absolute maximum \(PA0 is not 5 V tolerant\)/.test(con(T)),con(T).slice(-300));
  ck('  a red "board damaged" tag on the canvas',/✖ board damaged/.test(canvas(T)));
  T.ev('wires=[];draw()');T.ev('doRun();clearInterval(fwTimer)');more(T,0.2);
  ck('  wire removed, Run again: runs normally (the damage was for that run)',T.ev('run&&!BDMG&&simT>0.15')&&!/board damaged/.test(canvas(T)),T.ev('BDMG&&BDMG.msg'));}
 {const T=await run('blink',{parts:[],wires:[W(BP('5V'),BP('PB12'))]},0.3);
  ck('  5 V wired to PB12 (5 V tolerant): fine, no note',T.ev('run&&!BDMG')&&!/PB12/.test(con(T)),con(T).slice(-200));}
 {const T=await run('blink',{parts:[{id:'sup1',type:'dcsup',x:420,y:420,attrs:{volts:'9'}}],wires:[W('sup1:+',BP('5V')),W('sup1:-',BP('GND.1'))]},0.2);
  ck('  a 9 V supply on the 5V pin: board damaged (its 3.3 V regulator takes 6.5 V at most)',T.ev('!!BDMG')&&/9 V reached the 5V pin, above the 6\.5 V absolute maximum of the board's 3\.3 V regulator/.test(con(T)),con(T).slice(-300));}
 {const T=await run('blink',{parts:[{id:'sup1',type:'dcsup',x:420,y:420,attrs:{volts:'6.2'}}],wires:[W('sup1:+',BP('5V')),W('sup1:-',BP('GND.1'))]},0.2);
  ck('  6.2 V on the 5V pin: keeps running, a note (6 V operating limit)',T.ev('run&&!BDMG')&&/6\.2 V on the board's 5V pin is above the 6 V operating limit/.test(con(T)),con(T).slice(-300));}
 {const T=await run('blink',{parts:[{id:'psu1',type:'psu5',x:420,y:420}],wires:[W('psu1:5V',BP('3V3.1')),W('psu1:GND',BP('GND.1'))]},0.2);
  ck('  a 5 V supply on the 3V3 pin: board damaged (STM32F103 supply: absolute 4.0 V)',T.ev('!!BDMG')&&/5 V reached the 3V3 pin, above the 4 V absolute maximum of the STM32F103 supply/.test(con(T)),con(T).slice(-300));}
 {const T=await run('blink',{parts:[{id:'r1',type:'res',x:300,y:300,attrs:{value:'10000'}}],wires:[W('r1:1',BP('5V')),W('r1:2',BP('PA1'))]},0.2);
  ck('  a 10k pull-up from 5 V on PA1 (not 5 V tolerant): 0.14 mA into the pin, within the 5 mA allowed: no damage, no note',T.ev('run&&!BDMG')&&!/PA1/.test(con(T)),con(T).slice(-200));}
 {const T=await run('blink',{parts:[{id:'r1',type:'res',x:300,y:300,attrs:{value:'100'}}],wires:[W('r1:1',BP('5V')),W('r1:2',BP('PA1'))]},0.2);
  ck('  through only 100 ohm: 14 mA into the pin is reported (above 5 mA), the run goes on',T.ev('run&&!BDMG')&&/5 V reaches PA1 through 100 ohm: 14 mA flows into the pin/.test(con(T)),con(T).slice(-200));}
 {const T=await boot('adc',0.3,{mutate:ev=>ev('wires=wires.filter(w=>!w.includes("pot1:VCC"));wires.push(["pot1:VCC","bluepill:5V","red"]);part("pot1").val=4095;draw()')});
  ck('Blue Pill adc example with the pot on 5 V: the wiper reaches 5 V, PA1 reads full scale, a note says PA1 is not 5 V tolerant (the run goes on)',T.ev('run&&!BDMG')&&T.ev('anOf("pot1:SIG")')===4095&&/pot1 \(potentiometer\) puts up to 5 V on PA1, above its 3\.6 V limit \(PA1 is not 5 V tolerant\): the reading stops at full scale/.test(con(T)),con(T).slice(-300));
  T.ev('part("pot1").val=2048;draw()');
  ck('  knob at half: 2.5 V, so the ADC reads 3103 of 4095 (not 2048 as on 3.3 V)',T.ev('anOf("pot1:SIG")')===3103,T.ev('anOf("pot1:SIG")'));}

 for(const vh of [3.3,null]){const T=await boot('pir_motion',0.3,{mutate:ev=>ev('part("pir1").attrs.warmup="0";I2CD.pir.vhigh='+vh)});
  T.ev('I2CD.pir.act(part("pir1"),devOf(part("pir1")),"motion")');more(T,0.2);
  if(vh)ck('PIR (HC-SR501) on 5 V with OUT on PB0 (not 5 V tolerant): OUT goes high on motion without a note, its high level is 3.3 V (own regulator)',T.ev('run&&!BDMG')&&/motion detected/.test(con(T))&&!/on PB0, above/.test(con(T)),con(T).slice(-300));
  else ck('  (the same check sees a 5 V output: with vhigh removed the note appears)',/pir1 \(PIR motion sensor \(HC-SR501\)\) OUT puts up to 5 V on PB0/.test(con(T)),con(T).slice(-300));}
 {const T=await boot('hcsr04_distance',0.3,{mutate:ev=>ev('wires=wires.map(w=>w.map(x=>x=="bluepill:PB11"?"bluepill:PB1":x));draw()')});
  ck('  but an HC-SR04 ECHO (5 V logic) moved to PB1 is reported',T.ev('run&&!BDMG')&&/hc1 \(HC-SR04 ultrasonic\) ECHO puts up to 5 V on PB1, above its 3\.6 V limit/.test(con(T)),con(T).slice(-300));}

 // ---- LPC1768 pins
 {const c=v=>({parts:[{id:'sup1',type:'dcsup',x:420,y:420,attrs:{volts:String(v)}}],wires:[W('sup1:+',LP('P0.4')),W('sup1:-',LP('GND.1'))]});
  let T=await run('lpc_start',c(5),0.2);
  ck('LPC1768: 5 V on P0.4 (5 V tolerant, 5.5 V at most): fine, no note',T.ev('run&&!BDMG')&&!/P0\.4/.test(con(T)),con(T).slice(-200));
  T=await run('lpc_start',c(6),0.2);
  ck('  6 V on P0.4: board damaged (absolute 5.5 V)',T.ev('!!BDMG')&&/6 V from a supply or driver output reached P0\.4, above its 5\.5 V absolute maximum/.test(con(T)),con(T).slice(-300));
  T=await run('lpc_start',{parts:[{id:'sup1',type:'dcsup',x:420,y:420,attrs:{volts:'4.5'}}],wires:[W('sup1:+',LP('3V3.1')),W('sup1:-',LP('GND.1'))]},0.2);
  ck('  4.5 V on 3V3: a note (3.6 V operating), still running (absolute 4.6 V)',T.ev('run&&!BDMG')&&/4\.5 V on the board's 3V3 pin is above the 3\.6 V operating limit of the LPC1768 supply/.test(con(T)),con(T).slice(-300));}
 {const T=await boot('lpc_adc',0.5,{mutate:ev=>ev('parts.push({id:"psu1",type:"psu5",x:520,y:520,rot:0,attrs:{},val:2048,kdown:[]});wires=wires.filter(w=>!w.includes("pot1:VCC"));wires.push(["pot1:VCC","psu1:5V","red"],["psu1:GND","lpc1768:GND.1","black"]);part("pot1").val=4095;draw()')});
  ck('LPC1768 lpc_adc with the pot on 5 V: P1.31 is set to AD0.5, an analog pin is not 5 V tolerant: a note, readings stop at full scale',T.ev('run&&!BDMG')&&/pot1 \(potentiometer\) puts up to 5 V on P1\.31, above its 3\.6 V limit \(P1\.31 is set to AD0\.5: an analog pin is not 5 V tolerant\): the reading stops at full scale/.test(con(T)),con(T).slice(-300));}

 // ---- L298N and the DC motor at 30 V (the question that started this)
 {const T=await boot('lpc_motor',0.1,{mutate:ev=>ev('part("sup1").attrs.volts="30";part("drv1").attrs.enA="jumper";draw()')});
  more(T,0.4);
  ck('L298N on 30 V with the 5V jumper on: a note that the 78M05 gets very hot (jumper only up to 12 V)',/drv1 \(L298N motor driver\): VS is 30 V with the 5V jumper on: the on-board 78M05 turns the extra 25 V into heat/.test(con(T)),con(T).slice(-400));
  ck('  the motor\'s start-up current (28 V on 4 ohm) is above the L298\'s 3 A peak: reported',/channel A draws about [3-9]\.\d A when the motor starts: above the L298's 3 A peak/.test(con(T)),con(T).slice(-400));
  more(T,1.8);const a=dv(T,'mot1','burnt'),r0=dv(T,'mot1','rpm');more(T,1.0);
  ck('  the 6 V motor runs at about 1000 rpm, alive at 2.3 s, burnt out by 3.3 s (heat (28.1/6)^2 - 2.25 = 19.7 a second, out at 52: 2.6 s)',!a&&r0>900&&dv(T,'mot1','burnt')&&/✖ mot1 \(DC motor\): it ran at 28\.1 V \(rated 6 V\) until it overheated and burnt out/.test(con(T)),a+' '+r0+con(T).slice(-300));
  more(T,1.0);ck('  a burnt-out motor runs down and stays still',Math.abs(dv(T,'mot1','rpm'))<20&&dv(T,'mot1','i')===0,dv(T,'mot1','rpm'));
  ck('  the L298N itself is fine at 30 V (it takes 46 V)',!dv(T,'drv1','burnt'));}
 {const T=await boot('lpc_motor',0.1,{mutate:ev=>ev('part("sup1").attrs.volts="7.4";part("drv1").attrs.enA="jumper";draw()')});
  more(T,1.5);ck('the example at 7.4 V: (7.4 - 1.9 - 1) / 5 x 200 = 180 rpm, no heat notes, nothing damaged (the motor draws its 0.16 A no-load current)',Math.abs(dv(T,'mot1','rpm')-180)<8&&Math.abs(dv(T,'mot1','i')-0.16)<0.03&&!/✖|very hot|peak/.test(con(T)),dv(T,'mot1','rpm')+' '+dv(T,'mot1','i')+con(T).slice(-200));}
 {// two big motors on one channel (30 A stall, 3.2 A no-load each): about 6.4 A once running, 33 W in the bridge
  const T=await boot('lpc_motor',0.1,{mutate:ev=>ev('part("sup1").attrs.volts="14";part("drv1").attrs.enA="jumper";part("drv1").attrs.reg="off";Object.assign(part("mot1").attrs,{rated:"12",stall:"30"});parts.push({id:"mot2",type:"dcmotor",x:600,y:730,rot:0,attrs:{rated:"12",rpm:"200",vstart:"1",stall:"30"},val:2048,kdown:[]},{id:"psu1",type:"psu5",x:700,y:600,rot:0,attrs:{},val:2048,kdown:[]});wires.push(["drv1:OUT1","mot2:M1","red"],["drv1:OUT2","mot2:M2","black"],["psu1:5V","drv1:5V","red"],["psu1:GND","drv1:GND","black"]);draw()')});
  more(T,0.6);const i=dv(T,'mot1','i')+dv(T,'mot2','i'),t0=dv(T,'drv1','tj'),h0=dv(T,'drv1','hot');
  const trip=JSON.parse(T.ev(`(()=>{let t=Math.max(globalThis.__ht||0,simNow());const t1=t;while(!devOf(part("drv1")).hot&&t<t1+20){t+=0.01;devStep(t)}globalThis.__ht=t;return JSON.stringify({dt:t-t1,on:l298(part("drv1")).on,i:devOf(part("mot1")).i})})()`));
  ck('L298N with about 6.4 A on one channel (it carries 2 A): heating, not yet off at 0.6 s; then its over-temperature protection switches the outputs off at about 150 °C, within seconds',i>6&&i<7&&t0>40&&t0<150&&!h0&&trip.dt>1&&trip.dt<8&&/drv1 \(L298N motor driver\): the L298 reached about 150 °C/.test(con(T)),i+' A, '+t0+' °C, '+JSON.stringify(trip)+con(T).slice(-200));
  hold(T,0.02);ck('  outputs off: the motors coast (no current)',T.ev('l298(part("drv1")).on')===false&&dv(T,'mot1','i')===0,T.ev('l298(part("drv1")).on')+' '+dv(T,'mot1','i'));
  hold(T,8);ck('  it cools, switches back on, and trips again while the current stays too high',dv(T,'drv1','trips')>=2,dv(T,'drv1','trips'));
  ck('  not damaged by it (the protection works)',!dv(T,'drv1','burnt'));}
 {const T=await run('lpc_start',{parts:[{id:'drv1',type:'l298n',x:300,y:420,attrs:{enA:'jumper',enB:'jumper',reg:'off'}},{id:'sup1',type:'dcsup',x:600,y:600,attrs:{volts:'8'}},{id:'sup2',type:'dcsup',x:600,y:400,attrs:{volts:'12'}}],
   wires:[W('sup1:+','drv1:5V'),W('sup1:-','drv1:GND'),W('sup2:+','drv1:12V'),W('sup2:-','drv1:GND'),W('drv1:GND',LP('GND.1'))]},0.1);
  ck('L298N with 8 V on its 5V pin (logic supply, absolute 7 V): destroyed',dv(T,'drv1','burnt')&&/8 V on the 5V pin \(the L298's logic supply VSS: 4\.5-7 V, 7 V absolute maximum\)/.test(con(T)),con(T).slice(-300));}
 // ---- coils: relay, stepper, buzzer; servo, LCD, vibration motor
 {const T=await run('lpc_start',{parts:[{id:'rly1',type:'relay',x:300,y:420,attrs:{trigger:'low',coil:'5V'}},{id:'sup1',type:'dcsup',x:600,y:600,attrs:{volts:'12'}}],
   wires:[W('sup1:+','rly1:VCC'),W('sup1:-','rly1:GND'),W('rly1:GND',LP('GND.1')),W('rly1:IN',LP('GND.2'))]},0.1);
  ck('5 V relay on 12 V, switched on: a note (6.5 V at most)',/rly1 \(Relay module\): 12 V on a 5V relay \(at most 6\.5 V/.test(con(T)),con(T).slice(-300));
  hold(T,10);const a=dv(T,'rly1','burnt');hold(T,4);
  ck('  still working at 10 s, coil burnt out by 14 s (heat (12/5)^2 - 1.69 = 4.1 a second, out at 52: 12.8 s); then it no longer switches',!a&&dv(T,'rly1','burnt')&&!dv(T,'rly1','coil'),a);}
 {const T=await run('lpc_start',{parts:[{id:'rly1',type:'relay',x:300,y:420,attrs:{trigger:'low',coil:'5V'}},{id:'sup1',type:'dcsup',x:600,y:600,attrs:{volts:'6'}}],
   wires:[W('sup1:+','rly1:VCC'),W('sup1:-','rly1:GND'),W('rly1:GND',LP('GND.1')),W('rly1:IN',LP('GND.2'))]},0.1);
  hold(T,60);ck('  on 6 V (within its 130 %): no note, fine after a minute',!dv(T,'rly1','burnt')&&!/rly1 \(Relay module\): 6 V/.test(con(T)));}
 {const T=await run('lpc_start',{parts:[{id:'stp1',type:'stepper',x:300,y:420},{id:'sup1',type:'dcsup',x:600,y:600,attrs:{volts:'12'}}],
   wires:[W('sup1:+','stp1:VCC'),W('sup1:-','stp1:GND'),W('stp1:GND',LP('GND.1')),W('stp1:IN1',LP('3V3.1'))]},0.1);
  hold(T,10);const a=dv(T,'stp1','burnt');hold(T,4);
  ck('28BYJ-48 (5 V) on 12 V with a coil on: burnt out between 10 and 14 s (12.8 s), with a note first',!a&&dv(T,'stp1','burnt')&&/stp1 \(28BYJ-48 stepper \+ ULN2003\): 12 V on a 5 V motor/.test(con(T)),a+con(T).slice(-200));}
 {const T=await run('lpc_start',{parts:[{id:'bz1',type:'buzz',x:300,y:420},{id:'sup1',type:'dcsup',x:600,y:600,attrs:{volts:'12'}}],
   wires:[W('sup1:+','bz1:1'),W('sup1:-','bz1:2'),W('sup1:-',LP('GND.1'))]},0.1);
  hold(T,8);const a=dv(T,'bz1','burnt');hold(T,4);
  ck('buzzer (4-7 V) across 12 V: a note, then its coil burns out (about 10 s)',!a&&dv(T,'bz1','burnt')&&/bz1 \(buzzer\): 12 V across a buzzer rated 4-7 V/.test(con(T)),a+con(T).slice(-200));}
 {const c=v=>({parts:[{id:'sv1',type:'servo',x:300,y:420,attrs:{}},{id:'sup1',type:'dcsup',x:600,y:600,attrs:{volts:String(v)}}],wires:[W('sup1:+','sv1:V+'),W('sup1:-','sv1:GND'),W('sv1:GND',LP('GND.1')),W('sv1:PWM',LP('P2.0'))]});
  let T=await run('lpc_start',c(6.5),0.1);
  ck('SG90 servo on 6.5 V: works, a note (4.8-6 V)',!dv(T,'sv1','burnt')&&dv(T,'sv1','pwr')&&/sv1 \(servo\): 6\.5 V on V\+ is above the SG90's 4\.8-6 V/.test(con(T)),con(T).slice(-200));
  T=await run('lpc_start',c(9),0.1);
  ck('  on 9 V: destroyed (above about 7.2 V), no longer powered, no "it runs" note',dv(T,'sv1','burnt')&&!dv(T,'sv1','pwr')&&/✖ sv1 \(servo\): 9 V on V\+, above about 7\.2 V/.test(con(T))&&!/it runs, but/.test(con(T)),con(T).slice(-200));}
 {const T=await run('lpc_start',{parts:[{id:'lcd1',type:'lcd',x:300,y:420},{id:'sup1',type:'dcsup',x:600,y:600,attrs:{volts:'9'}}],wires:[W('sup1:+','lcd1:VDD'),W('sup1:-','lcd1:VSS'),W('lcd1:VSS',LP('GND.1'))]},0.1);
  ck('LCD1602 with 9 V on VDD (HD44780: absolute 7 V): destroyed, display off',dv(T,'lcd1','burnt')&&!dv(T,'lcd1','pw')&&/above the HD44780's 7 V absolute maximum/.test(con(T)),con(T).slice(-200));}
 {const c=v=>({parts:[{id:'vib1',type:'vibmotor',x:300,y:420},{id:'sup1',type:'dcsup',x:600,y:600,attrs:{volts:String(v)}}],wires:[W('sup1:+','vib1:VCC'),W('sup1:-','vib1:GND'),W('vib1:GND',LP('GND.1')),W('vib1:IN',LP('3V3.1'))]});
  let T=await run('lpc_start',c(12),0.1);const a=dv(T,'vib1','burnt'),m=dv(T,'vib1','m');hold(T,1.5);
  ck('vibration motor module on 12 V: runs at first (a note: 3-5.5 V, about 6 V assumed), burnt out within 1.5 s',!a&&m>0.5&&dv(T,'vib1','burnt')&&/vib1 \(Vibration motor module\): 12 V on VCC is above its 3-5\.5 V operating range \(absolute maximum 6 V, assumed\)/.test(con(T)),a+' '+m+con(T).slice(-300));
  T=await run('lpc_start',c(5),0.1);hold(T,30);ck('  on 5 V: fine',!dv(T,'vib1','burnt')&&!/vib1/.test(con(T)));}

 console.log(`\n${P} passed, ${fails} failed`);process.exit(fails?1:0)})();
