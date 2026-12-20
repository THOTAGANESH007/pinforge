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
 svg:(p,pw)=>{const st=devOf(p),u=p.id,on=I2CD.max485.pw(p)>=3,sending=run&&M&&on&&st.de===1;
  // the blue C25B board, 44 x 14 mm: RO RE DE DI on the left, R1-R4, U1 (MAX485, SO-8), C1, C2, R5-R8, D1, the green A / B terminal, VCC B A GND on the right
  let s=a6defs(u)+a6board(u,-16,-25,mm6(44),mm6(14),'blue',4)
   +a6trace('M0 0H40M0 20H40M0 40H40M0 60H40M62 0H80M62 20H80M62 40H86M120 4H150M120 14H150M120 24H140V48H150M181 26H188M314 20H262M314 40H262M110 30V52')
   +a6silk(4,-13,'C25B',7.2,'start')
   +['RO','RE','DE','DI'].map((n,i)=>a6pad(u,0,i*20,true,i==0,false)+a6silk(15,i*20+4,n,6,'middle','#f4f7fb',-90)).join('')
   +[0,1,2,3].map(i=>a6silk(32,i*20+3,'R'+(i+1),5.4,'end')+a6box(37.5,i*20-6,21,12)+a6res(u,40,i*20-3.5,16,7,'103')).join('')
   +a6silk(99,-15,'U1',5.4)+a6ic(u,80,-4,39,31,4,'MAX485','CPA')
   +a6silk(99,46,'C1',5.4)+a6cap(u,86,50,26,13)
   +[[148,-17,'C2',1],[148,0,'R5'],[148,18,'R6'],[148,44,'R7']].map(([x,y,n,c])=>a6silk(x-3,y+5.5,n,5,'end')+a6box(x-2.5,y-2.5,19,12)+(c?a6cap(u,x,y,14,7):a6res(u,x,y,14,7,'202'))).join('')
   +a6res(u,170,-22,14,7,'472',true)+a6silk(167,-15,'R8',5,'middle','#f4f7fb',-90)
   +a6led(u,168,22,13,7,'#ff3a2a',on)+a6silk(171,38,'D1',5,'start')
   +`<g transform="translate(250 -12) rotate(90)">${a6term(u,0,0,2,mm6(5.08),'green','up')}</g>`
   +a6silk(258,4,'A',6.4,'start')+a6silk(258,44,'B',6.4,'start')
   +['VCC','B','A','GND'].map((n,i)=>a6pad(u,314,i*20,true,i==0,false)+a6silk(300,i*20+4,n,5.6,'middle','#f4f7fb',-90)).join('');
  if(sending)s+=`<!--~--><path d="M176 32h-18m5 -5l-5 5l5 5" fill="none" stroke="#7fe6ff" stroke-width="1.8" opacity=".95"/>`;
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
 svg:(p,pw)=>{const st=devOf(p),u=p.id,on=vfdOn(p);vfdStep(p,st,devNow());const mo=vfdMon(p,st),fv=st.out?mo.f:sv(p,'fset',50),fz=st.fault?'E0'+String(st.fault).padStart(2,'0'):fv>=100?fv.toFixed(1):fv.toFixed(2).padStart(5,'0');
  // drawn at half size (86 x 126 mm case = 339 x 496 px): the dark case with its mounting ears, the mains terminal and cable at the top, the light
  // keypad panel (5-digit display, RUN FWD REV / Hz A V lamps, PRG ▲ < RUN, < ▼ ENTER STOP), the speed knob, the warning text, the green control
  // terminals (COM X1 X2 X3 REV FWD +10V AI 485+ 485-), the bottom cover with U V W
  const key=(x,y,t,w,col,tc)=>`<rect x="${x-w/2+1}" y="${y-13+2}" width="${w}" height="26" rx="4" fill="#000" opacity=".35"/><rect x="${x-w/2}" y="${y-13}" width="${w}" height="26" rx="4" fill="${col||'url(#a6blk'+u+')'}"/><rect x="${x-w/2+2}" y="${y-11}" width="${w-4}" height="6" rx="3" fill="#fff" opacity=".14"/>`
   +`<text x="${x}" y="${y+4}" fill="${tc||'#f2f4f6'}" font-size="${t.length>2?8:12}" text-anchor="middle" font-family="Arial, sans-serif" font-weight="700">${t}</text>`;
  const lamp=(x,y,l,t,anc)=>`<circle cx="${x}" cy="${y}" r="3.6" fill="${l?'#ff3a24':'#3a1a1a'}"/>${l?`<circle cx="${x}" cy="${y}" r="7" fill="#ff3a24" opacity=".35"/>`:''}<text x="${anc=='end'?x-6:x+6}" y="${y+2.6}" fill="#2b2e33" font-size="7" text-anchor="${anc||'start'}" font-family="Arial, sans-serif" font-weight="700">${t}</text>`;
  let s=a6defs(u)+`<defs><linearGradient id="vc${u}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#4a4e55"/><stop offset="1" stop-color="#2a2d32"/></linearGradient><linearGradient id="vp${u}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#d9dcdf"/><stop offset="1" stop-color="#aeb2b7"/></linearGradient></defs>`
   // the mains cable (L, N, earth) into the top terminal
   +[[40,'#d33'],[72,'#e8c21e'],[104,'#2c9a3c']].map(([x,c])=>a6wire(`M${x} -446V-522`,c,7)).join('')+a6silk(130,-500,'1 Ph. 220 V',9,'start','#8f959c')
   // the case, its ears, the top terminal block
   +`<rect x="-64" y="-449" width="339" height="496" rx="10" fill="#000" opacity=".2"/>`
   +[[-84,-432],[269,-432],[-84,-30]].map(([x,y])=>`<rect x="${x}" y="${y}" width="16" height="30" rx="4" fill="#33363b"/><circle cx="${x+8}" cy="${y+15}" r="4" fill="#0d0e10"/>`).join('')
   +`<rect x="-70" y="-455" width="339" height="501" rx="10" fill="url(#vc${u})"/><rect x="-66" y="-451" width="331" height="493" rx="8" fill="none" stroke="#fff" stroke-opacity=".08" stroke-width="2"/>`
   +`<rect x="20" y="-462" width="104" height="22" rx="4" fill="url(#a6blk${u})"/>`+[0,1,2,3].map(i=>`<circle cx="${34+i*26}" cy="-451" r="6.5" fill="url(#a6scr${u})" stroke="#555b62"/><path d="M${30+i*26} -451h8" stroke="#565d64" stroke-width="1.6"/>`).join('')
   +`<rect x="-52" y="-410" width="44" height="22" rx="2" fill="#f2f3f4"/>`+a6silk(-30,-394,'VFD',11,'middle','#141518')
   // the keypad panel and the display
   +`<rect x="14" y="-424" width="236" height="180" rx="6" fill="url(#vp${u})" stroke="#8d9297"/>`
   +`<rect x="58" y="-414" width="150" height="48" rx="3" fill="#0b0505"/><rect x="58" y="-414" width="150" height="10" rx="3" fill="#fff" opacity=".05"/>`
   +'<!--~-->'+(on?a6seg(66,-406,fz.replace(/^(\d)(\d)\.(\d\d)$/,'$1$2.$3'),32,'#ff3424','#2a0d0b'):a6seg(66,-406,'     ',32,'#ff3424','#1f0a09'))
   +lamp(24,-406,on&&!!st.out,'RUN')+lamp(24,-390,on&&st.out&&st.dir>0,'FWD')+lamp(24,-374,on&&st.out&&st.dir<0,'REV')
   +lamp(240,-406,on,'Hz','end')+lamp(240,-390,false,'A','end')+lamp(240,-374,false,'V','end')+'<!--~-->'
   +key(70,-330,'PRG',38)+key(116,-330,'▲',38)+key(162,-330,'<',38)+key(220,-330,'RUN',42,'#2f9a43')
   +key(70,-288,'<',38)+key(116,-288,'▼',38)+key(162,-288,'ENTER',38)+key(220,-288,'STOP',42,'#cf2e28')
   // the speed knob on the case
   +`<circle cx="-30" cy="-300" r="32" fill="#000" opacity=".3" transform="translate(2 4)"/><circle cx="-30" cy="-300" r="32" fill="url(#a6cylk${u})"/><circle cx="-30" cy="-300" r="26" fill="url(#a6dome${u})"/>`
   +`<g transform="rotate(${(-135+clamp(sv(p,'knob',50),0,100)*2.7).toFixed(1)} -30 -300)"><rect x="-32" y="-324" width="4" height="12" rx="2" fill="#d8dde3"/></g>`
   // the warning text
   +`<path d="M26 -228l10 -18l10 18z" fill="none" stroke="#f2f3f4" stroke-width="2.2"/><text x="36" y="-231" fill="#f2f3f4" font-size="9" text-anchor="middle" font-family="Arial" font-weight="700">!</text>`
   +a6silk(54,-230,'WARNING:',12,'start','#f2f3f4')
   +['• Read the user manual before operation.','• Risk of electric shock.','• Wait 10 minutes after removing','  power before servicing.'].map((t,i)=>`<text x="30" y="${-210+i*13}" fill="#e3e6e9" font-size="8.6" font-family="Arial, sans-serif">${t}</text>`).join('')
   // the control terminals and their labels
   +`<rect x="-14" y="-144" width="216" height="62" rx="3" fill="#1b1c1f"/>`+a6term(u,-6,-133,10,20,'green','up')
   +['COM','X1','X2','X3','REV','FWD','+10V','AI','485+','485-'].map((n,i)=>`<text x="${i*20+4}" y="${n.length>3?-92:-91}" fill="#f2f3f4" font-size="${n.length>3?5.4:6.6}" text-anchor="middle" font-family="Arial, sans-serif" font-weight="700">${n}</text>`).join('')
   // the bottom cover with U V W
   +`<rect x="-52" y="-64" width="306" height="100" rx="6" fill="#26282c" stroke="#16171a"/><rect x="-50" y="-62" width="302" height="6" rx="3" fill="#fff" opacity=".06"/>`
   +Array.from({length:9},(_,i)=>`<rect x="${-36+i*18}" y="-46" width="8" height="60" rx="4" fill="#141517"/>`).join('')
   +`<rect x="184" y="22" width="86" height="30" rx="4" fill="#1d1f23"/>`
   +['U','V','W'].map((n,i)=>`<rect x="${200+i*30-10}" y="29" width="20" height="22" rx="3" fill="url(#a6blk${u})"/><circle cx="${200+i*30}" cy="40" r="6.5" fill="url(#a6scr${u})" stroke="#555b62"/><path d="M${196+i*30} 40h8" stroke="#565d64" stroke-width="1.6"/>`+a6silk(200+i*30,26,n,7)).join('');
  return s+(run&&M&&on?svState(p,100,-470,st.fault?'fault E0'+st.fault:st.out?mo.f.toFixed(2)+' Hz '+(st.dir<0?'REV':'FWD')+' · '+mo.I.toFixed(2)+' A':'stopped'):'')},
 box:[-86,-524,371,572],pins:{COM:[4,-120],X1:[24,-120],X2:[44,-120],X3:[64,-120],REV:[84,-120],FWD:[104,-120],'+10V':[124,-120],AI:[144,-120],'485+':[164,-120],'485-':[184,-120],U:[200,40],V:[230,40],W:[260,40]},cat:'VFD frequency drive (1-phase in, 3-phase out, Modbus RTU, 0-10 V)',wk:'board-vfd'});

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
 svg:(p,pw)=>{const st=devOf(p),u=p.id,ang=(st.ang||0)*Math.PI/180;
  // side view at half size (frame 71: 190 x 125 mm body), shaft to the right: the fan cover, the finned stator, the front end shield with its bolts,
  // the shaft with its key, two feet, the terminal box on top (U V W studs, two cable glands), a nameplate
  let s=a6defs(u)+`<defs><linearGradient id="mb${u}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6aa3f2"/><stop offset=".22" stop-color="#3f7de0"/><stop offset=".6" stop-color="#2459bd"/><stop offset="1" stop-color="#143879"/></linearGradient>`
   +`<linearGradient id="mf${u}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5a92e8"/><stop offset="1" stop-color="#1c4590"/></linearGradient></defs>`
   +`<ellipse cx="10" cy="284" rx="210" ry="10" fill="#000" opacity=".15"/>`
   // feet
   +[[-124,-56],[56,124]].map(([x0,x1])=>`<path d="M${x0} 282V256H${x1}V282Z" fill="url(#mf${u})" stroke="#122f6a"/><rect x="${x0-6}" y="276" width="${x1-x0+12}" height="8" rx="2" fill="#1d4590"/><circle cx="${(x0+x1)/2}" cy="270" r="4" fill="#0b1d40"/>`).join('')
   // the fan cover
   +`<path d="M-150 58H-182Q-202 58 -202 80V216Q-202 238 -182 238H-150Z" fill="url(#mb${u})" stroke="#122f6a"/>`+[0,1,2,3,4,5].map(i=>`<path d="M-196 ${88+i*24}H-156" stroke="#163a7c" stroke-width="2.4" opacity=".6"/>`).join('')
   // the stator with its fins
   +`<rect x="-152" y="34" width="296" height="228" rx="30" fill="url(#mb${u})" stroke="#122f6a" stroke-width="1.5"/>`
   +Array.from({length:12},(_,i)=>{const y=50+i*18;return `<rect x="-140" y="${y}" width="272" height="7" rx="3.5" fill="#000" opacity=".22"/><rect x="-140" y="${y}" width="272" height="2.4" rx="1.2" fill="#fff" opacity=".22"/>`}).join('')
   +`<rect x="-34" y="150" width="92" height="50" rx="3" fill="url(#a6tinh${u})" stroke="#6d757d"/>`+[['3~ MOTOR  0.37 kW',161,6.6],['220/380 V  50 Hz',172,6],['1390 r/min  IP55',183,6],['cos φ 0.72  1.9/1.1 A',194,5.6]].map(([t,y,z])=>`<text x="12" y="${y}" fill="#22262c" font-size="${z}" text-anchor="middle" font-family="Arial, sans-serif" font-weight="700">${t}</text>`).join('')
   // the front end shield, its bolts, the bearing boss, the shaft
   +`<rect x="138" y="50" width="34" height="196" rx="10" fill="url(#mb${u})" stroke="#122f6a"/>`+[62,234].map(y=>`<circle cx="155" cy="${y}" r="5" fill="url(#a6scr${u})" stroke="#4a5158"/>`).join('')
   +`<rect x="170" y="116" width="18" height="64" rx="4" fill="url(#mf${u})" stroke="#122f6a"/>`
   +`<rect x="186" y="136" width="66" height="24" rx="3" fill="url(#a6cyl${u})" stroke="#6d757d"/><!--~--><rect x="196" y="${(148+Math.sin(ang)*9-2).toFixed(1)}" width="40" height="5" rx="1" fill="#4a5058"/><!--~-->`
   // the terminal box: lid, studs, glands
   +`<rect x="-52" y="-4" width="124" height="44" rx="5" fill="url(#mb${u})" stroke="#122f6a"/><rect x="-56" y="-12" width="132" height="14" rx="4" fill="url(#mf${u})" stroke="#122f6a"/>`
   +[[-48,-5],[68,-5]].map(([x,y])=>`<circle cx="${x}" cy="${y}" r="3.4" fill="url(#a6scr${u})" stroke="#4a5158"/>`).join('')
   +['U','V','W'].map((n,i)=>`<circle cx="${i*30}" cy="10" r="8" fill="url(#a6au${u})" stroke="#7a5a18"/><circle cx="${i*30}" cy="10" r="3.4" fill="#8a6a20"/>`+a6silk(i*30,32,n,8,'middle','#e8f0ff')).join('')
   +[14,30].map(y=>`<rect x="72" y="${y-6}" width="14" height="12" rx="3" fill="#1d1f23"/><circle cx="86" cy="${y}" r="6" fill="#2a2d32" stroke="#111"/>`).join('');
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
 svg:(p,pw)=>{const st=devOf(p),u=p.id,on=I2CD.pwm10v.pw(p)>=10,j=(p.attrs||{}).jumper||'5V',T=mm6(5),X1=82-T/2,X2=82+1.5*T;
  // the blue 33 x 33 mm board (x -40..220, y -220..40): the input (PWM GND) and output (VOUT GND) terminals at the top right, the power terminal
  // (VCC GND) at the bottom left, the blue multi-turn trimmer, the LM358, the PC817, the 5V / 24V jumper, the regulator, the LEDs
  let s=a6defs(u)+a6board(u,-40,-220,mm6(33),mm6(33),'blue',5)
   +a6trace('M82 -170V-130H60M121 -170V-140H150M160 -170V-110H100M0 -10V-60H40M40 -10V-40H150M-8 -150V-110H40M150 -96H118','#fff',2)
   +[[-28,-208],[208,-208],[-28,28],[208,28]].map(([x,y])=>a6hole(u,x,y,4.6,false,1.7)).join('')
   +a6term(u,X1,-221.6,2,T,'green','up')+a6term(u,X2,-221.6,2,T,'green','up')
   +a6silk(82,-150,'PWM',7)+a6silk(82+T,-150,'GND',7)+a6silk(82+2*T,-150,'VOUT',7)+a6silk(82+3*T,-150,'GND',7)
   +a6term(u,-T/2,-15.6,2,T,'green','down')+a6silk(0,-22,'VCC',7)+a6silk(T,-22,'GND',7)
   +a6trim(u,-30,-198,40)
   +`<rect x="22" y="-196" width="18" height="10" rx="1" fill="#1b1c1f"/><rect x="34" y="-196" width="4" height="10" fill="#9aa0a8"/>`+a6silk(31,-200,'D1',5.4)
   +a6ic(u,36,-124,39,31,4,'LM358','')
   +a6ic(u,120,-124,30,26,2,'817','')+a6silk(135,-86,'PC817',5.4)
   +a6box(90,-128,20,12)+a6res(u,92,-126,16,8,'103')+a6box(90,-112,20,12)+a6res(u,92,-110,16,8,'472')
   +a6box(28,-80,20,12)+a6res(u,30,-78,16,8,'102')+a6box(52,-80,20,12)+a6cap(u,54,-78,16,8)+a6box(76,-80,20,12)+a6cap(u,78,-78,16,8)
   +a6box(28,-58,20,12)+a6res(u,30,-56,16,8,'222')+a6box(52,-58,20,12)+a6cap(u,54,-56,16,8)
   // the jumper: three pins, the cap on 5V (the two upper) or 24V (the two lower)
   +[0,1,2].map(i=>a6hdr(u,190,-118+i*20,'#17181b')).join('')
   +`<rect x="180" y="${j=='5V'?-129:-109}" width="20" height="42" rx="2.5" fill="#000" opacity=".35" transform="translate(1.5 2.5)"/><rect x="180" y="${j=='5V'?-129:-109}" width="20" height="42" rx="2.5" fill="url(#a6blk${u})"/><rect x="182" y="${j=='5V'?-127:-107}" width="16" height="5" rx="1.5" fill="#fff" opacity=".12"/>`
   +a6silk(190,-134,'5V',7)+a6silk(190,-58,'24V',7)
   +a6dpak(u,120,-56,50,42,'78L')+a6box(100,-20,20,12)+a6cap(u,102,-18,16,8)
   +a6led(u,60,-26,14,8,'#ff3a2a',on)+a6silk(67,-32,'PWR',5.4)
   +a6silk(-30,-60,'V490',6.6,'middle','#eaf2ff',-90);
  return s+(run&&M&&on?svState(p,90,-236,Math.round(st.duty*100)+' % → '+st.out.toFixed(2)+' V'):'')},
 box:[-42,-252,264,300],pins:{VCC:[0,10],GND:[T6(),10],PWM:[82,-196],'GND.2':[+(82+T6()).toFixed(1),-196],VOUT:[+(82+2*T6()).toFixed(1),-196],'GND.3':[+(82+3*T6()).toFixed(1),-196]},cat:'PWM to 0-10 V converter (1-3 kHz in, 0-10 V out)',wk:'board-pwm-10v'});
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
 svg:(p,pw)=>{const st=devOf(p),u=p.id,on=pw&&pw.on,v=on?I2CD.mcp4725.avolt(p,'OUT'):null,vcc=(p.attrs||{}).addr=='VCC';
  // the red breakout, 16.8 x 17.8 mm (x -16..116, y -126..14): two mounting holes, MCP4725 (SOT-23-6), C1, the 2.2k pull-ups, the ADDR jumper, 6 pads
  return a6defs(u)+a6board(u,-16,-126,mm6(16.8),mm6(17.8),'red',5)
   +a6trace('M0 -6V-40H30V-60M20 -6V-34H38M40 -6V-48M60 -6V-50M80 -6V-30H60M100 -6V-46H86')
   +a6hole(u,2,-106,11.5,false,1.22)+a6hole(u,98,-106,11.5,false,1.22)
   +a6silk(50,-100,'MCP4725',11.5)
   +a6box(-6,-88,26,14)+a6cap(u,-3,-85.5,20,9)+a6box(-6,-71,26,14)+a6res(u,-3,-68.5,20,9,'222')+a6box(-6,-54,26,14)+a6res(u,-3,-51.5,20,9,'222')
   +a6sot(u,37.6,-70,true,'')
   +a6box(70,-90,30,13)+a6res(u,73,-88,24,9,'103')
   +a6box(70,-72,30,16)+[0,1,2].map(i=>`<rect x="${73+i*9}" y="-69" width="7" height="10" rx="1" fill="url(#a6tin${u})"/>`).join('')
   +`<rect x="${vcc?84:75}" y="-67" width="${vcc?16:16}" height="6" rx="2" fill="url(#a6tin${u})"/>`
   +a6silk(66,-64,'GND',6,'middle','#fff3f3',-90)+a6silk(108,-64,'VCC',6,'middle','#fff3f3',-90)+a6silk(85,-46,'ADDR',7.2)
   +[[-8,-30],[24,-36],[64,-28],[92,-38]].map(([x,y])=>`<circle cx="${x}" cy="${y}" r="2.4" fill="#f3c9c9"/><circle cx="${x}" cy="${y}" r="1.1" fill="#6b1013"/>`).join('')
   +['OUT','GND','SCL','SDA','VCC','GND'].map((n,i)=>a6silk(i*20+3,-13,n,8,'start','#fff3f3',-90)+a6pad(u,i*20,0,false,i==2,false)).join('')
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
 svg:(p,pw)=>{const st=devOf(p),u=p.id,on=st.on&&!st.burnt,P=mm6(3.5),ang=(-130+clamp(sv(p,'ilim',1)/2,0,1)*260).toFixed(0);
  // Adafruit's black board, 26.6 x 24.1 mm (x -14.5..195, y -176..14): the green 6-way 3.5 mm terminal, TMC2209 (QFN-28), the 22 uF / 35 V can,
  // the ILimit trimmer, LEDs F B S, the SPRD jumper, four gold mounting holes, 10 pads in a row
  let s=a6defs(u)+a6board(u,-14.5,-176,mm6(26.6),mm6(24.1),'black',14)
   +a6trace('M20 -6V-40H60M60 -6V-30H76V-62M100 -6V-40H96V-62M140 -6V-30H120M180 -6V-60H150M40 -6V-50H64','#6d7480',1.6)
   +[[-1,-157],[181,-157],[4,-44],[176,-44]].map(([x,y])=>a6hole(u,x,y,6.6,true,1.75)).join('')
   +a6term(u,90-3*P,-186,6,P,'green','up')
   +['⊕','⊖','2B','2A','1A','1B'].map((n,i)=>a6silk(90-2.5*P+i*P,-128,n,i<2?11:9.5)).join('')
   +a6silk(-8,-113,'TMC',8,'start')+a6silk(-8,-103,'2209',8,'start')+a6silk(178,-127,'ILimit',8.2)+a6silk(178,-117,'0->2A',8.2)
   +a6smdcap(u,12,-77,40,['22','35V','RVT'])
   +a6res(u,40,-116,15,8,'0S')+a6res(u,40,-100,15,8,'R10')+a6cap(u,40,-84,15,8)+a6res(u,38,-68,15,8,'')
   +a6qfn(u,70,-102,39,7,'TMC2209')+a6silk(89.5,-71,'GERMANY',4,'middle','#8e939b')
   +a6res(u,122,-120,15,8,'50')+a6cap(u,98,-52,9,15,false,'#a98a5c')+a6cap(u,110,-52,9,15,false,'#a98a5c')
   +'<!--~-->'+['F','B','S'].map((n,i)=>{const lit=n=='S'?on&&!!st.step:n=='B'?on:false;return a6led(u,124+i*12,-102,7,13,n=='S'?'#ffd84a':n=='B'?'#4aa8ff':'#ff5a4a',lit)+a6silk(127.5+i*12,-80,n,8)}).join('')+'<!--~-->'
   +`<rect x="161" y="-106" width="34" height="34" rx="3" fill="#000" opacity=".25" transform="translate(1.5 2.5)"/><rect x="161" y="-106" width="34" height="34" rx="3" fill="url(#a6wh${u})" stroke="#a7aaa2"/>`
   +`<circle cx="178" cy="-89" r="12" fill="url(#a6au${u})" stroke="#8a6a20"/><circle cx="178" cy="-89" r="7" fill="#e9cd7c"/><g transform="rotate(${ang} 178 -89)"><path d="M178 -99v9" stroke="#6a4f12" stroke-width="3" stroke-linecap="round"/></g>`
   +a6res(u,160,-66,22,10,'2002')+`<rect x="196" y="-66" width="0" height="0"/>`
   +`<rect x="22" y="-55" width="14" height="14" rx="1.5" fill="url(#a6au${u})"/><path d="M25 -45l4 -4l4 4M25 -49l4 -4l4 4" stroke="#1a1b1e" stroke-width="1.6" fill="none"/>`+a6silk(44,-40,'SPRD',5.6,'start','#f2f2f2',-90)
   +['VDD','GND','DIR','STEP','MS1','MS2','DIAG','INDEX','UART','EN'].map((n,i)=>a6pad(u,i*20,0,false,false,true)+a6silk(i*20,i%2?-12:-25,n,8.2)).join('');
  return s+(run&&M&&on?svState(p,90,-196,(g6in(p.id+':EN')===1?'off (EN high)':'1/'+tmcMs(p,st)+' · '+tmcAmps(p,st).toFixed(2)+' A'+(st.r[0x22]?' · VACTUAL':''))):'')},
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
 svg:(p,pw)=>{const st=devOf(p),u=p.id;motAdvance(jgbP(p),st,devNow());
  // side view, shaft to the right: the black encoder cap x -120..-28, the motor can -28..145 (32 mm), the gearbox 146..319 (37 mm) with its label,
  // the boss and the 6 mm D shaft (7 mm below the centre), the 6-wire cable to its black header
  const R=mm6(37)/2,cy=-170,r2=mm6(32)/2,G=146,GL=mm6(22),sy=cy+mm6(7),rat=+((p.attrs||{}).ratio||30),rpm=jgbRpm(p);
  let s=a6defs(u)
   +`<ellipse cx="120" cy="${cy+R+10}" rx="250" ry="12" fill="#000" opacity=".12"/>`
   // encoder cap and the wires' exit
   +`<rect x="-120" y="${cy-r2+6}" width="${mm6(11.75)+10}" height="${2*r2-12}" rx="18" fill="url(#a6cylk${u})"/>`+`<path d="M-104 ${cy-r2+8}v${2*r2-16}" stroke="#000" stroke-opacity=".35" stroke-width="2"/>`
   +`<rect x="-98" y="${cy+r2-18}" width="34" height="14" rx="3" fill="#121316"/>`
   // the motor can (brushed steel), its end bell
   +`<rect x="-30" y="${cy-r2}" width="${mm6(22)+4}" height="${2*r2}" rx="8" fill="url(#a6cyl${u})"/>`
   +[0,1,2,3,4,5,6,7].map(i=>`<path d="M-24 ${(cy-r2+18+i*29).toFixed(1)}H${mm6(22)-30}" stroke="#fff" stroke-opacity=".14" stroke-width="1"/>`).join('')
   +`<path d="M-18 ${cy-r2+2}v${2*r2-4}" stroke="#6d747b" stroke-opacity=".6" stroke-width="2"/>`
   // the gearbox: two rings, the label, the front plate
   +`<rect x="${G}" y="${cy-R}" width="${GL}" height="${2*R}" rx="6" fill="url(#a6cyl${u})"/>`
   +[0.12,0.88].map(f=>`<path d="M${(G+GL*f).toFixed(1)} ${cy-R+2}v${2*R-4}" stroke="#6b7279" stroke-width="2.2"/><path d="M${(G+GL*f+2.4).toFixed(1)} ${cy-R+2}v${2*R-4}" stroke="#fff" stroke-opacity=".5" stroke-width="1"/>`).join('')
   +`<rect x="${G+GL*.26}" y="${cy-R*.7}" width="${GL*.48}" height="${R*1.4}" rx="3" fill="#eef0ee" opacity=".9"/>`
   +[['DC12V',0],[rpm+'RPM',1],['1:'+rat,2],['JGB37-520',3]].map(([t,i])=>`<text x="${(G+GL*.34+i*19).toFixed(1)}" y="${cy}" fill="#3c4048" font-size="11" font-family="Arial, sans-serif" font-weight="700" text-anchor="middle" transform="rotate(-90 ${(G+GL*.34+i*19).toFixed(1)} ${cy})">${t}</text>`).join('')
   +`<rect x="${G+GL-8}" y="${cy-R+4}" width="10" height="${2*R-8}" rx="3" fill="url(#a6cyl${u})" stroke="#7b8289"/>`
   // the boss and the D shaft (its flat along the top), a mark so the turning shows
   +`<rect x="${G+GL}" y="${sy-mm6(6)}" width="${mm6(6)}" height="${mm6(12)}" rx="4" fill="url(#a6cyl${u})" stroke="#6d757d"/>`
   +`<rect x="${G+GL+mm6(6)}" y="${sy-mm6(3)}" width="${mm6(15.5)}" height="${mm6(6)}" rx="3" fill="url(#a6cyl${u})" stroke="#6d757d"/>`
   +`<rect x="${G+GL+mm6(9)}" y="${sy-mm6(3)}" width="${mm6(12.5)}" height="${mm6(1)}" fill="#8f969d"/>`;
  const ang=(st.ang||0)*Math.PI/180,sx=G+GL+mm6(21.5);s+=`<!--~--><circle cx="${sx}" cy="${(sy+Math.sin(ang)*mm6(2.3)).toFixed(1)}" r="3.6" fill="#ff6a3a"/><!--~-->`;
  const W=[['#d72d2d','M+'],['#1d1d1f','GND'],['#e8c21e','A'],['#2a9a3e','B'],['#2f6fd6','VCC'],['#f2f2ee','M-']];
  s+=W.map(([c,n],i)=>a6wire(`M${-92+i*5} ${cy+r2-8}C${-92+i*5} -70 ${i*20} -64 ${i*20} -16`,c,3.4)).join('')
   +`<rect x="-10" y="-19" width="120" height="18" rx="2" fill="#000" opacity=".25" transform="translate(1.5 2.5)"/><rect x="-10" y="-19" width="120" height="18" rx="2" fill="url(#a6blk${u})"/>`
   +W.map((w,i)=>`<rect x="${i*20-3}" y="-8" width="6" height="6" fill="#050506"/>`).join('')
   +W.map(([c,n],i)=>upright(p,i*20,10,svTag(i*20,10,n,'middle'))).join('');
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
// one fan blade in polar form: from the hub (r 14 mm) sweeping out to the rim (37 mm), leading edge curved forward; edge = only the leading edge line
function fanBlade(c,edge){const P=(r,a)=>{const t=a*Math.PI/180;return [(mm6(r)*Math.cos(t)).toFixed(1),(c+mm6(r)*Math.sin(t)).toFixed(1)]};
 const L=[[14,-4],[20,-14],[27,-22],[33,-27],[37,-28]],T=[[37,10],[33,12],[26,13],[20,14],[14,16]];
 const pt=q=>P(q[0],q[1]).join(' ');if(edge)return 'M'+L.map(pt).join('L');
 return 'M'+pt(L[0])+'C'+pt(L[1])+' '+pt(L[2])+' '+pt(L[3])+'L'+pt(L[4])+'A'+mm6(37)+' '+mm6(37)+' 0 0 1 '+pt(T[0])+'C'+pt(T[1])+' '+pt(T[2])+' '+pt(T[3])+'L'+pt(T[4])+'Z'}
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
 svg:(p,pw)=>{const st=devOf(p),u=p.id,S=mm6(80),c=-S/2-40,h=S/2,Rh=mm6(38.5),k=mm6(4);
  // the back of an 80 x 80 x 25 mm fan (630 px): the frame with its corner flanges and holes, the round opening, 7 blades turning behind
  // the four struts, the hub with its label, the 4-wire cable along a strut to the 4-pin connector
  let s=a6defs(u)+`<defs><linearGradient id="fb${u}" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#0c0d0f"/><stop offset=".7" stop-color="#2b2e33"/><stop offset="1" stop-color="#4a4e55"/></linearGradient>`
   +`<radialGradient id="fo${u}" cx=".5" cy=".5" r=".5"><stop offset=".86" stop-color="#050506"/><stop offset=".97" stop-color="#2a2c30"/><stop offset="1" stop-color="#111214"/></radialGradient></defs>`
   +`<rect x="${-h+6}" y="${c-h+10}" width="${S}" height="${S}" rx="26" fill="#000" opacity=".18"/>`
   +`<rect x="${-h}" y="${c-h}" width="${S}" height="${S}" rx="26" fill="url(#a6blk${u})"/><rect x="${-h+3}" y="${c-h+3}" width="${S-6}" height="${S-6}" rx="24" fill="none" stroke="#fff" stroke-opacity=".08" stroke-width="2"/>`
   +[[-1,-1],[1,-1],[-1,1],[1,1]].map(([a,b])=>{const x=a*(h-k),y=c+b*(h-k);return `<path d="M${x-a*k*.2} ${y-b*k*3.2}L${x-a*k*.2} ${y+b*k*.6}L${x+a*k*.6+0} ${y+b*k*.6}" fill="none"/>`
     +`<circle cx="${x}" cy="${y}" r="${mm6(3.6)}" fill="#1b1c1f"/><circle cx="${x}" cy="${y}" r="${mm6(2.2)}" fill="#f3f4f6"/><circle cx="${x}" cy="${y}" r="${mm6(2.2)}" fill="none" stroke="#000" stroke-opacity=".4" stroke-width="2"/>`}).join('')
   +`<circle cx="0" cy="${c}" r="${Rh+6}" fill="#0b0c0e"/><circle cx="0" cy="${c}" r="${Rh}" fill="url(#fo${u})"/>`
   +'<!--~-->'+`<g transform="rotate(${(st.ang||0).toFixed(1)} 0 ${c})">`+Array.from({length:7},(_,i)=>`<path d="${fanBlade(c)}" fill="url(#fb${u})" stroke="#000" stroke-width="1.5" transform="rotate(${(i*360/7).toFixed(1)} 0 ${c})"/><path d="${fanBlade(c,1)}" fill="none" stroke="#5a5e66" stroke-width="1.6" stroke-opacity=".6" transform="rotate(${(i*360/7).toFixed(1)} 0 ${c})"/>`).join('')+`</g><!--~-->`
   +[45,135,225,315].map(a=>`<g transform="rotate(${a} 0 ${c})"><rect x="${mm6(13)}" y="${c-mm6(2)}" width="${Rh+mm6(7)-mm6(13)}" height="${mm6(4)}" fill="url(#a6blk${u})"/><rect x="${mm6(13)}" y="${c-mm6(2)}" width="${Rh+mm6(7)-mm6(13)}" height="2" fill="#fff" opacity=".1"/></g>`).join('')
   +`<circle cx="0" cy="${c}" r="${mm6(15)}" fill="#111214"/><circle cx="0" cy="${c}" r="${mm6(15)}" fill="none" stroke="#3a3d42" stroke-width="2"/><circle cx="0" cy="${c}" r="${mm6(13)}" fill="#efefeb"/>`
   +[['80 x 80 x 25 mm',-30,8.5],['DC brushless fan',-14,7.5],['Rated 12 V DC 0.15 A',0,7.5],['4-wire: PWM + tach',14,7.5],['Polarity protection',28,7]].map(([t,dy,z])=>`<text x="0" y="${c+dy}" fill="#2b2d31" font-size="${z}" text-anchor="middle" font-family="Arial, sans-serif"${dy==-30?' font-weight="700"':''}>${t}</text>`).join('');
  const W=[['#1d1d1f','GND'],['#e8c21e','12V'],['#2a9a3e','TACH'],['#2f6fd6','PWM']];
  // the cable leaves the hub along the lower-left strut, through a clip at the frame, then down to its connector
  s+=W.map(([col,n],i)=>a6wire(`M${-mm6(10)+i*4.2} ${c+mm6(9)+i*4.2}L${-h+mm6(12)+i*4.2} ${c+h-mm6(8)+i*4.2}C${-h+30+i*4} ${c+h+30} ${i*20-100} -70 ${i*20-100} -14`,col,4.2)).join('')
   +`<rect x="${-h+mm6(8)}" y="${c+h-mm6(14)}" width="22" height="16" rx="3" fill="#0d0e10" transform="rotate(45 ${-h+mm6(8)+11} ${c+h-mm6(14)+8})"/>`
   +`<rect x="-110" y="-18" width="80" height="16" rx="2" fill="#000" opacity=".25" transform="translate(1.5 2.5)"/><rect x="-110" y="-18" width="80" height="16" rx="2" fill="url(#a6blk${u})"/>`+W.map((w,i)=>`<rect x="${i*20-103}" y="-8" width="6" height="6" fill="#050506"/>`).join('')
   +W.map(([col,n],i)=>upright(p,i*20-100,10,svTag(i*20-100,10,n,'middle'))).join('');
  return s+(run&&M&&I2CD.fan4w.pw(p)>=5?svState(p,0,c-S/2-12,Math.round(st.duty*100)+' % · '+Math.round(st.rpm)+' rpm'):'')},
 box:[-mm6(40)-4,-mm6(80)-56,mm6(80)+8,mm6(80)+80],pins:{GND:[-100,0],'12V':[-80,0],TACH:[-60,0],PWM:[-40,0]},cat:'4-wire PWM fan 80 mm (12 V, 25 kHz PWM, tach)',wk:'board-fan4w'});
// the tach: 2 pulses a turn, each half low and half high, from the turns counted in the tick (tph = pulses so far); looked at again at the next
// half-pulse or within 2 ms, so a change of speed is followed
function fanTach(p,st,tok){if(st.tok!==tok)return;if(!M||!run){st.live=false;return}
 st.live=true;I2CD.fan4w.tick(p,st,simNow());const k=Math.floor(st.tph*2);g6set(st,'v',k%2?0:1);const pps=st.rpm/30;   // pulses a second
 if(pps<0.05){st.live=false;return}st.live=true;sAt(Math.min(0.002,((k+1)/2-st.tph)/pps+1e-7)*1e6,()=>fanTach(p,st,tok))}
