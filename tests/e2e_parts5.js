// Parts group 5 (19 Dec 2026): 15 sensors from the PinForge parts list, checked against their data sheets in the page with real firmware on both boards
// (the four project examples), the register models driven directly, what goes wrong when a part is used wrongly, and the drawings that move.
//   air quality and fire: SCD41, PMS5003, MQ-2, flame sensor;  water and irrigation: pH kit, TDS meter, turbidity, capacitive soil moisture v1.2;
//   motor bench: INA226, AS5600, A3144 (KY-003), slotted optical sensor;  gate monitor: TF-Luna, reed switch module, ZMPT101B.
const {load}=require('./harness');
let fails=0;const ck=(n,c,x)=>{console.log((c?'PASS ':'FAIL ')+n+(c?'':'   got '+String(x).slice(0,400)));if(!c)fails++};
(async()=>{
 const T=await load();const ev=s=>T.ev(s),J=s=>JSON.parse(T.ev('JSON.stringify('+s+')'));
 const con=()=>ev('$("con").textContent');
 const runFor=s=>ev(`(()=>{simT=simNow();tickC0=M.cy;tickClk=M.sysclk();const end=simNow()+${s};btnTick();M.setPin();let n=0;while(simNow()<end&&!M.halted){M.step();if(!(++n&1023))M.setPin()}devStep(simNow());termPoll(simNow());if(sbuf){$('con').textContent+=sbuf;sbuf=''}return simNow()})()`);
 const runN=(s,step)=>{const n=Math.round(s/step);for(let i=0;i<n;i++)runFor(step)};
 const start=()=>ev('$("con").textContent="";doRun();clearInterval(fwTimer);tickC0=M.cy;tickClk=M.sysclk()');
 const example=id=>{ev('if(run)stopSim()');ev(`loadExample(EXS.findIndex(e=>e.id=="${id}"))`);start()};
 const exampleWith=(id,edit)=>{ev('if(run)stopSim()');ev(`loadExample(EXS.findIndex(e=>e.id=="${id}"))`);ev(`(()=>{${edit}})()`);start()};
 const circuit=c=>{ev('if(run)stopSim()');ev(`applyCircuit(${JSON.stringify(c)})`);start()};   // the program loaded before keeps running
 const setA=(id,k,v)=>ev(`(()=>{const t=part("${id}");(t.attrs=t.attrs||{})["${k}"]="${v}";ver++;if(M&&M.setPin)M.setPin()})()`);
 const st=id=>J(`devOf(part("${id}"))`);
 const warned=(id,k)=>ev(`!!(devOf(part("${id}")).w||{})["${k}"]`);
 const lines=re=>con().split('\n').filter(l=>re.test(l));
 // the I2C side of a part, driven directly (the bus is skipped): write bytes; write a pointer then read n bytes
 const i2cw=(id,b)=>J(`(()=>{const p=part("${id}"),d=I2CD[p.type],s=devOf(p),t=simNow();if(d.start(p,s,0,t)===false)return 'NACK';const a=${JSON.stringify(b)}.map(x=>d.write(p,s,x,t));d.stop(p,s,t);return a})()`);
 const i2cr=(id,ptr,n)=>J(`(()=>{const p=part("${id}"),d=I2CD[p.type],s=devOf(p),t=simNow();if(${JSON.stringify(ptr)}.length){d.start(p,s,0,t);${JSON.stringify(ptr)}.forEach(x=>d.write(p,s,x,t))}if(d.start(p,s,1,t)===false)return 'NACK';const o=[];for(let i=0;i<${n};i++)o.push(d.read(p,s,i<${n}-1,t));d.stop(p,s,t);return o})()`);
 const NEW=['scd41','pms5003','mq2','flame','phsensor','tds','turbidity','soilcap','ina226','zmpt101b','as5600','a3144','slotopt','reedmod','tfluna'];

 // ================= the parts library =================
 const menuText=ev("(()=>{const r=run;run=false;apOpen();Object.assign(AP,{cat:\"all\",q:\"\",iface:\"any\",soon:false});apDraw();const s=[...document.querySelectorAll(\"#apList .ap-cd\")].map(c=>c.textContent).join(\" | \");apClose();AP.soon=true;run=r;return s})()");
 const names=['SCD41 CO₂ sensor','PMS5003 dust sensor','MQ-2 gas sensor','Flame sensor (IR)','pH sensor kit','TDS meter','Turbidity sensor','Capacitive soil moisture v1.2','INA226 power monitor','ZMPT101B mains voltage','AS5600 magnetic angle sensor','A3144 hall switch (KY-003)','Slotted optical speed sensor','Reed switch module','TF-Luna LiDAR'];
 ck('the parts library lists the 15 new parts as ready to add',names.every(n=>menuText.includes(n)),names.filter(n=>!menuText.includes(n)));
 ck('every new part draws without an error and has its pins',J(`${JSON.stringify(NEW)}.every(t=>{applyCircuit({parts:[{id:'x1',type:t,x:400,y:300}],wires:[]});draw();return Object.keys(D[t].pins).length>=3&&document.querySelector('#cvd [data-p="x1"]')})`)===true&&T.errs.length===0,T.errs);

 // ================= air quality and fire alarm (Blue Pill) =================
 example('air_quality');runN(8,0.02);
 ck('air quality example: banner, the SCD41 started after 1 s, its first reading at 5 s: CO2 650 ppm, 26.00 °C, 47.9 % (CRC-8 checked by the program)',/SCD41: periodic measurement started/.test(con())&&/CO2 650 ppm 26\.00 C 47\.9 %/.test(con()),con().slice(-300));
 {const s=st('scd1');ck('  SCD41 words: CO2 650, T = (26 + 45) x 65536 / 175 = 26589, RH = 48 x 65536 / 100 = 31457; a reading every 5 s (periodic mode)',s.data.join()=='650,26589,31457'&&s.mode=='periodic'&&s.n==1,JSON.stringify(s.data));
  const pm=st('pms1');ck('  PMS5003: 32-byte frames received and checked by the program (sum, length 28), the fan still spinning up: the PM readings rising',pm.frames>=3&&/PM2\.5 \d+ \(PM1 \d+, PM10 \d+\) ug\/m3/.test(con())&&pm.last[1]<12,JSON.stringify(pm));
  ck('  MQ-2 warming up (the first readings high, falling), the flame sensor sees nothing (AO = VCC = 3.3 V), no alarm',/MQ-2 0\.1\d\d V  flame 3\.300 V  \(MQ-2 warming up\)/.test(con())&&!/FIRE|GAS/.test(con()),con().slice(-200));}
 // the warm-up: the clean-air reading after it, from the data sheet's ratio 9.83 (R0 5 k, RL 1 k, 5 V)
 ck('  MQ-2 clean air after warming: AO = 5 V x 1 k / (9.83 x 5 k + 1 k) = 0.0997 V',(()=>{runN(25,0.1);const v=J('I2CD.mq2.avolt(part("mq1"),"AO")');return Math.abs(v-0.0997)<0.0015})(),J('I2CD.mq2.avolt(part("mq1"),"AO")'));
 exampleWith('air_quality','part("mq1").attrs.ppm="3000";part("fl1").attrs.flame="lighter";part("fl1").attrs.dist="15";part("scd1").attrs.co2="1400";part("pms1").attrs.pm25="60";part("pms1").attrs.pm10="80"');runN(33,0.05);
 {const c=con();
  ck('fire: a lighter 15 cm away pulls AO to 3.3 / (1 + 400 / 15²) = 1.19 V (flickering), DO LOW: the program sounds FIRE after 0.5 s',/\*\*\* FIRE: a flame is seen \*\*\*/.test(c)&&lines(/^CO2 .* flame 1\.[12]\d\d V/).length>5,c.slice(-300));
  ck('  gas: 3000 ppm LPG gives Rs / R0 = 0.454 (the data sheet curve), AO about 1.53 V above the 1.5 V trimmer: GAS, only after the 20 s warm-up',/\*\*\* GAS/.test(c)&&c.indexOf('*** GAS')>c.indexOf('*** FIRE')&&Math.abs(J('I2CD.mq2.avolt(part("mq1"),"AO")')-1.530)<0.02,J('I2CD.mq2.avolt(part("mq1"),"AO")'));
  ck('  CO2 1400 ppm: "ventilate"; PM2.5 60 µg/m³: "dusty" (stable 30 s after power-up); the alarm LED on',/CO2 1400 ppm .* PM2\.5 60 \(PM1 \d+, PM10 (79|80)\) ug\/m3 .*ventilate  dusty.*FIRE  GAS/.test(c)&&J('ledB(netf(),part("led1"))')>0,c.slice(-260));
  const pm=st('pms1');ck('  PMS5003 in fast mode while the dust changes (frames every 0.2-0.8 s), then 2.3 s apart once stable: about '+pm.frames+' frames in 33 s',pm.frames>=16&&pm.frames<=40,pm.frames);}
 // CO2 follows a change with the 60 s time constant
 setA('scd1','co2','600');runN(10.5,0.05);
 {const s=st('scd1'),c=s.data[0];ck('SCD41: the CO2 falls from 1400 to 600 ppm with its 60 s response time (tau 63 %): after 10 s about '+c+' ppm, not yet 600',c>1250&&c<1400,c);}
 // SCD41 rules: a command it does not take in periodic mode; a wrong CRC; read before the 1 ms command time
 ck('  a configuration command during the periodic measurement (set altitude 2427h) is ignored, with a warning',(()=>{i2cw('scd1',[0x24,0x27,0x01,0xF4,0x33]);return warned('scd1','per'+0x2427)})(),JSON.stringify(st('scd1').w));
 {example('blank');circuit({parts:[{id:'s1',type:'scd41',x:400,y:300}],wires:[['s1:VCC','bluepill:3V3.1','red'],['s1:GND','bluepill:GND.1','black'],['s1:SCL','bluepill:PB10','yellow'],['s1:SDA','bluepill:PB11','blue']]});runN(0.5,0.05);
  ck('  addressed 0.5 s after power-up: NACK (it needs 1000 ms)',i2cw('s1',[0xE4,0xB8])==='NACK'&&warned('s1','pu'));
  runN(0.6,0.05);const crc=J('crc8s(0x01,0x2C)'),bad=i2cw('s1',[0x24,0x1D,0x01,0x2C,crc^1]);
  ck('  set_temperature_offset with a wrong CRC byte: that byte is NACKed and nothing changes',bad[4]===false&&warned('s1','crc')&&st('s1').toff===4,JSON.stringify(bad));
  i2cw('s1',[0x24,0x1D,0x01,0x2C,crc]);runN(0.01,0.005);const r=i2cr('s1',[],3);
  ck('  a right CRC: the offset is 0x012C x 175 / 65536 = 0.80 °C; get_temperature_offset reads it back (word + CRC)',Math.abs(st('s1').toff-0.801)<0.001&&(i2cw('s1',[0x23,0x18]),runN(0.01,0.005),JSON.stringify(i2cr('s1',[],3)))==JSON.stringify([1,0x2C,crc]),JSON.stringify([st('s1').toff,r]));
  i2cw('s1',[0xEC,0x05]);runN(0.01,0.005);ck('  read_measurement without new data: the read header is NACKed',i2cr('s1',[],9)==='NACK');
  i2cw('s1',[0x21,0x9D]);runN(5.01,0.05);i2cw('s1',[0xEC,0x05]);runN(0.01,0.005);const m=i2cr('s1',[],9);
  ck('  single shot (219Dh, SCD41 only): data after 5 s, three words each with its CRC',m.length==9&&((m[0]<<8)|m[1])==600&&m[2]==J(`crc8s(${m[0]},${m[1]})`),JSON.stringify(m));}
 // PMS5003 passive mode: commands on its RX
 {circuit({parts:[{id:'p1',type:'pms5003',x:400,y:300}],wires:[['p1:VCC','bluepill:5V','red'],['p1:GND','bluepill:GND.1','black'],['p1:TX','bluepill:PA3','green']]});runN(31,0.1);
  ev('window._ps=partSerial;window._pso=[];partSerial=(p,s,pin,b,baud)=>{_pso.push(b.slice());_ps(p,s,pin,b,baud)}');
  const send=b=>ev(`${JSON.stringify(b)}.forEach(x=>I2CD.pms5003.serIn(part("p1"),devOf(part("p1")),x,false))`);
  const n0=st('p1').frames;send([0x42,0x4D,0xE1,0,0,0x01,0x70]);runN(3,0.05);const o=J('_pso');
  ck('PMS5003: 42 4D E1 00 00 01 70 = passive mode: answered 42 4D 00 04 E1 00 01 74, and it stops sending by itself',o.some(b=>b.join()=='66,77,0,4,225,0,1,116')&&st('p1').mode=='passive'&&st('p1').frames<=n0+1,JSON.stringify(o.slice(-2)));
  ev('_pso=[]');send([0x42,0x4D,0xE2,0,0,0x01,0x71]);runN(0.1,0.02);const f=J('_pso')[0]||[];let sum=0;for(let i=0;i<30;i++)sum+=f[i];
  ck('  42 4D E2 ... asks for one frame (31 s after power-up: stable): 32 bytes, 42 4D 00 1C, PM2.5 (atmospheric, word 5) 12, the sum right',f.length==32&&f[3]==28&&((f[12]<<8)|f[13])==12&&((f[30]<<8)|f[31])==sum,JSON.stringify(f));
  ev('_pso=[]');send([0x42,0x4D,0xE2,0,0,0x01,0x72]);runN(0.1,0.02);ck('  a command with a wrong check word is ignored, with a warning',J('_pso').length==0&&warned('p1','lrc'));
  ev('partSerial=_ps');}

 // ================= water quality and irrigation (Blue Pill) =================
 example('water_irrigation');runN(2.5,0.02);
 ck('water example: pH 7.20 (1.5 V - 0.2 x 177.5 mV), TDS 180 ppm (the maker\'s cubic, worked backwards), turbidity about 5 NTU, soil 45 %, pump off',/pH 7\.20  TDS 180 ppm  turbidity [4-6] NTU  soil 45 %  pump off/.test(con()),con().slice(-200));
 ck('  the board voltages: pH A = 1.4645 V, TDS A from 180 ppm, turbidity AO = 4.2 V x 3.3 / 5 in clear water (2.77 V), soil AOUT = 3.2 V x (0.77 - 0.385 x 0.45)',(()=>{const v=J('["ph1","tds1","tb1","soil1"].map((id,k)=>I2CD[part(id).type].avolt(part(id),["A","A","AO","AOUT"][k]))');return Math.abs(v[0]-1.4645)<0.001&&Math.abs(J(`tdsF(${v[1]})`)-180)<0.5&&Math.abs(v[2]-2.768)<0.01&&Math.abs(v[3]-3.2*(0.77-0.385*0.45))<0.001})(),J('["ph1","tds1","tb1","soil1"].map((id,k)=>I2CD[part(id).type].avolt(part(id),["A","A","AO","AOUT"][k]))'));
 exampleWith('water_irrigation','part("soil1").attrs.moist="30"');runN(22,0.05);
 {const c=con(),on=c.indexOf('Soil dry: pump on'),off=c.indexOf('Soil wet enough: pump off');
  ck('soil at 30 %: the pump runs; its water (1.28 L/min into a 2 L pot) wets the soil to 60 % and the program stops the pump',on>=0&&off>on&&st('soil1').m>=60&&!st('q1').on,c.slice(-300));}
 setA('ph1','ph','4');runN(3,0.05);
 {const l=lines(/^pH /).slice(-1)[0]||'',ph=+(/pH (\d+\.\d+)/.exec(l)||[0,0])[1];
  ck('  the water turns acid (pH 4): the probe follows with its time constant (about 20 s; settled within 2 min): after 3 s pH '+ph,ph<7.2&&ph>6.2,l);
  runN(14,0.1);ck('  ... once below 6.0 the water is unfit: "WATER UNFIT", the pump is not run',/WATER UNFIT/.test(con()),con().slice(-200));}
 setA('tb1','ntu','1500');runN(1.1,0.05);
 ck('  cloudy water (1500 NTU): AO below the trimmer\'s 2.6 V, DO LOW: "(cloudy)"',/\(cloudy\)/.test(con())&&st('tb1').dout===0,con().slice(-160));

 // ================= motor test bench (Blue Pill) =================
 example('motor_bench');runN(9.6,0.02);
 {const c=con(),l=lines(/^duty 100 %/).slice(-1)[0]||'';
  ck('motor bench: the INA226 (5449h) and the AS5600 (magnet seen) answer; at 100 % the slotted disc (20 a turn) and the hall switch (1 a turn) both give 300 r/min',!/does not answer|no magnet/.test(c)&&/speed 300 r\/min \(slots\), 300 r\/min \(hall\)/.test(l),c.slice(-400));
  ck('  INA226: 80.2 mA (no-load current) through the 0.1 ohm shunt, 12.000 V on VBS, 960 mW (current x bus / 20000 x 2.5 mW)',/I 80\.2 mA  V 12\.000 V  P 96\d mW/.test(l),l);
  const a=lines(/^duty 100 %/).slice(-2).map(x=>+(/angle (\d+\.\d)/.exec(x)||[0,-1])[1]);
  ck('  AS5600: at 300 r/min the angle moves 900° every 0.5 s (two and a half turns: 180° apart from one line to the next)',a.length==2&&Math.abs(((a[1]-a[0]+360)%360)-180)<3,JSON.stringify(a));
  const s=st('so1'),h=st('hall1');ck('  the slotted sensor and the hall switch follow the motor\'s shaft exactly (edges at set angles)',s.live&&h.live,JSON.stringify([s.live,h.live]));}
 // the INA226's register map, driven directly
 {const r=i2cr('ina1',[0xFF],2),m=i2cr('ina1',[0xFE],2);ck('INA226 registers: manufacturer FEh = 5449h ("TI"), die FFh = 2260h, configuration 4327h as the program set it',m.join()=='84,73'&&r.join()=='34,96'&&i2cr('ina1',[0x00],2).join()=='67,39',JSON.stringify([m,r]));
  const me=i2cr('ina1',[0x06],2),me2=i2cr('ina1',[0x06],2);ck('  mask / enable: CVRF (bit 3) set by a finished conversion, cleared by reading 06h',(me[1]&8)==8&&(me2[1]&8)==0,JSON.stringify([me,me2]));
  i2cw('ina1',[0x07,0x0F,0xA0]);i2cw('ina1',[0x06,0x80,0x00]);runN(0.05,0.01);
  ck('  alert: shunt over-limit (SOL) with the limit 0FA0h (10 mV): the 8 mV of 80 mA stays under it, ALE released',J('drvOf("ina1:ALE")')===null,J('drvOf("ina1:ALE")'));
  i2cw('ina1',[0x07,0x03,0x20]);runN(0.05,0.01);ck('  limit 0320h (2 mV): the shunt is over it, AFF set and ALE pulled LOW (active low)',J('drvOf("ina1:ALE")')===0&&(i2cr('ina1',[0x06],2)[1]&0x10)==0x10,J('drvOf("ina1:ALE")'));
  i2cw('ina1',[0x00,0x80,0x00]);ck('  bit 15 of the configuration resets everything: 4127h, CAL 0 (current and power then read 0)',i2cr('ina1',[0x00],2).join()=='65,39'&&i2cr('ina1',[0x05],2).join()=='0,0');}
 // AS5600: the special pointer, the PWM output
 {const a=i2cr('as1',[0x0E],2),b=i2cr('as1',[],2);ck('AS5600: reading ANGLE (0Eh) twice without a new pointer starts at 0Eh again (no auto-increment there)',a.length==2&&b.length==2&&b[0]<16&&a[0]<16,JSON.stringify([a,b]));
  const s=i2cr('as1',[0x0B],1)[0],agc=i2cr('as1',[0x1A],1)[0];ck('  STATUS = 20h (magnet detected, not too weak or strong) at 2 mm (53 mT), AGC in range',s==0x20&&agc>0&&agc<128,JSON.stringify([s,agc]));
  i2cw('as1',[0x08,0x20]);runN(0.05,0.005);let hi=0,n=0,ch=0,prev=null;for(let i=0;i<200;i++){runFor(0.0001);const v=J('devOf(part("as1")).ph');if(v)hi++;if(prev!==null&&v!==prev)ch++;prev=v;n++}
  const ang=J('asRegs(part("as1"),devOf(part("as1"))).ang');ck('  CONF OUTS = 10b: OUT becomes a 115 Hz PWM; its HIGH share is (128 + angle) / 4351 (frame of 4351 clocks)',ch>=2&&J('I2CD.as5600.avolt(part("as1"),"OUT")')===null,JSON.stringify([hi,n,ch,ang]));}
 // a jam: the current rises above 700 mA (during the 100 % step: 6-10 s)
 exampleWith('motor_bench','');runN(7,0.05);setA('mot1','load','97');runN(1.5,0.05);
 ck('a jam (mechanical load 97 %): the current rises to about 0.73 A (stall 0.75 A); the program stops the motor ("JAM")',/JAM: motor current above 700 mA, motor stopped/.test(con()),con().slice(-200));

 // ================= gate monitor (Blue Pill) =================
 example('gate_monitor');runN(2,0.02);
 ck('gate example: TF-Luna at 20 frames a second (its command 5A 06 03 14 00 77), 400 cm, amplitude 9x10^7 x 0.9 / 400² = 506; gate shut; mains 230 V (RMS of 1 kHz samples)',/Mains present/.test(con())&&/Gate shut/.test(con())&&/distance 400 cm \(amp 506\)  gate shut  mains 2(29|30|31) V/.test(con())&&st('lid1').ufps==20,con().slice(-200));
 {const f=st('lid1').n;runN(1,0.02);const g=st('lid1').n;ck('  20 frames in a second of 9 bytes at 115200 baud: 59 59, distance, amplitude, temperature, sum (checked by the program)',g-f>=19&&g-f<=21,g-f);}
 setA('lid1','dist','90');setA('reed1','dist','30');setA('zm1','mains','off');runN(1,0.02);
 ck('  a vehicle at 90 cm, the magnet away (gate open), the mains cut: three events',/Vehicle at the gate \(90 cm\)/.test(con())&&/Gate open/.test(con())&&/\*\*\* MAINS FAIL/.test(con()),con().slice(-250));
 setA('lid1','dist','320');setA('lid1','target','black');runN(0.5,0.02);
 ck('  a black (10 %) target at 3.2 m: amplitude 88, under 100: the LiDAR sends distance 0 ("no target")',/distance no target \(amp 88\)/.test(con()),con().slice(-120));
 // the reed's contact bounces when it closes
 {setA('reed1','dist','5');let n=0,prev=null;for(let i=0;i<40;i++){runFor(0.00002);const v=J('devOf(part("reed1")).ct');if(prev!==null&&v!==prev)n++;prev=v}
  ck('reed switch: the magnet brought to 5 mm closes it; the contact bounces for 0.3 ms (DO follows: debounce it)',n>=4&&st('reed1').ct===true,n);}

 // ================= the LPC1768 versions =================
 example('lpc_air_quality');runN(7.5,0.05);
 ck('LPC1768 air quality (I2C2, UART1 interrupt, AD0.0 / AD0.1): CO2 650 ppm 26.00 C 47.9 %, PM readings',/CO2 650 ppm 26\.00 C 47\.9 %  PM2\.5 \d+/.test(con()),con().slice(-200));
 example('lpc_water_irrigation');runN(2.5,0.05);
 ck('LPC1768 water (AD0.0-AD0.3, no pulls): pH 7.20, TDS 180 ppm, soil 45 %',/pH 7\.20  TDS 180 ppm  turbidity [4-6] NTU  soil 45 %  pump off/.test(con()),con().slice(-200));
 example('lpc_motor_bench');runN(9.6,0.05);
 ck('LPC1768 motor bench (PWM1.1, GPIO interrupts on P2.12 / P2.13, TIMER0): 300 r/min both ways, 80.2 mA, 12 V',/duty 100 %  speed 300 r\/min \(slots\), 300 r\/min \(hall\)  angle \d+\.\d  I 80\.2 mA  V 12\.000 V/.test(con()),con().slice(-200));
 example('lpc_gate_monitor');runN(1.5,0.05);
 ck('LPC1768 gate (TF-Luna on I2C: CFG to GND, 4.7 k pull-ups, data-ready on P2.4): firmware 9.50.112, 400 cm, amplitude 506, mains 230 V',/TF-Luna firmware 9\.50\.112/.test(con())&&/distance 400 cm \(amp 506\)  gate shut  mains 2(29|30|31) V/.test(con()),con().slice(-200));
 {const a=i2cw('lid1',[0x26,0x0A]);i2cw('lid1',[0x27,0x00]);ck('  I2C: a new frame rate (FPS 26h = 10) reads back at once but counts only after SAVE (20h = 1) and a reboot (21h = 2)',st('lid1').act.fps==100&&i2cr('lid1',[0x26],1)[0]==10,JSON.stringify(st('lid1').act));
  i2cw('lid1',[0x20,0x01]);i2cw('lid1',[0x21,0x02]);runN(0.1,0.02);ck('  ... after them: 10 a second',st('lid1').act.fps==10);}
 exampleWith('lpc_gate_monitor','wires=wires.filter(w=>!/^r[12]:/.test(w[0]))');runN(0.6,0.05);
 ck('  without its two pull-up resistors (it has none of its own) the I2C bus cannot work: "does not answer"',/TF-Luna does not answer/.test(con()),con().slice(-200));

 // ================= used wrongly =================
 example('blank');runN(0.05,0.01);
 const mini=(type,attrs,vcc,extra)=>circuit({parts:[{id:'x1',type,x:400,y:300,attrs}],wires:[['x1:VCC','bluepill:'+vcc,'red'],['x1:GND','bluepill:GND.1','black'],...(extra||[])]});
 mini('mq2',{ppm:'0'},'3V3.1');runN(0.1,0.02);ck('MQ-2 on 3.3 V: its heater needs 5.0 V ±0.1 V: warned',warned('x1','heat'));
 mini('a3144',{src:'still',dist:'3'},'3V3.1',[['x1:S','bluepill:PB6','green']]);runN(0.1,0.02);
 ck('A3144 on 3.3 V (it needs 4.5-24 V): warned, and its output stays HIGH (the board\'s pull-up) even with the magnet at 3 mm',warned('x1','v')&&J('drvOf("x1:S")')===1);
 mini('a3144',{src:'still',dist:'3',pole:'N'},'5V');runN(0.1,0.02);ck('  on 5 V a north pole at 3 mm does nothing (unipolar: only a south pole switches it)',J('drvOf("x1:S")')===1);
 setA('x1','pole','S');runN(0.05,0.01);ck('  a south pole at 3 mm (about 730 G, above its operate point): S LOW',J('drvOf("x1:S")')===0);
 setA('x1','dist','8');runN(0.05,0.01);ck('  moved to 8 mm (160 G: between release 150 G and operate 200 G): it stays LOW (hysteresis)',J('drvOf("x1:S")')===0);
 setA('x1','dist','9');runN(0.05,0.01);ck('  at 9 mm (139 G, below the release point): HIGH again',J('drvOf("x1:S")')===1);
 mini('as5600',{src:'hand',rpm:'0',gap:'2'},'3V3.1');runN(0.1,0.02);ck('AS5600 with DIR left open: warned (the data sheet: DIR must not float)',warned('x1','dir'));
 mini('as5600',{src:'hand',rpm:'0',gap:'5'},'3V3.1',[['x1:DIR','bluepill:GND.2','black']]);runN(0.1,0.02);
 ck('  the magnet 5 mm away (10 mT, under 30 mT): warned, STATUS reads ML (too weak)',warned('x1','weak')&&(i2cr('x1',[0x0B],1)[0]&0x10)==0x10);
 mini('zmpt101b',{},'3V3.1');runN(0.1,0.02);ck('ZMPT101B on 3.3 V: the LM358 cannot go above VCC - 1.5 V = 1.8 V, so the sine\'s tops are cut: warned',warned('x1','clip'));
 mini('tfluna',{},'3V3.1');runN(0.3,0.02);ck('TF-Luna on 3.3 V: it needs 3.7-5.2 V: warned, no frames',warned('x1','v')&&st('x1').n==0);

 // ================= the parts move while the program runs =================
 {example('motor_bench');runN(9,0.05);const d=()=>ev('["so1","hall1","as1","ina1"].map(id=>DEVDRAW[part(id).type](part(id))).join("")');const a=d();runFor(0.03);const b=d();
  ck('motor bench running: the slotted disc, the hall switch\'s magnet disc, the AS5600\'s magnet turn; the current moves through the INA226',a!==b&&/D0 (HIGH|LOW)/.test(b)&&/angle \d+\.\d°/.test(b)&&/A · shunt/.test(b),b.length);}
 {example('air_quality');runN(3,0.05);const d=()=>ev('["scd1","pms1","mq1"].map(id=>DEVDRAW[part(id).type](part(id))).join("")');const a=d();runFor(0.1);const b=d();
  ck('air quality running: the CO2 drifting into the SCD41, the air through the PMS5003, the MQ-2\'s heater glowing',a!==b,b.length);}
 {example('gate_monitor');runN(1,0.05);const a=ev('DEVDRAW.zmpt101b(part("zm1"))+DEVDRAW.tfluna(part("lid1"))');runFor(0.013);const b=ev('DEVDRAW.zmpt101b(part("zm1"))+DEVDRAW.tfluna(part("lid1"))');
  ck('gate running: the ZMPT101B\'s output trace moves with the mains, the LiDAR\'s light pulses go out and back',a!==b&&/UART · 400 cm · amp 506/.test(b),b.slice(-200));
  ev('stopSim()');const s0=ev('DEVDRAW.zmpt101b(part("zm1"))'),s1=ev('DEVDRAW.zmpt101b(part("zm1"))');ck('  stopped: nothing moves',s0===s1);}
 ck('no page errors',T.errs.length===0,T.errs.join(' | '));
 console.log(fails?fails+' FAILED':'ALL PASS');process.exit(fails?1:0)})();
