// ===== Parts group 7 (21 Dec 2026): weather and air. Cup anemometer (pulse output), Sensirion SPS30 particulate matter sensor, Winsen ZE07-CO
// carbon monoxide module. SCALE: the modules at their real size (1 mm = 7.874 px, mm6); the anemometer, 220 mm across, at a quarter of it
// (1 mm = 1.97 px), one scale for width and height in each.

// ================= cup anemometer =================
// ---------- Three-cup anemometer with pulse output (the user's photo: black cups on a black tube, the metal label band "MYKO ELECTRONICS", the
// flange, the cable; the same body as the RIKA RK100-01). Rotor 220 mm across, 175 mm high: drawn at 1/4 size.
// CHECKED 21 Dec 2026 against the RK100-01 data sheet (RIKA): pulse version (type D) wind speed V = 0.667 x F (m/s, F in Hz), supply 5-24 V DC, range
//   0-30 m/s (0-60 optional), starting threshold < 0.3 m/s, accuracy +-(0.3 + 0.03 V) m/s, 240 g.
//   Assumed: the output is an NPN open collector (pull it up to 3.3 V: a resistor or the pin's pull-up), a square wave with 50 % duty, 2 pulses a
//   turn; the cups stop below 0.3 m/s; the wires: brown + supply, black GND, green pulse.
const ANG=1.9685;   // px a mm at 1/4 size
const anV=p=>g6sup(p,'V+','GND');
// the wind now: the inspector's value, with gusts if chosen (a repeatable pattern)
function anWind(p,t){const w=Math.max(0,sv(p,'wind',5));if((p.attrs||{}).gust!=='on')return w;return Math.max(0,w*(1+0.25*Math.sin(t*0.9)+0.12*Math.sin(t*2.7+1)+0.08*Math.sin(t*5.3)))}
// the pulse train: each edge at its time (the period follows the wind, so a timer's input capture sees the real speed)
function anEdge(p,st,tok){if(st.tok!==tok||!M||!run)return;const t=simNow(),on=anV(p)>=4.5&&!st.burnt,w=on?anWind(p,t):0;st.w=w;
 if(w<0.3){if(st.o!==1){st.o=1;drvDirty();g7kick(p,'PULSE',t)}st.live=false;return}
 const f=w/0.667;st.o=st.o?0:1;st.n+=st.o?0:0.5;drvDirty();g7kick(p,'PULSE',t);st.live=true;sAt(1e6/(2*f),()=>anEdge(p,st,tok))}
regSensor('anemo',{name:'Cup anemometer (pulse)',vmin:0,vmax:99,evt:1,group:'Sensors',pos:[520,160],
 attrs:{wind:'5',gust:'off'},
 state:()=>({o:1,tok:0,live:false,w:0,n:0,rot:0,rt:null}),
 tick(p,st,t){const v=anV(p);if(v>30)partFail(p,st,fmtV(v)+' V on its supply: it takes 5-24 V; its electronics are destroyed.');
  // the rotor angle (for the drawing): 2 pulses a turn
  const w=v>=4.5&&!st.burnt?anWind(p,t):0;if(st.rt!=null&&t>st.rt)st.rot+=(t-st.rt)*(w>=0.3?w/0.667/2:0)*2*Math.PI;st.rt=t;
  if(run&&M&&!st.live&&w>=0.3){st.tok++;anEdge(p,st,st.tok)}
  if(!run||!M||!g6every(st,'chk',t,0.2))return;if(v>0&&v<4.5)mwarn(p,st,'v','the supply is '+fmtV(v)+' V: the anemometer needs 5-24 V.');},
 drive:(p,st,pin)=>pin==='PULSE'&&anV(p)>=4.5&&!st.burnt&&st.o===0?0:null,
 moving:(p,st)=>anV(p)>=4.5&&anWind(p,devNow())>=0.3,
 ins:p=>{const st=devOf(p);return numIn(p,'wind','wind',0,60,0.1,5,'m/s')+`<span>gusts</span>${svSel(p,'gust',[['off','steady'],['on','gusty']],'off')}<span>V+ 5-24 V (brown), GND (black), PULSE (green, open collector: pull it up to 3.3 V). Wind speed = 0.667 x the pulse frequency (m/s): count the pulses for a second, or time one period with a timer's input capture. Now: ${(st.w||0).toFixed(1)} m/s = ${((st.w||0)/0.667).toFixed(2)} Hz.</span>`},
 svg:(p,pw)=>{const st=devOf(p),u=p.id,G=ANG,R=G*85,cx=0,cy=-G*165,tt=devNow();
  // 1/4 size, as in the photo: the round flange with its screws, the black tube (shaded round, left to right) with the metal label band, the hub on top,
  // three thin arms with hemispherical cups (each drawn from where its opening faces now, so the rotor really turns), the coiled cable
  const yh=-G*150,K=0.24,r0=G*24;
  let s=a6defs(u)
   +`<ellipse cx="4" cy="${-G*6}" rx="${G*46}" ry="${G*11}" fill="#000" opacity=".16"/>`
   // the cable: out of the tube's foot, two coils on the left, the three leads to the pins
   +[0,1,2].map(i=>`<ellipse cx="${-G*(96+i*5)}" cy="${-G*(16-i*2.5)}" rx="${G*(46-i*3)}" ry="${G*(12-i)}" fill="none" stroke="#0d0e10" stroke-width="5"/><ellipse cx="${-G*(96+i*5)}" cy="${-G*(16-i*2.5)}" rx="${G*(46-i*3)}" ry="${G*(12-i)}" fill="none" stroke="#3a3d42" stroke-width="1.4" opacity=".7" transform="translate(-1 -1.5)"/>`).join('')
   +`<path d="M${-G*12} ${-G*34}C${-G*30} ${-G*34} ${-G*40} ${-G*20} ${-G*52} ${-G*18}" fill="none" stroke="#0d0e10" stroke-width="5" stroke-linecap="round"/>`
   +`<path d="M${-G*50} ${-G*6}C${-G*30} ${G*2} ${-G*12} ${-G*2} ${-G*6} ${G*1}" fill="none" stroke="#0d0e10" stroke-width="5" stroke-linecap="round"/>`
   // the flange
   +`<ellipse cx="0" cy="${-G*12}" rx="${G*40}" ry="${G*10}" fill="#111214"/><rect x="${-G*40}" y="${-G*18}" width="${G*80}" height="${G*6}" fill="url(#a7rod${u})"/><ellipse cx="0" cy="${-G*18}" rx="${G*40}" ry="${G*10}" fill="#2a2c31"/><ellipse cx="0" cy="${-G*18}" rx="${G*38}" ry="${G*9}" fill="none" stroke="#fff" stroke-opacity=".08" stroke-width="2"/>`
   +[[-28,-17],[28,-17],[0,-25]].map(([x,y])=>`<ellipse cx="${G*x}" cy="${G*y}" rx="${G*3.4}" ry="${G*1.4}" fill="#0a0a0b"/><ellipse cx="${G*x}" cy="${G*y-0.6}" rx="${G*2.4}" ry="${G*0.9}" fill="#55595f"/>`).join('')
   // the tube and its label band
   +`<rect x="${-G*15}" y="${-G*142}" width="${G*30}" height="${G*124}" fill="url(#a7rod${u})"/><ellipse cx="0" cy="${-G*18}" rx="${G*15}" ry="${G*3.6}" fill="#1a1b1e"/>`
   +`<rect x="${-G*15.4}" y="${-G*98}" width="${G*30.8}" height="${G*30}" fill="url(#a7metal${u})"/><path d="M${-G*15.4} ${-G*98}h${G*30.8}M${-G*15.4} ${-G*68}h${G*30.8}" stroke="#4a4f55" stroke-width="1"/>`
   +`<text x="0" y="${-G*87}" fill="#222" font-size="8" text-anchor="middle" font-family="Arial, sans-serif" font-weight="700" font-style="italic">MYKO</text><text x="0" y="${-G*80}" fill="#333" font-size="4.2" text-anchor="middle" font-family="Arial, sans-serif">ELECTRONICS</text><text x="0" y="${-G*73}" fill="#444" font-size="3.4" text-anchor="middle" font-family="Arial, sans-serif">ANEMOMETER 0-30 m/s</text>`
   +`<path d="M${-G*12} ${-G*34}l${-G*3} 0" stroke="#0d0e10" stroke-width="6"/>`;
  // the rotor: arms and cups sorted back to front around the hub
  s+='<!--~-->';const cups=[0,1,2].map(i=>{const a=st.rot+i*2*Math.PI/3;return {a,x:R*Math.cos(a),y:yh+R*K*Math.sin(a),d:Math.sin(a)}}).sort((p,q)=>p.d-q.d);
  const cup=c=>{const k=0.9+0.1*c.d,r=r0*k,nx=-Math.sin(c.a),nz=Math.cos(c.a),rr=Math.max(.6,r*Math.abs(nz)),dr=Math.max(.6,r*Math.abs(nx)),sd=nx>0?-1:1,X=c.x.toFixed(1),Y=c.y.toFixed(1);
   // the silhouette: the dome's half-ellipse on its side and the rim ellipse; inside (dark) when the opening faces you
   const dome=`M${X} ${(c.y-r).toFixed(1)}A${dr.toFixed(1)} ${r.toFixed(1)} 0 0 ${sd>0?1:0} ${X} ${(c.y+r).toFixed(1)}A${rr.toFixed(1)} ${r.toFixed(1)} 0 0 ${sd>0?1:0} ${X} ${(c.y-r).toFixed(1)}z`;
   return a6wire(`M0 ${yh}L${X} ${Y}`,'#1b1c1f',3.6)+`<path d="${dome}" fill="url(#a6dome${u})" stroke="#050506" stroke-width=".8"/>`
    +(nz>0?`<ellipse cx="${X}" cy="${Y}" rx="${rr.toFixed(1)}" ry="${r.toFixed(1)}" fill="#050506" stroke="#3a3d42" stroke-width="1.6"/><ellipse cx="${(c.x-sd*rr*0.15).toFixed(1)}" cy="${(c.y+r*0.2).toFixed(1)}" rx="${(rr*0.6).toFixed(1)}" ry="${(r*0.62).toFixed(1)}" fill="#1c1e22" opacity=".8"/>`
           :`<ellipse cx="${(c.x+sd*dr*0.35).toFixed(1)}" cy="${(c.y-r*0.4).toFixed(1)}" rx="${(Math.max(dr,rr)*0.32).toFixed(1)}" ry="${(r*0.18).toFixed(1)}" fill="#fff" opacity=".2"/>`)};
  s+=cups.filter(c=>c.d<0).map(cup).join('')
   +`<rect x="${-G*11}" y="${yh-G*10}" width="${G*22}" height="${G*20}" fill="url(#a7rod${u})"/><ellipse cx="0" cy="${yh-G*10}" rx="${G*11}" ry="${G*2.6}" fill="#3a3d42"/><ellipse cx="0" cy="${yh+G*10}" rx="${G*11}" ry="${G*2.6}" fill="#111"/>`
   +`<rect x="${-G*14}" y="${-G*146}" width="${G*28}" height="${G*6}" fill="url(#a7rod${u})"/>`
   +cups.filter(c=>c.d>=0).map(cup).join('');
  // the three leads to the pins
  const W=[['#7a4a22','V+'],['#1d1d1f','GND'],['#2a9a3e','PULSE']];
  s+=W.map(([c,n],i)=>a6wire(`M${-G*6} ${G*1}C${-G*2} ${G*1} ${i*20} -16 ${i*20} -8`,c,2.8)).join('')+W.map(([c,n],i)=>`<rect x="${i*20-3}" y="-10" width="6" height="8" fill="url(#a6tin${u})"/>`+upright(p,i*20,10,svTag(i*20,10,n,'middle'))).join('');
  if(run&&M&&anV(p)>=4.5)s+=svState(p,140,-G*190,(st.w||0).toFixed(1)+' m/s · '+((st.w||0)/0.667).toFixed(1)+' Hz');
  return s},
 box:[-240,-400,480,420],pins:{'V+':[0,0],GND:[20,0],PULSE:[40,0]},cat:'Cup anemometer, pulse output (wind speed)',wk:'board-anemometer'});

// ================= SPS30 =================
// ---------- Sensirion SPS30 particulate matter sensor (the user's photo: the steel box with the green top, the black corner, the slots on the sides).
// 40.6 x 40.6 x 12.2 mm, drawn 1:1 in a slanted view (the top's depth at half its length); the 5-way ZHR-5 cable goes to a 0.1 in header.
// CHECKED 21 Dec 2026 against the SPS30 data sheet (Sensirion, version 2.0, 2023): VDD 5 V +-10 % (4.5-5.5 V), 5.5 V absolute 5.5 V on the pins;
//   interface 3.3 V and 5 V; pins 1 VDD, 2 RX (SDA), 3 TX (SCL), 4 SEL (open or VDD = UART, GND = I2C), 5 GND; UART 115200 8N1; SHDLC frames: 7Eh,
//   address 0, command, length, data, checksum (the low byte of the sum of address, command, length and data, inverted), 7Eh; the answer adds a state
//   byte after the command (0 = no error, 01h wrong length, 02h unknown command, 04h illegal parameter, 43h not allowed in this state); 7Eh, 7Dh, 11h
//   and 13h inside a frame are sent as 7Dh followed by the byte XOR 20h; commands 00h start measurement (data 01h, 03h = big-endian floats or 05h =
//   16-bit integers), 01h stop, 03h read measured values (40 bytes of floats or 20 of integers: mass PM1.0, PM2.5, PM4.0, PM10 in ug/m3, number
//   PM0.5, 1.0, 2.5, 4.0, 10 in #/cm3, typical particle size in um; empty when no new value), 10h sleep, 11h wake-up, 56h fan cleaning (10 s), 80h
//   auto-cleaning interval (604800 s), D0h device information, D1h version, D2h status register, D3h reset; a new value every second; the fan runs in
//   measurement mode.
//   Assumed: the mass values split as PM1.0 = 0.75 x PM2.5 and PM4.0 = PM2.5 + 0.6 x (PM10 - PM2.5); number concentrations 6.8 / 8.0 per ug/m3 of PM1.0
//   and a little more for the larger sizes; typical size 0.55 um; the readings follow the air with a 2 s time constant; I2C mode (SEL to GND) is not
//   modelled (it says so); the version answer FW 2.2, HW 7, SHDLC 2.0.
const SPS={baud:115200};
const spsV=p=>g6sup(p,'VDD','GND');
function spsFrame(cmd,state,data){const b=[0,cmd,state,data.length,...data];const ck=(~b.reduce((a,x)=>a+x,0))&255;const o=[0x7E];for(const x of [...b,ck]){if(x===0x7E||x===0x7D||x===0x11||x===0x13)o.push(0x7D,x^0x20);else o.push(x)}o.push(0x7E);return o}
const f32be=v=>{const b=new DataView(new ArrayBuffer(4));b.setFloat32(0,v);return [0,1,2,3].map(i=>b.getUint8(i))};
function spsVals(p,st,t){const a=g5lag(st,'la',Math.max(0,sv(p,'pm25',12)),t,2),b=Math.max(a,g5lag(st,'lb',Math.max(0,sv(p,'pm10',20)),t,2)),pm1=0.75*a,pm4=a+0.6*(b-a);
 const n05=6.8*pm1,n1=8.0*pm1,n25=n1+0.3*(a-pm1),n4=n25+0.05*(pm4-a),n10=n4+0.01*(b-pm4);return [pm1,a,pm4,b,n05,n1,n25,n4,n10,0.55]}
function spsCmd(p,st,cmd,d){const say=(state,data)=>{const f=spsFrame(cmd,state,data||[]);sAt(1000,()=>g7send(p,st,'TX',f,SPS.baud))},t=simNow();
 if(st.sleep&&cmd!==0x11)return;   // asleep: only the wake-up command (after a byte that wakes the interface)
 switch(cmd){
 case 0x00:if(d.length!==2||d[0]!==1||(d[1]!==3&&d[1]!==5))return say(d.length!==2?1:4);if(st.meas)return say(0x43);st.meas=true;st.fmt=d[1];st.m0=t;st.seen=0;ver++;return say(0);
 case 0x01:if(!st.meas)return say(0x43);st.meas=false;ver++;return say(0);
 case 0x03:{if(!st.meas)return say(0x43);const k=Math.floor((t-st.m0)/1);if(k<1||k<=st.seen)return say(0,[]);st.seen=k;st.reads++;const v=spsVals(p,st,t);
  if(st.fmt===3)return say(0,v.flatMap(f32be));return say(0,v.flatMap((x,i)=>{const n=clamp(Math.round(i===9?x*1000:x),0,65535);return [n>>8,n&255]}))}   // 16-bit format: the typical size in nm
 case 0x10:if(st.meas)return say(0x43);say(0);st.sleep=true;ver++;return;
 case 0x11:st.sleep=false;st.woke=false;ver++;return say(0);
 case 0x56:if(!st.meas)return say(0x43);st.clean=t+10;ver++;return say(0);
 case 0x80:if(d.length===1)return say(0,[st.aci>>>24,(st.aci>>16)&255,(st.aci>>8)&255,st.aci&255]);if(d.length===5){st.aci=((d[1]<<24)|(d[2]<<16)|(d[3]<<8)|d[4])>>>0;return say(0)}return say(1);
 case 0xD0:{const s=d[0]===0?'00080000':d[0]===3?'7E3A1C2B9D4F6810':null;if(s==null)return say(4);return say(0,[...g7str(s),0])}
 case 0xD1:return say(0,[2,2,0,7,0,2,0]);
 case 0xD2:{const r=[0,0,0,0,0];return say(0,r)}
 case 0xD3:say(0);sAt(30000,()=>{st.meas=false;st.sleep=false;ver++});return;
 default:mwarn(p,st,'cmd','command '+hex2(cmd)+'h is not an SPS30 command (00h start, 01h stop, 03h read, 10h sleep, 11h wake-up, 56h clean, 80h, D0h-D3h): state 02h.');return say(2)}}
regSensor('sps30',{name:'SPS30 particulate matter sensor',vmin:0,vmax:99,evt:1,group:'Sensors',pos:[360,160],serPin:'RX',vhigh:3.3,rhigh:100,
 attrs:{pm25:'12',pm10:'20'},
 state:()=>({rx:[],esc:false,meas:false,fmt:3,m0:0,seen:0,reads:0,sleep:false,clean:null,aci:604800,fan:0,ft:null}),
 serOn:p=>spsV(p)>=4.5&&g6lv(p.id+':SEL')!==0,serBaud:()=>SPS.baud,serFmt:()=>'8N1',
 serIn(p,st,v,bad){if(bad){st.rx=[];return}if(st.sleep&&!st.woke){st.woke=true;return}
  if(v===0x7E){if(st.rx.length>=4){const b=st.rx;st.rx=[];const ck=(~b.slice(0,-1).reduce((a,x)=>a+x,0))&255;
    if(ck!==b[b.length-1]){mwarn(p,st,'ck','a frame with a wrong checksum (the sum of address, command, length and data, low byte, inverted): ignored.');return}
    if(b[2]!==b.length-4){mwarn(p,st,'len','a frame whose length byte ('+b[2]+') does not match its data ('+(b.length-4)+' bytes): ignored.');return}
    spsCmd(p,st,b[1],b.slice(3,-1));return}st.rx=[];return}
  if(v===0x7D){st.esc=true;return}st.rx.push(st.esc?v^0x20:v);st.esc=false;if(st.rx.length>300)st.rx=[]},
 tick(p,st,t){const v=spsV(p);if(v>6)partFail(p,st,fmtV(v)+' V on VDD, above the SPS30\'s 5.5 V: it is destroyed.');
  if(v<4.5||st.burnt){st.meas=false;st.sleep=false;st.rx=[];return}
  const sp=st.meas?(st.clean&&t<st.clean?2:1):0;if(st.ft!=null&&t>st.ft)st.fan+=(t-st.ft)*sp*25;st.ft=t;
  if(!run||!M||!g6every(st,'chk',t,0.2))return;
  if(g6lv(p.id+':SEL')===0)mwarn(p,st,'i2c','SEL is on GND, which picks the I2C interface: this model only speaks UART. Leave SEL open (or tie it to VDD) for UART.');
  if(v>5.5)mwarn(p,st,'v','VDD is '+fmtV(v)+' V: the SPS30 takes 5 V +-10 %.')},
 drive:(p,st,pin)=>pin==='TX'&&spsV(p)>=4.5&&!st.burnt?1:null,
 moving:(p,st)=>st.meas,
 ins:p=>{const st=devOf(p),v=run&&M&&st.meas?spsVals(p,st,simNow()):null;return numIn(p,'pm25','PM2.5 in the air',0,1000,1,12,'µg/m³')+numIn(p,'pm10','PM10 in the air',0,1000,1,20,'µg/m³')
  +`<span>VDD 5 V, GND; TX to the board's RX, RX to its TX (115200 8N1); SEL open = UART. Frames: 7E 00 cmd len data checksum 7E (checksum = the low byte of the sum, inverted; 7E 7D 11 13 inside are sent as 7D, byte XOR 20h). Start: 7E 00 00 02 01 03 F9 7E (floats); then once a second read: 7E 00 03 00 FC 7E. The answer's data: 10 big-endian floats (PM1.0, PM2.5, PM4.0, PM10 µg/m³, then number concentrations, then the typical size).${v?' Now PM2.5 '+v[1].toFixed(1)+', PM10 '+v[3].toFixed(1)+' µg/m³.':''}</span>`},
 svg:(p,pw)=>{const st=devOf(p),u=p.id,Hh=mm6(12.2),tt=devNow(),A=[-280,-154],B=[172,-90],F=[130,-70];
  // seen from the front corner as in the photo (40.6 mm sides, 12.2 mm high, the left side longer in the view): the green top with the logo and the
  // black outlet corner, the brushed steel left side with its four green windows and the label, the right side with the inlet slots and the dark end
  const P=(sa,tb,h)=>[F[0]+sa*A[0]+tb*B[0],F[1]+sa*A[1]+tb*B[1]-(h||0)],pt=q=>q.map(v=>v.toFixed(1)).join(' '),poly=(q,f,x)=>`<path d="M${q.map(pt).join('L')}Z" fill="${f}"${x||''}/>`;
  let s=a6defs(u)+`<defs><linearGradient id="spg${u}" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#58b62c"/><stop offset=".55" stop-color="#7dd246"/><stop offset="1" stop-color="#5cba30"/></linearGradient>`
   +`<linearGradient id="spl${u}" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#9ea4aa"/><stop offset=".5" stop-color="#c9cdd1"/><stop offset="1" stop-color="#aab0b5"/></linearGradient>`
   +`<linearGradient id="spr${u}" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#8b9197"/><stop offset="1" stop-color="#6f757b"/></linearGradient></defs>`
   +poly([P(0,0),P(1,0),[P(1,0)[0]-30,P(1,0)[1]+14],[F[0]-10,F[1]+22],[P(0,1)[0]+10,P(0,1)[1]+20],P(0,1)],'#000',' opacity=".15"')
   // the left side: brushed steel, its windows and label
   +poly([P(0,0),P(1,0),P(1,0,Hh),P(0,0,Hh)],`url(#spl${u})`,' stroke="#6f757b" stroke-width="1"')
   +[...Array(16)].map((_,i)=>{const h=4+i*(Hh-8)/15;return `<path d="M${pt(P(0.01,0,h))}L${pt(P(0.99,0,h))}" stroke="#fff" stroke-opacity="${i%2?.35:.18}" stroke-width=".7"/>`}).join('')
   +[0.2,0.38,0.56,0.74].map(k=>poly([P(k,0,Hh*.42),P(k+.035,0,Hh*.42),P(k+.035,0,Hh*.58),P(k,0,Hh*.58)],'#3c9a18',' stroke="#235c0c" stroke-width=".6"')).join('')
   +poly([P(0.86,0,Hh*.55),P(0.95,0,Hh*.55),P(0.95,0,Hh*.8),P(0.86,0,Hh*.8)],'#eef0f1',' stroke="#9aa0a6" stroke-width=".6"')
   // the right side: steel, the inlet slots, the dark end
   +poly([P(0,0),P(0,1),P(0,1,Hh),P(0,0,Hh)],`url(#spr${u})`,' stroke="#5f656b" stroke-width="1"')
   +poly([P(0,0.62),P(0,1),P(0,1,Hh),P(0,0.62,Hh)],'#1b1d20')
   +[0.14,0.24,0.34,0.44].map(k=>poly([P(0,k,Hh*.2),P(0,k+.045,Hh*.2),P(0,k+.045,Hh*.85),P(0,k,Hh*.85)],'#0d0e10')).join('')
   +poly([P(0,0.5,Hh*.3),P(0,0.58,Hh*.3),P(0,0.58,Hh*.7),P(0,0.5,Hh*.7)],'#f2f3f4')
   // the top: green, the black outlet corner, the logo along the right-going edge
   +poly([P(0,0,Hh),P(1,0,Hh),P(1,1,Hh),P(0,1,Hh)],`url(#spg${u})`,' stroke="#3d8a17" stroke-width="1"')
   +poly([P(0,0.3,Hh),P(0.4,0.3,Hh),P(0.4,1,Hh),P(0,1,Hh)],'#1d1f22')+poly([P(0.4,0.3,Hh),P(0.42,0.3,Hh),P(0.42,1,Hh),P(0.4,1,Hh)],'#2f6e14')
   +(()=>{const c=P(0.7,0.5,Hh),lb=Math.hypot(...B),la=Math.hypot(...A),m=[B[0]/lb,B[1]/lb,-A[0]/la,-A[1]/la].map(v=>v.toFixed(4)).join(' ');return `<g transform="matrix(${m} ${pt(c)})"><text x="0" y="0" fill="#103a06" font-size="24" text-anchor="middle" font-family="Arial, sans-serif" font-weight="700" letter-spacing="1">SENSIRION</text><text x="0" y="12" fill="#103a06" font-size="8" text-anchor="middle" font-family="Arial, sans-serif" letter-spacing="1.5">THE SENSOR COMPANY</text></g>`})()
   +`<circle cx="${P(0.48,0.6,Hh)[0].toFixed(1)}" cy="${P(0.48,0.6,Hh)[1].toFixed(1)}" r="4.5" fill="#2c6a14"/>`
   // the ZHR-5 cable from under the left side to the five pins
   +['#d72d2d','#f2f2ee','#2a9a3e','#e6c11c','#1d1d1f'].map((c,i)=>{const q=P(0.12+i*0.012,0,0);return a6wire(`M${pt(q)}C${q[0]} ${q[1]+40} ${i*20} -40 ${i*20} -8`,c,2.6)}).join('')
   +['VDD','RX','TX','SEL','GND'].map((n,i)=>`<rect x="${i*20-3}" y="-10" width="6" height="8" fill="url(#a6tin${u})"/>`+upright(p,i*20,10,svTag(i*20,10,n,'middle'))).join('');
  // the fan drawing air in at the slots; faster while it cleans
  s+='<!--~-->';if(st.meas&&run&&M){const n=8;for(let i=0;i<n;i++){const ph=(st.fan*0.05+i/n)%1,q=P(0,0.14+0.32*g5r(i,3),Hh*(0.3+0.5*g5r(i,4))),x=q[0]+40*(1-ph)*0.87,y=q[1]+40*(1-ph)*0.5;
    s+=`<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${(1.4+g5r(i,5)*1.6).toFixed(1)}" fill="#6a6f75" opacity="${(0.2+0.8*ph).toFixed(2)}"/>`}
   const o=P(0.2,0.8,Hh);s+=`<path d="M${pt(o)}l14 -26" stroke="#9fd6ff" stroke-width="2" opacity="${(0.5+0.5*Math.sin(st.fan)).toFixed(2)}"/>`;
   s+=svState(p,60,-430,st.clean&&simNow()<st.clean?'fan cleaning':'measuring · PM2.5 '+spsVals(p,st,simNow())[1].toFixed(1))}
  return s},
 box:[-170,-440,500,460],pins:{VDD:[0,0],RX:[20,0],TX:[40,0],SEL:[60,0],GND:[80,0]},cat:'SPS30 particulate matter sensor (PM1-PM10, UART)',wk:'board-sps30'});

// ================= ZE07-CO =================
// ---------- Winsen ZE07-CO carbon monoxide module (the user's photos: the green board with the blue-capped ME2-CO electrochemical cell, pins on two
// sides). About 23 x 21 mm board, the cell 20 mm across and 16.5 mm high: drawn 1:1 from the front and a little above (depth at 0.3).
// CHECKED 21 Dec 2026 against the ZE07-CO user's manual (Winsen, version 1.7): 0-500 ppm, resolution 0.1 ppm, supply 5-12 V (no reverse-voltage
//   protection), warm-up up to 3 minutes, response and recovery up to 60 s; pins 5 GND, 7 RXD (0-3 V), 8 TXD (0-3 V), 10 DAC (0.4-2 V for 0 to full
//   scale), 14 GND, 15 Vin (1-4, 9 reserved, 2, 6, 11-13 not connected); UART 9600 8N1; it sends FF 04 03 01 HH LL 13 88 CS once a second (initiative
//   upload: gas CO = 04h, unit ppm = 03h, one decimal, concentration (HH x 256 + LL) x 0.1 ppm, full range 1388h = 5000 = 500.0 ppm); FF 01 78 41 00 00
//   00 00 46 switches to question & answer, FF 01 78 40 ... 47 back; in Q&A FF 01 86 00 00 00 00 00 79 asks, the answer FF 86 HH LL 00 00 HH LL CS (the
//   manual's example has the concentration in bytes 2-3 and 6-7); CS = (NOT (byte 1 + ... + byte 7)) + 1.
//   Assumed: the DAC is a straight line, 0.4 V + 1.6 V x ppm / 500; during the warm-up the cell's reading starts high (as electrochemical cells do
//   when first powered) and settles; the reading follows the gas with a 26 s time constant (T90 60 s); in Q&A the answer's bytes 2-3 are the same
//   0.1 ppm units as the upload frame.
const ZEC={full:500,warm:180};
const zeV=p=>g6sup(p,'Vin','GND');
const zeCk=b=>((~b.slice(1,8).reduce((a,x)=>a+x,0))+1)&255;
function zePpm(p,st,t){const gas=clamp(sv(p,'co',5),0,ZEC.full),s0=st.on0==null?t:st.on0,age=t-s0,lag=g5lag(st,'lag',gas,t,26),extra=age<ZEC.warm?40*Math.exp(-age/25):0;return clamp(lag+extra,0,ZEC.full)}
function zeUp(p,st,tok){if(st.tok!==tok||!M||!run)return;if(zeV(p)>=4.5&&!st.burnt&&!st.qa){const c=Math.round(zePpm(p,st,simNow())*10),o=[0xFF,0x04,0x03,0x01,c>>8,c&255,0x13,0x88];o.push(zeCk(o.concat([0])));st.ups++;partSerial(p,st,'TXD',o,9600)}
 sAt(1e6,()=>zeUp(p,st,tok))}
regSensor('ze07co',{name:'ZE07-CO carbon monoxide module',vmin:0,vmax:99,evt:1,group:'Sensors',pos:[360,200],serPin:'RXD',vhigh:3,rhigh:100,
 attrs:{co:'5'},
 state:()=>({on0:null,rx:[],qa:false,tok:0,ups:0,asks:0}),
 serOn:p=>zeV(p)>=4.5,serBaud:()=>9600,serFmt:()=>'8N1',
 serIn(p,st,v,bad){if(bad){st.rx=[];return}const r=st.rx;r.push(v);if(r[0]!==0xFF){r.length=0;return}if(r.length<9)return;const b=r.splice(0,9);
  if(zeCk(b)!==b[8]){mwarn(p,st,'ck','a command with a wrong check byte ((NOT the sum of bytes 1-7) + 1): ignored.');return}
  if(b[2]===0x78){st.qa=b[3]===0x41;ver++;return}
  if(b[2]===0x86){if(!st.qa)mwarn(p,st,'qa','a read request (86h) in initiative upload mode: the module keeps sending once a second anyway. Switch to Q&A first (FF 01 78 41 00 00 00 00 46) to ask yourself.');
   const c=Math.round(zePpm(p,st,simNow())*10),o=[0xFF,0x86,c>>8,c&255,0,0,c>>8,c&255];o.push(zeCk(o.concat([0])));st.asks++;sAt(5000,()=>partSerial(p,st,'TXD',o,9600));return}
  mwarn(p,st,'cmd','command '+hex2(b[2])+'h is not in the ZE07-CO manual (78h mode, 86h read): ignored.')},
 tick(p,st,t){const v=zeV(p);if(v>13)partFail(p,st,fmtV(v)+' V on Vin, above the ZE07-CO\'s 5-12 V: it is destroyed.');
  const on=v>=4.5&&!st.burnt;if(on&&st.on0==null){st.on0=t;st.lag=null;st.qa=false;st.tok++;if(M&&run)sAt(1e6,()=>zeUp(p,st,st.tok))}if(!on){st.on0=null;st.tok++;return}
  if(!run||!M||!g6every(st,'chk',t,0.2))return;if(v<4.8)mwarn(p,st,'v','Vin is '+fmtV(v)+' V: the module takes 5-12 V.')},
 drive:(p,st,pin)=>pin==='TXD'&&zeV(p)>=4.5&&!st.burnt?1:null,
 avolt(p,pin){if(pin!=='DAC'||zeV(p)<4.5||devOf(p).burnt)return null;return +(0.4+1.6*zePpm(p,devOf(p),devNow())/ZEC.full).toFixed(4)},
 vout(p,pin){return this.avolt(p,pin)},analog(p,pin){const v=this.avolt(p,pin);return v==null?null:clamp(Math.round(v/3.3*4095),0,4095)},rs:(p,pin)=>pin==='DAC'?1000:null,
 links:()=>[['GND','GND.2']],
 moving:(p,st)=>zeV(p)>=4.5,
 ins:p=>{const st=devOf(p),c=run&&M&&st.on0!=null?zePpm(p,st,simNow()):null;return numIn(p,'co','CO in the air',0,500,0.1,5,'ppm')
  +`<span>Vin 5-12 V (pin 15), GND (pins 14 and 5); TXD (pin 8) to the board's RX, RXD (pin 7) to its TX, 9600 8N1, 3 V levels. It sends FF 04 03 01 HH LL 13 88 CS every second: CO = (HH x 256 + LL) / 10 ppm. Or read DAC (pin 10): 0.4 V = 0 ppm, 2.0 V = 500 ppm. Warm-up up to 3 minutes.${c!=null?' Now '+c.toFixed(1)+' ppm'+(simNow()-st.on0<ZEC.warm?' (warming up)':'')+'.':''}</span>`},
 svg:(p,pw)=>{const st=devOf(p),u=p.id,on=zeV(p)>=4.5&&!st.burnt,R=mm6(10.1),cx=80,yt=-78,tt=devNow(),Hc=mm6(16.5);
  // seen from the front and a little above (depth at 0.3): the pins hanging down (pins 1-8 in front, 9-15 behind), the board's edge and top, the cell
  // standing on it: the silver body with its label and bar code, the blue cap with the pinhole
  let s=a6defs(u)+`<defs><linearGradient id="zec${u}" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#1a4f9a"/><stop offset=".3" stop-color="#4a9ae8"/><stop offset=".55" stop-color="#2c7ad6"/><stop offset="1" stop-color="#173f80"/></linearGradient>`
   +`<linearGradient id="zew${u}" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#b7bbc0"/><stop offset=".22" stop-color="#f4f5f6"/><stop offset=".45" stop-color="#ffffff"/><stop offset=".75" stop-color="#dfe1e3"/><stop offset="1" stop-color="#a9adb2"/></linearGradient>`
   +`<radialGradient id="zet${u}" cx=".45" cy=".4" r=".7"><stop offset="0" stop-color="#7fbcf2"/><stop offset="1" stop-color="#2468c4"/></radialGradient></defs>`
   +[...Array(7)].map((_,i)=>`<rect x="${10+i*20-1.6}" y="-92" width="3.2" height="78" fill="url(#a6tinh${u})"/>`).join('')+`<rect x="-2" y="-58" width="144" height="14" fill="#16171a"/>`
   +[...Array(8)].map((_,i)=>`<rect x="${i*20-1.8}" y="-40" width="3.6" height="40" fill="url(#a6tinh${u})"/>`).join('')+`<rect x="-10" y="-44" width="160" height="12" fill="#16171a"/>`
   +`<path d="M-20 -52L161 -52L181 -102L0 -102Z" fill="url(#a6bgreen${u})" stroke="#0c4119"/><rect x="-20" y="-52" width="181" height="10" fill="#0c4119"/><rect x="-20" y="-52" width="181" height="2" fill="#2f9e4c"/>`
   +[...Array(8)].map((_,i)=>`<circle cx="${i*20+4}" cy="-58" r="3.2" fill="url(#a6au${u})"/>`).join('')
   +`<g transform="translate(0 -96) scale(1 .5)">${a6res(u,4,0,14,7,'103')+a6cap(u,22,2,12,6)+a6res(u,150,4,14,7,'472')+a6cap(u,154,-14,12,6)}</g>`+a7silk(8,-58,'ZE07',6,'start','#eaf5ec')
   // the cell
   +`<ellipse cx="${cx+10}" cy="${yt}" rx="${R}" ry="${R*0.3}" fill="#000" opacity=".25"/>`
   +`<path d="M${cx+10-R} ${yt}V${yt-Hc+mm6(4)}H${cx+10+R}V${yt}A${R} ${R*0.3} 0 0 1 ${cx+10-R} ${yt}Z" fill="url(#zew${u})"/>`
   +`<path d="M${cx+10-R} ${yt-mm6(1.2)}A${R} ${R*0.3} 0 0 0 ${cx+10+R} ${yt-mm6(1.2)}" fill="none" stroke="#2c7ad6" stroke-width="4"/>`
   +`<text x="${cx+10}" y="${yt-58}" fill="#15171a" font-size="17" text-anchor="middle" font-family="Arial, sans-serif" font-weight="700">ME2-CO</text>`
   +[...Array(26)].map((_,k)=>`<rect x="${cx+10-R+22+k*4.4}" y="${yt-52}" width="${g5r(k,7)>.5?2.4:1.2}" height="16" fill="#15171a"/>`).join('')
   +`<text x="${cx+10}" y="${yt-22}" fill="#15171a" font-size="13" text-anchor="middle" font-family="Arial, sans-serif">6J09XX1</text>`
   +`<path d="M${cx+10-R} ${yt-Hc+mm6(4)}V${yt-Hc}H${cx+10+R}V${yt-Hc+mm6(4)}A${R} ${R*0.3} 0 0 1 ${cx+10-R} ${yt-Hc+mm6(4)}Z" fill="url(#zec${u})"/>`
   +`<ellipse cx="${cx+10}" cy="${yt-Hc}" rx="${R}" ry="${R*0.3}" fill="url(#zet${u})" stroke="#174a8a"/><ellipse cx="${cx+10}" cy="${yt-Hc}" rx="${R*0.86}" ry="${R*0.26}" fill="none" stroke="#a8d0f6" stroke-opacity=".55" stroke-width="2"/>`
   +`<ellipse cx="${cx+10}" cy="${yt-Hc}" rx="2.6" ry="1.2" fill="#0a1a30"/>`
   // the names of the pins used
   +[['GND',80,10],['RXD',120,10],['TXD',140,10],['DAC',30,-22],['GND',110,-22],['Vin',130,-22]].map(([n,x,y])=>upright(p,x,y,svTag(x,y,n,'middle'))).join('');
  // CO molecules drifting down into the pinhole while powered
  s+='<!--~-->';if(on&&run&&M){const n=Math.min(9,1+Math.round(sv(p,'co',5)/40));for(let i=0;i<n;i++){const ph=(tt*0.35+g5r(i,9))%1,a=(g5r(i,2)-0.5)*2.4,d=(1-ph),x=cx+10+Math.sin(a)*d*70,y=yt-Hc-6-d*70*Math.cos(a)*0.8;
    s+=`<g opacity="${(0.3+0.7*ph).toFixed(2)}"><circle cx="${(x-2).toFixed(1)}" cy="${y.toFixed(1)}" r="2.4" fill="#3a3d42"/><circle cx="${(x+2.4).toFixed(1)}" cy="${y.toFixed(1)}" r="2.1" fill="#e25a4a"/></g>`}
   s+=svState(p,cx+10,yt-Hc-80,simNow()-st.on0<ZEC.warm?'warming up · '+zePpm(p,st,simNow()).toFixed(1)+' ppm':zePpm(p,st,simNow()).toFixed(1)+' ppm CO')}
  return s},
 box:[-30,-310,230,330],pins:{GND:[80,0],RXD:[120,0],TXD:[140,0],DAC:[30,-14],'GND.2':[110,-14],Vin:[130,-14]},cat:'ZE07-CO carbon monoxide module (UART + DAC)',wk:'board-ze07co'});
