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
const pbMs=s=>Math.round(s*1000)+' ms';
const pbMed=a=>{if(!a.length)return 0;const b=a.slice().sort((x,y)=>x-y);return b[b.length>>1]};
// "P1.18 is an output", "the LED blinks", "on / off times" for a blink lab
function pbBlinkChecks(pin,reg,target,tol,how){return[
 {t:pin+' is an output',f:H=>H.isOut(pin)||pin+' stays an input. Set bit '+pin.split(/[.]|PC/).pop()+' in '+reg+'.'},
 {t:'The LED blinks',f:H=>{const e=H.edges(pin);if(e.length>=4)return true;if(!H.isOut(pin))return 'Nothing blinks while '+pin+' is an input.';
   return e.length?'The LED changed only '+e.length+' time'+(e.length>1?'s':'')+' in '+pbMs(H.tEnd)+'. '+how:'The LED never changes. '+how}},
 {t:'About '+pbMs(target)+' on and '+pbMs(target)+' off',f:H=>{const h=H.halves(pin);if(h.length<3)return 'Not enough blinks to time them yet.';const m=pbMed(h);
   if(Math.abs(m-target)<=target*tol)return true;return 'The LED changes every '+(m<0.01?(m*1e6).toFixed(0)+' µs':pbMs(m))+'. Aim for '+pbMs(target)+(m<0.01?': wait between the two writes.':'.')}}]}
const PROBLEMS={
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
// which chaser LED is lit at time t: '0' to '3', '' for none, or the list like '0,2'
function pbLit(H,t){const on=['P1.18','P1.19','P1.20','P1.21'].map((p,i)=>H.levelAt(p,t)===1?i:-1).filter(i=>i>=0);return on.join(',')}
function pbLitText(l){if(!l)return 'no LED is lit';const p=l.split(',').map(i=>'P1.'+(18+ +i));return (p.length>1?p.join(' and ')+' are':p[0]+' is')+' lit'}
