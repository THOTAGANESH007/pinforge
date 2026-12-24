// ---------- the NUCLEO-F411RE (MB1136 rev C) drawing, at the board's real size: 70 x 82.5 mm, 7.874 px per mm (20 px = 2.54 mm, the pin grid).
// Layout from photos of the board (Nucleo-64, ST user manual UM1724): the ST-LINK/V2-1 part on top (mini USB, LD1, CN2, CN4 SWD, its MCU and
// 8 MHz crystal) behind a row of break-off slots; below it USER B1 (blue) and RESET B2 (black), JP5 / JP6, LD2 / LD3, the 3.3 V regulator,
// the STM32F411RET6 (LQFP64), the 32.768 kHz crystal X2 and the empty HSE footprint X3; the ST morpho headers CN7 / CN10 (2 x 19, male) on the
// edges and the ARDUINO Uno R3 headers CN6 / CN8 / CN5 / CN9 (female) inside them. Pins are snapped to the 2.54 mm grid: CN9 is drawn 0.06"
// higher than on the board (the Arduino 0.16" step), CN6 / CN8 / CN5 / CN9 are on the grid of the left ARDUINO header.
const NUC={X0:34.4,Y0:44.1,MM:7.874};
// pin rows: [x, first y, [labels top to bottom], direction]. Labels are the board's logic names (GPIO or a supply); NUC_TIPS gives the printed name.
const NUC_ROWS=(()=>{const L=(n,a)=>a;
 const cn7o=['PC10','PC12','3V3','BOOT0','NC','NC','PA13','PA14','PA15','GND','PB7','PC13','NC','NC','NC','NC','3V3','PC2','PC3'];        // CN7 odd pins 1-37 (outer)
 const cn7e=['PC11','PD2','E5V','GND','NC','3V3','RESET','3V3','5V','GND','GND','VIN','NC','PA0','PA1','PA4','PB0','PC1','PC0'];          // CN7 even pins 2-38 (inner)
 const cn10o=['PC9','PB8','PB9','3V3','GND','PA5','PA6','PA7','PB6','PC7','PA9','PA8','PB10','PB4','PB5','PB3','PA10','NC','NC'];        // CN10 odd pins 1-37 (inner)
 const cn10e=['PC8','PC6','PC5','5V','NC','PA12','PA11','PB12','NC','GND','PB2','PB1','PB15','PB14','PB13','GND','PC4','NC','NC'];       // CN10 even pins 2-38 (outer)
 return{cn7o:{x:60,y:300,ls:cn7o,d:[-1,0]},cn7e:{x:80,y:300,ls:cn7e,d:[-1,0]},cn10o:{x:540,y:300,ls:cn10o,d:[1,0]},cn10e:{x:560,y:300,ls:cn10e,d:[1,0]},
  cn6:{x:120,y:380,ls:['NC','3V3','RESET','3V3','5V','GND','GND','VIN'],d:[1,0]},cn8:{x:120,y:560,ls:['PA0','PA1','PA4','PB0','PC1','PC0'],d:[1,0]},
  cn5:{x:500,y:280,ls:['PB8','PB9','3V3','GND','PA5','PA6','PA7','PB6','PC7','PA9'],d:[-1,0]},cn9:{x:500,y:500,ls:['PA8','PB10','PB4','PB5','PB3','PA10','NC','NC'],d:[-1,0]}}})();
// the name printed next to each pin (connector, pin number, its silkscreen name)
const NUC_PRINT={cn7o:['PC10','PC12','VDD','BOOT0','NC','NC','PA13','PA14','PA15','GND','PB7','PC13','PC14','PC15','PH0','PH1','VBAT','PC2','PC3'],
 cn7e:['PC11','PD2','E5V','GND','NC','IOREF','RESET','+3V3','+5V','GND','GND','VIN','NC','PA0','PA1','PA4','PB0','PC1','PC0'],
 cn10o:['PC9','PB8','PB9','AVDD','GND','PA5','PA6','PA7','PB6','PC7','PA9','PA8','PB10','PB4','PB5','PB3','PA10','PA2','PA3'],
 cn10e:['PC8','PC6','PC5','U5V','NC','PA12','PA11','PB12','NC','GND','PB2','PB1','PB15','PB14','PB13','AGND','PC4','NC','NC'],
 cn6:['NC','IOREF','RESET','+3V3','+5V','GND','GND','VIN'],cn8:['A0','A1','A2','A3','A4','A5'],
 cn5:['SCL/D15','SDA/D14','AVDD','GND','SCK/D13','MISO/D12','PWM/MOSI/D11','PWM/CS/D10','PWM/D9','D8'],cn9:['D7','PWM/D6','PWM/D5','D4','PWM/D3','D2','TX/D1','RX/D0']};
function nucleoBg(){const{X0,Y0,MM}=NUC,x=v=>+(X0+v*MM).toFixed(2),y=v=>+(Y0+v*MM).toFixed(2),s=v=>+(v*MM).toFixed(2);
 const W=70,H=82.5,BRK=22.6;let h='';
 h+=`<defs><linearGradient id="nu-pcb" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fbfcfd"/><stop offset="1" stop-color="#e9edf1"/></linearGradient>
<linearGradient id="nu-hd" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#202124"/><stop offset=".5" stop-color="#2d2e32"/><stop offset="1" stop-color="#17181a"/></linearGradient>
<linearGradient id="nu-ic" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2b2c2f"/><stop offset="1" stop-color="#141517"/></linearGradient>
<linearGradient id="nu-sv" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#e6e8eb"/><stop offset=".5" stop-color="#b9bdc3"/><stop offset="1" stop-color="#8d9299"/></linearGradient>
<linearGradient id="nu-bl" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#5aa0ff"/><stop offset="1" stop-color="#1b5fd1"/></linearGradient>
<filter id="nu-sh" x="-6%" y="-5%" width="112%" height="112%"><feDropShadow dx="0" dy="4" stdDeviation="5" flood-color="#0f2a20" flood-opacity=".42"/></filter></defs>`;
 // PCB: white solder mask, rounded corners; the break-off line between the ST-LINK part and the target part. The edge (the bare
 // FR4 of a real board's cut edge) and a soft shadow keep the white board apart from the light theme's near-white canvas.
 h+=`<rect x="${x(0)}" y="${y(0)}" width="${s(W)}" height="${s(H)}" rx="${s(1.6)}" fill="url(#nu-pcb)" stroke="#5f6b75" stroke-width="3.5" filter="url(#nu-sh)"/>`;
 for(let i=0;i<9;i++)h+=`<rect x="${x(2.2+i*7.6)}" y="${y(BRK-0.5)}" width="${s(5.6)}" height="${s(1)}" rx="${s(0.5)}" fill="#d7dce2" stroke="#c4cad1" stroke-width=".6"/>`;
 const silk=(tx,ty,t,sz,a,ro)=>`<text x="${x(tx)}" y="${y(ty)}" fill="#2d6fd0" font-size="${s(sz||1.2)}" font-family="Arial,Helvetica,sans-serif" text-anchor="${a||'middle'}"${ro?` transform="rotate(${ro} ${x(tx)} ${y(ty)})"`:''}>${t}</text>`;
 const box=(bx,by,bw,bh,f,st,r)=>`<rect x="${x(bx)}" y="${y(by)}" width="${s(bw)}" height="${s(bh)}" rx="${s(r||0)}" fill="${f}"${st?` stroke="${st}" stroke-width=".8"`:''}/>`;
 const smd=(cx,cy,w,hh,c,rot)=>{const b=`<g${rot?` transform="rotate(90 ${x(cx)} ${y(cy)})"`:''}>`+box(cx-w/2,cy-hh/2,w,hh,c||'#c9a35a','#9a7a3a',.15)+box(cx-w/2,cy-hh/2,w*.28,hh,'#d9dde2')+box(cx+w/2-w*.28,cy-hh/2,w*.28,hh,'#d9dde2')+'</g>';return b};
 const pad=(cx,cy,w,hh)=>box(cx-w/2,cy-hh/2,w,hh,'#d6d9dd','#b8bdc4');
 const qfp=(cx,cy,body,n,pitch,lead,label,lbl2)=>{let g=box(cx-body/2,cy-body/2,body,body,'url(#nu-ic)','#0b0b0c',.3);const k=n/4,span=(k-1)*pitch;
  for(let i=0;i<k;i++){const o=-span/2+i*pitch;g+=box(cx-body/2-lead,cy+o-0.11,lead,0.22,'#cfd3d8')+box(cx+body/2,cy+o-0.11,lead,0.22,'#cfd3d8')+box(cx+o-0.11,cy-body/2-lead,0.22,lead,'#cfd3d8')+box(cx+o-0.11,cy+body/2,0.22,lead,'#cfd3d8')}
  g+=`<circle cx="${x(cx-body/2+1)}" cy="${y(cy-body/2+1)}" r="${s(0.35)}" fill="#3a3b3e"/>`;
  if(label)g+=`<text x="${x(cx)}" y="${y(cy-0.4)}" fill="#c9cbce" font-size="${s(body>8?0.95:0.6)}" font-family="Arial,Helvetica,sans-serif" text-anchor="middle">${label}</text>`;
  if(lbl2)g+=`<text x="${x(cx)}" y="${y(cy+0.9)}" fill="#9fa2a6" font-size="${s(body>8?0.75:0.5)}" font-family="Arial,Helvetica,sans-serif" text-anchor="middle">${lbl2}</text>`;return g};
 // ---- the ST-LINK part (top)
 h+=box(41,0,8,5.6,'url(#nu-sv)','#7d8188',.4)+box(42.2,0.6,5.6,2.4,'#2a2c30')+silk(45,7.2,'CN1',1)+silk(45,8.6,'USB PWR',0.9);          // mini USB
 h+=`<rect x="${x(57.2)}" y="${y(3.3)}" width="${s(2.4)}" height="${s(1.6)}" rx="${s(.3)}" fill="#efe9d7" stroke="#b3ab92" stroke-width=".6"/>`+silk(58.4,2.6,'LD1',.9)+silk(58.4,6.5,'COM',.9);
 h+=box(64.2,1.6,5.08,2.54,'url(#nu-hd)','#000',.2);for(let i=0;i<2;i++)h+=box(65.0+i*2.54,2.5,.7,.7,'#d4b35a');h+=silk(66.7,5.6,'JP1',.8);
 // CN2 (ST-LINK / Nucleo jumpers, both fitted) and the ST-LINK MCU, crystal, small parts
 h+=box(21.6,1.4,5.08,5.08,'url(#nu-hd)','#000',.2);for(let r=0;r<2;r++)h+=box(21.6+r*2.54+0.2,1.5,2.1,4.88,'#121214','#000',.25)+box(21.6+r*2.54+0.75,6.2,1,0.4,'#e7c25e');
 h+=silk(24.1,8.2,'CN2',1)+silk(19.8,3,'ST-LINK',.8,'end')+silk(19.8,5.6,'NUCLEO',.8,'end');
 h+=qfp(34,12.4,7,48,0.5,0.9,'','');
 h+=`<rect x="${x(24.2)}" y="${y(10.3)}" width="${s(4.2)}" height="${s(2.0)}" rx="${s(1)}" fill="url(#nu-sv)" stroke="#8a8e95" stroke-width=".6"/>`+silk(26.3,14.2,'X1',.9);
 h+=smd(29.5,3.6,1.6,0.8)+smd(31.6,3.6,1.6,0.8)+smd(51.4,4.6,1.6,0.8,'#2b2b2b')+smd(53.6,4.6,1.6,0.8,'#2b2b2b')+smd(41,9.6,1.6,0.8)+smd(43,9.6,1.6,0.8,'#2b2b2b')+smd(46.6,10.5,1.6,0.8)+smd(40.8,15.4,1.6,0.8,'#2b2b2b');
 h+=box(56.6,12.6,3.9,4.9,'url(#nu-ic)','#000',.2);for(let i=0;i<4;i++)h+=box(55.9,13.2+i*1.27,0.7,0.4,'#cfd3d8')+box(60.5,13.2+i*1.27,0.7,0.4,'#cfd3d8');h+=silk(58.6,19.4,'U2',.8);
 h+=box(51.6,14.4,2.9,1.6,'#1d1e21')+box(52,16,0.5,0.6,'#cfd3d8')+box(53.6,16,0.5,0.6,'#cfd3d8')+box(52.8,13.8,0.5,0.6,'#cfd3d8')+silk(53,18.8,'T2',.8);
 // CN4 SWD (6 pins) and CN3 TX / RX
 h+=box(3.2,5.6,2.54,15.24,'url(#nu-hd)','#000',.2);for(let i=0;i<6;i++)h+=box(4.12,6.52+i*2.54,.7,.7,'#d4b35a');h+=silk(7.4,4.4,'SWD',.9,'start')+silk(7.4,9,'CN4',.9,'start');
 h+=box(9.6,15.4,5.08,2.54,'url(#nu-hd)','#000',.2);h+=box(10.52,16.32,.7,.7,'#d4b35a')+box(13.06,16.32,.7,.7,'#d4b35a')+silk(10.9,19.6,'RX',.8)+silk(13.4,19.6,'TX',.8)+silk(12.2,14.6,'CN3',.8);
 // ---- the target part
 h+=silk(10.2,25.2,'MB1136',1.15,'start')+silk(10.2,26.8,'rev C',1.15,'start');
 // JP5 (power source: U5V fitted) and JP6 (IDD)
 h+=box(7.4,29.4,7.62,2.54,'url(#nu-hd)','#000',.2)+box(7.6,29.5,4.7,2.34,'#121214','#000',.25)+box(12.66,30.32,.7,.7,'#d4b35a')+silk(8.6,33.4,'U5V',.8)+silk(13.6,33.4,'E5V',.8)+silk(14.4,28.8,'JP5',.8,'start');
 h+=box(33,38.8,2.54,5.08,'url(#nu-hd)','#000',.2)+box(33.1,38.9,2.34,4.88,'#121214','#000',.25)+silk(36.6,41.8,'JP6',.8,'start')+silk(36.6,43.2,'IDD',.8,'start');
 // B1 USER (blue cap) and B2 RESET (black cap): 6 x 6 mm switches; the dynamic layer draws the caps
 h+=`<g data-nbtn-base="B1">`+box(17.1,26.6,6.2,6.2,'#d9dce0','#9aa0a8',.4)+[[17.5,27],[22.3,27],[17.5,31.8],[22.3,31.8]].map(([a,b])=>box(a-.4,b-.4,1.2,1.2,'#c2c6cc')).join('')+`</g>`+silk(20.2,25.6,'USER',.95)+silk(20.2,34.4,'B1',.9);
 h+=box(38.6,26.6,6.2,6.2,'#d9dce0','#9aa0a8',.4)+[[39,27],[43.8,27],[39,31.8],[43.8,31.8]].map(([a,b])=>box(a-.4,b-.4,1.2,1.2,'#c2c6cc')).join('')+silk(41.7,25.6,'RESET',.95)+silk(46.2,30.4,'B2',.9,'start');
 h+=`<circle cx="${x(41.7)}" cy="${y(29.7)}" r="${s(1.75)}" fill="#1b1c1f" stroke="#000" stroke-width=".6"/><circle cx="${x(41.3)}" cy="${y(29.3)}" r="${s(.6)}" fill="#3d3f44"/>`;
 // LD2 (green, PA5) and LD3 (PWR, red): the dynamic layer lights them
 h+=silk(44.6,36.4,'LD2',.85)+silk(49.4,24.9,'LD3',.85)+silk(49.4,28.8,'PWR',.75);
 // the 3.3 V regulator U3, tantalum / ceramic capacitors, resistors
 h+=box(23.4,36.6,3.2,3.4,'#202124')+box(23.9,40,0.6,0.7,'#cfd3d8')+box(25.5,40,0.6,0.7,'#cfd3d8')+box(24.7,35.9,1.6,0.7,'#cfd3d8')+silk(25,42.4,'U3',.8);
 h+=box(16.4,36.4,2.6,1.6,'#e8c33a','#b0922b',.2)+box(16.4,36.4,0.6,1.6,'#a67c1d')+silk(17.7,35.5,'C16',.7);
 h+=smd(29.6,37.2,1.6,0.8)+smd(29.6,39.4,1.6,0.8)+smd(20.6,39.6,1.6,0.8,'#2b2b2b')+smd(44.6,41,1.6,0.8,'#2b2b2b')+smd(46.6,33.2,1.6,0.8)+smd(52.2,27.2,1.6,0.8,'#2b2b2b');
 // the label on the board, the STM32F411RET6 (LQFP64, 10 x 10 mm body) and its decoupling
 h+=`<rect x="${x(28.4)}" y="${y(44.2)}" width="${s(13.4)}" height="${s(3.4)}" fill="#ffffff" stroke="#c9ced5" stroke-width=".6"/>`+
  `<text x="${x(35.1)}" y="${y(46.65)}" fill="#111" font-size="${s(1.5)}" font-weight="700" font-family="Arial,Helvetica,sans-serif" text-anchor="middle">NUCLEO-F411RE</text>`;
 h+=qfp(35,56.6,10,64,0.5,1,'STM32F411RET6','GH21K 93')+silk(35,63.6,'U5',.85);
 for(const [a,b,r] of [[27.6,51,1],[27.6,62,1],[42.4,51.4,1],[42.4,61.4,1],[31,49.2,0],[39,49.2,0],[31,64,0],[39,64,0]])h+=smd(a,b,1.2,0.6,r?'#2b2b2b':'#c9a35a',1);
 // X2 (32.768 kHz) with C26 / C27, the empty X3 footprint (HSE crystal not fitted) with C33 / C34
 h+=`<rect x="${x(22.4)}" y="${y(70.4)}" width="${s(4.4)}" height="${s(1.9)}" rx="${s(.4)}" fill="url(#nu-sv)" stroke="#8a8e95" stroke-width=".6"/>`+silk(24.6,74.5,'X2',.85);
 h+=smd(21.4,68.6,1.2,0.6)+smd(27.8,68.6,1.2,0.6);
 h+=`<rect x="${x(33.4)}" y="${y(69.6)}" width="${s(6.4)}" height="${s(3.2)}" rx="${s(1.4)}" fill="none" stroke="#2d6fd0" stroke-width=".7"/>`+pad(34.4,71.2,1.4,1.8)+pad(38.8,71.2,1.4,1.8)+silk(36.6,75,'X3',.85);
 h+=pad(33.6,74.2,.9,.6)+pad(39.6,74.2,.9,.6)+silk(36.6,77.2,'C33 C34',.7);
 // ---- headers: ST morpho CN7 / CN10 (male, 2 x 19) and ARDUINO CN6 / CN8 / CN5 / CN9 (female)
 const px2mm=v=>(v-X0)/MM,py2mm=v=>(v-Y0)/MM;
 const male=(cx,cy0,n)=>{const bx=px2mm(cx)-1.27,by=py2mm(cy0)-1.27;let g=box(bx,by,5.08,n*2.54,'url(#nu-hd)','#000',.3);
  for(let i=0;i<n;i++)for(let k=0;k<2;k++)g+=box(bx+k*2.54+0.95,by+i*2.54+0.95,0.64,0.64,'#d4b35a');return g};
 const fem=(cx,cy0,n)=>{const bx=px2mm(cx)-1.27,by=py2mm(cy0)-1.27;let g=box(bx,by,2.54,n*2.54,'url(#nu-hd)','#000',.3);
  for(let i=0;i<n;i++)g+=box(bx+0.62,by+i*2.54+0.62,1.3,1.3,'#050506','#3b3c40');return g};
 h+=male(60,300,19)+male(540,300,19)+fem(120,380,8)+fem(120,560,6)+fem(500,280,10)+fem(500,500,8);
 h+=silk(px2mm(70),py2mm(300)-2.2,'CN7',1)+silk(px2mm(550),py2mm(300)-2.2,'CN10',1)+silk(px2mm(120),py2mm(380)-2.2,'CN6',.9)+silk(px2mm(120),py2mm(560)-2.2,'CN8',.9)+silk(px2mm(500),py2mm(280)-2.2,'CN5',.9)+silk(px2mm(500),py2mm(500)-2.2,'CN9',.9);
 // silkscreen next to the ARDUINO headers (inside the board)
 h+='<g class="pn-art">';   // hidden while pin-tags.js prints the names readably
 NUC_PRINT.cn6.forEach((t,i)=>h+=silk(px2mm(120)+2.2,py2mm(380+i*20)+0.42,t,1.0,'start'));
 NUC_PRINT.cn8.forEach((t,i)=>h+=silk(px2mm(120)+2.2,py2mm(560+i*20)+0.42,t,1.0,'start'));
 NUC_PRINT.cn5.forEach((t,i)=>h+=silk(px2mm(500)-2.2,py2mm(280+i*20)+0.42,t,1.0,'end'));
 NUC_PRINT.cn9.forEach((t,i)=>h+=silk(px2mm(500)-2.2,py2mm(500+i*20)+0.42,t,1.0,'end'));
 h+='</g>';
 h+=silk(px2mm(120)+8.4,py2mm(450),'POWER',.95,'middle',-90)+silk(px2mm(120)+8.4,py2mm(610),'ANALOG IN',.95,'middle',-90);
 // pin 1 marks of the morpho headers
 h+=`<path d="M${x(px2mm(60)-2.3)} ${y(py2mm(300)-.7)}l${s(.9)} ${s(.7)}l${-s(.9)} ${s(.7)}z" fill="#2d6fd0"/><path d="M${x(px2mm(560)+2.3)} ${y(py2mm(300)-.7)}l${-s(.9)} ${s(.7)}l${s(.9)} ${s(.7)}z" fill="#2d6fd0"/>`;
 return h}
