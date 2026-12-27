// ===== Parts group 5 (19 Dec 2026), second file: power, motion and distance.
//   power monitor: INA226 (CJMCU-226 board, I2C), ZMPT101B mains voltage module;
//   motor speed and angle: AS5600 magnetic angle sensor, A3144 hall switch (KY-003 board), slotted optical speed sensor (LM393), all three able to follow
//     the DC motor's shaft (as the encoder does);
//   door and distance: reed switch module (LM393), TF-Luna LiDAR (UART or I2C).
// Drawn after the user's photos (no maker logos). Each part says at its top what was checked against which document and what is assumed.

// ---------- a part whose output follows a shaft: the DC motor's (when its "shaft" is set to it) or one turned at a set speed (encDeg, process.js).
// f(a, dir) gives {v: the output state at the shaft's angle a.deg, dd: degrees to its next change in the direction of turning}; the next look is
// due when the shaft has turned that far at its present speed (at most 2 ms later, so a change of speed is followed). Exact edges, nothing polled.
function g5shaft(p,st,tok,f){if(st.tok!==tok)return;if(!M||!run||!devPower(p).on){st.live=false;return}
 const a=encDeg(p,st),dir=a.rpm<0?-1:1,r=f(a.deg,dir,st);if(r.v!==st.v){st.v=r.v;drvDirty();if(M.setPin)M.setPin()}
 const w=Math.abs(a.rpm)*6;if(w<0.05){st.live=false;return}
 st.live=true;sAt(Math.min(Math.max(r.dd/w,1e-6)+2e-7,0.002)*1e6,()=>g5shaft(p,st,tok,f))}
// the tick: start the chain when the shaft turns (or after a change by hand), and keep the state right while it stands still
function g5shaftTick(p,st,f){if(!devPower(p).on||!M||!run)return;const a=encDeg(p,st);if(st.live)return;
 if(Math.abs(a.rpm)>=0.01)g5shaft(p,st,++st.tok,f);else{const r=f(a.deg,1,st);if(r.v!==st.v){st.v=r.v;drvDirty();if(M.setPin)M.setPin()}}}
const g5ShaftIns=p=>`<span>shaft</span>${svSel(p,'src',[['auto','the DC motor\'s (when there is one)'],['hand','turned at the speed below']],'auto')}`+numIn(p,'rpm','speed (+ clockwise)',-6000,6000,1,60,'r/min');

// ================= power monitor =================
// ---------- INA226 current / voltage / power monitor (the CJMCU-226 board in the user's photos: blue, the R100 (0.1 ohm) shunt, the INA226 in its
// MSOP-10, pins IN+ IN- VBS ALE SCL SDA GND VCC, the big IN+ / IN- holes for the load current, A0 / A1 pads on the back). The load current flows from
// IN+ through the shunt to IN-; VBS is the bus voltage it measures (wire it to IN- or the load's supply); ALE is the open-drain ALERT output.
// CHECKED 19 Dec 2026 against the INA226 data sheet (TI SBOS547): supply 2.7-5.5 V (6 V absolute); bus and common mode 0-36 V (40 V absolute);
//   addresses 40h-4Fh from A1 / A0 (GND, VS, SDA, SCL); registers 00h configuration (reset 4127h: AVG 1, VBUSCT and VSHCT 1.1 ms, mode 7 =
//   shunt and bus continuous; bit 15 resets), 01h shunt voltage (2.5 µV a bit, two's complement, ±81.92 mV), 02h bus voltage (1.25 mV a bit),
//   03h power (25 x the current LSB), 04h current, 05h calibration, 06h mask / enable (SOL SUL BOL BUL POL CNVR | AFF CVRF OVF APOL LEN), 07h alert
//   limit, FEh manufacturer 5449h, FFh die 2260h; current = shunt x CAL / 2048, power = current x bus / 20000; conversion times 140, 204, 332, 588,
//   1100, 2116, 4156, 8244 µs, averages 1, 4, 16, 64, 128, 256, 512, 1024; modes 0 / 4 power-down, 1-3 triggered (shunt, bus, both: one conversion
//   after a write to the configuration), 5-7 continuous; CVRF set when a conversion (with its averaging) is done, cleared by reading 06h; with LEN = 0
//   the alert follows the condition, with LEN = 1 it is latched until 06h is read; one alert function at a time (SOL first); the ALERT pin is open
//   drain, active low (APOL = 1: active high); I2C up to 2.94 MHz. Assumed: the board's pull-ups 10 k to VCC on SDA / SCL; the reading has no offset
//   or gain error; the bus is read on VBS against GND; the shunt reading is the average current over the conversion (a PWM load reads its average).
const INA_CT=[140e-6,204e-6,332e-6,588e-6,1100e-6,2116e-6,4156e-6,8244e-6],INA_AVG=[1,4,16,64,128,256,512,1024],INA_A=['GND','VS','SDA','SCL'];
function inaMeasure(p){ACSX=p.id;let g;try{g=netf1()}finally{ACSX=null}   // its shunt left out of the nets for a moment: what flows out of IN-
 const nP=g(p.id+':IN+'),nM=g(p.id+':IN-');if(nP===nM)return 0;let iM=0,iP=0,hM=false,hP=false;
 for(const t of parts){if(t.id===p.id)continue;const d=I2CD[t.type];if(!d||!d.amps)continue;const a=d.amps(t,devOf(t));if(!a)continue;const [pa,pb,i]=a,na=g(t.id+':'+pa),nb=g(t.id+':'+pb);
  if(na===nM){iM+=i;hM=true}else if(nb===nM){iM-=i;hM=true}if(na===nP){iP-=i;hP=true}else if(nb===nP){iP+=i;hP=true}}
 return hM?iM:hP?iP:0}
const inaAddr=p=>{const a=(p.attrs||{}).addr||'GND,GND',[a1,a0]=a.split(',');return 0x40+4*Math.max(0,INA_A.indexOf(a1))+Math.max(0,INA_A.indexOf(a0))};
const inaMode=st=>st.cfg&7,inaCyc=st=>{const m=inaMode(st),n=INA_AVG[(st.cfg>>9)&7],sh=INA_CT[(st.cfg>>3)&7],bu=INA_CT[(st.cfg>>6)&7];return n*((m&1?sh:0)+(m&2?bu:0))};
// the load current integrated over time (the ticks come at every pin and PWM edge, so a PWM load's current is followed edge by edge): the shunt
// reading is the average over the conversion, as the INA226's integrating converter gives it
function inaAcc(st,t){if(st.iT==null){st.iT=t;return}const dt=t-st.iT;if(dt>0){st.iA+=st.iL*dt;st.iT=t}}
function inaAvg(st,t,cyc){inaAcc(st,t);const S=st.iA,w=st.cT!=null&&t-st.cT<=2*cyc&&t>st.cT?(S-st.cS)/(t-st.cT):st.iL;st.cS=S;st.cT=t;return w}
function inaConv(p,st,t){const m=inaMode(st);
 if(m&1)st.sh=clamp(Math.round(inaAvg(st,t,inaCyc(st))*sv(p,'shunt',0.1)/2.5e-6),-32768,32767)&0xFFFF;
 if(m&2){const v=netVolt(p.id+':VBS');st.bus=clamp(Math.round((v?Math.max(0,v.v):0)/1.25e-3),0,0x7FFF)}
 const shs=st.sh&0x8000?st.sh-0x10000:st.sh;let cur=Math.trunc(shs*st.cal/2048),ovf=false;if(cur>32767||cur<-32768){cur=clamp(cur,-32768,32767);ovf=true}
 st.cur=cur&0xFFFF;let pw=Math.trunc(Math.abs(cur)*st.bus/20000);if(pw>65535){pw=65535;ovf=true}st.pwr=pw;
 st.me=(st.me&~0xC)|0x8|(ovf?4:0);st.n++;inaAlert(p,st)}
function inaCond(st){const e=st.me>>10,L=st.lim,shs=st.sh&0x8000?st.sh-0x10000:st.sh,Ls=L&0x8000?L-0x10000:L;
 if(e&0x20)return shs>Ls;if(e&0x10)return shs<Ls;if(e&0x8)return st.bus>L;if(e&0x4)return st.bus<L;if(e&0x2)return st.pwr>L;return false}
function inaAlert(p,st){const fn=(st.me>>11)&0x1F,lat=st.me&1;if(fn){const c=inaCond(st);if(c)st.me|=0x10;else if(!lat)st.me&=~0x10}
 const act=!!(st.me&0x10)||(!!(st.me&0x400)&&!!(st.me&0x8)),pin=st.me&2?act:!act;   // pin: the open-drain output is released (high) when true
 if(pin!==st.aRel){st.aRel=pin;drvDirty();if(M&&M.setPin)M.setPin()}}
function inaSync(p,st,t){const m=inaMode(st);if(m==0||m==4){st.c0=null;st.trig=null;return}const cyc=inaCyc(st);
 if(m>=5){if(st.c0==null){st.c0=t;st.ck=0;return}const k=Math.floor((t-st.c0)/cyc);if(k>st.ck){st.ck=k;inaConv(p,st,t)}}
 else if(st.trig!=null&&t>=st.trig){st.trig=null;inaConv(p,st,t)}}
const INA_DEF={cfg:0x4127,cal:0,me:0,lim:0};
const inaSpec={name:'INA226 current / power monitor',vmin:2.7,vmax:5.5,vabs:6,pull:10000,maxHz:2.94e6,group:'Sensors',pos:[300,200],evt:1,rhigh:10000,
 attrs:{addr:'GND,GND',shunt:'0.1',extra:'0'},
 state:()=>({...INA_DEF,sh:0,bus:0,cur:0,pwr:0,ptr:0,wb:[],rd:0,c0:null,ck:0,trig:null,n:0,i:0,aRel:true,iA:0,iT:null,iL:0,cS:0,cT:null}),
 links:p=>ACSX===p.id?[]:[['IN+','IN-']],
 match:(p,a)=>a==inaAddr(p)?'x':null,
 start(p,st,rw,t){inaSync(p,st,t);st.wb=[];st.rd=0;return true},
 write(p,st,b,t){inaSync(p,st,t);st.wb.push(b);const w=st.wb;if(w.length==1){st.ptr=b;return true}
  if(w.length==3){const v=(w[1]<<8)|w[2],r=st.ptr;
   if(r==0){if(v&0x8000){Object.assign(st,INA_DEF,{sh:0,bus:0,cur:0,pwr:0,c0:null,trig:null});inaAlert(p,st)}
    else{st.cfg=(v&0x7FFF)|0x4000;st.c0=null;st.trig=null;st.me&=~0x8;const m=inaMode(st);if(m>=1&&m<=3)st.trig=t+inaCyc(st);else if(m>=5){st.c0=t;st.ck=0}}}
   else if(r==5)st.cal=v&0x7FFF;else if(r==6){st.me=(st.me&0x1C)|(v&0xFC03);inaAlert(p,st)}else if(r==7)st.lim=v;   // 01h-04h and FEh-FFh are read-only
   st.wb=[0]}
  return true},
 read(p,st,ack,t){inaSync(p,st,t);const r=st.ptr;let v;
  switch(r){case 0:v=st.cfg;break;case 1:v=st.sh;break;case 2:v=st.bus;break;case 3:v=st.pwr;break;case 4:v=st.cur;break;case 5:v=st.cal;break;
   case 6:v=st.me;if(st.rd&1){st.me&=~0x8;if(!(st.me&1)){if(!inaCond(st))st.me&=~0x10}else st.me&=~0x10;inaAlert(p,st)}break;   // reading 06h clears CVRF (and a latched alert)
   case 7:v=st.lim;break;case 0xFE:v=0x5449;break;case 0xFF:v=0x2260;break;default:v=0xFFFF}
  return (st.rd++&1)?v&255:(v>>8)&255},
 stop(p,st,t){inaSync(p,st,t)},
 drive:(p,st,pin)=>pin=='ALE'&&devPower(p).on&&!st.aRel?0:null,
 tick(p,st,t){inaAcc(st,t);st.i=inaMeasure(p)+sv(p,'extra',0);st.iL=st.i;if(!devPower(p).on)return;inaSync(p,st,t);
  const v=netVolt(p.id+':VBS'),vp=netVolt(p.id+':IN+');if((v&&v.v>36)||(vp&&vp.v>36))mwarn(p,st,'v36','more than 36 V on VBS / IN+: above the INA226\'s 0-36 V range (40 V absolute).');
  if(Math.abs(st.i*sv(p,'shunt',0.1))>0.08192)mwarn(p,st,'fs',(st.i).toFixed(2)+' A through the '+sv(p,'shunt',0.1)+' ohm shunt is '+(st.i*sv(p,'shunt',0.1)*1000).toFixed(0)+' mV, above the ±81.92 mV full scale: the shunt register stops at its end. Use a smaller shunt.')},
 moving:(p,st)=>Math.abs(st.i||0)>0.001,
 ins:p=>`<span>address pads A1, A0</span>${svSel(p,'addr',INA_A.flatMap(a1=>INA_A.map(a0=>[a1+','+a0,'A1 '+a1+', A0 '+a0+' = '+hex2(0x40+4*INA_A.indexOf(a1)+INA_A.indexOf(a0))+'h'])),'GND,GND')}`
  +numIn(p,'shunt','shunt (R100 on the board)',0.001,1,0.001,0.1,'Ω')+numIn(p,'extra','test current added',-10,10,0.001,0,'A')
  +`<span>VCC 3.3-5 V, GND, SCL / SDA (I²C, 40h as delivered). The load current goes in at IN+ and out at IN-; VBS to the bus voltage you want to read (e.g. IN-). Registers are 16 bits, high byte first: write CAL (05h) = 0.00512 / (current LSB x shunt), e.g. 2048 for 25 µA a bit with 0.1 ohm (a 0.8 A range); then read the shunt voltage (01h, 2.5 µV a bit), bus voltage (02h, 1.25 mV a bit), current (04h, x LSB) and power (03h, x 25 LSB). ALE: open-drain alert output (set in 06h).</span>`,
 svg:(p,pw)=>{const st=devOf(p),on=pw&&pw.on,id=p.id,i=run&&M?st.i||0:sv(p,'extra',0),tt=devNow();
  let s=`<defs><linearGradient id="ia${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2d63d6"/><stop offset="1" stop-color="#1c46a8"/></linearGradient></defs>`
   +`<rect x="-14" y="-150" width="168" height="146" rx="3" fill="url(#ia${id})" stroke="#0d2c63" stroke-width="1.2"/>`
   // the four big holes: mounting at the ends, IN- / IN+ for the load wires in the middle (the load current is drawn through them)
   +[[2,-132,'#c9ced4'],[48,-132,'#d9b45c'],[92,-132,'#d9b45c'],[138,-132,'#c9ced4']].map(([x,y,c])=>`<circle cx="${x}" cy="${y}" r="11" fill="${c}"/><circle cx="${x}" cy="${y}" r="6.5" fill="#0e1319"/>`).join('')
   +svTxt(48,-112,'-IN','#eaf2ff',5.6,'middle',1)+svTxt(92,-112,'+IN','#eaf2ff',5.6,'middle',1)
   +`<rect x="44" y="-102" width="52" height="20" rx="1.5" fill="#1d1e21" stroke="#000"/><rect x="44" y="-102" width="7" height="20" fill="#c9ced4"/><rect x="89" y="-102" width="7" height="20" fill="#c9ced4"/>`+svTxt(70,-89,'R100','#e8eef6',7,'middle',1)
   +svChip(8,-74,22,16,'226','',true)+svSmd(36,-72,9,5,'')+svSmd(36,-62,9,5,'')+svSmd(52,-72,9,5,'103')+svSmd(52,-62,9,5,'103')+svSmd(-6,-96,9,5,'','#b99a6a')
   +svTxt(136,-80,'CJMCU','#eaf2ff',6,'middle',1).replace('<text','<text transform="rotate(-90 136 -80)"')
   +svHdrDown([0,20,40,60,80,100,120,140],['IN+','IN-','VBS','ALE','SCL','SDA','GND','VCC'],on?'#eef4fb':'#a9bbd3');
  // the load current: the wires into +IN and out of -IN, dots moving with the current
  s+=`<path d="M92 -143V-176H162M48 -143V-176H-22" fill="none" stroke="#c0281e" stroke-width="2.6"/>`+svTxt(170,-173,'from the supply','#8b929c',5,'start')+svTxt(-28,-173,'to the load','#8b929c',5,'end');
  if(run&&M&&Math.abs(i)>0.001){const k=(tt*Math.min(80,20+Math.abs(i)*30))%14,dir=i>0?1:-1;for(let j=0;j<12;j++){const u=((j*14+dir*k)%168+168)%168;
   const pt=u<70?[162-u,-176]:u<102?[92,-176+(u-70)]:null;if(pt)s+=`<circle cx="${pt[0]}" cy="${pt[1]}" r="1.8" fill="#ffd34a"/>`}}
  const reg=x=>x&0x8000?x-0x10000:x;
  return s+(run&&M&&on?svState(p,70,-188,i.toFixed(3)+' A · shunt '+(reg(st.sh)*0.0025).toFixed(2)+' mV · bus '+(st.bus*0.00125).toFixed(2)+' V'):'')},
 box:[-40,-200,260,212],pins:{'IN+':[0,0],'IN-':[20,0],VBS:[40,0],ALE:[60,0],SCL:[80,0],SDA:[100,0],GND:[120,0],VCC:[140,0]},cat:'INA226 current / voltage / power monitor (I²C)',wk:'board-ina226'};
regSensor('ina226',inaSpec);D.ina226.i2c=1;inaSpec.nobus=0;

// ---------- ZMPT101B mains voltage module (the user's photo: the blue board, the light-blue ZMPT101B transformer "2mA:2mA", the green 2-pole screw
// terminal for the mains, the blue multi-turn trimmer, the LM358, pins VCC OUT GND GND). The mains drives 2 mA through a resistor into the transformer;
// its output current, amplified by the LM358 around VCC / 2, is a sine wave at OUT: VCC / 2 plus a swing in proportion to the mains, set by the trimmer.
// CHECKED 19 Dec 2026: the ZMPT101B transformer's sheet (2 mA : 2 mA, linear 0-1000 V and 0-10 mA, phase shift 20' at most, 4000 V isolation) and the
//   sellers' sheets for the module (up to 250 V AC, 50 / 60 Hz, output a sine wave centred on VCC / 2, gain set by the trimmer; supply given as 5-30 V
//   by some and 3.3-5.5 V by others), and the LM358's sheet (output swings from about 0 V to VCC - 1.5 V). Assumed: the trimmer sets the peak swing at
//   230 V (0.7 V as delivered), in proportion for other voltages; the output stops at 0.02 V and VCC - 1.5 V (the LM358); no phase shift, no noise.
function zmOut(p,t,v){const mains=(p.attrs||{}).mains!='off',U=mains?Math.max(0,sv(p,'volts',230)):0,f=clamp(sv(p,'hz',50),40,70),A=sv(p,'gain',0.7)*U/230;
 const x=v/2+A*Math.sin(2*Math.PI*f*t);return clamp(x,0.02,v-1.5)}
regSensor('zmpt101b',{name:'ZMPT101B mains voltage sensor',vmin:3.0,vmax:30,vabs:32,evt:1,group:'Sensors',pos:[360,200],
 attrs:{volts:'230',hz:'50',gain:'0.7',mains:'on'},
 state:()=>({}),
 links:()=>[['GND','GND2']],
 avolt(p,pin){if(pin!='OUT')return null;const pw=devPower(p);return pw.on?zmOut(p,devNow(),pw.v):null},
 analog(p,pin){return g5an(this.avolt(p,pin))},
 rs:(p,pin)=>pin=='OUT'?100:null,
 act(p,st,a){if(a!='mains')return;const at=(p.attrs=p.attrs||{});at.mains=at.mains=='off'?'on':'off';ver++;rdraw()},
 tick(p,st,t){const pw=devPower(p);if(!pw.on)return;const U=sv(p,'volts',230),A=sv(p,'gain',0.7)*U/230;
  if(pw.v/2+A>pw.v-1.5||pw.v/2-A<0.02)mwarn(p,st,'clip','the swing ('+A.toFixed(2)+' V peak around '+(pw.v/2).toFixed(2)+' V) does not fit between 0 and VCC - 1.5 V (the LM358 cannot go higher): the tops of the sine are cut off. Turn the trimmer down (or power it from 5 V).');
  if(pw.v/2+A>3.3)mwarn(p,st,'adc','OUT goes up to '+(pw.v/2+A).toFixed(2)+' V: an ADC pin reads only up to 3.3 V. Turn the trimmer down so the peaks stay below 3.3 V.');
  if(U>250)mwarn(p,st,'250',U+' V is above the module\'s 250 V.')},
 moving:(p,st)=>(p.attrs||{}).mains!='off'&&devPower(p).on,
 ins:p=>`<button data-sact="mains" class="tb" style="padding:4px 10px">Mains off / on</button>`+numIn(p,'volts','mains voltage',0,300,0.1,230,'V')+numIn(p,'hz','frequency',40,70,0.1,50,'Hz')+numIn(p,'gain','trimmer: peak swing at 230 V',0,2.5,0.01,0.7,'V')
  +`<span>VCC 5 V, GND, OUT to an ADC pin. OUT is a sine wave around VCC / 2 (2.5 V at 5 V) swinging 0.7 V peak at 230 V as set here: sample it fast (e.g. 1000 times a second for 0.1 s), take away the average and work out the RMS; calibrate against a known mains voltage (volts = RMS x 230 / 0.495 here). The mains terminal is dangerous on a real board.</span>`,
 svg:(p,pw)=>{const on=pw&&pw.on,id=p.id,a=p.attrs||{},mains=a.mains!='off',tt=devNow(),U=sv(p,'volts',230),v=pw&&pw.v?pw.v:5;
  let s=`<defs><linearGradient id="zm${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2d63d6"/><stop offset="1" stop-color="#1c46a8"/></linearGradient></defs>`
   +`<rect x="-206" y="-18" width="200" height="96" rx="3" fill="url(#zm${id})" stroke="#0d2c63" stroke-width="1.2"/>`
   // the green mains terminal on the left, the transformer, the trimmer, the LM358, the header on the right
   +svTerm(-202,4,2,22,40).replace(/<rect([^>]*)\/>/,'<rect$1/>')+`<path d="M-202 4v40" stroke="#0d6a33"/>`
   +`<rect x="-150" y="-8" width="72" height="76" rx="4" fill="#7fc4e8" stroke="#3d8ab3"/><rect x="-146" y="-4" width="64" height="68" rx="3" fill="#94d0ef"/>`
   +svTxt(-114,22,'ZMPT101B','#1d4e6b',6.4,'middle',1)+svTxt(-114,34,'2mA:2mA','#1d4e6b',5.4)
   +`<rect x="-68" y="-6" width="16" height="40" rx="2" fill="#2f6fe0" stroke="#173f8c"/><circle cx="-60" cy="2" r="4" fill="#d9b45c"/>`
   +svChip(-48,36,24,16,'358','',true)+svSmd(-46,-6,10,5,'')+svSmd(-46,6,10,5,'')+svSmd(-46,18,10,5,'','#b99a6a')
   +`<rect x="-14" y="-10" width="14" height="80" rx="1" fill="#141518"/>`+['VCC','OUT','GND','GND'].map((n,i)=>`<rect x="-3" y="${i*20-1.2}" width="9" height="2.4" fill="#c9cdd2"/>`+svTxt(-18,i*20+2,n,on?'#eef4fb':'#a9bbd3',5,'end',1)).join('')
   // the mains wires to the terminal, a small scope trace of OUT
   +`<path d="M-191 4V-40H-240" fill="none" stroke="${mains?'#7a4a24':'#9aa1a8'}" stroke-width="2.4"/><path d="M-169 4V-28H-240" fill="none" stroke="${mains?'#1d5fd6':'#9aa1a8'}" stroke-width="2.4"/>`
   +`<circle cx="-252" cy="-34" r="12" fill="#f4f3ef" stroke="#7d858d"/>`+svTxt(-252,-30,'~','#3c4148',10,'middle',1)+svTxt(-252,-14,mains?U+' V':'off','#8b929c',5.4)
   +`<rect x="-120" y="-92" width="110" height="60" rx="4" fill="#0f141b" stroke="#2c3038"/><path d="M-120 -62h110" stroke="#2c3038"/>`;
  if(on){const f=clamp(sv(p,'hz',50),40,70),pts=[];for(let k=0;k<=60;k++){const tk=tt+(k-60)/60*2/f,y=zmOut(p,run&&M?tk:k/60*2/f,v);pts.push(((-118+k*106/60)).toFixed(1)+' '+(-62-(y-v/2)*22).toFixed(1))}
   s+=`<path d="M${pts.join('L')}" fill="none" stroke="#58d68d" stroke-width="1.4"/>`+svTxt(-114,-84,'OUT','#8a96a6',4.6,'start')}
  return s+(run&&M&&on?svState(p,-106,-104,(mains?U+' V '+sv(p,'hz',50)+' Hz':'mains off')+' · OUT '+(v/2).toFixed(2)+' ±'+(mains?sv(p,'gain',0.7)*U/230:0).toFixed(2)+' V'):'')},
 box:[-268,-116,280,200],pins:{VCC:[0,0],OUT:[0,20],GND:[0,40],GND2:[0,60]},cat:'ZMPT101B mains voltage sensor (analog)',wk:'board-zmpt101b'});

// ================= motor speed and angle =================
// ---------- AS5600 magnetic angle sensor (the user's photo: the small white square board with four holes, the AS5600 in the middle, C1 C2 R1 / R2 R3
// R4, pins VCC OUT GND on one side and DIR SCL SDA GPO on the other, and the round magnet). A diametric magnet over the chip gives the angle as 12 bits:
// over I2C (address 36h) and on OUT as a voltage or a PWM signal.
// CHECKED 19 Dec 2026 against the AS5600 data sheet (ams, v1-06): address 36h; registers 00h ZMCO, 01h-02h ZPOS, 03h-04h MPOS, 05h-06h MANG, 07h-08h
//   CONF (PM 1:0, HYST 3:2, OUTS 5:4 = 00 analog 0-100 %, 01 analog 10-90 %, 10 PWM; PWMF 7:6 = 115 / 230 / 460 / 920 Hz; SF 9:8; FTH 12:10; WD 13),
//   0Bh STATUS (MD bit 5 magnet detected, ML bit 4 too weak, MH bit 3 too strong), 0Ch-0Dh RAW ANGLE, 0Eh-0Fh ANGLE, 1Ah AGC (0-255 at 5 V, 0-128 at
//   3.3 V), 1Bh-1Ch MAGNITUDE, FFh BURN (80h burn angle, at most 3 times, 40h burn setting); reading RAW ANGLE, ANGLE or MAGNITUDE from its high byte
//   does not move the pointer on: the next read starts there again; DIR to GND = values increase clockwise, to VDD = anticlockwise; the PWM frame is
//   4351 clock periods (128 high, then the angle, then the rest low); Bz 30-90 mT; I2C up to 1 MHz; power-up 10 ms; VDD3V3 3.0-3.6 V in 3.3 V mode.
//   The sellers' page for the white board: VCC 3.3 V, DIR must not be left open, GPO is the program option pin. Assumed: the board runs from 3.3 V
//   (on 5 V it warns; the chip's 5 V input allows 6.1 V, so it is not destroyed); R1 / R2 are 4.7 k pull-ups on SCL / SDA; the field falls with the
//   air gap as 160 mT x e^(-0.55 x gap in mm) (about 90 mT at 1 mm, 30 mT at 3 mm); MD when above 15 mT; the AGC and MAGNITUDE scale with the field; no
//   filter delay; the angle has no noise.
const AS={addr:0x36};
function asField(p){return 160*Math.exp(-0.55*Math.max(0,sv(p,'gap',2)))}
function asRaw(p,st){const a=encDeg(p,st),d=st.dir;   // DIR's level is kept by the tick (asking the nets here would loop: OUT is read while the nets are made)
 let r=Math.round((((a.deg%360)+360)%360)/360*4096)&4095;if(d===1)r=(4096-r)&4095;return r}
function asAngle(p,st,raw){const z=st.reg[1]<<8|st.reg[2],mp=st.reg[3]<<8|st.reg[4],ma=st.reg[5]<<8|st.reg[6],rel=(raw-z+4096)&4095;
 const rng=ma?ma&4095:mp?(mp-z+4096)&4095:0;if(!rng)return rel;if(rel<=rng)return Math.min(4095,Math.round(rel/rng*4095));return rel<rng+(4096-rng)/2?4095:0}
function asStatus(p){const B=asField(p);return (B>=15?0x20:0)|(B<30?0x10:0)|(B>90?0x08:0)}
function asRegs(p,st){const raw=asRaw(p,st),ang=asAngle(p,st,raw),B=asField(p),agc=Math.round(clamp((90-B)/60,0,1)*128),mag=Math.round(1800*Math.min(1,B/30));
 const r=st.reg.slice();r[0x0B]=asStatus(p);r[0x0C]=raw>>8;r[0x0D]=raw&255;r[0x0E]=ang>>8;r[0x0F]=ang&255;r[0x1A]=agc;r[0x1B]=mag>>8;r[0x1C]=mag&255;return{r,raw,ang}}
const asOuts=st=>(st.reg[8]>>4)&3;
// the PWM output: one frame of 4351 clocks at a time, high for 128 + the angle
function asPwm(p,st,tok){if(st.ptok!==tok)return;if(!M||!run||!devPower(p).on||asOuts(st)!=2){st.pwmOn=false;st.ph=0;drvDirty();return}
 const f=[115,230,460,920][(st.reg[8]>>6)&3],T=1/f,ang=asStatus(p)&0x20?asRegs(p,st).ang:-128;st.pwmOn=true;
 st.ph=ang>-128?1:0;drvDirty();const hi=T*(128+ang)/4351;if(hi>0)sAt(hi*1e6,()=>{if(st.ptok===tok){st.ph=0;drvDirty()}});sAt(T*1e6,()=>asPwm(p,st,tok))}
const asSpec={name:'AS5600 magnetic angle sensor',vmin:3.0,vmax:3.6,vabs:6.1,pull:4700,maxHz:1e6,group:'Sensors',pos:[340,220],evt:1,
 attrs:{src:'auto',rpm:'60',gap:'2'},
 state:()=>({dir:null,reg:new Array(256).fill(0),ptr:0,sp:null,fresh:0,hdeg:0,ht:null,ptok:0,pwmOn:false,ph:0,burns:0}),
 match:(p,a)=>a==AS.addr?'x':null,
 start(p,st,rw,t){st.dir=g5pin(p.id+':DIR');st.fresh=rw?0:1;if(rw&&st.sp!=null)st.ptr=st.sp;return true},   // a read from RAW ANGLE / ANGLE / MAGNITUDE starts there again
 write(p,st,b,t){if(st.fresh){st.fresh=0;st.ptr=b;st.sp=[0x0C,0x0E,0x1B].includes(b)?b:null;return true}const r=st.ptr;
  if(r>=1&&r<=8){const m=[0,0x0F,0xFF,0x0F,0xFF,0x0F,0xFF,0x3F,0xFF][r];st.reg[r]=b&m;if(r==8||r==7){st.ptok++;asPwm(p,st,st.ptok)}}
  else if(r==0xFF){if(b==0x80){if(st.reg[0]>=3||!(asStatus(p)&0x20))mwarn(p,st,'burn','BURN_ANGLE refused: '+(st.reg[0]>=3?'it can be burnt only 3 times (ZMCO = 3)':'no magnet detected (MD = 0)')+'.');else st.reg[0]++}
   else if(b==0x40){if(st.reg[0]!=0)mwarn(p,st,'burns','BURN_SETTING is allowed only once and before any BURN_ANGLE.');}}
  st.ptr=(st.ptr+1)&255;return true},
 read(p,st,ack,t){const R=asRegs(p,st).r,v=R[st.ptr]&255;st.ptr=(st.ptr+1)&255;return v},
 stop(){},
 avolt(p,pin){if(pin!='OUT')return null;const pw=devPower(p),st=devOf(p);if(!pw.on||asOuts(st)==2)return null;const a=asRegs(p,st).ang/4096;return asOuts(st)==1?pw.v*(0.1+0.8*a):pw.v*a},
 analog(p,pin){return g5an(this.avolt(p,pin))},
 rs:(p,pin)=>pin=='OUT'?100:null,
 drive:(p,st,pin)=>pin=='OUT'&&devPower(p).on&&asOuts(st)==2?st.ph:null,
 tick(p,st,t){const pw=devPower(p);if(!pw.on)return;encDeg(p,st);const dr=g5pin(p.id+':DIR');if(dr!==st.dir){st.dir=dr;drvDirty()}
  if(pw.v>3.6)mwarn(p,st,'5v','this board runs from 3.3 V (its 3.3 V and 5 V inputs are joined): power it from 3.3 V.');
  if(M&&run&&t>0.02&&st.dir==null)mwarn(p,st,'dir','DIR is not connected: the direction is undefined on a real board (it must not be left open). Wire DIR to GND (angle increases clockwise) or to VCC (anticlockwise).');
  const B=asField(p);if(B<30)mwarn(p,st,'weak','the magnet is '+sv(p,'gap',2)+' mm away: the field ('+B.toFixed(0)+' mT) is below 30 mT, too weak (ML = 1); keep it 0.5-3 mm above the chip.');
  if(B>90)mwarn(p,st,'strong','the magnet is very close: the field ('+B.toFixed(0)+' mT) is above 90 mT, too strong (MH = 1).');
  if(asOuts(st)==2&&!st.pwmOn){st.ptok++;asPwm(p,st,st.ptok)}},
 act(p,st,a){const d=a=='cw'?15:a=='ccw'?-15:0;if(!d)return;if(encMot(p)){log(I2CD[p.type].name+': its magnet turns with the DC motor (set "shaft" to "turned at the speed below" to turn it by hand)');return}encDeg(p,st);st.hdeg+=d;ver++;rdraw()},
 moving:(p,st)=>Math.abs(encDeg(p,st).rpm)>0.01,
 ins:p=>g5ShaftIns(p)+`<button data-sact="cw" class="tb" style="padding:4px 10px">Turn 15° clockwise</button><button data-sact="ccw" class="tb" style="padding:4px 10px">Turn 15° back</button>`+numIn(p,'gap','magnet above the chip',0.2,8,0.1,2,'mm')
  +`<span>VCC 3.3 V, GND, SCL / SDA (I²C address 36h), DIR to GND (angle grows clockwise) or VCC - never open. Read RAW ANGLE (0Ch-0Dh) or ANGLE (0Eh-0Fh): 12 bits, 4096 a turn (degrees = value x 360 / 4096). STATUS (0Bh): MD = magnet seen, ML = too weak, MH = too strong; keep the magnet 0.5-3 mm above the chip. OUT gives the angle as 0-3.3 V (or PWM, set in CONF).</span>`,
 svg:(p,pw)=>{const st=devOf(p),on=pw&&pw.on,id=p.id,a=run&&M?encDeg(p,st):{deg:st.hdeg||0,rpm:0},th=a.deg*Math.PI/180,R=run&&M&&on?asRegs(p,st):null,gap=clamp(sv(p,'gap',2),0.2,8);
  const hole=(x,y)=>`<circle cx="${x}" cy="${y}" r="7" fill="#e8e8e4" stroke="#b9b9b2"/><circle cx="${x}" cy="${y}" r="4.2" fill="#2a2b2f"/>`;
  let s=`<rect x="-20" y="-20" width="140" height="120" rx="6" fill="#f4f4f0" stroke="#b9b9b2" stroke-width="1.2"/>`+hole(-6,-6)+hole(106,-6)+hole(-6,86)+hole(106,86)
   +[0,20,40].map((y,i)=>`<circle cx="0" cy="${y+10}" r="4.6" fill="#d9b45c"/><circle cx="0" cy="${y+10}" r="2.2" fill="#2a2b2f"/>`+svTxt(10,y+12,['VCC','OUT','GND'][i],'#3c4148',5,'start',1)).join('')
   +[0,20,40,60].map((y,i)=>`<circle cx="100" cy="${y}" r="4.6" fill="#d9b45c"/><circle cx="100" cy="${y}" r="2.2" fill="#2a2b2f"/>`+svTxt(90,y+2,['DIR','SCL','SDA','GPO'][i],'#3c4148',5,'end',1)).join('')
   +svChip(38,22,24,20,'','',true)+svTxt(50,34,'AS5600','#c4c8d0',3.8)
   +svSmd(34,4,8,4,'','#b99a6a')+svTxt(38,2,'C1','#3c4148',3.6)+svSmd(48,4,8,4,'','#b99a6a')+svTxt(52,2,'C2','#3c4148',3.6)+svSmd(62,4,8,4,'')+svTxt(66,2,'R1','#3c4148',3.6)
   +svSmd(34,56,8,4,'')+svTxt(38,66,'R3','#3c4148',3.6)+svSmd(48,56,8,4,'')+svTxt(52,66,'R2','#3c4148',3.6)+svSmd(62,56,8,4,'')+svTxt(66,66,'R4','#3c4148',3.6);
  // the magnet above the chip (drawn beside it, seen from the top): north / south halves turning with the shaft
  const mx=50,my=-62,r=18,c=Math.cos(th),sn=Math.sin(th);
  s+=`<path d="M50 22V${my+r}" stroke="#8b929c" stroke-width=".8" stroke-dasharray="2 2"/>`+svTxt(58,-30,gap+' mm','#8b929c',4.6,'start')
   +`<circle cx="${mx}" cy="${my}" r="${r+3}" fill="#c9ced4" stroke="#7d858d"/>`
   +`<path d="M${(mx-r*sn).toFixed(1)} ${(my-r*c).toFixed(1)}A${r} ${r} 0 0 1 ${(mx+r*sn).toFixed(1)} ${(my+r*c).toFixed(1)}z" fill="#d23b2e"/><path d="M${(mx+r*sn).toFixed(1)} ${(my+r*c).toFixed(1)}A${r} ${r} 0 0 1 ${(mx-r*sn).toFixed(1)} ${(my-r*c).toFixed(1)}z" fill="#2f6fd6"/>`
   +svTxt(mx+9*c,my+9*sn+2,'N','#fff',6,'middle',1)+svTxt(mx-9*c,my-9*sn+2,'S','#fff',6,'middle',1);
  return s+(R?svState(p,50,-96,'angle '+(R.ang*360/4096).toFixed(1)+'° · raw '+R.raw+(R.r[0x0B]&0x20?'':' · no magnet')):'')},
 box:[-24,-108,148,212],pins:{VCC:[0,10],OUT:[0,30],GND:[0,50],DIR:[100,0],SCL:[100,20],SDA:[100,40],GPO:[100,60]},cat:'AS5600 magnetic angle sensor (I²C + analog / PWM)',wk:'board-as5600'};
regSensor('as5600',asSpec);D.as5600.i2c=1;asSpec.nobus=0;

// ---------- A3144 hall switch on its black KY-003 board (the user's photo: the A3144 standing up "44E", an LED with its resistor, the 3-pin header
// S, +, -). A south pole near the branded face switches the output LOW (open collector, the board's pull-up gives the HIGH; the LED lights); it lets
// go when the field falls below the release point. A north pole does nothing (unipolar).
// CHECKED 19 Dec 2026 against the A3141-A3144 data sheet (Allegro 27621): supply 4.5-24 V (28 V absolute); open-collector output, 25 mA, saturation
//   175-400 mV at 20 mA; operate point BOP 70-350 G, release BRP 50-330 G, hysteresis at least 20 G (A3144); output rise 0.04 µs, fall 0.18 µs;
//   the output switches LOW when the field exceeds BOP. Assumed: BOP 200 G and BRP 150 G (inside the sheet's ranges); a 5 mm neodymium magnet giving
//   3000 x (5 / (5 + d))³ gauss at d mm (so it switches at about 7.3 mm and lets go at 8.6 mm); the board's pull-up 10 k to VCC; below 4.5 V the
//   chip is not powered (its output stays released). On the motor the magnet sits on a disc of 15 mm radius passing the sensor at the set gap: one
//   LOW pulse a turn.
const HALL={bop:200,brp:150};
const hallB=d=>3000*Math.pow(5/(5+Math.max(0,d)),3);
function hallWin(p){const g=Math.max(0,sv(p,'gap',3)),R=Math.max(1,sv(p,'radius',15)),dop=5*Math.cbrt(3000/HALL.bop)-5,drl=5*Math.cbrt(3000/HALL.brp)-5;
 const ang=d=>d<=g?0:2*Math.asin(Math.min(1,Math.sqrt(d*d-g*g)/(2*R)))*180/Math.PI;return{op:g<dop?ang(dop):-1,rl:g<drl?ang(drl):-1,g,R}}
// the switch state on the turning disc: f(deg, dir, st) for g5shaft; v = true while operated (output LOW)
function hallF(p){const w=hallWin(p),S=(p.attrs||{}).pole!='N';
 return (deg,dir,st)=>{if(!S||w.op<0)return{v:false,dd:360};const phi=((deg+dir*1e-6)%360+540)%360-180,B=hallB(Math.sqrt(w.g*w.g+Math.pow(2*w.R*Math.sin(phi*Math.PI/360),2)));
  let on=!!st.v;if(!on&&B>=HALL.bop)on=true;else if(on&&B<HALL.brp)on=false;
  const tgt=on?dir*w.rl:-dir*w.op,dd=dir>0?((tgt-phi)%360+360)%360:((phi-tgt)%360+360)%360;return{v:on,dd:dd||360}}}
const hallMode=p=>{const a=(p.attrs||{}).src||'auto';return a=='still'?'still':a=='hand'||pFirst('dcmotor')?'disc':'still'};
regSensor('a3144',{name:'A3144 hall switch (KY-003)',vmin:4.5,vmax:24,vabs:28,rhigh:10000,evt:1,group:'Sensors',pos:[400,200],
 attrs:{src:'auto',rpm:'60',gap:'3',radius:'15',pole:'S',dist:'20'},
 state:()=>({v:false,tok:0,live:false,hdeg:0,ht:null}),
 drive:(p,st,pin)=>{if(pin!='S')return null;const pw=devPower(p);if(!pw.gnd||pw.v<=0)return null;return pw.on&&st.v?0:1},
 tick(p,st,t){const pw=devPower(p);if(pw.gnd&&pw.v>0&&pw.v<4.5)mwarn(p,st,'v','its supply is '+fmtV(pw.v)+' V: the A3144 needs 4.5-24 V (5 V), below that it does not switch. Its output is pulled up to the same supply, so on 5 V it gives 5 V: use a 5 V tolerant pin.');
  if(!pw.on)return;
  if(hallMode(p)=='still'){const S=(p.attrs||{}).pole!='N',B=S?hallB(sv(p,'dist',20)):0,on=st.v?B>=HALL.brp:B>=HALL.bop;if(on!==st.v){st.v=on;drvDirty();if(M&&M.setPin)M.setPin()}return}
  g5shaftTick(p,st,hallF(p))},
 act(p,st,a){if(a!='magnet')return;const at=(p.attrs=p.attrs||{});at.src='still';at.dist=sv(p,'dist',20)>8?'3':'20';ver++;if(M&&M.setPin)M.setPin();rdraw()},
 moving:(p,st)=>hallMode(p)=='disc'&&st.live,
 ins:p=>`<button data-sact="magnet" class="tb" style="padding:4px 10px">Bring / take away the magnet</button><span>magnet</span>${svSel(p,'src',[['auto','on the DC motor\'s disc (when there is one)'],['hand','on a disc turned at the speed below'],['still','held still at the distance below']],'auto')}`
  +numIn(p,'rpm','disc speed (+ clockwise)',-6000,6000,1,60,'r/min')+numIn(p,'gap','gap at the closest point',0.5,20,0.1,3,'mm')+numIn(p,'radius','disc radius',2,100,1,15,'mm')+numIn(p,'dist','held magnet: distance',0,100,0.5,20,'mm')
  +`<span>pole facing the sensor</span>${svSel(p,'pole',[['S','south'],['N','north (it does not switch)']],'S')}`
  +`<span>S (signal) to a pin, + to 5 V (4.5-24 V), - to GND. S is HIGH (pulled up to VCC) and goes LOW while a south pole is close (about 7 mm for a small magnet; it lets go at about 8.6 mm). On a disc: one LOW pulse a turn, so r/min = 60 / the time between falling edges. On 5 V the HIGH is 5 V: use a 5 V tolerant pin (FT on the Blue Pill).</span>`,
 svg:(p,pw)=>{const st=devOf(p),on=pw&&pw.on,id=p.id,lit=on&&st.v&&run&&M,mode=hallMode(p),a=run&&M&&mode=='disc'?encDeg(p,st):{deg:st.hdeg||0};
  let s=`<rect x="-14" y="-100" width="68" height="96" rx="4" fill="#17181b" stroke="#000" stroke-width="1.2"/>`+[[-4,-90],[44,-90]].map(([x,y])=>`<circle cx="${x}" cy="${y}" r="4.6" fill="#d9b45c"/><circle cx="${x}" cy="${y}" r="2.4" fill="#0e1319"/>`).join('')
   // the A3144 standing up at the top edge: legs, the flat face with "44E"
   +`<path d="M14 -100v-16M20 -100v-16M26 -100v-16" stroke="#c2c6cc" stroke-width="1.6"/><path d="M10 -116h20v-14l-3 -4h-14l-3 4z" fill="#1d1e21" stroke="#000"/>`+svTxt(20,-122,'44E','#9aa0a8',4.4,'middle',1)+svTxt(20,-117,'402','#9aa0a8',3.4)
   +svLed(4,-56,lit,'#ff3b30')+svSmd(22,-60,12,6,'')+svTxt(28,-66,'R1','#e8eef6',4)
   +svHdrDown([0,20,40],['S','+','-'],on?'#eef4fb':'#a9bbd3');
  if(mode=='disc'){const th=a.deg*Math.PI/180,cx=20,cy=-190,R=42,mx=cx+R*Math.sin(th),my=cy+R*Math.cos(th)*0.9;
   s+=`<ellipse cx="${cx}" cy="${cy}" rx="${R+8}" ry="${(R+8)*0.9}" fill="#c9ced4" stroke="#7d858d"/><circle cx="${cx}" cy="${cy}" r="5" fill="#5a6068"/>`
    +`<rect x="${(mx-7).toFixed(1)}" y="${(my-5).toFixed(1)}" width="14" height="10" rx="2" fill="${(p.attrs||{}).pole=='N'?'#2f6fd6':'#d23b2e'}" stroke="#333"/>`}
  else{const d=clamp(sv(p,'dist',20),0,100),y=-140-d*2.2;
   s+=`<rect x="6" y="${(y-14).toFixed(1)}" width="28" height="14" rx="2" fill="#d23b2e"/><rect x="6" y="${(y-28).toFixed(1)}" width="28" height="14" rx="2" fill="#2f6fd6"/>`
    +svTxt(20,y-4,(p.attrs||{}).pole=='N'?'N':'S','#fff',6,'middle',1).replace(/>S</,'>S<')+svTxt(20,y-18,(p.attrs||{}).pole=='N'?'S':'N','#fff',6,'middle',1)+svTxt(40,y-8,d+' mm','#8b929c',4.6,'start')}
  return s+(run&&M&&on?svState(p,20,-262,'S '+(st.v?'LOW (magnet)':'HIGH')):'')},
 box:[-40,-274,120,286],pins:{S:[0,0],VCC:[20,0],GND:[40,0]},cat:'A3144 hall switch (KY-003 board)',wk:'board-a3144'});

// ---------- slotted optical speed sensor (the user's photo: the blue LM393 board, the black slotted opto-coupler at its end, two LEDs, pins VCC GND
// D0 A0). An IR LED shines across the 5 mm slot at a photo-transistor; a slotted disc on the shaft cuts the beam. D0 (the LM393's output) is HIGH while
// the beam is blocked and LOW while it passes (the LED lights while LOW); A0 is the photo-transistor's collector.
// CHECKED 19 Dec 2026: no maker data sheet; the sellers' sheets (Robu, Handsontec, Spotpear): 3.3-5 V, slot 5 mm, LM393 comparator, D0 HIGH when
//   blocked, LOW when not, the output LED on while LOW, more than 15 mA drive; A0 = the opto-coupler's collector (some sellers: A0 not connected on
//   their boards). Assumed: the disc has 20 slots (set here) as wide as the bars between them, so 20 pulses a turn; clean edges (no chatter); D0 has a
//   10 k pull-up; A0 about 0.2 V when the beam passes and VCC when blocked, through 10 k.
function soF(p){const N=Math.max(1,Math.round(sv(p,'slots',20))),s=180/N;
 return (deg,dir)=>{const x=(deg+dir*1e-6)/s,k=Math.floor(x),fr=x-k;return{v:((k%2)+2)%2==1,dd:(dir>0?1-fr:fr)*s||s}}}
regSensor('slotopt',{name:'Slotted optical speed sensor',vmin:3.0,vmax:5.5,vabs:6,rhigh:10000,evt:1,group:'Sensors',pos:[400,200],
 attrs:{src:'auto',rpm:'60',slots:'20'},
 state:()=>({v:false,tok:0,live:false,hdeg:0,ht:null}),
 drive:(p,st,pin)=>pin=='D0'&&devPower(p).on?(st.v?1:0):null,
 avolt(p,pin){if(pin!='A0')return null;const pw=devPower(p);return pw.on?(devOf(p).v?pw.v:0.2):null},
 analog(p,pin){return g5an(this.avolt(p,pin))},
 rs:(p,pin)=>pin=='A0'?10000:null,
 tick(p,st,t){g5shaftTick(p,st,soF(p))},
 act(p,st,a){if(a!='step')return;if(encMot(p)){log(I2CD[p.type].name+': its disc turns with the DC motor');return}encDeg(p,st);st.hdeg+=180/Math.max(1,Math.round(sv(p,'slots',20)));const r=soF(p)(st.hdeg,1,st);if(r.v!==st.v){st.v=r.v;drvDirty();if(M&&M.setPin)M.setPin()}ver++;rdraw()},
 moving:(p,st)=>st.live,
 ins:p=>g5ShaftIns(p)+numIn(p,'slots','slots in the disc',1,100,1,20,'')+`<button data-sact="step" class="tb" style="padding:4px 10px">Turn the disc half a slot</button>`
  +`<span>VCC 3.3-5 V, GND, D0 to a pin (a timer input to count pulses), A0 analog (not wired on every board). D0 is HIGH while a bar of the disc blocks the slot and LOW while light passes (the LED lights): 20 pulses a turn with a 20-slot disc, so r/min = pulses a second x 60 / 20.</span>`,
 svg:(p,pw)=>{const st=devOf(p),on=pw&&pw.on,id=p.id,a=run&&M?encDeg(p,st):{deg:st.hdeg||0},N=Math.max(1,Math.round(sv(p,'slots',20))),lit=on&&run&&M&&!st.v;
  let s=`<rect x="6" y="-14" width="150" height="88" rx="4" fill="#2a63b8" stroke="#0d2c63" stroke-width="1.2"/><circle cx="84" cy="30" r="5.5" fill="#d9b45c"/><circle cx="84" cy="30" r="3" fill="#0e1319"/>`
   +`<rect x="-6" y="-8" width="12" height="76" rx="1" fill="#141518"/>`+['VCC','GND','D0','A0'].map((n,i)=>`<rect x="-14" y="${i*20-1.2}" width="20" height="2.4" fill="#c9cdd2"/>`+svTxt(14,i*20+2,n,on?'#eef4fb':'#a9bbd3',5,'start',1)).join('')
   +svChip(40,-4,24,16,'393','',true)+svSmd(70,-6,9,5,'')+svSmd(70,4,9,5,'')+svSmd(40,48,9,5,'')+svSmd(54,48,9,5,'')+svSmd(96,52,9,5,'')
   +svLed(102,-4,on,'#ff3b30')+svLed(102,10,lit,'#3dff6e')
   // the disc on the shaft, seen face-on to the right: its rim runs through the slot; its bars and slots go round as it turns
   +(()=>{const cx=210,cy=28,R=70,ph=((a.deg%360)+360)%360;let d=`<circle cx="${cx}" cy="${cy}" r="${R}" fill="#c9ced4" fill-opacity=".9" stroke="#7d858d"/><circle cx="${cx}" cy="${cy}" r="${R-14}" fill="#dfe3e7" stroke="#9aa1a8"/><circle cx="${cx}" cy="${cy}" r="6" fill="#5a6068"/>`;
     for(let k=0;k<N*2;k+=2){const a0=(k*180/N-ph)*Math.PI/180,a1=((k+1)*180/N-ph)*Math.PI/180,P=(r,u)=>(cx+r*Math.cos(u)).toFixed(1)+' '+(cy+r*Math.sin(u)).toFixed(1);
      d+=`<path d="M${P(R-1,a0)}A${R-1} ${R-1} 0 0 1 ${P(R-1,a1)}L${P(R-12,a1)}A${R-12} ${R-12} 0 0 0 ${P(R-12,a0)}z" fill="#f3f4f6" stroke="#9aa1a8" stroke-width=".6"/>`}return d})()
   // the slotted opto-coupler: two black towers with the slot between them (the IR beam across it, red while it passes)
   +`<rect x="118" y="-22" width="34" height="34" rx="1.5" fill="#26272b" stroke="#000"/><rect x="118" y="44" width="34" height="34" rx="1.5" fill="#26272b" stroke="#000"/>`
   +(on&&run&&M?`<path d="M140 12v32" stroke="#ff5a4a" stroke-width="2" opacity="${st.v?0.15:0.9}"/>`:'');
  return s+(run&&M&&on?svState(p,90,-34,'D0 '+(st.v?'HIGH (blocked)':'LOW (light)')+' · '+Math.abs(encDeg(p,st).rpm).toFixed(0)+' r/min'):'')},
 box:[-18,-46,304,148],pins:{VCC:[-14,0],GND:[-14,20],D0:[-14,40],A0:[-14,60]},cat:'Slotted optical speed sensor (LM393, with a slotted disc)',wk:'board-speed-sensor'});

// ================= door and distance =================
// ---------- reed switch module (the user's photo: the blue LM393 board with the glass reed switch on its legs at one end, a trimmer, power and DO
// LEDs, pins VCC GND DO). A magnet near the reed closes it; the comparator turns that into DO LOW (the DO LED lights).
// CHECKED 19 Dec 2026: no maker data sheet for the module; the sellers' sheets: 3.3-5 V, LM393, DO LOW when a magnet is near, LED on; the reed switches
//   of that size (e.g. 2 x 14 mm glass reeds): operate time about 0.5 ms including bounce, contact bounce about 0.1-0.3 ms. Assumed: the magnet closes
//   it from 12 mm and it opens again beyond 16 mm (a small magnet; set here); the contact bounces 3 times within 0.3 ms when it closes (the comparator
//   passes that on: debounce it); DO has a 10 k pull-up.
function reedSet(p,st,closed){if(closed===st.cl)return;st.cl=closed;const tok=++st.tok,set=v=>()=>{if(st.tok===tok){st.ct=v;drvDirty()}};
 if(!closed||!M||!run){st.ct=closed;drvDirty();if(M&&M.setPin)M.setPin();rdraw();return}
 st.ct=true;drvDirty();if(M.setPin)M.setPin();[[60,false],[110,true],[170,false],[210,true],[260,false],[300,true]].forEach(([us,v])=>sAt(us,set(v)));rdraw()}
regSensor('reedmod',{name:'Reed switch module',vmin:3.0,vmax:5.5,vabs:6,rhigh:10000,evt:1,group:'Sensors',pos:[400,160],
 attrs:{dist:'30',on:'12',off:'16'},
 state:()=>({cl:null,ct:false,tok:0}),
 drive:(p,st,pin)=>pin=='DO'&&devPower(p).on?(st.ct?0:1):null,
 tick(p,st,t){const d=sv(p,'dist',30),c=st.cl?d<=sv(p,'off',16):d<=sv(p,'on',12);reedSet(p,st,c)},
 act(p,st,a){if(a!='magnet')return;const at=(p.attrs=p.attrs||{});at.dist=sv(p,'dist',30)>sv(p,'on',12)?'5':'30';ver++;reedSet(p,st,sv(p,'dist',30)<=sv(p,'on',12))},
 moving:()=>false,
 ins:p=>`<button data-sact="magnet" class="tb" style="padding:4px 10px">Bring / take away the magnet (door shut / open)</button>`+numIn(p,'dist','magnet distance',0,100,0.5,30,'mm')
  +numIn(p,'on','closes within',1,50,0.5,12,'mm')+numIn(p,'off','opens again beyond',1,60,0.5,16,'mm')
  +`<span>VCC 3.3-5 V, GND, DO to a pin. DO is LOW (LED on) while the magnet is near (door shut), HIGH when it is away. When the reed closes its contacts bounce for about 0.3 ms: count a change only when it lasts (e.g. 20 ms).</span>`,
 svg:(p,pw)=>{const st=devOf(p),on=pw&&pw.on,id=p.id,cl=!!st.ct&&on,d=clamp(sv(p,'dist',30),0,100);
  let s=`<rect x="-16" y="-6" width="76" height="150" rx="4" fill="#2a63b8" stroke="#0d2c63" stroke-width="1.2"/>`
   +[0,20,40].map(x=>`<rect x="${x-1.2}" y="-18" width="2.4" height="20" fill="#c9cdd2"/>`).join('')+`<rect x="-8" y="-2" width="56" height="10" rx="1" fill="#141518"/>`
   +svTxt(0,20,'VCC','#eef4fb',4.6,'middle',1)+svTxt(20,20,'GND','#eef4fb',4.6,'middle',1)+svTxt(40,20,'DO','#eef4fb',4.6,'middle',1)
   +svLed(-6,34,on,'#ff3b30')+svLed(50,34,cl,'#3dff6e')+`<circle cx="22" cy="40" r="6" fill="#d9b45c"/><circle cx="22" cy="40" r="3.2" fill="#0e1319"/>`
   +`<rect x="-8" y="56" width="22" height="22" rx="2" fill="#2f6fe0" stroke="#173f8c"/><circle cx="3" cy="67" r="7.5" fill="#f2f2f0" stroke="#9a9a9a"/><path d="M-1.5 67h9M3 62.5v9" stroke="#8a8a8a" stroke-width="1.8"/>`
   +svChip(22,58,24,16,'393','',true)+svSmd(-8,88,9,5,'')+svSmd(8,88,9,5,'')+svSmd(28,88,9,5,'')+svSmd(-8,104,9,5,'')+svSmd(28,104,9,5,'')
   // the glass reed on its legs below the board, the blades inside (touching while closed)
   +`<path d="M-2 144v14M50 144v14" stroke="#c9a75a" stroke-width="1.6"/><rect x="-8" y="156" width="64" height="12" rx="6" fill="#e9f1f7" fill-opacity=".7" stroke="#a9bccb"/>`
   +`<path d="M-4 162h${cl?30:27}M56 162h${cl?-30:-27}" stroke="#c9a75a" stroke-width="2"/>`
   // the magnet coming up from below
   +`<rect x="4" y="${(176+d*1.6).toFixed(1)}" width="40" height="12" rx="2" fill="#d23b2e"/><rect x="4" y="${(188+d*1.6).toFixed(1)}" width="40" height="12" rx="2" fill="#2f6fd6"/>`+svTxt(50,186+d*1.6,d+' mm','#8b929c',4.6,'start');
  return s+(run&&M&&on?svState(p,24,-30,'DO '+(cl?'LOW (magnet: door shut)':'HIGH (door open)')):'')},
 box:[-20,-42,104,410],pins:{VCC:[0,-18],GND:[20,-18],DO:[40,-18]},cat:'Reed switch module (LM393, door sensor)',wk:'board-reed'});

// ---------- Benewake TF-Luna LiDAR (the user's photo: the black case with its two lenses and two mounting ears, the 6-wire cable). A time-of-flight
// distance sensor: 0.2-8 m, sent over UART (pin 5 open: 115200 baud, 9-byte frames 59 59 DIST AMP TEMP and a sum, 100 a second) or read over I2C
// (pin 5 to GND: address 10h, register table).
// CHECKED 19 Dec 2026 against the TF-Luna product manual (Benewake SJ-PM-TF-Luna A05): pins 1 +5V, 2 RXD/SDA, 3 TXD/SCL, 4 GND, 5 configuration (GND =
//   I2C, open or 3.3 V = UART), 6 multiplexing output (UART: the on / off output, off by default; I2C: HIGH when new data is ready, LOW after any
//   register read); 3.7-5.2 V (no over-voltage or reverse protection), 70 mA average, 150 mA peak, LVTTL 3.3 V; range 0.2-8 m on a 90 % white target,
//   0.2-2.5 m on a 10 % black one; amplitude below 100 (the default threshold) or 65535: the distance is the dummy distance (0); UART 115200 8N1,
//   frame 59 59 Dist_L Dist_H Amp_L Amp_H Temp_L Temp_H Checksum (the low byte of the sum), temperature = Temp / 8 - 256 °C, 100 frames a second;
//   commands 5A LEN ID ... (checksum not compared by default): 01h version, 02h soft reset, 03h frame rate (0 = trigger mode), 04h trigger,
//   05h output format (01h 9 bytes cm, 06h 9 bytes mm), 06h baud rate, 07h output on / off, 10h factory settings, 11h save; I2C up to 400 kHz,
//   registers 00h-01h DIST (cm), 02h-03h AMP, 04h-05h TEMP (0.01 °C), 06h-07h TICK, 08h-09h ERROR, 0Ah-0Ch VERSION, 10h-1Dh SN (ASCII), 20h SAVE,
//   21h SHUTDOWN/REBOOT (02h), 22h SLAVE_ADDR, 23h MODE (0 continuous, 1 trigger), 24h TRIG_ONE_SHOT, 25h ENABLE, 26h-27h FPS (100), 28h LOW_POWER,
//   29h RESTORE_FACTORY_DEFAULTS, 2Ah-2Bh AMP_THR (100), 2Ch-2Dh DUMMY_DIST, 2Eh-2Fh MIN_DIST, 30h-31h MAX_DIST (800), 3Ch-3Fh "LUNA"; a changed
//   setting register takes effect only after SAVE and a reboot. Assumed: no pull-up resistors of its own on SDA / SCL (add 4.7 k for I2C); amplitude = 9 x 10^7 x reflectivity / distance² (cm), at most 30000; under
//   20 cm it reads 20 cm; a command is answered 1 ms after it ends; a trigger in I2C mode is measured 1 ms later; the reading has no noise.
const TFDEF={addr:0x10,mode:0,en:1,fps:100,lp:0,ath:100,dummy:0,mind:0,maxd:800};
const tfI2c=p=>!!devOf(p).i2c;   // pin 5 to GND: kept by the tick (drive() must not ask the nets)
function tfMeas(p,st){const d=Math.max(0,sv(p,'dist',150)),R=(p.attrs||{}).target=='black'?0.1:0.9,T=sv(p,'temp',30),c=st.act;
 const amp=Math.min(30000,Math.round(9e7*R/Math.max(1,d)**2));let dist=Math.max(20,Math.round(d));if(amp<c.ath||dist>c.maxd||dist<c.mind)dist=c.dummy;return{dist,amp,T}}
function tfFrame(p,st){const m=tfMeas(p,st),dv=st.fmt==6?m.dist*10:m.dist,tr=Math.round((m.T+256)*8),b=[0x59,0x59,dv&255,(dv>>8)&255,m.amp&255,m.amp>>8,tr&255,tr>>8];
 let s=0;for(const x of b)s+=x;b.push(s&255);st.last=m;return b}
function tfArm(p,st,g,at){if(!M)return;(M.schedRT||M.schedExt||M.sched)(M.cy+Math.max(1,Math.round((at-simNow())*M.sysclk())),()=>{if(!M||st.g!==g)return;
 if(!devPower(p).on||st.burnt){st.g++;return}const i2c=tfI2c(p),fps=i2c?st.act.fps:st.ufps;
 if(i2c){if(st.act.en&&st.act.mode==0){st.last=tfMeas(p,st);st.n++;if(!st.rdy){st.rdy=true;drvDirty()}}}
 else if(st.uen&&fps>0){partSerial(p,st,'SCL',tfFrame(p,st),st.baud);st.n++}
 ver++;tfArm(p,st,g,at+1/Math.max(1,fps||100))})}
function tfUartCmd(p,st){const b=st.rx;st.rx=[];const id=b[2],rep=a=>{const r=[0x5A,a.length+3,id,...a];let s=0;for(const x of r)s+=x;r.push(s&255);sAt(1000,()=>partSerial(p,st,'SCL',r,st.baud))};
 switch(id){case 0x01:rep([0x70,0x32,0x09]);break;
  case 0x02:rep([0]);sAt(2000,()=>{tfBoot(p,st)});break;
  case 0x03:{const f=b[3]|(b[4]<<8);st.ufps=f;rep([f&255,f>>8]);break}
  case 0x04:sAt(1000,()=>{partSerial(p,st,'SCL',tfFrame(p,st),st.baud);st.n++});break;
  case 0x05:if(b[3]==1||b[3]==6)st.fmt=b[3];else mwarn(p,st,'fmt','output format '+hex2(b[3])+'h is not modelled here (01h 9 bytes in cm and 06h 9 bytes in mm are).');rep([b[3]]);break;
  case 0x06:{const br=b[3]|(b[4]<<8)|(b[5]<<16)|(b[6]<<24);rep([b[3],b[4],b[5],b[6]]);sAt(1500,()=>{st.baud=br});break}
  case 0x07:st.uen=b[3]?1:0;rep([b[3]]);break;
  case 0x10:Object.assign(st.save,{ufps:100,uen:1,fmt:1,baud:115200});rep([0]);break;
  case 0x11:Object.assign(st.save,{ufps:st.ufps,uen:st.uen,fmt:st.fmt,baud:st.baud});rep([0]);break;
  default:mwarn(p,st,'id'+id,'command ID '+hex2(id)+'h is not modelled here.')}}
function tfBoot(p,st){Object.assign(st,{ufps:st.save.ufps,uen:st.save.uen,fmt:st.save.fmt,baud:st.save.baud,act:{...st.saved},pend:{...st.saved},rdy:false,rx:[]});st.g++;st.on0=simNow();tfArm(p,st,st.g,simNow()+0.1)}
function tfReg(st,r){const c=st.pend,m=st.last||{dist:0,amp:0,T:0},tk=Math.floor((simNow()-(st.on0||0))*1000)&0xFFFF,t100=Math.round(m.T*100)&0xFFFF,sn='TFLUNA00012345';
 const R={0:m.dist&255,1:m.dist>>8,2:m.amp&255,3:m.amp>>8,4:t100&255,5:t100>>8,6:tk&255,7:tk>>8,8:0,9:0,0x0A:0x70,0x0B:0x32,0x0C:0x09,0x22:c.addr,0x23:c.mode,0x25:c.en,
  0x26:c.fps&255,0x27:c.fps>>8,0x28:c.lp,0x2A:c.ath&255,0x2B:c.ath>>8,0x2C:c.dummy&255,0x2D:c.dummy>>8,0x2E:c.mind&255,0x2F:c.mind>>8,0x30:c.maxd&255,0x31:c.maxd>>8,0x3C:76,0x3D:85,0x3E:78,0x3F:65};
 if(r>=0x10&&r<=0x1D)return sn.charCodeAt(r-0x10);return R[r]??0}
function tfWr(p,st,r,v){const c=st.pend,lo=(k,x)=>{c[k]=(c[k]&0xFF00)|x},hi=(k,x)=>{c[k]=(c[k]&0xFF)|(x<<8)};
 switch(r){case 0x20:if(v==1)st.saved={...st.pend};break;case 0x21:if(v==2)sAt(2000,()=>tfBoot(p,st));break;
  case 0x22:if(v>=0x08&&v<=0x77)c.addr=v;break;case 0x23:c.mode=v?1:0;break;
  case 0x24:if(v==1&&st.act.mode==1)sAt(1000,()=>{st.last=tfMeas(p,st);st.n++;st.rdy=true;drvDirty()});break;
  case 0x25:c.en=v?1:0;break;case 0x26:lo('fps',v);break;case 0x27:hi('fps',v);break;case 0x28:c.lp=v?1:0;break;
  case 0x29:if(v==1)st.saved={...TFDEF};break;case 0x2A:lo('ath',v);break;case 0x2B:hi('ath',v);break;case 0x2C:lo('dummy',v);break;case 0x2D:hi('dummy',v);break;
  case 0x2E:lo('mind',v);break;case 0x2F:hi('mind',v);break;case 0x30:lo('maxd',v);break;case 0x31:hi('maxd',v);break}}
const tfSpec={name:'TF-Luna LiDAR',vmin:3.7,vmax:5.2,vabs:6,vhigh:3.3,vih:false,rhigh:100,maxHz:400e3,evt:1,group:'Sensors',pos:[420,200],serPin:'SDA',
 attrs:{dist:'150',target:'white',temp:'30'},
 state:()=>({on0:null,i2c:false,g:0,n:0,rx:[],rdy:false,last:null,ufps:100,uen:1,fmt:1,baud:115200,save:{ufps:100,uen:1,fmt:1,baud:115200},act:{...TFDEF},pend:{...TFDEF},saved:{...TFDEF},ptr:0,fresh:0}),
 serOn:(p,st)=>devPower(p).on&&!tfI2c(p),serBaud:(p,st)=>st.baud,serFmt:()=>'8N1',
 serIn(p,st,v,bad){if(bad)return;const r=st.rx;if(!r.length&&v!=0x5A)return;r.push(v);if(r.length>=2&&(r[1]<4||r[1]>16)){st.rx=[];return}if(r.length>=2&&r.length==r[1])tfUartCmd(p,st)},
 match:(p,a)=>{const st=devOf(p);st.i2c=g5pin(p.id+':CFG')===0;return st.i2c&&a==st.act.addr?'x':null},
 start(p,st,rw,t){st.fresh=rw?0:1;if(rw&&st.rdy){st.rdy=false;drvDirty()}return true},
 write(p,st,b,t){if(st.fresh){st.fresh=0;st.ptr=b;return true}tfWr(p,st,st.ptr,b);st.ptr=(st.ptr+1)&255;return true},
 read(p,st,ack,t){const v=tfReg(st,st.ptr);st.ptr=(st.ptr+1)&255;return v},
 stop(){},
 drive:(p,st,pin)=>{if(!devPower(p).on)return null;if(pin=='MUX')return tfI2c(p)?(st.rdy?1:0):0;if(pin=='SCL'&&!tfI2c(p))return 1;return null},
 tick(p,st,t){const i2=g5pin(p.id+':CFG')===0;if(i2!==st.i2c){st.i2c=i2;st.rx=[];drvDirty()}const pw=devPower(p);if(pw.gnd&&pw.v>0&&pw.v<3.7)mwarn(p,st,'v','its supply is '+fmtV(pw.v)+' V: it needs 3.7-5.2 V (5 V; the LPC1768 board needs the 5 V supply part).');
  if(!pw.on){if(st.on0!=null){st.on0=null;st.g++}return}
  if(st.on0==null){st.on0=t;st.g++;tfArm(p,st,st.g,t+0.1)}
  const d=sv(p,'dist',150);if(d<20)mwarn(p,st,'blind','closer than 20 cm: inside its blind zone, the reading is not reliable (it reads 20 cm here).')},
 moving:(p,st)=>devPower(p).on,
 ins:p=>numIn(p,'dist','distance to the target',0,1200,1,150,'cm')+`<span>target</span>${svSel(p,'target',[['white','white (90 %): up to 8 m'],['black','black (10 %): up to 2.5 m']],'white')}`+numIn(p,'temp','its chip temperature',-20,80,0.5,30,'°C')
  +`<span>+5V (3.7-5.2 V), GND. UART (pin 5 "CFG" open): its TXD (SCL pin) to the board's RX, RXD (SDA pin) to the board's TX, 115200 baud: 100 frames a second of 9 bytes: 59 59, distance (cm, low byte first), amplitude, temperature, sum. A distance of 0 means no target (amplitude under 100). I²C (CFG to GND): address 10h with 4.7 k pull-ups on SDA and SCL, read 6 bytes from register 00h (distance cm, amplitude, temperature in 0.01 °C); pin 6 (MUX) goes HIGH when new data is ready. A changed setting register counts only after SAVE (20h = 1) and a reboot (21h = 2).</span>`,
 svg:(p,pw)=>{const st=devOf(p),on=pw&&pw.on,id=p.id,tt=devNow(),d=clamp(sv(p,'dist',150),0,1200),m=st.last;
  let s=`<defs><linearGradient id="tf${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2c2d31"/><stop offset="1" stop-color="#141518"/></linearGradient>`
   +`<radialGradient id="tl${id}" cx=".4" cy=".35" r=".7"><stop offset="0" stop-color="#3a3d44"/><stop offset="1" stop-color="#050506"/></radialGradient></defs>`
   // the six wires from the connector under the case to the pins
   +svWires(50,-28,[[0,'#d23b2e'],[20,'#e0b020'],[40,'#21a35a'],[60,'#1b1b1b'],[80,'#2f6fd6'],[100,'#eceae4']])
   +`<path d="M-12 -98h12l6 -6h6v24h-6l-6 -6h-12z" fill="url(#tf${id})"/><path d="M112 -98h-12l-6 -6h-6v24h6l6 -6h12z" fill="url(#tf${id})"/><circle cx="-6" cy="-92" r="3" fill="#0a0a0b"/><circle cx="106" cy="-92" r="3" fill="#0a0a0b"/>`
   +`<rect x="2" y="-130" width="96" height="100" rx="14" fill="url(#tf${id})" stroke="#000"/><rect x="38" y="-34" width="24" height="8" rx="1" fill="#1d1e21"/>`
   +[30,70].map(x=>`<circle cx="${x}" cy="-84" r="18" fill="#0e0f11" stroke="#3a3c41" stroke-width="2"/><circle cx="${x}" cy="-84" r="13" fill="url(#tl${id})"/><circle cx="${x-4}" cy="-89" r="3" fill="#fff" opacity=".18"/>`).join('')
   +svTag(0,-8,'+5V')+svTag(20,-8,'RXD/SDA')+svTag(40,-8,'TXD/SCL').replace(/y="-14"/,'y="-24"').replace(/y="-8"/,'y="-18"')+svTag(60,-8,'GND')+svTag(80,-8,'CFG')+svTag(100,-8,'MUX');
  // the target above, at its distance (drawn shorter than to scale), the light pulses going out and coming back
  const ty=-150-Math.min(160,Math.sqrt(d)*7),tc=(p.attrs||{}).target=='black'?'#2a2b2f':'#f4f4f0';
  s+=`<rect x="0" y="${(ty-14).toFixed(1)}" width="100" height="14" rx="2" fill="${tc}" stroke="#7d858d"/>`+svTxt(104,ty-4,d+' cm','#8b929c',5,'start');
  if(on&&run&&M){for(let k=0;k<3;k++){const ph=(tt*2.2+k/3)%1,y=-130+(ty+130)*ph;s+=`<path d="M22 ${y.toFixed(1)}h16" stroke="#ff4a3a" stroke-width="2" opacity="${(1-ph).toFixed(2)}"/>`+`<path d="M62 ${(ty+(-130-ty)*ph).toFixed(1)}h16" stroke="#ff4a3a" stroke-width="1.4" opacity="${(0.6*(1-ph)).toFixed(2)}"/>`}}
  return s+(run&&M&&on&&m?svState(p,50,ty-24,(tfI2c(p)?'I²C':'UART')+' · '+m.dist+' cm · amp '+m.amp):'')},
 box:[-20,-340,160,352],pins:{VCC:[0,0],SDA:[20,0],SCL:[40,0],GND:[60,0],CFG:[80,0],MUX:[100,0]},cat:'TF-Luna LiDAR distance sensor (UART or I²C)',wk:'board-tf-luna'};
regSensor('tfluna',tfSpec);D.tfluna.i2c=1;tfSpec.nobus=0;
