// ===== Motors and power (13 Dec 2026): DC supply, relay module, L298N driver, DC motor, 28BYJ-48 stepper on a ULN2003 board, vibration motor module =====
// Values from the data sheets: Songle SRD-05VDC-SL-C relay, ST L298 dual full bridge, 28BYJ-48 5 V unipolar stepper with ST ULN2003A, and the usual
// 1-channel relay / L298N / ULN2003 / vibration modules built around them. Each part also says what goes wrong when it is used wrongly.

// ---- voltage sources for power pins. A source counts for a part only if its negative is on the part's GND net (a current path back).
// Sources: the board's 5V / 3V3 pins (negative: board GND), and parts with rail(p, pin) / railNeg(p) (5 V supply, DC supply, the L298N 5 V regulator).
// Two passes: first the board and plain sources, then sources made from another supply (derived: the L298N's regulator), worked out from the first list.
let SUPC=null,SUPC0=null,SUPV=-1,supBusy=false;
function supplies(base){if(SUPV!==ver){SUPV=ver;SUPC=SUPC0=null}if(base?SUPC0:SUPC)return base?SUPC0:SUPC;const f=netCache().f,g=f(BID+':GND');
 const add=(L,derived)=>{for(const t of parts){const d=I2CD[t.type];if(!d||!d.rail||!!d.derived!==derived)continue;
  for(const pin of Object.keys(D[t.type].pins)){const v=d.rail(t,pin);if(v>0)L.push({pos:f(t.id+':'+pin),neg:f(t.id+':'+d.railNeg(t,pin)),v,src:t.id})}}};
 if(!SUPC0){const L=[];if(BN.some(b=>b.l=='5V'))L.push({pos:f(BID+':5V'),neg:g,v:5,brd:1});if(BN.some(b=>b.l=='3V3'))L.push({pos:f(BID+':3V3'),neg:g,v:3.3,brd:1});add(L,false);SUPC0=L}
 if(base)return SUPC0;if(supBusy)return SUPC0;supBusy=true;try{const L=SUPC0.slice();add(L,true);SUPC=L}finally{supBusy=false}return SUPC}
// highest supply voltage between two pins of a part (0 if none); base: plain sources only
function supV(p,vcc,gnd,base){const f=netCache().f,a=f(p.id+':'+vcc),b=f(p.id+':'+gnd);let v=0;for(const s of supplies(base))if(s.pos===a&&s.neg===b)v=Math.max(v,s.v);return v}
// voltage on a net as seen by a load: a supply or ground, a driver output (vout), or a GPIO output (gpio: it cannot deliver motor current). null = nothing drives it.
function netVolt(node){const c=netCache(),f=c.f,r=f(node);let best=null;
 for(const m of nodes()){if(f(m)!==r)continue;let o=null;
  if(m.startsWith(BID+':')){const l=base(m.slice(BID.length+1));
   if(l=='GND')o={v:0};else if(l=='5V')o={v:5,brd:1};else if(l=='3V3')o={v:3.3,brd:1};
   else{const s=S[l];if(s&&s.m=='OUTPUT'&&!s.od){const lv=(PWMON[l]&&s.pl!=null)?s.pl:s.pw!=null?(s.pw>0?1:0):s.o;o={v:lv?3.3:0,gpio:l}}}}
  else{const i=m.lastIndexOf(':'),t=part(m.slice(0,i)),d=t&&I2CD[t.type],pin=m.slice(i+1);
   if(d&&d.vout){const x=d.vout(t,pin);if(x!=null)o={v:x,src:t.id}}
   else if(d&&d.rail){const x=d.rail(t,pin);if(x>0)o={v:x,src:t.id};else if(d.railNeg&&Object.keys(D[t.type].pins).some(q=>d.rail(t,q)>0&&d.railNeg(t,q)==pin))o={v:0,src:t.id}}}
  if(o&&(!best||(best.gpio&&!o.gpio)))best=o}
 return best}
// is a net driven by a GPIO output of the board?
const gpioOn=node=>{const n=netVolt(node);return !!(n&&n.gpio)};
const mwarn=(p,st,k,msg)=>swarn(st,k,p.id+' ('+I2CD[p.type].name+'): '+msg);
const txt=(x,y,s,c,sz,anc)=>`<text x="${x}" y="${y}" fill="${c||'#e8eef6'}" font-size="${sz||6.5}" text-anchor="${anc||'middle'}" font-family="monospace">${s}</text>`;
// a readout outside the part body: dark label so it reads on the light and the dark canvas
const pill=(x,y,str,c)=>{const w=str.length*4.3+8;return `<rect x="${(x-w/2).toFixed(1)}" y="${y-8}" width="${w.toFixed(1)}" height="11" rx="5.5" fill="#1e2228" opacity=".88"/>`+txt(x,y,str,c||'#e8f1fb',7)};
const led=(x,y,on,c)=>`<circle cx="${x}" cy="${y}" r="3.2" fill="${on?c:'#3a3f47'}" stroke="#111" stroke-width=".6"${on?` style="filter:drop-shadow(0 0 3px ${c})"`:''}/>`;

// ---------- DC power supply / battery (1-30 V), for motors and other loads that need more than the board gives
regSensor('dcsup',{name:'DC power supply',vmin:0,vmax:99,group:'Power',attrs:{volts:'9'},pos:[460,420],
 rail:(p,pin)=>pin=='+'?clamp(sv(p,'volts',9),0,30):0,railNeg:()=>'-',
 drive:(p,st,pin)=>pin=='+'?1:pin=='-'?0:null,
 ins:p=>numIn(p,'volts','voltage',1,30,0.1,9,'V')+`<span>A battery or bench supply for motors and other loads. Join its − to the board's GND when the board controls what it powers (a common ground).</span>`,
 svg:p=>{const v=clamp(sv(p,'volts',9),0,30);return `<rect x="-14" y="-62" width="48" height="72" rx="5" fill="#26292f" stroke="#555"/><rect x="-8" y="-54" width="36" height="22" rx="2" fill="#0b2a1a" stroke="#1d5"/>`+txt(10,-39,v.toFixed(1)+'V','#5f6',9)+`<rect x="-6" y="-26" width="9" height="9" rx="2" fill="#d33"/><rect x="17" y="-26" width="9" height="9" rx="2" fill="#222" stroke="#666"/>`+txt(0,-8,'+','#f88',8)+txt(20,-8,'−','#ccc',8)},
 box:[-14,-62,48,72],pins:{'+':[0,0],'-':[20,0]},cat:'DC power supply / battery (1-30 V)',wk:'board-dc-supply'});

// ---------- 1-channel relay module (Songle SRD-05VDC-SL-C, optocoupler input, trigger jumper). Data sheet: must-operate voltage 75 % of the coil
// voltage (3.75 V for the 5 V coil), operate time at most 10 ms, release time at most 5 ms, maximum allowed voltage 130 %. Contacts: COM-NC at rest, COM-NO when on.
const RLY={'5V':{op:3.75,max:6.5,part:'SRD-05VDC-SL-C'},'3V':{op:2.25,max:3.9,part:'SRD-03VDC-SL-C'}};
regSensor('relay',{name:'Relay module',vmin:0,vmax:99,group:'Motors and actuators',attrs:{trigger:'low',coil:'5V'},pos:[420,300],
 state:()=>({on:false,want:false,g:0,coil:false,v:0}),
 links:p=>{const st=devOf(p);return st.on?[['COM','NO']]:[['COM','NC']]},
 tick(p,st,t){if(!M)return;const c=RLY[(p.attrs||{}).coil]||RLY['5V'],v=supV(p,'VCC','GND');st.v=v;
  if(v>c.max&&!st.burnt){st.burnt=true;mwarn(p,st,'burn',v+' V on a '+((p.attrs||{}).coil||'5V')+' relay (maximum '+c.max+' V, 130 % of the coil voltage): the coil overheats; it is treated as destroyed for this run.')}
  const lo=(p.attrs||{}).trigger!='high',inl=lvl(p.id+':IN'),act=v>0&&!st.burnt&&(lo?inl===0:inl===1);
  if(act&&v<c.op)mwarn(p,st,'weak','VCC is '+v+' V but the '+c.part+' needs at least '+c.op+' V to pull in (75 % of its coil voltage): the LED lights, the relay does not switch. Power the module from 5 V.');
  if(lo&&v>=4.5&&inl===1&&gpioOn(p.id+':IN'))mwarn(p,st,'3v3','IN is driven high by a 3.3 V pin while the module runs from 5 V with low-level trigger: on many modules the optocoupler LED still gets current, so the relay may not release on a real board. Set the module to high-level trigger, or drive IN from 5 V logic.');
  if(gpioOn(p.id+':IN')&&!netHasGnd(netCache().f,p.id+':GND'))mwarn(p,st,'gnd','IN is driven by the board but the module GND is not joined to the board GND: there is no common reference, so the input does nothing.');
  const ref=!gpioOn(p.id+':IN')||netHasGnd(netCache().f,p.id+':GND');st.coil=act&&v>=c.op&&ref;
  const want=st.coil;if(want===st.want)return;st.want=want;const g=++st.g;
  sAt(want?8000:4000,()=>{if(st.g!==g)return;st.on=want;ver++;devStep(devNow())})},   // operate 8 ms, release 4 ms (within the data sheet's 10 / 5 ms)
 ins:(p,a,dis,sel)=>`<span>trigger</span>${sel('trigger',['low','high'])}<span>coil</span>${sel('coil',['5V','3V'])}<span>Low trigger: IN low turns the relay on (IN left open = off). It switches about 8 ms after IN changes (data sheet: within 10 ms on, 5 ms off). COM connects to NC at rest and to NO when on: wire your load through COM and NO with its own supply.</span>`,
 svg:p=>{const st=devOf(p),pwr=st.v>0;return svPcb(p.id,-12,-24,164,88,'#2462b5','#163f7a')
  +`<rect x="38" y="-16" width="62" height="56" rx="3" fill="#1d4ed8" stroke="#0f2d80"/>`+txt(69,0,'SONGLE','#dbe7ff',7)+txt(69,12,'SRD-05VDC','#dbe7ff',5.5)+txt(69,22,'-SL-C','#dbe7ff',5.5)+txt(69,34,st.on?'ON':'OFF',st.on?'#7dffb0':'#9fb0c8',8)
  +led(18,-12,pwr,'#ff4d4d')+led(26,-12,st.coil,'#38ff7a')+`<rect x="110" y="-18" width="38" height="76" rx="2" fill="#1f6fb2" stroke="#0d3d66"/>`
  +['NO','COM','NC'].map((n,i)=>`<circle cx="140" cy="${i*20}" r="6" fill="#c8cdd4" stroke="#555"/><path d="M136 ${i*20}h8" stroke="#555" stroke-width="1.5"/>`+txt(124,i*20+2,n,'#e8f1fb',6)).join('')
  +['VCC','GND','IN'].map((n,i)=>txt(14,i*20+2,n,'#e8f1fb',6,'start')).join('')
  +`<path d="M140 ${st.on?0:40}L140 20" stroke="#ffd24a" stroke-width="2" opacity=".85"/>`},
 box:[-12,-24,164,88],pins:{VCC:[0,0],GND:[0,20],IN:[0,40],NO:[140,0],COM:[140,20],NC:[140,40]},cat:'Relay module (1 channel, SRD-05VDC)',wk:'wokwi-relay-module'});

// ---------- L298N dual H-bridge module (ST L298). Truth table (data sheet fig. 6): EN high, IN1 high / IN2 low = forward; IN1 low / IN2 high = reverse;
// IN1 = IN2 = fast motor stop (brake); EN low = free-running stop (coast). Saturation drop: data sheet 1.35 V (high side) + 1.2 V (low side) at 1 A; about
// 1 V + 0.9 V for a small motor here. Inputs: VIH min 2.3 V (3.3 V logic is fine). Logic supply VSS 4.5-7 V: from the module's 78M05 when the 5V jumper is
// on and VS is at least about 7 V, otherwise from the 5V pin. ENA / ENB jumpers tie the enables to 5 V (motor always enabled); take them off for PWM speed control.
const L298={hi:1.0,lo:0.9};
function l298(p){const st=devOf(p),a=p.attrs||{},f=netCache().f,vs=supV(p,'12V','GND',true),reg=a.reg!='off';
 const vext=supV(p,'5V','GND',true),logic=Math.max(reg&&vs<=35?(vs>=7?5:Math.max(0,vs-2)):0,vext),gnd=netHasGnd(f,p.id+':GND');
 const ref=gnd||!['ENA','ENB','IN1','IN2','IN3','IN4'].some(n=>gpioOn(p.id+':'+n));   // inputs driven by the board need a common ground
 const on=!st.burnt&&vs>=4.5&&logic>=4.5&&ref,en=k=>(a['en'+k]||'jumper')=='jumper'?true:lvl(p.id+':EN'+k)===1;
 const ch=(k,i1,i2)=>!on||!en(k)?[null,null]:[lvl(p.id+':'+i1)===1?'H':'L',lvl(p.id+':'+i2)===1?'H':'L'];
 return{vs,logic,gnd,on,reg,A:ch('A','IN1','IN2'),B:ch('B','IN3','IN4')}}
const l298Out=(p,pin)=>{const o=l298(p),m={OUT1:o.A[0],OUT2:o.A[1],OUT3:o.B[0],OUT4:o.B[1]}[pin];return m==null?null:m=='H'?o.vs-L298.hi:L298.lo};
regSensor('l298n',{name:'L298N motor driver',vmin:0,vmax:99,group:'Motors and actuators',attrs:{enA:'jumper',enB:'jumper',reg:'on'},pos:[300,300],
 state:()=>({}),
 vout:(p,pin)=>/^OUT[1-4]$/.test(pin)?l298Out(p,pin):null,
 derived:1,rail:(p,pin)=>{if(pin!='5V'||(p.attrs||{}).reg=='off')return 0;const vs=supV(p,'12V','GND',true);return vs>=7&&vs<=35?5:0},railNeg:()=>'GND',
 drive:(p,st,pin)=>{if(!/^OUT/.test(pin))return null;const v=l298Out(p,pin);return v==null?null:v>2.5?1:0},
 tick(p,st,t){if(!M)return;const o=l298(p),a=p.attrs||{},drv=['ENA','ENB','IN1','IN2','IN3','IN4'].some(n=>gpioOn(p.id+':'+n));
  if(o.vs>46&&!st.burnt){st.burnt=true;mwarn(p,st,'burn',o.vs+' V on VS: the L298 allows at most 46 V. It is destroyed for this run.')}
  if(o.reg&&o.vs>35)mwarn(p,st,'reg','VS is '+o.vs+' V with the 5V jumper on: the on-board 78M05 regulator takes at most 35 V. Remove the jumper and feed 5 V to the 5V pin.');
  if(drv&&!o.gnd)mwarn(p,st,'gnd','the module GND is not joined to the board GND: the inputs have no common reference, so the motors do not respond. Wire GND to both the supply − and the board GND.');
  if(drv&&o.vs<4.5)mwarn(p,st,'vs','no motor supply on 12V (VS is '+o.vs+' V; the supply − must be on the module GND): the outputs stay off.');
  else if(drv&&o.logic<4.5)mwarn(p,st,'logic','the logic supply is only '+o.logic.toFixed(1)+' V (needs 4.5-7 V): with the 5V jumper on, VS must be at least about 7 V for the regulator; otherwise feed 5 V to the 5V pin.');
  for(const k of ['A','B'])if((a['en'+k]||'jumper')=='jumper'&&gpioOn(p.id+':EN'+k))mwarn(p,st,'j'+k,'EN'+k+' is wired to the board but its jumper is still on (EN'+k+' tied to 5 V): the pin cannot change the speed. Set EN'+k+' to "pin" (take the jumper off) to use PWM.')},
 ins:(p,a,dis,sel)=>`<span>ENA</span>${sel('enA',['jumper','pin'])}<span>ENB</span>${sel('enB',['jumper','pin'])}<span>5V jumper</span>${sel('reg',['on','off'])}<span>Motor supply on 12V and GND (4.5-35 V with the 5V jumper on; it then also gives 5 V on the 5V pin when VS ≥ 7 V). Join GND to the board GND. EN high + IN1 high, IN2 low = forward; IN1 low, IN2 high = reverse; IN1 = IN2 = brake; EN low = coast. PWM on ENA / ENB sets the speed (jumper set to "pin"). The bridge drops about 2 V.</span>`,
 svg:p=>{const o=M?l298(p):{on:false,A:[null,null],B:[null,null],logic:0};const arr=x=>x[0]&&x[1]&&x[0]!=x[1]?(x[0]=='H'?'▶':'◀'):x[0]&&x[0]==x[1]?'■':'·';
  return svPcb(p.id,-14,-14,208,168,'#b8292f','#7d171b')
  +`<rect x="58" y="-8" width="72" height="66" rx="3" fill="#111" stroke="#333"/>${[...Array(9)].map((_,i)=>`<rect x="${61+i*7.6}" y="-8" width="3" height="66" fill="#2a2a2a"/>`).join('')}<rect x="66" y="62" width="56" height="30" rx="2" fill="#1b1b1b" stroke="#444"/>`+txt(94,80,'L298N','#d9d9d9',8)
  +`<rect x="-8" y="6" width="22" height="48" rx="2" fill="#1f6fb2"/><rect x="174" y="6" width="22" height="48" rx="2" fill="#1f6fb2"/>`
  +[20,40].map(y=>`<circle cx="0" cy="${y}" r="5" fill="#c8cdd4" stroke="#555"/><circle cx="180" cy="${y}" r="5" fill="#c8cdd4" stroke="#555"/>`).join('')
  +txt(22,22,'OUT1','#ffe',5.5,'start')+txt(22,42,'OUT2','#ffe',5.5,'start')+txt(158,22,'OUT3','#ffe',5.5,'end')+txt(158,42,'OUT4','#ffe',5.5,'end')
  +txt(22,8,'A '+arr(o.A),'#9ff',7,'start')+txt(158,8,arr(o.B)+' B','#9ff',7,'end')
  +['12V','GND','5V','ENA','IN1','IN2','IN3','IN4','ENB'].map((n,i)=>txt(i*20+(i>2?20:0),128,n,'#ffe',5.5)).join('')+led(150,100,o.on,'#ff4d4d')+txt(150,112,'PWR','#ffe',5)
  +`<rect x="-8" y="132" width="56" height="16" rx="2" fill="#1f6fb2"/>`},
 box:[-14,-14,208,168],pins:{OUT1:[0,20],OUT2:[0,40],OUT3:[180,20],OUT4:[180,40],'12V':[0,140],GND:[20,140],'5V':[40,140],ENA:[80,140],IN1:[100,140],IN2:[120,140],IN3:[140,140],IN4:[160,140],ENB:[180,140]},
 cat:'L298N dual H-bridge motor driver',wk:'board-l298n'});

// ---------- DC motor (TT gear motor by default: 3-6 V, about 200 rpm at 6 V). Speed follows the averaged terminal voltage above a starting voltage; the
// speed settles with the mechanical time constant when driven (or braked: both terminals driven at the same voltage) and runs down more slowly when free (coast).
// It needs a driver: a GPIO pin gives a few tens of mA, a motor needs hundreds of mA just to start.
const MOT={tauE:0.02,tau:0.15,tauBrake:0.07,tauCoast:0.25};   // seconds: electrical averaging, driven, braked, free-running (a geared motor stops quickly)
function motAdvance(p,st,t){if(st.t==null){st.t=t;return}const dt=t-st.t;if(dt<=0)return;st.t=t;
 const ke=Math.exp(-dt/MOT.tauE);st.va=st.vin+(st.va-st.vin)*ke;st.dr=st.drv+(st.dr-st.drv)*ke;
 const r=sv(p,'rated',6),n0=sv(p,'rpm',200),vs=Math.min(sv(p,'vstart',1),r*0.9),s=Math.abs(st.va),tgt=s<=vs?0:Math.sign(st.va)*(s-vs)/(r-vs)*n0;
 const tau=st.dr>0.5?(Math.abs(st.va)<0.05&&st.brk?MOT.tauBrake:MOT.tau):MOT.tauCoast,km=Math.exp(-dt/tau);
 st.ang=(st.ang+6*(tgt*dt+(st.rpm-tgt)*tau*(1-km)))%360;st.rpm=tgt+(st.rpm-tgt)*km}
regSensor('dcmotor',{name:'DC motor',vmin:0,vmax:99,group:'Motors and actuators',attrs:{rated:'6',rpm:'200',vstart:'1'},pos:[460,280],
 state:()=>({t:null,rpm:0,ang:0,va:0,dr:0,vin:0,drv:0,brk:false}),
 tick(p,st,t){motAdvance(p,st,t);const a=netVolt(p.id+':M1'),b=netVolt(p.id+':M2');
  if((a&&a.gpio)||(b&&b.gpio)){if(!(a&&b&&a.v===b.v))mwarn(p,st,'gpio','connected straight to a GPIO pin ('+((a&&a.gpio)||b.gpio)+'): a pin gives a few tens of mA, a motor needs hundreds of mA to start, so it does not turn (and the pin can be damaged). Use a driver: an L298N, or a transistor with a flyback diode.');st.vin=0;st.drv=0;st.brk=false;return}
  if(a&&b){st.vin=a.v-b.v;st.drv=1;st.brk=Math.abs(st.vin)<0.05;if((a.brd||b.brd)&&Math.abs(st.vin)>0)mwarn(p,st,'brd','runs straight from the board\'s supply pin: fine for a quick test, but a motor\'s current and noise can reset the board. Use a driver with its own supply.')}
  else{st.vin=0;st.drv=0;st.brk=false}
  if(Math.abs(st.vin)>1.5*sv(p,'rated',6))mwarn(p,st,'over',Math.abs(st.vin).toFixed(1)+' V across a motor rated '+sv(p,'rated',6)+' V: it runs too fast and overheats.')},
 ins:p=>numIn(p,'rated','rated voltage',1,24,0.5,6,'V')+numIn(p,'rpm','speed at rated V',1,30000,1,200,'rpm')+numIn(p,'vstart','starting voltage',0,5,0.1,1,'V')+`<span>Speed follows the voltage across M1-M2 (above the starting voltage); M1 more positive turns it clockwise. Drive it from an L298N (or a transistor), not straight from a pin.</span>`,
 svg:p=>{const st=devOf(p);motAdvance(p,st,devNow());const a=st.ang*Math.PI/180,sp=[0,1,2,3].map(i=>{const q=a+i*Math.PI/2;return `<line x1="${(50+Math.cos(q)*6).toFixed(1)}" y1="${(-52+Math.sin(q)*6).toFixed(1)}" x2="${(50+Math.cos(q)*24).toFixed(1)}" y2="${(-52+Math.sin(q)*24).toFixed(1)}" stroke="#ddd" stroke-width="3"/>`}).join('');
  return `<rect x="-14" y="-74" width="46" height="44" rx="6" fill="#f2c230" stroke="#9a7a10"/><rect x="-10" y="-30" width="38" height="18" rx="3" fill="#c8ccd2" stroke="#777"/>`+txt(9,-48,'TT','#4a3a00',9)
  +`<circle cx="50" cy="-52" r="28" fill="#222" stroke="#555" stroke-width="3"/>`+sp+`<circle cx="50" cy="-52" r="6" fill="#f2c230"/>`
  +`<rect x="-8" y="-12" width="36" height="20" rx="2" fill="#1b1d22"/>`+txt(0,-4,'M1','#e8eef6',5.5)+txt(20,-4,'M2','#e8eef6',5.5)
  +pill(50,-12,Math.abs(st.rpm)<0.5?'stopped':Math.abs(st.rpm).toFixed(0)+' rpm '+(st.rpm>0?'↻':'↺'),'#bfe3ff')},
 box:[-14,-82,96,100],pins:{M1:[0,0],M2:[20,0]},cat:'DC motor (TT gear motor)',wk:'board-dc-motor'});

// ---------- 28BYJ-48 stepper (5 V, unipolar, 4 phases) on a ULN2003 board. Data sheet: stride angle 5.625° / 64 (gear 1:64) = 4096 half steps or
// 2048 full steps per turn; idle in-traction (start) frequency > 600 Hz, out-traction (running) frequency > 1000 Hz. IN1-IN4 drive coils A-D through the
// ULN2003A (input on at 2.4 V at most: 3.3 V logic is fine). The data sheet's start rate is a guaranteed minimum; typical unloaded motors start at about
// 1000 steps a second, so that is where steps are lost here (averaged over the last few steps: one short gap does not stall a real motor). Sequence A, AB, B, BC, C, CD, D, DA turns the shaft clockwise; a pattern change the rotor cannot
// follow (too fast, or to the opposite coil) is a missed step, as on the real motor.
const STEP={start:1000,max:1500,rev:4096};   // steps a second a typical unloaded unit follows from standstill / once running (data sheet minimums: 600 / 1000)
const stepE=bits=>{let x=0,y=0;[[1,0],[0,1],[-1,0],[0,-1]].forEach((v,i)=>{if(bits&(1<<i)){x+=v[0];y+=v[1]}});if(Math.abs(x)<0.01&&Math.abs(y)<0.01)return null;return((Math.round(Math.atan2(y,x)/(Math.PI/4))%8)+8)%8};
regSensor('stepper',{name:'28BYJ-48 stepper + ULN2003',vmin:0,vmax:99,group:'Motors and actuators',attrs:{},pos:[300,320],
 state:()=>({pos:0,e:0,bits:0,lt:null,f:0,missed:0,v:0,ct:null,snap:null,hist:[],run:0}),   // the rotor starts at rest on coil A
 tick(p,st,t){if(!M)return;const v=supV(p,'VCC','GND');st.v=v;let bits=0;['IN1','IN2','IN3','IN4'].forEach((n,i)=>{if(lvl(p.id+':'+n)===1)bits|=1<<i});
  const drv=['IN1','IN2','IN3','IN4'].some(n=>gpioOn(p.id+':'+n)),gnd=netHasGnd(netCache().f,p.id+':GND');
  if(drv&&!gnd)mwarn(p,st,'gnd','the ULN2003 board GND is not joined to the board GND: the inputs have no common reference, so the motor does not move.');
  if(drv&&v<4)mwarn(p,st,'v','the motor supply is '+v+' V: the 28BYJ-48 is a 5 V motor and has too little torque to turn below about 4 V. Power the ULN2003 board (+ and −) from 5 V.');
  if(v>6.5)mwarn(p,st,'over',v+' V on a 5 V motor: the coils overheat (use the 12 V version of the 28BYJ-48 for 12 V).');
  const ok=v>=4&&(gnd||!drv);if(!ok){st.bits=bits;return}
  if(bits===st.bits)return;st.bits=bits;
  // pins written together reach the page one at a time at the same instant: undo what the in-between pattern did, then take the final one
  if(st.ct===t&&st.snap)Object.assign(st,st.snap,{hist:st.snap.hist.slice()});else st.snap={e:st.e,pos:st.pos,lt:st.lt,f:st.f,missed:st.missed,run:st.run,hist:st.hist.slice()};st.ct=t;
  const e=stepE(bits);if(e==null)return;   // all coils off, or opposite coils: no holding position
  if(st.e==null){st.e=e;st.lt=t;return}
  let d=((e-st.e)%8+8)%8;if(d>4)d-=8;if(d===0)return;
  // step rate over the last few steps (a single short gap does not stall a real motor); from standstill at most STEP.start, once running STEP.max
  if(st.lt==null||t-st.lt>0.05){st.hist=[];st.run=0}const h=st.hist,n=h.length,f=n?n/Math.max(t-h[0],1e-7):0,lim=st.run>=8?STEP.max:STEP.start;
  if(Math.abs(d)===4||f>lim){st.missed++;if(Math.abs(d)===4)mwarn(p,st,'opp','the coil pattern jumped to the opposite coil (half a turn of the field): the rotor cannot tell which way to go and just shakes. Step through the sequence A, AB, B, BC, C, CD, D, DA (or A, B, C, D) in order.');
   else mwarn(p,st,'fast','the coil pattern changes about '+Math.round(f)+' times a second: a 28BYJ-48 starts at most about '+STEP.start+' steps a second (the data sheet only guarantees 600 from standstill and 1000 running), so it misses steps and stalls. Wait at least 2 ms between steps (or ramp the speed up).');
   st.run=0;st.hist=[t];st.lt=t;return}
  st.pos+=d;st.e=e;st.f=f;st.lt=t;st.run++;h.push(t);if(h.length>4)h.shift()},
 ins:()=>`<span>IN1-IN4 drive coils A-D. Half steps: A, AB, B, BC, C, CD, D, DA (4096 per turn); full steps: AB, BC, CD, DA (2048 per turn). Up to about 1000 steps a second from standstill and 1500 when running (the data sheet guarantees 600 / 1000); 2 ms a step is safe. Power + and − from 5 V and join − to the board GND.</span>`,
 svg:p=>{const st=devOf(p),deg=st.pos*360/STEP.rev,a=(deg-90)*Math.PI/180,on=st.v>=4;
  return svPcb(p.id,-14,-14,156,94,'#2e7d32','#1b5e20')+`<rect x="4" y="8" width="44" height="40" rx="2" fill="#111"/>`+txt(26,32,'ULN2003','#ccc',5.5)
  +['A','B','C','D'].map((n,i)=>led(64+i*12,18,on&&(st.bits>>i)&1,'#ff4d4d')+txt(64+i*12,30,n,'#ddf',5.5)).join('')
  +txt(0,66,'IN1','#e8f1fb',5.5)+txt(20,66,'IN2','#e8f1fb',5.5)+txt(40,66,'IN3','#e8f1fb',5.5)+txt(60,66,'IN4','#e8f1fb',5.5)+txt(100,66,'+','#f88',7)+txt(120,66,'−','#ccc',7)
  +`<circle cx="190" cy="30" r="40" fill="#b9bec6" stroke="#7a8089" stroke-width="2"/><circle cx="190" cy="30" r="30" fill="#d5d9df"/><circle cx="190" cy="44" r="9" fill="#c4c9d0" stroke="#888"/>`
  +`<line x1="190" y1="44" x2="${(190+Math.cos(a)*22).toFixed(1)}" y2="${(44+Math.sin(a)*22).toFixed(1)}" stroke="#d32" stroke-width="4" stroke-linecap="round"/>`+pill(190,86,(((deg%360)+360)%360).toFixed(1)+'° · '+st.pos+' steps','#bfe3ff')
  +`<path d="M150 30h-12" stroke="#f60" stroke-width="5"/>`},
 box:[-14,-14,248,114],pins:{IN1:[0,80],IN2:[20,80],IN3:[40,80],IN4:[60,80],VCC:[100,80],GND:[120,80]},cat:'28BYJ-48 stepper motor + ULN2003 board',wk:'board-28byj48-uln2003'});

// ---------- vibration motor module (coin motor with a transistor driver, 3-5 V). IN high runs it; PWM on IN sets the strength (the motor averages it).
regSensor('vibmotor',{name:'Vibration motor module',vmin:3.0,vmax:5.5,group:'Motors and actuators',attrs:{},pos:[460,200],
 state:()=>({t:null,in:0,m:0}),
 tick(p,st,t){const pw=devPower(p),now=t;if(st.t!=null&&now>st.t){const k=Math.exp(-(now-st.t)/0.05);st.m=st.in+(st.m-st.in)*k}st.t=now;st.in=pw.on&&lvl(p.id+':IN')===1?1:0},
 ins:()=>`<span>IN high runs the motor (through the module's transistor); PWM on IN sets the strength. VCC 3-5 V.</span>`,
 svg:p=>{const st=devOf(p),pw=devPower(p);let m=st.m;if(st.t!=null){const now=devNow();if(now>st.t)m=st.in+(st.m-st.in)*Math.exp(-(now-st.t)/0.05)}const j=m>0.05?(Math.sin(devNow()*400)*2.2*m).toFixed(1):0;
  return svPcb(p.id,-14,-14,88,74,'#1565c0','#0d47a1')+`<g transform="translate(${j} 0)"><circle cx="30" cy="14" r="16" fill="#9aa1aa" stroke="#555"/><circle cx="30" cy="14" r="11" fill="#c9ced5"/></g>`
  +(m>0.05?`<path d="M6 4q-6 10 0 20M54 4q6 10 0 20" stroke="#7fd4ff" stroke-width="2" fill="none" opacity="${m.toFixed(2)}"/>`:'')+txt(30,42,Math.round(m*100)+'%','#e8f1fb',7)
  +['IN','VCC','GND'].map((n,i)=>txt(i*20,54,n,'#e8f1fb',5.5)).join('')+`<g${sensDark(pw)}></g>`},
 box:[-14,-14,88,74],pins:{IN:[0,60],VCC:[20,60],GND:[40,60]},cat:'Vibration motor module',wk:'board-vibration-motor'});
