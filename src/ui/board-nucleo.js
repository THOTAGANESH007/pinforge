// ---------- board: NUCLEO-F411RE (STM32F411RET6), drawing in board-nucleo-art.js (from the user's photos, ST user manual UM1724)
// Default solder bridges as the board ships: PA2 / PA3 (USART2) go only to the ST-LINK virtual COM port (the Serial Monitor), not to D1 / D0
// or CN10-35 / 37; PC14 / PC15 to the 32.768 kHz crystal X2 and PH0 / PH1 to the ST-LINK's 8 MHz MCO (not on CN7). B1 USER: PC13, with a
// 4.7 kOhm pull-up on the board, low while pressed. LD2 (green): PA5 through 510 Ohm to GND (also D13). LD3 (red): 5 V power. LD1: ST-LINK.
const NUCB={b1:false};
BOARDS.nucleo=(()=>{
 const R=NUC_ROWS,ORD=['cn7o','cn7e','cn10o','cn10e','cn6','cn8','cn5','cn9'];
 const AN={};for(let i=0;i<8;i++)AN['PA'+i]='ADC1_IN'+i;AN.PB0='ADC1_IN8';AN.PB1='ADC1_IN9';for(let i=0;i<6;i++)AN['PC'+i]='ADC1_IN'+(10+i);
 const ARD={PB8:'D15',PB9:'D14',PA5:'D13',PA6:'D12',PA7:'D11',PB6:'D10',PC7:'D9',PA9:'D8',PA8:'D7',PB10:'D6',PB4:'D5',PB5:'D4',PB3:'D3',PA10:'D2',PA0:'A0',PA1:'A1',PA4:'A2',PB0:'A3',PC1:'A4',PC0:'A5'};
 const NOTE={PA5:'LD2 green LED',PC13:'B1 USER button (pull-up on the board, low when pressed)',PA13:'SWDIO (ST-LINK)',PA14:'SWCLK (ST-LINK)',PB3:'SWO',PA0:'3.3 V only (not 5 V tolerant)'};
 const SUP={'3V3':'3.3 V (+3V3, IOREF, AVDD, VDD, VBAT)','5V':'5 V (+5V, U5V: from the USB)',GND:'ground',E5V:'E5V: external 5 V input (JP5 is on U5V: not connected)',VIN:'VIN: 7-12 V input to the 5 V regulator (not used: the board runs from USB)',
  BOOT0:'BOOT0 (pulled low on the board)',RESET:'NRST (B2 RESET)',NC:'not connected'};
 const tip=l=>{if(SUP[l])return SUP[l];const af=typeof F411_AF!='undefined'&&F411_AF[l]?Object.keys(F411_AF[l]).filter(s=>!/^(SYS|RCC_OSC|I2S|SDIO|USB|RTC_REFIN)/.test(s)):[];
  return l+(ARD[l]?' ('+ARD[l]+')':'')+' · GPIO'+(af.length?', '+af.join(', '):'')+(AN[l]?', '+AN[l]:'')+(NOTE[l]?' · '+NOTE[l]:'')};
 const p=makePins(ORD.map(k=>({ls:R[k].ls,x:R[k].x,y:R[k].y,dy:20,d:R[k].d})),tip);
 // what the real board prints beside each pin (user, 25 Dec 2026: names as the real board shows them): the Arduino headers' silkscreen
 // (SCK/D13, A0, +3V3 ...); the Morpho headers CN7 / CN10 have no pin names on the board (only on hover in the simulator)
 const PRN=new Map();let pi=0;ORD.forEach(k=>R[k].ls.forEach((_,i)=>{PRN.set(p.BN[pi++].id,/^cn[5689]$/.test(k)?NUC_PRINT[k][i]:null)}));
 const UN=['usart2','usart1','usart6'];
 const lab=pp=>pp?'P'+'ABCDEFGH'[pp[0]]+pp[1]:null;
 // the pin a signal uses now (its alternate function selected), or the first one it can use (for messages and the bus models)
 const sig=(inst,k,def)=>{const q=M&&M.pinsOf?M.pinsOf(inst)[k]:null;return q?lab(q):def};
 const SPID=[{ssel:'PA4',sck:'PA5',miso:'PA6',mosi:'PA7'},{ssel:'PB12',sck:'PB13',miso:'PB14',mosi:'PB15'},{ssel:'PA15',sck:'PC10',miso:'PC11',mosi:'PC12'},{ssel:'PB12',sck:'PB13',miso:'PA11',mosi:'PA1'},{ssel:'PB1',sck:'PB0',miso:'PA12',mosi:'PA10'}];
 return{id:'nucleo',name:'NUCLEO-F411RE',...p,svg:nucleoSvg,bg:nucleoBg(),vb:'0 0 760 720',
  pcb:[NUC.X0,NUC.Y0,NUC.X0+70*NUC.MM,NUC.Y0+82.5*NUC.MM],ink:'#2d6fd0',inkHalo:'#ffffff',inkFont:'Arial,Helvetica,sans-serif',   // the board's silkscreen (pin-tags.js)
  print:id=>PRN.has(id)?PRN.get(id):null,

  ports:8,npins:16,gpio:/^P[A-H]\d+$/,pn:(p,i)=>'P'+'ABCDEFGH'[p]+i,parse:l=>{const m=/^P([A-H])(\d+)$/.exec(l);return m?['ABCDEFGH'.indexOf(m[1]),+m[2]]:null},
  utx:['PA2','PA9','PC6'],usInst:UN,uartName:k=>['USART2','USART1','USART6'][k],create:h=>pfEngine().STM32F411(h),target:'stm32f411',flashBase:0x08000000,flashSize:0x80000,
  vecOk:(sp,rv)=>sp>=0x20000000&&sp<=0x20020000&&rv>=0x08000000&&rv<0x08080000,
  blank:'#include <stdint.h>\n#include "stm32f4xx.h"\n\nint main(void) {\n    /* your code here */\n    for (;;) {\n    }\n}\n',
  status:'STM32F411RE · 16 MHz HSI',serialName:'USART2 (ST-LINK)',baud:115200,diagType:'board-nucleo-f411re',noParts:new Set(),noI2C:false,noSPI:false,i2c0:1,
  spiPins:k=>{const d=SPID[k];if(!d)return null;const i='spi'+(k+1);return{ssel:sig(i,'nss',d.ssel),sck:sig(i,'sck',d.sck),miso:sig(i,'miso',d.miso),mosi:sig(i,'mosi',d.mosi)}},
  spiName:k=>'SPI'+(k+1),spiNssPin:true,spiHint:{mode:'SPI_CR1.CPOL / CPHA',slow:'use a larger divider in SPI_CR1.BR',busy:'SPI BSY = 0'},
  i2cPins:k=>{const d=[['PB8','PB9'],['PB10','PB3'],['PA8','PC9']][k];if(!d)return null;const i='i2c'+(k+1);return[sig(i,'scl',d[0]),sig(i,'sda',d[1])]},
  adcPin:ch=>ch<8?'PA'+ch:ch==8?'PB0':ch==9?'PB1':ch<16?'PC'+(ch-10):null,
  // B1 USER on PC13: the board's 4.7 kOhm pull-up, or GND while the button is held (netlist.js: sense)
  pinDrv:l=>l=='PC13'?(NUCB.b1?0:1):null,
  btn:(b,down)=>{if(b=='B1'){NUCB.b1=down;ver++;if(M&&M.setPin)M.setPin()}else if(b=='B2'&&!down&&M&&run){if(M.rstFlag)M.rstFlag('pin');M.reset('pin');log('B2 RESET: the chip restarts (RCC_CSR.PINRSTF)')}},
  // voltage limits (damage.js), data sheet DS10314: VDD 1.7-3.6 V, absolute maximum 4.0 V; every I/O 5 V tolerant (FT: 5.5 V, absolute VDD + 4 V)
  // except PA0-WKUP (TC: VDD + 0.3 V) and any pin in analog mode; the 5 V rail is the USB's (U5V)
  rails:{'5V':{op:5.5,abs:6.0,what:'the board\'s 5 V (from the USB, U5V)'},'3V3':{op:3.6,abs:4.0,what:'the STM32F411 supply (1.7-3.6 V)'}},
  vlim:l=>{const q=/^P([A-H])(\d+)$/.exec(l),an=q&&M&&M.pinMode&&M.pinMode('ABCDEFGH'.indexOf(q[1]),+q[2])===3;
   if(l=='PA0')return{op:3.6,abs:4.0,ft:0,kind:'PA0 (A0) is the one STM32F411 pin that is not 5 V tolerant (TC in the data sheet)'};
   if(an)return{op:3.6,abs:4.0,ft:0,an:1,kind:l+' is in analog mode: a 5 V tolerant pin is not 5 V tolerant then'};
   return{op:5.5,abs:7.3,ft:1,kind:'5 V tolerant pin: 5.5 V at most'}},
  dmgAt:[310,20],
  addPos:(ty,n)=>({lcd:[620,120],seg7:[620,300],seg4:[620,420],kp:[620,560],buzz:[640,620],rgb:[640,620],sw:[640,620],bar:[620,300]})[ty]||[640+(n%2)*60,120+(n%6)*90]}})();
// the dynamic layer: LD1 (ST-LINK: green while the program runs), LD2 (green, PA5 high; PWM sets the brightness), LD3 (red, 5 V), the buttons
function nucleoSvg(){const{X0,Y0,MM}=NUC,x=v=>+(X0+v*MM).toFixed(2),y=v=>+(Y0+v*MM).toFixed(2),s=v=>+(v*MM).toFixed(2);
 const a=S.PA5,ld2=a&&a.m=='OUTPUT'&&!a.od?(a.pw!=null?a.pw:a.o?1:0):0;
 const led=(cx,cy,on,c,off)=>`<rect x="${x(cx-.8)}" y="${y(cy-.4)}" width="${s(1.6)}" height="${s(.8)}" rx="${s(.15)}" fill="${on>0?c:off}"/>`+(on>0?`<circle cx="${x(cx)}" cy="${y(cy)}" r="${s(2.2)}" fill="${c}" opacity="${(.15+.3*on).toFixed(2)}"/>`:'');
 let h=led(44.6,37.6,ld2,'#3dff6a','#cfe8d2')+led(49.4,26.1,1,'#ff3b30','#f0d0cc');
 h+=`<rect x="${x(57.2)}" y="${y(3.3)}" width="${s(2.4)}" height="${s(1.6)}" rx="${s(.3)}" fill="${run?'#3dd65a':'#efe9d7'}" stroke="#b3ab92" stroke-width=".6"/>`;
 // B1 USER (blue) and B2 RESET (black): press with the pointer
 const b1=NUCB.b1;
 h+=`<g data-nb="B1" style="cursor:pointer"><rect data-nb="B1" x="${x(17.1)}" y="${y(26.6)}" width="${s(6.2)}" height="${s(6.2)}" fill="transparent"/><circle data-nb="B1" cx="${x(20.2)}" cy="${y(29.7)}" r="${s(b1?1.6:1.75)}" fill="${b1?'#1d5fcf':'url(#nu-bl)'}" stroke="#0d3a85" stroke-width=".7"/>`+
  (b1?'':`<circle data-nb="B1" cx="${x(19.7)}" cy="${y(29.2)}" r="${s(.55)}" fill="#9cc6ff" opacity=".7"/>`)+`</g>`;
 h+=`<rect data-nb="B2" x="${x(38.6)}" y="${y(26.6)}" width="${s(6.2)}" height="${s(6.2)}" fill="transparent" style="cursor:pointer"/>`;
 return h}
