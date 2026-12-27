// ===== Parts group 6 (20 Dec 2026), second file: identification, sensing and I/O.
//   access: R307 fingerprint module (UART), GM65 barcode / QR scanner (UART);
//   air and mains: MH-Z19C CO2 sensor (UART + PWM), AC zero-cross detector board (BM1Z102FJ), DIN-rail energy meter / protector with S0 pulses;
//   I/O: MCP23017 16-bit I/O expander (Waveshare board, I2C), WS2812B addressable LED strip.
// Drawn after the user's photos (no maker logos), at real size (1 mm = 7.874 px: the 2.54 mm header pitch is 20 px; one scale for width and height).
// Each part says at its top what was checked against which document and what is assumed.

// ================= access =================
// ---------- R307 optical fingerprint module (the user's photos: the black block with its glass prism, the PCB at the back with the AS606 chip and the
// 6-way connector, the 6-wire cable). 44.1 x 23.5 mm side, drawn 1:1. Wires: 5V, GND, TXD, RXD, TOUCH, 3.3V (touch-sensing supply).
// CHECKED 20 Dec 2026 against the R307 Fingerprint Module User Manual (Hangzhou Grow): supply 4.2-6 V (50 mA); UART 57600 baud (N = 6, 9600 x N,
//   N = 1-12), 8N1; packets EF01h, 4-byte address (FFFFFFFFh), PID (01h command, 02h data, 07h answer, 08h last data), length (contents + 2), contents,
//   checksum = the sum of PID, length and contents (2 bytes, overflow dropped); 200 ms after power-up before it takes commands; ImageBuffer, CharBuffer 1
//   and 2; library of up to 1000 templates (numbered from 0); confirmation codes 00h ok, 01h receive error, 02h no finger, 06h / 07h image too
//   disordered / too few points, 08h no match, 09h not found, 0Ah merge failed, 0Bh page out of range, 0Ch template empty / invalid, 10h / 11h delete /
//   clear failed, 13h wrong password, 15h no valid image, 18h flash error, 1Ah invalid register, 1Ch wrong notepad page; instructions GenImg 01h,
//   Img2Tz 02h, Match 03h (score), Search 04h (buffer, start, count: page, score), RegModel 05h, Store 06h, LoadChar 07h, DeletChar 0Ch, Empty 0Dh,
//   SetSysPara 0Eh (4 baud, 5 security level, 6 packet size), ReadSysPara 0Fh (16 bytes: status, 0009h, library size, level, address, packet size,
//   baud N), SetPwd 12h, VfyPwd 13h, GetRandomCode 14h, SetAdder 15h, WriteNotepad 18h / ReadNotepad 19h (16 pages x 32 bytes), TempleteNum 1Dh,
//   GR_AutoSearch 32h, GR_Identify 34h; TOUCH is low while a finger is on the glass (supplied from the 3.3V wire, 3.3-5 V).
//   Assumed: the times (GenImg 250 ms, Img2Tz 100 ms, Search 150 ms, Store 50 ms, others 20 ms); scores 160-230 for the same finger; the fingers are
//   chosen in the inspector (finger 1-5, or a smudged press that gives 06h); the data-packet commands (UpImage, DownImage, UpChar, DownChar) are not
//   modelled (warned); the library and notepad are kept between runs (in the module's flash).
const FPMEM={};
const fpMem=p=>FPMEM[p.id]||(FPMEM[p.id]={lib:{},note:Array.from({length:16},()=>Array(32).fill(0)),pwd:0,addr:0xFFFFFFFF,lvl:3,pk:2,n:6});
const FPT={1:0.25,2:0.1,4:0.15,6:0.05,0x34:0.4,0x32:0.4};
function fpSend(p,st,pid,data,delay){const m=fpMem(p),a=m.addr>>>0,len=data.length+2,b=[0xEF,0x01,(a>>>24)&255,(a>>16)&255,(a>>8)&255,a&255,pid,len>>8,len&255,...data];
 let s=0;for(let i=6;i<b.length;i++)s+=b[i];b.push((s>>8)&255,s&255);sAt((delay||0.02)*1e6,()=>{st.tx++;partSerial(p,st,'TXD',b,9600*m.n)})}
const fpFinger=p=>{const f=(p.attrs||{}).finger||'none';return f=='none'?null:f};
function fpCmd(p,st,c,d){const m=fpMem(p),ok=(x,more,dl)=>fpSend(p,st,7,[x,...(more||[])],dl??FPT[c]);const u16=i=>(d[i]<<8)|d[i+1],buf=i=>d[i]==1?1:2;
 const cap=1000,score=f=>160+((+f.slice(-1)||1)*13)%70;
 switch(c){
  case 0x01:{const f=fpFinger(p);if(!f)return ok(2);st.img=f;return ok(0)}
  case 0x02:{if(!st.img)return ok(0x15);if((p.attrs||{}).press=='smudged')return ok(6);st.cb[buf(0)]=st.img;return ok(0)}
  case 0x03:{const a=st.cb[1],b=st.cb[2];if(!a||!b)return ok(8,[0,0]);return a==b?ok(0,[0,score(a)]):ok(8,[0,0])}
  case 0x04:case 0x1B:{const f=st.cb[buf(0)],s0=u16(1),n=u16(3);if(!f)return ok(9,[0,0,0,0]);for(let i=s0;i<Math.min(cap,s0+n);i++)if(m.lib[i]==f)return ok(0,[i>>8,i&255,0,score(f)]);return ok(9,[0,0,0,0])}
  case 0x05:{const a=st.cb[1],b=st.cb[2];if(!a||!b||a!=b)return ok(0x0A);st.cb[1]=st.cb[2]=a;return ok(0)}
  case 0x06:{const f=st.cb[buf(0)],pg=u16(1);if(pg>=cap)return ok(0x0B);if(!f)return ok(0x0C);m.lib[pg]=f;return ok(0)}
  case 0x07:{const pg=u16(1);if(pg>=cap)return ok(0x0B);if(!m.lib[pg])return ok(0x0C);st.cb[buf(0)]=m.lib[pg];return ok(0)}
  case 0x0C:{const pg=u16(0),n=u16(2);if(pg+n>cap)return ok(0x10);for(let i=pg;i<pg+n;i++)delete m.lib[i];return ok(0)}
  case 0x0D:m.lib={};return ok(0);
  case 0x0E:{const k=d[0],v=d[1];if(k==4&&v>=1&&v<=12){ok(0);sAt(30000,()=>{m.n=v});return}if(k==5&&v>=1&&v<=5){m.lvl=v;return ok(0)}if(k==6&&v<=3){m.pk=v;return ok(0)}return ok(0x1A)}
  case 0x0F:{const a=m.addr>>>0;return ok(0,[0,0,0,9,cap>>8,cap&255,0,m.lvl,(a>>>24)&255,(a>>16)&255,(a>>8)&255,a&255,0,m.pk,0,m.n])}
  case 0x12:m.pwd=((d[0]<<24)|(d[1]<<16)|(d[2]<<8)|d[3])>>>0;return ok(0);
  case 0x13:return ok((((d[0]<<24)|(d[1]<<16)|(d[2]<<8)|d[3])>>>0)===m.pwd?0:0x13);
  case 0x14:{const r=(st.tx*2654435761+0x5A5A)>>>0;return ok(0,[(r>>>24)&255,(r>>16)&255,(r>>8)&255,r&255])}
  case 0x15:{ok(0);m.addr=((d[0]<<24)|(d[1]<<16)|(d[2]<<8)|d[3])>>>0;return}
  case 0x17:return ok(0);
  case 0x18:{if(d[0]>15)return ok(0x1C);m.note[d[0]]=d.slice(1,33).concat(Array(32).fill(0)).slice(0,32);return ok(0)}
  case 0x19:{if(d[0]>15)return ok(0x1C);return ok(0,m.note[d[0]])}
  case 0x1D:{const n=Object.keys(m.lib).length;return ok(0,[n>>8,n&255])}
  case 0x34:case 0x32:{const f=fpFinger(p);if(!f)return ok(2,[0,0,0,0]);if((p.attrs||{}).press=='smudged')return ok(6,[0,0,0,0]);for(let i=0;i<cap;i++)if(m.lib[i]==f)return ok(0,[i>>8,i&255,0,score(f)]);return ok(9,[0,0,0,0])}
  case 0x08:case 0x09:case 0x0A:case 0x0B:mwarn(p,st,'data','instruction '+hex2(c)+'h moves data packets (image or template upload / download): not modelled here, no answer.');return;
  default:return ok(1)}}
function fpRx(p,st,v){const r=st.rx;r.push(v);if(r.length==1&&v!=0xEF){r.length=0;return}if(r.length==2&&v!=0x01){r.length=0;if(v==0xEF)r.push(v);return}if(r.length<9)return;
 const len=(r[7]<<8)|r[8];if(r.length<9+len)return;const b=r.splice(0,9+len),m=fpMem(p),a=((b[2]<<24)|(b[3]<<16)|(b[4]<<8)|b[5])>>>0;
 if(a!==(m.addr>>>0))return;let s=0;for(let i=6;i<b.length-2;i++)s+=b[i];if(((b[b.length-2]<<8)|b[b.length-1])!==(s&0xFFFF)){mwarn(p,st,'sum','a packet with a wrong checksum (the sum of PID, length and contents): the module answers 01h (receive error).');fpSend(p,st,7,[1]);return}
 if(b[6]!=1)return;if(simNow()<st.on0+0.2){mwarn(p,st,'init','a command '+((simNow()-st.on0)*1000).toFixed(0)+' ms after power-up: the module needs about 200 ms to start, so it is ignored.');return}
 st.cmds++;fpCmd(p,st,b[9],b.slice(10,b.length-2))}
const fpV=p=>g6sup(p,'5V','GND');
regSensor('r307',{name:'R307 fingerprint module',vmin:0,vmax:99,evt:1,group:'Sensors',pos:[360,200],serPin:'RXD',vhigh:3.3,rhigh:100,
 attrs:{finger:'none',press:'good'},
 state:()=>({on0:null,rx:[],img:null,cb:{1:null,2:null},tx:0,cmds:0}),
 serOn:p=>fpV(p)>=4.2,serBaud:p=>9600*fpMem(p).n,serFmt:()=>'8N1',
 serIn(p,st,v,bad){if(bad){st.rx=[];return}fpRx(p,st,v)},
 tick(p,st,t){const v=fpV(p);if(v>6.5)partFail(p,st,fmtV(v)+' V on 5V: the module takes 4.2-6 V; it is destroyed.');
  if(v>=4.2&&!st.burnt){if(st.on0==null){st.on0=t;st.img=null;st.cb={1:null,2:null}}}else{st.on0=null}
  if(v>0&&v<4.2)mwarn(p,st,'v','its 5V wire gets '+fmtV(v)+' V: the module needs 4.2-6 V (the 3.3V wire only feeds the touch sensing).')},
 drive:(p,st,pin)=>{if(pin=='TXD')return fpV(p)>=4.2&&!st.burnt?1:null;if(pin=='TOUCH'){const t=g6sup(p,'3V3','GND');return t>=3?(fpFinger(p)?0:1):null}return null},
 act(p,st,a){const at=p.attrs||(p.attrs={});if(a=='lift')at.finger='none';else if(a=='clear'){fpMem(p).lib={};log(p.id+' (R307): library cleared')}ver++;if(M&&M.setPin)M.setPin();rdraw()},
 ins:p=>{const m=fpMem(p),L=Object.keys(m.lib);return `<span>finger on the glass</span>${svSel(p,'finger',[['none','none'],['finger 1','finger 1'],['finger 2','finger 2'],['finger 3','finger 3'],['finger 4','finger 4'],['finger 5','finger 5']],'none')}<button data-sact="lift" class="tb" style="padding:4px 10px">Lift the finger</button>`
  +`<span>press</span>${svSel(p,'press',[['good','good'],['smudged','smudged (too disordered: 06h)']],'good')}`
  +`<span>library: ${L.length?L.map(k=>'#'+k+' = '+m.lib[k]).join(', '):'empty'}</span><button data-sact="clear" class="tb" style="padding:4px 10px">Clear the library</button>`
  +`<span>5V (4.2-6 V) and GND; TXD to the board's RX, RXD to its TX, 57600 baud 8N1; TOUCH (low = finger) needs 3.3 V on the 3.3V wire. Packets: EF 01, address FF FF FF FF, PID 01, length, instruction, parameters, checksum. Enrol: GenImg, Img2Tz 1, GenImg, Img2Tz 2, RegModel, Store 1 page. Find: GenImg, Img2Tz 1, Search 1 0 1000.</span>`},
 svg:(p,pw)=>{const st=devOf(p),u=p.id,on=fpV(p)>=4.2&&!st.burnt,f=fpFinger(p);
  // the module standing, seen from the front and above as in the photo: 20 mm wide (157 px), 44.1 mm high (347 px); the head with the finger window
  // (the prism's glass in a recess) and its bevelled side, the seam, the body, the board's edge at the bottom; the 6-wire cable from the back
  const fx=176,fw=mm6(20),fh=mm6(44.1),fy=-380,dx=56,dy=-64,hh=168,W=[['#d72d2d','5V'],['#1d1d1f','GND'],['#e8c21e','TXD'],['#f2f2ee','RXD'],['#2a9a3e','TOUCH'],['#2f6fd6','3V3']];
  const q=(pts,fill,extra)=>`<path d="M${pts.map(p=>p.map(v=>(+v).toFixed(1)).join(' ')).join('L')}Z" fill="${fill}"${extra||''}/>`;
  let s=a6defs(u)+`<defs><linearGradient id="fpf${u}" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#26282c"/><stop offset=".5" stop-color="#1b1c1f"/><stop offset="1" stop-color="#111214"/></linearGradient>`
   +`<linearGradient id="fpg${u}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${on?'#7c62d8':'#4a4f58'}"/><stop offset=".55" stop-color="${on?'#2b1f63':'#191b20'}"/><stop offset="1" stop-color="${on?'#140e30':'#0b0c0f'}"/></linearGradient></defs>`
   +`<ellipse cx="${fx+fw/2+30}" cy="${fy+fh+8}" rx="140" ry="12" fill="#000" opacity=".16"/>`
   // the cable, behind the block, from its back down to the plug
   +W.map(([c,n],i)=>a6wire(`M${fx+fw*.4+dx+i*5} ${fy+hh+40+dy}C${fx-60+i*4} ${fy+hh+60} ${-40+i*8} -150 ${i*20} -16`,c,3.2)).join('')
   // right side (with the head's bevel), top face, front face
   +q([[fx+fw,fy],[fx+fw+dx,fy+dy],[fx+fw+dx,fy+fh+dy],[fx+fw,fy+fh]],'#0e0f11')
   +q([[fx+fw,fy+10],[fx+fw+dx,fy+dy+10],[fx+fw+dx,fy+dy+hh-20],[fx+fw,fy+hh-8]],'#26282d')
   +q([[fx+fw,fy],[fx+fw+dx,fy+dy],[fx+fw+dx,fy+dy+12],[fx+fw,fy+12]],'#3a3d43')
   +q([[fx,fy],[fx+dx,fy+dy],[fx+fw+dx,fy+dy],[fx+fw,fy]],'#2e3035')
   // the finger window: a notch open to the top and the front, its walls, the glass sloping back into the head
   +q([[fx+16,fy],[fx+dx*.55+16,fy+dy*.55],[fx+fw+dx*.55-18,fy+dy*.55],[fx+fw-18,fy]],'#08090a')
   +`<rect x="${fx}" y="${fy}" width="${fw}" height="${hh}" fill="url(#fpf${u})"/><rect x="${fx}" y="${fy}" width="${fw}" height="4" fill="#fff" opacity=".1"/>`
   +`<rect x="${fx+16}" y="${fy}" width="${fw-34}" height="${hh-46}" fill="#060708"/>`
   +q([[fx+16,fy],[fx+fw-18,fy],[fx+fw-26,fy+10],[fx+24,fy+10]],'#2a2c31')
   +`<rect x="${fx+24}" y="${fy+10}" width="${fw-50}" height="${hh-64}" rx="2" fill="url(#fpg${u})"/>`+(on?`<rect x="${fx+24}" y="${fy+10}" width="${fw-50}" height="${hh-64}" rx="2" fill="#8f6cff" opacity=".18"/>`:'')
   +q([[fx+30,fy+12],[fx+58,fy+12],[fx+40,fy+hh-58],[fx+28,fy+hh-58]],'#fff',' opacity=".08"')
   +(f?`<g opacity=".85" transform="translate(${fx+fw/2-4} ${fy+hh/2-26})">`+Array.from({length:7},(_,i)=>`<ellipse cx="0" cy="0" rx="${5+i*6.5}" ry="${7+i*7}" fill="none" stroke="#f0d0bf" stroke-width="1.8"/>`).join('')+`</g>`:'')
   +`<rect x="${fx+16}" y="${fy+hh-46}" width="${fw-34}" height="8" fill="#2e3035"/>`
   +`<rect x="${fx}" y="${fy+hh}" width="${fw}" height="7" fill="#050506"/>`
   +`<rect x="${fx}" y="${fy+hh+7}" width="${fw}" height="${fh-hh-17}" fill="url(#fpf${u})"/><rect x="${fx}" y="${fy+hh+7}" width="${fw}" height="3" fill="#fff" opacity=".08"/>`
   +`<rect x="${fx}" y="${fy+fh-10}" width="${fw}" height="10" fill="#8f949a"/><rect x="${fx}" y="${fy+fh-10}" width="${fw}" height="2" fill="#c9ccd1"/>`
   +q([[fx+fw,fy+fh-10],[fx+fw+dx,fy+fh+dy-10],[fx+fw+dx,fy+fh+dy],[fx+fw,fy+fh]],'#6e7379')
   +`<text x="${fx+fw/2}" y="${fy+hh+70}" fill="#3a3d43" font-size="12" text-anchor="middle" font-family="Arial, sans-serif" font-weight="700">R307</text>`;
  s+=`<rect x="-10" y="-18" width="120" height="16" rx="2" fill="url(#a6wh${u})" stroke="#b9bcb4"/>`+W.map((w,i)=>`<rect x="${i*20-2.5}" y="-13" width="5" height="7" fill="url(#a6au${u})"/>`).join('')
   +W.map(([c,n],i)=>upright(p,i*20,10,svTag(i*20,10,n,'middle'))).join('');
  return s+(run&&M&&on?svState(p,fx+fw/2+dx/2,fy+dy-16,f?f+' on the glass':'no finger'):'')},
 box:[-34,-470,440,486],pins:{'5V':[0,0],GND:[20,0],TXD:[40,0],RXD:[60,0],TOUCH:[80,0],'3V3':[100,0]},cat:'R307 fingerprint module (UART 57600)',wk:'board-r307'});

// ---------- GM65 barcode / QR code reader (the user's photos: the black board with the scan engine and its lens, the flex cable, the buzzer, the
// button and two white connectors; one with the USB cable and the TTL wires). 46.8 x 27.5 mm, drawn 1:1. TTL connector: 5V, TX, RX, GND.
// CHECKED 20 Dec 2026 against the GM65 Bar Code Reader Module User Manual (Hangzhou Grow, V1.7, Robu's copy): 4.2-6 V, 160 mA reading, 30 mA standby;
//   UART 9600 8N1 (TTL); modes in zone byte 0000h bits 1-0: 00 manual (the key), 01 command triggered, 10 continuous, 11 induction; the command trigger
//   7E 00 08 01 00 02 01 AB CD (zone 0002h bit 0 = 1) answered 02 00 00 01 00 33 31, then it reads until a code is decoded or the single-read time
//   (5 s) ends; write zone bits 7E 00 08 len address(2) data CRC(2), read 7E 00 07 01 address(2) count CRC, save to flash 7E 00 09 01 00 00 00 DE C8,
//   all answered 02 00 00 len data CRC; CRC-CCITT (polynomial 1021h, start 0) over the bytes after 7E 00, or AB CD to skip it; a frame with a wrong
//   CRC, an unknown command or one cut short (400 ms) gets no answer; output: the code's data as it is (no prefix, no CR / LF suffix by default; zone
//   0060h bit 0 adds the tail, bits 6-5 choose CR, CR LF or TAB); continuous mode: 1.0 s between reads (zone 0005h); good-read beep (zone 000Eh).
//   Assumed: manual mode is the default (the manual says both "continuous" and "manual" in different places); zone 0000h = D4h (manual, sound on,
//   standard lights), other zone bytes 00h; the code in front of it is set in the inspector; decoding takes 150 ms; continuous mode reads a code that
//   stays in front again every second.
const GMMEM={};
const gmZone=p=>GMMEM[p.id]||(GMMEM[p.id]=(()=>{const z=new Uint8Array(256);z[0]=0xD4;z[5]=10;z[0x0B]=60;z[0x0E]=0x04;return z})());
const gmCrc=b=>{let c=0;for(const x of b){c^=x<<8;for(let i=0;i<8;i++)c=c&0x8000?((c<<1)^0x1021)&0xFFFF:(c<<1)&0xFFFF}return c};
const gmV=p=>g6sup(p,'5V','GND');
function gmAns(p,st,data){const b=[0x00,data.length,...data],c=gmCrc(b);sAt(5000,()=>partSerial(p,st,'TX',[0x02,0x00,...b,c>>8,c&255],9600))}
function gmRead(p,st,why){const code=((p.attrs||{}).code||'').trim();if(st.busy)return;st.busy=1;st.reads++;
 sAt(150000,()=>{st.busy=0;if(!code||(p.attrs||{}).present=='no'){if(why=='cmd')st.wait=simNow()+5;return}
  const z=gmZone(p),tail=z[0x60]&1?[[13],[13,10],[9]][(z[0x60]>>5)&3]||[13]:[],out=[...code].map(c=>c.charCodeAt(0)&255).concat(tail);
  st.out++;st.beep=simNow();partSerial(p,st,'TX',(z[0x60]&0x80)?[3,out.length,...out]:out,9600)})}
function gmCmd(p,st){const r=st.rx;if(r.length>=2&&(r[0]!=0x7E||r[1]!=0)){r.length=0;return}if(r.length<4)return;if(r[0]!=0x7E||r[1]!=0){r.length=0;return}const ty=r[2];
 let need=ty==0x08?6+r[3]+2:ty==0x07?9:ty==0x09?9:0;if(!need){r.length=0;return}if(r.length<need)return;const b=r.splice(0,need);
 const body=b.slice(2,need-2),cr=(b[need-2]<<8)|b[need-1];if(cr!==0xABCD&&cr!==gmCrc(body)){mwarn(p,st,'crc','a command with a wrong CRC (CRC-CCITT over the bytes after 7E 00; or AB CD): no answer.');return}
 const z=gmZone(p),ad=(b[4]<<8)|b[5];
 if(ty==0x08){const n=b[3];for(let i=0;i<n;i++)if(ad+i<256)z[ad+i]=b[6+i];gmAns(p,st,[0]);
  if(ad<=2&&ad+n>2&&(z[2]&1)){z[2]&=~1;if((z[0]&3)==1)sAt(5000,()=>gmRead(p,st,'cmd'));else mwarn(p,st,'mode','a scan command (zone 0002h bit 0) but the reader is not in command-triggered mode (zone 0000h bits 1-0 = 01): it is ignored. Write zone 0000h first.')}}
 else if(ty==0x07){const n=b[6]||256;gmAns(p,st,Array.from({length:n},(_,i)=>z[(ad+i)&255]))}
 else gmAns(p,st,[0])}
regSensor('gm65',{name:'GM65 barcode / QR reader',vmin:0,vmax:99,evt:1,group:'Sensors',pos:[360,200],serPin:'RX',vhigh:3.3,rhigh:100,
 attrs:{code:'PF-1024',present:'yes'},
 state:()=>({rx:[],rtok:0,busy:0,reads:0,out:0,beep:-1,last:-9,on:false}),
 serOn:p=>gmV(p)>=4.2,serBaud:()=>9600,serFmt:()=>'8N1',
 serIn(p,st,v,bad){if(bad){st.rx=[];return}st.rx.push(v);const tok=++st.rtok;gmCmd(p,st);sAt(400000,()=>{if(st.rtok===tok&&st.rx.length){st.rx=[]}})},
 act(p,st,a){if(a=='key'){if(gmV(p)<4.2)return;const m=gmZone(p)[0]&3;if(m==0)gmRead(p,st,'key');else log(p.id+' (GM65): the key starts a read in manual mode (zone 0000h bits 1-0 = 00)')}
  else if(a=='show'){const at=p.attrs||(p.attrs={});at.present=at.present=='no'?'yes':'no'}ver++;rdraw()},
 tick(p,st,t){const v=gmV(p);if(v>6.5)partFail(p,st,fmtV(v)+' V on 5V: the reader takes 4.2-6 V; it is destroyed.');
  const on=v>=4.2&&!st.burnt;if(on&&!st.on)st.beep=t;st.on=on;if(!on)return;
  if(v<4.2)mwarn(p,st,'v','its 5V wire gets '+fmtV(v)+' V: it needs 4.2-6 V.');
  const m=gmZone(p)[0]&3;if(m==2&&(p.attrs||{}).present!='no'&&(p.attrs||{}).code&&t-st.last>=Math.max(0.1,gmZone(p)[5]/10)){st.last=t;gmRead(p,st,'cont')}},
 drive:(p,st,pin)=>pin=='TX'&&gmV(p)>=4.2&&!st.burnt?1:null,
 moving:(p,st)=>gmV(p)>=4.2&&st.busy,
 ins:p=>{const z=gmZone(p);return `<span>code in front of it</span><input type="text" data-sv="code" value="${((p.attrs||{}).code||'').replace(/"/g,'')}" style="width:150px"><span>shown to the reader</span>${svSel(p,'present',[['yes','yes'],['no','no']],'yes')}`
  +`<button data-sact="key" class="tb" style="padding:4px 10px">Press its key (manual mode)</button>`
  +`<span>mode now: ${['manual (key)','command triggered','continuous','induction'][z[0]&3]}. 5V (4.2-6 V) and GND; TX to the board's RX, RX to its TX, 9600 baud 8N1. Command mode: write zone 0000h bits 1-0 = 01 (7E 00 08 01 00 00 D5 AB CD), then each 7E 00 08 01 00 02 01 AB CD triggers a read (answer 02 00 00 01 00 33 31, then the code's text). The code comes as plain text without CR / LF unless zone 0060h adds a tail.</span>`},
 svg:(p,pw)=>{const st=devOf(p),u=p.id,on=gmV(p)>=4.2&&!st.burnt,reading=on&&run&&M&&st.busy,beep=on&&run&&M&&simNow()-st.beep<0.1,show=(p.attrs||{}).present!='no';
  // top view of the black board, 46.8 x 27.5 mm (x -40..328, y -250..-33): the scan engine at the left end (its window facing left, its white flex
  // cable to the board's FFC connector), the round buzzer, the key, the TTL (4-pin) and USB connectors at the right end, small parts, 4 holes
  let s=a6defs(u)+a6board(u,-40,-250,mm6(46.8),mm6(27.5),'black',8)
   +a6trace('M120 -110H200M140 -96H230M200 -150V-120M240 -130V-110M100 -70H300','#6d7480',1.4)
   +[[-26,-236],[314,-236],[-26,-47],[314,-47]].map(([x,y])=>a6hole(u,x,y,4.4,false,1.7)).join('')
   // the scan engine: the block, its top moulding, the window with the LEDs and the aimer, a label
   +`<rect x="-36" y="-232" width="142" height="128" rx="5" fill="#000" opacity=".35" transform="translate(3 5)"/><rect x="-36" y="-232" width="142" height="128" rx="5" fill="url(#a6blk${u})"/>`
   +`<rect x="-28" y="-224" width="126" height="112" rx="4" fill="#1e2024"/>`+[0,1,2,3,4,5].map(i=>`<path d="M${-20+i*20} -222v108" stroke="#2c2f34" stroke-width="2"/>`).join('')
   +`<rect x="-40" y="-212" width="12" height="88" rx="2" fill="url(#a6glass${u})"/><circle cx="-34" cy="-168" r="6" fill="#0a1420" stroke="#4a6a8a"/>`
   +[-202,-134].map(y=>`<rect x="-39" y="${y-4}" width="8" height="8" rx="2" fill="${reading?'#ff3a2a':'#3a1414'}"/>${reading?`<circle cx="-35" cy="${y}" r="9" fill="#ff3a2a" opacity=".4"/>`:''}`).join('')
   +`<rect x="6" y="-196" width="58" height="34" rx="2" fill="#e9e9e4"/>`+[0,1,2,3].map(i=>`<path d="M12 ${-188+i*7}h${30+i*4%9}" stroke="#7c7f86" stroke-width="2"/>`).join('')
   // the flex cable, its stiffener and the FFC connector
   +`<path d="M70 -150C96 -150 100 -196 126 -196L176 -196L176 -158L126 -158C108 -158 100 -132 70 -132Z" fill="#f2f2ef" stroke="#c5c6c0"/>`+`<rect x="150" y="-196" width="26" height="38" fill="#2f6fd6" opacity=".85"/>`
   +[0,1,2,3,4,5,6,7].map(i=>`<path d="M${104} ${-192+i*4.4}H${150}" stroke="#d1b77a" stroke-width="1" opacity=".7"/>`).join('')
   +`<rect x="176" y="-202" width="22" height="50" rx="2" fill="#1d1e21"/><rect x="194" y="-200" width="8" height="46" rx="1" fill="#8a6a3c"/>`
   // the buzzer, the key
   +`<circle cx="262" cy="-172" r="${mm6(6)}" fill="#000" opacity=".3" transform="translate(2 4)"/><circle cx="262" cy="-172" r="${mm6(6)}" fill="url(#a6dome${u})"/><circle cx="262" cy="-172" r="${mm6(6)}" fill="none" stroke="#3a3d42" stroke-width="2"/>`
   +`<circle cx="262" cy="-172" r="${mm6(1.1)}" fill="#050506"/>`+a6silk(232,-200,'+',10,'middle','#8a8f96')+(beep?`<path d="M318 -190a24 24 0 0 1 0 36M326 -198a36 36 0 0 1 0 52" fill="none" stroke="#7fe6ff" stroke-width="2"/>`:'')
   +`<rect x="198" y="-124" width="26" height="26" rx="2" fill="url(#a6tin${u})"/><circle cx="211" cy="-111" r="8" fill="url(#a6dome${u})"/>`+a6silk(211,-90,'S1',6,'middle','#c9ccd2')
   +a6res(u,120,-124,16,8,'')+a6res(u,120,-110,16,8,'')+a6cap(u,140,-124,16,8)+a6cap(u,140,-110,16,8)+a6qfn(u,124,-94,26,5,'')+a6led(u,160,-92,12,7,'#3aff5a',on)
   // the two white connectors at the right end: USB (5) and TTL (4, to the wires)
   +a6jst(u,150,-78,5,mm6(1.25)+2,30,false)+a6silk(185,-84,'USB',6,'middle','#c9ccd2')
   +`<g transform="translate(316 -156) rotate(90)">${a6jst(u,0,0,4,mm6(2),34,true)}</g>`+a6silk(300,-160,'TTL',6,'middle','#c9ccd2');
  // the scan light and the code being read (outside the board, at the lens)
  if(show&&(p.attrs||{}).code){s+=`<rect x="-180" y="-200" width="100" height="70" rx="4" fill="#fff" stroke="#999"/>`+Array.from({length:22},(_,i)=>`<rect x="${-172+i*4}" y="-192" width="${(i*7)%3+1}" height="40" fill="#111"/>`).join('')+svTxt(-130,-140,(p.attrs.code||'').slice(0,14),'#111',6,'middle',1)}
  if(reading)s+=`<path d="M-30 -166L-80 -200M-30 -166L-80 -130" stroke="#ff3a2a" stroke-width="2" opacity=".7"/>`;
  const W=[['#d72d2d','5V'],['#2a9a3e','TX'],['#f2f2ee','RX'],['#1d1d1f','GND']];
  s+=W.map(([c,n],i)=>a6wire(`M${300} ${-146+i*15.7}C${350} ${-146+i*15.7} ${i*20} -60 ${i*20} -12`,c,3.2)).join('')
   +`<rect x="-10" y="-16" width="80" height="14" rx="2" fill="url(#a6wh${u})" stroke="#b9bcb4"/>`+W.map(([c,n],i)=>`<rect x="${i*20-2.5}" y="-12" width="5" height="6" fill="url(#a6au${u})"/>`).join('')+W.map(([c,n],i)=>upright(p,i*20,10,svTag(i*20,10,n,'middle'))).join('');
  return s+(run&&M&&on?svState(p,140,-264,(['manual','command','continuous','induction'][gmZone(p)[0]&3])+' mode · '+st.out+' read'+(st.out==1?'':'s')):'')},
 box:[-184,-276,516,292],pins:{'5V':[0,0],TX:[20,0],RX:[40,0],GND:[60,0]},cat:'GM65 barcode / QR code reader (UART 9600)',wk:'board-gm65'});

// ================= air and mains =================
// ---------- Winsen MH-Z19C NDIR CO2 sensor, pin version (the user's photos: the gold optical chamber on its green PCB, pins at both ends; the terminal
// version with its 7-wire cable). 33 x 20 mm, drawn 1:1. Pins Vin, GND, PWM, Hd at one end, Rx, Tx at the other (Vo / SR / AOT are reserved).
// CHECKED 20 Dec 2026 against the MH-Z19C manual (Winsen, ver. 1.2): 5.0 ±0.1 V, average < 40 mA, peak 125 mA; UART 9600 8N1, 3.3 V TTL (5 V
//   compatible); preheat 1 minute; T90 < 120 s; ranges 400-2000 / 400-5000 / 400-10000 ppm (ordered), ±(50 ppm + 5 %); read FF 01 86 00 00 00 00 00 79,
//   answer FF 86 HIGH LOW then 4 bytes and the check; check = (FFh - (bytes 1..7 summed)) + 1; ABC on / off FF 01 79 A0 / 00 ... (no answer, on by
//   default, a 400 ppm baseline every 24 h); PWM: a 1004 ms cycle, 2 ms high at the start, then high for the share C / range of 1000 ms, 2 ms low at
//   the end: C = range x (TH - 2 ms) / (T - 4 ms); Hd low for over 7 s = zero point calibration (400 ppm; in 400 ppm air for 20 minutes before).
//   Assumed: the zero-point command 87h of the MH-Z19B manual (FF 01 87 00 ... 78, the C manual mentions command calibration); bytes 4-7 of the answer 0;
//   the readings follow the air with a 52 s time constant (T90 120 s); during the first minute they read the starting value 400 ppm; a 5000 ppm sensor;
//   no ABC correction within a run (24 h).
const MZ={cyc:1.004};
const mzCk=b=>(0xFF-(b.slice(1,8).reduce((a,x)=>a+x,0)&0xFF)+1)&0xFF;
const mzV=p=>g6sup(p,'Vin','GND');
function mzPpm(p,st,t){const air=clamp(sv(p,'co2',600),0,20000),rng=+(p.attrs||{}).range||5000;if(st.on0==null)return 400;
 if(t-st.on0<60)return 400;const lag=g5lag(st,'lag',air,t,52);return clamp(Math.round(lag+st.zero),0,rng)}
function mzPwm(p,st,tok){if(st.tok!==tok||!M||!run)return;if(mzV(p)<4.5){st.live=false;return}st.live=true;const t=simNow(),rng=+(p.attrs||{}).range||5000,c=mzPpm(p,st,t),th=0.002+clamp(c/rng,0,1)*1.0;
 g6set(st,'pv',1);sAt(th*1e6,()=>{if(st.tok===tok)g6set(st,'pv',0)});sAt(MZ.cyc*1e6,()=>mzPwm(p,st,tok))}
regSensor('mhz19c',{name:'MH-Z19C CO₂ sensor',vmin:0,vmax:99,evt:1,group:'Sensors',pos:[360,200],serPin:'Rx',vhigh:3.3,rhigh:100,
 attrs:{co2:'600',range:'5000'},
 state:()=>({on0:null,rx:[],zero:0,abc:1,pv:0,tok:0,live:false,hdLow:null,reads:0}),
 serOn:p=>mzV(p)>=4.5,serBaud:()=>9600,serFmt:()=>'8N1',
 serIn(p,st,v,bad){if(bad){st.rx=[];return}const r=st.rx;r.push(v);if(r[0]!=0xFF){r.length=0;return}if(r.length<9)return;const b=r.splice(0,9);
  if(mzCk(b)!==b[8]){mwarn(p,st,'ck','a command with a wrong check byte (FFh - the sum of bytes 1-7, + 1): ignored.');return}
  const t=simNow(),cmd=b[2];if(cmd==0x86){if(t-st.on0<60)mwarn(p,st,'pre','read '+(t-st.on0).toFixed(0)+' s after power-up: the sensor preheats for 1 minute, its readings are not valid before that.');
   const c=mzPpm(p,st,t),o=[0xFF,0x86,c>>8,c&255,0,0,0,0];o.push(mzCk(o.concat([0])));st.reads++;sAt(5000,()=>partSerial(p,st,'Tx',o,9600))}
  else if(cmd==0x79){st.abc=b[3]==0xA0?1:0;ver++}
  else if(cmd==0x87){st.zero+=400-mzPpm(p,st,t);ver++}
  else mwarn(p,st,'cmd'+cmd,'command '+hex2(cmd)+'h is not in the MH-Z19C manual (86h read, 79h ABC on / off): ignored.')},
 tick(p,st,t){if(!g6every(st,'tk',t,0.01))return;const v=mzV(p);if(v>6)partFail(p,st,fmtV(v)+' V on Vin, above the MH-Z19C\'s 5.0 ±0.1 V supply: it is destroyed.');
  const on=v>=4.5&&!st.burnt;if(on&&st.on0==null){st.on0=t;st.lag=null;st.tok++;st.live=false}if(!on){st.on0=null;st.tok++;g6set(st,'pv',0);return}
  if(Math.abs(v-5)>0.1)mwarn(p,st,'v','Vin is '+fmtV(v)+' V: the sensor needs 5.0 ±0.1 V (its lamp and pump); feed it from 5 V. The UART lines are 3.3 V.');
  if(M&&run&&!st.live)mzPwm(p,st,st.tok);
  const hd=g6in(p.id+':Hd');if(hd===0){if(st.hdLow==null)st.hdLow=t;else if(t-st.hdLow>7&&!st.hdDone){st.hdDone=1;st.zero+=400-mzPpm(p,st,t);ver++;if(sv(p,'co2',600)>450)mwarn(p,st,'hdair','zero-point calibration (Hd low for 7 s) in '+sv(p,'co2',600)+' ppm air: it now reads that air as 400 ppm. Calibrate only in fresh (400 ppm) air after 20 minutes there.')}}else{st.hdLow=null;st.hdDone=0}},
 drive:(p,st,pin)=>{if(mzV(p)<4.5||st.burnt)return null;if(pin=='Tx')return 1;if(pin=='PWM')return st.pv?1:0;return null},
 moving:(p,st)=>mzV(p)>=4.5,
 ins:p=>{const st=devOf(p),c=run&&M?mzPpm(p,st,simNow()):null;return numIn(p,'co2','CO₂ in the air',0,20000,1,600,'ppm')+`<span>range</span>${svSel(p,'range',[['2000','400-2000 ppm'],['5000','400-5000 ppm'],['10000','400-10000 ppm']],'5000')}`
  +`<span>Vin 5 V, GND; Tx to the board's RX, Rx to its TX (9600 8N1, 3.3 V). Send FF 01 86 00 00 00 00 00 79; the answer FF 86 HH LL .. .. .. .. CS gives CO₂ = HH x 256 + LL ppm. Or time the PWM pin: C = range x (high - 2 ms) / (cycle - 4 ms), cycle 1004 ms. Preheat 1 minute; Hd low for 7 s = zero calibration (fresh air only).${c!=null?' Reading now: '+c+' ppm.':''}</span>`},
 svg:(p,pw)=>{const st=devOf(p),u=p.id,on=mzV(p)>=4.5&&!st.burnt,c=on&&run&&M?mzPpm(p,st,simNow()):null,W=mm6(33),H=mm6(20),y0=-H-13;
  // top view, 33 x 20 mm (x -20..240, y -170..-13): the green board showing at both ends with its pads, the knurled gold chamber with its
  // bevelled edge, the white filter patch, the round dome, the printed name and a small code square
  let s=a6defs(u)+`<defs><linearGradient id="mzg${u}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fbe9a2"/><stop offset=".45" stop-color="#e1bd56"/><stop offset="1" stop-color="#b08a2c"/></linearGradient>`
   +`<pattern id="mzk${u}" width="5" height="5" patternUnits="userSpaceOnUse"><path d="M0 5L5 0M0 0L5 5" stroke="#9c7a22" stroke-width=".55" opacity=".7"/></pattern></defs>`
   +a6board(u,-20,y0,W,H,'green',4)
   +`<rect x="4" y="${y0-2}" width="${W-50}" height="${H+4}" rx="5" fill="#000" opacity=".25" transform="translate(2 4)"/>`
   +`<rect x="4" y="${y0-2}" width="${W-50}" height="${H+4}" rx="5" fill="#8a6a1e"/><rect x="6" y="${y0}" width="${W-54}" height="${H}" rx="4" fill="url(#mzg${u})"/><rect x="6" y="${y0}" width="${W-54}" height="${H}" rx="4" fill="url(#mzk${u})"/>`
   +`<rect x="6" y="${y0}" width="${W-54}" height="${H}" rx="4" fill="none" stroke="#fff6cf" stroke-opacity=".7" stroke-width="2"/>`
   +`<rect x="18" y="${y0+14}" width="70" height="58" rx="2" fill="#f4f4f0"/><rect x="18" y="${y0+14}" width="70" height="58" rx="2" fill="none" stroke="#d7d5cb"/>`
   +`<circle cx="148" cy="${y0+40}" r="15" fill="#c69e3c"/><circle cx="148" cy="${y0+40}" r="13" fill="url(#mzg${u})"/><circle cx="144" cy="${y0+36}" r="5" fill="#fff6cf" opacity=".6"/>`
   +`<text x="58" y="${y0+H-36}" fill="#6a5214" font-size="11" text-anchor="middle" font-family="Arial, sans-serif" font-weight="700">MH-Z19C</text>`
   +`<text x="58" y="${y0+H-22}" fill="#6a5214" font-size="7.5" text-anchor="middle" font-family="Arial, sans-serif">NDIR CO2 0-5000ppm</text>`
   +`<rect x="160" y="${y0+H-46}" width="30" height="30" fill="#2a2412" opacity=".75"/>`+[[0,0],[2,1],[1,3],[3,2],[4,0],[0,4],[4,4],[2,4],[3,0]].map(([i,j])=>`<rect x="${162+i*5.2}" y="${y0+H-44+j*5.2}" width="5" height="5" fill="#f1d98a"/>`).join('')
   +['Vin','GND','PWM','Hd'].map((n,i)=>a6pad(u,-8,-150+i*20,true,i==0,true)+upright(p,-18,-150+i*20,svTag(-18,-148+i*20,n,'end'))).join('')
   +['Tx','Rx','Vo','SR','AOT'].map((n,i)=>a6pad(u,W-32,-160+i*20,true,false,true)+upright(p,W-22,-160+i*20,svTag(W-22,-158+i*20,n,'start'))).join('');
  // CO2 drawn into the chamber through the filter while running
  s+='<!--~-->';if(on&&run&&M){const tt=devNow(),n=Math.min(10,Math.round((c||400)/400));for(let i=0;i<n;i++){const ph=(tt*0.3+g5r(i,7))%1,x=28+g5r(i,8)*50,y=y0-30+ph*60;
   s+=`<g opacity="${(1-ph*0.8).toFixed(2)}"><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="2.4" fill="#5a6068"/><circle cx="${(x-3.6).toFixed(1)}" cy="${y.toFixed(1)}" r="1.8" fill="#e25a4a"/><circle cx="${(x+3.6).toFixed(1)}" cy="${y.toFixed(1)}" r="1.8" fill="#e25a4a"/></g>`}}
  return s+(run&&M&&on?svState(p,W/2-20,-H-24,st.on0!=null&&simNow()-st.on0<60?'preheating '+Math.ceil(60-(simNow()-st.on0))+' s':c+' ppm'):'')},
 box:[-44,-208,300,200],pins:{Vin:[-8,-150],GND:[-8,-130],PWM:[-8,-110],Hd:[-8,-90],Tx:[mm6(33)-32,-160],Rx:[mm6(33)-32,-140]},cat:'MH-Z19C CO₂ sensor (NDIR, UART + PWM)',wk:'board-mhz19c'});

// ---------- AC zero-cross detector board (the user's photo: the green 58.9 x 28.73 mm board with the AC screw terminal, the 1R0 fuse resistor, the
// bridge, the X2 capacitor, the 221 inductor, the capacitors, the regulator and the 6-pin header). Mains in; out: a zero-cross signal, 12 V and 5 V
// (100 mA), and a DC voltage of about 1/100 of the mains peak. Drawn 1:1.
// CHECKED 20 Dec 2026 against electronics-lab.com's "AC Voltage Zero Cross Detector" (BM2P129TF + BM1Z102FJ, the board in the photo) and the ROHM
//   BM1Z102FJ data sheet: input 90-264 V AC, 47-63 Hz; 12 V and 5 V outputs, 100 mA; ACOUT (the SIGNAL pin) n-channel open drain, "pulse" output: a
//   square wave at the mains frequency whose edges are the zero crossings; zero-cross delay set by R7 on DSET: open 0 µs, 330 k +200 µs, 68 k -200 µs,
//   GND -480 µs; detection starts at the 3rd mains cycle after the chip starts; DCOUT 0.99 V for 100 V DC (about 1/101 of the rectified peak: 3.2 V at
//   230 V); the header labels SIGNAL, GND, VCC 12 V OUT, GND, 5V DC OUTPUT, DC V OUT.
//   Assumed: SIGNAL is low in the negative half-cycle and released in the positive one; it has no pull-up on the board (use the pin's own, or a
//   resistor to 3.3 V); the order of the header pins as the labels are listed; the supplies fall at once when the mains goes off.
const ZCD_DLY={open:0,'330k':200e-6,'68k':-200e-6,GND:-480e-6};
const zcdOn=p=>{const a=p.attrs||{},v=sv(p,'volts',230);return a.mains!='off'&&v>=90&&v<=264&&!devOf(p).burnt};
function zcdArm(p,st,tok){if(st.tok!==tok||!M||!run)return;if(!zcdOn(p)){st.live=false;g6set(st,'zc',1);return}st.live=true;
 const hz=clamp(sv(p,'hz',50),47,63),T=1/hz,d=ZCD_DLY[(p.attrs||{}).dset||'open']||0,t=simNow(),k=Math.floor((t-st.t0-d)/(T/2)+1e-9)+1,tn=st.t0+d+k*T/2;
 sAt(Math.max(0.5,(tn-t)*1e6),()=>{if(st.tok!==tok)return;if(tn-st.t0>=2*T-1e-9){g6set(st,'zc',k%2?0:1);st.edges++}zcdArm(p,st,tok)})}
regSensor('zcd',{name:'AC zero-cross detector',vmin:0,vmax:99,evt:1,group:'Sensors',pos:[360,240],
 attrs:{mains:'on',volts:'230',hz:'50',dset:'open'},
 state:()=>({tok:0,live:false,zc:1,t0:0,edges:0,was:false}),
 links:()=>[['GND','GND.2']],
 rail:(p,pin)=>zcdOn(p)?(pin=='12V'?12:pin=='5V'?5:0):0,railNeg:()=>'GND',
 act(p,st,a){if(a!='mains')return;const at=p.attrs||(p.attrs={});at.mains=at.mains=='off'?'on':'off';ver++;rdraw()},
 tick(p,st,t){const on=zcdOn(p);if(on&&!st.was){st.t0=t;st.tok++;st.live=false;st.edges=0}st.was=on;if(!on){g6set(st,'zc',1);return}
  if(M&&run&&!st.live)zcdArm(p,st,st.tok);const v=sv(p,'volts',230);if(v>264)mwarn(p,st,'hi',v+' V is above the board\'s 90-264 V input range.');
  const sp=netVolt(p.id+':ZC');if(sp&&sp.v>3.6&&!sp.gpio)mwarn(p,st,'pull','SIGNAL is pulled up to '+fmtV(sp.v)+' V: fine for the BM1Z102FJ, but a pin that is not 5 V tolerant would be overdriven. Pull it up to 3.3 V.')},
 drive:(p,st,pin)=>pin=='ZC'&&zcdOn(p)?(st.zc?null:0):null,
 avolt(p,pin){if(pin!='DO')return null;return zcdOn(p)?+(sv(p,'volts',230)*Math.SQRT2*0.0099).toFixed(4):0},
 analog(p,pin){const v=this.avolt(p,pin);return v==null?null:clamp(Math.round(v/3.3*4095),0,4095)},rs:(p,pin)=>pin=='DO'?10000:null,
 moving:p=>zcdOn(p),
 ins:p=>`<button data-sact="mains" class="tb" style="padding:4px 10px">Mains off / on</button>`+numIn(p,'volts','mains voltage',0,300,1,230,'V')+numIn(p,'hz','mains frequency',45,65,0.1,50,'Hz')
  +`<span>R7 (zero-cross delay)</span>${svSel(p,'dset',[['open','open: 0 µs'],['330k','330 k: +200 µs'],['68k','68 k: -200 µs'],['GND','0 ohm: -480 µs']],'open')}`
  +`<span>SIGNAL (ZC) is an open-drain output: turn on the pin's pull-up (or 10 k to 3.3 V). It is low in one half of each mains cycle and released in the other, so each edge is a zero crossing: 100 a second at 50 Hz. Join GND to the board's GND. 12V and 5V can feed small loads (100 mA). DO is about 1/100 of the mains peak (${(sv(p,'volts',230)*Math.SQRT2*0.0099).toFixed(2)} V at ${sv(p,'volts',230)} V).</span>`,
 svg:(p,pw)=>{const st=devOf(p),u=p.id,id=u,on=zcdOn(p),W=mm6(58.9),H=mm6(28.73),x0=-W+120,y0=-H+14;
  // the green board, 58.9 x 28.73 mm, after the photo: the AC terminal at the left end, the 1R0 fuse resistor, the bridge, the X2 capacitor, the
  // red and blue electrolytics, the 221 inductor, the regulator, the BM1Z102FJ (SO-8), diodes, small parts, the yellow 6-pin header (pins x 0..100)
  let s=a6defs(u)+a6board(u,x0,y0,W,H,'green',6)
   +a6trace(`M${x0+90} ${y0+70}H${x0+130}M${x0+90} ${y0+110}H${x0+180}M${x0+230} ${y0+100}V${y0+130}M${x0+330} ${y0+60}H${x0+380}M${x0+330} ${y0+140}H${x0+400}V${y0+190}M${x0+300} ${y0+190}H${x0+350}`,'#fff',2.4)
   +[[x0+16,y0+16],[x0+W-16,y0+16],[x0+16,y0+H-16],[x0+W-16,y0+H-16]].map(([x,y])=>a6hole(u,x,y,8.6,false,1.45)).join('')
   // the AC terminal (turned: the wires go in from the left edge), its labels, the wires to the mains plug
   +`<g transform="translate(${x0+30} ${y0+44}) rotate(90 0 0) translate(0 -54)">${a6term(u,0,0,2,mm6(5.08),'green','down').replace(/a6tg/g,'a6tl')}</g>`
   +`<defs><linearGradient id="a6tl${u}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#b9dc8f"/><stop offset=".55" stop-color="#8fbf66"/><stop offset="1" stop-color="#5f8f3e"/></linearGradient></defs>`
   +a6silk(x0+22,y0+70,'AC',7,'middle','#eaf7ee',-90)+a6silk(x0+22,y0+112,'AC',7,'middle','#eaf7ee',-90)
   +a6wire(`M${x0+12} ${y0+64}C${x0-20} ${y0+40} ${x0-40} ${y0+10} ${x0-60} ${y0+2}`,'#8a5a2c',4)+a6wire(`M${x0+12} ${y0+104}C${x0-20} ${y0+140} ${x0-50} ${y0+110} ${x0-62} ${y0+46}`,'#1d5fd6',4)
   +`<circle cx="${x0-62}" cy="${y0+24}" r="22" fill="url(#a6wh${u})" stroke="#9aa0a6"/>`+svTxt(x0-62,y0+30,'~','#3c4148',16,'middle',1)+svTxt(x0-62,y0+60,sv(p,'volts',230)+' V','#8b929c',7)
   // the 1R0 resistor (2512), the bridge (MBS), the diodes
   +a6box(x0+98,y0+92,56,28)+a6res(u,x0+100,y0+94,52,24,'1R0')
   +a6box(x0+108,y0+30,44,46)+a6ic(u,x0+112,y0+36,36,32,2,'MB10S','')
   +`<rect x="${x0+214}" y="${y0+18}" width="46" height="16" rx="3" fill="#1b1c1f"/><rect x="${x0+246}" y="${y0+18}" width="6" height="16" fill="#9aa0a8"/>`
   +`<rect x="${x0+150}" y="${y0+H-36}" width="52" height="16" rx="3" fill="#1b1c1f"/><rect x="${x0+158}" y="${y0+H-36}" width="6" height="16" fill="#9aa0a8"/>`
   // the X2 capacitor (blue box), the red electrolytic, the 221 inductor, the blue electrolytic, the regulator
   +`<rect x="${x0+98}" y="${y0+128}" width="150" height="56" rx="5" fill="#000" opacity=".25" transform="translate(3 5)"/><rect x="${x0+98}" y="${y0+128}" width="150" height="56" rx="5" fill="url(#a6tb${u})" stroke="#2a4a9a"/>`
   +`<rect x="${x0+98}" y="${y0+128}" width="150" height="10" rx="5" fill="#fff" opacity=".18"/>`+svTxt(x0+173,y0+152,'100nK275V~X2','#eef3ff',9,'middle',1)+svTxt(x0+173,y0+168,'PCX2 337 MKP','#eef3ff',8,'middle',1)
   +a6ecap(u,x0+212,y0+76,30,'#b01e26','#e6b8bb')
   +a6ind(u,x0+296,y0+72,78,'221')+`<circle cx="${x0+296}" cy="${y0+72}" r="${78*.38}" fill="none" stroke="#2a5fd0" stroke-width="5"/>`
   +a6ecap(u,x0+382,y0+46,30,'#1c2f8f','#9fb0ff')
   +a6dpak(u,x0+W-82,y0+70,46,40,'')
   +a6ic(u,x0+262,y0+122,50,36,4,'BM1Z102','FJ')
   +[[x0+330,y0+120,'r'],[x0+330,y0+136,'c'],[x0+352,y0+120,'r'],[x0+352,y0+136,'c'],[x0+380,y0+130,'r'],[x0+180,y0+80,'r'],[x0+160,y0+100,'c']].map(([x,y,k])=>k=='r'?a6res(u,x,y,16,8,''):a6cap(u,x,y,16,8)).join('')
   // the yellow 6-pin header, its labels
   +[0,1,2,3,4,5].map(i=>a6hdr(u,i*20,0,`url(#a6yel${u})`)).join('')+a6silk(-14,-22,'CN2',6,'end','#eaf7ee')
   +['ZC','GND','12V','GND','5V','DO'].map((n,i)=>a6silk(i*20,-14,n,5.6,'middle','#eaf7ee')).join('');
  // the mains wave and the SIGNAL square wave, drawn small above the board while running
  s+='<!--~-->';
  if(on&&run&&M){const tt=devNow(),hz=clamp(sv(p,'hz',50),47,63),n=40;let a='',b='';for(let i=0;i<=n;i++){const ph=(tt*hz*0.02+i/n*2)%1,x=x0+140+i*4,y=y0-40-Math.sin(ph*2*Math.PI)*14;a+=(i?'L':'M')+x.toFixed(1)+' '+y.toFixed(1);b+=(i?'L':'M')+x.toFixed(1)+' '+(y0-14-(ph<0.5?12:0))}
   s+=`<rect x="${x0+132}" y="${y0-62}" width="176" height="56" rx="4" fill="#0e1a14" opacity=".85"/><path d="${a}" fill="none" stroke="#ffd84a" stroke-width="1.6"/><path d="${b}" fill="none" stroke="#5aff9a" stroke-width="1.4"/>`}
  return s+(run&&M?svState(p,x0+W/2,y0-74,on?sv(p,'volts',230)+' V '+sv(p,'hz',50)+' Hz · ZC '+(st.edges?'running':'starting'):'mains off'):'')},
 box:[-mm6(58.9)+36,-mm6(28.73)-70,mm6(58.9)+100,mm6(28.73)+90],pins:{ZC:[0,0],GND:[20,0],'12V':[40,0],'GND.2':[60,0],'5V':[80,0],DO:[100,0]},cat:'AC zero-cross detector (BM1Z102FJ, mains in)',wk:'board-zcd'});

// ---------- DIN-rail energy meter and protector (the user's photos: the 2-module grey unit with the red V, green A and blue kWh displays, ▲ ▼ SET and
// power keys, "IN: 63A", "1000imp/kWh PULSE"; and a D52-2066 meter). 36 x 88 mm, drawn 1:1. It shows voltage, current and energy and gives one S0
// pulse per watt-hour (1000 a kWh): the S0+ / S0- output conducts for the pulse.
// CHECKED 20 Dec 2026: the unit's front (1000 imp/kWh, 63 A); S0 per IEC 62053-31: a passive transistor output, at most 27 V and 27 mA, pulses at
//   least 30 ms long. Assumed: the S0 terminal pair (the photo's unit shows the pulse lamp; DIN meters bring it out on two small terminals) with an
//   80 ms pulse; the protector's defaults: over-voltage 270 V, under-voltage 170 V, over-current 63 A (it opens the load and shows the cause); the load
//   is set in the inspector; the energy count is kept between runs.
const DINMEM={};
const dinE=p=>DINMEM[p.id]||(DINMEM[p.id]={e:26.0});
function dinRead(p,st){const V=Math.max(0,sv(p,'volts',230)),W=Math.max(0,sv(p,'watts',1000)),pf=clamp(sv(p,'pf',0.95),0.05,1);
 const trip=V>270?'OU':V>0&&V<170?'LU':W/(Math.max(1,V)*pf)>63?'OL':null,on=!trip&&V>0&&(p.attrs||{}).load!='off';return {V,I:on?W/(V*pf):0,P:on?W:0,trip}}
regSensor('dinmeter',{name:'DIN-rail energy meter (S0)',vmin:0,vmax:99,evt:1,group:'Sensors',pos:[560,200],
 attrs:{volts:'230',watts:'1000',pf:'0.95',load:'on'},
 state:()=>({t:null,acc:0,pulse:false,n:0,ptok:0}),
 links:p=>devOf(p).pulse?[['S0+','S0-']]:[],
 act(p,st,a){const at=p.attrs||(p.attrs={});if(a=='load')at.load=at.load=='off'?'on':'off';ver++;rdraw()},
 tick(p,st,t){const r=dinRead(p,st),dt=st.t==null?0:Math.max(0,Math.min(1,t-st.t));st.t=t;if(!M||!run)return;
  const e=dinE(p);e.e+=r.P*dt/3.6e6;st.acc+=r.P*dt/3600;   // watt-hours since the last pulse
  while(st.acc>=1){st.acc-=1;st.n++;const tok=++st.ptok;st.pulse=true;drvDirty();ver++;if(M.setPin)M.setPin();sAt(80000,()=>{if(st.ptok===tok){st.pulse=false;drvDirty();ver++;if(M.setPin)M.setPin()}})}
  if(r.trip)mwarn(p,st,'trip',{OU:'over-voltage ('+r.V+' V, above 270 V)',LU:'under-voltage ('+r.V+' V, below 170 V)',OL:'over-current (above 63 A)'}[r.trip]+': the protector has opened the load.');
  const nv=g6every(st,'chk',t,0.25)?netVolt(p.id+':S0+'):null;if(nv&&nv.v>27)mwarn(p,st,'s0v','S0+ is pulled up to '+fmtV(nv.v)+' V: the S0 output takes at most 27 V.')},
 moving:(p,st)=>dinRead(p,st).P>0,
 ins:p=>{const st=devOf(p),r=dinRead(p,st);return `<button data-sact="load" class="tb" style="padding:4px 10px">Load off / on</button>`+numIn(p,'volts','mains voltage',0,300,1,230,'V')+numIn(p,'watts','load power',0,15000,1,1000,'W')+numIn(p,'pf','power factor',0.05,1,0.01,0.95,'')
  +`<span>S0+ to an input pin with its pull-up on (or 10 k to 3.3 V), S0- to the board's GND: each watt-hour (1000 a kWh) pulls the pin low for 80 ms. Count the falling edges: kWh = pulses / 1000, power = 3600 / seconds between pulses (W). Now ${r.P} W, ${r.I.toFixed(2)} A, ${dinE(p).e.toFixed(3)} kWh, ${st.n} pulses.</span>`},
 svg:(p,pw)=>{const st=devOf(p),u=p.id,r=dinRead(p,st),W=mm6(36),H=mm6(88),x0=-W/2+30,y0=-H-30,e=dinE(p).e,on=r.V>=100;
  // the front of the white 2-module DIN case, 36 x 88 mm: the top and bottom terminal cups with their screws, the raised black front with three
  // 7-segment readouts (V red, A green, kWh blue), the keys (▲ ▼ SET, the red power key), the PULSE lamp; the S0 pair under the case
  const px=x0+34,pw2=W-68,py=y0+H*.2,ph=H*.6,dg=(str,y,col)=>a6seg(px+48,y,str,46,col,'#1d1f24');
  const scr=(x,y)=>`<rect x="${x-30}" y="${y-30}" width="60" height="60" rx="8" fill="#5f646a"/><rect x="${x-26}" y="${y-26}" width="52" height="52" rx="6" fill="#26282c"/>`
   +`<circle cx="${x}" cy="${y}" r="21" fill="url(#a6scr${u})" stroke="#6b737b" stroke-width="1.5"/><path d="M${x-12} ${y}h24M${x} ${y-12}v24" stroke="#4b5259" stroke-width="5" stroke-linecap="round"/><circle cx="${x}" cy="${y}" r="21" fill="none" stroke="#fff" stroke-opacity=".3"/>`;
  const key=(x,y,t,red)=>`<rect x="${x-21}" y="${y+2}" width="42" height="40" rx="5" fill="#000" opacity=".4"/><rect x="${x-21}" y="${y}" width="42" height="40" rx="5" fill="${red?'#d6302a':'url(#a6wh'+u+')'}"/><rect x="${x-18}" y="${y+3}" width="36" height="8" rx="4" fill="#fff" opacity="${red?.25:.6}"/>`
   +`<text x="${x}" y="${y+27}" fill="${red?'#fff':'#16171a'}" font-size="${t=='SET'?11:17}" text-anchor="middle" font-family="Arial, sans-serif" font-weight="700">${t}</text>`;
  let s=a6defs(u)+`<defs><linearGradient id="dn${u}" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#ffffff"/><stop offset=".7" stop-color="#eceef0"/><stop offset="1" stop-color="#cfd3d7"/></linearGradient>`
   +`<linearGradient id="dk${u}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2a2d33"/><stop offset=".4" stop-color="#121316"/><stop offset="1" stop-color="#050506"/></linearGradient></defs>`
   +`<rect x="${x0+5}" y="${y0+8}" width="${W}" height="${H}" rx="8" fill="#000" opacity=".15"/>`
   +`<rect x="${x0}" y="${y0}" width="${W}" height="${H}" rx="8" fill="url(#dn${u})" stroke="#aab0b6"/>`
   +[y0+H*.17,y0+H*.83].map(y=>`<path d="M${x0+6} ${y}H${x0+W-6}" stroke="#b9bfc5" stroke-width="2"/><path d="M${x0+6} ${y+2}H${x0+W-6}" stroke="#fff" stroke-width="1.5"/>`).join('')
   +[0,1,2,3].map(i=>`<path d="M${x0+14+i*7} ${y0+H*.22}V${y0+H*.78}" stroke="#c9ced3" stroke-width="2"/>`).join('')
   +[y0+48,y0+H-52].map(y=>scr(x0+68,y)+scr(x0+W-68,y)).join('')
   // the raised black front
   +`<rect x="${px+4}" y="${py+6}" width="${pw2}" height="${ph}" rx="8" fill="#000" opacity=".3"/><rect x="${px}" y="${py}" width="${pw2}" height="${ph}" rx="8" fill="url(#dk${u})"/>`
   +`<path d="M${px+10} ${py+10}L${px+pw2*.55} ${py+10}L${px+10} ${py+ph*.35}Z" fill="#fff" opacity=".05"/>`
   +`<text x="${px+pw2/2}" y="${py+28}" fill="#f2f3f4" font-size="10.5" text-anchor="middle" font-family="Arial, sans-serif" font-weight="700">MULTI-FUNCTION PROTECTOR</text>`
   +[['V',py+86],['A',py+158],['kWh',py+230]].map(([t,y])=>`<text x="${px+20}" y="${y}" fill="#e6e8ea" font-size="${t=='kWh'?9:11}" text-anchor="middle" font-family="Arial, sans-serif" font-weight="700">${t}</text>`).join('')
   +'<!--~-->'+(on?dg(String(Math.round(r.trip?0:r.V)).padStart(3,' '),py+50,'#ff2b1f')+dg(r.trip?r.trip.padStart(3,' '):r.I.toFixed(1).padStart(4,' '),py+122,'#22e04a')+dg(e.toFixed(1).padStart(5,'0'),py+194,'#2aa8ff')
       :dg('   ',py+50,'#ff2b1f')+dg('    ',py+122,'#22e04a')+dg('     ',py+194,'#2aa8ff'))
   +`<text x="${px+pw2-14}" y="${py+94}" fill="${on?'#ff2b1f':'#3a1d1d'}" font-size="26" text-anchor="end" font-family="Arial, sans-serif" font-weight="700">V</text>`
   +`<text x="${px+pw2-14}" y="${py+166}" fill="${on?'#22e04a':'#1d3a22'}" font-size="26" text-anchor="end" font-family="Arial, sans-serif" font-weight="700">A</text>`
   +`<circle cx="${px+36}" cy="${py+222}" r="5" fill="${on?'#2aa8ff':'#1d2a3a'}"/>`
   +`<text x="${px+16}" y="${py+268}" fill="#f2f3f4" font-size="11" font-family="Arial, sans-serif" font-weight="700">IN : 63A</text>`
   +`<text x="${px+pw2-12}" y="${py+262}" fill="#c9ccd1" font-size="6.6" text-anchor="end" font-family="Arial, sans-serif">1000imp/kWh</text><text x="${px+pw2-12}" y="${py+272}" fill="#c9ccd1" font-size="6.6" text-anchor="end" font-family="Arial, sans-serif">PULSE</text>`
   +`<circle cx="${px+pw2-58}" cy="${py+268}" r="4.5" fill="${st.pulse?'#ff3a2a':'#4a1d1d'}"/>${st.pulse?`<circle cx="${px+pw2-58}" cy="${py+268}" r="10" fill="#ff3a2a" opacity=".4"/>`:''}<!--~-->`
   +key(px+30,py+ph-62,'▲')+key(px+80,py+ph-62,'▼')+key(px+130,py+ph-62,'SET')+key(px+pw2-30,py+ph-62,'⏻',1)
   // the S0 terminal block under the case, with the pins
   +`<rect x="-16" y="-30" width="72" height="36" rx="3" fill="url(#dn${u})" stroke="#9aa1a8"/>`+[0,40].map(x=>`<rect x="${x-12}" y="-24" width="24" height="24" rx="3" fill="#2a2c30"/><circle cx="${x}" cy="-12" r="9" fill="url(#a6scr${u})" stroke="#6b737b"/><path d="M${x-6} -12h12" stroke="#4b5259" stroke-width="2.4"/>`).join('')
   +svTxt(0,-36,'S0+','#2b2e34',7,'middle',1)+svTxt(40,-36,'S0-','#2b2e34',7,'middle',1);
  return s+(run&&M?svState(p,x0+W/2,y0-12,r.trip?'tripped: '+r.trip:r.P+' W · '+st.n+' pulses'):'')},
 box:[-mm6(36)/2+26,-mm6(88)-46,mm6(36)+8,mm6(88)+56],pins:{'S0+':[0,0],'S0-':[40,0]},cat:'DIN-rail energy meter / protector (S0 1000 imp/kWh)',wk:'board-dinmeter'});

// ================= I/O =================
// ---------- MCP23017 16-bit I/O expander on Waveshare's board (the user's photo: the blue board, MCP23017 in SSOP-28, VCC GND PA0-PA7 on one long edge,
// PB0-PB7 GND VCC on the other, the PH2.0 6-pin connector, the PWR lamp, the A0-A2 pads, a row of holes for VCC GND SDA SCL INTA INTB).
// 36.5 x 24 mm, drawn 1:1.
// CHECKED 20 Dec 2026 against the MCP23017 / MCP23S17 data sheet (Microchip DS20001952C): 1.8-5.5 V (5.5 V absolute 6.5 V: VDD +0.3 on the pins);
//   I2C up to 1.7 MHz; address 0100 A2 A1 A0; 22 registers (IOCON.BANK = 0: IODIRA 00h, IODIRB 01h, IPOL 02h / 03h, GPINTEN 04h / 05h, DEFVAL 06h / 07h,
//   INTCON 08h / 09h, IOCON 0Ah / 0Bh, GPPU 0Ch / 0Dh, INTF 0Eh / 0Fh, INTCAP 10h / 11h, GPIO 12h / 13h, OLAT 14h / 15h; BANK = 1: port A at 00h-0Ah,
//   port B at 10h-1Ah); after reset IODIR = FFh (all inputs), the rest 00h; the address pointer counts up after each byte (SEQOP = 0; BANK = 0: through
//   all registers; with SEQOP = 1 it toggles between the A / B pair with BANK = 0, stays with BANK = 1); reading GPIO gives the pins (IPOL inverts
//   inputs), writing GPIO writes OLAT; GPPU 100 k pull-ups; interrupt on change from the last value (INTCON = 0) or from DEFVAL (INTCON = 1): INTF
//   flags the pin, INTCAP keeps the port at that moment, reading GPIO or INTCAP clears it; INTA / INTB active low push-pull (INTPOL = 1: high, ODR = 1:
//   open drain), MIRROR joins them; outputs 25 mA a pin; GPA7 and GPB7 are outputs only in this revision (their input function was removed).
//   Assumed: Waveshare's A0-A2 pads high (address 27h), 10 k pull-ups on SDA / SCL, RESET pulled high on the board; a floating input reads 0.
const MXR=['IODIR','IPOL','GPINTEN','DEFVAL','INTCON','IOCON','GPPU','INTF','INTCAP','GPIO','OLAT'];
const mxAddr=p=>0x20|(+((p.attrs||{}).addr||'0x27')&7);
function mxReset(st){st.r=[[0xFF,0,0,0,0,0,0,0,0,0,0],[0xFF,0,0,0,0,0,0,0,0,0,0]];st.ptr=0;st.last=[null,null];st.wb=[];st.rd=false}
const mxBank=st=>(st.r[0][5]>>7)&1;
const mxLoc=(st,a)=>mxBank(st)?{port:(a>>4)&1,i:a&15}:{port:a&1,i:a>>1};
function mxNext(st){const a=st.ptr,io=st.r[0][5];if(io&0x20){if(!mxBank(st))st.ptr=a^1;return}
 if(mxBank(st)){let i=(a&15)+1,pt=(a>>4)&1;if(i>10){i=0;pt^=1}st.ptr=(pt<<4)|i}else st.ptr=(a+1)%22}
// the level of each pin of a port as the chip sees it (outputs: their latch; inputs: the wire, the pull-up, 0 when floating)
function mxPins(p,st,port){const R=st.r[port];let v=0;for(let b=0;b<8;b++){const n=p.id+':'+'PA PB'.split(' ')[port]+b,out=!((R[0]>>b)&1);let l;
 if(out)l=(R[10]>>b)&1;else{l=g6in(n);if(l==null)l=(R[6]>>b)&1?1:0;if(b==7)l=0}v|=l<<b}return v}
function mxIntCheck(p,st,t){if(!st.r[0][2]&&!st.r[1][2]){mxIntPins(p,st);return}
 for(let port=0;port<2;port++){const R=st.r[port],pins=mxPins(p,st,port),prev=st.last[port];st.last[port]=pins;if(prev==null)continue;
  for(let b=0;b<8;b++){if(!((R[2]>>b)&1)||!((R[0]>>b)&1))continue;const cur=(pins>>b)&1,cond=(R[4]>>b)&1?cur!==((R[3]>>b)&1):cur!==((prev>>b)&1);
   if(cond&&!R[7]){R[7]|=1<<b;R[8]=pins;ver++}}}
 mxIntPins(p,st)}
function mxIntPins(p,st){const io=st.r[0][5],mir=(io>>6)&1,a=!!st.r[0][7],b=!!st.r[1][7];g6set(st,'ia',mir?a||b:a);g6set(st,'ib',mir?a||b:b)}
const mxSpec={name:'MCP23017 I/O expander',vmin:1.8,vmax:5.5,vabs:6.5,pull:10000,maxHz:1.7e6,group:'Chips and converters',pos:[360,200],evt:1,
 attrs:{addr:'0x27'},
 state:()=>{const s={on:false,ia:false,ib:false,n:0};mxReset(s);return s},
 match:(p,a)=>a===mxAddr(p)?'x':null,
 start(p,st,rw,t){if(rw){st.rd=true;return true}st.wb=[];st.rd=false;return true},
 write(p,st,b,t){if(st.wb.length==0){st.wb.push(b);st.ptr=b%(mxBank(st)?0x1B:22);return true}
  const {port,i}=mxLoc(st,st.ptr);if(i<=10){const R=st.r[port];
   if(i==5){st.r[0][5]=st.r[1][5]=b&0xFE}else if(i==7||i==8){}else if(i==9){R[10]=b}else R[i]=b;
   if(i==0&&(b&0x80))mwarn(p,st,'gp7','GP'+'AB'[port]+'7 is set as an input (IODIR bit 7 = 1): in the current MCP23017 data sheet GPA7 and GPB7 are outputs only, their input function was removed. Use bits 0-6 for inputs.');
   if(i>=2&&i<=4)st.last[port]=mxPins(p,st,port);
   if(i==0||i==10||i==6)drvDirty();st.n++;ver++}
  mxNext(st);if(M&&M.setPin)M.setPin();return true},
 read(p,st,ack,t){const {port,i}=mxLoc(st,st.ptr),R=st.r[port];let v=0;
  if(i<=10){if(i==9){const pins=mxPins(p,st,port);v=pins^(R[1]&R[0]);if(R[7]){R[7]=0;mxIntPins(p,st)}}else if(i==8){v=R[8];if(R[7]){R[7]=0;mxIntPins(p,st)}}else v=R[i]}
  mxNext(st);return v&255},
 stop(){},
 tick(p,st,t){const pw=devPower(p);if(!pw.on){if(st.on){mxReset(st);st.on=false;drvDirty()}return}st.on=true;mxIntCheck(p,st,t)},
 drive:(p,st,pin)=>{if(!st.on||!devPower(p).on)return null;
  if(pin=='INTA'||pin=='INTB'){const io=st.r[0][5],act=pin=='INTA'?st.ia:st.ib,odr=(io>>2)&1,pol=(io>>1)&1;if(odr)return act?0:null;return act?(pol?1:0):(pol?0:1)}
  const m=/^P([AB])(\d)$/.exec(pin);if(!m)return null;const port=m[1]=='A'?0:1,b=+m[2],R=st.r[port];if((R[0]>>b)&1)return null;return (R[10]>>b)&1},
 links:()=>[['VCC','VCC.2'],['VCC','VCC.3'],['GND','GND.2'],['GND','GND.3']],
 ins:p=>{const st=devOf(p),hx=v=>hex2(v)+'h';return `<span>address (A2-A0 pads)</span>${svSel(p,'addr',Array.from({length:8},(_,i)=>['0x2'+i,'0x2'+i+(i==7?' (all pads high: the board\'s default)':'')]),'0x27')}`
  +`<span>VCC 1.8-5.5 V, GND, SDA, SCL (I²C up to 1.7 MHz; the board has pull-ups). Each port: IODIR (1 = input), GPPU (100 k pull-ups), GPIO (read the pins / write the outputs), OLAT; interrupts with GPINTEN, INTCON, DEFVAL on INTA / INTB (active low). GPA7 and GPB7 are outputs only. Now: IODIRA ${hx(st.r[0][0])} GPIOA latch ${hx(st.r[0][10])}, IODIRB ${hx(st.r[1][0])} GPIOB latch ${hx(st.r[1][10])}.</span>`},
 svg:(p,pw)=>{const st=devOf(p),u=p.id,on=pw&&pw.on,W=mm6(36.5),H=mm6(24),x0=-34,y0=-176;
  const pinLed=(n)=>{if(!on||!run||!M)return '';const m=/^P([AB])(\d)$/.exec(n);if(!m)return '';const port=m[1]=='A'?0:1,b=+m[2];if((st.r[port][0]>>b)&1)return '';return (st.r[port][10]>>b)&1?'#ffd84a':''};
  const Y=`url(#a6yel${u})`,glow=(x,y,c)=>c?`<circle cx="${x}" cy="${y}" r="9" fill="${c}" opacity=".55"/>`:'';
  // Waveshare's blue board, 36.5 x 24 mm: the white PH2.0 connector on the left end, two rows of header pins on yellow spacers, MCP23017 (SSOP-28),
  // the PWR lamp, the A0-A2 solder jumpers and the six holes and two mounting holes at the right end
  let s=a6defs(u)+a6board(u,x0,y0,W,H,'wblue',8)
   +a6trace('M40 -140V-118M60 -140V-118M80 -140V-120M100 -140V-120M120 -140V-120M140 -140V-120M160 -140V-120M180 -140V-120M40 -10V-60M60 -10V-60M80 -10V-62M100 -10V-62M120 -10V-62M140 -10V-62M160 -10V-62M180 -10V-62M10 -136H-6M10 -60H-6M240 -84H196M240 -64H196')
   +a6hole(u,x0+W-13,y0+13,5.2,false,1.6)+a6hole(u,x0+W-13,y0+H-12,5.2,false,1.6)
   +`<g transform="translate(${x0+40} ${y0+38}) rotate(90)">${a6jst(u,0,0,6,mm6(2),46,true)}</g>`
   +a6led(u,x0+52,y0+92,8,13,'#3aff5a',on)+a6silk(x0+50,y0+114,'PWR',6.2,'middle','#eaf2ff',-90)
   +a6box(x0+46,y0+64,26,13)+a6res(u,x0+48,y0+66,22,9,'102')+a6box(x0+46,y0+122,26,13)+a6cap(u,x0+48,y0+124,22,9)
   +a6ic(u,76,-112,80,42,14,'MCP23017','E/SS')
   +a6box(52,-104,14,26)+a6res(u,54,-102,22,10,'',true)+a6box(52,-70,14,26)+a6cap(u,54,-68,22,10,true)
   +[['A2',176,-128],['A1',176,-108],['A0',176,-88]].map(([n,x,y],k)=>{const hi=(mxAddr(p)>>(2-k))&1;return `<rect x="${x}" y="${y}" width="9" height="11" rx="1" fill="url(#a6tin${u})"/><rect x="${x+12}" y="${y}" width="9" height="11" rx="1" fill="url(#a6tin${u})"/>`
     +(hi?'':`<rect x="${x+3}" y="${y+2}" width="15" height="7" rx="3" fill="url(#a6tin${u})"/>`)+a6silk(x-3,y+8.5,n,6,'end','#eaf2ff')}).join('')
   +a6box(190,-60,22,13)+a6cap(u,192,-58,18,9)
   +['PA7','PA6','PA5','PA4','PA3','PA2','PA1','PA0','GND.2','VCC.2'].map((n,i)=>{const x=40+i*20;return a6hdr(u,x,-150,Y)+glow(x,-150,pinLed(n))+a6silk(x,-132,n.replace('.2',''),5.4)}).join('')
   +['PB0','PB1','PB2','PB3','PB4','PB5','PB6','PB7','GND','VCC'].map((n,i)=>{const x=40+i*20;return a6hdr(u,x,0,Y)+glow(x,0,pinLed(n))+a6silk(x,-14.5,n,5.6)}).join('')
   +['VCC.3','GND.3','SDA','SCL','INTA','INTB'].map((n,i)=>a6pad(u,240,-124+i*20,false,i==0,false)+a6silk(231,-120.5+i*20,n.replace('.3',''),5.4,'end','#eaf2ff')).join('');
  return s+(run&&M&&on?svState(p,120,-190,'A '+hex2(mxPins(p,st,0))+'h · B '+hex2(mxPins(p,st,1))+'h'):'')},
 box:[-42,-204,300,222],pins:{PA7:[40,-150],PA6:[60,-150],PA5:[80,-150],PA4:[100,-150],PA3:[120,-150],PA2:[140,-150],PA1:[160,-150],PA0:[180,-150],'GND.2':[200,-150],'VCC.2':[220,-150],
  PB0:[40,0],PB1:[60,0],PB2:[80,0],PB3:[100,0],PB4:[120,0],PB5:[140,0],PB6:[160,0],PB7:[180,0],GND:[200,0],VCC:[220,0],'VCC.3':[240,-124],'GND.3':[240,-104],SDA:[240,-84],SCL:[240,-64],INTA:[240,-44],INTB:[240,-24]},
 cat:'MCP23017 16-bit I/O expander (Waveshare board, I²C)',wk:'board-mcp23017'};
regSensor('mcp23017',mxSpec);D.mcp23017.i2c=1;mxSpec.nobus=0;

// ---------- WS2812B addressable RGB LED strip, 60 LEDs a metre (the user's photos: the white flexible strip with 5050 LEDs; the reel). 10 mm wide, 16.7 mm
// from LED to LED, drawn 1:1 (8 LEDs = 133 mm = 1050 px). Wires at the start: red +5V, green DIN, white GND.
// CHECKED 20 Dec 2026 against the WS2812B data sheet (Worldsemi): VDD 3.5-5.3 V; input high above 0.7 x VDD (3.5 V at 5 V), low below 0.3 x VDD; 800 kHz
//   NRZ: a 0 is 0.4 µs high then 0.85 µs low, a 1 is 0.8 µs high then 0.45 µs low (±150 ns), low for more than 50 µs = reset (the colours shown);
//   24 bits a LED in the order G R B, most significant bit first; each LED keeps the first 24 bits and passes the rest on. The newer version (WS2812B
//   V5) shortens T0H to 0.22-0.38 µs and needs 280 µs of reset.
//   Assumed: a high of up to 0.58 µs is a 0 and from 0.58 µs a 1 (both versions read so); about 12 mA a colour at full brightness and 1 mA idle per LED.
const WSN=p=>clamp(Math.round(sv(p,'leds',8)),1,30),WSP=p=>mm6(1000/(+((p.attrs||{}).density)||60));
regSensor('ws2812',{name:'WS2812B LED strip',vmin:0,vmax:99,evt:1,group:'LEDs and sound',pos:[300,420],
 attrs:{leds:'8',density:'60'},
 state:()=>({lv:0,rt:null,ft:null,bits:[],col:[],frames:0,ltok:0,lastLatch:null,bad:0}),
 pw:p=>g6sup(p,'5V','GND'),
 tick(p,st,t){const v=I2CD.ws2812.pw(p);if(v>6)partFail(p,st,fmtV(v)+' V on +5V: above the WS2812B\'s absolute maximum (6-7 V): the LEDs are destroyed.');
  if(v>0&&v<3.5)mwarn(p,st,'v','+5V is '+fmtV(v)+' V: the WS2812B needs 3.5-5.3 V.');if(v<3.5||st.burnt)return;
  const l=g6lv(p.id+':DIN')===1?1:0;if(l===st.lv)return;st.lv=l;
  if(l){if(st.ft!=null&&t-st.ft>50e-6)wsLatch(p,st,st.ft);st.rt=t;
   const nv=netVolt(p.id+':DIN');if(nv&&nv.v<0.7*v)mwarn(p,st,'vih','DIN is driven to '+fmtV(nv.v)+' V but the WS2812B needs 0.7 x VDD = '+(0.7*v).toFixed(2)+' V for a high at '+fmtV(v)+' V: outside the data sheet (many strips still work, some flicker). Use a level shifter (74HCT125) or feed the strip from about 4.5 V.')}
  else if(st.rt!=null){const h=(t-st.rt)*1e6;st.ft=t;
   if(h>5){mwarn(p,st,'long','DIN stayed high for '+h.toFixed(1)+' µs: no WS2812B bit is that long (0.4 µs = 0, 0.8 µs = 1). Check the timing.');st.bad++;return}
   const bit=h>=0.58?1:0;if((bit==0&&(h<0.2||h>0.55))||(bit==1&&h>1.0))mwarn(p,st,'t'+bit,'a '+bit+' bit was '+(h*1000).toFixed(0)+' ns high: the data sheet wants '+(bit?'800':'400')+' ns ±150 ns. The LED may read it wrong.');
   if(h>0.55&&h<0.65)mwarn(p,st,'amb','a high of '+(h*1000).toFixed(0)+' ns is right between a 0 (400 ns) and a 1 (800 ns): the LED may read either.');
   st.bits.push(bit);if(!st.pend)wsArm(p,st)}},
 drive:()=>null,
 moving:(p,st)=>st.col.some(c=>c&&(c[0]||c[1]||c[2])),
 ins:p=>{const st=devOf(p),n=WSN(p),I=st.col.slice(0,n).reduce((a,c)=>a+(c?(c[0]+c[1]+c[2])/255*12:0),n);return numIn(p,'leds','LEDs',1,30,1,8,'')+`<span>density</span>${svSel(p,'density',[['30','30 a metre'],['60','60 a metre'],['144','144 a metre']],'60')}`
  +`<span>+5V and GND from a 5 V supply (60 mA a LED at full white: ${n} LEDs up to ${(n*0.06).toFixed(2)} A), its GND joined to the board's; DIN from a pin (through about 330 ohm). Send 24 bits a LED, green, red, blue, most significant bit first: a 0 is 0.4 µs high and 0.85 µs low, a 1 is 0.8 µs high and 0.45 µs low; then keep DIN low for at least 50 µs (280 µs for newer strips) to show them. Frames shown: ${st.frames}; about ${Math.round(I)} mA now.</span>`},
 svg:(p,pw)=>{const st=devOf(p),u=p.id,n=WSN(p),P=WSP(p),Wd=mm6(10),L=mm6(5),y0=-Wd-40,on=I2CD.ws2812.pw(p)>=3.5,cy=y0+Wd/2;
  // the white 10 mm flex strip, as in the photo: a 5050 package per LED (white body, round lens with the three dies), its capacitor, the silkscreen
  // box and arrow, and at each cut line the three copper pads (+5V, Din / Do, GND)
  let s=a6defs(u)+`<rect x="62" y="${y0+3}" width="${n*P+10}" height="${Wd}" rx="3" fill="#000" opacity=".15"/><rect x="60" y="${y0}" width="${n*P+10}" height="${Wd}" rx="3" fill="#f6f6f2" stroke="#cfcfc8"/>`
   +`<rect x="60" y="${y0}" width="${n*P+10}" height="4" rx="2" fill="#fff"/><path d="M60 ${y0+Wd-3}h${n*P+10}" stroke="#dcdcd4" stroke-width="2"/>`;
  const pads=x=>[y0+14,cy,y0+Wd-14].map(y=>`<rect x="${(x-9).toFixed(1)}" y="${(y-5).toFixed(1)}" width="7" height="10" rx="1.5" fill="#d98c4e"/><rect x="${(x+2).toFixed(1)}" y="${(y-5).toFixed(1)}" width="7" height="10" rx="1.5" fill="#d98c4e"/>`).join('')+`<path d="M${x.toFixed(1)} ${y0+2}v${Wd-4}" stroke="#9a9a92" stroke-width="1" stroke-dasharray="3 3"/>`;
  s+=pads(66);
  for(let i=0;i<n;i++){const x=70+i*P+P/2,c=on&&st.col[i]||[0,0,0],lit=c[0]+c[1]+c[2]>0,col=`rgb(${Math.min(255,c[0]*1.2)|0},${Math.min(255,c[1]*1.2)|0},${Math.min(255,c[2]*1.2)|0})`,br=Math.max(c[0],c[1],c[2])/255;
   s+=`<rect x="${(x-L/2-4).toFixed(1)}" y="${(cy-L/2-4).toFixed(1)}" width="${L+8}" height="${L+8}" fill="none" stroke="#6b6b66" stroke-width=".9"/>`
    +`<rect x="${(x-L/2+1.5).toFixed(1)}" y="${(cy-L/2+2.5).toFixed(1)}" width="${L}" height="${L}" rx="2" fill="#000" opacity=".18"/><rect x="${(x-L/2).toFixed(1)}" y="${(cy-L/2).toFixed(1)}" width="${L}" height="${L}" rx="2" fill="url(#a6wh${u})" stroke="#c6c6bf"/>`
    +`<path d="M${(x+L/2-6).toFixed(1)} ${(cy-L/2).toFixed(1)}l6 6v-6z" fill="#bdbdb5"/>`
    +(lit?`<circle cx="${x.toFixed(1)}" cy="${cy.toFixed(1)}" r="${(L*1.1).toFixed(1)}" fill="${col}" opacity="${(.18+.3*br).toFixed(2)}"/>`:'')
    +`<circle cx="${x.toFixed(1)}" cy="${cy.toFixed(1)}" r="${(L*0.38).toFixed(1)}" fill="${lit?col:'#eceadb'}" stroke="#d7d4c2"/>`
    +(lit?`<circle cx="${x.toFixed(1)}" cy="${cy.toFixed(1)}" r="${(L*0.2).toFixed(1)}" fill="#fff" opacity="${(.4+.5*br).toFixed(2)}"/>`
        :[[-5,'#c23a3a'],[0,'#3aa04a'],[5,'#3a5fc2']].map(([d,cc])=>`<rect x="${(x+d-1.6).toFixed(1)}" y="${(cy-2.4).toFixed(1)}" width="3.2" height="4.8" fill="${cc}" opacity=".55"/>`).join('')+`<rect x="${(x-4).toFixed(1)}" y="${(cy+4).toFixed(1)}" width="8" height="2.4" fill="#5a5a52" opacity=".6"/>`)
    +a6cap(u,x+L/2+6,y0+8,13,7,false,'#3a3430')
    +`<path d="M${(x+L/2+11).toFixed(1)} ${y0+Wd-12}h8m-3 -3l3 3l-3 3" fill="none" stroke="#6b6b66" stroke-width="1.2"/>`
    +pads(70+(i+1)*P)}
  s+=a6silk(64,y0+10,'+5V',4.6,'end','#6b6b66')+a6silk(64,cy+2,'Din',4.6,'end','#6b6b66')+a6silk(64,y0+Wd-8,'GND',4.6,'end','#6b6b66');
  const W=[['#d72d2d','5V',y0+14],['#2a9a3e','DIN',cy],['#f2f2ee','GND',y0+Wd-14]];
  s+=W.map(([c,nm,yy],i)=>a6wire(`M62 ${yy}C30 ${yy} ${i*20} ${y0+20} ${i*20} -14`,c,3.2)).join('')
   +`<rect x="-10" y="-16" width="60" height="14" rx="2" fill="url(#a6wh${u})" stroke="#b9bcb4"/>`+W.map((w,i)=>`<rect x="${i*20-2.5}" y="-12" width="5" height="6" fill="url(#a6au${u})"/>`).join('')
   +W.map(([c,nm],i)=>upright(p,i*20,10,svTag(i*20,10,nm,'middle'))).join('');
  return s+(run&&M&&on?svState(p,70+n*P/2,y0-12,st.frames+' frame'+(st.frames==1?'':'s')):'')},
 box:[-12,-mm6(10)-56,mm6(1000/60)*8+90,mm6(10)+72],pins:{'5V':[0,0],DIN:[20,0],GND:[40,0]},cat:'WS2812B addressable LED strip (60 a metre)',wk:'board-ws2812'});
// one look at a time for the reset: 51 µs after the last falling edge (again if more bits came meanwhile)
function wsArm(p,st){if(!M)return;st.pend=true;(M.schedRT||M.schedExt||M.sched)(M.cy+usCy(Math.max(1,(st.ft+51e-6-simNow())*1e6)),()=>{st.pend=false;if(!M)return;
 if(st.lv===0&&simNow()-st.ft>=50e-6)wsLatch(p,st,st.ft);else if(st.lv===0&&st.bits.length)wsArm(p,st)})}
// a reset (low for over 50 µs) shows what came in; the LEDs that got no data keep their colour
function wsLatch(p,st,at){const b=st.bits;if(!b.length)return;const n=WSN(p);st.bits=[];
 for(let i=0;i<n&&(i+1)*24<=b.length;i++){const v=k=>{let x=0;for(let j=0;j<8;j++)x=(x<<1)|b[i*24+k*8+j];return x};st.col[i]=[v(1),v(0),v(2)]}
 if(b.length%24)mwarn(p,st,'part','a frame of '+b.length+' bits is not a whole number of LEDs (24 bits each): the last LED\'s colour is cut off.');
 if(st.lastLatch!=null&&at-st.lastLatch<280e-6+b.length*1.25e-6)mwarn(p,st,'res','the reset gap before this frame was under 280 µs: the original WS2812B (50 µs) shows it, the newer WS2812B V5 needs 280 µs and may not.');
 st.lastLatch=at;st.frames++;ver++;rdraw()}
