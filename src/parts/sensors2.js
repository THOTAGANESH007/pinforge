// ===== Parts group 2 (16 Dec 2026), from the PinForge parts list: IR obstacle sensor, ... =====
// Drawn after the user's photos of the real modules (no maker logos). Values from the data sheets of the chips on the modules; where a module has no data
// sheet of its own (the cheap breakout boards), the figure used is said in the comment and in the inspector text.

// a select in the inspector that may be changed while the program runs (data-sv: the part's state is kept, unlike data-a)
const svSel=(p,key,opts,dflt)=>{const v=(p.attrs||{})[key]??dflt;return `<select data-sv="${key}">${opts.map(o=>{const [val,lab]=Array.isArray(o)?o:[o,o];return `<option value="${val}"${v==val?' selected':''}>${lab}</option>`}).join('')}</select>`};
const svTxt=(x,y,s,c,sz,anc,w)=>`<text x="${x}" y="${y}" fill="${c||'#eef4fb'}" font-size="${sz||5.5}" text-anchor="${anc||'middle'}" font-family="monospace"${w?' font-weight="700"':''}>${s}</text>`;
// a label on the canvas next to a bare wire: dark tag, light text (reads on the light and the dark canvas); anc = where x is: start / middle / end
const svTag=(x,y,s,anc)=>{const w=s.length*3.4+5,x0=anc=='end'?x-w:anc=='start'?x:x-w/2;return `<rect x="${x0.toFixed(1)}" y="${y-6}" width="${w.toFixed(1)}" height="8" rx="2" fill="#1e2228" opacity=".9"/>`+svTxt(x0+w/2,y,s,'#e8eef6',5)};
// a readout tag that stays upright when the part is rotated (the part's group is rotated by 90 x rot degrees about its origin)
const upright=(p,x,y,svg)=>p.rot?`<g transform="rotate(${-90*p.rot} ${x} ${y})">${svg}</g>`:svg;
// header pins that leave the board downwards (the part's pins are on its bottom edge); x positions, labels above
const svHdrDown=(xs,names,lc)=>`<rect x="${xs[0]-8}" y="-13" width="${xs[xs.length-1]-xs[0]+16}" height="9" rx="1.5" fill="#141518"/>`
 +xs.map((x,i)=>`<rect x="${x-1.2}" y="-6" width="2.4" height="12" fill="#c9cdd2"/>`+svTxt(x,-17,names[i],lc,5.2)).join('');

// ---------- IR obstacle sensor module (the common FC-51 type): an IR LED and an IR photodiode side by side, an LM393 comparator and a trimmer.
// The comparator's output is open collector with a 10 k pull-up to VCC on the module: OUT is HIGH (at VCC) with nothing in front and goes LOW while an object
// reflects enough IR back; the "obstacle" LED lights then. 3.3-5 V. Module figures (sellers' sheets): range about 2-30 cm set by the trimmer, measured on a
// white surface; darker surfaces reflect less IR and are only seen much closer (the factors below are typical, not from a data sheet).
// CHECKED 16 Dec 2026: these modules have no maker data sheet, only sellers' sheets (FC-51 / HW-201: 3.3-5 V, 2-30 cm against a white wall, darker objects
//   closer, 35° angle, OUT low and the green LED on when something is seen, LM393 comparator) and the LM393's own sheet (TI: 2-36 V supply, open-collector
//   output, about 0.25 V low at 4 mA, 1.3 us response). Assumed here: 3.0 V as the lowest supply (the LM393 runs from 2 V; the sellers say 3.3 V), the 10 k
//   pull-up and 7 V limit (the IR LED's resistor), the reflection factors of grey and black. Not modelled: the 35° cone, sunlight (it can trigger these
//   modules: sellers advise indoor use), chatter right at the threshold (the comparator has no hysteresis resistor on most of these boards).
const IRREFL={white:1,grey:0.5,black:0.12};
function irSeen(p){const a=p.attrs||{};if(a.object!='yes')return false;return sv(p,'distance',10)<=sv(p,'range',15)*(IRREFL[a.surface]??1)}
regSensor('irobst',{name:'IR obstacle sensor',vmin:3.0,vmax:5.5,vabs:7,rhigh:10000,evt:1,group:'Sensors',pos:[440,140],
 attrs:{object:'no',distance:'10',surface:'white',range:'15'},
 state:()=>({tok:0}),
 drive:(p,st,pin)=>{if(pin!='OUT')return null;const pw=devPower(p);if(!pw.on)return null;return irSeen(p)?0:1},
 // "Pass an object": an object is in front for 0.2 s (a box on a conveyor, a hand waved past)
 act(p,st,a){if(a!='pass')return;if(!M||!run){log('IR obstacle sensor: run the simulation first');return}const at=(p.attrs=p.attrs||{});at.object='yes';const tok=++st.tok;ver++;M.setPin&&M.setPin();rdraw();
  sAt(200000,()=>{if(st.tok===tok)at.object='no'})},
 ins:p=>`<button data-sact="pass" class="tb" style="padding:4px 10px">Pass an object</button><span>object</span>${svSel(p,'object',[['no','nothing in front'],['yes','in front']],'no')}`
  +numIn(p,'distance','distance',0.5,80,0.5,10,'cm')+`<span>surface</span>${svSel(p,'surface',['white','grey','black'],'white')}`+numIn(p,'range','trimmer: range',2,30,1,15,'cm')
  +`<span>OUT is HIGH with nothing in front and goes LOW (obstacle LED on) while an object is closer than the range set by the blue trimmer (2-30 cm on a white surface). Grey surfaces are seen at about half that range, black ones only very close. OUT is pulled up to VCC by 10 k: power it from 3.3 V for pins that are not 5 V tolerant. 3.3-5 V.</span>`,
 svg:(p,pw)=>{const on=pw.on,seen=on&&irSeen(p),id=p.id;
  return `<defs><linearGradient id="ir${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2b6fc4"/><stop offset="1" stop-color="#1b4a8e"/></linearGradient>`
   +`<radialGradient id="irl${id}" cx=".4" cy=".35" r=".7"><stop offset="0" stop-color="#ffffff" stop-opacity=".95"/><stop offset="1" stop-color="#c8d8e4" stop-opacity=".85"/></radialGradient></defs>`
   // the two IR components stick out over the top edge, legs bent onto the board
   +`<path d="M-2 -126v-8M10 -126v-8M30 -126v-8M42 -126v-8" stroke="#c2c6cc" stroke-width="1.6"/>`
   +`<path d="M-4 -134v-12a8 8 0 0 1 16 0v12z" fill="url(#irl${id})" stroke="#9fb0bf" stroke-width=".8"/><rect x="-5.5" y="-136" width="19" height="3" rx="1" fill="#dfe8ef" stroke="#9fb0bf" stroke-width=".6"/><path d="M1 -138v-8M7 -138v-6" stroke="#9aa3ad" stroke-width="1.1"/>`
   +`<path d="M28 -134v-12a8 8 0 0 1 16 0v12z" fill="#1c1c20" stroke="#000" stroke-width=".8"/><rect x="26.5" y="-136" width="19" height="3" rx="1" fill="#26262b"/><path d="M31 -145a5 5 0 0 1 6 -4" stroke="#fff" stroke-opacity=".25" stroke-width="1.2" fill="none"/>`
   +(seen?`<g fill="none" stroke="#ff6b5a" stroke-width="1.4" opacity=".75"><path d="M4 -150l14 -9l18 9"/><path d="M-2 -151l20 -15l24 15"/></g>`:'')
   +`<rect x="-16" y="-126" width="72" height="138" rx="4" fill="url(#ir${id})" stroke="#0007" stroke-width="1.2"/><rect x="-13.5" y="-123.5" width="67" height="133" rx="3" fill="none" stroke="#fff" stroke-opacity=".14"/>`
   +[-2,10,30,42].map(x=>`<circle cx="${x}" cy="-118" r="2.6" fill="#d9b45c"/><circle cx="${x}" cy="-118" r="1" fill="#1a1d21"/>`).join('')
   // LM393 (SOIC-8), trimmer, resistors, mounting hole, two indicator LEDs
   +svChip(-11,-104,22,14,'393','',true)+[0,1,2,3].map(i=>`<rect x="${-9+i*5.5}" y="-107" width="2" height="3" fill="#b8bcc2"/><rect x="${-9+i*5.5}" y="-90" width="2" height="3" fill="#b8bcc2"/>`).join('')
   +`<rect x="20" y="-108" width="22" height="22" rx="2" fill="#2f6fe0" stroke="#173f8c"/><circle cx="31" cy="-97" r="7.5" fill="#f2f2f0" stroke="#9a9a9a"/><path d="M26.5 -97h9M31 -101.5v9" stroke="#8a8a8a" stroke-width="1.8"/>`
   +svSmd(-11,-80,10,5,'',`#1a1a1a`)+svSmd(2,-80,10,5,'',`#1a1a1a`)+svSmd(36,-80,10,5,'','#1a1a1a')+svSmd(-11,-36,10,5,'','#1a1a1a')+svSmd(30,-36,10,5,'','#1a1a1a')
   +`<circle cx="20" cy="-58" r="6.5" fill="#e4d9b8"/><circle cx="20" cy="-58" r="4.4" fill="#0e1319"/>`
   +svLed(-6,-58,on,'#ff3b30')+svLed(46,-58,seen,'#3dff6e')+svTxt(-6,-47,'PWR','#d6e6fb',4.2)+svTxt(46,-47,'OBS','#d6e6fb',4.2)
   +svHdrDown([0,20,40],['OUT','GND','VCC'],on?'#eef4fb':'#a9bbd3')},
 box:[-16,-170,72,182],pins:{OUT:[0,0],GND:[20,0],VCC:[40,0]},cat:'IR obstacle sensor (FC-51 type)',wk:'board-ir-obstacle'});

// ---------- EC11 rotary encoder module (the round 5-pin board: GND, S1, S2, KEY, 5V). Alps EC11 data: two contacts (A = S1, B = S2) to a common
// pin, here GND; 20 detents and 20 pulses a turn, so one click is a full quadrature cycle: both outputs high at rest, turning clockwise S1 falls first,
// then S2, then S1 rises, then S2 (S2 leads when turning anticlockwise). The 30-detent version gives 15 pulses: one click = half a cycle (both outputs change
// once). Contact chatter up to 3 ms after each edge (Alps EC11E: chattering 3 ms max, bounce 2 ms max, with 5 k pull-ups at 360° a second). S1 and S2 have
// 10 k pull-ups to the module's 5V pin; KEY (the push switch, to GND) has none on these boards, so the pin needs its own pull-up.
// CHECKED 16 Dec 2026 against Alps EC11 sheets (EC11 series catalogue pages: chipdip / dtsheet / avnet copies): contacts rated 10 mA 5 V DC; versions
//   20 detents / 20 pulses (rest: both contacts open) and 30 detents / 15 pulses (rest alternates); A leads B clockwise; chattering 3 ms max, bounce 2 ms
//   max (EC11E). Some EC11 versions give 5 ms: the bouncing here stays within 3 ms. NOT in the sheets (assumed): the push switch's bounce (up to about
//   3.5 ms here), the module's 10 k pull-ups (what these boards carry), its 2.5-5.5 V use and 7 V limit.
const ENC_SEQ=[[1,1],[0,1],[0,0],[1,0]];   // (S1, S2) contact states along a clockwise cycle: 1 = open (high), 0 = closed to GND
function encSeed(p,st){let s=0;for(const ch of p.id)s=(s*31+ch.charCodeAt(0))>>>0;return ()=>{s=(s*1103515245+12345+(++st.rn)*7919)>>>0;return s/4294967296}}
regSensor('ec11',{name:'EC11 rotary encoder',vmin:2.5,vmax:5.5,vabs:7,rhigh:10000,evt:1,group:'Buttons and inputs',pos:[420,200],
 attrs:{detents:'20',speed:'8',bounce:'real',key:'released'},
 state:()=>({a:1,b:1,k:0,ph:0,pos:0,rn:0,busy:0,tok:0,q:0}),
 // one click: the cycle steps of a click, spaced over the time a hand takes (speed = clicks a second), each contact edge with bounce
 act(p,st,a){if(!M||!run){log('EC11 rotary encoder: run the simulation first');return}
  if(a=='press'){const tok=++st.tok;this.key(p,st,1);sAt(250000,()=>{if(st.tok===tok&&(p.attrs||{}).key!='held')this.key(p,st,0)});return}
  const m=/^(cw|ccw)(\d+)$/.exec(a);if(!m)return;const dir=m[1]=='cw'?1:-1,n=+m[2],half=(p.attrs||{}).detents=='30';
  const per=1e6/Math.max(0.5,sv(p,'speed',8)),steps=half?2:4,rnd=encSeed(p,st),bnc=(p.attrs||{}).bounce!='none';
  let t=st.q>M.cy?(st.q-M.cy)/M.sysclk()*1e6:0;   // after clicks still in progress
  for(let i=0;i<n;i++){for(let k=0;k<steps;k++){t+=per/steps*(0.7+0.6*rnd());const at=t;
    sAt(at,()=>{st.ph=(st.ph+dir+4)%4;const [na,nb]=ENC_SEQ[st.ph],ch=na!==st.a?'a':'b',want=ch=='a'?na:nb;st[ch]=want;
     // its bounce: a new edge cancels what is left of the last one (st.bg; st.rn is the random generator's own counter)
     if(bnc){const g=st.bg=(st.bg||0)+1,n2=1+Math.floor(rnd()*3);for(let j=0;j<n2;j++){const w=(150+rnd()*900)*(1-j/n2),s0=(j+0.3)*700*rnd();sAt(s0,()=>{if(st.bg===g)st[ch]=want^1});sAt(s0+w,()=>{if(st.bg===g)st[ch]=want})}}
     if(k===steps-1)st.pos+=dir})}}
  st.q=M.cy+Math.round(t*1e-6*M.sysclk())},
 key(p,st,down){st.k=down?1:0;const rnd=encSeed(p,st);if((p.attrs||{}).bounce=='none')return;const g=st.kg=(st.kg||0)+1;
  for(let j=0;j<3;j++){const s0=(j+0.4)*(down?1200:600)*rnd(),w=100+rnd()*400;sAt(s0,()=>{if(st.kg===g)st.k=down?0:1});sAt(s0+w,()=>{if(st.kg===g)st.k=down?1:0})}},
 tick(p,st,t){const want=(p.attrs||{}).key=='held'?1:0;if(want!==st.kh){st.kh=want;if(M&&run)this.key(p,st,want);else st.k=want}},
 drive:(p,st,pin)=>{const pw=devPower(p);if(!pw.gnd)return null;   // the contacts switch to the module's GND
  if(pin=='KEY')return st.k?0:null;                                 // no pull-up on KEY: open = floating
  if(pin=='S1'||pin=='S2'){const c=pin=='S1'?st.a:st.b;if(!c)return 0;return pw.on?1:null}return null},
 ins:p=>`<button data-sact="ccw1" class="tb" style="padding:4px 10px">◀ 1 click</button><button data-sact="cw1" class="tb" style="padding:4px 10px">1 click ▶</button>`
  +`<button data-sact="ccw10" class="tb" style="padding:4px 10px">◀ 10</button><button data-sact="cw10" class="tb" style="padding:4px 10px">10 ▶</button><button data-sact="press" class="tb" style="padding:4px 10px">Press</button>`
  +`<span>knob</span>${svSel(p,'key',[['released','released'],['held','held down']],'released')}`+numIn(p,'speed','turning speed',0.5,100,0.5,8,'clicks/s')
  +`<span>clicks a turn</span>${svSel(p,'detents',[['20','20 (20 pulses: 1 cycle a click)'],['30','30 (15 pulses: half a cycle a click)']],'20')}<span>contacts</span>${svSel(p,'bounce',[['real','bounce (up to 3 ms)'],['none','ideal']],'real')}`
  +`<span>Both outputs are high at rest. Clockwise, S1 falls before S2; anticlockwise, S2 falls first. S1 and S2 have 10 k pull-ups to the 5V pin (power the module from 3.3 V for pins that are not 5 V tolerant); KEY closes to GND and has no pull-up: turn on the pin's pull-up. The contacts bounce for up to 5 ms: debounce, or decode with a state table that ignores invalid steps.</span>`,
 svg:(p,pw)=>{const st=devOf(p),ang=(st.pos*360/((p.attrs||{}).detents=='30'?30:20))%360,id=p.id,on=pw.on;
  return `<defs><radialGradient id="ek${id}" cx=".38" cy=".32" r=".75"><stop offset="0" stop-color="#4a4d55"/><stop offset="1" stop-color="#111215"/></radialGradient>`
   +`<radialGradient id="ec${id}" cx=".4" cy=".35" r=".7"><stop offset="0" stop-color="#7fb4ff"/><stop offset="1" stop-color="#2f6fd6"/></radialGradient>`
   +`<linearGradient id="ep${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2a63b8"/><stop offset="1" stop-color="#1c4482"/></linearGradient></defs>`
   +`<circle cx="40" cy="-56" r="66" fill="url(#ep${id})" stroke="#0007" stroke-width="1.2"/><circle cx="40" cy="-56" r="63.5" fill="none" stroke="#fff" stroke-opacity=".14"/>`
   // the encoder's square metal frame and the green body under the knob, its three contact pins (A, C, B) and two frame tabs
   +`<rect x="8" y="-102" width="64" height="64" rx="3" fill="#c9ced4" stroke="#7d848c"/><rect x="13" y="-97" width="54" height="54" rx="2" fill="#2f8a5a"/>`
   +[24,40,56].map(x=>`<rect x="${x-2.5}" y="-38" width="5" height="8" fill="#d9b45c"/>`).join('')+`<rect x="5" y="-75" width="4" height="10" fill="#aeb4bb"/><rect x="71" y="-75" width="4" height="10" fill="#aeb4bb"/>`
   +`<g transform="rotate(${ang.toFixed(1)} 40 -70)"><circle cx="40" cy="-70" r="31" fill="url(#ek${id})" stroke="#000" stroke-width="1"/>`
   +Array.from({length:24},(_,i)=>{const a=i*15*Math.PI/180;return `<path d="M${(40+29*Math.sin(a)).toFixed(1)} ${(-70-29*Math.cos(a)).toFixed(1)}L${(40+31*Math.sin(a)).toFixed(1)} ${(-70-31*Math.cos(a)).toFixed(1)}" stroke="#55585f" stroke-width="1.4"/>`}).join('')
   +`<circle cx="40" cy="-70" r="17" fill="url(#ec${id})" stroke="#1b4a9a"/><rect x="38.6" y="-99" width="2.8" height="11" rx="1.2" fill="#f4f4f0"/></g>`
   +(st.k?`<circle cx="40" cy="-70" r="17" fill="#000" opacity=".25"/>`:'')
   +[0,20,40,60,80].map((x,i)=>`<rect x="${x-1.2}" y="-6" width="2.4" height="12" fill="#c9cdd2"/><circle cx="${x}" cy="-6" r="3.6" fill="#d9b45c"/><circle cx="${x}" cy="-6" r="1.3" fill="#8a6a26"/>`+svTxt(x,-15,['GND','S1','S2','KEY','5V'][i],on?'#eef4fb':'#a9bbd3',5.4)).join('')},
 box:[-26,-122,132,134],pins:{GND:[0,0],S1:[20,0],S2:[40,0],KEY:[60,0],VCC:[80,0]},cat:'EC11 rotary encoder module',wk:'wokwi-ky-040'});

// ---------- YF-S201 water flow sensor: a turbine with a magnet and a Hall-effect sensor. Seller's data sheet (label on the body: 1-30 L/min, 5-24 V,
// 1.75 MPa): F (Hz) = 7.5 x Q (L/min), i.e. 450 pulses a litre, duty about 50 %; output high above 4.7 V at a 5 V supply, low below 0.5 V (a Hall sensor
// with a pull-up: here 10 k to VCC, a usual figure). Below about 1 L/min the turbine stands still (no pulses); above 30 L/min it still pulses but it is
// outside the rated range. It needs at least 4.5 V. On 5 V its output is a 5 V signal: a 5 V tolerant pin, or a divider.
// CHECKED 16 Dec 2026 against the maker's sheet (SEA, "MODEL: YF-S201", the cdn.shopify copy) and Seeed's (wiki, a seller): working 4.5-24 V (normal 5-18 V),
//   15 mA at 5 V, load 10 mA at most, 1-30 L/min, 1.75 MPa, wires red +, black GND, yellow signal; output high > 4.7 V and low < 0.5 V at 5 V, duty 50 +- 10 %
//   (Seeed). The maker's own test table gives the pulse rate: 2 L/min 16 Hz, 4 -> 32.5, 6 -> 49.3, 8 -> 65.5, 10 -> 82, 12 -> 90.2: about 8.1 Hz per L/min
//   at low flow, 7.5 at 12 L/min. The F = 7.5 x Q (450 a litre) that sellers print matches it only near 12 L/min. The model follows the maker's table
//   (straight lines between its points); NOT in it (assumed): below 2 L/min 8 Hz per L/min and nothing under 1 L/min, above 12 L/min F = 7.5 x Q (the
//   table stops there), the 10 k pull-up, the 26 V limit.
const FLOW_TAB=[[2,16],[4,32.5],[6,49.3],[8,65.5],[10,82],[12,90.2]];
function flowHz(q){if(q<1)return 0;if(q<=2)return 8*q;if(q>=12)return 7.5*q;
 for(let i=1;i<FLOW_TAB.length;i++){const [q0,f0]=FLOW_TAB[i-1],[q1,f1]=FLOW_TAB[i];if(q<=q1)return f0+(q-q0)/(q1-q0)*(f1-f0)}return 7.5*q}
function flowStep(p,st,tok){if(st.tok!==tok)return;const q=sv(p,'flow',0),pw=devPower(p);
 if(!pw.on||q<1){st.spin=0;return}   // the turbine stops; the output stays where it is (the magnet stops at either pole)
 const f=flowHz(q),half=5e5/f*(1+0.01*Math.sin(st.n*1.7));   // a slightly uneven turbine: +-1 %
 sAt(half,()=>{if(st.tok!==tok)return;st.out^=1;if(st.out)st.n++;flowStep(p,st,tok)})}
// the YF-S201's window: water in the chamber and in both pipe ends, streaks that move with the flow, and the 6-blade turbine
function flowWin(p,st,q){const t=devNow(),dt=st.at==null||!run?0:Math.max(0,Math.min(0.5,t-st.at));st.at=run?t:null;
 const wet=q>0,turn=run&&q>=1,f=turn?flowHz(q):0;
 st.ang=(st.ang+360*f/30*dt)%360;st.wph=(st.wph+(run&&wet?q*9*dt:0))%24;   // streaks move about 9 px a second per L/min
 const a=st.ang,id=p.id,ph=st.wph;
 const streaks=(x0,x1)=>{let h='';for(let x=x0-24+ph;x<x1;x+=24){const xa=Math.max(x0,x),xb=Math.min(x1,x+11);if(xb>xa)h+=`<path d="M${xa.toFixed(1)} -80h${(xb-xa).toFixed(1)}" stroke="#e6f6ff" stroke-width="2.2" stroke-linecap="round" opacity=".85"/>`}return h};
 return `<defs><radialGradient id="fw${id}" cx=".5" cy=".5" r=".6"><stop offset="0" stop-color="${wet?'#7cc7f2':'#3a4250'}"/><stop offset="1" stop-color="${wet?'#2f86c4':'#22272f'}"/></radialGradient></defs>`
  // water in the two pipe ends (the threads' openings), moving left to right
  +(wet?`<rect x="-56" y="-86" width="42" height="12" rx="2" fill="#3c9ad6" opacity=".9"/><rect x="94" y="-86" width="42" height="12" rx="2" fill="#3c9ad6" opacity=".9"/>`+(run?streaks(-56,-14)+streaks(94,136):''):'')
  // the window: a clear plastic disc over the chamber
  +`<circle cx="40" cy="-80" r="30" fill="url(#fw${id})" stroke="#9fb3c4" stroke-width="1.6"/>`
  +(wet&&run?`<circle cx="40" cy="-80" r="24" fill="none" stroke="#e6f6ff" stroke-width="1.4" stroke-dasharray="5 9" stroke-dashoffset="${(-ph*2).toFixed(1)}" opacity=".7"/>`:'')
  // the turbine: 6 curved blades on a hub, turning
  +`<g transform="rotate(${a.toFixed(1)} 40 -80)">`+Array.from({length:6},(_,i)=>{const k=i*Math.PI/3;
    const x1=40+5*Math.cos(k),y1=-80+5*Math.sin(k),x2=40+25*Math.cos(k+0.28),y2=-80+25*Math.sin(k+0.28),cx=40+16*Math.cos(k-0.25),cy=-80+16*Math.sin(k-0.25);
    return `<path d="M${x1.toFixed(2)} ${y1.toFixed(2)}Q${cx.toFixed(2)} ${cy.toFixed(2)} ${x2.toFixed(2)} ${y2.toFixed(2)}" stroke="#f2f4f6" stroke-width="5" stroke-linecap="round" fill="none"/>`}).join('')
  +`<circle cx="40" cy="-80" r="6.5" fill="#dfe3e8" stroke="#8a929b"/><circle cx="40" cy="-80" r="2.2" fill="#d23b2e"/></g>`   // the red dot: the magnet the Hall sensor counts
  +`<path d="M18 -100a30 30 0 0 1 22 -10" stroke="#fff" stroke-opacity=".35" stroke-width="3" fill="none" stroke-linecap="round"/>`}   // a glint on the clear lid
regSensor('yfs201',{name:'YF-S201 flow sensor',vmin:4.5,vmax:24,vabs:26,rhigh:10000,evt:1,group:'Sensors',pos:[420,160],
 attrs:{flow:'0'},
 state:()=>({out:1,n:0,tok:0,spin:0,ang:0,wph:0,at:null}),
 tick(p,st,t){if(!M||!run)return;const q=sv(p,'flow',0),pw=devPower(p);
  if(pw.gnd&&pw.v>0&&pw.v<4.5)swarn(st,'low',p.id+' (YF-S201): its supply is '+pw.v+' V, but the Hall sensor inside needs at least 4.5 V (5-24 V): it gives no pulses. Power it from 5 V.');
  if(q>30)swarn(st,'max',p.id+' (YF-S201): '+q+' L/min is above the rated 30 L/min: it still pulses, but the reading is not guaranteed.');
  if(pw.on&&q>=1&&!st.spin){st.spin=1;flowStep(p,st,++st.tok)}else if(!(pw.on&&q>=1))st.spin=0},
 drive:(p,st,pin)=>{if(pin!='OUT')return null;const pw=devPower(p);if(!pw.on)return null;return st.out?1:0},
 ins:p=>numIn(p,'flow','flow',0,40,0.5,0,'L/min')+`<span>OUT pulses at the rate in the maker's table: 16 a second at 2 L/min, 49.3 at 6, 82 at 10, 90.2 at 12 (now ${flowHz(sv(p,'flow',0)).toFixed(1)} a second). The usual formula, flow (L/min) = pulses a second / 7.5 (450 a litre), is right near 12 L/min; at 2-10 L/min it reads about 8 % high: calibrate with a measured volume. No pulses below about 1 L/min (the turbine does not turn); rated 1-30 L/min. Needs 4.5-24 V (5 V on these boards); OUT then idles at 5 V through its pull-up: use a 5 V tolerant pin (Blue Pill PA8-PA15, PB6-PB15) or a divider.</span>`,
 svg:(p,pw)=>{const st=devOf(p),q=sv(p,'flow',0),id=p.id,litres=st.n/450;
  const thread=(x0)=>`<rect x="${x0}" y="-99" width="46" height="38" rx="3" fill="url(#ft${id})" stroke="#000" stroke-width="1"/>`+Array.from({length:7},(_,i)=>`<path d="M${x0+5+i*6} -99v38" stroke="#000" stroke-opacity=".55" stroke-width="1.4"/>`).join('');
  return `<defs><linearGradient id="ft${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a3c40"/><stop offset=".45" stop-color="#1d1e21"/><stop offset="1" stop-color="#0d0e10"/></linearGradient>`
   +`<radialGradient id="fb${id}" cx=".45" cy=".4" r=".7"><stop offset="0" stop-color="#34363b"/><stop offset="1" stop-color="#111214"/></radialGradient></defs>`
   +thread(-58)+thread(92)
   // the body: a round turbine housing with a lid, four screws and the label
   +`<rect x="-14" y="-110" width="108" height="60" rx="8" fill="url(#ft${id})" stroke="#000"/>`
   +`<circle cx="40" cy="-80" r="42" fill="url(#fb${id})" stroke="#000" stroke-width="1.2"/><circle cx="40" cy="-80" r="38" fill="none" stroke="#45484e" stroke-width="1"/>`
   +[[12,-108],[68,-108],[12,-52],[68,-52]].map(([x,y])=>`<circle cx="${x}" cy="${y}" r="4.6" fill="#c3c8ce" stroke="#6d757d" stroke-width=".8"/><path d="M${x-2.6} ${y}h5.2M${x} ${y-2.6}v5.2" stroke="#6d757d" stroke-width="1.2"/>`).join('')
   // a see-through window (user, 17 Dec 2026: the flow must be visible): the turbine turns with the flow and the water moves through the pipe.
   // The real turbine turns about as many times a second as it gives pulses (up to ~225 at 30 L/min): drawn 30 times slower so it can be followed.
   +flowWin(p,st,q)
   +`<path d="M-48 -116h40m-6 -4l6 4l-6 4" fill="none" stroke="#8a9097" stroke-width="1.8"/>`   // flow direction arrow (in on the left)
   // the cable: red, yellow, black wires to a small connector
   +`<path d="M36 -40c0 10 -16 10 -20 22M40 -40c0 10 0 12 0 22M44 -40c0 10 16 10 20 22" fill="none" stroke-width="3.2" stroke-linecap="round"/>`
   +`<path d="M36 -40c0 10 -16 10 -20 22" fill="none" stroke="#d72d2d" stroke-width="3"/><path d="M40 -40c0 10 0 12 0 22" fill="none" stroke="#f0c419" stroke-width="3"/><path d="M44 -40c0 10 16 10 20 22" fill="none" stroke="#1a1a1a" stroke-width="3"/>`
   +`<rect x="10" y="-20" width="60" height="12" rx="2" fill="#141518"/>`+[20,40,60].map((x,i)=>`<rect x="${x-1.2}" y="-8" width="2.4" height="14" fill="#c9cdd2"/>`+svTxt(x,-12,['VCC','OUT','GND'][i],'#cfd6df',4.6)).join('')
   +(run&&M&&pw.on?upright(p,40,-128,pill(40,-128,q>=1?q.toFixed(1)+' L/min · '+litres.toFixed(2)+' L':'no flow')):'')},
 box:[-60,-130,200,142],pins:{VCC:[20,0],OUT:[40,0],GND:[60,0]},cat:'YF-S201 water flow sensor',wk:'board-yf-s201'});

// ---------- DS18B20 waterproof probe (Maxim DS18B20 data sheet, 19-7487 Rev 4, 1/15): 1-Wire on DQ (open drain: the probe only ever pulls DQ low; a 4.7 k
// resistor from DQ to VDD makes the highs). Every event is timed from the master's falling edges, as in the chip:
//   reset: the master holds DQ low >= 480 us; 15-60 us after it lets go the DS18B20 answers with a presence pulse (60-240 us low; here 30 us, 120 us)
//   write slot: the DS18B20 samples DQ 15-60 us after the falling edge (here 30 us): a master that releases within 15 us writes 1, one that holds >= 60 us writes 0
//   read slot: the master pulls low >= 1 us and lets go; for a 0 the DS18B20 holds DQ low until about 28 us after the edge (data valid for 15 us), so sample before 15 us
// ROM commands F0 search, 33 read, 55 match, CC skip, EC alarm search; function commands 44 convert, 4E write, BE read, 48 copy, B8 recall, B4 read power supply.
// Power-up temperature register +85 C (0550h); configuration 7Fh (12 bits). Conversion time (max) 93.75 ms x 2^(bits - 9).
// Parasite power: VDD wired to GND, the probe runs from DQ; during a conversion or a Copy Scratchpad it needs a strong pull-up (the pin driven high) within 10 us.
// CHECKED 16 Dec 2026 against the data sheet (19-7487 Rev 4) line by line:
//   from the data sheet: VDD 3.0-5.5 V, any pin -0.5 to +6.0 V; reset >= 480 us; presence 15-60 us after, 60-240 us long; slots 60-120 us, write 0 60-120 us,
//     write 1 1-15 us, read data valid 15 us; tCONV 93.75 / 187.5 / 375 / 750 ms (maximum); tWR 10 ms; strong pull-up within 10 us (tSPON) after 44h and 48h;
//     power-up 85 C and 12 bits; scratchpad byte 5 FFh, byte 7 10h; alarm: only bits 11-4 of the temperature are compared, T <= TL or T >= TH sets it;
//     read slots answer 0 while a conversion (VDD powered only) or a recall is in progress; note 13: parasite power and a reset low > 960 us can cause a
//     power-on reset; parasite power is not recommended above +100 C.
//   NOT in the data sheet (assumed): the factory EEPROM values TH 4Bh, TL 46h (what most parts ship with); scratchpad byte 6 (0Ch here); the recall time
//     (100 us here); the exact moments inside the allowed windows (presence 30 us after, 120 us long; write sampled at 30 us; read 0 held to 28 us);
//     conversions take exactly the maximum time (real parts are usually faster); the reading has no error (the data sheet allows +-0.5 C from -10 to +85 C).
const OW_CRC=(bytes)=>{let c=0;for(const b0 of bytes){let b=b0;for(let i=0;i<8;i++){const mix=(c^b)&1;c>>=1;if(mix)c^=0x8C;b>>=1}}return c};
// is DQ held low by the master (or by a short to GND)? The probe's own and other probes' drives are left out.
function owMasterLow(node){const a=NC,b=NCv;NCv=-1;drvBusy=true;let o;try{const c=netCache();o=c.m[c.f(node)]}finally{drvBusy=false;NC=a;NCv=b}return !!(o&&o.lo)}
// pull-up on a line: an external resistor to a supply (ohm, from the net without resistors merged), else the board pin's own pull-up
function owPull(node){const g=netf(true),gr=g(node);let r=null;
 for(const t of parts){if(t.type!='res')continue;const a=g(t.id+':1'),b=g(t.id+':2'),val=Math.max(1,+(t.attrs||{}).value||220);
  if(a==gr&&railV(g,t.id+':2')>0)r=r?1/(1/r+1/val):val;else if(b==gr&&railV(g,t.id+':1')>0)r=r?1/(1/r+1/val):val}
 if(r)return{r,ext:1};const f=netf();for(const m of netMembers(f).get(f(node))||[])if(m.startsWith(BID+':')){const s=S[base(m.slice(BID.length+1))];if(s&&s.m=='INPUT_PULLUP')return{r:40000,int:1}}return null}
function dsRom(p){let s=0;for(const ch of p.id+((p.attrs||{}).serial||''))s=(s*131+ch.charCodeAt(0))>>>0;const r=[0x28];for(let i=0;i<6;i++){s=(s*1103515245+12345)>>>0;r.push((s>>>16)&255)}r.push(OW_CRC(r));return r}
const dsBits=bytes=>{const o=[];for(const b of bytes)for(let i=0;i<8;i++)o.push((b>>i)&1);return o};
function dsRaw(p,st){const T=clamp(sv(p,'temperature',22.5),-55,125),res=9+((st.cfg>>5)&3),mask=~((1<<(12-res))-1)&0xFFFF;return (Math.round(T*16)&0xFFFF)&mask}
// byte 6 (reserved in the data sheet): 0Ch after power-up and after a failed conversion, else 10h minus the low 4 bits of the temperature, as genuine
// Maxim parts do (C. Petrich's study of DS18B20 parts, and the power-up / insufficient-power checks of the DallasTemperature library)
const dsPad=st=>{const b=[st.temp&255,st.temp>>8,st.th,st.tl,st.cfg|0x1F,0xFF,st.b6==null?0x0C:st.b6,0x10];b.push(OW_CRC(b));return b};
regSensor('ds18b20',{name:'DS18B20 probe',vmin:3.0,vmax:5.5,vabs:6,evt:1,group:'Sensors',pos:[440,180],
 attrs:{temperature:'22.5'},
 state:()=>({ph:'idle',mlow:0,fAt:0,lo:0,tok:0,tx:[],onTx:null,rxn:0,rxi:0,rxv:0,onRx:null,busy:0,bk:'',pe:0,temp:0x0550,th:0x4B,tl:0x46,cfg:0x7F,ee:[0x4B,0x46,0x7F],alarm:0,pon:null,conv:null,b6:0x0C}),
 // powered from VDD, or parasite (VDD on GND, DQ pulled up)?
 pwr(p){const f=netf(),pw=devPower(p);if(pw.on)return{on:1};if(netHasGnd(f,p.id+':GND')&&netHasGnd(f,p.id+':VCC')&&owPull(p.id+':DQ'))return{on:1,par:1};return{on:0}},
 tick(p,st,t){if(!M||!run){st.mlow=0;return}const d=I2CD.ds18b20,P=d.pwr(p);
  if(!P.on){if(st.pon!=null){st.pon=null;st.pe++;st.conv=null;st.busy=0;st.ph='idle';st.temp=0x0550}const f=netf();if(!netHasGnd(f,p.id+':VCC')&&!railV(f,p.id+':VCC')&&netHasGnd(f,p.id+':GND'))swarn(st,'vdd',p.id+' (DS18B20): VDD (red) is not connected. Wire it to 3.3 V or 5 V, or to GND for parasite power (then DQ needs its pull-up).');return}
  if(st.pon==null){st.pon=t;const e=st.ee;st.th=e[0];st.tl=e[1];st.cfg=e[2];st.temp=0x0550;st.b6=0x0C}   // power-on: 85 C, the EEPROM copied into the scratchpad
  const low=owMasterLow(p.id+':DQ');
  if(low&&!st.mlow){st.mlow=1;st.fAt=M.cy;d.slot(p,st)}
  else if(!low&&st.mlow){st.mlow=0;const w=(M.cy-st.fAt)/M.sysclk()*1e6;
   if(st.conv&&st.conv.rel==null){st.conv.rel=M.cy;if(P.par){const cv=st.conv;sAt(10,()=>d.strong(p,st,cv));sAt(Math.max(20,cv.ms*1000-(M.cy-cv.at)/M.sysclk()*1e6-500),()=>d.strong(p,st,cv))}}
   if(w>=480){if(P.par&&w>960){st.pe++;st.conv=null;st.busy=0;const e=st.ee;st.th=e[0];st.tl=e[1];st.cfg=e[2];st.temp=0x0550;st.b6=0x0C;   // note 13: a power-on reset
     swarn(st,'por',p.id+' (DS18B20): with parasite power DQ was held low for '+w.toFixed(0)+' us. Longer than 960 us the probe can run out of power and restart (data sheet, note 13): its scratchpad went back to the power-up values (+85 °C, TH, TL and configuration from the EEPROM). Keep the reset pulse between 480 and 960 us.')}
    d.reset(p,st)}
   else if(w>120){st.tok++;st.ph='idle';st.tx=[];st.rxn=0;swarn(st,'rst',p.id+' (DS18B20): DQ was held low for '+w.toFixed(0)+' us: too long for a time slot (at most 120 us) and too short for a reset (at least 480 us). The probe ignores the bus until a proper reset.')}
   else if(w>15&&w<60&&st.rxn>0)swarn(st,'w',p.id+' (DS18B20): a write slot held DQ low for '+w.toFixed(1)+' us. The probe samples between 15 and 60 us after the falling edge, so this bit can be read either way: release within 15 us for a 1, hold at least 60 us for a 0.')}
  if(P.par&&sv(p,'temperature',22.5)>100)swarn(st,'par100',p.id+' (DS18B20): parasite power above +100 °C is not recommended by the data sheet: leakage inside the probe can stop it from answering. Power VDD from 3.3 V or 5 V.');
  const pl=owPull(p.id+':DQ');
  if(!pl)swarn(st,'pull',p.id+' (DS18B20): DQ has no pull-up. 1-Wire needs a resistor (4.7 k) from DQ to VDD: the probe and the master only pull the line low.');
  else if(pl.int)swarn(st,'pullw',p.id+' (DS18B20): only the pin\'s own pull-up (about 40 k) holds DQ high. That is too weak for 1-Wire on a real cable (slow rising edges): use a 4.7 k resistor to VDD.');
 },
 // parasite power: during a conversion or a copy to the EEPROM DQ must be driven high by the pin (push-pull), within 10 us of the command and until it ends
 strong(p,st,cv){if(st.conv!==cv||cv.bad)return;const f=netf();
  const on=nodes().some(m=>f(m)===f(p.id+':DQ')&&m.startsWith(BID+':')&&(s=>s&&s.m=='OUTPUT'&&!s.od&&s.o==1)(S[base(m.slice(BID.length+1))]));
  if(!on){cv.bad=1;if(cv.copy)swarn(st,'parc',p.id+' (DS18B20): parasite power (VDD on GND) needs a strong pull-up while Copy Scratchpad (48h) writes the EEPROM: drive DQ high (push-pull) within 10 us of the command and keep it high for 10 ms. The pull-up resistor alone cannot supply the write current, so TH, TL and the configuration were not saved.');
   else swarn(st,'par',p.id+' (DS18B20): parasite power (VDD on GND) needs a strong pull-up during a conversion: drive DQ high (push-pull) within 10 us of the Convert T command and keep it high until the conversion ends. The pull-up resistor alone cannot supply the 1.5 mA, so the conversion fails: the probe reports 127.94 °C (07FFh).')}},
 // a falling edge of the master starts a time slot
 slot(p,st){const d=I2CD.ds18b20,tok=st.tok;
  if(st.ph=='presence')return;
  if(st.tx.length){const b=st.tx.shift();if(!b){st.lo=1;drvDirty();sAt(28,()=>{if(st.tok===tok)st.lo=0})}if(!st.tx.length&&st.onTx){const f=st.onTx;st.onTx=null;sAt(60,()=>{if(st.tok===tok)f()})}return}
  if(st.rxn>0){sAt(30,()=>{if(st.tok!==tok)return;const bit=owMasterLow(p.id+':DQ')?0:1;st.rxv|=bit<<st.rxi;st.rxi++;if(st.rxi>=st.rxn){const v=st.rxv,f=st.onRx;st.rxn=0;st.onRx=null;f(v)}});return}
  if(st.ph=='busy'&&M.cy<st.busy&&(st.bk=='recall'||st.bk=='conv'&&!d.pwr(p).par)){st.lo=1;drvDirty();sAt(28,()=>{if(st.tok===tok)st.lo=0})}},   // a read slot during a conversion (VDD powered) or a recall answers 0
 rx(st,n,f){st.rxn=n;st.rxi=0;st.rxv=0;st.onRx=f},
 tx(st,bits,f){st.tx=bits.slice();st.onTx=f||null},
 reset(p,st){const d=I2CD.ds18b20,tok=++st.tok;st.tx=[];st.rxn=0;st.onRx=st.onTx=null;st.ph='presence';
  if(st.conv&&M.cy<st.busy){}   // a conversion in progress finishes anyway
  sAt(30,()=>{if(st.tok!==tok)return;st.lo=1;sAt(120,()=>{if(st.tok!==tok)return;st.lo=0;st.ph='rom';d.rx(st,8,c=>d.romCmd(p,st,c))})})},
 romCmd(p,st,c){const d=I2CD.ds18b20,rom=dsRom(p);
  if(c==0x33){if(parts.filter(q=>q.type=='ds18b20').length>1)swarn(st,'rr',p.id+' (DS18B20): READ ROM (33h) with more than one probe on the bus: they all answer at once and the code read is garbage. Use SEARCH ROM (F0h), or MATCH ROM with known codes.');d.tx(st,dsBits(rom),()=>{st.ph='func';d.rx(st,8,c=>d.fnCmd(p,st,c))});return}
  if(c==0xCC){st.ph='func';d.rx(st,8,c=>d.fnCmd(p,st,c));return}
  if(c==0x55){d.rx(st,32,lo=>d.rx(st,32,hi=>{const ok=dsBits(rom).every((b,i)=>b===(((i<32?lo:hi)>>>(i&31))&1));if(ok){st.ph='func';d.rx(st,8,c=>d.fnCmd(p,st,c))}else st.ph='idle'}));return}
  if(c==0xF0||c==0xEC){if(c==0xEC&&!st.alarm){st.ph='idle';return}const bits=dsBits(rom);let i=0;
   const step=()=>{if(i>=64){st.ph='idle';return}const b=bits[i];d.tx(st,[b,b^1],()=>d.rx(st,1,dir=>{if(dir!==b){st.ph='idle';return}i++;step()}))};step();return}
  st.ph='idle'},
 fnCmd(p,st,c){const d=I2CD.ds18b20,P=d.pwr(p);
  if(c==0x44){const res=9+((st.cfg>>5)&3),ms=93.75*(1<<(res-9)),pe=st.pe;st.ph='busy';st.bk='conv';st.busy=M.cy+Math.round(ms*1e-3*M.sysclk());st.conv={at:M.cy,rel:null,ms};const conv=st.conv;
   // the alarm compares only bits 11-4 of the temperature (whole degrees, rounded down) with TH and TL (signed bytes): T <= TL or T >= TH
   sAt(ms*1000,()=>{if(st.pe!==pe)return;const raw=conv.bad?0x07FF:dsRaw(p,st);st.temp=raw;st.b6=conv.bad?0x0C:0x10-(raw&15);const ti=((raw<<16)>>16)>>4,th=(st.th<<24)>>24,tl=(st.tl<<24)>>24;st.alarm=ti>=th||ti<=tl?1:0;if(st.conv===conv)st.conv=null;ver++;rdraw()});return}   // a conversion without enough power fails: 07FFh (127.94 °C)
  if(c==0x4E){d.rx(st,8,th=>d.rx(st,8,tl=>d.rx(st,8,cf=>{st.th=th;st.tl=tl;st.cfg=(cf&0x60)|0x1F;st.ph='idle'})));return}
  if(c==0xBE){d.tx(st,dsBits(dsPad(st)),()=>{st.ph='idle'});return}
  if(c==0x48){const vals=[st.th,st.tl,st.cfg],pe=st.pe,cv={at:M.cy,rel:null,ms:10,copy:1};st.conv=cv;st.ph='busy';st.bk='copy';st.busy=M.cy+Math.round(0.010*M.sysclk());   // 10 ms EEPROM write (tWR)
   sAt(10000,()=>{if(st.pe!==pe)return;if(st.conv===cv)st.conv=null;if(!cv.bad)st.ee=vals});return}
  if(c==0xB8){st.th=st.ee[0];st.tl=st.ee[1];st.cfg=st.ee[2];st.ph='busy';st.bk='recall';st.busy=M.cy+Math.round(0.0001*M.sysclk());return}
  if(c==0xB4){d.tx(st,[P.par?0:1],()=>{st.ph='idle'});return}
  st.ph='idle'},
 drive:(p,st,pin)=>pin=='DQ'&&st.lo?0:null,   // open drain: low or let go
 ins:p=>numIn(p,'temperature','temperature',-55,125,0.1,22.5,'°C')+`<span>Red = VDD (3.0-5.5 V), yellow = DQ, black = GND. DQ needs a 4.7 k resistor to VDD. Reset: DQ low for at least 480 us, the probe answers with a presence pulse. Convert T (44h) takes up to 750 ms at 12 bits; until the first conversion the probe reads +85 °C. Each probe has its own 64-bit ROM code (family 28h).</span>`,
 svg:(p,pw)=>{const P=I2CD.ds18b20.pwr(p),st=devOf(p),T=((st.temp<<16)>>16)/16,id=p.id;
  return `<defs><linearGradient id="dt${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f4f6f8"/><stop offset=".35" stop-color="#c9ced4"/><stop offset=".7" stop-color="#8e959d"/><stop offset="1" stop-color="#d7dbe0"/></linearGradient></defs>`
   // stainless steel tube, the heat-shrink sleeve and the cable down to three wires
   +`<path d="M-68 -92h70v18h-70a9 9 0 0 1 0 -18z" fill="url(#dt${id})" stroke="#7d848c" stroke-width=".8"/><rect x="2" y="-94" width="34" height="22" rx="4" fill="#16171a"/>`+svTxt(19,-80,'18B20','#8d939b',5)
   +`<path d="M36 -83c30 0 34 30 4 40c-14 5 -20 8 -20 21" fill="none" stroke="#4a4e55" stroke-width="10.5" stroke-linecap="round"/><path d="M36 -83c30 0 34 30 4 40c-14 5 -20 8 -20 21" fill="none" stroke="#141518" stroke-width="8.5" stroke-linecap="round"/>`
   +`<path d="M20 -22c0 6 -20 8 -20 16M20 -22v16M20 -22c0 6 20 8 20 16" fill="none" stroke="#000" stroke-width="4" stroke-linecap="round"/>`
   +`<path d="M20 -22c0 6 -20 8 -20 16" fill="none" stroke="#d72d2d" stroke-width="3"/><path d="M20 -22v16" fill="none" stroke="#f0c419" stroke-width="3"/><path d="M20 -22c0 6 20 8 20 16" fill="none" stroke="#1d1d1f" stroke-width="3"/>`
   +[0,20,40].map(x=>`<rect x="${x-1.4}" y="-6" width="2.8" height="10" rx="1" fill="#c9a24a"/>`).join('')
   +svTag(-13,-6,'VDD','end')+svTag(53,-6,'GND','start')+svTag(30,-27,'DQ','start')
   +(run&&M&&P.on?upright(p,-30,-104,pill(-30,-104,(+T.toFixed(4)).toString().replace(/^(-?\d+)$/,'$1.0')+' °C'+(P.par?' · parasite':''))):'')},
 box:[-78,-114,158,124],pins:{VCC:[0,0],DQ:[20,0],GND:[40,0]},cat:'DS18B20 waterproof temperature probe (1-Wire)',wk:'wokwi-ds18b20'});

// ---------- load cell (a strain-gauge bridge on an aluminium bar) and the HX711 24-bit bridge ADC module.
// Load cell: 4 wires, red E+ / black E- (excitation), white A- / green A+ (signal). Rated output 1.0 mV/V at the rated load (the 50 kg cells on the parts list:
// 1.0 +-0.1 mV/V; set it in the inspector), zero balance within about +-0.1 mV/V (each cell has its own, so a scale must tare), safe overload 150 %, ultimate 200 %.
// The bridge is ratiometric: its output is a fraction of the excitation, and the HX711 measures against the same voltage, so the counts do not depend on it.
function lcZero(p){let s=7;for(const ch of p.id)s=(s*131+ch.charCodeAt(0))>>>0;return ((s%2001)-1000)/1000*0.001*sv(p,'sens',1.0)}   // mV/V, per cell: zero balance within +-0.1 % of the rated output (TAL220B)
regSensor('loadcell',{name:'Load cell',vmin:0,vmax:99,evt:1,group:'Sensors',pos:[220,160],
 attrs:{weight:'0',capacity:'50',sens:'1.0'},
 state:()=>({}),
 // output in mV/V (A+ minus A-) for the weight on it
 mvv(p){const st=devOf(p),cap=sv(p,'capacity',50),w=sv(p,'weight',0);return (st.burnt?0.6:0)+lcZero(p)+sv(p,'sens',1.0)*w/cap},
 tick(p,st,t){if(!M||!run)return;const cap=sv(p,'capacity',50),w=sv(p,'weight',0);
  if(w>1.5*cap)partFail(p,st,'loaded with '+w+' kg, over 150 % of its '+cap+' kg rating (the ultimate overload): the bar is bent for good and its zero has moved. A real cell is ruined.');
  else if(w>1.2*cap)swarn(st,'ov',p.id+' (load cell): '+w+' kg is more than 120 % of its '+cap+' kg rating (the safe overload): it may not return to zero.')},
 ins:p=>numIn(p,'weight','weight',-50,500,0.001,0,'kg')+`<span>capacity</span>${svSel(p,'capacity',['1','5','10','20','50','100','200'],'50')}<span>kg</span>`+numIn(p,'sens','rated output',0.5,3,0.001,1.0,'mV/V')
  +`<span>Red E+ and black E- go to the HX711's E+ / E-, white to A-, green to A+. At the rated load the output is 1.0 mV per volt of excitation (data sheet: 1.0 ± 0.1, so a scale is calibrated with a known weight). With no weight the output is not exactly 0 (each cell within ± 0.1 % of full scale, and the HX711 adds its own offset), so a scale tares first. Up to 120 % of the capacity is safe; above 150 % the cell is ruined. Values from the TAL220B bar cell data sheet (HTC Sensor).</span>`,
 svg:(p,pw)=>{const st=devOf(p),w=sv(p,'weight',0),id=p.id;
  return `<defs><linearGradient id="lb${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#eef0f2"/><stop offset=".5" stop-color="#c4c9cf"/><stop offset="1" stop-color="#9aa1a9"/></linearGradient></defs>`
   +`<rect x="-200" y="10" width="156" height="40" rx="2" fill="url(#lb${id})" stroke="#7d848c"/>`
   +[-190,-174,-70,-54].map(x=>`<circle cx="${x}" cy="30" r="5" fill="#3b3f46" stroke="#6d757d"/>`).join('')
   +`<path d="M-140 30a8 8 0 0 1 16 0a8 8 0 0 1 16 0" fill="none" stroke="#7d848c" stroke-width="7"/><rect x="-146" y="15" width="44" height="30" rx="4" fill="#f4f2ea" opacity=".9"/>`+svTxt(-124,33,(+sv(p,'capacity',50))+' kg','#555',6,'middle',1)
   +`<path d="M-44 26c14 0 18 -26 32 -26h12M-44 29c16 0 20 -9 34 -9h10M-44 32c16 0 20 8 34 8h10M-44 35c14 0 18 25 32 25h12" fill="none" stroke="#000" stroke-width="3.6"/>`
   +[['#d72d2d',0],['#1d1d1f',20],['#f2f2f2',40],['#2a9a3e',60]].map(([c,y],i)=>`<path d="${['M-44 26c14 0 18 -26 32 -26h12','M-44 29c16 0 20 -9 34 -9h10','M-44 32c16 0 20 8 34 8h10','M-44 35c14 0 18 25 32 25h12'][i]}" fill="none" stroke="${c}" stroke-width="2.6"/>`).join('')
   +svTag(-6,-6,'E+','end')+svTag(-6,14,'E-','end')+svTag(-6,47,'A-','end')+svTag(-6,67,'A+','end')
   +`<path d="M-80 ${w>0?-22:4}v${w>0?26:-26}m-5 ${w>0?-7:7}l5 ${w>0?7:-7}l5 ${w>0?-7:7}" fill="none" stroke="#c43b2e" stroke-width="2.4" opacity="${w?1:0}"/>`
   +upright(p,-150,-14,pill(-150,-14,(+w.toFixed(3))+' kg'))},
 box:[-206,-26,212,104],pins:{'E+':[0,0],'E-':[0,20],'A-':[0,40],'A+':[0,60]},cat:'Load cell (strain-gauge bridge, 50 kg)',wk:'board-load-cell'});

// HX711 (Avia Semiconductor data sheet) on the usual green module: AVDD from an S8550 transistor regulator, about 4.3 V on E+ with a 5 V supply (less on 3.3 V);
// RATE tied low: 10 samples a second (80 with RATE high). DOUT is high while no new data is ready and goes low when it is; then 25-27 pulses on PD_SCK
// (here SCK) read the 24 bits MSB first (a bit appears on each rising edge, two's complement) and choose the next input and gain: 25 channel A gain 128,
// 26 channel B gain 32, 27 channel A gain 64. SCK high for more than 60 us powers the chip down; SCK low again resets it (channel A, gain 128) and it needs
// 4 samples (400 ms at 10 Hz) to settle. Full scale: +-0.5 AVDD / gain. Input noise about 50 nV rms at 10 Hz (90 nV at 80 Hz).
// CHECKED 16 Dec 2026 against the Avia data sheet (English V2.0 and the Chinese V1.0): a new input or gain also needs the 400 ms (4 output periods) before
// DOUT goes low; SCK high 0.2-50 us (T3), low at least 0.2 us (T4), notes outside them; input offset 0.2 mV at gain 128, 0.4 mV at gain 64 (channel B: not given,
// 0.8 mV assumed). The data sheet gives no input voltage levels and no absolute maximum ratings, so neither is checked. After a power-down V1.0 says channel A,
// gain 128 (kept here; V2.0's wording on this was changed and is unclear). Avia's own reference driver (C) from the data sheet runs unchanged on both boards
// (tests/fw/maker/avia_hx711.c). The module's AVDD (S8550 regulator, R1 / R2 for about 4.3 V) follows the usual green board, not a data sheet.
function hxBridge(p){const f=netf(),avdd=I2CD.hx711.avdd(p);if(!avdd)return null;
 const on=(a,b)=>f(a)===f(b);
 let best=null;
 for(const q of parts){if(q.type!='loadcell')continue;const ex=on(q.id+':E+',p.id+':E+')&&(on(q.id+':E-',p.id+':E-')||netHasGnd(f,q.id+':E-'));if(!ex)continue;
  for(const [ch,P,N] of [['A','A+','A-'],['B','B+','B-']]){if(on(q.id+':A+',p.id+':'+P)&&on(q.id+':A-',p.id+':'+N))best=Object.assign(best||{},{[ch]:I2CD.loadcell.mvv(q)*1e-3*avdd});
   else if(on(q.id+':A+',p.id+':'+N)&&on(q.id+':A-',p.id+':'+P))best=Object.assign(best||{},{[ch]:-I2CD.loadcell.mvv(q)*1e-3*avdd})}}
 return best}
const hxRnd=st=>{st.rs=(st.rs*1103515245+12345)>>>0;return st.rs/4294967296};
regSensor('hx711',{name:'HX711 load cell ADC',vmin:2.6,vmax:5.5,evt:1,group:'Sensors',pos:[420,160],
 attrs:{rate:'10'},
 state:()=>({pon:null,ready:0,sh:0,out:1,data:0,gain:128,ch:'A',down:0,sck:0,rise:0,fall:0,tok:0,rs:12345,bad:0,skip:0}),
 // input offset of this chip (data sheet V2.0: 0.2 mV at gain 128, 0.4 mV at gain 64; channel B (gain 32) is not given: 0.8 mV assumed, the same 25.6 mV after the amplifier)
 off(p,st){let s=11;for(const ch of p.id)s=(s*137+ch.charCodeAt(0))>>>0;return ((s%2001)-1000)/1000*25.6e-3/st.gain},
 avdd(p){const pw=devPower(p);return pw.on?Math.min(4.3,pw.v-0.15):0},
 // one conversion: the input chosen by the last read, scaled by its gain, with the chip's noise
 sample(p,st){const v=hxBridge(p),fs=0.5*I2CD.hx711.avdd(p)/st.gain,nv=((p.attrs||{}).rate=='80'?90:50)*1e-9;
  let x=v&&v[st.ch]!=null?v[st.ch]+I2CD.hx711.off(p,st):(hxRnd(st)-0.5)*0.02;   // an open input wanders anywhere
  let g=0;for(let i=0;i<6;i++)g+=hxRnd(st);x+=(g-3)*nv*Math.SQRT2;
  return clamp(Math.round(x/fs*8388608),-8388608,8388607)},
 conv(p,st,tok){if(st.tok!==tok)return;const per=(p.attrs||{}).rate=='80'?12500:100000;
  if(st.sh>0&&st.sh<24){sAt(per,()=>I2CD.hx711.conv(p,st,tok));return}   // a read in progress: this result is not taken
  if(st.sh>0){const n=st.sh;if(n<25)swarn(st,'few',p.id+' (HX711): only '+n+' SCK pulses after a reading: the data sheet needs 25 to 27 (the 25th and later choose the next input and gain).');
   else if(n>27)swarn(st,'many',p.id+' (HX711): '+n+' SCK pulses after a reading: more than 27 is not defined.');else{const g=[128,32,64][n-25],c=n==26?'B':'A';if(g!==st.gain||c!==st.ch)st.skip=3;st.gain=g;st.ch=c}}
  st.sh=0;
  // a new input or gain needs the settling time (400 ms at 10 Hz, 50 ms at 80 Hz = 4 output periods) before DOUT goes low again
  if(st.skip>0){st.skip--;st.ready=0;st.out=1;drvDirty();sAt(per,()=>I2CD.hx711.conv(p,st,tok));return}
  st.data=I2CD.hx711.sample(p,st)&0xFFFFFF;st.ready=1;st.out=0;drvDirty();sAt(per,()=>I2CD.hx711.conv(p,st,tok))},
 start(p,st){const tok=++st.tok;st.ready=0;st.out=1;st.sh=0;st.skip=0;st.gain=128;st.ch='A';sAt((p.attrs||{}).rate=='80'?50000:400000,()=>I2CD.hx711.conv(p,st,tok))},
 tick(p,st,t){if(!M||!run){st.pon=null;return}const pw=devPower(p),d=I2CD.hx711;
  if(!pw.on){if(st.pon!=null){st.pon=null;st.tok++;st.out=1}return}
  if(st.pon==null){st.pon=t;st.down=0;d.start(p,st)}
  const v=lvl(p.id+':SCK')===1?1:0;if(v===st.sck)return;st.sck=v;
  const us=c=>(M.cy-c)/M.sysclk()*1e6;
  if(!v){if(st.rise&&!st.down){const h=us(st.rise);if(h>50&&h<=60)swarn(st,'t3max',p.id+' (HX711): an SCK pulse was high for '+h.toFixed(1)+' us; the data sheet allows 50 us at most (T3), and above 60 us the chip powers down.');
    if(h<0.2)swarn(st,'t3',p.id+' (HX711): an SCK pulse was high for only '+h.toFixed(2)+' us; the data sheet needs at least 0.2 us (T3). Slow the pulses down a little.')}st.fall=M.cy}
  if(v){if(st.fall&&us(st.fall)<0.2&&!st.down)swarn(st,'t4',p.id+' (HX711): SCK was low for only '+us(st.fall).toFixed(2)+' us between pulses; the data sheet needs at least 0.2 us (T4).');
   st.rise=M.cy;const r=M.cy;
   sAt(60,()=>{if(st.sck&&st.rise===r&&!st.down){st.down=1;st.tok++;st.ready=0;st.out=1;st.sh=0;drvDirty();swarn(st,'pd',p.id+' (HX711): SCK stayed high for more than 60 us, so the chip powered down (this is how a power-down is asked for, e.g. power_down() in the HX711 library; SCK low again wakes it, and the first reading comes 400 ms later). If you did not mean it: keep each SCK pulse short (under 50 us) and turn interrupts off while reading.')}});
   if(st.down)return;
   if(!st.ready&&st.sh===0){swarn(st,'nr',p.id+' (HX711): SCK pulses while DOUT is still high (no new data yet): wait until DOUT goes low before reading.');return}
   st.sh++;if(st.sh<=24){st.out=(st.data>>(24-st.sh))&1}else if(st.sh===25){st.out=1;st.ready=0}drvDirty()}
  else if(st.down){st.down=0;d.start(p,st)}},   // SCK low after a power-down: reset and power up
 drive:(p,st,pin)=>{if(pin!='DT')return null;const pw=devPower(p);if(!pw.on)return null;return st.out?1:0},
 ins:p=>`<span>data rate</span>${svSel(p,'rate',[['10','10 per second (RATE low, as on the module)'],['80','80 per second (RATE high)']],'10')}<span>DT (DOUT) goes low when a reading is ready; then send 25 pulses on SCK and read DT after each rising edge: 24 bits, most significant first, two's complement. 25 pulses = next reading channel A gain 128, 26 = channel B gain 32, 27 = channel A gain 64. Keep each pulse under 50 us (over 60 us powers the chip down). 3.3 V supply for 3.3 V pins; E+ is then about 3.15 V (4.3 V on 5 V).</span>`,
 svg:(p,pw)=>{const st=devOf(p),id=p.id,on=pw.on;
  return `<defs><linearGradient id="hx${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1f9a4a"/><stop offset="1" stop-color="#11743a"/></linearGradient></defs>`
   +`<rect x="-6" y="-22" width="146" height="134" rx="4" fill="url(#hx${id})" stroke="#0007" stroke-width="1.2"/><rect x="-3.5" y="-19.5" width="141" height="129" rx="3" fill="none" stroke="#fff" stroke-opacity=".16"/>`
   +`<rect x="6" y="-10" width="12" height="118" rx="2" fill="none" stroke="#eaf6ee" stroke-opacity=".8"/><rect x="116" y="10" width="12" height="78" rx="2" fill="none" stroke="#eaf6ee" stroke-opacity=".8"/>`
   +[0,20,40,60,80,100].map(y=>`<circle cx="0" cy="${y}" r="3.8" fill="#d7b15a"/><circle cx="0" cy="${y}" r="1.6" fill="#5a4a20"/>`).join('')+[20,40,60,80].map(y=>`<circle cx="134" cy="${y}" r="3.8" fill="#d7b15a"/><circle cx="134" cy="${y}" r="1.6" fill="#5a4a20"/>`).join('')
   +['E+','E-','A-','A+','B-','B+'].map((n,i)=>svTxt(9,i*20+2,n,'#f1fbf4',5.6,'start',1)).join('')+['GND','DT','SCK','VCC'].map((n,i)=>svTxt(113,i*20+22,n,'#f1fbf4',5.6,'end',1)).join('')
   +svTxt(12,-13,'P2','#e3f5e8',5)+svTxt(122,6,'P1','#e3f5e8',5)
   // HX711 (SOP-16), the regulator transistor Q1, resistors and capacitors, two mounting holes
   +svChip(44,20,40,24,'HX711','',true)+[0,1,2,3,4,5,6,7].map(i=>`<rect x="${46.5+i*4.6}" y="16.5" width="2.2" height="3.5" fill="#b8bcc2"/><rect x="${46.5+i*4.6}" y="44" width="2.2" height="3.5" fill="#b8bcc2"/>`).join('')
   +`<rect x="38" y="-8" width="10" height="6" rx="1" fill="#1a1a1a"/>`+svTxt(43,-11,'Q1','#e3f5e8',4.4)
   +svSmd(30,56,12,6,'','#1a1a1a')+svSmd(30,66,12,6,'','#1a1a1a')+svSmd(70,56,12,6,'','#c79a62')+svSmd(86,56,12,6,'','#c79a62')+svSmd(88,2,12,6,'','#c79a62')+svSmd(96,30,12,6,'','#1a1a1a')
   +`<circle cx="120" cy="-8" r="6.5" fill="#f2f2ee"/><circle cx="120" cy="98" r="6.5" fill="#f2f2ee"/>`
   +(on&&run&&M?svLed(64,84,!st.out,'#7dffb0'):'')},
 box:[-6,-22,146,134],pins:{'E+':[0,0],'E-':[0,20],'A-':[0,40],'A+':[0,60],'B-':[0,80],'B+':[0,100],GND:[134,20],DT:[134,40],SCK:[134,60],VCC:[134,80]},cat:'HX711 24-bit ADC for load cells',wk:'wokwi-hx711'});

// ---------- IR receiver module (KY-022 type: a VS1838B 38 kHz receiver, an LED, 3 pins S / + / -) and the IR remote control (the common 21-key NEC remote).
// VS1838B: 2.7-5.5 V; S is low while a 38 kHz burst arrives and high (internal pull-up, here 30 k) in between. Receivers stretch the marks a little: a burst
// comes out about 80 us longer and the space after it as much shorter (TSOP-type sheets allow +-160 us), so decode on the time from one falling edge to the next.
// NEC (the remote's protocol): 9 ms burst + 4.5 ms space, then 32 bits LSB first (address, ~address, command, ~command): a bit is a 562.5 us burst followed by
// 562.5 us (0) or 1687.5 us (1) of space, then a final 562.5 us burst. Held down, the remote sends a repeat code every 108 ms: 9 ms burst, 2.25 ms space, 562.5 us burst.
// CHECKED 16 Dec 2026: the VS1838B's own maker sheet (Shenzhen Sivago) is not reachable here (its listing gives 2.5-5.5 V and 38 kHz only), so it was
//   checked against sheets of the same 1838 type: TL1838 (2.7-5.5 V, 0.8-1.5 mA, VOH >= 4.5 V at 5 V, a 600 us test burst comes out 500-700 us long),
//   PL-IRM1838B (2.7-5.5 V, 6 V absolute maximum, 500-800 us), Everlight IRM-V538 (bursts of at least 10 cycles). The model's +80 us lies inside both windows.
//   NEC protocol timing (9 ms + 4.5 ms leader, 562.5 us units, repeat every 108 ms) is NEC's standard. NOT in the sheets (assumed): the 30 k pull-up
//   inside, exactly +80 us (each receiver differs within the window), and the remote's key codes (those of the common 21-key remote).
const IR_KEYS=[['CH-',0x45],['CH',0x46],['CH+',0x47],['|◀◀',0x44],['▶▶|',0x40],['▶||',0x43],['−',0x07],['+',0x15],['EQ',0x09],['0',0x16],['100+',0x19],['200+',0x0D],
 ['1',0x0C],['2',0x18],['3',0x5E],['4',0x08],['5',0x1C],['6',0x5A],['7',0x42],['8',0x52],['9',0x4A]];
const IR_STRETCH=80;
function irFrame(addr,cmd){const T=562.5,ev=[[9000,0],[4500,1]];const bytes=[addr&255,(~addr)&255,cmd&255,(~cmd)&255];
 for(const b of bytes)for(let i=0;i<8;i++){ev.push([T,0]);ev.push([(b>>i)&1?3*T:T,1])}ev.push([T,0]);return ev}
const irRepeat=()=>[[9000,0],[2250,1],[562.5,0]];
// play a mark / space list on every powered receiver (marks stretched by the receiver)
function irSend(ev){for(const q of parts){if(q.type!='irrecv')continue;const st=devOf(q);if(!devPower(q).on)continue;let t=0;const tok=++st.tok;
 ev.forEach(([d,lv],i)=>{const at=t+(lv===0?0:IR_STRETCH);sAt(Math.max(1,at),()=>{if(st.tok===tok)st.out=lv?1:0});t+=d});
 sAt(t+IR_STRETCH+1,()=>{if(st.tok===tok)st.out=1})}}
regSensor('irrecv',{name:'IR receiver (VS1838B)',vmin:2.7,vmax:5.5,vabs:6,rhigh:30000,evt:1,group:'Sensors',pos:[440,160],
 attrs:{},
 state:()=>({out:1,tok:0}),
 drive:(p,st,pin)=>{if(pin!='S')return null;const pw=devPower(p);if(!pw.on)return null;return st.out?1:0},
 ins:()=>`<span>Press the keys of an IR remote part (click them on the remote while the program runs). S is high at rest and low during each 38 kHz burst: NEC frames start with 9 ms low and 4.5 ms high, then 32 bits. Decode on the time between falling edges: 1.125 ms = 0, 2.25 ms = 1, 13.5 ms = start of a frame, 11.25 ms = repeat (key held). 2.7-5.5 V.</span>`,
 svg:(p,pw)=>{const st=devOf(p),on=pw.on,act=on&&!st.out,id=p.id;
  return `<defs><radialGradient id="ird${id}" cx=".4" cy=".35" r=".7"><stop offset="0" stop-color="#4a4d55"/><stop offset="1" stop-color="#0c0d10"/></radialGradient></defs>`
   +`<rect x="-6" y="-14" width="104" height="68" rx="4" fill="#17181b" stroke="#000"/><rect x="-3.5" y="-11.5" width="99" height="63" rx="3" fill="none" stroke="#fff" stroke-opacity=".1"/>`
   +[0,20,40].map(y=>`<circle cx="0" cy="${y}" r="3.6" fill="#d7b15a"/><circle cx="0" cy="${y}" r="1.4" fill="#5a4a20"/>`).join('')+svTxt(12,2,'S','#e8eef6',6,'middle',1)+svTxt(12,22,'+','#e8eef6',7,'middle',1)+svTxt(12,42,'−','#e8eef6',7,'middle',1)
   +svSmd(26,-6,10,6,'','#1a1a1a')+svLed(30,40,act,'#ff4a3a')
   // the VS1838B: a black body in a metal frame with the lens dome
   +`<rect x="50" y="-4" width="42" height="48" rx="3" fill="#b9c0c7" stroke="#6d757d"/><rect x="54" y="0" width="34" height="40" rx="2" fill="#26282d"/><circle cx="71" cy="20" r="12" fill="url(#ird${id})" stroke="#000"/><circle cx="67" cy="16" r="3.4" fill="#fff" opacity=".18"/>`
   +[60,71,82].map(x=>`<rect x="${x-1.2}" y="44" width="2.4" height="6" fill="#c9cdd2"/>`).join('')},
 box:[-6,-14,104,68],pins:{S:[0,0],VCC:[0,20],GND:[0,40]},cat:'IR receiver module (VS1838B, KY-022)',wk:'wokwi-ir-receiver'});

regSensor('irremote',{name:'IR remote control',vmin:0,vmax:99,evt:1,group:'Sensors',pos:[560,120],
 attrs:{address:'0'},
 state:()=>({held:null,tok:0,busy:0,key:null}),
 // a key goes down: one NEC frame, then a repeat code every 108 ms while it stays down; 'up:...' lets it go
 act(p,st,a){if(a.startsWith('up:')){if(st.held===a.slice(3))st.held=null;rdraw();return}
  const k=IR_KEYS.find(x=>x[0]===a);if(!k)return;if(!M||!run){log('IR remote: run the simulation first');return}
  st.held=a;st.key=a;const tok=++st.tok,addr=sv(p,'address',0)&255,wait=Math.max(0,(st.busy-M.cy)/M.sysclk()*1e6);   // a key pressed during a frame waits for it to end
  const go=()=>{if(st.tok!==tok)return;irSend(irFrame(addr,k[1]));st.busy=M.cy+Math.round(0.0675*M.sysclk());rdraw();
   const rep=()=>sAt(108000,()=>{if(st.tok!==tok||st.held!==a)return;irSend(irRepeat());st.busy=M.cy+Math.round(0.0118*M.sysclk());rep()});rep()};
  if(wait>0)sAt(wait,go);else go()},
 ins:p=>`<span>Click a key on the remote while the program runs; hold it down for repeat codes (every 108 ms). The remote sends NEC frames (address `+(sv(p,'address',0)&255)+`) to every IR receiver in the circuit. Codes: CH- 45h, CH 46h, CH+ 47h, |◀◀ 44h, ▶▶| 40h, ▶|| 43h, − 07h, + 15h, EQ 09h, 0 16h, 100+ 19h, 200+ 0Dh, 1 0Ch, 2 18h, 3 5Eh, 4 08h, 5 1Ch, 6 5Ah, 7 42h, 8 52h, 9 4Ah.</span>`,
 svg:(p,pw)=>{const st=devOf(p),id=p.id,col=i=>i<3?'#d63a35':i<9?'#2f6fd6':'#1d1e22';
  return `<defs><linearGradient id="rmb${id}" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#e9ebee"/><stop offset=".5" stop-color="#fbfbfc"/><stop offset="1" stop-color="#dfe2e6"/></linearGradient></defs>`
   +`<rect x="0" y="0" width="100" height="222" rx="14" fill="url(#rmb${id})" stroke="#9aa1a9" stroke-width="1.2"/><rect x="38" y="6" width="24" height="6" rx="3" fill="#2a2c31"/>`
   +IR_KEYS.map(([n],i)=>{const r=Math.floor(i/3),c=i%3,x=22+c*28,y=34+r*27,dn=st.held===n;
    return `<circle cx="${x}" cy="${y}" r="11.5" fill="${col(i)}" stroke="#0006" stroke-width="1"${dn?' opacity=".7"':''} data-pact="${p.id}|${n}" style="cursor:pointer"/>`
     +`<text x="${x}" y="${y+2.6}" fill="#fff" font-size="${n.length>2?6:8}" text-anchor="middle" font-family="sans-serif" font-weight="700" pointer-events="none">${n}</text>`}).join('')},
 box:[0,0,100,222],pins:{},cat:'IR remote control (21 keys, NEC)',wk:'wokwi-ir-remote'});

// ---------- A4988 stepper driver (Allegro A4988 data sheet) on its red carrier board, and a NEMA 17 stepper motor (200 steps a turn, 1.8°).
// The carrier: a socket with the A4988 module, a 3-way DIP switch for MS1-MS3 (full, 1/2, 1/4, 1/8, 1/16 step), a 100 uF capacitor on the motor supply,
// RESET and SLEEP tied high, ENABLE pulled low (outputs on unless EN is driven high), headers STEP / DIR / EN, VDD / GND / VMOT and the 4-pin motor connector.
// A4988: each rising edge on STEP moves the translator one microstep in the DIR direction; STEP high and low at least 1 us; VMOT 8-35 V (absolute maximum 35 V),
// VDD 3-5.5 V, inputs high above 0.7 x VDD. Current limit Itrip = Vref / (8 x Rs), Rs = 0.1 ohm on these modules (0.068 on Pololu's). EN high switches the outputs
// off but the translator keeps counting steps (the motor then falls out of step with it). Up to about 1 A a coil without a heat sink; hotter, it shuts down at
// about 165 C (thermal shutdown) until it cools; 2 A at most.
// CHECKED 16 Dec 2026 against the Allegro A4988 data sheet (A4988-DS, the copy at mail.galexander.org/kossel/A4988-Datasheet.pdf):
//   from the data sheet: absolute maximum VBB 35 V, VDD 5.5 V, logic inputs 5.5 V, +-2 A; operating VDD 3.0-5.5 V, VBB 8-35 V; VDD undervoltage lockout
//     2.8 V rising (2.7-2.9), 90 mV hysteresis: below it the outputs are off and the translator goes back to Home; inputs high at 0.7 x VDD; STEP high and
//     low >= 1 us; DIR / MSx set up 200 ns before and held 200 ns after the STEP rising edge; DIR and MSx changes act on the next STEP; ENABLE high turns
//     the outputs off but STEP, DIR and the sequencer stay active; Itrip = VREF / (8 x RS); thermal shutdown 165 C (15 C hysteresis); the translator
//     starts at Home (45 degrees). No power-on sequencing is needed; the 1 ms wait is only after leaving Sleep (SLEEP is tied high on this carrier).
//   NOT from Allegro (estimates): the 0.1 ohm sense resistors (what these red boards carry); about 1 A a coil without a heat sink and how fast the chip
//     heats (the carrier makers' advice, Pololu's included); the time to reach the thermal shutdown.
const A49_MS={'1':16,'1/2':8,'1/4':4,'1/8':2,'1/16':1},A49_DIP={'1':[0,0,0],'1/2':[1,0,0],'1/4':[0,1,0],'1/8':[1,1,0],'1/16':[1,1,1]};
regSensor('a4988',{name:'A4988 stepper driver',vmin:0,vmax:99,evt:1,group:'Motors and actuators',pos:[400,260],stepDrv:1,
 attrs:{ms:'1/16',vref:'0.60'},
 state:()=>({e:0,ev:[],ev0:0,step:0,rise:0,von:null,von0:0,lon:0,dirAt:null,hot:0,dir:0,vdd:0,vm:0}),
 amps:p=>Math.min(2,sv(p,'vref',0.6)/(8*0.1)),
 tick(p,st,t){if(!M)return;const vdd=supV(p,'VDD','GND'),vm=supV(p,'VMOT','GND');st.vdd=vdd;st.vm=vm;
  if(vm>35)partFail(p,st,fmtV(vm)+' V on VMOT, above the A4988\'s 35 V absolute maximum: the driver is destroyed.');
  if(vdd>5.505)partFail(p,st,fmtV(vdd)+' V on VDD, above the A4988\'s 5.5 V absolute maximum (VDD 3.0-5.5 V): the driver is destroyed.');
  for(const n of['STEP','DIR','EN']){const nv=netVolt(p.id+':'+n);if(nv&&nv.v>5.505)partFail(p,st,fmtV(nv.v)+' V on '+n+', above the 5.5 V absolute maximum of the A4988\'s logic inputs: the driver is destroyed.')}
  if(st.burnt)return;
  // VDD undervoltage lockout: on at 2.8 V, off again below 2.71 V; at power-on the translator goes back to Home (45 degrees, a multiple of 4 full steps here)
  const was=st.lon;st.lon=vdd>=(was?2.71:2.8);if(!st.lon){st.von=null;return}
  if(!was){if(st.von0){const k=((st.e%64)+64)%64;if(k){const d=k<=32?-k:64-k;st.e+=d;st.ev.push([t,d])}}st.von0=1;st.von=t}
  if(vdd<2.995)mwarn(p,st,'vdd','VDD is '+fmtV(vdd)+' V, below the A4988\'s 3.0-5.5 V range (it starts at about 2.8 V): it is not guaranteed to work. Power VDD from 3.3 V.');
  if(vm>0&&vm<8)mwarn(p,st,'vm','VMOT is '+fmtV(vm)+' V; the A4988 needs 8-35 V for the motor: it does not drive the coils.');
  const I=I2CD.a4988.amps(p);if(sv(p,'vref',0.6)/0.8>2)mwarn(p,st,'i2','Vref '+sv(p,'vref',0.6)+' V asks for '+(sv(p,'vref',0.6)/0.8).toFixed(2)+' A: the A4988 gives 2 A at most.');
  const en=lvl(p.id+':EN')!==1&&vm>=8,heat=stress(st,'chip',en&&!st.hot&&I>1.0?((I/1.0)**2-1)*2:0,t);
  if(!st.hot&&heat>20){st.hot=1;mwarn(p,st,'tsd','the chip reached its thermal shutdown (about 165 °C): '+I.toFixed(2)+' A a coil is too much without a heat sink (about 1 A). The outputs switch off until it cools; lower Vref (Itrip = Vref / 0.8 on these modules) or fit a heat sink and a fan.')}
  else if(st.hot&&heat<8)st.hot=0;
  const nd=lvl(p.id+':DIR')===1?1:-1,ns=lvl(p.id+':STEP')===1?1:0;
  if(!st.dir)st.dir=nd;else if(nd!==st.dir){const od=st.dir;st.dir=nd;st.dirAt=M.cy;
   // hold: DIR must stay 200 ns after the STEP rising edge
   if(st.step&&st.rise>=0&&M.cy===st.rise)I2CD.a4988.dsim(p,st,od);
   else if(st.step&&st.rise>=0&&(M.cy-st.rise)/M.sysclk()<200e-9){mwarn(p,st,'dh','DIR changed only '+Math.round((M.cy-st.rise)/M.sysclk()*1e9)+' ns after the STEP rising edge; the A4988 needs DIR held 200 ns after it (data sheet): that step can go either way (here: the old direction).');st.rd=od}}
  const s=ns;if(s===st.step)return;st.step=s;
  if(s){if(vdd>4.72&&gpioOn(p.id+':STEP'))mwarn(p,st,'vih','VDD is '+fmtV(vdd)+' V, so STEP, DIR and EN need 0.7 x VDD = '+(0.7*vdd).toFixed(1)+' V for a high; a 3.3 V pin is below that (it often works, it is outside the data sheet). Power VDD from 3.3 V.');
   st.rise=M.cy;st.rt=t;st.rd=st.dir;
   // setup: DIR must be steady 200 ns before the STEP rising edge
   if(st.dirAt===M.cy)I2CD.a4988.dsim(p,st,-st.dir);
   else if(st.dirAt!=null&&(M.cy-st.dirAt)/M.sysclk()<200e-9){mwarn(p,st,'ds','DIR changed only '+Math.round((M.cy-st.dirAt)/M.sysclk()*1e9)+' ns before the STEP rising edge; the A4988 needs DIR set 200 ns before it (data sheet): that step can go either way (here: the old direction). Wait a microsecond after changing DIR.');st.rd=-st.dir}
   const lo=st.fall!=null?(M.cy-st.fall)/M.sysclk()*1e6:9;if(lo<1){mwarn(p,st,'lo','STEP was low for only '+lo.toFixed(2)+' us before a rising edge; the A4988 needs at least 1 us low: that step is not seen.');st.rise=-1}}
  else{st.fall=M.cy;if(st.rise<0)return;const hi=(M.cy-st.rise)/M.sysclk()*1e6;
   if(hi<1){mwarn(p,st,'hi','STEP was high for only '+hi.toFixed(2)+' us; the A4988 needs at least 1 us high: that step is not seen. Wait a few microseconds before setting STEP low.');return}
   // the step happened at the rising edge; it is booked once the pulse is known to be long enough
   if(lvl(p.id+':EN')===1)mwarn(p,st,'en','EN is high, so the outputs are off (the motor is free and does not turn), but each STEP pulse still moves the A4988\'s step counter. Drive EN low (or leave it unconnected: the board pulls it low) to run the motor.');
   const d=st.rd*A49_MS[(p.attrs||{}).ms||'1/16'];st.e+=d;st.ev.push([st.rt,d]);if(st.ev.length>4096){st.ev.splice(0,2048);st.ev0+=2048}}},
 // DIR and STEP changed in the same instant (one register write): set-up and hold both broken
 dsim(p,st,od){mwarn(p,st,'dsim','DIR changed at the same moment as the STEP rising edge (one register write); the A4988 needs DIR set 200 ns before the edge and held 200 ns after it (data sheet): that step can go either way (here: the old direction). Change DIR first, wait a microsecond, then pulse STEP.');st.rd=od},
 // what the motor sees: the translator's position (1/16 full steps), the current a coil, outputs on or off
 out(p){const st=devOf(p);return{e:st.e,ev:st.ev,ev0:st.ev0,on:!st.burnt&&!st.hot&&!!st.lon&&st.vm>=8&&lvl(p.id+':EN')!==1,I:I2CD.a4988.amps(p),vm:st.vm}},
 ins:p=>`<span>microsteps (DIP switch MS1-MS3)</span>${svSel(p,'ms',[['1','full step (off off off)'],['1/2','1/2 (on off off)'],['1/4','1/4 (off on off)'],['1/8','1/8 (on on off)'],['1/16','1/16 (on on on)']],'1/16')}`
  +numIn(p,'vref','Vref (current pot)',0,2.5,0.01,0.6,'V')+`<span>Itrip = Vref / 0.8 = ${(I2CD.a4988.amps(p)).toFixed(2)} A a coil (Rs = 0.1 ohm). Each rising edge on STEP is one microstep, in the direction set by DIR (high or low at least 1 us each). EN high switches the outputs off (the translator still counts). Change DIR at least 200 ns before a STEP rising edge. VMOT 8-35 V for the motor, VDD 3-5.5 V for the logic (3.3 V for a 3.3 V board; 5.5 V at most, inputs too), common GND. About 1 A a coil without a heat sink (the board makers' advice).</span>`,
 links:()=>[['GND','GND.2']],   // the two GND pins are joined on the carrier
 // drawn with the control header on the left, the motor connector on the right and the motor supply at the bottom
 svg:(p,pw)=>{const st=devOf(p),id=p.id,dip=A49_DIP[(p.attrs||{}).ms||'1/16'],hole=(x,y)=>`<circle cx="${x}" cy="${y}" r="7" fill="#f2d3c9"/><circle cx="${x}" cy="${y}" r="4.2" fill="#3a1010"/>`;
  return `<defs><linearGradient id="ac${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e02a2a"/><stop offset="1" stop-color="#b51c1c"/></linearGradient></defs>`
   +`<rect x="-4" y="-68" width="208" height="202" rx="5" fill="url(#ac${id})" stroke="#0007" stroke-width="1.2"/><rect x="-1.5" y="-65.5" width="203" height="197" rx="4" fill="none" stroke="#fff" stroke-opacity=".15"/>`
   +hole(186,-50)+hole(186,116)+hole(14,-50)
   // DIP switch MS1-MS3 (ON is up)
   +`<rect x="30" y="-64" width="52" height="30" rx="2" fill="#e84a4a" stroke="#8a1111"/>`+dip.map((b,i)=>`<rect x="${36+i*16}" y="-60" width="10" height="22" rx="1.5" fill="#f4f4f4" stroke="#c9c9c9"/><rect x="${37+i*16}" y="${b?-59:-48}" width="8" height="10" rx="1" fill="#ffffff" stroke="#888"/>`+svTxt(41+i*16,-29,String(i+1),'#ffe8e8',5)).join('')+svTxt(85,-56,'ON','#ffe8e8',4.6,'start',1)
   // control header (left): GND VDD EN DIR STEP
   +`<rect x="-4" y="-7" width="12" height="94" rx="1" fill="#141518"/>`+['GND','VDD','EN','DIR','STEP'].map((n,i)=>`<rect x="-3" y="${i*20-1.2}" width="9" height="2.4" fill="#c9cdd2"/>`+svTxt(12,i*20+2,n,'#ffe8e8',5,'start',1)).join('')
   // the A4988 module in its socket, with its heat sink and the Vref pot
   +`<rect x="66" y="-26" width="8" height="112" fill="#151518"/><rect x="146" y="-26" width="8" height="112" fill="#151518"/>`
   +`<rect x="71" y="-24" width="78" height="108" rx="2" fill="#2f8a4d" stroke="#14532a"/><rect x="88" y="-10" width="44" height="34" rx="2" fill="#aab2ba" stroke="#6d757d"/>`+Array.from({length:6},(_,i)=>`<path d="M${92+i*7.2} -8v30" stroke="#7d858d" stroke-width="2"/>`).join('')
   +svTxt(110,40,'A4988','#e8f5ec',6,'middle',1)+`<circle cx="88" cy="62" r="4.5" fill="#c9a24a"/><path d="M85.5 62h5" stroke="#5a4a20" stroke-width="1.2"/>`+svTxt(88,74,'Vref','#e8f5ec',4)
   +['EN','MS1','MS2','MS3','RST','SLP','STEP','DIR'].map((n,i)=>svTxt(63,-18+i*13.5,n,'#ffe8e8',4.2,'end')).join('')+['VMOT','GND','2B','2A','1A','1B','VDD','GND'].map((n,i)=>svTxt(157,-18+i*13.5,n,'#ffe8e8',4.2,'start')).join('')
   // motor connector (white, right edge): 2B 2A 1A 1B
   +`<rect x="184" y="-10" width="18" height="80" rx="2" fill="#f2f2ee" stroke="#b5b5ad"/>`+['2B','2A','1A','1B'].map((n,i)=>`<rect x="189" y="${i*20-4}" width="8" height="8" rx="1" fill="#2a2a2a"/><rect x="${191.8}" y="${i*20-1.2}" width="2.4" height="2.4" fill="#c9cdd2"/>`+svTxt(181,i*20+2,n,'#ffe8e8',5,'end',1)).join('')
   // 100 uF on VMOT and the motor supply header (bottom): VMOT GND
   +`<circle cx="40" cy="108" r="16" fill="#1b1b1e" stroke="#000"/><path d="M40 92a16 16 0 0 1 0 32" fill="#4a4d55"/>`+svTxt(40,111,'100µF','#cfd6df',4.6)
   +`<rect x="130" y="122" width="40" height="12" rx="1" fill="#141518"/>`+[140,160].map((x,i)=>`<rect x="${x-1.2}" y="124" width="2.4" height="9" fill="#c9cdd2"/>`+svTxt(x,118,['VMOT','GND'][i],'#ffe8e8',4.8,'middle',1)).join('')
   +svTxt(150,106,'8-35 V','#ffd2d2',4.6)
   +(st.hot?pill(110,-78,'thermal shutdown','#ffb4a8'):'')},
 box:[-6,-70,212,206],pins:{GND:[0,0],VDD:[0,20],EN:[0,40],DIR:[0,60],STEP:[0,80],'2B':[200,0],'2A':[200,20],'1A':[200,40],'1B':[200,60],VMOT:[140,130],'GND.2':[160,130]},cat:'A4988 stepper driver (carrier board)',wk:'wokwi-a4988'});

// NEMA 17 (42 mm) hybrid stepper, 200 steps a turn (1.8°), 1.7 A a coil (the parts list's 4.2 kg-cm motor: a 17HS4401). Wires: black A+, green A-, red B+, blue B-.
// CHECKED 16 Dec 2026 against 17HS4401 data (MotionKing's 17HS4401 page; the 17HS4401S sheet from Handson Technology): 1.8° (+-5 %), 200 steps a turn,
//   1.7 A a phase, 1.5 ohm, 2.8 mH, 40-43 N.cm holding torque (4.1-4.4 kg.cm), rotor 54 g.cm2, 4 wires, temperature rise 80 C at most at the rated current.
//   Wire colours differ between makers (MotionKing: red A+, green A-, yellow B+, blue B-); these are the colours of the motor in the parts list photo.
//   NOT in any data sheet found (estimates, kept): the speeds below (no pull-in / pull-out curve is published for it); nothing models the torque itself.
// Coil A goes to one driver output pair (1A / 1B), coil B to the other (2A / 2B); a wire of each coil swapped reverses it, a coil split across the pairs only shakes.
// How fast it can follow (no data sheet curve; typical figures for this size at 12 V, about 1 A): from standstill about 1000 full steps a second (5 turns a second);
// ramped up, about 3000 at 12 V (more with a higher supply: the coils' back-voltage limits it). Too fast, or too little current, and it stalls (misses steps).
// a driver names its coil outputs 1A / 1B / 2A / 2B, or gives its own names in coilPins (the DRV8825 carrier: A1 / A2 / B1 / B2)
const nemaPin=(q,n)=>(I2CD[q.type].coilPins||{})[n]||n;
function nemaWiring(p){const f=netf(),drv=parts.find(q=>I2CD[q.type]&&I2CD[q.type].stepDrv&&['1A','1B','2A','2B'].some(n=>['A+','A-','B+','B-'].some(m=>f(q.id+':'+nemaPin(q,n))===f(p.id+':'+m))));if(!drv)return null;
 const at=m=>['1A','1B','2A','2B'].find(n=>f(drv.id+':'+nemaPin(drv,n))===f(p.id+':'+m))||null;const a1=at('A+'),a2=at('A-'),b1=at('B+'),b2=at('B-');
 if(!a1||!a2||!b1||!b2)return{drv,bad:'open'};const pa=a1[0],pb=b1[0];
 if(pa!==a2[0]||pb!==b2[0]||pa===pb)return{drv,bad:'split'};
 const sa=a1[1]=='A'?1:-1,sb=b1[1]=='A'?1:-1,swap=pa=='2'?-1:1;return{drv,sign:sa*sb*swap}}
// the rotor at rest lines up with the nearest point where the coils' field holds it (every 4 full steps = 64 sixteenths)
function nemaSettle(st,E){st.pos=E+64*Math.round((st.pos-E)/64);st.stall=0;st.lt=null}
regSensor('nema17',{name:'NEMA 17 stepper motor',vmin:0,vmax:99,evt:1,group:'Motors and actuators',pos:[620,260],
 attrs:{},
 state:()=>({pos:0,k:null,lt:null,E:0,E0:0,h:[],dr:0,stall:0}),
 tick(p,st,t){if(!M)return;const w=I2CC['nw'+p.id]!==undefined?I2CC['nw'+p.id]:(I2CC['nw'+p.id]=nemaWiring(p));if(!w)return;const o=I2CD[w.drv.type].out(w.drv);
  if(w.bad=='split')mwarn(p,st,'split','its coils are split across the driver\'s outputs (each coil, A+ / A- and B+ / B-, must go to one pair: 1A / 1B or 2A / 2B): the motor only shakes. Black and green are coil A, red and blue coil B.');
  if(w.bad=='open')mwarn(p,st,'open','not all four wires reach the driver\'s 1A / 1B / 2A / 2B: with a coil open it does not turn.');
  if(o.on&&o.I>1.7*1.1)mwarn(p,st,'cur',o.I.toFixed(2)+' A a coil is above the motor\'s 1.7 A rating (17HS4401): it runs hot (at 1.7 A it already warms by up to 80 °C). Lower Vref.');
  const n=o.ev0+o.ev.length;if(st.k==null){st.k=n;st.E=st.E0=o.e*(w.sign||1)}
  const live=o.on&&!w.bad,sg=w.sign||1,I=o.I,V=o.vm,pin=I<0.1?0:1000*Math.min(1,I/0.7)*Math.min(1,Math.sqrt(V/12)),slew=3000*Math.min(1,I/0.7)*Math.min(2,V/12);
  for(let k=Math.max(st.k,o.ev0);k<n;k++){const [te,d]=o.ev[k-o.ev0],E1=st.E;st.E+=d*sg;
   if(!live){st.lt=null;continue}   // outputs off (EN high, no VMOT, too hot) or wiring wrong: the shaft does not follow
   if(st.stall){if(te-st.lt>0.02)nemaSettle(st,E1);else{st.lt=te;continue}}
   const fs=Math.abs(d)/16,dr=Math.sign(d);
   if(pin==0){st.stall=1;st.lt=te;mwarn(p,st,'weak','only '+I.toFixed(2)+' A a coil (Vref '+sv(w.drv,'vref',0.6)+' V): too little torque, the motor does not turn. Raise Vref ('+(I2CD[w.drv.type].ifml||'Itrip = Vref / 0.8')+').');continue}
   if(st.lt==null||te-st.lt>0.02){st.h=[[te,0,0]];st.dr=dr;st.lt=te;st.pos+=d*sg;continue}   // from standstill the first step always follows
   if(dr!==st.dr){st.h=[[st.lt,0,0]];st.dr=dr}   // a reversal is a new start: it must be within the pull-in rate
   const h=st.h,F=h[h.length-1][1]+fs;let j=h.length-1;while(j>0&&F-h[j][1]<1)j--;
   const rs=(F-h[j][1])/Math.max(te-h[j][0],1e-9),lim=Math.min(slew,Math.max(pin,1.25*h[j][2]));st.lt=te;
   if(rs>lim*1.02){st.stall=1;mwarn(p,st,'fast','steps came at about '+Math.round(rs)+' full steps a second'+(h[j][2]?' (speeding up too fast)':' from standstill')+': the motor cannot follow and stalls (it buzzes and loses steps). Start below about '+Math.round(pin)+' and raise the speed gradually; running, it keeps up to about '+Math.round(slew)+' at '+fmtV(V)+' V and '+I.toFixed(2)+' A.');continue}
   h.push([te,F,rs]);if(h.length>48)h.splice(0,16);st.pos+=d*sg}
  st.k=n;if(live&&(st.lt==null||t-st.lt>0.02)&&(st.stall||(st.pos-st.E)%64))nemaSettle(st,st.E)},
 ins:()=>`<span>200 steps a turn (1.8° a full step; with 1/16 microsteps 3200 steps a turn). Black and green are coil A, red and blue coil B; each coil goes to one output pair of the driver (1A / 1B or 2A / 2B), for example black 2B, green 2A, red 1A, blue 1B. Swapping the two wires of one coil reverses the motor. Wire colours differ between makers: the two wires of one coil show about 1.5 ohm on a meter. Rated 1.7 A a coil (17HS4401). From standstill it follows about 1000 full steps a second; faster needs a ramp (up to about 3000 at 12 V, 1 A).</span>`,
 svg:(p,pw)=>{const st=devOf(p),ang=st.pos*1.8/16,id=p.id,lost=st.k==null?0:Math.round((st.E-st.E0-st.pos)/16),deg=Math.abs(ang)<360?(+ang.toFixed(1))+'°':(ang/360).toFixed(2)+' turns';
  return `<defs><linearGradient id="nm${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#3a3d43"/><stop offset="1" stop-color="#141518"/></linearGradient><radialGradient id="ns${id}" cx=".4" cy=".35" r=".7"><stop offset="0" stop-color="#eef0f2"/><stop offset="1" stop-color="#8e959d"/></radialGradient></defs>`
   +`<rect x="-34" y="-176" width="128" height="128" rx="10" fill="url(#nm${id})" stroke="#000"/><rect x="-26" y="-168" width="112" height="112" rx="7" fill="#b7bdc4" stroke="#6d757d"/>`
   +[[-16,-158],[76,-158],[-16,-66],[76,-66]].map(([x,y])=>`<circle cx="${x}" cy="${y}" r="4.6" fill="#2a2c31"/>`).join('')
   +`<circle cx="30" cy="-112" r="34" fill="#1d1e22" stroke="#000"/><circle cx="30" cy="-112" r="24" fill="#2d3036"/>`
   +`<g transform="rotate(${(ang%360).toFixed(2)} 30 -112)"><circle cx="30" cy="-112" r="10" fill="url(#ns${id})" stroke="#6d757d"/><path d="M23 -118h14" stroke="#6d757d" stroke-width="2.2"/><rect x="28.6" y="-140" width="2.8" height="20" rx="1.2" fill="#ffcf3f"/></g>`
   // the wires leave the connector at the bottom: black, green, red, blue
   +`<rect x="6" y="-50" width="48" height="12" rx="2" fill="#f2f2ee" stroke="#b5b5ad"/>`
   +[['#1d1d1f',0],['#2a9a3e',20],['#d72d2d',40],['#2f6fd6',60]].map(([c,x],i)=>`<path d="M${14+i*10.5} -38c0 14 ${x-(14+i*10.5)} 18 ${x-(14+i*10.5)} 32" fill="none" stroke="#6b7079" stroke-width="3.6"/><path d="M${14+i*10.5} -38c0 14 ${x-(14+i*10.5)} 18 ${x-(14+i*10.5)} 32" fill="none" stroke="${c}" stroke-width="2.6"/>`).join('')
   +['A+','A-','B+','B-'].map((n,i)=>upright(p,i*20,-14,svTag(i*20,-14,n,'middle'))).join('')
   +upright(p,30,-158,pill(30,-158,deg+(lost?' · lost '+Math.abs(lost):'')))},
 box:[-36,-178,130,182],pins:{'A+':[0,0],'A-':[20,0],'B+':[40,0],'B-':[60,0]},cat:'NEMA 17 stepper motor (1.8°, 1.7 A)',wk:'wokwi-stepper-motor'});

// ---------- RC522 RFID reader (NXP MFRC522 data sheet rev. 3.9) with a MIFARE Classic 1K card and key tag (NXP MF1S50yyX/V1 data sheet), ISO/IEC 14443-3 type A at 106 kbit/s.
// SPI (mode 0 or 3, up to 10 MHz, MSB first): the first byte is the address, (addr << 1) with bit 7 = 1 for a read; a read returns the register's value during the next byte,
// so a burst of read addresses ending with 00h reads several registers (or the FIFO again and again); a write burst puts each following byte into the same register (the FIFO).
// The reader model: the registers with their reset values, the 64-byte FIFO, commands Idle, Mem, GenRandomID, CalcCRC (CRC_A with the preset of ModeReg), Transmit, Receive,
// Transceive (StartSend), MFAuthent and SoftReset, the timer (TAuto starts it when a frame has been sent; TimerIRq when it reaches 0), the interrupt bits and the IRQ pin,
// TxCRCEn / RxCRCEn, the antenna switch (TxControlReg bits 0-1), MFCrypto1On, RST (NRSTPD) low = hard power-down, and the RF timing (106 kbit/s, 9.44 us a bit).
// The tags: ISO 14443-3 states IDLE / READY / ACTIVE / HALT, REQA (26h) and WUPA (52h) as 7-bit short frames, anticollision (93 20), SELECT (93 70 + CRC), HLTA (50 00 + CRC),
// MIFARE Classic three-pass authentication (done by MFAuthent: key A or B, block, key, UID), READ (30h), WRITE (A0h, two steps) with the access conditions of the sector trailer,
// NAK on a refused command. The cards keep their data between runs (the inspector restores the factory data).
// Not modelled: two tags at once (collisions, bit-oriented anticollision), value blocks (increment, decrement, restore, transfer: NAK), 7-byte UIDs, I2C / UART host interfaces,
// the self test (AutoTestReg), the receiver gain and the reading distance.
// CHECKED 16 Dec 2026 against the MFRC522 data sheet (Rev. 3.9, 27 April 2016, local copy) and the MF1S50 data sheet (NXP, the dfrobot copy):
//   MFRC522: every register's reset value (Tables 21-145, reserved and test registers included); Status1Reg bits (CRCOk 6, CRCReady 5, IRq 4, TRunning 3,
//     HiAlert 1, LoAlert 0); VDD 2.5-3.6 V, absolute maximum 4.0 V; the timer f = 13.56 MHz / (2 TPrescaler + 1) (TPrescalEven: + 2); CRC presets 0000h,
//     6363h, A671h, FFFFh; MFAuthent with 12 FIFO bytes (else ProtocolErr) and no end of its own when the card does not answer; IRqInv / IRQPushPull;
//     after reset or power-down 1024 / 27 MHz = 37.74 us once the crystal runs (td).
//   MF1S50: ATQA 0004h, SAK 08h, ACK Ah and 4-bit NAKs, the access-condition tables for data blocks and sector trailers, transport configuration (keys FF..FF,
//     access bytes FF 07 80 69, key B readable: it cannot be used), the 87 us minimum answer delay.
//   NOT in the data sheets (assumed): the crystal's own start-up time (40 us in all here); a tag answers WRITE and READ after the minimum delay (a real card
//     needs time to program its EEPROM: the data sheet only gives the reader's time-outs, 10 ms for WRITE part 2); how long CalcCRC takes (done at once).
const RC_RST={0x01:0x20,0x02:0x80,0x04:0x14,0x0B:0x08,0x0C:0x10,0x0E:0xA0,0x11:0x3F,0x14:0x80,0x16:0x10,0x17:0x84,0x18:0x84,0x19:0x4D,0x1C:0x62,0x1F:0xEB,0x21:0xFF,0x22:0xFF,
 0x23:0x88,0x24:0x26,0x25:0x87,0x26:0x48,0x27:0x88,0x28:0x20,0x29:0x20,0x33:0x80,0x36:0x40,0x3C:0xFF,0x3E:0x03};   // data sheet: reserved 23h 88h, 25h 87h, 3Ch FFh, 3Eh 03h
const RC_TAGS={card:{name:'card',uid:[0x93,0x4E,0x1B,0xA6]},keytag:{name:'key tag',uid:[0xC2,0x7D,0x45,0x0E]}};
const RCMEM={};   // tag memory by part and tag: survives Stop / Run like a real card
const RC_BIT=9.44;   // us a bit at 106 kbit/s (128 / 13.56 MHz)
function rcCrc(bs,c){for(const b of bs){let x=(b^(c&0xFF))&0xFF;x=(x^(x<<4))&0xFF;c=((c>>8)^(x<<8)^(x<<3)^(x>>4))&0xFFFF}return c}
const rcCrcA=bs=>{const c=rcCrc(bs,0x6363);return[c&0xFF,c>>8]},rcCrcOk=bs=>bs.length>=3&&rcCrc(bs,0x6363)===0;
function rcFactory(uid){const m=new Uint8Array(1024);m.set([...uid,uid[0]^uid[1]^uid[2]^uid[3],0x08,0x04,0x00,0x62,0x63,0x64,0x65,0x66,0x67,0x68,0x69],0);
 for(let s=0;s<16;s++)m.set([255,255,255,255,255,255,0xFF,0x07,0x80,0x69,255,255,255,255,255,255],(s*4+3)*16);return m}
const rcMem=(p,tag)=>RCMEM[p.id+'/'+tag]||(RCMEM[p.id+'/'+tag]=rcFactory(RC_TAGS[tag].uid));
// access conditions of block b (C1 C2 C3 as a 3-bit number), or null if the access bytes of its sector trailer are not valid (inverted copies do not match)
function rcAcc(m,b){const t=(b|3)*16,b6=m[t+6],b7=m[t+7],b8=m[t+8],c1=(b7>>4)&15,c2=b8&15,c3=(b8>>4)&15;
 if((b6&15)!==(~c1&15)||(b6>>4)!==(~c2&15)||(b7&15)!==(~c3&15))return null;const i=b&3;return(((c1>>i)&1)<<2)|(((c2>>i)&1)<<1)|((c3>>i)&1)}
// MF1S50 tables 7 and 8: who may do what ('A', 'B', 'AB' or '')
const RC_DATA={0:['AB','AB'],2:['AB',''],4:['AB','B'],6:['AB','B'],1:['AB',''],3:['B','B'],5:['B',''],7:['','']};   // [read, write] of a data block
const RC_TRL={0:{ka:'A',ar:'A',aw:'',kbr:'A',kbw:'A'},2:{ka:'',ar:'A',aw:'',kbr:'A',kbw:''},4:{ka:'B',ar:'AB',aw:'',kbr:'',kbw:'B'},6:{ka:'',ar:'AB',aw:'',kbr:'',kbw:''},
 1:{ka:'A',ar:'A',aw:'A',kbr:'A',kbw:'A'},3:{ka:'B',ar:'AB',aw:'B',kbr:'',kbw:'B'},5:{ka:'',ar:'AB',aw:'B',kbr:'',kbw:''},7:{ka:'',ar:'AB',aw:'',kbr:'',kbw:''}};
const rcKbReadable=(m,b)=>{const a=rcAcc(m,b|3);return a!=null&&RC_TRL[a].kbr!==''};
const rcMay=(who,key)=>who.includes(key);
function rcResetRegs(st){st.r=new Uint8Array(64);for(const k in RC_RST)st.r[k]=RC_RST[k];st.fifo=[];st.cmd=0;st.crypto=0;st.tm=null;st.tv=0;st.rxLast=0;st.crcReady=1;st.crcOk=0;st.gen=(st.gen||0)+1;st.mem25=st.mem25||new Array(25).fill(0)}
const rcIrq=st=>!!((st.r[4]&st.r[2]&0x7F)||(st.r[5]&st.r[3]&0x14));
function rcAlert(st){const lv=st.fifo.length,wl=st.r[0x0B]&0x3F;if(lv<=wl)st.r[4]|=4;if(64-lv<=wl)st.r[4]|=8}
const rcRun=(p,st)=>devPower(p).on&&st.rst===1&&!st.burnt;
const rcField=(p,st)=>rcRun(p,st)&&(st.r[0x14]&3)&&!(st.r[1]&0x10);
// the tag in the field (none while the antenna is off): a tag that arrives, or comes back after the field was off, starts in IDLE
function rcTag(p,st){const tg=(p.attrs||{}).tag||'none',on=tg!=='none'&&RC_TAGS[tg]&&rcField(p,st);
 if(!on){st.card=null;return null}if(!st.card||st.card.tag!==tg)st.card={tag:tg,s:'IDLE',auth:null,wr:null,halt:0};return st.card}
// timer: f = 13.56 MHz / (2 TPrescaler + 1) (TPrescalEven: + 2), runs from TReload down to 0, then TimerIRq (TAutoRestart: again)
function rcTimerStart(p,st){const r=st.r,pre=((r[0x2A]&15)<<8)|r[0x2B],div=(r[0x19]&0x10)?2*pre+2:2*pre+1,rel=(r[0x2C]<<8)|r[0x2D],g=(st.tg=(st.tg||0)+1);
 st.tm={t0:simNow(),div,rel,g};sAt(div*(rel+1)/13.56,()=>{if(!st.tm||st.tm.g!==g)return;st.r[4]|=1;st.tv=0;if(st.r[0x2A]&0x10)rcTimerStart(p,st);else st.tm=null})}
function rcTval(st){if(!st.tm)return st.tv;const n=Math.floor((simNow()-st.tm.t0)*13.56e6/st.tm.div);return Math.max(0,st.tm.rel-n)}
const rcStopTimer=st=>{if(st.tm){st.tv=rcTval(st);st.tm=null}};
const rcFrameUs=(nb,last)=>(last&&nb==1&&last<8?9:nb*9+2)*RC_BIT;   // a short frame (7 bits) is 9 bit times with start and end; a byte is 9 bits with its parity
// one frame from the reader to the tag; returns the tag's answer {b:[bytes], last:bits of the last byte (8 = whole)} or null (no answer)
function rcPicc(p,st,b,last){const c=rcTag(p,st);if(!c)return null;const nak=k=>{c.s='IDLE';c.auth=null;c.wr=null;return{b:[k],last:4}},ack={b:[0x0A],last:4};
 if(st.crypto&&!c.auth){mwarn(p,st,'cry','MFCrypto1On (Status2Reg bit 3) is still set, so this frame goes out encrypted and the tag cannot read it: the tag has no session (an earlier tag, or this one fell back to IDLE after a NAK or a failed authentication). Clear the bit (StopCrypto1) before talking to a tag that is not authenticated.');return null}
 if(c.auth&&!st.crypto){c.s='IDLE';c.auth=null;c.wr=null;return null}   // the tag expects encrypted frames: anything else puts it back to IDLE
 if(last===7&&b.length===1){const k=b[0]&0x7F;
  if(k===0x26||k===0x52){if(c.s==='IDLE'||(k===0x52&&c.s==='HALT')){c.halt=c.s==='HALT';c.s='READY';return{b:[0x04,0x00],last:8}}
   if(c.s!=='HALT'){c.s=c.halt?'HALT':'IDLE';c.auth=null}return null}
  return null}
 if(last!==8)return null;
 if(b.length===1&&(b[0]===0x26||b[0]===0x52)){mwarn(p,st,'short','REQA (26h) / WUPA (52h) must go out as a 7-bit short frame: set BitFramingReg = 07h (TxLastBits = 7) before StartSend. Sent as 8 bits the tag ignores it.');return null}
 const crcOk=rcCrcOk(b),body=crcOk?b.slice(0,-2):null,uid=RC_TAGS[c.tag].uid,bcc=uid[0]^uid[1]^uid[2]^uid[3],m=rcMem(p,c.tag);
 const back=()=>{if(c.s==='READY'||c.s==='ACTIVE'){c.s=c.halt?'HALT':'IDLE';c.auth=null;c.wr=null}return null};
 if(c.wr!=null){const blk=c.wr;c.wr=null;if(!body||body.length!==16){mwarn(p,st,'wr2','the second step of WRITE must be the 16 data bytes followed by their CRC_A (18 bytes): the tag answers NAK.');return nak(0x5)}
  if((blk&3)===3){const a=rcAcc(m,blk),T=RC_TRL[a],k=c.auth.key,o=blk*16;if(rcMay(T.ka,k))m.set(body.slice(0,6),o);if(rcMay(T.aw,k)){m.set(body.slice(6,10),o+6);if(rcAcc(m,blk)==null)mwarn(p,st,'brick','block '+blk+' was written with access bits whose inverted copies do not match: a real card locks this sector for ever. Restore the factory data in the inspector.')}else m[o+9]=rcMay(T.ar,k)?m[o+9]:m[o+9];
   if(rcMay(T.kbw,k))m.set(body.slice(10,16),o+10)}else m.set(body,blk*16);
  return ack}
 if(b[0]===0x93&&b[1]===0x20&&b.length===2){if(c.s!=='READY')return back();return{b:[...uid,bcc],last:8}}
 if(b[0]===0x93&&b[1]===0x70&&(b.length===9||b.length===7)){if(!crcOk){mwarn(p,st,'crc','SELECT (93 70 ...) without a correct CRC_A: the tag ignores it. Append the two CRC bytes (CalcCRC, or TxModeReg.TxCRCEn) and check ModeReg = 3Dh (CRC preset 6363h).');return null}
  if(c.s!=='READY'||body.slice(2,7).some((v,i)=>v!==[...uid,bcc][i]))return back();c.s='ACTIVE';return{b:[0x08,...rcCrcA([0x08])],last:8}}
 if(b[0]===0x93||b[0]===0x95||b[0]===0x97){mwarn(p,st,'nvb','this anticollision / select frame ('+b.map(v=>v.toString(16).padStart(2,'0')).join(' ')+') is not modelled: send 93 20 (the whole UID of the one tag) and then 93 70 with the UID, BCC and CRC_A.');return back()}
 if(!crcOk){if([0x50,0x30,0xA0,0x60,0x61].includes(b[0]))mwarn(p,st,'crc','a '+({0x50:'HLTA',0x30:'READ',0xA0:'WRITE',0x60:'AUTH',0x61:'AUTH'})[b[0]]+' frame without a correct CRC_A: the tag ignores it. Append the two CRC bytes (CalcCRC with ModeReg = 3Dh, or TxModeReg.TxCRCEn).');return null}
 if(c.s!=='ACTIVE')return null;
 if(body[0]===0x50&&body[1]===0x00&&body.length===2){c.s='HALT';c.auth=null;c.halt=1;return null}
 if(body[0]===0x60||body[0]===0x61){mwarn(p,st,'auth','MIFARE authentication goes through the MFRC522\'s MFAuthent command (0Eh) with 12 bytes in the FIFO (60h / 61h, block, the 6 key bytes, the 4 UID bytes), not through Transceive.');return{b:[0x5A,0x13,0x8C,0x41],last:8}}
 if(body[0]===0x30||body[0]===0xA0){const blk=body[1];
  if(!c.auth){mwarn(p,st,'noauth','READ / WRITE before authentication: a MIFARE Classic answers NAK and falls back to IDLE. Authenticate the sector first (MFAuthent).');return nak(0x4)}
  if(blk>63||(blk>>2)!==c.auth.sec){mwarn(p,st,'sec','block '+blk+' is not in the authenticated sector '+c.auth.sec+' (blocks '+c.auth.sec*4+'-'+(c.auth.sec*4+3)+'): NAK. Authenticate its sector first.');return nak(0x4)}
  const k=c.auth.key,a=rcAcc(m,blk);if(a==null)return nak(0x4);
  if(k==='B'&&rcKbReadable(m,blk)){mwarn(p,st,'kbr','key B of sector '+c.auth.sec+' can be read (access bits), so it may not be used: the tag accepted the authentication but refuses every access. Use key A.');return nak(0x4)}
  if(body[0]===0x30){let d=Array.from(m.slice(blk*16,blk*16+16));if((blk&3)===3){const T=RC_TRL[a];d.fill(0,0,6);if(!rcMay(T.ar,k))d.fill(0,6,10);if(!rcMay(T.kbr,k))d.fill(0,10,16)}
   else if(!rcMay(RC_DATA[a][0],k))return nak(0x4);return{b:[...d,...rcCrcA(d)],last:8}}
  if(blk===0){mwarn(p,st,'b0','block 0 (UID and maker data) is read-only on a MIFARE Classic: NAK.');return nak(0x4)}
  if((blk&3)===3){const T=RC_TRL[a];if(!rcMay(T.ka,k)&&!rcMay(T.aw,k)&&!rcMay(T.kbw,k))return nak(0x4)}else if(!rcMay(RC_DATA[a][1],k)){mwarn(p,st,'wacc','the access bits of sector '+c.auth.sec+' do not allow key '+k+' to write block '+blk+': NAK.');return nak(0x4)}
  c.wr=blk;return ack}
 if([0xC0,0xC1,0xC2,0xB0].includes(body[0])){mwarn(p,st,'val','value-block commands (increment, decrement, restore, transfer) are not modelled: the tag answers NAK.');return nak(0x4)}
 return back()}
// Transceive / Transmit: the FIFO goes out (with CRC_A if TxCRCEn); the answer lands in the FIFO when it has been received
function rcSend(p,st,recv){const r=st.r,g=st.gen,last=(r[0x0D]&7)||8;let b=st.fifo.splice(0);rcAlert(st);
 if(!b.length)return;if(r[0x12]&0x80&&last===8)b=b.concat(rcCrcA(b));
 if(!rcField(p,st))mwarn(p,st,'ant','a frame was sent with the antenna off: set TxControlReg bits 0 and 1 (TxControlReg |= 03h). Without the RF field no tag answers.');
 const tx=rcFrameUs(b.length,last),ans=rcField(p,st)?rcPicc(p,st,b,last):null;
 sAt(tx,()=>{if(st.gen!==g)return;r[4]|=0x40;if(r[0x2A]&0x80)rcTimerStart(p,st);
  if(!recv){st.cmd=0;r[4]|=0x10;return}
  if(!ans||(r[1]&0x20))return;
  sAt(87+rcFrameUs(ans.b.length,ans.last),()=>{if(st.gen!==g)return;rcStopTimer(st);r[6]&=~0x0F;let d=ans.b;
   if((r[0x13]&0x80)&&ans.last===8){if(rcCrcOk(d))d=d.slice(0,-2);else r[6]|=0x04}
   for(const v of d){if(st.fifo.length<64)st.fifo.push(v);else r[6]|=0x10}rcAlert(st);st.rxLast=ans.last===8?0:ans.last;r[4]|=0x20|(r[6]&0x1F?2:0)})})}
// MFAuthent: 60h / 61h, block, key (6), UID (4); three passes over the air (about 2 ms); on success MFCrypto1On is set and the command ends (IdleIRq)
function rcAuth(p,st){const r=st.r,g=st.gen,f=st.fifo.splice(0);rcAlert(st);
 if(f.length!==12||(f[0]!==0x60&&f[0]!==0x61)){r[6]|=0x01;r[4]|=0x12;st.cmd=0;mwarn(p,st,'auth12','MFAuthent needs exactly 12 bytes in the FIFO: 60h (key A) or 61h (key B), the block number, the 6 key bytes and the 4 UID bytes (it had '+f.length+'): ProtocolErr.');return}
 const c=rcTag(p,st),blk=f[1],key=f[0]===0x60?'A':'B',t1=rcFrameUs(4,8),t2=rcFrameUs(8,8),ans=rcFrameUs(4,8)+87;
 const ok1=c&&c.s==='ACTIVE'&&blk<64,m=c&&rcMem(p,c.tag),o=(blk|3)*16,want=m&&Array.from(m.slice(key==='A'?o:o+10,key==='A'?o+6:o+16)),
  ok2=ok1&&want.every((v,i)=>v===f[2+i])&&RC_TAGS[c.tag].uid.every((v,i)=>v===f[8+i]);
 sAt(t1,()=>{if(st.gen!==g)return;r[4]|=0x40;if(r[0x2A]&0x80)rcTimerStart(p,st);if(!ok1)return;
  sAt(ans+t2,()=>{if(st.gen!==g)return;if(r[0x2A]&0x80)rcTimerStart(p,st);
   if(!ok2){c.s='IDLE';c.auth=null;mwarn(p,st,'key','authentication of block '+blk+' with key '+key+' failed (wrong key, or the UID in the FIFO is not this tag\'s): the tag stops answering until it is woken and selected again (WUPA / REQA, anticollision, SELECT).');return}
   sAt(ans,()=>{if(st.gen!==g)return;rcStopTimer(st);st.crypto=1;c.auth={sec:blk>>2,key};st.cmd=0;r[4]|=0x10})})})}
function rcCmd(p,st,k){const r=st.r;if(k===7)return;st.gen++;st.cmd=k;
 switch(k){case 0:break;
  case 1:if(st.fifo.length>=25)st.mem25=st.fifo.splice(0,25);else st.fifo.push(...st.mem25.slice(0,64-st.fifo.length));rcAlert(st);st.cmd=0;r[4]|=0x10;break;
  case 2:for(let i=0;i<10;i++)st.mem25[i]=(Math.random()*256)|0;st.cmd=0;r[4]|=0x10;break;
  case 3:{const pre=[0x0000,0x6363,0xA671,0xFFFF][r[0x11]&3],c=rcCrc(st.fifo.splice(0),pre);rcAlert(st);r[0x21]=c>>8;r[0x22]=c&0xFF;st.crcReady=1;st.crcOk=c===0;r[5]|=0x04;break}
  case 4:rcSend(p,st,false);break;
  case 8:case 0x0C:break;   // Receive waits for a frame; Transceive waits for StartSend (BitFramingReg bit 7)
  case 0x0E:rcAuth(p,st);break;
  case 0x0F:rcResetRegs(st);st.pdUntil=simNow()+40e-6;break;
  default:mwarn(p,st,'cmd','command '+k.toString(16)+'h is reserved in the MFRC522 (CommandReg): nothing happens.');st.cmd=0}}
function rcRd(p,st,a,peek){const r=st.r;switch(a){
 case 0x01:return(r[1]&0x20)|((r[1]&0x10)||(st.pdUntil>simNow())?0x10:0)|st.cmd;
 case 0x04:return r[4]&0x7F;case 0x05:return r[5]&0x14;
 // Status1Reg: CRCOk bit 6, CRCReady bit 5, IRq bit 4, TRunning bit 3, HiAlert bit 1, LoAlert bit 0 (reset value 21h)
 case 0x07:{const lv=st.fifo.length,wl=r[0x0B]&0x3F;return(lv<=wl?1:0)|(64-lv<=wl?2:0)|(st.tm?8:0)|(rcIrq(st)?0x10:0)|(st.crcReady?0x20:0)|(st.crcOk?0x40:0)}
 case 0x08:return(r[8]&0xC0)|(st.crypto?8:0)|(st.cmd===0x0C?1:0);
 case 0x09:return st.fifo.length?(peek?st.fifo[0]:(()=>{const v=st.fifo.shift();rcAlert(st);return v})()):0;
 case 0x0A:return st.fifo.length;case 0x0C:return 0x10|(st.rxLast&7);
 case 0x2E:return rcTval(st)>>8;case 0x2F:return rcTval(st)&255;case 0x37:return 0x92;
 default:return r[a]}}
function rcWr(p,st,a,v){const r=st.r;switch(a){
 case 0x01:r[1]=v&0x30;rcCmd(p,st,v&15);return;
 case 0x04:if(v&0x80)r[4]|=v&0x7F;else r[4]&=~(v&0x7F);return;
 case 0x05:if(v&0x80)r[5]|=v&0x14;else r[5]&=~(v&0x14);if(!(r[5]&4))st.crcReady=st.crcReady;return;
 case 0x06:case 0x07:case 0x0A&&false:return;
 case 0x08:r[8]=v&0xC0;if(!(v&8))st.crypto=0;return;
 case 0x09:if(st.fifo.length>=64)r[6]|=0x10;else st.fifo.push(v);rcAlert(st);return;
 case 0x0A:if(v&0x80){st.fifo=[];r[6]&=~0x10;rcAlert(st)}return;
 case 0x0C:if(v&0x80)rcStopTimer(st);if(v&0x40)rcTimerStart(p,st);return;
 case 0x0D:r[0x0D]=v;if(v&0x80){if(st.cmd===0x0C)rcSend(p,st,true);else mwarn(p,st,'ss','StartSend (BitFramingReg bit 7) only sends with the Transceive command (CommandReg = 0Ch) running: nothing was sent.')}return;
 case 0x2E:case 0x2F:case 0x37:return;
 default:r[a]=v}}
// one byte of an SPI transaction: returns what the MFRC522 puts on MISO during that byte (from the read started by the byte before)
function rcByte(p,st,t,b,commit){const out=t.rd&&t.ph>0?t.out:0;
 if(t.ph===0){t.rd=!!(b&0x80);t.a=(b>>1)&0x3F;t.ph=1;if(t.rd)t.out=rcRd(p,st,t.a,!commit);return out}
 if(t.rd){t.a=(b>>1)&0x3F;t.out=rcRd(p,st,t.a,!commit)}else if(commit)rcWr(p,st,t.a,b);return out}
regSpi('rc522',{name:'RC522 RFID reader',vmin:2.5,vmax:3.6,vabs:4.0,drives:1,group:'Sensors',pos:[420,160],attrs:{tag:'none'},
 spi:{sck:'SCK',mosi:'MOSI',miso:'MISO',cs:'SDA',csActive:0,modes:[0,3],maxHz:()=>10e6},
 state:()=>{const st={rst:null,card:null,t:{ph:0}};rcResetRegs(st);return st},
 tick(p,st,t){const v=lvl(p.id+':RST'),on=devPower(p).on,pv=st.rst;st.rst=on?v:null;
  if(on&&v===1&&pv!==1){rcResetRegs(st);st.pdUntil=t+40e-6;st.card=null}   // NRSTPD rising: a full reset, then the oscillator starts
  if(!rcRun(p,st))st.card=null},
 csOn:(p,st)=>{st.t={ph:0}},csOff:(p,st)=>{st.t={ph:0}},
 reply:(p,st,o)=>{if(!rcRun(p,st))return null;if(o.bits%8)return null;const t=Object.assign({},st.t);let w=0;for(let i=o.bits/8-1;i>=0;i--)w=(w<<8)|rcByte(p,st,t,(o.out>>(8*i))&255,false);return w>>>0},
 recv:(p,st,w,o)=>{if(!rcRun(p,st)){const v=lvl(p.id+':RST');mwarn(p,st,'rst',v==null?'RST is not connected: the MFRC522\'s reset input (NRSTPD) floats, so the chip can stay in power-down and does not answer. Wire RST to a GPIO pin set high (or to 3.3 V).':'RST is low: the MFRC522 is in hard power-down and does not answer. Set RST high (then wait a little for its oscillator).');return}
  if(o.bits%8){mwarn(p,st,'bits','frames of '+o.bits+' bits: the MFRC522 works in bytes, use 8-bit frames.');return}
  for(let i=o.bits/8-1;i>=0;i--)rcByte(p,st,st.t,(w>>(8*i))&255,true)},
 drive:(p,st,pin)=>{if(pin!=='IRQ'||!rcRun(p,st))return null;const lv=rcIrq(st)?1:0,out=(st.r[2]&0x80)?lv^1:lv;return out?((st.r[3]&0x80)?1:null):0},   // IRqInv (reset 1: low = interrupt); IRQPushPull 0 = open drain
 act(p,st,a){if(a.startsWith('up:'))return;if(a==='factory'){for(const k in RC_TAGS)delete RCMEM[p.id+'/'+k];log('✓ '+p.id+': the card and the key tag have their factory data again');ver++;rdraw();return}
  if(RC_TAGS[a]){(p.attrs=p.attrs||{}).tag=(p.attrs.tag===a?'none':a);ver++;if(typeof draw=='function')draw();if(typeof selShow=='function')selShow()}},
 ins:p=>`<span>tag held over the reader</span>${svSel(p,'tag',[['none','none'],['card','white card (UID 93 4E 1B A6)'],['keytag','blue key tag (UID C2 7D 45 0E)']],'none')}`
  +`<span>Or click the card or the key tag in the drawing. Both are MIFARE Classic 1K (4-byte UID, 16 sectors of 4 blocks, keys A and B FF FF FF FF FF FF from the factory). They keep what is written to them between runs.</span>`
  +`<button data-sact="factory" class="tb" style="padding:4px 10px">Factory data</button>`
  +`<span>3.3 V module (2.5-3.6 V; 5 V destroys it). SPI mode 0, up to 10 MHz: SDA is the chip select (active low). RST must be high to run. IRQ is active low (open drain).</span>`,
 svg:(p,pw)=>{const st=devOf(p),tg=(p.attrs||{}).tag||'none',id=p.id;
  const card=(x,y,on)=>`<g data-pact="${id}|card" style="cursor:pointer"${on?' opacity=".92"':''}><rect x="${x}" y="${y}" width="110" height="70" rx="6" fill="#f7f7f4" stroke="#9aa0a6"/><rect x="${x+6}" y="${y+6}" width="98" height="58" rx="4" fill="none" stroke="#d7dade"/>`
   +`<path d="M${x+14} ${y+50}h40M${x+14} ${y+56}h26" stroke="#c4c8cc" stroke-width="2.4" stroke-linecap="round"/>`+svTxt(x+80,y+20,'card','#7b8187',6.5,'middle',1)+`</g>`;
  const fob=(x,y,on)=>`<g data-pact="${id}|keytag" style="cursor:pointer"${on?' opacity=".92"':''}><path d="M${x+28} ${y}c16 0 28 10 28 24v34c0 18-12 30-28 30s-28-12-28-30v-34c0-14 12-24 28-24z" fill="#2f6fd6" stroke="#173d7a"/>`
   +`<circle cx="${x+28}" cy="${y+14}" r="5.5" fill="${on?'#1b4d9c':'#eef2f6'}" stroke="#173d7a"/><path d="M${x+12} ${y+40}h32M${x+12} ${y+46}h32" stroke="#4f8cf0" stroke-width="1.6"/>`+svTxt(x+28,y+72,'key tag','#dbe7ff',5.5,'middle',1)+`</g>`;
  let h=`<rect x="-24" y="-268" width="188" height="276" rx="6" fill="#1f5fb8" stroke="#0e3168" stroke-width="1.2"/><rect x="-21" y="-265" width="182" height="270" rx="5" fill="none" stroke="#fff" stroke-opacity=".12"/>`
   +[[-12,-256],[152,-256],[-12,-44],[152,-44]].map(([x,y])=>`<circle cx="${x}" cy="${y}" r="6" fill="#d9dde2"/><circle cx="${x}" cy="${y}" r="3.4" fill="#0f2a52"/>`).join('');
  // the antenna: a printed coil
  for(let i=0;i<4;i++){const s=i*7;h+=`<rect x="${-6+s}" y="${-250+s}" width="${152-2*s}" height="${140-2*s}" rx="${10-i*2}" fill="none" stroke="#d9b45a" stroke-width="2.2"/>`}
  h+=`<path d="M70 -110v22M78 -110v22" stroke="#d9b45a" stroke-width="2.2"/>`
   +`<rect x="44" y="-82" width="52" height="52" rx="2" fill="#1b1d22" stroke="#000"/><circle cx="51" cy="-75" r="2.2" fill="#3b3f47"/>`+svTxt(70,-58,'MFRC522','#aeb6c2',5.6,'middle',1)
   +Array.from({length:8},(_,i)=>`<rect x="${46+i*6}" y="-86" width="2.6" height="4" fill="#c9cdd2"/><rect x="${46+i*6}" y="-30" width="2.6" height="4" fill="#c9cdd2"/><rect x="40" y="${-80+i*6}" width="4" height="2.6" fill="#c9cdd2"/><rect x="96" y="${-80+i*6}" width="4" height="2.6" fill="#c9cdd2"/>`).join('')
   +`<rect x="-4" y="-80" width="30" height="13" rx="6" fill="#c8ccd2" stroke="#8a9099"/>`+svTxt(11,-71,'27.12','#4a5059',4.6)
   +`<rect x="112" y="-80" width="10" height="6" fill="#d8c8a0"/><rect x="112" y="-66" width="10" height="6" fill="#d8c8a0"/><rect x="126" y="-80" width="10" height="6" fill="#3a3a3a"/><rect x="126" y="-66" width="10" height="6" fill="#3a3a3a"/>`
   +`<rect x="-8" y="-12" width="156" height="12" rx="1" fill="#141518"/>`
   +['SDA','SCK','MOSI','MISO','IRQ','GND','RST','3.3V'].map((n,i)=>`<rect x="${i*20-1.2}" y="-8" width="2.4" height="12" fill="#c9cdd2"/>`+svTxt(i*20,-17,n,'#e6efff',5,'middle',1)).join('');
  // a power LED and the tag area marks
  h+=`<circle cx="132" cy="-40" r="3" fill="${pw&&pw.on?'#ff4040':'#5a1a1a'}"/>`;
  const spot=(x,y,w,hh,r,a)=>`<rect x="${x}" y="${y}" width="${w}" height="${hh}" rx="${r}" fill="none" stroke="#8a96a6" stroke-dasharray="4 3" data-pact="${id}|${a}" style="cursor:pointer"/>`;
  h+=(tg==='card'?spot(176,-252,110,70,6,'card'):card(176,-252,false))+(tg==='keytag'?spot(204,-160,56,88,24,'keytag'):fob(204,-160,false));
  if(tg==='card')h+=card(15,-215,true);if(tg==='keytag')h+=fob(42,-226,true);
  if(rcField(p,st)&&tg!=='none')h+=pill(70,-120,(tg==='card'?'card':'key tag')+' in the field');
  return h},
 box:[-26,-270,320,282],pins:{SDA:[0,0],SCK:[20,0],MOSI:[40,0],MISO:[60,0],IRQ:[80,0],GND:[100,0],RST:[120,0],VCC:[140,0]},cat:'RC522 RFID reader (MFRC522, card + key tag)',wk:'wokwi-rc522'});

// ---------- serial from a part into the chip: a module's TX line wired to a UART receive pin
// The UART whose RX pin is on the net of node: Blue Pill USART1-3 (AFIO remap aware), LPC1768 UART0-3 (any of their RXD pins; ok = the pin is switched to RXD in PINSEL)
const LPC_URX=[[[0,3,1]],[[0,16,1],[2,1,2]],[[0,11,1],[2,9,2]],[[0,1,2],[0,26,3],[4,29,3]]];
function uartRxAt(node){if(!M||!BRD)return null;const f=netf(),r=f(node);
 if(BRD.id==='lpc1768'){for(let k=0;k<4;k++)for(const [pp,i,fn] of LPC_URX[k]){const n=BRD.pn(pp,i);if(sigSame(f,f(BID+':'+n),r))return{k,pin:n,ok:M.pinFn?M.pinFn(pp,i)===fn:true,fn}}return null}
 for(let k=0;k<3;k++){const q=M.pinsOf?M.pinsOf(BRD.usInst?BRD.usInst[k]:'usart'+(k+1)).rx:null;if(!q)continue;const n=BRD.pn(q[0],q[1]);if(sigSame(f,f(BID+':'+n),r))return{k,pin:n,ok:true}}return null}   // sigSame: also through a level shifter
// which board pin (if any) a part pin is wired to
const brdPinAt=node=>{const f=netf(),r=f(node);for(const b of BN)if(!/^(GND|3V3|5V)/.test(b.id)&&sigSame(f,f(BID+':'+b.id),r))return b.id;return null};
// send bytes (8N1 at baud) from part pin 'pin' starting now: the UART on that net receives them (garbled, as a real receiver would, when its rate or format differ),
// and the logic analyzer shows the frames on the board pin
function partSerial(p,st,pin,bytes,baud,fmt){if(!M||!bytes.length)return;const nm=p.id+' ('+I2CD[p.type].name+')',node=p.id+':'+pin,u=uartRxAt(node),bp=brdPinAt(node),mf=fmtOf(fmt||'8N1');
 const tb=1/baud,len=fBits(mf)*tb,t0=simNow(),cps=M.sysclk(),c0=M.cy,at=(s,fn)=>(M.schedRT||M.schedExt||M.sched)(c0+Math.max(1,Math.round(s*cps)),()=>{if(M)fn()});
 if(bp){UARTON[bp]=1;laRec(bp,Math.max(0,t0-tb),1);bytes.forEach((c,i)=>{const s=t0+i*len,f={...mf,c};for(let b=0;b<fBits(mf)-mf.sb+1;b++)laRec(bp,s+b*tb,fBit(f,b))})}
 if(!u){if(bp){const tx=(UTX||[]).indexOf(bp);swarn(st,'rxpin',nm+': its '+pin+' line goes to '+bp+(tx>=0?', which is the board\'s own transmit pin (TX to TX): cross the lines, the module\'s '+pin+' goes to the board\'s RX pin':', which is not a UART receive pin')+(BRD.id==='lpc1768'?' (RXD0 P0.3, RXD1 P0.16 / P2.1, RXD2 P0.11 / P2.9, RXD3 P0.1 / P0.26)':' (USART1 RX PA10, USART2 RX PA3, USART3 RX PB11)')+'. The data does not reach a UART.')}return}
 if(!u.ok){swarn(st,'pinsel'+u.k,nm+': '+u.pin+' is not switched to RXD'+u.k+' (PINSEL function '+u.fn+'), so UART'+u.k+' does not receive what the module sends.');return}
 const bitC=M.uartBit?M.uartBit(u.k):0;if(!bitC){swarn(st,'uoff'+u.k,nm+': '+uartName(u.k)+' is not set up to receive (clock, baud rate or enable), so what the module sends on '+u.pin+' is lost.');return}
 const cf=M.uartFmt?fmtOf(M.uartFmt(u.k)):fmtOf('8N1'),chipBaud=cps/bitC,fr=bytes.map((c,i)=>({t:i*len,bit:tb,c,n:mf.n,par:mf.par,sb:mf.sb,e:(i+1)*len}));
 if(baudOk(chipBaud,baud)&&sameFmt(mf,cf)){fr.forEach(f=>at(f.e,()=>M.rxByte(u.k,f.c,mf.par!='N'?parBit(f.c,mf.n,mf.par):undefined)));return}
 if(!baudOk(chipBaud,baud))swarn(st,'baud'+u.k,nm+' sends at '+baud+' baud but '+uartName(u.k)+' listens at '+Math.round(chipBaud)+' baud, so the program receives wrong characters. Set '+uartName(u.k)+' to '+baud+' baud.');
 else swarn(st,'fmt'+u.k,nm+' sends '+fmtName(mf)+' frames but '+uartName(u.k)+' expects '+fmtName(cf)+', so the program receives wrong characters or parity / framing errors.');
 termRun({fr,pos:0},1/chipBaud,1e9,(v,fe,pe,pb,ts)=>at(ts,()=>M.rxByte(u.k,v,pb,fe)),cf)}

// ---------- NEO-M8N GPS module (u-blox NEO-M8N on a GY-NEO-M8N style board with its ceramic patch antenna)
// u-blox M8 data sheet / receiver description: UART 9600 baud 8N1 by default, NMEA 0183 (version 4.0) once a second: RMC, VTG, GGA, GSA, GSV, GLL (talker GN for the
// combined fix); time to first fix about 26 s from a cold start and 1 s from a hot start (open sky). The board's regulator takes 3.3-5 V; its TX line is 3.3 V.
// Here: the position, height, speed, course, satellites and start type are set in the inspector; indoors there is no fix. The time is the computer's clock (UTC)
// at Run unless a fixed time is given. Not modelled: commands to the module (UBX, PUBX) on its RX pin, other rates and messages, the timepulse pin, accuracy noise.
// CHECKED 16 Dec 2026 against the NEO-M8 data sheet (UBX-15031086 R07) and the u-blox 8 / M8 receiver description (UBX-13003221, NMEA section):
//   NEO-M8N: GPS + GLONASS at once by default (SBAS, QZSS too), so the main talker is GN, GSV comes per system (GPGSV, GLGSV) and GSA once per system;
//     cold start 26 s, hot start 1 s; UART 9600 8N1; GGA, GLL, GSA, GSV, RMC, VTG and TXT on by default; NMEA 4.0 by default (no navStatus, systemId or
//     signalId fields: those are 4.1 only); no fix: empty fields, status V, GGA quality 0, GSA mode 1, posMode N; time pulse 1 a second, 100 ms long;
//     module VCC 2.7-3.6 V (3.6 V absolute maximum) behind the board's regulator.
//   NOT in the documents (assumed): the board's 3.3-5.5 V input range (its regulator); which satellites are used and their positions; the geoid separation (0);
//     the TXT lines a module prints at start-up (their text depends on the firmware: not sent); a cold start shows no time before the fix (a real one often
//     has the time a few seconds earlier).
const nmeaCk=s=>{let x=0;for(const ch of s)x^=ch.charCodeAt(0);return '$'+s+'*'+x.toString(16).toUpperCase().padStart(2,'0')+'\r\n'};
const p2=n=>String(n).padStart(2,'0');
function gpsUtc(p,st,tb){const a=((p.attrs||{}).utc||'').trim(),m=/^(\d{4})-(\d\d)-(\d\d)[ T](\d\d):(\d\d):(\d\d)$/.exec(a);
 const base=m?Date.UTC(+m[1],m[2]-1,+m[3],+m[4],+m[5],+m[6]):st.utc0;return new Date(base+Math.floor((tb-st.on0)*1000))}
function gpsLat(v,deg){const a=Math.abs(v),d=Math.floor(a),mn=(a-d)*60;let mm=mn.toFixed(5);if(+mm>=60){mm='0.00000'}return String(d).padStart(deg,'0')+mm.padStart(8,'0')}
function gpsSentences(p,st,tb){const A=p.attrs||{},fix=st.fixAt!=null&&tb>=st.fixAt,d=gpsUtc(p,st,tb),hms=p2(d.getUTCHours())+p2(d.getUTCMinutes())+p2(d.getUTCSeconds())+'.00',
 dmy=p2(d.getUTCDate())+p2(d.getUTCMonth()+1)+p2(d.getUTCFullYear()%100),lat=sv(p,'lat',12.9716),lon=sv(p,'lon',77.5946),alt=sv(p,'alt',920),kmh=Math.max(0,sv(p,'speed',0)),
 cog=((sv(p,'course',0)%360)+360)%360,ns=Math.max(4,Math.min(12,Math.round(sv(p,'sats',8)))),kn=(kmh/1.852).toFixed(3),
 la=gpsLat(lat,2),NS=lat<0?'S':'N',lo=gpsLat(lon,3),EW=lon<0?'W':'E',hd=(1.6-ns*0.06).toFixed(2),pd=(2.2-ns*0.08).toFixed(2),vd=(1.6-ns*0.05).toFixed(2);
 // the satellites used: about 3 in 5 GPS (numbers 1-32), the rest GLONASS (65-96 in NMEA)
 const ng=Math.ceil(ns*0.6),gps=[2,5,7,9,13,15,18,20,23,26,29,30].slice(0,ng),glo=[65,66,72,73,74,75,81,82].slice(0,ns-ng);
 const gsv=(tk,prn)=>{const sats=prn.map(n=>[n,10+((n*37)%75),(n*53)%360,28+((n*11)%20)]),pages=Math.max(1,Math.ceil(prn.length/4)),o=[];
  for(let g=0;g<pages;g++)o.push(`${tk}GSV,${pages},${g+1},${p2(prn.length)}`+sats.slice(g*4,g*4+4).map(s=>`,${p2(s[0])},${p2(s[1])},${String(s[2]).padStart(3,'0')},${p2(s[3])}`).join(''));return o};
 const out=[];if(!fix){out.push('GNRMC,,V,,,,,,,,,,N','GNVTG,,,,,,,,,N','GNGGA,,,,,,0,00,99.99,,,,,,','GNGSA,A,1,,,,,,,,,,,,,99.99,99.99,99.99','GNGSA,A,1,,,,,,,,,,,,,99.99,99.99,99.99','GPGSV,1,1,00','GLGSV,1,1,00','GNGLL,,,,,,V,N')}
 else{out.push(`GNRMC,${hms},A,${la},${NS},${lo},${EW},${kn},${kmh>0.5?cog.toFixed(2):''},${dmy},,,A`,`GNVTG,${kmh>0.5?cog.toFixed(2):''},T,,M,${kn},N,${kmh.toFixed(3)},K,A`,
  `GNGGA,${hms},${la},${NS},${lo},${EW},1,${p2(ns)},${hd},${alt.toFixed(1)},M,0.0,M,,`);
  for(const prn of[gps,glo])out.push(`GNGSA,A,3,${prn.map(p2).concat(Array(12-prn.length).fill('')).join(',')},${pd},${hd},${vd}`);
  out.push(...gsv('GP',gps),...gsv('GL',glo),`GNGLL,${la},${NS},${lo},${EW},${hms},A,A`)}
 return out.map(nmeaCk).join('')}
// one output burst a second; the chain re-arms itself at exact CPU cycles so it runs whether or not the program touches any pin
function gpsArm(p,st,g,tb){if(!M)return;(M.schedRT||M.schedExt||M.sched)(M.cy+Math.max(1,Math.round((tb-simNow())*M.sysclk())),()=>{if(!M||st.g!==g)return;
 if(!devPower(p).on||st.burnt){st.g++;st.on0=null;return}
 const txt=gpsSentences(p,st,tb);st.last=txt;st.fixed=st.fixAt!=null&&tb>=st.fixAt;partSerial(p,st,'TX',[...txt].map(c=>c.charCodeAt(0)),9600);st.bursts=(st.bursts||0)+1;ver++;
 gpsArm(p,st,g,tb+1)})}
regSensor('neom8n',{name:'NEO-M8N GPS',vmin:3.0,vmax:5.5,vabs:6.5,vhigh:3.3,evt:1,group:'Communication',pos:[460,200],rhigh:100,
 attrs:{lat:'12.97160',lon:'77.59460',alt:'920',speed:'0',course:'0',sats:'8',start:'hot',sky:'open',utc:''},
 state:()=>({on0:null,g:0,fixAt:null,fixed:false,bursts:0}),
 tick(p,st,t){if(!M)return;const on=devPower(p).on&&!st.burnt;
  if(!on){if(st.on0!=null){st.g++;st.on0=null}return}
  if(st.on0==null){st.on0=t;st.utc0=Math.floor(Date.now()/1000)*1000;st.g++;arm()}
  const A=p.attrs||{},ff=A.sky==='indoors'?null:st.on0+(A.start==='cold'?26:1);if(ff!==st.fixAt&&!(st.fixAt!=null&&ff!=null&&st.fixAt<=t&&ff<=t))st.fixAt=ff;
  function arm(){gpsArm(p,st,st.g,t+0.5)}},
 drive:(p,st,pin)=>pin==='TX'&&devPower(p).on&&!st.burnt?1:null,
 ins:p=>numIn(p,'lat','latitude',-90,90,0.00001,12.9716,'°')+numIn(p,'lon','longitude',-180,180,0.00001,77.5946,'°')+numIn(p,'alt','height',-400,9000,0.1,920,'m')
  +numIn(p,'speed','speed',0,500,0.1,0,'km/h')+numIn(p,'course','course',0,359.99,0.01,0,'°')+numIn(p,'sats','satellites used',4,12,1,8,'')
  +`<span>start</span>${svSel(p,'start',[['hot','hot start (fix after about 1 s)'],['cold','cold start (fix after about 26 s)']],'hot')}<span>antenna</span>${svSel(p,'sky',[['open','open sky'],['indoors','indoors (no fix)']],'open')}`
  +`<span>UTC time at Run</span><input type="text" data-sv="utc" value="${((p.attrs||{}).utc||'').replace(/"/g,'')}" placeholder="computer clock, or 2026-12-16 08:30:00" style="width:170px">`
  +`<span>Sends NMEA sentences on TX at 9600 baud (8N1) once a second: $GNRMC, $GNVTG, $GNGGA, two $GNGSA (GPS, GLONASS), $GPGSV, $GLGSV, $GNGLL (NMEA 4.0; GPS and GLONASS at once, as the NEO-M8N does by default). Wire TX to the board's RX pin (and RX to its TX). Supply 3.3-5 V; TX is a 3.3 V signal. The blue LED blinks once a second when it has a fix. Commands sent to the module are not modelled.</span>`,
 svg:(p,pw)=>{const st=devOf(p),on=pw&&pw.on&&!st.burnt,blink=on&&st.fixed&&M&&((simNow()-(st.on0||0))%1)<0.1;   // the time pulse: 1 a second, 100 ms (data sheet default)
  return `<rect x="-26" y="-122" width="132" height="128" rx="6" fill="#1d4fa8" stroke="#0d2c63" stroke-width="1.2"/><rect x="-23" y="-119" width="126" height="122" rx="5" fill="none" stroke="#fff" stroke-opacity=".12"/>`
   +[[-15,-111],[95,-111]].map(([x,y])=>`<circle cx="${x}" cy="${y}" r="5.5" fill="#d9dde2"/><circle cx="${x}" cy="${y}" r="3" fill="#0f2a52"/>`).join('')
   +`<rect x="2" y="-104" width="58" height="56" rx="3" fill="#c5cad1" stroke="#7d848d"/><rect x="6" y="-100" width="50" height="48" rx="2" fill="#d8dce1"/>`+svTxt(31,-73,'NEO-M8N','#3d4450',6.4,'middle',1)
   +`<circle cx="82" cy="-64" r="13" fill="#c9ccd1" stroke="#7d848d"/><circle cx="82" cy="-64" r="9" fill="#b0b4ba"/>`+svTxt(82,-62,'CR1220','#5a6270',3.6)
   +`<rect x="72" y="-104" width="16" height="10" rx="2" fill="#d8c070" stroke="#8a7530"/><circle cx="80" cy="-99" r="2.4" fill="#8a7530"/>`
   +`<circle cx="-12" cy="-36" r="4" fill="${blink?'#4aa8ff':'#1a2a44'}" stroke="#0d1a30"/>`+svTxt(-12,-26,'PPS','#cfe0ff',4.2)
   +`<rect x="-8" y="-12" width="76" height="12" rx="1" fill="#141518"/>`+['VCC','RX','TX','GND'].map((n,i)=>`<rect x="${i*20-1.2}" y="-8" width="2.4" height="12" fill="#c9cdd2"/>`+svTxt(i*20,-17,n,'#e6efff',5,'middle',1)).join('')
   // the patch antenna on its cable
   +`<path d="M80 -99c22 0 34 -8 44 -24" fill="none" stroke="#6b7079" stroke-width="4.4"/><path d="M80 -99c22 0 34 -8 44 -24" fill="none" stroke="#202226" stroke-width="3.2"/><rect x="118" y="-170" width="58" height="58" rx="4" fill="#2a2c31" stroke="#000"/>`
   +`<rect x="124" y="-164" width="46" height="46" rx="2" fill="#d8d0b8" stroke="#a99f84"/><rect x="132" y="-156" width="30" height="30" rx="1" fill="#c4c7cc" stroke="#8c9097"/><circle cx="150" cy="-138" r="2.6" fill="#8c9097"/>`
   +(run&&M&&on?upright(p,40,-138,pill(40,-138,st.fixed?'3D fix · '+Math.round(sv(p,'sats',8))+' satellites':'no fix yet')):'')},
 box:[-28,-172,206,180],pins:{VCC:[0,0],RX:[20,0],TX:[40,0],GND:[60,0]},cat:'NEO-M8N GPS module (u-blox, patch antenna)',wk:'wokwi-gps'});

// ---------- what the chip sends on a UART reaches the parts listening on its TX pin (a module's RX line): each part samples the line at its own baud rate
// and format, like a real receiver, so a wrong rate gives wrong characters. Parts declare serIn(p,st,byte,error), serBaud(p,st), serFmt(p,st), serOn(p,st), serPin.
function partUartTx(k,c,t,bit,fmt){const n=(UTX||[])[k];if(!n||!M)return;const f=netf(),r=f(BID+':'+n);
 for(const p of parts){const d=I2CD[p.type];if(!d||!d.serIn||!sigSame(f,r,f(p.id+':'+(d.serPin||'RXD'))))continue;const st=devOf(p);if(d.serOn&&!d.serOn(p,st))continue;
  const want=d.serBaud(p,st),wf=fmtOf(d.serFmt?d.serFmt(p,st):'8N1'),ff=fmtOf(fmt),len=fBits(ff)*bit,R=st.urx||(st.urx={fr:[],pos:0}),nm=p.id+' ('+d.name+')';
  if(!baudOk(1/bit,want))swarn(st,'ub'+want,nm+': '+uartName(k)+' sends at '+Math.round(1/bit)+' baud but the module listens at '+want+' baud, so it receives wrong characters. Set '+uartName(k)+' to '+want+' baud.');
  else if(!sameFmt(ff,wf))swarn(st,'uf',nm+': '+uartName(k)+' sends '+fmtName(ff)+' frames but the module expects '+fmtName(wf)+'.');
  R.fr.push({t,bit,c,n:ff.n,par:ff.par,sb:ff.sb,e:t+len});
  termRun(R,1/want,t+len,(v,fe,pe,pb,ts)=>(M.schedRT||M.schedExt||M.sched)(M.cy+Math.max(1,Math.round((ts-simNow())*M.sysclk())),()=>{if(M)d.serIn(p,devOf(p),v,fe||pe)}),wf)}}

// ---------- HC-05 Bluetooth module (ZS-040 style board: EN, VCC, GND, TXD, RXD, STATE; on-board regulator 3.6-6 V, 3.3 V logic; the button pulls EN / KEY high)
// Behaviour from the HC-05 data sheet (CSR BC417, firmware 2.0-20100601) and its AT command set:
//  - data mode (EN low at power-up): a phone pairs (PIN 1234) and connects; then whatever the board sends to RXD appears in the phone's terminal app and what the phone sends comes
//    out on TXD, at the module's data rate (9600 baud 8N1 from the factory). Not connected, what the board sends is dropped. STATE is high while connected.
//    LED: blinks fast (2 a second) while waiting for a connection, a double blink every second when connected.
//  - AT mode: EN high (or the button held) at power-up = full AT mode at 38400 baud whatever the data rate, LED slow blink (once a second), no connection possible;
//    EN high later (data mode, not connected) = AT commands at the data rate. Commands end with CR LF; answers "OK", "+NAME:...", "ERROR:(0)".
//    AT, AT+VERSION?, AT+NAME?/=, AT+PSWD?/= (also AT+PIN), AT+UART?/= (baud, stop bits 0/1, parity 0/1/2), AT+ROLE?/=, AT+ADDR?, AT+STATE?, AT+RESET, AT+ORGL (factory: 38400 baud and
//    the name H-C-2010-06-01, as on the module). Settings are kept by the module (between runs) until "Factory settings" in the inspector.
// Not modelled: master role (connecting to another module), inquiry / pairing commands (AT+INQ, AT+LINK, AT+BIND ...), sniff / power modes, the PIO pins.
// CHECKED 16 Dec 2026 against the maker's "HC Serial Bluetooth Products User Instructional Manual" (Guangzhou HC / wavesen, epfl.ch copy) and the
//   HC-03/05 AT command set (community.appinventor.mit.edu copy):
//   data rate 9600 from the factory; KEY (EN) high at power-up = AT mode at 38400, KEY raised later = AT mode at the data rate; LED slow 1 Hz in AT mode,
//     fast 2 Hz waiting, double flicker once a second when paired (the manual's table; its text says 2 Hz there: the two disagree); PIN32 (STATE) high
//     once paired; module 3.0-4.2 V (3.3 V logic), a base board 3.1-6.5 V; answers OK / +NAME:... / ERROR:(code); error codes 0 (command), 3 (name
//     over 32), 4 (no name), F (empty PIN), 10 (PIN over 16), 11 (role), 12 (baud), 13 (stop bit), 14 (parity); AT+UART default 9600,0,0; AT+ORGL:
//     slave, PIN 1234, H-C-2010-06-01, 38400 (the two documents disagree on the name: HC-05 / H-C-2010-06-01). The command set calls the commands case
//     sensitive but its own examples are in lower case ("at+name=Beijin" -> OK): both cases are taken, as real modules do. A trailing comma in
//     AT+UART (its example "AT+UART=115200,1,2,") is taken.
//   NOT in the documents (assumed): the board's input range 3.6-6 V and 7 V maximum (the ZS-040 board's print and its regulator); the Bluetooth address.
const HCMEM={},HC_DEF={name:'HC-05',pswd:'1234',baud:9600,stop:0,par:0,role:0},HC_ORGL={name:'H-C-2010-06-01',pswd:'1234',baud:38400,stop:0,par:0,role:0};
const HC_BAUDS=[4800,9600,19200,38400,57600,115200,230400,460800,921600,1382400];
const hcCfg=p=>HCMEM[p.id]||(HCMEM[p.id]={...HC_DEF});
const hcFmt=c=>'8'+(['N','O','E'][c.par]||'N')+(c.stop?2:1);
// a line of the phone's terminal broken at spaces into rows of at most 22 characters
const hcWrap=t=>{const r=[];let cur='';for(const w of t.split(' ')){if(!cur.length)cur=w;else if((cur+' '+w).length<=22)cur+=' '+w;else{r.push(cur);cur=w}while(cur.length>22){r.push(cur.slice(0,22));cur=cur.slice(22)}}r.push(cur);return r};
const hcOn=(p,st)=>devPower(p).on&&!st.burnt&&st.up;
function hcLog(st,s,who){const L=st.log||(st.log=[]);for(const ch of s){const last=L[L.length-1];if(!last||last.done||last.who!==who)L.push({who,t:'',done:false});const cur=L[L.length-1];
  if(ch==='\n'){cur.done=true;continue}if(ch==='\r')continue;cur.t+=ch;if(cur.t.length>40){cur.done=true}}if(L.length>40)L.splice(0,L.length-40);st.logv=(st.logv||0)+1}
function hcSend(p,st,txt){const c=hcCfg(p),b=st.at==='full'?38400:c.baud,f=st.at==='full'?'8N1':hcFmt(c);partSerial(p,st,'TXD',[...txt].map(ch=>ch.charCodeAt(0)&255),b,f)}
function hcAt(p,st,line){const c=hcCfg(p),ok=x=>hcSend(p,st,(x?x+'\r\n':'')+'OK\r\n'),err=n=>hcSend(p,st,'ERROR:('+n+')\r\n'),m=/^AT(\+([A-Z]+)(\?|=(.*))?)?$/i.exec(line.trim());
 if(!m)return err(0);if(!m[1])return ok('');const cmd=m[2].toUpperCase(),q=m[3]==='?',v=m[4]!=null?m[4].trim().replace(/^"|"$/g,''):null;
 switch(cmd){
  case 'VERSION':return q?ok('+VERSION:2.0-20100601'):err(0);
  // error codes from the AT command set: 3 name too long, 4 no name, F empty PIN, 10 PIN too long, 11 role, 12 baud rate, 13 stop bit, 14 parity
  case 'NAME':if(q)return ok('+NAME:'+c.name);if(v==null)return err(0);if(!v.length)return err(4);if(v.length>32)return err(3);c.name=v;return ok('');
  case 'PSWD':case 'PIN':if(q)return ok('+'+cmd+':'+c.pswd);if(v==null)return err(0);if(!v.length)return err('F');if(v.length>16)return err(10);c.pswd=v;return ok('');
  case 'UART':{if(q)return ok('+UART:'+c.baud+','+c.stop+','+c.par);const a=(v||'').replace(/,$/,'').split(',').map(x=>x.trim()===''?NaN:+x);
   if(a.length!==3)return err(0);if(!HC_BAUDS.includes(a[0]))return err(12);if(a[1]!==0&&a[1]!==1)return err(13);if(!(a[2]>=0&&a[2]<=2&&Number.isInteger(a[2])))return err(14);
   c.baud=a[0];c.stop=a[1];c.par=a[2];return ok('')}
  case 'ROLE':if(q)return ok('+ROLE:'+c.role);if(v==='0'||v==='1'||v==='2'){c.role=+v;return ok('')}return err(11);
  case 'ADDR':return q?ok('+ADDR:98d3:31:f5a2c1'):err(0);
  case 'STATE':return q?ok('+STATE:'+(st.at==='full'?'INITIALIZED':'READY')):err(0);
  case 'ORGL':Object.assign(c,HC_ORGL);return ok('');
  case 'RESET':ok('');st.conn=false;st.at='reset';sAt(600000,()=>{if(st.at==='reset'){st.at=lvl(p.id+':EN')===1||(p.attrs||{}).key==='held'?'full':null;st.urx={fr:[],pos:0};ver++}});return;
  default:return err(0)}}
regSensor('hc05',{name:'HC-05 Bluetooth',vmin:3.6,vmax:6,vabs:7,vhigh:3.3,evt:1,group:'Communication',pos:[460,220],rhigh:100,serPin:'RXD',
 attrs:{key:'released',eol:'crlf'},
 state:()=>({up:false,at:null,conn:false,log:[],atbuf:'',t0:0}),
 tick(p,st,t){if(!M)return;const on=devPower(p).on&&!st.burnt;
  if(!on){if(st.up){st.up=false;st.conn=false;st.at=null}return}
  if(!st.up){st.up=true;st.t0=t;st.at=lvl(p.id+':EN')===1||(p.attrs||{}).key==='held'?'full':null;st.urx={fr:[],pos:0}}},
 serOn:(p,st)=>hcOn(p,st)&&st.at!=='reset',
 serBaud:(p,st)=>st.at==='full'?38400:hcCfg(p).baud,serFmt:(p,st)=>st.at==='full'?'8N1':hcFmt(hcCfg(p)),
 serIn(p,st,v,bad){if(!hcOn(p,st))return;const ch=String.fromCharCode(v);
  const atNow=st.at==='full'||(!st.conn&&(lvl(p.id+':EN')===1||st.btn));
  if(atNow){if(bad)return;st.atbuf+=ch;if(ch==='\n'){const L=st.atbuf;st.atbuf='';if(!L.endsWith('\r\n')){mwarn(p,st,'crlf','an AT command must end with CR LF ("\\r\\n"); "'+L.replace(/[\r\n]/g,'')+'" ended with a plain LF and is ignored.');return}hcAt(p,st,L.slice(0,-2))}
   if(st.atbuf.length>200)st.atbuf='';return}
  if(!st.conn){mwarn(p,st,'nc','no phone is connected, so what the program sends to the module is dropped (connect in the phone panel next to the module).');return}
  hcLog(st,bad?'�':ch,'in');ver++},
 drive:(p,st,pin)=>{if(!devPower(p).on||st.burnt)return null;if(pin==='TXD')return 1;if(pin==='STATE')return st.conn?1:0;return null},
 act(p,st,a){if(a==='btnkey'||a==='up:btnkey'){st.btn=a==='btnkey';return}if(a.startsWith('up:'))return;const nm=p.id+' (HC-05 Bluetooth)';
  if(a==='factory'){delete HCMEM[p.id];log('✓ '+nm+': factory settings again (name HC-05, PIN 1234, 9600 baud 8N1)');ver++;rdraw();return}
  if(a==='conn'){if(!M||!hcOn(p,st)){log('⚠ '+nm+': the module is not powered (VCC 3.6-6 V), so the phone finds nothing to connect to');return}
   if(st.at==='full'){log('⚠ '+nm+': the module is in AT mode (EN or the button high at power-up), where it cannot be connected. Power it up with EN low for data mode.');return}
   st.conn=!st.conn;hcLog(st,(st.conn?'connected to '+hcCfg(p).name:'disconnected')+'\n','sys');ver++;if(M&&M.setPin)M.setPin();rdraw();return}
  if(a.startsWith('send')){let txt=a.startsWith('send:')?a.slice(5):(typeof document!='undefined'&&document.getElementById('hc-in-'+p.id)||{}).value||'';
   const eol={crlf:'\r\n',lf:'\n',none:''}[(p.attrs||{}).eol||'crlf'];if(a==='send')txt+=eol;
   if(!st.conn){log('⚠ '+nm+': connect the phone first');return}hcLog(st,txt.replace(/\r?\n$/,'')+'\n','out');hcSend(p,st,txt);ver++;rdraw();return}},
 ins:p=>{const c=hcCfg(p);return`<span>phone: connect, then type and send</span><input type="text" id="hc-in-${p.id}" placeholder="text for the module" style="width:140px"><button data-sact="send" class="tb" style="padding:4px 10px">Send</button>`
  +`<span>line ending</span>${svSel(p,'eol',[['crlf','CR LF (\\r\\n)'],['lf','LF (\\n)'],['none','none']],'crlf')}<button data-sact="conn" class="tb" style="padding:4px 10px">Connect / disconnect</button>`
  +`<span>button (EN / KEY) at power-up</span>${svSel(p,'key',[['released','released (data mode)'],['held','held (AT mode, 38400 baud)']],'released')}`
  +`<span>Module settings: name ${c.name}, PIN ${c.pswd}, ${c.baud} baud ${hcFmt(c)}.</span><button data-sact="factory" class="tb" style="padding:4px 10px">Factory settings</button>`
  +`<span>Supply 3.6-6 V (5 V); RXD / TXD / STATE are 3.3 V signals. Wire the module's TXD to the board's RX pin and RXD to its TX pin. The phone panel next to the module is a Bluetooth terminal app: the "1" and "0" keys send those characters.</span>`},
 // drawn lying down: the 6-pin header on the left (EN at the top), the core module with its printed antenna at the right end, the phone next to it
 svg:(p,pw)=>{const st=devOf(p),on=pw&&pw.on&&!st.burnt&&run&&M,c=hcCfg(p),tt=on?(simNow()-(st.t0||0)):0,id=p.id;
  // the maker's manual: AT mode slow 1 Hz; waiting fast 2 Hz; paired a double flicker once a second
  const led=!on?0:st.conn?((tt%1)<0.1||((tt%1)>0.2&&(tt%1)<0.3)):st.at==='full'?((tt%1)<0.5):((tt%0.5)<0.25);
  let h=`<rect x="-6" y="-14" width="196" height="128" rx="5" fill="#1d4fa8" stroke="#0d2c63" stroke-width="1.2"/>`
   +`<rect x="-6" y="-8" width="12" height="116" rx="1" fill="#141518"/>`+['EN','VCC','GND','TXD','RXD','STATE'].map((n,i)=>`<rect x="-3" y="${i*20-1.2}" width="9" height="2.4" fill="#c9cdd2"/>`+svTxt(10,i*20+2,n,'#e6efff',5,'start',1)).join('')
   +svTxt(10,-5,'3.6-6V','#cfe0ff',3.8,'start')
   +`<rect x="64" y="-8" width="122" height="116" rx="3" fill="#2a7f4a" stroke="#14532a"/>`
   +`<path d="M156 0h22v10h-18v10h18v10h-18v10h18v10h-18v10h18v10h-18v10h18v10h-22" fill="none" stroke="#d9b45a" stroke-width="2.2"/>`
   +`<rect x="88" y="20" width="36" height="36" rx="1" fill="#1b1d22"/><rect x="92" y="66" width="30" height="20" rx="1" fill="#1b1d22"/><rect x="130" y="70" width="10" height="20" rx="3" fill="#c8ccd2" stroke="#8a9099"/>`
   +Array.from({length:10},(_,i)=>`<rect x="${70+i*8.4}" y="-6" width="4.6" height="4.6" fill="#d9b45a"/><rect x="${70+i*8.4}" y="101.4" width="4.6" height="4.6" fill="#d9b45a"/>`).join('')+svTxt(106,41,'BT 2.0','#8b929c',5,'middle',1)
   +`<rect x="38" y="6" width="18" height="22" rx="2" fill="#1b1d22"/><circle cx="47" cy="17" r="5" fill="#d0d4d9" data-pact="${id}|btnkey" style="cursor:pointer"/>`
   +`<circle cx="47" cy="86" r="4" fill="${led?'#ff4d4d':'#5a1a1a'}" stroke="#2a0a0a"/>`+svTxt(47,97,'LED','#cfe0ff',4.2);
  // the phone with a terminal app
  const X=200,Y=-60,W=120,H=216,L=(st.log||[]).flatMap(l=>hcWrap(l.t).map(t=>({who:l.who,t}))).slice(-9),bt=(x,y,w,lab,a)=>`<g data-pact="${id}|${a}" style="cursor:pointer"><rect x="${x}" y="${y}" width="${w}" height="20" rx="5" fill="#2f6fd6"/>`+svTxt(x+w/2,y+13,lab,'#ffffff',6.5,'middle',1)+`</g>`;
  h+=`<rect x="${X}" y="${Y}" width="${W}" height="${H}" rx="14" fill="#1a1c20" stroke="#000"/><rect x="${X+6}" y="${Y+14}" width="${W-12}" height="${H-28}" rx="4" fill="#0f141b"/><rect x="${X+45}" y="${Y+5}" width="30" height="4" rx="2" fill="#2c3038"/>`
   +svTxt(X+12,Y+26,'BT terminal','#9fb4cc',5.8,'start',1)+svTxt(X+12,Y+36,st.conn?'● '+c.name:'○ not connected',st.conn?'#58d68d':'#8a96a6',5,'start')
   +L.map((l,i)=>svTxt(l.who==='out'?X+W-12:X+12,Y+50+i*12,l.t.replace(/&/g,'&amp;').replace(/</g,'&lt;'),l.who==='out'?'#7fb7ff':l.who==='sys'?'#8a96a6':'#e8eef6',5.4,l.who==='out'?'end':'start')).join('')
   +bt(X+10,Y+H-42,48,st.conn?'Disconnect':'Connect','conn')+bt(X+62,Y+H-42,22,'1','send:1')+bt(X+88,Y+H-42,22,'0','send:0');
  return h},
 box:[-8,-62,330,220],pins:{EN:[0,0],VCC:[0,20],GND:[0,40],TXD:[0,60],RXD:[0,80],STATE:[0,100]},cat:'HC-05 Bluetooth module (with a phone app)',wk:'wokwi-hc05'});
