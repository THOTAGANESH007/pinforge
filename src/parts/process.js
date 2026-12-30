// ===== Parts group 4 (18 Dec 2026), from the PinForge parts list and the user's photos, chosen as three projects:
//   tank filling: float level switch, pressure transmitter 0-10 bar (4-20 mA) with a 4-20 mA receiver board (INA196 + ADS1115, I2C), 12 V diaphragm
//     pump, 12 V solenoid valve (normally closed), switched by IRLZ44N MOSFETs;
//   positioning axis: BTS7960 (IBT-2) motor driver, incremental encoder 600 P/R, lever limit switch (with the DC motor already in the simulator);
//   energy monitor: PZEM-004T v3.0 energy meter (Modbus RTU), SSR-40DA solid-state relay.
// Drawn after the user's photos of the real parts (no maker logos; the SSR-40DA, which had no photo, after the usual Fotek-style case). Each part says at its
// top what was checked against which document and what is assumed. The parts that do not move by themselves move here while the program runs, as the
// YF-S201 does: the water in the tank and the float, the pump and its tubes, the valve, the encoder's shaft, the carriage that presses the limit switch,
// the current through the energy meter's coil, the lamp behind the SSR.

// parts whose drawing moves while the program runs: redrawn 20 times a second while one of them moves
setInterval(()=>{if(!run||!M)return;for(const p of parts){const d=I2CD[p.type];if(d&&d.moving&&d.moving(p,devOf(p))){rdraw();return}}},50);
const pFirst=ty=>parts.find(q=>q.type==ty);
// a voltage across two pins of a part, as a load sees it: a pin wired straight to a GPIO cannot drive a load (null: warn and do nothing)
function loadV(p,st,a,b,what){const x=netVolt(p.id+':'+a),y=netVolt(p.id+':'+b);
 if((x&&x.gpio)||(y&&y.gpio)){if(!(x&&y&&x.v===y.v))mwarn(p,st,'gpio','wired straight to a GPIO pin ('+((x&&x.gpio)||y.gpio)+'): a pin gives about 20 mA, '+what+'. Switch it with a MOSFET (IRLZ44N) from its own supply, with a diode across it.');return null}
 return x&&y?x.v-y.v:0}

// ================= the water system: pump -> pressure line (transmitter) -> solenoid valve -> tank (float switches) =================
// One shared model for the parts of the tank project; each of their ticks brings it up to the same time (the first one at a time does the work).
//   pump: positive displacement, Q = Q0 x (1 - P / Pmax), both in proportion to its speed (Q0 1.6 L/min and Pmax 2.5 bar at 12 V);
//   line: the 6 mm tube and the valve pass K x sqrt(P) (K = 1.8 L/min per sqrt(bar), so the line holds about 0.5 bar at 1.3 L/min); the pressure follows
//     its balance with a time constant of 0.15 s (5 s back through the pump when it is off and the valve is shut);
//   valve: pilot-operated diaphragm: it opens (0.15 s) only with at least 0.2 bar across it and closes (0.3 s) without power or below 0.15 bar; on a tap
//     (no pump in the circuit) it passes 12 L/min at 1 bar (Kv 12, the seller's figures: 12 L/min at 0.1 MPa, 35 L/min at 0.8 MPa);
//   tank: 20 cm high, its size in litres from the (first) float switch, filled by the line and emptied by a tap set in the float switch's inspector.
const WAT={Q0:1.6,P0:2.5,K:1.8,Kv:12,pOpen:0.2,pHold:0.15,tauP:0.15,tauLeak:5,H:20};
const wsOf=()=>DV['~water']||(DV['~water']={t:null,P:0,h:null,x:0,q:0,qp:0,lvA:null,dh:0,over:false,lowP:false});
function wTank(){const f=pFirst('floatsw');if(!f)return null;return{f,L:clamp(sv(f,'litres',1),0.1,50),drain:Math.max(0,sv(f,'drain',0)),h0:clamp(sv(f,'level',5),0,WAT.H)}}
function wsStep(t){const s=wsOf(),tk=wTank();
 if(tk){const a=(tk.f.attrs||{}).level;if(s.h==null||a!==s.lvA){s.h=tk.h0;s.lvA=a}}   // the level set in the inspector: at the start, or when it is changed
 if(s.t==null||!run||!M){s.t=t;return s}const dt=t-s.t;if(dt<=0)return s;s.t=t;
 const pump=pFirst('pump12'),valve=pFirst('valve12'),sp=pump&&!devOf(pump).burnt?(devOf(pump).s||0):0,Q0=WAT.Q0*sp,Pm=WAT.P0*Math.max(sp,1e-6);
 const coil=!!(valve&&devOf(valve).coil),src=pump?s.P:(valve?Math.max(0,sv(valve,'supply',2)):0);
 if(valve){const want=coil&&(src>=WAT.pOpen||(s.x>0.5&&src>=WAT.pHold));s.x=want?Math.min(1,s.x+dt/0.15):Math.max(0,s.x-dt/0.3);
  s.lowT=coil&&!want?(s.lowT||0)+dt:0;s.lowP=s.lowT>1}   // powered for a second and still too little pressure to open
 else{s.x=1;s.lowP=false;s.lowT=0}
 if(pump){const K=WAT.K*s.x;let Peq=0,tau=WAT.tauP;
  if(Q0<=0){if(K<=0)tau=WAT.tauLeak}else if(K<=0)Peq=Pm;else{const a=Q0/Pm,x=(-K+Math.sqrt(K*K+4*a*Q0))/(2*a);Peq=x*x}
  s.P=Peq+(s.P-Peq)*Math.exp(-dt/tau);s.q=K*Math.sqrt(Math.max(0,s.P));s.qp=Q0>0?Math.max(0,Q0*(1-s.P/Pm)):0}
 else{s.P=src;s.q=valve?WAT.Kv*s.x*Math.sqrt(src):0;s.qp=0}
 if(tk&&s.h!=null){const A=tk.L*1000/WAT.H,qin=(pump||valve)?s.q:0,qout=s.h>0?tk.drain:0;s.dh=(qin-qout)*1000/60/A;s.h=clamp(s.h+s.dh*dt,0,WAT.H);s.over=s.h>=WAT.H-0.001&&qin>qout}
 return s}
const wNow=()=>wsStep(devNow());
// the water in a tube or a pipe: a blue band with streaks that move with the flow (q in L/min) along the path from (x0, y) to (x1, y)
function wTube(id,x0,x1,y,h,wet,q,ph){if(!wet)return `<rect x="${Math.min(x0,x1)}" y="${y-h/2}" width="${Math.abs(x1-x0)}" height="${h}" fill="#dfe7ee" opacity=".55"/>`;
 let s=`<rect x="${Math.min(x0,x1)}" y="${y-h/2}" width="${Math.abs(x1-x0)}" height="${h}" fill="#3c9ad6" opacity=".9"/>`;
 if(q>0.01&&run){const lo=Math.min(x0,x1),hi=Math.max(x0,x1),dir=x1>=x0?1:-1;for(let x=lo-20+((dir*ph)%20+20)%20;x<hi;x+=20){const a=Math.max(lo,x),b=Math.min(hi,x+9);if(b>a)s+=`<path d="M${a.toFixed(1)} ${y}h${(b-a).toFixed(1)}" stroke="#e6f6ff" stroke-width="${Math.max(1.2,h*0.25).toFixed(1)}" stroke-linecap="round" opacity=".85"/>`}}
 return s}
// the phase of the streaks: advanced from the last drawing (about 12 px a second per L/min, at least 6 so a slow flow still shows)
function wPhase(st,q){const t=devNow(),dt=st.wt==null||!run?0:Math.max(0,Math.min(0.5,t-st.wt));st.wt=run?t:null;st.wph=((st.wph||0)+(q>0.01?Math.max(6,q*12)*dt:0))%240;return st.wph}

// ---------- float level switch (the P43-style vertical switch: light-blue polypropylene float on a threaded stem, a nut and a red O-ring to mount it,
// two yellow wires; a magnet in the float closes the reed switch in the stem when the float rises). Wire one wire to GND and the other to a pin with
// its pull-up: the pin reads LOW while the tank is full (as delivered), HIGH below the switch level. Turned upside down on its stem it works the other
// way round (open at the top).
// CHECKED 18 Dec 2026 against the sellers' sheets (no maker data sheet): reed contact 10 W at most, 100 V DC switching, 0.5 A switching (1 A carried),
//   contact resistance 100 milliohm, PP float, -10 to +85 °C. Assumed: it switches when the water reaches its set height and opens again 3 mm lower (the
//   float's travel); while the water rises or falls through that height the surface waves make the contact chatter for about 90 ms (debounce it); the
//   tank is 20 cm high, its size, the starting level and the tap are set here.
function flTarget(p,st,h){const at=clamp(sv(p,'at',15),1,WAT.H-1);return st.up?h>=at-0.3:h>=at}
regSensor('floatsw',{name:'Float level switch',vmin:0,vmax:99,group:'Sensors',pos:[520,120],evt:1,
 attrs:{level:'5',at:'15',drain:'0',litres:'1',mount:'up'},
 state:()=>({up:null,closed:false,tok:0,wph:0,wt:null}),
 links:p=>devOf(p).closed?[['W1','W2']]:[],
 tick(p,st,t){const s=wsStep(t),h=s.h==null?clamp(sv(p,'level',5),0,WAT.H):s.h,up=flTarget(p,st,h),inv=(p.attrs||{}).mount=='down';
  if(up!==st.up){const first=st.up==null;st.up=up;const want=up!==inv;
   if(!first&&run&&M&&Math.abs(s.dh||0)>0.005){const tok=++st.tok,set=v=>()=>{if(st.tok===tok)st.closed=v};   // waves on the surface: the contact chatters for 90 ms
    st.closed=want;[[12,!want],[20,want],[41,!want],[52,want],[78,!want],[90,want]].forEach(([ms,v])=>sAt(ms*1000,set(v)))}
   else st.closed=want;
   ver++;if(M&&M.setPin)M.setPin();rdraw()}
  if(s.over)mwarn(p,st,'over','the tank is full to the brim and the water still comes in: it overflows. Stop the pump (or close the valve) when the float switch says full.')},
 moving:(p,st)=>{const s=wsOf();return Math.abs(s.dh||0)>0.001||s.q>0.01},
 ins:p=>{const f=pFirst('floatsw'),own=!f||f.id===p.id;   // one tank: its level, tap and size are set on the first float switch
  return (own?numIn(p,'level','water level now',0,WAT.H,0.1,5,'cm'):'')+numIn(p,'at','switch height',1,WAT.H-1,0.5,15,'cm')
  +(own?numIn(p,'drain','tap (water used)',0,5,0.05,0,'L/min')+numIn(p,'litres','tank size (20 cm high)',0.1,50,0.1,1,'L'):`<span>In the same tank as ${f.id}: the water level, the tap and the tank's size are set there.</span>`)+`<span>mounted</span>${svSel(p,'mount',[['up','as delivered: closed when the float rises'],['down','float turned over: open when it rises']],'up')}`
  +`<span>Two wires, no polarity: one to GND, the other to a pin with its pull-up on. As delivered the contact closes when the water lifts the float (the pin reads LOW: full) and opens 3 mm lower. The surface waves make it chatter for about 90 ms while the level passes: debounce it (the same level for 200 ms). The reed contact switches 0.5 A and 100 V DC at most (10 W). With the pump and the valve in the circuit the tank fills from them; the tap takes water out.</span>`},
 // the pins at the top (the wires come out of the top of the switch); the tank below, with the switch through its lid
 svg:(p)=>{const st=devOf(p),s=run&&M?wNow():wsOf(),id=p.id,h=s.h==null?clamp(sv(p,'level',5),0,WAT.H):s.h,at=clamp(sv(p,'at',15),1,WAT.H-1),k=8,y0=226,ys=y0-h*k,ya=y0-at*k,wet=h>0.01;
  const inv=(p.attrs||{}).mount=='down',fc=clamp(ys,ya-5,ya+5),cx=60,ph=wPhase(st,Math.max(s.q,(wTank()||{drain:0}).drain)),tt=devNow();
  const filling=run&&s.q>0.01,draining=run&&h>0.01&&sv(p,'drain',0)>0;
  // the water surface: a gentle wave while it moves
  const wave=run&&Math.abs(s.dh||0)>0.001?Array.from({length:9},(_,i)=>{const x=-29+i*22;return `Q${(x+5.5).toFixed(1)} ${(ys+Math.sin(tt*9+i)*1.6).toFixed(1)} ${(x+11).toFixed(1)} ${ys.toFixed(1)}T${(x+22).toFixed(1)} ${ys.toFixed(1)}`}).join(''):`H169`;
  let g=`<defs><linearGradient id="fw${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5fb4e8"/><stop offset="1" stop-color="#2c7fbf"/></linearGradient>`
   +`<linearGradient id="ff${id}" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#9cc9ee"/><stop offset=".45" stop-color="#d4ecfb"/><stop offset="1" stop-color="#86b9e3"/></linearGradient></defs>`
   // the two yellow wires from the switch to the pins
   +`<path d="M${cx-3} 40C${cx-3} 22 0 24 0 -3M${cx+3} 40C${cx+3} 20 20 24 20 -3" fill="none" stroke="#9a7a00" stroke-width="3.6" stroke-linecap="round"/><path d="M${cx-3} 40C${cx-3} 22 0 24 0 -3M${cx+3} 40C${cx+3} 20 20 24 20 -3" fill="none" stroke="#f4cf1a" stroke-width="2.4" stroke-linecap="round"/>`
   // the tank: clear walls, water, scale on the right wall
   +`<rect x="-30" y="66" width="200" height="${y0-66}" rx="3" fill="#eef5fb" fill-opacity=".14" stroke="#9fb3c4" stroke-width="2"/>`
   +(wet?`<path d="M-29 ${y0-1}V${ys.toFixed(1)}${wave}V${y0-1}z" fill="url(#fw${id})" opacity=".88"/>`:'')
   +[0,5,10,15,20].map(c=>`<path d="M162 ${y0-c*k}h8" stroke="#9fb3c4" stroke-width="1.2"/>`+svTxt(158,y0-c*k+2,c+'','#9fb3c4',5.4,'end')).join('')+svTxt(166,y0+10,'cm','#9fb3c4',5.4)
   // the lid, the thread through it with the nut above and the red O-ring below
   +`<rect x="-34" y="60" width="208" height="8" rx="2" fill="#c9d3dc" stroke="#8a98a6"/>`
   +`<rect x="${cx-9}" y="40" width="18" height="12" rx="2" fill="#bfe0f7" stroke="#7aa9cf"/><path d="M${cx-9} 44h18M${cx-9} 48h18" stroke="#7aa9cf" stroke-width=".8"/>`
   +`<path d="M${cx-14} 52h28v8h-28z" fill="#cde6f8" stroke="#7aa9cf"/><path d="M${cx-7} 52v8M${cx+7} 52v8" stroke="#7aa9cf"/><rect x="${cx-11}" y="68" width="22" height="4" rx="2" fill="#d23b2e"/>`
   // the stem down to the switch height, with its stop at the end; the float on it
   +`<rect x="${cx-4}" y="72" width="8" height="${(ya+20-72).toFixed(1)}" fill="url(#ff${id})" stroke="#7aa9cf" stroke-width=".8"/>`
   +`<path d="M${cx-11} ${(ya+20).toFixed(1)}h22l-3 4h-16z" fill="#bfe0f7" stroke="#7aa9cf"/>`
   +`<rect x="${cx-15}" y="${(fc-11).toFixed(1)}" width="30" height="22" rx="5" fill="url(#ff${id})" stroke="#6f9fc7"/><path d="M${cx-15} ${(fc-6).toFixed(1)}h30" stroke="#6f9fc7" stroke-opacity=".5"/>`
   +`<rect x="${cx-4}" y="${(fc-4).toFixed(1)}" width="8" height="8" rx="1" fill="#8a929b" opacity=".55"/>`   // the magnet ring inside
   +`<path d="M-26 ${ya.toFixed(1)}h14" stroke="#ffb020" stroke-width="1.4" stroke-dasharray="3 2"/>`+svTag(-10,ya-3,'switch '+at+' cm','start');
  // the inlet over the tank (from the valve) and the tap at the bottom
  if(pFirst('valve12')||pFirst('pump12'))g+=`<path d="M118 70v-22h52" fill="none" stroke="#b8c4cf" stroke-width="10" stroke-linejoin="round"/><path d="M118 70v-22h52" fill="none" stroke="${filling?'#3c9ad6':'#dfe7ee'}" stroke-width="6" stroke-linejoin="round"/>`
   +(filling?`<path d="M118 72V${ys.toFixed(1)}" stroke="#3c9ad6" stroke-width="5" opacity=".85"/><path d="M118 72V${ys.toFixed(1)}" stroke="#e6f6ff" stroke-width="1.6" stroke-dasharray="5 9" stroke-dashoffset="${(-ph*2).toFixed(1)}" opacity=".8"/>`:'');
  g+=`<rect x="-44" y="${y0-16}" width="16" height="9" rx="2" fill="#a9b0b7" stroke="#6b737b"/><rect x="-48" y="${y0-21}" width="6" height="6" rx="1.5" fill="#d23b2e"/>`
   +(draining?`<path d="M-44 ${y0-7}v16" stroke="#3c9ad6" stroke-width="3" stroke-dasharray="4 5" stroke-dashoffset="${(-ph*1.5).toFixed(1)}"/>`:'');
  return g+(run&&M?svState(p,70,y0+22,h.toFixed(1)+' cm · contact '+(st.closed?'closed':'open')+(inv?' (turned over)':'')):'')},
 box:[-52,-8,226,262],pins:{W1:[0,0],W2:[20,0]},cat:'Float level switch (tank level)',wk:'board-float-switch'});

// ---------- pressure transmitter 0-10 bar, 4-20 mA two-wire (stainless body, G1/4 thread with its seal, hex, DIN 43650 plug). The loop: a 12-30 V
// supply's + to "+", the transmitter's "-" through a receiver (the current is measured there) back to the supply's -. It sets the loop current from
// 4 mA (0 bar) to 20 mA (10 bar), whatever the supply voltage and the cable: 4 + 1.6 mA a bar.
// CHECKED 18 Dec 2026 against the parts list (Pro-Range PR15, 4-20 mA) and the label in the user's photo (range 0...10 bar, supply 12...30 V DC; that
//   label says output 0-10 V DC: this is the 4-20 mA version of the same body, so the drawing's label says 4-20 mA). Assumed: the current stops at
//   3.8 mA and 20.5 mA outside the range (as NAMUR NE 43 transmitters do); below 9 V on the loop it does not start (12 V needed for the rated accuracy);
//   36 V absolute; the reading has no error. In the tank project it reads the pump's line pressure.
const ptxMa=bar=>clamp(4+1.6*bar,3.8,20.5);
function ptxLoop(p){const f=netCache().f,pos=f(p.id+':+'),rx=parts.find(q=>q.type=='rx420'&&f(q.id+':IN')===f(p.id+':-')),neg=rx?f(rx.id+':LG'):f(p.id+':-');let v=0;
 for(const s of supplies())if(s.pos===pos&&s.neg===neg)v=Math.max(v,s.v);return{rx,v}}
const ptxBar=p=>(p.attrs||{}).src!='slider'&&(pFirst('pump12')||pFirst('valve12'))?wNow().P:Math.max(0,sv(p,'pressure',2));
regSensor('ptx420',{name:'Pressure transmitter 0-10 bar (4-20 mA)',vmin:0,vmax:99,group:'Sensors',pos:[300,140],evt:1,
 attrs:{src:'auto',pressure:'2'},
 state:()=>({ma:0,v:0,bar:0,wph:0,wt:null}),
 amps:(p,st)=>['+','-',st.ma/1000],
 tick(p,st,t){wsStep(t);const L=ptxLoop(p);st.v=L.v;st.bar=ptxBar(p);
  if(L.v>36&&!st.burnt)partFail(p,st,fmtV(L.v)+' V on the loop, above about 36 V (it is a 12-30 V transmitter): its electronics are destroyed.');
  st.ma=st.burnt||L.v<9?0:ptxMa(st.bar);
  if(L.v>0&&L.v<12)mwarn(p,st,'low','only '+fmtV(L.v)+' V on its loop: it needs 12-30 V (a 12 or 24 V supply), so the current is '+(L.v<9?'zero':'not accurate')+'. The board\'s 5 V is not enough.');
  else if(L.v>30&&L.v<=36)mwarn(p,st,'high',fmtV(L.v)+' V on its loop, above its 12-30 V.');
  if(st.bar>10)mwarn(p,st,'range',st.bar.toFixed(1)+' bar is above its 0-10 bar range: the current stops at 20.5 mA.');
  const bp=brdPin(p.id+':-');if(bp)mwarn(p,st,'pin','its "-" wire goes straight to '+bp+': a 4-20 mA output is a current, not a voltage. Lead it through a 4-20 mA receiver (or a 165 ohm resistor to GND, read across with an ADC pin).')},
 moving:(p,st)=>wsOf().q>0.01,
 ins:p=>`<span>pressure from</span>${svSel(p,'src',[['auto','the pump\'s line (when there is one)'],['slider','the value below']],'auto')}`+numIn(p,'pressure','pressure',0,12,0.01,2,'bar')
  +`<span>Two wires: "+" to the + of a 12-24 V supply, "-" to the IN terminal of a 4-20 mA receiver, the receiver's GND terminal to the supply's - (and to the board's GND). The current is 4 mA at 0 bar and 20 mA at 10 bar (4 + 1.6 mA a bar) whatever the cable: a current below about 3.8 mA means a broken wire. The board's 5 V cannot run the loop.</span>`,
 svg:(p)=>{const st=devOf(p),id=p.id,s=wsOf(),bar=run&&M?st.bar:ptxBar(p),on=run&&M&&st.ma>0,wet=bar>0.02,ph=wPhase(st,s.q);
  return `<defs><linearGradient id="pt${id}" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#8d949b"/><stop offset=".42" stop-color="#f1f3f5"/><stop offset="1" stop-color="#868d94"/></linearGradient></defs>`
   // the pipe it is screwed into (water moves while the pump runs) and the tee
   +`<rect x="36" y="58" width="128" height="22" rx="3" fill="#b8c2cc" stroke="#7d8790"/>`+wTube(id,38,162,69,14,wet,s.q,ph)
   +`<rect x="82" y="44" width="36" height="16" rx="2" fill="#b8c2cc" stroke="#7d8790"/>`
   // thread with its green seal, hex, body with the label, DIN plug with its cable gland
   +`<rect x="88" y="26" width="24" height="20" fill="#c9ced4" stroke="#7d858d"/>`+[30,34,38,42].map(y=>`<path d="M88 ${y}h24" stroke="#7d858d" stroke-width=".9"/>`).join('')+`<rect x="85" y="22" width="30" height="5" rx="2" fill="#2f9a5a"/>`
   +`<path d="M78 2h44l4 10v8l-4 4h-44l-4 -4v-8z" fill="url(#pt${id})" stroke="#6b737b"/><path d="M86 2v22M114 2v22" stroke="#9aa1a8" stroke-width=".8"/>`
   +`<rect x="80" y="-92" width="40" height="94" rx="3" fill="url(#pt${id})" stroke="#6b737b"/>`
   +svTxt(100,-76,'Type: EOT','#3c4148',4.2)+svTxt(100,-68,'Range 0...10bar','#3c4148',4.2)+svTxt(100,-60,'Output 4-20mA','#3c4148',4.2)+svTxt(100,-52,'Supply 12...30VDC','#3c4148',3.8)
   +`<rect x="78" y="-124" width="44" height="34" rx="3" fill="#1b1c1f" stroke="#000"/><rect x="84" y="-118" width="32" height="22" rx="2" fill="#26282c"/><circle cx="100" cy="-107" r="3" fill="#3a3d42"/>`
   +`<path d="M78 -110h-16v14h16z" fill="#1b1c1f"/><rect x="54" y="-112" width="10" height="18" rx="3" fill="#232528"/>`
   // the cable from the gland to the two pins
   +`<path d="M54 -103C28 -103 22 -80 18 -50" fill="none" stroke="#1d1e21" stroke-width="6" stroke-linecap="round"/>`
   +`<path d="M18 -52C16 -40 2 -30 0 -3" fill="none" stroke="#7a4a24" stroke-width="2.8" stroke-linecap="round"/><path d="M20 -52C20 -40 20 -30 20 -3" fill="none" stroke="#eceae4" stroke-width="2.8" stroke-linecap="round"/>`
   +svTag(0,-8,'+')+svTag(20,-8,'-')
   +(run&&M?svState(p,100,-134,bar.toFixed(2)+' bar · '+(on?st.ma.toFixed(2)+' mA':'no loop current')):'')},
 box:[-10,-146,180,230],pins:{'+':[0,0],'-':[20,0]},cat:'Pressure transmitter 0-10 bar (4-20 mA)',wk:'board-pressure-transmitter'});

// ---------- 4-20 mA current loop receiver board (the I2C mini module in the user's photo: INA196 current-shunt monitor + ADS1115 16-bit ADC, two 4-pin
// I2C connectors GND / +5V / SDA / SCL, address jumpers, a "PULL UP" jumper, a green 2-pin terminal "4-20mA IN" / "GND", POWER LED). The loop current
// flows into IN, through the shunt to GND; the INA196 amplifies the shunt voltage to the ADS1115's input AIN0.
// ADS1115 (TI data sheet SBAS444): I2C addresses 48h-4Bh (ADDR pin to GND, VDD, SDA, SCL); pointer register (D1:D0) 00 conversion, 01 config, 10 Lo_thresh,
//   11 Hi_thresh; 16-bit registers, MSB first; config after reset 8583h (OS 1, MUX 000 = AIN0-AIN1, PGA 010 = +-2.048 V, MODE 1 = single-shot,
//   DR 100 = 128 SPS, comparator off), Lo_thresh 8000h, Hi_thresh 7FFFh; writing OS = 1 in single-shot mode starts one conversion, OS reads 0 while it
//   converts; full scale +-6.144 / 4.096 / 2.048 / 1.024 / 0.512 / 0.256 V; 8-860 samples a second (one conversion takes 1 / rate); VDD 2-5.5 V, 7 V
//   absolute; I2C up to 400 kHz (3.4 MHz only in high-speed mode).
// CHECKED 18 Dec 2026 against the ADS1115 data sheet and the board maker's page (NCD 1-channel 4-20 mA receiver, PR33-7: INA196, ADS1115, 5 V I2C
//   mini module, 16 V boost for the INA196; "at 4 mA the raw value is about 6430, at 20 mA about 32154" at gain 2, +-2.048 V). From those two figures
//   the board gives 0.1005 V on AIN0 a milliampere (100.5 mV/mA: an INA196 gain of 20 on a 5 ohm shunt). Assumed: AIN1-AIN3 are at 0 V; address
//   jumpers as the ADDR pin; on-board pull-ups 4.7 k to +5 V; the comparator's ALERT pin is not brought out; no noise.
const ADS_FS=[6.144,4.096,2.048,1.024,0.512,0.256,0.256,0.256],ADS_DR=[8,16,32,64,128,250,475,860],RX_VMA=0.1005;
const rxAddr=p=>({'0x48':0x48,'0x49':0x49,'0x4A':0x4A,'0x4B':0x4B})[(p.attrs||{}).addr]||0x48;
function rxMa(p){const f=netCache().f,tx=parts.find(q=>(q.type=='ptx420'&&f(q.id+':-')===f(p.id+':IN'))||(q.type=='tx420'&&f(q.id+':LOOP-')===f(p.id+':IN')));
 if(tx)return devOf(tx).ma||0;return (p.attrs||{}).src=='test'?Math.max(0,sv(p,'ma',12)):0}
function adsCode(p,st){const cfg=st.cfg,mux=(cfg>>12)&7,fs=ADS_FS[(cfg>>9)&7],ain0=rxMa(p)*RX_VMA;
 const v=mux==0||mux==1||mux==2||mux==4?ain0:mux==3||mux==5||mux==6||mux==7?0:0;   // AIN0 against AIN1 / AIN3 / GND, or the other inputs (0 V)
 const vv=mux==2?0:v;return clamp(Math.round(vv/fs*32768),-32768,32767)}
// the conversion register: single-shot results are taken at the end of the conversion; in continuous mode the latest finished one
function adsSync(p,st,t){const per=1/ADS_DR[(st.cfg>>5)&7];
 if(st.ss!=null&&t>=st.ss){st.res=adsCode(p,st);st.ss=null;st.n++}
 if(!(st.cfg&0x100)&&st.c0!=null){const k=Math.floor((t-st.c0)/per);if(k>st.ck){st.ck=k;st.res=adsCode(p,st);st.n++}}}
const rxSpec={name:'4-20 mA receiver (ADS1115)',vmin:4.5,vmax:5.5,vabs:7,pull:4700,maxHz:400e3,group:'Chips and converters',pos:[300,300],evt:1,
 attrs:{addr:'0x48',src:'loop',ma:'12',pullups:'on'},
 state:()=>({cfg:0x8583,lo:0x8000,hi:0x7FFF,res:0,ptr:0,wb:[],rd:0,ss:null,c0:null,ck:-1,n:0}),
 links:()=>[['GND','LG']],   // the terminal's GND is the board's GND
 match:(p,a)=>a==rxAddr(p)?'x':null,
 start(p,st,rw,t){adsSync(p,st,t);st.wb=[];st.rd=0;st.rw=rw;return true},
 write(p,st,b,t){adsSync(p,st,t);st.wb.push(b);const w=st.wb;if(w.length==1){st.ptr=b&3;return true}
  if(w.length==3){const v=(w[1]<<8)|w[2],r=st.ptr;
   if(r==1){const per=1/ADS_DR[(v>>5)&7];st.cfg=v&0x7FFF;
    if(v&0x100){st.c0=null;if(v&0x8000)st.ss=t+per+25e-6}   // single-shot: OS = 1 starts one conversion (plus the 25 us wake-up)
    else{st.ss=null;st.c0=t+25e-6;st.ck=0}   // continuous: a conversion every 1 / rate
   }else if(r==2)st.lo=v;else if(r==3)st.hi=v;   // the conversion register is read-only
   st.wb=[0]}
  return true},
 read(p,st,ack,t){adsSync(p,st,t);const r=st.ptr;let v;
  if(r==0)v=st.res&0xFFFF;else if(r==1){const busy=(st.cfg&0x100)?st.ss!=null:true;v=(st.cfg&0x7FFF)|(busy?0:0x8000)}else if(r==2)v=st.lo;else v=st.hi;
  const b=(st.rd++&1)?v&255:(v>>8)&255;return b},
 stop(p,st,t){adsSync(p,st,t)},
 tick(p,st,t){const pw=devPower(p);if(!pw.on)return;adsSync(p,st,t);const ma=rxMa(p);
  if(ma>0&&ma<3.8&&(p.attrs||{}).src!='test'){if(st.lowT==null)st.lowT=t}else st.lowT=null;if(st.lowT!=null&&t-st.lowT>1)mwarn(p,st,'low','the loop current is '+ma.toFixed(2)+' mA, below 4 mA: a broken wire or an unpowered transmitter.')},
 moving:(p,st)=>false,
 ins:p=>`<span>I²C address (jumpers)</span>${svSel(p,'addr',[['0x48','48h (as delivered)'],['0x49','49h'],['0x4A','4Ah'],['0x4B','4Bh']],'0x48')}<span>current from</span>${svSel(p,'src',[['loop','the transmitter on IN'],['test','the test value below']],'loop')}`
  +numIn(p,'ma','test current',0,25,0.01,12,'mA')
  +`<span>GND, +5V, SDA, SCL to the board (5 V, I²C up to 400 kHz). The loop current goes into IN and out of the terminal's GND. ADS1115: write the config register (01h), e.g. C583h = start, AIN0 to GND, ±2.048 V, single-shot, 128 a second; when OS (bit 15) reads 1, read the conversion register (00h): about 1608 counts a mA (6430 at 4 mA, 32154 at 20 mA).</span>`,
 svg:(p,pw)=>{const st=devOf(p),id=p.id,on=pw&&pw.on,ma=rxMa(p);
  const con=(x,lab)=>`<rect x="${x}" y="-2" width="68" height="34" rx="2" fill="#1d1e21" stroke="#000"/><rect x="${x+6}" y="4" width="56" height="20" rx="1.5" fill="#2a2c30"/><rect x="${x+28}" y="-2" width="12" height="6" fill="#1d1e21"/>`
   +[0,1,2,3].map(i=>`<rect x="${x+11+i*15}" y="12" width="3" height="10" fill="#c9cdd2"/>`).join('');
  return `<defs><linearGradient id="rb${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2563d8"/><stop offset="1" stop-color="#1a48a8"/></linearGradient></defs>`
   +`<path d="M-14 -10h160l14 14v124l-14 14h-160l-14 -14v-124z" fill="url(#rb${id})" stroke="#0d2c63" stroke-width="1.4"/>`
   +con(-8,'IN')+con(82,'OUT')
   +['GND','+5V','SDA','SCL'].map((n,i)=>`<path d="M${i*20} 30v-30" stroke="#c9cdd2" stroke-width="2.2"/>`+svTxt(i*20,42,n,'#eaf2ff',5,'middle',1)).join('')
   +svTxt(120,42,'SCL SDA +5V GND','#eaf2ff',4.4,'middle',1)
   +`<rect x="2" y="54" width="46" height="13" fill="none" stroke="#eaf2ff" stroke-width=".9"/>`+svTxt(25,63,'ADS1115','#eaf2ff',6,'middle',1)+svTxt(25,74,'REV.A','#eaf2ff',4.6)
   +`<rect x="-8" y="82" width="38" height="11" fill="none" stroke="#eaf2ff" stroke-width=".9"/>`+svTxt(11,90,'INA196','#eaf2ff',5,'middle',1)
   +svChip(56,80,14,12,'','',false)+svChip(104,70,16,14,'','',false)+svSmd(56,100,10,5,'')+svSmd(72,100,10,5,'')+svSmd(100,92,10,5,'R05')+svSmd(86,70,8,4,'')
   +`<circle cx="70" cy="62" r="7" fill="#0e1319" stroke="#d9b45c" stroke-width="2.4"/>`
   +`<rect x="88" y="50" width="5" height="10" fill="#c9a75a"/><rect x="95" y="50" width="5" height="10" fill="#c9a75a"/>`+((p.attrs||{}).pullups!='off'?`<rect x="86" y="52" width="16" height="7" rx="1" fill="#1b1b1e"/>`:'')+svTxt(94,48,'PULL UP','#eaf2ff',3.8)
   +svTxt(138,92,'Address','#eaf2ff',4.4)+[0,1].map(i=>`<rect x="${130+i*7}" y="96" width="5" height="8" fill="#c9a75a"/>`).join('')+(rxAddr(p)!=0x48?`<rect x="128" y="97" width="16" height="6" rx="1" fill="#1b1b1e"/>`:'')
   // the green loop terminal (IN, GND) at the bottom left, the POWER LED
   +`<rect x="-12" y="108" width="44" height="24" rx="2" fill="#1fa152" stroke="#0d6a33"/>`+[0,20].map(x=>`<circle cx="${x}" cy="120" r="6" fill="#c9ced4" stroke="#7d858d" stroke-width=".8"/><path d="M${x-4} 120h8" stroke="#6b737b" stroke-width="1.6"/>`).join('')
   +`<path d="M0 132v8M20 132v8" stroke="#c9cdd2" stroke-width="2.2"/>`+svTxt(44,118,'4-20mA','#eaf2ff',4.8,'start',1)+svTxt(0,104,'IN','#eaf2ff',4.6)+svTxt(20,104,'GND','#eaf2ff',4.6)
   +svLed(124,124,on,'#ffcf3a')+svTxt(124,138,'POWER','#eaf2ff',4)
   +(run&&M&&on?svState(p,70,-14,ma.toFixed(2)+' mA · AIN0 '+(ma*RX_VMA).toFixed(3)+' V · '+(st.res|0)):'')},
 box:[-16,-24,178,172],pins:{GND:[0,0],VCC:[20,0],SDA:[40,0],SCL:[60,0],IN:[0,140],LG:[20,140]},cat:'4-20 mA receiver (INA196 + ADS1115, I²C)',wk:'board-4-20ma-receiver'};
regSensor('rx420',rxSpec);D.rx420.i2c=1;rxSpec.nobus=0;   // an I2C part with its own register handling (16-bit registers, the pointer stays)

// ---------- 12 V diaphragm pump (the "YX DC12V 385" pump in the user's photos: a 385-size motor can, white pump head with two barbs, black feet). It is
// a positive-displacement pump: it pushes water against a closed outlet until it stalls at its highest pressure, it primes itself, it can run dry for a
// while. Speed (and flow) follow the averaged voltage, so PWM on the MOSFET's gate sets the flow.
// CHECKED 18 Dec 2026 against the sellers' sheets for the R385 pump (no maker data sheet): 6-12 V DC; 0.5-0.7 A loaded at 12 V (0.23 A without water);
//   1.5-2 L/min open flow (1.6 L/min typical); 1-2.5 kg/cm² (about 2.5 bar at most); suction lift 2 m, head 3 m; 6 mm inside / 8.5 mm outside barbs;
//   liquid up to 80 °C. Assumed: no flow below 3 V, flow and pressure in proportion to (V - 3) / 9 (1 at 12 V); current 0.36 A + 0.11 A a bar at 12 V
//   plus (V - back-voltage) / 6 ohm while it speeds up (2 A at the start); it overheats above 15 V and burns out (like the DC motor).
regSensor('pump12',{name:'12 V diaphragm pump',vmin:0,vmax:99,group:'Motors and actuators',pos:[300,520],evt:1,
 attrs:{},
 state:()=>({t:null,vin:0,va:0,s:0,i:0,wph:0,wt:null}),
 amps:(p,st)=>['+','-',st.burnt?0:st.i],
 tick(p,st,t){if(st.t!=null&&t>st.t){const dt=t-st.t,ke=Math.exp(-dt/0.02);st.va=st.vin+(st.va-st.vin)*ke;   // the voltage that held since the last step
   const a=Math.abs(st.va),tgt=st.burnt||a<3?0:Math.min(1.4,(a-3)/9);st.s=tgt+(st.s-tgt)*Math.exp(-dt/0.12)}st.t=t;
  const v=loadV(p,st,'+','-','the pump needs about 0.5 A at 12 V');st.vin=v==null?0:Math.abs(v);
  const ws=wsStep(t),a=Math.abs(st.va),x=st.vin/12;
  st.i=st.burnt||a<0.1?0:st.s*(0.36+0.11*ws.P)*Math.min(1.4,a/12)+Math.max(0,a-12*st.s)/6;
  if(x>1.1&&x<=1.25)mwarn(p,st,'hi',fmtV(st.vin)+' V on a 12 V pump (6-12 V): it runs faster and hotter.');
  if(x>1.25)mwarn(p,st,'over',fmtV(st.vin)+' V on a 12 V pump: far above its 6-12 V its motor overheats and burns out.');
  if(M&&!st.burnt&&stress(st,'heat',x>1.25?x*x-1.56:0,t)>=52){partFail(p,st,'its motor burnt out after running at '+fmtV(st.vin)+' V (it is a 6-12 V pump): it no longer pumps.');st.s=0}
  if(st.vin>0.5&&st.vin<5.5)mwarn(p,st,'low','only '+fmtV(st.vin)+' V across it: below about 6 V the pump hardly moves water (it is a 6-12 V pump).');
  if(ws.P>2.3&&st.s>0.5)mwarn(p,st,'dead','it pushes against a closed outlet: the line is at '+ws.P.toFixed(1)+' bar, the motor is near stall and draws '+st.i.toFixed(2)+' A. Open the valve first, or stop the pump when the pressure rises.')},
 moving:(p,st)=>st.s>0.02||wsOf().q>0.01,
 ins:()=>`<span>A 12 V pump (6-12 V, about 0.5 A): switch it with an IRLZ44N MOSFET from a 12 V supply (+ of the pump to the supply's +, - to the MOSFET's D), with a diode across the pump. PWM on the gate sets its speed. It gives about 1.6 L/min with an open outlet and pushes up to about 2.5 bar against a closed one (then the motor nearly stalls). The water goes through the pressure transmitter's pipe and the solenoid valve into the float switch's tank, when those are in the circuit.</span>`,
 svg:(p)=>{const st=devOf(p),id=p.id,s=wsOf(),run1=run&&M&&st.s>0.02,ph=wPhase(st,s.q),tt=devNow(),j=run1?(Math.sin(tt*157)*0.9*st.s).toFixed(2):0;
  return `<defs><linearGradient id="pc${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f1f3f5"/><stop offset=".45" stop-color="#b9c0c7"/><stop offset="1" stop-color="#7d858d"/></linearGradient>`
   +`<linearGradient id="ph${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#dcd9cf"/></linearGradient></defs>`
   // the wires from the two tabs at the motor's end to the pins (red mark on +)
   +`<path d="M-14 -62C-30 -62 -6 -30 0 -3" fill="none" stroke="#c0281e" stroke-width="2.6"/><path d="M-14 -44C-24 -40 18 -26 20 -3" fill="none" stroke="#1b1b1b" stroke-width="2.6"/>`
   +`<g transform="translate(${j} 0)">`
   // the feet, the motor can with its end cap and tabs, the pump head with four screws and the two barbs
   +`<path d="M6 -26l-8 18h16l8 -18zM62 -26l-8 18h16l8 -18z" fill="#1d1e21"/><circle cx="6" cy="-12" r="2.4" fill="#555"/><circle cx="62" cy="-12" r="2.4" fill="#555"/>`
   +`<rect x="-12" y="-78" width="10" height="46" rx="3" fill="#d9c8a4" stroke="#9a8a66"/><rect x="-18" y="-66" width="7" height="5" fill="#c9a75a"/><rect x="-18" y="-48" width="7" height="5" fill="#c9a75a"/><circle cx="-14" cy="-69" r="2" fill="#d23b2e"/>`
   +`<rect x="-4" y="-82" width="78" height="54" rx="5" fill="url(#pc${id})" stroke="#6b737b"/><path d="M-4 -72h78M-4 -38h78" stroke="#8d949b" stroke-width=".8"/>`
   +svTxt(34,-60,'YX DC12V','#5a6068',5.6,'middle',1)+svTxt(34,-50,'385','#5a6068',5.6)
   +`<rect x="72" y="-86" width="16" height="62" rx="3" fill="url(#ph${id})" stroke="#b7b2a4"/><rect x="86" y="-92" width="40" height="74" rx="8" fill="url(#ph${id})" stroke="#b7b2a4"/>`
   +[[94,-86],[118,-86],[94,-24],[118,-24]].map(([x,y])=>`<circle cx="${x}" cy="${y}" r="3.2" fill="#c3c8ce" stroke="#6d757d" stroke-width=".6"/><path d="M${x-1.8} ${y}h3.6M${x} ${y-1.8}v3.6" stroke="#6d757d" stroke-width=".8"/>`).join('')
   +`<rect x="126" y="-72" width="22" height="10" rx="2" fill="url(#ph${id})" stroke="#b7b2a4"/><rect x="126" y="-46" width="22" height="10" rx="2" fill="url(#ph${id})" stroke="#b7b2a4"/>`
   +(run1?`<ellipse cx="106" cy="-55" rx="${(9+2*Math.sin(tt*90)*st.s).toFixed(1)}" ry="20" fill="none" stroke="#d4cfc1" stroke-width="1.4" opacity=".8"/>`:'')
   +`</g>`
   // clear tubes on the barbs: in (top, from the supply) and out (bottom, to the pressure line)
   +`<rect x="148" y="-71" width="38" height="8" rx="3" fill="#e9f1f7" stroke="#a9bccb"/><rect x="148" y="-45" width="38" height="8" rx="3" fill="#e9f1f7" stroke="#a9bccb"/>`
   +wTube(id,150,186,-67,5,run1||s.q>0.01,run1?s.qp:0,ph)+wTube(id,150,186,-41,5,run1||s.P>0.02,s.q,ph)
   +svTxt(192,-64,'in','#8b929c',5,'start')+svTxt(192,-38,'out','#8b929c',5,'start')
   +svTxt(0,-8,'+','#8b929c',6)+svTxt(20,-8,'-','#8b929c',6)
   +(run&&M?svState(p,60,-100,st.s>0.02?(s.qp>0?s.qp:s.q).toFixed(2)+' L/min · '+s.P.toFixed(2)+' bar · '+st.i.toFixed(2)+' A':'stopped'):'')},
 box:[-34,-112,236,116],pins:{'+':[0,0],'-':[20,0]},cat:'12 V diaphragm pump',wk:'board-diaphragm-pump'});

// ---------- 12 V solenoid valve, normally closed (the brass 1/2" valve in the user's photo: two male threads, a black coil with its label, two spade
// terminals). Power on the coil lifts the plunger; the water pressure then opens the diaphragm (pilot-operated): it needs some pressure to open.
// The coil has no polarity; switch it with a MOSFET and put a diode across it.
// CHECKED 18 Dec 2026 against the sellers' sheets for the 12 V 1/2" NC valves: 12 V DC, about 0.42 A (0.35-0.45 A); working pressure 0.02-0.8 MPa
//   (0.2-8 bar: "not a gravity-feed valve", it needs that pressure to open fully); opens in 0.15 s, closes in 0.3 s; about 3 L/min at 0.02 MPa, 12 L/min
//   at 0.1 MPa, 35 L/min at 0.8 MPa; 200,000 cycles; 6.3 mm spade terminals. Assumed: the coil is 28.6 ohm (12 V / 0.42 A), it pulls in from 9 V
//   (75 %) and drops out below 3 V (an averaged PWM voltage counts), it is fine up to 13.2 V and overheats above 15 V.
regSensor('valve12',{name:'12 V solenoid valve (NC)',vmin:0,vmax:99,group:'Motors and actuators',pos:[560,520],evt:1,
 attrs:{supply:'2'},
 state:()=>({t:null,vin:0,va:0,coil:false,i:0,wph:0,wt:null}),
 amps:(p,st)=>['T1','T2',st.burnt?0:st.i],
 tick(p,st,t){if(st.t!=null&&t>st.t){const dt=t-st.t;st.va=st.vin+(st.va-st.vin)*Math.exp(-dt/0.01)}st.t=t;
  const v=loadV(p,st,'T1','T2','the coil needs about 0.42 A at 12 V');st.vin=v==null?0:Math.abs(v);
  const a=st.va;st.i=st.burnt?0:a/28.6;const was=st.coil;st.coil=!st.burnt&&(a>=9||(was&&a>=3));
  if(was!==st.coil){ver++;rdraw()}
  const x=st.vin/12;if(x>1.1)mwarn(p,st,'over',fmtV(st.vin)+' V on a 12 V coil: it runs hot'+(x>1.25?' and burns out within a minute':'')+'.');
  if(M&&!st.burnt&&stress(st,'heat',x>1.25?x*x-1.56:0,t)>=52){partFail(p,st,'its coil burnt out after running at '+fmtV(st.vin)+' V (12 V coil): the valve stays closed.');st.coil=false}
  if(st.vin>2&&st.vin<9&&!st.coil)mwarn(p,st,'weak','only '+fmtV(st.vin)+' V on the coil: a 12 V valve pulls in from about 9 V. Use a 12 V supply.');
  const s=wsStep(t);if(s.lowP)mwarn(p,st,'press','the coil is on but there is only '+(pFirst('pump12')?s.P:sv(p,'supply',2)).toFixed(2)+' bar across the valve: this valve needs at least 0.2 bar (0.02 MPa) to open (it is not a gravity-feed valve). Start the pump, or use a direct-acting valve.')},
 moving:(p,st)=>wsOf().q>0.01||st.coil,
 ins:p=>numIn(p,'supply','pressure on the inlet without a pump (tap)',0,10,0.05,2,'bar')
  +`<span>A normally closed 12 V valve: the coil (about 0.42 A, no polarity) opens it. Switch it with an IRLZ44N MOSFET from a 12 V supply, with a diode across the coil. It opens in about 0.15 s and closes in 0.3 s, and only with at least 0.2 bar across it (from the pump, or the tap pressure set here when there is no pump). Flow arrow: in on the left.</span>`,
 svg:(p)=>{const st=devOf(p),id=p.id,s=wsOf(),pin=pFirst('pump12')?s.P:sv(p,'supply',2),wetIn=run&&M?pin>0.02:false,open=run&&M&&s.x>0.02,ph=wPhase(st,s.q);
  const thr=(x0)=>`<rect x="${x0}" y="-96" width="34" height="32" rx="3" fill="url(#vb${id})" stroke="#8a6a1c"/>`+Array.from({length:6},(_,i)=>`<path d="M${x0+4+i*5} -96v32" stroke="#8a6a1c" stroke-opacity=".6" stroke-width="1.2"/>`).join('');
  return `<defs><linearGradient id="vb${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f3dc8e"/><stop offset=".45" stop-color="#d1ab4c"/><stop offset="1" stop-color="#8f6d22"/></linearGradient></defs>`
   // the pipes on both sides: water in the inlet while there is pressure, through the valve while it is open
   +`<rect x="-56" y="-88" width="34" height="16" fill="#b8c2cc" stroke="#7d8790"/><rect x="150" y="-88" width="34" height="16" fill="#b8c2cc" stroke="#7d8790"/>`
   +wTube(id,-54,-22,-80,10,wetIn,open?s.q:0,ph)+wTube(id,150,182,-80,10,open,open?s.q:0,ph)
   +thr(-24)+thr(118)
   // the brass body, the bonnet with its four screws, the window on the plunger, the cast flow arrow
   +`<path d="M8 -104h112v48h-112z" fill="url(#vb${id})" stroke="#8a6a1c"/><path d="M34 -56h60v10h-60z" fill="url(#vb${id})" stroke="#8a6a1c"/>`
   +wTube(id,10,118,-80,8,wetIn,open?s.q:0,ph).replace(/opacity="\.9"/,'opacity=".45"')
   +`<path d="M40 -112h30m-6 -4l6 4l-6 4" fill="none" stroke="#7a5a14" stroke-width="2"/>`
   +[[30,-50],[98,-50]].map(([x,y])=>`<circle cx="${x}" cy="${y}" r="3.4" fill="#c3c8ce" stroke="#6d757d"/>`).join('')
   // the coil: black, with its label, and the plunger seen through a window (up while it is energised)
   +`<rect x="22" y="-46" width="84" height="40" rx="2" fill="#1b1c1f" stroke="#000"/><rect x="26" y="-42" width="36" height="32" rx="1" fill="#eceae4"/>`
   +svTxt(44,-34,'DC 12V','#3c4148',4.6,'middle',1)+svTxt(44,-26,'4.8W','#3c4148',4.2)+svTxt(44,-18,'N.C.','#3c4148',4.2)
   +`<rect x="72" y="-42" width="26" height="32" rx="2" fill="#2a2c30" stroke="#444"/><rect x="80" y="${st.coil&&run&&M?-40:-32}" width="10" height="20" rx="2" fill="#a9b0b7"/>`
   +(st.coil&&run&&M?`<rect x="20" y="-48" width="88" height="44" rx="4" fill="none" stroke="#7fe6ff" stroke-width="1.4" opacity=".7"/>`:'')
   // the two spade terminals to the pins
   +`<path d="M44 -6v6M84 -6v6" stroke="#c9ced4" stroke-width="5"/><path d="M44 0C44 -4 0 -6 0 -3M84 0C84 -4 20 -6 20 -3" fill="none" stroke="#c0281e" stroke-width="2.4"/>`
   +svTxt(-40,-62,'in','#8b929c',5)+svTxt(166,-62,'out','#8b929c',5)
   +(run&&M?svState(p,64,-124,(open?'open · '+s.q.toFixed(2)+' L/min':'closed')+(st.coil?' · coil on':'')+' · '+pin.toFixed(2)+' bar in'):'')},
 box:[-60,-136,248,140],pins:{T1:[0,0],T2:[20,0]},cat:'12 V solenoid valve (normally closed)',wk:'board-solenoid-valve'});

// ================= positioning axis =================
// ---------- incremental rotary encoder 600 P/R, A/B, NPN open collector (the 38 mm "3806-OPTI-600-AB-OC" in the user's photos: black body, silver
// flange, 6 mm steel shaft, side cable: red +V, black 0 V, green A, white B, bare shield). 600 pulses a turn on A and on B, 90° apart: 2400 edges a
// turn. Turning clockwise (seen from the shaft) A leads B. The outputs only pull low: A and B need pull-ups (the pin's own, or 1-10 k to 3.3 V).
// CHECKED 18 Dec 2026 against the label in the photos (5-24 V, wire colours) and the sellers' sheets for the 3806 600 P/R encoders: 5-24 V DC, up to
//   5000 r/min, 2-phase A/B 90° apart, NPN open-collector outputs. Assumed: works from 4.75 V, 30 V absolute; A leads B clockwise; the edges are
//   exact (no jitter). Its shaft turns with the DC motor's output shaft when there is a DC motor in the circuit (a coupling), or at a set speed.
const ENC={edges:2400,max:5000},ENCQ=[[0,0],[1,0],[1,1],[0,1]];
const encMot=p=>(p.attrs||{}).src!='hand'?pFirst('dcmotor'):null;
// the shaft's angle (degrees since the start) and speed: the DC motor's, or a shaft turned at the set speed
function encDeg(p,st){const m=encMot(p),t=devNow();if(m){const s=devOf(m);motAdvance(m,s,t);return{deg:s.deg||0,rpm:s.rpm||0}}
 const r=clamp(sv(p,'rpm',60),-6000,6000);if(st.ht!=null&&run&&M&&t>st.ht)st.hdeg+=r*6*(t-st.ht);st.ht=t;return{deg:st.hdeg,rpm:r}}
// the outputs follow the shaft exactly: one edge each time the angle passes the next of the 2400 steps; the next look is when the next step is due at
// the present speed (at most 2 ms later, so a change of speed is followed)
function encStep(p,st,tok){if(st.tok!==tok)return;if(!M||!run||!devPower(p).on){st.live=false;return}
 const a=encDeg(p,st),x=a.deg*ENC.edges/360,tgt=Math.round(x);
 if(tgt!==st.pos){const d=tgt>st.pos?1:-1;st.pos+=d;st.ph=(st.ph+d+4)&3}
 let dt;if(tgt!==st.pos)dt=20e-6;   // behind by more than one edge (a sudden jump): catch up
 else{const v=Math.min(Math.abs(a.rpm),ENC.max)/60*ENC.edges;if(v<0.5){st.live=false;return}   // nearly still: the tick starts it again
  const bnd=a.rpm>0?tgt+0.5:tgt-0.5;dt=Math.min((Math.abs(bnd-x)+1e-4)/v,0.002)}
 st.live=true;sAt(Math.max(1,dt*1e6),()=>encStep(p,st,tok))}
regSensor('enc600',{name:'Incremental encoder 600 P/R',vmin:4.75,vmax:24,vabs:30,evt:1,group:'Sensors',pos:[620,300],rhigh:10000,
 attrs:{src:'auto',rpm:'60'},
 state:()=>({pos:0,ph:0,tok:0,live:false,hdeg:0,ht:null}),
 drive:(p,st,pin)=>{if(pin!='A'&&pin!='B')return null;if(!devPower(p).on)return null;const q=ENCQ[st.ph&3];return (pin=='A'?q[0]:q[1])?null:0},   // open collector: low or let go
 tick(p,st,t){const pw=devPower(p);if(pw.gnd&&pw.v>0&&pw.v<4.75)mwarn(p,st,'low','its supply is '+fmtV(pw.v)+' V: it needs 5-24 V (red wire to 5 V, black to GND).');
  const a=encDeg(p,st);if(Math.abs(a.rpm)>ENC.max)mwarn(p,st,'fast',Math.abs(a.rpm).toFixed(0)+' r/min: above its 5000 r/min (its outputs cannot follow).');
  if(pw.on&&M&&run&&!st.live&&(Math.abs(a.rpm)>=0.0125||Math.round(a.deg*ENC.edges/360)!==st.pos))encStep(p,st,++st.tok);
  // an open-collector output on a pin without a pull-up floats (checked once the program has had 50 ms to set its pins up)
  if(pw.on&&M&&run&&t>0.05)for(const n of ['A','B']){const bp=brdPin(p.id+':'+n),s=bp&&S[bp];if(s&&s.m=='INPUT'&&!s.pd&&!netLevel(p.id+':'+n))mwarn(p,st,'pull'+n,n+' is an open-collector output: it only pulls low. Turn on the pull-up of '+bp+' (or add 1-10 k to 3.3 V), or the pin floats between the pulses.')}},
 act(p,st,a){if(a.startsWith('up:'))return;const d=a=='cw'?1:a=='ccw'?-1:0;if(!d)return;if(!M||!run){log(I2CD[p.type].name+': run the simulation first');return}
  if(encMot(p)){log(I2CD[p.type].name+': its shaft is coupled to the DC motor (set "shaft" to "turned at the speed below" to turn it by hand)');return}
  encDeg(p,st);st.hdeg+=d*0.6;encStep(p,st,++st.tok)},   // one pulse = 4 edges = 0.6°
 moving:(p,st)=>st.live,
 ins:p=>`<span>shaft</span>${svSel(p,'src',[['auto','coupled to the DC motor (when there is one)'],['hand','turned at the speed below']],'auto')}`+numIn(p,'rpm','speed (+ clockwise)',-6000,6000,1,60,'r/min')
  +`<button data-sact="cw" class="tb" style="padding:4px 10px">1 pulse clockwise</button><button data-sact="ccw" class="tb" style="padding:4px 10px">1 pulse back</button>`
  +`<span>Red to 5 V (5-24 V), black to GND, green (A) and white (B) to two pins with their pull-ups on: they are open-collector outputs that only pull low. 600 pulses a turn on each, 90° apart: count all edges of both (an STM32 timer in encoder mode, or pin interrupts) for 2400 counts a turn. Clockwise, A changes before B.</span>`,
 svg:(p,pw)=>{const st=devOf(p),id=p.id,on=pw&&pw.on&&run&&M,deg=st.pos*360/ENC.edges,th=deg*Math.PI/180,q=ENCQ[st.ph&3];
  const r=run&&M?encDeg(p,st).rpm:0;
  return `<defs><linearGradient id="eb${id}" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#0c0d0f"/><stop offset=".4" stop-color="#3a3c41"/><stop offset="1" stop-color="#0c0d0f"/></linearGradient>`
   +`<linearGradient id="es${id}" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#9aa1a8"/><stop offset=".45" stop-color="#f1f3f5"/><stop offset="1" stop-color="#8d949b"/></linearGradient></defs>`
   // the cable from the side gland: red, black, green, white to the pins
   +`<path d="M24 -46C10 -46 6 -30 30 -24" fill="none" stroke="#1d1e21" stroke-width="7" stroke-linecap="round"/>`
   +svWires(30,-24,[[0,'#d23b2e'],[20,'#1b1b1b'],[40,'#21a35a'],[60,'#eceae4']])
   // the body (black), the orange label band, the silver flange with its holes, the steel shaft with its flat (turning)
   +`<rect x="22" y="-140" width="92" height="104" rx="8" fill="url(#eb${id})" stroke="#000"/>`
   +`<rect x="22" y="-100" width="92" height="44" fill="#f3f1ec"/><rect x="22" y="-100" width="92" height="14" fill="#f07a1a"/>`
   +svTxt(68,-76,'ROTARY ENCODER','#1d1e21',6,'middle',1)+svTxt(68,-66,'3806-OPTI-600-AB-OC','#3c4148',4.2)+svTxt(68,-90,'600 P/R','#ffffff',5.4,'middle',1)
   +`<rect x="16" y="-150" width="104" height="14" rx="3" fill="url(#es${id})" stroke="#6b737b"/><rect x="40" y="-162" width="56" height="14" rx="3" fill="url(#es${id})" stroke="#6b737b"/>`
   +[30,106].map(x=>`<ellipse cx="${x}" cy="-143" rx="4" ry="2.2" fill="#3a3d42"/>`).join('')
   +`<rect x="60" y="-206" width="16" height="46" fill="url(#es${id})" stroke="#6b737b"/>`
   +`<rect x="${(68+5.5*Math.sin(th)-3).toFixed(1)}" y="-206" width="6" height="30" fill="#ffffff" opacity="${(0.25+0.5*Math.abs(Math.cos(th/2))).toFixed(2)}"/>`
   // a pointer disc on the shaft, seen from above at an angle: its mark goes round as the shaft turns
   +`<ellipse cx="68" cy="-212" rx="26" ry="9" fill="#d23b2e" stroke="#7a1a12"/><ellipse cx="68" cy="-214" rx="26" ry="9" fill="#ef4a3b" stroke="#7a1a12"/>`
   +`<circle cx="${(68+20*Math.cos(th-Math.PI/2)).toFixed(1)}" cy="${(-214+7*Math.sin(th-Math.PI/2)).toFixed(1)}" r="3" fill="#fff"/>`
   +svTag(0,-8,'+V')+svTag(20,-8,'0V')+svTag(40,-8,'A')+svTag(60,-8,'B')
   +(on?svState(p,68,-232,r.toFixed(0)+' r/min · '+(st.pos/4).toFixed(0)+' pulses · A'+q[0]+' B'+q[1]):'')},
 box:[-10,-246,140,250],pins:{VCC:[0,0],GND:[20,0],A:[40,0],B:[60,0]},cat:'Incremental encoder 600 P/R (A/B, open collector)',wk:'board-encoder-600'});

// ---------- lever limit switch (the miniature micro switch in the user's photos: black top, light-grey base, red actuator, a long steel hinge lever;
// terminals C, NO, NC; "1A 125VAC"). Snap action: at rest C is joined to NC; pressed past its operating point C jumps to NO. Wire it as an end stop
// with NC to a pin (pull-up on) and C to GND: the pin reads LOW in normal running and goes HIGH when the axis reaches the end - and also when the
// wire breaks, so a broken wire stops the machine too.
// CHECKED 18 Dec 2026: the photo's marking (1 A 125 V AC, C / NO / NC) and the hinge-lever subminiature switches of that size (Omron D2F-L: 3 A
//   125 V AC with silver contacts, hinge lever, snap action). Assumed: the contacts bounce for about 1.5 ms when they close (NC opens first, NO closes
//   0.6 ms later), it operates when the carriage is at its set position and releases 0.3 mm later; the lever can be pushed 2 mm further (overtravel).
//   Its carriage moves with the DC motor through a lead screw (8 mm a turn) when there is a DC motor in the circuit.
const lsMot=p=>!['hand','lift'].includes((p.attrs||{}).src)?pFirst('dcmotor'):null;
function lsDist(p){const a=p.attrs||{};if(a.src=='lift'){const d=liftFloorDist(a.lift||'',+(a.floor||0));return d==null?null:d-1.5}   // a lift floor switch: pressed while the car's cam is within 1.5 mm of its floor (lift.js)
 const m=lsMot(p);if(!m)return null;const s=devOf(m);motAdvance(m,s,devNow());const tr=(s.deg||0)/360*sv(p,'lead',8);
 return sv(p,'dist',30)+((p.attrs||{}).side=='fwd'?-tr:tr)}   // mm between the carriage and the lever's operating point
function lsSet(p,st,down){if(st.prs===down)return;st.prs=down;const t0=!!M&&run;
 if(!t0){st.nc=!down;st.no=down;ver++;rdraw();return}
 const tok=++st.tok,sw=(k,v)=>()=>{if(st.tok!==tok)return;st[k]=v;ver++;if(M&&M.setPin)M.setPin()};
 if(down){sw('nc',false)();sAt(600,sw('no',true));sAt(900,sw('no',false));sAt(1200,sw('no',true));sAt(1700,sw('no',false));sAt(1900,sw('no',true))}
 else{sw('no',false)();sAt(600,sw('nc',true));sAt(950,sw('nc',false));sAt(1300,sw('nc',true))}
 ver++;rdraw()}
regSensor('limitsw',{name:'Limit switch (lever)',vmin:0,vmax:99,group:'Buttons and inputs',pos:[520,140],evt:1,
 attrs:{src:'auto',dist:'30',side:'rev',lead:'8'},
 state:()=>({prs:false,nc:true,no:false,tok:0,hand:false,d:null}),
 links:p=>{const st=devOf(p),L=[];if(st.nc)L.push(['C','NC']);if(st.no)L.push(['C','NO']);return L},
 tick(p,st,t){const d=lsDist(p);st.d=d;const car=d!=null&&(st.prs?d<=0.3:d<=0);lsSet(p,st,st.hand||car);
  if(d!=null&&d<-2)mwarn(p,st,'crash','the carriage ran '+(-d).toFixed(1)+' mm past the switch\'s operating point (the lever allows 2 mm): it pushes against the switch body. Stop the motor as soon as the switch operates.')},
 act(p,st,a){if(a=='press'){st.hand=true}else if(a=='up:press'||a=='release'){st.hand=false}else if(a=='toggle')st.hand=!st.hand;else return;
  const d=lsDist(p);lsSet(p,st,st.hand||(d!=null&&d<=0))},
 moving:(p,st)=>{const m=lsMot(p);return !!m&&Math.abs(devOf(m).rpm||0)>0.05},
 ins:p=>`<button data-sact="toggle" class="tb" style="padding:4px 10px">Press / let go</button><span>carriage</span>${svSel(p,'src',[['auto','moved by the DC motor (when there is one)'],['hand','only by hand (the button, or the lever)'],['lift','pressed by a lift car at a floor']],'auto')}`
  +((p.attrs||{}).src=='lift'?`<span>lift</span>${svSel(p,'lift',[['','the first lift'],...parts.filter(q=>q.type=='lift').map(q=>[q.id,q.id])],'')}<span>floor</span>${svSel(p,'floor',[0,1,2,3,4,5,6,7].map(k=>[String(k),k?'floor '+k:'ground floor (G)']),'0')}`:'')
  +numIn(p,'dist','carriage distance at the start',-2,500,0.5,30,'mm')+`<span>it comes closer while the motor turns</span>${svSel(p,'side',[['rev','backwards (a home switch)'],['fwd','forwards (an end switch)']],'rev')}`+numIn(p,'lead','lead screw',1,50,0.5,8,'mm a turn')
  +`<span>C (common), NO (closed while pressed), NC (closed at rest). End stop: C to GND, NC to a pin with its pull-up on: LOW while running, HIGH at the end or when a wire breaks. The contacts bounce for about 1.5 ms: debounce, or act on the first edge and ignore the rest. Rated 1 A at 125 V AC.</span>`,
 svg:(p)=>{const st=devOf(p),id=p.id,d=st.d!=null&&run&&M?st.d:(lsMot(p)?sv(p,'dist',30):null),pr=st.prs;
  const fl=st.hand?1:d==null?0:clamp((2-d)/4,0,1),ang=-12+12*Math.max(fl,st.prs?0.5:0);   // the lever: 12° up when free, operating at half travel
  const cx=Math.min(d==null?99:d,60);
  let s=``
   // the three pins, the grey base and the black top with "1A 125VAC", the red actuator, the hinge lever
   +[0,20,40].map(x=>`<rect x="${x-2}" y="-12" width="4" height="12" fill="#c9a75a"/>`).join('')
   +`<rect x="-10" y="-28" width="60" height="18" rx="1.5" fill="#d9dadc" stroke="#8a8f97"/><circle cx="0" cy="-19" r="4" fill="#eef0f2" stroke="#9aa0a8"/><circle cx="40" cy="-19" r="4" fill="#eef0f2" stroke="#9aa0a8"/><rect x="16" y="-23" width="8" height="6" fill="#bfc3c8"/>`
   +`<rect x="-10" y="-56" width="60" height="28" rx="1.5" fill="#2a2b2f" stroke="#111"/>`+svTxt(20,-38,'1A 125VAC','#9aa0a8',4.6)+svTxt(-4,-30,'C','#9aa0a8',4.2)+svTxt(20,-30,'NO','#9aa0a8',4.2)+svTxt(42,-30,'NC','#9aa0a8',4.2)
   +`<rect x="30" y="${-63+(pr?3:0)}" width="9" height="8" rx="1.5" fill="#d8262a"/>`
   +`<g transform="rotate(${ang.toFixed(1)} -8 -58)"><path d="M-8 -60h72" stroke="#7d858d" stroke-width="3.2" stroke-linecap="round"/><path d="M-8 -60.8h72" stroke="#e6e9ec" stroke-width="1.2" stroke-linecap="round"/></g>`;
  // the carriage with its ramp (cam), on its rail, moving towards the lever
  if(d!=null&&(p.attrs||{}).src!='lift'){const x0=64+Math.max(-2,cx)*1.6,yb=-64+Math.min(4,Math.max(0,(2-d)))*1.6;
   s+=`<path d="M62 -104h${Math.max(60,cx*1.6+120)}" stroke="#8a929b" stroke-width="3"/>`
    +`<path d="M${x0.toFixed(1)} ${(yb-16).toFixed(1)}l-10 10v6h60v-30h-50z" fill="#f0b429" stroke="#a87710"/><rect x="${(x0+8).toFixed(1)}" y="${(yb-38).toFixed(1)}" width="30" height="10" rx="2" fill="#5a6068"/>`
    +(d>60?svTag(x0+60,yb-20,d.toFixed(0)+' mm','start'):'')}
  return s+(run&&M?svState(p,20,-118,(pr?'pressed: C-NO':'free: C-NC')+(d!=null?' · '+d.toFixed(1)+' mm':'')):'')},
 box:[-16,-130,200,134],pins:{C:[0,0],NO:[20,0],NC:[40,0]},cat:'Limit switch (lever micro switch, C / NO / NC)',wk:'board-limit-switch'});

// ---------- BTS7960 motor driver board (IBT-2 / HW-039 in the user's photos: two BTS7960B half bridges on a heatsink, a 74HC244 buffer for the inputs,
// a 330 uF 50 V capacitor, the 4-pole terminal B+ B- M+ M-, the 8-pin header RPWM LPWM R_EN L_EN R_IS L_IS VCC GND). Each half bridge drives one motor
// terminal: R_EN high enables the right one (M+), RPWM high connects M+ to B+, low to B- (GND); L_EN / LPWM the same for M-. RPWM PWM with LPWM low =
// forward at that duty; LPWM PWM with RPWM low = reverse; both low (or both high) = brake; EN low = that output is off (the motor coasts).
// R_IS / L_IS: each high side's current / 8500 into a resistor to GND on the board: a voltage for an ADC pin.
// CHECKED 18 Dec 2026 against the BTS7960 data sheet (Infineon, rev 1.1): VS operating 5.5-27.5 V, absolute maximum 45 V; logic inputs -0.3 to 5.3 V;
//   under-voltage shut down below 4.0-5.4 V (output off), back on at 5.5 V; over-voltage lock out from 27.5-30 V: the low side off and the high side
//   on (in a bridge both terminals at B+: the motor brakes); current limitation 43 A typ.; path resistance 16 milliohm; PWM up to 25 kHz; current sense
//   ratio kILIS = IL / IIS = 8500. The board: GND of the header and B- are the same; the 74HC244's inputs are pulled down (no VCC = all off).
//   Assumed: 1 k from each IS pin to GND (the board's schematic shows 1 k there; some boards differ), so R_IS / L_IS = motor current / 8.5 A a volt;
//   over-voltage lock out at 28 V; with VCC at 5 V a 3.3 V input is not a guaranteed high for the 74HC244 (0.7 x VCC = 3.5 V) - it works on most
//   boards, the simulator warns once and goes on.
function btsSide(p,ok,en,inp,vs){if(!ok)return null;if(vs>28)return vs;if(lvl(p.id+':'+en)!==1)return null;return lvl(p.id+':'+inp)===1?vs:0}
function bts(p){const st=devOf(p),vs=supV(p,'B+','B-',true),vcc=supV(p,'VCC','GND',true),uv=st.uvOff?vs>=5.5:vs>=5.4;st.uvOff=!uv;
 const ok=!st.burnt&&vcc>=2&&vs>0&&uv;return{vs,vcc,ok,R:btsSide(p,ok,'R_EN','RPWM',vs),L:btsSide(p,ok,'L_EN','LPWM',vs)}}
// the load on M+ / M-: a DC motor or a pump wired across the two terminals
function btsLoad(p){const f=netCache().f,a=f(p.id+':M+'),b=f(p.id+':M-');
 for(const q of parts){const d=I2CD[q.type];if(!d||!d.amps||q.id==p.id)continue;const r=d.amps(q,devOf(q));if(!r)continue;const x=f(q.id+':'+r[0]),y=f(q.id+':'+r[1]);if((x===a&&y===b)||(x===b&&y===a))return {q,i:Math.abs(r[2]||0)}}return null}
regSensor('bts7960',{name:'BTS7960 motor driver (IBT-2)',vmin:0,vmax:99,group:'Motors and actuators',pos:[300,300],
 attrs:{},
 state:()=>({uvOff:false,rise:{},isR:0,isL:0}),
 links:()=>[['GND','B-']],
 vout:(p,pin)=>{if(pin!='M+'&&pin!='M-')return null;const o=bts(p);return pin=='M+'?o.R:o.L},
 // R_IS / L_IS: worked out in the tick (each PWM edge steps the parts), so reading them never asks the nets again (they are asked while the nets are made)
 avolt(p,pin){if(pin!='R_IS'&&pin!='L_IS')return null;const st=devOf(p);return pin=='R_IS'?st.isR||0:st.isL||0},
 analog(p,pin){const v=this.avolt(p,pin);return v==null?null:clamp(Math.round(v/3.3*4095),0,4095)},
 rs:(p,pin)=>pin=='R_IS'||pin=='L_IS'?1000:null,
 tick(p,st,t){if(!M)return;const o=bts(p),drv=['RPWM','LPWM','R_EN','L_EN'].some(n=>gpioOn(p.id+':'+n));
  // the current sense outputs: the high side that drives, while the other side's low side is on (the current flows through the motor)
  const Ld=btsLoad(p),is=(hs,ls)=>o.ok&&hs!=null&&hs>0&&ls===0&&Ld?Ld.i/8500*1000:0,iR=is(o.R,o.L),iL=is(o.L,o.R);
  if(iR!==st.isR||iL!==st.isL){st.isR=iR;st.isL=iL;drvDirty()}
  if(o.vs>45&&!st.burnt)partFail(p,st,fmtV(o.vs)+' V on B+, above the BTS7960\'s 45 V absolute maximum: both half bridges are destroyed.');
  else if(o.vs>28)mwarn(p,st,'ov',fmtV(o.vs)+' V on B+, above 27.5 V: the BTS7960s lock out (over-voltage) and switch both high sides on, so the motor brakes. Use a 6-27 V supply.');
  if(drv&&o.vs<5.4)mwarn(p,st,'uv',o.vs>0?'only '+fmtV(o.vs)+' V on B+: below about 5.5 V the BTS7960s switch off (under-voltage).':'no motor supply on B+ / B-: the outputs stay off.');
  if(drv&&o.vcc<2)mwarn(p,st,'vcc','VCC (header pin 7) has no supply: the 74HC244 on the board is off and its pull-downs keep both half bridges off. Wire VCC to 5 V (or 3.3 V).');
  if(drv&&o.vcc>=4.5&&['RPWM','LPWM','R_EN','L_EN'].some(n=>gpioOn(p.id+':'+n)&&lvl(p.id+':'+n)===1))mwarn(p,st,'vih','VCC is '+fmtV(o.vcc)+' V and the inputs come from 3.3 V pins: the 74HC244 needs 0.7 x VCC = '+(0.7*o.vcc).toFixed(1)+' V for a sure high. It works on most boards; for a margin power VCC from 3.3 V.');
  // the PWM rate on the inputs, from their rising edges (each edge reaches here: pin changes step the parts)
  for(const n of ['RPWM','LPWM','R_EN','L_EN']){const v=lvl(p.id+':'+n)===1,r=st.rise[n]||(st.rise[n]={hi:false,t:null});
   if(v&&!r.hi){if(r.t!=null&&t>r.t){const f=1/(t-r.t);if(f>25500)mwarn(p,st,'pwm'+n,n+' switches at about '+(f/1000).toFixed(0)+' kHz: the BTS7960 is made for PWM up to 25 kHz (above, it heats up from switching).')}r.t=t}r.hi=v}},
 moving:(p,st)=>{const L=btsLoad(p);return !!L&&L.i>0.01},
 ins:()=>`<span>B+ / B- from a 6-27 V supply (B- is the board's GND), the motor on M+ / M-. VCC to 5 V (or 3.3 V), GND to the board's GND. R_EN and L_EN high (or both to VCC) to enable; PWM on RPWM with LPWM low runs forwards, PWM on LPWM with RPWM low backwards; both low brakes. PWM up to 25 kHz. R_IS / L_IS give the current of the side that drives: about 0.118 V an ampere (1 k on the board): read it with an ADC pin while that side's PWM is high. In a fault an IS pin can rise to about 4.5 V: protect a 3.3 V ADC pin with a resistor.</span>`,
 svg:(p)=>{const st=devOf(p),id=p.id,o=run&&M?bts(p):{ok:false,R:null,L:null,vs:0},L=run&&M?btsLoad(p):null,i=L?L.i:0;
  const dir=o.R!=null&&o.L!=null?(o.R>o.L?'fwd':o.L>o.R?'rev':'brake'):'off',ms=L&&L.q.type=='dcmotor'?devOf(L.q):null,duty=ms&&o.vs>0?Math.min(1,Math.abs(ms.va||0)/o.vs):null;
  const chip=(x)=>`<rect x="${x}" y="54" width="44" height="40" rx="1" fill="#1d1e21" stroke="#000"/><rect x="${x+4}" y="46" width="36" height="10" fill="#c9ced4"/>`+svTxt(x+22,72,'BTS7960B','#c4c8d0',4.6,'middle',1)
   +Array.from({length:7},(_,k)=>`<rect x="${x+4+k*5.4}" y="94" width="2.6" height="10" fill="#c9ced4"/>`).join('')+(i>0.05?`<rect x="${x}" y="54" width="44" height="40" rx="1" fill="#ff7a45" opacity="${Math.min(0.35,i/10).toFixed(2)}"/>`:'');
  return `<defs><linearGradient id="bt${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2a6ad8"/><stop offset="1" stop-color="#1c4fae"/></linearGradient></defs>`
   +`<path d="M-4 -2h164l12 12v162l-12 12h-164l-12 -12v-162z" fill="url(#bt${id})" stroke="#0d2c63" stroke-width="1.4"/>`
   +[[4,10],[152,10],[160,116]].map(([x,y])=>`<circle cx="${x}" cy="${y}" r="7" fill="#f3f1ea"/><circle cx="${x}" cy="${y}" r="4.2" fill="#14161a"/>`).join('')
   // the capacitor, the green terminal (B+ B- M+ M-), "IBT_2"
   +`<circle cx="28" cy="22" r="17" fill="#1d1e21" stroke="#000"/><path d="M28 5a17 17 0 0 1 17 17h-34a17 17 0 0 1 17 -17z" fill="#c9ced4" opacity=".55"/>`+svTxt(28,26,'330','#c9ced4',5.2,'middle',1)
   +svTerm(50,2,4,20,26)+['B+','B-','M+','M-'].map((n,k)=>svTxt(60+k*20,38,n,'#eaf2ff',5.2,'middle',1)).join('')
   +`<path d="M60 2V-2M80 2V-2M100 2V-2M120 2V-2" stroke="#c9cdd2" stroke-width="2.4"/>`
   +svTxt(150,46,'IBT_2','#eaf2ff',8,'middle',1)
   // the two half bridges, the 74HC244, the resistor row, the header with its table
   +chip(30)+chip(84)+`<rect x="134" y="62" width="26" height="36" rx="1" fill="#1d1e21"/>`+svTxt(147,82,'HC244','#9aa0a8',4)
   +Array.from({length:8},(_,k)=>svSmd(34+k*11,118,8,5,'')).join('')
   +`<rect x="-6" y="132" width="170" height="40" rx="2" fill="none" stroke="#eaf2ff" stroke-width=".7"/>`
   +['RPWM','LPWM','R_EN','L_EN','R_IS','L_IS','VCC','GND'].map((n,k)=>`<path d="M${k*20} 180v-16" stroke="#c9cdd2" stroke-width="2.4"/><rect x="${k*20-4}" y="160" width="8" height="8" fill="#141414"/>`+svTxt(k*20,152,n,'#eaf2ff',4.6,'middle',1)+svTxt(k*20,143,''+(k+1),'#cfe0ff',4)).join('')
   // which way the motor is driven: arrows on the motor terminals
   +(run&&M&&dir!='off'?`<path d="${dir=='fwd'?'M100 -14h20l-4 -4m4 4l-4 4':dir=='rev'?'M120 -14h-20l4 -4m-4 4l4 4':'M100 -14h20'}" fill="none" stroke="${dir=='brake'?'#ffb020':'#7dffb0'}" stroke-width="2"/>`:'')
   +(run&&M?svState(p,80,-24,o.ok?(dir=='fwd'?'forward':dir=='rev'?'reverse':dir=='brake'?'brake':'off (coast)')+(duty!=null&&(dir=='fwd'||dir=='rev')?' '+Math.round(duty*100)+' %':'')+' · '+i.toFixed(2)+' A':'off'):'')},
 box:[-18,-36,194,222],pins:{'B+':[60,0],'B-':[80,0],'M+':[100,0],'M-':[120,0],RPWM:[0,180],LPWM:[20,180],R_EN:[40,180],L_EN:[60,180],R_IS:[80,180],L_IS:[100,180],VCC:[120,180],GND:[140,180]},
 cat:'BTS7960 43 A motor driver (IBT-2)',wk:'board-bts7960'});

// ================= energy monitor =================
// ---------- SSR-40DA solid-state relay (DC control 3-32 V, AC load 24-380 V, 40 A, zero-cross). The input (3 +, 4 -) lights the LED and, through an
// optocoupler, fires a triac pair on the load side (1, 2) at the next zero crossing of the mains; it turns off when the current next passes zero. It
// needs AC: on a DC load the triac never turns off once on. Here its load side switches the AC load of the energy meter (or a lamp of its own).
// CHECKED 18 Dec 2026 against the sellers' sheets for the SSR-40DA: control 3-32 V DC (trigger current about 7.5 mA at 12 V, 12 mA at most), load
//   24-380 V AC, 40 A, zero-cross control, off-state leakage 2 mA at most, on-state drop 1.5-1.6 V. Assumed: on from 3 V, off below 1.5 V (one maker's
//   sheet: 2.8 V / 1.5 V), 36 V on the input destroys it; 50 Hz mains unless the energy meter says otherwise; no photo was sent, so the case is the
//   usual white one with the four screw terminals.
const acHz=()=>{const z=pFirst('pzem004t');return z?clamp(sv(z,'hz',50),45,65):50};
function ssrDc(p){const a=netVolt(p.id+':L1'),b=netVolt(p.id+':L2');return !!((a&&!a.gpio)||(b&&!b.gpio))}
regSensor('ssr40da',{name:'Solid-state relay SSR-40DA',vmin:0,vmax:99,group:'Motors and actuators',pos:[560,300],evt:1,
 attrs:{watts:'60'},
 state:()=>({cmd:false,on:false,tok:0,vin:0,latch:false}),
 links:p=>devOf(p).on?[['L1','L2']]:[],
 tick(p,st,t){if(st.latch&&!ssrDc(p)){st.latch=false;st.on=st.cmd;ver++;if(M&&M.setPin)M.setPin()}   // the DC supply is gone: the triac lets go
  const a=netVolt(p.id+':IN+'),b=netVolt(p.id+':IN-'),v=a&&b?a.v-b.v:0;st.vin=v;
  if(v>36&&!st.burnt)partFail(p,st,fmtV(v)+' V on its input, above 32 V: the input circuit is destroyed.');
  if(v<-1)mwarn(p,st,'rev','its input is the wrong way round (3 is +, 4 is -): it stays off.');
  const cmd=!st.burnt&&(st.cmd?v>1.5:v>=3);
  if(v>1.5&&v<3&&!st.cmd)mwarn(p,st,'weak','only '+fmtV(v)+' V on its input: it needs at least 3 V to switch on.');
  if(cmd===st.cmd)return;st.cmd=cmd;ver++;rdraw();
  if(!cmd&&st.on&&ssrDc(p)){st.latch=true;mwarn(p,st,'dc','its load side is on a DC supply: a triac only turns off when the current passes zero, which DC never does, so it stays on. An SSR-40DA is for AC loads; switch DC with a MOSFET (or a DC SSR, "DD").');return}
  const half=0.5/acHz(),tn=Math.ceil((t+1e-9)/half)*half,tok=++st.tok;   // the next zero crossing
  if(!M||!run){st.on=cmd;return}
  sAt(Math.max(1,(tn-t)*1e6),()=>{if(st.tok===tok){st.on=cmd;st.latch=false}})},
 moving:(p,st)=>false,
 ins:p=>numIn(p,'watts','lamp on terminals 1-2 (when there is no energy meter)',0,4000,1,60,'W')
  +`<span>Input: 3 (+) to a pin (or a 5-12 V signal), 4 (-) to GND: 3-32 V turns it on (the red LED lights). From a 3.3 V pin it is just above its 3 V minimum: fine for a test; a transistor and 5 V give a margin. Load side 1, 2: in series with an AC load (24-380 V AC, here the mains load of the energy meter). It switches at the next zero crossing (within 10 ms at 50 Hz) and only works on AC: on DC it never turns off.</span>`,
 svg:(p)=>{const st=devOf(p),id=p.id,on=run&&M&&st.on,led=run&&M&&st.cmd,z=pFirst('pzem004t'),W=z?sv(z,'watts',1000):sv(p,'watts',60);
  const scr=(x,y,n)=>`<rect x="${x-13}" y="${y-13}" width="26" height="26" rx="2" fill="#dcdad3" stroke="#9a978d"/><circle cx="${x}" cy="${y}" r="8.5" fill="#c9ced4" stroke="#7d858d"/><path d="M${x-5} ${y}h10M${x} ${y-5}v10" stroke="#6b737b" stroke-width="1.6"/>`+svTxt(x+(x<40?18:-18),y+3,n,'#3c4148',7,'middle',1);
  let s=`<rect x="-24" y="-118" width="128" height="112" rx="4" fill="#f4f3ef" stroke="#9a978d" stroke-width="1.4"/><rect x="-18" y="-112" width="116" height="100" rx="3" fill="none" stroke="#d6d3c9"/>`
   +scr(0,-96,'1')+scr(80,-96,'2')+scr(0,-30,'3+')+scr(80,-30,'4-')
   +svTxt(40,-78,'SOLID STATE RELAY','#3c4148',4.4,'middle',1)+svTxt(40,-64,'SSR-40 DA','#1d1e21',9,'middle',1)
   +svTxt(40,-54,'INPUT 3-32VDC','#3c4148',4)+svTxt(40,-46,'OUTPUT 24-380VAC','#3c4148',4)
   +`<path d="M24 -38h7l3 -5l4 10l4 -10l3 5h7" fill="none" stroke="#3c4148" stroke-width=".9"/>`
   +`<circle cx="40" cy="-24" r="3.6" fill="${led?'#ff3b30':'#6a2a26'}"/>`+(led?`<circle cx="40" cy="-24" r="9" fill="#ff3b30" opacity=".35"/>`:'')
   +`<path d="M0 -17v17M80 -17v17" stroke="#c9cdd2" stroke-width="2.4"/>`
   // the AC side: the mains (left) on terminal 1, from terminal 2 to the load and back on the neutral; the lamp lights while the SSR conducts
   // (with an energy meter in the circuit its load is the meter's, drawn there: the lamp here is then dashed)
   +`<path d="M-29 -150H0V-109M80 -109V-150H109" fill="none" stroke="#7a4a24" stroke-width="2.6"/><path d="M131 -150H146V-176H-40V-161" fill="none" stroke="#1d5fd6" stroke-width="2.6"/>`
   +`<circle cx="-40" cy="-150" r="11" fill="#f4f3ef" stroke="#7d858d"/>`+svTxt(-40,-146,'~','#3c4148',10,'middle',1)+svTxt(-40,-128,'230 V','#8b929c',5)
   +(on&&!z?`<circle cx="120" cy="-152" r="22" fill="#ffd34a" opacity=".35"/>`:'')
   +`<circle cx="120" cy="-152" r="11" fill="${on&&!z?'#ffe27a':'#ecebe6'}" stroke="#9a978d"${z?' stroke-dasharray="3 2"':''}/><rect x="115" y="-142" width="10" height="7" rx="1.5" fill="#a9b0b7"/>`
   +`<path d="M115 -146l2 -7l2 4l2 -4l2 4l2 -4l-0 7" fill="none" stroke="#8a6a1c" stroke-width="1.1"/>`;
  return s+(run&&M?svState(p,40,-186,(on?'on':'off')+(st.latch?' (held on: DC)':'')+' · '+(on?W+' W load':'0 A')):'')},
 box:[-58,-200,192,204],pins:{L1:[0,-109],L2:[80,-109],'IN+':[0,0],'IN-':[80,0]},cat:'Solid-state relay SSR-40DA (DC in, AC out)',wk:'board-ssr-40da'});

// ---------- PZEM-004T v3.0 energy meter (100 A version with its current transformer: the green board in the user's photos, TTL connector 5V RX TX GND
// with two optocouplers, the yellow X2 capacitor, the 470 uF capacitor, the screw terminal for the mains and the CT). It measures a single-phase AC
// load: voltage, current, power, energy, frequency, power factor, and answers over Modbus RTU on its TTL port (9600 baud 8N1, address 01h).
// Its measuring side runs from the mains it measures: without 80-260 V on its voltage terminals it does not answer. Here the mains and the load are set
// in its inspector; an SSR-40DA in the circuit switches that load.
// Registers (input, function 04h): 0000h voltage (0.1 V), 0001h-0002h current (0.001 A, low word first), 0003h-0004h power (0.1 W, low word first),
//   0005h-0006h energy (1 Wh, low word first), 0007h frequency (0.1 Hz), 0008h power factor (0.01), 0009h alarm (FFFFh = power above the threshold).
//   Holding (03h read, 06h write): 0001h power alarm threshold (1 W), 0002h Modbus address (0001h-00F7h). 42h resets the energy. Address F8h is the
//   general address (one meter on the line). Errors: 81h-C2h with 01h illegal function, 02h illegal address, 03h illegal data. CRC-16 (Modbus).
// CHECKED 18 Dec 2026 against the PZEM-004T V3.0 user manual (Peacefair): 80-260 V (0.1 V), 0-100 A with the CT (starting current 0.02 A, 0.001 A),
//   0-23 kW (0.1 W), 0-9999.99 kWh (1 Wh), 45-65 Hz (0.1 Hz), PF 0.00-1.00; register map and functions as above; 9600 baud 8N1. Assumed: the default
//   alarm threshold 23000 W (the 100 A version's range); it answers 10 ms after a request (a frame ends after 3.5 character times of silence); with
//   the 100 A CT currents below 0.02 A read 0 (so an SSR's 2 mA leakage reads 0); the readings have no error.
const PZ={baud:9600,minV:80,maxV:260};
function mbCrc(b){let c=0xFFFF;for(const x of b){c^=x;for(let i=0;i<8;i++)c=c&1?(c>>1)^0xA001:c>>1}return c}
const mbFrame=b=>{const c=mbCrc(b);return b.concat([c&255,c>>8])};
function pzLoadOn(){const r=pFirst('ssr40da');return r?devOf(r).on:true}
function pzRead(p,st){const V=Math.max(0,sv(p,'volts',230)),W=Math.max(0,sv(p,'watts',1000)),pf=clamp(sv(p,'pf',1),0.01,1),on=pzLoadOn()&&V>=PZ.minV;
 let I=on?W/(V*pf):0;if(I<0.02)I=0;if(I>100)I=100;const P=on?Math.min(W,23000):0;return{V:Math.min(V,PZ.maxV),I,P,f:clamp(sv(p,'hz',50),45,65),pf:on&&I>0?pf:0}}
function pzRegs(p,st){const r=pzRead(p,st),cur=Math.round(r.I*1000),pw=Math.round(r.P*10),e=Math.floor(st.e);
 return [Math.round(r.V*10),cur&0xFFFF,cur>>>16,pw&0xFFFF,pw>>>16,e&0xFFFF,e>>>16,Math.round(r.f*10),Math.round(r.pf*100),r.P>st.thr?0xFFFF:0]}
function pzFrame(p,st){const b=st.rx;st.rx=[];if(st.bad){st.bad=false;return}if(b.length<4)return;const c=mbCrc(b.slice(0,-2));if(((b[b.length-1]<<8)|b[b.length-2])!==c){st.crcErr++;return}
 const a=b[0],fn=b[1];if(a!==st.addr&&a!==0xF8)return;
 const ex=code=>mbFrame([a,fn|0x80,code]),u16=i=>(b[i]<<8)|b[i+1];let out;
 if(fn==4||fn==3){if(b.length!=8)return;const s=u16(2),n=u16(4);
  if(fn==4){if(n<1||n>10||s+n>10)out=ex(2);else{const R=pzRegs(p,st);out=[a,4,2*n];for(let i=s;i<s+n;i++)out.push(R[i]>>8,R[i]&255);out=mbFrame(out)}}
  else{const H=[null,st.thr,st.addr];if(n<1||s<1||s+n>3)out=ex(2);else{out=[a,3,2*n];for(let i=s;i<s+n;i++)out.push(H[i]>>8,H[i]&255);out=mbFrame(out)}}}
 else if(fn==6){if(b.length!=8)return;const r=u16(2),v=u16(4);
  if(r==1){st.thr=v;out=mbFrame(b.slice(0,6))}else if(r==2){if(v<1||v>0xF7)out=ex(3);else{out=mbFrame(b.slice(0,6));st.addr=v}}else out=ex(2)}
 else if(fn==0x42){if(b.length!=4)return;st.e=0;out=mbFrame([a,0x42])}
 else out=ex(1);
 st.req++;sAt(10000,()=>{st.tx++;partSerial(p,st,'TX',out,PZ.baud)})}
regSensor('pzem004t',{name:'PZEM-004T energy meter',vmin:4.5,vmax:5.5,vabs:6,evt:1,group:'Sensors',pos:[300,320],serPin:'RX',
 attrs:{volts:'230',hz:'50',watts:'1000',pf:'1.00',load:'heater'},
 state:()=>({rx:[],ftok:0,bad:false,e:0,t:null,addr:1,thr:23000,req:0,tx:0,crcErr:0,dph:0}),
 serOn:(p,st)=>devPower(p).on&&sv(p,'volts',230)>=PZ.minV,
 serBaud:()=>PZ.baud,serFmt:()=>'8N1',
 serIn(p,st,v,bad){if(bad)st.bad=true;st.rx.push(v&255);if(st.rx.length>64)st.rx.shift();const tok=++st.ftok;sAt(3650,()=>{if(st.ftok===tok)pzFrame(p,st)})},
 tick(p,st,t){const r=pzRead(p,st);if(st.t!=null&&t>st.t)st.e+=r.P*(t-st.t)/3600;st.t=t;
  const V=sv(p,'volts',230);if(V>0&&V<PZ.minV)mwarn(p,st,'acv','only '+V+' V on its voltage terminals: its measuring side runs from the mains it measures (80-260 V), so it does not answer.');
  if(V>PZ.maxV)mwarn(p,st,'acv2',V+' V is above its 80-260 V range.');
  if(sv(p,'watts',1000)/(Math.max(1,V)*clamp(sv(p,'pf',1),0.01,1))>100)mwarn(p,st,'i','the load draws more than the 100 A the current transformer is made for.')},
 moving:(p,st)=>pzRead(p,st).I>0,
 ins:p=>numIn(p,'volts','mains voltage',0,300,0.1,230,'V')+numIn(p,'hz','frequency',45,65,0.1,50,'Hz')+numIn(p,'watts','load',0,30000,1,1000,'W')+numIn(p,'pf','power factor',0.01,1,0.01,1,'')
  +`<span>load</span>${svSel(p,'load',[['heater','heater'],['lamp','lamp'],['motor','motor']],'heater')}<span>energy so far: ${(devOf(p).e/1000).toFixed(3)} kWh (the program can reset it, 42h)</span>`
  +`<span>TTL side: 5V (VCC) and GND from the board, its TX to the board's RX pin and its RX to the board's TX pin (9600 baud 8N1). Modbus RTU, address 01h (or F8h): read input registers 0000h-0009h with function 04h, e.g. 01 04 00 00 00 0A 70 0D. The mains side here is set above; an SSR-40DA in the circuit switches the load. Mains is dangerous: on a real board only the TTL side is safe to touch.</span>`,
 svg:(p,pw)=>{const st=devOf(p),id=p.id,on=pw&&pw.on,r=pzRead(p,st),act=run&&M&&on&&r.I>0,a=p.attrs||{},tt=devNow();
  if(act){const dt=st.dt0==null?0:Math.max(0,Math.min(0.5,tt-st.dt0));st.dph=(st.dph+dt*Math.max(8,Math.min(60,r.I*6)))%16}st.dt0=act?tt:null;
  const L=a.load||'heater';
  let s=`<defs><linearGradient id="pz${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2fae4f"/><stop offset="1" stop-color="#1d8a3a"/></linearGradient></defs>`
   +`<rect x="12" y="-14" width="230" height="96" rx="4" fill="url(#pz${id})" stroke="#0d5a24" stroke-width="1.4"/>`
   +[[20,-6],[234,-6],[20,74],[234,74]].map(([x,y])=>`<circle cx="${x}" cy="${y}" r="4" fill="#f3f1ea"/><circle cx="${x}" cy="${y}" r="2.2" fill="#14161a"/>`).join('')
   // the white TTL connector with its pins (5V RX TX GND), the two optocouplers
   +`<rect x="-2" y="-8" width="22" height="76" rx="2" fill="#f3f1ea" stroke="#b8b4a6"/>`+['5V','RX','TX','GND'].map((n,i)=>`<path d="M0 ${i*20}H10" stroke="#c9cdd2" stroke-width="2.4"/>`+svTxt(30,i*20+2,n,'#eafbe9',5,'start',1)).join('')
   +[10,40].map(y=>`<rect x="62" y="${y}" width="22" height="16" rx="1.5" fill="#f2e6cf" stroke="#b8a27a"/>`).join('')
   +`<rect x="64" y="-6" width="12" height="8" rx="1" fill="#e2a72a"/><rect x="80" y="-6" width="12" height="8" rx="1" fill="#e2a72a"/>`
   // the 470 uF capacitor, the Q.C. sticker, the crystal, the yellow X2 capacitor, the resistor, the green screw terminal
   +`<circle cx="112" cy="4" r="13" fill="#1d1e21"/><circle cx="112" cy="4" r="9" fill="#c9ced4" opacity=".55"/>`+svTxt(112,4,'470','#1d1e21',4.6,'middle',1)
   +`<circle cx="116" cy="44" r="17" fill="#2fb84a" stroke="#18732c"/>`+svTxt(116,42,'Q.C.','#0a2a12',5.4,'middle',1)+svTxt(116,51,'Passed','#0a2a12',5,'middle',1)
   +`<rect x="92" y="64" width="18" height="7" rx="3.5" fill="#c9ced4"/>`
   +`<rect x="140" y="-8" width="56" height="64" rx="3" fill="#f4d23a" stroke="#c2a114"/>`+svTxt(168,20,'X2 0.47uF','#6b5a0a',4.6,'middle',1)+svTxt(168,30,'275VAC','#6b5a0a',4.6)
   +`<rect x="200" y="18" width="20" height="6" rx="3" fill="#d9b48a" stroke="#8a6a44" stroke-width=".6"/>`
   +svTerm(222,-6,1,18,80).replace(/<circle[^>]*\/><path[^>]*\/>/,'')+[2,22,42,62].map(y=>`<circle cx="231" cy="${y}" r="6" fill="#c9ced4" stroke="#7d858d" stroke-width=".8"/><path d="M227 ${y}h8" stroke="#6b737b" stroke-width="1.6"/>`).join('')
   +svTxt(40,78,'PZEM-004T-100A(V3.0)','#eafbe9',5,'start',1);
  // the mains (top right), its live wire through the current transformer to the load and back on the neutral; the voltage taps and the CT's two wires
  // go down to the screw terminal. Dots move along the live wire while current flows.
  s+=`<path d="M402 -44H262V-59" fill="none" stroke="#7a4a24" stroke-width="2.4"/><path d="M262 -59V-80H424V-44" fill="none" stroke="#1d5fd6" stroke-width="2.4"/>`
   +`<circle cx="413" cy="-44" r="11" fill="#f4f3ef" stroke="#7d858d"/>`+svTxt(413,-40,'~','#3c4148',10,'middle',1)+svTxt(413,-24,sv(p,'volts',230)+' V','#8b929c',5.4)
   +`<path d="M372 -44V42H231M424 -44V62H231" fill="none" stroke="#7a4a24" stroke-width="1.8"/><path d="M424 -33V62" stroke="#1d5fd6" stroke-width="1.8"/>`
   +`<path d="M326 -30V2H231M334 -30V22H231" fill="none" stroke="#1d1e21" stroke-width="2"/>`
   +`<ellipse cx="330" cy="-44" rx="9" ry="15" fill="none" stroke="#2a2b2f" stroke-width="7"/>`+svTxt(346,-58,'CT','#8b929c',5,'start')
   +(act?Array.from({length:8},(_,k)=>{const x=400-((k*17+st.dph*4)%136);return `<circle cx="${x.toFixed(1)}" cy="-44" r="1.9" fill="#ffd34a"/>`}).join(''):'');
  // the load: a heater, a lamp or a motor, glowing / turning while it is on
  const lx=262,ly=-62,lit=act;
  if(L=='lamp')s+=`<circle cx="${lx}" cy="${ly}" r="11" fill="${lit?'#ffe27a':'#e8e6df'}" stroke="#9a978d"/>`+(lit?`<circle cx="${lx}" cy="${ly}" r="20" fill="#ffd34a" opacity=".35"/>`:'');
  else if(L=='motor')s+=`<circle cx="${lx}" cy="${ly}" r="12" fill="#9aa1a8" stroke="#5b6168"/>`+(lit?`<path d="M${lx} ${ly}l${(8*Math.cos(tt*20)).toFixed(1)} ${(8*Math.sin(tt*20)).toFixed(1)}" stroke="#2a2b2f" stroke-width="2.4"/>`:`<path d="M${lx} ${ly}h8" stroke="#2a2b2f" stroke-width="2.4"/>`);
  else s+=`<rect x="${lx-12}" y="${ly-10}" width="24" height="20" rx="2" fill="#5a6068" stroke="#2a2b2f"/><path d="M${lx-8} ${ly-6}v12M${lx-3} ${ly-6}v12M${lx+2} ${ly-6}v12M${lx+7} ${ly-6}v12" stroke="${lit?'#ff6a2a':'#8a929b'}" stroke-width="2"/>`;
  return s+(run&&M&&on?svState(p,200,-92,r.V.toFixed(1)+' V · '+r.I.toFixed(3)+' A · '+r.P.toFixed(1)+' W · '+(st.e/1000).toFixed(3)+' kWh'):'')},
 box:[-8,-104,446,194],pins:{VCC:[0,0],RX:[0,20],TX:[0,40],GND:[0,60]},cat:'PZEM-004T v3.0 energy meter (Modbus RTU)',wk:'board-pzem-004t'});
