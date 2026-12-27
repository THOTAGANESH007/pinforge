// ===== Parts group 5 (19 Dec 2026), from the PinForge parts list and the user's photos (15 sensors). This file: air quality and fire, water and soil.
//   air quality and fire alarm: Sensirion SCD41 (CO2, I2C), Plantower PMS5003 (dust, UART), MQ-2 (smoke and gas), flame sensor (IR);
//   water quality and irrigation: analog pH sensor (probe + signal board), TDS meter, turbidity sensor, capacitive soil moisture v1.2.
// The motion and power parts of the group are in motionpower.js. Drawn after the user's photos (no maker logos; the pH signal board, which had no
// photo, after the TDS board of the same kind). Each part says at its top what was checked against which document and what is assumed. The parts that
// do not move by themselves move here while the program runs: the air and the CO2 drawn into the sensors, the heater and the gas, the flame, the
// liquid in the beakers, the soil getting wet.

// a first-order lag: st[k] follows x with the time constant up (rising) or dn (falling), in seconds; while editing it is the set value at once
function g5lag(st,k,x,t,up,dn){if(!run||!M){st[k]={v:x,t};return x}const o=st[k]||(st[k]={v:x,t});const dt=t-o.t;
 if(dt>0){o.v=x+(o.v-x)*Math.exp(-dt/(x>o.v?up:(dn||up)));o.t=t}else if(dt<0)o.t=t;return o.v}
// the water temperature for the pH and TDS boards: the DS18B20 probe in the circuit (its set temperature) unless the part's own is chosen
const g5water=p=>{const d=pFirst('ds18b20');return (p.attrs||{}).tsrc!='own'&&d?sv(d,'temperature',22.5):sv(p,'temp',25)};
// an LM393 output with the module's 10 k pull-up: the level is kept in st.dout; a change re-makes the nets and the pins see it
function g5do(st,v){if(v===st.dout)return;st.dout=v;drvDirty();if(M&&M.setPin)M.setPin()}
const g5an=v=>v==null?null:clamp(Math.round(v/3.3*4095),0,4095);
// the level of a strap pin (DIR, CFG, SET, RESET) through plain wires: 1 / 0 / null (open). Not lvl(): lvl joins the two ends of every resistor, so
// a gate pull-down elsewhere would join a GPIO to GND in its eyes. Only from a tick or a bus event (never while the nets are being made).
const g5pin=node=>{const l=netLevel(node);return l==null?null:l.v>1.6?1:0};
// a small seeded random number (the dots of air, gas and dust in the drawings: the same picture for the same time)
const g5r=(i,k)=>{let s=(i*2654435761+k*40503)>>>0;s^=s>>>13;s=(s*1274126177)>>>0;return (s&0xFFFF)/65536};

// ================= air quality and fire alarm =================
// ---------- Sensirion SCD41 CO2 sensor on its blue breakout (the user's photos: the metal can with the white membrane, the 4 pins GND VDD SCL SDA,
// C1, R1, R2). Photoacoustic NDIR: CO2 (ppm), temperature and humidity over I2C (address 62h), 16-bit commands, every data word followed by a CRC-8.
// CHECKED 19 Dec 2026 against the SCD4x data sheet (Sensirion, version 1.1 / 1.4): address 0x62; VDD 2.4-5.5 V (SCD41); I2C standard mode only
//   (100 kHz); 1000 ms after power-up before the first command; commands: start_periodic_measurement 21B1h (a reading every 5 s), read_measurement
//   EC05h (CO2 ppm, T = -45 + 175 x word / 65536, RH = 100 x word / 65536; the buffer is emptied by the read, without new data the read header is
//   NACKed), stop_periodic_measurement 3F86h (500 ms), get_data_ready_status E4B8h (the low 11 bits 0 = not ready, e.g. 8000h), set / get
//   temperature offset 241Dh / 2318h (default 4 °C), sensor altitude 2427h / 2322h, ambient pressure E000h, forced recalibration 362Fh (400 ms, answer
//   correction + 8000h, FFFFh = failed), automatic self-calibration 2416h / 2313h, start_low_power_periodic_measurement 21ACh (every 30 s),
//   persist_settings 3615h (800 ms), get_serial_number 3682h, perform_self_test 3639h (10 s, 0 = ok), perform_factory_reset 3632h (1200 ms), reinit
//   3646h (20 ms), SCD41 single shot 219Dh (5 s) and RHT only 2196h (50 ms), power_down 36E0h, wake_up 36F6h (not acknowledged, 30 ms); while a
//   periodic measurement runs only read_measurement, get_data_ready_status, stop_periodic_measurement and set_ambient_pressure may be sent; CRC-8
//   polynomial 31h, start FFh; response time (tau 63 %) 60 s; accuracy ±(50 ppm + 5 %) over 400-5000 ppm, output 0-40000 ppm.
//   Assumed: a command the sensor is still busy with NACKs its address (as Sensirion's drivers wait the command time); during a single shot the sensor
//   still answers get_data_ready_status; the breakout's R1 / R2 are 10 k pull-ups to VDD; the readings have no error; with the default 4 °C offset
//   the temperature read is the air's.
const crc8s=(a,b)=>{let c=0xFF;for(const x of [a,b]){c^=x;for(let i=0;i<8;i++)c=c&0x80?((c<<1)^0x31)&0xFF:(c<<1)&0xFF}return c};
const scdWords=ws=>ws.flatMap(w=>{w&=0xFFFF;return [w>>8,w&255,crc8s(w>>8,w&255)]});
const SCD_OK_PERIODIC=[0xEC05,0xE4B8,0x3F86,0xE000];
function scdMeasure(p,st,t,rht){const tgt=clamp(sv(p,'co2',600),0,40000);
 if(st.co2==null)st.co2=tgt;else st.co2=tgt+(st.co2-tgt)*Math.exp(-Math.max(0,t-st.ct)/60);st.ct=t;   // the response time: tau63 = 60 s
 const T=sv(p,'temp',25)+(4-st.toff),H=clamp(sv(p,'rh',50),0,100);
 st.data=[rht?0:clamp(Math.round(st.co2+st.frc),0,40000),clamp(Math.round((T+45)*65536/175),0,65535),clamp(Math.round(H*65536/100),0,65535)];st.ready=true;st.n++;ver++}
function scdSync(p,st,t){if(st.wakeAt!=null&&t>=st.wakeAt){st.sleep=false;st.wakeAt=null}
 if(st.ss!=null&&t>=st.ss){const at=st.ss;st.ss=null;scdMeasure(p,st,at,st.ssR)}
 while(st.next!=null&&t>=st.next){scdMeasure(p,st,st.next,false);st.next+=st.mode=='lp'?30:5}}
function scdCmd(p,st,t){const b=st.wb;st.wb=[];if(b.length<2||st.bad){st.bad=false;return}const c=(b[0]<<8)|b[1],arg=b.length>=5?(b[2]<<8)|b[3]:null,nm='0x'+c.toString(16).toUpperCase();
 if(st.mode!='idle'&&!SCD_OK_PERIODIC.includes(c)){mwarn(p,st,'per'+c,'command '+nm+' sent while a periodic measurement runs: the sensor ignores it (only read_measurement, get_data_ready_status, stop_periodic_measurement and set_ambient_pressure are allowed then). Send 3F86h first and wait 500 ms.');return}
 const busy=s=>{st.busy=t+s},w1=v=>{st.out=scdWords([v])};st.out=null;
 switch(c){
  case 0x21B1:st.mode='periodic';st.next=t+5;st.ready=false;break;
  case 0x21AC:st.mode='lp';st.next=t+30;st.ready=false;break;
  case 0xEC05:busy(0.001);if(st.ready){st.out=scdWords(st.data);st.ready=false}else st.empty=(st.empty||0)+1;break;
  case 0x3F86:st.mode='idle';st.next=null;busy(0.5);break;
  case 0xE4B8:busy(0.001);w1(st.ready?0x8006:0x8000);break;
  case 0x241D:if(arg!=null){st.toff=arg*175/65536;busy(0.001)}break;
  case 0x2318:busy(0.001);w1(Math.round(st.toff*65536/175));break;
  case 0x2427:if(arg!=null){st.alt=arg;busy(0.001)}break;
  case 0x2322:busy(0.001);w1(st.alt);break;
  case 0xE000:busy(0.001);if(arg!=null)st.pres=arg;else w1(st.pres);break;
  case 0x362F:busy(0.4);if(arg==null)break;if(st.co2==null){w1(0xFFFF);break}{const cor=Math.round(arg-(st.co2+st.frc));st.frc+=cor;w1(0x8000+cor)}break;
  case 0x2416:if(arg!=null){st.asc=arg?1:0;busy(0.001)}break;
  case 0x2313:busy(0.001);w1(st.asc);break;
  case 0x3615:busy(0.8);break;
  case 0x3682:busy(0.001);st.out=scdWords([0xF896,0x9F07,0x3BB4]);break;
  case 0x3639:busy(10);w1(0);break;
  case 0x3632:busy(1.2);st.toff=4;st.alt=0;st.asc=1;st.frc=0;break;
  case 0x3646:busy(0.02);break;
  case 0x219D:st.ss=t+5;st.ssR=false;st.ready=false;break;
  case 0x2196:st.ss=t+0.05;st.ssR=true;st.ready=false;break;
  case 0x36E0:busy(0.001);st.sleep=true;break;
  default:mwarn(p,st,'cmd'+c,'command '+nm+' is not an SCD41 command: ignored.')}}
const scdSpec={name:'SCD41 CO₂ sensor',vmin:2.4,vmax:5.5,vabs:6,pull:10000,maxHz:100e3,group:'Sensors',pos:[300,160],evt:1,
 attrs:{co2:'600',temp:'25',rh:'50'},
 state:()=>({on0:null,mode:'idle',busy:0,next:null,ready:false,ss:null,ssR:false,co2:null,ct:0,wb:[],out:null,ri:0,toff:4,alt:0,pres:1013,asc:1,frc:0,data:[0,0,0],sleep:false,wakeAt:null,n:0,bad:false}),
 match:(p,a)=>a==0x62?'x':null,
 start(p,st,rw,t){scdSync(p,st,t);
  if(st.on0==null||t<st.on0+1){mwarn(p,st,'pu','addressed '+((t-(st.on0||t))*1000).toFixed(0)+' ms after power-up: the SCD41 needs 1000 ms before the first command (NACK).');return false}
  if(st.sleep){if(st.wakeAt==null)st.wakeAt=t+0.03;return false}   // wake_up is not acknowledged; the sensor wakes in 30 ms
  if(t<st.busy)return false;
  if(rw){if(!st.out)return false;st.ri=0;return true}   // nothing to read (read_measurement without new data): the read header is NACKed
  st.wb=[];st.bad=false;return true},
 write(p,st,b,t){st.wb.push(b);const n=st.wb.length;if(n==5&&crc8s(st.wb[2],st.wb[3])!==b){st.bad=true;mwarn(p,st,'crc','the CRC byte after a command\'s argument is wrong (CRC-8, polynomial 31h, start FFh): the sensor NACKs it and does nothing.');return false}return true},
 read(p,st,ack,t){const o=st.out||[];const v=st.ri<o.length?o[st.ri]:0xFF;st.ri++;return v},
 stop(p,st,t){scdSync(p,st,t);if(st.wb.length)scdCmd(p,st,t)},
 tick(p,st,t){const pw=devPower(p);if(!pw.on){if(st.on0!=null)Object.assign(st,scdSpec.state());return}
  if(st.on0==null)st.on0=t;scdSync(p,st,t)},
 moving:(p,st)=>devPower(p).on,
 ins:p=>numIn(p,'co2','CO₂ in the air',0,40000,1,600,'ppm')+numIn(p,'temp','temperature',-10,60,0.1,25,'°C')+numIn(p,'rh','humidity',0,100,0.1,50,'%')
  +`<span>GND, VDD (2.4-5.5 V), SCL, SDA. I²C address 62h, 100 kHz at most. Wait 1 s after power-up, send 21B1h (start), then every 5 s read EC05h: 9 bytes, three words each followed by a CRC-8 (CO₂ in ppm; T = -45 + 175 x word / 65536; RH = 100 x word / 65536). Without new data the read is NACKed: ask E4B8h first (the low 11 bits are 0 while not ready). CO₂ follows a change with a 60 s time constant (fresh air is about 420 ppm; above 1000 ppm a room needs air).</span>`,
 svg:(p,pw)=>{const st=devOf(p),id=p.id,on=pw&&pw.on,tt=devNow(),ppm=run&&M&&st.data?st.data[0]:sv(p,'co2',600);
  let s=`<defs><linearGradient id="sc${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2d6fd8"/><stop offset="1" stop-color="#1c4ea8"/></linearGradient>`
   +`<linearGradient id="sm${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#e9ecef"/><stop offset=".5" stop-color="#b7bec6"/><stop offset="1" stop-color="#8d959e"/></linearGradient></defs>`
   +`<rect x="-14" y="-118" width="88" height="114" rx="4" fill="url(#sc${id})" stroke="#0d2c63" stroke-width="1.2"/>`
   // the green sensor PCB under the metal can, the can with its white membrane
   +`<rect x="2" y="-110" width="56" height="54" rx="2" fill="#2a8a4a" stroke="#145a2a"/><rect x="6" y="-106" width="48" height="46" rx="3" fill="url(#sm${id})" stroke="#6b737b"/>`
   +`<rect x="14" y="-98" width="32" height="30" rx="2" fill="#f7f7f4" stroke="#c9c9c2"/>`
   +svSmd(-8,-48,9,5,'','#b99a6a')+svTxt(-3,-52,'C1','#e6eefb',4.2)+svSmd(22,-48,9,5,'')+svTxt(27,-52,'R1','#e6eefb',4.2)+svSmd(44,-48,9,5,'')+svTxt(49,-52,'R2','#e6eefb',4.2)
   +svTxt(66,-108,'IO','#e6eefb',4.4)
   +[0,20,40,60].map(x=>`<circle cx="${x}" cy="-28" r="4.6" fill="#d9b45c"/><circle cx="${x}" cy="-28" r="2.2" fill="#0e1319"/>`).join('')
   +`<rect x="-6" y="-38" width="72" height="18" rx="1" fill="none" stroke="#eaf2ff" stroke-width=".7"/>`
   +svHdrDown([0,20,40,60],['GND','VDD','SCL','SDA'],on?'#eef4fb':'#a9bbd3');
  // CO2 molecules drifting into the membrane (more of them at a higher reading)
  if(on&&run&&M){const n=Math.min(14,Math.round(ppm/300));for(let i=0;i<n;i++){const ph=(tt*0.35+g5r(i,1))%1,x=8+g5r(i,2)*44+Math.sin(tt*2+i)*3,y=-150+ph*58;
   s+=`<g opacity="${(1-ph*0.7).toFixed(2)}"><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="2.6" fill="#5a6068"/><circle cx="${(x-4).toFixed(1)}" cy="${y.toFixed(1)}" r="2" fill="#e25a4a"/><circle cx="${(x+4).toFixed(1)}" cy="${y.toFixed(1)}" r="2" fill="#e25a4a"/></g>`}}
  return s+(run&&M&&on?svState(p,30,-160,st.n?st.data[0]+' ppm · '+(st.data[1]*175/65536-45).toFixed(1)+' °C · '+(st.data[2]*100/65536).toFixed(0)+' %':st.mode=='idle'?'idle (send 21B1h)':'measuring…'):'')},
 box:[-16,-170,92,182],pins:{GND:[0,0],VCC:[20,0],SCL:[40,0],SDA:[60,0]},cat:'SCD41 CO₂ sensor (Sensirion, I²C)',wk:'board-scd41'};
regSensor('scd41',scdSpec);D.scd41.i2c=1;scdSpec.nobus=0;

// ---------- Plantower PMS5003 particle sensor (the user's photos: the blue aluminium box with its label and bar code, the 8-wire red / black cable to
// a red adapter board with an 8-pin header). A fan draws air through a laser beam; the scattered light gives the dust in µg/m³ (PM1.0, PM2.5, PM10)
// and the particle counts, sent over UART (TX, 9600 baud 8N1, 3.3 V levels) in 32-byte frames: 42h 4Dh, length 28, 13 words, the sum of the bytes.
// CHECKED 19 Dec 2026 against the PMS5003 data manual (Plantower, 2016): supply 4.5-5.5 V (5 V), data pins 3.3 V; frame: 42 4D, length 2 x 13 + 2,
//   data 1-3 PM1.0 / PM2.5 / PM10 "CF=1, standard particle", data 4-6 the same "under atmospheric environment", data 7-12 the number of particles
//   beyond 0.3 / 0.5 / 1.0 / 2.5 / 5.0 / 10 µm in 0.1 L of air, data 13 reserved, check = the sum of all the bytes before it; active mode by default:
//   a frame by itself, every 2.3 s while the dust changes little (stable), every 200-800 ms when it changes a lot (fast; the higher the dust the
//   shorter); commands 42 4D CMD DATAH DATAL LRCH LRCL (LRC = the sum of the 5 bytes before): E2h read (passive mode), E1h 00h passive / 01h
//   active, E4h 00h sleep / 01h wake up; SET high or open = working, low = sleep; RESET low = reset; stable data 30 s after waking (the fan).
//   Answer to a mode / sleep command: 42 4D 00 04 CMD DATA and the sum (Plantower's protocol sheet; e.g. 42 4D 00 04 E1 01 01 75).
//   Assumed: the first frame 1 s after power-up or waking, the readings rising towards the true value with a 6 s time constant (the fan spinning up);
//   CF=1 the same as atmospheric up to 30 µg/m³ and 1.5 times the excess above; the particle counts from the PM values with a fixed size spread;
//   data 13 = 0; a command is answered 10 ms after it ends; the readings have no error.
function pmsVals(p,st,t){const a=[sv(p,'pm1',8),sv(p,'pm25',12),sv(p,'pm10',18)].map(x=>clamp(x,0,999));a[1]=Math.max(a[1],a[0]);a[2]=Math.max(a[2],a[1]);
 const k=st.w0==null||!run||!M?1:1-Math.exp(-Math.max(0,t-st.w0)/6);return a.map(x=>x*k)}
const pmsCf=x=>x<=30?x:30+(x-30)*1.5;
function pmsFrame(p,st,t){const atm=pmsVals(p,st,t).map(Math.round),cf=atm.map(x=>Math.round(pmsCf(x))),[a1,a25,a10]=atm,c=a10-a25;
 const n=[180*a25+40*a1,52*a25+10*a1,9*a25+2*a1,0.8*a25+0.3*c,0.2*c+0.05*a25,0.1*c].map(x=>clamp(Math.round(x),0,65535));
 const b=[0x42,0x4D,0,28];for(const v of [...cf,...atm,...n,0])b.push(v>>8,v&255);let s=0;for(const x of b)s+=x;b.push((s>>8)&255,s&255);st.last=atm;return b}
const pmsWork=(p,st)=>devPower(p).on&&!st.burnt&&!st.sleep&&g5pin(p.id+':SET')!==0&&g5pin(p.id+':RESET')!==0;
function pmsArm(p,st,g,at){if(!M)return;(M.schedRT||M.schedExt||M.sched)(M.cy+Math.max(1,Math.round((at-simNow())*M.sysclk())),()=>{if(!M||st.g!==g)return;const t=simNow();
 if(!pmsWork(p,st)){st.g++;return}
 let iv=2.3;if(st.mode=='active'){const prev=st.last?st.last[1]:null,b=pmsFrame(p,st,t),now=st.last[1];partSerial(p,st,'TX',b,9600);st.frames++;
  if(prev!=null&&Math.abs(now-prev)>Math.max(5,0.2*prev))iv=0.8-0.6*Math.min(1,now/500)}   // fast mode: 200-800 ms, shorter at a higher concentration
 ver++;pmsArm(p,st,g,at+iv)})}
function pmsCmd(p,st){const b=st.rx;st.rx=[];const s=(b[0]+b[1]+b[2]+b[3]+b[4])&0xFFFF;if(((b[5]<<8)|b[6])!==s){mwarn(p,st,'lrc','a command with a wrong check word (it must be the sum of the first five bytes): ignored.');return}
 const cmd=b[2],d=b[4],ans=()=>{const r=[0x42,0x4D,0,4,cmd,d];let q=0;for(const x of r)q+=x;r.push((q>>8)&255,q&255);sAt(10000,()=>partSerial(p,st,'TX',r,9600))};
 if(cmd==0xE2){if(st.mode=='passive'&&pmsWork(p,st))sAt(10000,()=>{partSerial(p,st,'TX',pmsFrame(p,st,simNow()),9600);st.frames++})}
 else if(cmd==0xE1){st.mode=d?'active':'passive';ans();if(st.mode=='active'){st.g++;pmsArm(p,st,st.g,simNow()+0.05)}}
 else if(cmd==0xE4){if(d==0){ans();st.sleep=true;st.g++}else{st.sleep=false}}
 else mwarn(p,st,'cmd','command '+hex2(cmd)+'h is not a PMS5003 command (E1h mode, E2h read, E4h sleep).')}
regSensor('pms5003',{name:'PMS5003 dust sensor',vmin:4.5,vmax:5.5,vabs:6,vhigh:3.3,rhigh:100,evt:1,group:'Sensors',pos:[320,140],serPin:'RX',
 attrs:{pm1:'8',pm25:'12',pm10:'18'},
 state:()=>({g:0,w0:null,mode:'active',sleep:false,rx:[],frames:0,last:null,was:false}),
 serOn:(p,st)=>devPower(p).on&&g5pin(p.id+':RESET')!==0,serBaud:()=>9600,serFmt:()=>'8N1',
 serIn(p,st,v,bad){if(bad)return;const r=st.rx;if(r.length==0&&v!=0x42)return;if(r.length==1&&v!=0x4D){st.rx=v==0x42?[v]:[];return}r.push(v);if(r.length==7)pmsCmd(p,st)},
 tick(p,st,t){if(!M)return;const w=pmsWork(p,st);
  if(w&&!st.was){st.was=true;st.w0=t;st.g++;if(st.mode=='active')pmsArm(p,st,st.g,t+1)}
  else if(!w&&st.was){st.was=false;st.g++;st.w0=null}
  if(g5pin(p.id+':RESET')===0&&st.mode!='active'){st.mode='active';st.sleep=false}   // a reset brings back the power-up settings
  const pw=devPower(p);if(pw.v>0&&pw.v<4.5&&pw.gnd)mwarn(p,st,'v','its supply is '+fmtV(pw.v)+' V: the fan needs 4.5-5.5 V (5 V; the data pins are 3.3 V).')},
 drive:(p,st,pin)=>pin=='TX'&&devPower(p).on?1:null,
 moving:(p,st)=>pmsWork(p,st),
 ins:p=>numIn(p,'pm1','PM1.0 in the air',0,999,1,8,'µg/m³')+numIn(p,'pm25','PM2.5',0,999,1,12,'µg/m³')+numIn(p,'pm10','PM10',0,999,1,18,'µg/m³')
  +`<span>VCC 5 V, GND; its TX to the board's RX pin, RX to the board's TX pin (9600 baud 8N1, 3.3 V levels). SET and RESET may stay open (high). It sends a 32-byte frame by itself every 2.3 s (every 0.2-0.8 s while the dust changes fast): 42 4D 00 1C, then 13 words high byte first (words 4-6: PM1.0, PM2.5, PM10 in µg/m³ for the air outside), then the sum of the bytes. Passive mode: 42 4D E1 00 00 01 70, then ask for a frame with 42 4D E2 00 00 01 71. The readings are stable 30 s after power-up (the fan).</span>`,
 svg:(p,pw)=>{const st=devOf(p),id=p.id,w=run&&M&&pmsWork(p,st),tt=devNow(),pm=st.last&&run&&M?st.last:pmsVals(p,st,tt).map(Math.round);
  let s=`<defs><linearGradient id="pb${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#3f8fe0"/><stop offset=".55" stop-color="#2468bf"/><stop offset="1" stop-color="#174a8f"/></linearGradient>`
   +`<linearGradient id="pr${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e0473c"/><stop offset="1" stop-color="#b52a22"/></linearGradient></defs>`
   // the box (seen from the top-front), its side with the label and the bar code, the air inlet and outlet slots
   +`<path d="M-6 -230h150l18 -16v124l-18 16h-150z" fill="#1d5fb0"/><rect x="-6" y="-230" width="150" height="124" rx="3" fill="url(#pb${id})" stroke="#0f3a72"/>`
   +`<path d="M-6 -230l18 -16h150l-18 16z" fill="#5aa3ea" stroke="#0f3a72" stroke-width=".8"/>`
   +`<rect x="18" y="-140" width="110" height="26" rx="1.5" fill="#f4f4f0" stroke="#c9c9c2"/>`+Array.from({length:30},(_,i)=>`<rect x="${24+i*2.6}" y="-136" width="${i%3?1:1.8}" height="14" fill="#1d1e21"/>`).join('')
   +svTxt(106,-127,'PMS5003','#3c4148',4.6,'middle',1)+svTxt(106,-120,'G5','#3c4148',4)
   +[-214,-204,-194].map(y=>`<rect x="2" y="${y}" width="22" height="4" rx="2" fill="#0f3a72"/>`).join('')+[-214,-204,-194].map(y=>`<rect x="118" y="${y}" width="22" height="4" rx="2" fill="#0f3a72"/>`).join('');
  // air in on the left, out on the right, with the dust in it (while the fan runs)
  if(w){const n=Math.min(16,4+Math.round(pm[1]/8));for(let i=0;i<n;i++){const ph=(tt*0.6+g5r(i,3))%1,y=-216+g5r(i,4)*26;
    s+=`<circle cx="${(-50+ph*48).toFixed(1)}" cy="${y.toFixed(1)}" r="${(1+g5r(i,5)*1.6).toFixed(1)}" fill="#8a7a60" opacity="${(0.4+0.5*(1-ph)).toFixed(2)}"/>`+`<circle cx="${(148+ph*44).toFixed(1)}" cy="${y.toFixed(1)}" r="1.2" fill="#8a7a60" opacity="${(0.5*(1-ph)).toFixed(2)}"/>`}
   s+=`<path d="M-44 -224h30m-6 -4l6 4l-6 4M150 -224h30m-6 -4l6 4l-6 4" fill="none" stroke="#7fb7ff" stroke-width="1.6" opacity=".8"/>`}
  // the flat cable to the red adapter board with its 8 pins
  s+=`<path d="M70 -106C70 -70 60 -60 60 -40" fill="none" stroke="#1b1b1b" stroke-width="12"/>`+[0,1,2,3,4,5].map(i=>`<path d="M${64+i*2-5} -106C${64+i*2-5} -70 ${54+i*2} -60 ${54+i*2} -40" fill="none" stroke="${i%2?'#c0281e':'#2a2b2f'}" stroke-width="1.6"/>`).join('')
   +`<rect x="-12" y="-44" width="164" height="36" rx="2" fill="url(#pr${id})" stroke="#7a1a12"/><rect x="40" y="-42" width="40" height="10" rx="1" fill="#f3f1ea" stroke="#b8b4a6"/>`
   +svHdrDown([0,20,40,60,80,100,120,140],['VCC','GND','SET','RX','TX','RST','NC','NC'],'#ffe9e6');
  return s+(run&&M&&w?svState(p,70,-256,'PM1 '+pm[0]+' · PM2.5 '+pm[1]+' · PM10 '+pm[2]+' µg/m³ · '+(st.mode=='active'?'active':'passive')):run&&M&&devPower(p).on?svState(p,70,-256,'asleep'):'')},
 box:[-56,-262,252,274],pins:{VCC:[0,0],GND:[20,0],SET:[40,0],RX:[60,0],TX:[80,0],RESET:[100,0]},cat:'PMS5003 dust sensor (Plantower, UART)',wk:'board-pms5003'});

// ---------- MQ-2 gas sensor module (the user's photo: the blue board with the metal-mesh sensor, LM393 comparator, sensitivity trimmer, power and DO
// LEDs, pins VCC GND DO AO). The tin-oxide element's resistance Rs falls when flammable gas or smoke reaches it; with the load resistor RL on the board
// AO = VCC x RL / (Rs + RL) rises with the gas; DO goes LOW (DO LED on) when AO is above the trimmer's level.
// CHECKED 19 Dec 2026 against the MQ-2 data sheet (Hanwei): heater 5.0 V ±0.1 V, 33 ohm (about 150 mA, under 800 mW); Rs 3-30 k in 1000 ppm
//   i-butane; preheat over 24 hours; 300-10000 ppm; the sensitivity curves Rs / R0 (R0 = Rs in 1000 ppm H2) on log-log axes, clean air 9.8; the
//   curves used (the published fits of the data sheet's graph): LPG log(Rs/R0) = 0.21 - 0.47 (log ppm - 2.3), smoke 0.53 - 0.44 (...), H2 0.33 - 0.47,
//   CO 0.72 - 0.34. Assumed: R0 = 5 k and RL = 1 k (set here); after power-up Rs starts at 30 % and settles with a 5 s time constant (the warm-up
//   dip every MQ sensor shows); the gas at the element follows with 3 s rising and 10 s falling (response under 10 s, recovery under 30 s); the DO
//   output has a 10 k pull-up to VCC.
const MQC={lpg:[2.3,0.21,-0.47],smoke:[2.3,0.53,-0.44],h2:[2.3,0.33,-0.47],co:[2.3,0.72,-0.34]};
function mqAo(p,st,t,pw){if(!pw.on)return null;const c=MQC[(p.attrs||{}).gas]||MQC.lpg,r0=Math.max(0.1,sv(p,'r0',5))*1000,rl=Math.max(0.1,sv(p,'rl',1))*1000;
 const ppm=g5lag(st,'gl',Math.max(0,sv(p,'ppm',0)),t,3,10),ratio=ppm<1?9.83:Math.min(9.83,Math.pow(10,c[1]+c[2]*(Math.log10(ppm)-c[0])));
 const w=st.on0==null||!run||!M?1:1-0.7*Math.exp(-Math.max(0,t-st.on0)/5),rs=r0*ratio*w;return pw.v*rl/(rs+rl)}
regSensor('mq2',{name:'MQ-2 gas sensor',vmin:3.0,vmax:5.5,vabs:6,rhigh:10000,evt:1,group:'Sensors',pos:[360,160],
 attrs:{gas:'lpg',ppm:'0',r0:'5',rl:'1',thr:'1.5'},
 state:()=>({on0:null,dout:1,ao:0}),
 avolt(p,pin){if(pin!='AO')return null;const st=devOf(p);return mqAo(p,st,devNow(),devPower(p))},
 analog(p,pin){return g5an(this.avolt(p,pin))},
 rs:(p,pin)=>pin=='AO'?Math.max(0.1,sv(p,'rl',1))*1000*0.9:null,
 drive:(p,st,pin)=>pin=='DO'&&devPower(p).on?st.dout:null,
 tick(p,st,t){const pw=devPower(p);if(!pw.on){st.on0=null;return}if(st.on0==null)st.on0=t;
  const ao=mqAo(p,st,t,pw);st.ao=ao;g5do(st,ao>sv(p,'thr',1.5)?0:1);
  if(pw.v<4.8)mwarn(p,st,'heat','its supply is '+fmtV(pw.v)+' V: the heater needs 5.0 V ±0.1 V (150 mA). Colder, the element reads wrong (a 3.3 V supply is too little): power it from 5 V.');
  if(ao>3.3&&BRD)mwarn(p,st,'ao','AO is '+ao.toFixed(2)+' V, above the 3.3 V an ADC pin reads: put a divider (e.g. 10 k / 20 k) between AO and the pin.')},
 moving:(p,st)=>devPower(p).on,
 ins:p=>`<span>gas</span>${svSel(p,'gas',[['lpg','LPG'],['smoke','smoke'],['h2','hydrogen'],['co','carbon monoxide']],'lpg')}`+numIn(p,'ppm','gas in the air',0,10000,10,0,'ppm')
  +numIn(p,'thr','trimmer: DO LOW above',0.1,4.5,0.05,1.5,'V on AO')+numIn(p,'r0','sensor R0 (in 1000 ppm H₂)',1,30,0.1,5,'kΩ')+numIn(p,'rl','load resistor RL on the board',0.5,20,0.1,1,'kΩ')
  +`<span>VCC 5 V (the heater takes 150 mA), GND, AO to an ADC pin, DO to a pin. AO = VCC x RL / (Rs + RL): clean air about 0.1 V, 1000 ppm LPG about 1 V. Rs / R0 = 10^(0.21 - 0.47 (log10 ppm - 2.3)) for LPG. DO goes LOW (red LED) above the trimmer level. After power-up the reading starts high and settles in about 20 s (a real one needs 24 h for its rated accuracy): ignore the first readings.</span>`,
 svg:(p,pw)=>{const st=devOf(p),id=p.id,on=pw&&pw.on,tt=devNow(),ppm=run&&M?(st.gl?st.gl.v:0):sv(p,'ppm',0),lit=run&&M&&on&&st.dout===0;
  let s=`<defs><linearGradient id="mq${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2b6fc4"/><stop offset="1" stop-color="#1b4a8e"/></linearGradient>`
   +`<pattern id="mm${id}" width="3" height="3" patternUnits="userSpaceOnUse"><rect width="3" height="3" fill="#b8bec6"/><path d="M0 0h3M0 0v3" stroke="#6b737b" stroke-width=".7"/></pattern>`
   +`<radialGradient id="mh${id}" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#ff8a2a" stop-opacity=".9"/><stop offset="1" stop-color="#ff8a2a" stop-opacity="0"/></radialGradient></defs>`
   +`<rect x="-16" y="-136" width="92" height="132" rx="4" fill="url(#mq${id})" stroke="#0d2c63" stroke-width="1.2"/>`
   // the sensor: bakelite base, the steel mesh cap, the heater glowing through it while powered
   +`<circle cx="30" cy="-92" r="30" fill="#e8e3d6" stroke="#9a978d"/><circle cx="30" cy="-92" r="24" fill="url(#mm${id})" stroke="#5a6068" stroke-width="1.4"/>`
   +(on?`<circle cx="30" cy="-92" r="${(14+Math.sin(tt*3)*1.2).toFixed(1)}" fill="url(#mh${id})"/>`:'')
   +`<circle cx="30" cy="-92" r="24" fill="none" stroke="#e6e9ec" stroke-width=".8" opacity=".6"/>`
   +svChip(-10,-54,22,14,'393','',true)+`<rect x="22" y="-58" width="20" height="20" rx="2" fill="#2f6fe0" stroke="#173f8c"/><circle cx="32" cy="-48" r="6.5" fill="#f2f2f0" stroke="#9a9a9a"/><path d="M28 -48h8M32 -52v8" stroke="#8a8a8a" stroke-width="1.6"/>`
   +svLed(54,-56,on,'#ff3b30')+svLed(54,-42,lit,'#ff3b30')+svTxt(66,-54,'PWR','#d6e6fb',3.8,'start')+svTxt(66,-40,'DO','#d6e6fb',3.8,'start')
   +svSmd(-10,-34,10,5,'')+svSmd(4,-34,10,5,'102')
   +svHdrDown([0,20,40,60],['VCC','GND','DO','AO'],on?'#eef4fb':'#a9bbd3');
  // the gas around it: a grey cloud, thicker with more gas
  if(ppm>20){const n=Math.min(18,Math.round(Math.log10(ppm)*4));for(let i=0;i<n;i++){const a=g5r(i,6)*6.28+tt*0.3,r=36+g5r(i,7)*20+Math.sin(tt+i)*3;
   s+=`<circle cx="${(30+Math.cos(a)*r).toFixed(1)}" cy="${(-92+Math.sin(a)*r*0.8).toFixed(1)}" r="${(4+g5r(i,8)*5).toFixed(1)}" fill="#8f9399" opacity=".28"/>`}}
  return s+(run&&M&&on?svState(p,30,-146,'AO '+(st.ao||0).toFixed(2)+' V · DO '+(st.dout?'HIGH':'LOW (gas)')+(st.on0!=null&&devNow()-st.on0<15?' · warming up':'')):'')},
 box:[-36,-160,132,172],pins:{VCC:[0,0],GND:[20,0],DO:[40,0],AO:[60,0]},cat:'MQ-2 smoke / gas sensor (analog + digital)',wk:'board-mq2'});

// ---------- flame sensor module (the user's photo: the dark blue board, the black 5 mm IR receiver on long legs, the blue trimmer, LM393, PWR-LED and
// DO-LED, pins AO DO GND VCC). The IR receiver sees the 760-1100 nm light of a flame: more light pulls AO down; DO goes LOW (DO-LED on) when AO falls
// below the trimmer's level.
// CHECKED 19 Dec 2026: these modules have no maker data sheet; the sellers' sheets give 3.3-5 V, 760-1100 nm, a 60° viewing angle, a lighter flame
//   seen at about 20-80 cm depending on the trimmer, AO analog + DO from an LM393 (LOW and the LED on when a flame is seen), and warn that sunlight
//   and IR lamps trigger it. Assumed: the light falls with the square of the distance and with the angle (none beyond 30° off the axis); a candle
//   gives 0.6 and a small fire 25 times the light of a lighter; AO = VCC / (1 + 400 x light), so a lighter at 20 cm gives VCC / 2; a flame
//   flickers ±4 %; the trimmer is set as the distance at which a lighter is just seen; DO has a 10 k pull-up.
const FLS={none:0,candle:0.6,lighter:1,fire:25},FLAMB={none:0,lamp:0.00025,sun:0.02};
function flLight(p,t){const a=p.attrs||{},S=FLS[a.flame]??0,d=Math.max(1,sv(p,'dist',30)),ang=Math.abs(sv(p,'angle',0)),af=ang>=30?0:Math.cos(ang*Math.PI/60);
 const fl=S>0&&run?1+0.04*Math.sin(t*2*Math.PI*9.3)*Math.sin(t*2*Math.PI*3.1+1):1;return S*af/(d*d)*fl+(FLAMB[a.amb||'none']||0)}
const flAo=(p,t,v)=>v/(1+400*flLight(p,t));
regSensor('flame',{name:'Flame sensor (IR)',vmin:3.0,vmax:5.5,vabs:6,rhigh:10000,evt:1,group:'Sensors',pos:[380,160],
 attrs:{flame:'none',dist:'30',angle:'0',amb:'none',range:'30'},
 state:()=>({dout:1}),
 avolt(p,pin){if(pin!='AO')return null;const pw=devPower(p);return pw.on?flAo(p,devNow(),pw.v):null},
 analog(p,pin){return g5an(this.avolt(p,pin))},
 rs:(p,pin)=>pin=='AO'?10000:null,
 drive:(p,st,pin)=>pin=='DO'&&devPower(p).on?st.dout:null,
 tick(p,st,t){const pw=devPower(p);if(!pw.on)return;const r=Math.max(1,sv(p,'range',30)),thr=pw.v/(1+400/(r*r));g5do(st,flAo(p,t,pw.v)<thr?0:1);
  if((p.attrs||{}).amb=='sun')mwarn(p,st,'sun','in sunlight the IR receiver sees a "flame" everywhere (sunlight is full of infrared): these modules are for indoor use.')},
 moving:(p,st)=>(p.attrs||{}).flame!='none'&&(p.attrs||{}).flame!=null,
 ins:p=>`<span>flame</span>${svSel(p,'flame',[['none','none'],['candle','candle'],['lighter','lighter'],['fire','small fire']],'none')}`+numIn(p,'dist','distance',1,300,1,30,'cm')+numIn(p,'angle','off the axis',0,90,1,0,'°')
  +`<span>other infrared</span>${svSel(p,'amb',[['none','none'],['lamp','an IR lamp nearby'],['sun','sunlight']],'none')}`+numIn(p,'range','trimmer: sees a lighter up to',5,100,1,30,'cm')
  +`<span>VCC 3.3-5 V, GND; AO to an ADC pin (it falls when a flame is seen: VCC with none, about VCC / 2 for a lighter at 20 cm), DO to a pin: LOW (DO-LED on) when a flame is seen. It sees 760-1100 nm light within 60° (30° each side). A real flame flickers, so near the trimmer's level DO chatters: confirm a flame over 0.5 s before an alarm.</span>`,
 svg:(p,pw)=>{const st=devOf(p),id=p.id,on=pw&&pw.on,tt=devNow(),a=p.attrs||{},S=FLS[a.flame]??0,d=clamp(sv(p,'dist',30),1,300),ang=clamp(sv(p,'angle',0),0,90),lit=run&&M&&on&&st.dout===0;
  let s=`<defs><linearGradient id="fb${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1f3f78"/><stop offset="1" stop-color="#132a52"/></linearGradient>`
   +`<radialGradient id="ff${id}" cx=".5" cy=".7" r=".6"><stop offset="0" stop-color="#fff7b0"/><stop offset=".45" stop-color="#ffb21f"/><stop offset="1" stop-color="#ff4a1a" stop-opacity=".1"/></radialGradient></defs>`
   +`<rect x="-14" y="-118" width="88" height="114" rx="4" fill="url(#fb${id})" stroke="#0a1a36" stroke-width="1.2"/>`
   // the IR receiver on its legs over the top edge, the trimmer, the LM393, the LEDs
   +`<path d="M24 -118v-22M36 -118v-22" stroke="#c2c6cc" stroke-width="1.6"/><path d="M22 -140v-14a8 8 0 0 1 16 0v14z" fill="#141416" stroke="#000"/><rect x="20.5" y="-142" width="19" height="3" rx="1" fill="#1d1d20"/>`
   +`<path d="M26 -151a4 4 0 0 1 5 -3" stroke="#fff" stroke-opacity=".3" stroke-width="1.2" fill="none"/>`
   +`<rect x="6" y="-108" width="22" height="22" rx="2" fill="#2f6fe0" stroke="#173f8c"/><circle cx="17" cy="-97" r="7.5" fill="#f2f2f0" stroke="#9a9a9a"/><path d="M12.5 -97h9M17 -101.5v9" stroke="#8a8a8a" stroke-width="1.8"/>`
   +svChip(-8,-78,22,14,'LM393','',true)+svSmd(36,-104,10,5,'')+svSmd(36,-92,10,5,'')+svSmd(22,-72,10,5,'')
   +svLed(50,-60,on,'#ff3b30')+svLed(50,-44,lit,'#3dff6e')+svTxt(48,-68,'PWR-LED','#d6e6fb',3.4)+svTxt(36,-46,'DO','#d6e6fb',3.6,'end')
   +svHdrDown([0,20,40,60],['AO','DO','GND','VCC'],on?'#eef4fb':'#a9bbd3');
  // the flame above the receiver, at its distance (drawn closer than to scale) and angle
  if(S>0){const r=40+Math.min(140,d*1.4),th=(-90+ang)*Math.PI/180,fx=30+Math.cos(th)*r,fy=-147+Math.sin(th)*r,k=a.flame=='fire'?2.2:a.flame=='candle'?0.8:1,h=(16+Math.sin(tt*21)*1.6+Math.sin(tt*13+1)*1.2)*k;
   if(a.flame=='candle')s+=`<rect x="${(fx-5).toFixed(1)}" y="${fy.toFixed(1)}" width="10" height="20" fill="#f3efe2" stroke="#c9c2a8"/>`;
   else if(a.flame=='lighter')s+=`<rect x="${(fx-6).toFixed(1)}" y="${(fy+2).toFixed(1)}" width="12" height="26" rx="2" fill="#d23b2e"/><rect x="${(fx-6).toFixed(1)}" y="${(fy-3).toFixed(1)}" width="12" height="6" fill="#a9b0b7"/>`;
   else s+=`<path d="M${(fx-22).toFixed(1)} ${(fy+8).toFixed(1)}l12 -6l10 6l12 -6l10 6v6h-44z" fill="#6b4a2a"/>`;
   s+=`<path d="M${fx.toFixed(1)} ${(fy-h).toFixed(1)}C${(fx+7*k).toFixed(1)} ${(fy-h*0.5).toFixed(1)} ${(fx+6*k).toFixed(1)} ${(fy-2).toFixed(1)} ${fx.toFixed(1)} ${(fy-1).toFixed(1)}C${(fx-6*k).toFixed(1)} ${(fy-2).toFixed(1)} ${(fx-7*k).toFixed(1)} ${(fy-h*0.5).toFixed(1)} ${fx.toFixed(1)} ${(fy-h).toFixed(1)}z" fill="url(#ff${id})"/>`
    +`<path d="M30 -150L${fx.toFixed(1)} ${(fy-h*0.4).toFixed(1)}" stroke="#ff7a2a" stroke-width="1" stroke-dasharray="3 4" opacity=".5"/>`}
  return s+(run&&M&&on?svState(p,30,-128-(S>0?Math.min(140,d*1.4)+50:40),'AO '+(I2CD.flame.avolt(p,'AO')||0).toFixed(2)+' V · DO '+(st.dout?'HIGH':'LOW (flame)')):'')},
 box:[-40,-340,140,352],pins:{AO:[0,0],DO:[20,0],GND:[40,0],VCC:[60,0]},cat:'Flame sensor (IR, analog + digital)',wk:'board-flame'});

// ================= water quality and irrigation =================
// a beaker with a liquid (colour, cloudiness, specks) under a probe; x, y = the top left of the beaker
function g5beaker(id,x,y,w,h,col,op,specks,tt,still){let s=`<rect x="${x}" y="${y+12}" width="${w}" height="${h-12}" rx="4" fill="${col}" opacity="${op}"/>`;
 for(let i=0;i<specks;i++){const ph=still?g5r(i,9):(tt*0.08+g5r(i,9))%1;s+=`<circle cx="${(x+5+g5r(i,10)*(w-10)).toFixed(1)}" cy="${(y+h-6-ph*(h-22)).toFixed(1)}" r="1.1" fill="#f4efe0" opacity=".85"/>`}
 return s+`<path d="M${x} ${y}v${h-4}a4 4 0 0 0 4 4h${w-8}a4 4 0 0 0 4 -4v${-h+4}" fill="none" stroke="#a9bccb" stroke-width="2"/>`
  +[0.25,0.5,0.75].map(k=>`<path d="M${x+w-8} ${(y+12+(h-12)*k).toFixed(1)}h6" stroke="#a9bccb" stroke-width="1"/>`).join('')}
// a black signal board of the Gravity kind: gold mounting holes, the 3-pin connector (- + A) at the bottom edge with its pins
function g5grav(id,lab,on){return `<rect x="-24" y="-104" width="88" height="92" rx="4" fill="#17181b" stroke="#000"/>`
 +[[-16,-96],[56,-96],[-16,-20],[56,-20]].map(([x,y])=>`<circle cx="${x}" cy="${y}" r="5" fill="#d9b45c"/><circle cx="${x}" cy="${y}" r="2.6" fill="#0e1319"/>`).join('')
 +`<rect x="-6" y="-22" width="52" height="14" rx="1.5" fill="#f3f1ea" stroke="#b8b4a6"/>`+[0,20,40].map(x=>`<rect x="${x-1.2}" y="-10" width="2.4" height="16" fill="#c9cdd2"/>`).join('')
 +svTxt(0,-26,'-','#e8eef6',6,'middle',1)+svTxt(20,-26,'+','#e8eef6',6,'middle',1)+svTxt(40,-26,'A','#e8eef6',6,'middle',1)
 +svTxt(20,-86,lab,'#e8eef6',5.6,'middle',1)+svLed(48,-74,on,'#ff3b30')}

// ---------- analog pH sensor kit (the user's photo: the blue glass-body probe with its white cap and clear guard, the black cable to a BNC plug;
// the signal board, which had no photo, drawn as the black board of the same kind as the TDS meter: BNC socket, 3-pin connector - + A). The probe
// gives about 59 mV per pH unit (0 at pH 7, more positive when acid); the board amplifies and shifts it into 0-3 V.
// CHECKED 19 Dec 2026 against the maker's pages of the analog pH sensor kit V2 (DFRobot SEN0161-V2: board 3.3-5.5 V with its own regulator, output
//   0-3.0 V, BNC, accuracy ±0.1 at 25 °C; probe 0-14 pH, 5-60 °C, zero point 7 ±0.5, response under 2 min) and its library's calibration points
//   (1500 mV at pH 7, 2032.44 mV at pH 4: -177.48 mV per pH at 25 °C, i.e. 3 x the Nernst slope of 59.16 mV). The Nernst slope is in proportion to the
//   absolute temperature. Assumed: the probe follows a change with a 20 s time constant (settled within 2 min); no zero error (pH 7 = exactly 1.5 V).
function phV(p,st,t){const pH=clamp(sv(p,'ph',7),0,14),T=g5water(p),x=g5lag(st,'pl',pH,t,20);return clamp(1.5+(7-x)*0.17748*(T+273.15)/298.15,0,3)}
// a universal-indicator colour for a pH (red acid, green neutral, purple alkaline)
const phCol=x=>{const C=[[0,[220,40,40]],[3,[240,120,40]],[5,[240,200,50]],[7,[80,180,80]],[9,[40,120,200]],[11,[90,60,170]],[14,[120,40,140]]];
 for(let i=1;i<C.length;i++)if(x<=C[i][0]){const [a,ca]=C[i-1],[b,cb]=C[i],k=(x-a)/(b-a);return 'rgb('+ca.map((v,j)=>Math.round(v+(cb[j]-v)*k)).join(',')+')'}return 'rgb(120,40,140)'};
regSensor('phsensor',{name:'pH sensor kit',vmin:3.3,vmax:5.5,vabs:6,evt:1,group:'Sensors',pos:[380,180],
 attrs:{ph:'7',temp:'25',tsrc:'auto'},
 state:()=>({}),
 avolt(p,pin){if(pin!='A')return null;return devPower(p).on?phV(p,devOf(p),devNow()):null},
 analog(p,pin){return g5an(this.avolt(p,pin))},
 rs:(p,pin)=>pin=='A'?1000:null,
 moving:(p,st)=>!!st.pl&&Math.abs(st.pl.v-clamp(sv(p,'ph',7),0,14))>0.01,
 ins:p=>numIn(p,'ph','pH of the water',0,14,0.01,7,'')+`<span>water temperature</span>${svSel(p,'tsrc',[['auto','from the DS18B20 (when there is one)'],['own','the value below']],'auto')}`+numIn(p,'temp','temperature',0,60,0.1,25,'°C')
  +`<span>- to GND, + to 3.3-5 V, A to an ADC pin (0-3 V). A = 1.5 V at pH 7 and 177.5 mV more for each pH unit more acid, at 25 °C (pH = 7 - (V - 1.5) / 0.1775): the probe's slope grows with the temperature (in proportion to kelvin), so correct it with a temperature probe. Calibrate in the pH 4 and pH 7 buffers. The probe takes about a minute to settle after a change.</span>`,
 svg:(p,pw)=>{const st=devOf(p),id=p.id,on=pw&&pw.on,tt=devNow(),x=run&&M&&st.pl?st.pl.v:clamp(sv(p,'ph',7),0,14);
  let s=g5grav(id,'pH meter V2',on)
   // the BNC socket on the board, the black cable up and over to the probe
   +`<rect x="2" y="-122" width="28" height="22" rx="3" fill="#c9ced4" stroke="#6b737b"/><circle cx="16" cy="-111" r="7" fill="#9aa1a8" stroke="#5a6068"/><circle cx="16" cy="-111" r="2.4" fill="#e9c46a"/>`
   +`<path d="M16 -122C16 -170 110 -190 116 -232" fill="none" stroke="#1b1b1b" stroke-width="4"/>`
   +g5beaker(id,84,-200,74,90,phCol(x),0.55,0,tt,true)
   // the probe: white cap, blue glass body, clear guard over the bulb, dipped in the beaker
   +`<rect x="110" y="-252" width="14" height="22" rx="3" fill="#efe9d8" stroke="#bdb59a"/><rect x="108" y="-232" width="18" height="86" rx="3" fill="#3aa6e0" fill-opacity=".75" stroke="#1f7ab0"/>`
   +`<rect x="104" y="-150" width="26" height="40" rx="5" fill="#e8f3fa" fill-opacity=".55" stroke="#9fb3c4"/><ellipse cx="117" cy="-118" rx="6" ry="7" fill="#cfe7f5" stroke="#7aa9cf"/>`
   +`<path d="M104 -160h26" stroke="#1d1e21" stroke-width="2"/>`;
  return s+(run&&M&&on?svState(p,60,-262,'pH '+x.toFixed(2)+' · A '+phV(p,st,tt).toFixed(3)+' V · '+g5water(p).toFixed(1)+' °C'):'')},
 box:[-28,-274,190,286],pins:{GND:[0,0],VCC:[20,0],A:[40,0]},cat:'pH sensor kit (probe + signal board, analog)',wk:'board-ph-sensor'});

// ---------- TDS meter (the user's photos: the black "TDS Meter V1.0" board with gold mounting holes, two white connectors - the 3-pin signal one
// (- + A) and the 2-pin probe one - two 14-pin chips, and the white waterproof probe with its two pins). It drives the probe with AC (no polarising)
// and gives a voltage that rises with the water's conductivity, i.e. its dissolved solids.
// CHECKED 19 Dec 2026 against the maker's page (DFRobot SEN0244 and the same board sold as keyestudio TDS Meter V1.0): 3.3-5.5 V in, 0-2.3 V out,
//   3-6 mA, 0-1000 ppm, ±10 % of full scale at 25 °C, AC excitation; the maker's conversion: compensation = 1 + 0.02 (T - 25), V25 = V /
//   compensation, TDS = (133.42 V25³ - 255.86 V25² + 857.39 V25) x 0.5 (ppm). Here the voltage is that formula worked backwards. Assumed: no
//   reading error; the output stops at 2.3 V.
const tdsF=v=>(133.42*v*v*v-255.86*v*v+857.39*v)*0.5;
function tdsV(p){const ppm=clamp(sv(p,'ppm',150),0,2000),T=g5water(p);let lo=0,hi=3;for(let i=0;i<40;i++){const m=(lo+hi)/2;if(tdsF(m)<ppm)lo=m;else hi=m}return Math.min(2.3,lo*(1+0.02*(T-25)))}
regSensor('tds',{name:'TDS meter',vmin:3.3,vmax:5.5,vabs:6,evt:1,group:'Sensors',pos:[380,180],
 attrs:{ppm:'150',temp:'25',tsrc:'auto'},
 state:()=>({}),
 avolt(p,pin){if(pin!='A')return null;return devPower(p).on?tdsV(p):null},
 analog(p,pin){return g5an(this.avolt(p,pin))},
 rs:(p,pin)=>pin=='A'?1000:null,
 tick(p,st,t){if(sv(p,'ppm',150)>1000)mwarn(p,st,'rng',sv(p,'ppm',150)+' ppm is above the meter\'s 0-1000 ppm range: the reading is no longer accurate (the output stops at 2.3 V).')},
 moving:()=>false,
 ins:p=>numIn(p,'ppm','dissolved solids in the water',0,2000,1,150,'ppm')+`<span>water temperature</span>${svSel(p,'tsrc',[['auto','from the DS18B20 (when there is one)'],['own','the value below']],'auto')}`+numIn(p,'temp','temperature',0,60,0.1,25,'°C')
  +`<span>- to GND, + to 3.3-5.5 V, A to an ADC pin (0-2.3 V). Correct for the temperature: V25 = V / (1 + 0.02 (T - 25)), then TDS = (133.42 V25³ - 255.86 V25² + 857.39 V25) x 0.5 ppm. Tap water is often 100-300 ppm, drinking water under 500 ppm. Range 0-1000 ppm (±10 %).</span>`,
 svg:(p,pw)=>{const on=pw&&pw.on,id=p.id,ppm=clamp(sv(p,'ppm',150),0,2000),tt=devNow();
  let s=g5grav(id,'TDS Meter V1.0',on)
   +svChip(-12,-74,26,14,'','',true)+svChip(18,-74,26,14,'','',true)
   // the probe connector (2-pin) at the top, the white cable to the probe in the beaker
   +`<rect x="6" y="-112" width="28" height="12" rx="1.5" fill="#f3f1ea" stroke="#b8b4a6"/><path d="M20 -112C20 -160 104 -180 112 -206" fill="none" stroke="#eceae4" stroke-width="4.5"/><path d="M20 -112C20 -160 104 -180 112 -206" fill="none" stroke="#c9c6bd" stroke-width=".8"/>`
   +g5beaker(id,80,-190,70,80,'#9fd0f0',0.45,Math.min(40,Math.round(ppm/25)),tt,!run)
   +`<rect x="106" y="-218" width="12" height="70" rx="5" fill="#f4f2ec" stroke="#c9c6bd"/><path d="M109 -148v18M115 -148v18" stroke="#b8bec6" stroke-width="2"/>`;
  return s+(run&&M&&on?svState(p,60,-230,ppm+' ppm · A '+tdsV(p).toFixed(3)+' V'):'')},
 box:[-28,-242,188,254],pins:{GND:[0,0],VCC:[20,0],A:[40,0]},cat:'TDS meter (water quality, analog)',wk:'board-tds'});

// ---------- turbidity sensor (the user's photo: the blue / clear probe with its U-shaped gap, its cable, and a black adapter board with a blue trimmer
// and the pin row). An IR LED shines across the gap at a receiver: suspended particles scatter the light, so the output falls as the water gets cloudier.
// CHECKED 19 Dec 2026 against the maker's pages of the same probe (DFRobot SEN0189): 5 V (3.3-5 V on its current page), 40 mA at most, response under 500 ms, analog 0-4.5 V or a
//   digital high / low output set by a trimmer; in pure water (under 0.5 NTU) about 4.1 ±0.3 V at 10-50 °C; the maker's curve (at 5 V) NTU =
//   -1120.4 V² + 5742.3 V - 4352.9, for about 2.5-4.2 V (0-3000 NTU). Here V is that curve worked backwards, in proportion to the supply (the published
//   3.3 V form of the curve is the same one scaled). The adapter in the photo brings out AO and DO on its pins. Assumed: DO HIGH while AO is above
//   the trimmer level (clear water), 10 k pull-up; no error.
function tbV(p,pw){const n=clamp(sv(p,'ntu',1),0,3000);return (5742.3+Math.sqrt(Math.max(0,5742.3*5742.3-4*1120.4*(4352.9+n))))/(2*1120.4)*pw.v/5}
regSensor('turbidity',{name:'Turbidity sensor',vmin:3.0,vmax:5.5,vabs:6,rhigh:10000,evt:1,group:'Sensors',pos:[380,180],
 attrs:{ntu:'1',thr:'2.6'},
 state:()=>({dout:1}),
 avolt(p,pin){if(pin!='AO')return null;const pw=devPower(p);return pw.on?tbV(p,pw):null},
 analog(p,pin){return g5an(this.avolt(p,pin))},
 rs:(p,pin)=>pin=='AO'?1000:null,
 drive:(p,st,pin)=>pin=='DO'&&devPower(p).on?st.dout:null,
 tick(p,st,t){const pw=devPower(p);if(!pw.on)return;const v=tbV(p,pw);g5do(st,v>sv(p,'thr',2.6)?1:0);
  if(sv(p,'ntu',1)>3000)mwarn(p,st,'rng','above about 3000 NTU the maker\'s curve ends: the reading is not valid.')},
 moving:()=>false,
 ins:p=>numIn(p,'ntu','cloudiness of the water',0,3000,1,1,'NTU')+numIn(p,'thr','trimmer: DO HIGH above',0.5,4.5,0.05,2.6,'V on AO')
  +`<span>VCC 3.3-5 V, GND, AO to an ADC pin, DO to a pin (HIGH while the water is clearer than the trimmer's level). On 5 V AO reaches about 4.2 V in clear water: too much for a 3.3 V pin, so on a 3.3 V board power it from 3.3 V (AO then 2.77 V in clear water). NTU = -1120.4 V² + 5742.3 V - 4352.9 with V the AO voltage scaled to 5 V (V = AO x 5 / VCC; about 2.5-4.2 V; clear water about 4.1 V).</span>`,
 svg:(p,pw)=>{const st=devOf(p),on=pw&&pw.on,id=p.id,n=clamp(sv(p,'ntu',1),0,3000),cl=Math.min(0.85,Math.log10(1+n)/3.6),tt=devNow();
  let s=`<rect x="-14" y="-62" width="92" height="58" rx="3" fill="#17181b" stroke="#000"/>`+[[-6,-54],[70,-54]].map(([x,y])=>`<circle cx="${x}" cy="${y}" r="4.5" fill="#d9b45c"/><circle cx="${x}" cy="${y}" r="2.2" fill="#0e1319"/>`).join('')
   +`<rect x="2" y="-58" width="20" height="20" rx="2" fill="#2f6fe0" stroke="#173f8c"/><circle cx="12" cy="-48" r="6.5" fill="#f2f2f0" stroke="#9a9a9a"/><path d="M8 -48h8M12 -52v8" stroke="#8a8a8a" stroke-width="1.6"/>`
   +svChip(28,-58,22,13,'LM358','',true)+svSmd(54,-56,9,5,'')+svSmd(54,-46,9,5,'')+svSmd(28,-38,9,5,'')+svSmd(42,-38,9,5,'')+svLed(68,-38,on,'#ff3b30')
   +`<rect x="26" y="-74" width="24" height="12" rx="1.5" fill="#f3f1ea" stroke="#b8b4a6"/>`
   +svHdrDown([0,20,40,60],['VCC','GND','AO','DO'],on?'#eef4fb':'#a9bbd3')
   // the cable up to the probe; the probe in the water, the light across its gap (dimmer in cloudy water)
   +`<path d="M38 -74C38 -110 92 -110 96 -140" fill="none" stroke="#c0281e" stroke-width="2"/><path d="M41 -74C41 -112 95 -112 99 -140" fill="none" stroke="#e0b020" stroke-width="2"/><path d="M35 -74C35 -108 89 -108 93 -140" fill="none" stroke="#1b1b1b" stroke-width="2"/>`
   +`<rect x="60" y="-226" width="76" height="78" rx="5" fill="rgb(${Math.round(170-60*cl)},${Math.round(205-80*cl)},${Math.round(220-120*cl)})" opacity=".55"/>`
   +`<path d="M74 -200v-24h48v24" fill="#e7f2f9" fill-opacity=".65" stroke="#9fb3c4"/><path d="M76 -146h44v-50h-12v30h-20v-30h-12z" fill="#3aa6e0" fill-opacity=".85" stroke="#1f7ab0"/>`
   +(on?`<path d="M88 -180h20" stroke="#ff5a4a" stroke-width="${(3*(1-cl)+0.4).toFixed(1)}" opacity="${(0.9-0.7*cl).toFixed(2)}"/>`:'')
   +Array.from({length:Math.round(cl*24)},(_,i)=>`<circle cx="${(64+g5r(i,11)*68).toFixed(1)}" cy="${(-220+((g5r(i,12)+tt*0.03)%1)*70).toFixed(1)}" r="1.3" fill="#7a6a50" opacity=".7"/>`).join('')
   +`<path d="M60 -226v74a5 5 0 0 0 5 5h66a5 5 0 0 0 5 -5v-74" fill="none" stroke="#a9bccb" stroke-width="2"/>`;
  return s+(run&&M&&on?svState(p,90,-238,n+' NTU · AO '+tbV(p,pw).toFixed(2)+' V · DO '+(st.dout?'HIGH':'LOW')):'')},
 box:[-18,-250,160,262],pins:{VCC:[0,0],GND:[20,0],AO:[40,0],DO:[60,0]},cat:'Turbidity sensor (water cloudiness, analog + digital)',wk:'board-turbidity'});

// ---------- capacitive soil moisture sensor v1.2 (the user's photos: the long black stake "Capacitive Soil Moisture Sensor v1.2", the white 3-pin
// connector GND VCC AOUT, the TLC555 timer and 3.3 V regulator, the black / red / yellow cable). The stake is a capacitor: wet soil raises it, the
// 555's square wave is filtered less, so AOUT FALLS as the soil gets wetter. No metal touches the soil (it does not corrode).
// CHECKED 19 Dec 2026 against the maker's page of the same sensor (DFRobot SEN0193): 3.3-5.5 V, output 0-3.0 V, readings to calibrate between the
//   sensor in dry air (520 of 1023 at 5 V: 2.54 V) and in water (260: 1.27 V), dry / wet / very wet bands between; v1.2 has its own 3.3 V regulator,
//   so the output hardly depends on the supply. Assumed: AOUT = Vreg x (0.77 - 0.385 x moisture), linear between air (0 %) and water (100 %); Vreg =
//   3.3 V (less 0.1 V below 3.4 V of supply). With a pump or a valve in the circuit (and no tank) their water wets the soil: 1 L of water fills the pore
//   space (45 %) of the pot's soil, and the soil dries at the rate set here.
function soilM(p,st,t){const own=clamp(sv(p,'moist',40),0,100),pump=pFirst('pump12')||pFirst('valve12');
 if(!pump||pFirst('floatsw')||(p.attrs||{}).src=='slider'||!run||!M){st.m=own;st.mA=(p.attrs||{}).moist;st.mt=t;return own}
 if(st.m==null||st.mA!==(p.attrs||{}).moist){st.m=own;st.mA=(p.attrs||{}).moist;st.mt=t}
 const dt=t-st.mt;if(dt>0){const q=wsStep(t).q||0,L=Math.max(0.1,sv(p,'pot',2));st.m=clamp(st.m+(q/60*dt)/(L*0.45)*100-sv(p,'dry',1)/60*dt,0,100);st.mt=t}return st.m}
function soilV(p,st,pw){const vr=Math.min(3.3,Math.max(0,pw.v-0.1));return vr*(0.77-0.385*soilM(p,st,devNow())/100)}
regSensor('soilcap',{name:'Capacitive soil moisture v1.2',vmin:3.3,vmax:5.5,vabs:6,evt:1,group:'Sensors',pos:[400,120],
 attrs:{moist:'40',src:'auto',pot:'2',dry:'1'},
 state:()=>({m:null,mt:0,mA:null}),
 avolt(p,pin){if(pin!='AOUT')return null;const pw=devPower(p);return pw.on?soilV(p,devOf(p),pw):null},
 analog(p,pin){return g5an(this.avolt(p,pin))},
 rs:(p,pin)=>pin=='AOUT'?10000:null,
 tick(p,st,t){soilM(p,st,t)},
 moving:(p,st)=>{const w=wsOf();return !!(pFirst('pump12')||pFirst('valve12'))&&(w.q||0)>0.01},
 ins:p=>numIn(p,'moist','soil moisture (0 dry air, 100 in water)',0,100,1,40,'%')+`<span>watering</span>${svSel(p,'src',[['auto','from the pump / valve (when there is one)'],['slider','only the value above']],'auto')}`
  +numIn(p,'pot','soil in the pot',0.2,50,0.1,2,'L')+numIn(p,'dry','soil dries by',0,20,0.1,1,'% a minute')
  +`<span>GND, VCC (3.3-5.5 V), AOUT to an ADC pin. AOUT falls as the soil gets wetter: about 2.54 V in dry air, 1.27 V in water. Calibrate: read it dry and in water, then moisture % = (Vdry - V) / (Vdry - Vwet) x 100. Push it into the soil up to the line, never past it (the electronics are not waterproof).</span>`,
 svg:(p,pw)=>{const st=devOf(p),on=pw&&pw.on,id=p.id,m=run&&M&&st.m!=null?st.m:clamp(sv(p,'moist',40),0,100),tt=devNow(),wat=run&&M&&(wsOf().q||0)>0.01&&!!(pFirst('pump12')||pFirst('valve12'));
  const sc=`rgb(${Math.round(150-70*m/100)},${Math.round(110-55*m/100)},${Math.round(70-40*m/100)})`;
  let s=`<path d="M0 -3C0 18 30 18 30 36M20 -3C20 16 34 16 34 36M40 -3C40 14 38 14 38 36" fill="none" stroke="#111" stroke-width="4"/><path d="M0 -3C0 18 30 18 30 36" fill="none" stroke="#1b1b1b" stroke-width="2.6"/><path d="M20 -3C20 16 34 16 34 36" fill="none" stroke="#d23b2e" stroke-width="2.6"/><path d="M40 -3C40 14 38 14 38 36" fill="none" stroke="#e0b020" stroke-width="2.6"/>`
   +svTag(0,-6,'GND','end')+svTag(40,-6,'AOUT','start')
   // the pot with its soil (darker when wet), the stake in it
   +`<path d="M-40 150h148l-12 110h-124z" fill="${sc}" stroke="#5a3a1a" stroke-width="2"/><path d="M-46 140h160v12h-160z" fill="#c0603a" stroke="#7a3a1a"/>`
   +Array.from({length:14},(_,i)=>`<circle cx="${(-30+g5r(i,13)*128).toFixed(1)}" cy="${(160+g5r(i,14)*90).toFixed(1)}" r="${(1+g5r(i,15)*1.6).toFixed(1)}" fill="#3a2a1a" opacity=".45"/>`).join('')
   +`<rect x="12" y="36" width="44" height="44" rx="2" fill="#141416" stroke="#000"/><rect x="22" y="30" width="24" height="10" rx="1.5" fill="#f3f1ea" stroke="#b8b4a6"/>`
   +svChip(18,48,16,10,'555','',false)+svSmd(38,48,8,4,'')+svSmd(38,58,8,4,'')+svSmd(20,64,8,4,'')
   +`<path d="M12 80h44v160l-22 26l-22 -26z" fill="#141416" stroke="#000"/>`+svTxt(34,110,'Capacitive Soil','#e8eef6',4.4,'middle',1).replace('<text','<text transform="rotate(90 34 110)"')
   +`<path d="M14 140h40" stroke="#e8eef6" stroke-width=".8" stroke-dasharray="3 2"/>`+svTxt(36,136,'v1.2','#e8eef6',4)
   +(on?`<path d="M18 160v80l16 18l16 -18v-80" fill="none" stroke="#7fb7ff" stroke-width="1.2" opacity="${(0.25+0.6*m/100).toFixed(2)}"/>`:'');
  // water from the pump's hose on the soil
  if(wat)s+=`<path d="M100 120c-10 0 -16 8 -18 20" fill="none" stroke="#3c9ad6" stroke-width="3" stroke-dasharray="4 4" stroke-dashoffset="${(-tt*30).toFixed(1)}"/>`+Array.from({length:4},(_,i)=>{const ph=(tt*1.5+i/4)%1;return `<circle cx="${(80-i*6).toFixed(1)}" cy="${(140+ph*18).toFixed(1)}" r="2" fill="#3c9ad6" opacity="${(1-ph).toFixed(2)}"/>`}).join('');
  return s+(run&&M&&on?svState(p,34,284,m.toFixed(0)+' % · AOUT '+soilV(p,st,pw).toFixed(2)+' V'):'')},
 box:[-50,-14,170,312],pins:{GND:[0,0],VCC:[20,0],AOUT:[40,0]},cat:'Capacitive soil moisture sensor v1.2 (analog)',wk:'board-soil-moisture'});
