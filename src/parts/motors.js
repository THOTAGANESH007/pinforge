// ===== Motors and power (13 Dec 2026): DC supply, relay module, L298N driver, DC motor, 28BYJ-48 stepper on a ULN2003 board, vibration motor module =====
// Values from the data sheets: Songle SRD-05VDC-SL-C relay, ST L298 dual full bridge, 28BYJ-48 5 V unipolar stepper with ST ULN2003A, and the usual
// 1-channel relay / L298N / ULN2003 / vibration modules built around them. Each part also says what goes wrong when it is used wrongly.

// ---- voltage sources for power pins. A source counts for a part only if its negative is on the part's GND net (a current path back).
// Sources: the board's 5V / 3V3 pins (negative: board GND), and parts with rail(p, pin) / railNeg(p) (5 V supply, DC supply, the L298N 5 V regulator).
// Two passes: first the board and plain sources, then sources made from another supply (derived: the L298N's regulator), worked out from the first list.
let SUPC=null,SUPC0=null,SUPV=-1,supBusy=false;
// the parts that can be a supply (made once per run: the circuit does not change while running)
let RAILP=null;
function railParts(){if(run&&M&&circOk(RAILP))return RAILP.a;const a=parts.filter(t=>I2CD[t.type]&&I2CD[t.type].rail);if(run&&M)RAILP=circMark({a});return a}
function supplies(base){if(SUPV!==ver){SUPV=ver;SUPC=SUPC0=null}if(base?SUPC0:SUPC)return base?SUPC0:SUPC;const f=netf(),g=f(BID+':GND');
 const add=(L,derived)=>{for(const t of railParts()){const d=I2CD[t.type];if(!!d.derived!==derived)continue;
  for(const pin of Object.keys(D[t.type].pins)){const v=d.rail(t,pin);if(v>0)L.push({pos:f(t.id+':'+pin),neg:f(t.id+':'+d.railNeg(t,pin)),v,src:t.id})}}};
 if(!SUPC0){const L=[];if(BN.some(b=>b.l=='5V'))L.push({pos:f(BID+':5V'),neg:g,v:5,brd:1});if(BN.some(b=>b.l=='3V3'))L.push({pos:f(BID+':3V3'),neg:g,v:3.3,brd:1});add(L,false);SUPC0=L}
 if(base)return SUPC0;if(supBusy)return SUPC0;supBusy=true;try{const L=SUPC0.slice();add(L,true);SUPC=L}finally{supBusy=false}return SUPC}
// highest supply voltage between two pins of a part (0 if none); base: plain sources only
function supV(p,vcc,gnd,base){const f=netf(),a=f(p.id+':'+vcc),b=f(p.id+':'+gnd);let v=0;for(const s of supplies(base))if(s.pos===a&&s.neg===b)v=Math.max(v,s.v);return v}
// voltage on a net as seen by a load: a supply or ground, a driver output (vout), or a GPIO output (gpio: it cannot deliver motor current). null = nothing drives it.
function netVolt(node){const f=netf(),r=f(node);   // netf: the same nets as netCache().f, without re-making every level
let best=null;
 for(const m of netMembers(f).get(r)||[]){let o=null;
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

// ---- artwork (13 Dec 2026), drawn after photos of the real modules (no maker logos). Shared pieces:
const A={
 grad:(id,c1,c2,dir)=>`<linearGradient id="${id}" x1="0" y1="0" x2="${dir=='h'?1:0}" y2="${dir=='h'?0:1}"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient>`,
 pcb:(id,x,y,w,h,c1,c2,r)=>`<defs>${A.grad('pcb'+id,c1,c2)}</defs><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r||4}" fill="url(#pcb${id})" stroke="#0007" stroke-width="1.2"/>`,
 hole:(x,y,r,ring)=>`<circle cx="${x}" cy="${y}" r="${r+2.2}" fill="${ring||'#e9e6dc'}"/><circle cx="${x}" cy="${y}" r="${r}" fill="#1a1d21"/>`,
 screw:(x,y,r)=>`<circle cx="${x}" cy="${y}" r="${r}" fill="#b9c0c7" stroke="#6d757d" stroke-width=".8"/><circle cx="${x}" cy="${y}" r="${r*0.72}" fill="#dfe3e7"/><path d="M${x-r*0.55} ${y+r*0.2}l${r*1.1} ${-r*0.4}" stroke="#7d858d" stroke-width="${(r*0.28).toFixed(1)}" stroke-linecap="round"/>`,
 // screw terminal block: n poles along the axis ('v' or 'h') starting at (x, y), pitch 20
 term:(x,y,n,dir,col)=>{const c=col||'#2b8fd8',v=dir=='v',w=v?26:20*n+6,h=v?20*n+6:26,bx=v?x-13:x-13,by=v?y-13:y-13;let s=`<rect x="${bx}" y="${by}" width="${w}" height="${h}" rx="2.5" fill="${c}" stroke="#145a8f" stroke-width="1"/>`;
  for(let i=0;i<n;i++){const cx=v?x:x+i*20,cy=v?y+i*20:y;s+=`<rect x="${cx-9}" y="${cy-9}" width="18" height="18" rx="2" fill="#1f75b6" opacity=".55"/>`+A.screw(cx,cy,6.5);if(i)s+=v?`<path d="M${bx+2} ${cy-10}h${w-4}" stroke="#145a8f" stroke-width="1"/>`:`<path d="M${cx-10} ${by+2}v${h-4}" stroke="#145a8f" stroke-width="1"/>`}return s},
 pin:(x,y)=>`<rect x="${x-4.5}" y="${y-4.5}" width="9" height="9" rx="1" fill="#141414"/><rect x="${x-1.8}" y="${y-1.8}" width="3.6" height="3.6" fill="#d8c27a"/>`,
 jumper:(x,y,dir,col)=>dir=='v'?`<rect x="${x-5.5}" y="${y-5}" width="11" height="30" rx="2" fill="${col||'#1b1b1b'}" stroke="#000" stroke-width=".6"/><rect x="${x-3}" y="${y-2}" width="6" height="4" fill="#555"/>`
  :`<rect x="${x-5}" y="${y-5.5}" width="30" height="11" rx="2" fill="${col||'#1b1b1b'}" stroke="#000" stroke-width=".6"/><rect x="${x-2}" y="${y-3}" width="4" height="6" fill="#555"/>`,
 smd:(x,y,w,h,body,end,lbl,rot)=>`<g transform="translate(${x} ${y})${rot?' rotate('+rot+')':''}"><rect x="${-w/2}" y="${-h/2}" width="${w}" height="${h}" fill="${end||'#c9ced4'}"/><rect x="${-w/2+w*0.22}" y="${-h/2}" width="${w*0.56}" height="${h}" fill="${body||'#151515'}"/>${lbl?`<text x="0" y="${h*0.18}" fill="#ddd" font-size="${(h*0.55).toFixed(1)}" text-anchor="middle" font-family="monospace">${lbl}</text>`:''}</g>`,
 sot:(x,y)=>`<rect x="${x-5}" y="${y-3.5}" width="10" height="7" fill="#1a1a1a"/><path d="M${x-3} ${y-3.5}v-2.5M${x+3} ${y-3.5}v-2.5M${x} ${y+3.5}v2.5" stroke="#c9ced4" stroke-width="1.6"/>`,
 led5:(x,y,col,on)=>`<circle cx="${x}" cy="${y}" r="6.2" fill="${on?col:'#d9dde2'}" opacity="${on?1:.55}" stroke="${on?col:'#aab1b8'}" stroke-width="1"${on?` style="filter:drop-shadow(0 0 5px ${col})"`:''}/><circle cx="${x-1.8}" cy="${y-1.8}" r="1.8" fill="#fff" opacity=".7"/>`,
 ledSmd:(x,y,col,on)=>`<rect x="${x-4}" y="${y-2.5}" width="8" height="5" rx="1" fill="${on?col:'#e8e8e8'}" stroke="#999" stroke-width=".5"${on?` style="filter:drop-shadow(0 0 4px ${col})"`:''}/>`,
 silk:(x,y,s,sz,anc,c)=>`<text x="${x}" y="${y}" fill="${c||'#f4f4f0'}" font-size="${sz||6}" text-anchor="${anc||'middle'}" font-family="Arial,Helvetica,sans-serif" font-weight="700">${s}</text>`};

// DC power supply: a bench supply front panel (light case, grey corner bumpers, red / black / green binding posts)
function artSupply(p){const v=clamp(sv(p,'volts',9),0,30),on=!!M;
 return `<defs>${A.grad('psc'+p.id,'#f4f5f6','#d9dde1')}</defs><rect x="-74" y="-128" width="188" height="146" rx="6" fill="url(#psc${p.id})" stroke="#9aa1a8"/>`
  +[[-74,-128],[100,-128],[-74,4],[100,4]].map(([x,y])=>`<rect x="${x}" y="${y}" width="14" height="14" rx="3" fill="#4a5058"/>`).join('')
  +A.silk(-60,-112,'DC POWER SUPPLY','5.5','start','#3c4148')+A.silk(100,-112,'0-30V','5.5','end','#3c4148')
  +`<rect x="-62" y="-104" width="98" height="52" rx="3" fill="#16181b" stroke="#555"/>`
  +`<text x="20" y="-80" fill="${on?'#ff3b30':'#5a1c1c'}" font-size="17" text-anchor="end" font-family="monospace" font-weight="700">${v.toFixed(2).padStart(5,' ')}</text><text x="28" y="-80" fill="#ff6b60" font-size="7" font-family="monospace">V</text>`
  +`<text x="20" y="-58" fill="${on?'#3aa7ff':'#173350'}" font-size="11" text-anchor="end" font-family="monospace" font-weight="700">CV</text><text x="28" y="-58" fill="#7fc0ff" font-size="6" font-family="monospace">mode</text>`
  +`<circle cx="74" cy="-78" r="17" fill="#f3f3f3" stroke="#b5bbc1" stroke-width="1.5"/><circle cx="74" cy="-78" r="12" fill="#e6e8ea"/><path d="M74 -92v6" stroke="#555" stroke-width="1.6"/>`+A.silk(74,-54,'V ADJ','5','middle','#3c4148')
  +`<rect x="-62" y="-30" width="18" height="22" rx="2" fill="#222"/><rect x="-58" y="-26" width="10" height="14" rx="1" fill="${on?'#d33':'#444'}"/>`+A.silk(-53,-34,'POWER','4.5','middle','#3c4148')
  +[[0,'#d62b2b','+'],[40,'#1d1d1d','−'],[80,'#1f8a4c','⏚']].map(([x,c,l])=>`<circle cx="${x}" cy="0" r="9.5" fill="${c}" stroke="#0006"/><circle cx="${x}" cy="0" r="4" fill="#cfd3d8" stroke="#666"/>`+A.silk(x,-14,l,'8','middle','#3c4148')).join('')}

// 1-channel relay module: blue board, screw terminal (NO / COM / NC) on the left, relay cube, LEDs and the IN / GND / VCC header on the right
function artRelay(p){const st=devOf(p),pwr=st.v>0;
 return A.pcb(p.id,-14,-32,212,104,'#2a66c4','#1b4c99',5)+A.hole(186,-20,4,'#d8dde3')+A.hole(186,60,4,'#d8dde3')
  +A.term(0,0,3,'v')
  +`<rect x="28" y="-28" width="106" height="96" rx="3" fill="#1d55d6" stroke="#0f2f8a" stroke-width="1.2"/><rect x="31" y="-25" width="100" height="90" rx="2" fill="#2563e8"/>`
  +`<g fill="#eef3ff" font-family="Arial,Helvetica,sans-serif" font-weight="700" text-anchor="middle"><text x="81" y="-4" font-size="5.4">10A 250VAC  10A 125VAC</text><text x="81" y="5" font-size="5.4">10A 30VDC  10A 28VDC</text><text x="81" y="24" font-size="10">SRD-05VDC-SL-C</text></g>`
  +`<path d="M42 44h40" stroke="#9fb8f0" stroke-width="1"/>`
  +A.smd(146,-19,11,5.5,'#181818','#c9ced4','',90)+A.smd(156,-19,11,5.5,'#181818','#c9ced4','',90)+A.smd(166,-19,11,5.5,'#181818','#c9ced4','',90)
  +A.led5(144,4,'#ff3030',pwr)+A.led5(144,36,'#2fe060',st.coil)+A.sot(150,58)+A.smd(166,58,9,4.5,'#b03030','#c9ced4','')
  +`<rect x="173" y="-6" width="12" height="52" rx="1.5" fill="#151515"/>`+['IN','GND','VCC'].map((n,i)=>A.silk(170,i*20+2.5,n,'5.5','end')).join('')
  +['NO','COM','NC'].map((n,i)=>A.silk(19,i*20+2.5,n,'5','start','#e8f0ff')).join('')
  +pill(92,88,st.on?'COM–NO closed':'COM–NC closed',st.on?'#7dffb0':'#bfe3ff')}

// L298N module: red board, black finned heat sink with the L298N, two 220 uF capacitors and the 78M05, side terminals for the motors,
// power terminal (12V / GND / 5V) and the ENA IN1 IN2 IN3 IN4 ENB header with its jumpers
function artL298(p,o){const a=p.attrs||{},enA=(a.enA||'jumper')=='jumper',enB=(a.enB||'jumper')=='jumper',reg=a.reg!='off';
 const cap=(x,y)=>`<circle cx="${x}" cy="${y}" r="15" fill="#c4c9cf" stroke="#7e868e"/><path d="M${x+5} ${y-14}a15 15 0 0 1 0 28z" fill="#1d1d1d"/><text x="${x-3}" y="${y-1}" fill="#222" font-size="6.5" font-weight="700" text-anchor="middle" font-family="Arial">220</text><text x="${x-3}" y="${y+6}" fill="#222" font-size="5" text-anchor="middle" font-family="Arial">35V</text>`;
 const st=x=>x[0]&&x[1]&&x[0]!=x[1]?(x[0]=='H'?'fwd':'rev'):x[0]&&x[0]==x[1]?'brake':'off';
 return A.pcb(p.id,-14,-52,208,222,'#e3262d','#c01d23',5)+[[-1,-39],[181,-39],[-1,112]].map(([x,y])=>A.hole(x,y,4.5,'#f3f0ea')).join('')
  +[-24,-6,12].map(y=>A.smd(22,y,18,9,'#151515','#c9ced4','M7')+A.smd(158,y,18,9,'#151515','#c9ced4','M7')).join('')
  +`<rect x="48" y="-72" width="84" height="58" rx="2" fill="#111"/>`+[...Array(6)].map((_,i)=>`<rect x="${50+i*15.6}" y="-80" width="5" height="22" rx="1.5" fill="#0d0d0d"/>`).join('')
  +`<rect x="52" y="-30" width="76" height="40" rx="2" fill="#1c1c1c" stroke="#333"/><rect x="60" y="-30" width="60" height="14" fill="#c9ccd0"/><circle cx="90" cy="-23" r="5" fill="#aeb3b9" stroke="#777"/>`
  +A.silk(90,-1,'L298N','8','middle','#d6d6d6')+[...Array(15)].map((_,i)=>`<path d="M${56+i*4.9} 10v${i%2?10:18}" stroke="#d0d4d8" stroke-width="1.8"/>`).join('')
  +cap(66,62)+cap(118,82)+`<rect x="84" y="42" width="22" height="18" rx="1" fill="#1b1b1b"/><rect x="88" y="38" width="14" height="5" fill="#c9ced4"/>`
  +A.term(0,60,2,'v')+A.term(180,60,2,'v')+A.term(0,140,3,'h')
  +A.silk(17,52,'OUT1','5.5','start')+A.silk(17,90,'OUT2','5.5','start')+A.silk(163,52,'OUT3','5.5','end')+A.silk(163,90,'OUT4','5.5','end')
  +A.silk(0,164,'12V','6')+A.silk(20,164,'GND','6')+A.silk(40,164,'5V','6')
  +A.pin(30,100)+A.pin(30,110)+(reg?A.jumper(30,100,'v'):'')+A.silk(40,104,'5V-EN','4.5','start')
  +`<rect x="72" y="132" width="116" height="16" rx="1" fill="#141414"/>`+[80,100,120,140,160,180].map(x=>A.pin(x,126)).join('')
  +(enA?A.jumper(80,124,'v'):'')+(enB?A.jumper(180,124,'v'):'')
  +['ENA','IN1','IN2','IN3','IN4','ENB'].map((n,i)=>A.silk(80+i*20,164,n,'5.5')).join('')
  +A.ledSmd(150,104,'#ff3030',o.on)+A.silk(150,116,'PWR','4.5')
  +pill(90,186,'A: '+st(o.A)+' · B: '+st(o.B),'#ffd7d7')}

// TT gear motor: silver motor can with a clear end cap (solder tabs M1 / M2), yellow gearbox, white output shaft seen end-on (it turns)
function artTT(p,st){const a=st.ang,c=170,cy=8;
 return `<defs>${A.grad('ttc'+p.id,'#e3e6ea','#8d949c')}${A.grad('tty'+p.id,'#ffe04a','#e8bd10')}</defs>`
  +`<rect x="-8" y="-24" width="24" height="64" rx="6" fill="#dfe8f0" opacity=".75" stroke="#9fb0bf"/><rect x="-2" y="-6" width="12" height="28" rx="2" fill="#222"/><path d="M0 0h-4M0 20h-4" stroke="#c48a3a" stroke-width="4"/>`
  +`<rect x="14" y="-26" width="70" height="68" rx="4" fill="url(#ttc${p.id})" stroke="#6e757c"/><path d="M14 -18h70M14 34h70" stroke="#a3a9b0" stroke-width="1"/><rect x="36" y="-8" width="26" height="32" rx="2" fill="#2a2d31" opacity=".25"/>`
  +`<rect x="82" y="-30" width="148" height="76" rx="5" fill="url(#tty${p.id})" stroke="#b8920a"/><rect x="88" y="-24" width="136" height="64" rx="3" fill="none" stroke="#d9ae0d" stroke-width="1.2"/>`
  +[[98,-14],[98,30],[214,-14],[214,30]].map(([x,y])=>`<circle cx="${x}" cy="${y}" r="3.2" fill="#c99d0b"/>`).join('')+`<circle cx="128" cy="8" r="6" fill="#d9ad0e" stroke="#b8920a"/><circle cx="128" cy="8" r="2.6" fill="#8a6c05"/>`
  +`<circle cx="${c}" cy="${cy}" r="17" fill="#f1ede4" stroke="#bdb6a6" stroke-width="1.4"/><g transform="rotate(${a.toFixed(1)} ${c} ${cy})"><rect x="${c-9}" y="${cy-5.5}" width="18" height="11" rx="1.5" fill="#fbfaf6" stroke="#b7b0a0"/><path d="M${c} ${cy-15}v5" stroke="#d64c3a" stroke-width="2.2" stroke-linecap="round"/></g>`
  +pill(120,62,Math.abs(st.rpm)<0.5?'stopped':Math.abs(st.rpm).toFixed(0)+' rpm '+(st.rpm>0?'↻':'↺'),'#bfe3ff')}

// 28BYJ-48 + ULN2003 board: green board (IN1-IN4 header on the left, ULN2003 in its socket, white motor connector, LEDs A-D, "- +" 5-12 V header),
// cable to the silver motor (mounting ears, blue cap, offset shaft that turns)
function artStepper(p){const st=devOf(p),deg=st.pos*360/STEP.rev,on=st.v>=4,mx=250,my=36,sx=mx+18,sy=my;
 const wires=['#3a6fe0','#f08fb5','#f5d33a','#f39a2b','#e03a3a'].map((c,i)=>`<path d="M${96+i*8} -6C${96+i*8} -40 ${170} ${my-14+i*7} ${mx-48} ${my-14+i*7}" fill="none" stroke="${c}" stroke-width="2.6"/>`).join('');
 return A.pcb(p.id,-14,-14,152,150,'#26a043','#1a7f33',4)+[[-1,-1],[125,-1],[-1,121],[125,121]].map(([x,y])=>A.hole(x,y,3.6,'#e8e2c8')).join('')
  +[20,40,60,80].map(y=>A.pin(0,y)).join('')+['IN1','IN2','IN3','IN4'].map((n,i)=>A.silk(10,22.5+i*20,n,'6','start')).join('')
  +`<rect x="40" y="10" width="40" height="92" rx="2" fill="#141414"/>`+[...Array(8)].map((_,i)=>`<rect x="36" y="${16+i*10.5}" width="5" height="4" fill="#d6dade"/><rect x="79" y="${16+i*10.5}" width="5" height="4" fill="#d6dade"/>`).join('')
  +`<rect x="44" y="14" width="32" height="84" rx="1.5" fill="#1f1f1f"/><circle cx="60" cy="19" r="2.2" fill="#333"/><text x="60" y="58" fill="#9a9a9a" font-size="6" text-anchor="middle" font-family="monospace" transform="rotate(-90 60 58)">ULN2003APG</text>`
  +`<rect x="88" y="-10" width="44" height="16" rx="2" fill="#f7f7f2" stroke="#c9c9bf"/>`+[0,1,2,3,4].map(i=>`<rect x="${92+i*8}" y="-5" width="3" height="6" fill="#bfbfb5"/>`).join('')
  +['A','B','C','D'].map((n,i)=>A.led5(116,24+i*18,'#ff3b30',on&&(st.bits>>i)&1)+A.silk(104,27+i*18,n,'6','middle')).join('')
  +[90,100,110].map((x,i)=>`<rect x="${x}" y="98" width="4" height="12" rx="1.5" fill="#d9b48a" stroke="#8a6a44" stroke-width=".6"/>`).join('')
  +A.pin(60,120)+A.pin(80,120)+A.pin(100,112)+A.pin(110,112)+A.jumper(100,112,'h')+A.silk(60,108,'−','8')+A.silk(80,108,'+','8')+A.silk(70,133,'5-12V','5.5')
  +wires+`<defs>${A.grad('stc'+p.id,'#e4e7eb','#9aa1a9')}</defs>`
  +`<circle cx="${mx}" cy="${my-70}" r="13" fill="#c3c8ce" stroke="#7d848c"/><circle cx="${mx}" cy="${my-70}" r="5" fill="#2a2d31"/><circle cx="${mx}" cy="${my+70}" r="13" fill="#c3c8ce" stroke="#7d848c"/><circle cx="${mx}" cy="${my+70}" r="5" fill="#2a2d31"/>`
  +`<rect x="${mx-12}" y="${my-74}" width="24" height="148" fill="#c3c8ce"/><circle cx="${mx}" cy="${my}" r="54" fill="url(#stc${p.id})" stroke="#7d848c" stroke-width="1.5"/><circle cx="${mx}" cy="${my}" r="44" fill="none" stroke="#b1b7be"/>`
  +`<rect x="${mx-60}" y="${my-22}" width="16" height="44" rx="3" fill="#2f6fd6" stroke="#1d4ea6"/>`
  +[[-18,-22],[-18,22],[24,-30],[24,30]].map(([dx,dy])=>`<circle cx="${mx+dx}" cy="${my+dy}" r="2" fill="#8a9199"/>`).join('')
  +`<circle cx="${sx}" cy="${sy}" r="14" fill="#d9dde1" stroke="#9aa1a8"/><g transform="rotate(${deg.toFixed(1)} ${sx} ${sy})"><circle cx="${sx}" cy="${sy}" r="7.5" fill="#cfa64e" stroke="#8a6a24"/><rect x="${sx-7.5}" y="${sy-3}" width="15" height="6" fill="#e6c46e"/><path d="M${sx} ${sy-7}v-11" stroke="#d63a2a" stroke-width="2.4" stroke-linecap="round"/></g>`
  +pill(mx,my+100,(((deg%360)+360)%360).toFixed(1)+'° · '+st.pos+' steps','#bfe3ff')}

// vibration motor module: black board, coin motor with red / blue leads, the IN / VCC / GND header on the right
function artVib(p,m){const j=m>0.05?(Math.sin(devNow()*400)*2.2*m).toFixed(1):0;
 return A.pcb(p.id,-24,-40,110,108,'#202326','#141618',7)+A.hole(68,-24,5,'#e6e6e6')+A.hole(68,52,5,'#e6e6e6')
  +`<g fill="none" stroke="#f2f2f2" stroke-width="1.6"><path d="M-14 -28a10 10 0 0 0 0 14M-18 -31a15 15 0 0 0 0 20M2 -28a10 10 0 0 1 0 14M6 -31a15 15 0 0 1 0 20"/><path d="M-8 -14v-14h8v14"/></g>`+A.silk(34,-28,'Vibration','7.5')+A.silk(30,-18,'Motor','7.5')
  +`<g transform="translate(${j} 0)"><circle cx="2" cy="16" r="20" fill="#c3c8ce" stroke="#888"/><circle cx="2" cy="16" r="17.5" fill="#1e1e1e"/><circle cx="-4" cy="10" r="5" fill="#2c2c2c"/></g>`
  +`<path d="M-12 32C-10 46 6 40 16 44" stroke="#3a6fe0" stroke-width="2" fill="none"/><path d="M-9 33C-4 50 10 34 16 38" stroke="#e03a3a" stroke-width="2" fill="none"/>`
  +A.smd(42,-8,12,6,'#161616','#c9ced4','512')+A.sot(42,4)+A.smd(42,20,12,6,'#161616','#c9ced4','1000')+A.smd(42,40,12,6,'#7a5230','#c9ced4','')
  +`<rect x="78" y="-7" width="12" height="54" rx="1.5" fill="#141414"/>`+[0,20,40].map(y=>`<path d="M90 ${y}h10" stroke="#cfd3d8" stroke-width="3"/>`).join('')
  +['IN','VCC','GND'].map((n,i)=>A.silk(75,i*20+3,n,'7.5','end')).join('')
  +pill(30,84,Math.round(m*100)+'%','#bfe3ff')}

// ---------- DC power supply / battery (1-30 V), for motors and other loads that need more than the board gives
regSensor('dcsup',{name:'DC power supply',vmin:0,vmax:99,evt:1,group:'Power',attrs:{volts:'9'},pos:[460,420],   // evt: its output only changes when its voltage is edited (no re-sampling of the pins while a program polls them)
 rail:(p,pin)=>pin=='+'?clamp(sv(p,'volts',9),0,30):0,railNeg:()=>'-',
 drive:(p,st,pin)=>pin=='+'?1:pin=='-'?0:null,
 ins:p=>numIn(p,'volts','voltage',1,30,0.1,9,'V')+`<span>A battery or bench supply for motors and other loads. Join its − to the board's GND when the board controls what it powers (a common ground).</span>`,
 svg:artSupply,
 box:[-74,-128,188,146],pins:{'+':[0,0],'-':[40,0]},cat:'DC power supply / battery (1-30 V)',wk:'board-dc-supply'});

// ---------- 1-channel relay module (Songle SRD-05VDC-SL-C, optocoupler input, trigger jumper). Data sheet: must-operate voltage 75 % of the coil
// voltage (3.75 V for the 5 V coil), operate time at most 10 ms, release time at most 5 ms, maximum allowed voltage 130 %. Contacts: COM-NC at rest, COM-NO when on.
const RLY={'5V':{op:3.75,max:6.5,part:'SRD-05VDC-SL-C'},'3V':{op:2.25,max:3.9,part:'SRD-03VDC-SL-C'}};
regSensor('relay',{name:'Relay module',vmin:0,vmax:99,group:'Motors and actuators',attrs:{trigger:'low',coil:'5V'},pos:[420,300],
 state:()=>({on:false,want:false,g:0,coil:false,v:0}),
 links:p=>{const st=devOf(p);return st.on?[['COM','NO']]:[['COM','NC']]},
 tick(p,st,t){if(!M)return;const c=RLY[(p.attrs||{}).coil]||RLY['5V'],v=supV(p,'VCC','GND');st.v=v;
  const lo=(p.attrs||{}).trigger!='high',inl=lvl(p.id+':IN'),act=v>0&&!st.burnt&&(lo?inl===0:inl===1),vn=c.max/1.3;
  // above 130 % of its rated voltage the coil overheats while it is on: heat (V / Vrated)^2 - 1.69 a second, burnt out at 52 (about 13 s at 12 V on a 5 V coil)
  if(act&&v>c.max)mwarn(p,st,'over',fmtV(v)+' V on a '+((p.attrs||{}).coil||'5V')+' relay (at most '+c.max+' V, 130 % of the coil voltage): the coil overheats while it is on and burns out within seconds to minutes.');
  if(stress(st,'coil',act&&v>c.max?(v/vn)**2-1.69:0,t)>=52){partFail(p,st,'the coil burnt out after running at '+fmtV(v)+' V (rated '+vn+' V, '+c.max+' V at most). The relay no longer switches.');st.coil=false}
  if(act&&v<c.op)mwarn(p,st,'weak','VCC is '+v+' V but the '+c.part+' needs at least '+c.op+' V to pull in (75 % of its coil voltage): the LED lights, the relay does not switch. Power the module from 5 V.');
  if(lo&&v>=4.5&&inl===1&&gpioOn(p.id+':IN'))mwarn(p,st,'3v3','IN is driven high by a 3.3 V pin while the module runs from 5 V with low-level trigger: on many modules the optocoupler LED still gets current, so the relay may not release on a real board. Set the module to high-level trigger, or drive IN from 5 V logic.');
  if(gpioOn(p.id+':IN')&&!netHasGnd(netCache().f,p.id+':GND'))mwarn(p,st,'gnd','IN is driven by the board but the module GND is not joined to the board GND: there is no common reference, so the input does nothing.');
  const ref=!gpioOn(p.id+':IN')||netHasGnd(netCache().f,p.id+':GND');st.coil=act&&!st.burnt&&v>=c.op&&ref;
  const want=st.coil;if(want===st.want)return;st.want=want;const g=++st.g;
  sAt(want?8000:4000,()=>{if(st.g!==g)return;st.on=want;ver++;devStep(devNow())})},   // operate 8 ms, release 4 ms (within the data sheet's 10 / 5 ms)
 ins:(p,a,dis,sel)=>`<span>trigger</span>${sel('trigger',['low','high'])}<span>coil</span>${sel('coil',['5V','3V'])}<span>Low trigger: IN low turns the relay on (IN left open = off). It switches about 8 ms after IN changes (data sheet: within 10 ms on, 5 ms off). COM connects to NC at rest and to NO when on: wire your load through COM and NO with its own supply.</span>`,
 svg:artRelay,
 box:[-14,-32,212,128],pins:{IN:[180,0],GND:[180,20],VCC:[180,40],NO:[0,0],COM:[0,20],NC:[0,40]},cat:'Relay module (1 channel, SRD-05VDC)',wk:'wokwi-relay-module'});

// ---------- L298N dual H-bridge module (ST L298). Truth table (data sheet fig. 6): EN high, IN1 high / IN2 low = forward; IN1 low / IN2 high = reverse;
// IN1 = IN2 = fast motor stop (brake); EN low = free-running stop (coast). Saturation drop: data sheet 1.35 V (high side) + 1.2 V (low side) at 1 A; about
// 1 V + 0.9 V for a small motor here. Inputs: VIH min 2.3 V (3.3 V logic is fine). Logic supply VSS 4.5-7 V: from the module's 78M05 when the 5V jumper is
// on and VS is at least about 7 V, otherwise from the 5V pin. ENA / ENB jumpers tie the enables to 5 V (motor always enabled); take them off for PWM speed control.
const L298={hi:1.0,lo:0.9,theta:10,tauT:10,tOff:150,tOn:130};
// Heat: the bridge loses about 1.9 V x I + 0.5 ohm x I^2 per channel (data sheet: total saturation 1.8-3.2 V at 1 A, up to 4.9 V at 2 A); with the module's
// heatsink about 10 °C per watt, settling in about 10 s. The L298 has over-temperature protection: at about 150 °C its outputs switch off (motors coast)
// and come back below about 130 °C. That allows 2 A on each channel at once (4 A in total, the data sheet's DC rating), about 3.4 A on one channel.
// Peak current: 3 A (non-repetitive); a motor's start-up current above that is reported.
function l298(p){const st=devOf(p),a=p.attrs||{},f=netCache().f,vs=supV(p,'12V','GND',true),reg=a.reg!='off';
 const vext=supV(p,'5V','GND',true),logic=Math.max(reg&&vs<=35&&!st.regDead?(vs>=7?5:Math.max(0,vs-2)):0,vext),gnd=netHasGnd(f,p.id+':GND');
 const ref=gnd||!['ENA','ENB','IN1','IN2','IN3','IN4'].some(n=>gpioOn(p.id+':'+n));   // inputs driven by the board need a common ground
 const on=!st.burnt&&!st.hot&&vs>=4.5&&logic>=4.5&&ref,en=k=>(a['en'+k]||'jumper')=='jumper'?true:lvl(p.id+':EN'+k)===1;
 const ch=(k,i1,i2)=>!on||!en(k)?[null,null]:[lvl(p.id+':'+i1)===1?'H':'L',lvl(p.id+':'+i2)===1?'H':'L'];
 return{vs,vext,logic,gnd,on,reg,A:ch('A','IN1','IN2'),B:ch('B','IN3','IN4')}}
const l298Out=(p,pin)=>{const o=l298(p),m={OUT1:o.A[0],OUT2:o.A[1],OUT3:o.B[0],OUT4:o.B[1]}[pin];return m==null?null:m=='H'?o.vs-L298.hi:L298.lo};
regSensor('l298n',{name:'L298N motor driver',vmin:0,vmax:99,group:'Motors and actuators',attrs:{enA:'jumper',enB:'jumper',reg:'on'},pos:[300,300],
 state:()=>({}),
 vout:(p,pin)=>/^OUT[1-4]$/.test(pin)?l298Out(p,pin):null,
 derived:1,rail:(p,pin)=>{if(pin!='5V'||(p.attrs||{}).reg=='off'||devOf(p).regDead)return 0;const vs=supV(p,'12V','GND',true);return vs>=7&&vs<=35?5:0},railNeg:()=>'GND',
 drive:(p,st,pin)=>{if(!/^OUT/.test(pin))return null;const v=l298Out(p,pin);return v==null?null:v>2.5?1:0},
 tick(p,st,t){if(!M)return;const o=l298(p),a=p.attrs||{},drv=['ENA','ENB','IN1','IN2','IN3','IN4'].some(n=>gpioOn(p.id+':'+n));
  if(o.vs>46)partFail(p,st,fmtV(o.vs)+' V on VS (12V pin): the L298 allows at most 46 V. It is destroyed for this run.');
  if(o.vext>7.005)partFail(p,st,fmtV(o.vext)+' V on the 5V pin (the L298\'s logic supply VSS: 4.5-7 V, 7 V absolute maximum). It is destroyed for this run.');
  if(o.reg&&o.vs>35&&!st.regDead){st.regDead=true;ver++;mwarn(p,st,'reg','VS is '+fmtV(o.vs)+' V with the 5V jumper on: the on-board 78M05 regulator takes at most 35 V, so it is destroyed. The module has no 5 V logic supply now: take the jumper off and feed 5 V to the 5V pin.')}
  else if(o.reg&&o.vs>12)mwarn(p,st,'hot','VS is '+fmtV(o.vs)+' V with the 5V jumper on: the on-board 78M05 turns the extra '+fmtV(o.vs-5)+' V into heat and gets very hot (module makers say: jumper on only up to 12 V). Take the jumper off and feed 5 V to the 5V pin.');
  // current of the motors on each channel, and the chip's temperature
  const ch={A:['OUT1','OUT2'],B:['OUT3','OUT4']},I={A:0,B:0},f=netCache().f;
  for(const q of parts)if(q.type=='dcmotor'||(I2CD[q.type]&&I2CD[q.type].dcm)){const dq=I2CD[q.type].dcm,m1=f(q.id+(dq?':M+':':M1')),m2=f(q.id+(dq?':M-':':M2'));for(const k in ch){const a=f(p.id+':'+ch[k][0]),b=f(p.id+':'+ch[k][1]);if((m1===a&&m2===b)||(m1===b&&m2===a))I[k]+=devOf(q).i||0}}
  for(const k in I)if(I[k]>3)mwarn(p,st,'pk'+k,'channel '+k+' draws about '+I[k].toFixed(1)+' A when the motor starts: above the L298\'s 3 A peak (2 A continuous). A real L298 can be damaged: use a lower motor voltage, or a bigger driver.');
  const P=I.A*(1.9+0.5*I.A)+I.B*(1.9+0.5*I.B);if(st.tj==null){st.tj=25;st.tt=t}const dt=t-st.tt;st.tt=t;
  if(dt>0){const tss=25+(st.pw||0)*L298.theta;st.tj=tss+(st.tj-tss)*Math.exp(-dt/L298.tauT)}st.pw=P;st.ia=I.A;st.ib=I.B;
  if(!st.hot&&st.tj>=L298.tOff){st.hot=true;st.trips=(st.trips||0)+1;mwarn(p,st,'tsd','the L298 reached about '+L298.tOff+' °C ('+I.A.toFixed(1)+' A on channel A, '+I.B.toFixed(1)+' A on channel B; it carries 2 A per channel at most): its over-temperature protection switched the outputs off. They come back when it cools, so the motors stop and start until the current is lowered.');drvDirty()}
  else if(st.hot&&st.tj<=L298.tOn){st.hot=false;drvDirty()}
  if(drv&&!o.gnd)mwarn(p,st,'gnd','the module GND is not joined to the board GND: the inputs have no common reference, so the motors do not respond. Wire GND to both the supply − and the board GND.');
  if(drv&&o.vs<4.5)mwarn(p,st,'vs','no motor supply on 12V (VS is '+o.vs+' V; the supply − must be on the module GND): the outputs stay off.');
  else if(drv&&o.logic<4.5)mwarn(p,st,'logic','the logic supply is only '+o.logic.toFixed(1)+' V (needs 4.5-7 V): with the 5V jumper on, VS must be at least about 7 V for the regulator; otherwise feed 5 V to the 5V pin.');
  for(const k of ['A','B'])if((a['en'+k]||'jumper')=='jumper'&&gpioOn(p.id+':EN'+k))mwarn(p,st,'j'+k,'EN'+k+' is wired to the board but its jumper is still on (EN'+k+' tied to 5 V): the pin cannot change the speed. Set EN'+k+' to "pin" (take the jumper off) to use PWM.')},
 ins:(p,a,dis,sel)=>`<span>ENA</span>${sel('enA',['jumper','pin'])}<span>ENB</span>${sel('enB',['jumper','pin'])}<span>5V jumper</span>${sel('reg',['on','off'])}<span>Motor supply on 12V and GND (4.5-35 V with the 5V jumper on; it then also gives 5 V on the 5V pin when VS ≥ 7 V). Join GND to the board GND. EN high + IN1 high, IN2 low = forward; IN1 low, IN2 high = reverse; IN1 = IN2 = brake; EN low = coast. PWM on ENA / ENB sets the speed (jumper set to "pin"). The bridge drops about 2 V.</span>`,
 svg:p=>artL298(p,M?l298(p):{on:false,A:[null,null],B:[null,null],logic:0}),
 box:[-14,-82,208,276],pins:{OUT1:[0,60],OUT2:[0,80],OUT3:[180,60],OUT4:[180,80],'12V':[0,140],GND:[20,140],'5V':[40,140],ENA:[80,140],IN1:[100,140],IN2:[120,140],IN3:[140,140],IN4:[160,140],ENB:[180,140]},
 cat:'L298N dual H-bridge motor driver',wk:'board-l298n'});

// ---------- DC motor (TT gear motor by default: 3-6 V, about 200 rpm at 6 V). Speed follows the averaged terminal voltage above a starting voltage; the
// speed settles with the mechanical time constant when driven (or braked: both terminals driven at the same voltage) and runs down more slowly when free (coast).
// It needs a driver: a GPIO pin gives a few tens of mA, a motor needs hundreds of mA just to start.
const MOT={tauE:0.02,tau:0.15,tauBrake:0.07,tauCoast:0.25,burn:52};
// Current: the winding resistance is the rated voltage / the stall current (TT motor: 6 V / 1.5 A = 4 ohm, Adafruit's measurement), the no-load current
// about 11 % of the stall current (0.16 A); the speed stands for the motor's back-voltage, so the current is (V - back-voltage) / R: high at start-up and
// when braking, low once it runs. Heat: above 1.5 x its rated voltage it heats as (V / Vrated)^2 - 2.25 a second and burns out at 52 (about 30 s at 2 x,
// 3 s at 4.7 x: 28 V on a 6 V motor); a burnt-out winding is open, so it no longer turns.   // seconds: electrical averaging, driven, braked, free-running (a geared motor stops quickly)
function motAdvance(p,st,t){if(st.t==null){st.t=t;return}const dt=t-st.t;if(dt<=0)return;st.t=t;
 if(st.burnt){st.vin=0;st.drv=0;st.brk=false}
 const ke=Math.exp(-dt/MOT.tauE);st.va=st.vin+(st.va-st.vin)*ke;st.dr=st.drv+(st.dr-st.drv)*ke;
 const r=sv(p,'rated',6),n0=sv(p,'rpm',200),vs=Math.min(sv(p,'vstart',1),r*0.9),s=Math.abs(st.va),ld=clamp(sv(p,'load',0)/100,0,1),tgt=s<=vs?0:Math.sign(st.va)*(s-vs)/(r-vs)*n0*(1-ld);   // a mechanical load slows it (100 % = stalled); the current then rises (less back-voltage)
 const tau=st.dr>0.5?(Math.abs(st.va)<0.05&&st.brk?MOT.tauBrake:MOT.tau):MOT.tauCoast,km=Math.exp(-dt/tau);
 const dg=6*(tgt*dt+(st.rpm-tgt)*tau*(1-km));st.ang=(st.ang+dg)%360;st.deg=(st.deg||0)+dg;st.rpm=tgt+(st.rpm-tgt)*km}   // deg: the shaft's whole travel (an encoder, a lead screw)
regSensor('dcmotor',{name:'DC motor',vmin:0,vmax:99,group:'Motors and actuators',attrs:{rated:'6',rpm:'200',vstart:'1',stall:'1.5',load:'0'},pos:[460,280],
 state:()=>({t:null,rpm:0,ang:0,va:0,dr:0,vin:0,drv:0,brk:false,i:0}),
 tick(p,st,t){motAdvance(p,st,t);const a=netVolt(p.id+':M1'),b=netVolt(p.id+':M2');
  if((a&&a.gpio)||(b&&b.gpio)){if(!(a&&b&&a.v===b.v))mwarn(p,st,'gpio','connected straight to a GPIO pin ('+((a&&a.gpio)||b.gpio)+'): a pin gives a few tens of mA, a motor needs hundreds of mA to start, so it does not turn (and the pin can be damaged). Use a driver: an L298N, or a transistor with a flyback diode.');st.vin=0;st.drv=0;st.brk=false;st.i=0;return}
  if(a&&b){st.vin=a.v-b.v;st.drv=1;st.brk=Math.abs(st.vin)<0.05;if((a.brd||b.brd)&&Math.abs(st.vin)>0)mwarn(p,st,'brd','runs straight from the board\'s supply pin: fine for a quick test, but a motor\'s current and noise can reset the board. Use a driver with its own supply.')}
  else{st.vin=0;st.drv=0;st.brk=false}
  const r=sv(p,'rated',6),x=Math.abs(st.vin)/r;
  if(x>1.5)mwarn(p,st,'over',Math.abs(st.vin).toFixed(1)+' V across a motor rated '+r+' V: it runs too fast and overheats; far above its rating it burns out within seconds.');
  if(M&&stress(st,'heat',x>1.5?x*x-2.25:0,t)>=MOT.burn)partFail(p,st,'it ran at '+Math.abs(st.vin).toFixed(1)+' V (rated '+r+' V) until it overheated and burnt out (the winding opened): it no longer turns.');
  if(st.burnt){st.vin=0;st.drv=0;st.brk=false}
  // current through the winding (for the driver's heat)
  const stall=Math.max(0.01,sv(p,'stall',1.5)),R=r/stall,n0=sv(p,'rpm',200),vs=Math.min(sv(p,'vstart',1),r*0.9),ve=Math.abs(st.rpm)<0.5?0:Math.sign(st.rpm)*(vs+Math.abs(st.rpm)/n0*(r-vs));
  const rs=[a,b].some(x=>x&&x.src&&part(x.src)&&part(x.src).type=='l298n')?0.5:0;   // the L298's own resistance (0.5 ohm, as in its heat) limits the current too
  st.i=st.drv>0.5?Math.abs(st.va-ve)/(R+rs)+(Math.abs(st.rpm)>0.5?0.107*stall:0):0},
 ins:p=>numIn(p,'rated','rated voltage',1,24,0.5,6,'V')+numIn(p,'rpm','speed at rated V',1,30000,1,200,'rpm')+numIn(p,'vstart','starting voltage',0,5,0.1,1,'V')+numIn(p,'stall','stall current at rated V',0.05,20,0.05,1.5,'A')+numIn(p,'load','mechanical load',0,100,1,0,'%')+`<span>A mechanical load (friction, a jammed belt, a worn bearing) slows it and makes it draw more current: 100 % = stalled. Speed follows the voltage across M1-M2 (above the starting voltage); M1 more positive turns it clockwise. Drive it from an L298N (or a transistor), not straight from a pin. Far above its rated voltage it overheats and burns out.</span>`,
 svg:p=>{const st=devOf(p);motAdvance(p,st,devNow());return artTT(p,st)},
 box:[-14,-32,248,104],pins:{M1:[0,0],M2:[0,20]},cat:'DC motor (TT gear motor)',wk:'board-dc-motor'});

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
  if(v>6.5)mwarn(p,st,'over',fmtV(v)+' V on a 5 V motor: the coils overheat and burn out within seconds to a minute (use the 12 V version of the 28BYJ-48 for 12 V).');
  // a powered coil above 6.5 V heats as (V / 5)^2 - 1.69 a second; burnt out at 52 (about 13 s at 12 V)
  if(stress(st,'coil',bits&&v>6.5?(v/5)**2-1.69:0,t)>=52)partFail(p,st,'its coils burnt out after running at '+fmtV(v)+' V (it is a 5 V motor): it no longer moves.');
  const ok=v>=4&&(gnd||!drv)&&!st.burnt;if(!ok){st.bits=bits;return}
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
 svg:artStepper,
 box:[-14,-50,334,198],pins:{IN1:[0,20],IN2:[0,40],IN3:[0,60],IN4:[0,80],GND:[60,120],VCC:[80,120]},cat:'28BYJ-48 stepper motor + ULN2003 board',wk:'board-28byj48-uln2003'});

// ---------- vibration motor module (coin motor with a transistor driver, 3-5 V). IN high runs it; PWM on IN sets the strength (the motor averages it).
regSensor('vibmotor',{name:'Vibration motor module',vmin:3.0,vmax:5.5,group:'Motors and actuators',attrs:{},pos:[460,200],
 state:()=>({t:null,in:0,m:0}),
 tick(p,st,t){let pw=devPower(p);const now=t;if(st.t!=null&&now>st.t){const k=Math.exp(-(now-st.t)/0.05);st.m=st.in+(st.m-st.in)*k}st.t=now;
  // above about 6 V (assumed: no data-sheet figure for these modules) the coin motor overheats and burns out within seconds
  const run=pw.on&&lvl(p.id+':IN')===1,va=vabsOf(p);if(M&&!st.burnt&&stress(st,'v',run&&pw.v>va?(pw.v/va)**2*4:0,t)>=20){partFail(p,st,fmtV(pw.v)+' V on VCC (about '+va+' V at most): its motor burnt out.');pw=devPower(p)}
  st.in=pw.on&&lvl(p.id+':IN')===1?1:0},
 ins:()=>`<span>IN high runs the motor (through the module's transistor); PWM on IN sets the strength. VCC 3-5 V.</span>`,
 svg:p=>{const st=devOf(p);let m=st.m;if(st.t!=null){const now=devNow();if(now>st.t)m=st.in+(st.m-st.in)*Math.exp(-(now-st.t)/0.05)}return artVib(p,m)},
 box:[-24,-40,130,136],pins:{IN:[100,0],VCC:[100,20],GND:[100,40]},cat:'Vibration motor module',wk:'board-vibration-motor'});
