// ===== Parts group 9 (1 Jan 2027), second file: the I2C and SPI parts: SHT31, PCF8574, SH1106 OLED 1.3", MPR121, QMC5883L, ST7789 1.54" IPS.
// Drawn at real size (1 mm = 7.874 px: mm6), one scale for width and height. Each part says what was checked against which document and what is
// assumed. The I2C parts register like the MCP23017 (regSensor, then D[type].i2c = 1).
const regI2c9=(ty,sp)=>{regSensor(ty,sp);D[ty].i2c=1;sp.nobus=0};
const crc31=bytes=>{let c=0xFF;for(const x of bytes){c^=x;for(let i=0;i<8;i++)c=c&0x80?((c<<1)^0x31)&255:(c<<1)&255}return c};   // Sensirion CRC-8: x^8+x^5+x^4+1, init FFh

// ================= SHT31 =================
// ---------- Sensirion SHT31 temperature and humidity sensor on a small black breakout: VIN GND SCL SDA ADR ALR.
// CHECKED 1 Jan 2027 against Sensirion's SHT3x-DIS data sheet: VDD 2.15-5.5 V (absolute maximum 6 V); I2C up to 1 MHz, address 44h (ADDR low) or 45h
//   (ADDR high); 16-bit commands, most significant byte first; single shot with clock stretching 2C06h / 2C0Dh / 2C10h (high / medium / low
//   repeatability) and without 2400h / 240Bh / 2416h; periodic 0.5 / 1 / 2 / 4 / 10 measurements a second (2032h ... 272Ah), ART 2B32h, Fetch Data
//   E000h, Break 3093h; soft reset 30A2h; heater 306Dh / 3066h; status F32Dh (alert pending, heater, RH / T alert, reset detected, last command
//   status, checksum status; 8010h after a reset), clear status 3041h; data: T MSB, T LSB, CRC, RH MSB, RH LSB, CRC, CRC-8 polynomial 31h with
//   init FFh; T = -45 + 175 x ST / 65535 C, RH = 100 x SRH / 65535 %; measurement time at most 15 / 6 / 4 ms (high / medium / low; typ. 12.5 / 4.5 /
//   2.5); power-up 1 ms, soft reset 1.5 ms; without clock stretching a read header during a measurement or with no data is not acknowledged; with
//   clock stretching the sensor holds SCL until the data is ready; in periodic mode only Fetch Data, Break, Soft Reset and the status / heater
//   commands are taken; the ALERT pin goes high when a value is outside the alert limits (defaults: 60 C / 80 %RH high, -10 C / 20 %RH low, cleared
//   at 58 C / 79 %RH and -9 C / 22 %RH).
//   Assumed: the breakout has 10 k pull-ups on SDA / SCL and 10 k pull-down on ADR (as the common boards), no regulator; the data is ready after the
//   data sheet's maximum time (so a program must wait that long); the heater's warming and the alert-limit write commands are not modelled.
//   Drawn 1:1 (a 16 x 14 mm board, the common size of these breakouts).
const SHT_SS={0x2C06:['h',1],0x2C0D:['m',1],0x2C10:['l',1],0x2400:['h',0],0x240B:['m',0],0x2416:['l',0]},SHT_TM={h:0.015,m:0.006,l:0.004};
const SHT_PER={0x2032:[.5,'h'],0x2024:[.5,'m'],0x202F:[.5,'l'],0x2130:[1,'h'],0x2126:[1,'m'],0x212D:[1,'l'],0x2236:[2,'h'],0x2220:[2,'m'],0x222B:[2,'l'],0x2334:[4,'h'],0x2322:[4,'m'],0x2329:[4,'l'],0x2737:[10,'h'],0x2721:[10,'m'],0x272A:[10,'l'],0x2B32:[4,'h']};
function shtData(p){const T=clamp(sv(p,'temperature',25),-45,130),H=clamp(sv(p,'humidity',50),0,100),t=Math.round((T+45)/175*65535),h=Math.round(H/100*65535),a=[t>>8,t&255],b=[h>>8,h&255];return [...a,crc31(a),...b,crc31(b)]}
// periodic mode: index of the newest finished measurement (-1: none yet)
const shtPerN=(st,t)=>{const P=st.per;return P?Math.floor((t-P.t0-SHT_TM[P.rep])*P.rate+1e-9):-1};
regI2c9('sht31',{name:'SHT31 temperature + humidity',vmin:2.15,vmax:5.5,vabs:6,pull:10000,maxHz:1e6,group:'Sensors',pos:[360,220],evt:1,vccPin:'VIN',
 attrs:{temperature:'25',humidity:'50'},
 weak:()=>[['ADR',10000,0]],
 state:()=>({on0:null,ready:0,cmd:[],meas:null,out:null,rd:0,per:null,fetched:-1,fetch:0,status:0x8010,heat:0,alert:0,sel:0,last:0}),
 match:(p,a)=>a===(lvl(p.id+':ADR')===1?0x45:0x44)?'x':null,
 start(p,st,rw,t){if(st.on0==null)st.on0=t;if(t<st.ready)return false;
  if(!rw){if(st.meas&&t<st.meas.end){mwarn(p,st,'busyw','a command came '+((t-st.meas.t0)*1000).toFixed(1)+' ms into a measurement: the SHT31 does not answer until it is done ('+SHT_TM[st.meas.rep]*1000+' ms at most), so the address is not acknowledged.');return false}st.cmd=[];return true}
  st.rd=0;st.sel=0;
  if(st.meas){if(t<st.meas.end){if(st.meas.str){st.sel=1;st.out=null;return true}mwarn(p,st,'early','read '+((t-st.meas.t0)*1000).toFixed(1)+' ms after the measure command: the measurement takes up to '+SHT_TM[st.meas.rep]*1000+' ms, so the sensor does not acknowledge yet (no clock stretching with this command). Wait longer, or use the clock-stretching command 2C06h.');return false}
   st.out=shtData(p);st.meas=null;return true}
  if(st.fetch&&st.per){st.fetch=0;const n=shtPerN(st,t);if(n<0||n<=st.fetched)return false;st.fetched=n;st.out=shtData(p);return true}
  if(st.out)return true;
  return false},
 held:(p,st,t)=>!!(st.sel&&st.meas&&t<st.meas.end),
 write(p,st,b,t){st.cmd.push(b);if(st.cmd.length!==2)return true;const c=(st.cmd[0]<<8)|st.cmd[1],per=!!st.per,ok=()=>{st.status&=~2};
  if(per&&![0xE000,0x3093,0x30A2,0xF32D,0x3041,0x306D,0x3066].includes(c)){st.status|=2;mwarn(p,st,'perc','command '+c.toString(16).toUpperCase()+'h while the SHT31 measures periodically: only Fetch Data (E000h), Break (3093h), Soft reset (30A2h), the status and heater commands are taken. Send Break first.');return true}
  st.fetch=0;
  if(SHT_SS[c]){const [rep,str]=SHT_SS[c];st.meas={t0:t,end:t+SHT_TM[rep],rep,str};st.out=null;ok();return true}
  if(SHT_PER[c]){const [rate,rep]=SHT_PER[c];st.per={rate,rep,t0:t};st.fetched=-1;st.meas=null;st.out=null;ok();return true}
  switch(c){
   case 0xE000:if(!per){st.status|=2;mwarn(p,st,'fetch','Fetch Data (E000h) only works in periodic mode (2032h ... 2737h); ignored.');return true}st.fetch=1;ok();return true;
   case 0x3093:st.per=null;ok();return true;
   case 0x30A2:st.per=null;st.meas=null;st.out=null;st.heat=0;st.status=0x8010;st.ready=t+0.0015;return true;
   case 0x306D:st.heat=1;st.status|=0x2000;ok();return true;case 0x3066:st.heat=0;st.status&=~0x2000;ok();return true;
   case 0xF32D:{const s=[st.status>>8,st.status&255];st.out=[...s,crc31(s)];ok();return true}
   case 0x3041:st.status&=~(0x8000|0x0800|0x0400|0x0010);ok();return true}
  st.status|=2;mwarn(p,st,'cmd','command '+c.toString(16).toUpperCase().padStart(4,'0')+'h is not an SHT31 command (or not modelled): the sensor ignores it and sets bit 1 of its status.');return true},
 read(p,st,ack,t){if(!st.out&&st.meas&&t>=st.meas.end){st.out=shtData(p);st.meas=null}const v=st.out&&st.rd<st.out.length?st.out[st.rd]:0xFF;st.rd++;return v},
 stop(p,st){if(st.out&&st.rd>0){st.out=null;st.rd=0}st.sel=0},
 tick(p,st,t){const pw=devPower(p);if(!pw.on){if(st.on0!=null)Object.assign(st,I2CD.sht31.state());return}if(st.on0==null){st.on0=t;st.ready=t+0.001}
  let a=st.alert;if(st.per&&shtPerN(st,t)>=0){const T=sv(p,'temperature',25),H=sv(p,'humidity',50);
   if(!a&&(T>60||H>80||T<-10||H<20))a=1;else if(a&&T<=58&&H<=79&&T>=-9&&H>=22)a=0}else a=0;
  if(a!==st.alert){if(a)st.status|=0x8000|(sv(p,'temperature',25)>60||sv(p,'temperature',25)<-10?0x0400:0)|(sv(p,'humidity',50)>80||sv(p,'humidity',50)<20?0x0800:0);g6set(st,'alert',a)}},
 drive:(p,st,pin)=>pin=='ALR'&&devPower(p).on?(st.alert?1:0):null,
 ins:p=>numIn(p,'temperature','temperature',-40,125,0.1,25,'°C')+numIn(p,'humidity','humidity',0,100,0.1,50,'%RH')+`<span>I²C address 0x44 (ADR open or low; 0x45 with ADR high), up to 1 MHz, 10 k pull-ups on the board. Write a 2-byte command, e.g. 0x24 0x00 (single shot, high repeatability), wait 15 ms, then read 6 bytes: T (2) + CRC, RH (2) + CRC. T = -45 + 175 x raw / 65535, RH = 100 x raw / 65535. With 0x2C 0x06 the sensor holds the clock until the data is ready. Periodic mode: e.g. 0x21 0x30 (1 a second), then 0xE0 0x00 and read; 0x30 0x93 stops it. VIN 2.15-5.5 V.</span>`,
 svg:(p,pw)=>{const st=devOf(p),u=p.id,W=mm6(16),H=mm6(14),x0=50-W/2,y0=-H+mm6(2.6);
  let s=a6defs(u)+a6board(u,x0,y0,W,H,'black',mm6(1))+a6hole(u,x0+mm6(2.4),y0+mm6(2.4),mm6(1.5),false,1.4)+a6hole(u,x0+W-mm6(2.4),y0+mm6(2.4),mm6(1.5),false,1.4)
   +a6trace(`M40 -10V${y0+mm6(6)}H${50-10}M60 -10V${y0+mm6(6)}H${50+10}`,'#fff')
   // the SHT31 in its 2.5 x 2.5 mm DFN package with the sensing opening, two pull-ups and a capacitor
   +`<rect x="${50-mm6(1.25)}" y="${y0+mm6(4.2)}" width="${mm6(2.5)}" height="${mm6(2.5)}" rx="1.5" fill="url(#a6ic${u})"/><rect x="${50-mm6(.6)}" y="${y0+mm6(4.85)}" width="${mm6(1.2)}" height="${mm6(1.2)}" rx="1" fill="#7a6a55"/>`
   +a6res(u,x0+mm6(10.4),y0+mm6(4.4),mm6(1.6),mm6(.8),'103',true)+a6res(u,x0+mm6(11.8),y0+mm6(4.4),mm6(1.6),mm6(.8),'103',true)+a6cap(u,x0+mm6(4.2),y0+mm6(4.8),mm6(1.6),mm6(.8))
   +['VIN','GND','SCL','SDA','ADR','ALR'].map((n,i)=>a6hdr(u,i*20,0)+a6silk(i*20,-13,n,5,'middle','#e9edf2')).join('')
   +a6silk(50,y0+mm6(2.4)+2,'SHT31',5.4,'middle','#e9edf2');
  return s+(run&&M&&pw&&pw.on?svState(p,50,y0-10,sv(p,'temperature',25).toFixed(1)+' °C · '+sv(p,'humidity',50).toFixed(1)+' %RH'+(st.per?' · periodic':'')):'')},
 box:[50-mm6(16)/2-2,-mm6(14)+mm6(2.6)-22,mm6(16)+6,mm6(14)+24],pins:{VIN:[0,0],GND:[20,0],SCL:[40,0],SDA:[60,0],ADR:[80,0],ALR:[100,0]},cat:'SHT31 temperature + humidity (I²C)',wk:'board-sht31'});

// ================= PCF8574 =================
// ---------- PCF8574 8-bit I/O expander on the common blue board: VCC GND SDA SCL in on the left, the same out on the right (to chain boards),
// P0-P7 and INT along the bottom, address jumpers A0-A2.
// CHECKED 1 Jan 2027 against TI's PCF8574 / PCF8574A data sheets (SCPS068 / SCPS069): VCC 2.5-6 V (absolute maximum 7 V); I2C 100 kHz; address
//   0100 A2 A1 A0 (PCF8574A: 0111 A2 A1 A0); quasi-bidirectional pins: no direction register, a 1 makes the pin a weak high (a current source of
//   about 100 uA, so an input can be pulled low by a button), a 0 pulls it low hard (25 mA); at power-on all pins are high; writing a byte sets all
//   eight, reading gives the levels on the pins; INT (open-drain, active low) goes low when an input changes, and goes back high when the port is
//   read or written or the input returns to the state of the last read.
//   And ProtoSupplies' page for the board: 48 x 17 mm, 1x4 VCC GND SDA SCL, 1x9 P0-P7 INT, jumpers A0-A2 on the "-" side = 20h.
//   Assumed: 10 k pull-ups on SDA, SCL and INT on the board; the weak high as 100 uA from VCC (a 33 k / 50 k pull-up at 3.3 / 5 V here); the strong
//   pull-up pulse at a low-to-high write is not modelled. Drawn 1:1.
const pcfAddr=p=>((p.attrs||{}).chip=='PCF8574A'?0x38:0x20)|(+((p.attrs||{}).addr||'0x20')&7);
function pcfPins(p,st){let v=0;for(let b=0;b<8;b++){if(!((st.latch>>b)&1))continue;const l=g6in(p.id+':P'+b);if(l!==0)v|=1<<b}return v}
regI2c9('pcf8574',{name:'PCF8574 I/O expander',vmin:2.5,vmax:6,vabs:7,pull:10000,maxHz:100e3,group:'Chips and converters',pos:[360,240],evt:1,
 attrs:{addr:'0x20',chip:'PCF8574'},
 weak:(t,railOf)=>{const st=devOf(t),vcc=railOf('VCC')||0,L=[['INT',10000,'vcc']];if(vcc>0)for(let b=0;b<8;b++)if((st.latch>>b)&1)L.push(['P'+b,vcc/100e-6,'vcc']);return L},
 weakKey:t=>devOf(t).latch,
 state:()=>({latch:0xFF,snap:null,int:0,on:false,n:0}),
 match:(p,a)=>a===pcfAddr(p)?'x':null,
 start(p,st,rw,t){if(rw){st.snap=pcfPins(p,st);g6set(st,'int',0)}return true},
 write(p,st,b,t){st.latch=b;st.n++;drvDirty();ver++;st.snap=pcfPins(p,st);g6set(st,'int',0);if(M&&M.setPin)M.setPin();return true},
 read(p,st,ack,t){const v=pcfPins(p,st);st.snap=v;g6set(st,'int',0);return v},
 stop(){},
 tick(p,st,t){const pw=devPower(p);if(!pw.on){if(st.on){st.latch=0xFF;st.snap=null;st.int=0;st.on=false;drvDirty()}return}st.on=true;
  const v=pcfPins(p,st);if(st.snap==null)st.snap=v;g6set(st,'int',((v^st.snap)&st.latch)?1:0)},
 drive:(p,st,pin)=>{if(!st.on||!devPower(p).on)return null;if(pin=='INT')return st.int?0:null;const m=/^P(\d)$/.exec(pin);if(!m)return null;return (st.latch>>+m[1])&1?null:0},
 links:()=>[['VCC','VCC.2'],['GND','GND.2'],['SDA','SDA.2'],['SCL','SCL.2']],
 ins:p=>{const st=devOf(p);return `<span>chip</span>${svSel(p,'chip',[['PCF8574','PCF8574 (20h-27h)'],['PCF8574A','PCF8574A (38h-3Fh)']],'PCF8574')}<span>address (A2-A0 jumpers)</span>${svSel(p,'addr',Array.from({length:8},(_,i)=>['0x2'+i,'A2 A1 A0 = '+i.toString(2).padStart(3,'0')]),'0x20')}`
  +`<span>I²C at 100 kHz at most. No direction register: write one byte to set the eight pins (0 = pulled low hard, up to 25 mA; 1 = a weak 100 µA high that a button to GND can pull low, so set a pin to 1 to use it as an input); read one byte to get the levels. Light LEDs from VCC through a resistor to the pin (on when the bit is 0): a 1 is too weak to light one. INT goes low when an input changes (until the next read). Now: written ${hex2(st.latch)}h, pins ${hex2(pcfPins(p,st))}h.</span>`},
 svg:(p,pw)=>{const st=devOf(p),u=p.id,W=mm6(48),H=mm6(17),x0=-mm6(2.5),y0=-mm6(3),on=pw&&pw.on;
  let s=a6defs(u)+a6board(u,x0,y0,W,H,'blue',mm6(1))
   +a6trace(`M0 0H40M0 20H60M0 40H80M0 60H100M340 0H320M340 20H300M340 40H280M340 60H260M80 110V70M100 110V70M120 110V70M140 110V70M160 110V70M180 110V70M200 110V70M220 110V70`,'#fff')
   +['VCC','GND','SDA','SCL'].map((n,i)=>a6hdr(u,0,i*20)+a6silk(12,i*20+2.2,n,5,'start','#eaf2ff')).join('')
   +['VCC.2','GND.2','SDA.2','SCL.2'].map((n,i)=>a6hdr(u,340,i*20)+a6silk(328,i*20+2.2,n.replace('.2',''),5,'end','#eaf2ff')).join('')
   +['P0','P1','P2','P3','P4','P5','P6','P7','INT'].map((n,i)=>{const x=80+i*20,lo=on&&n!='INT'&&!((st.latch>>i)&1);return a6hdr(u,x,100)+(lo?`<circle cx="${x}" cy="100" r="8" fill="#5ab0ff" opacity=".45"/>`:'')+a6silk(x,88,n,5,'middle','#eaf2ff')}).join('')
   +a6ic(u,150,14,mm6(10.3),mm6(7.5)*.75,8,'PCF8574','',2.4)
   +[['A0',0],['A1',1],['A2',2]].map(([n,k])=>{const x=250+k*20,hi=(pcfAddr(p)>>k)&1;return `<rect x="${x-6}" y="2" width="12" height="44" rx="1.5" fill="#15161a"/>`+[10,24,38].map(y=>`<rect x="${x-2}" y="${y-2}" width="4" height="4" fill="url(#a6au${u})"/>`).join('')
    +`<rect x="${x-7}" y="${hi?3:17}" width="14" height="20" rx="2" fill="#2d2f34" stroke="#0b0c0e"/>`+a6silk(x,54,n,5,'middle','#eaf2ff')}).join('')+a6silk(234,12,'+',6,'end','#eaf2ff')+a6silk(234,42,'-',6,'end','#eaf2ff')
   +a6res(u,40,96,16,8,'103')+a6res(u,40,84,16,8,'103')+a6res(u,40,72,16,8,'103')+a6cap(u,112,22,16,8);
  return s+(run&&M&&on?svState(p,180,y0-10,'written '+hex2(st.latch)+'h · pins '+hex2(pcfPins(p,st))+'h'+(st.int?' · INT low':'')):'')},
 box:[-mm6(2.5)-2,-mm6(3)-22,mm6(48)+6,mm6(17)+26],pins:{VCC:[0,0],GND:[0,20],SDA:[0,40],SCL:[0,60],'VCC.2':[340,0],'GND.2':[340,20],'SDA.2':[340,40],'SCL.2':[340,60],
  P0:[80,100],P1:[100,100],P2:[120,100],P3:[140,100],P4:[160,100],P5:[180,100],P6:[200,100],P7:[220,100],INT:[240,100]},cat:'PCF8574 8-bit I/O expander (I²C)',wk:'board-pcf8574'});

// ================= SH1106 =================
// ---------- SH1106 1.3" OLED 128 x 64 (I2C): VDD GND SCK SDA (SCK is the I2C clock: the pin is SCL in the simulator). The controller has 132 x 64 dots of memory; the 1.3" glass shows 128 columns of it.
// CHECKED 1 Jan 2027 against Sino Wealth's SH1106 data sheet V0.1: I2C address 0111100 / 0111101 (3Ch / 3Dh), 400 kHz; a control byte (Co, D/C) then
//   commands or data, as on the SSD1306; commands 00-0F / 10-1F lower / higher column address, 30-33 pump voltage, 40-7F display start line, 81 +
//   contrast, A0 / A1 segment remap, A4 / A5 entire display on, A6 / A7 normal / reverse, A8 + multiplex ratio, AD + 8A / 8B DC-DC off / on (on after
//   reset), AE / AF display off / on, B0-B7 page, C0 / C8 COM scan direction, D3 + display offset, D5 + clock, D9 + pre-charge, DA + COM pads, DB +
//   VCOM, E0 read-modify-write, EE end, E3 NOP; page addressing only (the column counts up within the page, the page does not change by itself;
//   there are no SSD1306 horizontal / vertical addressing, scrolling or charge-pump commands); after reset: display off, start line 0, column 0,
//   page 0, contrast 80h, multiplex 64, offset 0, DC-DC on.
//   Assumed: the 1.3" glass shows segments 2-129, so with A1 (remap) memory columns 2-129 are the picture (the usual 2-column offset); unknown
//   bytes in command mode (SSD1306-only commands such as 20h, 21h, 8Dh) are single-byte commands that do nothing, so their parameters are taken
//   as commands (as the chip does: an SSD1306 driver garbles the picture); writes past column 131 are ignored; the board's 4.7 k pull-ups and
//   662K regulator (3.3-5 V). Drawn 1:1 (a 35.4 x 33.5 mm board, 29.4 x 14.7 mm active area).
const SH6_ARGS={0x81:1,0xA8:1,0xAD:1,0xD3:1,0xD5:1,0xD9:1,0xDA:1,0xDB:1};
const sh6Addr=p=>(parseInt((p.attrs||{})['i2c-address']||'0x3C')||0x3C)&0x7F;
const sh6New=()=>({ram:new Uint8Array(132*8),col:0,page:0,on:0,all:0,inv:0,con:0x80,remap:0,rev:0,sl:0,off:0,mux:63,dcdc:1,exp:'ctl',co:0,dc:0,need:0,cmd:0,rmw:null,wr:0,cmds:0,seen:0,dw:-1,pk:''});
function sh6Cmd(p,L,b){L.cmds++;
 if(L.need){L.need=0;switch(L.cmd){case 0x81:L.con=b;break;case 0xA8:L.mux=Math.max(15,b&63);break;case 0xD3:L.off=b&63;break;
   case 0xAD:if((b&0xFE)!==0x8A)mwarn(p,L,'dcdc','AD (DC-DC) takes 8Ah (off) or 8Bh (on), not '+hex2(b)+'h.');L.dcdc=b&1;break}L.wr++;return}
 if(b<0x10){L.col=(L.col&0xF0)|b;return}if(b<0x20){L.col=(L.col&0x0F)|((b&15)<<4);return}
 if(b>=0x30&&b<=0x33)return;if(b>=0x40&&b<0x80){L.sl=b&63;L.wr++;return}if(b>=0xB0&&b<=0xB7){L.page=b&7;return}
 if(b>=0xC0&&b<=0xCF){L.rev=(b>>3)&1;L.wr++;return}
 if(SH6_ARGS[b]){L.cmd=b;L.need=1;return}
 switch(b){case 0xA0:L.remap=0;break;case 0xA1:L.remap=1;break;case 0xA4:L.all=0;break;case 0xA5:L.all=1;break;case 0xA6:L.inv=0;break;case 0xA7:L.inv=1;break;
  case 0xAE:L.on=0;break;case 0xAF:L.on=1;break;case 0xE0:L.rmw=L.col;return;case 0xEE:if(L.rmw!=null)L.col=L.rmw;L.rmw=null;return;case 0xE3:return;
  default:mwarn(p,L,'cmd'+b,'byte '+hex2(b)+'h in command mode is not an SH1106 command'+([0x20,0x21,0x22,0x8D,0x26,0x27,0x29,0x2A,0x2E,0x2F,0xA3].includes(b)?' (it is an SSD1306 command: the SH1106 has no horizontal addressing, charge pump or scrolling commands, and takes the bytes after it as commands)':'')+'; it does nothing.');return}
 L.wr++}
function sh6Write(p,L,b){L.seen++;if(L.exp=='ctl'){L.co=(b>>7)&1;L.dc=(b>>6)&1;L.exp='data';return true}
 if(L.dc){if(L.col<132){L.ram[L.page*132+L.col]=b;L.wr++}if(L.col<132)L.col++}else sh6Cmd(p,L,b);
 if(L.co)L.exp='ctl';return true}
// the picture on the glass: 128 x 64 dots of 0 / 1
function sh6Frame(L){const out=new Uint8Array(128*64);if(!L.on||!L.dcdc)return out;const N=L.mux+1;
 for(let y=0;y<Math.min(64,N);y++){const com=L.rev?y:N-1-y,r=(com+L.sl+L.off)&63,pg=r>>3,bit=r&7;
  for(let x=0;x<128;x++){const sg=129-x,c=L.remap?131-sg:sg;let v=(L.ram[pg*132+c]>>bit)&1;if(L.all)v=1;if(L.inv)v^=1;out[y*128+x]=v}}
 return out}
regI2c9('sh1106',{name:'SH1106 OLED 1.3"',vmin:3.0,vmax:5.5,vabs:6.5,pull:4700,maxHz:400e3,group:'Display',pos:[360,220],evt:1,vccPin:'VDD',
 attrs:{color:'white','i2c-address':'0x3C'},
 state:sh6New,
 match:(p,a)=>a===sh6Addr(p)?'x':null,
 start(p,L,rw){L.exp='ctl';L.need=0;if(rw){mwarn(p,L,'rd','a read from the SH1106 over I2C: only the status byte can be read this way; this model returns FFh.');}return true},
 write:(p,L,b)=>sh6Write(p,L,b),read:()=>0xFF,stop(){},
 tick(p,L){const pw=devPower(p);if(!pw.on&&L.seen){Object.assign(L,sh6New())}},
 ins:(p,a,dis,sel)=>{const L=devOf(p);return `<span>colour</span>${sel('color',['white','blue'])}<span>I²C address</span>${sel('i2c-address',['0x3C','0x3D'])}<span>Like the SSD1306 (control byte 0x00 for commands, 0x40 for data) but page addressing only: for each page send B0+page, the column 02h + 10h (the glass starts at column 2), then 128 bytes. No 0x20 / 0x21 / 0x22 / 0x8D commands (an SSD1306 library garbles the picture). Init: AE, A1, C8, A8 3F, D3 00, 40, 81 80, AD 8B, then AF. VDD 3.3-5 V. Now: ${L.on?'on':'off'}, page ${L.page}, column ${L.col}.</span>`},
 svg:(p,pw)=>{const L=devOf(p),u=p.id,W=mm6(35.4),H=mm6(33.5),x0=30-W/2,y0=-mm6(2.8),on=pw&&pw.on,vis=on&&L.on&&L.dcdc,AW=mm6(29.42),AH=mm6(14.7),ax=30-AW/2,ay=y0+mm6(10),col=(p.attrs||{}).color=='blue'?'#52acff':'#dcebff';
  let s=a6defs(u)+a6board(u,x0,y0,W,H,'wblue',mm6(1.2))+[[x0+mm6(2),y0+mm6(2)],[x0+W-mm6(2),y0+mm6(2)],[x0+mm6(2),y0+H-mm6(2)],[x0+W-mm6(2),y0+H-mm6(2)]].map(([x,y])=>a6hole(u,x,y,mm6(1),true,1.6)).join('')
   +['VDD','GND','SCK','SDA'].map((n,i)=>a6hdr(u,i*20,0)+a6silk(i*20,15,n,5.4,'middle','#eaf2ff')).join('')
   +`<rect x="${30-mm6(17.25)}" y="${y0+mm6(6)}" width="${mm6(34.5)}" height="${mm6(23)}" rx="2" fill="url(#a6glass${u})" stroke="#2a2f38"/>`
   +`<rect x="${30-mm6(6)}" y="${y0+mm6(29)}" width="${mm6(12)}" height="${mm6(3.2)}" fill="#c58a2c" opacity=".9"/>`
   +`<rect x="${ax}" y="${ay}" width="${AW}" height="${AH}" fill="#000"/>`;
  if(vis){const k=L.wr+'|'+L.cmds+'|'+col;if(L.pk!==k){L.pk=k;L.path=oledRuns(sh6Frame(L),0,64)}s+=`<g transform="translate(${ax} ${ay}) scale(${(AW/128).toFixed(4)})" opacity="${(.55+.45*L.con/255).toFixed(2)}" shape-rendering="crispEdges"><path d="${L.path}" fill="${col}"/></g>`}
  else s+=`<text x="30" y="${ay+AH/2+2}" fill="#3d5a78" font-size="7" text-anchor="middle" font-family="monospace">${!on?'no power':!L.seen?'waiting for I2C data':!L.dcdc?'DC-DC off (send AD 8B)':'display off (send AF)'}</text>`;
  return s+`<path d="M${30-mm6(17.25)} ${y0+mm6(29)}h${mm6(34.5)}l${-mm6(14)} ${-mm6(23)}h${-mm6(20.5)}z" fill="#fff" opacity=".025"/>`},
 box:[30-mm6(35.4)/2-2,-mm6(2.8)-14,mm6(35.4)+6,mm6(33.5)+18],pins:{VDD:[0,0],GND:[20,0],SCL:[40,0],SDA:[60,0]},cat:'SH1106 OLED 1.3" 128x64 (I²C)',wk:'board-sh1106'});

// ================= MPR121 =================
// ---------- NXP MPR121 12-electrode capacitive touch controller on a small blue breakout: IRQ SCL SDA ADD VCC GND, pads 0-11 to touch.
// CHECKED 1 Jan 2027 against the MPR121 data sheet (Freescale / NXP rev. 4): VDD 2.0-3.6 V; I2C up to 400 kHz; address by the ADDR pin: to VSS 5Ah,
//   VDD 5Bh, SDA 5Ch, SCL 5Dh; registers: touch status 00-01h, out-of-range 02-03h, filtered data 04-1Dh (10 bits, low byte first), baseline 1E-2Ah
//   (the top 8 of 10 bits), filter settings 2B-40h, touch / release thresholds 41-5Ah, debounce 5Bh, AFE 1 (5Ch, reset 10h: FFI, CDC 16 uA), AFE 2
//   (5Dh, reset 24h: CDT 0.5 us, SFI, ESI 16 ms), ECR 5Eh (CL bits 7-6, ELEPROX 5-4, ELE 3-0: electrodes 0..ELE-1 run; 0 = stop mode), per-electrode
//   current 5F-6Bh and time 6C-72h (0 = use the global value), GPIO 73-7Ah, auto-configuration 7B-7Fh (ACE bit 0, USL, LSL, TL), soft reset 80h
//   (write 63h); every register except ECR and GPIO can only be written in stop mode; the electrode voltage after charging is V = I x T / C, read
//   as ADC = V / VDD x 1024; a touch is when baseline - filtered data > touch threshold, a release when it falls below the release threshold, after
//   the debounce count; CL = 10 / 11 loads the 5 / 10 high bits of the first data into the baseline; the sample period is 2^ESI ms; IRQ is an
//   open-drain output, low after a touch or release.
//   Assumed: an untouched pad is 12 pF, a finger adds 5 pF; the first and second filters settle at once (a touch shows at the next sample period);
//   baseline tracking only moves the baseline one step (NHD) every NCL + 1 samples towards the data while nothing is touched; IRQ goes high again
//   when the touch status (00h or 01h) is read; auto-configuration picks the charge current (and time unless SCTS is set) that brings the data
//   nearest to TL; the proximity electrode and the GPIO / LED functions are not modelled. The board has no regulator (3.3 V only) and ADD pulled to
//   GND. Drawn 1:1 (a 30 x 20 mm board).
const MPRC0=12e-12,MPRCT=5e-12;
const mprCdt=n=>n?0.5e-6*(1<<(n-1)):0;
function mprCount(I,T,C,vdd){return clamp(Math.round(I*T/C/vdd*1024),0,1023)}
function mprAddr(p){const f=netf(),a=f(p.id+':ADD');if(a===f(p.id+':SDA'))return 0x5C;if(a===f(p.id+':SCL'))return 0x5D;return lvl(p.id+':ADD')===1?0x5B:0x5A}
function mprReset(st){st.r=new Uint8Array(256);st.r[0x5C]=0x10;st.r[0x5D]=0x24;st.ptr=0;st.base=new Array(13).fill(0);st.filt=new Array(13).fill(0);st.ts=0;st.deb=new Array(13).fill(0);st.n=0;st.run=0;st.next=0;st.irq=0;st.cnt=0}
function mprEle(st,i){const r=st.r,cdc=(r[0x5F+i]&63)||(r[0x5C]&63),cdt=((r[0x6C+(i>>1)]>>((i&1)*4))&7)||((r[0x5D]>>5)&7);return{cdc,cdt}}
function mprSample(p,st,vdd){const r=st.r,n=Math.min(12,r[0x5E]&15),tt=p.touch||[];let ts=st.ts;
 for(let i=0;i<12;i++){if(i>=n){st.filt[i]=0;continue}const {cdc,cdt}=mprEle(st,i),C=MPRC0+(tt.includes(i)?MPRCT:0);st.filt[i]=mprCount(cdc*1e-6,mprCdt(cdt),C,vdd)}
 const first=!st.run;st.run=1;
 for(let i=0;i<n;i++){const f=st.filt[i];
  if(first){const cl=(r[0x5E]>>6)&3;if(cl==2)st.base[i]=f&0x3E0;else if(cl==3)st.base[i]=f&0x3FC;else st.base[i]=(r[0x1E+i]<<2)}
  const d=st.base[i]-f,on=(ts>>i)&1,tth=r[0x41+2*i],rth=r[0x42+2*i],dt=r[0x5B]&7,dr=(r[0x5B]>>4)&7;
  if(!on&&d>tth){if(++st.deb[i]>dt){ts|=1<<i;st.deb[i]=0}}else if(on&&d<rth){if(++st.deb[i]>dr){ts&=~(1<<i);st.deb[i]=0}}else st.deb[i]=0;
  // baseline tracking while the pad is not touched (CL = 01: off): one NHD step every NCL + 1 samples towards the data
  if(!((ts>>i)&1)&&((r[0x5E]>>6)&3)!==1&&!first){const up=f>st.base[i],nhd=r[up?0x2C:0x30],ncl=r[up?0x2D:0x31];if(nhd&&f!==st.base[i]&&st.n%(ncl+1)===0)st.base[i]+=up?Math.min(nhd,f-st.base[i]):-Math.min(nhd,st.base[i]-f)}}
 st.n++;for(let i=0;i<12;i++)r[0x1E+i]=(st.base[i]>>2)&255;
 if(ts!==st.ts){st.ts=ts;st.irq=1;ver++;if(M&&M.setPin)M.setPin();drvDirty()}
 for(let i=0;i<12;i++){r[0x04+2*i]=st.filt[i]&255;r[0x05+2*i]=(st.filt[i]>>8)&3}r[0]=ts&255;r[1]=(r[1]&0x80)|((ts>>8)&0x1F)}
// auto-configuration when the electrodes start: the charge current (1-63 uA) and time nearest to the target level, within USL / LSL
function mprAuto(p,st,vdd){const r=st.r,n=Math.min(12,r[0x5E]&15),usl=r[0x7D]<<2,lsl=r[0x7E]<<2,tl=r[0x7F]<<2,scts=(r[0x7C]>>7)&1,gcdt=(r[0x5D]>>5)&7;let fail=0;
 for(let i=0;i<n;i++){let best=null;for(let t=scts?gcdt:1;t<=(scts?gcdt:7);t++)for(let c=1;c<=63;c++){const v=mprCount(c*1e-6,mprCdt(t),MPRC0,vdd),e=Math.abs(v-tl);if(!best||e<best.e)best={e,c,t,v}}
  if(!best||best.v>usl||best.v<lsl){fail=1;continue}r[0x5F+i]=best.c;if(!scts)r[0x6C+(i>>1)]=(r[0x6C+(i>>1)]&(i&1?0x0F:0xF0))|(best.t<<((i&1)*4))}
 r[3]=(r[3]&0x3F)|(fail?0x80:0)}
regI2c9('mpr121',{name:'MPR121 touch controller',vmin:2.0,vmax:3.6,pull:10000,maxHz:400e3,group:'Input',pos:[360,240],evt:1,
 attrs:{},
 weak:()=>[['ADD',100000,0],['IRQ',10000,'vcc']],
 state:()=>{const st={};mprReset(st);return st},
 match:(p,a)=>a===mprAddr(p)?'x':null,
 start(p,st,rw,t){if(!rw)st.wb=0;return true},
 write(p,st,b,t){if(!st.wb){st.wb=1;st.ptr=b;return true}const a=st.ptr,r=st.r,stop=!(r[0x5E]&0x3F);
  if(a==0x80){if(b==0x63){mprReset(st);drvDirty()}else mwarn(p,st,'srst','soft reset needs 63h written to 80h (got '+hex2(b)+'h).')}
  else if(a==0x5E){const was=!stop;r[a]=b;if(!was&&(b&0x3F)){st.run=0;st.n=0;st.next=t;const vdd=devPower(p).v||3.3;if(r[0x7B]&1)mprAuto(p,st,vdd)}if(!(b&0x3F)){st.run=0;st.ts=0;r[0]=0;r[1]&=0x80}if((b>>4)&3)mwarn(p,st,'prox','the proximity electrode (ECR bits 5-4) is not modelled.')}
  else if(a>=0x73&&a<=0x7A){r[a]=b;if(a==0x77&&b)mwarn(p,st,'gpio','the GPIO / LED functions of ELE4-ELE11 are not modelled.')}
  else if(a==0x01&&(b&0x80)){r[1]&=0x7F}
  else if(!stop){mwarn(p,st,'run','register '+hex2(a)+'h written in run mode: the MPR121 takes writes only in stop mode (ECR = 0), except ECR and the GPIO registers; ignored. Write ECR 00h first.')}
  else if(a>=0x1E&&a<=0x7F){r[a]=b;if(a>=0x1E&&a<=0x2A)st.base[a-0x1E]=b<<2}
  st.ptr=(st.ptr+1)&255;return true},
 read(p,st,ack,t){const a=st.ptr,v=a<0x80?st.r[a]:0;if(a<=1&&st.irq){st.irq=0;drvDirty();if(M&&M.setPin)M.setPin()}st.ptr=(a+1)&255;return v},
 stop(){},
 tick(p,st,t){const pw=devPower(p);if(!pw.on){if(st.run||st.r[0x5E])mprReset(st);return}
  if((st.r[0x5E]&15)&&t>=st.next){let k=0;const per=(1<<(st.r[0x5D]&7))*1e-3;while(t>=st.next&&k++<64){mprSample(p,st,pw.v);st.next+=per}if(t>=st.next)st.next=t+per}
},
 drive:(p,st,pin)=>pin=='IRQ'&&devPower(p).on&&st.irq?0:null,
 act(p,st,a){const m=/^(up:)?t(\d+)$/.exec(a);if(!m)return;const i=+m[2];p.touch=(p.touch||[]).filter(x=>x!==i);if(!m[1])p.touch.push(i);ver++;rdraw()},
 ins:p=>{const st=devOf(p),tt=p.touch||[];return `<span>pads</span>`+Array.from({length:12},(_,i)=>`<button data-sact="${tt.includes(i)?'up:':''}t${i}" class="tb" style="padding:2px 6px;${tt.includes(i)?'background:#ffd36b':''}">${i}</button>`).join('')
  +`<span>Click a pad here or hold the pointer on it in the drawing to touch it. I²C address 0x5A (ADD to GND, as on the board; 0x5B to VCC, 0x5C to SDA, 0x5D to SCL), VCC 3.3 V only. Set it up in stop mode (ECR 5Eh = 0): soft reset (80h = 63h), thresholds (41h-5Ah, e.g. 12 / 6), then ECR = 8Ch (12 pads, baseline from the first data); read 00h-01h for the touched pads (IRQ goes low on a change). Data now: pad 0 = ${st.filt[0]} (baseline ${st.base[0]}), touched ${(st.ts>>>0).toString(2).padStart(12,'0')}.</span>`},
 svg:(p,pw)=>{const st=devOf(p),u=p.id,W=mm6(30),H=mm6(20),x0=-mm6(2.5),y0=-mm6(3),tt=p.touch||[];
  let s=a6defs(u)+a6board(u,x0,y0,W,H,'blue',mm6(1))
   +['IRQ','SCL','SDA','ADD','VCC','GND'].map((n,i)=>a6hdr(u,0,i*20)+a6silk(12,i*20+2.2,n,5,'start','#eaf2ff')).join('')
   +a6qfn(u,96,40,mm6(3),5,'')+a6res(u,90,72,16,8,'753')+a6cap(u,120,72,16,8)+a6cap(u,60,22,16,8)+a6silk(110,34,'MPR121',5.2,'middle','#eaf2ff');
  for(let i=0;i<12;i++){const x=150+(i%2)*40,y=(i>>1)*20-2,t=tt.includes(i),on=(st.ts>>i)&1;s+=`<g data-pact="${u}|t${i}" style="cursor:pointer">`+a7pad(u,x,y,6.2,false)+(t?`<circle cx="${x}" cy="${y}" r="9" fill="#ffcc66" opacity=".55"/>`:'')+(on?`<circle cx="${x}" cy="${y}" r="3" fill="#2bff6a"/>`:'')+`</g>`+a6silk(x+(i%2?10:-10),y+2,String(i),5,i%2?'start':'end','#eaf2ff')}
  return s+(run&&M&&pw&&pw.on?svState(p,100,y0-10,st.r[0x5E]&15?'touched '+(Array.from({length:12},(_,i)=>(st.ts>>i)&1?i:null).filter(x=>x!=null).join(' ')||'none'):'stop mode'):'')},
 box:[-mm6(2.5)-2,-mm6(3)-22,mm6(30)+6,mm6(20)+26],pins:{IRQ:[0,0],SCL:[0,20],SDA:[0,40],ADD:[0,60],VCC:[0,80],GND:[0,100]},cat:'MPR121 12-pad touch controller (I²C)',wk:'board-mpr121'});

// ================= QMC5883L =================
// ---------- QST QMC5883L 3-axis magnetic sensor (compass) on the GY-271 board: VCC GND SCL SDA DRDY.
// CHECKED 1 Jan 2027 against QST's QMC5883L data sheet (rev. C): address 0Dh; registers 00-05h X / Y / Z (16 bits, low byte first, two's
//   complement), 06h status (DRDY bit 0, OVL bit 1, DOR bit 2), 07-08h temperature (100 LSB / C, relative), 09h control 1 (MODE bits 1-0: standby /
//   continuous; ODR bits 3-2: 10 / 50 / 100 / 200 Hz; RNG bits 5-4: 2 G / 8 G; OSR bits 7-6: 512 / 256 / 128 / 64), 0Ah control 2 (INT_ENB bit 0 = 1
//   turns the DRDY pin off, ROL_PNT bit 6, SOFT_RST bit 7), 0Bh SET / RESET period (01h recommended), 0Dh chip ID FFh; 12000 LSB / G at 2 G, 3000 at
//   8 G; DRDY and DOR are cleared by reading a data register; DOR = a sample was skipped (not read); OVL = out of range; ROL_PNT: the register
//   pointer rolls from 06h back to 00h; the DRDY pin is pulled up inside and goes low for 250 us when new data is ready; VDD 2.16-3.6 V; I2C 400 kHz.
//   And the GY-271 board pages: 3-5 V (a 3.3 V regulator), 4.7 k pull-ups, 13.5 x 14.5 mm.
//   Assumed: the board's X arrow points to the heading, so heading = atan2(Y, X); the field set in the inspector (Earth: about 50 uT, 60 degrees
//   down in India's north); the temperature output as (T - 25) x 100; noise, offsets and the soft-iron / hard-iron errors are not modelled.
const QMC_ODR=[10,50,100,200];
function qmcField(p){const B=sv(p,'field',50)/100,inc=sv(p,'incl',60)*Math.PI/180,h=sv(p,'heading',0)*Math.PI/180,H=B*Math.cos(inc);return[H*Math.cos(h),H*Math.sin(h),-B*Math.sin(inc)]}   // gauss, board axes
function qmcSample(p,st){const r=st.r,rng=(r[9]>>4)&3,k=rng?3000:12000,F=qmcField(p);let ovl=0;
 F.forEach((b,i)=>{let v=Math.round(b*k);if(v>32767||v<-32768){ovl=1;v=clamp(v,-32768,32767)}v&=0xFFFF;r[2*i]=v&255;r[2*i+1]=v>>8});
 const tr=Math.round((sv(p,'temp',25)-25)*100)&0xFFFF;r[7]=tr&255;r[8]=tr>>8;
 if(r[6]&1)r[6]|=4;r[6]=(r[6]&~2)|1|(ovl?2:0);st.n++}
function qmcReset(st){st.r=new Uint8Array(16);st.r[0x0D]=0xFF;st.ptr=0;st.t0=null;st.k=-1;st.n=0;st.drdy=1}
regI2c9('qmc5883l',{name:'QMC5883L compass',vmin:3.0,vmax:5.5,vabs:6,pull:4700,maxHz:400e3,group:'Sensors',pos:[360,240],evt:1,
 attrs:{heading:'0',field:'50',incl:'60',temp:'25'},
 state:()=>{const st={};qmcReset(st);return st},
 match:(p,a)=>a===0x0D?'x':null,
 start(p,st,rw,t){qmcStep(p,st,t);if(!rw)st.wb=0;return true},
 write(p,st,b,t){qmcStep(p,st,t);if(!st.wb){st.wb=1;st.ptr=b;return true}const a=st.ptr;
  if(a==0x09){const was=st.r[9]&3;st.r[9]=b;if((b&3)==1&&was!=1){st.t0=t;st.k=-1}if((b&3)==2||(b&3)==3)mwarn(p,st,'mode','MODE '+(b&3)+' in register 09h is reserved: use 01 (continuous) or 00 (standby).');if((b&3)==0)st.t0=null}
  else if(a==0x0A){if(b&0x80){qmcReset(st);g6set(st,'drdy',1);return true}st.r[10]=b&0x41}
  else if(a==0x0B)st.r[11]=b;
  else if(a==0x0D||a<=8)mwarn(p,st,'ro','register '+hex2(a)+'h is read-only; the write is ignored.');
  st.ptr=(a+1)&255;return true},
 read(p,st,ack,t){qmcStep(p,st,t);const a=st.ptr,v=a<16?st.r[a]:0;if(a<=5)st.r[6]&=~5;
  st.ptr=(st.r[10]&0x40)&&a==6?0:(a+1)&255;return v},
 stop(){},
 tick(p,st,t){const pw=devPower(p);if(!pw.on){if(st.r[9]||st.n)qmcReset(st);return}qmcStep(p,st,t)},
 drive:(p,st,pin)=>pin=='DRDY'&&devPower(p).on?(st.drdy?1:0):null,
 ins:p=>numIn(p,'heading','heading (X arrow from north)',0,359,1,0,'°')+numIn(p,'field','field',0,800,1,50,'µT')+numIn(p,'incl','inclination (down)',-90,90,1,60,'°')
  +`<span>I²C address 0x0D. Write 0x0B = 0x01, then 0x09 = 0x1D (continuous, 200 Hz, 8 G, OSR 512) or 0x01 (10 Hz, 2 G); wait for DRDY (bit 0 of 0x06), read 6 bytes from 0x00: X, Y, Z, low byte first. Heading = atan2(Y, X). 2 G range: 12000 counts per gauss (Earth's field is about 0.5 G). The DRDY pin pulses low for 250 µs at each new sample. VCC 3-5 V (the board has a regulator).</span>`,
 svg:(p,pw)=>{const st=devOf(p),u=p.id,W=mm6(14.5),H=mm6(13.5),x0=40-W/2,y0=-H+mm6(2.6),hd=sv(p,'heading',0);
  let s=a6defs(u)+a6board(u,x0,y0,W,H,'blue',mm6(1))+a6hole(u,x0+mm6(2.5),y0+mm6(2.5),mm6(1.5),false,1.4)+a6hole(u,x0+W-mm6(2.5),y0+mm6(2.5),mm6(1.5),false,1.4)
   +a6qfn(u,40-mm6(1.5),y0+mm6(4.6),mm6(3),4,'')+a6sot(u,x0+mm6(.9),y0+mm6(5.6),false,'662K')+a6res(u,x0+W-mm6(3.6),y0+mm6(4.8),mm6(1.6),mm6(.8),'472',true)+a6res(u,x0+W-mm6(2.2),y0+mm6(4.8),mm6(1.6),mm6(.8),'472',true)
   // the X / Y arrows printed on the board (X to the right here) and a needle for the heading set in the inspector
   +`<path d="M${40-mm6(1.6)} ${y0+mm6(3.4)}h${mm6(3.2)}m-2 -2l2 2l-2 2M${40-mm6(1.6)} ${y0+mm6(3.4)}v${-mm6(2.2)}m-2 2l2 -2l2 2" fill="none" stroke="#eaf2ff" stroke-width="1"/>`+a6silk(40+mm6(2.1),y0+mm6(3.4)+2,'X',4.4,'start','#eaf2ff')+a6silk(40-mm6(1.6),y0+mm6(.9),'Y',4.4,'middle','#eaf2ff')
   +['VCC','GND','SCL','SDA','DRDY'].map((n,i)=>a6hdr(u,i*20,0)+a6silk(i*20,-14,n,4.6,'middle','#eaf2ff')).join('');
  if(run&&M&&pw&&pw.on){const a=-hd*Math.PI/180,cx=x0+W+26,cy=y0+24;s+=`<circle cx="${cx}" cy="${cy}" r="16" fill="#1e2228" opacity=".85"/><path d="M${cx} ${cy}L${(cx+12*Math.sin(a)).toFixed(1)} ${(cy-12*Math.cos(a)).toFixed(1)}" stroke="#ff5a4a" stroke-width="2.4"/>`+txt(cx,cy-19,'N','#e8eef6',6)}
  return s+(run&&M&&pw&&pw.on?svState(p,40,y0-10,hd+'° · '+(st.r[9]&3?QMC_ODR[(st.r[9]>>2)&3]+' Hz':'standby')):'')},
 box:[40-mm6(14.5)/2-2,-mm6(13.5)+mm6(2.6)-22,mm6(14.5)+50,mm6(13.5)+24],pins:{VCC:[0,0],GND:[20,0],SCL:[40,0],SDA:[60,0],DRDY:[80,0]},cat:'QMC5883L compass (GY-271, I²C)',wk:'board-qmc5883l'});
// continuous mode: a new sample every 1 / ODR from the moment MODE was set; DRDY pin low for 250 us at each (unless INT_ENB = 1)
function qmcStep(p,st,t){const r=st.r;if((r[9]&3)!=1||st.t0==null)return;const odr=QMC_ODR[(r[9]>>2)&3],k=Math.floor((t-st.t0)*odr+1e-9)-1;if(k<0||k===st.k)return;st.k=k;qmcSample(p,st);
 if(!(r[10]&1)){g6set(st,'drdy',0);const n=st.n;sAt(250,()=>{if(st.n===n)g6set(st,'drdy',1)})}}

// ================= ST7789 1.54" IPS =================
// ---------- Sitronix ST7789 240 x 240 IPS TFT, 1.54", on the common 8-pin board: GND VCC SCL SDA RES DC CS BLK. Uses the ST7735 / ILI9341 model
// (spi-parts.js: CASET / RASET / RAMWR, MADCTL, COLMOD, sleep and reset timing) with the ST7789's own figures.
// CHECKED 1 Jan 2027 against the ST7789VW data sheet (Sitronix v1.0): 240 x 320 frame memory (the 1.54" glass shows 240 x 240 of it: with MY set
//   in MADCTL the shown rows are 80-319, the well-known 80-row offset); after a reset COLMOD = 66h (18 bit), MADCTL = 00h, sleep in, display off,
//   INVOFF; SWRESET then 5 ms before the next command, and 120 ms before SLPOUT when it came in sleep-out mode; SLPOUT then 5 ms (and 120 ms before
//   SLPIN); 12-, 16- and 18-bit pixels (03h / 05h / 06h); SPI write: SDA read on the rising edge of SCL (mode 0 or 3; without CS the board needs
//   mode 3), write cycle 16 ns (62.5 MHz); VDD absolute maximum 4.6 V.
//   And the board listings (8 pins GND VCC SCL SDA RES DC CS BLK, 3.3 V, about 32 x 44 mm; 27.72 x 27.72 mm active area). The IPS panel shows the
//   colours inverted unless INVON (21h) is sent (all ST7789 IPS libraries send it). Assumed: BLK has a pull-up on the board (backlight on when it is
//   left open). Drawn 1:1.
TFTM.tft7789={name:'ST7789 1.54" IPS 240x240',w:240,h:320,vh:240,hz:62.5e6,sc:mm6(27.72)/240,cat:'ST7789 1.54" IPS 240x240 (SPI)',colmod0:0x66,tRst:0.005,tSlp:0.005,f12:true,slp120:true,rstAwake:true,pinv:true};
(()=>{const m=TFTM.tft7789,SW=Math.round(m.w*m.sc),SH=SW;
 regSpi('tft7789',{name:m.name,vmin:2.7,vmax:3.6,vabs:4.6,attrs:{},group:'SPI devices',pos:[420,140],
  spi:{sck:'SCL',mosi:'SDA',miso:null,cs:'CS',csActive:0,modes:[0,3],maxHz:()=>m.hz},
  state:()=>{const st={fb:new Uint16Array(m.w*m.h),ver:0,px:0,rst:undefined,dc:undefined,img:null,imgK:'',tDraw:0,tm:0,tSlp:null,tRst:null,tHw:null,busyUntil:null,tAct:-1,tPres:-1,shownK:'',rgba:null,rstAw:false};tftReset(st,m,true);
   let r=0x1E35A7B;for(let i=0;i<st.fb.length;i++){r^=r<<13;r^=r>>>17;r^=r<<5;st.fb[i]=r&0xFFFF}   // the frame memory powers up with random contents
   return st},
  recv:(p,st,w,o)=>{const dc=spiLv(p,'DC');if(dc===null){swarn(st,'dc',p.id+' ('+m.name+'): DC is not connected, the controller cannot tell commands from data and ignores everything');return}
   if(st.rst===0)return;if(o.bits%8){swarn(st,'bits',p.id+' ('+m.name+'): frames of '+o.bits+' bits: the controller takes bytes, use 8- or 16-bit frames');return}
   const now=devNow();st.tAct=now;for(let i=o.bits/8-1;i>=0;i--)tftByte(p,st,m,(w>>(8*i))&255,dc,now)},
  tick:(p,st)=>{const r=spiLv(p,'RES'),dc=spiLv(p,'DC');
   if(st.rst===0&&r===1){const now=devNow();st.rstAw=!st.sleep;tftReset(st,m,true);st.tSlp=null;st.tRst=null;st.tHw=now;st.busyFrom=now;st.busyUntil=now+0.005;st.busyWhy='releasing RES';spiShow()}st.rst=r;
   if(st.dc!==undefined&&dc!==st.dc&&st.fr&&M&&M.cy<st.fr.end)swarn(st,'dcmid',p.id+' ('+m.name+'): DC changed while a byte was still being clocked out; the controller samples DC at the eighth clock, wait for '+spiHint('busy')+' before changing DC');
   st.dc=dc},
  ins:()=>`<span>240 x 240 pixels (the controller's memory is 240 x 320). SPI mode 0 or 3, up to 62.5 MHz. Wire GND, VCC (3.3 V), SCL (SCK), SDA (MOSI), RES, DC, CS and BLK (backlight: open or high = on). Start-up: RES low then high + 5 ms, SWRESET (01) + 150 ms, SLPOUT (11) + 10 ms, COLMOD (3A) = 55h (16 bit), MADCTL (36), INVON (21: this IPS panel shows inverted colours without it), DISPON (29); then CASET (2A) + RASET (2B) + RAMWR (2C) and 2 bytes a pixel with DC high. With MADCTL MY set the picture is in rows 80-319: add 80 to the rows.</span>`,
  svg:(p,pw)=>{const st=devOf(p),u=p.id,W=mm6(32),H=mm6(44),x0=70-W/2,y0=-mm6(3),lv=spiLv(p,'BLK'),bl=lv!==0,live=pw.on&&st.on&&!st.sleep&&st.rst!==0,now=devNow(),ax=70-SW/2,ay=y0+mm6(8.8);
   let s=a6defs(u)+a6board(u,x0,y0,W,H,'wblue',mm6(1.2))+[[x0+mm6(2),y0+H-mm6(2)],[x0+W-mm6(2),y0+H-mm6(2)]].map(([x,y])=>a6hole(u,x,y,mm6(1),true,1.6)).join('')
    +['GND','VCC','SCL','SDA','RES','DC','CS','BLK'].map((n,i)=>a6hdr(u,i*20,0)+a6silk(i*20,15,n,5,'middle','#eaf2ff')).join('')
    +`<rect x="${70-mm6(15.76)}" y="${y0+mm6(6.8)}" width="${mm6(31.52)}" height="${mm6(33.72)}" rx="2" fill="#0d0f12" stroke="#000"/><rect x="${70-mm6(15.76)}" y="${y0+mm6(6.8)}" width="${mm6(31.52)}" height="2" fill="#fff" opacity=".08"/>`;
   if(live){const k=st.ver+'|'+st.inv+'|'+(st.mad&8)+'|'+bl,cv=tftCanvasOk();
    if(st.shownK!==k){if(tftDue(st,now)){if(cv)tftRgba(st,m,bl);else{st.img=tftPng(st,m,bl)}st.shownK=k;st.tPres=now;st.defer=0}else{st.defer=(st.defer||0)+1;if(!st.tm)st.tm=setTimeout(()=>{st.tm=0;spiShow()},16)}}
    if(cv&&!st.rgba)tftRgba(st,m,bl);
    s+=cv?`<foreignObject x="${ax}" y="${ay}" width="${SW}" height="${SH}" style="pointer-events:none"><canvas data-tft="${u}" width="${m.w}" height="${m.vh}" style="display:block;width:${SW}px;height:${SH}px;pointer-events:none"></canvas></foreignObject>`
     :`<image x="${ax}" y="${ay}" width="${SW}" height="${SH}" href="data:image/png;base64,${st.img}" preserveAspectRatio="none"/>`}
   else s+=`<rect x="${ax}" y="${ay}" width="${SW}" height="${SH}" fill="${pw.on&&bl?'#20242c':'url(#a6glass'+u+')'}"/><text x="70" y="${ay+SH/2}" fill="#7d8794" font-size="7" text-anchor="middle" font-family="monospace">${pw.on?(st.rst===0?'in reset':st.sleep?'sleep':'display off'):'no power'}</text>`;
   return s+`<rect x="${70-mm6(5)}" y="${y0+mm6(40.6)}" width="${mm6(10)}" height="${mm6(2.2)}" fill="#c58a2c" opacity=".85"/>`},
  box:[70-mm6(32)/2-2,-mm6(3)-2,mm6(32)+6,mm6(44)+6],pins:{GND:[0,0],VCC:[20,0],SCL:[40,0],SDA:[60,0],RES:[80,0],DC:[100,0],CS:[120,0],BLK:[140,0]},cat:m.cat,wk:'board-st7789'})})();
