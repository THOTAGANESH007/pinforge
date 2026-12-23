// ===== Parts group 8 (23 Dec 2026, from the PinForge parts list and the user's photos): parts that link buses and boards.
// 4-channel BSS138 level shifter, TCA9548A I²C mux (HW-617), MAX3232 RS-232 board (HW-044) with a PC on its DB9, nRF24L01+ radio (PCB antenna
// and PA + LNA versions). Drawn from the photos at the real size (1 mm = 7.874 px, the same for width and height).
// They use the bridges of i2c-bus.js: sigBridge (a level shifter passes GPIO, UART, SPI and I²C signals) and i2cBridge (the mux's channels).

// ---------- 4-channel bidirectional level shifter: one BSS138 N-MOSFET per channel, gate on LV, source on the LV side, drain on the HV side,
// 10 k pull-ups to LV and to HV on every channel (NXP AN10441, the SparkFun / generic "I2C-safe" board in the photo).
// CHECKED 23 Dec 2026 against the BSS138 data sheet (onsemi, Rev. 8) and AN10441:
//  - a side pulled low pulls the other side low (the FET from the LV side, its body diode and then the FET from the HV side); when neither side
//    is pulled low each side is held high by its own 10 k at its own voltage (LV on the LV side, HV on the HV side). So it passes open-drain
//    signals (I²C, 1-Wire) and push-pull ones (UART, SPI, GPIO) both ways.
//  - VGS(th) 0.8-1.5 V: LV needs about 1.5 V or more, and LV must not be above HV. VDS 50 V.
//  - speed: the rising edges come from the 10 k pull-ups (2.2 x 10 k x about 30-50 pF = 0.7-1.1 us): fine for I²C at 400 kHz and a UART,
//    too slow above about 1 MHz (fast SPI).
//  Assumed: the 1 MHz limit (rise time below half a clock period), the board's size (15.5 x 15.5 mm, rows 12.7 mm apart).
const LS={pull:10000,maxHz:1e6};
function lsPow(p){const lv=supV(p,'LV','GND'),hv=supV(p,'HV','GND');return{lv,hv,on:lv>=1.5&&hv>=lv-0.05}}
function lsDrive(p,st,pin){if(st.busy||st.burnt)return null;const m=/^(LV|HV)([1-4])$/.exec(pin);if(!m)return null;const o=lsPow(p);if(!o.on)return null;
 const f=netf(),me=p.id+':'+pin,ot=p.id+':'+(m[1]=='LV'?'HV':'LV')+m[2];let a,h;
 st.busy=true;const b=drvBusy;drvBusy=false;try{a=sense(f,ot);h=sense(f,me)}finally{drvBusy=b;st.busy=false}
 if(a.lo)return 0;if(h.lo||h.hi||h.an!=null)return null;return 1}
regSensor('bss138',{name:'Level shifter (BSS138)',vmin:0,vmax:99,group:'Chips and converters',pos:[360,240],attrs:{},rhigh:LS.pull,
 state:()=>({}),
 links:()=>[['GND','GND.2']],
 sigBridge:p=>lsPow(p).on&&!devOf(p).burnt?[1,2,3,4].map(n=>['LV'+n,'HV'+n]):[],
 sigMaxHz:()=>LS.maxHz,i2cMaxHz:()=>LS.maxHz,
 pullPins:p=>{const o=lsPow(p);if(!o.on)return[];const L=[];for(let n=1;n<=4;n++){L.push(['LV'+n,LS.pull,o.lv]);L.push(['HV'+n,LS.pull,o.hv])}return L},
 drive:lsDrive,
 vhighPin:(p,pin)=>{const o=lsPow(p);return /^LV/.test(pin)?o.lv:/^HV/.test(pin)?o.hv:null},
 tick(p,st){if(!M)return;const o=lsPow(p),used=[1,2,3,4].some(n=>gpioOn(p.id+':LV'+n)||gpioOn(p.id+':HV'+n));
  if(o.lv>6||o.hv>6)partFail(p,st,'more than 6 V on '+(o.hv>6?'HV ('+fmtV(o.hv)+' V)':'LV ('+fmtV(o.lv)+' V)')+': the board\'s 10 k resistors and the BSS138 gates (20 V) survive, but this is a 3.3 V / 5 V board. It is marked damaged for this run.');
  if(used&&o.lv>0&&o.hv>0&&o.lv>o.hv+0.05)mwarn(p,st,'swap','LV ('+fmtV(o.lv)+' V) is higher than HV ('+fmtV(o.hv)+' V): the board is wired the wrong way round. LV goes to the low voltage (3.3 V), HV to the high one (5 V).');
  else if(used&&(o.lv<1.5||o.hv<1.5))mwarn(p,st,'nopw','the board needs both supplies: LV = '+fmtV(o.lv)+' V, HV = '+fmtV(o.hv)+' V (and GND). Without them nothing gets across.');
  for(let n=1;n<=4;n++)if(gpioOn(p.id+':HV'+n)&&o.hv>3.6)mwarn(p,st,'hvpin'+n,'HV'+n+' is wired to a board pin: that is the 5 V side. The board\'s 3.3 V pins go on LV1-LV4, the 5 V part on HV1-HV4.')},
 ins:()=>`<span>LV to 3V3, HV to 5V, GND to GND (one GND pin is enough). The board's pins on LV1-LV4, the 5 V part's on HV1-HV4 (same number = same channel). Works both ways: I²C, UART, slow SPI (up to about 1 MHz), GPIO.</span>`,
 svg:p=>{const u=p.id,st=devOf(p),o=M?lsPow(p):{on:false},T=['HV1','HV2','HV','GND','HV3','HV4'],B=['LV1','LV2','LV','GND','LV3','LV4'];
  let s=a6defs(u)+a6board(u,-11,-11,mm6(15.5),mm6(15.5),'blue',3);
  s+=a7trace('M0 10V30M20 10V30M60 10V30M80 10V30M0 90V70M20 90V70M60 90V70M80 90V70','#9cc6ff',.35,2.2);
  for(let i=0;i<6;i++){s+=a7pad(u,i*20,0,6.6)+a7pad(u,i*20,100,6.6)+a7silk(i*20,15,T[i],5.6,'middle','#f2f6ff')+a7silk(i*20,91,B[i],5.6,'middle','#f2f6ff')}
  // per channel: a 10 k to HV, the BSS138 (SOT-23, marked J1), a 10 k to LV
  for(const x of [5,35,65,95]){s+=a6res(u,x-8,24,16,8,'103')+a6sot(u,x-11.4,42,false,'J1')+a6res(u,x-8,68,16,8,'103')}
  if(run&&M)s+=svState(p,50,-22,o.on?'LV '+fmtV(o.lv)+' V · HV '+fmtV(o.hv)+' V':'no supply');
  if(st.burnt)s+=dmgTag(50,50,st.why);
  return s},
 box:[-14,-14,128,130],pins:{HV1:[0,0],HV2:[20,0],HV:[40,0],GND:[60,0],HV3:[80,0],HV4:[100,0],LV1:[0,100],LV2:[20,100],LV:[40,100],'GND.2':[60,100],LV3:[80,100],LV4:[100,100]},
 cat:'Level shifter 4-channel (BSS138)',wk:'board-level-shifter-bss138'});

// ---------- TCA9548A 1-to-8 I²C mux on the purple HW-617 board
// CHECKED 23 Dec 2026 against the TI TCA9548A data sheet (SCPS207, Rev. G):
//  - address 1110 A2 A1 A0 (70h-77h); one control register: bit n = channel n on. A written byte takes effect at the STOP that ends the write
//    ("the channel becomes active after a STOP condition"); with several data bytes the last one counts; a read returns the register.
//  - power-on: all channels off. RESET low for at least 6 ns turns every channel off and resets the I²C state machine (the board pulls it up).
//  - VCC 1.65-5.5 V (6 V absolute); SCL / SDA / SDn / SCn 5.5 V tolerant; 0-400 kHz; the channels are pass gates: each side keeps its own pull-up
//    voltage (1.8 / 2.5 / 3.3 / 5 V buses can be mixed).
//  - the downstream channels need their own pull-ups (the board has none on SD0-SD7 / SC0-SC7; most sensor modules carry them).
//  Assumed: the board's 10 k pull-ups on SDA, SCL and RESET to VIN, and 10 k pull-downs on A0-A2 (left open = 70h).
regSensor('tca9548a',{name:'TCA9548A I2C mux',vmin:1.65,vmax:5.5,vabs:6,vccPin:'VIN',group:'Chips and converters',pos:[360,240],pull:10000,maxHz:400e3,attrs:{pullups:'on'},
 state:()=>({ctl:0,pend:null,rst:false}),
 match:(p,a)=>{const st=devOf(p);if(st.rst)return null;const ad=0x70|['A0','A1','A2'].reduce((m,n,i)=>m|((lvl(p.id+':'+n)===1?1:0)<<i),0);return a===ad?'x':null},
 start(p,st){st.pend=null;return true},
 write(p,st,b){st.pend=b;return true},
 read:(p,st)=>st.ctl,
 stop(p,st){if(st.pend!=null){const was=st.ctl;st.ctl=st.pend;st.pend=null;if(st.ctl!==was){i2cRewire();rdraw()}}},
 i2cBridge:p=>{const st=devOf(p);if(st.burnt||!devPower(p).on)return[];const L=[];for(let n=0;n<8;n++)if(st.ctl>>n&1)L.push([['SCL','SDA'],['SC'+n,'SD'+n]]);return L},
 i2cMaxHz:()=>400e3,
 tick(p,st){if(!M)return;const pw=devPower(p);if(!pw.on){if(st.ctl){st.ctl=0;i2cRewire()}return}
  const r=lvl(p.id+':RST');if(r===0&&!st.rst){st.rst=true;if(st.ctl){st.ctl=0;i2cRewire()}st.pend=null;rdraw()}else if(r!==0&&st.rst){st.rst=false;rdraw()}},
 ins:p=>`<span>on-board pull-ups (SDA, SCL)</span>${svSel(p,'pullups',[['on','fitted (10 k)'],['off','removed']],'on')}<span>VIN 1.65-5.5 V and GND. SDA / SCL to the board's I²C pins. Address 70h + A2 A1 A0 (left open = 70h). Write one byte: bit n turns channel n (SDn / SCn) on, after the STOP. Each channel needs its own pull-ups (sensor modules usually have them). RST low turns every channel off.</span>`,
 svg:p=>{const u=p.id,st=devOf(p),L=['VIN','GND','SDA','SCL','RST','A0','A1','A2','SD0','SC0','SD1','SC1'],R=['SC7','SD7','SC6','SD6','SC5','SD5','SC4','SD4','SC3','SD3','SC2','SD2'];
  let s=a6defs(u)+`<defs><linearGradient id="tcp${u}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#7a3fb0"/><stop offset="1" stop-color="#4f2380"/></linearGradient></defs>`
   +`<rect x="-6" y="-8" width="${mm6(20.3)}" height="${mm6(32)}" rx="5" fill="#000" opacity=".2" transform="translate(3 4)"/><rect x="-10" y="-12" width="${mm6(20.3)}" height="${mm6(32)}" rx="5" fill="#2e1250"/><rect x="-10" y="-14" width="${mm6(20.3)}" height="${mm6(32)}" rx="5" fill="url(#tcp${u})"/>`
   +`<rect x="-9" y="-13" width="${mm6(20.3)-2}" height="${mm6(32)-2}" rx="4" fill="none" stroke="#fff" stroke-opacity=".15"/>`;
  for(let i=0;i<12;i++){s+=a7pad(u,0,i*20,6.8,i==0)+a7pad(u,140,i*20,6.8)+a7silk(11,i*20+2.6,L[i],6.6,'start','#f6efff')+a7silk(129,i*20+2.6,R[i],6.6,'end','#f6efff')}
  s+=a6hole(u,70,8,mm6(1.2),false)+a6hole(u,70,214,mm6(1.2),false)
   +a6res(u,44,30,12,7,'103')+a6res(u,60,30,12,7,'103')+a6led(u,76,30,12,7,'#ff7a1a',!!(M&&run&&devPower(p).on))+a6res(u,92,30,12,7,'103')
   +a7silk(70,56,'TCA9548A',8,'middle','#f6efff')+a6ic(u,46,96,48,40,12,'PCA9548A','',2.2)
   +a6res(u,48,160,12,7,'103')+a6res(u,64,160,12,7,'103')+a6res(u,80,160,12,7,'103')+a7silk(70,200,'HW-617',7,'middle','#e9dcff');
  // the channels that are on, as a glow on their pins
  if(M&&run){for(let n=0;n<8;n++)if(st.ctl>>n&1)for(const nm of ['SD'+n,'SC'+n]){const q=D.tca9548a.pins[nm];s+=`<circle cx="${q[0]}" cy="${q[1]}" r="9" fill="none" stroke="#7dffb0" stroke-width="2"/>`}
   s+=svState(p,70,-26,st.rst?'held in reset':'channels on: '+([...Array(8).keys()].filter(n=>st.ctl>>n&1).join(', ')||'none'))}
  if(st.burnt)s+=dmgTag(70,110,st.why);
  return s},
 box:[-14,-18,170,266],pins:Object.assign({},...['VIN','GND','SDA','SCL','RST','A0','A1','A2','SD0','SC0','SD1','SC1'].map((n,i)=>({[n]:[0,i*20]})),...['SC7','SD7','SC6','SD6','SC5','SD5','SC4','SD4','SC3','SD3','SC2','SD2'].map((n,i)=>({[n]:[140,i*20]}))),
 cat:'TCA9548A I²C multiplexer (HW-617)',wk:'board-tca9548a'});
D.tca9548a.i2c=1;I2CD.tca9548a.nobus=0;

// ---------- MAX3232 RS-232 board (HW-044, blue, DB9 female) with a PC on its serial port (a null-modem cable to a terminal program)
// CHECKED 23 Dec 2026 against the TI MAX3232 data sheet (SLLS410O): VCC 3-5.5 V (6 V absolute); charge pump with four 0.1 uF capacitors makes
// about +-5.5 V; DIN (the board's RXD pin, from the MCU's TX) to DOUT on the DB9 and RIN (DB9) to ROUT (the board's TXD pin, to the MCU's RX),
// both inverting, so a UART frame comes out unchanged at the other end; at least 250 kbit/s; the TTL outputs swing to VCC. The board's TXD
// is the MAX3232's output: TXD to the board's RX pin, RXD to its TX pin (the protosupplies and Cirkit write-ups of this board agree).
// Assumed: a charge-pump start of 100 us after power-up; the PC's port works at the speeds a PC terminal offers (300-230400 baud).
const MX={maxBaud:250e3,pump:100e-6};
const mxOn=(p,st)=>{const pw=devPower(p);return pw.on&&!st.burnt&&st.pwAt!=null&&simNow()-st.pwAt>=MX.pump};
const mxBaud=p=>+((p.attrs||{}).baud||9600),mxFmt=p=>(p.attrs||{}).fmt||'8N1';
function mxLog(st,txt,who){const L=st.log||(st.log=[]);const last=L[L.length-1];if(last&&last.who===who&&!last.t.endsWith('\n'))last.t+=txt;else L.push({who,t:txt});while(L.length>40)L.shift()}
regSensor('max3232',{name:'MAX3232 RS-232 board',vmin:3,vmax:5.5,vabs:6,evt:1,group:'Communication',pos:[420,220],serPin:'RXD',rhigh:100,attrs:{pc:'on',baud:'9600',fmt:'8N1',eol:'crlf'},
 state:()=>({pwAt:null,log:[],rxn:0,txn:0}),
 drive:(p,st,pin)=>pin==='TXD'&&devPower(p).on&&!st.burnt?1:null,   // ROUT idles high (the RS-232 line rests at mark)
 vhighPin:(p,pin)=>pin==='TXD'?devPower(p).v:null,
 serOn:(p,st)=>mxOn(p,st),serBaud:p=>mxBaud(p),serFmt:p=>mxFmt(p),
 serIn(p,st,v,bad){if((p.attrs||{}).pc==='off')return;st.rxn++;mxLog(st,bad?'\ufffd':v===13?'':String.fromCharCode(v),'in');rdraw()},
 tick(p,st,t){if(!M)return;const pw=devPower(p);if(!pw.on){st.pwAt=null;return}if(st.pwAt==null)st.pwAt=st.seen?t:0;st.seen=1;
  if(gpioOn(p.id+':TXD'))mwarn(p,st,'txtx','TXD is the board\'s output (what the PC sends comes out there) but a pin drives it as an output too: wire TXD to the board\'s RX pin and RXD to its TX pin.');
  const u=uartRxAt(p.id+':RXD');if(u)mwarn(p,st,'rxrx','RXD is wired to the board\'s receive pin '+u.pin+': RXD is the MAX3232\'s input (to the PC), so it goes to the board\'s TX pin, and TXD to the RX pin.');
  if(mxBaud(p)>MX.maxBaud)mwarn(p,st,'fast',mxBaud(p)+' baud is above the 250 kbit/s the MAX3232 guarantees: the RS-232 edges are too slow and the PC gets garbage.')},
 act(p,st,a){if(a.startsWith('up:'))return;const nm=p.id+' (MAX3232)';
  if(a==='clear'){st.log=[];rdraw();return}
  if(a.startsWith('send')){let txt=a.startsWith('send:')?a.slice(5):(typeof document!='undefined'&&document.getElementById('mx-in-'+p.id)||{}).value||'';
   if(a==='send')txt+={crlf:'\r\n',lf:'\n',cr:'\r',none:''}[(p.attrs||{}).eol||'crlf'];
   if((p.attrs||{}).pc==='off'){log('⚠ '+nm+': no PC is connected to the DB9 (inspector)');return}
   if(!M||!run){log('⚠ '+nm+': run the simulation first');return}
   if(!mxOn(p,st)){log('⚠ '+nm+': the board is not powered (VCC 3-5.5 V and GND), so nothing reaches the board');return}
   mxLog(st,txt.replace(/\r/g,''),'out');st.txn+=txt.length;const b=[...txt].map(c=>c.charCodeAt(0)&255);
   if(mxBaud(p)>MX.maxBaud)partSerial(p,st,'TXD',b.map(()=>0xFF),mxBaud(p),mxFmt(p));else partSerial(p,st,'TXD',b,mxBaud(p),mxFmt(p));ver++;rdraw()}},
 ins:p=>`<span>PC on the DB9</span>${svSel(p,'pc',[['on','connected (terminal program)'],['off','nothing connected']],'on')}<span>PC terminal</span>${svSel(p,'baud',['1200','2400','4800','9600','19200','38400','57600','115200','230400'].map(b=>[b,b+' baud']),'9600')}${svSel(p,'fmt',['8N1','8E1','8O1','8N2','7E1'],'8N1')}`
  +`<span>type and send</span><input type="text" id="mx-in-${p.id}" placeholder="text for the board" style="width:140px"><button data-sact="send" class="tb" style="padding:4px 10px">Send</button><span>line ending</span>${svSel(p,'eol',[['crlf','CR LF'],['cr','CR'],['lf','LF'],['none','none']],'crlf')}<button data-sact="clear" class="tb" style="padding:4px 10px">Clear screen</button>`
  +`<span>VCC 3.3 or 5 V and GND. TXD to the board's RX pin, RXD to its TX pin (crossed). The PC's terminal must use the same speed and format as your UART, or it shows garbage.</span>`,
 svg:p=>{const u=p.id,st=devOf(p),on=!!(M&&run)&&devPower(p).on,W=mm6(33),H=mm6(31),x0=-40,y0=-16;
  // the 33 x 31 mm HW-044 board (the photos): the 4-pin header at the top with its labels under it, two mounting holes, C1-C4 on the left, the
  // MAX3232 (SO-16), C5, D1, R1, and the DB9 female along the bottom edge seen from above (the black body, the metal shell and flange, the hex posts)
  let s=a6defs(u)+a6board(u,x0,y0,W,H,'wblue',3)+a6hole(u,x0+16,y0+16,mm6(1.5))+a6hole(u,x0+W-16,y0+16,mm6(1.5));
  s+=['VCC','TXD','RXD','GND'].map((n,i)=>a6hdr(u,i*20,0)+a7silk(i*20,20,n,6.2,'middle','#f2f6ff')).join('')
   +a7trace('M0 26V44M20 26V44M40 26V44M60 26V44','#9cc6ff',.4,2.2)
   +[0,1,2,3].map(i=>a6cap(u,x0+12,y0+52+i*18,14,7)+a7silk(x0+34,y0+58+i*18,'C'+(i+1),5.2,'start','#f2f6ff')).join('')
   +a6ic(u,20,60,62,30,8,'MAX3232','',2.4)+a6cap(u,104,40,14,7)+a7silk(111,36,'C5',5.2,'middle','#f2f6ff')
   +a6led(u,124,62,14,7,'#ff3b30',on)+a7silk(131,58,'D1',5.2,'middle','#f2f6ff')+a6res(u,124,80,14,7,'102')+a7silk(131,96,'R1',5.2,'middle','#f2f6ff')+a7silk(x0+W-14,y0+44,'HW-044',6.4,'end','#e8f0ff');
  const by=y0+H-mm6(10.5),bx=x0+(W-mm6(30.8))/2,bw=mm6(30.8);
  s+=`<rect x="${bx+8}" y="${by+4}" width="${bw-16}" height="${mm6(9)}" rx="3" fill="#000" opacity=".25"/><rect x="${bx+mm6(4)}" y="${by}" width="${bw-mm6(8)}" height="${mm6(8.5)}" rx="2" fill="#17181b"/>`
   +`<rect x="${bx+mm6(4)}" y="${by}" width="${bw-mm6(8)}" height="4" fill="#fff" opacity=".1"/><rect x="${bx+mm6(7)}" y="${by+mm6(8.5)}" width="${bw-mm6(14)}" height="${mm6(3.2)}" rx="2" fill="url(#a7metal${u})" stroke="#70777e"/>`
   +`<rect x="${bx}" y="${by+mm6(8.2)}" width="${bw}" height="${mm6(1.2)}" fill="url(#a7metal${u})" stroke="#70777e"/>`
   +[bx+mm6(2.2),bx+bw-mm6(2.2)].map(x=>`<rect x="${x-mm6(2.4)}" y="${by+mm6(3)}" width="${mm6(4.8)}" height="${mm6(5.5)}" fill="url(#a7metal${u})" stroke="#555"/><polygon points="${[0,1,2,3,4,5].map(i=>{const a=Math.PI/3*i;return(x+mm6(2.4)*Math.cos(a)).toFixed(1)+','+(by+mm6(5.7)+mm6(2.4)*Math.sin(a)*0.45).toFixed(1)}).join(' ')}" fill="#9aa1a8" stroke="#4d5359"/>`).join('')
   +a7silk(x0+W/2,by+mm6(5),'DB9 female',6,'middle','#8a8f96');
  // the null-modem cable from the DB9 and the PC's terminal window
  if((p.attrs||{}).pc!=='off'){const PX=x0+W+40,PY=y0-10,PW=210,PH=200,L=(st.log||[]).flatMap(l=>l.t.split('\n').map(t=>({who:l.who,t}))).filter(x=>x.t!=='').slice(-12),cy=by+mm6(11.7);
   s+=`<path d="M${x0+W/2} ${cy}C${x0+W/2} ${cy+60} ${PX-50} ${PY+PH-30} ${PX} ${PY+PH-30}" fill="none" stroke="#2b2d31" stroke-width="7" stroke-linecap="round"/><path d="M${x0+W/2} ${cy}C${x0+W/2} ${cy+60} ${PX-50} ${PY+PH-30} ${PX} ${PY+PH-30}" fill="none" stroke="#fff" stroke-opacity=".15" stroke-width="2"/>`
    +`<rect x="${PX}" y="${PY}" width="${PW}" height="${PH}" rx="8" fill="#2a2e35" stroke="#15171b" stroke-width="2"/><rect x="${PX+8}" y="${PY+8}" width="${PW-16}" height="${PH-40}" rx="3" fill="#0b0f14"/>`
    +`<text x="${PX+14}" y="${PY+22}" fill="#8fd18f" font-size="8" font-family="monospace">PC terminal · COM1 · ${mxBaud(p)} ${mxFmt(p)}</text>`
    +L.map((l,i)=>`<text x="${PX+14}" y="${PY+38+i*10.5}" fill="${l.who=='out'?'#ffd37a':'#d8f0d8'}" font-size="8" font-family="monospace">${(l.who=='out'?'> ':'')+l.t.slice(0,30).replace(/[<&]/g,c=>c=='<'?'&lt;':'&amp;')}</text>`).join('')
    +`<rect x="${PX+60}" y="${PY+PH-24}" width="90" height="16" rx="3" fill="#3a3f47"/><text x="${PX+105}" y="${PY+PH-13}" fill="#c9ced6" font-size="7.5" text-anchor="middle" font-family="Arial, sans-serif">${st.txn} sent · ${st.rxn} received</text>`}
  if(st.burnt)s+=dmgTag(60,100,st.why);
  return s},
 box:[-44,-30,520,300],pins:{VCC:[0,0],TXD:[20,0],RXD:[40,0],GND:[60,0]},cat:'MAX3232 RS-232 board (DB9, with a PC)',wk:'board-max3232-db9'});

// ---------- nRF24L01+ 2.4 GHz radio (Nordic), on the small black board with a PCB antenna or on the long PA + LNA board with an SMA antenna
// CHECKED 23 Dec 2026 against the nRF24L01+ Product Specification v1.0 (Nordic, 2008):
//  - SPI mode 0, up to 10 MHz, CSN low per command; the STATUS register comes out on MISO during the command byte. Commands R_REGISTER 000AAAAA,
//    W_REGISTER 001AAAAA, R_RX_PAYLOAD 61h, W_TX_PAYLOAD A0h, FLUSH_TX E1h, FLUSH_RX E2h, REUSE_TX_PL E3h, R_RX_PL_WID 60h, W_ACK_PAYLOAD
//    10101PPP, W_TX_PAYLOAD_NOACK B0h, NOP FFh. Multi-byte registers (addresses) go least significant byte first.
//  - reset values: CONFIG 08h, EN_AA 3Fh, EN_RXADDR 03h, SETUP_AW 03h (5 bytes), SETUP_RETR 03h, RF_CH 02h, RF_SETUP 0Eh, STATUS 0Eh,
//    RX_ADDR_P0 E7E7E7E7E7h, RX_ADDR_P1 C2C2C2C2C2h, P2-P5 C3-C6h, TX_ADDR E7E7E7E7E7h, RX_PW_Px 0, FIFO_STATUS 11h, DYNPD 0, FEATURE 0.
//  - power down -> standby after Tpd2stby 1.5 ms (PWR_UP set); standby -> TX or RX after 130 us; TX needs CE high for at least 10 us with a
//    payload in the TX FIFO; RX listens while CE is high. 3-level TX and RX FIFOs; STATUS RX_DR / TX_DS / MAX_RT are cleared by writing 1; IRQ is
//    active low while one of them is set and not masked in CONFIG.
//  - Enhanced ShockBurst: a packet reaches a receiver on the same RF_CH and air data rate (250 kbps / 1 / 2 Mbps), with the same address width
//    and CRC, at an enabled pipe whose address matches; static payloads must match RX_PW_Px, dynamic ones need DYNPD + EN_DPL on both. With
//    auto acknowledgement the transmitter waits for an ACK on RX_ADDR_P0 (= TX_ADDR), retries ARC times every ARD ((n + 1) x 250 us) and sets
//    MAX_RT when all fail (the payload stays in the TX FIFO until FLUSH_TX).
//  - air time: (1 + address width + payload + CRC bytes) x 8 + 9 bits at the data rate.
//  - VDD 1.9-3.6 V (3.6 V absolute: 5 V destroys it); inputs 5 V tolerant.
//  Assumed: the range in open air (PCB antenna about 100 / 60 / 40 m at 250 k / 1 M / 2 Mbps at 0 dBm, the PA + LNA board about 1100 / 800 / 500 m;
//  every 6 dB less output power halves it); RPD set within a quarter of the range; ACK turnaround 130 us.
const NRF={pu:1.5e-3,settle:130e-6,ce:10e-6,turn:130e-6};
function nrfReset(st){const r=new Uint8Array(32);Object.assign(r,{0:0x08,1:0x3F,2:0x03,3:0x03,4:0x03,5:0x02,6:0x0E,7:0x0E,0x0C:0xC3,0x0D:0xC4,0x0E:0xC5,0x0F:0xC6,0x17:0x11});
 st.r=r;st.a={0:[0xE7,0xE7,0xE7,0xE7,0xE7],1:[0xC2,0xC2,0xC2,0xC2,0xC2],0x10:[0xE7,0xE7,0xE7,0xE7,0xE7]};st.txf=[];st.rxf=[];st.ack={};st.mode='pd';st.tok=(st.tok||0)+1;st.ready=0;st.lpid=null;st.last=null}
const nrfAW=st=>[0,3,4,5][st.r[3]&3]||5,nrfRate=st=>st.r[6]&0x20?250e3:st.r[6]&0x08?2e6:1e6,nrfCrc=st=>(st.r[1]&0x3F)||(st.r[0]&8)?((st.r[0]&4)?2:1):0;
const nrfPwr=st=>[-18,-12,-6,0][(st.r[6]>>1)&3];
function nrfCfg(st){return{ch:st.r[5]&0x7F,rate:nrfRate(st),aw:nrfAW(st),crc:nrfCrc(st)}}
const nrfSameAir=(a,b)=>a.ch===b.ch&&a.rate===b.rate&&a.aw===b.aw&&a.crc===b.crc;
// the address of pipe n (bytes, least significant first, aw bytes)
function nrfPipeAddr(st,n){const aw=nrfAW(st);if(n<2)return st.a[n].slice(0,aw);return[st.r[0x0A+n]].concat(st.a[1].slice(1,aw))}
const nrfDpl=(st,n)=>!!(st.r[0x1D]&4)&&!!(st.r[0x1C]>>n&1);
function nrfIrq(p,st){drvDirty();g7kick(p,'IRQ',simNow())}
function nrfStatus(st){const r=st.r;r[7]=(r[7]&0x70)|((st.rxf.length?st.rxf[0].pipe:7)<<1)|(st.txf.length>=3?1:0);
 r[0x17]=(st.rxf.length?0:1)|(st.rxf.length>=3?2:0)|(st.txf.length?0:0x10)|(st.txf.length>=3?0x20:0)|(st.reuse?0x40:0);return r[7]}
const nrfRange=(p,st)=>{const pa=p.type==='nrf24pa',R=pa?{250e3:1100,1e6:800,2e6:500}:{250e3:100,1e6:60,2e6:40};return R[nrfRate(st)]*Math.pow(2,nrfPwr(st)/6)};
const nrfFar=p=>{const a=p.attrs||{};return{kind:a.peer||'remote',ch:+(a.fch??76),rate:+(a.frate||1e6),aw:5,crc:2,addr:[...(a.faddr||'1Node').padEnd(5,' ').slice(0,5)].map(c=>c.charCodeAt(0)),pl:a.fpl||'4',dist:+(a.fdist||20)}};
// a packet from p arrives at q (a module in the circuit): true if q takes it, and whether q acknowledges (and with what)
function nrfDeliver(q,qs,air,addr,data,dpl,noack,pid){if(qs.mode!=='rx'||!qs.listen||!nrfSameAir(nrfCfg(qs),air))return null;
 for(let n=0;n<6;n++){if(!(qs.r[2]>>n&1))continue;const a=nrfPipeAddr(qs,n);if(a.length!==addr.length||a.some((b,i)=>b!==addr[i]))continue;
  const want=nrfDpl(qs,n);if(want!==!!dpl)return null;if(!want&&qs.r[0x11+n]!==data.length)return null;   // a wrong length fails the CRC: dropped
  const aa=(qs.r[1]>>n&1)&&!noack;if(qs.rxf.length>=3)return{ack:false};   // RX FIFO full: lost, no ACK
  if(!(aa&&qs.lpid&&qs.lpid[n]===pid)){qs.rxf.push({pipe:n,data:data.slice()});qs.r[7]|=0x40;qs.last={dir:'in',t:simNow(),txt:nrfTxt(data)}}
  if(aa){(qs.lpid||(qs.lpid={}))[n]=pid}
  return{ack:aa,pay:aa&&qs.ack[n]?qs.ack[n].shift():null,pipe:n}}
 return null}
const nrfTxt=d=>d.map(b=>b>=32&&b<127?String.fromCharCode(b):'.').join('');
// start sending the packet at the head of the TX FIFO (CE high in TX mode)
function nrfTxStart(p,st){const tok=st.tok;if(st.mode!=='tx'||st.busy||!st.txf.length)return;if(st.r[7]&0x10)return;   // MAX_RT must be cleared first
 st.busy=true;st.tries=0;st.pid=((st.pid||0)+1)&3;nrfTxTry(p,st,tok)}
function nrfTxTry(p,st,tok){if(st.tok!==tok)return;const pk=st.txf[0],air=nrfCfg(st),addr=st.a[0x10].slice(0,air.aw),dpl=!!(st.r[0x1D]&4)&&!!(st.r[0x1C]&1);
 const bits=(1+air.aw+pk.data.length+air.crc)*8+9,tAir=bits/air.rate;st.air=true;rdraw();
 sAt(tAir*1e6,()=>{if(st.tok!==tok)return;st.air=false;st.last={dir:'out',t:simNow(),txt:nrfTxt(pk.data)};
  // who hears it: the other modules in the circuit, then the far node
  let got=null;for(const q of parts)if(q!==p&&I2CD[q.type]&&I2CD[q.type].nrf&&devPower(q).on){const r=nrfDeliver(q,devOf(q),air,addr,pk.data,dpl||pk.dpl,pk.noack,st.pid);if(r){nrfIrq(q,devOf(q));if(r.ack)got=r}}
  if(!got)got=nrfFarHear(p,st,air,addr,pk,dpl);
  const wantAck=!!(st.r[1]&1)&&!pk.noack;
  if(!wantAck){st.txf.shift();st.r[7]|=0x20;st.busy=false;nrfIrq(p,st);nrfNext(p,st);return}
  const p0=st.a[0].slice(0,air.aw),ackOk=got&&got.ack&&p0.every((b,i)=>b===addr[i]);
  if(ackOk){const ap=got.pay;sAt((NRF.turn+((1+air.aw+(ap?ap.length:0)+air.crc)*8+9)/air.rate)*1e6,()=>{if(st.tok!==tok)return;
    if(ap&&st.rxf.length<3){st.rxf.push({pipe:0,data:ap});st.r[7]|=0x40}st.txf.shift();st.r[7]|=0x20;st.r[8]=(st.r[8]&0xF0)|st.tries;st.busy=false;nrfIrq(p,st);nrfNext(p,st)});return}
  if(got&&got.ack&&!ackOk)mwarn(p,st,'p0','a receiver took the packet and sent its ACK to '+nrfHex(addr)+', but RX_ADDR_P0 is '+nrfHex(p0)+': set RX_ADDR_P0 to the TX_ADDR to receive the ACK (auto acknowledgement).');
  const arc=st.r[4]&15,ard=((st.r[4]>>4)+1)*250e-6;
  if(st.tries>=arc){st.r[7]|=0x10;st.r[8]=((Math.min(15,(st.r[8]>>4)+1))<<4)|st.tries;st.busy=false;nrfIrq(p,st);nrfNext(p,st);return}
  st.tries++;sAt((ard)*1e6,()=>nrfTxTry(p,st,tok))})}
function nrfNext(p,st){if(st.mode!=='tx')return;if(lvl(p.id+':CE')!==1){st.mode='sb';return}if(st.txf.length)sAt(NRF.settle*1e6,()=>nrfTxStart(p,st))}
const nrfHex=a=>a.slice().reverse().map(b=>b.toString(16).toUpperCase().padStart(2,'0')).join('');
// the far node: a remote control that sends 4 bytes every 100 ms, or a receiver that acknowledges what it gets, at its own settings
function nrfFarHear(p,st,air,addr,pk,dpl){const F=nrfFar(p);if(F.kind!=='receiver')return null;
 const inRange=F.dist<=nrfRange(p,st);if(!inRange)return null;if(air.ch!==F.ch||air.rate!==F.rate||air.aw!==F.aw||air.crc!==F.crc)return null;if(addr.some((b,i)=>b!==F.addr[i]))return null;
 const dyn=F.pl==='dynamic';if(dyn!==!!(dpl||pk.dpl))return null;if(!dyn&&+F.pl!==pk.data.length)return null;
 st.heard.push(nrfTxt(pk.data));if(st.heard.length>12)st.heard.shift();return{ack:!pk.noack,pay:null}}
function nrfRemote(p,st,tok){if(st.rtok!==tok||!M||!run)return;const F=nrfFar(p);
 if(F.kind==='remote'&&devPower(p).on){const a=p.attrs||{},d=[0x4A,(+(a.speed||0))&255,(+(a.turn||0))&255,a.horn==='on'?1:0];st.rseq=(st.rseq||0)+1;
  const n=F.pl==='dynamic'?4:+F.pl,data=d.concat(Array(Math.max(0,n-4)).fill(0)).slice(0,Math.max(1,n));
  if(F.dist<=nrfRange(p,st)){const r=nrfDeliver(p,st,{ch:F.ch,rate:F.rate,aw:F.aw,crc:F.crc},F.addr,data,F.pl==='dynamic',false,st.rseq&3);if(r){nrfIrq(p,st);st.rpd=F.dist<=nrfRange(p,st)/4}}}
 sAt(100e3,()=>nrfRemote(p,st,tok))}
function nrfCmdEnd(p,st){const c=st.cmd;if(c==null)return;const r=st.r,b=st.buf;
 if((c&0xE0)===0x20&&b.length){const a=c&31;if(a===0x0A||a===0x0B||a===0x10){const x=st.a[a===0x0A?0:a===0x0B?1:0x10];for(let i=0;i<b.length&&i<5;i++)x[i]=b[i]}
  else if(a===7){r[7]&=~(b[0]&0x70);nrfIrq(p,st)}
  else if(a===0){const was=r[0];r[0]=b[0]&0x7F;nrfMode(p,st,was)}
  else if(a<0x18||a===0x1C||a===0x1D){const mask={1:0x3F,2:0x3F,3:0x03,4:0xFF,5:0x7F,6:0xBE,0x11:0x3F,0x12:0x3F,0x13:0x3F,0x14:0x3F,0x15:0x3F,0x16:0x3F,0x1C:0x3F,0x1D:0x07}[a];if(mask!=null)r[a]=b[0]&mask;else if(a>=0x0C&&a<=0x0F)r[a]=b[0];nrfIrq(p,st)}}
 else if(c===0xA0||c===0xB0){if(!(r[0]&2))mwarn(p,st,'pdtx','a payload was written while PWR_UP is 0: it is kept, but nothing is sent until CONFIG.PWR_UP = 1.');
  if(st.txf.length>=3)mwarn(p,st,'txfull','a payload was written while the TX FIFO was full (3 payloads): it was lost. Wait for TX_DS or MAX_RT, or FLUSH_TX.');else if(b.length)st.txf.push({data:b.slice(0,32),noack:c===0xB0,dpl:false});nrfNext(p,st)}
 else if(c===0x61){if(st.rxf.length)st.rxf.shift()}
 else if((c&0xF8)===0xA8&&b.length)(st.ack[c&7]||(st.ack[c&7]=[])).push(b.slice(0,32));
 st.cmd=null;st.buf=[];nrfStatus(st)}
function nrfMode(p,st,was){const r=st.r,tok=st.tok;
 if(!(r[0]&2)){st.mode='pd';st.listen=false;st.busy=false;return}
 if(!(was&2)){st.mode='wake';const t=++st.wk;sAt(NRF.pu*1e6,()=>{if(st.wk!==t||!(r[0]&2))return;st.mode='sb';nrfCe(p,st)});return}
 if(st.mode!=='wake')nrfCe(p,st)}
// CE or PRIM_RX changed: standby, TX or RX
function nrfCe(p,st){const r=st.r;if(st.mode==='pd'||st.mode==='wake')return;const ce=lvl(p.id+':CE')===1;
 if(r[0]&1){st.busy=false;if(ce&&st.mode!=='rx'){st.mode='rx';st.listen=false;const t=++st.wk;sAt(NRF.settle*1e6,()=>{if(st.wk===t&&st.mode==='rx')st.listen=true})}else if(!ce){st.mode='sb';st.listen=false}}
 else{st.listen=false;if(ce&&st.mode!=='tx'){st.mode='tx';st.ceAt=simNow();const t=++st.wk;sAt(NRF.ce*1e6,()=>{if(st.wk!==t)return;if(lvl(p.id+':CE')!==1){mwarn(p,st,'ce','CE went low again within 10 us: the nRF24L01 needs CE high for at least 10 us to start sending.');st.mode='sb';return}
    st.go=true;sAt((NRF.settle-NRF.ce)*1e6,()=>{st.go=false;nrfTxStart(p,st);if(!st.busy&&lvl(p.id+':CE')!==1)st.mode='sb'})})}   // a pulse of 10 us or more sends one packet
  else if(!ce&&st.mode==='tx'&&!st.busy&&!st.go){st.mode='sb'}}}
const NRFSPEC={drives:1,nrf:1,name:'nRF24L01+ radio',vmin:1.9,vmax:3.6,vabs:3.6,group:'Communication',pos:[420,300],attrs:{peer:'remote',fch:'76',frate:'1000000',faddr:'1Node',fpl:'4',fdist:'20',speed:'0',turn:'0',horn:'off'},
 spi:{sck:'SCK',mosi:'MOSI',miso:'MISO',cs:'CSN',csActive:0,modes:[0],maxHz:()=>10e6},
 state:()=>{const st={heard:[],wk:0,cmd:null,buf:[],on:false,ce:0,rtok:0};nrfReset(st);return st},
 csOn:(p,st)=>{st.cmd=null;st.buf=[];st.rdi=0},
 csOff:(p,st)=>nrfCmdEnd(p,st),
 reply(p,st,o){if(o.bits!==8){mwarn(p,st,'bits','SPI frames of '+o.bits+' bits: the nRF24L01 takes 8-bit frames.');return null}if(st.cmd==null)return nrfStatus(st);
  const c=st.cmd,i=st.rdi;
  if((c&0xE0)===0){const a=c&31;if(a===0x0A||a===0x0B||a===0x10){const x=st.a[a===0x0A?0:a===0x0B?1:0x10];return x[i%5]}if(a===7)return nrfStatus(st);if(a===0x17){nrfStatus(st);return st.r[0x17]}if(a===9)return st.rpd?1:0;return st.r[a]}
  if(c===0x61){const f=st.rxf[0];return f?(f.data[i]??0):0}
  if(c===0x60)return st.rxf.length?st.rxf[0].data.length:0;
  return 0},
 recv(p,st,w,o){if(o.bits!==8)return;if(st.cmd==null){st.cmd=w;st.buf=[];st.rdi=0;
   if(w===0xE1){st.txf=[];st.busy=false}else if(w===0xE2)st.rxf=[];else if(w===0xE3){st.reuse=true}
   if((w&0xE0)===0x20&&(st.mode==='tx'||st.mode==='rx')&&(w&31)!==7)mwarn(p,st,'wreg','a register was written while the radio was sending or listening (CE high): the data sheet allows W_REGISTER only in power down or standby. Take CE low first.');
   nrfStatus(st);return}
  st.buf.push(w);st.rdi++},
 tick(p,st,t){const pw=devPower(p);if(!pw.on){if(st.on){st.on=false;nrfReset(st);drvDirty()}return}
  if(!st.on){st.on=true;nrfReset(st);st.rtok++;sAt(100e3,()=>nrfRemote(p,st,st.rtok))}
  const ce=lvl(p.id+':CE')===1?1:0;if(ce!==st.ce){st.ce=ce;nrfCe(p,st)}
  const k=JSON.stringify(nrfFar(p));if(k!==st.fk){st.fk=k;st.rtok++;sAt(100e3,()=>nrfRemote(p,st,st.rtok))}},
 drive:(p,st,pin)=>{if(pin!=='IRQ'||!devPower(p).on)return null;return(st.r[7]&0x70&~(st.r[0]&0x70))?0:1},
 moving:(p,st)=>!!st.air,
 ins:p=>{const st=devOf(p),c=nrfCfg(st),a=p.attrs||{},F=nrfFar(p);return `<span>the far node</span>${svSel(p,'peer',[['remote','a remote control (sends every 100 ms)'],['receiver','a receiver (acknowledges)'],['none','nobody']],'remote')}`
  +`<span>its channel</span>${svSel(p,'fch',[0,2,40,76,100,125].map(x=>[''+x,x+' ('+(2400+x)+' MHz)']),'76')}<span>its data rate</span>${svSel(p,'frate',[['250000','250 kbps'],['1000000','1 Mbps'],['2000000','2 Mbps']],'1000000')}`
  +`<span>its address</span><input type="text" data-sv="faddr" value="${(a.faddr||'1Node').replace(/"/g,'')}" maxlength="5" style="width:70px"><span>its payload</span>${svSel(p,'fpl',[...['1','4','8','16','32'].map(x=>[x,x+' bytes (static)']),['dynamic','dynamic length']],'4')}`
  +numIn(p,'fdist','distance',1,3000,1,20,'m')
  +(F.kind==='remote'?numIn(p,'speed','remote: speed',-100,100,1,0,'')+numIn(p,'turn','remote: turn',-100,100,1,0,'')+`<span>remote: horn</span>${svSel(p,'horn',['off','on'])}`:'')
  +`<span>VCC 3.3 V only (5 V destroys it) and GND; SCK, MOSI, MISO to the SPI pins, CSN and CE to GPIO pins, IRQ to an input (low = something happened). The remote sends 4 bytes: 'J' (4Ah), speed, turn (signed), horn, to its address with 2-byte CRC and auto-ACK; set the same channel, data rate, 5-byte address on a pipe and RX_PW = its payload. Now: channel ${c.ch}, ${c.rate>=1e6?c.rate/1e6+' Mbps':'250 kbps'}, ${nrfPwr(st)} dBm, range about ${Math.round(nrfRange(p,st))} m${st.heard.length?'; the far receiver got "'+st.heard[st.heard.length-1]+'"':''}.</span>`},
 svg:(p,pw)=>{const st=devOf(p),u=p.id,pa=p.type==='nrf24pa',on=!!(pw&&pw.on),tt=devNow();
  const W=mm6(pa?16:15),H=mm6(pa?41:29),x0=-(W-60)/2,y0=10-H+mm6(2.2);
  let s=a6defs(u)+a6board(u,x0,y0,W,H,'black',3);
  // the 2 x 4 header (top row VCC CSN MOSI IRQ, bottom row GND CE SCK MISO), the chip, the crystal, the antenna
  const T=['VCC','CSN','MOSI','IRQ'],B=['GND','CE','SCK','MISO'];
  for(let i=0;i<4;i++){s+=a6hdr(u,i*20,0)+a6hdr(u,i*20,20)}
  if(!pa){s+=a6qfn(u,6,y0+mm6(13),mm6(4),5,'')+`<rect x="34" y="${y0+mm6(11)}" width="${mm6(3.2)}" height="${mm6(8)}" rx="10" fill="url(#a7metal${u})" stroke="#777"/>`+a7silk(46,y0+mm6(15.5),'16.000',5,'middle','#333',90)
    +[0,1,2,3,4].map(i=>a6cap(u,-4+i*14,y0+mm6(20),8,5)).join('')+a6res(u,40,y0+mm6(21.5),10,5)
    +`<path d="M${x0+10} ${y0+mm6(9)}v${-mm6(6)}h10v${mm6(5)}h10v${-mm6(5)}h10v${mm6(5)}h10v${-mm6(5)}h10v${mm6(5)}h10v${-mm6(5)}h10v${mm6(6)}" fill="none" stroke="#d4af37" stroke-width="3.2"/>`
    +`<path d="M${x0+10} ${y0+mm6(9)}h${W-20}" stroke="#d4af37" stroke-width="2"/>`}
  else{s+=a6qfn(u,4,y0+mm6(25),mm6(4),5,'')+a6qfn(u,40,y0+mm6(14),mm6(3),4,'')+`<rect x="30" y="${y0+mm6(27)}" width="${mm6(3.2)}" height="${mm6(7)}" rx="8" fill="url(#a7metal${u})" stroke="#777"/>`
    +[0,1,2,3,4,5].map(i=>a6cap(u,-4+(i%3)*24,y0+mm6(19)+(i>2?12:0),8,5)).join('')+[0,1,2].map(i=>a6res(u,8+i*18,y0+mm6(9),10,5)).join('')
    +`<rect x="${x0+mm6(4)}" y="${y0-mm6(2)}" width="${mm6(8)}" height="${mm6(8)}" rx="2" fill="url(#a6au${u})" stroke="#7a5a18"/><rect x="${x0+mm6(5.5)}" y="${y0-mm6(8)}" width="${mm6(5)}" height="${mm6(7)}" fill="url(#a7auh${u})"/>`
    +a7ant(u,x0+mm6(8),y0-mm6(8),20,mm6(96),mm6(10))}
  s+='<!--~-->';
  if(M&&run&&on){if(st.air){const k=(tt*4)%1,cx=pa?x0+mm6(8)+mm6(60)*Math.sin(Math.PI/9):30,cy=pa?y0-mm6(68):y0+mm6(4);for(let i=0;i<3;i++){const a=(k+i/3)%1;s+=`<circle cx="${cx}" cy="${cy}" r="${(10+40*a).toFixed(1)}" fill="none" stroke="#5ec8ff" stroke-width="2" opacity="${(1-a).toFixed(2)}"/>`}}
   if(st.last&&tt-st.last.t<1.2)s+=`<g><rect x="-60" y="${y0-34}" width="180" height="18" rx="7" fill="${st.last.dir=='out'?'#fff4e0':'#e6f6ff'}" stroke="${st.last.dir=='out'?'#d08a1a':'#2a8ad0'}"/><text x="-52" y="${y0-22}" fill="#222" font-size="7.5" font-family="Arial, sans-serif">${st.last.dir=='out'?'sent':'got'}: ${st.last.txt.slice(0,28).replace(/[<&]/g,'')}</text></g>`;
   s+=svState(p,30,48,({pd:'power down',wake:'waking up',sb:'standby',tx:st.busy?'sending':'TX standby',rx:st.listen?'listening':'RX settling'})[st.mode]+' · ch '+(st.r[5]&0x7F))}
  if(st.burnt)s+=dmgTag(30,y0+H/2,st.why);
  return s},
 pdir:n=>['VCC','CSN','MOSI','IRQ'].includes(n)?[0,-1]:[0,1],
 box:[-30,-210,130,256],pins:{VCC:[0,0],CSN:[20,0],MOSI:[40,0],IRQ:[60,0],GND:[0,20],CE:[20,20],SCK:[40,20],MISO:[60,20]},
 cat:'nRF24L01+ 2.4 GHz radio (SPI)',wk:'board-nrf24l01'};
regSpi('nrf24',NRFSPEC);D.nrf24.pdir=NRFSPEC.pdir;
// the PA + LNA board (RFX2401C amplifier, SMA socket, 3 dBi rubber antenna about 96 mm long): the same chip and commands, more range
regSpi('nrf24pa',Object.assign({},NRFSPEC,{name:'nRF24L01+ PA + LNA radio',box:[-40,-1150,420,1200],cat:'nRF24L01+ PA + LNA radio (SMA antenna)',wk:'board-nrf24l01-pa'}));D.nrf24pa.pdir=NRFSPEC.pdir;
