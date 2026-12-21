// ===== Parts group 7 (21 Dec 2026), from the PinForge parts list and the user's photos. This file: plant inputs and outputs.
//   74HC165 shift register (SparkFun breakout), CD74HC4067 16-channel analog multiplexer (SparkFun breakout), ADS1115 16-bit ADC (the blue board),
//   PCA9685 16-channel PWM / servo driver, 4-20 mA current loop transmitter (MCP4725 + XTR115, I2C).
// The radio parts (A7670C 4G modem, Ra-02 LoRa) are in radio.js; the dosing and motion parts in dosing.js; the weather and air parts in weather.js.
// SCALE: as group 6 (drives.js): the boards are drawn at their real size, 1 mm = 7.874 px (mm6), one scale for width and height; the 2.54 mm header
// pitch is 20 px. Each part says its real size at its top.

// the parts on the net of one of p's pins (not p, not the board), stepped at once when p changes that pin (an output edge between two parts: a servo
// on the PCA9685, the ESC's signal). The list is made once per net layout.
function g7kick(p,pin,t){const f=netf(),st=devOf(p),c=st._k7||(st._k7={});let e=c[pin];
 if(!e||e.f!==f){const L=[],seen=new Set([p.id]);for(const m of netMembers(f).get(f(p.id+':'+pin))||[]){const id=m.slice(0,m.lastIndexOf(':'));if(id===BID||seen.has(id))continue;seen.add(id);const q=part(id);if(q&&DEVT[q.type])L.push(q)}
  e=c[pin]={f,L}}
 for(const q of e.L)DEVT[q.type](q,devOf(q),t)}
// is anything but p on that pin's net (an output nobody listens to is not scheduled)
function g7used(p,pin){const f=netf(),st=devOf(p),c=st._u7||(st._u7={});let e=c[pin];
 if(!e||e.f!==f){const m=netMembers(f).get(f(p.id+':'+pin))||[];e=c[pin]={f,u:m.some(x=>!x.startsWith(p.id+':'))}}return e.u}

// ================= 74HC165 =================
// ---------- 74HC165 8-bit parallel-in / serial-out shift register on SparkFun's breakout (BOB-13699, the user's photo: the red 1.2 x 0.8 in board,
// SER_IN SH/LD CLK CE GND VCC on the left, SER_OUT SH/LD CLK CE GND VCC on the right (for the next board), A-H along the bottom, the chip in SO-16).
// 30.5 x 20.3 mm, drawn 1:1.
// CHECKED 21 Dec 2026 against the SN74HC165 data sheet (TI SCLS116) and SparkFun's hookup guide: VCC 2-6 V (7 V absolute); SH/LD low = the eight
//   inputs A-H are loaded at once (asynchronously, the clock is ignored); SH/LD high = shift: on each rising edge of CLK the register moves one place
//   towards QH and SER enters at A; QH (SER_OUT) shows H right after the load, so H comes out first; CLK INH (the board's CE) high stops the clock
//   (CLK and CLK INH are interchangeable: an OR gate); several chips chain: SER_OUT of the far one into SER_IN of the near one. The board brings out
//   QH as SER_OUT (not /QH) and has no pull resistors on A-H.
//   Assumed: an input left open reads 1 (CMOS inputs must not float; a warning says so); SPI modes 0, 2 and 3 read it correctly (the first bit is
//   valid before the first clock edge; in mode 1 the first rising edge shifts before the master samples, so H is lost).
const HC165IN=['A','B','C','D','E','F','G','H'];
function hc165Load(p,st){let v=0,open=[];for(let i=0;i<8;i++){const l=lvl(p.id+':'+HC165IN[i]);if(l===null)open.push(HC165IN[i]);if(l!==0)v|=1<<i}
 if(open.length&&run&&M)mwarn(p,st,'open','input'+(open.length>1?'s ':' ')+open.join(', ')+' '+(open.length>1?'are':'is')+' not connected: a CMOS input must not float (here it reads 1). Give each input a pull-up or pull-down resistor (a switch alone leaves it floating when open).');
 if(v!==st.sr){st.sr=v;drvDirty()}}
// the chain read through this chip's SER_OUT: this chip, then the one whose SER_OUT feeds our SER_IN, and so on
function hc165Chain(p){const f=netf(),L=[p],seen=new Set([p.id]);let q=p;
 for(;;){const r=f(q.id+':SER_IN'),n=parts.find(x=>x.type=='hc165'&&!seen.has(x.id)&&f(x.id+':SER_OUT')===r);if(!n)break;seen.add(n.id);L.push(n);q=n}return L}
regSpi('hc165',{drives:1,name:'74HC165 shift register (PISO)',vmin:2,vmax:6,vabs:7,attrs:{},group:'Chips and converters',pos:[360,240],
 spi:{sck:'CLK',mosi:null,miso:'SER_OUT',cs:null,latch:null,modes:[0,2,3],maxHz:(p,v)=>v>=4.5?25e6:v>=3?12e6:4e6},
 state:()=>({sr:0,clk:undefined,serLast:0,nx:null,n:0}),
 // what leaves SER_OUT during an SPI frame: this register, then the next chip's, ..., then the last chip's SER_IN level; every chip's register after
 // the frame is worked out here (all from their values before it) and taken over in recv
 reply(p,st,o){const ce=spiLv(p,'CE'),ld=spiLv(p,'SH_LD');if(ld===0)return (st.sr>>7)&1?(1<<o.bits)-1:0;if(ce===1)return (st.sr>>7)&1?(1<<o.bits)-1:0;
  const L=hc165Chain(p),bits=[];for(const q of L){const s=devOf(q).sr;for(let i=7;i>=0;i--)bits.push((s>>i)&1)}
  const tail=lvl(L[L.length-1].id+':SER_IN')===1?1:0;while(bits.length<o.bits+8*L.length)bits.push(tail);
  let w=0;for(let i=0;i<o.bits;i++)w=(w<<1)|bits[i];
  L.forEach((q,k)=>{let v=0;for(let i=0;i<8;i++)v=(v<<1)|bits[k*8+o.bits+i];devOf(q).nx=v&255});return w},
 recv(p,st,w,o){if(spiLv(p,'SH_LD')===0||spiLv(p,'CE')===1){st.nx=null;return}
  if(st.nx!=null){st.sr=st.nx;st.nx=null}else{const s=lvl(p.id+':SER_IN')===1?1:0;for(let i=0;i<o.bits;i++)st.sr=((st.sr<<1)|s)&255}st.n+=o.bits},
 tick(p,st){if(!devPower(p).on)return;const c=spiLv(p,'CLK'),ld=spiLv(p,'SH_LD'),ce=spiLv(p,'CE');
  if(ld===0)hc165Load(p,st);
  else if(st.clk===0&&c===1&&ce!==1){st.sr=((st.sr<<1)|st.serLast)&255;st.n++;drvDirty()}
  if(c!==1)st.serLast=lvl(p.id+':SER_IN')===1?1:0;   // SER as it was before the rising edge (the next chip's SER_OUT changes on the same edge)
  if(ld===null){if(st.ldOpen==null)st.ldOpen=devNow()}else st.ldOpen=null;
  if(run&&M&&st.ldOpen!=null&&devNow()-st.ldOpen>0.5)mwarn(p,st,'ld','SH/LD is not connected: the chip neither loads nor shifts reliably. Drive it from a GPIO pin (low to load, high to shift).');
  st.clk=c},
 drive:(p,st,pin)=>pin=='SER_OUT'&&devPower(p).on?(st.sr>>7)&1:null,
 links:()=>[['SH_LD','SH_LD.2'],['CLK','CLK.2'],['CE','CE.2'],['GND','GND.2'],['VCC','VCC.2']],
 ins:p=>{const st=devOf(p);return `<span>VCC 2-6 V and GND. A-H: the eight inputs (switches with pull-ups or pull-downs). SH/LD low loads them all at once; SH/LD high and a rising edge on CLK shifts one bit out: H first on SER_OUT, then G ... A. CE (clock inhibit) low lets the clock through. SPI: CLK = SCK, SER_OUT = MISO (mode 0), SH/LD a GPIO pulsed low before each read. Chain: the next board's SER_OUT to this SER_IN, the right-hand pins go on to it. Register now: ${st.sr.toString(2).padStart(8,'0')} (H..A).</span>`},
 svg:(p,pw)=>{const st=devOf(p),u=p.id,on=pw&&pw.on;
  // the red 30.5 x 20.3 mm SparkFun board (x -20..220, y -20..140), as in the photo: big tinned pads on three edges, traces showing through the mask,
  // the SO-16 chip with the flame logo above it, 74HC165 under it, the letters A-H turned up, C1 in its box
  const W='#fff4ef',T='#ff9a72';
  let s=a6defs(u)+a6board(u,-20,-20,mm6(30.5),mm6(20.3),'sfred',4)
   +a7trace('M0 0H22Q30 0 34 8L44 26H58M0 20H30L40 30H66M0 40H40L46 34H74M0 60H44L50 54H82V48M200 0H178Q170 0 166 8L156 26H142M200 20H170L160 30H134M200 40H160L154 34H126M200 60H156L150 54H118V48',T,.55,2.2)
   +a7trace('M30 120V104L50 84H58V52M50 120V102L66 86V52M70 120V100L74 96V52M90 120V96L90 52M110 120V96L106 52M130 120V100L114 52M150 120V102L134 88V52M170 120V104L150 84H142V52',T,.45,2)
   +a7trace('M0 80H24M0 100H18M200 80H176M200 100H182',T,.45,3.4)
   +['SER_IN','SH/LD','CLK','CE','GND','VCC'].map((n,i)=>a7pad(u,0,i*20,8.2)+a7silk(12,i*20+3.4,n,8.4,'start',W)).join('')
   +['SER_OUT','SH/LD','CLK','CE','GND','VCC'].map((n,i)=>a7pad(u,200,i*20,8.2)+a7silk(188,i*20+3.4,n,8.4,'end',W)).join('')
   +`<path d="M27.2 16.6h10.2M12 56.6h10.2M177.8 16.6h10.2M177.8 56.6h10.2" stroke="${W}" stroke-width="1"/>`
   +HC165IN.map((n,i)=>a7pad(u,30+i*20,120,8.2,i==0)+a7silk(33.5+i*20,104,n,9.4,'middle',W,-90)).join('')
   +a6ic(u,58,18,84,32,8,'HC165','13DTESK G4',4)
   +a7silk(100,80,'74HC165',12.5,'middle',W)
   +`<g transform="translate(100 -12)" fill="${W}"><path d="M-2 0c-5 1 -8 6 -6 11c1 3 4 5 4 9c0 2 -1 3 -2 4c5 -1 9 -5 10 -10c1 -4 -1 -7 -3 -9c0 2 -1 3 -3 3c1 -3 1 -6 0 -8z"/><circle cx="-7" cy="3" r="2.2"/></g>`
   +`<g transform="translate(152 58)">${a6cap(u,0,0,13,7,true)}</g>`+a6box(148,55,15,19,W)+`<circle cx="170" cy="92" r="2.6" fill="url(#a6tin${u})"/><circle cx="52" cy="72" r="2.6" fill="url(#a6tin${u})"/>`;
  // the register's eight bits, H to A, while running
  if(run&&M&&on)s+='<!--~-->'+[...Array(8)].map((_,i)=>{const b=(st.sr>>(7-i))&1;return `<rect x="${60+i*10}" y="-14" width="8" height="8" rx="1.5" fill="${b?'#ffd54a':'#5a1215'}" stroke="#2a0608" stroke-width=".6"/>`}).join('');
  return s},
 box:[-22,-24,246,170],pins:{SER_IN:[0,0],SH_LD:[0,20],CLK:[0,40],CE:[0,60],GND:[0,80],VCC:[0,100],SER_OUT:[200,0],'SH_LD.2':[200,20],'CLK.2':[200,40],'CE.2':[200,60],'GND.2':[200,80],'VCC.2':[200,100],
  A:[30,120],B:[50,120],C:[70,120],D:[90,120],E:[110,120],F:[130,120],G:[150,120],H:[170,120]},cat:'74HC165 shift register, 8 inputs (SPI read)',wk:'board-74hc165'});

// ================= CD74HC4067 =================
// ---------- CD74HC4067 16-channel analog multiplexer on SparkFun's breakout (BOB-09056, the user's photo: the red board, C15-C0 down the left side,
// SIG S3 S2 S1 S0 EN VCC GND on the right, the chip in SSOP-24 marked HP4067). 17.5 x 40.4 mm, drawn 1:1.
// CHECKED 21 Dec 2026 against the CD74HC4067 data sheet (TI SCHS209): VCC 2-6 V (7 V absolute); one of the 16 channels is joined to the common pin
//   SIG, chosen by S3 S2 S1 S0 in binary (0000 = C0 ... 1111 = C15); EN (E, active low) high switches every channel off; the switch passes analog
//   voltages between GND and VCC both ways; on-resistance 70 ohm typical at 4.5 V (more at lower VCC); break-before-make.
//   Assumed: the switch is ideal (no on-resistance, no settling time; a real one needs a few microseconds after a change of address before an ADC
//   reads); the board pulls nothing (EN and S0-S3 must be driven).
const MUX_R={2:180,4.5:70,6:60};
regSensor('cd4067',{name:'CD74HC4067 16-channel analog mux',vmin:2,vmax:6,vabs:7,evt:1,group:'Chips and converters',pos:[360,200],
 attrs:{},
 state:()=>({sel:-1,n:0}),
 links:p=>{const s=devOf(p).sel;return s>=0?[['SIG','C'+s]]:[]},
 tick(p,st,t){const on=devPower(p).on,en=g6lv(p.id+':EN'),b=['S0','S1','S2','S3'].map(n=>g6lv(p.id+':'+n));let s=-1;
  if(on&&en===0&&b.every(x=>x===0||x===1))s=b[0]|b[1]<<1|b[2]<<2|b[3]<<3;
  if(s!==st.sel){st.sel=s;st.n++;drvDirty()}
  if(!on||!run||!M)return;const open=en===null||b.some(x=>x===null);if(open){if(st.op==null)st.op=t}else st.op=null;if(st.op==null||t-st.op<0.5)return;
  if(en===null)mwarn(p,st,'en','EN is not connected: the channels are off (or switch at random). Tie EN to GND (or drive it low from a pin) to switch a channel through.');
  else if(b.some(x=>x===null))mwarn(p,st,'sel','select line '+['S0','S1','S2','S3'].filter((n,i)=>b[i]===null).join(', ')+' is not connected: the channel number is undefined. Drive S0-S3 from four GPIO pins.')},
 ins:p=>{const st=devOf(p);return `<span>VCC 2-6 V (use the board's 3.3 V so the switched voltages stay inside the ADC's range), GND, EN to GND. S3 S2 S1 S0 choose the channel (binary: 0101 = C5); C0-C15 are joined to SIG one at a time, so SIG goes to one ADC pin and reads 16 sensors. After changing S0-S3 wait a few microseconds before starting the conversion. Now: ${st.sel>=0?'C'+st.sel+' joined to SIG':'all channels off'}.</span>`},
 svg:(p,pw)=>{const st=devOf(p),u=p.id,on=pw&&pw.on;
  // the red 17.5 x 40.4 mm SparkFun board (x -10..128, y -8..310), as in the photo: C15-C0 down the left edge, SIG S3 S2 S1 S0 EN VCC GND on the right,
  // the SSOP-24 chip across the middle with the traces fanning into its leads, two caps, the name in the bottom corner
  const W='#fff4ef',T='#ff9a72';let tr='';
  for(let i=0;i<16;i++){const y=i*20,top=i<8,lx=(top?36:36)+(top?i:15-i)*4.3,ly=top?106:142;tr+=`M8 ${y}H${(16+(top?i:15-i)*1.6).toFixed(1)}L${lx.toFixed(1)} ${top?Math.min(y+18,ly-10):Math.max(y-18,ly+10)}V${ly}`}
  let s=a6defs(u)+a6board(u,-10,-8,mm6(17.5),mm6(40.4),'sfred',3)
   +a7trace(tr,T,.5,2)
   +a7trace('M112 80H98V106M112 100H94V106M112 120H90V106M112 140H96V142M112 160H92V142M112 180H88V160M112 200H100V230M112 220H104V236',T,.45,2)
   +[...Array(16)].map((_,i)=>{const n=15-i;return a7pad(u,0,i*20,7.6)+a7silk(10,i*20+3.3,'C'+n,8.6,'start',W)}).join('')
   +['SIG','S3','S2','S1','S0','EN','VCC','GND'].map((n,i)=>a7pad(u,120,80+i*20,7.6,n=='GND')+a7silk(110,80+i*20+3.3,n,8.6,'end',W)).join('')
   +`<g transform="translate(28 108)">${a6ic(u,0,0,64,34,12,'HP4067','98K G4',2.4)}</g>`
   +`<g transform="translate(92 54)">${a6cap(u,0,0,13,7,true)}</g>`+`<g transform="translate(92 236)">${a6cap(u,0,0,13,7,true)}</g>`
   +`<circle cx="116" cy="5" r="4.2" fill="url(#a6tin${u})"/><circle cx="35" cy="262" r="3.8" fill="${W}"/>`
   +[[80,96],[24,150],[84,190],[60,170]].map(([x,y])=>`<circle cx="${x}" cy="${y}" r="2.4" fill="url(#a6tin${u})"/>`).join('')
   +a7silk(40,265,'16-Channel',9.6,'start',W)+a7silk(48,280,'Analog',9.6,'start',W)+a7silk(40,295,'Multiplexer',9.6,'start',W);
  // the channel switched through: a line from SIG to it while running
  if(run&&M&&on&&st.sel>=0){const y=(15-st.sel)*20;s+=`<!--~--><path d="M120 80H104V120H40L18 ${y}H4" fill="none" stroke="#ffe26a" stroke-width="2.6" stroke-linejoin="round" opacity=".9"/><circle cx="0" cy="${y}" r="7.5" fill="none" stroke="#ffe26a" stroke-width="2"/>`}
  return s},
 box:[-12,-12,144,326],pins:Object.assign({SIG:[120,80],S3:[120,100],S2:[120,120],S1:[120,140],S0:[120,160],EN:[120,180],VCC:[120,200],GND:[120,220]},Object.fromEntries([...Array(16)].map((_,i)=>['C'+i,[0,(15-i)*20]]))),
 cat:'CD74HC4067 16-channel analog multiplexer',wk:'board-cd74hc4067'});

// ================= ADS1115 =================
// ---------- ADS1115 16-bit ADC on the common blue board (the user's photo: VDD GND SCL SDA ADDR ALRT A0 A1 A2 A3 down the left side, five 10 k
// resistors, two capacitors, the chip in VSSOP-10, "16Bit I2C ADC+PGA ADS1115"). 17.2 x 26.8 mm, drawn 1:1.
// CHECKED 21 Dec 2026 against the ADS1115 data sheet (TI SBAS444): as the 4-20 mA receiver (process.js, ADS_FS / ADS_DR): VDD 2-5.5 V (7 V
//   absolute), addresses 48h-4Bh from the ADDR pin (GND, VDD, SDA, SCL), registers 00h conversion, 01h config (reset 8583h), 02h Lo_thresh (8000h),
//   03h Hi_thresh (7FFFh); MUX 000 AIN0-AIN1, 001 AIN0-AIN3, 010 AIN1-AIN3, 011 AIN2-AIN3, 100-111 AIN0-AIN3 against GND; PGA +-6.144 ... 0.256 V
//   (an input never goes beyond VDD + 0.3 V whatever the range); DR 8-860 samples a second; single-shot (OS = 1 starts one conversion, OS reads 0 while
//   converting) or continuous; the comparator: COMP_MODE traditional (on above Hi_thresh, off below Lo_thresh) or window (on outside the two),
//   COMP_POL (0 = active low), COMP_LAT (latched until the conversion register is read), COMP_QUE (on after 1, 2 or 4 conversions beyond the limit;
//   11 = off, ALERT/RDY high impedance); conversion-ready mode: Hi_thresh MSB = 1 and Lo_thresh MSB = 0, then ALERT/RDY gives an 8 us pulse after
//   each conversion in continuous mode and turns active when a single-shot conversion ends; ALERT/RDY is open drain.
//   Assumed: the board's 10 k resistors pull SCL, SDA and ALRT up to VDD and ADDR down to GND (so 48h when ADDR is open); an open input reads 0 V; no
//   noise or offset; the result is taken at the end of each conversion.
const ADS7_MUX=[['A0','A1'],['A0','A3'],['A1','A3'],['A2','A3'],['A0',null],['A1',null],['A2',null],['A3',null]];
function ads7Addr(p){const f=netf(),a=f(p.id+':ADDR');if(a===f(p.id+':SDA'))return 0x4A;if(a===f(p.id+':SCL'))return 0x4B;return g6lv(p.id+':ADDR')===1?0x49:0x48}
// the voltage on a node from what drives it: a potentiometer's wiper, a part's analog output, a supply, a board pin (null: nothing drives it)
function g7volt(node){const f=netf();for(const m of netMembers(f).get(f(node))||[]){const i=m.lastIndexOf(':'),id=m.slice(0,i);if(id===BID)continue;const t=part(id),pin=m.slice(i+1);if(!t)continue;
  if(t.type=='pot'&&pin=='SIG')return potV(t);const d=I2CD[t.type];if(d&&d.avolt&&!d.vout&&t.id!==node.slice(0,node.lastIndexOf(':'))){const x=d.avolt(t,pin);if(x!=null)return x}}
 const v=netVolt(node);return v?v.v:null}
function ads7In(p,pin){if(!pin)return 0;const v=g7volt(p.id+':'+pin);return v==null?0:v}
function ads7Code(p,st){const c=st.cfg,[a,b]=ADS7_MUX[(c>>12)&7],fs=ADS_FS[(c>>9)&7],vdd=devPower(p).v,
  va=clamp(ads7In(p,a),-0.3,vdd+0.3),vb=clamp(ads7In(p,b),-0.3,vdd+0.3);st.vin=va-vb;return clamp(Math.round((va-vb)/fs*32768),-32768,32767)}
// one conversion has finished: the result, the comparator and ALERT/RDY
function ads7Done(p,st,t,single){st.res=ads7Code(p,st);st.n++;const c=st.cfg,que=c&3,hs=(st.hi&0x8000)!==0,ls=(st.lo&0x8000)!==0;
 if(que==3){st.al=0;return}
 if(hs&&!ls){if(single)st.al=1;else{st.al=1;sAt(8,()=>{st.al=0;drvDirty();g7kick(p,'ALRT',simNow())})}drvDirty();g7kick(p,'ALRT',t);return}
 const r=st.res<<16>>16,hi=st.hi<<16>>16,lo=st.lo<<16>>16,win=(c>>4)&1,lat=(c>>2)&1,need=[1,2,4][que];
 const out=win?(r>hi||r<lo):r>hi;st.over=out?(st.over||0)+1:0;
 if(out&&st.over>=need)st.al=1;else if(!lat&&(win?(r<=hi&&r>=lo):r<lo))st.al=0;drvDirty();g7kick(p,'ALRT',t)}
function ads7Sync(p,st,t){const per=1/ADS_DR[(st.cfg>>5)&7];
 if(st.ss!=null&&t>=st.ss){const e=st.ss;st.ss=null;ads7Done(p,st,e,true)}
 if(!(st.cfg&0x100)&&st.c0!=null){const k=Math.floor((t-st.c0)/per);if(k>st.ck){st.ck=k;ads7Done(p,st,st.c0+k*per,false)}}}
// continuous mode with the comparator or the ready signal on: each conversion is made at its time (ALERT/RDY must move then)
function ads7Run(p,st,tok){if(st.tok!==tok||!M||!run)return;const c=st.cfg;if(c&0x100||(c&3)==3||st.c0==null)return;const per=1/ADS_DR[(c>>5)&7],t=simNow();
 ads7Sync(p,st,t);const nx=st.c0+(st.ck+1)*per;sAt(Math.max(1,(nx-t)*1e6+0.5),()=>ads7Run(p,st,tok))}
const adsSpec={name:'ADS1115 16-bit ADC',vmin:2,vmax:5.5,vabs:7,pull:10000,maxHz:400e3,group:'Chips and converters',pos:[360,200],evt:1,vccPin:'VDD',
 attrs:{},
 state:()=>({cfg:0x8583,lo:0x8000,hi:0x7FFF,res:0,ptr:0,wb:[],rd:0,ss:null,c0:null,ck:-1,n:0,al:0,over:0,tok:0,vin:0}),
 match:(p,a)=>a===ads7Addr(p)?'x':null,
 start(p,st,rw,t){ads7Sync(p,st,t);st.wb=[];st.rd=0;return true},
 write(p,st,b,t){ads7Sync(p,st,t);st.wb.push(b);const w=st.wb;if(w.length==1){st.ptr=b&3;return true}
  if(w.length==3){const v=(w[1]<<8)|w[2],r=st.ptr;
   if(r==1){const per=1/ADS_DR[(v>>5)&7];st.cfg=v&0x7FFF;st.over=0;st.tok++;
    if(v&0x100){st.c0=null;if(v&0x8000){st.ss=t+per+25e-6;if((st.hi&0x8000)&&!(st.lo&0x8000)&&st.al){st.al=0;drvDirty()}}}
    else{st.ss=null;st.c0=t+25e-6;st.ck=-1;ads7Run(p,st,st.tok)}}
   else if(r==2)st.lo=v;else if(r==3)st.hi=v;else mwarn(p,st,'ro','a write to the conversion register (00h): it is read-only. Point at 01h to write the configuration.');
   st.wb=[0]}
  return true},
 read(p,st,ack,t){ads7Sync(p,st,t);const r=st.ptr;let v;
  if(r==0){v=st.res&0xFFFF;if((st.cfg>>2)&1&&(st.rd&1)){st.al=0;drvDirty()}}else if(r==1){const busy=(st.cfg&0x100)?st.ss!=null:true;v=(st.cfg&0x7FFF)|(busy?0:0x8000)}else if(r==2)v=st.lo;else v=st.hi;
  return (st.rd++&1)?v&255:(v>>8)&255},
 stop(p,st,t){ads7Sync(p,st,t)},
 tick(p,st,t){const pw=devPower(p);if(!pw.on)return;ads7Sync(p,st,t);
  if(!run||!M||!g6every(st,'chk',t,0.05))return;const vdd=pw.v,bad=['A0','A1','A2','A3'].filter(n=>{const v=g7volt(p.id+':'+n);return v!=null&&(v>vdd+0.3||v<-0.3)});
  if(bad.length)mwarn(p,st,'range',bad.join(', ')+' is outside GND - 0.3 V ... VDD + 0.3 V: the input clamps and the reading is wrong (and the chip is stressed). Keep every input between GND and VDD.')},
 // ALERT/RDY: open drain; active low unless COMP_POL = 1
 drive:(p,st,pin)=>{if(pin!='ALRT'||!devPower(p).on||(st.cfg&3)==3)return null;const act=st.al?1:0,pol=(st.cfg>>3)&1;return (pol?!act:act)?0:null},
 ins:p=>{const st=devOf(p),fs=ADS_FS[(st.cfg>>9)&7];return `<span>VDD 2-5.5 V (3.3 V here), GND, SCL, SDA. ADDR to GND = 48h, VDD = 49h, SDA = 4Ah, SCL = 4Bh (open: 48h). Write the config register (01h, two bytes), e.g. C383h = start, A0 against GND, ±4.096 V, single-shot, 128 a second; wait until OS (bit 15) reads 1, then read the conversion register (00h): a signed 16-bit value, volts = value x ${fs} / 32768 at this range. ALRT: comparator or conversion-ready output (open drain, pulled up on the board). Last result: ${st.res<<16>>16} = ${(st.vin||0).toFixed(4)} V.</span>`},
 svg:(p,pw)=>{const st=devOf(p),u=p.id,on=pw&&pw.on,P=['VDD','GND','SCL','SDA','ADDR','ALRT','A0','A1','A2','A3'];
  // the blue 17.2 x 26.8 mm board (x -12..123, y -14..197): the 10 pads with their labels, five 10 k resistors and a capacitor in their boxes, the
  // VSSOP-10 chip, a capacitor, two mounting holes on the right, the vertical title
  const W='#f2f6ff',T='#5fa2ff';
  let s=a6defs(u)+a6board(u,-12,-14,mm6(17.2),mm6(26.8),'wblue',9)
   +a7trace('M8 0H56M8 20H56M8 40H54M8 60H54M8 80H54M8 100H54M8 120H40V138H64M8 140H44V146H64M8 160H48V160H70V158M8 180H52V170H78V158M88 13V124M88 140H98',T,.45,2.2)
   +P.map((n,i)=>a7pad(u,0,i*20,8)+a7silk(10,i*20+3.6,n,9.6,'start',W)).join('')
   +[0,20,40,60,80,100].map((y,i)=>a6box(55,y-8,32,16,W)+(i<2?a6cap(u,58,y-4.5,26,9,false,i?'#c9b48a':'#b98f57'):a6res(u,58,y-4.5,26,9,'103'))).join('')
   +`<g transform="translate(64 132)">${a6ic(u,0,0,28,24,5,'','',2.4)}</g><text x="78" y="146.5" fill="#9ea2a9" font-size="4.6" text-anchor="middle" font-family="Arial, sans-serif">BOGI</text>`
   +a6box(94,130,18,30,W)+a6cap(u,97,136,12,18,false,'#c9b48a')
   +a6hole(u,103,0,mm6(1.5),false,1.45)+a6hole(u,103,177,mm6(1.5),false,1.45)
   +a7silk(110,24,'16Bit I2C ADC+PGA',8.4,'start',W,90)+a7silk(98,24,'ADS1115',9.4,'start',W,90)+`<circle cx="22" cy="190" r="2.4" fill="url(#a6tin${u})"/>`;
  if(run&&M&&on)s+='<!--~-->'+(st.ss!=null||!(st.cfg&0x100)?`<circle cx="79" cy="125" r="3" fill="#7fe6ff" opacity=".9"/>`:'')+svState(p,56,-28,(st.res<<16>>16)+' = '+(st.vin||0).toFixed(3)+' V');
  return s},
 box:[-14,-40,140,240],pins:{VDD:[0,0],GND:[0,20],SCL:[0,40],SDA:[0,60],ADDR:[0,80],ALRT:[0,100],A0:[0,120],A1:[0,140],A2:[0,160],A3:[0,180]},cat:'ADS1115 16-bit ADC, 4 inputs (I²C)',wk:'board-ads1115'};
regSensor('ads1115',adsSpec);D.ads1115.i2c=1;adsSpec.nobus=0;

// ================= PCA9685 =================
// ---------- PCA9685 16-channel 12-bit PWM / servo driver (the user's photo: the blue board in the Adafruit layout: GND OE SCL SDA VCC V+ at both ends,
// 16 three-pin outputs (PWM yellow, V+ red, GND black) in four groups, the green V+ terminal, the big capacitor, the A0-A5 address pads, the chip in
// TSSOP-28, 220 ohm resistor arrays). 25.4 x 62.5 mm, drawn 1:1, standing (logic header at the bottom, channel 0 next to it).
// CHECKED 21 Dec 2026 against the PCA9685 data sheet (NXP, rev. 4) and Adafruit's guide (product 815): VDD 2.3-5.5 V (6 V absolute), 5 V tolerant
//   inputs; address 1 A5 A4 A3 A2 A1 A0 (40h with no pads closed), also the ALL CALL address 70h (MODE1.ALLCALL, on after reset); registers MODE1 00h
//   (reset 11h: SLEEP and ALLCALL; bit 7 RESTART, 6 EXTCLK, 5 AI auto-increment, 4 SLEEP), MODE2 01h (04h: bit 4 INVRT, 3 OCH (0 = outputs change
//   at the STOP, 1 = at each ACK), 2 OUTDRV (1 = totem pole), 1-0 OUTNE), LEDn_ON_L/H, LEDn_OFF_L/H at 06h + 4n (12-bit counts; bit 4 of ON_H = full
//   on, bit 4 of OFF_H = full off and wins; reset: full off), ALL_LED 0FAh-0FDh (write only), PRE_SCALE 0FEh (reset 1Eh = 200 Hz; written only while
//   SLEEP = 1; values below 3 are taken as 3): f = 25 MHz / (4096 x (PRE_SCALE + 1)); the output is high from the ON count to the OFF count of each
//   4096-count period; the oscillator needs 500 us after SLEEP is cleared; with AI the register pointer steps on after each byte (45h goes on to 00h).
//   OE low = outputs on (high: OUTNE decides: 00 low, 01 high, 1x high impedance). Adafruit: OE pulled low on the board, 220 ohm in each output, V+
//   only goes to the servo headers (servo power 4.8-6 V, up to several amperes, from the terminal).
//   Assumed: in sleep the outputs are low; RESTART is not needed to start again after a wake-up (the channels' registers are kept and run again).
const PCA_OSC=25e6;
const pcaAddr=p=>{const a=parseInt((p.attrs||{}).addr||'0x40',16);return a>=0x40&&a<=0x7F?a:0x40};
function pcaReset(st){const r=new Uint8Array(256);r[0]=0x11;r[1]=0x04;r[2]=0xE2;r[3]=0xE4;r[4]=0xE8;r[5]=0xE0;for(let n=0;n<16;n++)r[0x09+4*n]=0x10;r[0xFE]=0x1E;st.r=r;st.a=r.slice();st.wake=null;st.o=new Array(16).fill(0)}
const pcaHz=st=>PCA_OSC/(4096*(Math.max(3,st.a[0xFE])+1));
// a channel's ON / OFF counts from the active registers: {on, off, full: 1 / 0 / null}
function pcaCh(st,n){const b=0x06+4*n,a=st.a,on=a[b]|((a[b+1]&15)<<8),off=a[b+2]|((a[b+3]&15)<<8);
 if(a[b+3]&0x10)return {full:0};if(a[b+1]&0x10)return {full:1};if(on===off)return {full:0};return {on,off,full:null}}
// the level the chip drives on output n now (INVRT, OE, sleep); null = high impedance
function pcaOut(p,st,n,raw){if(!devPower(p).on)return null;const m2=st.a[1],oe=g6lv(p.id+':OE');
 if(oe===1){const ne=m2&3;return ne>=2?null:ne==1?1:0}
 let v=raw;if(st.a[0]&0x10||st.wake==null||simNow()<st.wake)v=0;else if((m2&0x10)&&(m2&4))v=v?0:1;
 if(!(m2&4)&&v)return null;   // open-drain outputs: high = released
 return v}
// the outputs that someone listens to: their edges for one period, then the next period
function pcaTick(p,st,tok,cont){if(st.tok!==tok||!M||!run)return;if(!cont&&st.loopTok===tok)return;st.loopTok=tok;const t=simNow();if(st.a[0]&0x10||!devPower(p).on){st.live=false;return}
 const T=1/pcaHz(st),cnt=T/4096;st.p0=t;let any=false;
 for(let n=0;n<16;n++){const c=pcaCh(st,n);if(c.full!=null){if(st.o[n]!==c.full){st.o[n]=c.full;drvDirty();g7kick(p,'PWM'+n,t)}continue}
  if(!g7used(p,'PWM'+n))continue;any=true;
  const set=(dt,v)=>sAt(Math.max(0.05,dt*1e6),()=>{if(st.tok!==tok)return;st.o[n]=v;drvDirty();g7kick(p,'PWM'+n,simNow())});
  if(c.on<c.off){if(c.on===0){if(st.o[n]!==1){st.o[n]=1;drvDirty();g7kick(p,'PWM'+n,t)}}else set(c.on*cnt,1);set(c.off*cnt,0)}
  else{set(c.off*cnt,0);set(c.on*cnt,1)}}
 st.live=true;sAt(T*1e6,()=>pcaTick(p,st,tok,true))}
// the registers written in one I2C transfer take effect at its STOP (OCH = 0) or at each byte (OCH = 1); the period keeps running unless the chip
// wakes up or its frequency changes
function pcaApply(p,st){const pre=st.a[0xFE],asleep=!!(st.a[0]&0x10);st.a=st.r.slice();drvDirty();
 if(!(st.a[0]&0x10)&&M&&run){if(asleep||st.wake==null||pre!==st.a[0xFE]||!st.live){st.tok++;if(st.wake==null||asleep)st.wake=simNow()+500e-6;const tok=st.tok;sAt(Math.max(1,(st.wake-simNow())*1e6),()=>pcaTick(p,st,tok))}}else if(st.a[0]&0x10){st.wake=null;st.tok++;st.live=false}
 for(let n=0;n<16;n++){const c=pcaCh(st,n);if(c.full!=null&&st.o[n]!==c.full){st.o[n]=c.full;g7kick(p,'PWM'+n,simNow())}}}
const pcaSpec={name:'PCA9685 16-channel PWM driver',vmin:2.3,vmax:5.5,vabs:6,pull:10000,maxHz:1e6,group:'Motors and actuators',pos:[420,120],evt:1,
 attrs:{addr:'0x40'},
 state:()=>{const st={wb:[],ptr:0,tok:0,live:false,n:0};pcaReset(st);return st},
 match:(p,a)=>a===pcaAddr(p)?'x':a===((devOf(p).r[5]>>1))&&(devOf(p).r[0]&1)?'all':null,
 start(p,st,rw){st.first=!rw;return true},
 write(p,st,b,t){if(st.first){st.first=false;st.ptr=b;return true}const r=st.ptr;
  if(r==0xFE){if(!(st.r[0]&0x10))mwarn(p,st,'pre','PRE_SCALE (FEh) was written while the chip is awake: it only takes a new value in sleep (MODE1 bit 4 = 1). Set SLEEP, write PRE_SCALE, clear SLEEP, wait 500 us, then set RESTART.');else st.r[0xFE]=b}
  else if(r>=0xFA&&r<=0xFD){for(let n=0;n<16;n++)st.r[0x06+4*n+(r-0xFA)]=b}
  else if(r==0)st.r[0]=b&0x7F;   // RESTART (bit 7) reads 0 again after it is written
  else if(r<=0x45)st.r[r]=b;
  st.n++;st.wrote=true;if(st.r[0]&0x20)st.ptr=r==0x45?0:r==0xFF?0:(r+1)&255;
  if(st.r[1]&8){pcaApply(p,st);st.wrote=false}return true},
 read(p,st,ack){const r=st.ptr,v=r>=0xFA&&r<=0xFD?0:st.r[r];if(st.r[0]&0x20)st.ptr=r==0x45?0:(r+1)&255;return v},
 stop(p,st){if(st.wrote){st.wrote=false;pcaApply(p,st)}},
 tick(p,st,t){const pw=devPower(p);if(!pw.on){if(st.on){st.on=false;pcaReset(st);st.tok++}return}if(!st.on){st.on=true;pcaReset(st)}
  if(run&&M&&!(st.a[0]&0x10)&&!st.live&&st.wake!=null&&t>=st.wake)pcaTick(p,st,st.tok);
  if(!run||!M||!g6every(st,'chk',t,0.1))return;
  const vp=g6sup(p,'V+.3','GND.3')||g6sup(p,'V+','GND');
  if(vp>6.5)mwarn(p,st,'vp','V+ is '+fmtV(vp)+' V: hobby servos take 4.8-6 V. Feed the terminal from a 5-6 V supply.');
  if(!vp&&parts.some(q=>q.type=='servo'&&Object.keys(D.pca9685.pins).some(k=>/^V(\d|\+)/.test(k)&&netf()(q.id+':V+')===netf()(p.id+':'+k))))mwarn(p,st,'nov','nothing on V+: the servos on the outputs get no power. Connect a 5-6 V supply to the green terminal (V+ and GND); VCC only powers the chip.')},
 drive:(p,st,pin)=>{const m=/^PWM(\d+)$/.exec(pin);if(!m)return null;return pcaOut(p,st,+m[1],st.o[+m[1]])},
 links:()=>{const L=[['GND','GND.2'],['GND','GND.3'],['OE','OE.2'],['SCL','SCL.2'],['SDA','SDA.2'],['VCC','VCC.2'],['V+','V+.2'],['V+','V+.3']];for(let n=0;n<16;n++)L.push(['V+','V'+n],['GND','G'+n]);return L},
 ins:p=>{const st=devOf(p),hz=pcaHz(st),L=[];for(let n=0;n<16;n++){const c=pcaCh(st,n);if(c.full===1)L.push(n+': on');else if(c.full==null){const hi=((c.off-c.on)&4095)/4096;L.push(n+': '+Math.round(hi/hz*1e6)+' µs')}}
  return `<span>address pads (A5-A0)</span>${svSel(p,'addr',[...Array(8)].map((_,i)=>['0x'+(0x40+i).toString(16).toUpperCase(),(0x40+i).toString(16).toUpperCase()+'h'+(i?' (A'+[0,0,1,0,2,0,0,0][i]+'...)':' (none closed)')]),'0x40')}`
   +`<span>VCC 3.3-5 V and GND for the chip, SCL, SDA; V+ (the green terminal, 5-6 V) for the servos. Each output is three pins: PWMn, Vn (V+), Gn (GND): a servo plugs straight on. Setup: MODE1 = 10h (sleep), PRE_SCALE = 121 (50 Hz), MODE1 = 20h (wake, auto-increment), wait 500 µs; then per channel write ON = 0 and OFF = the pulse in counts (1.5 ms at 50 Hz = 307). Now ${st.a[0]&0x10?'asleep':hz.toFixed(1)+' Hz'}${L.length?'; '+L.join(', '):''}.</span>`},
 svg:(p,pw)=>{const st=devOf(p),u=p.id,on=pw&&pw.on,Y=n=>-60-20*n-20*Math.floor(n/4),A=pcaAddr(p)-0x40;
  // the blue 25.4 x 62.5 mm board (x -30..170, y -478..14)
  let s=a6defs(u)+a6board(u,-30,-478,mm6(25.4),mm6(62.5),'blue',8)
   +a6trace('M0 0V-30H40V-210M20 0V-40H34M40 0V-34H46V-210M60 0V-30H52V-210M80 0V-26H58V-210M100 0V-20H78V-60M0 -464V-440H40V-262M40 -464V-430H46V-262M60 -464V-430H52V-262')
   +[...Array(16)].map((_,n)=>a6trace(`M72 -236L96 ${Y(n)}H110`)).join('');
  // the headers: logic at the bottom and the top, the 16 outputs (yellow PWM, red V+, black GND)
  const LG=['GND','OE','SCL','SDA','VCC','V+'];
  s+=LG.map((n,i)=>`<rect x="${i*20-1.6}" y="0" width="3.2" height="22" fill="url(#a6tinh${u})"/><rect x="${i*20-1.6}" y="-486" width="3.2" height="22" fill="url(#a6tinh${u})"/>`).join('')
   +`<rect x="-10" y="-10" width="120" height="20" rx="1.5" fill="url(#a6blk${u})"/><rect x="-10" y="-474" width="120" height="20" rx="1.5" fill="url(#a6blk${u})"/>`
   +LG.map((n,i)=>[0,-464].map(y=>(i?`<path d="M${i*20-10} ${y-9}v18" stroke="#000" stroke-width="1"/>`:'')+`<rect x="${i*20-3.4}" y="${y-3.4}" width="6.8" height="6.8" rx=".5" fill="#6e5112"/><rect x="${i*20-2.8}" y="${y-3.2}" width="5.6" height="5.6" rx=".4" fill="url(#a6au${u})"/>`).join('')
     +a7silk(i*20+3,-14,n,7,'start','#eaf2ff',-90)+a7silk(i*20+3,-450,n,7,'end','#eaf2ff',-90)).join('')
   // the output block: per group of four, one plastic strip per colour (yellow PWM, red V+, black GND) standing 2.5 mm high, the gold pins in it
   +[0,1,2,3].map(g=>{const y1=Y(4*g)+10,y0=Y(4*g+3)-10;return [[110,'#f2cf2a','#c79a0c','#8a6a06'],[130,'#e0393b','#a91d22','#6d0f13'],[150,'#3a3c41','#17181b','#050506']].map(([x,c0,c1,c2])=>
     `<rect x="${x-10+3}" y="${y0+4}" width="20" height="${y1-y0}" rx="1.5" fill="#000" opacity=".28"/><rect x="${x-10}" y="${y0}" width="20" height="${y1-y0}" rx="1.5" fill="${c2}"/>`
     +`<rect x="${x-10}" y="${y0}" width="18.4" height="${y1-y0-2.2}" rx="1.4" fill="${c1}"/><rect x="${x-10}" y="${y0}" width="17" height="${y1-y0-3.4}" rx="1.4" fill="${c0}" opacity=".55"/>`
     +[0,1,2,3].map(k=>{const y=Y(4*g+k);return (k?`<path d="M${x-10} ${y+10}h18.4" stroke="${c2}" stroke-width="1.1" opacity=".8"/>`:'')
       +`<rect x="${x-3.6}" y="${y-3.6}" width="7.2" height="7.2" rx=".6" fill="#6e5112"/><rect x="${x-3}" y="${y-3.4}" width="6" height="6" rx=".5" fill="url(#a6au${u})"/>`}).join('')).join('')}).join('')
   +[...Array(16)].map((_,n)=>a7silk(96,Y(n)+3,String(n),7.2,'middle','#eaf2ff')).join('')
   +a7silk(110,-438,'PWM',5.6)+a7silk(130,-438,'V+',5.6)+a7silk(150,-438,'GND',5.6)
   // the 220 ohm arrays, the chip, the terminal, the capacitor, the address pads, the LED, the labels
   +[...Array(16)].map((_,n)=>a6res(u,70,Y(n)-4,16,8,'221')).join('')
   +a6ic(u,-8,-258,74,28,14,'PCA9685','PW',2.2)
   +`<g transform="translate(-26 -342)">${a6term(u,0,0,2,mm6(3.5),'green','up')}</g>`+a7silk(-12,-352,'V+',6.4)+a7silk(16,-352,'GND',6.4)
   +a6ecap(u,6,-120,mm6(5),'#1d1f24','#c8cbd0')+a7silk(6,-70,'1000µF',6,'middle','#eaf2ff')
   +[0,1,2,3,4,5].map(i=>{const cl=(A>>i)&1,y=-438+i*12;return `<rect x="-8" y="${y}" width="7" height="8" rx="1" fill="url(#a6au${u})"/><rect x="2" y="${y}" width="7" height="8" rx="1" fill="url(#a6au${u})"/>`+(cl?`<rect x="-6" y="${y+2}" width="13" height="4" fill="#c9ced4"/>`:'')+a7silk(16,y+7,'A'+i,6.2,'start','#eaf2ff')}).join('')
   +a7silk(-20,-400,'I2C Address',6.2,'middle','#eaf2ff',-90)
   +a6led(u,0,-196,12,7,'#ff3a2a',on)+a7silk(16,-190,'PWR',5.6,'start')
   +a7silk(-20,-160,'PCA9685',7,'start','#eaf2ff',-90)+a7silk(-10,-160,'16 x 12-bit PWM',6,'start','#eaf2ff',-90);
  // the outputs while running: a bar per channel that shows its duty (and its pulse length)
  if(run&&M&&on&&!(st.a[0]&0x10)){s+='<!--~-->';const hz=pcaHz(st);for(let n=0;n<16;n++){const c=pcaCh(st,n),d=c.full!=null?c.full:((c.off-c.on)&4095)/4096;if(!d)continue;
    s+=`<rect x="160" y="${Y(n)-3}" width="${(6+d*20).toFixed(1)}" height="6" rx="2" fill="#7fe6ff" opacity=".85"/>`}
   s+=svState(p,70,-492,hz.toFixed(1)+' Hz')}
  return s},
 box:[-32,-500,216,520],pins:Object.assign({GND:[0,0],OE:[20,0],SCL:[40,0],SDA:[60,0],VCC:[80,0],'V+':[100,0],'GND.2':[0,-464],'OE.2':[20,-464],'SCL.2':[40,-464],'SDA.2':[60,-464],'VCC.2':[80,-464],'V+.2':[100,-464],'V+.3':[-12,-336],'GND.3':[16,-336]},
  Object.fromEntries([...Array(16)].flatMap((_,n)=>{const y=-60-20*n-20*Math.floor(n/4);return [['PWM'+n,[110,y]],['V'+n,[130,y]],['G'+n,[150,y]]]}))),
 cat:'PCA9685 16-channel PWM / servo driver (I²C)',wk:'board-pca9685'};
regSensor('pca9685',pcaSpec);D.pca9685.i2c=1;pcaSpec.nobus=0;
// the 16 x 3 output block: PWM pins leave to the left (over the board), GND pins to the right (out of the edge), V+ pins up or down into the gap next to their group of four (all V+ pins are one rail)
D.pca9685.pdir=k=>{const m=/^(PWM|V|G)(\d+)$/.exec(k);if(!m)return null;return m[1]=='PWM'?[-1,0]:m[1]=='G'?[1,0]:(+m[2]%4<2?[0,1]:[0,-1])};

// ================= 4-20 mA transmitter =================
// ---------- 4-20 mA current loop transmitter, I2C (the user's photo: the green board with SCL SDA GND +5V at both ends, the green LOOP terminal, the
// address jumper, a regulator, the transmitter chip in SO-8; the NCD 1-channel 4-20 mA transmitter mini module, PR33-16, is this design).
// About 45 x 22 mm (from the photo), drawn 1:1.
// CHECKED 21 Dec 2026 against NCD's product page (PR33-16: a 12-bit MCP4725 DAC drives an XTR115 two-wire transmitter; "a DAC value of about 670 gives
//   4 mA, about 3460 gives 20 mA"; loop supply 7.5-36 V; one address jumper: two boards on one bus), the XTR115 data sheet (TI SBOS124: two-wire
//   4-20 mA, loop supply 7.5-36 V, output current limit about 32 mA) and the MCP4725 (drives.js: 60h / 61h, fast-mode and write-DAC commands, EEPROM).
//   Assumed: the loop current = 4 mA + (code - 670) x 16 mA / 2790 (the two figures above, straight line), at least 0.2 mA (the XTR115's own
//   supply), at most 24 mA; the loop needs 7.5 V across the board; the board takes 5 V on +5V.
const tx420Ma=code=>clamp(4+(code-670)*16/2790,0.2,24);
function tx420Loop(p){const f=netCache().f,pos=f(p.id+':LOOP+'),rx=parts.find(q=>q.type=='rx420'&&f(q.id+':IN')===f(p.id+':LOOP-')),neg=rx?f(rx.id+':LG'):f(p.id+':LOOP-');let v=0;
 for(const s of supplies())if(s.pos===pos&&s.neg===neg)v=Math.max(v,s.v);return{rx,v}}
const txSpec=Object.assign({},dacSpec,{name:'4-20 mA transmitter (I²C)',vmin:4.5,vmax:5.5,vabs:6.5,pull:4700,maxHz:400e3,group:'Chips and converters',pos:[360,220],evt:1,
 attrs:{addr:'GND'},
 state:()=>({on:false,code:0,pd:0,por:1,busy:0,wb:[],ri:0,gc:false,n:0,ma:0,lv:0}),
 links:()=>[['GND','GND.2'],['VCC','VCC.2'],['SCL','SCL.2'],['SDA','SDA.2']],
 amps:(p,st)=>['LOOP+','LOOP-',st.ma/1000],
 tick(p,st,t){dacSpec.tick(p,st,t);const L=tx420Loop(p),on=devPower(p).on&&!st.burnt;st.lv=L.v;
  const ma=on&&L.v>=7.5?tx420Ma(st.pd?0:st.code):0;if(Math.abs(ma-st.ma)>1e-6){st.ma=ma;ver++}
  if(!run||!M||!g6every(st,'chk',t,0.1))return;
  if(L.v>36)partFail(p,st,fmtV(L.v)+' V on the loop, above the XTR115\'s 36 V: the transmitter is destroyed.');
  else if(on&&L.v>0&&L.v<7.5)mwarn(p,st,'loop','only '+fmtV(L.v)+' V on the loop: the XTR115 needs at least 7.5 V across it, so no current flows. Use a 12 or 24 V loop supply.');
  else if(on&&!L.rx&&L.v===0)mwarn(p,st,'open','no loop: connect LOOP+ to the + of a 12-24 V supply, LOOP- to the IN terminal of a 4-20 mA receiver, and the receiver\'s GND terminal to the supply\'s -.')},
 avolt:()=>null,vout:()=>null,analog:()=>null,rs:()=>null,
 moving:(p,st)=>st.ma>0.3,
 ins:p=>{const st=devOf(p);return `<span>address jumper</span>${svSel(p,'addr',[['GND','A0 to GND: 60h'],['VCC','A0 to VCC: 61h']],'GND')}<span>+5V, GND, SCL, SDA to the board (the other end goes on to the next I²C board). The loop: LOOP+ to the + of a 12-24 V supply, LOOP- to a 4-20 mA receiver's IN, the receiver's GND to the supply's -. Write the 12-bit DAC code like an MCP4725 (40h, then the code as two bytes): about 670 gives 4 mA and 3460 gives 20 mA. Now: code ${st.code} → ${st.ma.toFixed(2)} mA${st.lv?' (loop '+fmtV(st.lv)+' V)':''}.</span>`},
 svg:(p,pw)=>{const st=devOf(p),u=p.id,on=pw&&pw.on,W=mm6(45),H=mm6(22),vcc=(p.attrs||{}).addr=='VCC';
  // the green board (x -26..328, y -150..23): SCL SDA GND +5V on the left and on the right, the 2 x 5 pad block, the terminal, the jumper, the chips
  let s=a6defs(u)+a6board(u,-26,-150,W,H,'lgreen',6)
   +a7trace('M0 -120H40M0 -100H36M0 -80H30V-20M0 -60H24V-10M300 -120H250M300 -100H254M300 -80H262M300 -60H268M160 -84H190M206 -70H230','#8fe07f',.45)
   +[[-12,-136],[314,-136],[-12,8],[314,8]].map(([x,y])=>a6hole(u,x,y,mm6(1.1),false,1.45)).join('')
   +['SCL','SDA','GND','+5V'].map((n,i)=>a7pad(u,0,-120+i*20,7.6)+a7silk(10,-116+i*20,n,6.6,'start')).join('')
   +['SCL','SDA','GND','+5V'].map((n,i)=>a7pad(u,300,-120+i*20,7.6)+a7silk(290,-116+i*20,n,6.6,'end')).join('')
   +[...Array(10)].map((_,i)=>a6pad(u,48+(i%2)*18,-126+(i>>1)*16,false,false)).join('')+a6box(38,-136,38,84)
   +`<g transform="translate(110 -144)">${a6term(u,0,0,2,mm6(5.08),'green','up')}</g>`+a7silk(130,-70,'LOOP+',6.4)+a7silk(170,-70,'LOOP-',6.4)
   +a6sot(u,96,-58,true,'')+a7silk(108,-66,'U1',5.4)
   +[0,1,2].map(i=>a6hdr(u,150+i*20,-30)).join('')+`<rect x="${vcc?160:140}" y="-41" width="40" height="22" rx="2" fill="url(#a6blk${u})"/><rect x="${vcc?163:143}" y="-39" width="34" height="4" rx="1" fill="#fff" opacity=".12"/>`+a7silk(150,-6,'GND',5.4)+a7silk(190,-6,'VCC',5.4)+a7silk(170,-46,'A0',6)
   +a6ic(u,228,-30,34,26,4,'XTR115','U',3.2)+a6dpak(u,226,-96,42,30,'1117')
   +a6res(u,196,-58,16,8,'203')+a6cap(u,196,-44,16,8)+a6res(u,90,-34,16,8,'472')+a6res(u,90,-20,16,8,'472')
   +`<circle cx="210" cy="-84" r="6" fill="#2f63c9" stroke="#163a80"/><rect x="200" y="-86" width="20" height="4" fill="#cfd6dd"/>`
   +a6led(u,264,-128,12,7,'#ff3a2a',on);
  // the loop current going out of LOOP+ into the board and back out of LOOP- (dots that move faster with more current)
  if(run&&M&&st.ma>0.3){const tt=devNow(),k=(tt*st.ma*0.25)%1;s+='<!--~-->';for(let i=0;i<3;i++){const a=(k+i/3)%1;s+=`<circle cx="130" cy="${(-158+a*22).toFixed(1)}" r="2.6" fill="#ffd54a"/><circle cx="170" cy="${(-136-a*22).toFixed(1)}" r="2.6" fill="#ffd54a"/>`}
   s+=svState(p,150,-176,st.code+' → '+st.ma.toFixed(2)+' mA')}
  return s},
 box:[-28,-186,358,212],pins:{SCL:[0,-120],SDA:[0,-100],GND:[0,-80],VCC:[0,-60],'SCL.2':[300,-120],'SDA.2':[300,-100],'GND.2':[300,-80],'VCC.2':[300,-60],'LOOP+':[130,-150],'LOOP-':[170,-150]},
 cat:'4-20 mA current loop transmitter (MCP4725 + XTR115, I²C)',wk:'board-4-20ma-transmitter'});
regSensor('tx420',txSpec);D.tx420.i2c=1;txSpec.nobus=0;
