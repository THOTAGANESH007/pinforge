// ===== Parts group 8 (23 Dec 2026, from the PinForge parts list and the user's photos): panel and drive parts.
// LCD 20x4 (parallel, and with an I²C backpack), 8-way DIP switch, 4-channel relay module, TB6612FNG motor driver.
// Drawn from the user's photos at the real size (1 mm = 7.874 px: mm6, the same for width and height). Each part's CHECKED note says what its
// behaviour was compared with and what is assumed.

// ---------- LCD 2004: 20 characters x 4 lines, HD44780 (or a compatible ST7066U / SPLC780D) on a 98 x 60 mm board with a yellow-green backlight
// CHECKED 23 Dec 2026 against the HD44780U data sheet (Hitachi ADE-207-272(Z), Rev. 0.0) and a 2004A module drawing:
//  - DDRAM: in 2-line mode line 1 is 00h-27h and line 2 40h-67h; a 20x4 glass is a 40x2 display folded in two: row 1 shows 00h-13h, row 2 40h-53h,
//    row 3 14h-27h, row 4 54h-67h. With N = 0 (1-line mode) only the commons of line 1 are driven: rows 2 and 4 stay blank.
//  - internal reset at power-on: display clear, 8-bit interface, 1 line, display off, increment. No instruction before 15 ms after VCC reaches
//    4.5 V (40 ms after 2.7 V): such writes are lost.
//  - execution times at fosc = 270 kHz: clear display and return home 1.52 ms, every other instruction 37 us, a data write 37 us + 4 us (tADD).
//    BF is 1 meanwhile and a write is not taken: a program must wait (or read BF) after each one.
//  - bus timing: E high (PWEH) at least 230 ns at 4.5-5.5 V, 450 ns below; VIH 2.2 V at 5 V (a 3.3 V pin is read as high).
//  - RS, R/W and DB0-DB7 have pull-up MOS transistors (50-250 uA): a pin left open reads 1. R/W left open = read: the module then drives the data
//    lines and nothing is written. Tie R/W to GND (or drive it).
//  - read (R/W = 1): with RS = 0 the module puts BF and the address counter on DB7-DB0 while E is high; with RS = 1 the data at the address counter,
//    and the address counter moves on after the read. In 4-bit mode DB7-DB4 carry the high nibble on the first E pulse, the low one on the second.
//    A 5 V module drives 5 V onto the MCU's pins while reading.
//  - LCD drive voltage VLCD = VDD - V0. A 1/16-duty module needs about 4.2-4.8 V (V0 = 0.2-0.8 V on 5 V): near VDD nothing shows, at GND the
//    dots of every cell show faintly. On 3.3 V the glass barely shows anything unless V0 is taken below GND.
//  Assumed: the contrast between those points (a smooth curve), 2004A outline 98 x 60 mm, bezel 87 x 42 mm, viewing area 76 x 25.2 mm, character
//  pitch 3.55 x 5.35 mm, dots 0.55 mm at 0.6 mm; the backlight lights with A at its supply and K at GND (left open: dark); the busy time does not
//  depend on the supply voltage.
const L4={pweh:230e-9,pwehLo:450e-9,ex:37e-6,exData:41e-6,exLong:1.52e-3,por:15e-3,porLo:40e-3};
const L4P=['VSS','VDD','V0','RS','RW','E','D0','D1','D2','D3','D4','D5','D6','D7','A','K'];
function l4New(){const L=lcdNew();L.n=0;L.dl8=true;L.busy=0;L.on=null;L.seen=0;L.eUp=0;L.rd=null;L.rn=0;L.pw=false;L.e=0;L.lost=0;L.vdd=0;L.rdData=0;return L}
// the address shown at row r (0-3), column c (0-19)
function l4Addr(L,r,c){if(!L.n)return r&1?null:(((r>>1)*20+c+L.shift)%80);return(r&1?0x40:0)+(((r>>1)*20+c+L.shift)%40)}
// a byte has reached the controller (a whole byte, or two nibbles in 4-bit mode)
function l4Exec(L,rs,d,t){lcdByte(L,rs,d);L.busy=t+(rs?L4.exData:(d==1||(d&0xFE)==2)?L4.exLong:L4.ex)}
// a write on the falling edge of E: checks what the data sheet requires first. Returns false when the write is lost.
function l4Write(p,L,rs,d,t){const nm='HD44780';
 if(t-L.on<(L.vdd>=4.5?L4.por:L4.porLo)){L.lost++;mwarn(p,L,'por','an instruction came '+((t-L.on)*1e3).toFixed(1)+' ms after power-up: the '+nm+' needs '+(L.vdd>=4.5?15:40)+' ms to finish its own reset first, so it was lost. Wait at least 40 ms before the first command.');return false}
 if(t<L.busy){L.lost++;mwarn(p,L,'busy','a '+(rs?'character':'command')+' was sent '+((L.busy-t)*1e6).toFixed(0)+' us too early: the LCD was still busy with the one before (37 us per command or character, 1.52 ms after clear / home), so it was ignored. Wait after each one, or read the busy flag.');return false}
 if(L.dl8){l4Exec(L,rs,d,t);return true}
 if(L.nib===null){L.nib=d&0xF0;return true}
 const b=L.nib|((d>>4)&15);L.nib=null;l4Exec(L,rs,b,t);return true}
// what a read puts on the data lines (E high, R/W = 1)
function l4ReadVal(L,rs,t){if(!rs)return(t<L.busy?0x80:0)|(L.ac&0x7F);return t<L.busy?0xFF:L.cgm?L.cg[L.ac&63]:L.dd[L.ac&127]}
// contrast: VLCD = VDD - V0 -> how dark a lit dot is, and how much of the unlit dots shows
const l4Ink=vl=>clamp((vl-3.2)/1.1,0,1),l4Ghost=vl=>clamp((vl-4.55)/0.9,0,0.55);
// the glass, bezel and board of a 2004A module, pin 1 at (0, 0): mm from the board's top left corner -> px
const l4X=x=>mm6(x-9.5),l4Y=y=>mm6(y-2.5);
function l4Draw(p,L,o){const u=p.id,tm=devNow(),bl=o.bl,vl=o.vl,on=L.pw&&L.disp&&!L.burnt,ink=on?l4Ink(vl):0,gh=L.pw&&!L.burnt?l4Ghost(vl):0;
 const B=(x,y,w,h)=>`x="${l4X(x).toFixed(1)}" y="${l4Y(y).toFixed(1)}" width="${mm6(w).toFixed(1)}" height="${mm6(h).toFixed(1)}"`;
 let s=a6defs(u)+a6board(u,l4X(0),l4Y(0),mm6(98),mm6(60),'dkgreen',8);
 for(const [x,y] of [[2.5,2.5],[95.5,2.5],[2.5,57.5],[95.5,57.5]])s+=a6hole(u,l4X(x),l4Y(y),mm6(1.5));
 // the 16 pads (the photo's module has no header soldered); 1 and 16 printed next to them
 for(let i=0;i<16;i++)s+=a6pad(u,i*20,0,o.hdr?undefined:false,i==0);
 s+=a7silk(-12,4,'1',8,'end','#e9f6ec')+a7silk(312,4,'16',8,'start','#e9f6ec');
 // the black metal bezel, the white backlight tab on its right, the glass
 s+=`<rect ${B(5.5,11.5,87,39)} rx="2" fill="#0d0e10"/><rect ${B(5.5,11.5,87,1.2)} fill="#fff" opacity=".1"/>`
  +`<rect ${B(92.5,26,2.4,8)} rx="1" fill="#ecece4" stroke="#b9b9b0" stroke-width=".8"/>`;
 const bg=!L.pw||L.burnt?'#6e7c2c':bl?'#c6dc34':'#8f9c38',bg2=!L.pw||L.burnt?'#5d6a24':bl?'#b4cc22':'#7f8a2e',dotc=bl?'#16210a':'#121a08';
 s+=`<defs><linearGradient id="l4g${u}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${bg}"/><stop offset="1" stop-color="${bg2}"/></linearGradient></defs>`
  +`<rect ${B(11,17.9,76,25.2)} fill="url(#l4g${u})"/>`+(bl&&L.pw&&!L.burnt?`<rect ${B(11,17.9,76,25.2)} fill="#fff" opacity=".08"/>`:'');
 // the characters: 20 x 4 cells of 5 x 8 dots
 let d='',g='';const dot=mm6(0.55),pit=mm6(0.6),cw=mm6(3.55),rh=mm6(5.35),x0=l4X(13.8),y0=l4Y(20.1);
 if(L.pw&&!L.burnt&&(ink>0||gh>0)){for(let r=0;r<4;r++)for(let c=0;c<20;c++){const cx=x0+c*cw,cy=y0+r*rh;
   if(gh>0)for(let y=0;y<8;y++)for(let x=0;x<5;x++)g+=`M${(cx+x*pit).toFixed(1)} ${(cy+y*pit).toFixed(1)}h${dot.toFixed(1)}v${dot.toFixed(1)}h-${dot.toFixed(1)}z`;
   if(!on||ink<=0)continue;const a=l4Addr(L,r,c);if(a==null)continue;const rows=glyphRows(L,L.dd[a&127]);
   for(let y=0;y<8;y++)for(let x=0;x<5;x++)if((rows[y]>>(4-x))&1)d+=`M${(cx+x*pit).toFixed(1)} ${(cy+y*pit).toFixed(1)}h${dot.toFixed(1)}v${dot.toFixed(1)}h-${dot.toFixed(1)}z`}}
 s+='<!--~-->'+(g?`<path d="${g}" fill="${dotc}" opacity="${gh.toFixed(2)}"/>`:'')+(d?`<path d="${d}" fill="${dotc}" opacity="${(0.25+0.75*ink).toFixed(2)}"/>`:'');
 // cursor (underline on the 8th dot row) and blinking block (about 0.4 s on, 0.4 s off)
 if(on&&ink>0&&(L.cur||L.blink)){for(let r=0;r<4;r++)for(let c=0;c<20;c++){if(l4Addr(L,r,c)!==(L.ac&127)||L.cgm)continue;const cx=x0+c*cw,cy=y0+r*rh;
   if(L.cur)s+=`<rect x="${cx.toFixed(1)}" y="${(cy+7*pit).toFixed(1)}" width="${(4*pit+dot).toFixed(1)}" height="${dot.toFixed(1)}" fill="${dotc}" opacity="${(0.25+0.75*ink).toFixed(2)}"/>`;
   if(L.blink&&Math.floor(tm/0.4096)%2==0)s+=`<rect x="${cx.toFixed(1)}" y="${cy.toFixed(1)}" width="${(4*pit+dot).toFixed(1)}" height="${(7*pit+dot).toFixed(1)}" fill="${dotc}" opacity="${(0.2+0.65*ink).toFixed(2)}"/>`}}
 // reflections on the glass
 s+=`<path d="M${l4X(11)} ${l4Y(17.9)}h${mm6(30)}l${-mm6(9)} ${mm6(25.2)}h${-mm6(21)}z" fill="#fff" opacity=".05"/>`;
 if(L.burnt)s+=dmgTag(l4X(49),l4Y(30),L.why);
 return s}
// the parts' common behaviour: power, contrast, backlight, warnings (o: VDD, V0 and backlight of this kind of module)
const l4Spec={vmin:2.7,vmax:5.5,vabs:7,vccPin:'VDD',gndPin:'VSS',group:'Display',
 vhighPin:(p,pin)=>/^D\d$/.test(pin)?devPower(p).v:null};
// ----- parallel module: 16 pads in a row at the top, pin 1 on the left
regSensor('lcd2004',Object.assign({},l4Spec,{name:'LCD 20x4 (HD44780)',pos:[320,120],attrs:{},
 state:()=>l4New(),
 drive:(p,L,pin)=>{if(L.rd==null||!/^D\d$/.test(pin))return null;const b=+pin[1];if(!L.dl8&&b<4)return null;return(L.rd>>b)&1},
 tick(p,L,t){if(!M)return;const id=p.id,pw=devPower(p);
  if(!pw.on){if(L.pw){const s0=L.seen,w=L.w;Object.assign(L,l4New());L.seen=s0;L.w=w;drvDirty()}L.seen=1;return}
  if(!L.pw){L.pw=true;L.on=L.seen?t:0;L.seen=1;L.vdd=pw.v}
  const lv=n=>{const v=lvl(id+':'+n);return v==null?1:v};   // pull-up MOS on RS, R/W and DB0-DB7
  const e=lvl(id+':E')===1?1:0,rw=lv('RW'),rs=lv('RS');
  if(e&&!L.e){L.eUp=t;if(rw){if(lvl(id+':RW')==null)mwarn(p,L,'rw','R/W is not connected: its pull-up holds it high (read), so the LCD drives its data lines and takes nothing in. Wire R/W to GND (or to a pin held low).');
    const v=l4ReadVal(L,rs,t);L.rd=L.dl8?v:(L.rn?(v<<4)&0xF0:v&0xF0);L.rdData=rs;L.rdHi=L.rn;
    if(L.vdd>3.6&&['D4','D5','D6','D7'].some(n=>gpioOn(id+':'+n)))mwarn(p,L,'clash','the program reads the LCD (R/W high) while a pin still drives its data lines as an output: both drive the same wire. Make the data pins inputs before reading.');
    drvDirty()}}
  else if(!e&&L.e){if(L.rd!=null){L.rd=null;if(!L.dl8)L.rn^=1;if(L.rdData&&(L.dl8||!L.rn)&&t>=L.busy){lcdMove(L,L.id?1:-1);L.busy=t+L4.exData}drvDirty()}
   else if(!rw){const w=t-L.eUp,need=L.vdd>=4.5?L4.pweh:L4.pwehLo;
    if(w<need){L.lost++;mwarn(p,L,'pweh','E was high for only '+(w*1e9).toFixed(0)+' ns: the LCD needs at least '+(need*1e9)+' ns, so it missed the write. Keep E high a little longer (a few NOPs or 1 us).')}
    else{let d=0;for(let i=0;i<8;i++)d|=lv('D'+i)<<i;l4Write(p,L,rs,d,t)}}}
  L.e=e;
  const v0=g7volt(id+':V0');if(v0==null&&L.disp)mwarn(p,L,'v0','V0 (contrast) is not connected: the glass shows nothing. Wire V0 to the middle of a 10 k potentiometer between 5V and GND (about 0.5 V), or to GND through about 1-2 k.')},
 ins:()=>`<span>VSS to GND, VDD to 5V, V0 to a contrast pot (about 0.5 V), R/W to GND (or a pin), A to 5V and K to GND for the backlight. 4-bit mode uses D4-D7. Wait 40 ms after power-up, then about 40 us after each command and character, 1.6 ms after clear or home. Rows 1-4 start at DDRAM addresses 00h, 40h, 14h, 54h.</span>`,
 svg:p=>{const L=devOf(p),pw=devPower(p),v0=g7volt(p.id+':V0'),vl=v0==null?0:pw.v-v0,a=netVolt(p.id+':A'),k=netVolt(p.id+':K'),bl=!!(a&&k&&a.v-k.v>2.5);if(!M){L.pw=false}
  return l4Draw(p,L,{bl,vl})+(M&&run&&L.pw?svState(p,l4X(49),l4Y(56),(L.disp?'on':'display off')+(L.lost?' · '+L.lost+' writes lost':'')):'')},
 box:[-80,-24,788,484],pins:Object.fromEntries(L4P.map((n,i)=>[n,[i*20,0]])),cat:'LCD 20×4 (HD44780)',wk:'wokwi-lcd2004'}));
// ----- the same glass on a PCF8574 I²C backpack (soldered to the 16 pads; its 4-pin header sticks out on the left). P0 = RS, P1 = R/W, P2 = E,
// P3 = backlight transistor, P4-P7 = D4-D7, so it can only use 4-bit mode; the PCF8574 runs to 100 kHz. Its own trimmer sets the contrast.
const L4IP=['GND','VCC','SDA','SCL'];
I2CD.lcd2004i2c=Object.assign({},l4Spec,{name:'LCD 20x4 I2C backpack (PCF8574)',vccPin:'VCC',gndPin:'GND',pull:4700,maxHz:100e3,attrs:{'i2c-address':'0x27',pullups:'on',contrast:'90'},vhighPin:null,
 state:()=>{const L=l4New();L.port=0xFF;L.bl=1;return L},
 match:(p,a)=>a==(parseInt((p.attrs||{})['i2c-address']||'0x27')&0x7F)?'x':null,
 start(p,L){const pw=devPower(p);if(!L.pw&&pw.on){L.pw=true;L.on=L.seen?simNow():0;L.vdd=pw.v}L.seen=1;return true},
 write(p,L,b,t){const pw=devPower(p);L.vdd=pw.v;const E0=(L.port>>2)&1,E=(b>>2)&1,rw=(b>>1)&1;
  if(E&&!E0){L.eUp=t;if(rw){const v=l4ReadVal(L,b&1,t);L.rd=L.dl8?v:(L.rn?(v<<4)&0xF0:v&0xF0);L.rdData=b&1}}
  else if(!E&&E0){if(L.rd!=null){L.rd=null;if(!L.dl8)L.rn^=1;if(L.rdData&&(L.dl8||!L.rn)&&t>=L.busy){lcdMove(L,L.id?1:-1);L.busy=t+L4.exData}}
   else if(!((L.port>>1)&1))l4Write(p,L,L.port&1,(L.port&0xF0)|0x0F,t)}   // the data was set with E high; D0-D3 are open (pulled up)
  L.port=b;L.bl=(b>>3)&1;return true},
 read:(p,L)=>{let v=L.port;if(L.rd!=null)v=(v&0x0F)|(v&L.rd&0xF0);return v},   // quasi-bidirectional: the LCD pulls the high pins low
 stop(){},
 tick(p,L){const pw=devPower(p);if(!pw.on&&L.pw){const s0=L.seen,w=L.w;Object.assign(L,l4New(),{port:0xFF,bl:1,seen:s0,w})}},
 ins:(p,a,dis,sel)=>`<span>I²C address</span>${sel('i2c-address',['0x27','0x3F','0x20','0x23','0x38','0x3B'])}`+numIn(p,'contrast','contrast trimmer',0,100,1,90,'%')
  +`<span>GND, VCC (5 V), SDA, SCL. The PCF8574 runs to 100 kHz. P0 = RS, P1 = R/W, P2 = E, P3 = backlight, P4-P7 = D4-D7 (4-bit mode only). The LCD needs 5 V to show anything. Turn the blue trimmer (contrast) if the glass is blank or full of blocks.</span>`,
 svg:(p,pw)=>{const L=devOf(p);if(!M)L.pw=false;const vl=pw.on?pw.v*clamp(sv(p,'contrast',90),0,100)/100:0;
  let s=l4Draw(p,L,{bl:L.pw&&L.bl!=0,vl,hdr:true});
  // the backpack's edge and its 4-pin header, sticking out to the left of the board
  s+=`<rect x="-124" y="134" width="50" height="112" rx="2" fill="#1f4fae"/><rect x="-124" y="134" width="50" height="4" fill="#fff" opacity=".15"/>`
   +L4IP.map((n,i)=>a6hdr(p.id,-100,160+i*20)+a7silk(-86,163+i*20,n,6.2,'start','#eef4ff')).join('');
  return s+(M&&run&&L.pw?svState(p,l4X(49),l4Y(56),(L.disp?'on':'display off')+(L.lost?' · '+L.lost+' writes lost':'')):'')},
 box:[-130,-24,838,484],pins:{GND:[-100,160],VCC:[-100,180],SDA:[-100,200],SCL:[-100,220]},cat:'LCD 20×4 with I²C backpack (PCF8574)',wk:'wokwi-lcd2004',noLbl:true});
D.lcd2004i2c={t:'wokwi-lcd2004',i2c:1,lblb:1,pins:I2CD.lcd2004i2c.pins,box:I2CD.lcd2004i2c.box};CAT.push(['lcd2004i2c',I2CD.lcd2004i2c.cat,'Display']);
DEVDRAW.lcd2004i2c=t=>I2CD.lcd2004i2c.svg(t,devPower(t));DEVT.lcd2004i2c=(p,st,t)=>I2CD.lcd2004i2c.tick(p,st,t);DEVPOS.lcd2004i2c=[320,140];

// ---------- 8-way DIP switch (DIP-16, red body as in the photo): switch n joins pin n (bottom row, left to right) and pin 17 - n (top row).
// Slider towards the top (the ON side) = closed. CHECKED 23 Dec 2026 against a DS-08 type data sheet: contacts rated 25 mA at 24 V DC (switching),
// 100 mA carrying; contact resistance 50 mohm; pitch 2.54 mm, rows 7.62 mm apart, body 21.2 x 9.9 mm. Assumed: no contact bounce (a DIP switch is
// set by hand and read at start-up; a slide contact bounces well under 1 ms).
const dipBits=p=>(((p.attrs||{}).sw||'')+'00000000').slice(0,8);
regSensor('dip8',{name:'8-way DIP switch',vmin:0,vmax:99,group:'Input',pos:[360,260],attrs:{sw:'00000000'},
 state:()=>({}),
 links:p=>{const s=dipBits(p),L=[];for(let n=1;n<=8;n++)if(s[n-1]==='1')L.push([''+n,''+(17-n)]);return L},
 act(p,st,a){if(a.startsWith('up:'))return;const n=+a;if(!(n>=1&&n<=8))return;const s=dipBits(p).split('');s[n-1]=s[n-1]==='1'?'0':'1';(p.attrs=p.attrs||{}).sw=s.join('');ver++;riskDirty();if(M&&M.setPin)M.setPin();rdraw()},
 ins:(p)=>`<span>switches</span><span>${dipBits(p).split('').map((b,i)=>(i+1)+(b==='1'?' ON':' off')).join(' · ')}</span><span>Click a switch on the drawing to flip it (also while running). Switch n joins pin n (bottom row) and pin ${'17 - n'} (top row) when ON. Wire one side to GND and the other side to pins with their pull-ups on: an ON switch reads 0. Contacts take 25 mA at most.</span>`,
 svg:p=>{const u=p.id,s0=dipBits(p);let s=a6defs(u);
  // the legs at both ends of each row, the red body, the eight slots with white sliders, ON and the numbers moulded in
  for(let i=0;i<8;i++)s+=`<rect x="${i*20-3}" y="-14" width="6" height="8" fill="url(#a6tin${u})"/><rect x="${i*20-3}" y="66" width="6" height="8" fill="url(#a6tin${u})"/>`;
  s+=`<rect x="-14" y="-6" width="${mm6(21.2).toFixed(1)}" height="${mm6(9.9).toFixed(1)}" rx="3" fill="#000" opacity=".22" transform="translate(3 4)"/>`
   +`<rect x="-14" y="-6" width="${mm6(21.2).toFixed(1)}" height="${mm6(9.9).toFixed(1)}" rx="3" fill="#d8262c"/><rect x="-14" y="-6" width="${mm6(21.2).toFixed(1)}" height="6" rx="3" fill="#fff" opacity=".16"/>`
   +`<rect x="-14" y="${(mm6(9.9)-10).toFixed(1)}" width="${mm6(21.2).toFixed(1)}" height="4" fill="#000" opacity=".2"/>`
   +a7silk(-6,9,'ON',8,'start','#ffd9da')+`<path d="M-1 22V12l-3 4M-1 12l3 4" stroke="#ffd9da" stroke-width="1.4" fill="none"/>`+a7silk(150,8,'DIP',7,'end','#ffd9da');
  for(let i=0;i<8;i++){const on=s0[i]==='1',x=i*20;
   s+=`<g data-pact="${u}|${i+1}" style="cursor:pointer"><rect x="${x-6}" y="13" width="12" height="34" rx="1.5" fill="#7a1014"/><rect x="${x-6}" y="13" width="12" height="3" fill="#000" opacity=".35"/>`
    +`<rect x="${x-5}" y="${on?14:30}" width="10" height="16" rx="1.5" fill="url(#a6wh${u})" stroke="#a9aaa3" stroke-width=".6"/><rect x="${x-4}" y="${on?16:32}" width="8" height="2" fill="#c9cac3"/></g>`
    +a7silk(x,59,''+(i+1),7,'middle','#ffd9da')}
  return s},
 box:[-18,-18,180,96],pins:Object.assign(...[1,2,3,4,5,6,7,8].map(n=>({[''+n]:[(n-1)*20,60],[''+(17-n)]:[(n-1)*20,0]}))),cat:'8-way DIP switch',wk:'wokwi-dip-switch-8'});

// ---------- 4-channel relay module (HW-316 type, the user's two photos: Songle SRD-05VDC-SL-C or Hong Wei JQC3F-05VDC-C relays, one PC817 per channel)
// CHECKED 23 Dec 2026 against the SRD-05VDC-SL-C data sheet, the PC817 data sheet and the module's usual schematic:
//  - each input: VCC -> 1 k -> the red IN LED -> the PC817 LED -> INn. INn low lights both and switches the channel on (low-level trigger); left
//    open or high it stays off. Forward voltages 1.8 V + 1.2 V, so IN at 3.3 V on a 5 V module draws nothing (off) and IN at 0 V draws about 2 mA.
//  - the PC817 drives an S8050 that switches the coil from JD-VCC. With the yellow jumper on, JD-VCC = VCC; taken off, the coils need their own
//    5 V on JD-VCC (and its GND): the IN side is then isolated.
//  - coil 5 V, 70 ohm (71 mA); pull-in at most 75 % (3.75 V), release at 10 % or more; operate within 10 ms, release within 5 ms (8 and 4 ms
//    here, like the 1-channel module); 130 % (6.5 V) at most on the coil.
//  - contacts 10 A at 250 V AC / 30 V DC; COM to NC at rest, COM to NO while on.
//  Assumed: a channel needs at least 0.3 mA through its LEDs to switch (PC817 CTR about 100 %, S8050 gain about 100 at 71 mA), so a module
//  powered from 3.3 V still switches with IN at 0 V (0.3 mA) when JD-VCC has 5 V.
const R4={vf:3.0,rin:1000,imin:0.3e-3};
regSensor('relay4',{name:'4-channel relay module',vmin:0,vmax:99,group:'Motors and actuators',pos:[300,320],attrs:{jumper:'on'},
 state:()=>({on:[false,false,false,false],want:[false,false,false,false],g:[0,0,0,0],ma:[0,0,0,0],vc:0,vj:0}),
 links:p=>{const st=devOf(p),L=[['GND','GND2'],['VCC','VCC2']];if((p.attrs||{}).jumper!='off')L.push(['JD-VCC','VCC2']);
  for(let k=1;k<=4;k++)L.push(st.on[k-1]?['COM'+k,'NO'+k]:['COM'+k,'NC'+k]);return L},
 tick(p,st,t){if(!M)return;const id=p.id,f=netCache().f,vc=supV(p,'VCC','GND'),jp=(p.attrs||{}).jumper!='off',vj=jp?vc:supV(p,'JD-VCC','GND2');st.vc=vc;st.vj=vj;
  const c=RLY['5V'],gnd=netHasGnd(f,id+':GND');
  for(let k=1;k<=4;k++){const pin='IN'+k,n=netVolt(id+':'+pin),drv=!!(n&&n.gpio),ref=!drv||gnd;
   const ma=n&&vc>0&&ref&&!st.burnt?Math.max(0,(vc-n.v-R4.vf)/R4.rin):0;st.ma[k-1]=ma;
   if(drv&&!gnd)mwarn(p,st,'gnd','IN'+k+' is driven by the board but the module GND is not joined to the board GND: the input LEDs get no current, so nothing switches.');
   const act=ma>=R4.imin;
   if(act&&vj<c.op)mwarn(p,st,'weak',jp?'VCC is '+fmtV(vc)+' V: the IN LEDs light, but the 5 V relays need at least '+c.op+' V on their coils to pull in. Power the module from 5 V.':'the jumper is off and JD-VCC has '+fmtV(vj)+' V: the IN LEDs light, but the coils need 5 V on JD-VCC (and GND next to it).');
   if(act&&vj>c.max)mwarn(p,st,'over',fmtV(vj)+' V on the 5 V relay coils (at most '+c.max+' V): they overheat while on and burn out within seconds to minutes.');
   if(act&&ma<0.6e-3&&vc<4)mwarn(p,st,'marg','VCC is '+fmtV(vc)+' V: the IN LEDs get only '+(ma*1e3).toFixed(2)+' mA. Most boards still switch (with 5 V on JD-VCC), some do not. 5 V on VCC is safer.');
   const want=act&&!st.burnt&&vj>=c.op;if(want===st.want[k-1])continue;st.want[k-1]=want;const g=++st.g[k-1];
   sAt(want?8000:4000,()=>{if(st.g[k-1]!==g)return;st.on[k-1]=want;ver++;devStep(devNow())})}
  const hot=st.on.filter(x=>x).length;if(stress(st,'coil',hot&&vj>c.max?(vj/(c.max/1.3))**2-1.69:0,t)>=52)partFail(p,st,'the coils burnt out after running at '+fmtV(vj)+' V (5 V coils, '+c.max+' V at most). The relays no longer switch.')},
 ins:(p,a,dis,sel)=>`<span>JD-VCC jumper</span>${sel('jumper',['on','off'])}<span>GND, IN1-IN4, VCC (5 V) on the 6-pin header. IN low = relay on (left open or high = off); a 3.3 V pin works. Each relay: COM to NC at rest, COM to NO when on; wire the load and its own supply through COM and NO. Jumper off: feed the coils 5 V on JD-VCC and GND next to it, VCC only lights the input LEDs.</span>`,
 svg:p=>artRelay4(p,devOf(p)),
 box:[-80,-44,600,442],pins:Object.assign({},...[1,2,3,4].map(k=>({['NO'+k]:[(k-1)*120,0],['COM'+k]:[(k-1)*120+40,0],['NC'+k]:[(k-1)*120+80,0]})),
  {GND:[340,360],IN1:[360,360],IN2:[380,360],IN3:[400,360],IN4:[420,360],VCC:[440,360],'JD-VCC':[480,220],VCC2:[480,240],GND2:[480,260]}),
 cat:'4-channel relay module (SRD-05VDC)',wk:'board-relay-4ch'});
function artRelay4(p,st){const u=p.id,jp=(p.attrs||{}).jumper!='off',run1=!!(M&&run);
 let s=a6defs(u)+a6board(u,-75,-40,mm6(75),mm6(55),'blue',6);
 for(const [x,y] of [[-47,-12],[487,-12],[-47,365],[487,365]])s+=a6hole(u,x,y,mm6(1.5),false);
 s+=a6trace('M40 30V60M160 30V60M280 30V60M400 30V60M360 350V330H300M380 350V310M410 350V300','#9cc6ff',.35,3);
 for(let k=0;k<4;k++){const x0=k*120,on=st.on[k]&&run1;
  // the terminal block (NO, COM, NC), the relay, and its parts: PC817, S8050, the flyback diode, the IN LED and its resistor
  s+=a6term(u,x0-20,-24,3,40,'blue','up');
  s+=`<rect x="${x0-18}" y="58" width="116" height="150" rx="3" fill="#000" opacity=".25" transform="translate(4 5)"/><rect x="${x0-18}" y="58" width="116" height="150" rx="3" fill="#1f5fd0"/><rect x="${x0-18}" y="58" width="116" height="10" rx="3" fill="#fff" opacity=".18"/>`
   +`<rect x="${x0-18}" y="198" width="116" height="10" fill="#000" opacity=".2"/>`
   +a7silk(x0+40,82,'SONGLE',10,'middle','#dce8ff')+a7silk(x0+40,100,'10A 250VAC 10A 125VAC',6,'middle','#dce8ff')+a7silk(x0+40,112,'10A 30VDC 10A 28VDC',6,'middle','#dce8ff')
   +a7silk(x0+40,134,'SRD-05VDC-SL-C',7.4,'middle','#eef4ff')+`<circle cx="${x0+40}" cy="168" r="9" fill="none" stroke="#dce8ff" stroke-opacity=".5" stroke-width="1.2"/>`
   +a7silk(x0+40,172,on?'ON':'',7,'middle','#9fffb0');
  s+=a6ic(u,x0-10,236,36,28,2,'PC817')+a6sot(u,x0+46,238,false,'J3Y')+a6res(u,x0+44,278,20,10,'102')+a6led(u,x0+10,282,18,10,'#ff3b30',st.ma[k]>0.08e-3&&run1)
   +`<rect x="${x0+76}" y="230" width="10" height="30" rx="1" fill="#2b2d31"/><rect x="${x0+76}" y="252" width="10" height="4" fill="#ccc"/>`+a7silk(x0+19,308,'IN'+(k+1),7,'middle','#dce8ff')}
 // the 6-pin header, the jumper header with its yellow jumper, the power LED, the silkscreen
 const hdr=['GND','IN1','IN2','IN3','IN4','VCC'];
 hdr.forEach((n,i)=>{s+=a6hdr(u,340+i*20,360)+a7silk(340+i*20,386,n,5.8,'middle','#eef4ff')});
 [['JD-VCC',220],['VCC',240],['GND',260]].forEach(([n,y])=>{s+=a6hdr(u,480,y)+a7silk(467,y+2.5,n,5.8,'end','#eef4ff')});
 if(jp)s+=`<rect x="471" y="211" width="18" height="38" rx="2" fill="#f3c316" stroke="#a88300"/><rect x="473" y="213" width="14" height="5" fill="#fff" opacity=".35"/>`;
 s+=a6led(u,462,300,18,10,'#ff3b30',run1&&st.vc>=2.5)+a7silk(471,322,'PWR',6,'middle','#dce8ff')
  +a7silk(-40,330,'4 Relay Module',11,'start','#eef4ff')+a7silk(110,352,'HW-316',8,'start','#cfe0ff');
 for(let k=0;k<4;k++)s+=a7silk(k*120+40,46,'NO  COM  NC',6,'middle','#dce8ff');
 if(st.burnt)s+=dmgTag(220,130,st.why);
 if(run1)s+=svState(p,220,-52,st.on.map((o,i)=>'K'+(i+1)+(o?' ON':' off')).join(' · '));
 return s}

// ---------- TB6612FNG dual H-bridge on SparkFun's breakout (red, 0.8 x 0.85 in; the user's photo), for two DC motors or one bipolar stepper
// CHECKED 23 Dec 2026 against the Toshiba TB6612FNG data sheet (2014-10-01 / 2026-05-13 editions):
//  - truth table: IN1 = IN2 = H -> short brake; IN1 = L, IN2 = H, PWM = H -> CCW (OUT1 L, OUT2 H); H, L, H -> CW (OUT1 H, OUT2 L); PWM = L with
//    one input high -> short brake; IN1 = IN2 = L -> stop (outputs off, high impedance); STBY = L -> standby (all outputs off).
//  - IN1, IN2, PWM and STBY have 200 k pull-downs inside: left open they read L, so STBY left open keeps the driver off.
//  - inputs: VIH at least 0.7 x VCC, VIL at most 0.3 x VCC (CMOS): with VCC = 5 V a 3.3 V pin is NOT a sure high. Power VCC from the logic's own 3.3 V.
//  - VCC 2.7-5.5 V (6 V absolute), VM 2.5-13.5 V (15 V absolute), 4.5 V or more for full current; output 1.2 A average per channel, 2 A peak
//    (20 ms, 20 % duty), 3.2 A single 10 ms pulse; Vsat(U+L) 0.5 V at 1 A (0.5 ohm in the bridge); PWM up to 100 kHz; thermal shutdown.
//  Assumed: 140 °C/W from junction to air on the small breakout (Toshiba: 0.78 W for the IC alone at 25 °C), shutdown at 175 °C and back at 155 °C.
const TB={ron:0.25,rth:140,tau:4,tsd:175,tsdOff:155};
function tbIn(p,pin,vcc){const n=g6vv(p.id+':'+pin);if(!n)return 0;if(n.v>=0.7*vcc-1e-6)return 1;if(n.v<=0.3*vcc+1e-6)return 0;return 0.5}
// worked out once per circuit state (ver): every PWM edge asks for it several times (the motors' voltages, the logic level of the outputs)
function tbState(p){const st=devOf(p);if(st.sv===ver&&st.so)return st.so;st.so=tbState0(p,st);st.sv=ver;return st.so}
function tbState0(p,st){const f=netf(),t=devNow();let c=st.sc;   // the supplies and the ground: kept for 20 ms of simulated time while the nets stay the same
 if(!c||c.f!==f||c.ver!==SUPED||t<c.t||t-c.t>0.02)c=st.sc={f,ver:SUPED,t,vm:supV(p,'VM','GND',true),vcc:supV(p,'VCC','GND',true),gnd:netHasGnd(f,p.id+':GND')};
 const vm=c.vm,vcc=c.vcc,on=!st.burnt&&!st.hot&&vcc>=2.7&&vm>=2.5;
 const ref=c.gnd||!['PWMA','AI1','AI2','STBY','BI1','BI2','PWMB'].some(n=>{const x=g6vv(p.id+':'+n);return!!(x&&x.gpio)});
 const sb=on&&ref&&tbIn(p,'STBY',vcc)===1,ch=(i1,i2,pw)=>{if(!sb)return[null,null];const a=tbIn(p,i1,vcc)===1,b=tbIn(p,i2,vcc)===1,w=tbIn(p,pw,vcc)===1;
  if(a&&b)return['L','L'];if(!a&&!b)return[null,null];if(!w)return['L','L'];return a?['H','L']:['L','H']};
 return{vm,vcc,on,sb,ref,A:ch('AI1','AI2','PWMA'),B:ch('BI1','BI2','PWMB')}}
const tbOut=(p,pin)=>{const o=tbState(p),st=devOf(p),m={AO1:o.A[0],AO2:o.A[1],BO1:o.B[0],BO2:o.B[1]}[pin];if(m==null)return null;const i=(pin[0]=='A'?st.ia:st.ib)||0;
 return m=='H'?Math.max(0,o.vm-i*TB.ron):i*TB.ron};
regSensor('tb6612',{name:'TB6612FNG motor driver',vmin:0,vmax:99,group:'Motors and actuators',pos:[320,300],attrs:{},
 state:()=>({ia:0,ib:0}),
 links:()=>[['GND','GND.2'],['GND','GND.3']],
 vout:(p,pin)=>/^[AB]O[12]$/.test(pin)?tbOut(p,pin):null,
 drive:(p,st,pin)=>{if(!/^[AB]O[12]$/.test(pin))return null;const v=tbOut(p,pin);return v==null?null:v>2.5?1:0},
 vhighPin:(p,pin)=>/^[AB]O/.test(pin)?supV(p,'VM','GND',true):null,
 tick(p,st,t){if(!M)return;if(st.tc!=null&&t>=st.tc&&t-st.tc<2e-3)return;st.tc=t;   // the checks, the motor current and the heat: every 2 ms is plenty (a 20 kHz PWM steps it 40 000 times a second)
  const o=tbState(p),f=netCache().f;
  if(o.vm>15.005)partFail(p,st,fmtV(o.vm)+' V on VM: the TB6612FNG takes at most 15 V (13.5 V operating). It is destroyed for this run.');
  else if(o.vm>13.5)mwarn(p,st,'vm',fmtV(o.vm)+' V on VM is above the 13.5 V operating limit (15 V absolute maximum).');
  if(o.vcc>6.005)partFail(p,st,fmtV(o.vcc)+' V on VCC: the logic supply takes at most 6 V (2.7-5.5 V operating). It is destroyed for this run.');
  const ins=['PWMA','AI1','AI2','STBY','BI1','BI2','PWMB'],drv=ins.some(n=>gpioOn(p.id+':'+n));
  if(drv&&!o.ref)mwarn(p,st,'gnd','the module GND is not joined to the board GND: the inputs have no common reference, so the motors do not respond.');
  if(drv&&o.vcc<2.7)mwarn(p,st,'vcc','no logic supply on VCC (2.7-5.5 V): the driver stays off. Wire VCC to the board\'s 3V3 (or 5V).');
  else if(drv&&o.vm<2.5)mwarn(p,st,'novm','no motor supply on VM (2.5-13.5 V, its − on GND): the outputs stay off.');
  if(drv&&o.vcc>=2.7){const mid=ins.filter(n=>tbIn(p,n,o.vcc)===0.5);if(mid.length)mwarn(p,st,'vih',mid.join(', ')+(mid.length>1?' are':' is')+' driven to '+fmtV(netVolt(p.id+':'+mid[0]).v)+' V, but with VCC at '+fmtV(o.vcc)+' V the TB6612FNG needs at least '+fmtV(0.7*o.vcc)+' V for a sure high (0.7 x VCC): it may read low. Power VCC from 3V3 when the board\'s pins are 3.3 V.');
   // asked to turn a motor (IN1 differs from IN2) while STBY stays low for more than 0.2 s: the classic forgotten STBY
   const want=[['AI1','AI2'],['BI1','BI2']].some(([a,b])=>tbIn(p,a,o.vcc)!==tbIn(p,b,o.vcc));
   if(o.on&&o.ref&&want&&tbIn(p,'STBY',o.vcc)!==1){if(st.req==null)st.req=t;else if(t-st.req>0.2)mwarn(p,st,'stby','STBY is low'+(netVolt(p.id+':STBY')?'':' (not connected: its 200 k pull-down holds it low)')+': the driver is in standby and both outputs stay off. Drive STBY high (or wire it to VCC).')}else st.req=null}
  // the motors' current on each channel, the chip's heat
  const ch={A:['AO1','AO2'],B:['BO1','BO2']},I={A:0,B:0};
  for(const q of parts)if(q.type=='dcmotor'||(I2CD[q.type]&&I2CD[q.type].dcm)){const dq=I2CD[q.type].dcm,m1=f(q.id+(dq?':M+':':M1')),m2=f(q.id+(dq?':M-':':M2'));
   for(const k in ch){const a=f(p.id+':'+ch[k][0]),b=f(p.id+':'+ch[k][1]);if((m1===a&&m2===b)||(m1===b&&m2===a))I[k]+=devOf(q).i||0}}
  st.ia=I.A;st.ib=I.B;
  for(const k in I){if(I[k]>3.2)mwarn(p,st,'pk'+k,'channel '+k+' draws about '+I[k].toFixed(1)+' A: above the TB6612FNG\'s 3.2 A single-pulse limit (1.2 A average). A real chip can be damaged: use a smaller motor or a bigger driver.');
   else if(I[k]>1.2)mwarn(p,st,'avg'+k,'channel '+k+' draws about '+I[k].toFixed(2)+' A: above the 1.2 A average rating. Short starts are fine; running like this the chip overheats and shuts down.')}
  const P=(I.A*I.A+I.B*I.B)*2*TB.ron;if(st.tj==null){st.tj=25;st.tt=t}const dt=t-st.tt;st.tt=t;
  if(dt>0){const tss=25+(st.pw||0)*TB.rth;st.tj=tss+(st.tj-tss)*Math.exp(-dt/TB.tau)}st.pw=P;
  if(!st.hot&&st.tj>=TB.tsd){st.hot=true;mwarn(p,st,'tsd','the TB6612FNG reached about '+TB.tsd+' °C ('+I.A.toFixed(2)+' A on A, '+I.B.toFixed(2)+' A on B): its thermal shutdown switched the outputs off. They come back when it cools, so the motors stop and start.');drvDirty()}
  else if(st.hot&&st.tj<=TB.tsdOff){st.hot=false;drvDirty()}},
 ins:()=>`<span>VM: the motor supply (2.5-13.5 V), its − on GND. VCC: the logic supply, 2.7-5.5 V: use 3V3 with a 3.3 V board (inputs need 0.7 x VCC). STBY high to run (open = standby). Per channel: IN1 high, IN2 low = CW; IN1 low, IN2 high = CCW; both high = brake; both low = stop (free); PWM sets the speed (up to 100 kHz).</span>`,
 svg:p=>artTB6612(p,M?tbState(p):{on:false,sb:false,A:[null,null],B:[null,null]}),
 box:[-16,-14,176,170],pins:{VM:[0,0],VCC:[0,20],GND:[0,40],AO1:[0,60],AO2:[0,80],BO2:[0,100],BO1:[0,120],'GND.2':[0,140],PWMA:[140,0],AI2:[140,20],AI1:[140,40],STBY:[140,60],BI1:[140,80],BI2:[140,100],PWMB:[140,120],'GND.3':[140,140]},
 cat:'TB6612FNG dual motor driver',wk:'board-tb6612fng'});
function artTB6612(p,o){const u=p.id,st=devOf(p),run1=!!(M&&run);
 let s=a6defs(u)+a6board(u,-10,-10,mm6(20.3),mm6(21.6),'sfred',4);
 const L=['VM','VCC','GND','A01','A02','B02','B01','GND'],R=['PWMA','AI2','AI1','STBY','BI1','BI2','PWMB','GND'];
 for(let i=0;i<8;i++){s+=a7pad(u,0,i*20,7.4)+a7pad(u,140,i*20,7.4)+a7silk(12,i*20+2.5,L[i],6.4,'start','#fff4ee')+a7silk(128,i*20+2.5,R[i],6.4,'end','#fff4ee')}
 // the SparkFun flame, the 10 uF tantalum on VM, the chip (SSOP-24) and its capacitors
 s+=`<path d="M38 -2c-4 6 2 9-2 14c6-2 9-7 6-13c-1 4-3 5-4 -1z" fill="#fff4ee" opacity=".9"/>`
  +`<rect x="52" y="-4" width="28" height="18" rx="1.5" fill="#1b1b1e"/><rect x="52" y="-4" width="6" height="18" fill="#c9a96a"/><rect x="74" y="-4" width="6" height="18" fill="#9b9b9b"/>`+a7silk(66,4,'10·20L',4.4,'middle','#dcdcdc')+a7silk(66,10,'J3',4.4,'middle','#dcdcdc')
  +a6cap(u,86,0,12,6)+a6cap(u,100,0,12,6)
  +a6ic(u,40,44,62,40,12,'TB6612FNG',o.on&&o.sb&&run1?'RUN':'',2.6)
  +a7silk(70,122,'MOTOR',9,'middle','#fff4ee')+a7silk(70,134,'DRIVER',9,'middle','#fff4ee');
 if(run1){const ar=c=>c[0]==null?'off':c[0]=='L'&&c[1]=='L'?'brake':c[0]=='H'?'CW':'CCW';s+=svState(p,70,-22,o.sb?'A '+ar(o.A)+' · B '+ar(o.B):o.on?'standby':'off')}
 if(st.burnt)s+=dmgTag(70,70,st.why);
 return s}

// ---------- MAX31856 thermocouple converter on the 7SEMI board (blue, the user's photo; the list said MAX31855, the photo shows this one), with a
// type K probe on its green terminal (T+ yellow, T- red, ANSI colours)
// CHECKED 23 Dec 2026 against the MAX31856 data sheet (Maxim 19-7534 Rev 0, now Analog Devices) and the NIST ITS-90 thermocouple polynomials:
//  - SPI modes 1 and 3, up to 5 MHz, CS low; the first byte is the address (bit 7 = 1 to write), then data; the address steps on and wraps after 0Fh.
//  - registers: 00h CR0 (7 CMODE auto, 6 1SHOT, 5:4 OCFAULT, 3 CJ off, 2 FAULT interrupt mode, 1 FAULTCLR, 0 50 Hz), 01h CR1 (6:4 averaging 1-16,
//    3:0 type: 0 B, 1 E, 2 J, 3 K, 4 N, 5 R, 6 S, 7 T), 02h MASK (FFh), 03h-08h fault thresholds (7Fh C0h 7Fh FFh 80h 00h), 09h CJ offset
//    (0.0625 °C), 0Ah-0Bh cold junction (0.015625 °C), 0Ch-0Eh linearized thermocouple temperature (19 bits, 0.0078125 °C), 0Fh fault status
//    (7 CJ range, 6 TC range, 5 CJ high, 4 CJ low, 3 TC high, 2 TC low, 1 over / under voltage, 0 open).
//  - conversion: a 1-shot or the first automatic one 143 ms at 60 Hz (169 ms at 50 Hz), the next automatic ones every 82 ms (98 ms), plus 33.3 ms
//    (40 ms) per extra averaged sample; DRDY goes low when a result is ready and high again when it is read; FAULT (open drain) goes low on an
//    unmasked fault; open-circuit detection only when OCFAULT is not 00 (in automatic mode every 16 conversions).
//  - cold-junction compensation: the chip measures its own temperature (the board's) and linearizes with the TABLE OF THE TYPE SET IN CR1, so a
//    probe of another type reads wrong. VDD 3.0-3.6 V (the board's regulator: VIN 3-5 V).
//  Assumed: the board's logic inputs take 3.3 V and 5 V logic; an open probe without open-circuit detection reads the top of the range (the bias
//  pulls the input up); no noise.
const TCP={
 K:[[-270,0,[0,0.394501280250E-01,0.236223735980E-04,-0.328589067840E-06,-0.499048287770E-08,-0.675090591730E-10,-0.574103274280E-12,-0.310888728940E-14,-0.104516093650E-16,-0.198892668780E-19,-0.163226974860E-22]],
  [0,1372,[-0.176004136860E-01,0.389212049750E-01,0.185587700320E-04,-0.994575928740E-07,0.318409457190E-09,-0.560728448890E-12,0.560750590590E-15,-0.320207200030E-18,0.971511471520E-22,-0.121047212750E-25]]],
 J:[[-210,760,[0,0.503811878150E-01,0.304758369300E-04,-0.856810657200E-07,0.132281952950E-09,-0.170529583370E-12,0.209480906970E-15,-0.125383953360E-18,0.156317256970E-22]],
  [760,1200,[0.296456256810E+03,-0.149761277860E+01,0.317871039240E-02,-0.318476867010E-05,0.157208190040E-08,-0.306913690560E-12]]],
 T:[[-270,0,[0,0.387481063640E-01,0.441944343470E-04,0.118443231050E-06,0.200329735540E-07,0.901380195590E-09,0.226511565930E-10,0.360711542050E-12,0.384939398830E-14,0.282135219250E-16,0.142515947790E-18,0.487686622860E-21,0.107955392700E-23,0.139450270620E-26,0.797951539270E-30]],
  [0,400,[0,0.387481063640E-01,0.332922278800E-04,0.206182434040E-06,-0.218822568460E-08,0.109968809280E-10,-0.308157587720E-13,0.454791352900E-16,-0.275129016730E-19]]],
 E:[[-270,0,[0,0.586655087080E-01,0.454109771240E-04,-0.779980486860E-06,-0.258001608430E-07,-0.594525830570E-09,-0.932140586670E-11,-0.102876055340E-12,-0.803701236210E-15,-0.439794973910E-17,-0.164147763550E-19,-0.396736195160E-22,-0.558273287210E-25,-0.346578420130E-28]],
  [0,1000,[0,0.586655087100E-01,0.450322755820E-04,0.289084072120E-07,-0.330568966520E-09,0.650244032700E-12,-0.191974955040E-15,-0.125366004970E-17,0.214892175690E-20,-0.143880417820E-23,0.359608994810E-27]]],
 N:[[-270,0,[0,0.261591059620E-01,0.109574842280E-04,-0.938411115540E-07,-0.464120397590E-10,-0.263033577160E-11,-0.226534380030E-13,-0.760893007910E-16,-0.934196678350E-19]],
  [0,1300,[0,0.259293946010E-01,0.157101418800E-04,0.438256272370E-07,-0.252611697940E-09,0.643118193390E-12,-0.100634715190E-14,0.997453389920E-18,-0.608632456070E-21,0.208492293390E-24,-0.306821961510E-28]]],
 R:[[-50,1064.18,[0,5.28961729765E-03,1.39166589782E-05,-2.38855693017E-08,3.56916001063E-11,-4.62347666298E-14,5.00777441034E-17,-3.73105886191E-20,1.57716482367E-23,-2.81038625251E-27]]],
 S:[[-50,1064.18,[0,5.40313308631E-03,1.25934289740E-05,-2.32477968689E-08,3.22028823036E-11,-3.31465196389E-14,2.55744251786E-17,-1.25068871393E-20,2.71443176145E-24]]],
 B:[[0,630.615,[0,-2.4650818346E-04,5.9040421171E-06,-1.3257931636E-09,1.5668291901E-12,-1.6944529240E-15,6.2290347094E-19]],
  [630.615,1820,[-3.8938168621E+00,2.8571747470E-02,-8.4885104785E-05,1.5785280164E-07,-1.6835344864E-10,1.1109794013E-13,-4.4515431033E-17,9.8975640821E-21,-9.3791330289E-25]]]};
const TC_TYPES=['B','E','J','K','N','R','S','T'],TC_RANGE={B:[250,1820],E:[-200,1000],J:[-210,1200],K:[-200,1372],N:[-200,1300],R:[-50,1768],S:[-50,1768],T:[-200,400]};
// EMF in mV of a type at t °C (NIST ITS-90); outside a polynomial's range the nearest range is used
function tcEmf(ty,t){const R=TCP[ty];let seg=R.find(([lo,hi])=>t>=lo&&t<=hi)||(t<R[0][0]?R[0]:R[R.length-1]),c=seg[2],v=0,x=1;for(const k of c){v+=k*x;x*=t}
 if(ty==='K'&&t>=0)v+=0.1185976*Math.exp(-0.1183432e-3*(t-126.9686)**2);return v}
// temperature of a type from an EMF (the chip's linearization): the forward polynomial solved by bisection over the type's range
function tcTemp(ty,mv){let [lo,hi]=[TCP[ty][0][0],TCP[ty][TCP[ty].length-1][1]];if(ty==='R'||ty==='S')hi=1768;if(mv<=tcEmf(ty,lo))return lo;if(mv>=tcEmf(ty,hi))return hi;
 for(let i=0;i<60;i++){const m=(lo+hi)/2;if(tcEmf(ty,m)<mv)lo=m;else hi=m}return(lo+hi)/2}
// the probe's hot end: in the heater's block when the circuit has a heater (src auto), else the temperature set in the inspector
function tcHot(p){const a=p.attrs||{};if(a.src!='slider'){const h=parts.find(t=>t.type=='heater');if(h){const s=devOf(h);return s.T==null?sv(h,'ambient',25):s.T}}return sv(p,'temperature',25)}
const s16=v=>v&0x8000?v-0x10000:v,s8=v=>v&0x80?v-0x100:v;
function tcConvert(p,st){const r=st.r,a=p.attrs||{},amb=sv(p,'ambient',25),probe=a.tc||'K',tyc=r[1]&15,ty=TC_TYPES[tyc];
 if(tyc>7){mwarn(p,st,'vmode','CR1 selects a voltage mode (type '+tyc+'): this board has a thermocouple on it; set the type to K (03h) for the probe.')}
 const cjUsed=(r[0]&0x08?s16((r[0x0A]<<8)|r[0x0B])/256:amb)+s8(r[9])/16;   // CJ off: the value written into 0Ah-0Bh is used
 let f=0,T;const th=tcHot(p),open=a.probe==='open';
 if(open){if(r[0]&0x30){f|=0x01;T=st.lt??cjUsed}else{T=ty?TC_RANGE[ty][1]:0;f|=0x40}}
 else{const mv=tcEmf(probe,th)-tcEmf(probe,amb);T=ty?tcTemp(ty,mv+tcEmf(ty,cjUsed)):0;const rg=ty&&TC_RANGE[ty];if(rg&&(T<rg[0]||T>rg[1]))f|=0x40}
 if(cjUsed<-55||cjUsed>125)f|=0x80;
 const thi=s16((r[5]<<8)|r[6])/16,tlo=s16((r[7]<<8)|r[8])/16;if(T>thi)f|=0x08;if(T<tlo)f|=0x04;if(cjUsed>s8(r[3]))f|=0x20;if(cjUsed<s8(r[4]))f|=0x10;
 st.lt=T;const v=Math.round(clamp(T,-2048,2047.99)*128)&0x7FFFF;r[0x0C]=(v>>11)&0xFF;r[0x0D]=(v>>3)&0xFF;r[0x0E]=(v<<5)&0xE0;
 if(!(r[0]&0x08)){const c=Math.round(clamp(cjUsed,-128,127.98)*64)&0x3FFF;r[0x0A]=(c>>6)&0xFF;r[0x0B]=(c<<2)&0xFC}
 r[0x0F]=(r[0]&0x04)?(r[0x0F]|f):f;st.drdy=0;st.convs++;drvDirty()}
function tcSched(p,st,first){const r=st.r,tok=++st.ctok;if(!M)return;const hz50=r[0]&1,n=1<<Math.min(4,(r[1]>>4)&7),extra=(n-1)*(hz50?40:33.33);
 if(r[0]&0x80){const go=(k)=>{if(st.ctok!==tok)return;tcConvert(p,st);sAt(((hz50?98:82)+extra)*1000,()=>go(k+1))};sAt(((hz50?169:143)+extra)*1000,()=>go(1))}}
regSpi('max31856',{name:'MAX31856 thermocouple board',vmin:3.0,vmax:5.5,vabs:6.5,vccPin:'VIN',group:'Sensors',pos:[320,300],drives:1,
 attrs:{src:'auto',temperature:'25',ambient:'25',tc:'K',probe:'ok'},
 spi:{sck:'SCK',mosi:'SDI',miso:'SDO',cs:'CS',csActive:0,modes:[1,3],maxHz:()=>5e6},
 state:()=>({r:Uint8Array.from([0,3,0xFF,0x7F,0xC0,0x7F,0xFF,0x80,0,0,0,0,0,0,0,0]),drdy:1,ctok:0,tok:0,sp:null,convs:0,lt:null}),
 derived:1,rail:(p,pin)=>pin=='3V3'&&devPower(p).on?3.3:0,railNeg:()=>'GND',
 csOn(p,st){st.sp={n:0,adr:0,wr:false}},csOff(p,st){st.sp=null},
 reply(p,st,o){const s=st.sp;if(!s||s.n==0||s.wr)return null;return st.r[s.adr&15]},
 recv(p,st,w,o){const s=st.sp;if(!s)return;
  if(s.n++==0){s.adr=w&0x0F;s.wr=!!(w&0x80);if((w&0x70)&&!(w&0x80))mwarn(p,st,'adr','address byte '+hex2(w)+'h: the registers are 00h-0Fh (read) and 80h-8Fh (write).');return}
  const a=s.adr;
  if(s.wr){if(a==0){const was=st.r[0];let v=w;if(v&0x02){st.r[0x0F]=0;v&=~0x02;drvDirty()}
    // 1SHOT (normally-off mode): one conversion; the bit reads 1 until the conversion is done, then clears itself (data sheet: CR0 bit 6)
    if((v&0x40)&&!(v&0x80)){const tok=++st.tok,hz50=v&1,n=1<<Math.min(4,(st.r[1]>>4)&7);sAt(((hz50?169:143)+(n-1)*(hz50?40:33.33))*1000,()=>{if(st.tok!==tok)return;tcConvert(p,st);st.r[0]&=~0x40})}
    st.r[0]=(v&0x80)?v&~0x40:v;if((v&0x80)!==(was&0x80)||!(v&0x80))tcSched(p,st,true)}
   else if(a<0x0C&&!(a>=0x0A&&!(st.r[0]&0x08)))st.r[a]=w;   // 0Ah-0Bh only while the CJ sensor is off; 0Ch-0Fh read-only
   s.adr=(a+1)&15}
  else{if(a>=0x0C&&a<=0x0E&&st.drdy==0){st.drdy=1;drvDirty()}s.adr=(a+1)&15}},
 drive:(p,st,pin)=>{if(!devPower(p).on)return null;if(pin=='DRDY')return st.drdy;if(pin=='FLT'){const m=st.r[2],f=st.r[0x0F];return(f&0xC0)||(f&~m&0x3F)?0:null}return null},   // FAULT: open drain
 ins:p=>`<span>probe in</span>${svSel(p,'src',[['auto','the heater block (if there is a heater)'],['slider','the temperature below']],'auto')}`+numIn(p,'temperature','temperature',-200,1300,0.5,25,'°C')+numIn(p,'ambient','board (cold junction)',-40,85,0.5,25,'°C')
  +`<span>probe type</span>${svSel(p,'tc',TC_TYPES.map(t=>[t,'type '+t]),'K')}<span>probe</span>${svSel(p,'probe',[['ok','connected'],['open','broken (open)']],'ok')}`
  +`<span>SPI mode 1 or 3, up to 5 MHz, CS low. Write 81h = 03h (type K, 1 sample) and 80h = 80h (automatic conversions; + 10h for open-probe detection, + 01h for 50 Hz). Read 0Ch-0Eh: T = (0Ch × 65536 + 0Dh × 256 + 0Eh) ÷ 32 × 0.0078125 °C (signed). DRDY goes low with each new result (every 82 ms), FLT low on a fault: read 0Fh. VIN 3-5 V; 3V3 is the board's regulator output.</span>`,
 svg:(p,pw)=>{const st=devOf(p),u=p.id,a=p.attrs||{},T=tcHot(p),inHeat=a.src!='slider'&&parts.some(t=>t.type=='heater'),W=mm6(25),x0=-18,y0=-W+22;
  // the 25 x 25 mm board: the 9 pads along the bottom edge, the green 2-way terminal at the top right with the probe's yellow / red leads,
  // the TSSOP-14 converter, the regulator, two mounting holes, 7SEMI on the silkscreen
  let s=a6defs(u)+a6board(u,x0,y0,W,W,'wblue',10)+a6hole(u,x0+30,y0+66,mm6(1.4),false)+a6hole(u,x0+W-28,y0+W-58,mm6(1.4),false);
  const L=['VIN','3V3','GND','SCK','SDO','SDI','CS','FLT','DRDY'];
  for(let i=0;i<9;i++)s+=a7pad(u,i*20,0,7)+a7silk(i*20,-12,L[i],5.6,'middle','#f2f6ff');
  s+=a7silk(x0+16,y0+20,'7SEMI',8.5,'start','#f2f6ff')+a7silk(x0+16,y0+32,'MAX31856',7.5,'start','#f2f6ff')
   +a6term(u,x0+W-84,y0+6,2,40,'green','up')+a7silk(x0+W-64,y0+86,'T+',6,'middle','#f2f6ff')+a7silk(x0+W-24,y0+86,'T-',6,'middle','#f2f6ff')
   +a6sot(u,4,y0+96,false,'')+a6cap(u,32,y0+98,12,6)+a6ic(u,62,y0+96,50,34,7,'31856','',2.4)+a6res(u,120,y0+96,14,7,'0R')+a6res(u,120,y0+112,14,7,'0R')+a6cap(u,52,y0+142,12,6)+a6cap(u,70,y0+142,12,6);
  // the probe: two leads up to a stainless sheath
  const px=x0+W-64,py=y0;s+=['#f2c218','#d42a2a'].map((c,i)=>`<path d="M${px+i*40} ${py+6}C${px+i*40} ${py-30} ${px+10+i*8} ${py-34} ${px+10+i*8} ${py-60}" fill="none" stroke="#222" stroke-width="3.6"/><path d="M${px+i*40} ${py+6}C${px+i*40} ${py-30} ${px+10+i*8} ${py-34} ${px+10+i*8} ${py-60}" fill="none" stroke="${c}" stroke-width="2.4"/>`).join('')
   +`<rect x="${px+2}" y="${py-72}" width="30" height="14" rx="3" fill="#f2c218" stroke="#a88300"/><rect x="${px+8}" y="${py-150}" width="18" height="80" rx="8" fill="url(#a7metal${u})" stroke="#70777e"/>`
   +svTxt(px+17,py-156,'type '+(a.tc||'K'),'#8b9299',5.4)+(inHeat?svTxt(px+17,py-164,'in the heater block','#e8833a',4.8):'');
  if(run&&M&&pw&&pw.on){const r=st.r,v=((r[0x0C]<<16|r[0x0D]<<8|r[0x0E])>>5),t=(v&0x40000?v-0x80000:v)/128;s+=svState(p,80,y0-22,T.toFixed(1)+' °C at the probe'+(st.convs?' · reads '+t.toFixed(1):''))}
  if(st.burnt)s+=dmgTag(80,y0+100,st.why);
  return s},
 box:[-22,-340,210,366],pins:{VIN:[0,0],'3V3':[20,0],GND:[40,0],SCK:[60,0],SDO:[80,0],SDI:[100,0],CS:[120,0],FLT:[140,0],DRDY:[160,0]},
 cat:'MAX31856 thermocouple board + type K probe',wk:'board-max31856'});
