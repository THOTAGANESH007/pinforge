// ---------- over-voltage and over-current (13 Dec 2026): what a real part does above its ratings
// Every part has two limits from its data sheet:
//  - the operating maximum: above it a real part usually still works but nothing is guaranteed, so the part keeps working here and a warning says so;
//  - the absolute maximum: above it a real part is damaged. Chips fail at once; LEDs, coils and motors fail once they have heated up (a few seconds,
//    sooner the further over they are). A damaged part stays dead for the rest of the run and shows a red "damaged" tag; Run again after fixing it.
// The board's own pins have the same two limits (the board files give them: rails and vlim). A board pin above its absolute maximum from a stiff source
// (a supply, a driver output) stops the run: the chip would be destroyed. A current-limited source (a module output, a potentiometer, a resistor) only warns.

// absolute maximum supply voltage of the modules (VCC to GND). Sources: AT24C256 6.25 V; BH1750 / SSD1306 / MPU-6050 / ST7735 boards: their XC6206 "662K"
// 3.3 V regulator (6.5 V absolute on the common parts); PCF8574 and HD44780 7 V; DS3231 6.0 V; DS1307 7.0 V; 74HC595 7 V; W25Q 4.0 V; MAX7219 6 V;
// MCP3008 7 V; BME280 / BMP280 chip 4.25 V; ST7735 / ILI9341 chip 4.6 V; SD card: built for 2.7-3.6 V (damaged above about 4 V), the regulated adapter's
// AMS1117 takes 15 V; HC-SR501 PIR: HT7133 regulator, 24 V; LDR / NTC modules: LM393 comparator, 36 V. Without a data-sheet figure (HC-SR04, DHT11 / DHT22,
// vibration module) it is 0.5 V above the operating maximum (an assumption, noted where it is reported).
function vabsInit(){const A={at24:6.25,bh1750:6.5,oled:6.5,lcdi2c:7,mpu6050:6.5,ds3231:6.0,ds1307:7.0,hc595:7,w25q:4.0,mcp3008:7,max7219seg:6,max7219m1:6,max7219m4:6,
  pir:24,ldr:36,ntc:36};
 const F={bme280:p=>(p.attrs||{}).regulator=='yes'?6.5:4.25,bmp280:p=>(p.attrs||{}).regulator=='yes'?6.5:4.25,
  sdcard:p=>(p.attrs||{}).board==='regulated module'?15:4.0,tft7735:p=>(p.attrs||{}).board==='regulated module'?6.5:4.6,tft9341:p=>(p.attrs||{}).board==='regulated module'?6.5:4.6};
 for(const k in A)if(I2CD[k])I2CD[k].vabs=A[k];for(const k in F)if(I2CD[k])I2CD[k].vabsOf=F[k];
 if(I2CD.vibmotor)I2CD.vibmotor.slow=1}   // a motor burns out over seconds, not at once
vabsInit();
function vabsOf(p){const d=I2CD[p.type],vmax=d.vmaxOf?d.vmaxOf(p):d.vmax;return d.vabsOf?d.vabsOf(p):d.vabs!=null?d.vabs:vmax+0.5}
const fmtV=v=>(Math.round(v*100)/100).toString();
const dname=p=>I2CD[p.type]?I2CD[p.type].name:({led:'LED',rgb:'RGB LED',bar:'LED bar graph',seg7:'7-segment display',seg4:'4-digit 7-segment display',buzz:'buzzer',servo:'servo',lcd:'LCD1602'})[p.type]||p.type;
// a part fails: dead for this run, a red tag on the canvas, a line in the console (and in the I2C monitor's list, as before)
function partFail(p,st,msg){if(st.burnt)return;st.burnt=true;st.why=msg;I2CC['pw'+p.id]=null;const s=p.id+' ('+dname(p)+'): '+msg;log('✖ '+s);i2cDiag('dmg'+p.id,s);ver++;rdraw()}
// thermal stress: rate > 0 heats (units a second), otherwise it cools at 1 a second; the rate holds until the next call. Returns the heat.
function stress(st,k,rate,t){const H=st.th||(st.th={}),o=H[k]||(H[k]={h:0,r:0,t});const dt=t-o.t;if(dt>0){o.h=Math.max(0,o.h+(o.r>0?o.r:-1)*dt);o.t=t}o.r=rate;return o.h}
// above the operating range of a module (below its absolute maximum): it keeps working, with a note
function ovWarn(p,st,v,vmin,vmax,vabs){const d=I2CD[p.type];
 swarn(st,'ov',p.id+' ('+d.name+'): '+fmtV(v)+' V on '+(d.vccPin||'VCC')+' is above its '+vmin+'-'+vmax+' V operating range (absolute maximum '+vabs+' V'+(d.vabs==null&&!d.vabsOf?', assumed':'')+'). It works here, but a real one is not guaranteed to work and runs hot. Power it from '+(vmax<4?'3.3 V':'5 V')+'.')}

// ---------- LEDs: current from the supply, the series resistor and the LED's own voltage
// LED forward voltage by colour (typical 5 mm LEDs at 20 mA); about 15 ohm of the LED itself above that. A 5 mm LED takes 20 mA, 30 mA at most:
// above 30 mA it is reported, and heat builds up as (I / 30 mA)^2 - 2 a second: it burns out after 20 of those (about 3 s at 90 mA, half a second at 200 mA,
// never below 42 mA). A GPIO pin is a source of about 50 ohm (STM32F103: VOH = VDD - 1.3 V at 20 mA; LPC1768 similar), so an LED straight on a pin
// stays near 20 mA: it lights, as on a real board.
const LEDVF={red:2.0,orange:2.0,yellow:2.1,green:2.2,blue:3.0,white:3.0,purple:3.0},RLED=15,RGPIO=50;
const vfOf=c=>LEDVF[c]||2.0;
const SEGK=['A','B','C','D','E','F','G','DP'];
// the LEDs inside a part: [anode pin(s), cathode pin(s), forward voltage, key, label]
const LEDEL={
 led:p=>[[['A'],['C'],vfOf((p.attrs||{}).color||'red'),'',(p.attrs||{}).color||'red']],
 rgb:p=>{const ca=((p.attrs||{}).common||'cathode')=='anode';return[['R',2.0,'red'],['G',3.0,'green'],['B',3.0,'blue']].map(([k,vf,c])=>ca?[['COM'],[k],vf,k,c+' (pin '+k+')']:[[k],['COM'],vf,k,c+' (pin '+k+')'])},
 bar:p=>{const c=(p.attrs||{}).color||'green';return Array.from({length:10},(_,i)=>[['A'+(i+1)],['C'+(i+1)],vfOf(c),i+1,'bar '+(i+1)])},
 seg7:p=>{const ca=((p.attrs||{}).common||'cathode')=='anode',vf=vfOf((p.attrs||{}).color||'red'),C=['COM.1','COM.2'];return SEGK.map(s=>ca?[C,[s],vf,s,'segment '+s]:[[s],C,vf,s,'segment '+s])},
 seg4:p=>{const ca=((p.attrs||{}).common||'cathode')=='anode',vf=vfOf((p.attrs||{}).color||'red'),L=[];
  for(let d=1;d<=4;d++)for(const s of SEGK)L.push(ca?[['DIG'+d],[s],vf,d+s,'digit '+d+' segment '+s]:[[s],['DIG'+d],vf,d+s,'digit '+d+' segment '+s]);return L}};
// one pass over the circuit (resistors open): sources and sinks on every net, and the resistors that lead away from it. Cached per net version.
let LEDN=null,LEDNV=-1;
function ledNets(){if(LEDNV===ver&&LEDN)return LEDN;const g=netf(true),N={},net=r=>N[r]||(N[r]={src:[],snk:[],res:[],soft:[]});
 for(const m of nodes()){const r=g(m);
  if(m.startsWith(BID+':')){const l=base(m.slice(BID.length+1));
   if(l=='GND')net(r).snk.push(0);else if(l=='5V')net(r).src.push([5,0]);else if(l=='3V3')net(r).src.push([3.3,0]);
   else{const s=S[l];if(s&&s.m=='OUTPUT'&&!s.od){const v=(PWMON[l]&&s.pl!=null)?s.pl:s.pw!=null?(s.pw>0?1:0):s.o;if(v)net(r).src.push([3.3,RGPIO]);else net(r).snk.push(RGPIO)}}
   continue}
  const i=m.lastIndexOf(':'),t=part(m.slice(0,i)),pin=m.slice(i+1);if(!t)continue;
  if(RESP[t.type]){net(r).res.push([t.id+':'+(pin=='1'?'2':'1'),resOhm(t)]);continue}
  if(t.type=='pot'&&pin=='SIG'){const v=potV(t),x=(t.val??2048)/4095;if(v!=null)net(r).soft.push({v,r:10000*x*(1-x)+1,who:t.id+' (potentiometer)',pot:1});continue}
  const d=I2CD[t.type];if(!d)continue;
  if(d.vout){const x=d.vout(t,pin);if(x!=null){if(x>0.5)net(r).src.push([x,0.5]);else net(r).snk.push(0.5)}continue}
  if(d.rail){const x=d.rail(t,pin);if(x>0)net(r).src.push([x,0.1]);else if(d.railNeg&&Object.keys(D[t.type].pins).some(q=>d.rail(t,q)>0&&d.railNeg(t,q)==pin))net(r).snk.push(0.1);continue}
  // module outputs: an analog output follows the module's supply; a logic high is at the module's supply (about 100 ohm), or at its own
  // regulator's voltage when the module has one (vhigh: the HC-SR501 PIR gives 3.3 V whatever its 4.5-20 V supply)
  if(d.avolt){const v=d.avolt(t,pin);if(v!=null)net(r).soft.push({v,r:10000,who:t.id+' ('+d.name+') '+pin});continue}
  if(d.drive&&drvOf(m)===1){const pw=devPower(t),vp=d.vhighPin?d.vhighPin(t,pin):null,vh=vp!=null?vp:d.vhigh!=null?Math.min(d.vhigh,pw.v):pw.v;if(pw.on&&vh>3.6)net(r).soft.push({v:vh,r:d.rhigh||100,who:t.id+' ('+d.name+') '+pin})}}
 LEDN={g,N};LEDNV=ver;return LEDN}
// Which LEDs and board pins could be over their limits at all, from the wiring with every button, switch, key and relay contact taken as closed and
// every resistor as open. Everything else is skipped (an LED fed only by GPIO pins stays near 20 mA; a pin with nothing above 3.3 V near it is safe), so
// the checks cost nothing in most circuits. Worked out once a run (the wiring is locked while it runs) and again after an edit in the inspector.
let RISK=null;
function riskScan(){if(RISK)return RISK;const P={},f=x=>{P[x]=P[x]||x;while(P[x]!==x){P[x]=P[P[x]]||P[x];x=P[x]}return x},u=(a,b)=>{P[f(a)]=f(b)};
 wires.forEach(w=>u(w[0],w[1]));BN.forEach(b=>{if(['GND','3V3','5V'].includes(b.l))u(BID+':'+b.id,BID+':'+b.l)});
 const close={btn:['1.l','1.r','2.l','2.r'],sw:['1','2','3'],kp:['R1','R2','R3','R4','C1','C2','C3','C4'],kp3:['R1','R2','R3','R4','C1','C2','C3'],joy:['SW','GND'],relay:['COM','NO','NC']};
 parts.forEach(t=>{const c=close[t.type];if(c)c.forEach(k=>u(t.id+':'+c[0],t.id+':'+k))});
 const S0={},R0={},add=(m,o)=>(S0[f(m)]||(S0[f(m)]=[])).push(o);
 BN.forEach(b=>{if(b.l=='5V')add(BID+':'+b.id,{v:5,r:0,brd5:1})});
 for(const t of parts){const d=I2CD[t.type],ps=Object.keys(D[t.type].pins);
  if(RESP[t.type]){const v=t.type=='fsr'?FSR_RMIN:resOhm(t);(R0[f(t.id+':1')]||(R0[f(t.id+':1')]=[])).push([t.id+':2',v]);(R0[f(t.id+':2')]||(R0[f(t.id+':2')]=[])).push([t.id+':1',v]);continue}
  const vcc=D[t.type].pins.VCC?railV(netf(),t.id+':VCC'):0;   // a pot or a module output goes as high as the part's supply
  if(t.type=='pot'){if(vcc>3.6)add(t.id+':SIG',{v:vcc,r:0,soft:1});continue}
  if(!d)continue;
  for(const pin of ps){if(d.vout&&/^OUT/.test(pin))add(t.id+':'+pin,{v:46,r:0.5});else if(d.rail&&!d.derived&&d.rail(t,pin)>0)add(t.id+':'+pin,{v:d.rail(t,pin),r:0.1});else if(d.rail&&d.derived&&pin=='5V')add(t.id+':'+pin,{v:5,r:0.1});
   else if((d.drive||d.avolt)&&!d.rail&&!d.vout){const vp=d.vhighPin?d.vhighPin(t,pin):null,vh=vp!=null?vp:d.vhigh!=null?Math.min(d.vhigh,vcc):vcc;if(vh>3.6)add(t.id+':'+pin,{v:vh,r:d.rhigh||100,soft:1})}}}   // vhighPin: a part whose pins have different highs (a level shifter's two sides, a 5 V LCD's data lines)
 const near=n=>{const r=f(n),L=(S0[r]||[]).slice();for(const[m,R]of R0[r]||[])for(const o of S0[f(m)]||[])L.push({...o,r:o.r+R});return L};
 // board 3V3 counts as a stiff source for LEDs (straight on 3.3 V a red LED takes 87 mA)
 const near3=n=>{const r=f(n),L=near(n);const has=x=>BN.some(b=>b.l=='3V3'&&f(BID+':'+b.id)===x);if(has(r))L.push({v:3.3,r:0});for(const[m,R]of R0[r]||[])if(has(f(m)))L.push({v:3.3,r:R});return L};
 const leds=new Set();for(const t of parts){const E=LEDEL[t.type];if(!E)continue;
  if(E(t).some(([A,C,vf])=>A.some(a=>near3(t.id+':'+a).some(o=>!o.soft&&(o.v-vf)/(o.r+RLED)>0.030))))leds.add(t.id)}
 const pins=BN.filter(b=>BRD.gpio.test(b.l)&&near(BID+':'+b.id).some(o=>o.v>3.6&&!(o.brd5&&BRD.vlim(b.l).ft&&BRD.vlim(b.l).op>=5)));
 const rails=Object.keys(BRD.rails||{}).filter(k=>BN.some(b=>b.l==k&&near(BID+':'+b.id).some(o=>!o.brd5)));
 return RISK={leds,pins,rails}}
const riskDirty=()=>{RISK=null};
document.getElementById('insp').addEventListener('input',riskDirty,true);document.getElementById('insp').addEventListener('change',riskDirty,true);
// highest current (A) through one LED: a source on the anode side and a sink on the cathode side, each directly or through one resistor
function ledAmps(p,A,C,vf){const{g,N}=ledNets(),side=(pins,k)=>{const L=[];for(const pn of pins){const o=N[g(p.id+':'+pn)];if(!o)continue;
   for(const x of o[k])L.push(k=='src'?{v:x[0],r:x[1]}:{v:0,r:x});
   for(const[n,R]of o.res){const q=N[g(n)];if(q)for(const x of q[k])L.push(k=='src'?{v:x[0],r:x[1]+R}:{v:0,r:x+R})}}return L};
 let best=0,how=null;for(const a of side(A,'src'))for(const c of side(C,'snk')){const i=(a.v-c.v-vf)/(a.r+c.r+RLED);if(i>best){best=i;how={v:a.v,r:a.r+c.r}}}
 return{i:best,how}}
function ledGuard(p,st,t){if(!M||!riskScan().leds.has(p.id))return;
 if(st.lv!==ver){st.lv=ver;st.li=LEDEL[p.type](p).map(([A,C,vf,k,lbl])=>{const{i,how}=ledAmps(p,A,C,vf);return{vf,k,lbl,i,how}})}   // currents change only with the nets
 for(const{vf,k,lbl,i,how}of st.li){if(st.dead&&st.dead[k])continue;
  const ma=Math.round(i*1000),one=p.type=='led';
  if(i>0.030){const why=how.r<1?'with no resistor':'through only '+Math.round(how.r)+' ohm';
   swarn(st,'i'+k,p.id+' ('+dname(p)+(one?'':', '+lbl)+'): about '+ma+' mA flows ('+fmtV(how.v)+' V '+why+'); an LED takes about 20 mA (30 mA at most) and overheats. Use a resistor of at least '+Math.ceil((how.v-vf)/0.02/10)*10+' ohm.')}
  if(stress(st,'L'+k,i>0.030?(i/0.030)**2-2:0,t)>=20){const d=st.dead||(st.dead={});d[k]=1;
   if(one)partFail(p,st,'about '+ma+' mA for too long: it burnt out (an LED takes about 20 mA, 30 mA at most).');
   else{st.burnt=false;partFail(p,st,lbl+': about '+ma+' mA for too long: that LED burnt out (an LED takes about 20 mA, 30 mA at most).')}}}}
// the LED parts check their current on every change; a burnt-out LED in a multi-LED part stays dark
DEVT.led=(p,st,t)=>ledGuard(p,st,t);
for(const ty of ['rgb','bar','seg7','seg4']){const f0=DEVT[ty];DEVT[ty]=(p,st,t)=>{ledGuard(p,st,t);if(f0)f0(p,st,t);if(st.dead)for(const k in st.dead)if(st.avg)integ(st,k,0,t)}}

// ---------- simple parts with a supply: buzzer, servo, LCD1602
// magnetic buzzer (TMB12A05 class): 5 V rated, 4-7 V operating; its coil overheats above that (no absolute figure: heat as (V / 7)^2 - 1 a second, out after 20).
// SG90 servo: 4.8-6 V; its control chip is a 5 V part, taken as destroyed above 7.2 V (the upper end of the ranges sellers give; an assumption).
// HD44780 LCD1602: 4.5-5.5 V, absolute maximum 7 V (HD44780U data sheet).
function vAcross(p,a,b){const x=netVolt(p.id+':'+a),y=netVolt(p.id+':'+b);if(!x||!y)return 0;return Math.abs(x.v-y.v)}
const SIMPLEV={
 buzz:{v:p=>vAcross(p,'1','2'),op:7,warn:(p,v)=>fmtV(v)+' V across a buzzer rated 4-7 V: its coil overheats.',heat:v=>(v/7)**2-1,fail:v=>'its coil burnt out after running at '+fmtV(v)+' V (rated 4-7 V).'},
 servo:{v:p=>railV(netCache().f,p.id+':V+'),op:6,abs:7.2,warn:(p,v)=>fmtV(v)+' V on V+ is above the SG90\'s 4.8-6 V: it runs, but a real one is not guaranteed to and its motor runs hot.',fail:v=>fmtV(v)+' V on V+, above about 7.2 V: its control chip is destroyed (the SG90 is a 4.8-6 V servo).'},
 lcd:{v:p=>railV(netCache().f,p.id+':VDD'),op:5.5,abs:7,warn:(p,v)=>fmtV(v)+' V on VDD is above the LCD1602\'s 4.5-5.5 V: it works here, but a real one is not guaranteed to.',fail:v=>fmtV(v)+' V on VDD, above the HD44780\'s 7 V absolute maximum: the controller is destroyed.'}};
for(const ty in SIMPLEV){const L=SIMPLEV[ty],f0=DEVT[ty];DEVT[ty]=(p,st,t)=>{
 if(M&&!st.burnt){const v=L.v(p);if(v>L.op+0.005&&!(L.abs!=null&&v>L.abs+0.005))swarn(st,'ov',p.id+' ('+dname(p)+'): '+L.warn(p,v));
  if(L.abs!=null&&v>L.abs+0.005)partFail(p,st,L.fail(v));else if(L.heat&&stress(st,'v',v>L.op?L.heat(v):0,t)>=20)partFail(p,st,L.fail(v))}
 if(st.burnt){if(ty=='servo')st.pwr=false;if(ty=='lcd'){st.pw=false;return}if(ty=='buzz'){st.lv=0;st.freq=0;return}}
 if(f0)f0(p,st,t);if(st.burnt&&ty=='servo')st.pwr=false}}

// ---------- the board's own pins
// Sources on a board net, from the circuit with the resistors open: stiff ones (a supply, a driver output, the board's own 5 V / 3V3) and current-limited
// ones (a module's output: about 100 ohm; a potentiometer's wiper; anything behind a resistor). The board files give the limits (rails, vlim(pin)).
let BRDCV=-1;const BWARN={};
// sources on a node's net: stiff ones directly, or anything behind one resistor
function srcOn(node){const{g,N}=ledNets(),o=N[g(node)],L=[];if(!o)return L;
 for(const x of o.src)L.push({v:x[0],r:x[1]});
 for(const[n,R]of o.res){const q=N[g(n)];if(q)for(const x of q.src)L.push({v:x[0],r:x[1]+R,res:R})}
 return L}
const softOn=node=>{const{g,N}=ledNets(),o=N[g(node)];return o?o.soft:[]};
function dmgReset(){BDMG=null;for(const k in BWARN)delete BWARN[k];BRDCV=-1;BRDT=-1;LEDNV=-1;RISK=null}
function bwarn(k,msg){if(BWARN[k])return;BWARN[k]=1;log('⚠ '+msg)}
function brdFail(msg){if(BDMG)return;BDMG={msg};log('✖ '+msg);if(M&&M.fault)M.fault('✖ '+msg);ver++;rdraw()}
// looked at again when the circuit's state changes, but at most every 0.2 ms of simulated time: a fast PWM changes the state 50 000 times a
// second, and damage builds up over milliseconds (BRDT: when it last looked)
let BRDT=-1;
function brdGuard(t){if(!M||BDMG||!BRD.vlim)return;if(BRDCV===ver)return;if(BRDCV>=0&&t>=BRDT&&t-BRDT<1e-3)return;BRDT=t;const first=BRDCV<0;BRDCV=ver;
 if(first)for(const p of parts){const d=I2CD[p.type];if(d&&D[p.type].pins.VCC&&d.vmax<99)devPower(p)}   // every module's supply, drawn or not (cached for the run)
 const R=riskScan();if(!R.pins.length&&!R.rails.length)return;
 // supply pins: a source above the board's own voltage
 for(const k of R.rails){const lim=BRD.rails[k];
  let v=0;for(const s of srcOn(BID+':'+k))if(s.r<1&&s.v>v)v=s.v;
  if(v>lim.abs+0.005)return brdFail('board damaged: '+fmtV(v)+' V reached the '+k+' pin, above the '+lim.abs+' V absolute maximum of '+lim.what+'. A real board would be destroyed. Stop, fix the wiring, then Run again.');
  if(v>lim.op+0.005)bwarn('r'+k,fmtV(v)+' V on the board\'s '+k+' pin is above the '+lim.op+' V operating limit of '+lim.what+': not guaranteed to work, and it runs hot.')}
 // GPIO pins
 for(const b of R.pins){const l=b.l,lim=BRD.vlim(l),node=BID+':'+b.id;
  for(const s of srcOn(node)){
   if(s.r<1){if(s.v>lim.abs+0.005)return brdFail('board damaged: '+fmtV(s.v)+' V from a supply or driver output reached '+l+', above its '+lim.abs+' V absolute maximum ('+lim.kind+'). A real chip would be destroyed. Stop, fix the wiring, then Run again.');
    if(s.v>lim.op+0.005)bwarn('p'+l,fmtV(s.v)+' V on '+l+' is above its '+lim.op+' V operating limit ('+lim.kind+'): not guaranteed to work.')}
   else if(s.v>lim.op+0.005){const inj=(s.v-lim.op)/s.r;
    if(lim.ft)bwarn('p'+l,fmtV(s.v)+' V reaches '+l+' through '+Math.round(s.res||s.r)+' ohm: above its '+lim.op+' V limit ('+lim.kind+'), and a 5 V tolerant pin cannot take current above it. Use a lower voltage or a divider.');
    else if(inj>0.005)bwarn('p'+l,fmtV(s.v)+' V reaches '+l+' through '+Math.round(s.res||s.r)+' ohm: '+Math.round(inj*1000)+' mA flows into the pin ('+lim.kind+'), above the 5 mA it may take: it can be damaged. Use a bigger resistor or a divider.')}}
  for(const s of softOn(node))if(s.v>lim.op+0.005){
   // a high through a pull-up resistor of 1 k or more (an open-collector module output, rhigh): the current into the pin's protection diode is small
   const weak=!s.pot&&s.r>=1000&&!lim.ft,inj=(s.v-lim.op)/s.r;
   bwarn('s'+l+s.who,s.who+' puts up to '+fmtV(s.v)+' V on '+l+', above its '+lim.op+' V limit ('+lim.kind+')'+(lim.an||s.pot?': the reading stops at full scale (4095) above 3.3 V':'')
    +(lim.ft?'.':weak?' through its '+(s.r/1000)+' k pull-up: about '+(inj*1000).toFixed(2)+' mA flows into the pin, which it survives, but it is outside the pin\'s ratings.':', and the pin can be damaged over time.')+' Power it from 3V3'+(s.pot?'':' or use a divider (for example 1k + 2k)')+'.')}}}

// ---------- the damaged tag on the canvas
function dmgTag(x,y,why,txt){const s=txt||'✖ damaged',w=s.length*5.6+12;return `<g pointer-events="all"><title>${(why||'').replace(/[<&"]/g,c=>({'<':'&lt;','&':'&amp;','"':'&quot;'})[c])}</title><rect x="${(x-w/2).toFixed(1)}" y="${y-9}" width="${w.toFixed(1)}" height="14" rx="7" fill="#d92d20" stroke="#fff" stroke-width="1"/><text x="${x}" y="${y+1.5}" fill="#fff" font-size="9" font-weight="700" text-anchor="middle" font-family="sans-serif">${s}</text></g>`}
