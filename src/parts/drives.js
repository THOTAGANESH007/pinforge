// ===== Parts group 6 (20 Dec 2026), from the PinForge parts list and the user's photos (14 parts; the Nextion screen had no photo and waits).
// This file: motor drives, RS-485 and analog outputs.
//   VFD + 3-phase motor (Modbus RTU over RS-485, 0-10 V speed input, FWD / REV / X1-X3 terminals), MAX485 RS-485 module, PWM to 0-10 V converter,
//   MCP4725 12-bit DAC, TMC2209 stepper driver (Adafruit board, STEP / DIR and UART), JGB37-520 gear motor with Hall encoder, 4-wire PWM fan.
// The identification, sensing and I/O parts of the group are in accessio.js.
// SCALE (the user, 20 Dec 2026: width and height must keep the real proportions). The boards' header pitch is 20 px for 2.54 mm, so 1 mm = 7.874 px.
// Every module here is drawn at that real size, with one scale for width and height: a 44 x 14 mm board is 346 x 110 px. The mains equipment (the
// VFD and its 3-phase motor) is drawn at half size, 3.937 px a mm, still with one scale for both directions (at full size the drive alone would be
// about 680 x 990 px); their 5 mm terminals then fall on the 20 px grid. Each part says its real size at its top.
const G6=20/2.54,mm6=v=>+(v*G6).toFixed(1);
// the level of a part's input pin through plain wires: another part's output, the board's pins and supplies, a resistor's far end (netLevel).
// Only from a tick or a bus event (never while the nets are being made: drvOf would loop).
function g6in(node){const g=netf(true),r=g(node),me=node.slice(0,node.lastIndexOf(':'));
 for(const m of netMembers(g).get(r)||[]){if(m.startsWith(me+':'))continue;const i=m.lastIndexOf(':'),id=m.slice(0,i);if(id===BID)continue;
  const t=part(id),d=t&&I2CD[t.type];if(d&&d.drive&&!d.rail&&!d.vout){const v=drvOf(m);if(v===0||v===1)return v}}
 const l=netLevel(node);return l==null?null:l.v>1.6?1:0}
const g6pinV=node=>{const l=netLevel(node);return l?l.v:null};
// the level of a control line that only one board pin drives (or GND / 3V3 / 5V), read from the pin itself; anything else on it: lvl().
// Called on every pin edge, so it must not re-make the level cache (lvl does, once per change, for the whole circuit).
const G6LV=new Map();
function g6src(node){const f=netf(),c=G6LV.get(node);if(c&&c.f===f)return c.s;const me=node.slice(0,node.lastIndexOf(':')+1);let src=null,ok=true;
 const mem=netMembers(f).get(f(node))||[];if(mem.some(m=>m.startsWith(BID+':')&&base(m.slice(BID.length+1))=='GND')){G6LV.set(node,{f,s:'GND'});return 'GND'}   // the board's ground: 0 V whatever else is on it
 for(const m of mem){if(m.startsWith(me))continue;
  if(m.startsWith(BID+':')){if(src){ok=false;break}const b=base(m.slice(BID.length+1));src=b;continue}
  const i=m.lastIndexOf(':'),t=part(m.slice(0,i)),d=t&&I2CD[t.type];
  if(!t||t.type=='res'||t.type=='btn'||t.type=='sw'||t.type=='pot'||t.type=='kp'||!d||d.drive||d.rail||d.vout||d.avolt||d.analog||d.links){ok=false;break}}
 const r=ok?src:null;G6LV.set(node,{f,s:r});return r}
function g6lv(node){const l=g6src(node);if(l){if(l=='GND')return 0;if(l=='3V3'||l=='5V')return 1;const s=S[l];if(s&&s.m=='OUTPUT'&&!s.od)return((PWMON[l]&&s.pl!=null)?s.pl:s.pw!=null?(s.pw>0?1:0):s.o)?1:0}return lvl(node)}
// the same as a voltage (a board pin: 3.3 V or 0); anything else: netVolt
function g6vv(node){const l=g6src(node);if(l){if(l=='GND')return {v:0};if(l=='3V3')return {v:3.3};if(l=='5V')return {v:5};const s=S[l];if(s&&s.m=='OUTPUT'&&!s.od)return {v:g6lv(node)?3.3:0,gpio:l}}return netVolt(node)}
// the supply between two pins of a part (0 if none): a source on the + pin, the board's ground on the - pin. Not supV (netCache): this is asked while
// the nets are being made (a part's output or analog value), and netCache would come back here.
function g6sup(p,pos,neg){const f=netf(),st=devOf(p),k='_s'+pos,c=st[k],t=devNow();if(c&&c.f===f&&c.ver===SUPED&&t-c.t<0.02&&t>=c.t)return c.v;
 const v=netHasGnd(f,p.id+':'+neg)?railV(f,p.id+':'+pos):0;st[k]={f,v,t,ver:SUPED};return v}
// bumped when a supply's voltage is edited, so the 20 ms cache above is dropped at once
let SUPED=0;
// a slow check (a wiring warning, a voltage limit) at most every dt seconds of a part's ticks
const g6every=(st,k,t,dt)=>{const o=st['_e'+k];if(o!=null&&t>=o&&t-o<dt)return false;st['_e'+k]=t;return true};
// an output level changed: the nets are made again and the pins see it
function g6set(st,k,v){if(st[k]===v)return;st[k]=v;drvDirty();if(M&&M.setPin)M.setPin()}
// a 2-wire screw terminal block (green), n poles along x from (x, y), pitch d
const g6term=(x,y,n,d,col)=>{let s=`<rect x="${x-d/2}" y="${y-d*0.62}" width="${n*d}" height="${d*1.24}" rx="2" fill="${col||'#1fa152'}" stroke="#0d6a33"/>`;
 for(let i=0;i<n;i++){const cx=x+i*d;s+=`<rect x="${cx-d*0.38}" y="${y-d*0.5}" width="${d*0.76}" height="${d*0.62}" rx="1.5" fill="#000" opacity=".25"/><circle cx="${cx}" cy="${y-d*0.19}" r="${d*0.3}" fill="#c9ced4" stroke="#6d757d" stroke-width=".8"/><path d="M${cx-d*0.2} ${y-d*0.19}h${d*0.4}" stroke="#6d757d" stroke-width="${(d*0.08).toFixed(1)}"/>`}
 return s};
const g6pinH=(x,y)=>`<rect x="${x-4.6}" y="${y-4.6}" width="9.2" height="9.2" fill="#15171a"/><rect x="${x-1.6}" y="${y-1.6}" width="3.2" height="3.2" fill="#d8c27a"/>`;

// ================= RS-485 =================
// Parts with rs485:[A pin, B pin] on the same pair of nets form a bus: a byte one sends reaches the others (garbled when their A / B are swapped).
function rsBus(p){const f=netf(),e=I2CD[p.type].rs485,a=f(p.id+':'+e[0]),b=f(p.id+':'+e[1]),L=[];
 for(const q of parts){if(q.id===p.id)continue;const d=I2CD[q.type]&&I2CD[q.type].rs485;if(!d)continue;const qa=f(q.id+':'+d[0]),qb=f(q.id+':'+d[1]);
  if(qa===a&&qb===b)L.push({q,sw:false});else if(qa===b&&qb===a)L.push({q,sw:true})}return L}
function rsSend(p,bytes,baud,fmt){for(const {q,sw} of rsBus(p)){const d=I2CD[q.type];if(d.rsIn)d.rsIn(q,devOf(q),bytes,baud,fmt,sw,p)}}
const rsSlave=p=>{for(const {q} of rsBus(p)){const d=I2CD[q.type];if(d.rsBaud)return {baud:d.rsBaud(q),fmt:d.rsFmt?d.rsFmt(q):'8N1'}}return null};

// ---------- MAX485 TTL to RS-485 module (the user's photo: the blue board, "C25B", MAX485 in SO-8, RO RE DE DI on the left, VCC B A GND on the right,
// the green A / B screw terminal, R1-R7, C1, C2). 44 x 14 mm, drawn 1:1. A half-duplex transceiver: DI is sent on A / B while DE is high; RO gives
// what is on A / B while RE is low (so with DE high and RE low it hears itself); RE high makes RO high-impedance.
// CHECKED 20 Dec 2026 against the MAX481 / MAX483 / MAX485 / MAX487-MAX491 / MAX1487 data sheet (Maxim 19-0122): VCC 5 V ±5 % (4.75-5.25 V),
//   12 V absolute; DE active high (driver), RE active low (receiver), RO three-state when RE is high; receiver threshold ±0.2 V; 2.5 Mbps;
//   half duplex (A / B shared by driver and receiver). Assumed: the module's 120 ohm termination and bias resistors (R5-R7) keep the idle bus at
//   a 1, so RO is high when nobody sends; RE and DE have no pull resistors (wire them, usually together to one pin); with RE low while sending,
//   the echo reaches RO one character later than on a real board.
const MAX485V=[4.75,5.25];
regSensor('max485',{name:'MAX485 RS-485 module',vmin:0,vmax:99,group:'Communication',pos:[360,300],evt:1,serPin:'DI',vhigh:5,rhigh:100,
 rs485:['A','B'],attrs:{},
 state:()=>({de:0,deLow:-1,deHigh:-1,rx:0,tx:0,col:0}),
 pw:p=>g6sup(p,'VCC','GND'),
 serOn:(p,st)=>{const v=I2CD.max485.pw(p);return v>=3&&g6in(p.id+':DE')===1},
 serBaud:p=>{const s=rsSlave(p);return s?s.baud:9600},serFmt:p=>{const s=rsSlave(p);return s?s.fmt:'8N1'},
 // a byte from the board's TX on DI: onto the bus. If DE fell while it was being sent, its end is lost (the classic mistake: DE released when the
 // last byte is written, not when it has gone out)
 serIn(p,st,v,bad){const t=simNow(),s=rsSlave(p),f=s?s.fmt:'8N1',bits=1+(+f[0]||8)+(f[1]!='N'?1:0)+(+f[2]||1),len=bits/(s?s.baud:9600);
  if(g6in(p.id+':DE')!==1||st.deLow>t-len){bad=true;mwarn(p,st,'deearly','DE went low before the last character had left (it fell '+Math.max(0,(t-st.deLow)*1e3).toFixed(2)+' ms before the stop bit ended): that character is cut off on the bus. Release DE after the transmission-complete flag (TC), not after the data register empties (TXE).')}
  st.tx++;rsSend(p,[{v,bad,t}],s?s.baud:9600,f);
  if(g6in(p.id+':RE')===0&&!bad){mwarn(p,st,'echo','RE is low while sending: the receiver hears the module\'s own characters, so they come back on RO (an echo). Either read and drop them, or drive RE high while DE is high (RE and DE are usually joined).');partSerial(p,st,'RO',[v],s?s.baud:9600,f)}},
 // what another device on the bus sends: out on RO while the receiver is on
 rsIn(p,st,bytes,baud,fmt,sw){const on=I2CD.max485.pw(p)>=3,re=g6in(p.id+':RE'),de=g6in(p.id+':DE');
  if(!on)return;if(sw)mwarn(p,st,'swap','its A and B are swapped against the other device\'s (A goes to A, or 485+, and B to B, or 485-): every bit arrives inverted, so the characters are garbage.');
  if(de===1){st.col++;mwarn(p,st,'col','DE is still high when the other device answers: both drive the bus at once and its answer is lost. Drop DE (and RE) right after your request has gone out.');return}
  if(re!==0){mwarn(p,st,'reoff','RE is high (receiver off) when the other device answers, so RO stays high-impedance and nothing reaches the board. Drive RE low to receive.');return}
  st.rx+=bytes.length;const good=bytes.filter(b=>!b.bad&&!sw).map(b=>b.v);if(sw||bytes.some(b=>b.bad)){partSerial(p,st,'RO',bytes.map(b=>(~b.v)&0xFF),baud,fmt);return}
  partSerial(p,st,'RO',good,baud,fmt)},
 tick(p,st,t){const v=I2CD.max485.pw(p),de=g6lv(p.id+':DE'),re=g6lv(p.id+':RE');if(re!==st.re){st.re=re;drvDirty()}if(de!==st.de){if(de===1)st.deHigh=t;else if(st.de===1)st.deLow=t;st.de=de;ver++}
  if(!g6every(st,'chk',t,0.05))return;
  if(v>12)partFail(p,st,fmtV(v)+' V on VCC, above the MAX485\'s 12 V absolute maximum: it is destroyed.');
  else if(v>0&&(v<MAX485V[0]||v>MAX485V[1]))mwarn(p,st,'vcc','VCC is '+fmtV(v)+' V: the MAX485 is made for 5 V ±5 % (4.75-5.25 V). At 3.3 V use a 3.3 V part (MAX3485); here it is not guaranteed to work.');
  if(de==null&&v>0){if(st.deOpen==null)st.deOpen=t}else st.deOpen=null;
  if(st.deOpen!=null&&t-st.deOpen>1)mwarn(p,st,'deopen','DE is not connected: the driver state is undefined. Wire DE (and RE) to a GPIO pin.')},
 drive:(p,st,pin)=>pin=='RO'&&I2CD.max485.pw(p)>=3&&st.re===0?1:null,
 ins:p=>{const st=devOf(p);return `<span>Board side: VCC 5 V, GND, DI from the board's TX pin, RO to its RX pin, DE and RE to one GPIO (high = send, low = receive). Bus side: A to the other device's A (or 485+), B to B (or 485-), twisted pair. Send: DE high, write the bytes, wait for transmission complete (TC), DE low. Characters on the bus so far: ${st.tx} sent, ${st.rx} received.</span>`},
 svg:(p,pw)=>{const st=devOf(p),id=p.id,on=I2CD.max485.pw(p)>=3,sending=run&&M&&on&&st.de===1;
  let s=`<defs><linearGradient id="mx${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2667c9"/><stop offset="1" stop-color="#174a98"/></linearGradient></defs>`
   +`<rect x="-16" y="-25" width="${mm6(44)}" height="${mm6(14)}" rx="3" fill="url(#mx${id})" stroke="#0c2f66" stroke-width="1.2"/>`
   +svTxt(18,-14,'C25B','#e9f1ff',6,'start',1)
   +['RO','RE','DE','DI'].map((n,i)=>g6pinH(0,i*20)+svTxt(10,i*20+2.2,n,'#e9f1ff',5.4,'start',1)).join('')
   +[0,1,2,3].map(i=>svSmd(30,i*20-3,13,6,'103')+svTxt(48,i*20+2,'R'+(i+1),'#e9f1ff',4.2,'start')).join('')
   +`<rect x="78" y="10" width="46" height="30" rx="1.5" fill="#17181b"/>`+[0,1,2,3].map(i=>`<rect x="${83+i*11}" y="5" width="4" height="5" fill="#c9cdd2"/><rect x="${83+i*11}" y="40" width="4" height="5" fill="#c9cdd2"/>`).join('')
   +svTxt(101,27,'MAX485','#9aa0a8',5,'middle',1)+svTxt(101,-2,'U1','#e9f1ff',4.4)
   +`<rect x="82" y="56" width="40" height="22" rx="2" fill="#c9a36a" stroke="#7a5a2a"/>`+svTxt(102,70,'C1','#3b2a10',5)
   +[[140,-16,'R5'],[140,0,'R6'],[164,0,'R7'],[140,62,'C2']].map(([x,y,n])=>svSmd(x,y,13,6,n=='C2'?'':'203',n=='C2'?'#b99a6a':'')+svTxt(x+6.5,y-2.5,n,'#e9f1ff',4)).join('')
   +`<rect x="146" y="30" width="8" height="5" rx="1" fill="${on?'#ff4a3a':'#5a2a2a'}"${on?' style="filter:drop-shadow(0 0 3px #ff4a3a)"':''}/>`+svTxt(160,34,'D1','#e9f1ff',4,'start')
   // the green A / B screw terminal (5.08 mm), the right-hand header
   +`<rect x="200" y="-12" width="48" height="84" rx="2" fill="#1fa152" stroke="#0d6a33"/>`+[10,50].map(y=>`<rect x="205" y="${y-14}" width="38" height="28" rx="2" fill="#000" opacity=".22"/><circle cx="224" cy="${y}" r="11" fill="#c9ced4" stroke="#6d757d"/><path d="M216 ${y}h16" stroke="#6d757d" stroke-width="2.6"/>`).join('')
   +svTxt(256,13,'A','#e9f1ff',6,'start',1)+svTxt(256,53,'B','#e9f1ff',6,'start',1)
   +['VCC','B','A','GND'].map((n,i)=>g6pinH(314,i*20)+svTxt(304,i*20+2.2,n,'#e9f1ff',5.4,'end',1)).join('');
  if(sending)s+=`<path d="M190 30h-14m4 -4l-4 4l4 4" fill="none" stroke="#7fe6ff" stroke-width="1.6" opacity=".9"/>`;
  return s+(run&&M&&on?svState(p,150,-36,st.de===1?'DE high · sending':g6in(p.id+':RE')===0?'receiving':'idle (RE high)'):'')},
 box:[-18,-48,350,136],pins:{RO:[0,0],RE:[0,20],DE:[0,40],DI:[0,60],VCC:[314,0],B:[314,20],A:[314,40],GND:[314,60]},cat:'MAX485 RS-485 module (UART to RS-485)',wk:'board-max485'});

// ================= VFD and its 3-phase motor =================
// ---------- Variable frequency drive, 1-phase 220 V in, 3-phase out (the user's photo: the dark grey drive with the red 4-digit display, RUN / FWD /
// REV lamps, PRG, arrows, ENTER, RUN and STOP keys, the speed knob, and the green control terminals COM X1 X2 X3 REV FWD +10V; the motor below).
// The photo is a generic small drive (no maker named on it). Its behaviour follows the communication protocol most of these drives share, the
// Inovance MD-series Modbus map (MD310 / MD380 manuals; the same map in the SKI780, CW100 and SKF8000 manuals):
// CHECKED 20 Dec 2026: Modbus RTU, functions 03h (read registers) and 06h (write one register), CRC-16 (A001h); 1000H communication set value
//   -10000..10000 = -100.00..100.00 % of the maximum frequency (used when the frequency source is "communication"); 2000H command: 1 forward run,
//   2 reverse run, 3 forward jog, 4 reverse jog, 5 coast (free) stop, 6 decelerate to stop, 7 fault reset (only with the command source set to
//   communication, P0-02 = 2); 3000H state: 1 forward running, 2 reverse running, 3 stopped; 8000H the fault code; running values 1001H running
//   frequency (0.01 Hz), 1002H bus voltage (0.1 V), 1003H output voltage (V), 1004H output current (0.01 A), 1005H output power (0.1 kW), 1006H
//   output torque (0.1 %), 1007H running speed (rpm), 1008H input terminal flags, 100AH AI1 voltage (0.01 V); parameters P0-xx at F0xxH (kept) or
//   00xxH (not kept): P0-02 command source (0 keypad, 1 terminals, 2 communication), P0-03 frequency source (0 keypad, 2 AI1 0-10 V, 4 keypad knob,
//   9 communication), P0-08 preset frequency (0.01 Hz), P0-10 maximum frequency (0.01 Hz), P0-17 / P0-18 acceleration / deceleration time (0.1 s,
//   0 to the maximum frequency); communication 9600 baud, 8 data bits, no parity, 2 stop bits, address 1, 2 ms answer delay; broadcast address 0
//   (written, not answered); a frame with a wrong CRC or for another address gets no answer; the end of a frame is a silence of 3.5 characters.
//   The terminals are named as on the drive in the photo: FWD / REV run forward / reverse (command source = terminals), X1-X3 the multi-speed
//   inputs (speeds 1-7), each active when joined to COM (NPN: the drive's own 24 V pull-up inside); +10V and AI for a speed potentiometer or a
//   0-10 V signal (AI against COM); 485+ / 485- the RS-485 port.
//   Assumed: the exception answers are the standard Modbus ones (01 function, 02 address, 03 value); STOP on the keypad stops in every command mode;
//   fault 13 when a motor phase is open while running (output phase loss); the drive's outputs are rated 0.75 kW / 4 A; real size about 86 x 126 mm
//   (from the photo's proportions), drawn at half size.
const VFD={baud:9600,fmt:'8N2',jog:2,ms:[0,5,10,20,30,40,45,50]};
const vfdA=p=>p.attrs||(p.attrs={});
const vfdOn=p=>(p.attrs||{}).mains!='off'&&!devOf(p).burnt;
// the motor on U / V / W: its wiring order gives the direction (two phases swapped = the other way); a phase missing: it cannot start
function vfdMotor(p){const f=netf(),st=devOf(p);if(st._mf===f)return st._m;st._mf=f;return st._m=vfdMotor0(p,f)}
function vfdMotor0(p,f){const U=f(p.id+':U'),V=f(p.id+':V'),W=f(p.id+':W');
 for(const q of parts){if(q.type!='motor3ph')continue;const m=['U','V','W'].map(k=>{const n=f(q.id+':'+k);return n===U?0:n===V?1:n===W?2:-1});
  if(m.every(x=>x<0))continue;if(m.some(x=>x<0)||new Set(m).size<3)return {q,open:true};
  const par=(m[0]>m[1])+(m[0]>m[2])+(m[1]>m[2]);return {q,sign:par%2?-1:1}}return null}
// an input terminal is on when it is joined to COM (or pulled low by an open collector / a contact to the ground the board shares with COM)
function vfdDI(p,k){const f=netf(true);if(f(p.id+':'+k)===f(p.id+':COM'))return true;const v=g6pinV(p.id+':'+k);return v!=null&&v<2}
function vfdTarget(p,st){const a=vfdA(p),fmax=Math.max(1,sv(p,'fmax',50)),src=a.fsrc||'0';
 const ms=(vfdDI(p,'X1')?1:0)|(vfdDI(p,'X2')?2:0)|(vfdDI(p,'X3')?4:0);if(ms)return Math.min(fmax,VFD.ms[ms]);
 if(src=='2'){const v=netVolt(p.id+':AI');return clamp((v?v.v:0)/10,0,1)*fmax}
 if(src=='4')return clamp(sv(p,'knob',50)/100,0,1)*fmax;
 if(src=='9')return clamp(st.comm/10000,0,1)*fmax;
 return Math.min(fmax,sv(p,'fset',50))}
// the run command from its source: +1 forward, -1 reverse, 0 stop; jog at 2 Hz
function vfdCmd(p,st){const src=vfdA(p).cmdsrc||'0';if(st.fault)return 0;
 if(src=='1'){if(st.kstop)return 0;const fw=vfdDI(p,'FWD'),rv=vfdDI(p,'REV');return fw&&!rv?1:rv&&!fw?-1:0}
 if(src=='2'){const c=st.mb;return c==1||c==3?1:c==2||c==4?-1:0}
 return st.krun}
function vfdStep(p,st,t){if(st.t==null){st.t=t;return}const dt=t-st.t;if(dt<=0)return;st.t=t;
 if(!vfdOn(p)){st.f=0;st.out=0;return}
 const c=vfdCmd(p,st),jog=(vfdA(p).cmdsrc=='2'&&(st.mb==3||st.mb==4)),tgt=c?(jog?VFD.jog:vfdTarget(p,st)):0,fmax=Math.max(1,sv(p,'fmax',50));
 if(st.coast){st.f=0;st.out=0;st.coast=false}
 if(c&&st.dir&&c!==st.dir&&st.f>0){const r=fmax/Math.max(0.1,sv(p,'dec',10));st.f=Math.max(0,st.f-r*dt);if(st.f<=0)st.dir=c}   // reversing: down to 0, then up the other way
 else{if(c)st.dir=c;const up=tgt>st.f,r=fmax/Math.max(0.1,sv(p,up?'acc':'dec',10));st.f=up?Math.min(tgt,st.f+r*dt):Math.max(tgt,st.f-r*dt)}
 st.out=st.f>0.005||c?1:0;
 const m=vfdMotor(p);if(m&&m.open&&st.f>5){st.fault=13;st.f=0;st.out=0;mwarn(p,st,'e13','fault E013 (output phase loss): one of U, V, W does not reach the motor. The drive stopped; wire all three phases and reset (STOP, or 2000H = 7).')}}
function vfdMon(p,st){const m=vfdMotor(p),ms=m&&!m.open?devOf(m.q):null,V=Math.round(Math.min(1,st.f/50)*220),I=ms?ms.i||0:0,mains=sv(p,'volts',220);
 return {f:st.f,Vbus:mains*1.414,V,I,P:1.732*V*I*0.78/1000,trq:ms?clamp(sv(m.q,'load',60),0,200):0,rpm:ms?Math.abs(Math.round(ms.rpm||0)):0}}
function vfdReg(p,st,r){const a=vfdA(p),mo=vfdMon(p,st),DI=['X1','X2','X3','FWD','REV'].reduce((x,k,i)=>x|(vfdDI(p,k)?1<<i:0),0),ai=netVolt(p.id+':AI');
 const P={2:+(a.cmdsrc||0),3:+(a.fsrc||0),8:Math.round(sv(p,'fset',50)*100),10:Math.round(sv(p,'fmax',50)*100),17:Math.round(sv(p,'acc',10)*10),18:Math.round(sv(p,'dec',10)*10)};
 if((r>>8)==0xF0&&P[r&0xFF]!=null)return P[r&0xFF];
 switch(r){case 0x1000:return st.comm&0xFFFF;case 0x1001:return Math.round(mo.f*100);case 0x1002:return Math.round(mo.Vbus*10);case 0x1003:return mo.V;case 0x1004:return Math.round(mo.I*100);
  case 0x1005:return Math.round(mo.P*10);case 0x1006:return Math.round(mo.trq*10);case 0x1007:return mo.rpm;case 0x1008:return DI;case 0x1009:return 0;case 0x100A:return Math.round(clamp(ai?ai.v:0,0,10.5)*100);
  case 0x3000:return st.fault?3:st.out&&st.dir<0?2:st.out?1:3;case 0x8000:return st.fault||0}return null}
function vfdWrite(p,st,r,v){const a=vfdA(p),pm={2:['cmdsrc',x=>x<=2?String(x):null],3:['fsrc',x=>[0,2,4,9].includes(x)?String(x):null],8:['fset',x=>x<=sv(p,'fmax',50)*100?(x/100).toFixed(2):null],
  10:['fmax',x=>x>=5000&&x<=32000?(x/100).toFixed(2):null],17:['acc',x=>x>=1&&x<=65000?(x/10).toFixed(1):null],18:['dec',x=>x>=1&&x<=65000?(x/10).toFixed(1):null]};
 if(r==0x1000){const s=v>32767?v-65536:v;if(s<-10000||s>10000)return 3;st.comm=s;return 0}
 if(r==0x2000){if(v<1||v>7)return 3;if((a.cmdsrc||'0')!='2'){mwarn(p,st,'p002','a run command arrived on 2000H but the command source P0-02 is '+(a.cmdsrc||'0')+' ('+['keypad','terminals'][+(a.cmdsrc||0)]+'): it is ignored. Write 2 to P0-02 first (address 0002H, or F002H to keep it).');return 0}
  if(v==7){st.fault=0;st.kstop=0;return 0}if(v==5){st.mb=0;st.coast=true;return 0}if(v==6){st.mb=0;return 0}st.kstop=0;st.mb=v;return 0}
 const lo=r&0xFF,hi=r>>8;if((hi==0xF0||hi==0x00)&&pm[lo]){const x=pm[lo][1](v);if(x==null)return 3;a[pm[lo][0]]=x;ver++;return 0}
 return 2}
function vfdFrame(p,st){const b=st.rx.map(x=>x.v),bad=st.rx.some(x=>x.bad);st.rx=[];if(!vfdOn(p))return;
 if(bad||b.length<4){st.crcErr++;return}const c=mbCrc(b.slice(0,-2));if(((b[b.length-1]<<8)|b[b.length-2])!==c){st.crcErr++;mwarn(p,st,'crc','a Modbus frame with a wrong CRC arrived: no answer (CRC-16, polynomial A001h, low byte first).');return}
 const ad=b[0],fn=b[1],me=Math.round(sv(p,'addr',1));if(ad!==me&&ad!==0)return;
 const u16=i=>(b[i]<<8)|b[i+1],ex=e=>mbFrame([ad,fn|0x80,e]);let out=null;
 if(fn==3){if(b.length!=8)return;const s=u16(2),n=u16(4);if(n<1||n>12)out=ex(3);else{const R=[];for(let i=0;i<n;i++){const v=vfdReg(p,st,s+i);if(v==null){R.length=0;break}R.push(v)}out=R.length?mbFrame([ad,3,2*n,...R.flatMap(v=>[(v>>8)&255,v&255])]):ex(2)}}
 else if(fn==6){if(b.length!=8)return;const e=vfdWrite(p,st,u16(2),u16(4));out=e?ex(e):mbFrame(b.slice(0,6))}
 else out=ex(1);
 st.req++;if(ad===0)return;   // broadcast: done, not answered
 sAt(Math.max(2,sv(p,'delay',2))*1000,()=>{st.ans++;rsSend(p,out.map(v=>({v,bad:false})),VFD.baud,VFD.fmt)})}
regSensor('vfd',{name:'VFD (frequency drive)',vmin:0,vmax:99,group:'Motors and actuators',pos:[560,260],evt:1,
 rs485:['485+','485-'],rsBaud:()=>VFD.baud,rsFmt:()=>VFD.fmt,
 attrs:{mains:'on',volts:'220',cmdsrc:'0',fsrc:'0',fset:'50.00',fmax:'50.00',acc:'10.0',dec:'10.0',addr:'1',knob:'50'},
 state:()=>({t:null,f:0,dir:1,out:0,krun:0,kstop:0,mb:0,comm:0,coast:false,fault:0,rx:[],ftok:0,req:0,ans:0,crcErr:0,dph:0}),
 rsIn(p,st,bytes){if(!vfdOn(p))return;for(const x of bytes)st.rx.push(x);if(st.rx.length>64)st.rx.splice(0,st.rx.length-64);const tok=++st.ftok;
  sAt(3.5*11/VFD.baud*1e6,()=>{if(st.ftok===tok)vfdFrame(p,st)})},
 rail:(p,pin)=>pin=='+10V'&&vfdOn(p)?10:0,railNeg:()=>'COM',
 act(p,st,a){const src=vfdA(p).cmdsrc||'0';if(a=='run'){if(src=='0'){st.krun=1;st.kstop=0}else log('VFD: the RUN key works when the command source P0-02 is 0 (keypad); it is '+src+' now.')}
  else if(a=='stop'){if(st.fault){st.fault=0;st.kstop=0}else{st.krun=0;st.mb=0;st.kstop=src=='1'?1:0}}else if(a=='mains'){vfdA(p).mains=vfdOn(p)?'off':'on';if(!vfdOn(p)){st.krun=0;st.mb=0}}ver++;rdraw()},
 tick(p,st,t){if(st.t!=null&&t>=st.t&&t-st.t<0.002)return;vfdStep(p,st,t);
  if(g6every(st,'gpio',t,0.25))for(const k of ['X1','X2','X3','FWD','REV']){const n=netVolt(p.id+':'+k);if(n&&n.gpio)mwarn(p,st,'gpio'+k,'its '+k+' terminal is wired straight to the board\'s '+n.gpio+': the drive pulls its inputs up to its own 24 V, which would reach the pin. Switch the terminal to COM through an optocoupler (PC817) or a relay contact.')}
  if((vfdA(p).cmdsrc||'0')=='1'&&st.kstop&&!vfdDI(p,'FWD')&&!vfdDI(p,'REV'))st.kstop=0},
 moving:(p,st)=>vfdOn(p)&&(st.f>0||st.out),
 ins:p=>{const st=devOf(p),a=vfdA(p),mo=vfdMon(p,st);return `<button data-sact="run" class="tb" style="padding:4px 10px">RUN</button><button data-sact="stop" class="tb" style="padding:4px 10px">STOP / RESET</button><button data-sact="mains" class="tb" style="padding:4px 10px">Mains off / on</button>`
  +`<span>P0-02 command source</span>${svSel(p,'cmdsrc',[['0','0: keypad (RUN / STOP)'],['1','1: terminals (FWD / REV to COM)'],['2','2: communication (Modbus 2000H)']],'0')}`
  +`<span>P0-03 frequency source</span>${svSel(p,'fsrc',[['0','0: preset frequency P0-08'],['2','2: AI 0-10 V'],['4','4: keypad knob'],['9','9: communication (1000H)']],'0')}`
  +numIn(p,'fset','P0-08 preset frequency',0,320,0.01,50,'Hz')+numIn(p,'fmax','P0-10 maximum frequency',50,320,0.01,50,'Hz')+numIn(p,'acc','P0-17 acceleration time',0.1,6500,0.1,10,'s')+numIn(p,'dec','P0-18 deceleration time',0.1,6500,0.1,10,'s')
  +numIn(p,'knob','keypad knob',0,100,1,50,'%')+numIn(p,'addr','Fd-02 Modbus address',1,247,1,1,'')
  +`<span>now: ${mo.f.toFixed(2)} Hz${st.out?(st.dir<0?' reverse':' forward'):' stopped'} · ${mo.I.toFixed(2)} A${st.fault?' · fault E0'+st.fault:''} · Modbus ${st.req} requests, ${st.ans} answers${st.crcErr?', '+st.crcErr+' bad frames':''}</span>`
  +`<span>RS-485: 485+ to the MAX485's A, 485- to its B. 9600 baud, 8 data bits, no parity, 2 stop bits, address ${Math.round(sv(p,'addr',1))}. Write 2 to 0002H (command source = communication), 9 to 0003H (frequency source = communication), the speed to 1000H (10000 = 100 % of the maximum frequency) and 1 (forward), 2 (reverse) or 6 (stop) to 2000H; read 1001H (frequency, 0.01 Hz), 1004H (current, 0.01 A), 3000H (1 forward, 2 reverse, 3 stopped). Terminals: FWD / REV / X1-X3 are on when joined to COM (through an optocoupler or a relay, never a GPIO pin straight); AI takes 0-10 V against COM. U, V, W go to the motor.</span>`},
 svg:(p,pw)=>{const st=devOf(p),id=p.id,on=vfdOn(p);vfdStep(p,st,devNow());const mo=vfdMon(p,st),fv=st.out?mo.f:sv(p,'fset',50),fz=st.fault?'E0'+String(st.fault).padStart(2,'0'):fv>=100?fv.toFixed(1):fv.toFixed(2).padStart(5,'0'),dp=fz.indexOf('.')-1;
  const seg=(x,y,ch,c)=>svTxt(x,y,ch,c,22,'middle',1);
  let s=`<defs><linearGradient id="vf${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#3d4148"/><stop offset="1" stop-color="#23262b"/></linearGradient></defs>`
   // the case (86 x 126 mm at half size: 339 x 496 px), the mains cable at the top, the keypad, the label, the terminal cover
   +`<path d="M-70 -455h339v486h-339z" fill="url(#vf${id})" stroke="#111"/><rect x="-62" y="-447" width="323" height="470" rx="4" fill="none" stroke="#5a5f68"/>`
   +[-40,-6,28].map((x,i)=>`<path d="M${x} -455V-520" stroke="${['#d33','#e8c21e','#2c9a3c'][i]}" stroke-width="7" stroke-linecap="round"/>`).join('')+svTxt(70,-500,'1 Ph. 220 V','#9aa0a8',9,'start',1)
   +`<rect x="-46" y="-430" width="290" height="250" rx="6" fill="#2b2e34" stroke="#111"/>`
   +`<rect x="10" y="-416" width="210" height="62" rx="3" fill="#120a08" stroke="#000"/>`;
  if(on){const str=st.fault?fz:fz;let i=0;for(const ch of str){if(ch=='.')continue;s+=seg(60+i*36,-374,ch,'#ff3a24');i++}s+=dp>=0?`<circle cx="${60+dp*36+18}" cy="-372" r="3" fill="#ff3a24"/>`:''}
  s+=[['RUN',st.out&&on],['FWD',on&&st.out&&st.dir>0],['REV',on&&st.out&&st.dir<0]].map(([n,l],i)=>`<circle cx="-24" cy="${-406+i*20}" r="4.4" fill="${l?'#ff3a24':'#3b1010'}"${l?' style="filter:drop-shadow(0 0 3px #ff3a24)"':''}/>`+svTxt(-14,-403+i*20,n,'#c9ced4',7,'start',1)).join('')
   // the speed knob and the keys
   +`<circle cx="-2" cy="-292" r="30" fill="#1a1c20" stroke="#000"/><g transform="rotate(${(-135+clamp(sv(p,'knob',50),0,100)*2.7).toFixed(1)} -2 -292)"><circle cx="-2" cy="-292" r="22" fill="#33363c"/><rect x="-4" y="-312" width="4" height="12" rx="2" fill="#d8dde3"/></g>`
   +[['PRG',60,-330],['▲',120,-330],['<',60,-292],['>',178,-292],['ENTER',120,-254],['▼',120,-292]].map(([n,x,y])=>`<rect x="${x-24}" y="${y-14}" width="48" height="28" rx="5" fill="#3a3e45" stroke="#15171a"/>`+svTxt(x,y+4,n,'#e1e5ea',n.length>2?8:11,'middle',1)).join('')
   +`<rect x="150" y="-336" width="58" height="34" rx="6" fill="#2f9a43" stroke="#145a22"/>`+svTxt(179,-314,'RUN','#f2fff4',11,'middle',1)
   +`<rect x="180" y="-262" width="58" height="34" rx="6" fill="#c9302a" stroke="#6a1410"/>`+svTxt(209,-240,'STOP','#fff2f0',10,'middle',1)
   +`<rect x="-46" y="-168" width="290" height="70" rx="3" fill="#e8e9ea" stroke="#999"/>`+svTxt(-34,-148,'⚠ WARNING:','#2b2e34',9,'start',1)+svTxt(-34,-132,'Read the user manual before operation.','#2b2e34',7.4,'start')
   +svTxt(-34,-118,'Risk of electric shock.','#2b2e34',7.4,'start')+svTxt(-34,-104,'Wait 10 minutes after removing power.','#2b2e34',7.4,'start')
   // the green control terminal strip: COM X1 X2 X3 REV FWD +10V, then AI, 485+, 485- (5 mm a terminal)
   +`<rect x="-14" y="-16" width="232" height="30" rx="2" fill="#1fa152" stroke="#0d6a33"/>`
   +['COM','X1','X2','X3','REV','FWD','+10V','AI','485+','485-'].map((n,i)=>`<circle cx="${i*20+4}" cy="0" r="7" fill="#c9ced4" stroke="#6d757d"/><path d="M${i*20-1} 0h10" stroke="#6d757d" stroke-width="1.8"/>`+svTxt(i*20+4,-22,n,'#e8e9ea',6.4,'middle',1)).join('')
   // U V W to the motor, at the bottom
   +['U','V','W'].map((n,i)=>`<rect x="${200+i*30-9}" y="28" width="18" height="16" rx="2" fill="#2a2d33" stroke="#000"/><circle cx="${200+i*30}" cy="40" r="5" fill="#c9ced4"/>`+svTxt(200+i*30,24,n,'#e8e9ea',7,'middle',1)).join('');
  return s+(run&&M&&on?svState(p,100,-470,st.fault?'fault E0'+st.fault:st.out?mo.f.toFixed(2)+' Hz '+(st.dir<0?'REV':'FWD')+' · '+mo.I.toFixed(2)+' A':'stopped'):'')},
 box:[-72,-524,345,572],pins:{COM:[4,0],X1:[24,0],X2:[44,0],X3:[64,0],REV:[84,0],FWD:[104,0],'+10V':[124,0],AI:[144,0],'485+':[164,0],'485-':[184,0],U:[200,40],V:[230,40],W:[260,40]},cat:'VFD frequency drive (1-phase in, 3-phase out, Modbus RTU, 0-10 V)',wk:'board-vfd'});

// ---------- 3-phase induction motor (the photo: the blue motor under the drive, cooling fins, terminal box, shaft). Here: 4 poles (1500 rpm
// synchronous at 50 Hz), rated 0.37 kW, 1400 rpm, 1.9 A at 220 V delta. Speed = 30 x frequency minus the slip (100 rpm at full load, in
// proportion to the load); two phases swapped turn it the other way; a phase missing, it hums and does not start. Real size about 190 x 125 mm,
// drawn at half size like the drive.
// CHECKED 20 Dec 2026: n = 120 f / poles (induction motor synchronous speed), slip a few per cent at rated load (IEC 60034 motors of this size,
//   1370-1420 rpm); swapping two supply phases reverses an induction motor. Assumed: the motor's data above (a typical 0.37 kW 4-pole motor),
//   no-load current 55 % of rated, current in proportion to the load above it; the speed follows the drive's ramp (the drive limits the change).
regSensor('motor3ph',{name:'3-phase induction motor',vmin:0,vmax:99,group:'Motors and actuators',pos:[560,520],evt:1,
 attrs:{load:'60'},
 state:()=>({t:null,rpm:0,ang:0,i:0}),
 tick(p,st,t){if(st.t!=null&&t>=st.t&&t-st.t<0.002)return;const f=netf();if(st._vf!==f){st._vf=f;st._v=parts.find(q=>q.type=='vfd'&&(()=>{const m=vfdMotor(q);return m&&m.q.id===p.id})())}const v=st._v;const dt=st.t==null?0:Math.max(0,t-st.t);st.t=t;
  let tgt=0,I=0;if(v){const vs=devOf(v),m=vfdMotor(v);vfdStep(v,vs,t);if(m&&!m.open&&vs.out&&vfdOn(v)){const ld=clamp(sv(p,'load',60),0,150)/100;tgt=m.sign*(vs.dir||1)*Math.max(0,30*vs.f-100*ld*Math.min(1,vs.f/10));I=1.9*(0.55+0.45*ld)*Math.min(1,0.3+vs.f/50)}
   if(m&&m.open&&vs.out)mwarn(p,st,'open','one of its three phases is not connected: a 3-phase motor with a phase open hums and does not start (and overheats). Wire U, V and W.')}
  const k=Math.exp(-dt/0.3);st.rpm=tgt+(st.rpm-tgt)*k;st.ang=(st.ang+st.rpm*6*dt)%360;st.i=I},
 amps:(p,st)=>null,
 moving:(p,st)=>Math.abs(st.rpm)>0.5,
 ins:p=>numIn(p,'load','mechanical load',0,150,1,60,'%')+`<span>Rated 0.37 kW, 4 poles: 1500 rpm synchronous at 50 Hz, 1400 rpm at full load (the slip grows with the load); 1.9 A at 220 V (delta). Wire U, V, W to the drive's U, V, W; swap any two to reverse it. Now ${Math.round(devOf(p).rpm)} rpm, ${(devOf(p).i||0).toFixed(2)} A.</span>`,
 svg:(p,pw)=>{const st=devOf(p),id=p.id;
  let s=`<defs><linearGradient id="m3${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4a7fd6"/><stop offset=".5" stop-color="#2d5fb8"/><stop offset="1" stop-color="#1d4288"/></linearGradient></defs>`
   // body 190 x 125 mm at half size: fins, the fan cover (left), the front flange and shaft (right), feet, the terminal box on top with U V W
   +`<rect x="-150" y="30" width="300" height="236" rx="40" fill="url(#m3${id})" stroke="#13306a"/>`+Array.from({length:9},(_,i)=>`<path d="M-120 ${58+i*22}h250" stroke="#163a7c" stroke-width="5" opacity=".55"/>`).join('')
   +`<rect x="-196" y="52" width="52" height="192" rx="18" fill="#2a59ad" stroke="#13306a"/>`+Array.from({length:7},(_,i)=>`<path d="M-190 ${70+i*24}h40" stroke="#163a7c" stroke-width="3"/>`).join('')
   +`<rect x="150" y="62" width="22" height="172" rx="6" fill="#2a59ad" stroke="#13306a"/>`+`<rect x="-110" y="262" width="60" height="18" fill="#1d4288"/><rect x="60" y="262" width="60" height="18" fill="#1d4288"/>`
   +`<rect x="172" y="136" width="46" height="24" rx="3" fill="#c9ced4" stroke="#6d757d"/>`
   +`<rect x="-46" y="-6" width="112" height="44" rx="6" fill="#2d5fb8" stroke="#13306a"/>`+['U','V','W'].map((n,i)=>`<circle cx="${i*30}" cy="10" r="7" fill="#c9ced4" stroke="#6d757d"/>`+svTxt(i*30,30,n,'#e8f0ff',7,'middle',1)).join('');
  // the shaft end seen turning: a key on the coupling disc
  s+=`<circle cx="232" cy="148" r="22" fill="#9aa1a9" stroke="#5a6068"/><g transform="rotate(${(st.ang||0).toFixed(1)} 232 148)"><rect x="228" y="126" width="8" height="12" fill="#3a3e45"/><circle cx="232" cy="148" r="6" fill="#5a6068"/></g>`;
  return s+(run&&M?svState(p,30,-22,Math.abs(st.rpm)<1?'stopped':Math.round(Math.abs(st.rpm))+' rpm '+(st.rpm<0?'reverse':'forward')+' · '+st.i.toFixed(2)+' A'):'')},
 box:[-200,-34,456,318],pins:{U:[0,10],V:[30,10],W:[60,10]},cat:'3-phase induction motor (0.37 kW, 4 poles)',wk:'board-motor3ph'});

// ================= analog outputs =================
// ---------- PWM to 0-10 V converter (the user's photo: the blue 33 x 33 mm board with three green screw terminals, the blue trimmer, the 5V / 24V
// jumper, the regulator). It measures the duty cycle of the PWM on its input and gives 0-10 V for 0-100 %.
// CHECKED 20 Dec 2026 against the module's sheet (the "PWM to voltage" module description: Robu / Electropeak / Shopify PDF): supply 12-30 V
//   (> 100 mA); PWM 1-3 kHz; input level 4.5-10 V peak with the jumper on "5V", 12-24 V with it on "24V"; 0-100 % gives 0-10 V; error up to 5 %;
//   no input after power-up: 0 V; terminals VCC GND (power), PWM GND (input), VOUT GND (output). Assumed: the output settles with a 30 ms time
//   constant; the trimmer sets the full-scale (10.00 V here, no error); a 3.3 V PWM (below the 4.5 V the "5V" setting needs) is converted but warned
//   about; its output can drive up to 10 mA (a few kilo-ohms).
// the converter's input fed by a PC817 channel (high-side switch): high while that channel conducts and its other side has a supply, open (= low:
// the module's input is an LED) while it is off. The channels on the input are found once per net layout.
function pwmOpto(p,st){const g=netf(true);if(st._og!==g){st._og=g;const r=g(p.id+':PWM');st._och=[];
  for(const q of st._opto)for(let n=1;n<=4;n++){const a=g(q.id+':V'+n),b=g(q.id+':GO'+n);if(a===r||b===r)st._och.push({o:devOf(q),n,other:a===r?q.id+':GO'+n:q.id+':V'+n,vf:null,v:0})}}
 const nf=netf();for(const c of st._och){if(!c.o.on[c.n-1])continue;if(c.vf!==nf){c.vf=nf;c.v=railV(nf,c.other)}if(c.v>0)return 1}return 0}
regSensor('pwm10v',{name:'PWM to 0-10 V converter',vmin:0,vmax:99,group:'Chips and converters',pos:[360,320],evt:1,
 attrs:{jumper:'5V',span:'10.00'},
 state:()=>({t:null,lv:null,rise:null,fall:null,per:null,hi:null,last:null,out:0,duty:0,hz:0}),
 links:()=>[['GND','GND.2'],['GND','GND.3']],
 pw:p=>g6sup(p,'VCC','GND'),
 tick(p,st,t){const v=I2CD.pwm10v.pw(p);if(v>32)partFail(p,st,fmtV(v)+' V on VCC: the module takes 12-30 V; it is destroyed.');if(st.burnt)return;
  const f=netf();if(st._of!==f){st._of=f;const g=netf(true),r=g(p.id+':PWM');st._opto=parts.filter(q=>q.type=='pc817'&&[1,2,3,4].some(n=>g(q.id+':V'+n)===r||g(q.id+':GO'+n)===r))}
  for(const q of st._opto)DEVT.pc817(q,devOf(q),t);   // an optocoupler feeding the input: its state first (it may tick after this part)
  const l=(st._opto.length?pwmOpto(p,st):g6lv(p.id+':PWM'))===1?1:0;if(l===st.lv&&st.t!=null&&t>=st.t&&t-st.t<5e-4)return;if(l!==st.lv){if(l===1){if(st.rise!=null&&st.fall!=null&&st.fall>st.rise){st.per=t-st.rise;st.hi=st.fall-st.rise}st.rise=t}else if(l===0)st.fall=t;st.lv=l;st.last=t}
  // the measured duty: from whole periods; no edge for 50 ms: a steady level (0 % or 100 %)
  let d=st.duty;if(st.per&&t-st.last<0.05&&st.per<0.05){d=clamp(st.hi/st.per,0,1);st.hz=1/st.per}else if(st.last==null||t-st.last>=0.05){d=st.lv===1&&st.last!=null?1:0;st.hz=0}st.duty=d;
  const tgt=v>=10?Math.min(d*sv(p,'span',10),v-1.5):0,dt=st.t==null?0:Math.max(0,t-st.t);st.t=t;st.out=tgt+(st.out-tgt)*Math.exp(-dt/0.03);
  if(!g6every(st,'chk',t,0.05))return;
  if(v>0&&v<12)mwarn(p,st,'vcc','VCC is '+fmtV(v)+' V: the module needs 12-30 V (below 12 V the output cannot reach 10 V).');
  st.badHz=st.hz&&(st.hz<950||st.hz>3150)?(st.badHz||0)+1:0;
  if(st.badHz>8)mwarn(p,st,'hz','the PWM is '+Math.round(st.hz)+' Hz: the module reads 1-3 kHz; outside that its reading is not guaranteed. Set the timer to 1-3 kHz.');
  const nv=netVolt(p.id+':PWM'),pk=nv&&nv.v>0?nv.v:null,j=(p.attrs||{}).jumper||'5V';
  if(pk!=null&&l===1){if(j=='5V'&&pk<4.5)mwarn(p,st,'lvl','its PWM input gets '+fmtV(pk)+' V peaks: with the jumper on "5V" the module is made for 4.5-10 V. A 3.3 V pin is below that: use a transistor or a 5 V-tolerant pin in open-drain mode with a pull-up to 5 V.');
   if(j=='24V'&&pk<12)mwarn(p,st,'lvl24','the jumper is on "24V" (12-24 V peaks) but the PWM is only '+fmtV(pk)+' V: move the jumper to "5V".')}},
 vout:(p,pin)=>{if(pin!='VOUT')return null;const st=devOf(p);return I2CD.pwm10v.pw(p)>=10&&!st.burnt?+st.out.toFixed(4):null},
 avolt(p,pin){return this.vout(p,pin)},analog(p,pin){const v=this.vout(p,pin);return v==null?null:clamp(Math.round(v/3.3*4095),0,4095)},rs:(p,pin)=>pin=='VOUT'?100:null,
 moving:(p,st)=>I2CD.pwm10v.pw(p)>=10,
 ins:p=>`<span>jumper (PWM level)</span>${svSel(p,'jumper',[['5V','5V: 4.5-10 V peaks'],['24V','24V: 12-24 V peaks']],'5V')}`+numIn(p,'span','trimmer: output at 100 %',5,11,0.01,10,'V')
  +`<span>VCC 12-30 V and GND (power), PWM and GND (input), VOUT and GND (0-10 V out). The PWM must be 1-3 kHz; 0-100 % gives 0-10 V. Now: ${Math.round(devOf(p).duty*100)} %${devOf(p).hz?' at '+Math.round(devOf(p).hz)+' Hz':''} → ${devOf(p).out.toFixed(2)} V.</span>`,
 svg:(p,pw)=>{const st=devOf(p),id=p.id,on=I2CD.pwm10v.pw(p)>=10,j=(p.attrs||{}).jumper||'5V',T=mm6(5);
  // 33 x 33 mm: x -40..220, y -220..40
  let s=`<defs><linearGradient id="pv${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2a74d0"/><stop offset="1" stop-color="#1a4c97"/></linearGradient></defs>`
   +`<rect x="-40" y="-220" width="${mm6(33)}" height="${mm6(33)}" rx="5" fill="url(#pv${id})" stroke="#0d2c63" stroke-width="1.2"/>`
   +[[-28,-208],[208,-208],[-28,28],[208,28]].map(([x,y])=>`<circle cx="${x}" cy="${y}" r="7" fill="#e3e6ea"/><circle cx="${x}" cy="${y}" r="4.2" fill="#0d1a30"/>`).join('')
   // power terminal (bottom left, VCC GND side by side), input and output terminals (top right: PWM GND, VOUT GND)
   +`<rect x="-24" y="${10-T*0.6}" width="${T*2+10}" height="${T*1.2}" rx="2" fill="#1fa152" stroke="#0d6a33"/>`
   +[0,T].map(x=>`<circle cx="${x.toFixed(1)}" cy="10" r="11" fill="#c9ced4" stroke="#6d757d"/><path d="M${(x-8).toFixed(1)} 10h16" stroke="#6d757d" stroke-width="2.6"/>`).join('')
   +`<rect x="76" y="-216" width="${T*2+10}" height="${T*1.2}" rx="2" fill="#1fa152" stroke="#0d6a33"/><rect x="${76+T*2+18}" y="-216" width="${T*2+10}" height="${T*1.2}" rx="2" fill="#1fa152" stroke="#0d6a33"/>`
   +[0,1,2,3].map(i=>{const x=[100,100+T,100+2*T+18,100+3*T+18][i];return `<circle cx="${x.toFixed(1)}" cy="-196" r="11" fill="#c9ced4" stroke="#6d757d"/><path d="M${(x-8).toFixed(1)} -196h16" stroke="#6d757d" stroke-width="2.6"/>`}).join('')
   +svTxt(100,-162,'PWM','#e9f1ff',6,'middle',1)+svTxt(100+T,-162,'GND','#e9f1ff',6,'middle',1)+svTxt(118+2*T,-162,'VOUT','#e9f1ff',6,'middle',1)+svTxt(118+3*T,-162,'GND','#e9f1ff',6,'middle',1)
   +svTxt(0,-16,'VCC','#e9f1ff',6,'middle',1)+svTxt(T,-16,'GND','#e9f1ff',6,'middle',1)
   // the trimmer, the LM358, the small parts, the regulator, the 5V / 24V jumper, the power LED
   +`<rect x="-26" y="-176" width="36" height="34" rx="2" fill="#2a59c9" stroke="#0d2c63"/><circle cx="-8" cy="-159" r="9" fill="#e8e8e8"/><path d="M-12 -163l8 8" stroke="#888" stroke-width="2"/>`
   +`<rect x="40" y="-118" width="48" height="30" rx="1.5" fill="#17181b"/>`+[0,1,2,3].map(i=>`<rect x="${44+i*11}" y="-123" width="4" height="5" fill="#c9cdd2"/><rect x="${44+i*11}" y="-88" width="4" height="5" fill="#c9cdd2"/>`).join('')
   +svSmd(96,-120,14,7,'')+svSmd(96,-100,14,7,'')+svSmd(40,-72,14,7,'')+svSmd(64,-72,14,7,'')+svSmd(40,-40,14,7,'','#b99a6a')
   +`<rect x="120" y="-118" width="30" height="26" rx="1.5" fill="#f2f2ee" stroke="#999"/><rect x="124" y="-112" width="22" height="14" fill="#1d1e21"/>`+svTxt(135,-84,'PC817','#e9f1ff',4.4)
   +`<rect x="150" y="-60" width="52" height="46" rx="2" fill="#2d3036" stroke="#000"/><rect x="156" y="-14" width="10" height="14" fill="#c9cdd2"/><rect x="186" y="-14" width="10" height="14" fill="#c9cdd2"/><rect x="160" y="-72" width="32" height="12" fill="#9aa0a8"/>`
   +`<rect x="176" y="-150" width="16" height="48" rx="1" fill="#141518"/>`+[0,1,2].map(i=>`<rect x="182" y="${-146+i*16}" width="4" height="4" fill="#d8c27a"/>`).join('')
   +`<rect x="173" y="${j=='5V'?-150:-134}" width="22" height="32" rx="2" fill="#1b1b1b" stroke="#000"/>`+svTxt(198,-140,'5V','#e9f1ff',5.6,'start',1)+svTxt(198,-108,'24V','#e9f1ff',5.6,'start',1)
   +`<rect x="100" y="-40" width="10" height="6" rx="1" fill="${on?'#ff4a3a':'#5a2a2a'}"${on?' style="filter:drop-shadow(0 0 3px #ff4a3a)"':''}/>`;
  return s+(run&&M&&on?svState(p,90,-236,Math.round(st.duty*100)+' % → '+st.out.toFixed(2)+' V'):'')},
 box:[-42,-252,264,300],pins:{VCC:[0,10],GND:[T6(),10],PWM:[100,-196],'GND.2':[100+T6(),-196],VOUT:[118+2*T6(),-196],'GND.3':[118+3*T6(),-196]},cat:'PWM to 0-10 V converter (1-3 kHz in, 0-10 V out)',wk:'board-pwm-10v'});
function T6(){return mm6(5)}

// ---------- MCP4725 12-bit DAC (the user's photo: the red breakout with OUT GND SCL SDA VCC GND, the ADDR jumper and two mounting holes). VOUT =
// VDD x code / 4096. 16.8 x 17.8 mm, drawn 1:1.
// CHECKED 20 Dec 2026 against the MCP4725 data sheet (Microchip DS22039D): VDD 2.7-5.5 V (6.5 V absolute); address 1100 A2 A1 A0 with A2 A1 = 00
//   on the MCP4725A0 (60h, 61h with A0 high), A0 the ADDR pin; standard, fast and high-speed I2C (3.4 MHz); fast mode write: 0 0 PD1 PD0 D11-D8,
//   D7-D0 (repeatable); write DAC register (C2 C1 C0 = 010) and write DAC register and EEPROM (011): command byte with PD1 PD0 in bits 2-1, then
//   D11-D4, then D3-D0 in the high nibble; the output changes at the acknowledge of the last data byte; read: 5 bytes (RDY/BSY POR x x x PD1 PD0 x,
//   D11-D4, D3-D0 0000, the EEPROM: x PD1 PD0 x D11-D8, D7-D0); EEPROM write takes 25 ms typical (50 ms maximum), RDY/BSY = 0 meanwhile;
//   power-down 01 / 10 / 11 = 1 k / 100 k / 500 k to ground, output off; general call reset (00h, 06h: reload from EEPROM) and wake-up (00h, 09h);
//   at power-up the DAC register takes the EEPROM's value. Assumed: the factory EEPROM is 000h (0 V, PD 00); the board's pull-ups 4.7 k to VCC
//   (SparkFun's) and ADDR on GND = 60h; the output settles at once (the data sheet's 6 µs); EEPROM writes while busy are ignored.
const DACEE={};
const dacEE=p=>DACEE[p.id]||(DACEE[p.id]={code:0,pd:0});
const dacAddr=p=>0x60|((p.attrs||{}).addr=='VCC'?1:0);
const dacSpec={name:'MCP4725 DAC',vmin:2.7,vmax:5.5,vabs:6.5,pull:4700,maxHz:3.4e6,group:'Chips and converters',pos:[360,200],evt:1,
 attrs:{addr:'GND'},
 state:()=>({on:false,code:0,pd:0,por:1,busy:0,wb:[],ri:0,gc:false,n:0}),
 match:(p,a)=>a===dacAddr(p)?'d':a===0?'g':null,
 start(p,st,rw,t,sub){if(sub=='g'&&rw)return false;st.wb=[];st.ri=0;st.gc=sub=='g';return true},
 write(p,st,b,t){const w=st.wb;w.push(b);
  if(st.gc){if(w.length==1){if(b==6){const e=dacEE(p);st.code=e.code;st.pd=e.pd;ver++}else if(b==9){st.pd=0;ver++}}return true}
  const c=w[0];
  if((c>>6)==0){   // fast mode: pairs of bytes, each pair an update
   if(w.length%2==0){const h=w[w.length-2];st.pd=(h>>4)&3;st.code=((h&15)<<8)|b;st.n++;ver++}return true}
  const cmd=(c>>5)&7;if(cmd!=2&&cmd!=3){mwarn(p,st,'cmd','command byte '+hex2(c)+'h is not a write command (C2 C1 C0 = 010 write DAC, 011 write DAC and EEPROM, or 00 fast mode).');return true}
  if(w.length==3){const code=(w[1]<<4)|(b>>4),pd=(c>>1)&3;st.code=code;st.pd=pd;st.n++;ver++;
   if(cmd==3){if(t<st.busy)mwarn(p,st,'busy','an EEPROM write while the last one is still being written (RDY/BSY = 0, 25-50 ms): read the status byte first. This one is not stored.');
    else{const e=dacEE(p);e.code=code;e.pd=pd;st.busy=t+0.025}}}
  return true},
 read(p,st,ack,t){const e=dacEE(p),b=[(t>=st.busy?0x80:0)|(st.por?0x40:0)|(st.pd<<1),st.code>>4,(st.code&15)<<4,(e.pd<<5)|(e.code>>8),e.code&255],v=st.ri<5?b[st.ri]:0xFF;st.ri++;return v},
 stop(){},
 tick(p,st,t){const pw=devPower(p);if(!pw.on){st.on=false;return}if(!st.on){st.on=true;const e=dacEE(p);st.code=e.code;st.pd=e.pd;st.por=1;ver++}},
 avolt(p,pin){if(pin!='OUT')return null;const pw=devPower(p),st=devOf(p);if(!pw.on||st.pd)return pw.on?0:null;return +(pw.v*st.code/4096).toFixed(5)},
 vout(p,pin){return pin=='OUT'?this.avolt(p,pin):null},
 analog(p,pin){const v=this.avolt(p,pin);return v==null?null:clamp(Math.round(v/3.3*4095),0,4095)},
 rs:(p,pin)=>pin=='OUT'?(devOf(p).pd?[0,1000,100000,500000][devOf(p).pd]:1):null,
 links:()=>[['GND','GND.2']],
 ins:p=>{const st=devOf(p),e=dacEE(p);return `<span>ADDR jumper</span>${svSel(p,'addr',[['GND','GND: address 60h'],['VCC','VCC: address 61h']],'GND')}<span>VCC 2.7-5.5 V; OUT = VCC x code / 4096. Write 40h, then the 12-bit code as two bytes (high 8 bits, then the low 4 bits in the top of the next byte); 60h also stores it in the EEPROM (used at power-up; 25-50 ms to write). Now: code ${st.code} (${hex2(st.code>>8)}${hex2(st.code)}h)${st.pd?', powered down ('+['','1 k','100 k','500 k'][st.pd]+' to GND)':''}; EEPROM ${e.code}.</span>`},
 svg:(p,pw)=>{const st=devOf(p),id=p.id,on=pw&&pw.on,v=on?I2CD.mcp4725.avolt(p,'OUT'):null;
  // 16.8 x 17.8 mm: x -16..116, y -126..14
  return `<defs><linearGradient id="dc${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e2363a"/><stop offset="1" stop-color="#b8181d"/></linearGradient></defs>`
   +`<rect x="-16" y="-126" width="${mm6(16.8)}" height="${mm6(17.8)}" rx="3" fill="url(#dc${id})" stroke="#6a0e10" stroke-width="1.2"/>`
   +[[0,-108],[100,-108]].map(([x,y])=>`<circle cx="${x}" cy="${y}" r="11" fill="#f0c8c8"/><circle cx="${x}" cy="${y}" r="7" fill="#2a0808"/>`).join('')
   +svTxt(50,-104,'MCP4725','#fff2f2',8.4,'middle',1)
   +svSmd(-6,-84,16,8,'2.2k')+svSmd(-6,-68,16,8,'')+svSmd(-6,-52,16,8,'','#b99a6a')
   +`<rect x="38" y="-82" width="22" height="30" rx="1.5" fill="#17181b"/>`+[0,1,2].map(i=>`<rect x="${34}" y="${-78+i*10}" width="4" height="3" fill="#c9cdd2"/><rect x="${60}" y="${-78+i*10}" width="4" height="3" fill="#c9cdd2"/>`).join('')
   +svSmd(72,-84,16,8,'103')+`<rect x="74" y="-64" width="22" height="9" rx="1" fill="#e9c46a"/><rect x="74" y="-64" width="${(p.attrs||{}).addr=='VCC'?22:14}" height="9" rx="1" fill="#c9a03a"/>`
   +`<g transform="translate(104 -40) rotate(-90)">${svTxt(0,0,'GND ADDR VCC','#fff2f2',4.4,'middle')}</g>`
   +['OUT','GND','SCL','SDA','VCC','GND'].map((n,i)=>`<g transform="translate(${i*20+2} -12) rotate(-90)">${svTxt(0,0,n,'#fff2f2',5.4,'start',1)}</g><circle cx="${i*20}" cy="0" r="6" fill="#d9b45c"/><circle cx="${i*20}" cy="0" r="3" fill="#1a0606"/>`).join('')
   +(run&&M&&on?svState(p,50,-140,(st.pd?'powered down':'code '+st.code+' → '+v.toFixed(3)+' V')):'')},
 box:[-18,-152,136,168],pins:{OUT:[0,0],GND:[20,0],SCL:[40,0],SDA:[60,0],VCC:[80,0],'GND.2':[100,0]},cat:'MCP4725 12-bit DAC (I²C)',wk:'board-mcp4725'};
regSensor('mcp4725',dacSpec);D.mcp4725.i2c=1;dacSpec.nobus=0;

// ================= motion =================
// ---------- TMC2209 stepper driver on Adafruit's breakout (the user's photo: the black board, the green 6-way terminal + - 2B 2A 1A 1B, "22 35V" capacitor,
// the TMC2209 in the middle, the ILimit 0->2A trimmer, F B S lamps, the SPRD jumper, pins VDD GND DIR STEP MS1 MS2 DIAG INDEX UART EN). 26.6 x 24.1 mm, 1:1.
// CHECKED 20 Dec 2026 against the TMC2209 data sheet (Trinamic / ADI, rev. 1.09) and Adafruit's guide (product 6121): VM 4.75-29 V (29 V absolute),
//   VIO 3-5 V; standalone microsteps from MS1 / MS2 (MS2 MS1: 00 = 8, 01 = 32, 10 = 64, 11 = 16), in UART mode MS1 / MS2 are the address 0-3; a step
//   on each STEP rising edge (both edges with dedge, CHOPCONF bit 29), direction from DIR (inverted by GCONF.shaft); EN (ENN) high switches the motor
//   off; UART on PDN_UART: one wire, 8N1, its own rate from 9600 to 500 k baud (taken from the sync byte); write = 05h, address, register | 80h, 4 data
//   bytes MSB first, CRC-8 (polynomial 07h, bits LSB first); read request = 05h, address, register, CRC; the answer (after SENDDELAY, 8 bit times by
//   default) = 05h, FFh, register, 4 data bytes, CRC; IFCNT counts good writes; registers GCONF 00h (reset 0101h), GSTAT 01h (reset bit set at power-up,
//   cleared by writing 1), IFCNT 02h, SLAVECONF 03h, IOIN 06h (version 21h), IHOLD_IRUN 10h, TPOWERDOWN 11h (20), TSTEP 12h, TPWMTHRS 13h, TCOOLTHRS
//   14h, VACTUAL 22h (non-zero: the driver turns the motor itself, VACTUAL x 0.715 microsteps a second, STEP ignored), SGTHRS 40h, SG_RESULT 41h,
//   COOLCONF 42h, MSCNT 6Ah, CHOPCONF 6Ch (reset 10000053h: MRES 0 = 256, intpol), DRV_STATUS 6Fh, PWMCONF 70h (C10D0024h); MRES is used instead of
//   MS1 / MS2 when GCONF.mstep_reg_select = 1; the INDEX output marks the first microstep of the 4-full-step sequence; Adafruit: ILimit 0-2 A.
//   Assumed: the board pulls MS1, MS2 and EN low (1/8 steps, enabled), the UART pin to the board's TX through 1 k and to its RX straight (one
//   wire); the board's RX also hears what it sends (the echo), here one character late; the motor current is IRUN / 31 of the trimmer's setting.
const TMC_MS={'00':8,'01':32,'10':64,'11':16},TMC_MRES=[256,128,64,32,16,8,4,2,1];
const tmcCrc=b=>{let c=0;for(let x of b){for(let i=0;i<8;i++){c=((c>>7)^(x&1))&1?((c<<1)^7)&255:(c<<1)&255;x>>=1}}return c};
function tmcReset(st){st.r={0x00:0x101,0x01:1,0x03:0,0x10:0x00071F0A,0x11:20,0x13:0,0x14:0,0x22:0,0x40:0,0x42:0,0x6C:0x10000053,0x70:0xC10D0024};st.ifc=0}
const tmcAddr=p=>(g6lv(p.id+':MS1')===1?1:0)|(g6lv(p.id+':MS2')===1?2:0);
function tmcMs(p,st){if(st.r&&(st.r[0]>>7)&1)return TMC_MRES[(st.r[0x6C]>>24)&15]||256;return TMC_MS[(g6lv(p.id+':MS2')===1?'1':'0')+(g6lv(p.id+':MS1')===1?'1':'0')]}
function tmcFrame(p,st){const b=st.rx;if(b.length<4)return;
 if(b[0]!=0x05){st.rx=[];return}
 const wr=b.length>=3&&(b[2]&0x80);if(wr&&b.length<8)return;if(!wr&&b.length<4)return;const n=wr?8:4,f=b.slice(0,n);st.rx=b.slice(n);
 if(tmcCrc(f.slice(0,n-1))!==f[n-1]){mwarn(p,st,'crc','a UART datagram with a wrong CRC (CRC-8, polynomial 07h, each byte LSB first): ignored.');return}
 if(f[1]!==tmcAddr(p))return;const reg=f[2]&0x7F;
 if(wr){const v=((f[3]<<24)|(f[4]<<16)|(f[5]<<8)|f[6])>>>0;st.ifc=(st.ifc+1)&255;
  if(reg==1){st.r[1]&=~v}else st.r[reg]=v;if(reg==0x22){st.vt=null}ver++;return}
 const val=tmcRead(p,st,reg),o=[0x05,0xFF,reg,(val>>>24)&255,(val>>16)&255,(val>>8)&255,val&255];o.push(tmcCrc(o));
 const sdn=(st.r[3]>>8)&15,sd=sdn<2?8:(sdn|1)*8,bit=1/(st.baud||115200);sAt((Math.max(sd,10)*bit+2/(st.baud||115200))*1e6,()=>partSerial(p,st,'UART',o,st.baud||115200))}
function tmcRead(p,st,reg){const ms=tmcMs(p,st);switch(reg){
 case 0x02:return st.ifc;case 0x06:return (0x21<<24)|(g6in(p.id+':EN')===1?1:0)|(g6in(p.id+':MS1')===1?4:0)|(g6in(p.id+':MS2')===1?8:0)|(st.diag?16:0)|(st.step?128:0)|(g6in(p.id+':DIR')===1?512:0);
 case 0x12:{const r=st.rate||0;return r>0?Math.min(0xFFFFF,Math.round(12e6/(r*256/ms))):0xFFFFF}
 case 0x41:return st.stall?0:510;case 0x6A:return tmcMscnt(st);
 case 0x6F:{const I=tmcAmps(p,st);return ((st.ot?2:0)|((Math.round(I/2*31)&31)<<16)|(st.rate>0?0:0x80000000))>>>0}
 default:return st.r[reg]!=null?st.r[reg]>>>0:0}}
const tmcMscnt=st=>((Math.round(st.e*16)%1024)+1024)%1024;   // 1/256 microsteps over 4 full steps (e is in 1/16 full steps)
function tmcAmps(p,st){const I=clamp(sv(p,'ilim',1),0,2),irun=((st.r[0x10]>>8)&31)+1;return I*irun/32}
regSensor('tmc2209',{name:'TMC2209 stepper driver',vmin:0,vmax:99,evt:1,group:'Motors and actuators',pos:[400,260],serPin:'UART',stepDrv:1,
 attrs:{ilim:'1.00'},
 state:()=>{const s={e:0,ev:[],ev0:0,step:0,rise:-1,dir:0,vm:0,vio:0,on:0,rx:[],baud:115200,diag:0,stall:0,rate:0,lt:null,vt:null,vac:0};tmcReset(s);return s},
 serOn:p=>g6sup(p,'VDD','GND')>=3,serBaud:(p,st)=>st.baud||115200,serFmt:()=>'8N1',
 serIn(p,st,v,bad){if(bad)return;partSerial(p,st,'UART',[v],st.baud||115200);st.rx.push(v);if(st.rx.length>32)st.rx.shift();tmcFrame(p,st)},
 tick(p,st,t){const vm=g6sup(p,'+','-'),vio=g6sup(p,'VDD','GND');st.vm=vm;st.vio=vio;
  if(vm>29)partFail(p,st,fmtV(vm)+' V on the motor supply, above the TMC2209\'s 29 V absolute maximum: the driver is destroyed.');
  if(vio>5.5)partFail(p,st,fmtV(vio)+' V on VDD (VIO, 3-5 V): the driver is destroyed.');if(st.burnt)return;
  const on=vio>=3&&vm>=4.75;if(on&&!st.on){tmcReset(st);st.r[1]=1}st.on=on;
  if(vm>0&&vm<4.75)mwarn(p,st,'vm','the motor supply is '+fmtV(vm)+' V: the TMC2209 needs 4.75-29 V; it stays off.');
  if(!on)return;
  // the baud rate follows the board's UART (the driver takes it from the sync byte)
  const u=uartRxAt(p.id+':UART');if(u&&M.uartBit){const bc=M.uartBit(u.k);if(bc)st.baud=Math.round(M.sysclk()/bc)}
  const ms=tmcMs(p,st),en=g6lv(p.id+':EN')!==1,vac=st.r[0x22]|0;
  // VACTUAL: the driver makes the steps itself
  if(vac){const sgn=vac&0x800000?-1:1,mag=vac&0x800000?(0x1000000-(vac&0xFFFFFF)):(vac&0xFFFFFF),rate=mag*12e6/(1<<24);if(st.vt==null)st.vt=t;
   const n=Math.floor((t-st.vt)*rate);if(n>0){st.vt+=n/rate;const d=sgn*16/ms*n*((st.r[0]>>3)&1?-1:1);st.e+=d;st.ev.push([t,d]);st.rate=rate}return}
  const s=g6lv(p.id+':STEP')===1?1:0,dir=(g6lv(p.id+':DIR')===1?1:-1)*((st.r[0]>>3)&1?-1:1),dedge=(st.r[0x6C]>>29)&1;
  if(s!==st.step){st.step=s;if(s||dedge){if(st.lt!=null)st.rate=1/Math.max(1e-6,t-st.lt);st.lt=t;
    if(!en)mwarn(p,st,'en','EN is high, so the motor outputs are off: the steps are counted but the motor does not turn. Drive EN low (the board pulls it low when it is left open).');
    const d=dir*16/ms;st.e+=d;st.ev.push([t,d]);if(st.ev.length>4096){st.ev.splice(0,2048);st.ev0+=2048}}}
  if(st.lt!=null&&t-st.lt>0.5)st.rate=0;
  const I=tmcAmps(p,st);st.ot=I>1.8?1:0;g6set(st,'idx',tmcMscnt(st)<256/ms?1:0)},
 out(p){const st=devOf(p);return{e:st.e,ev:st.ev,ev0:st.ev0,on:!st.burnt&&!!st.on&&g6in(p.id+':EN')!==1,I:tmcAmps(p,st),vm:st.vm}},
 drive:(p,st,pin)=>pin=='INDEX'&&st.on?st.idx?1:0:pin=='DIAG'&&st.on?(st.diag?1:0):null,
 ins:p=>{const st=devOf(p);return numIn(p,'ilim','ILimit trimmer (current)',0,2,0.01,1,'A')+`<span>VDD 3-5 V (logic) and GND; + and - the motor supply 4.75-29 V; 1A / 1B one coil, 2A / 2B the other. STEP rising edge = one microstep (MS1 / MS2 open = 1/8: 1600 steps a turn on a 200-step motor), DIR the direction, EN low = on. UART (optional): the board's TX to UART through 1 k, its RX to UART straight; address from MS1 / MS2 (0 when both are low); write 05 00 (reg | 80) d3 d2 d1 d0 CRC, read 05 00 reg CRC. Microsteps now 1/${tmcMs(p,st)}; current ${tmcAmps(p,st).toFixed(2)} A; IFCNT ${st.ifc}.</span>`},
 svg:(p,pw)=>{const st=devOf(p),id=p.id,on=st.on&&!st.burnt,P=mm6(3.5);
  // 26.6 x 24.1 mm: x -14.5..195, y -176..14
  let s=`<rect x="-14.5" y="-176" width="${mm6(26.6)}" height="${mm6(24.1)}" rx="8" fill="#17181b" stroke="#000"/>`
   +[[-3,-158],[183,-158],[4,-42],[176,-42]].map(([x,y])=>`<circle cx="${x}" cy="${y}" r="10" fill="#c9a24a"/><circle cx="${x}" cy="${y}" r="6.4" fill="#08090a"/>`).join('')
   // the green 6-way terminal (3.5 mm): + - 2B 2A 1A 1B
   +`<rect x="${90-3*P}" y="-176" width="${6*P}" height="${P*1.9}" rx="2" fill="#2fb04a" stroke="#14632a"/>`
   +[0,1,2,3,4,5].map(i=>{const x=90-2.5*P+i*P;return `<rect x="${(x-P*0.4).toFixed(1)}" y="-168" width="${(P*0.8).toFixed(1)}" height="${(P*0.9).toFixed(1)}" rx="2" fill="#000" opacity=".3"/><circle cx="${x.toFixed(1)}" cy="-156" r="${(P*0.32).toFixed(1)}" fill="#c9ced4" stroke="#6d757d"/><path d="M${(x-6).toFixed(1)} -156h12" stroke="#6d757d" stroke-width="2"/>`+svTxt(x,-114,['⊕','⊖','2B','2A','1A','1B'][i],'#f2f2f2',8,'middle',1)}).join('')
   +svTxt(-2,-130,'TMC','#f2f2f2',7.6,'start',1)+svTxt(0,-120,'2209','#f2f2f2',7.6,'start',1)+svTxt(176,-130,'ILimit','#f2f2f2',7,'middle',1)+svTxt(176,-120,'0->2A','#f2f2f2',6.6,'middle',1)
   +`<circle cx="12" cy="-86" r="20" fill="#d9dde2" stroke="#8a9097"/><circle cx="12" cy="-86" r="15" fill="#c2c7cd"/>`+svTxt(12,-90,'22','#2b2e34',7,'middle',1)+svTxt(12,-80,'35V','#2b2e34',6,'middle',1)
   +`<rect x="64" y="-104" width="50" height="50" rx="2" fill="#2a2c31" stroke="#000"/>`+svTxt(89,-82,'TMC2209','#8a9097',5.6,'middle',1)+svTxt(89,-74,'GERMANY','#8a9097',4.4,'middle')
   +`<rect x="160" y="-104" width="34" height="34" rx="3" fill="#f2f2f2" stroke="#aaa"/><circle cx="177" cy="-87" r="11" fill="#e0c46a"/><g transform="rotate(${(-130+clamp(sv(p,'ilim',1)/2,0,1)*260).toFixed(0)} 177 -87)"><path d="M177 -96v8" stroke="#6a5a2a" stroke-width="3"/></g>`
   +['F','B','S'].map((n,i)=>`<rect x="${124+i*12}" y="-104" width="7" height="12" rx="1" fill="${n=='S'&&on&&st.step?'#ffd84a':n=='B'&&on?'#4aa8ff':'#e8e8e8'}"/>`+svTxt(127.5+i*12,-84,n,'#f2f2f2',6,'middle',1)).join('')
   +`<rect x="20" y="-58" width="16" height="16" rx="2" fill="#c9a24a"/><path d="M24 -50l4 -4l4 4" stroke="#17181b" stroke-width="2" fill="none"/><g transform="translate(46 -40) rotate(-90)">${svTxt(0,0,'SPRD','#f2f2f2',5,'start',1)}</g>`
   +svSmd(54,-50,14,7,'')+svSmd(74,-50,14,7,'','#b99a6a')+svSmd(120,-60,14,7,'2002')+svSmd(140,-60,14,7,'')
   +['VDD','GND','DIR','STEP','MS1','MS2','DIAG','INDEX','UART','EN'].map((n,i)=>`<circle cx="${i*20}" cy="0" r="6.4" fill="#c9a24a"/><circle cx="${i*20}" cy="0" r="3.2" fill="#08090a"/>`+svTxt(i*20,i%2?-18:-28,n,'#f2f2f2',6.2,'middle',1)).join('');
  return s+(run&&M&&on?svState(p,90,-190,(g6in(p.id+':EN')===1?'off (EN high)':'1/'+tmcMs(p,st)+' · '+tmcAmps(p,st).toFixed(2)+' A'+(st.r[0x22]?' · VACTUAL':''))):'')},
 box:[-16,-200,214,216],pins:{VDD:[0,0],GND:[20,0],DIR:[40,0],STEP:[60,0],MS1:[80,0],MS2:[100,0],DIAG:[120,0],INDEX:[140,0],UART:[160,0],EN:[180,0],
  '+':[+(90-2.5*mm6(3.5)).toFixed(1),-156],'-':[+(90-1.5*mm6(3.5)).toFixed(1),-156],'2B':[+(90-0.5*mm6(3.5)).toFixed(1),-156],'2A':[+(90+0.5*mm6(3.5)).toFixed(1),-156],'1A':[+(90+1.5*mm6(3.5)).toFixed(1),-156],'1B':[+(90+2.5*mm6(3.5)).toFixed(1),-156]},
 cat:'TMC2209 stepper driver (Adafruit, STEP / DIR + UART)',wk:'board-tmc2209'});

// ---------- JGB37-520 DC gear motor with Hall encoder, 12 V (the user's photo: the silver gearbox and motor can, the black encoder cap, the 6-wire
// cable). A brushed motor (same model as the DC motor part: speed from the voltage, current from the back-voltage) with a magnetic encoder on the
// motor shaft: 11 pulses a motor turn on A and B in quadrature, so 11 x the gear ratio a turn of the output shaft (330 at 1:30).
// CHECKED 20 Dec 2026 against the maker's table (Jiali / Chihai GM37-520, 12 V, rcdrone's copy): 1:30 = 200 rpm no load, 0.1 A no load, 1.2 A stall,
//   starts at 1.5 V; ratios 6.25-810 (960-7 rpm); encoder 3.3-5 V, A / B square waves, 11 pulses a motor turn (22 poles), up to 100 kHz; wires red M+,
//   white M-, black GND, blue VCC, yellow and green the encoder signals; gearbox 37 mm, motor 32 mm, 6 mm D shaft 15.5 mm long; red and white swapped
//   reverse it. Assumed: yellow = A and green = B (A leads B forward), push-pull outputs at the encoder's VCC; the size 37 x 77 mm (gearbox 22 mm at
//   1:30 + motor 22 + encoder 11.75 + boss 6 + shaft 15.5), drawn 1:1.
const JGB={6.25:960,10:600,18.8:319,30:200,56:107,90:66,131:45,270:22};
const jgbRpm=p=>JGB[+(p.attrs||{}).ratio||30]||200;
// the DC motor model (motAdvance, motors.js) with this motor's 12 V figures
const jgbP=p=>({id:p.id,type:p.type,attrs:{...(p.attrs||{}),rated:'12',rpm:String(jgbRpm(p)),vstart:'1.5',stall:'1.2'}});
function jgbPh(p,deg,dir){const r=+((p.attrs||{}).ratio||30),e=deg*r/(360/44),k=Math.floor(e),ph=((k%4)+4)%4;return {v:ph,dd:((dir>0?(k+1-e):(e-k))||1)*(360/44)/r+1e-9}}
regSensor('jgb37',{name:'JGB37-520 encoder motor',vmin:3.3,vmax:5.5,vabs:6,evt:1,group:'Motors and actuators',pos:[560,320],rhigh:100,
 attrs:{ratio:'30',load:'0'},
 state:()=>({t:null,rpm:0,ang:0,va:0,dr:0,vin:0,drv:0,brk:false,i:0,deg:0,v:0,tok:0,live:false}),
 tick(p,st,t){const q=jgbP(p);motAdvance(q,st,t);const a=netVolt(p.id+':M+'),b=netVolt(p.id+':M-');
  if((a&&a.gpio)||(b&&b.gpio)){if(!(a&&b&&a.v===b.v))mwarn(p,st,'gpio','its motor wires go straight to a GPIO pin ('+((a&&a.gpio)||b.gpio)+'): a pin gives a few tens of mA, this motor needs up to 1.2 A. Use a driver (L298N, BTS7960).');st.vin=0;st.drv=0;st.brk=false;st.i=0}
  else if(a&&b){st.vin=a.v-b.v;st.drv=1;st.brk=Math.abs(st.vin)<0.05}else{st.vin=0;st.drv=0;st.brk=false}
  if(Math.abs(st.vin)>18)mwarn(p,st,'over',Math.abs(st.vin).toFixed(1)+' V across a 12 V motor: it runs too fast and overheats.');
  const R=12/1.2,n0=jgbRpm(p),ve=Math.abs(st.rpm)<0.5?0:Math.sign(st.rpm)*(1.5+Math.abs(st.rpm)/n0*10.5);st.i=st.drv>0.5?Math.abs(st.va-ve)/R+(Math.abs(st.rpm)>0.5?0.1:0):0;
  // the encoder: exact edges from the motor shaft (the output angle x the ratio), 4 a 1/11 motor turn
  if(!devPower(p).on||!M||!run)return;if(st.live)return;
  if(Math.abs(st.rpm)>=0.01)jgbEnc(p,st,++st.tok);else g6set(st,'v',jgbPh(p,st.deg||0,1).v)},
 drive:(p,st,pin)=>{if(!devPower(p).on)return null;const ph=st.v|0;if(pin=='A')return ph==1||ph==2?1:0;if(pin=='B')return ph>=2?1:0;return null},
 amps:(p,st)=>['M+','M-',(st.va<0?-1:1)*(st.i||0)],
 dcm:1,
 ins:p=>`<span>gear ratio</span>${svSel(p,'ratio',Object.keys(JGB).map(r=>[r,'1:'+r+' ('+JGB[r]+' rpm at 12 V)']),'30')}`+numIn(p,'load','mechanical load',0,100,1,0,'%')
  +`<span>Red M+ and white M- to a motor driver (L298N, BTS7960), 12 V. Encoder: blue VCC 3.3-5 V, black GND, yellow A and green B to two timer pins (encoder mode, or one interrupt). ${11*(+(p.attrs||{}).ratio||30)} pulses a turn of the output shaft on each channel (11 a motor turn x the ratio); ${44*(+(p.attrs||{}).ratio||30)} edges with both channels counted. A leads B turning forward (M+ more positive). Now ${Math.round(devOf(p).rpm)} rpm.</span>`,
 svg:(p,pw)=>{const st=devOf(p),id=p.id;motAdvance(jgbP(p),st,devNow());
  // side view, shaft to the right: encoder cap x -120..-28, motor -28..145, gearbox 145..318, boss and shaft; diameter 37 mm = 291 px
  const R=mm6(37)/2,cy=-170,r2=mm6(32)/2;
  let s=`<defs><linearGradient id="jg${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f2f4f6"/><stop offset=".45" stop-color="#b8bec6"/><stop offset="1" stop-color="#7d848d"/></linearGradient></defs>`
   +`<rect x="-120" y="${cy-r2+8}" width="${mm6(11.75)}" height="${2*r2-16}" rx="10" fill="#1d1e21" stroke="#000"/>`
   +`<rect x="-28" y="${cy-r2}" width="${mm6(22)}" height="${2*r2}" rx="6" fill="url(#jg${id})" stroke="#5a6068"/>`
   +`<rect x="146" y="${cy-R}" width="${mm6(22)}" height="${2*R}" rx="4" fill="url(#jg${id})" stroke="#5a6068"/>`+[0.25,0.5,0.75].map(f=>`<path d="M${146+mm6(22)*f} ${cy-R}v${2*R}" stroke="#8a9097" stroke-width="1.4"/>`).join('')
   +`<rect x="${146+mm6(22)}" y="${cy+mm6(7)-mm6(6)}" width="${mm6(6)}" height="${mm6(12)}" rx="3" fill="#c9ced4" stroke="#6d757d"/>`
   +`<rect x="${146+mm6(28)}" y="${cy+mm6(7)-mm6(3)}" width="${mm6(15.5)}" height="${mm6(6)}" rx="2" fill="#d0d5da" stroke="#6d757d"/><rect x="${146+mm6(31)}" y="${cy+mm6(7)-mm6(3)}" width="${mm6(12)}" height="${mm6(0.5)}" fill="#8a9097"/>`
   +svTxt(60,cy+6,'DC12V','#3a3e45',10,'middle',1);
  // a mark on the shaft end so the turning shows; the 6-wire cable from the encoder to its header
  const ang=(st.ang||0)*Math.PI/180,sx=146+mm6(43.5),sy=cy+mm6(7);s+=`<circle cx="${sx}" cy="${(sy+Math.sin(ang)*mm6(2.4)).toFixed(1)}" r="3.6" fill="#ff6a3a"/>`;
  const W=[['#d72d2d','M+'],['#1d1d1f','GND'],['#e8c21e','A'],['#2a9a3e','B'],['#2f6fd6','VCC'],['#f2f2ee','M-']];
  s+=W.map(([c,n],i)=>`<path d="M${-86+i*4} ${cy+r2-8}C${-86+i*4} -60 ${i*20} -60 ${i*20} -12" fill="none" stroke="#3a3e45" stroke-width="4.2"/><path d="M${-86+i*4} ${cy+r2-8}C${-86+i*4} -60 ${i*20} -60 ${i*20} -12" fill="none" stroke="${c}" stroke-width="3"/>`).join('')
   +`<rect x="-8" y="-14" width="116" height="12" rx="1.5" fill="#f2f2ee" stroke="#b5b5ad"/>`+W.map(([c,n],i)=>upright(p,i*20,10,svTag(i*20,10,n,'middle'))).join('');
  return s+(run&&M?svState(p,100,cy-R-14,Math.round(st.rpm||0)+' rpm · '+(st.i||0).toFixed(2)+' A'):'')},
 box:[-124,-330,630,350],pins:{'M+':[0,0],GND:[20,0],A:[40,0],B:[60,0],VCC:[80,0],'M-':[100,0]},cat:'JGB37-520 gear motor with Hall encoder (12 V, 1:30)',wk:'board-jgb37'});
function jgbEnc(p,st,tok){if(st.tok!==tok)return;if(!M||!run||!devPower(p).on){st.live=false;return}
 motAdvance(jgbP(p),st,devNow());
 const dir=st.rpm<0?-1:1,r=jgbPh(p,st.deg||0,dir);g6set(st,'v',r.v);const w=Math.abs(st.rpm)*6;if(w<0.05){st.live=false;return}
 st.live=true;sAt(Math.min(Math.max(r.dd/w,1e-6)+2e-7,0.002)*1e6,()=>jgbEnc(p,st,tok))}

// ---------- 4-wire PWM fan, 80 x 80 x 25 mm, 12 V (the user's photo: the black frame, seven blades, the white hub label, black / yellow / green / blue
// wires). Black GND, yellow +12 V, green tach (sense), blue PWM (control).
// CHECKED 20 Dec 2026 against Intel's "4-Wire Pulse Width Modulation (PWM) Controlled Fans" specification (rev. 1.3): PWM 25 kHz (21-28 kHz allowed),
//   the fan pulls its PWM input up (to 5.25 V at most), low below 0.8 V; an open PWM input runs the fan at full speed; the speed rises with the duty;
//   the tach is an open-collector output, 2 pulses a turn (the board pulls it up); 4-pin connector GND, +12 V, sense, control. Assumed: this fan
//   3000 rpm at 100 % and 12 V, 20 % of that at 0 % (the spec lets the maker choose: it may also stop), 0.15 A at full speed, the speed following
//   with a 1.5 s time constant, in proportion to the supply voltage; drawn 1:1 (80 mm = 630 px). The user's other photo (40 mm, 3 wires) has no PWM input.
regSensor('fan4w',{name:'4-wire PWM fan',vmin:0,vmax:99,evt:1,group:'Motors and actuators',pos:[560,200],
 attrs:{max:'3000',min:'20'},
 state:()=>({t:null,rpm:0,ang:0,lv:null,rise:null,fall:null,per:null,hi:null,last:null,duty:1,hz:0,v:1,tok:0,live:false,tph:0}),
 pw:p=>g6sup(p,'12V','GND'),
 tick(p,st,t){   // every PWM edge comes here (50 000 a second at 25 kHz): the edge times are kept, the rest is worked out at most every 0.5 ms
  const l=g6lv(st._n||(st._n=p.id+':PWM'));if(l!==st.lv){if(l===1){if(st.rise!=null&&st.fall!=null&&st.fall>st.rise){st.per=t-st.rise;st.hi=st.fall-st.rise}st.rise=t}else if(l===0)st.fall=t;st.lv=l;st.last=t}
  if(st.t!=null&&t>=st.t&&t-st.t<5e-4)return;
  const v=I2CD.fan4w.pw(p);if(v>15)partFail(p,st,fmtV(v)+' V on +12 V: the fan is made for 12 V (10.8-13.2 V): its motor driver is destroyed.');
  let d;if(l==null)d=1;else if(st.per&&t-st.last<0.01&&st.per<0.01){d=clamp(st.hi/st.per,0,1);st.hz=1/st.per}else{d=l===1?1:0;st.hz=0}st.duty=d;
  if(g6every(st,'chk',t,0.05)){
  if(st.hz&&(st.hz<21000||st.hz>28000))mwarn(p,st,'hz','its PWM is '+(st.hz/1000).toFixed(1)+' kHz: 4-wire fans are made for 25 kHz (21-28 kHz). At a low frequency the motor whines and the speed is not proportional; set the timer to 25 kHz.');
  const nv=netVolt(p.id+':PWM');if(nv&&nv.v>5.25)mwarn(p,st,'pwmv','its PWM input gets '+fmtV(nv.v)+' V: the spec allows 5.25 V at most (the fan pulls it up itself: drive it open-drain or from 3.3 / 5 V).');
  if(v>0&&(v<10.8||v>13.2))mwarn(p,st,'v','its supply is '+fmtV(v)+' V: the fan is made for 12 V (10.8-13.2 V); the speed changes with it.')}
  if(st.burnt)return;const mx=sv(p,'max',3000),mn=clamp(sv(p,'min',20),0,100)/100,tgt=v>=5?mx*(mn+(1-mn)*d)*Math.min(1.1,v/12):0,dt=st.t==null?0:Math.max(0,t-st.t);st.t=t;
  st.rpm=tgt+(st.rpm-tgt)*Math.exp(-dt/1.5);st.ang=(st.ang+st.rpm*6*dt)%360;st.tph=(st.tph||0)+st.rpm/60*dt*2;   // 2 tach pulses a turn
  if(!M||!run)return;if(!st.live&&st.rpm>1)fanTach(p,st,++st.tok)},
 drive:(p,st,pin)=>pin=='TACH'&&I2CD.fan4w.pw(p)>=5&&!st.burnt?(st.v?null:0):null,
 amps:(p,st)=>['12V','GND',0.15*Math.pow(Math.max(0,st.rpm)/Math.max(1,sv(p,'max',3000)),2)+0.02],
 moving:(p,st)=>st.rpm>1,
 ins:p=>numIn(p,'max','speed at 100 %',500,10000,10,3000,'rpm')+numIn(p,'min','speed at 0 % (share of full)',0,100,1,20,'%')
  +`<span>Black GND, yellow +12 V (from a 12 V supply, its − joined to the board's GND), blue PWM from a timer pin at 25 kHz (0-100 %), green tach to an input with a pull-up (the fan only pulls it low): 2 pulses a turn, so rpm = 30 x the tach frequency. Now ${Math.round(devOf(p).duty*100)} % → ${Math.round(devOf(p).rpm)} rpm.</span>`,
 svg:(p,pw)=>{const st=devOf(p),id=p.id,S=mm6(80),c=-S/2-40;
  // 80 x 80 mm frame (630 px), corner holes, the round opening, 7 blades turning, the hub with its label; the cable to the 4-pin connector
  let s=`<defs><radialGradient id="fh${id}" cx=".4" cy=".35" r=".8"><stop offset="0" stop-color="#3a3d43"/><stop offset="1" stop-color="#121316"/></radialGradient></defs>`
   +`<rect x="${-S/2}" y="${c-S/2}" width="${S}" height="${S}" rx="30" fill="#17181b" stroke="#000"/>`
   +[[-1,-1],[1,-1],[-1,1],[1,1]].map(([a,b])=>`<circle cx="${a*(S/2-mm6(4))}" cy="${c+b*(S/2-mm6(4))}" r="${mm6(2.2)}" fill="#f3f4f6"/>`).join('')
   +`<circle cx="0" cy="${c}" r="${mm6(38.5)}" fill="#08090a"/>`
   +`<g transform="rotate(${(st.ang||0).toFixed(1)} 0 ${c})">`+Array.from({length:7},(_,i)=>`<path d="M0 ${c}m${mm6(12)} 0c${mm6(10)} -${mm6(6)} ${mm6(22)} -${mm6(8)} ${mm6(26)} -${mm6(4)}c-${mm6(4)} ${mm6(10)} -${mm6(16)} ${mm6(14)} -${mm6(26)} ${mm6(10)}z" fill="url(#fh${id})" stroke="#000" transform="rotate(${i*360/7} 0 ${c})"/>`).join('')+`</g>`
   +`<path d="M${-S/2+8} ${c}h${S-16}M0 ${c-S/2+8}v${S-16}" stroke="#17181b" stroke-width="10" opacity=".9"/>`
   +`<circle cx="0" cy="${c}" r="${mm6(14)}" fill="#1d1e21"/><circle cx="0" cy="${c}" r="${mm6(12)}" fill="#f3f4f6"/>`+svTxt(0,c-24,'80 x 80 x 25','#1d1e21',9,'middle',1)+svTxt(0,c-2,'DC Brushless Fan','#1d1e21',7,'middle')+svTxt(0,c+12,'Rated 12V DC','#1d1e21',7,'middle')+svTxt(0,c+26,'0.15A','#1d1e21',7,'middle');
  const W=[['#1d1d1f','GND'],['#e8c21e','12V'],['#2a9a3e','TACH'],['#2f6fd6','PWM']];
  s+=W.map(([col,n],i)=>`<path d="M${-10+i*6} ${c+mm6(10)}C${-10+i*6} ${c+S/2+60} ${i*20-100} -80 ${i*20-100} -12" fill="none" stroke="#2a2b2f" stroke-width="5"/><path d="M${-10+i*6} ${c+mm6(10)}C${-10+i*6} ${c+S/2+60} ${i*20-100} -80 ${i*20-100} -12" fill="none" stroke="${col}" stroke-width="3.4"/>`).join('')
   +`<rect x="-110" y="-16" width="80" height="14" rx="2" fill="#1d1e21" stroke="#000"/>`+W.map(([col,n],i)=>upright(p,i*20-100,10,svTag(i*20-100,10,n,'middle'))).join('');
  return s+(run&&M&&I2CD.fan4w.pw(p)>=5?svState(p,0,c-S/2-12,Math.round(st.duty*100)+' % · '+Math.round(st.rpm)+' rpm'):'')},
 box:[-mm6(40)-4,-mm6(80)-56,mm6(80)+8,mm6(80)+80],pins:{GND:[-100,0],'12V':[-80,0],TACH:[-60,0],PWM:[-40,0]},cat:'4-wire PWM fan 80 mm (12 V, 25 kHz PWM, tach)',wk:'board-fan4w'});
// the tach: 2 pulses a turn, each half low and half high, from the turns counted in the tick (tph = pulses so far); looked at again at the next
// half-pulse or within 2 ms, so a change of speed is followed
function fanTach(p,st,tok){if(st.tok!==tok)return;if(!M||!run){st.live=false;return}
 st.live=true;I2CD.fan4w.tick(p,st,simNow());const k=Math.floor(st.tph*2);g6set(st,'v',k%2?0:1);const pps=st.rpm/30;   // pulses a second
 if(pps<0.05){st.live=false;return}st.live=true;sAt(Math.min(0.002,((k+1)/2-st.tph)/pps+1e-7)*1e6,()=>fanTach(p,st,tok))}
