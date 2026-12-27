// ===== Parts group 3 (17 Dec 2026), from the PinForge parts list, chosen as three projects (the user: parts that work together, industrial,
// easy for a fresher to wire):
//   conveyor sorting line: E18-D80NK photoelectric switch, LJ12A3-4-Z/BX inductive sensor + PC817 4-channel optocoupler board, emergency stop,
//     24 V tower light (switched by IRLZ44N MOSFETs);
//   heater temperature control: MAX31865 + PT100 probe, 12 V cartridge heater, IRLZ44N MOSFET;
//   motor health monitoring: ACS712 current sensor, ADXL345 accelerometer (with the DC motor and the L298N already in the simulator).
// Drawn after the user's photos of the real parts (no maker logos). Each part says at its top what was checked against which document and what is assumed.

// a green screw terminal block: n cells side by side from (x, y), each w wide and h high, screws on top
const svTerm=(x,y,n,w,h)=>{let s=`<rect x="${x}" y="${y}" width="${n*w}" height="${h}" rx="2" fill="#1fa152" stroke="#0d6a33" stroke-width="1"/><rect x="${x}" y="${y}" width="${n*w}" height="${h*0.28}" rx="2" fill="#2bbd63"/>`;
 for(let i=0;i<n;i++){const cx=x+w*(i+0.5),cy=y+h*0.52;s+=`<circle cx="${cx}" cy="${cy}" r="${Math.min(w,h)*0.3}" fill="#c9ced4" stroke="#7d858d" stroke-width=".8"/><path d="M${cx-Math.min(w,h)*0.2} ${cy}h${Math.min(w,h)*0.4}" stroke="#6b737b" stroke-width="1.6"/>`}
 return s};
// the coloured wires of a sensor cable, from the cable end at (x0, y0) to the pins on y = 0
const svWires=(x0,y0,list)=>list.map(([x,col])=>`<path d="M${x0} ${y0}C${x0} ${(y0*0.45).toFixed(1)} ${x} ${(y0*0.5).toFixed(1)} ${x} -3" fill="none" stroke="#111" stroke-width="4.2" stroke-linecap="round"/><path d="M${x0} ${y0}C${x0} ${(y0*0.45).toFixed(1)} ${x} ${(y0*0.5).toFixed(1)} ${x} -3" fill="none" stroke="${col}" stroke-width="3" stroke-linecap="round"/>`).join('');
const svState=(p,x,y,s)=>'<!--~-->'+upright(p,x,y,pill(x,y,s));   // its own layer (draw.js): it changes more often than the part   // a readout pill that stays upright
// the board pin (not a supply pin) on the net of a part's pin through plain wires, if any: whatever mode the pin is in
function brdPin(node){const f=netf(true),r=f(node);let pin=null;for(const m of netMembers(f).get(r)||[])if(m.startsWith(BID+':')){const l=base(m.slice(BID.length+1));if(l=='GND'||l=='5V'||l=='3V3')return null;pin=pin||l}return pin}   // null too when the net is a supply or GND (a closed switch, a MOSFET that is on)

// a level that a net is held at through resistors (a pull-down on a MOSFET gate, a gate resistor from a pin): what is directly on the net counts first,
// else the sources behind the resistors that touch it, weighted by 1/R. null = floating.
function netLevel(node){const g=netf(true),r=g(node),dir=netVolt(node);
 // netVolt works on the net with resistors merged: only trust it when nothing but plain wires joins node to the source
 let direct=null;for(const m of netMembers(g).get(r)||[]){
  if(m.startsWith(BID+':')){const l=base(m.slice(BID.length+1));if(l=='GND')direct={v:0};else if(l=='5V')direct={v:5};else if(l=='3V3')direct={v:3.3};
   else{const s=S[l];if(s&&s.m=='OUTPUT'&&!s.od){const lv=(PWMON[l]&&s.pl!=null)?s.pl:s.pw!=null?(s.pw>0?1:0):s.o;direct={v:lv?3.3:0,gpio:l}}}}
  else{const i=m.lastIndexOf(':'),t=part(m.slice(0,i)),d=t&&I2CD[t.type],pin=m.slice(i+1);if(d&&d.vout){const x=d.vout(t,pin);if(x!=null)direct={v:x,src:t.id}}else if(d&&d.rail){const x=d.rail(t,pin);if(x>0)direct={v:x,src:t.id}}}
  if(direct&&!direct.gpio)break}
 if(direct)return direct;
 let a=0,b=0;for(const t of parts){if(t.type!='res')continue;const R=Math.max(1,+(t.attrs||{}).value||220),e1=g(t.id+':1'),e2=g(t.id+':2');
  const other=e1===r?t.id+':2':e2===r?t.id+':1':null;if(!other)continue;const v=netVolt(other);if(!v)continue;a+=1/R;b+=v.v/R}
 return a?{v:b/a,weak:1}:null}

// ---------- IRLZ44N logic-level N-channel MOSFET, TO-220 (Infineon / International Rectifier IRLZ44NPbF data sheet).
// G D S from the left, the tab is the drain. It conducts drain to source while the gate is far enough above the source: a low-side switch for a load
// (load between the supply's + and D, S to the supply's −, the gate from a pin). A pin's PWM switches it at the same rate.
// CHECKED 17 Dec 2026 against the IRLZ44NPbF data sheet: V(BR)DSS 55 V; ID 47 A (TC 25 °C, with a heatsink); VGS ±16 V absolute; VGS(th) 1.0-2.0 V;
//   RDS(on) 0.022 ohm at VGS 10 V, 0.025 ohm at 5 V, 0.035 ohm at 4 V. Assumed: fully on from VGS = 2.5 V for the loads of these projects (a few amperes;
//   at 3.3 V its RDS(on) is a few tens of milliohms, as the data sheet's output curves show), partly on (and hot) between 1.5 and 2.5 V.
//   Not modelled: the body diode, switching losses, its own heating. The user's photo shows an IRFZ44N, the standard-level twin (VGS(th) 2-4 V, RDS(on)
//   given only at 10 V): from a 3.3 V pin that one barely conducts. The inspector says so.
const MOSV={on:2.5,part:1.5,vgs:16,vds:55};
regSensor('irlz44n',{name:'IRLZ44N MOSFET',vmin:0,vmax:99,group:'Motors and actuators',pos:[360,320],
 attrs:{},
 state:()=>({on:false,vgs:null,dead:false}),
 links:p=>{const st=devOf(p);return st.on&&!st.burnt?[['D','S']]:[]},
 tick(p,st,t){const g=netLevel(p.id+':G'),s=netVolt(p.id+':S'),was=st.on;
  st.vgs=g&&s?g.v-s.v:null;
  if(g&&!s&&!st.on)mwarn(p,st,'src','S (source) is not connected to a supply\'s − or to GND: the MOSFET has no reference and cannot switch. Wire S to the − of the load\'s supply (and that − to the board\'s GND).');
  if(!g&&(netVolt(p.id+':D')||s))mwarn(p,st,'float','the gate (G) is floating: nothing drives it, so the MOSFET may switch by itself. Drive G from a pin, and add a 10 k resistor from G to S so it is off while the pin is not yet an output.');
  if(st.vgs!=null&&Math.abs(st.vgs)>MOSV.vgs&&!st.burnt)partFail(p,st,fmtV(Math.abs(st.vgs))+' V between gate and source, above its ±'+MOSV.vgs+' V absolute maximum: the gate oxide breaks down.');
  const on=!st.burnt&&st.vgs!=null&&st.vgs>=MOSV.on;
  if(st.vgs!=null&&st.vgs>=MOSV.part&&st.vgs<MOSV.on)mwarn(p,st,'part','VGS is only '+st.vgs.toFixed(1)+' V: the IRLZ44N is only partly on (it starts at 1-2 V) and would get hot under load. Drive the gate from a 3.3 V or 5 V pin.');
  if(!on){const d=netVolt(p.id+':D');if(d&&s&&d.v-s.v>MOSV.vds&&!st.burnt)partFail(p,st,fmtV(d.v-s.v)+' V from drain to source, above its '+MOSV.vds+' V rating: it breaks down.')}
  st.on=on;if(on!==was){ver++;if(M&&M.setPin)M.setPin();rdraw()}},
 ins:p=>`<span>A logic-level N-channel MOSFET used as a low-side switch. Wire the load between its supply's + and D, S to the supply's − (and that − to the board's GND), G to a pin. Pin high (3.3 V or more on the gate): D connects to S and the load runs; pin low: off. PWM on the pin sets the average power (a heater, a lamp, a pump). Add a 10 k resistor from G to S so it stays off while the program starts. 55 V and ±16 V on the gate at most. Buy the IRLZ44N (L = logic level): the IRFZ44N looks the same but needs about 10 V on the gate.</span>`,
 svg:(p)=>{const st=devOf(p),on=run&&st.on;
  return `<defs><linearGradient id="mt${p.id}" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#8d949b"/><stop offset=".45" stop-color="#e3e7eb"/><stop offset="1" stop-color="#9aa1a8"/></linearGradient></defs>`
   // the legs: wide where they leave the body, then narrow
   +[0,20,40].map(x=>`<path d="M${x-3} -22h6v7l-1.6 3v12h-2.8v-12l-1.6 -3z" fill="url(#mt${p.id})" stroke="#6b737b" stroke-width=".5"/>`).join('')
   // the tab (the drain) with its hole, then the black body
   +`<path d="M-4 -88h48v28h-48z" fill="url(#mt${p.id})" stroke="#6b737b" stroke-width=".8"/><circle cx="20" cy="-75" r="6.5" fill="#20242a" stroke="#6b737b"/>`
   +`<rect x="-4" y="-62" width="48" height="41" rx="1.5" fill="#1b1c20" stroke="#000"/><rect x="-2" y="-60" width="44" height="2" fill="#2a2c31"/>`
   +svTxt(20,-46,'IRLZ44N','#e6e8ec',7.4,'middle',1)+svTxt(20,-37,'N-MOSFET 55V','#9aa0a8',4.4)
   +svTxt(0,-26,'G','#c9ced4',5.2)+svTxt(20,-26,'D','#c9ced4',5.2)+svTxt(40,-26,'S','#c9ced4',5.2)
   +(on?svState(p,20,-96,'ON · D-S closed'):run&&st.vgs!=null?svState(p,20,-96,'off · VGS '+st.vgs.toFixed(1)+' V'):'')},
 box:[-8,-102,56,106],pins:{G:[0,0],D:[20,0],S:[40,0]},cat:'IRLZ44N logic-level MOSFET (TO-220)',wk:'board-irlz44n'});

// ---------- 12 V 40 W cartridge heater (the ceramic cartridge of 3D-printer hot ends: a 6 mm steel tube, two red silicone leads), here clamped in a small
// aluminium block with the PT100 probe of a MAX31865 board. Resistance = V² / P = 12² / 40 = 3.6 ohm, so 3.3 A at 12 V: far more than a pin gives;
// switch it with a MOSFET (PWM for the average power). The block heats as C dT/dt = P - (T - Tambient) / Rth.
// CHECKED 17 Dec 2026: the seller's figures (12 V, 40 W, 6 x 20 mm, 1 m leads) give 3.6 ohm and 3.33 A. Assumed (no maker data sheet): the block's heat
//   capacity C = 12 J/K and its loss to the air Rth = 8 K/W (a 20 g aluminium block in still air: 40 W would take it to about 345 °C, the time constant is
//   about 100 s); the heater burns out (opens) above 450 °C, and runs hot but survives up to 10 % over its voltage.
const HEAT={C:12,Rth:8,burn:450};
const heatR=p=>{const v=sv(p,'volts',12),w=Math.max(1,sv(p,'watts',40));return v*v/w};
regSensor('heater',{name:'Cartridge heater 12 V 40 W',vmin:0,vmax:99,group:'Motors and actuators',pos:[420,300],
 attrs:{volts:'12',watts:'40',ambient:'25'},
 state:()=>({T:null,t:null,v:0,i:0,P:0}),
 amps:(p,st)=>['H1','H2',st.burnt?0:st.i],
 tick(p,st,t){const amb=sv(p,'ambient',25);if(st.T==null)st.T=amb;
  // the block cools or heats with the power of the last interval (the voltage holds between two steps: PWM edges are steps)
  if(st.t!=null&&t>st.t){const dt=t-st.t,tau=HEAT.Rth*HEAT.C,Tinf=amb+st.P*HEAT.Rth;st.T=Tinf+(st.T-Tinf)*Math.exp(-dt/tau)}st.t=t;
  const a=netVolt(p.id+':H1'),b=netVolt(p.id+':H2');let v=0;
  const bp=brdPin(p.id+':H1')||brdPin(p.id+':H2');if(bp)mwarn(p,st,'gpio','a lead is wired straight to a pin ('+bp+'): a pin gives about 20 mA, the heater needs '+(sv(p,'volts',12)/heatR(p)).toFixed(1)+' A. Switch it with a MOSFET (IRLZ44N) from a 12 V supply.');
  if(a&&b&&!bp&&!a.gpio&&!b.gpio)v=a.v-b.v;
  if(st.burnt)v=0;const R=heatR(p),rated=sv(p,'volts',12);st.v=v;st.i=v/R;st.P=v*v/R;
  if(Math.abs(v)>rated*1.1)mwarn(p,st,'over',fmtV(Math.abs(v))+' V on a '+rated+' V heater: it gives '+(st.P|0)+' W instead of '+sv(p,'watts',40)+' W and overheats; well above its voltage it burns out.');
  if(st.T>HEAT.burn&&!st.burnt){partFail(p,st,'the block reached '+(st.T|0)+' °C: the heater wire burnt through (open). Control the power with the temperature reading.');st.P=0;st.i=0}},
 ins:p=>numIn(p,'ambient','room temperature',-20,50,1,25,'°C')+`<span>A 12 V 40 W heater (3.6 ohm, 3.3 A at 12 V) in a small aluminium block. Switch it with a MOSFET from a 12 V supply; PWM on the MOSFET's gate sets the average power. The block heats up with a time constant of about 100 s: full power takes it from 25 °C to 100 °C in about 30 s and on to about 345 °C, so the program must control it from a temperature reading (a MAX31865 with its PT100 probe in the block). Above 450 °C it burns out.</span>`,
 svg:(p)=>{const st=devOf(p),T=st.T==null?sv(p,'ambient',25):st.T,id=p.id,hot=Math.max(0,Math.min(1,(T-60)/240)),glow=Math.max(0,Math.min(1,(T-330)/120));
  const steel=hot>0?`rgb(${178-40*hot|0},${182-70*hot|0},${188-60*hot|0})`:'#b6bcc3';
  return `<defs><linearGradient id="ht${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#eef1f4"/><stop offset=".4" stop-color="${steel}"/><stop offset="1" stop-color="#7d848c"/></linearGradient>`
   +`<linearGradient id="hs${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff5a4a"/><stop offset=".5" stop-color="#e0281c"/><stop offset="1" stop-color="#a8170f"/></linearGradient></defs>`
   // the two red leads, curling down to the pins
   +`<path d="M30 -72C66 -74 74 -46 44 -36S2 -26 0 -3" fill="none" stroke="#b5170f" stroke-width="3.6"/><path d="M30 -67C58 -68 64 -50 46 -42S20 -24 20 -3" fill="none" stroke="#e0281c" stroke-width="3.6"/>`
   // the steel tube (rounded end on the left) and the red silicone sleeve
   +`<rect x="-60" y="-78" width="62" height="16" rx="7" fill="url(#ht${id})" stroke="#6b737b" stroke-width=".8"/>`
   +(glow>0?`<rect x="-60" y="-78" width="62" height="16" rx="7" fill="#ff4a1c" opacity="${(0.75*glow).toFixed(2)}"/>`:'')
   +`<path d="M-2 -78h30l4 3v10l-4 3h-30z" fill="url(#hs${id})" stroke="#8d140c" stroke-width=".8"/><path d="M8 -77v14M18 -77v14" stroke="#ff8a80" stroke-opacity=".4"/>`
   // heat above it while it is hot
   +(T>60?`<g fill="none" stroke="#ff7a45" stroke-width="1.4" opacity="${(0.25+0.6*hot).toFixed(2)}"><path d="M-48 -84q4 -6 0 -12t0 -12"/><path d="M-30 -84q4 -6 0 -12t0 -12"/><path d="M-12 -84q4 -6 0 -12t0 -12"/></g>`:'')
   +svTxt(0,-8,'H1','#8b9299',5)+svTxt(20,-8,'H2','#8b9299',5)
   +(run||st.T!=null?svState(p,-28,-90,(T).toFixed(0)+' °C'+(run?' · '+Math.abs(st.i).toFixed(2)+' A':'')):'')},
 box:[-64,-106,128,110],pins:{H1:[0,0],H2:[20,0]},cat:'Cartridge heater 12 V 40 W',wk:'board-cartridge-heater'});

// ---------- MAX31865 RTD-to-digital converter board (the purple breakout: 3.3 V regulator, 430 ohm 0.1 % reference for a PT100, jumpers for 2 / 3 / 4-wire
// probes) with a PT100 probe. SPI (modes 1 and 3, up to 5 MHz), CS active low, DRDY active low. Registers (read address / write address = + 80h):
//   00h configuration (D7 VBIAS, D6 auto conversion, D5 1-shot, D4 3-wire, D3:D2 fault-detection cycle, D1 fault status clear, D0 50 Hz filter),
//   01h-02h RTD result (15 bits, D0 of 02h = fault), 03h-04h high fault threshold (FFFFh), 05h-06h low fault threshold (0000h), 07h fault status.
// The RTD's resistance follows Callendar-Van Dusen; the result is R(RTD) x 2^15 / R(REF).
// CHECKED 17 Dec 2026 against the MAX31865 data sheet (Maxim 19-6478): VDD 3.0-3.6 V, absolute -0.3 to +4.0 V (the board's regulator: VIN 3-5 V);
//   register addresses and power-on values as above; auto conversions every 16.7 ms (60 Hz filter) / 20 ms (50 Hz), 1-shot 52 ms / 62.5 ms (the minimum
//   times; the maximum is about 5 % longer); VBIAS start-up 10 ms max (note 4: 10.5 time constants of the input RC network, the maximum worked out
//   for a 10 k reference and 0.1 uF), a 1-shot needs VBIAS settled first; DRDY low when a result is ready, high again
//   after the RTD registers are read; multi-byte transfers increment the address while CS stays low, invalid addresses read FFh; fault status D7 result
//   >= high threshold (open RTD), D6 <= low threshold (short), D5 REFIN- > 0.85 x VBIAS (open, found by a fault-detection cycle); CVD A = 3.90830e-3,
//   B = -5.775e-7, C = -4.18301e-12 below 0 °C. Assumed: lead resistance 0.1 ohm per lead (a 1 m probe cable), the board's 430 ohm reference is exact,
//   a fault-detection cycle takes 0.6 ms; the analog front end has no noise. The probe sits in the heater's block when the circuit has a heater.
const RTD={A:3.9083e-3,B:-5.775e-7,C:-4.18301e-12,R0:100,lead:0.1};
// the board's filter across the RTD inputs: 100 nF for a PT100 board (the data sheet's application circuit), 10 nF with a PT1000's 4.3 k reference
const rtdTau=p=>{const rr=sv(p,'rref',430);return rr*(rr<1000?100e-9:10e-9)};
const ptR=T=>RTD.R0*(1+RTD.A*T+RTD.B*T*T+(T<0?RTD.C*(T-100)*T*T*T:0));
// the probe's temperature: in the heater's block if there is a heater (src auto), else the value set in the inspector
function rtdT(p){const a=p.attrs||{};if(a.src!='slider'){const h=parts.find(t=>t.type=='heater');if(h){const s=devOf(h);return s.T==null?sv(h,'ambient',25):s.T}}return sv(p,'temperature',25)}
function rtdConvert(p,st){const r=st.r,wires=+((p.attrs||{}).wires||3),cfg3=!!(r[0]&0x10),T=rtdT(p);
 let R=ptR(T);if(wires==2||(wires==3&&!cfg3))R+=2*RTD.lead;if(wires==4&&cfg3)R+=RTD.lead;   // what the leads add: nothing when wired and set as 3- or 4-wire
 let code;if((p.attrs||{}).probe=='open')code=0x7FFF;else if((p.attrs||{}).probe=='short')code=0;else code=clamp(Math.round(R*32768/Math.max(1,sv(p,'rref',430))),0,0x7FFF);
 if(st.settle)code=Math.round(code*st.settle);   // VBIAS switched on too shortly before a 1-shot: the input filter has not settled (reads low)
 const hi=((r[3]<<8)|r[4])>>1,lo=((r[5]<<8)|r[6])>>1;let f=r[7]&0x3C;if(code>=hi)f|=0x80;if(code<=lo)f|=0x40;r[7]=f;
 r[1]=(code>>7)&0xFF;r[2]=((code<<1)&0xFE)|(f?1:0);st.drdy=0;st.convs++;drvDirty()}
function rtdSched(p,st){const r=st.r,tok=++st.ctok;if(!M)return;
 if((r[0]&0xC0)==0xC0){const per=(r[0]&1)?20000:16700,go=()=>{if(st.ctok!==tok)return;rtdConvert(p,st);sAt(per,go)};sAt(per,go)}}
regSpi('max31865',{name:'MAX31865 + PT100',vmin:3.0,vmax:5.5,vabs:6.5,group:'Sensors',pos:[300,300],drives:1,
 attrs:{src:'auto',temperature:'25',wires:'3',probe:'ok',rref:'430'},
 spi:{sck:'CLK',mosi:'SDI',miso:'SDO',cs:'CS',csActive:0,modes:[1,3],maxHz:()=>5e6},
 state:()=>({r:Uint8Array.from([0,0,0,0xFF,0xFF,0,0,0]),drdy:1,tok:0,ctok:0,ftok:0,sp:null,vbOn:-1,settle:false,convs:0}),
 derived:1,rail:(p,pin)=>pin=='3V3'&&devPower(p).on?3.3:0,railNeg:()=>'GND',   // derived: the board's regulator, made from VIN (never counted while working out VIN itself)
 csOn(p,st){st.sp={n:0,adr:0,wr:false}},csOff(p,st){st.sp=null},
 reply(p,st,o){const s=st.sp;if(!s||s.n==0||s.wr)return null;const a=s.adr&0x7F;return a<8?st.r[a]:0xFF},
 recv(p,st,w,o){const s=st.sp;if(!s)return;const t=devNow();
  if(s.n++==0){s.adr=w&0x7F;s.wr=!!(w&0x80);return}
  const a=s.adr;
  if(s.wr){if(a==0){const was=st.r[0];let v=w;
    if(v&0x02){st.r[7]=0;v&=~0x02}   // fault status clear (self-clearing)
    if((v&0x80)&&!(was&0x80))st.vbOn=t;if(!(v&0x80))st.vbOn=-1;
    if((v&0x0C)==0x04){const tok=++st.ftok;sAt(600,()=>{if(st.ftok!==tok)return;if((p.attrs||{}).probe=='open')st.r[7]|=0x20;st.r[0]&=~0x0C})}   // automatic fault-detection cycle
    if(v&0x20){v&=~0x20;   // 1-shot: one conversion, then the bit reads 0 again
     if(!(v&0x80))mwarn(p,st,'nobias','a 1-shot with VBIAS off (configuration D7 = 0): the RTD gets no current, the result is meaningless. Set VBIAS, wait 10 ms, then start the 1-shot.');
     else{const tau=rtdTau(p),T=(v&1)?0.0625:0.052,t0=Math.max(0,t-st.vbOn),f=1-tau/T*Math.exp(-t0/tau);st.settle=f<1-1/65536?f:false;
      if(st.settle)mwarn(p,st,'settle','the 1-shot started '+(t0*1000).toFixed(2)+' ms after VBIAS was switched on, before the input filter settled (data sheet note 4: 10.5 time constants, here '+(10.5*tau*1000).toFixed(2)+' ms for '+sv(p,'rref',430)+' ohm x '+(tau/sv(p,'rref',430)*1e9).toFixed(0)+' nF), so the result reads a little low. Wait after setting VBIAS (10 ms is always enough).');
      const tok=++st.tok,ms=(v&1)?62500:52000;sAt(ms,()=>{if(st.tok!==tok)return;rtdConvert(p,st);st.settle=false})}}
    st.r[0]=v&~0x02;
    const wires=+((p.attrs||{}).wires||3);if(((v&0x10)?3:wires==3?2:wires)!==wires&&(v&0x80))mwarn(p,st,'wires','configuration D4 (3-wire) = '+((v>>4)&1)+' but the probe and the board\'s jumpers are '+wires+'-wire: set D4 = '+(wires==3?1:0)+', or the lead resistance is not cancelled and the reading is off.');
    if((v&0xC0)==0x40)mwarn(p,st,'autobias','automatic conversions (D6) need VBIAS on (D7): no results until it is set.');
    if((v&0xC0)!=(was&0xC0)||!(v&0x40))rtdSched(p,st)}
   else if(a>=3&&a<=6)st.r[a]=w;   // fault thresholds; 01h, 02h, 07h are read-only
   s.adr=(a+1)&0x7F}
  else{if(a==1||a==2){if(st.drdy==0){st.drdy=1;drvDirty()}}s.adr=(a+1)&0x7F}},
 drive:(p,st,pin)=>pin=='RDY'&&devPower(p).on?st.drdy:null,
 ins:p=>`<span>probe in</span>${svSel(p,'src',[['auto','the heater block (if there is a heater)'],['slider','the temperature below']],'auto')}`+numIn(p,'temperature','temperature',-200,850,0.1,25,'°C')
  +`<span>probe wires</span>${svSel(p,'wires',[['2','2-wire'],['3','3-wire'],['4','4-wire']],'3')}<span>probe</span>${svSel(p,'probe',[['ok','connected'],['open','broken wire (open)'],['short','short circuit']],'ok')}`
  +`<span>SPI mode 1 or 3, up to 5 MHz, CS low. Write 80h (configuration): C3h = VBIAS + automatic conversions + 60 Hz (+ 10h for a 3-wire probe, the jumpers here are set for the probe chosen above). Read 01h-02h: the result is (MSB × 256 + LSB) ÷ 2, and R = result × 430 / 32768 ohm (100 ohm at 0 °C, 138.5 ohm at 100 °C); bit 0 of 02h is the fault flag, then read 07h. RDY goes low when a new result is ready (every 16.7 ms in automatic mode). VIN 3-5 V; 3V3 is the board's regulator output.</span>`,
 svg:(p,pw)=>{const st=devOf(p),id=p.id,a=p.attrs||{},wires=+(a.wires||3),T=rtdT(p),inHeat=a.src!='slider'&&parts.some(t=>t.type=='heater');
  const wc=wires==2?['#d72d2d','#f2f2f0']:wires==3?['#d72d2d','#d72d2d','#f2f2f0']:['#d72d2d','#d72d2d','#f2f2f0','#f2f2f0'],tx=[24,56,88,120];
  const from=wires==2?[1,2]:wires==3?[0,1,2]:[0,1,2,3];
  return svPcb(id,-12,-118,164,110,'#8a3ccc','#5c1f96')
   // the probe: wires from the terminals up to a stainless tube with a heat-shrink sleeve
   +from.map((k,i)=>`<path d="M${tx[k]} -112C${tx[k]} -136 ${60+i*5} -132 ${60+i*5} -150" fill="none" stroke="#222" stroke-width="3.4"/><path d="M${tx[k]} -112C${tx[k]} -136 ${60+i*5} -132 ${60+i*5} -150" fill="none" stroke="${wc[i]}" stroke-width="2.3"/>`).join('')
   +`<rect x="52" y="-158" width="34" height="10" rx="3" fill="#2a2d33"/><rect x="84" y="-160" width="58" height="14" rx="6" fill="url(#ps${id})"/><defs><linearGradient id="ps${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f1f3f5"/><stop offset=".5" stop-color="#b8bec5"/><stop offset="1" stop-color="#7f868d"/></linearGradient></defs>`
   +svTxt(113,-164,'PT100','#8b9299',5.2)+(inHeat?svTxt(113,-170,'in the heater block','#e8833a',4.6):'')
   +svTerm(8,-116,4,32,22)+['F-','RTD-','RTD+','F+'].map((s,i)=>svTxt(tx[i],-86,s,'#f3e8ff',5.2)).join('')
   // jumper pads, the reference resistor, the converter chip, the regulator, the capacitors
   +svTxt(26,-74,'2/3 Wire','#f3e8ff',4.4)+`<rect x="40" y="-79" width="10" height="6" rx="1" fill="#d9b45c"/>`+svTxt(118,-74,'2 Wire','#f3e8ff',4.4)+`<rect x="98" y="-79" width="10" height="6" rx="1" fill="#d9b45c"/>`
   +`<rect x="104" y="-66" width="8" height="5" fill="#d9b45c"/><rect x="114" y="-66" width="8" height="5" fill="${wires==3?'#d9b45c':'#8a6a2c'}"/>`+svTxt(108,-56,'24','#f3e8ff',4)+svTxt(118,-56,'3','#f3e8ff',4)
   +svSmd(98,-48,18,8,'4300')+svTxt(107,-34,'Rref','#f3e8ff',4.6)
   +`<rect x="48" y="-66" width="34" height="34" rx="2" fill="#141518" stroke="#2b2d33"/>`+svTxt(65,-51,'MAX31865','#c4c8d0',4.4)+svTxt(65,-44,'2338A1','#8a8f97',3.6)
   +svSmd(0,-62,14,10,'')+svSmd(22,-46,10,5,'')+svSmd(22,-36,10,5,'')+svSmd(126,-44,10,5,'')
   +svHdrDown([0,20,40,60,80,100,120,140],['VIN','GND','3V3','CLK','SDO','SDI','CS','RDY'],pw.on?'#f3e8ff':'#b49ad0')
   +(run&&pw.on?svState(p,70,-180,T.toFixed(1)+' °C · '+(st.convs?((((st.r[1]<<8)|st.r[2])>>1)*sv(p,'rref',430)/32768).toFixed(2)+' Ω':'no conversion yet')):'')},
 box:[-14,-186,168,196],pins:{VCC:[0,0],GND:[20,0],'3V3':[40,0],CLK:[60,0],SDO:[80,0],SDI:[100,0],CS:[120,0],RDY:[140,0]},cat:'MAX31865 RTD board + PT100 probe (SPI)',wk:'board-max31865'});

// ---------- ADXL345 3-axis accelerometer on the GY-291 board (blue, 8 pads on one edge: GND VCC CS INT1 INT2 SDO SDA SCL; a 3.3 V regulator).
// I2C when CS is high (address 53h with SDO low, 1Dh with SDO high), 4-wire SPI when CS is pulled low (mode 3, up to 5 MHz: first byte R/W, MB, A5-A0).
// Measures only in measure mode (POWER_CTL D3); new samples at the output data rate of BW_RATE; data registers 32h-37h little-endian, two's complement.
// CHECKED 17 Dec 2026 against the ADXL345 data sheet (Analog Devices, Rev. E): register map and reset values (DEVID E5h, BW_RATE 0Ah, INT_SOURCE 02h,
//   others 00h); rates 3200 / 2^(15 - code) Hz (0Ah = 100 Hz); DATA_FORMAT D7 SELF_TEST, D6 SPI 3-wire, D5 INT_INVERT, D3 FULL_RES, D2 justify, D1:D0 range
//   ±2/4/8/16 g; 3.9 mg/LSB at full resolution in every range, 10-bit mode 3.9 / 7.8 / 15.6 / 31.2 mg/LSB; offsets 15.6 mg/LSB; I2C up to 400 kHz with CS
//   tied high; SPI CPOL = 1, CPHA = 1, 5 MHz; DATA_READY set by a new sample, cleared when the data registers are read; INT pins push-pull, active high
//   (INT_INVERT: low); no measurements in standby; turn-on about 1.1 ms + one sample period; VS 2.0-3.6 V, absolute 3.9 V (the board's 662K regulator:
//   VCC up to 6.5 V). Assumed for the GY-291 board (no schematic from a maker; what the usual 4-wire I2C wiring relies on): CS pulled up and SDO pulled down
//   on the board (so with CS and SDO open it answers at 53h), 4.7 k pull-ups on SDA and SCL to its 3.3 V. Not modelled: the FIFO (always bypass), tap,
//   activity and free-fall detection, self-test deflection, sleep and auto-sleep timing, noise and offset errors.
function adxReset(st){st.r=new Uint8Array(64);st.r[0]=0xE5;st.r[0x2C]=0x0A;st.r[0x30]=0x02;st.mt=-1;st.sIdx=0;st.rdIdx=0;st.sp=null;st.ptr=0}
const adxOdr=st=>(st.r[0x2D]&4)?[8,4,2,1][st.r[0x2D]&3]:3200/Math.pow(2,15-(st.r[0x2C]&15));   // in sleep it samples at the wake-up rate
// acceleration in g on axis k (0 x, 1 y, 2 z) at time t: the tilt set in the inspector plus a vibration on the chosen axis
function adxAcc(p,k,t){const a=p.attrs||{},base=sv(p,['ax','ay','az'][k],k==2?1:0),vib=sv(p,'vib',0),f=Math.max(0.1,sv(p,'vhz',50)),ax={x:0,y:1,z:2}[a.vaxis||'z'];
 return base+(vib&&ax===k?vib*Math.sin(2*Math.PI*f*t):0)}
// bring the data registers to the newest sample (only in measure mode, from the first sample after turn-on)
function adxSample(p,st,t){if(!(st.r[0x2D]&8)||st.mt<0)return;const odr=adxOdr(st),idx=Math.floor((t-st.mt)*odr);if(idx<1||idx===st.sIdx)return;st.sIdx=idx;
 const ts=st.mt+idx/odr,df=st.r[0x31],rg=2<<(df&3),full=!!(df&8),lsbG=full?256:512/rg,bits=full?10+(df&3):10,mx=(1<<(bits-1))-1;
 for(let k=0;k<3;k++){const g=adxAcc(p,k,ts)+((st.r[0x1E+k]<<24)>>24)*0.0156;let c=Math.round(clamp(g,-rg,rg)*lsbG);c=clamp(c,-mx-1,mx);
  if(df&4)c=c<<(16-bits);c&=0xFFFF;st.r[0x32+2*k]=c&255;st.r[0x33+2*k]=c>>8}}
const adxIntSrc=st=>(st.sIdx>st.rdIdx?0x80:0)|0x02|(st.sIdx>st.rdIdx+1?0x01:0);   // DATA_READY, watermark (FIFO bypass), overrun
// a register read: the data were brought up to date when the transfer began (I2C start / CS low); the chip holds them for the rest of the
// transfer, so the two bytes of an axis always belong to the same sample (data sheet: multiple-byte reads)
function adxRead(p,st,a,t){if(a==0x30)return adxIntSrc(st)|(st.r[0x30]&0x7C);
 if(a>=0x32&&a<=0x37){st.rdIdx=st.sIdx;if(st.irqOn)adxPin(p,st)}return a<0x3A?st.r[a]:0}
function adxWrite(p,st,a,v,t){adxSample(p,st,t);
 if(a<0x1D||a==0x2B||a==0x30||(a>=0x32&&a<=0x37)||a>=0x39)return;   // read-only and reserved
 const was=st.r[a];st.r[a]=v;
 if(a==0x2D){if((v&8)&&!(was&8)){st.mt=t+0.0011;st.sIdx=0;st.rdIdx=0}if(!(v&8))st.mt=-1}
 if(a==0x31&&(v&0x40))mwarn(p,st,'3w','DATA_FORMAT D6 = 1 selects 3-wire SPI (data in and out on SDA): with SDO wired to MISO the replies stop. Keep D6 = 0 for 4-wire SPI.');
 if(a==0x31&&(v&0x80))mwarn(p,st,'st','self-test (DATA_FORMAT D7) is set: on a real part it shifts the readings by a known amount; not modelled here.');
 if(a==0x2D||a==0x2E||a==0x2F||a==0x31||a==0x2C)adxArm(p,st)}
// the DATA_READY interrupt: the INT pin follows each new sample, so a pin interrupt fires at the output data rate
function adxPin(p,st){const on=(st.r[0x2E]&0x80)&&st.sIdx>st.rdIdx;const v=on?1:0;if(st.ipv!==v){st.ipv=v;drvDirty();if(M&&M.setPin)M.setPin()}}
function adxArm(p,st){const tok=++st.tok;st.irqOn=!!(st.r[0x2E]&0x80)&&!!(st.r[0x2D]&8);if(!st.irqOn||!M){adxPin(p,st);return}
 const step=()=>{if(st.tok!==tok||!M)return;const t=devNow();adxSample(p,st,t);adxPin(p,st);const odr=adxOdr(st),next=st.mt+(Math.floor((t-st.mt)*odr)+1)/odr;sAt(Math.max(1,(next-t)*1e6+1),step)};
 sAt(Math.max(1,(st.mt+1/adxOdr(st)-devNow())*1e6+1),step)}
const adxSpec=regDev({name:'ADXL345 accelerometer',vmin:3.0,vmax:5.5,vabs:6.5,pull:4700,maxHz:400e3,group:'Sensors',pos:[320,300],drives:1,
 attrs:{ax:'0',ay:'0',az:'1',vib:'0',vhz:'50',vaxis:'z'},
 state:()=>{const st={tok:0,ipv:0,irqOn:false};adxReset(st);return st},
 // I2C: only with CS high (the board's pull-up when CS is open); SDO picks the address (pulled down on the board: 53h when open)
 match:(p,a)=>{if(lvl(p.id+':CS')===0)return null;return a==(lvl(p.id+':SDO')===1?0x1D:0x53)?'x':null},
 begin(p,st,rw,t){adxSample(p,st,t)},
 rreg:(p,st,a,t)=>adxRead(p,st,a&0x3F,t),wreg:(p,st,a,v,t)=>adxWrite(p,st,a&0x3F,v,t),next:a=>(a+1)&0x3F,
 // SPI (4-wire, CS low): first byte R/W (D7), MB (D6, multi-byte), address; then data bytes
 spi:{sck:'SCL',mosi:'SDA',miso:'SDO',cs:'CS',csActive:0,modes:[3],maxHz:()=>5e6},
 csOn(p,st){st.sp={n:0,adr:0,rd:false,mb:false};adxSample(p,st,devNow())},csOff(p,st){st.sp=null},
 reply(p,st,o){const s=st.sp;if(!s||s.n==0||!s.rd||(st.r[0x31]&0x40))return null;return adxRead(p,st,s.adr,devNow())},
 recv(p,st,w,o){const s=st.sp;if(!s)return;if(s.n++==0){s.rd=!!(w&0x80);s.mb=!!(w&0x40);s.adr=w&0x3F;return}
  if(!s.rd)adxWrite(p,st,s.adr,w&255,devNow());if(s.mb)s.adr=(s.adr+1)&0x3F},
 tick(p,st,t){const pw=devPower(p);if(!pw.on)return;if(lvl(p.id+':CS')===null&&gpioOn(p.id+':SCL'))mwarn(p,st,'csfloat','CS is open: the board pulls it up, so the chip is in I2C mode and ignores SPI. For SPI wire CS to a pin and pull it low for each transfer.')},
 drive(p,st,pin,t){if(pin!='INT1'&&pin!='INT2')return null;if(!devPower(p).on)return null;const map2=!!(st.r[0x2F]&0x80),mine=(pin=='INT2')===map2,act=mine&&!!st.ipv;
  return (st.r[0x31]&0x20)?(act?0:1):(act?1:0)},
 ins:p=>numIn(p,'ax','tilt: X',-2,2,0.01,0,'g')+numIn(p,'ay','tilt: Y',-2,2,0.01,0,'g')+numIn(p,'az','tilt: Z',-2,2,0.01,1,'g')
  +numIn(p,'vib','vibration',0,16,0.01,0,'g peak')+numIn(p,'vhz','vibration frequency',0.1,1600,0.1,50,'Hz')+`<span>vibration on</span>${svSel(p,'vaxis',['x','y','z'],'z')}`
  +`<span>Lying flat it reads 1 g on Z. A healthy motor shakes a few hundredths of a g; a worn bearing or an unbalanced load a few tenths. I2C (CS open or high): address 53h (SDO open or low) or 1Dh (SDO high). SPI: CS low, mode 3, read = 80h + address (+ 40h for several bytes). Write 08h to POWER_CTL (2Dh) to start measuring; DEVID (00h) reads E5h. 256 counts per g at full resolution (DATA_FORMAT 08h). Samples arrive at the BW_RATE rate (100 a second at power-up); read faster than that and you see the same sample again, sample slower than twice the vibration frequency and it folds back (aliasing), as on the real chip.</span>`,
 svg:(p,pw)=>{const id=p.id,st=devOf(p),meas=!!(st.r[0x2D]&8);
  return svPcb(id,8,-14,118,168,'#2158cc','#133c96')
   +`<rect x="1" y="-8" width="10" height="156" rx="1.5" fill="#15161a"/>`
   +['GND','VCC','CS','INT1','INT2','SDO','SDA','SCL'].map((n,i)=>`<path d="M0 ${i*20}H19" stroke="#c9cdd2" stroke-width="2.4"/><circle cx="19" cy="${i*20}" r="5.2" fill="#d9b45c"/><circle cx="19" cy="${i*20}" r="2.6" fill="#0e1319"/>`
     +`<text x="29" y="${i*20+3}" fill="#f2f6ff" font-size="7" font-family="monospace" font-weight="700"${pw.on?'':' opacity=".6"'}>${n}</text>`).join('')
   // regulator, the accelerometer (a 3 x 5 mm LGA), the tantalum capacitor, small parts, two mounting holes, the axes
   +svChip(80,-2,14,9,'662K','',false)+`<rect x="60" y="34" width="20" height="32" rx="1.5" fill="#202226" stroke="#3a3d44"/>`+svTxt(70,46,'345B','#c4c8d0',4.4)+svTxt(70,53,'#248','#8a8f97',3.8)
   +`<rect x="88" y="98" width="20" height="11" rx="1" fill="#e2a72a" stroke="#9c6d10"/><rect x="88" y="98" width="5" height="11" fill="#c28710"/>`+svTxt(100,106,'106','#5a3a00',4.2)
   +svSmd(52,94,10,5,'')+svSmd(52,110,10,5,'')+svSmd(52,126,10,5,'')+svSmd(52,14,10,5,'')+svSmd(84,72,10,5,'')
   +`<circle cx="102" cy="26" r="8" fill="#0e1319" stroke="#d9b45c" stroke-width="2.4"/><circle cx="102" cy="132" r="8" fill="#0e1319" stroke="#d9b45c" stroke-width="2.4"/>`
   +`<g stroke="#f2f6ff" stroke-width="1.3" fill="none"><path d="M70 128v14m0 0l-3 -4m3 4l3 -4"/><path d="M70 128h14m0 0l-4 -3m4 3l-4 3"/></g><circle cx="70" cy="128" r="2.2" fill="#f2f6ff"/>`+svTxt(66,148,'X','#f2f6ff',6)+svTxt(90,131,'Y','#f2f6ff',6)+svTxt(76,124,'Z','#f2f6ff',6)
   +`<text x="116" y="70" fill="#f2f6ff" font-size="9" font-family="monospace" font-weight="700" text-anchor="middle" transform="rotate(-90 116 70)">ADXL345</text>`
   +(run&&pw.on?svState(p,66,-24,meas?'Z '+adxAcc(p,2,devNow()).toFixed(2)+' g · '+adxOdr(st)+' Hz':'standby'):'')},
 box:[-4,-34,132,192],pins:{GND:[0,0],VCC:[0,20],CS:[0,40],INT1:[0,60],INT2:[0,80],SDO:[0,100],SDA:[0,120],SCL:[0,140]},cat:'ADXL345 accelerometer (GY-291, I²C / SPI)',wk:'board-adxl345'});
regSpi('adxl345',adxSpec);D.adxl345.i2c=1;adxSpec.nobus=0;   // an SPI part that also answers on I2C

// ---------- ACS712 current sensor module (Allegro ACS712ELCTR-05B-T on the blue board: screw terminal IP+ / IP- for the current path, header VCC OUT GND,
// a power LED, the 1 nF filter capacitor). The current flows through the chip's copper path (1.2 milliohm) from IP+ to IP-, isolated from the output.
// OUT = VCC / 2 + 185 mV per ampere (ratiometric: at VCC = 5 V); a current from IP- to IP+ gives less than VCC / 2.
// Here it measures what the loads on its IP- side draw (a motor, a heater): each load reports its own current, the ACS712 adds up the ones wired after it.
// CHECKED 17 Dec 2026 against the ACS712 data sheet (Allegro): VCC 4.5-5.5 V (5.0 V typical), absolute maximum 8 V; ACS712ELCTR-05B: ±5 A optimised
//   range, sensitivity 185 mV/A (180-190) at VCC 5 V, zero-current output VCC x 0.5, ratiometric with VCC; noise 21 mV peak to peak; 80 kHz bandwidth;
//   1.2 milliohm primary path; 2.1 kV RMS isolation. Assumed: the output saturates 0.5 V from each rail (outside the ±5 A range the reading is no longer
//   linear); noise as ±10 mV (deterministic, so readings repeat); the path drops no voltage.
let ACSX=null;   // the ACS712 whose own path is left out of netf(): then IP+ and IP- are separate nets, and a load can be placed on one side of it
function acsMeasure(p){ACSX=p.id;let g;try{g=netf1()}finally{ACSX=null}
 const nP=g(p.id+':IP+'),nM=g(p.id+':IP-');if(nP===nM)return 0;   // the two terminals are joined around it: no current flows through it
 let iM=0,iP=0,hM=false,hP=false;
 for(const t of parts){if(t.id===p.id)continue;const d=I2CD[t.type];if(!d||!d.amps)continue;const a=d.amps(t,devOf(t));if(!a)continue;const [pa,pb,i]=a,na=g(t.id+':'+pa),nb=g(t.id+':'+pb);
  if(na===nM){iM+=i;hM=true}else if(nb===nM){iM-=i;hM=true}   // current into a load from the IP- side flowed IP+ -> IP- inside the ACS712
  if(na===nP){iP-=i;hP=true}else if(nb===nP){iP+=i;hP=true}}
 return hM?iM:hP?iP:0}
regSensor('acs712',{name:'ACS712 current sensor',vmin:4.5,vmax:5.5,vabs:8,group:'Sensors',pos:[300,300],
 attrs:{extra:'0'},
 state:()=>({i:0}),
 links:p=>ACSX===p.id?[]:[['IP+','IP-']],
 tick(p,st,t){st.i=acsMeasure(p)+sv(p,'extra',0);
  if(Math.abs(st.i)>5)mwarn(p,st,'range',st.i.toFixed(2)+' A is outside the ±5 A range of the 5 A version: the output is no longer linear (it saturates near the rails). Use the 20 A or 30 A version for bigger currents.');
  const pw=devPower(p);if(pw.on&&pw.v>4.5&&gpioOn(p.id+':OUT'))mwarn(p,st,'outpin','OUT is wired to a pin set as an output: make it an analog input.')},
 avolt(p,pin){if(pin!='OUT')return null;const pw=devPower(p);if(!pw.on)return null;const vcc=pw.v,st=devOf(p),t=devNow();
  const noise=0.010*Math.sin(t*6283.2*7.31)*Math.sin(t*1873.1+1.3);
  return clamp(vcc/2+0.185*vcc/5*st.i+noise,0.5,vcc-0.5)},
 analog(p,pin){const v=this.avolt(p,pin);return v==null?null:clamp(Math.round(v/3.3*4095),0,4095)},
 ins:p=>numIn(p,'extra','test current added',-5,5,0.01,0,'A')+`<span>Wire it in series with the load: the supply (or the driver's output) to IP+, IP- to the load. OUT = 2.5 V with no current and rises 0.185 V for each ampere from IP+ to IP- (falls for the other direction), at VCC = 5 V. A Blue Pill or LPC1768 ADC pin reads up to 3.3 V, so it sees up to about +4.3 A; the reading in amperes = (OUT - 2.5 V) / 0.185. Power it from 5 V. The test current adds to what the circuit draws, to try it without a load.</span>`,
 svg:(p,pw)=>{const st=devOf(p),id=p.id;
  return svPcb(id,-96,-78,148,70,'#2f66dc','#1d45a6')
   +`<path d="M-80 -40V-4M-60 -40V-4" stroke="#b9bfc6" stroke-width="4"/>`+svTerm(-96,-76,2,32,36)
   +svTag(-88,-26,'IP+','end')+svTag(-52,-26,'IP-','start')
   +`<rect x="-36" y="-60" width="30" height="20" rx="2" fill="#141518" stroke="#2b2d33"/>`+svTxt(-21,-51,'ACS712T','#c4c8d0',4.2)+svTxt(-21,-44,'ELC-05B','#8a8f97',3.8)
   +[-38,-30,-22,-14].map(x=>`<rect x="${x+2.4}" y="-63" width="2" height="3" fill="#b8bcc2"/><rect x="${x+2.4}" y="-40" width="2" height="3" fill="#b8bcc2"/>`).join('')
   +svLed(4,-66,pw.on,'#ff4a3a')+svTxt(14,-64,'D1','#e6eefb',4.6)+svSmd(0,-54,10,5,'')+svTxt(16,-50,'R1','#e6eefb',4.6)+svSmd(0,-44,10,5,'','#b99a6a')+svTxt(16,-40,'C1','#e6eefb',4.6)+svSmd(26,-44,10,5,'','#b99a6a')+svTxt(42,-40,'C2','#e6eefb',4.6)
   +svHdrDown([0,20,40],['VCC','OUT','GND'],pw.on?'#eef4fb':'#a9bbd3')
   +(run&&pw.on?svState(p,-22,-88,(st.i>=0?'+':'')+st.i.toFixed(2)+' A · OUT '+(I2CD.acs712.avolt(p,'OUT')||0).toFixed(2)+' V'):'')},
 box:[-104,-96,160,104],pins:{'IP+':[-80,0],'IP-':[-60,0],VCC:[0,0],OUT:[20,0],GND:[40,0]},cat:'ACS712 current sensor (5 A)',wk:'board-acs712'});
// the DC motor reports its winding current for the ACS712 (M1 -> M2 while it is driven forwards)
I2CD.dcmotor.amps=(p,st)=>['M1','M2',(st.va<0?-1:1)*(st.i||0)];

// ---------- 24 V LED tower light, red / amber / green with a buzzer (machine status light; ONPOW HBJD-55A type). Common + wire: each lamp's wire (and the
// buzzer's) lights it when pulled to the supply's − (by a relay contact, a MOSFET or an NPN transistor).
// CHECKED 17 Dec 2026: the wiring of these towers is common positive with NPN / contact switching on the colour wires (Adafruit's tower light: the brown
//   wire is the common +, the colour wires are pulled to ground; Patlite / Werma 24 V types the same). Assumed (no data sheet of the exact model): rated
//   24 V DC ±10 %, lamps light from 18 V, about 25 mA a lamp and 20 mA for the buzzer, damaged above 30 V; wire colours brown (+), red, orange (amber),
//   green, black (buzzer).
const TOWER=[['RED','#ff2a20','#4a1512'],['AMB','#ffae1a','#4a3410'],['GRN','#26e05a','#123d1f']];
regSensor('tower',{name:'Tower light 24 V',vmin:0,vmax:99,group:'LEDs and sound',pos:[420,240],
 attrs:{volts:'24'},
 state:()=>({lv:[0,0,0],bz:0,com:null}),
 tick(p,st,t){const rated=sv(p,'volts',24),c=netVolt(p.id+':COM');st.com=c?c.v:null;
  const lvOf=pin=>{const x=netVolt(p.id+':'+pin),bp=brdPin(p.id+':'+pin);if(bp&&c&&c.v>3.6)mwarn(p,st,'gpio','the '+pin+' wire goes straight to '+bp+': the lamp is at '+fmtV(c.v)+' V, so that voltage reaches the pin through it whenever the pin is high or an input. Switch each wire with a MOSFET (IRLZ44N), a transistor or a relay.');if(!c||!x)return 0;return c.v-x.v};
  const V=['RED','AMB','GRN','BUZ'].map(lvOf),mx=Math.max(...V);
  if(mx>rated*1.1&&mx<=30)mwarn(p,st,'over',fmtV(mx)+' V on a '+rated+' V tower light: above its +10 % range the LEDs run hot.');
  if(mx>30&&!st.burnt)partFail(p,st,fmtV(mx)+' V across it, far above its '+rated+' V rating: the LED modules burnt out.');
  if(c&&c.v>0&&c.v<rated*0.75&&V.some(v=>v>0))mwarn(p,st,'low','its common wire is at '+fmtV(c.v)+' V: this is a '+rated+' V tower light, its lamps need at least '+(rated*0.75)+' V. Power it from a '+rated+' V supply.');
  const prev=JSON.stringify([st.lv,st.bz]);st.lv=V.slice(0,3).map(v=>st.burnt?0:clamp((v-rated*0.75)/(rated*0.2)+0.35,0,1)*(v>=rated*0.75?1:0));st.bz=!st.burnt&&V[3]>=rated*0.75?1:0;
  if(JSON.stringify([st.lv,st.bz])!==prev)rdraw()},
 amps:(p,st)=>null,
 ins:p=>`<span>Brown (+24V) to the + of a 24 V supply. Each colour wire lights its lamp when it is pulled to the supply's − (and the black wire sounds the buzzer): switch it with an IRLZ44N MOSFET (wire to D, S to the −, G to a pin), a transistor or a relay contact. The supply's − goes to the board's GND when MOSFETs or transistors do the switching. Never wire a colour straight to a pin: 24 V would reach it. Usual meaning: green = running, amber = warning, red = stopped / fault.</span>`,
 svg:(p)=>{const st=devOf(p),id=p.id,lamp=(i,y)=>{const [k,on,off]=TOWER[i],b=st.lv[i];
   return (b>0?`<rect x="10" y="${y-6}" width="60" height="38" rx="10" fill="${on}" opacity="${(0.28*b).toFixed(2)}"/>`:'')
    +`<rect x="17" y="${y}" width="46" height="26" rx="4" fill="${b>0?on:off}" opacity="${b>0?(0.65+0.35*b).toFixed(2):'.95'}" stroke="#0006"/>`
    +`<path d="M21 ${y+5}v16M27 ${y+4}v18M53 ${y+4}v18M59 ${y+5}v16" stroke="#fff" stroke-opacity="${b>0?0.35:0.12}" stroke-width="1.4"/>`};
  return `<rect x="15" y="-196" width="50" height="8" rx="4" fill="#3a3d42"/>`+lamp(0,-188)+lamp(1,-160)+lamp(2,-132)
   // the buzzer section (black, with holes), then the base column, the pole bracket and the base plate
   +`<rect x="17" y="-104" width="46" height="18" rx="2" fill="#1c1d21"/>`+[25,33,41,49,57].map(x=>`<circle cx="${x}" cy="-95" r="1.6" fill="#55585e"/>`).join('')
   +(st.bz?`<g fill="none" stroke="#ffd54a" stroke-width="1.6" opacity=".9"><path d="M68 -100a8 8 0 0 1 0 12"/><path d="M73 -104a14 14 0 0 1 0 20"/><path d="M78 -108a20 20 0 0 1 0 28"/></g>`:'')
   +`<rect x="31" y="-86" width="18" height="34" fill="#202227"/><rect x="34" y="-86" width="4" height="34" fill="#3a3d42"/><rect x="28" y="-54" width="24" height="8" rx="2" fill="#8d949b"/>`
   +`<rect x="22" y="-48" width="36" height="12" rx="4" fill="#202227"/>`
   +svWires(40,-36,[[0,'#7a4a24'],[20,'#e0281c'],[40,'#f08a1c'],[60,'#22a84a'],[80,'#1b1b1b']])
   +[['+24V',0],['RED',20],['AMB',40],['GRN',60],['BUZ',80]].map(([s,x])=>svTag(x,-10,s)).join('')
   +(run&&st.com!=null?svState(p,40,-206,'COM '+st.com.toFixed(1)+' V'):'')},
 box:[-8,-214,96,218],pins:{COM:[0,0],RED:[20,0],AMB:[40,0],GRN:[60,0],BUZ:[80,0]},cat:'Tower light 24 V (red / amber / green + buzzer)',wk:'board-tower-light'});

// ---------- emergency stop button (LAY37-11ZS type): 40 mm red mushroom, push to stop, it stays down (latched) until it is twisted to release; one
// normally closed contact (11-12) and one normally open (23-24). Wire the NC contact so a broken wire also stops the machine.
// CHECKED 17 Dec 2026: the seller's data (LAY37-11ZS: latching, twist release, 1 NO + 1 NC); contact numbering IEC 60947-5-1 (x1-x2 NC, x3-x4 NO);
//   EN ISO 13850 (an emergency stop latches and needs a separate action to release; positive-opening NC contact). Assumed: contact bounce for 2 ms,
//   the NC contact opens before the NO contact closes (break before make, 3 ms apart).
function estopSet(p,st,down){if(st.down===down)return;st.down=down;const t0=!!M&&run;
 if(!t0){st.nc=!down;st.no=down;ver++;rdraw();return}
 const tok=++st.tok,sw=(k,v)=>()=>{if(st.tok!==tok)return;st[k]=v;ver++;if(M&&M.setPin)M.setPin()};
 const nc=!down,no=down;   // pressing: NC opens (chatters for 2 ms), then NO closes (and chatters); releasing: the other way round
 sw('nc',nc)();[400,900,1300].forEach((us,i)=>sAt(us,sw('nc',i%2?nc:!nc)));sAt(2000,sw('nc',nc));
 [3000,3400,3900].forEach((us,i)=>sAt(us,sw('no',i%2?!no:no)));sAt(5000,sw('no',no));ver++;rdraw()}
regSensor('estop',{name:'Emergency stop',vmin:0,vmax:99,group:'Buttons and inputs',pos:[420,260],
 attrs:{},
 state:()=>({down:false,nc:true,no:false,tok:0}),
 links:p=>{const st=devOf(p),L=[];if(st.nc)L.push(['11','12']);if(st.no)L.push(['23','24']);return L},
 act(p,st,a){if(a.startsWith('up:'))return;if(a=='toggle')estopSet(p,st,!st.down);else if(a=='press')estopSet(p,st,true);else if(a=='release')estopSet(p,st,false)},
 ins:p=>`<button data-sact="press" class="tb" style="padding:4px 10px">Press (it latches)</button><button data-sact="release" class="tb" style="padding:4px 10px">Twist to release</button>`
  +`<span>Contacts 11-12 are closed until the button is pressed (NC), 23-24 close when it is pressed (NO). Wire 11 to a pin with its pull-up and 12 to GND: the pin is LOW while all is well and goes HIGH when the button is pressed, or when a wire breaks (safe). The button stays down until it is twisted: the program must also wait for a separate start command. Click the mushroom on the circuit to press it or twist it free. The contacts bounce for about 2 ms.</span>`,
 svg:(p)=>{const st=devOf(p),id=p.id,dy=st.down?7:0;
  return `<defs><radialGradient id="em${id}" cx=".38" cy=".3" r=".8"><stop offset="0" stop-color="#ff7a6e"/><stop offset=".55" stop-color="#e3241a"/><stop offset="1" stop-color="#8f120b"/></radialGradient>`
   +`<linearGradient id="ec${id}" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#8d949b"/><stop offset=".5" stop-color="#f1f3f5"/><stop offset="1" stop-color="#8d949b"/></linearGradient></defs>`
   // contact block (clear cover, orange latch, the four screws), the black body, the chrome ring, the mushroom
   +`<rect x="-2" y="-74" width="64" height="52" rx="3" fill="#e6e8eb" fill-opacity=".55" stroke="#9aa1a8"/><rect x="22" y="-72" width="16" height="12" rx="1.5" fill="#f2a31d" stroke="#a96a08"/>`
   +[0,20,40,60].map((x,i)=>`<path d="M${x} -30V-3" stroke="#c9a75a" stroke-width="3"/><circle cx="${x}" cy="-34" r="5" fill="#d7dbe0" stroke="#7d858d"/><path d="M${x-3} -34h6" stroke="#6b737b" stroke-width="1.4"/>`+svTxt(x,-44,['11','12','23','24'][i],'#3a3f46',4.8,'middle',1)).join('')
   +svTxt(10,-52,'NC','#3a3f46',5.4,'middle',1)+svTxt(50,-52,'NO','#3a3f46',5.4,'middle',1)
   +`<rect x="6" y="-112" width="48" height="40" rx="3" fill="#1d1e22"/><rect x="9" y="-110" width="6" height="36" fill="#34363c"/>`
   +`<rect x="2" y="-122" width="56" height="10" rx="2" fill="url(#ec${id})" stroke="#6b737b" stroke-width=".7"/>`
   +`<g data-pact="${id}|toggle" style="cursor:pointer"><path d="M-8 ${-124+dy}Q30 ${-168+dy} 68 ${-124+dy}L64 ${-118+dy}H-4z" fill="url(#em${id})" stroke="#6d0d07" stroke-width="1"/>`
   +`<path d="M6 ${-140+dy}q24 -14 46 -2" fill="none" stroke="#fff" stroke-opacity=".35" stroke-width="3" stroke-linecap="round"/></g>`
   +(st.down?svState(p,30,-170,'PRESSED · twist to release'):'')},
 box:[-12,-176,84,180],pins:{'11':[0,0],'12':[20,0],'23':[40,0],'24':[60,0]},cat:'Emergency stop button (latching, 1 NO + 1 NC)',wk:'board-estop'});

// ---------- PC817 4-channel optocoupler board ("817 Module, 4 Channel Isolation"): each channel has its own input terminal (IN, G) and output terminal
// (V, G) and a jumper that joins the input G and the output G (fitted when shipped). Input: IN to G through the board's resistor and the PC817's LED;
// output: the PC817's phototransistor from V (collector) to G (emitter). The output is open collector: it pulls V to G while the input is on, so a pin with
// its pull-up on V reads LOW while the input sees its voltage.
// CHECKED 17 Dec 2026 against the sellers' sheets for this board (input 3.6-24 V, output 3.6-30 V, 50 mA output, 4 kHz, 18 us rise and fall; IN1-IN4
//   and G on the input side; V1-V4 = collectors, G = emitters on the output side; the jumper joins the two grounds: remove it for real isolation) and the
//   Sharp PC817 sheet (LED forward voltage 1.2 V, 6 V reverse, CTR 50-600 %). Assumed: a channel switches on from 3.0 V between IN and G, the input is
//   damaged above 30 V; the switching delay is not modelled.
regSensor('pc817',{name:'PC817 4-channel optocoupler',vmin:0,vmax:99,group:'Chips and converters',pos:[300,200],
 attrs:{j1:'on',j2:'on',j3:'on',j4:'on'},
 state:()=>({on:[false,false,false,false],vin:[null,null,null,null]}),
 links:p=>{const st=devOf(p),a=p.attrs||{},L=[];for(let n=1;n<=4;n++){if(a['j'+n]!='off')L.push(['GI'+n,'GO'+n]);if(st.on[n-1]&&!st.burnt)L.push(['V'+n,'GO'+n])}return L},
 tick(p,st,t){let ch=false;
  const f=netf(),mem=netMembers(f);
  for(let n=1;n<=4;n++){if((mem.get(f(p.id+':IN'+n))||[]).length<2){if(st.on[n-1]){st.on[n-1]=false;ch=true}st.vin[n-1]=null;continue}
   const i=g6vv(p.id+':IN'+n),g=g6vv(p.id+':GI'+n),v=i&&g?i.v-g.v:null;st.vin[n-1]=v;
   if(v!=null&&v>30&&!st.burnt)partFail(p,st,'channel '+n+' has '+fmtV(v)+' V between IN'+n+' and G, above what its input resistor and LED take (30 V).');
   if(v!=null&&v>24&&v<=30)mwarn(p,st,'hv'+n,'channel '+n+': '+fmtV(v)+' V on its input, above the board\'s 24 V input rating.');
   if(v!=null&&v<-6)mwarn(p,st,'rev'+n,'channel '+n+': the input is reversed ('+fmtV(v)+' V): the LED blocks it (6 V reverse at most).');
   const on=!st.burnt&&v!=null&&v>=3.0;if(on!==st.on[n-1]){st.on[n-1]=on;ch=true}}
  if(ch){ver++;if(M&&M.setPin)M.setPin();rdraw()}},
 ins:p=>[1,2,3,4].map(n=>`<span>jumper ${n}</span>${svSel(p,'j'+n,[['on','fitted (grounds joined)'],['off','removed (isolated)']],'on')}`).join('')
  +`<span>Input side: a voltage of 3.6-24 V from IN to G turns the channel on. Output side: V is pulled to G while it is on (open collector): wire V to a pin with its pull-up and G to the board's GND; the pin reads LOW while the input is on. For an NPN sensor (it pulls its black wire to 0 V): IN to the sensor's +24 V, G to its black wire. The jumpers join the input and output grounds: remove a channel's jumper to keep a 24 V field circuit isolated from the board.</span>`,
 svg:(p)=>{const st=devOf(p),id=p.id,a=p.attrs||{},term=(x,y)=>svTerm(x,y-10,1,22,40).replace(/<circle[^>]*\/><path[^>]*\/>/,'')+[0,20].map(d=>`<circle cx="${x+11}" cy="${y+d}" r="6" fill="#c9ced4" stroke="#7d858d" stroke-width=".8"/><path d="M${x+7} ${y+d}h8" stroke="#6b737b" stroke-width="1.6"/>`).join('');
  let s=svPcb(id,8,-24,134,188,'#23913f','#14652b')+svTxt(75,-12,'817 Module','#eafbe9',7,'middle',1)+svTxt(75,158,'4 Channel Isolation','#eafbe9',6.4,'middle',1);
  for(let n=1;n<=4;n++){const y=(n-1)*40,on=st.on[n-1]&&run;
   s+=`<path d="M0 ${y}H10M0 ${y+20}H10M140 ${y}H150M140 ${y+20}H150" stroke="#b9bfc6" stroke-width="3"/>`+term(10,y)+term(118,y)
    +svTxt(40,y+3,'IN'+n,'#eafbe9',5.4)+svTxt(40,y+23,'G','#eafbe9',5.4)+svTxt(110,y+3,'V'+n,'#eafbe9',5.4)+svTxt(110,y+23,'G','#eafbe9',5.4)
    +svSmd(48,y+4,12,6,'302')+`<rect x="64" y="${y+1}" width="20" height="18" rx="1.5" fill="#17181b" stroke="${on?'#7dffa6':'#2b2d33'}" stroke-width="${on?2:1}"/>`+svTxt(74,y+9,'PC817','#c4c8d0',3.8)+svTxt(74,y+15,'C545','#8a8f97',3.4)
    +`<rect x="92" y="${y+3}" width="4" height="14" fill="#c9a75a"/><rect x="98" y="${y+3}" width="4" height="14" fill="#c9a75a"/>`+(a['j'+n]!='off'?`<rect x="90" y="${y+5}" width="14" height="10" rx="1.5" fill="#1b1b1e"/>`:'')}
  return s+(run&&!st.burnt?svState(p,75,-34,st.on.map((o,i)=>(i+1)+(o?' ON':' off')).join(' · ')):'')},
 box:[-6,-44,162,212],pins:{IN1:[0,0],GI1:[0,20],IN2:[0,40],GI2:[0,60],IN3:[0,80],GI3:[0,100],IN4:[0,120],GI4:[0,140],V1:[150,0],GO1:[150,20],V2:[150,40],GO2:[150,60],V3:[150,80],GO3:[150,100],V4:[150,120],GO4:[150,140]},cat:'PC817 4-channel optocoupler board',wk:'board-pc817-4ch'});

// ---------- shared by the two 3-wire industrial sensors (brown +V, blue 0 V, black output): an NPN open-collector output, normally open. While the sensor
// sees its target the output transistor pulls the black wire to 0 V (the blue wire); otherwise the wire is left open (a pull-up makes it high). vout: what
// a load on the black wire (an optocoupler's input, a relay) sees; drive: the logic level for a pin.
const npnOut=(p,on,pull)=>{const pw=devPower(p);if(!pw.on)return null;return on?0:pull?1:null};
const npnVout=p=>{const pw=devPower(p);if(!pw.on||!devOf(p).on)return null;const g=netVolt(p.id+':GND');return g?g.v:0};
// "pass": a target goes past the sensor for 0.3 s (a part on a conveyor)
function npnPass(p,st,ms){if(!M||!run){log(I2CD[p.type].name+': run the simulation first');return}const tok=++st.ptok;st.pass=true;ver++;M.setPin&&M.setPin();rdraw();
 sAt(ms*1000,()=>{if(st.ptok===tok){st.pass=false}})}

// ---------- LJ12A3-4-Z/BX inductive proximity sensor: M12 metal body, sees metal within 4 mm of its blue face (unshielded), NPN NO, 6-36 V DC, red LED
// at the back while it switches. Non-ferrous metals are seen closer (correction factors below).
// CHECKED 17 Dec 2026 against the sellers' sheets (no maker data sheet): 6-36 V DC; NPN NO; output 300 mA (sink); detection 4 mm ±10 %, safe setting
//   0-3.6 mm, hysteresis (release distance) under 10 %; brown +V, black load, blue 0 V; steel target. Assumed: switching at 4.0 mm for steel and release
//   10 % further; correction factors typical of inductive sensors (stainless 0.7, brass 0.5, aluminium 0.4, copper 0.35); absolute maximum 40 V; the output
//   is a plain open collector (some batches have a pull-up to +V inside: choose that in the inspector to see why it then needs an optocoupler).
const LJK={steel:1,stainless:0.7,brass:0.5,aluminium:0.4,copper:0.35};
function ljSeen(p,st){const a=p.attrs||{},m=st.pass?(a.metal&&a.metal!='none'?a.metal:'steel'):a.metal,k=LJK[m];if(!k)return false;const d=st.pass?1:sv(p,'dist',2),sd=4*k;
 return d<=(st.on?sd*1.1:sd)}
regSensor('lj12a3',{name:'Inductive sensor LJ12A3-4-Z/BX',vmin:6,vmax:36,vabs:40,evt:1,rhigh:10000,group:'Sensors',pos:[380,160],
 attrs:{metal:'none',dist:'2',out:'oc'},
 state:()=>({on:false,pass:false,ptok:0}),
 tick(p,st,t){const pw=devPower(p),on=pw.on&&ljSeen(p,st);if(on!==st.on){st.on=on;ver++;if(M&&M.setPin)M.setPin();rdraw()}
  if(pw.gnd&&pw.v>0&&pw.v<6)mwarn(p,st,'low','its supply is '+fmtV(pw.v)+' V: it needs 6-36 V (it does not work from the board\'s 5 V). Use a 12 V or 24 V supply and a PC817 to bring the output to the pin.')},
 drive:(p,st,pin)=>pin=='OUT'?npnOut(p,st.on,(p.attrs||{}).out=='pullup'):null,
 vout:(p,pin)=>pin=='OUT'?npnVout(p):null,
 act(p,st,a){if(a=='pass')npnPass(p,st,300)},
 ins:p=>`<button data-sact="pass" class="tb" style="padding:4px 10px">Pass a metal part</button><span>metal in front</span>${svSel(p,'metal',[['none','none'],['steel','steel'],['stainless','stainless steel'],['brass','brass'],['aluminium','aluminium'],['copper','copper']],'none')}`
  +numIn(p,'dist','distance from the face',0,12,0.1,2,'mm')+`<span>output</span>${svSel(p,'out',[['oc','open collector'],['pullup','pull-up to +V inside (some batches)']],'oc')}`
  +`<span>Brown to +12-24 V, blue to that supply's −, black is the output: it is pulled to 0 V (the red LED lights) while metal is within 4 mm (steel; aluminium about 1.6 mm, plastic never). The black wire is at the sensor's supply voltage level only through a pull-up: never wire it straight to a 3.3 V pin when the sensor has a pull-up to +24 V inside; use a PC817 board (IN to +24 V, G to the black wire) and read the PC817's output with a pull-up.</span>`,
 svg:(p,pw)=>{const st=devOf(p),id=p.id,a=p.attrs||{},on=pw.on&&st.on,m=st.pass?(a.metal&&a.metal!='none'?a.metal:'steel'):a.metal,d=st.pass?1:sv(p,'dist',2);
  const mc={steel:'#8e979f',stainless:'#c8ced4',brass:'#c9a23a',aluminium:'#d9dde1',copper:'#c8733c'}[m];
  return `<defs><linearGradient id="lj${id}" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#7d858d"/><stop offset=".45" stop-color="#eef1f4"/><stop offset="1" stop-color="#8d949b"/></linearGradient></defs>`
   // the target (if any) above the face, at its distance; the field while it switches
   +(mc?`<rect x="-6" y="${(-212-d*6).toFixed(1)}" width="52" height="10" rx="1.5" fill="${mc}" stroke="#5b6168"/>`+svTag(54,(-205-d*6),d.toFixed(1)+' mm','start'):'')
   +(on?`<g fill="none" stroke="#7fe6ff" stroke-width="1.4" opacity=".8"><path d="M8 -204q12 -8 24 0"/><path d="M2 -206q18 -12 36 0"/></g>`:'')
   +svWires(20,-62,[[0,'#7a4a24'],[20,'#1b1b1b'],[40,'#1d5fd6']])
   +`<rect x="14" y="-98" width="12" height="40" rx="3" fill="#1b1c20"/>`
   // the M12 body: blue face, threads, two nuts, the back with its LED
   +`<rect x="6" y="-202" width="28" height="10" rx="3" fill="#2d6fe0" stroke="#173f8c"/><rect x="4" y="-193" width="32" height="84" fill="url(#lj${id})" stroke="#6b737b" stroke-width=".8"/>`
   +Array.from({length:20},(_,i)=>`<path d="M4 ${-190+i*4}h32" stroke="#6b737b" stroke-opacity=".5"/>`).join('')
   +[-178,-128].map(y=>`<path d="M-2 ${y}h44v10h-44z" fill="#a9b0b7" stroke="#5b6168"/><path d="M10 ${y}v10M30 ${y}v10" stroke="#5b6168"/>`).join('')
   +`<rect x="7" y="-110" width="26" height="14" rx="2" fill="#c3c8ce" stroke="#6b737b"/><circle cx="20" cy="-103" r="3.4" fill="${on?'#ff3b30':'#5a1a16'}"/>`+(on?`<circle cx="20" cy="-103" r="8" fill="#ff3b30" opacity=".35"/>`:'')
   +svTag(0,-12,'+V')+svTag(20,-12,'OUT')+svTag(40,-12,'0V')},
 box:[-8,-282,100,286],pins:{VCC:[0,0],OUT:[20,0],GND:[40,0]},cat:'Inductive proximity sensor LJ12A3-4-Z/BX (NPN NO)',wk:'board-lj12a3'});

// ---------- E18-D80NK infrared photoelectric switch (diffuse reflective): M18 yellow plastic body, IR emitter and receiver behind the front lens, range set by
// a screw at the back (3-80 cm), NPN NO output (100 mA), 5 V; LED at the back while it sees something.
// CHECKED 17 Dec 2026 against the sellers' sheets (no maker data sheet): 5 V DC; 3-80 cm adjustable; NPN normally open, open collector, "add a pull-up
//   resistor" (10 k); output current 100 mA; response under 2 ms; brown +5 V, blue GND, black output (some batches use red / green / yellow wires).
//   Assumed: 4.5-5.5 V supply, absolute maximum 6 V; reflection factors grey 0.6, black 0.3, mirror-like surfaces not modelled.
const E18R={white:1,grey:0.6,black:0.3};
function e18Seen(p,st){const a=p.attrs||{};if(st.pass)return true;if(a.object!='yes')return false;return sv(p,'dist',20)<=sv(p,'range',30)*(E18R[a.surface]??1)}
regSensor('e18d80nk',{name:'Photoelectric switch E18-D80NK',vmin:4.5,vmax:5.5,vabs:6,evt:1,group:'Sensors',pos:[380,160],
 attrs:{object:'no',dist:'20',range:'30',surface:'white'},
 state:()=>({on:false,pass:false,ptok:0}),
 tick(p,st,t){const pw=devPower(p),on=pw.on&&e18Seen(p,st);if(on!==st.on){st.on=on;ver++;if(M&&M.setPin)M.setPin();rdraw()}},
 drive:(p,st,pin)=>pin=='OUT'?npnOut(p,st.on,false):null,
 vout:(p,pin)=>pin=='OUT'?npnVout(p):null,
 act(p,st,a){if(a=='pass')npnPass(p,st,200)},
 ins:p=>`<button data-sact="pass" class="tb" style="padding:4px 10px">Pass an object</button><span>object</span>${svSel(p,'object',[['no','nothing in front'],['yes','in front']],'no')}`
  +numIn(p,'dist','object distance',1,120,1,20,'cm')+`<span>surface</span>${svSel(p,'surface',['white','grey','black'],'white')}`+numIn(p,'range','range (screw at the back)',3,80,1,30,'cm')
  +`<span>Brown to 5 V, blue to GND, black to a pin with its pull-up on (the output is open collector: it only pulls low). The pin reads LOW while an object is closer than the range set at the back (3-80 cm for white; grey objects are seen at about 60 % of it, black at 30 %), HIGH otherwise. Counting things on a belt: count the falling edges (a pin interrupt).</span>`,
 svg:(p,pw)=>{const st=devOf(p),id=p.id,a=p.attrs||{},on=pw.on&&st.on,obj=st.pass||a.object=='yes',d=st.pass?10:sv(p,'dist',20),y=(-204-Math.min(d,80)*1.1);
  return `<defs><linearGradient id="ey${id}" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#c98a0e"/><stop offset=".45" stop-color="#ffc83a"/><stop offset="1" stop-color="#cf8f12"/></linearGradient></defs>`
   +(obj?`<rect x="-6" y="${(y-14).toFixed(1)}" width="52" height="14" rx="2" fill="${{white:'#f2f2ef',grey:'#9aa0a6',black:'#2a2b2e'}[st.pass?'white':(a.surface||'white')]}" stroke="#5b6168"/>`+svTag(54,y-5,d.toFixed(0)+' cm','start'):'')
   +(on?`<path d="M14 -202L${(14+(obj?0:0))} ${(y).toFixed(1)}M26 -202L26 ${(y).toFixed(1)}" stroke="#ff5a4a" stroke-width="1.2" stroke-dasharray="3 3" opacity=".8"/>`:'')
   +svWires(20,-62,[[0,'#7a4a24'],[20,'#1b1b1b'],[40,'#1d5fd6']])
   +`<rect x="14" y="-98" width="12" height="40" rx="3" fill="#1b1c20"/>`
   // the lens end, the yellow threaded body, a black nut, the back cap with the range screw and the LED
   +`<rect x="4" y="-204" width="32" height="12" rx="3" fill="#121316"/><circle cx="13" cy="-198" r="4" fill="#4a0d10"/><circle cx="27" cy="-198" r="4" fill="#3a0a0c"/>`
   +`<rect x="2" y="-193" width="36" height="84" fill="url(#ey${id})" stroke="#9a6608" stroke-width=".8"/>`+Array.from({length:20},(_,i)=>`<path d="M2 ${-190+i*4}h36" stroke="#9a6608" stroke-opacity=".45"/>`).join('')
   +`<path d="M-3 -150h46v10h-46z" fill="#1b1c20"/><rect x="5" y="-110" width="30" height="14" rx="2" fill="#1b1c20"/><circle cx="13" cy="-103" r="3.4" fill="${on?'#ff3b30':'#4a1512'}"/>`+(on?`<circle cx="13" cy="-103" r="8" fill="#ff3b30" opacity=".35"/>`:'')
   +`<circle cx="27" cy="-103" r="3.6" fill="#8d949b"/><path d="M24.5 -103h5" stroke="#3a3d42" stroke-width="1.2"/>`
   +svTag(0,-12,'5V')+svTag(20,-12,'OUT')+svTag(40,-12,'GND')},
 box:[-8,-306,100,310],pins:{VCC:[0,0],OUT:[20,0],GND:[40,0]},cat:'Photoelectric switch E18-D80NK (NPN NO)',wk:'board-e18-d80nk'});
