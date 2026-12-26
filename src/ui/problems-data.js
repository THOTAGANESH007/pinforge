// ---------- Problem mode labs: the task, the starter code and circuit, and the checks that run the student's build on the emulator (problem-mode.js).
// A check is { t: title, f(H) } where f returns true (passed) or a sentence that says what went wrong and how to fix it.
// H (problem-mode.js) is the record of one headless run: H.isOut(pin), H.edges(pin), H.halves(pin), H.levelAt(pin, t), H.ser, H.serAt(text),
// H.baud, H.clkMax, H.clkAt(t), H.reg(addr), H.diag(re), H.tEnd. Reference solutions: src/problems/<id>.c (tests/e2e_problems.js).
// Pins: the LPC1768 labs keep off P2.0 - P2.10 (on the NSK board something on the board drives them high) and bring their own LED,
// because the PinForge LPC1768 board has no LED on P1.18.
const PB_LED1={parts:[{id:'led1',type:'led',x:150,y:380,attrs:{color:'red'}}],wires:[['led1:A','lpc1768:P1.18','green'],['led1:C','lpc1768:GND.3','black']]};
const PB_CHASER={parts:[{id:'led1',type:'led',x:90,y:380,attrs:{color:'red'}},{id:'led2',type:'led',x:150,y:380,attrs:{color:'yellow'}},{id:'led3',type:'led',x:210,y:380,attrs:{color:'green'}},{id:'led4',type:'led',x:270,y:380,attrs:{color:'blue'}},{id:'btn1',type:'btn',x:360,y:380,attrs:{color:'green'}}],
 wires:[['led1:A','lpc1768:P1.18','green'],['led2:A','lpc1768:P1.19','green'],['led3:A','lpc1768:P1.20','green'],['led4:A','lpc1768:P1.21','green'],['led1:C','lpc1768:GND.3','black'],['led2:C','lpc1768:GND.3','black'],['led3:C','lpc1768:GND.3','black'],['led4:C','lpc1768:GND.3','black'],['btn1:1.l','lpc1768:P1.22','blue'],['btn1:2.l','lpc1768:GND.3','black']]};
const PB_NONE={parts:[],wires:[]};
const PB_PA5={parts:[{id:'led1',type:'led',x:360,y:240,attrs:{color:'red'}}],wires:[['led1:A','bluepill:PA5','green'],['led1:C','bluepill:GND.3','black']]};
const PB_COURSE={slug:'lpc1768',title:'LPC1768 from the registers up',url:'/courses/lpc1768/'};
const PB_ECOURSE={slug:'embedded-c',title:'Embedded C for microcontrollers',url:'/courses/embedded-c/'};
const PB_BTNLED={parts:[{id:'led1',type:'led',x:150,y:380,attrs:{color:'green'}},{id:'btn1',type:'btn',x:270,y:380,attrs:{color:'blue'}}],
 wires:[['led1:A','lpc1768:P1.18','green'],['led1:C','lpc1768:GND.3','black'],['btn1:1.l','lpc1768:P2.10','blue'],['btn1:2.l','lpc1768:GND.3','black']]};
const pbMs=s=>Math.round(s*1000)+' ms';
const pbMed=a=>{if(!a.length)return 0;const b=a.slice().sort((x,y)=>x-y);return b[b.length>>1]};
// "P1.18 is an output", "the LED blinks", "on / off times" for a blink lab
function pbBlinkChecks(pin,reg,target,tol,how){return[
 {t:pin+' is an output',f:H=>H.isOut(pin)||pin+' stays an input. Set bit '+pin.split(/[.]|PC/).pop()+' in '+reg+'.'},
 {t:'The LED blinks',f:H=>{const e=H.edges(pin);if(e.length>=4)return true;if(!H.isOut(pin))return 'Nothing blinks while '+pin+' is an input.';
   return e.length?'The LED changed only '+e.length+' time'+(e.length>1?'s':'')+' in '+pbMs(H.tEnd)+'. '+how:'The LED never changes. '+how}},
 {t:'About '+pbMs(target)+' on and '+pbMs(target)+' off',f:H=>{const h=H.halves(pin);if(h.length<3)return 'Not enough blinks to time them yet.';const m=pbMed(h);
   if(Math.abs(m-target)<=target*tol)return true;return 'The LED changes every '+(m<0.01?(m*1e6).toFixed(0)+' µs':pbMs(m))+'. Aim for '+pbMs(target)+(m<0.01?': wait between the two writes.':'.')}}]}
const PB_TRAFFIC={parts:[{id:'led1',type:'led',x:80,y:380,attrs:{color:'red'}},{id:'led2',type:'led',x:130,y:380,attrs:{color:'yellow'}},{id:'led3',type:'led',x:180,y:380,attrs:{color:'green'}},{id:'led4',type:'led',x:260,y:380,attrs:{color:'red'}},{id:'led5',type:'led',x:310,y:380,attrs:{color:'green'}},{id:'btn1',type:'btn',x:400,y:380,attrs:{color:'blue'}}],
 wires:[['led1:A','lpc1768:P1.18','green'],['led2:A','lpc1768:P1.19','green'],['led3:A','lpc1768:P1.20','green'],['led4:A','lpc1768:P1.21','green'],['led5:A','lpc1768:P1.23','green'],['led1:C','lpc1768:GND.3','black'],['led2:C','lpc1768:GND.3','black'],['led3:C','lpc1768:GND.3','black'],['led4:C','lpc1768:GND.3','black'],['led5:C','lpc1768:GND.3','black'],['btn1:1.l','lpc1768:P2.11','blue'],['btn1:2.l','lpc1768:GND.3','black']]};
// the traffic light at time t: which of car red / yellow / green and walk red / green are lit, as text like "car green, walk red"
function pbTraffic(H,t){const n=[['P1.18','car red'],['P1.19','car yellow'],['P1.20','car green'],['P1.21','walk red'],['P1.23','walk green']].filter(x=>H.levelAt(x[0],t)===1).map(x=>x[1]);return n.join(', ')||'nothing lit'}
const PB_HANG={parts:[{id:'led1',type:'led',x:120,y:380,attrs:{color:'green'}},{id:'btn1',type:'btn',x:240,y:380,attrs:{color:'blue'}},{id:'btn2',type:'btn',x:360,y:380,attrs:{color:'red'}}],
 wires:[['led1:A','lpc1768:P1.18','green'],['led1:C','lpc1768:GND.3','black'],['btn1:1.l','lpc1768:P2.11','blue'],['btn1:2.l','lpc1768:GND.3','black'],['btn2:1.l','lpc1768:P2.12','orange'],['btn2:2.l','lpc1768:GND.3','black']]};
const PB_SERVO={parts:[{id:'sv1',type:'servo',x:200,y:395,attrs:{min:'1000',max:'2000'}},{id:'psu1',type:'psu5',x:470,y:405,attrs:{}}],
 wires:[['psu1:5V','sv1:V+','red'],['psu1:GND','lpc1768:GND.3','black'],['sv1:GND','lpc1768:GND.3','black'],['sv1:PWM','lpc1768:P1.20','orange']]};
// the pulses of a PWM output: [[start time, width in s], ...] from its edges
function pbPulses(H,pin){const e=H.pwmEdges(pin),o=[];for(let i=1;i<e.length;i++)if(e[i-1][1]===1&&e[i][1]===0)o.push([e[i-1][0],e[i][0]-e[i-1][0]]);return o}
const PB_DAC={parts:[{id:'osc1',type:'dso',x:150,y:300,attrs:{tdiv:'0.002',tlev:'1.65',tsrc:'1',e2:'0',e3:'0',e4:'0'}}],wires:[['osc1:CH1','lpc1768:P0.26','yellow'],['osc1:GND','lpc1768:GND.3','black']]};
// the DAC output as times of rising crossings of a level, and the steps: from H.dac [[t, value]]
function pbDacCross(H,lv){const d=H.dac,o=[];for(let i=1;i<d.length;i++)if(d[i-1][1]<lv&&d[i][1]>=lv)o.push(d[i][0]);return o}
const PB_TANK={parts:[{id:'pot1',type:'pot',x:90,y:400,attrs:{}},{id:'rly1',type:'relay',x:320,y:420,attrs:{trigger:'high',coil:'5V'}},{id:'psu1',type:'psu5',x:560,y:580,attrs:{}},{id:'led1',type:'led',x:200,y:380,attrs:{color:'yellow'}},{id:'res1',type:'res',x:180,y:520,attrs:{value:'220'}},{id:'led2',type:'led',x:150,y:380,attrs:{color:'red'}}],
 wires:[['pot1:SIG','lpc1768:P1.31','orange'],['pot1:VCC','lpc1768:3V3.3','red'],['pot1:GND','lpc1768:GND.3','black'],['psu1:5V','rly1:VCC','red'],['psu1:GND','lpc1768:GND.3','black'],['rly1:GND','lpc1768:GND.3','black'],['rly1:IN','lpc1768:P0.4','orange'],['rly1:COM','psu1:5V','red'],['rly1:NO','led1:A','green'],['led1:C','res1:1','green'],['res1:2','lpc1768:GND.2','black'],['led2:A','lpc1768:P1.18','green'],['led2:C','lpc1768:GND.3','black']]};
// the tank level the lab's sensor shows over time (ADC counts)
function pbTank(t){return t<1?819:t<2?2048:t<3?2867:t<4?2048:t<5?3900:t<6?1229:t<7?0:1229}
const PB_SONAR={parts:[{id:'us1',type:'hcsr04',x:160,y:395,attrs:{distance:'20'}},{id:'psu1',type:'psu5',x:470,y:405,attrs:{}}],
 wires:[['psu1:5V','us1:VCC','red'],['psu1:GND','lpc1768:GND.3','black'],['us1:GND','lpc1768:GND.3','black'],['us1:TRIG','lpc1768:P1.27','yellow'],['us1:ECHO','lpc1768:P1.26','green']]};
const pbSonarDist=t=>t<0.5?20:t<1.0?100:t<1.5?5:null;   // what is in front of the lab's sensor over time (null: nothing within 4 m)
// the distances printed between two times
function pbCm(H,t0,t1){const o=[],re=/distance (\d+) cm\n/g;let m;while((m=re.exec(H.ser))){const t=H.serTime(m.index+m[0].length-1);if(t>=t0&&t<t1)o.push(+m[1])}return o}
// ---- I2C device models for the labs' runner (the same behaviour as the page's parts, kept small): every function makes a fresh device
// BH1750 light sensor (data sheet: power down at power-up and after it is reconnected; H-resolution 120 ms, count = lux x 1.2)
function pbBH1750(bus,lux,present){const d={bus,addr:0x23,on:false,meas:null,raw:0,rd:0,was:true};
 const step=t=>{while(d.meas&&t>=d.meas.end){d.raw=Math.max(0,Math.min(65535,Math.round(lux(d.meas.end)*1.2)));if(d.meas.once){d.meas=null;d.on=false}else d.meas.end+=d.meas.dt}};
 d.present=t=>{const p=!present||present(t);if(p&&!d.was){d.on=false;d.meas=null;d.raw=0}d.was=p;return p};
 d.start=(rw,t)=>{step(t);d.rd=0;return true};
 d.write=(b,t)=>{step(t);if(b===0x00){d.on=false;d.meas=null;return true}if(b===0x01){d.on=true;return true}if(b===0x07){if(d.on)d.raw=0;return true}
  const once=(b&0xF0)===0x20,cont=(b&0xF0)===0x10,m=b&15;if((once||cont)&&(m===0||m===1||m===3)){d.on=true;const dt=m===3?0.016:0.12;d.meas={end:t+dt,dt,once};return true}return false};
 d.read=t=>{step(t);const v=d.rd===0?(d.raw>>8)&255:d.raw&255;d.rd++;return v};return d}
// DS3231 clock module: register pointer, then reads / writes from it; temperature in 0x11 (signed degrees) and 0x12 bits 7:6 (quarters)
function pbDS3231(bus,temp){const r=new Uint8Array(32);r[0]=0x00;r[1]=0x30;r[2]=0x09;r[3]=2;r[4]=0x14;r[5]=0x12;r[6]=0x26;r[0x0E]=0x1C;r[0x0F]=0x88;
 const d={bus,addr:0x68,ptr:0,fresh:false};
 const reg=(a,t)=>{if(a===0x11||a===0x12){const q=Math.round(temp(t)*4),w=q&0x3FF;return a===0x11?(w>>2)&255:(w&3)<<6}return r[a&31]};
 d.start=rw=>{d.fresh=!rw;return true};d.write=b=>{if(d.fresh){d.fresh=false;d.ptr=b&31;return true}if(d.ptr!==0x11&&d.ptr!==0x12)r[d.ptr]=b;d.ptr=(d.ptr+1)&31;return true};
 d.read=t=>{const v=reg(d.ptr,t);d.ptr=(d.ptr+1)&31;return v};return d}
const PB_WEATHER={parts:[{id:'rtc1',type:'ds3231',x:110,y:400,attrs:{}},{id:'lux1',type:'bh1750',x:400,y:400,attrs:{}}],
 wires:[['rtc1:VCC','lpc1768:3V3.3','red'],['rtc1:GND','lpc1768:GND.3','black'],['rtc1:SCL','lpc1768:P0.11','yellow'],['rtc1:SDA','lpc1768:P0.10','blue'],
  ['lux1:VCC','lpc1768:3V3.3','red'],['lux1:GND','lpc1768:GND.3','black'],['lux1:SCL','lpc1768:P0.11','yellow'],['lux1:SDA','lpc1768:P0.10','blue']]};
const pbWxTemp=t=>t<2?21.25:-5.75, pbWxLux=t=>t<2?340:t<4?12000:80, pbWxHere=t=>t<3||t>=4;   // the weather station's scripted world
// ST7735 1.8" TFT (128 x 160) on SPI: CS, DC (0 = command) and RST from GPIO pins. Power-up: asleep, display off, COLMOD 0x06 (18 bit).
// It keeps the frame memory (fb, RGB565), what was written (wr), and a log of commands with their times.
function pbST7735(bus,pins){const W=128,Hh=160,d={bus,cs:1,dc:1,rst:1,fb:new Uint16Array(W*Hh),wr:new Uint8Array(W*Hh),log:[],
  sleep:true,on:false,colmod:0x06,madctl:0,cmd:-1,par:[],x0:0,x1:W-1,y0:0,y1:Hh-1,x:0,y:0,px:[]};
 const reset=t=>{Object.assign(d,{sleep:true,on:false,colmod:0x06,madctl:0,cmd:-1,par:[],x0:0,x1:W-1,y0:0,y1:Hh-1,px:[]});d.log.push([t,'reset'])};
 // a byte counts when its last bit is in (the ST7735 reads D/CX with bit 0), so DC and CS changes wait for the bytes still being shifted
 const Q=[];d.settle=t=>{while(Q.length&&Q[0][0]<=t){const [e,b]=Q.shift();byte(b,e)}};
 d.pin=(n,v,t)=>{d.settle(t);if(n===pins.cs)d.cs=v;else if(n===pins.dc)d.dc=v;else if(n===pins.rst){if(d.rst&&!v)reset(t);d.rst=v}};
 const put=c=>{if(d.x>=0&&d.x<W&&d.y>=0&&d.y<Hh){d.fb[d.y*W+d.x]=c;d.wr[d.y*W+d.x]=1}if(++d.x>d.x1){d.x=d.x0;if(++d.y>d.y1)d.y=d.y0}};
 d.xfer=(b,t,end)=>{d.settle(t);Q.push([end==null?t:end,b]);return null};
 const byte=(b,t)=>{if(d.cs||!d.rst)return null;
  if(!d.dc){d.cmd=b;d.par=[];d.px=[];d.log.push([t,b]);if(b===0x01)reset(t);else if(b===0x11)d.sleep=false;else if(b===0x10)d.sleep=true;else if(b===0x29)d.on=true;else if(b===0x28)d.on=false;
   else if(b===0x2C){d.x=d.x0;d.y=d.y0}return null}
  const c=d.cmd;d.par.push(b);
  if(c===0x2A&&d.par.length===4){d.x0=(d.par[0]<<8)|d.par[1];d.x1=(d.par[2]<<8)|d.par[3]}
  else if(c===0x2B&&d.par.length===4){d.y0=(d.par[0]<<8)|d.par[1];d.y1=(d.par[2]<<8)|d.par[3]}
  else if(c===0x3A&&d.par.length===1)d.colmod=b;else if(c===0x36&&d.par.length===1)d.madctl=b;
  else if(c===0x2C){d.px.push(b);const n=(d.colmod&7)===5?2:3;if(d.px.length===n){const p=d.px;d.px=[];put(n===2?(p[0]<<8)|p[1]:((p[0]>>3)<<11)|((p[1]>>2)<<5)|(p[2]>>3))}}
  return null};
 return d}
const PB_TFT={parts:[{id:'tft1',type:'tft7735',x:200,y:380,attrs:{board:'bare 3.3 V'}}],wires:[['tft1:VCC','lpc1768:3V3.1','red'],['tft1:LED','lpc1768:3V3.1','red'],['tft1:GND','lpc1768:GND.3','black'],['tft1:SCK','lpc1768:P0.15','yellow'],['tft1:MOSI','lpc1768:P0.18','green'],['tft1:CS','lpc1768:P0.16','blue'],['tft1:DC','lpc1768:P0.4','orange'],['tft1:RST','lpc1768:P0.5','purple']]};
const PB_BARS=[[0xFFFF,'white'],[0xFFE0,'yellow'],[0x07FF,'cyan'],[0x07E0,'green'],[0xF81F,'magenta'],[0xF800,'red'],[0x001F,'blue'],[0x0000,'black']];
const pbHex=v=>'0x'+v.toString(16).toUpperCase().padStart(4,'0');
const PROBLEMS={
'lpc1768-11-8':{title:'TFT colour bars',board:'lpc1768',course:PB_COURSE,lesson:'11.8',url:'/courses/lpc1768/spi/11-8/',tags:['Module test','LPC1768','SPI'],
 text:'A 1.8" ST7735 colour display (128 × 160 pixels) is on SSP0: SCK0 on P0.15, MOSI0 on P0.18, chip select on P0.16, DC on P0.4 (LOW = a command byte, HIGH = data) and RST on P0.5. Start the display and fill it with eight vertical colour bars, 16 pixels wide and the full 160 pixels high, from left to right: white, yellow, cyan, green, magenta, red, blue, black. Pixels are 16 bit (RGB565), high byte first.',
 steps:['Select SCK0 and MOSI0, make CS, DC and RST outputs (HIGH), power SSP0, and set it up for 8-bit frames in SPI mode 0 with SCK = CCLK / 2.','Reset the display: RST LOW for 10 ms, then HIGH and wait 120 ms. Pull CS LOW.','Send SLPOUT (0x11) and wait 120 ms; COLMOD (0x3A) with 0x05 for 16-bit pixels; then DISPON (0x29).','For each bar: CASET (0x2A) with the first and last column, RASET (0x2B) with rows 0 to 159, RAMWR (0x2C), then 16 × 160 pixels of its colour.'],
 hints:['DC must not change while a byte is still being sent: wait until <code>SR</code> bit 4 (BSY) is 0 before you switch it.','CASET and RASET take two 16-bit numbers each, high byte first: <code>tx16(x0); tx16(x1);</code>.','After power-up the ST7735 uses 18-bit pixels (3 bytes each): without COLMOD = 0x05, every colour comes out wrong.','The colours in RGB565: white 0xFFFF, yellow 0xFFE0, cyan 0x07FF, green 0x07E0, magenta 0xF81F, red 0xF800, blue 0x001F, black 0x0000.'],
 circuit:PB_TFT,run:{tmax:2.0,spi:()=>[pbST7735(0,{cs:'P0.16',dc:'P0.4',rst:'P0.5'})]},
 starter:`#include <stdint.h>
#include "lpc17xx.h"

/* ST7735 TFT (128 x 160) on SSP0: SCK0 P0.15, MOSI0 P0.18, CS P0.16, DC P0.4 (0 = command), RST P0.5.
   CCLK = 4 MHz. */
#define DC  (1u << 4)
#define RST (1u << 5)
#define CS  (1u << 16)

static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }
static void wait(uint32_t t) { uint32_t e = ms + t; while (ms < e) { } }

static void flush(void) { while (LPC_SSP0->SR & SSP_SR_BSY) { } while (LPC_SSP0->SR & SSP_SR_RNE) (void)LPC_SSP0->DR; }
static void tx(uint8_t b) { while (!(LPC_SSP0->SR & SSP_SR_TNF)) { } LPC_SSP0->DR = b; while (LPC_SSP0->SR & SSP_SR_RNE) (void)LPC_SSP0->DR; }
/* TODO 3: static void cmd(uint8_t c): wait until idle, DC LOW, send c, wait until idle, DC HIGH */

int main(void) {
    SysTick->LOAD = 4000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;
    /* TODO 1: SCK0 and MOSI0 pins; CS, DC, RST outputs HIGH; SSP0 power, PCLK = CCLK, 8 bit mode 0, CPSR = 2, enable */
    /* TODO 2: hardware reset, CS LOW, SLPOUT + 120 ms, COLMOD 0x05, DISPON */
    /* TODO 4: the eight bars: CASET, RASET, RAMWR, then the pixels */
    (void)wait; (void)tx; (void)flush;
    for (;;) { }
}
`,checks:[
 {t:'SSP0 on P0.15 and P0.18',f:H=>{if(!(H.reg(0x400FC0C4)&(1<<21)))return 'SSP0 has no power: set PCONP bit 21.';if(((H.reg(0x4002C000)>>30)&3)!==2)return 'P0.15 is not SCK0: PINSEL0 bits 31:30 = 10.';
   if(((H.reg(0x4002C004)>>4)&3)!==2)return 'P0.18 is not MOSI0: PINSEL1 bits 5:4 = 10.';return !!(H.reg(0x40088004)&2)||'SSP0 is not enabled: set CR1 bit 1 (SSE).'}},
 {t:'The display is reset and woken up',f:H=>{const d=H.spiDev[0],L=d.log;if(!L.some(x=>x[1]==='reset'))return 'The display was never reset: RST LOW for 10 ms, then HIGH.';
   const so=L.find(x=>x[1]===0x11);if(!so)return 'SLPOUT (0x11) never reached the display as a command: DC must be LOW (and CS LOW) while its last bit is sent. Wait until SSP0 is idle (SR bit 4, BSY = 0) before you change DC.';
   const on=L.find(x=>x[1]===0x29);if(!on)return 'DISPON (0x29) was never sent: the display stays dark.';return on[0]-so[0]>=0.119||'DISPON came only '+((on[0]-so[0])*1000).toFixed(0)+' ms after SLPOUT: wait 120 ms after SLPOUT.'}},
 {t:'16-bit pixels',f:H=>{const d=H.spiDev[0];return d.colmod===0x05||'COLMOD is 0x'+d.colmod.toString(16).toUpperCase().padStart(2,'0')+(d.colmod===6?' (the power-up value, 18 bit)':'')+': send 0x3A with 0x05 for 16-bit pixels.'}},
 {t:'The whole screen is drawn',f:H=>{const d=H.spiDev[0];let n=0;for(let i=0;i<d.wr.length;i++)if(!d.wr[i])n++;if(!n)return true;
   let x=-1,y=-1;for(let i=0;i<d.wr.length;i++)if(!d.wr[i]){x=i%128;y=(i/128)|0;break}return n+' pixels were never written, the first at x '+x+', y '+y+': each bar is 16 columns by rows 0 to 159.'}},
 {t:'Eight bars in the right colours',f:H=>{const d=H.spiDev[0];for(let k=0;k<8;k++)for(const [x,y] of [[k*16,0],[k*16+8,80],[k*16+15,159]]){const v=d.fb[y*128+x];if(!d.wr[y*128+x])return 'Nothing was drawn at x '+x+', y '+y+' (bar '+(k+1)+').';if(v!==PB_BARS[k][0])
   return 'At x '+x+', y '+y+' the colour is '+pbHex(v)+'; bar '+(k+1)+' should be '+PB_BARS[k][1]+' ('+pbHex(PB_BARS[k][0])+')'+(d.colmod!==5?': without COLMOD 0x05 the bytes are read as 18-bit pixels.':(v===((PB_BARS[k][0]>>8)|((PB_BARS[k][0]&255)<<8))?': send the high byte first.':'.'))}return true}}]},

'lpc1768-10-9':{title:'Weather station',board:'lpc1768',course:PB_COURSE,lesson:'10.9',url:'/courses/lpc1768/i2c/10-9/',tags:['Module test','LPC1768','I2C'],
 text:'Two modules share I2C2 (SDA P0.10, SCL P0.11): a DS3231 at 0x68, whose temperature is in registers 0x11 (whole degrees, signed) and 0x12 (bits 7:6, quarters of a degree), and a BH1750 light sensor at 0x23. Run the bus at 100 kHz. Half a second after start and then every second, print one line: <code>temp 21.25 C, light 340 lx</code>. If a sensor does not answer, print <code>sensor missing</code> in its place and carry on. The light sensor is unplugged for a while during the test: when it answers again it has forgotten its settings, so set it up again and print <code>sensor starting</code> for that second.',
 steps:['Power I2C2 (<code>PCONP</code> bit 26), select SDA2 and SCL2 on P0.10 and P0.11 (<code>PINSEL0</code> bits 23:20 = 1010), no pull resistors (the modules have them), <code>I2SCLL</code> + <code>I2SCLH</code> for 100 kHz from PCLK = 1 MHz, enable the block.','Write one I2C function that writes some bytes and then reads some, checking the status code after every step, and returns an error instead of hanging.','At start send 0x10 to the BH1750 (continuous measurement, 1 lx resolution).','Each second: write 0x11 to the DS3231 and read 2 bytes; read 2 bytes from the BH1750 (lux = count × 10 / 12); print the line.'],
 hints:['A NACK after the address (status 0x20 or 0x48) means the device is not there: send STOP and report it.','The temperature is a 10-bit two\'s complement number of quarter degrees: <code>(int8_t)r[0] * 4 + (r[1] &gt;&gt; 6)</code>.','Print negative temperatures with a minus sign: -5.75, not 250.25.','Remember that the BH1750 failed; next time, send 0x10 again before reading it.'],
 expect:'weather station\ntemp 21.25 C, light 340 lx\ntemp 21.25 C, light 340 lx\ntemp -5.75 C, light 12000 lx\ntemp -5.75 C, light sensor missing\ntemp -5.75 C, light sensor starting\ntemp -5.75 C, light 80 lx',
 circuit:PB_WEATHER,run:{tmax:5.8,i2c:()=>[pbDS3231(2,pbWxTemp),pbBH1750(2,pbWxLux,pbWxHere)]},
 starter:`#include <stdint.h>
#include "lpc17xx.h"

/* Weather station: I2C2 (SDA P0.10, SCL P0.11), DS3231 at 0x68 (temperature in 0x11 and 0x12), BH1750 at 0x23.
   UART0 at 9600 baud. CCLK = 4 MHz, PCLK = 1 MHz. */
#define I2C LPC_I2C2
static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }
static void putc_(char c) { while (!(LPC_UART0->LSR & LSR_THRE)); LPC_UART0->THR = c; }
static void puts_(const char *s) { while (*s) putc_(*s++); }
static void put_uint(uint32_t v) { char b[10]; int n = 0; do { b[n++] = '0' + v % 10; v /= 10; } while (v); while (n) putc_(b[--n]); }

/* TODO 2: int i2c_xfer(uint8_t addr, const uint8_t *w, int nw, uint8_t *r, int nr): START, address + W, nw bytes,
           repeated START, address + R, nr bytes (ACK all but the last), STOP; return 0 or an error, never hang */

int main(void) {
    LPC_PINCON->PINSEL0 = (LPC_PINCON->PINSEL0 & ~(0xFu << 4)) | (1u << 4) | (1u << 6);
    LPC_UART0->LCR = LCR_DLAB | 3; LPC_UART0->DLL = 6; LPC_UART0->DLM = 0;
    LPC_UART0->FDR = (12u << 4) | 1; LPC_UART0->LCR = 3; LPC_UART0->FCR = 7;
    SysTick->LOAD = 4000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;
    /* TODO 1: I2C2 power, pins, no pulls, 100 kHz, enable */
    puts_("weather station\\r\\n");

    /* TODO 3: start the BH1750 (0x10) */
    uint32_t next_at = 500;
    for (;;) {
        while (ms < next_at) { }
        next_at += 1000;
        /* TODO 4: read both sensors and print "temp T C, light L lx" (or "sensor missing" / "sensor starting") */
    }
}
`,checks:[
 {t:'I2C2 on P0.10 and P0.11, powered',f:H=>{if(!(H.reg(0x400FC0C4)&(1<<26)))return 'I2C2 has no power: set PCONP bit 26.';return ((H.reg(0x4002C000)>>20)&15)===10||'P0.10 and P0.11 are not SDA2 and SCL2: set PINSEL0 bits 23:20 to 1010.'}},
 {t:'The bus runs at 100 kHz',f:H=>{const l=H.reg(0x400A0014)&0xFFFF,h=H.reg(0x400A0010)&0xFFFF;if(!l||!h)return 'I2SCLL and I2SCLH are not set.';const f=1e6/(l+h);return Math.abs(f-100000)<=5000||'I2SCLL + I2SCLH = '+(l+h)+' gives '+Math.round(f/1000)+' kHz: for 100 kHz from PCLK = 1 MHz they must add up to 10.'}},
 {t:'A line every second',f:H=>{const n=(H.ser.match(/\ntemp /g)||[]).length;return (n>=5&&n<=6)||'There are '+n+' lines in '+H.tEnd.toFixed(1)+' s: one at 0.5 s and then one every second.'}},
 {t:'temp 21.25 C, light 340 lx',f:H=>/\ntemp 21\.25 C, light 340 lx\n/.test(H.ser)||'The first line should be "temp 21.25 C, light 340 lx"; it is '+JSON.stringify((H.ser.split('\n')[1]||'').slice(0,60))+'.'},
 {t:'Below zero and bright',f:H=>{if(!/\ntemp -5\.75 C/.test(H.ser))return (/\ntemp 250\.25 C/.test(H.ser)?'-5.75 C comes out as 250.25 C: register 0x11 is signed, use (int8_t).':'At 2.5 s it is -5.75 C; the output never says "temp -5.75 C".');
   return /light 12000 lx\n/.test(H.ser)||'At 2.5 s the light is 12000 lx; the output never says "light 12000 lx".'}},
 {t:'A missing sensor is reported, and the station goes on',f:H=>{if(/temp -5\.75 C, light sensor missing\n/.test(H.ser))return true;const t=H.serAt('light 12000 lx\n');
   if(t&&!/\ntemp /.test(H.ser.slice(H.ser.indexOf('light 12000 lx')+15)))return 'After the light sensor was unplugged (3 to 4 s) the station printed nothing more: a NACK must end the transfer with STOP and return an error.';
   return 'With the light sensor unplugged the line should be "temp -5.75 C, light sensor missing".'}},
 {t:'The sensor is set up again when it comes back',f:H=>{if(/light 80 lx\n/.test(H.ser))return true;return /light 0 lx\n/.test(H.ser)?'After it came back the sensor reads 0: it forgot its settings while unplugged. Send 0x10 again, and skip its reading for that second ("sensor starting").':'After 4 s the light is 80 lx; the output never says "light 80 lx".'}}]},

'lpc1768-6-9':{title:'HC-SR04 distance meter',board:'lpc1768',course:PB_COURSE,lesson:'6.9',url:'/courses/lpc1768/timers/6-9/',tags:['Module test','LPC1768','Timers'],
 text:'Build a distance meter with an HC-SR04 ultrasonic sensor: TRIG on P1.27, ECHO on P1.26, which is <b>CAP0.0</b>. Every 100 ms send a TRIG pulse of at least 10 µs. The sensor answers with an ECHO pulse that lasts 58 µs per cm of distance (38 ms when nothing is within 4 m). Measure the ECHO pulse with Timer0\'s capture unit, not by watching the pin, and print <code>distance N cm</code> (whole cm, rounded), or <code>out of range</code> above 400 cm.',
 steps:['Timer0 counts microseconds: <code>PR = 0</code> (PCLK is 1 MHz), reset and start it.','Select CAP0.0 on P1.26 (<code>PINSEL3</code> bits 21:20 = 11). Make P1.27 an output, LOW.','Before each pulse: clear the capture flag and set <code>CCR</code> to capture the rising edge with an interrupt. In <code>TIMER0_IRQHandler</code> keep <code>CR0</code> at the rising edge and switch <code>CCR</code> to the falling edge; at the falling edge, width = <code>CR0</code> − rise.','Wait for the result (at most 60 ms), print it, and start the next measurement 100 ms after the last.'],
 hints:['<code>CCR</code> bit 0 = capture on a rising edge, bit 1 = on a falling edge, bit 2 = interrupt. The flag is <code>IR</code> bit 4.','cm = (width + 29) / 58 rounds to the nearest cm.','Time the 100 ms with Timer0 itself: compare TC with the time of the next measurement.'],
 note:'The HC-SR04 runs from 5 V and its ECHO is a 5 V signal; the LPC1768\'s P1.26 is 5 V tolerant.',
 circuit:PB_SONAR,run:{tmax:2.05,sonar:{trig:'P1.27',echo:'P1.26',dist:pbSonarDist}},
 starter:`#include <stdint.h>
#include "lpc17xx.h"

/* HC-SR04: TRIG on P1.27, ECHO on P1.26 = CAP0.0. Timer0 counts microseconds (PCLK 1 MHz). CCLK = 4 MHz. */
#define TRIG (1u << 27)

static volatile uint32_t t_rise, width, done;
/* TODO 3: void TIMER0_IRQHandler(void) { clear IR bit 4; rising edge: keep CR0, capture the falling edge next;
                                          falling edge: width = CR0 - t_rise, CCR = 0, done = 1 } */

static void putc_(char c) { while (!(LPC_UART0->LSR & LSR_THRE)); LPC_UART0->THR = c; }
static void puts_(const char *s) { while (*s) putc_(*s++); }
static void put_uint(uint32_t v) { char b[10]; int n = 0; do { b[n++] = '0' + v % 10; v /= 10; } while (v); while (n) putc_(b[--n]); }

int main(void) {
    LPC_PINCON->PINSEL0 = (LPC_PINCON->PINSEL0 & ~(0xFu << 4)) | (1u << 4) | (1u << 6);
    LPC_UART0->LCR = LCR_DLAB | 3; LPC_UART0->DLL = 6; LPC_UART0->DLM = 0;
    LPC_UART0->FDR = (12u << 4) | 1; LPC_UART0->LCR = 3; LPC_UART0->FCR = 7;
    /* TODO 1: CAP0.0 on P1.26; P1.27 output LOW; Timer0 at 1 us per count, started; TIMER0_IRQn enabled */
    puts_("distance meter\\r\\n");

    for (;;) {
        /* TODO 2: every 100 ms: arm the capture, a 12 us TRIG pulse, wait for done (at most 60 ms),
                   print "distance N cm" or "out of range" (width above 400 x 58 us) */
    }
}
`,checks:[
 {t:'TRIG pulses of 10 µs or more, every 100 ms',f:H=>{if(!H.isOut('P1.27'))return 'P1.27 (TRIG) is not an output.';const e=H.edges('P1.27');if(e.length<6)return 'TRIG hardly pulses: '+e.length+' edges.';
   const hi=[],per=[];for(let i=0;i+1<e.length;i+=2){hi.push(e[i+1]-e[i]);if(i>=2)per.push(e[i]-e[i-2])}const w=Math.min(...hi),p=pbMed(per);
   if(w<9.5e-6)return 'A TRIG pulse lasts only '+(w*1e6).toFixed(1)+' µs: the sensor needs at least 10 µs.';return Math.abs(p-0.1)<0.005||'The measurements come every '+(p*1000).toFixed(1)+' ms: one every 100 ms.'}},
 {t:'ECHO is measured with CAP0.0',f:H=>{if(((H.reg(0x4002C00C)>>20)&3)!==3)return 'P1.26 is not CAP0.0: set PINSEL3 bits 21:20 to 11.';return !!(H.reg(0xE000E100)&2)||'TIMER0_IRQn is not enabled: the capture interrupt never comes.'}},
 {t:'20 cm',f:H=>{const v=pbCm(H,0.1,0.5);if(!v.length)return 'No "distance N cm" line in the first 0.5 s.';return v.every(x=>Math.abs(x-20)<=1)||'The object is at 20 cm but the output says '+v[0]+' cm: cm = (width + 29) / 58.'}},
 {t:'100 cm and 5 cm',f:H=>{const a=pbCm(H,0.6,1.0),b=pbCm(H,1.1,1.5);if(!a.length||!a.every(x=>Math.abs(x-100)<=1))return 'Between 0.5 s and 1 s the object is at 100 cm; the output says '+(a.length?a[0]+' cm':'nothing')+'.';
   return (b.length&&b.every(x=>Math.abs(x-5)<=1))||'Between 1 s and 1.5 s the object is at 5 cm; the output says '+(b.length?b[0]+' cm':'nothing')+'.'}},
 {t:'Nothing in range',f:H=>{const s=H.ser,i=s.lastIndexOf('distance 5 cm');return /out of range\n/.test(s.slice(i))||'After 1.5 s nothing is within 4 m and the echo lasts 38 ms: print "out of range" for more than 400 cm.'}},
 {t:'One line per measurement',f:H=>{const n=(H.ser.match(/\n(distance \d+ cm|out of range)/g)||[]).length,m=H.sonar.length;return (m>=15&&Math.abs(n-m)<=1)||'The sensor was triggered '+m+' times and the program printed '+n+' results.'}}]},

'lpc1768-14-6':{title:'Final test: watchdog-protected process controller',board:'lpc1768',course:PB_COURSE,lesson:'14.6',url:'/courses/lpc1768/projects/14-6/',tags:['Final test','LPC1768','Project'],
 text:'Control the level of a tank. The level sensor is the potentiometer on P1.31 (AD0.5): 0 to 4095 is 0 to 100 %. The pump is switched by a relay on P0.4 (HIGH = on); the alarm LED is on P1.18. Rules: the pump goes on below 40 % and off above 60 %, and keeps its state in between. Above 90 % is HIGH LEVEL: pump off, alarm LED on. A reading below 40 or above 4055 counts is a broken sensor wire, SENSOR FAULT: pump off, alarm LED on. Every 0.5 s print a status line. A 0.5 s watchdog on the internal RC must restart a hung program: typing <code>hang</code> (already in the starter) makes it hang, and after the restart the program prints <code>restarted by the watchdog</code> and controls the pump again.',
 steps:['Make P0.4 and P1.18 outputs, LOW first, so the pump cannot start while the program starts.','Each pass: read the level, decide fault, high level, and the pump state with the 40 % / 60 % band; drive the pump and the alarm LED.','Every 0.5 s print <code>level N %, pump ON</code> (or <code>off</code>), with <code>, HIGH LEVEL</code> or <code>, SENSOR FAULT</code> when they apply; for a fault print <code>--</code> instead of the level.','At start read RSID: print <code>restarted by the watchdog</code> after a watchdog reset, <code>level controller</code> otherwise. Then start a 0.5 s watchdog (internal RC, locked, reset mode) and feed it once per pass.'],
 hints:['level = count × 100 / 4095 in whole percent.','Keep the pump state in a variable that only changes below 40 % or above 60 %: that is the band.','Check the fault and the high level first: they switch the pump off whatever the level rule says.','WDTC = 499999 gives 0.5 s with the 4 MHz internal RC: (WDTC + 1) × 4 / 4 MHz.'],
 expect:'level controller\nlevel 20 %, pump ON\nlevel 20 %, pump ON\nlevel 50 %, pump ON\n...',
 circuit:PB_TANK,run:{tmax:9.2,analog:{5:t=>pbTank(t)},type:[[8.0,'hang']]},
 starter:`#include <stdint.h>
#include "lpc17xx.h"

/* A tank level controller. Level sensor: the potentiometer on P1.31 (AD0.5). Pump: relay on P0.4 (HIGH = on).
   Alarm LED on P1.18. UART0 at 9600 baud. Typing "hang" makes the program hang. CCLK = 4 MHz, PCLK = 1 MHz. */
#define PUMP  (1u << 4)
#define ALARM (1u << 18)

static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }

static void putc_(char c) { while (!(LPC_UART0->LSR & LSR_THRE)); LPC_UART0->THR = c; }
static void puts_(const char *s) { while (*s) putc_(*s++); }
static void put_uint(uint32_t v) { char b[10]; int k = 0; do { b[k++] = '0' + v % 10; v /= 10; } while (v); while (k) putc_(b[--k]); }
static uint32_t adc_level(void) {               /* AD0.5: 0 to 4095 */
    LPC_ADC->ADCR = (1u << 5) | ADCR_PDN | (1u << 24);
    uint32_t d; while (!((d = LPC_ADC->ADDR5) & (1u << 31))) { }
    return (d >> 4) & 0xFFF;
}

int main(void) {
    LPC_PINCON->PINSEL0 = (LPC_PINCON->PINSEL0 & ~(0xFu << 4)) | (1u << 4) | (1u << 6);
    LPC_UART0->LCR = LCR_DLAB | 3; LPC_UART0->DLL = 6; LPC_UART0->DLM = 0;
    LPC_UART0->FDR = (12u << 4) | 1; LPC_UART0->LCR = 3; LPC_UART0->FCR = 7;
    LPC_SC->PCONP |= PCONP_PCADC;
    LPC_PINCON->PINSEL3 |= 3u << 30;                                          /* P1.31 = AD0.5 */
    LPC_PINCON->PINMODE3 = (LPC_PINCON->PINMODE3 & ~(3u << 30)) | (2u << 30); /* no pull resistor */
    SysTick->LOAD = 4000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;

    /* TODO 1: the pump and alarm pins: LOW, then outputs */
    /* TODO 2: RSID: "restarted by the watchdog" or "level controller"; the 0.5 s watchdog */
    puts_("level controller\\r\\n");

    uint32_t match = 0;
    for (;;) {
        uint32_t c = adc_level();
        put_uint(c);                            /* TODO 3: the rules, the outputs, a status line every 0.5 s */
        puts_("\\r\\n");
        if (LPC_UART0->LSR & LSR_RDR) {         /* "hang" makes the program hang: a test of the watchdog */
            char ch = LPC_UART0->RBR;
            match = ch == "hang"[match] ? match + 1 : ch == 'h';
            if (match == 4) { puts_("hanging\\r\\n"); for (;;) { } }
        }
        /* TODO 4: feed the watchdog */
    }
}
`,checks:[
 {t:'The pump and the alarm LED are outputs',f:H=>{const n=['P0.4','P1.18'].filter(p=>!H.isOut(p));return !n.length||n.join(' and ')+(n.length>1?' stay inputs':' stays an input')+': set their FIODIR bits.'}},
 {t:'The pump goes on below 40 %',f:H=>H.levelAt('P0.4',0.8)===1||'At 20 % (0 to 1 s) the pump on P0.4 is off: switch it on below 40 %.'},
 {t:'The band: on below 40 %, off above 60 %',f:H=>{if(H.levelAt('P0.4',1.8)!==1)return 'At 50 % after 20 % the pump went off: between 40 and 60 % it must keep its state.';
   if(H.levelAt('P0.4',2.8)!==0)return 'At 70 % the pump is still on: switch it off above 60 %.';return H.levelAt('P0.4',3.8)===0||'At 50 % after 70 % the pump went back on: between 40 and 60 % it must keep its state.'}},
 {t:'HIGH LEVEL: pump off, alarm on',f:H=>{if(H.levelAt('P0.4',4.8)!==0)return 'At 95 % the pump is on.';if(H.levelAt('P1.18',4.8)!==1)return 'At 95 % the alarm LED on P1.18 is off.';
   return /level 95 %, pump off, HIGH LEVEL\n/.test(H.ser)||'At 95 % the status line should be "level 95 %, pump off, HIGH LEVEL".'}},
 {t:'Back to normal: the alarm clears',f:H=>(H.levelAt('P1.18',5.8)===0&&H.levelAt('P0.4',5.8)===1)||'At 30 % after the high level the alarm should be off and the pump on.'},
 {t:'SENSOR FAULT: pump off, alarm on',f:H=>{if(H.levelAt('P0.4',6.8)!==0)return 'With the sensor wire broken (reading 0) the pump is on: a reading below 40 counts is a fault, pump off.';if(H.levelAt('P1.18',6.8)!==1)return 'With the sensor wire broken the alarm LED is off.';
   return /level --, pump off, SENSOR FAULT\n/.test(H.ser)||'With the wire broken the status line should be "level --, pump off, SENSOR FAULT".'}},
 {t:'A status line every 0.5 s',f:H=>{const a=H.serAt('level 20 %, pump ON\n');if(!a)return 'There is no line "level 20 %, pump ON" in the first second.';
   const n=(H.ser.match(/\nlevel /g)||[]).length;return (n>=14&&n<=20)||'There are '+n+' status lines in '+H.tEnd.toFixed(1)+' s: print one every 0.5 s.'}},
 {t:'The watchdog restarts the hung program',f:H=>{const h=H.serAt('hanging\n');if(!h)return 'Typing "hang" at 8.0 s did not make the program hang: keep the starter\'s hang code.';
   if(!H.diag(/watchdog timed out/))return 'The program hung at 8.0 s and nothing restarted it: a 0.5 s watchdog, fed only in the main loop.';
   const r=H.serAt('restarted by the watchdog\n');if(!r)return 'After the watchdog reset the program should print "restarted by the watchdog" (RSID bit 2).';
   if(r-h<0.4||r-h>0.65)return 'The restart came '+((r-h)*1000).toFixed(0)+' ms after the hang: the time-out should be 0.5 s (WDTC = 499999).';
   return H.levelAt('P0.4',9.1)===1||'After the restart the pump does not come back on at 30 %.'}},
 {t:'No reset while the program works',f:H=>{const s=H.ser,i=s.indexOf('hanging');return !/restarted/.test(i<0?s:s.slice(0,i))||'The chip was reset before the hang: the time-out is too short, or the loop does not feed the watchdog.'}}]},

'lpc1768-12-7':{title:'DAC sine by DMA',board:'lpc1768',course:PB_COURSE,lesson:'12.7',url:'/courses/lpc1768/dma/12-7/',tags:['Module test','LPC1768','DMA'],
 text:'Make a 250 Hz sine wave on the DAC output P0.26 without any work by the CPU. The DAC\'s own timer asks for a new sample every 125 PCLK cycles (8000 samples a second). A DMA channel answers each request by moving the next of 32 table entries into <code>DACR</code>, and starts the table again at the end, for ever. The starter already has the table in DACR format (value in bits 15:6). The CPU only sleeps.',
 steps:['P0.26 = AOUT (<code>PINSEL1</code> bits 21:20 = 10), no pull resistor.','Power the GPDMA (<code>PCONP</code> bit 29) and enable it (<code>DMACConfig = 1</code>).','Build one list item: source <code>table</code>, destination <code>&amp;LPC_DAC-&gt;DACR</code>, LLI pointing to the item itself, and a Control word of 32 transfers, 32 bits wide, the source address moving on.','Load channel 0 with the same values and start it: memory to peripheral, destination request line 7 (the DAC).','Set <code>DACCNTVAL = 125</code> and <code>DACCTRL</code> = DMA_ENA | CNT_ENA | DBLBUF_ENA.'],
 hints:['The destination is one register, so do not set DI; the source walks through the table, so set SI.','A list item whose LLI is its own address makes the channel reload the same item for ever.','DBLBUF_ENA makes the DAC take each new value at its own time-out, so the samples are evenly spaced however late the DMA is.','The list item must be word-aligned and live as long as the transfer: make it static.'],
 circuit:PB_DAC,run:{tmax:0.06},
 starter:`#include <stdint.h>
#include "lpc17xx.h"

/* A 250 Hz sine on the DAC (P0.26, AOUT), fed by DMA: 32 samples, 8000 samples a second from the DAC's counter.
   CCLK = 4 MHz, PCLK_DAC = 1 MHz. */
#define N 32
static const uint16_t SINE[N] = { 512, 590, 665, 734, 795, 845, 882, 904, 912, 904, 882, 845, 795, 734, 665, 590,
                                  512, 434, 359, 290, 229, 179, 142, 120, 112, 120, 142, 179, 229, 290, 359, 434 };
static uint32_t table[N];                       /* the DACR words: value in bits 15:6 */
static DMA_LLI_Type again __attribute__((aligned(16)));

int main(void) {
    for (int i = 0; i < N; i++) table[i] = (uint32_t)SINE[i] << 6;

    /* TODO 1: P0.26 = AOUT, no pull resistor */
    /* TODO 2: GPDMA power and enable */
    /* TODO 3: the list item "again" (points to itself) and channel 0: table -> DACR, 32 transfers of 32 bits, SI,
               memory to peripheral, destination request DMA_REQ_DAC */
    /* TODO 4: DACCNTVAL for 8000 samples a second, DACCTRL: DMA, counter, double buffer */
    (void)again;
    for (;;) __WFI();
}
`,checks:[
 {t:'P0.26 is AOUT',f:H=>((H.reg(0x4002C004)>>20)&3)===2||'P0.26 is not AOUT: set PINSEL1 bits 21:20 to 10.'},
 {t:'The GPDMA is powered and enabled',f:H=>{if(!(H.reg(0x400FC0C4)&(1<<29)))return 'The GPDMA has no power: set PCONP bit 29.';return !!(H.reg(0x50004030)&1)||'The GPDMA is not enabled: LPC_GPDMA->DMACConfig = 1.'}},
 {t:'A channel moves samples to DACR on the DAC\'s request',f:H=>{for(let n=0;n<8;n++){const b=0x50004100+0x20*n,cfg=H.reg(b+0x10);if(!(cfg&1)&&H.reg(b+4)!==0x4008C000)continue;
    if(H.reg(b+4)!==0x4008C000)continue;if(((cfg>>11)&7)!==1)return 'Channel '+n+' writes DACR but is not set to memory to peripheral (flow control 1).';if(((cfg>>6)&31)!==7)return 'Channel '+n+' writes DACR but waits for request line '+((cfg>>6)&31)+': the DAC is line 7.';
    if(!(cfg&1))return 'Channel '+n+' is set up for DACR but has stopped: its list must go on for ever (LLI pointing to the item itself).';return true}
   return 'No DMA channel has DACR (0x4008C000) as its destination.'}},
 {t:'The DAC asks for a sample every 125 µs',f:H=>{const c=H.reg(0x4008C004),v=H.reg(0x4008C008);if(!(c&8))return 'DACCTRL bit 3 (DMA_ENA) is 0: the DAC does not ask the DMA for samples.';if(!(c&4))return 'DACCTRL bit 2 (CNT_ENA) is 0: the DAC\'s timer does not run.';
   const d=H.dac;if(d.length<40)return 'The DAC output hardly changes ('+d.length+' times).';const g=[];for(let i=1;i<d.length;i++)g.push(d[i][0]-d[i-1][0]);const m=pbMed(g);
   return Math.abs(m-0.000125)<0.0000025||'A new sample comes every '+(m*1e6).toFixed(1)+' µs (DACCNTVAL = '+(v&0xFFFF)+'): 8000 a second is every 125 µs.'}},
 {t:'The samples follow the table, round and round',f:H=>{const T=[512,590,665,734,795,845,882,904,912,904,882,845,795,734,665,590,512,434,359,290,229,179,142,120,112,120,142,179,229,290,359,434],v=H.dac.map(x=>x[1]);
   if(!v.length)return 'No samples yet.';const hi=Math.max(...v);if(hi<=15)return 'The output only reaches '+hi+': the table words must hold the value in bits 15:6.';
   let i=v.indexOf(912);if(i<0)return 'The peak value 912 never comes out.';i-=8;if(i<0)i+=32;for(let j=0;i+j<v.length;j++)if(v[i+j]!==T[j%32])return 'The output goes '+v.slice(Math.max(0,i+j-1),i+j+2).join(', ')+': each request should move the next table entry (set SI, 32-bit transfers).';
   const last=H.dac[H.dac.length-1][0];return H.tEnd-last<0.001||'The wave stops at '+(last*1000).toFixed(1)+' ms: point the list item\'s LLI at the item itself so the table starts again.'}},
 {t:'250 Hz',f:H=>{const c=pbDacCross(H,512);if(c.length<4)return 'The output does not go round the table.';const g=[];for(let i=1;i<c.length;i++)g.push(c[i]-c[i-1]);const p=pbMed(g);
   return Math.abs(p-0.004)<0.00008||'One period takes '+(p*1000).toFixed(2)+' ms: 32 samples of 125 µs is 4 ms.'}}]},

'lpc1768-8-7':{title:'DAC sine wave',board:'lpc1768',course:PB_COURSE,lesson:'8.7',url:'/courses/lpc1768/adc-dac/8-7/',tags:['Module test','LPC1768','DAC'],
 text:'Make a 100 Hz sine wave on the DAC output, P0.26 (AOUT). The starter has a table of 20 samples of one period, from 112 to 912 around 512 (10-bit values). A Timer0 interrupt must write the next sample to the DAC 2000 times a second, so 20 samples make one period of 10 ms. The oscilloscope in the circuit shows the result.',
 steps:['Select AOUT on P0.26: <code>PINSEL1</code> bits 21:20 = 10. Turn its pull resistor off (<code>PINMODE1</code> bits 21:20 = 10).','Timer0 with PCLK = 1 MHz: <code>MR0 = 500 - 1</code>, <code>MCR = 3</code> (interrupt and reset on MR0), enable <code>TIMER0_IRQn</code>, start it.','In <code>TIMER0_IRQHandler</code>: clear <code>IR</code> bit 0, write the next sample to <code>DACR</code> and move on round the table.'],
 hints:['The 10-bit value goes in <code>DACR</code> bits 15:6: write <code>SINE[k] &lt;&lt; 6</code>.','The DAC needs no power bit, only the pin function: without AOUT on P0.26 it does nothing.','1 MHz / 500 = 2000 interrupts a second; 2000 / 20 samples = 100 periods a second.'],
 circuit:PB_DAC,run:{tmax:0.25},
 starter:`#include <stdint.h>
#include "lpc17xx.h"

/* A 100 Hz sine from the DAC on P0.26 (AOUT): 20 samples per period, 2000 samples a second from Timer0.
   CCLK = 4 MHz, PCLK = 1 MHz. */
static const uint16_t SINE[20] = { 512, 636, 747, 836, 892, 912, 892, 836, 747, 636,
                                   512, 388, 277, 188, 132, 112, 132, 188, 277, 388 };
static volatile uint32_t k;

/* TODO 3: void TIMER0_IRQHandler(void) { clear IR bit 0, write SINE[k] to DACR, k = next } */

int main(void) {
    /* TODO 1: P0.26 = AOUT, no pull resistor */

    /* TODO 2: Timer0: 2000 interrupts a second (MR0, MCR), NVIC, start */

    for (;;) { }
}
`,checks:[
 {t:'P0.26 is AOUT',f:H=>((H.reg(0x4002C004)>>20)&3)===2||'P0.26 is not AOUT: set PINSEL1 bits 21:20 to 10.'},
 {t:'The DAC output changes',f:H=>{const d=H.dac;if(d.length>=20)return true;return H.diag(/AOUT/)?'The program writes DACR but P0.26 is not AOUT, so nothing comes out.':'The DAC output does not change: write DACR from the Timer0 interrupt.'}},
 {t:'A new sample every 0.5 ms',f:H=>{const d=H.dac;if(d.length<20)return 'Not enough DAC changes yet.';const g=[];for(let i=1;i<d.length;i++)g.push(d[i][0]-d[i-1][0]);const m=pbMed(g);
   return Math.abs(m-0.0005)<0.00002||'The DAC changes every '+(m*1e6).toFixed(0)+' µs: 2000 samples a second is every 500 µs (MR0 = 500 - 1).'}},
 {t:'From 112 to 912',f:H=>{const v=H.dac.map(x=>x[1]);if(!v.length)return 'No samples yet.';const lo=Math.min(...v),hi=Math.max(...v);if(hi<=15)return 'The output only goes up to '+hi+': the value belongs in DACR bits 15:6, so write SINE[k] << 6.';
   return (Math.abs(lo-112)<=4&&Math.abs(hi-912)<=4)||'The output goes from '+lo+' to '+hi+'; the table goes from 112 to 912.'}},
 {t:'100 Hz',f:H=>{const c=pbDacCross(H,512);if(c.length<4)return 'The output does not go round the table.';const g=[];for(let i=1;i<c.length;i++)g.push(c[i]-c[i-1]);const p=pbMed(g);
   return Math.abs(p-0.01)<0.0002||'One period takes '+(p*1000).toFixed(2)+' ms: 100 Hz is 10 ms, 20 samples of 0.5 ms.'}},
 {t:'The samples follow the table',f:H=>{const T=[512,636,747,836,892,912,892,836,747,636,512,388,277,188,132,112,132,188,277,388],v=H.dac.map(x=>x[1]);
   let i=v.indexOf(912);if(i<0)return 'The peak value 912 never comes out.';i-=5;if(i<0)i+=20;for(let j=0;j+i<v.length&&j<60;j++)if(v[i+j]!==T[(j+20)%20])return 'After the peak the output goes '+v.slice(i+j-1,i+j+2).join(', ')+': it should step through SINE[] one value per interrupt.';return true}}]},

'lpc1768-7-7':{title:'Servo sweep',board:'lpc1768',course:PB_COURSE,lesson:'7.7',url:'/courses/lpc1768/pwm/7-7/',tags:['Module test','LPC1768','PWM'],
 text:'A hobby servo turns to the angle given by the width of a pulse sent every 20 ms: 1000 µs for 0°, 2000 µs for 180°. Its signal wire is on P1.20, which is <b>PWM1.2</b>. Make it sweep: start at 1000 µs, add 20 µs every period until 2000 µs (that takes 1 s), then go back down to 1000 µs in the same way, for ever. Every pulse must have a clean width: no glitches when the width changes.',
 steps:['Select PWM1.2 on P1.20: <code>PINSEL3</code> bits 9:8 = 10.','PCLK is 1 MHz, so one PWM tick is 1 µs: <code>MR0 = 20000 - 1</code> for 20 ms, <code>MR2 = 1000</code> for the first pulse. <code>MCR = 3</code> (reset on MR0), latch MR0 and MR2 with <code>LER</code>.','Enable the PWM1.2 output (<code>PCR</code> bit 10), then start the counter in PWM mode (<code>TCR = 9</code>).','In the loop: wait for the MR0 flag (<code>IR</code> bit 0), clear it, change the width by 20 µs, write <code>MR2</code> and set <code>LER</code> bit 2.'],
 hints:['MR2 only takes effect when LER bit 2 is set, and then only at the start of the next period: that is what keeps every pulse clean.','Turn round when the width reaches 2000 or 1000: <code>if (pulse &gt;= 2000 || pulse &lt;= 1000) step = -step;</code>','A servo that gets pulses outside about 900 to 2100 µs can push against its end stop and hum.'],
 note:'On the real board power the servo from 5 V, not from the board\'s 3.3 V, and join the grounds.',
 circuit:PB_SERVO,run:{tmax:2.6},
 starter:`#include <stdint.h>
#include "lpc17xx.h"

/* Servo signal on P1.20 = PWM1.2. 50 Hz; the pulse sweeps 1000 us to 2000 us and back.
   CCLK = 4 MHz, PCLK = 1 MHz: one PWM tick is 1 us. */
int main(void) {
    /* TODO 1: P1.20 = PWM1.2 (PINSEL3 bits 9:8 = 10) */

    /* TODO 2: PWM1: counter in reset (TCR = 2), PR = 0, MR0 for 20 ms, MR2 = 1000, MCR = 3, LER for MR0 and MR2,
               PCR bit 10 (PWM1.2 output), then TCR = 9 (count, PWM mode) */

    int pulse = 1000, step = 20;
    for (;;) {
        /* TODO 3: wait for IR bit 0 (MR0), clear it; pulse += step; turn round at 2000 and 1000;
                   MR2 = pulse; LER bit 2 */
    }
}
`,checks:[
 {t:'P1.20 is PWM1.2',f:H=>((H.reg(0x4002C00C)>>8)&3)===2||'P1.20 is not PWM1.2: set PINSEL3 bits 9:8 to 10.'},
 {t:'A pulse every 20 ms',f:H=>{const p=pbPulses(H,'P1.20');if(p.length<5)return 'There are no pulses on P1.20: enable the output with PCR bit 10 and start the counter with TCR = 9.';
   const d=[];for(let i=1;i<p.length;i++)d.push(p[i][0]-p[i-1][0]);const m=pbMed(d);return Math.abs(m-0.02)<0.0002||'The pulses come every '+(m*1000).toFixed(2)+' ms: MR0 = 20000 - 1 gives 20 ms at 1 µs per tick.'}},
 {t:'The width goes from 1000 µs to 2000 µs',f:H=>{const w=pbPulses(H,'P1.20').map(x=>x[1]*1e6);if(!w.length)return 'No pulses yet.';const lo=Math.min(...w),hi=Math.max(...w);
   if(lo<980||hi>2020)return 'The widths go from '+Math.round(lo)+' to '+Math.round(hi)+' µs: keep them between 1000 and 2000 µs.';return (lo<1030&&hi>1970)||'The widths only go from '+Math.round(lo)+' to '+Math.round(hi)+' µs: sweep the whole way, 1000 to 2000 µs.'}},
 {t:'Up in 1 s, down in 1 s',f:H=>{const p=pbPulses(H,'P1.20');let a=null,b=null,c=null;for(const [t,w] of p){const u=w*1e6;if(a===null&&u<1030)a=t;else if(a!==null&&b===null&&u>1970)b=t;else if(b!==null&&c===null&&u<1030)c=t}
   if(a===null||b===null||c===null)return 'The width does not go up to 2000 µs and back down within the run.';return (Math.abs(b-a-1)<0.1&&Math.abs(c-b-1)<0.1)||'Up takes '+(b-a).toFixed(2)+' s and down '+(c-b).toFixed(2)+' s: 20 µs per 20 ms period gives 1 s each way.'}},
 {t:'Every pulse is clean',f:H=>{const w=pbPulses(H,'P1.20').map(x=>x[1]*1e6);if(w.length<5)return 'No pulses yet.';for(let i=1;i<w.length;i++)if(Math.abs(w[i]-w[i-1])>40)
   return 'Two pulses in a row are '+Math.round(w[i-1])+' and '+Math.round(w[i])+' µs: a jump or a glitch. Change MR2 once per period, after the MR0 flag, and set LER bit 2 to take it over.';return true}}]},

'lpc1768-9-8':{title:'A command line over UART',board:'lpc1768',course:PB_COURSE,lesson:'9.8',url:'/courses/lpc1768/uart/9-8/',tags:['Module test','LPC1768','UART'],
 text:'Build a small command line on UART0 (9600 baud, 8N1) that controls the LED on P1.18. Print <code>command line ready</code>, then the prompt <code>&gt; </code>. Echo every character typed. Backspace (0x08 or 0x7F) removes the last character, on the screen too. At Enter, run the command and print a new prompt: <code>led on</code>, <code>led off</code>, <code>status</code> (prints the LED state) and <code>help</code>. Anything else gets <code>unknown command: </code> and the text. A line longer than 32 characters gets <code>line too long</code> and is not run. Characters must arrive through the UART0 receive interrupt.',
 steps:['Set up UART0 for 9600 baud with the FIFOs on, as in lesson 9.3, then <code>IER = 1</code> and <code>NVIC_EnableIRQ(UART0_IRQn)</code>.','In <code>UART0_IRQHandler</code> read every waiting character (<code>LSR</code> bit 0) from <code>RBR</code> into a ring buffer.','In the main loop take characters out of the buffer: store and echo ordinary ones, handle Backspace, run the line at Enter.','Compare the line with each command; print the replies exactly as given.'],
 hints:['Reading <code>RBR</code> until <code>LSR</code> bit 0 is clear empties the FIFO and clears the interrupt.','To remove a character on the screen send <code>"\\b \\b"</code>: back, a space over it, back again.','The Serial Monitor sends Enter as <code>\\r</code>.','Keep a flag for an overlong line, so the rest of it is thrown away until Enter.'],
 expect:'command line ready\n> led on\nLED is on\n> led off\nLED is off\n> blink\nunknown command: blink\n> ',
 circuit:PB_LED1,run:{tmax:2.3,type:[[0.30,'led on\r'],[0.60,'led off\r'],[0.90,'lex\bd on\r'],[1.20,'blink\r'],[1.50,'status\r'],[1.80,'a'.repeat(40)+'\r'],[2.10,'help\r']]},
 starter:`#include <stdint.h>
#include "lpc17xx.h"

/* A command line over UART0 (9600 baud, 8N1). LED on P1.18. CCLK = 4 MHz, PCLK = 1 MHz. */
#define LED (1u << 18)

static volatile char rx[64];
static volatile uint32_t rx_in, rx_out;
/* TODO 2: void UART0_IRQHandler(void) { while LSR bit 0 is set: put RBR into rx[rx_in], move rx_in on } */

static void putc_(char c) { while (!(LPC_UART0->LSR & LSR_THRE)); LPC_UART0->THR = c; }
static void puts_(const char *s) { while (*s) putc_(*s++); }

int main(void) {
    LPC_GPIO1->FIODIR |= LED;
    LPC_PINCON->PINSEL0 = (LPC_PINCON->PINSEL0 & ~(0xFu << 4)) | (1u << 4) | (1u << 6);   /* TXD0, RXD0 */
    LPC_UART0->LCR = LCR_DLAB | 3; LPC_UART0->DLL = 6; LPC_UART0->DLM = 0;
    LPC_UART0->FDR = (12u << 4) | 1; LPC_UART0->LCR = 3; LPC_UART0->FCR = 7;   /* 9615 baud, FIFOs on */
    /* TODO 1: the receive interrupt: IER and the NVIC */
    puts_("command line ready\\r\\n> ");

    for (;;) {
        /* TODO 3: take characters from rx[]: echo, Backspace, Enter runs the line, then "> " again */
    }
}
`,checks:[
 {t:'The banner and the prompt',f:H=>/^command line ready\n> /.test(H.ser)||'The output should start with "command line ready", a new line and "> "; it starts '+JSON.stringify(H.ser.slice(0,30))+'.'},
 {t:'Characters come in by the receive interrupt',f:H=>{if(!(H.reg(0x4000C004)&1))return 'U0IER bit 0 is 0: enable the receive data interrupt.';return !!(H.reg(0xE000E100)&(1<<5))||'UART0_IRQn (5) is not enabled in the NVIC.'}},
 {t:'Typed characters are echoed',f:H=>/> led on\n/.test(H.ser)||(/> \n|> LED/.test(H.ser)?'"led on" was typed but not echoed: send each character back as it comes.':'"led on" was typed at 0.3 s and nothing came back.')},
 {t:'led on and led off switch the LED',f:H=>{const a=H.levelAt('P1.18',0.45),b=H.levelAt('P1.18',0.75);if(a!==1)return 'After "led on" the LED on P1.18 is off.';if(b!==0)return 'After "led off" the LED is still on.';
   return /led on\nLED is on\n> led off\nLED is off\n> /.test(H.ser)||'The replies should be "LED is on" and "LED is off", each followed by a new prompt.'}},
 {t:'Backspace edits the line',f:H=>{if(H.levelAt('P1.18',1.05)!==1)return '"lex", Backspace, "d on" should run "led on": remove the last character from the line when 0x08 comes.';
   return /lex\x08 \x08d on\n/.test(H.ser)||'The LED is right, but the screen still shows the x: send "\\b \\b" for a Backspace.'}},
 {t:'An unknown command is reported',f:H=>/unknown command: blink\n> /.test(H.ser)||'"blink" should get "unknown command: blink" and a new prompt.'},
 {t:'status reports the LED',f:H=>/status\nLED is on\n> /.test(H.ser)||'"status" (with the LED on) should print "LED is on".'},
 {t:'An overlong line is refused',f:H=>{const s=H.ser;if(/line too long\n> /.test(s))return true;return /unknown command: a{20}/.test(s)?'A 40-character line was cut and run as a command: refuse it with "line too long".':'A 40-character line should get "line too long" and a new prompt (the program must not write past its 32-byte line).'}},
 {t:'help lists the commands',f:H=>/help\ncommands: led on, led off, status, help\n> /.test(H.ser)||'"help" should print "commands: led on, led off, status, help".'}]},

'lpc1768-13-7':{title:'A controller that recovers from a hang',board:'lpc1768',course:PB_COURSE,lesson:'13.7',url:'/courses/lpc1768/rtc-watchdog/13-7/',tags:['Module test','LPC1768','Watchdog'],
 text:'A small controller blinks a heartbeat LED on P1.18 and counts presses of the COUNT button (P2.11), printing <code>count N</code> on UART0. The FAULT button (P2.12) triggers a bug: the program hangs. Make it recover by itself: a watchdog clocked by the internal RC oscillator resets the chip 0.5 s after the main loop stops feeding it. After the restart the program must say <code>recovered from a hang (watchdog), resets: N</code>, and the count must go on where it was, so keep it in the RTC\'s battery-backed <code>GPREG0</code>.',
 steps:['At start, if <code>RTC_AUX</code> bit 4 (RTC_OSCF) is set, the RTC has just been powered: clear GPREG0 (the count) and GPREG1 (the resets), then clear the flag.','Read <code>RSID</code> and clear it. If bit 2 (WDTR) is set, add one to GPREG1 and print the recovery line; otherwise print <code>power-on</code>.','Keep the count in GPREG0 instead of a RAM variable, and print it at start.','Set up the watchdog: <code>WDCLKSEL</code> = internal RC (lock it with bit 31), <code>WDTC</code> for 0.5 s, <code>WDMOD = 3</code>, then feed once.','Feed it once per pass of the main loop, and nowhere else.'],
 hints:['The watchdog counts its clock divided by 4: with the 4 MHz internal RC that is one count per microsecond, and it times out after WDTC + 1 counts.','A feed is <code>WDFEED = 0xAA</code> then <code>0x55</code>, with interrupts off between them.','Feeding in <code>SysTick_Handler</code> would keep the watchdog happy while the main loop hangs: the interrupt still runs.','Variables in RAM start again at every reset. GPREG0 to GPREG4 keep their values through it.'],
 expect:'power-on\ncount 0\ncount 1\ncount 2\nfault: hanging\nrecovered from a hang (watchdog), resets: 1\ncount 2\ncount 3',
 circuit:PB_HANG,run:{tmax:3.1,inputs:{'P2.11':t=>pbButton(t,[[0.60,0.08],[1.00,0.08],[2.60,0.08]]),'P2.12':t=>pbButton(t,[[1.50,0.08]])}},
 starter:`#include <stdint.h>
#include "lpc17xx.h"

/* Heartbeat LED on P1.18 (every 250 ms), COUNT button on P2.11, FAULT button on P2.12 (makes the program hang),
   both to GND. UART0 at 9600 baud. CCLK = 4 MHz. */
#define LED   (1u << 18)
#define COUNT (1u << 11)
#define FAULT (1u << 12)

static volatile uint32_t ms, presses;
static uint32_t level = 1, n = 10;              /* the COUNT button, debounced: 10 ms of the same level */
void SysTick_Handler(void) {
    ms++;
    if (LPC_GPIO2->FIOPIN & COUNT) { if (n < 10) n++; } else if (n > 0) n--;
    if (n == 0 && level) { level = 0; presses++; } else if (n == 10) level = 1;
}

static void uart0_init(void) {
    LPC_PINCON->PINSEL0 = (LPC_PINCON->PINSEL0 & ~(0xFu << 4)) | (1u << 4) | (1u << 6);
    LPC_UART0->LCR = LCR_DLAB | 3; LPC_UART0->DLL = 6; LPC_UART0->DLM = 0;
    LPC_UART0->FDR = (12u << 4) | 1; LPC_UART0->LCR = 3; LPC_UART0->FCR = 7;
}
static void putc_(char c) { while (!(LPC_UART0->LSR & LSR_THRE)); LPC_UART0->THR = c; }
static void puts_(const char *s) { while (*s) putc_(*s++); }
static void put_uint(uint32_t v) { char b[10]; int k = 0; do { b[k++] = '0' + v % 10; v /= 10; } while (v); while (k) putc_(b[--k]); }

static uint32_t count;                          /* TODO 2: keep the count in LPC_RTC->GPREG0 instead */

int main(void) {
    uart0_init();
    LPC_GPIO1->FIODIR |= LED;
    SysTick->LOAD = 4000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;

    /* TODO 1: RTC_OSCF set? clear GPREG0 and GPREG1. Read and clear RSID: print the recovery line or "power-on" */
    puts_("power-on\\r\\n");
    puts_("count "); put_uint(count); puts_("\\r\\n");

    /* TODO 3: the watchdog: internal RC (locked), 0.5 s, reset mode, first feed */

    uint32_t seen = 0, next = 250;
    for (;;) {
        if (ms >= next) { next += 250; LPC_GPIO1->FIOPIN ^= LED; }
        if (presses != seen) {
            seen = presses;
            count++;
            puts_("count "); put_uint(count); puts_("\\r\\n");
        }
        if (!(LPC_GPIO2->FIOPIN & FAULT)) { puts_("fault: hanging\\r\\n"); for (;;) { } }   /* the bug */
        /* TODO 4: feed the watchdog */
    }
}
`,checks:[
 {t:'The heartbeat blinks every 250 ms',f:H=>{const h=H.halves('P1.18');if(h.length<3)return 'The LED on P1.18 does not blink: keep the heartbeat code from the starter.';const m=pbMed(h);return Math.abs(m-0.25)<0.03||'The heartbeat changes every '+pbMs(m)+'; it should be 250 ms.'}},
 {t:'Power-on: "power-on" and count 0',f:H=>{const s=H.ser;if(/^recovered/.test(s))return 'The first start says recovered: read RSID and check bit 2 (WDTR), then clear RSID.';
   if(!/^power-on\ncount 0\n/.test(s)){const m=s.match(/^power-on\ncount (\d+)/);return m?'At power-on the count is '+m[1]+': GPREG0 holds an arbitrary value when the RTC has just been powered. Clear it when RTC_AUX bit 4 (RTC_OSCF) is set.':'The output should start with "power-on" and "count 0"; it starts '+JSON.stringify(s.slice(0,40))+'.'}return true}},
 {t:'Each press of COUNT adds one',f:H=>{const a=H.serAt('count 1\n'),b=H.serAt('count 2\n');return (a&&a>0.6&&a<0.75&&b&&b>1.0&&b<1.15)||'Presses at 0.6 s and 1.0 s should print "count 1" and "count 2".'}},
 {t:'The watchdog resets the hung program after 0.5 s',f:H=>{const h=H.serAt('fault: hanging\n'),r=H.diag(/watchdog timed out/),mod=H.reg(0x40000000),w=H.reg(0x40000004);
   if(!h)return r?'The watchdog reset the chip before the fault, while the program was working: WDTC is '+w+'; for 0.5 s it should be 499999.':'The FAULT press at 1.5 s did not make the program hang: keep the starter\'s fault line.';
   if(!r){if((mod&4)&&!(mod&2))return 'The watchdog timed out but only set its flags and stopped (interrupt mode): set WDMOD bit 1 (WDRESET) so that a time-out resets the chip.';
    if(!(mod&1))return 'The program hung at 1.5 s and nothing reset it: start the watchdog (WDTC, WDMOD = 3, then a feed).';
    if(!(mod&2))return 'The watchdog timed out but only set its flags: set WDMOD bit 1 (WDRESET) so that a time-out resets the chip.';
    return 'The program hung at 1.5 s and the watchdog never reset it: something still feeds it. Feed only in the main loop, never in an interrupt handler.'}
   return Math.abs(w-499999)<=1000||'WDTC is '+w+': for 0.5 s with the 4 MHz internal RC it should be 499999 ((WDTC + 1) x 4 / 4 MHz).'}},
 {t:'No reset while the program works',f:H=>{const s=H.ser,i=s.indexOf('fault: hanging');
   if(i<0)return H.diag(/watchdog timed out/)?'The chip resets again and again while the program works: the time-out is too short (WDTC is '+H.reg(0x40000004)+').':'The run never got to the fault.';
   return !/recovered|power-on[\s\S]*power-on/.test(s.slice(0,i))||'The chip reset before the fault, while the program was healthy: the time-out is too short, or the main loop does not feed the watchdog.'}},
 {t:'After the restart it says why',f:H=>{const s=H.ser;if(/\nrecovered from a hang \(watchdog\), resets: 1\n/.test(s))return true;
   return /fault: hanging\npower-on/.test(s)?'After the watchdog reset the program says power-on: check RSID bit 2 (WDTR) and print the recovery line.':'After the reset the output should be "recovered from a hang (watchdog), resets: 1".'}},
 {t:'The count goes on after the reset',f:H=>{const s=H.ser;if(/resets: 1\ncount 2\ncount 3\n/.test(s))return true;
   const m=s.match(/resets: 1\ncount (\d+)/);return m?'After the reset the count is '+m[1]+' instead of 2: keep it in LPC_RTC->GPREG0, which survives the reset (a RAM variable starts again from 0).':'After the reset the program should print "count 2", then "count 3" for the next press.'}},
 {t:'The watchdog runs from the internal RC, locked',f:H=>{const c=H.reg(0x40000010);if((c&3)!==0)return 'WDCLKSEL bits 1:0 are '+(c&3)+': use 0, the internal RC oscillator.';return !!(c>>>31)||'Lock the clock choice: set WDCLKSEL bit 31 (WDLOCK).'}}]},

'lpc1768-5-7':{title:'Interrupt-driven traffic light',board:'lpc1768',course:PB_COURSE,lesson:'5.7',url:'/courses/lpc1768/interrupts/5-7/',tags:['Module test','LPC1768','Interrupts'],
 text:'A pedestrian crossing. Car lights: red P1.18, yellow P1.19, green P1.20. Pedestrian lights: red P1.21, green P1.23. The pedestrian button is on P2.11 (to GND), which is <b>EINT1</b>. At the start the cars have green and the pedestrians red. A press of the button must be caught by the EINT1 interrupt, even a short one while the program is busy, and then: car yellow 500 ms, all red 300 ms, walk green 1500 ms, all red 300 ms, car green again. The cars keep green for at least 2 s before the next cycle, and a press while people are crossing is ignored.',
 steps:['Make the five LED pins outputs and show car green, walk red.','Select EINT1 on P2.11 (<code>PINSEL4</code> bits 23:22 = 01), make it edge-sensitive on the falling edge (<code>EXTMODE</code>, <code>EXTPOLAR</code> bit 1), clear its flag and enable <code>EINT1_IRQn</code>.','In <code>EINT1_IRQHandler</code> clear the flag (<code>EXTINT = 1u &lt;&lt; 1</code>) and set a request flag, unless people are crossing.','In the main loop: when there is a request and the cars have had green for 2 s, run the sequence, then clear the request.'],
 hints:['The button bounces, so the interrupt may come several times for one press. That is fine: it only sets a flag.','A handler that does not clear <code>EXTINT</code> bit 1 is called again at once, for ever.','<code>lights(CAR_Y | WALK_R)</code> in the starter turns those two on and every other light off.','Clear the request after the walk phase too, so a press during the crossing does not start another cycle.'],
 note:'On the real board put a 330 Ω resistor in series with each LED. P2.11 is free on boards whose P2.0 to P2.10 are used by something else.',
 circuit:PB_TRAFFIC,run:{tmax:12.0,inputs:{'P2.11':t=>pbButton(t,[[2.40,0.04],[5.40,0.04],[8.40,0.04]])}},
 starter:`#include <stdint.h>
#include "lpc17xx.h"

/* Car lights: red P1.18, yellow P1.19, green P1.20. Pedestrian lights: red P1.21, green P1.23.
   Pedestrian button on P2.11 (EINT1) to GND. CCLK = 4 MHz. */
#define CAR_R (1u << 18)
#define CAR_Y (1u << 19)
#define CAR_G (1u << 20)
#define WALK_R (1u << 21)
#define WALK_G (1u << 23)
#define ALL (CAR_R | CAR_Y | CAR_G | WALK_R | WALK_G)

static volatile uint32_t ms, request;
void SysTick_Handler(void) { ms++; }
static void delay_ms(uint32_t n) { uint32_t t = ms; while (ms - t < n); }
static void lights(uint32_t on) { LPC_GPIO1->FIOCLR = ALL & ~on; LPC_GPIO1->FIOSET = on; }

/* TODO 3: void EINT1_IRQHandler(void) { clear the EINT1 flag, set request unless people are crossing } */

int main(void) {
    SysTick->LOAD = 4000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;   /* 1 ms */
    LPC_GPIO1->FIODIR |= ALL;
    lights(CAR_G | WALK_R);

    /* TODO 1: P2.11 = EINT1, falling edge, clear the flag, enable EINT1_IRQn in the NVIC */

    for (;;) {
        /* TODO 2: when there is a request and the cars have had green for 2 s:
                   yellow 500 ms, all red 300 ms, walk green 1500 ms, all red 300 ms, car green */
    }
}
`,checks:[
 {t:'The five lights are outputs',f:H=>{const n=['P1.18','P1.19','P1.20','P1.21','P1.23'].filter(p=>!H.isOut(p));return !n.length||n.join(', ')+(n.length>1?' stay inputs':' stays an input')+': set their bits in LPC_GPIO1->FIODIR.'}},
 {t:'At the start: car green, walk red',f:H=>{const l=pbTraffic(H,0.3);return l==='car green, walk red'||'At the start the lights show '+l+'.'}},
 {t:'EINT1 is set up on P2.11, falling edge',f:H=>{if(((H.reg(0x4002C010)>>22)&3)!==1)return 'P2.11 is not EINT1: set PINSEL4 bits 23:22 to 01.';if(!(H.reg(0x400FC148)&2))return 'EINT1 is level-sensitive: set EXTMODE bit 1 for an edge.';
   if(H.reg(0x400FC14C)&2)return 'EINT1 reacts to a rising edge (the release): clear EXTPOLAR bit 1.';if(!(H.reg(0xE000E100)&(1<<19)))return 'EINT1_IRQn (19) is not enabled in the NVIC: NVIC_EnableIRQ(EINT1_IRQn).';return true}},
 {t:'A press turns the car light yellow at once',f:H=>{const l=pbTraffic(H,2.46);if(l==='car yellow, walk red')return true;
   if(H.reg(0xE000E300)&(1<<19))return 'The EINT1 handler runs again and again and the main loop never gets a turn: clear the flag in the handler with LPC_SC->EXTINT = 1u << 1.';
   if(l==='car green, walk red')return 'Still car green 60 ms after the press: the EINT1 handler must set the request, and the main loop must start the sequence.';return 'Just after the press the lights show '+l+'; it should be car yellow, walk red.'}},
 {t:'Yellow 500 ms, all red 300 ms, walk green 1500 ms, all red 300 ms',f:H=>{const w=[[2.7,'car yellow, walk red'],[3.05,'car red, walk red'],[3.4,'car red, walk green'],[4.6,'car red, walk green'],[4.85,'car red, walk red'],[5.1,'car green, walk red']];
   for(const [t,want] of w){const l=pbTraffic(H,t);if(l!==want)return Math.round((t-2.4)*1000)+' ms after the press the lights show '+l+'; it should be '+want+'.'}return true}},
 {t:'Cars and pedestrians never have green together',f:H=>{for(let t=0;t<H.tEnd;t+=0.005)if(H.levelAt('P1.20',t)===1&&H.levelAt('P1.23',t)===1)return 'At '+Math.round(t*1000)+' ms car green and walk green are on together: always switch the car light to red before walk green.';return true}},
 {t:'A press during the crossing is ignored',f:H=>{const l=pbTraffic(H,11.8);return l==='car green, walk red'||'After the crossing the lights show '+l+' at 11.8 s: the press while people crossed started a new cycle. Clear the request after the walk phase, or ignore presses during it.'}},
 {t:'The cars keep green for at least 2 s',f:H=>{const e=pbTraffic(H,5.8),f=pbTraffic(H,6.9),g=pbTraffic(H,7.25);
   if(e!=='car green, walk red'||f!=='car green, walk red')return 'The press at 5.4 s started the next cycle before the cars had green for 2 s (green came back at 5.0 s).';
   return g==='car yellow, walk red'||'The cars had their 2 s of green at 7.0 s, but then the lights show '+g+' instead of car yellow: a press made while the cars wait must be remembered.'}}]},

'embedded-c-6-5':{title:'Blink, button and UART together',board:'lpc1768',course:PB_ECOURSE,lesson:'6.5',url:'/courses/embedded-c/interrupts-and-non-blocking-code/6-5/',tags:['Module test','Embedded C','Interrupts'],
 text:'One program that does three jobs at once, with nothing that waits. The LED on P1.18 blinks: it changes every 500 ms. The button on P2.10 (to GND) pauses and resumes the blinking; while paused the LED is off. Read the button with a GPIO interrupt and debounce it: it bounces when pressed and when released. Each press prints <code>paused</code> or <code>running</code> on a line of its own, then a new prompt. UART0 (9600 baud, 8N1) is a command line: <code>ready</code>, then the prompt <code>&gt; </code>. <code>rate N</code> sets the blink to N ms (50 to 2000) and answers <code>rate N ms</code>; any other value gets <code>rate: give 50 to 2000 ms</code>. <code>status</code> answers <code>running, rate 500 ms, presses 0</code> (or <code>paused, ...</code>). Anything else gets <code>unknown command: </code> and the word. The starter already has the line editor and the task loop.',
 steps:['In <code>EINT3_IRQHandler</code> clear the flags you read, and count a press for a falling edge of P2.10 that comes at least 20 ms after the last edge (lesson 6.3).','In <code>UART0_IRQHandler</code> move every waiting character into the ring (lesson 6.4).','In <code>main()</code> enable both edges of P2.10, <code>EINT3_IRQn</code>, the UART receive interrupt and <code>UART0_IRQn</code>.','In <code>task_button()</code> compare <code>presses</code> with the number you have already handled; for each new press flip <code>paused</code> and print the message.','In <code>run_line()</code> cut the word at the first space and handle <code>rate</code> and <code>status</code>; a new rate goes into <code>tasks[T_BLINK].period</code>.'],
 hints:['Only the handler changes <code>presses</code> and <code>main()</code> only reads it: one 32-bit read needs no critical section (lesson 6.1).','Keep <code>paused</code> in <code>main()</code>; the handler just counts. Then each variable has one writer.','Enable the rising edge too, and update the last-edge time on every edge: bounce at release then stays inside the quiet time.','<code>to_uint()</code> in the starter already refuses letters and numbers that do not fit; you only check 50 to 2000.','Never wait inside a task: a delay in <code>task_blink()</code> makes every reply late.'],
 note:'On the real board put a 330 Ω resistor in series with the LED, and set your terminal to send CR on Enter.',
 expect:'ready\n> rate 100\nrate 100 ms\n> rate 5\nrate: give 50 to 2000 ms\n> \npaused\n> status\npaused, rate 100 ms, presses 1\n> fly\nunknown command: fly\n> \nrunning\n> ',
 circuit:PB_BTNLED,run:{tmax:4.3,type:[[1.0,'rate 100\r'],[2.0,'rate 5\r'],[2.9,'status\r'],[3.1,'fly\r']],inputs:{'P2.10':(()=>{const P=[[2.50,0.08],[3.30,0.08]],f=t=>pbButton(t,P);f.next=t=>pbButtonNext(t,P);return f})()}},
 starter:`#include <stdint.h>
#include "lpc17xx.h"

/* Module 6 test: blink, button and UART together. LED on P1.18, button on P2.10 (to GND, internal pull-up),
   UART0 at 9600 baud 8N1. CCLK = 4 MHz, PCLK = 1 MHz. */
#define LED    (1u << 18)
#define BTN    (1u << 10)
#define QUIET  20                              /* ms without edges before a new press counts */

static void uart0_init(void) {
    LPC_PINCON->PINSEL0 = (LPC_PINCON->PINSEL0 & ~(0xFu << 4)) | (1u << 4) | (1u << 6);
    LPC_UART0->LCR = LCR_DLAB | 3; LPC_UART0->DLL = 6; LPC_UART0->DLM = 0;
    LPC_UART0->FDR = (12u << 4) | 1; LPC_UART0->LCR = 3; LPC_UART0->FCR = 7;
}
static void putc_(char c) { while (!(LPC_UART0->LSR & LSR_THRE)); LPC_UART0->THR = c; }
static void puts_(const char *s) { while (*s) putc_(*s++); }
static void put_uint(uint32_t v) { char d[10]; int n = 0; do { d[n++] = '0' + v % 10; v /= 10; } while (v); while (n) putc_(d[--n]); }

static volatile uint32_t ms;                   /* written only by SysTick */
void SysTick_Handler(void) { ms++; }

/* ---- the button ---- */
static volatile uint32_t presses;              /* written only by the handler */
static uint32_t last_edge;                     /* used only by the handler */

void EINT3_IRQHandler(void) {
    /* TODO 1: read IO2IntStatR and IO2IntStatF, clear them with IO2IntClr.
               For an edge on P2.10: count a press when it is a falling edge and the last edge
               was at least QUIET ms ago; then remember the time of this edge. */
}

/* ---- received characters ---- */
#define RX_SIZE 64
static volatile char rx[RX_SIZE];
static volatile uint32_t rx_in, rx_out;        /* rx_in: the handler only; rx_out: main() only */

void UART0_IRQHandler(void) {
    /* TODO 2: while LSR bit 0 (LSR_RDR) is set, read RBR and store it at rx[rx_in],
               then move rx_in on, unless the ring is full. */
}
static int rx_get(char *c) {                   /* 1 and a character, or 0 if the ring is empty */
    if (rx_out == rx_in) return 0;
    *c = rx[rx_out];
    rx_out = (rx_out + 1) % RX_SIZE;
    return 1;
}

/* ---- small helpers ---- */
static int same(const char *a, const char *b) { while (*a && *a == *b) { a++; b++; } return *a == *b; }
static int to_uint(const char *s, uint32_t *out) {      /* 1 for a whole number that fits, else 0 */
    uint32_t v = 0;
    if (!*s) return 0;
    for (; *s; s++) {
        if (*s < '0' || *s > '9') return 0;
        uint32_t d = (uint32_t)(*s - '0');
        if (v > (0xFFFFFFFFu - d) / 10) return 0;       /* it would overflow (lesson 5.1) */
        v = v * 10 + d;
    }
    *out = v;
    return 1;
}

/* ---- the tasks ---- */
static void task_blink(void);
static void task_button(void);
static void task_input(void);

struct task { void (*run)(void); uint32_t period; uint32_t last; };
enum { T_BLINK, T_BUTTON, T_INPUT, TASK_COUNT };
static struct task tasks[TASK_COUNT] = {
    [T_BLINK]  = { task_blink,  500, 0 },
    [T_BUTTON] = { task_button, 10,  0 },
    [T_INPUT]  = { task_input,  0,   0 },      /* every round of the loop */
};

static int paused;                             /* owned by main(): the handler only counts presses */
static char line[32];
static uint32_t len;

static void task_blink(void) {
    /* TODO 3: do nothing while paused */
    if (LPC_GPIO1->FIOPIN & LED) LPC_GPIO1->FIOCLR = LED; else LPC_GPIO1->FIOSET = LED;
}

static void task_button(void) {
    /* TODO 4: for each press the handler counted since the last call:
               flip paused, switch the LED off when pausing,
               and print "\\r\\npaused\\r\\n> " or "\\r\\nrunning\\r\\n> " */
}

static void run_line(char *s) {
    /* TODO 5: split the command word from its argument, then:
               rate N   N from 50 to 2000: set the blink period, print "rate N ms"
                        anything else: print "rate: give 50 to 2000 ms"
               status   print "running, rate 500 ms, presses 0" (or "paused, ...")      */
    puts_("unknown command: "); puts_(s); puts_("\\r\\n");
}

static void task_input(void) {                 /* the line editor from lab 6.4 */
    char c;
    while (rx_get(&c)) {
        if (c == '\\r') {
            puts_("\\r\\n");
            line[len] = '\\0';
            if (len) run_line(line);
            len = 0;
            puts_("> ");
        } else if (c == '\\b' || c == 0x7F) {
            if (len) { len--; puts_("\\b \\b"); }
        } else if (c != '\\n' && len < sizeof line - 1) {
            line[len++] = c;
            putc_(c);
        }
    }
}

int main(void) {
    uart0_init();
    LPC_GPIO1->FIODIR |= LED;
    SysTick->LOAD = 4000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;

    /* TODO 6: interrupts on both edges of P2.10 (clear old flags first) and EINT3_IRQn in the NVIC;
               the UART0 receive interrupt (IER) and UART0_IRQn in the NVIC */

    puts_("ready\\r\\n> ");
    for (;;) {
        for (uint32_t i = 0; i < TASK_COUNT; i++) {
            struct task *t = &tasks[i];
            if (ms - t->last >= t->period) { t->last += t->period; t->run(); }
        }
    }
}
`,checks:[
 {t:'The banner and the prompt',f:H=>/^ready\n> /.test(H.ser)||'The output should start with "ready", a new line and "> "; it starts '+JSON.stringify(H.ser.slice(0,30))+'.'},
 {t:'The LED changes every 500 ms',f:H=>{const e=H.edges('P1.18').filter(t=>t<1.005);if(e.length<2)return e.length?'P1.18 changed only once in the first second: it should change every 500 ms.':'P1.18 never changes in the first second: task_blink() should toggle it every 500 ms.';
   const h=e[1]-e[0];return Math.abs(h-0.5)<0.03||'In the first second the LED changes every '+pbMs(h)+'; it should be 500 ms.'}},
 {t:'The button is read by a GPIO interrupt',f:H=>{if(!((H.reg(0x400280B4)|H.reg(0x400280B0))&(1<<10)))return 'No edge interrupt is enabled for P2.10: set bit 10 of IO2IntEnF (and IO2IntEnR).';return !!(H.reg(0xE000E100)&(1<<21))||'EINT3_IRQn (21) is not enabled in the NVIC: the port 2 pin interrupts arrive through it.'}},
 {t:'Commands are echoed and answered at once',f:H=>{if(!/> rate 100\n/.test(H.ser))return /> \n|> rate/.test(H.ser)?'"rate 100" was typed at 1.0 s but did not come back as typed: echo each character.':'"rate 100" was typed at 1.0 s and nothing came back: the UART receive interrupt must fill the ring (IER = 1, UART0_IRQn).';
   const t=H.serAt('rate 100 ms');if(t==null)return 'The reply "rate 100 ms" never came.';const d=t-1.0099;return d<0.08||'"rate 100 ms" came '+pbMs(d)+' after Enter: something waits inside a task. Every task must return at once.'}},
 {t:'rate 100 makes the LED change every 100 ms',f:H=>{const e=H.edges('P1.18').filter(t=>t>1.15&&t<1.95);if(e.length<3)return 'After "rate 100" the LED should change every 100 ms; between 1.15 s and 1.95 s it changed '+(e.length===1?'once':e.length+' times')+'. Put the new rate in tasks[T_BLINK].period.';
   const h=(e[e.length-1]-e[0])/(e.length-1);return Math.abs(h-0.1)<0.01||'After "rate 100" the LED changes every '+pbMs(h)+'.'}},
 {t:'A rate out of range is refused',f:H=>{if(!/rate 5\nrate: give 50 to 2000 ms\n/.test(H.ser))return '"rate 5" should get "rate: give 50 to 2000 ms".';const e=H.edges('P1.18').filter(t=>t>2.05&&t<2.45);
   return e.length>=3||'After the refused "rate 5" the LED should still change every 100 ms.'}},
 {t:'A press pauses the blinking, once',f:H=>{const m=H.ser.match(/\n(paused|running)\n/g)||[];if(!m.length)return 'The presses at 2.5 s and 3.3 s printed nothing: count presses in EINT3_IRQHandler and react to them in task_button().';
   if(m[0]!=='\npaused\n')return 'The first press should print "paused".';if(m.length>2)return 'Two presses printed '+m.length+' messages: the button bounces when pressed and when released. Count a falling edge only 20 ms after the last edge of any kind, with both edges enabled.';
   if(H.levelAt('P1.18',2.7)!==0)return 'While paused the LED should be off: clear it when you pause.';const e=H.edges('P1.18').filter(t=>t>2.56&&t<3.28);return !e.length||'The LED kept changing while paused: task_blink() should do nothing then.'}},
 {t:'status reports the state',f:H=>/status\npaused, rate 100 ms, presses 1\n/.test(H.ser)||'At 2.9 s (paused, rate 100, one press) "status" should print "paused, rate 100 ms, presses 1".'},
 {t:'An unknown command is reported',f:H=>/fly\nunknown command: fly\n/.test(H.ser)||'"fly" should get "unknown command: fly".'},
 {t:'A second press resumes the blinking',f:H=>{const m=H.ser.match(/\n(paused|running)\n/g)||[];if(m[1]!=='\nrunning\n')return 'The press at 3.3 s should print "running".';const e=H.edges('P1.18').filter(t=>t>3.35);
   if(e.length<3)return 'After the press at 3.3 s the LED should blink again, every 100 ms.';const h=(e[e.length-1]-e[0])/(e.length-1);return Math.abs(h-0.1)<0.01||'After resuming the LED changes every '+pbMs(h)+'; it should keep the 100 ms rate.'}}]},

'lpc1768-2-7':{title:'Blink the LED on P1.18',board:'lpc1768',course:PB_COURSE,lesson:'1.3',url:'/courses/lpc1768/gpio-outputs/1-3/',tags:['Beginner','LPC1768','GPIO'],
 text:'An LED is wired from P1.18 to GND. Make it blink: 250 ms on, 250 ms off, with <code>FIOSET</code> and <code>FIOCLR</code>. After reset the core runs at 4 MHz from the internal RC oscillator, and the SysTick millisecond counter is already there.',
 steps:['Make P1.18 an output with <code>FIODIR</code> (port 1, bit 18).','In the loop, write the bit to <code>FIOSET</code> (LED on) and wait 250 ms.','Write it to <code>FIOCLR</code> (LED off) and wait 250 ms.'],
 hints:['<code>LPC_GPIO1-&gt;FIODIR |= 1u &lt;&lt; 18;</code> makes P1.18 an output and leaves the other pins as they are.','A 1 in <code>FIOSET</code> or <code>FIOCLR</code> changes only that pin, and 0 bits do nothing. So write <code>= 1u &lt;&lt; 18</code>, not <code>|=</code>.'],
 note:'On the real board put a 330 Ω resistor in series with the LED.',
 circuit:PB_LED1,run:{tmax:2.2,stop:H=>H.edges('P1.18').length>=6},
 starter:`#include <stdint.h>
#include "lpc17xx.h"

/* LED on P1.18 (to GND). CCLK = 4 MHz from the internal RC after reset. */
static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }
static void delay_ms(uint32_t n) { uint32_t t = ms; while (ms - t < n); }

int main(void) {
    SysTick->LOAD = 4000 - 1;           /* 1 ms at 4 MHz */
    SysTick->VAL = 0;
    SysTick->CTRL = 7;                  /* CCLK, interrupt, enable */

    /* TODO 1: make P1.18 an output */

    for (;;) {
        /* TODO 2: LED on (FIOSET), wait 250 ms, LED off (FIOCLR), wait 250 ms */
    }
}
`,checks:pbBlinkChecks('P1.18','LPC_GPIO1->FIODIR',0.25,0.2,'Write 1u << 18 to FIOSET, wait 250 ms, write it to FIOCLR, wait again.')},

'lpc-blink-p118':{title:'Blink P1.18 with registers only',board:'lpc1768',lab:true,tags:['Short lab','LPC1768','GPIO'],
 text:'Toggle P1.18 every 500 ms by flipping its bit in <code>FIOPIN</code>, so the LED blinks once a second. Use the SysTick millisecond counter for the timing.',
 steps:['Make P1.18 an output.','Keep the time of the next change in a variable: when <code>ms</code> reaches it, add 500 and flip the pin.','Flip it with <code>FIOPIN ^= 1u &lt;&lt; 18</code>.'],
 hints:['<code>FIOPIN</code> reads the pin levels; writing it sets every output pin of the port, so the XOR keeps the other pins as they were.','Compare <code>ms &gt;= next</code> and then <code>next += 500</code>: the blink does not drift even if the loop is slow.'],
 note:'On the real board put a 330 Ω resistor in series with the LED.',
 circuit:PB_LED1,run:{tmax:3.2,stop:H=>H.edges('P1.18').length>=6},
 starter:`#include <stdint.h>
#include "lpc17xx.h"

/* LED on P1.18 (to GND). CCLK = 4 MHz from the internal RC after reset. */
static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }

int main(void) {
    SysTick->LOAD = 4000 - 1;           /* 1 ms at 4 MHz */
    SysTick->VAL = 0;
    SysTick->CTRL = 7;

    /* TODO 1: make P1.18 an output */

    uint32_t next = 500;
    for (;;) {
        /* TODO 2: when ms reaches next, add 500 to next and flip P1.18 in FIOPIN */
    }
}
`,checks:pbBlinkChecks('P1.18','LPC_GPIO1->FIODIR',0.5,0.1,'When ms reaches next, flip the pin with LPC_GPIO1->FIOPIN ^= 1u << 18 and add 500 to next.')},

'lpc1768-1-6':{title:'Run at 100 MHz and blink',board:'lpc1768',course:PB_COURSE,lesson:'4.6',url:'/courses/lpc1768/clocks/4-6/',tags:['Beginner','LPC1768','Clock'],
 text:'Switch the core from the 4 MHz internal RC to 100 MHz: PLL0 from the 12 MHz crystal, M = 25 and N = 2 give F<sub>CCO</sub> = 300 MHz, and CCLK = F<sub>CCO</sub> / 3. Then blink the LED on P1.18 every 100 ms. The blink already works at 4 MHz; after the switch its SysTick reload has to change too.',
 steps:['Start the main oscillator (<code>SCS</code> bit 5) and wait for <code>OSCSTAT</code> (bit 6).','Give the flash 5 CPU clocks per access: <code>FLASHCFG</code> bits 15:12 = 4.','Select the main oscillator (<code>CLKSRCSEL = 1</code>), write <code>PLL0CFG</code> for M = 25, N = 2, and feed.','Enable PLL0 and feed, set <code>CCLKCFG = 2</code>, wait for <code>PLOCK</code>, then connect (<code>PLL0CON = 3</code>) and feed.','Change the SysTick reload so one tick is still 1 ms.'],
 hints:['Every write to <code>PLL0CON</code> or <code>PLL0CFG</code> only takes effect after the feed: <code>PLL0FEED = 0xAA</code> then <code>0x55</code>.','<code>PLL0CFG</code> holds M − 1 in bits 14:0 and N − 1 in bits 23:16: <code>(25 - 1) | ((2 - 1) &lt;&lt; 16)</code>.','At 100 MHz, 1 ms is 100 000 cycles: <code>SysTick-&gt;LOAD = 100000 - 1</code>.'],
 note:'The same code runs on the real board: the NSK LPC1768 board has a 12 MHz crystal.',
 circuit:PB_LED1,run:{tmax:0.5,stop:H=>H.edges('P1.18').length>=6&&H.tEnd>0.2},
 starter:`#include <stdint.h>
#include "lpc17xx.h"

/* LED on P1.18 (to GND). 12 MHz crystal on the main oscillator. */
static void pll0_feed(void) { LPC_SC->PLL0FEED = 0xAA; LPC_SC->PLL0FEED = 0x55; }

static void clock_100mhz(void) {
    /* TODO 1: start the main oscillator and wait until it is stable (SCS bits 5 and 6) */
    /* TODO 2: flash accelerator: 5 CPU clocks per access (FLASHCFG bits 15:12 = 4) */
    /* TODO 3: CLKSRCSEL = 1, PLL0CFG for M = 25 and N = 2, feed */
    /* TODO 4: enable PLL0 and feed, CCLKCFG = 2, wait for PLOCK, connect and feed */
}

static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }

int main(void) {
    clock_100mhz();
    LPC_GPIO1->FIODIR |= 1u << 18;
    SysTick->LOAD = 4000 - 1;           /* 1 ms at 4 MHz: TODO 5, change it for 100 MHz */
    SysTick->VAL = 0;
    SysTick->CTRL = 7;
    uint32_t next = 100;
    for (;;) {
        if (ms >= next) { next += 100; LPC_GPIO1->FIOPIN ^= 1u << 18; }
    }
}
`,checks:[
 {t:'PLL0 runs from the 12 MHz main oscillator',f:H=>{const s=H.reg(0x400FC1A0),c=H.reg(0x400FC10C)&3;if(!(s&0x20))return 'The main oscillator is off: set SCS bit 5 (OSCEN) and wait for bit 6 (OSCSTAT).';
   return c==1||'CLKSRCSEL is '+c+': write 1 to take PLL0\'s input from the main oscillator.'}},
 {t:'The flash is set up for 100 MHz',f:H=>{const n=(H.reg(0x400FC000)>>12)&15;return n>=4||'FLASHCFG gives the flash '+(n+1)+' CPU clocks per access. Above 80 MHz it needs 5: set bits 15:12 to 4 before you connect PLL0.'}},
 {t:'CCLK is 100 MHz',f:H=>{const f=H.clkMax;if(Math.abs(f-100e6)<0.5e6)return true;if(f<=4.1e6){const st=H.reg(0x400FC088),cfg=H.reg(0x400FC084),M=(cfg&0x7FFF)+1,N=((cfg>>16)&0xFF)+1,fcco=2*M*12/N;
    if(!(st&(1<<24)))return 'CCLK is still 4 MHz: PLL0 is not enabled. Write PLL0CON = 1 and feed.';
    if(!(st&(1<<26)))return 'CCLK is still 4 MHz: PLL0 never locks. With M = '+M+' and N = '+N+', FCCO = 2 × '+M+' × 12 MHz / '+N+' = '+fcco.toFixed(0)+' MHz; it has to be between 275 and 550 MHz.';
    return 'CCLK is still 4 MHz: PLL0 is locked but never connected. Write PLL0CON = 3 and feed.'}
   return 'CCLK is '+(f/1e6).toFixed(1)+' MHz. With M = 25, N = 2 (FCCO = 300 MHz) and CCLKCFG = 2 it is 100 MHz.'}},
 {t:'The LED on P1.18 changes every 100 ms',f:H=>{if(H.clkMax<50e6)return 'Get the clock to 100 MHz first.';const e=H.edges('P1.18'),g=[];for(let i=1;i<e.length;i++)if(e[i-1]>0.02)g.push(e[i]-e[i-1]);
   if(g.length<3)return 'The LED does not blink at 100 MHz yet.';const m=pbMed(g);if(Math.abs(m-0.1)<=0.005)return true;
   return 'The LED changes every '+(m<0.01?(m*1e3).toFixed(1)+' ms':pbMs(m))+'. At 100 MHz one millisecond is 100 000 cycles: SysTick->LOAD = 100000 - 1.'}}]},

'lpc1768-2-8':{title:'Button-driven LED chaser',board:'lpc1768',course:PB_COURSE,lesson:'2.6',url:'/courses/lpc1768/inputs/2-6/',tags:['Module test','LPC1768','GPIO'],
 text:'Four LEDs on P1.18 to P1.21 and a button on P1.22 (to GND, internal pull-up). At the start only the LED on P1.18 is lit. Each press of the button moves the light one LED on; after P1.21 it goes back to P1.18. Like a real button, this one bounces for a few milliseconds when it is pressed and released.',
 steps:['Make P1.18 to P1.21 outputs and light P1.18.','Read the button from <code>FIOPIN</code> bit 22: pressed reads 0.','When it reads 0, wait about 20 ms and read it again: count the press only if it is still 0.','Move the light, then wait until the button is released (and let the release settle) before the next press.'],
 hints:['<code>FIOCLR = 0xFu &lt;&lt; 18</code> turns all four LEDs off in one write; then <code>FIOSET = 1u &lt;&lt; (18 + i)</code> lights LED i.','Without the 20 ms wait one press can move the light two or three LEDs: the contacts close and open several times.','<code>(i + 1) &amp; 3</code> counts 0, 1, 2, 3, 0, …'],
 note:'On the real board put a 330 Ω resistor in series with each LED.',
 circuit:PB_CHASER,run:{tmax:2.65,inputs:{'P1.22':t=>pbButton(t,[[0.30,0.15],[0.70,0.15],[1.10,0.15],[1.50,0.15],[1.90,0.60]])}},
 starter:`#include <stdint.h>
#include "lpc17xx.h"

/* LEDs on P1.18 - P1.21 (to GND), button on P1.22 to GND (internal pull-up). CCLK = 4 MHz. */
#define LEDS   (0xFu << 18)
#define BTN    (1u << 22)

static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }
static void delay_ms(uint32_t n) { uint32_t t = ms; while (ms - t < n); }

static void show(int i) {               /* light LED i (0 = P1.18 ... 3 = P1.21) */
    LPC_GPIO1->FIOCLR = LEDS;
    LPC_GPIO1->FIOSET = 1u << (18 + i);
}

int main(void) {
    SysTick->LOAD = 4000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;   /* 1 ms at 4 MHz */
    /* TODO 1: P1.18 - P1.21 outputs, P1.22 input */
    int led = 0;
    show(led);
    for (;;) {
        /* TODO 2: when the button reads 0, wait 20 ms and read it again;
                   if it is still pressed, move the light and wait for the release */
    }
}
`,checks:[
 {t:'P1.18 to P1.21 are outputs',f:H=>{const n=['P1.18','P1.19','P1.20','P1.21'].filter(p=>!H.isOut(p));return !n.length||n.join(', ')+(n.length>1?' stay inputs':' stays an input')+': set bits 18 to 21 in LPC_GPIO1->FIODIR.'}},
 {t:'At the start only P1.18 is lit',f:H=>{const l=pbLit(H,0.25);return l==='0'||(l?'At the start '+pbLitText(l)+'.':'Nothing is lit at the start: call show(0) after the pins are outputs.')}},
 {t:'Each press moves the light one LED on',f:H=>{for(let k=0;k<3;k++){const l=pbLit(H,0.30+0.4*k+0.35),want=String(k+1);if(l!==want){const was=pbLit(H,0.30+0.4*k-0.02);
    if(l===was)return 'Press '+(k+1)+' did not move the light: read P1.22 from LPC_GPIO1->FIOPIN (bit 22); pressed reads 0.';
    const t0=0.30+0.4*k;let moves=0;for(let x=t0+0.03;x<t0+0.145;x+=0.005)if(pbLit(H,x)!==pbLit(H,x+0.005))moves++;if(moves>=2)return 'During press '+(k+1)+' the light kept moving while the button was held: wait for the release before you look for the next press.';
    const d=((+l-(+was))+4)%4;return d>1?'Press '+(k+1)+' moved the light '+d+' LEDs: the button bounces. Wait about 20 ms and read it again before you count a press.':'After press '+(k+1)+' '+pbLitText(l)+'; LED '+(k+2)+' (P1.'+(19+k)+') should be.'}}return true}},
 {t:'After P1.21 the light goes back to P1.18',f:H=>{const l=pbLit(H,1.85);return l==='0'||'After the fourth press '+pbLitText(l)+'; the light should be back on P1.18. Count with (led + 1) & 3.'}},
 {t:'Holding the button moves the light only once',f:H=>{const a=pbLit(H,2.10),b=pbLit(H,2.45),c=pbLit(H,2.60);if(a==='1'&&b==='1'&&c==='1')return true;
   if(a!==b&&a!=null&&b!=null)return 'While the button is held the light keeps moving: wait for the release before you look for the next press.';
   return 'A long press should move the light from P1.18 to P1.19 once; now '+pbLitText(c)+'.'}}]},

'lpc-uart0-hello':{title:'Hello over UART0 at 9600 baud',board:'lpc1768',lab:true,tags:['Short lab','LPC1768','UART'],
 text:'Send <code>Hello, PinForge!</code> once over UART0, TXD0 on P0.2, at 9600 baud with 8 data bits, no parity and 1 stop bit. After reset UART0 gets PCLK = CCLK / 4 = 1 MHz.',
 steps:['Select TXD0 on P0.2 and RXD0 on P0.3 in <code>PINSEL0</code> (function 01 for both).','Set <code>LCR</code> to 8N1 with the divisor latch open (<code>LCR_DLAB | 3</code>).','Write the divisor: <code>DLL = 6</code>, <code>DLM = 0</code> and <code>FDR = (12 &lt;&lt; 4) | 1</code> give 9615 baud.','Close the latch (<code>LCR = 3</code>) and turn the FIFOs on (<code>FCR = 7</code>).'],
 hints:['1 MHz / (16 × 9600) is 6.51, so a plain divisor gives 6 = 10 417 baud, 8.5 % too fast. The fractional divider fixes that: 1 MHz / (16 × 6 × (1 + 1/12)) = 9615 baud.','P0.2 is bits 5:4 of <code>PINSEL0</code> and P0.3 bits 7:6.'],
 expect:'Hello, PinForge!',note:'On the real board, connect a USB-serial adapter to P0.2 / P0.3 (and GND), or use the board\'s USB-UART.',
 circuit:PB_NONE,run:{tmax:0.3,stop:H=>H.ser.includes('\n')&&H.tEnd>0.05},
 starter:`#include <stdint.h>
#include "lpc17xx.h"

/* UART0: TXD0 on P0.2, RXD0 on P0.3. PCLK = CCLK / 4 = 1 MHz after reset. */
static void uart0_init(void) {
    /* TODO 1: P0.2 = TXD0, P0.3 = RXD0 (PINSEL0) */
    /* TODO 2: 8N1 with the divisor latch open, divisor for 9600 baud, close the latch, FIFOs on */
}
static void putc_(char c) { while (!(LPC_UART0->LSR & LSR_THRE)); LPC_UART0->THR = c; }
static void puts_(const char *s) { while (*s) putc_(*s++); }

int main(void) {
    uart0_init();
    puts_("Hello, PinForge!\\r\\n");
    for (;;);
}
`,checks:[
 {t:'P0.2 is set to TXD0',f:H=>{const f=(H.reg(0x4002C000)>>4)&3;return f==1||'P0.2 has function '+f+' in PINSEL0; TXD0 is function 01 (bits 5:4).'}},
 {t:'9600 baud',f:H=>{if(H.diag(/divisor latch is 0/))return 'The divisor latch is 0, so the baud-rate generator is stopped: write DLL (and DLM) with LCR_DLAB set.';const b=pbMed(H.baud);if(!b)return 'Nothing was sent yet, so the baud rate cannot be measured.';
   return Math.abs(b-9600)<=9600*0.02||'UART0 sends at '+Math.round(b)+' baud ('+((b/9600-1)*100).toFixed(1)+' %). Use DLL = 6, DLM = 0 and FDR = (12 << 4) | 1 for 9615 baud.'}},
 {t:'8 data bits, no parity, 1 stop bit',f:H=>{const l=H.reg(0x4000C00C)&0xFF;if(l&0x80)return 'The divisor latch is still open (DLAB, LCR bit 7): write LCR = 3 after the divisor.';return (l&0x3F)==3||'LCR is 0x'+l.toString(16)+'; 8N1 is LCR = 3.'}},
 {t:'Prints Hello, PinForge!',f:H=>{if(H.ser.includes('Hello, PinForge!\n'))return true;return H.ser?'The Serial Monitor shows "'+H.ser.replace(/\n/g,'\\n').slice(0,40)+'". Send Hello, PinForge! and then \\r\\n.':'Nothing arrived on the Serial Monitor.'}}]},

'bp-blink-pc13':{title:'Blink PC13 with registers only',board:'bluepill',lab:true,tags:['Short lab','Blue Pill','GPIO'],
 text:'The Blue Pill\'s onboard LED is on PC13, wired from 3.3 V, so it lights when PC13 is low. Blink it: change PC13 every 250 ms. Use the registers directly, without the <code>gpio_cfg()</code> helper.',
 steps:['Turn on the clock for port C: <code>RCC_APB2ENR_IOPCEN</code> in <code>RCC-&gt;APB2ENR</code>.','PC13 is in <code>GPIOC-&gt;CRH</code>, bits 23:20. Write 0x2 there: output, push-pull, 2 MHz.','Flip bit 13 of <code>GPIOC-&gt;ODR</code> every 250 ms.'],
 hints:['Clear the 4 bits first, then set them: <code>CRH = (CRH &amp; ~(0xFu &lt;&lt; 20)) | (0x2u &lt;&lt; 20)</code>.','Without the port C clock the writes to GPIOC are ignored.'],
 circuit:PB_NONE,run:{tmax:2.2,stop:H=>H.edges('PC13').length>=6},
 starter:`#include <stdint.h>
#include "stm32f1.h"

/* Onboard LED on PC13, lit when PC13 is low. 8 MHz (HSI) after reset. */
static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }
static void delay_ms(uint32_t n) { uint32_t t = ms; while (ms - t < n); }

int main(void) {
    SysTick->LOAD = 8000 - 1;           /* 1 ms at 8 MHz */
    SysTick->VAL = 0;
    SysTick->CTRL = 7;
    /* TODO 1: clock for port C */
    /* TODO 2: PC13 output, push-pull, 2 MHz (GPIOC->CRH bits 23:20 = 0x2) */
    for (;;) {
        /* TODO 3: flip PC13 in GPIOC->ODR, wait 250 ms */
    }
}
`,checks:[
 {t:'Port C has its clock',f:H=>!!(H.reg(0x40021018)&0x10)||'Port C has no clock, so writes to GPIOC are ignored: set RCC_APB2ENR_IOPCEN in RCC->APB2ENR.'},
 ...pbBlinkChecks('PC13','GPIOC->CRH (bits 23:20 = 0x2)',0.25,0.2,'Flip bit 13 of GPIOC->ODR every 250 ms.').map(c=>c.t=='PC13 is an output'?{t:c.t,f:H=>H.isOut('PC13')||'PC13 stays an input: write 0x2 to bits 23:20 of GPIOC->CRH (output, push-pull, 2 MHz).'}:c)]},

'bp-systick-ms':{title:'A millisecond clock with SysTick',board:'bluepill',lab:true,tags:['Short lab','Blue Pill','Timers'],
 text:'Make SysTick interrupt every millisecond (the core runs at 8 MHz from HSI), count in <code>SysTick_Handler</code>, change the LED on PA5 every 500 ms, and send the time every second on USART1 as <code>ms = 1000</code>, <code>ms = 2000</code>, …',
 steps:['<code>SysTick-&gt;LOAD</code>: one tick every 8000 cycles is 1 ms.','<code>SysTick-&gt;CTRL = 7</code>: processor clock (bit 2), interrupt (bit 1), enable (bit 0).','In <code>SysTick_Handler</code>, add 1 to <code>ms</code>.','In the loop, flip PA5 when <code>ms</code> reaches the next 500 ms mark, and print when it reaches the next second.'],
 hints:['SysTick counts LOAD + 1 cycles per tick, so LOAD = 8000 − 1.','With CLKSOURCE (bit 2) at 0 SysTick counts at HCLK / 8 = 1 MHz, and the tick becomes 8 ms.'],
 expect:'ms = 1000\nms = 2000',
 circuit:PB_PA5,run:{tmax:2.06},
 starter:`#include <stdint.h>
#include "stm32f1.h"

/* LED on PA5, serial console on USART1 (PA9, 115200 baud). 8 MHz (HSI). */
static volatile uint32_t ms;
void SysTick_Handler(void) {
    /* TODO 1: count milliseconds */
}

static void uart_putc(char c) { while (!(USART1->SR & 0x80)); USART1->DR = c; }
static void uart_puts(const char *s) { while (*s) uart_putc(*s++); }
static void uart_num(uint32_t v) { char b[11]; int i = 0; do { b[i++] = '0' + v % 10; v /= 10; } while (v); while (i) uart_putc(b[--i]); }

int main(void) {
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_USART1EN;
    gpio_cfg(GPIOA, 5, GPIO_OUT_PP_2MHZ);
    gpio_cfg(GPIOA, 9, GPIO_AF_PP_2MHZ);
    USART1->BRR = 69;                   /* 8 MHz / 115200 */
    USART1->CR1 = (1u << 13) | (1u << 3);
    /* TODO 2: SysTick, one interrupt every 1 ms */
    uint32_t led_at = 500, print_at = 1000;
    for (;;) {
        /* TODO 3: flip PA5 when ms reaches led_at (then add 500);
                   print "ms = <print_at>" and \\r\\n when ms reaches print_at (then add 1000) */
    }
}
`,checks:[
 {t:'SysTick ticks every 1 ms with its interrupt',f:H=>{const c=H.reg(0xE000E010),l=H.reg(0xE000E014)&0xFFFFFF;if(!(c&1))return 'SysTick is off: set CTRL bit 0 (ENABLE).';if(!(c&2))return 'TICKINT (CTRL bit 1) is off, so SysTick_Handler never runs.';
   if(!(c&4))return 'CLKSOURCE (CTRL bit 2) is 0: SysTick counts at 1 MHz, not 8 MHz. Use CTRL = 7.';return l==7999||'LOAD is '+l+': one tick every '+(l+1)+' cycles = '+((l+1)/8000).toFixed(3)+' ms. For 1 ms at 8 MHz use 8000 - 1.'}},
 {t:'PA5 changes every 500 ms',f:H=>{const h=H.halves('PA5');if(!H.isOut('PA5'))return 'PA5 is not an output.';if(h.length<2)return 'PA5 changed '+H.edges('PA5').length+' times in 2 s: flip it when ms reaches led_at, then add 500.';const m=pbMed(h);
   return Math.abs(m-0.5)<=0.005||'PA5 changes every '+pbMs(m)+'; it should be 500 ms.'}},
 {t:'Prints ms = 1000 and ms = 2000 on time',f:H=>{const a=H.serAt('ms = 1000\n'),b=H.serAt('ms = 2000\n');if(a==null)return H.ser?'The Serial Monitor shows "'+H.ser.replace(/\n/g,'\\n').slice(0,40)+'"; expected ms = 1000.':'Nothing arrived on the Serial Monitor.';
   if(Math.abs(a-1)>0.02)return 'ms = 1000 arrived at '+pbMs(a)+' of real time; the millisecond count runs '+(a>1?'slow':'fast')+'.';return b!=null&&Math.abs(b-2)<0.02||'ms = 2000 did not follow one second later.'}}]}
};
// a bouncing push button: pressed = 0 (to GND), released = 1 (pull-up). The contacts chatter for about a millisecond after each press
// (0 for 0.4 ms, 1 for 0.3 ms, then 0) and each release (1 for 0.5 ms, 0 for 0.3 ms, then 1): code that counts every edge moves 3 LEDs.
function pbButton(t,presses){for(const [t0,d] of presses){const a=t-t0,r=t-t0-d;if(a<0)break;
  if(a<d)return a<0.0004?0:a<0.0007?1:0;if(r<0.0008)return r<0.0005?1:0}return 1}
// the time of the button's next change after t (null: no more), for inputs that should be seen at once (pbNextIn)
function pbButtonNext(t,presses){for(const [t0,d] of presses)for(const x of [t0,t0+0.0004,t0+0.0007,t0+d,t0+d+0.0005,t0+d+0.0008])if(x>t)return x;return null}
// which chaser LED is lit at time t: '0' to '3', '' for none, or the list like '0,2'
function pbLit(H,t){const on=['P1.18','P1.19','P1.20','P1.21'].map((p,i)=>H.levelAt(p,t)===1?i:-1).filter(i=>i>=0);return on.join(',')}
function pbLitText(l){if(!l)return 'no LED is lit';const p=l.split(',').map(i=>'P1.'+(18+ +i));return (p.length>1?p.join(' and ')+' are':p[0]+' is')+' lit'}
