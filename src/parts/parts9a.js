// ===== Parts group 9 (1 Jan 2027), first file: the parts the user chose from the "coming soon" list that work on the boards' existing
// peripherals and pins: Keypad 4x3, traffic light module, KY-023 joystick, LM35, Sharp GP2Y0A21, FSR 402, TM1637 4-digit display,
// DRV8825 stepper driver, APA102 LED strip. The I2C and SPI parts of the group are in parts9b.js.
// Drawn at real size (1 mm = 7.874 px: mm6), one scale for width and height, unless a part says otherwise at its top. Each part says what was
// checked against which document and what is assumed.

// ================= Keypad 4x3 =================
// ---------- 12-key membrane keypad, phone layout 1-9 / * 0 #, 7-pin ribbon (rows R1-R4, columns C1-C3). Pressing a key joins its row and column.
// CHECKED 1 Jan 2027 against Adafruit's product page for the membrane 3x4 keypad (PID 419: 70 x 77 mm, 7 pins at 0.1", 3 columns and 4 rows) and the
//   Arduino Keypad layout {1 2 3}{4 5 6}{7 8 9}{* 0 #}. The pin order differs between makers (rows first on the common membrane keypads, mixed on
//   the hard plastic ones); this part uses R1-R4 then C1-C3, as Wokwi's 3-column keypad does.
//   Drawn at 2.4 px a mm (the membrane 70 x 77 mm, one scale for width and height, near the size of the 4x4 keypad); the connector keeps its
//   2.54 mm pitch (20 px) so its pins sit on the grid. Not modelled: contact bounce of the membrane (a few ms), contact resistance.
const KP3L=['1','2','3','4','5','6','7','8','9','*','0','#'],KP3S=2.4;
function kp3Press(t,i,down){t.kt=t.kt||{};
 if(down){t.kd=(t.kd||[]).filter(x=>x!==i);t.kd.push(i);t.kt[i]=typeof performance!='undefined'?performance.now():0;ver++;if(M&&M.setPin)M.setPin()}
 else{const now=typeof performance!='undefined'?performance.now():0,w=Math.max(0,45-(now-(t.kt[i]||0)));
  setTimeout(()=>{t.kd=(t.kd||[]).filter(x=>x!==i);ver++;if(M&&M.setPin)M.setPin();draw()},w)}
 draw()}
regSensor('kp3',{name:'Keypad 4×3',vmin:0,vmax:99,evt:1,group:'Input',pos:[300,330],
 attrs:{},
 state:()=>({}),
 links:t=>(t.kd||[]).map(i=>['R'+(1+((i/3)|0)),'C'+(1+i%3)]),
 act(p,st,a){const up=a.startsWith('up:'),m=/^k(\d+)$/.exec(up?a.slice(3):a);if(m)kp3Press(p,+m[1],!up)},
 ins:p=>`<span>Click a key (it stays pressed while the pointer is down), or type 0-9, * or # while the simulation runs. A pressed key joins its row pin to its column pin. Scan it like the 4×4 keypad: drive one row low at a time and read C1-C3 with pull-ups (pressed: low). Keys now: ${(p.kd||[]).map(i=>KP3L[i]).join(' ')||'none'}.</span>`,
 svg:p=>{const u=p.id,s=KP3S,W=70*s,H=77*s,x0=60-W/2,y0=-44-H,dn=p.kd||[];
  let h=`<defs><linearGradient id="k3m${u}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1b1c1f"/><stop offset="1" stop-color="#0a0a0b"/></linearGradient></defs>`
   +`<rect x="${x0+3}" y="${y0+4}" width="${W}" height="${H}" rx="6" fill="#000" opacity=".18"/><rect x="${x0}" y="${y0}" width="${W}" height="${H}" rx="6" fill="url(#k3m${u})"/>`
   +`<rect x="${x0+3.6*s}" y="${y0+3.6*s}" width="${W-7.2*s}" height="${H-7.2*s}" rx="4" fill="none" stroke="#efefef" stroke-width="1.5"/>`;
  // the ribbon: seven silver traces in clear film, from the membrane's lower edge to the 2.54 mm connector
  const rb=y0+H,ry=-12,tw=17.8*s;
  h+=`<path d="M${60-tw/2} ${rb-1}C${60-tw/2} ${rb+14} -10 ${ry-14} -10 ${ry}H130C130 ${ry-14} ${60+tw/2} ${rb+14} ${60+tw/2} ${rb-1}z" fill="#e6dfb8" opacity=".85" stroke="#b9ad7a" stroke-width=".8"/>`
   +[0,1,2,3,4,5,6].map(i=>{const xa=60-tw/2+tw*(i+.5)/7,xb=i*20;return `<path d="M${xa.toFixed(1)} ${rb}C${xa.toFixed(1)} ${rb+16} ${xb} ${ry-16} ${xb} ${ry}" fill="none" stroke="#a7a9ad" stroke-width="2.4"/>`}).join('')
   +`<rect x="-10" y="${ry}" width="140" height="16" rx="2" fill="#151518"/>`+[0,1,2,3,4,5,6].map(i=>`<rect x="${i*20-3}" y="${ry+3}" width="6" height="10" rx="1" fill="#2b2c30"/><rect x="${i*20-1.4}" y="${ry+5}" width="2.8" height="6" fill="#c9cdd2"/>`).join('');
  KP3L.forEach((k,i)=>{const c=i%3,r=(i/3)|0,kx=x0+(7+c*20)*s,ky=y0+(7+r*16.8)*s,kw=16*s,kh=12.5*s,d=dn.includes(i),red=k=='*'||k=='#',fill=red?(d?'#a3242a':'#d9343b'):(d?'#1f55b8':'#2f74e0');
   h+=`<rect x="${kx+1}" y="${ky+2}" width="${kw}" height="${kh}" rx="5" fill="#000" opacity="${d?.1:.3}"/><rect data-pact="${u}|k${i}" x="${kx}" y="${ky+(d?1.5:0)}" width="${kw}" height="${kh}" rx="5" fill="${fill}" stroke="#f4f4f4" stroke-width="1.2" style="cursor:pointer"/>`
    +`<text x="${kx+kw/2}" y="${ky+kh/2+6+(d?1.5:0)}" fill="#fff" font-size="17" font-weight="500" text-anchor="middle" font-family="Arial,Helvetica,sans-serif" pointer-events="none">${k}</text>`});
  return h+['R1','R2','R3','R4','C1','C2','C3'].map((n,i)=>upright(p,i*20,14,svTag(i*20,14,n,'middle'))).join('')},
 box:[60-35*KP3S-2,-44-77*KP3S-2,70*KP3S+6,77*KP3S+64],pins:{R1:[0,0],R2:[20,0],R3:[40,0],R4:[60,0],C1:[80,0],C2:[100,0],C3:[120,0]},cat:'Keypad 4×3 (membrane, 12 keys)',wk:'wokwi-membrane-keypad'});
// typing on the keyboard presses the keys of every 4x3 keypad while running
const KP3K={};KP3L.forEach((k,i)=>KP3K[k]=i);
function kp3Key(e,down){if(!run||/INPUT|TEXTAREA|SELECT/.test((e.target&&e.target.tagName)||''))return;const i=KP3K[e.key];if(i===undefined)return;parts.filter(p=>p.type=='kp3').forEach(p=>kp3Press(p,i,down))}
if(typeof addEventListener=='function'){addEventListener('keydown',e=>{if(!e.repeat)kp3Key(e,true)});addEventListener('keyup',e=>kp3Key(e,false))}

// ================= traffic light module =================
// ---------- Traffic light LED module: three 8 mm LEDs (red, yellow, green) on a black board with their series resistors, common ground; G Y R GND.
// CHECKED 1 Jan 2027 against AZ-Delivery's data sheet for the module (56 x 21 x 11 mm, 8 mm LEDs, 3.3-5 V, about 4 mA at 3.3 V and 9 mA at 5 V a
//   LED, pins G Y R GND, a high input lights its LED) and ProtoSupplies' page (LEDs active high, built-in current-limiting resistors).
//   Assumed: 330 ohm resistors (they give the 4 mA / 9 mA in the data sheet with a red LED's 2.0 V); LED forward voltages as the simulator's LEDs.
//   Drawn 1:1 (21 x 56 mm), standing up with the header at the bottom. A PWM signal dims a lamp (averaged over 5 ms, like the LED part).
const TLC=[['G','green','#2be05f'],['Y','yellow','#ffc61a'],['R','red','#ff3a2a']],TLR=330;
function tlCur(p,pin,col){const nv=netVolt(p.id+':'+pin);if(!nv||!netHasGnd(netf(),p.id+':GND'))return 0;return Math.max(0,(nv.v-vfOf(col))/(TLR+(nv.gpio?RGPIO:0)))}
regSensor('traffic',{name:'Traffic light module',vmin:0,vmax:99,evt:1,group:'LEDs and sound',pos:[320,470],
 attrs:{},
 state:()=>({avg:{},I:[0,0,0]}),
 tick(p,st,t){TLC.forEach(([pin,col],i)=>{const I=tlCur(p,pin,col);st.I[i]=I;integ(st,pin,I,t);
   if(I>0.025)mwarn(p,st,'i'+pin,'the '+col+' LED draws '+(I*1000).toFixed(0)+' mA from '+pin+' ('+fmtV(netVolt(p.id+':'+pin).v)+' V through the 330 ohm on the board): above the 20 mA an 8 mm LED is made for. Drive it from a 3.3 or 5 V pin.')})},
 ins:p=>{const st=devOf(p);return `<span>Wire GND to the board's GND and G, Y, R to three pins: a pin set high lights its lamp (about 4 mA from a 3.3 V pin, 9 mA at 5 V, through the 330 ohm resistors on the board), PWM dims it. Now: ${TLC.map(([n],i)=>n+' '+(st.I[i]*1000).toFixed(1)+' mA').join(', ')}.</span>`},
 svg:p=>{const st=devOf(p),u=p.id,W=mm6(21),H=mm6(56),x0=30-W/2,y0=24-H,now=devNow();
  let s=a6defs(u)+a6board(u,x0,y0,W,H,'black',mm6(1.5))+a6trace(`M0 -10V-40M20 -10V-46M40 -10V-46M60 -10V-40`,'#fff');
  const ys=[24-mm6(17),24-mm6(32),24-mm6(47)];
  TLC.forEach(([pin,col,lit],i)=>{const cy=ys[i],I=avg(st,pin,now),b=Math.min(1,Math.sqrt(I/0.009)),on=b>0.04,R=mm6(4),cx=30;
   s+=`<circle cx="${cx+2}" cy="${cy+3}" r="${mm6(4.6)}" fill="#000" opacity=".35"/><circle cx="${cx}" cy="${cy}" r="${mm6(4.6)}" fill="${lit}" opacity=".35"/>`
    +(on?`<circle cx="${cx}" cy="${cy}" r="${(R*2.1).toFixed(1)}" fill="${lit}" opacity="${(.12+.3*b).toFixed(2)}"/>`:'')
    +`<circle cx="${cx}" cy="${cy}" r="${R}" fill="${lit}" opacity="${on?(.55+.45*b).toFixed(2):.42}"/><circle cx="${cx}" cy="${cy}" r="${R}" fill="none" stroke="#000" stroke-opacity=".35"/>`
    +`<circle cx="${cx-R*.3}" cy="${cy-R*.35}" r="${R*.32}" fill="#fff" opacity="${on?.6:.35}"/>`+(on?`<circle cx="${cx}" cy="${cy}" r="${R*.35}" fill="#fff" opacity="${(.3+.5*b).toFixed(2)}"/>`:'')
    +a6silk(x0+12,cy+3,pin,8,'middle','#e9edf2')});
  s+=[0,1,2].map(i=>a6res(u,-34+i*0,-44-i*16,18,8,'331')).join('')
   +['G','Y','R','GND'].map((n,i)=>a6hdr(u,i*20,0)+a6silk(i*20,-14,n,5.6,'middle','#e9edf2')).join('');
  const on=TLC.filter(([pin],i)=>avg(st,pin,now)>0.0005).map(([n])=>n).join(' ');
  return s+(run&&M?svState(p,30,y0-10,on?'on: '+on:'all off'):'')},
 box:[30-mm6(21)/2-2,24-mm6(56)-22,mm6(21)+8,mm6(56)+4+20],pins:{G:[0,0],Y:[20,0],R:[40,0],GND:[60,0]},cat:'Traffic light module (red, yellow, green)',wk:'board-traffic-light'});

// ================= joystick =================
// ---------- KY-023 dual-axis joystick: two 10 k potentiometers (X, Y) and a push switch on the stick; GND +5V VRx VRy SW.
// CHECKED 1 Jan 2027 against the Joy-IT KY-023 manual (pins GND, +5V, VRx, VRy, SW; outputs 0 V to the supply, ratiometric; SW pulls to GND when the
//   stick is pressed, so the input needs a pull-up) and the product pages (34 x 26 mm board, 10 k potentiometers, 3.3-5 V, no pull-up on SW).
//   Assumed: the centre gives exactly half the supply (real sticks rest a few percent off); right = higher VRx, up (away from the pins) = higher VRy;
//   the stick moves 3.5 mm at full travel in the drawing. Drawn 1:1, header at the bottom.
const joyA=(p,k)=>clamp(0.5+sv(p,k,0)/200,0,1);
regSensor('joy',{name:'Joystick (KY-023)',vmin:2.5,vmax:5.5,vabs:6,evt:1,group:'Input',pos:[320,340],vccPin:'+5V',
 attrs:{x:'0',y:'0'},
 state:()=>({}),
 links:t=>t.jsw?[['SW','GND']]:[],
 avolt(p,pin){if(pin!='VRx'&&pin!='VRy')return null;const pw=devPower(p);if(!pw.on)return null;return pw.v*joyA(p,pin=='VRx'?'x':'y')},
 analog(p,pin){const v=this.avolt(p,pin);return v==null?null:clamp(Math.round(v/3.3*4095),0,4095)},
 rs(p,pin){if(pin!='VRx'&&pin!='VRy')return null;const a=joyA(p,pin=='VRx'?'x':'y');return 10000*a*(1-a)+1},
 act(p,st,a){if(a=='sw'){p.jsw=1;ver++}else if(a=='up:sw'){p.jsw=0;ver++}else if(a=='tog'){p.jsw=p.jsw?0:1;ver++}else if(a=='centre'){p.attrs=p.attrs||{};p.attrs.x='0';p.attrs.y='0';ver++}else return;if(M&&M.setPin)M.setPin();rdraw()},
 ins:p=>{const pw=devPower(p),a=p.attrs||{};return `<span>X</span><input type="range" min="-100" max="100" step="1" data-sv="x" value="${sv(p,'x',0)}" style="width:120px"><span>${sv(p,'x',0)} %</span>`
  +`<span>Y</span><input type="range" min="-100" max="100" step="1" data-sv="y" value="${sv(p,'y',0)}" style="width:120px"><span>${sv(p,'y',0)} %</span>`
  +`<button data-sact="centre" class="tb" style="padding:3px 8px">centre</button><button data-sact="tog" class="tb" style="padding:3px 8px">${p.jsw?'release':'press'} the stick</button>`
  +`<span>VRx and VRy give 0 V to the supply (${pw.on?fmtV(pw.v)+' V':'not powered'}), half at rest: on a 3.3 V ADC power it from 3.3 V, or a 5 V supply reads full scale from about two thirds of the travel. SW joins GND while the stick is pressed (or hold the pointer on the cap): use the pin's pull-up. Two 10 k potentiometers.</span>`},
 svg:(p,pw)=>{const u=p.id,W=mm6(26),H=mm6(34),x0=40-W/2,y0=24-H,cx=40,cy=y0+mm6(14),dx=sv(p,'x',0)/100*mm6(3.5),dy=-sv(p,'y',0)/100*mm6(3.5),R=mm6(10.5);
  let s=a6defs(u)+a6board(u,x0,y0,W,H,'black',mm6(1.2))+[[x0+mm6(2.6),y0+mm6(2.6)],[x0+W-mm6(2.6),y0+mm6(2.6)],[x0+mm6(2.6),y0+H-mm6(7.5)],[x0+W-mm6(2.6),y0+H-mm6(7.5)]].map(([x,y])=>a6hole(u,x,y,mm6(1.5),false,1.4)).join('')
   +a6trace('M0 -10V-28M20 -10V-40M40 -10V-44M60 -10V-40M80 -10V-28','#fff');
  // the thumbstick: its square housing with the two potentiometers (blue) on two sides, the metal frame, the round black cap
  const hw=mm6(19);s+=`<rect x="${cx-hw/2+3}" y="${cy-hw/2+4}" width="${hw}" height="${hw}" rx="3" fill="#000" opacity=".3"/><rect x="${cx-hw/2}" y="${cy-hw/2}" width="${hw}" height="${hw}" rx="3" fill="url(#a6blk${u})"/>`
   +`<rect x="${cx-hw/2-mm6(2.6)}" y="${cy-mm6(4)}" width="${mm6(2.6)}" height="${mm6(8)}" rx="1" fill="#2a63b8" stroke="#13336b"/><rect x="${cx-mm6(4)}" y="${cy+hw/2}" width="${mm6(8)}" height="${mm6(2.6)}" rx="1" fill="#2a63b8" stroke="#13336b"/>`
   +`<rect x="${cx-hw/2+mm6(1)}" y="${cy-hw/2+mm6(1)}" width="${hw-mm6(2)}" height="${hw-mm6(2)}" rx="2" fill="none" stroke="url(#a6tin${u})" stroke-width="3"/>`
   +`<circle cx="${cx+dx*.35}" cy="${cy+dy*.35}" r="${mm6(5)}" fill="#2a2c31"/>`;
  const kx=cx+dx,ky=cy+dy;
  s+=`<g data-pact="${u}|sw" style="cursor:pointer"><circle cx="${kx+3}" cy="${ky+5}" r="${R}" fill="#000" opacity=".35"/><circle cx="${kx}" cy="${ky}" r="${R}" fill="url(#a6dome${u})" stroke="#000"/>`
   +[.86,.7,.54].map(k=>`<circle cx="${kx}" cy="${ky}" r="${(R*k).toFixed(1)}" fill="none" stroke="#4b4e55" stroke-width="1.4" opacity=".8"/>`).join('')
   +`<circle cx="${kx}" cy="${ky}" r="${(R*.4).toFixed(1)}" fill="${p.jsw?'#111':'#1d1f23'}" stroke="#55585f"/></g>`;
  s+=['GND','+5V','VRx','VRy','SW'].map((n,i)=>a6hdr(u,i*20,0)+a6silk(i*20,-14,n,5.2,'middle','#e9edf2')).join('');
  return s+(run&&M&&pw&&pw.on?svState(p,40,y0-10,'X '+sv(p,'x',0)+' % · Y '+sv(p,'y',0)+' %'+(p.jsw?' · pressed':'')):'')},
 box:[40-mm6(26)/2-2,24-mm6(34)-22,mm6(26)+8,mm6(34)+24],pins:{GND:[0,0],'+5V':[20,0],VRx:[40,0],VRy:[60,0],SW:[80,0]},cat:'Joystick (2-axis, KY-023)',wk:'wokwi-analog-joystick'});

// ================= LM35 =================
// ---------- LM35 precision centigrade temperature sensor in TO-92: +Vs, Vout, GND (flat face towards you).
// CHECKED 1 Jan 2027 against TI's LM35 data sheet (SNIS159H): Vout = 10 mV per degree C; basic circuit (+Vs, Vout, GND only) for +2 to +150 C;
//   supply 4-30 V (absolute maximum 35 V); the output sources current but sinks only about 1 uA, so with no negative supply it cannot go below 0 V.
//   Assumed: below +2 C the output follows 10 mV / C down to 0 V (the data sheet gives no accuracy there); the error bands and self-heating are not
//   modelled. On a 3.3 V supply (below the 4 V minimum) it still answers here, with a warning. Drawn 1:1.
regSensor('lm35',{name:'LM35 temperature sensor',vmin:3.0,vmax:30,vabs:35,evt:1,group:'Sensors',pos:[340,300],vccPin:'+Vs',
 attrs:{temperature:'25'},
 state:()=>({}),
 tick(p,st,t){const pw=devPower(p);if(pw.on&&pw.v<3.995)mwarn(p,st,'v','+Vs is '+fmtV(pw.v)+' V: the LM35 needs 4-30 V (data sheet), so its reading is not guaranteed. Power it from 5 V (its output stays below 1.5 V, safe for a 3.3 V ADC).')},
 avolt(p,pin){if(pin!='VOUT')return null;const pw=devPower(p);if(!pw.on)return null;return Math.min(Math.max(0,sv(p,'temperature',25))*0.01,pw.v)},
 analog(p,pin){const v=this.avolt(p,pin);return v==null?null:clamp(Math.round(v/3.3*4095),0,4095)},
 rs:(p,pin)=>pin=='VOUT'?1:null,
 ins:p=>numIn(p,'temperature','temperature',-55,150,0.1,25,'°C')+`<span>Vout = 10 mV per °C (${(Math.max(0,sv(p,'temperature',25))*10).toFixed(0)} mV now). +Vs 4-30 V, so use the board's 5 V pin; the output is below 1.5 V and goes straight to an ADC pin. With only +Vs and GND it reads +2 to +150 °C; below 0 °C the output stays at 0 V (that needs a negative supply).</span>`,
 svg:(p,pw)=>{const u=p.id,bw=mm6(4.7),bh=mm6(4.7),cx=20,yb=-mm6(9),T=sv(p,'temperature',25);
  let s=a6defs(u)+[[0,-1],[20,0],[40,1]].map(([x,k])=>`<path d="M${cx+k*mm6(1.27)} ${yb}V${yb+mm6(2.5)}L${x} ${yb+mm6(5.2)}V-2" fill="none" stroke="url(#a6tinh${u})" stroke-width="${mm6(0.46)}" stroke-linejoin="round"/>`).join('')
   +`<path d="M${cx-bw/2} ${yb}V${yb-bh+mm6(1.1)}Q${cx-bw/2} ${yb-bh} ${cx-bw/2+mm6(1.1)} ${yb-bh}H${cx+bw/2-mm6(1.1)}Q${cx+bw/2} ${yb-bh} ${cx+bw/2} ${yb-bh+mm6(1.1)}V${yb}z" fill="url(#a6blk${u})" stroke="#000" stroke-width=".8"/>`
   +`<rect x="${cx-bw/2}" y="${yb-bh}" width="${bw*.18}" height="${bh}" fill="#fff" opacity=".06"/>`
   +`<text x="${cx}" y="${yb-bh*.6}" fill="#c7cbd2" font-size="5.2" text-anchor="middle" font-family="Arial, sans-serif">LM35</text><text x="${cx}" y="${yb-bh*.3}" fill="#9a9ea6" font-size="4.4" text-anchor="middle" font-family="Arial, sans-serif">DZ</text>`
   +['+Vs','Vout','GND'].map((n,i)=>svTag(i*20,12,n,'middle')).join('');
  return s+(run&&M&&pw&&pw.on?svState(p,20,yb-bh-12,T.toFixed(1)+' °C · '+(Math.max(0,T)*10).toFixed(0)+' mV'):'')},
 box:[-8,-mm6(9)-mm6(4.7)-6,56,mm6(9)+mm6(4.7)+24],pins:{'+Vs':[0,0],VOUT:[20,0],GND:[40,0]},cat:'LM35 temperature sensor (analog, 10 mV/°C)',wk:'board-lm35'});

// ================= Sharp GP2Y0A21YK0F =================
// ---------- Sharp IR distance sensor, 10-80 cm, analog output; JST connector Vo GND Vcc (cable: yellow, black, red).
// CHECKED 1 Jan 2027 against Sharp's GP2Y0A21YK0F data sheet (E4-A00201EN): Vcc 4.5-5.5 V (absolute -0.3 to 7 V); Vo at 80 cm 0.25-0.55 V (typ.
//   0.4), Vo difference between 10 and 80 cm 1.65-2.15 V (typ. 1.9, so 2.3 V at 10 cm); a measurement every 38.3 ms +-9.6 ms, the output changes
//   after each one, and is unstable until the first measurement is out (38.3 ms + up to 5 ms after power-up); about 30 mA; case 29.5 x 13 x 13.5 mm,
//   44.5 x 18.9 mm across its mounting tabs (holes 37 mm apart), lens centres 20 mm apart.
//   From the data sheet's typical curve (white paper, 90 % reflectance), read off: 6 cm 3.15 V (the peak), 10 cm 2.3, 15 1.65, 20 1.3, 30 0.92,
//   40 0.74, 50 0.6, 60 0.52, 70 0.45, 80 0.4. Assumed: closer than 6 cm the output falls again (the curve's left side, so a very near object reads
//   like a far one), beyond 80 cm it keeps falling as 1 / distance; the unstable output before the first measurement is 0 V here; the 38.3 ms period
//   is exact. Drawn 1:1 from the front.
const SHARPC=[[0,0.3],[2,1.4],[4,2.6],[6,3.15],[8,2.75],[10,2.3],[12,2.0],[15,1.65],[20,1.3],[25,1.08],[30,0.92],[35,0.82],[40,0.74],[50,0.6],[60,0.52],[70,0.45],[80,0.4]];
function sharpV(d){if(d>=80)return 0.4*80/d;for(let i=1;i<SHARPC.length;i++)if(d<=SHARPC[i][0]){const [a,va]=SHARPC[i-1],[b,vb]=SHARPC[i];return va+(vb-va)*(d-a)/(b-a)}return 0.4}
// the output is held between measurements: the value of the latest measurement (each 38.3 ms from power-up), worked out when it is asked for
function sharpOut(p,st){const pw=devPower(p);if(!pw.on){st.on0=null;st.n=-1;return null}const t=devNow();if(st.on0==null)st.on0=t;
 const n=Math.floor((t-st.on0-0.005)/0.0383);if(n<1)return 0;if(n!==st.n){st.n=n;st.v=sharpV(Math.max(0,sv(p,'distance',30)))}return st.v}
regSensor('gp2y0a21',{name:'Sharp GP2Y0A21 IR distance sensor',vmin:4.5,vmax:5.5,vabs:7,evt:1,group:'Sensors',pos:[340,300],
 attrs:{distance:'30'},
 state:()=>({on0:null,n:-1,v:0}),
 tick(p,st,t){const pw=devPower(p);if(!pw.on){if(pw.gnd&&pw.v>0&&pw.v<4.5)mwarn(p,st,'v','Vcc is '+fmtV(pw.v)+' V: the GP2Y0A21 needs 4.5-5.5 V, so it does not measure. Power it from 5 V.');st.on0=null;st.n=-1;return}const n=st.n;sharpOut(p,st);if(st.n!==n){if(typeof verLvl=='function')verLvl();else ver++;rdraw()}},
 avolt(p,pin){if(pin!='VO')return null;return sharpOut(p,devOf(p))},
 analog(p,pin){const v=this.avolt(p,pin);return v==null?null:clamp(Math.round(v/3.3*4095),0,4095)},
 rs:(p,pin)=>pin=='VO'?100:null,
 ins:p=>numIn(p,'distance','distance',0,150,1,30,'cm')+`<span>Vo ${sharpV(Math.max(0,sv(p,'distance',30))).toFixed(2)} V at this distance (typical curve: 2.3 V at 10 cm, 1.3 V at 20, 0.92 at 30, 0.4 at 80). Range 10-80 cm; nearer than about 6 cm the voltage drops again, so a very near object reads like a far one. Vcc 4.5-5.5 V. A new value every 38.3 ms; wait about 50 ms after power-up before the first read (the output is unstable before). Vo stays below 3.3 V, so it goes straight to an ADC pin.</span>`,
 svg:(p,pw)=>{const u=p.id,W=mm6(44.5),Hc=mm6(13),Ht=mm6(7.5),cx=20,yb=-mm6(14),x0=cx-W/2,d=Math.max(0,sv(p,'distance',30));
  // front view: the dark grey case with its two mounting tabs (3.2 mm holes, 37 mm apart), the emitter and detector lenses 20 mm apart
  let s=a6defs(u)+`<rect x="${x0+3}" y="${yb-Hc/2-Ht/2+4}" width="${W}" height="${Ht}" rx="${Ht/2}" fill="#000" opacity=".22"/><rect x="${cx-mm6(14.75)+3}" y="${yb-Hc+4}" width="${mm6(29.5)}" height="${Hc}" rx="${mm6(1.5)}" fill="#000" opacity=".22"/>`
   +`<rect x="${x0}" y="${yb-Hc/2-Ht/2}" width="${W}" height="${Ht}" rx="${Ht/2}" fill="#2c2e33" stroke="#0b0c0e"/>`
   +[x0+mm6(3.75),x0+W-mm6(3.75)].map(x=>`<circle cx="${x}" cy="${yb-Hc/2}" r="${mm6(1.6)}" fill="#0b0c0f" stroke="#55585f"/>`).join('')
   +`<rect x="${cx-mm6(14.75)}" y="${yb-Hc}" width="${mm6(29.5)}" height="${Hc}" rx="${mm6(1.5)}" fill="url(#a6blk${u})" stroke="#000"/>`
   +[[-1,'#3a1b22'],[1,'#1b1f2e']].map(([k,c])=>{const lx=cx+k*mm6(10);return `<rect x="${lx-mm6(4.6)}" y="${yb-Hc+mm6(1.5)}" width="${mm6(9.2)}" height="${Hc-mm6(3)}" rx="${mm6(1.2)}" fill="#141518" stroke="#3a3d44"/>`
     +`<circle cx="${lx}" cy="${yb-Hc/2}" r="${mm6(3.6)}" fill="${c}"/><circle cx="${lx}" cy="${yb-Hc/2}" r="${mm6(3.6)}" fill="url(#a6glass${u})" opacity=".65"/><ellipse cx="${lx-mm6(1.2)}" cy="${yb-Hc/2-mm6(1.3)}" rx="${mm6(1.2)}" ry="${mm6(.7)}" fill="#fff" opacity=".3"/>`}).join('')
   +`<text x="${cx}" y="${yb-mm6(1)}" fill="#8b9097" font-size="5" text-anchor="middle" font-family="Arial, sans-serif">2Y0A21</text>`
   // the 3-wire cable from the connector at the back, down to the pins
   +[['#f2c318',0],['#1d1d1f',20],['#d72d2d',40]].map(([c,x],i)=>a6wire(`M${cx-6+i*6} ${yb}C${cx-6+i*6} ${yb+30} ${x} ${-30} ${x} -6`,c,3)).join('')
   +['Vo','GND','Vcc'].map((n,i)=>upright(p,i*20,10,svTag(i*20,10,n,'middle'))).join('');
  return s+(run&&M&&pw&&pw.on?svState(p,cx,yb-Hc-12,d+' cm · '+sharpV(d).toFixed(2)+' V'):'')},
 box:[20-mm6(44.5)/2-2,-mm6(14)-mm6(13)-6,mm6(44.5)+8,mm6(14)+mm6(13)+22],pins:{VO:[0,0],GND:[20,0],VCC:[40,0]},cat:'Sharp GP2Y0A21 IR distance sensor (10-80 cm, analog)',wk:'board-gp2y0a21'});

// ================= FSR 402 =================
// ---------- Interlink FSR 402 force-sensing resistor: 18.28 mm round, 14.7 mm active area, two leads at 2.54 mm. A resistor whose value falls
// with the force on it: wire it like a resistor (one end to the supply, the other to an ADC pin with a resistor to GND).
// CHECKED 1 Jan 2027 against Interlink's FSR 400 series data sheet (PDS-10004-C: model 402 18.28 mm round, active area 14.68 mm, actuation force
//   about 0.2 N, sensitivity range about 0.2-20 N, non-actuated resistance over 10 Mohm, 13 mm circle x 56 mm overall) and the typical values in
//   Adafruit's FSR guide (from Interlink's integration guide): 0.2 N 30 k, 1 N 6 k, 10 N 1 k, 100 N 250 ohm.
//   Assumed: between those points the resistance follows a straight line on log-log axes; below 0.1 N it is open (10 Mohm), from 0.1 to 0.2 N it
//   falls to 30 k; above 100 N it stays at 250 ohm; part-to-part spread (+-6 %) and drift are not modelled. Drawn 1:1, the tail shortened to 25 mm.
const FSRP=[[0.1,1e7],[0.2,30000],[1,6000],[10,1000],[100,250]],FSR_RMIN=250;
function fsrOhmN(N){if(N<=FSRP[0][0])return 1e7;if(N>=100)return 250;for(let i=1;i<FSRP.length;i++)if(N<=FSRP[i][0]){const [a,ra]=FSRP[i-1],[b,rb]=FSRP[i],k=Math.log(N/a)/Math.log(b/a);return Math.exp(Math.log(ra)+k*(Math.log(rb)-Math.log(ra)))}return 250}
const fsrN=t=>Math.max(0,(t.fp?sv(t,'press',500):sv(t,'force',0)))*0.00980665;
function fsrOhm(t){return fsrOhmN(fsrN(t))}
regSensor('fsr',{name:'FSR 402 force sensor',vmin:0,vmax:99,evt:1,group:'Sensors',pos:[340,280],
 attrs:{force:'0',press:'500'},
 state:()=>({}),
 act(p,st,a){if(a=='press')p.fp=1;else if(a=='up:press')p.fp=0;else return;ver++;if(M&&M.setPin)M.setPin();rdraw()},
 ins:p=>{const R=fsrOhm(p),N=fsrN(p);return numIn(p,'force','force',0,10000,10,0,'g')+numIn(p,'press','pressing the pad (pointer held on it)',0,10000,10,500,'g')
  +`<span>Now ${N.toFixed(2)} N: ${R>=1e7?'open (over 10 Mohm)':R>=1000?(R/1000).toFixed(1)+' kohm':R.toFixed(0)+' ohm'}. A resistor whose value falls with force: about 30 k at 20 g, 6 k at 100 g, 1 k at 1 kg, 250 ohm at 10 kg; nothing below about 10 g. Wire one lead to 3.3 V and the other to an ADC pin with 10 k to GND: V = 3.3 x 10k / (10k + R_FSR).</span>`},
 svg:p=>{const u=p.id,R=mm6(18.28)/2,cx=10,tail=mm6(25),cy=-mm6(3)-tail-R,N=fsrN(p),pr=N>=0.1;
  let s=a6defs(u)+`<defs><radialGradient id="fs${u}" cx=".45" cy=".4" r=".7"><stop offset="0" stop-color="#3c3d40"/><stop offset="1" stop-color="#151618"/></radialGradient></defs>`
   // the clear tail with its two printed silver leads, the crimped terminals at the end
   +`<rect x="${cx-mm6(3.8)}" y="${cy}" width="${mm6(7.6)}" height="${tail+R+mm6(1)}" fill="#e8d38a" opacity=".55" stroke="#b9a35a" stroke-width=".8"/>`
   +[0,20].map(x=>`<path d="M${cx+(x?1:-1)*mm6(1.6)} ${cy+R*.6}V${-mm6(7)}L${x} ${-mm6(4)}V-4" fill="none" stroke="#b9bcc2" stroke-width="${mm6(1.1)}"/><rect x="${x-mm6(1)}" y="${-mm6(5)}" width="${mm6(2)}" height="${mm6(5)}" rx="1" fill="url(#a6tin${u})"/>`).join('')
   // the round pad: the tan film, the black spacer ring and the darker active area
   +`<circle data-pact="${u}|press" cx="${cx}" cy="${cy}" r="${R}" fill="#d9c27a" stroke="#a48c45" style="cursor:pointer"/><circle cx="${cx}" cy="${cy}" r="${mm6(14.68)/2}" fill="url(#fs${u})" pointer-events="none"/>`
   +`<circle cx="${cx}" cy="${cy}" r="${mm6(14.68)/2}" fill="none" stroke="#6b5a2a" stroke-width="1.2" pointer-events="none"/><ellipse cx="${cx-R*.3}" cy="${cy-R*.35}" rx="${R*.32}" ry="${R*.18}" fill="#fff" opacity=".12" pointer-events="none"/>`
   +(pr?`<circle cx="${cx}" cy="${cy}" r="${(mm6(14.68)/2*Math.min(1,.25+N/20)).toFixed(1)}" fill="#ffb347" opacity=".25" pointer-events="none"/>`:'')
   +['1','2'].map((n,i)=>upright(p,i*20,10,svTag(i*20,10,n,'middle'))).join('');
  const Rn=fsrOhm(p);return s+(run&&M?svState(p,cx,cy-R-12,(N*1000/9.80665).toFixed(0)+' g · '+(Rn>=1e7?'open':Rn>=1000?(Rn/1000).toFixed(1)+' k':Rn.toFixed(0)+' Ω')):'')},
 box:[10-mm6(18.28)/2-2,-mm6(3)-mm6(25)-mm6(18.28)-24,mm6(18.28)+6,mm6(3)+mm6(25)+mm6(18.28)+40],pins:{'1':[0,0],'2':[20,0]},cat:'FSR 402 force-sensing resistor',wk:'board-fsr402'});

// ================= TM1637 =================
// ---------- TM1637 4-digit 7-segment display module (0.36" red digits with the clock colon); CLK DIO VCC GND on a 4-pin header.
// CHECKED 1 Jan 2027 against Titan Micro's TM1637 data sheet V2.4: VDD 5 V (4.5-5.5 V), inputs high from 0.7 x VDD; a two-wire bus that is not I2C:
//   START = DIO falls while CLK is high, STOP = DIO rises while CLK is high; bits least significant first, read on the CLK rising edge; the chip
//   answers each byte by pulling DIO low from the falling edge of the 8th clock to the end of the 9th (ACK); a STOP inside a byte drops it;
//   commands by bits 7-6: 01 data command (bit 1 = read keys, bit 2 = fixed address, bit 3 = test mode), 11 address command (C0H-C5H = grids 1-6;
//   C6H or higher: data ignored until a valid address), 10 display control (bit 3 = display on, bits 2-0 = pulse width 1, 2, 4, 10, 11, 12, 13, 14 / 16);
//   segment bits 0-7 = SEG1-SEG8 (a b c d e f g and the dot); no key pressed reads 1111 1111; CLK at most 500 kHz (250 kHz to read keys), CLK high
//   and low at least 400 ns, data set-up and hold 100 ns.
//   The module (Robotdyn style, 42 x 24 mm): digits 1-4 on grids 1-4, the colon on SEG8 of grid 2; 10 k pull-ups on CLK and DIO to VCC.
//   Assumed: at power-up the display is off and its memory clear; the module's capacitors on CLK / DIO (they slow the edges) are not modelled; at
//   3.3 V (below the 4.5 V minimum) it works here, with a warning. Drawn 1:1.
const TMPW=[1,2,4,10,11,12,13,14];
const tmNew=()=>({pon:0,c:1,d:1,tx:0,n:0,b:0,bi:0,ack:0,n9:0,mode:'',fixed:false,read:false,addr:0,ram:new Uint8Array(6),on:false,pw:0,wr:0,cr:null,cf:null,dAt:null,lo:0});
// the level the board (or another part) puts on a line, without the TM1637's own ACK; released = 1 (the module's pull-ups)
const tmLv=(p,pin)=>{const v=lvlMcu(p.id+':'+pin);return v===0?0:1};
function tmByte(p,st){const b=st.b&255;
 if(st.bi===0){const k=b>>6;
  if(k===1){const m=b&3;if(m===1||m===3)mwarn(p,st,'dc','data command 0x'+hex2(b)+': bits 1-0 = '+m.toString(2).padStart(2,'0')+' are not allowed (00 = write, 10 = read keys); ignored.');else{st.read=m===2;st.fixed=!!(b&4)}
   if(b&8)mwarn(p,st,'test','data command 0x'+hex2(b)+' sets test mode (bit 3), which is for the maker only: use 0x40 (or 0x44 for a fixed address).');st.mode='data'}
  else if(k===2){st.on=!!(b&8);st.pw=b&7;st.mode='ctl';ver++}
  else if(k===3){st.addr=b-0xC0;st.mode='addr';if(st.addr>5)mwarn(p,st,'adr','address command 0x'+hex2(b)+': only C0H-C5H are valid, so the data after it is ignored.')}
  else mwarn(p,st,'cmd','command 0x'+hex2(b)+' (bits 7-6 = 00) is not a TM1637 command; ignored. Data command 0x40, address 0xC0-0xC5, display control 0x80-0x8F.');return}
 if(st.mode==='addr'){if(st.addr>=0&&st.addr<=5){st.ram[st.addr]=b;st.wr++;ver++}if(!st.fixed)st.addr++}
 else if(!(st.mode==='data'&&st.read))mwarn(p,st,'extra','a byte after a '+(st.mode==='ctl'?'display control':'data')+' command is not used by the TM1637 (send the address command 0xC0-0xC5 before the digits); ignored.')}
regSensor('tm1637',{name:'TM1637 4-digit display',vmin:3.0,vmax:5.5,evt:1,group:'Display',pos:[360,220],
 attrs:{style:'clock'},
 weak:()=>[['CLK',10000,'vcc'],['DIO',10000,'vcc']],
 state:tmNew,
 tick(p,st,t){const pw=devPower(p);if(!pw.on){if(st.pon)Object.assign(st,tmNew());return}
  if(!st.pon){st.pon=1;st.c=tmLv(p,'CLK');st.d=tmLv(p,'DIO')}
  if(pw.v<4.495)mwarn(p,st,'v','VCC is '+fmtV(pw.v)+' V: the TM1637 is made for 4.5-5.5 V. Most modules still work at 3.3 V (dimmer); it works here.');
  const c=tmLv(p,'CLK'),d=tmLv(p,'DIO');if(c===st.c&&d===st.d)return;
  const cy=M?M.cy:0,ns=x=>x==null?1e9:(cy-x)/M.sysclk()*1e9,ackc='the board drives DIO high (push-pull) while the TM1637 pulls it low for the ACK: the two outputs fight. Release DIO for the 9th clock (input or open-drain mode: the module has pull-ups).';
  if(c!==st.c){st.c=c;
   if(c){if(st.tx&&ns(st.cf)<399)mwarn(p,st,'lo','CLK was low for only '+ns(st.cf).toFixed(0)+' ns; the TM1637 needs at least 400 ns (500 kHz at most): a real chip can miss bits. Slow the clock down (about 5 us a half period is usual).');
    if(st.tx&&st.n<8&&d===st.d&&ns(st.dAt)<99)mwarn(p,st,'su','DIO changed only '+ns(st.dAt).toFixed(0)+' ns before the CLK rising edge; the TM1637 needs it 100 ns before (data set-up).');
    st.cr=cy;
    if(st.tx){if(st.n<8){st.b|=d<<st.n;st.n++}else if(st.ack){st.n9=1;const v=g6vv(p.id+':DIO');if(v&&v.gpio&&v.v>1.6)mwarn(p,st,'ackc',ackc)}}
    if(pw.v>4.72){const v=g6vv(p.id+':CLK');if(v&&v.gpio&&v.v<0.7*pw.v)mwarn(p,st,'vih','VCC is '+fmtV(pw.v)+' V, so CLK and DIO need 0.7 x VCC = '+(0.7*pw.v).toFixed(1)+' V for a high; a 3.3 V push-pull pin is below that (it usually works, it is outside the data sheet). Use open-drain outputs (the module pulls up to VCC; the pins must be 5 V tolerant) or power the module from 3.3 V.')}}
   else{if(st.tx&&ns(st.cr)<399)mwarn(p,st,'hi','CLK was high for only '+ns(st.cr).toFixed(0)+' ns; the TM1637 needs at least 400 ns (500 kHz at most): a real chip can miss bits.');
    st.cf=cy;
    if(st.tx){if(st.n===8&&!st.ack){tmByte(p,st);st.ack=1;g6set(st,'lo',1)}
     else if(st.ack&&st.n9){st.ack=0;st.n9=0;st.n=0;st.b=0;st.bi++;g6set(st,'lo',0)}}}
   if(d!==st.d){st.d=d;st.dAt=cy}return}
  // DIO alone changed: while CLK is high that is a START (falling) or a STOP (rising)
  st.d=d;st.dAt=cy;
  if(st.c===1){if(d===0){st.tx=1;st.n=0;st.b=0;st.bi=0;st.ack=0;st.n9=0;st.mode='';st.read=false;g6set(st,'lo',0)}
   else if(st.tx){st.tx=0;st.ack=0;st.n9=0;g6set(st,'lo',0)}}},
 drive:(p,st,pin)=>pin=='DIO'&&st.lo&&devPower(p).on?0:null,
 ins:(p,a,dis,sel)=>{const st=devOf(p);return `<span>digits</span>${sel('style',['clock','decimal'])}<span>Not I²C: CLK and DIO go to any two GPIO pins. Start (DIO falls while CLK is high), bytes least significant bit first (DIO set while CLK is low, read on the rising edge), the chip pulls DIO low during the 9th clock (ACK: release DIO then), stop (DIO rises while CLK is high). Send 0x40, then 0xC0 and the four digits (bit 0 = segment a ... bit 6 = g, bit 7 = colon on digit 2), then 0x88-0x8F (display on, brightness 0-7). VCC 5 V (4.5-5.5 V; it also works from 3.3 V), CLK under 500 kHz. Now: display ${st.on?'on, '+TMPW[st.pw]+'/16':'off'}, data ${Array.from(st.ram.slice(0,4)).map(x=>hex2(x)).join(' ')}.</span>`},
 svg:(p,pw)=>{const st=devOf(p),u=p.id,W=mm6(42),H=mm6(24),x0=-mm6(2),y0=30-H/2,on=pw&&pw.on&&st.on,br=on?TMPW[st.pw]/16:0,dot=(p.attrs||{}).style=='decimal';
  let s=a6defs(u)+a6board(u,x0,y0,W,H,'blue',mm6(1.2))+[[x0+W-mm6(2.5),y0+mm6(2.5)],[x0+W-mm6(2.5),y0+H-mm6(2.5)],[mm6(4.6),y0+mm6(2.5)],[mm6(4.6),y0+H-mm6(2.5)]].map(([x,y])=>a6hole(u,x,y,mm6(1.5),false,1.4)).join('')
   +['CLK','DIO','VCC','GND'].map((n,i)=>a6hdr(u,0,i*20)+a6silk(14,i*20+2,n,5.4,'start','#eaf2ff')).join('')
   +a6ic(u,mm6(14),y0+H-mm6(4.1),mm6(10),mm6(3),10,'TM1637','',2)+a6res(u,mm6(27),y0+H-mm6(3.4),16,8,'103')+a6res(u,mm6(30),y0+H-mm6(3.4),16,8,'103')+a6cap(u,mm6(33.5),y0+H-mm6(3.4),14,7);
  // the 0.36" 4-digit display: 30 x 14 mm, digits 9.14 mm high
  const dx0=mm6(9.5),dy0=y0+mm6(4),DW=mm6(30),DH=mm6(14);
  s+=`<rect x="${dx0+2}" y="${dy0+3}" width="${DW}" height="${DH}" fill="#000" opacity=".35"/><rect x="${dx0}" y="${dy0}" width="${DW}" height="${DH}" fill="#121315" stroke="#000"/><rect x="${dx0}" y="${dy0}" width="${DW}" height="2" fill="#fff" opacity=".08"/>`;
  const dh=mm6(9.14),dw=dh*.55,t=dh*.13,col='#ff2a1a',off='#3a1612',SEG={a:[t,0,dw-2*t,t],b:[dw-t,t,t,dh/2-t*1.5],c:[dw-t,dh/2+t*.5,t,dh/2-t*1.5],d:[t,dh-t,dw-2*t,t],e:[0,dh/2+t*.5,t,dh/2-t*1.5],f:[0,t,t,dh/2-t*1.5],g:[t,dh/2-t/2,dw-2*t,t]};
  for(let k=0;k<4;k++){const bx=dx0+mm6(2.2)+k*mm6(6.9)+(k>1?mm6(1.3):0),by=dy0+(DH-dh)/2,v=on?st.ram[k]:0;
   'abcdefg'.split('').forEach((sg,i)=>{const [sx,sy,sw,sh]=SEG[sg],lit=(v>>i)&1;s+=`<rect x="${(bx+sx+(1-(sy+sh/2)/dh)*t*.7).toFixed(1)}" y="${(by+sy).toFixed(1)}" width="${sw.toFixed(1)}" height="${sh.toFixed(1)}" rx="${(t*.35).toFixed(1)}" fill="${lit?col:off}" opacity="${lit?(.35+.65*br).toFixed(2):.8}"/>`});
   if(dot){const lit=(v>>7)&1;s+=`<circle cx="${(bx+dw+t*.6).toFixed(1)}" cy="${(by+dh-t/2).toFixed(1)}" r="${(t*.55).toFixed(1)}" fill="${lit?col:off}" opacity="${lit?(.35+.65*br).toFixed(2):.8}"/>`}}
  if(!dot){const lit=on&&((st.ram[1]>>7)&1),cx=dx0+mm6(2.2)+2*mm6(6.9)-mm6(0.45);[dh*.32,dh*.68].forEach(f=>{s+=`<circle cx="${cx.toFixed(1)}" cy="${(dy0+(DH-dh)/2+f).toFixed(1)}" r="${(t*.5).toFixed(1)}" fill="${lit?col:off}" opacity="${lit?(.35+.65*br).toFixed(2):.8}"/>`})}
  return s+(run&&M&&pw&&pw.on?svState(p,x0+W/2,y0-10,st.on?'on · '+TMPW[st.pw]+'/16':'display off'):'')},
 box:[-mm6(2)-2,30-mm6(24)/2-22,mm6(42)+6,mm6(24)+26],pins:{CLK:[0,0],DIO:[0,20],VCC:[0,40],GND:[0,60]},cat:'TM1637 4-digit 7-segment display (CLK / DIO)',wk:'wokwi-tm1637-7segment'});

// ================= DRV8825 =================
// ---------- TI DRV8825 stepper driver on the purple carrier (Pololu's 0.6" x 0.8" layout, 16 pins): EN M0 M1 M2 RST SLP STEP DIR on the left,
// VMOT GND B2 B1 A1 A2 FAULT GND on the right. Drives a bipolar stepper (the NEMA 17 part) from STEP / DIR, up to 1/32 microsteps.
// CHECKED 1 Jan 2027 against TI's DRV8825 data sheet (SLVSA73F): VM 8.2-45 V (absolute maximum 47 V), UVLO rising 8.2 V; inputs low below 0.7 V,
//   high above 2.2 V (so 3.3 V logic works; no logic supply pin: it runs from VM); internal pull-downs about 100 k on STEP, DIR, MODE0-2, nENBL,
//   nRESET and 1 M on nSLEEP; STEP high and low at least 1.9 us (250 kHz); set-up and hold 650 ns around the STEP rising edge; MODE2-0: 000 full
//   step, 001 1/2, 010 1/4, 011 1/8, 100 1/16, 101-111 1/32; the step table starts at its home state (45 degrees) at power-up and after nRESET;
//   nENBL high: outputs off and STEP ignored; nRESET low: logic and step table reset, outputs off, STEP ignored; nSLEEP low: everything off, inputs
//   ignored, then 1.7 ms (tWAKE) before STEP; ITRIP = VREF / (5 x RSENSE); thermal shutdown about 150-180 C, back on when it cools; nFAULT open-drain,
//   low on overtemperature or overcurrent.
//   And against Pololu's carrier page (item 2133): RSENSE 0.100 ohm, so I = 2 x VREF; about 1.5 A a coil without a heat sink (2.2 A with cooling);
//   FAULT joined to SLEEP through 10 k (and 1.5 k in series with FAULT), so a FAULT pin wired to a supply pulls SLEEP high.
//   Assumed: UVLO off again below 7.8 V; how fast the chip heats above 1.5 A; whether the step table is kept in sleep (kept here). Overcurrent
//   (shorted outputs) is not modelled. Drawn 1:1.
const D88_MS=[1,2,4,8,16,32,32,32];
A6B.purple=['#8a4cc4','#5e2a99','#2c1248'];   // the carrier's purple solder mask
function d88Ms(p){return D88_MS[(lvl(p.id+':M0')===1?1:0)|(lvl(p.id+':M1')===1?2:0)|(lvl(p.id+':M2')===1?4:0)]}
regSensor('drv8825',{name:'DRV8825 stepper driver',vmin:0,vmax:99,evt:1,group:'Motors and actuators',pos:[420,260],stepDrv:1,vccPin:'VMOT',
 coilPins:{'1A':'A1','1B':'A2','2A':'B1','2B':'B2'},ifml:'Itrip = 2 x Vref on this carrier',
 attrs:{vref:'0.50'},
 weak:(t,railOf)=>{const L=['STEP','DIR','M0','M1','M2','EN','RST'].map(n=>[n,100000,0]);L.push(['SLP',1e6,0]);const vf=railOf('FAULT');if(vf>0)L.push(['SLP',11500,vf]);return L},
 state:()=>({e:0,ev:[],ev0:0,step:0,rise:0,lon:0,dirAt:null,hot:0,dir:0,vm:0,slp:0,wake:0,rst:0,fault:0}),
 amps:p=>Math.min(2.5,2*sv(p,'vref',0.5)),
 tick(p,st,t){if(!M)return;const vm=supV(p,'VMOT','GND');st.vm=vm;
  if(vm>47)partFail(p,st,fmtV(vm)+' V on VMOT, above the DRV8825\'s 47 V absolute maximum: the driver is destroyed.');
  for(const n of['STEP','DIR','EN','M0','M1','M2','RST','SLP']){const nv=netVolt(p.id+':'+n);if(nv&&nv.v>7)partFail(p,st,fmtV(nv.v)+' V on '+n+', above the 7 V absolute maximum of the DRV8825\'s logic inputs: the driver is destroyed.')}
  if(st.burnt)return;
  const was=st.lon;st.lon=vm>=(was?7.8:8.2);if(!st.lon){if(vm>0)mwarn(p,st,'vm','VMOT is '+fmtV(vm)+' V; the DRV8825 needs 8.2-45 V (it has no separate logic supply): it stays off.');if(was){st.fault=0;g6set(st,'fault',0)}return}
  if(!was){const k=((st.e%64)+64)%64;if(k&&st.ev.length){const d=k<=32?-k:64-k;st.e+=d;st.ev.push([t,d])}}   // power-up: the step table at home (45 degrees, a multiple of 4 full steps here)
  const slp=lvl(p.id+':SLP')===1,rst=lvl(p.id+':RST')===1;
  if(slp&&!st.slp)st.wake=t;st.slp=slp;
  if(!rst&&st.rst){const k=((st.e%64)+64)%64;if(k){const d=k<=32?-k:64-k;st.e+=d;st.ev.push([t,d])}}st.rst=!rst?1:0;   // nRESET low: back to home
  const I=I2CD.drv8825.amps(p);if(2*sv(p,'vref',0.5)>2.5)mwarn(p,st,'i2','Vref '+sv(p,'vref',0.5)+' V asks for '+(2*sv(p,'vref',0.5)).toFixed(2)+' A: the DRV8825 gives 2.5 A at most (with a heat sink).');
  const en=lvl(p.id+':EN')!==1&&slp&&rst,heat=stress(st,'chip',en&&!st.hot&&I>1.5?((I/1.5)**2-1)*2:0,t);
  if(!st.hot&&heat>20){st.hot=1;g6set(st,'fault',1);mwarn(p,st,'tsd','the chip reached its thermal shutdown (about 160 °C): '+I.toFixed(2)+' A a coil is too much without a heat sink (about 1.5 A). The outputs switch off and FAULT goes low until it cools; lower Vref (I = 2 x Vref on this carrier) or fit a heat sink and a fan.')}
  else if(st.hot&&heat<8){st.hot=0;g6set(st,'fault',0)}
  const nd=lvl(p.id+':DIR')===1?1:-1,ns=lvl(p.id+':STEP')===1?1:0;
  if(!st.dir)st.dir=nd;else if(nd!==st.dir){const od=st.dir;st.dir=nd;st.dirAt=M.cy;
   if(st.step&&st.rise>=0&&M.cy===st.rise){mwarn(p,st,'dsim','DIR changed at the same moment as the STEP rising edge (one register write); the DRV8825 needs DIR set 650 ns before the edge and held 650 ns after it: that step can go either way (here: the old direction). Change DIR first, wait a microsecond, then pulse STEP.');st.rd=od}
   else if(st.step&&st.rise>=0&&(M.cy-st.rise)/M.sysclk()<650e-9){mwarn(p,st,'dh','DIR changed only '+Math.round((M.cy-st.rise)/M.sysclk()*1e9)+' ns after the STEP rising edge; the DRV8825 needs it held 650 ns: that step can go either way (here: the old direction).');st.rd=od}}
  if(ns===st.step)return;st.step=ns;
  if(ns){st.rise=M.cy;st.rt=t;st.rd=st.dir;
   if(st.dirAt===M.cy){mwarn(p,st,'dsim','DIR changed at the same moment as the STEP rising edge (one register write); the DRV8825 needs DIR set 650 ns before the edge and held 650 ns after it: that step can go either way (here: the old direction). Change DIR first, wait a microsecond, then pulse STEP.');st.rd=-st.dir}
   else if(st.dirAt!=null&&(M.cy-st.dirAt)/M.sysclk()<650e-9){mwarn(p,st,'ds','DIR changed only '+Math.round((M.cy-st.dirAt)/M.sysclk()*1e9)+' ns before the STEP rising edge; the DRV8825 needs it 650 ns before: that step can go either way (here: the old direction). Wait a microsecond after changing DIR.');st.rd=-st.dir}
   const lo=st.fall!=null?(M.cy-st.fall)/M.sysclk()*1e6:9;if(lo<1.9){mwarn(p,st,'lo','STEP was low for only '+lo.toFixed(2)+' us before a rising edge; the DRV8825 needs at least 1.9 us low (250 kHz at most): that step is not seen.');st.rise=-1}}
  else{st.fall=M.cy;if(st.rise<0)return;const hi=(M.cy-st.rise)/M.sysclk()*1e6;
   if(hi<1.9){mwarn(p,st,'hi','STEP was high for only '+hi.toFixed(2)+' us; the DRV8825 needs at least 1.9 us high: that step is not seen. Wait a few microseconds before setting STEP low.');return}
   if(!slp){mwarn(p,st,'slp','SLP is low (or not connected: the chip pulls it low), so the DRV8825 sleeps and ignores STEP. Tie SLP and RST to 3.3 V (or to a pin set high).');return}
   if(!rst){mwarn(p,st,'rst','RST is low (or not connected: the chip pulls it low), so the DRV8825 is held in reset and ignores STEP. Tie RST and SLP to 3.3 V.');return}
   if(st.rt-st.wake<1.7e-3){mwarn(p,st,'wake','a STEP pulse came '+((st.rt-st.wake)*1000).toFixed(2)+' ms after SLP went high; the DRV8825 needs 1.7 ms to wake up (tWAKE), so the step is lost.');return}
   if(lvl(p.id+':EN')===1){mwarn(p,st,'en','EN is high, so the outputs are off and the DRV8825 ignores STEP. Drive EN low (or leave it unconnected: the chip pulls it low).');return}
   const d=st.rd*16/d88Ms(p);st.e+=d;st.ev.push([st.rt,d]);if(st.ev.length>4096){st.ev.splice(0,2048);st.ev0+=2048}}},
 out(p){const st=devOf(p);return{e:st.e,ev:st.ev,ev0:st.ev0,on:!st.burnt&&!st.hot&&!!st.lon&&!!st.slp&&!st.rst&&lvl(p.id+':EN')!==1,I:I2CD.drv8825.amps(p),vm:st.vm}},
 drive:(p,st,pin)=>{if(pin!='FAULT')return null;if(st.burnt||!st.lon)return null;if(st.fault)return 0;return lvl(p.id+':SLP')===1?1:null},
 links:()=>[['GND','GND.2']],
 ins:p=>`<span>microsteps</span><span>${'M2 M1 M0: 000 full, 001 1/2, 010 1/4, 011 1/8, 100 1/16, 101-111 1/32 (the pins are pulled low on the chip: open = full step)'}</span>`
  +numIn(p,'vref','Vref (current pot)',0,2.5,0.01,0.5,'V')+`<span>I = 2 x Vref = ${(I2CD.drv8825.amps(p)).toFixed(2)} A a coil (0.1 ohm sense resistors). VMOT 8.2-45 V with GND (no logic supply: 3.3 V logic works); tie SLP and RST high (the chip pulls both low, so left open the driver sleeps), wait 1.7 ms after SLP goes high. Each rising edge on STEP (high and low at least 1.9 us) is one microstep in the DIR direction; change DIR 650 ns before it. EN high: outputs off and STEP ignored. Coil A to A1 / A2, coil B to B1 / B2. About 1.5 A a coil without a heat sink.</span>`,
 svg:(p,pw)=>{const st=devOf(p),u=p.id,W=mm6(15.24),H=mm6(20.32),x0=50-W/2,y0=70-H/2;
  let s=a6defs(u)+a6board(u,x0,y0,W,H,'purple',3)
   +['EN','M0','M1','M2','RST','SLP','STEP','DIR'].map((n,i)=>a7pad(u,0,i*20,5.4,i==0)+a6silk(9,i*20+2.2,n,4.6,'start','#f0e6ff')).join('')
   +['VMOT','GND','B2','B1','A1','A2','FAULT','GND'].map((n,i)=>a7pad(u,100,i*20,5.4,false)+a6silk(91,i*20+2.2,n,4.6,'end','#f0e6ff')).join('')
   +a6ic(u,32,44,36,22,14,'DRV8825','',1.6)
   +`<g transform="translate(50 92)"><rect x="-8" y="-8" width="16" height="16" rx="1.5" fill="url(#a6wh${u})" stroke="#9a9a92"/><circle r="5" fill="url(#a6scr${u})" stroke="#7a828a"/><path d="M-3.4 0h6.8" stroke="#59606a" stroke-width="1.6"/></g>`
   +a6res(u,34,112,14,7,'R100')+a6res(u,52,112,14,7,'R100')+a6cap(u,36,26,12,6)+a6cap(u,52,26,12,6)+a6cap(u,40,128,12,6)
   +(st.hot||st.fault?pill(50,y0-10,'thermal shutdown · FAULT low','#ffb4a8'):'');
  return s},
 box:[50-mm6(15.24)/2-2,70-mm6(20.32)/2-2,mm6(15.24)+6,mm6(20.32)+6],pins:{EN:[0,0],M0:[0,20],M1:[0,40],M2:[0,60],RST:[0,80],SLP:[0,100],STEP:[0,120],DIR:[0,140],
  VMOT:[100,0],GND:[100,20],B2:[100,40],B1:[100,60],A1:[100,80],A2:[100,100],FAULT:[100,120],'GND.2':[100,140]},cat:'DRV8825 stepper driver (carrier, 1/32 step)',wk:'wokwi-drv8825'});

// ================= APA102 =================
// ---------- APA102 (DotStar) addressable RGB LED strip, 60 LEDs a metre: 5050 LEDs with clock and data in (CI, DI), 5V CI DI GND at the start.
// CHECKED 1 Jan 2027 against the APA102 data sheets (Shiji Lighting / Normand: VDD 5.0 V typ., 5.5 V max, absolute maximum 6.0 V; inputs high from
//   0.7 x VDD; CI high and low at least 30 ns; data read on the CI rising edge) and their frame format: a start frame of 32 zero bits, then 32 bits a
//   LED - 111, a 5-bit global brightness, blue, green, red (8 bits each, most significant bit first) - the first LED keeps the first LED frame and
//   passes the rest on; and Tim's analysis of the protocol (cpldcpu, hackaday 2014): each LED shows its colour as soon as its frame is in (no latch);
//   the data is delayed by half a clock at each LED, so the last LEDs need about n / 2 more clock edges after their frame (the "end frame").
//   Assumed: an LED frame whose first three bits are not 111 is ignored (the LED keeps its colour); a 32-bit word of zeros on a frame boundary is a
//   new start frame; the clock limit is taken as 16 MHz (the 30 ns minimum high and low). Works from the SPI (MOSI to DI, SCK to CI, mode 0 or 3)
//   or from bit-banged GPIO. The strip drawn 1:1 (12 mm wide), like the WS2812B strip part.
const APN=p=>clamp(Math.round(sv(p,'leds',8)),1,30);
function apaBit(p,st,b){
 if(!st.go){st.z=b?0:st.z+1;if(st.z>=32){st.go=1;st.E=0;st.bits=[];st.k=0;st.z=0}return}
 st.E++;st.bits.push(b);apaFlush(p,st);
 if(st.bits.length%32===0){const i=st.bits.length/32-1;let z=1;for(let j=0;j<32;j++)if(st.bits[i*32+j]){z=0;break}
  if(z){st.E=0;st.bits=[];st.k=0;return}   // a start frame
  if(st.bits.length>32*(APN(p)+2)){st.go=0;st.z=0}}}   // past the strip's LEDs (and the end frame): wait for the next start frame
function apaFlush(p,st){const n=APN(p);
 while(st.k<n&&st.bits.length>=32*(st.k+1)&&st.E>=32*(st.k+1)+Math.ceil(st.k/2)){const o=32*st.k,v=j=>{let x=0;for(let q=0;q<8;q++)x=(x<<1)|st.bits[o+j*8+q];return x},h=v(0);
  if((h>>5)!==7)mwarn(p,st,'hdr','LED '+(st.k+1)+' got a frame starting with 0x'+hex2(h)+': an APA102 LED frame starts with the bits 111 (0xE0 + brightness 0-31); that LED keeps its colour.');
  else{st.col[st.k]=[v(3),v(2),v(1)];st.gb[st.k]=h&31;st.upd++;ver++;rdraw()}
  st.k++}}
regSpi('apa102',{name:'APA102 LED strip',vmin:3.5,vmax:5.5,vabs:6.0,vccPin:'5V',group:'LEDs and sound',pos:[300,470],
 attrs:{leds:'8'},
 spi:{sck:'CI',mosi:'DI',miso:null,cs:null,modes:[0,3],maxHz:()=>16e6},
 state:()=>({go:0,z:0,E:0,bits:[],k:0,col:[],gb:[],upd:0,ci:null}),
 recv:(p,st,w,o)=>{const pw=devPower(p);if(pw.v>4.72&&brdPin(p.id+':DI'))mwarn(p,st,'vih','the strip runs at '+fmtV(pw.v)+' V, so DI and CI need 0.7 x VDD = '+(0.7*pw.v).toFixed(1)+' V for a high; the board\'s 3.3 V outputs are below that (most strips still work, it is outside the data sheet). A 74HCT125 level shifter fixes it.');
  if(pw.v<4.5)mwarn(p,st,'v','5V is '+fmtV(pw.v)+' V: below the APA102\'s 5 V supply (its blue and green LEDs dim and colours shift). Feed it 5 V.');
  for(let i=o.bits-1;i>=0;i--)apaBit(p,st,(w>>i)&1)},
 // bit-banged: a rising edge on CI from a GPIO output reads DI
 tick:(p,st)=>{const n=brdPin(p.id+':CI'),s=n&&S[n],gp=s&&s.m=='OUTPUT'&&!s.af;const c=gp?spiLv(p,'CI'):null;if(gp&&st.ci===0&&c===1)apaBit(p,st,spiLv(p,'DI')===1?1:0);st.ci=c},
 ins:p=>{const st=devOf(p),n=APN(p);return numIn(p,'leds','LEDs',1,30,1,8,'')+`<span>5V and GND from a 5 V supply (up to 60 mA a LED at full white), its GND joined to the board's; DI from MOSI and CI from SCK (SPI mode 0 or 3, up to about 16 MHz), or two GPIO pins. Send 32 zero bits (start frame), then 4 bytes a LED: 0xE0 + brightness (0-31), blue, green, red; then at least ${Math.ceil(n/2)} more clock edges (4 bytes of 0xFF, the end frame) so the last LEDs get their data. LED frames shown: ${st.upd}.</span>`},
 svg:(p,pw)=>{const st=devOf(p),u=p.id,n=APN(p),P=mm6(1000/60),Wd=mm6(12),L=mm6(5),y0=-Wd-40,on=pw&&pw.on,cy=y0+Wd/2;
  let s=a6defs(u)+`<rect x="62" y="${y0+3}" width="${n*P+10}" height="${Wd}" rx="3" fill="#000" opacity=".2"/><rect x="60" y="${y0}" width="${n*P+10}" height="${Wd}" rx="3" fill="#18191c" stroke="#000"/>`
   +`<rect x="60" y="${y0}" width="${n*P+10}" height="3" rx="1.5" fill="#fff" opacity=".08"/>`;
  const pads=x=>[y0+mm6(2.2),y0+mm6(4.7),y0+mm6(7.3),y0+mm6(9.8)].map(y=>`<rect x="${(x-9).toFixed(1)}" y="${(y-4.5).toFixed(1)}" width="7" height="9" rx="1.5" fill="#d98c4e"/><rect x="${(x+2).toFixed(1)}" y="${(y-4.5).toFixed(1)}" width="7" height="9" rx="1.5" fill="#d98c4e"/>`).join('')+`<path d="M${x.toFixed(1)} ${y0+2}v${Wd-4}" stroke="#6b6b66" stroke-width="1" stroke-dasharray="3 3"/>`;
  s+=pads(66);
  for(let i=0;i<n;i++){const x=70+i*P+P/2,c=on&&st.col[i]||[0,0,0],g=(on&&st.gb[i]!=null?st.gb[i]:0)/31,r=c.map(v=>Math.min(255,v*g*1.25)|0),lit=r[0]+r[1]+r[2]>2,col=`rgb(${r[0]},${r[1]},${r[2]})`,br=Math.max(...r)/255;
   s+=`<rect x="${(x-L/2+1.5).toFixed(1)}" y="${(cy-L/2+2.5).toFixed(1)}" width="${L}" height="${L}" rx="2" fill="#000" opacity=".3"/><rect x="${(x-L/2).toFixed(1)}" y="${(cy-L/2).toFixed(1)}" width="${L}" height="${L}" rx="2" fill="url(#a6wh${u})" stroke="#c6c6bf"/>`
    +`<path d="M${(x+L/2-6).toFixed(1)} ${(cy-L/2).toFixed(1)}l6 6v-6z" fill="#bdbdb5"/>`
    +(lit?`<circle cx="${x.toFixed(1)}" cy="${cy.toFixed(1)}" r="${(L*1.1).toFixed(1)}" fill="${col}" opacity="${(.18+.3*br).toFixed(2)}"/>`:'')
    +`<circle cx="${x.toFixed(1)}" cy="${cy.toFixed(1)}" r="${(L*0.38).toFixed(1)}" fill="${lit?col:'#eceadb'}" stroke="#d7d4c2"/>`
    +(lit?`<circle cx="${x.toFixed(1)}" cy="${cy.toFixed(1)}" r="${(L*0.2).toFixed(1)}" fill="#fff" opacity="${(.4+.5*br).toFixed(2)}"/>`:`<rect x="${(x-4.5).toFixed(1)}" y="${(cy-3).toFixed(1)}" width="9" height="6" rx="1" fill="#2a2b2e" opacity=".6"/>`)
    +a6cap(u,x+L/2+6,y0+8,13,7,false,'#3a3430')+pads(70+(i+1)*P)}
  s+=a6silk(64,y0+mm6(2.2)+2,'5V',4.4,'end','#d8d8d0')+a6silk(64,y0+mm6(4.7)+2,'CI',4.4,'end','#d8d8d0')+a6silk(64,y0+mm6(7.3)+2,'DI',4.4,'end','#d8d8d0')+a6silk(64,y0+mm6(9.8)+2,'GND',4.4,'end','#d8d8d0');
  const W=[['#d72d2d','5V',y0+mm6(2.2)],['#f2c318','CI',y0+mm6(4.7)],['#2a9a3e','DI',y0+mm6(7.3)],['#1d1d1f','GND',y0+mm6(9.8)]];
  s+=W.map(([c,nm,yy],i)=>a6wire(`M62 ${yy}C${40-i*8} ${yy} ${i*20} ${yy+24} ${i*20} -14`,c,3)).join('')
   +`<rect x="-10" y="-16" width="80" height="14" rx="2" fill="url(#a6wh${u})" stroke="#b9bcb4"/>`+W.map((w,i)=>`<rect x="${i*20-2.5}" y="-12" width="5" height="6" fill="url(#a6au${u})"/>`).join('')
   +W.map(([c,nm],i)=>upright(p,i*20,10,svTag(i*20,10,nm,'middle'))).join('');
  return s+(run&&M&&on?svState(p,70+n*P/2,y0-12,st.upd+' LED frame'+(st.upd==1?'':'s')):'')},
 box:[-12,-mm6(12)-56,mm6(1000/60)*8+90,mm6(12)+72],pins:{'5V':[0,0],CI:[20,0],DI:[40,0],GND:[60,0]},cat:'APA102 addressable LED strip (SPI, 60 a metre)',wk:'board-apa102'});
