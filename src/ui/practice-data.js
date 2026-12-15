// ---------- Practice problems (the website's Practice tab): each problem works on more than one board, like a LeetCode problem in any
// language. A problem has one PROBLEMS entry per board, id "<base>--<board>" (e.g. pr-blink--bluepill); problem-mode.js opens
// /simulator/?problem=<base>&board=<board>. The checks are written once, from the board's pins (PRB), so both boards are judged alike.
// PRACTICE_META is the list the website shows, in order; each entry's boards are filled in at the end from the variants that exist.
// tools/build-site.js loads this file (with problems-data.js) in a sandbox to build /practice/.

const PRB={
 lpc1768:{name:'LPC1768',short:'LPC1768',hz:4e6,led:'P1.18',btn:'P2.11',btnHow:'P2.11 (EINT1), to GND',tx:'P0.2 (TXD0)',rx:'P0.3 (RXD0)',baud:9600,
  pwm:'P1.18',pwmHow:'P1.18 (PWM1.1)',adc:'P1.31',adcCh:5,adcHow:'P1.31 (AD0.5)',v33:'lpc1768:3V3.3',gnd:'lpc1768:GND.3',x:150,y:380,dx:70},
 bluepill:{name:'STM32 Blue Pill',short:'Blue Pill',hz:8e6,led:'PA5',btn:'PA0',btnHow:'PA0 (EXTI0), to GND',tx:'PA9 (USART1 TX)',rx:'PA10 (USART1 RX)',baud:115200,
  pwm:'PA6',pwmHow:'PA6 (TIM3_CH1)',adc:'PA1',adcCh:1,adcHow:'PA1 (ADC1_IN1)',v33:'bluepill:3V3.2',gnd:'bluepill:GND.3',x:360,y:240,dx:70}};

const PRACTICE_META=[
 {id:'pr-blink',n:1,title:'Blink an LED',topic:'GPIO',diff:'Easy'},
 {id:'pr-button-led',n:2,title:'Light the LED while the button is held',topic:'GPIO',diff:'Easy'},
 {id:'pr-count-presses',n:3,title:'Count button presses',topic:'GPIO',diff:'Easy'},
 {id:'pr-hello',n:4,title:'Hello over the serial port',topic:'UART',diff:'Easy'},
 {id:'pr-echo',n:5,title:'Echo in capitals',topic:'UART',diff:'Easy'},
 {id:'pr-systick',n:6,title:'A millisecond clock with SysTick',topic:'Timers',diff:'Easy'},
 {id:'pr-pwm-led',n:7,title:'Dim an LED with PWM',topic:'PWM',diff:'Easy'},
 {id:'pr-pot',n:8,title:'Read a potentiometer',topic:'ADC and DAC',diff:'Easy'},
 {id:'pr-button-irq',n:9,title:'Toggle the LED from an interrupt',topic:'Interrupts',diff:'Medium'},
 {id:'pr-timer-blink',n:10,title:'Blink from a timer interrupt',topic:'Timers',diff:'Medium'},
 {id:'pr-traffic',n:11,title:'Interrupt-driven pedestrian crossing',topic:'Interrupts',diff:'Medium'},
 {id:'pr-sonar',n:12,title:'Ultrasonic distance meter',topic:'Timers',diff:'Medium'},
 {id:'pr-servo',n:13,title:'Servo sweep',topic:'PWM',diff:'Medium'},
 {id:'pr-dac-sine',n:14,title:'A sine wave from the DAC',topic:'ADC and DAC',diff:'Medium',why:'the STM32F103 on the Blue Pill has no DAC.'},
 {id:'pr-cli',n:15,title:'A command line over the serial port',topic:'UART',diff:'Medium'},
 {id:'pr-hang',n:16,title:'Recover from a hang with the watchdog',topic:'Watchdog and power',diff:'Medium'},
 {id:'pr-weather',n:17,title:'Weather station on I2C',topic:'I2C',diff:'Hard'},
 {id:'pr-tft',n:18,title:'Colour bars on a TFT display',topic:'SPI',diff:'Hard'},
 {id:'pr-dac-dma',n:19,title:'A sine wave by DMA',topic:'ADC and DAC',diff:'Hard',why:'the STM32F103 on the Blue Pill has no DAC.'},
 {id:'pr-process',n:20,title:'Watchdog-protected tank controller',topic:'Watchdog and power',diff:'Hard'}];

// --- small helpers shared by the checks
const prBtn=(b,presses)=>{const f=t=>pbButton(t,presses);f.next=t=>pbButtonNext(t,presses);return{[PRB[b].btn]:f}};
function prCircuit(b,parts){const B=PRB[b],ps=[],ws=[];parts.forEach((p,i)=>{const x=B.x+i*B.dx,id=p.id||p.type+(i+1);
  ps.push({id,type:p.type,x:p.x!=null?p.x:x,y:p.y!=null?p.y:B.y,attrs:p.attrs||{}});for(const [a,pin,c] of p.wires)ws.push([id+':'+a,pin.includes(':')?pin:b+':'+pin,c||'green'])});
 return{parts:ps,wires:ws}}
const prLedPart=(b,pin,color)=>({type:'led',attrs:{color:color||'red'},wires:[['A',pin,'green'],['C',PRB[b].gnd,'black']]});
const prBtnPart=b=>({type:'btn',attrs:{color:'blue'},wires:[['1.l',PRB[b].btn,'blue'],['2.l',PRB[b].gnd,'black']]});
const prPotPart=b=>({type:'pot',wires:[['SIG',PRB[b].adc,'orange'],['VCC',PRB[b].v33,'red'],['GND',PRB[b].gnd,'black']]});
const prSer=s=>s.replace(/\n/g,'\\n').slice(0,60);
function prBaud(H,b){const want=PRB[b].baud,got=H.baud.length?pbMed(H.baud):null;if(got==null)return 'The serial port never sent a character.';
 return Math.abs(got-want)/want<0.025||'The serial port runs at '+Math.round(got)+' baud; it should be '+want+' (within 2.5 %).'}

// register one problem on the given boards: def(b) returns the board's PROBLEMS entry (text, starter, circuit, run, checks, pins)
function prDefine(base,boards,def){const meta=PRACTICE_META.find(x=>x.id===base);
 for(const b of boards){const P=def(b);P.board=b;P.title=meta.title;P.lab=true;P.url='/practice/';
  P.tags=['Practice',meta.diff,meta.topic];P.practice={base,board:b,boards:null,n:meta.n,diff:meta.diff,topic:meta.topic,why:meta.why};
  P.hints=P.hints||[];P.steps=P.steps||[];PROBLEMS[base+'--'+b]=P}}
// a lab of the LPC1768 course as a practice problem: the same text, circuit, starter and checks; its reference solution is reused (sol)
function prFromLab(lab,pins){return()=>{const L=PROBLEMS[lab],P=Object.assign({},L,{sol:lab,pins});delete P.course;delete P.lesson;delete P.note;if(L.note)P.note=L.note;return P}}
const BOTH=['lpc1768','bluepill'];

// ---------- 1. Blink an LED
prDefine('pr-blink',BOTH,b=>{const B=PRB[b],lpc=b==='lpc1768';return{
 pins:[['LED',B.led]],
 text:`Make the LED on <code>${B.led}</code> blink: 250 ms on, 250 ms off, for ever. The core runs at ${B.hz/1e6} MHz from its internal oscillator.`,
 steps:[`Make <code>${B.led}</code> an output.`,`Start SysTick so it counts one tick every millisecond (${B.hz/1000} cycles).`,'In the loop: LED on, wait 250 ms, LED off, wait 250 ms.'],
 hints:[`SysTick counts LOAD + 1 cycles per tick, so LOAD = ${B.hz/1000} − 1 for 1 ms.`,lpc?'On the LPC1768, FIODIR makes a pin an output; FIOSET and FIOCLR switch it.':'On the Blue Pill, each pin has 4 bits in CRL or CRH; 0x2 is a 2 MHz push-pull output. ODR switches the pin.'],
 circuit:prCircuit(b,[prLedPart(b,B.led)]),run:{tmax:2.0},
 starter:lpc?`#include <stdint.h>
#include "lpc17xx.h"

/* LED on P1.18. The core runs at 4 MHz (internal oscillator). */
static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }

static void delay_ms(uint32_t n) { uint32_t s = ms; while (ms - s < n); }

int main(void) {
    /* TODO 1: make P1.18 an output */
    /* TODO 2: SysTick: one tick every 1 ms, with its interrupt */
    for (;;) {
        /* TODO 3: LED on, wait 250 ms, LED off, wait 250 ms */
    }
}
`:`#include <stdint.h>
#include "stm32f1.h"

/* LED on PA5. The core runs at 8 MHz (HSI). */
static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }

static void delay_ms(uint32_t n) { uint32_t s = ms; while (ms - s < n); }

int main(void) {
    /* TODO 1: clock GPIOA and make PA5 an output */
    /* TODO 2: SysTick: one tick every 1 ms, with its interrupt */
    for (;;) {
        /* TODO 3: LED on, wait 250 ms, LED off, wait 250 ms */
    }
}
`,
 checks:[
  {t:`${B.led} is an output`,f:H=>H.isOut(B.led)||`${B.led} is not an output, so the LED can never light.`},
  {t:'About 250 ms on and 250 ms off',f:H=>{const h=H.halves(B.led);if(h.length<2)return `${B.led} changed ${H.edges(B.led).length} times in 2 s. Switch it, wait 250 ms, and switch it back. If your code does, the wait is far too long: SysTick LOAD should be ${B.hz/1000} - 1 for 1 ms.`;const m=pbMed(h);
    return Math.abs(m-0.25)<=0.005||`The LED changes every ${pbMs(m)}; it should be 250 ms. ${m<0.01?'That is too fast to see: wait between on and off.':'Check SysTick LOAD.'}`}},
  {t:'It keeps blinking',f:H=>H.edges(B.led).length>=6||`Only ${H.edges(B.led).length} changes in 2 s: the blinking stops.`}]}});

// ---------- 2. Light the LED while the button is held
prDefine('pr-button-led',BOTH,b=>{const B=PRB[b],lpc=b==='lpc1768',P=[[0.15,0.20],[0.50,0.10],[0.75,0.15]];return{
 pins:[['LED',B.led],['Button',B.btnHow]],
 text:`The button on <code>${B.btn}</code> connects the pin to GND when pressed. Keep the LED on <code>${B.led}</code> lit exactly while the button is held, and off the rest of the time.`,
 steps:[`Make <code>${B.led}</code> an output.`,`Make <code>${B.btn}</code> an input with its pull-up on, so it reads 1 when the button is up.`,'In the loop, read the button and copy it (inverted) to the LED.'],
 hints:['Pressed reads 0 (the button pulls the pin to GND); released reads 1 (the pull-up).',lpc?'At reset P2.11 is already an input with its pull-up on (PINMODE = 00). Read it with LPC_GPIO2->FIOPIN.':'An input with a pull-up is CNF/MODE = 0x8 (GPIO_IN_PULL) with the pin\'s ODR bit set to 1. Read it with GPIOA->IDR.'],
 circuit:prCircuit(b,[prLedPart(b,B.led),prBtnPart(b)]),run:{tmax:1.0,inputs:prBtn(b,P)},
 starter:lpc?`#include <stdint.h>
#include "lpc17xx.h"

/* LED on P1.18, button on P2.11 (to GND). */
int main(void) {
    /* TODO 1: P1.18 output (P2.11 is an input with a pull-up after reset) */
    for (;;) {
        /* TODO 2: LED on while P2.11 reads 0, off while it reads 1 */
    }
}
`:`#include <stdint.h>
#include "stm32f1.h"

/* LED on PA5, button on PA0 (to GND). */
int main(void) {
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN;
    /* TODO 1: PA5 output; PA0 input with its pull-up */
    for (;;) {
        /* TODO 2: LED on while PA0 reads 0, off while it reads 1 */
    }
}
`,
 checks:[
  {t:`${B.led} is an output`,f:H=>H.isOut(B.led)||`${B.led} is not an output.`},
  prPullCheck(b),
  {t:'The LED is off while the button is up',f:H=>{for(const t of [0.10,0.40,0.65,0.95]){const v=H.levelAt(B.led,t);if(v!==0)return `At ${pbMs(t)} the button is up but the LED is ${v===1?'on':'not driven'}.${v===1?' Is the logic the wrong way round? Pressed reads 0.':''}`}return true}},
  {t:'The LED is on while the button is held',f:H=>{for(const [t0,d] of P){const t=t0+d/2,v=H.levelAt(B.led,t);if(v!==1)return `At ${pbMs(t)} the button is held but the LED is off. ${lpc?'Read LPC_GPIO2->FIOPIN bit 11.':'Is the pull-up on? PA0 needs CNF = input with pull, and ODR bit 0 = 1.'}`}return true}},
  {t:'It follows the button within 5 ms',f:H=>{for(const [t0,d] of P){const on=H.edges(B.led).find(e=>e>=t0-0.001&&e<t0+0.05);if(on==null||on-t0>0.005)return `The LED came on ${on==null?'late or never':pbMs(on-t0)+' after the press'}; read the button in a fast loop.`}return true}}]}});

// ---------- 3. Count button presses
prDefine('pr-count-presses',BOTH,b=>{const B=PRB[b],lpc=b==='lpc1768',P=[[0.20,0.10],[0.50,0.10],[0.80,0.30]];return{
 pins:[['Button',B.btnHow],['Serial out',B.tx+', '+B.baud+' baud']],
 text:`Count the presses of the button on <code>${B.btn}</code> and print the count after each press, like <code>presses = 1</code>. A real button bounces: one press gives several quick edges, but it must count once.`,
 steps:['Set up the serial port.',`Watch <code>${B.btn}</code>: when it goes from 1 to 0, a press may be starting.`,'Wait 20 ms; if it is still 0, count it, print the count, then wait for the release and 20 ms more.'],
 hints:['Counting every falling edge counts 2 or 3 per press, because the contacts bounce for about a millisecond.','Print with \\r\\n at the end of each line.'],
 expect:'presses = 1\npresses = 2\npresses = 3',
 circuit:prCircuit(b,[prBtnPart(b)]),run:{tmax:1.4,inputs:prBtn(b,P)},
 starter:prUartStarter(b,{what:`Button on ${B.btn} (to GND).`,setup:lpc?'    /* P2.11 is an input with its pull-up after reset */':'    /* TODO 1: PA0 input with its pull-up */',
  loop:'        /* TODO 2: when the button reads 0, wait 20 ms and look again; if still 0: add one to a count,\n           print "presses = <n>" and \\r\\n, wait for the release, then wait 20 ms more */'}),
 checks:[
  {t:'The serial port runs at '+B.baud+' baud',f:H=>prBaud(H,b)},
  prPullCheck(b),
  {t:'Three presses print 1, 2 and 3',f:H=>{const want='presses = 1\npresses = 2\npresses = 3\n';if(H.ser===want)return true;
    if(!H.ser)return 'Nothing arrived on the Serial Monitor.';const n=(H.ser.match(/presses = /g)||[]).length;
    return n>3?`${n} lines for 3 presses: each bounce is counted. Wait 20 ms and check the pin again before counting.`:`The Serial Monitor shows "${prSer(H.ser)}"; expected presses = 1, 2 and 3, one per line.`}},
  {t:'Each line comes soon after its press',f:H=>{for(let i=0;i<3;i++){const at=H.serAt('presses = '+(i+1)+'\n');if(at==null)return 'Line '+(i+1)+' is missing.';const d=at-P[i][0];
    if(d<0||d>0.06)return `presses = ${i+1} came ${pbMs(d)} after the press; it should be within about 20–40 ms.`}return true}}]}});
// a starter with the serial port and a millisecond clock already written: o = {what, setup, loop, systick (default true), top}
function prUartStarter(b,o){const lpc=b==='lpc1768',L=PRB[b].hz/1000,st=o.systick!==false;
 const head=lpc?`#include <stdint.h>
#include "lpc17xx.h"

/* ${o.what} Serial on UART0 (P0.2 TX, P0.3 RX), 9600 baud: PCLK is 1 MHz after reset. */`:`#include <stdint.h>
#include "stm32f1.h"

/* ${o.what} Serial on USART1 (PA9 TX, PA10 RX), 115200 baud at 8 MHz. */`;
 const uart=lpc?`static void uart_init(void) {
    LPC_PINCON->PINSEL0 = (LPC_PINCON->PINSEL0 & ~(0xFu << 4)) | (1u << 4) | (1u << 6);   /* P0.2 TXD0, P0.3 RXD0 */
    LPC_UART0->LCR = 0x83;                       /* 8N1, divisor latch open */
    LPC_UART0->DLL = 6; LPC_UART0->DLM = 0;
    LPC_UART0->FDR = (12u << 4) | 1u;            /* 1 MHz / (16 x 6 x 13/12) = 9615 baud */
    LPC_UART0->LCR = 0x03;                       /* close the latch */
    LPC_UART0->FCR = 7;                          /* FIFOs on */
}
static void uart_putc(char c) { while (!(LPC_UART0->LSR & 0x20)); LPC_UART0->THR = c; }`:`static void uart_init(void) {
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_USART1EN;
    gpio_cfg(GPIOA, 9, GPIO_AF_PP_2MHZ);         /* TX; RX (PA10) is a floating input after reset */
    USART1->BRR = 69;                            /* 8 MHz / 115200 */
    USART1->CR1 = (1u << 13) | (1u << 3) | (1u << 2);   /* UE, TE, RE */
}
static void uart_putc(char c) { while (!(USART1->SR & 0x80)); USART1->DR = c; }`;
 return `${head}
${st?`static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }
static void delay_ms(uint32_t n) { uint32_t s = ms; while (ms - s < n); }
`:''}${o.top||''}
${uart}
static void uart_puts(const char *s) { while (*s) uart_putc(*s++); }
static void uart_num(uint32_t v) { char b[11]; int i = 0; do { b[i++] = '0' + v % 10; v /= 10; } while (v); while (i) uart_putc(b[--i]); }

int main(void) {
${st?`    SysTick->LOAD = ${L} - 1; SysTick->VAL = 0; SysTick->CTRL = 7;   /* 1 ms */
`:''}    uart_init();
${o.setup?o.setup+'\n':''}    for (;;) {
${o.loop}
    }
}
`}
// the button pin must have its pull-up on: without it a real board reads noise while the button is up (the simulator cannot show that)
function prPullCheck(b){const B=PRB[b];return{t:`${B.btn} is an input with its pull-up`,f:H=>{
 if(b==='lpc1768'){const m=(H.reg(0x4002C050)>>22)&3;return m===0||`PINMODE4 bits 23:22 are ${m.toString(2).padStart(2,'0')}: P2.11 needs 00 (pull-up), or it floats while the button is up.`}
 const nib=H.reg(0x40010800)&15,od=H.reg(0x4001080C)&1;if(nib!==8)return `PA0 is set to 0x${nib.toString(16)}; it should be 0x8 (input with pull-up/down): gpio_cfg(GPIOA, 0, GPIO_IN_PULL).`;
 return od===1||'PA0 has a pull-DOWN: set ODR bit 0 to 1 for a pull-up, or the pin reads 0 with the button up.'}}}

// ---------- 4. Hello over the serial port
prDefine('pr-hello',BOTH,b=>{const B=PRB[b],lpc=b==='lpc1768';return{
 pins:[['Serial out',B.tx+', '+B.baud+' baud']],
 text:`Send <code>Hello, PinForge!</code> and a new line once, over the serial port at ${B.baud} baud, 8 data bits, no parity, 1 stop bit.`,
 steps:[lpc?'Give P0.2 to UART0 (PINSEL0).':'Clock GPIOA and USART1; PA9 is an alternate-function push-pull output.',lpc?'Set the baud rate: PCLK is 1 MHz after reset.':'Set the baud rate: BRR = 8 MHz / 115200.','Send each character when the transmitter has room, then \\r\\n.'],
 hints:[lpc?'With PCLK = 1 MHz, DLL = 6 and FDR = 0xC1 (MULVAL 12, DIVADDVAL 1) give 9615 baud, 0.2 % off.':'8 000 000 / 115 200 = 69.4, so BRR = 69 (0.6 % off).',lpc?'Wait for LSR bit 5 (THRE) before writing THR.':'Wait for SR bit 7 (TXE) before writing DR.'],
 expect:'Hello, PinForge!',
 circuit:{parts:[],wires:[]},run:{tmax:0.3},
 starter:lpc?`#include <stdint.h>
#include "lpc17xx.h"

/* Serial on UART0: TXD0 is P0.2. PCLK = 1 MHz after reset. */
int main(void) {
    /* TODO 1: P0.2 = TXD0 */
    /* TODO 2: 8N1 at 9600 baud (divisor latch, DLL, DLM, FDR) */
    /* TODO 3: send "Hello, PinForge!\\r\\n" */
    for (;;);
}
`:`#include <stdint.h>
#include "stm32f1.h"

/* Serial on USART1: TX is PA9. The core runs at 8 MHz. */
int main(void) {
    /* TODO 1: clock GPIOA and USART1; PA9 alternate-function push-pull */
    /* TODO 2: 115200 baud, transmitter on */
    /* TODO 3: send "Hello, PinForge!\\r\\n" */
    for (;;);
}
`,
 checks:[
  {t:'The serial port runs at '+B.baud+' baud',f:H=>prBaud(H,b)},
  {t:'It sends Hello, PinForge! once',f:H=>H.ser==='Hello, PinForge!\n'||(H.ser?`The Serial Monitor shows "${prSer(H.ser)}".${/Hello, PinForge!\nHello/.test(H.ser)?' It is sent more than once: send it before the loop.':''}`:'Nothing arrived on the Serial Monitor.')}]}});

// ---------- 5. Echo in capitals
prDefine('pr-echo',BOTH,b=>{const B=PRB[b],lpc=b==='lpc1768';return{
 pins:[['Serial out',B.tx],['Serial in',B.rx+', '+B.baud+' baud']],
 text:'Send back every character you receive, with small letters turned into capitals (a to z become A to Z); everything else comes back unchanged.',
 steps:['Set up the serial port with its receiver on.','In the loop, wait for a character, change a–z into A–Z, and send it back.'],
 hints:['A small letter c becomes a capital with c − 32 (or c − \'a\' + \'A\').',lpc?'LSR bit 0 (RDR) says a character is waiting in RBR.':'SR bit 5 (RXNE) says a character is waiting in DR.'],
 expect:'ABCHI 5!',
 circuit:{parts:[],wires:[]},run:{tmax:0.8,type:[[0.2,'abc'],[0.5,'Hi 5!']]},
 starter:prUartStarter(b,{what:'Echo what arrives.',systick:false,loop:'        /* TODO: wait for a character, make a-z capitals, send it back */'}),
 checks:[
  {t:'The serial port runs at '+B.baud+' baud',f:H=>prBaud(H,b)},
  {t:'Every character comes back in capitals',f:H=>H.ser==='ABCHI 5!'||(H.ser?(H.ser.toUpperCase()==='ABCHI 5!'?'The characters come back, but the small letters are not turned into capitals.':`Typed "abc" then "Hi 5!" and got back "${prSer(H.ser)}"; expected "ABCHI 5!".`):'Nothing came back: read each character and send it back.')},
  {t:'Each character comes back at once',f:H=>{const t=H.serAt('A');return t!=null&&t-0.2<0.005||'The first character came back late: send it as soon as it arrives.'}}]}});

// ---------- 6. A millisecond clock with SysTick
prDefine('pr-systick',BOTH,b=>{const B=PRB[b],lpc=b==='lpc1768',L=B.hz/1000;return{
 pins:[['LED',B.led],['Serial out',B.tx+', '+B.baud+' baud']],
 text:`Make SysTick interrupt every millisecond (the core runs at ${B.hz/1e6} MHz), count in <code>SysTick_Handler</code>, change the LED on <code>${B.led}</code> every 500 ms, and print the time every second as <code>ms = 1000</code>, <code>ms = 2000</code>, …`,
 steps:[`<code>SysTick-&gt;LOAD</code>: one tick every ${L} cycles is 1 ms.`,'<code>SysTick-&gt;CTRL = 7</code>: processor clock, interrupt, enable.','In the handler, add 1 to <code>ms</code>.','In the loop, flip the LED every 500 ms and print every 1000 ms.'],
 hints:[`SysTick counts LOAD + 1 cycles per tick, so LOAD = ${L} − 1.`,'With CLKSOURCE (CTRL bit 2) at 0 the tick is slower than you think.'],
 expect:'ms = 1000\nms = 2000',
 circuit:prCircuit(b,[prLedPart(b,B.led)]),run:{tmax:2.06},
 starter:prUartStarter(b,{what:`LED on ${B.led}.`,systick:false,top:'static volatile uint32_t ms;\n/* TODO 2: void SysTick_Handler(void) that adds 1 to ms */\n',setup:'    /* TODO 1: SysTick every 1 ms with its interrupt, and the LED pin as an output */\n    uint32_t led_at = 500, print_at = 1000;',
  loop:'        /* TODO 3: flip the LED when ms reaches led_at (then add 500),\n           print "ms = <print_at>" and \\r\\n when ms reaches print_at (then add 1000) */'}),
 checks:[
  {t:'SysTick ticks every 1 ms with its interrupt',f:H=>{const c=H.reg(0xE000E010),l=H.reg(0xE000E014)&0xFFFFFF;if(!(c&1))return 'SysTick is off: set CTRL bit 0 (ENABLE).';if(!(c&2))return 'TICKINT (CTRL bit 1) is off, so SysTick_Handler never runs.';
    if(!(c&4))return 'CLKSOURCE (CTRL bit 2) is 0, so SysTick counts slower than the core. Use CTRL = 7.';return l==L-1||`LOAD is ${l}: a tick every ${l+1} cycles = ${((l+1)/L).toFixed(3)} ms. Use ${L} - 1.`}},
  {t:`${B.led} changes every 500 ms`,f:H=>{if(!H.isOut(B.led))return `${B.led} is not an output.`;const h=H.halves(B.led);if(h.length<2)return `${B.led} changed ${H.edges(B.led).length} times in 2 s.`;const m=pbMed(h);return Math.abs(m-0.5)<=0.012||`${B.led} changes every ${pbMs(m)}; it should be 500 ms.`}},
  {t:'Prints ms = 1000 and ms = 2000 on time',f:H=>{const a=H.serAt('ms = 1000\n'),c=H.serAt('ms = 2000\n');if(a==null)return H.ser?`The Serial Monitor shows "${prSer(H.ser)}"; expected ms = 1000.`:'Nothing arrived on the Serial Monitor.';
    if(Math.abs(a-1)>0.02)return `ms = 1000 arrived at ${pbMs(a)} of real time: the count runs ${a>1?'slow':'fast'}.`;return c!=null&&Math.abs(c-2)<0.02||'ms = 2000 did not follow one second later.'}}]}});

// ---------- 7. Dim an LED with PWM
prDefine('pr-pwm-led',BOTH,b=>{const B=PRB[b],lpc=b==='lpc1768';return{
 pins:[['LED (PWM)',B.pwmHow]],
 text:`Dim the LED on <code>${B.pwm}</code> with hardware PWM: a 1 kHz square wave that is HIGH 25 % of the time. The timer does the work: the loop stays empty.`,
 steps:lpc?['Give P1.18 to PWM1.1 (PINSEL3).','PCLK is 1 MHz: MR0 = 999 gives 1 ms (the period is MR0 + 1 counts); MR1 = 250 sets when the output goes LOW.','Latch MR0 and MR1 (LER), enable output 1 (PCR), then start the counter in PWM mode (TCR).']:['Clock GPIOA and TIM3; PA6 is an alternate-function push-pull output.','PSC = 7 makes the timer count at 1 MHz; ARR = 999 gives 1 ms.','CCR1 = 250, PWM mode 1 on channel 1 (CCMR1), output on (CCER), counter on (CR1).'],
 hints:lpc?['P1.18 is PWM1.1 when PINSEL3 bits 5:4 are 10.','The PWM output goes HIGH when the counter resets and LOW when it reaches MR1.','Nothing changes until LER has the bits of the match registers you wrote.']:['TIM3_CH1 is on PA6 without any remapping.','PWM mode 1 is OC1M = 110 in CCMR1; CC1E in CCER connects the pin.','Write ARR - 1 = 999, not 1000: the timer counts 0 to ARR.'],
 circuit:prCircuit(b,[prLedPart(b,B.pwm)]),run:{tmax:0.05},
 starter:lpc?`#include <stdint.h>
#include "lpc17xx.h"

/* LED on P1.18 = PWM1.1. PCLK for PWM1 = 1 MHz after reset. */
int main(void) {
    /* TODO 1: P1.18 = PWM1.1 */
    /* TODO 2: 1 kHz period (MR0) and 25 % HIGH (MR1), latch them */
    /* TODO 3: output PWM1.1 on, counter on in PWM mode */
    for (;;);
}
`:`#include <stdint.h>
#include "stm32f1.h"

/* LED on PA6 = TIM3_CH1. The core runs at 8 MHz. */
int main(void) {
    /* TODO 1: clock GPIOA and TIM3; PA6 alternate-function push-pull */
    /* TODO 2: 1 MHz count (PSC), 1 kHz period (ARR), 25 % HIGH (CCR1) */
    /* TODO 3: PWM mode 1 on channel 1, output on, counter on */
    for (;;);
}
`,
 checks:[
  {t:`${B.pwm} carries a 1 kHz signal`,f:H=>{const e=H.pwmEdges(B.pwm).filter(x=>x[1]===1).map(x=>x[0]);if(e.length<3)return `${B.pwm} has no PWM signal. ${lpc?'Is P1.18 set to PWM1.1, and PCR bit 9 on?':'Is PA6 alternate-function, and CC1E on?'}`;
    const p=pbMed(e.slice(1).map((t,i)=>t-e[i]));return Math.abs(p-0.001)/0.001<0.02||`The period is ${(p*1e6).toFixed(0)} µs; it should be 1000 µs (1 kHz).`}},
  {t:'HIGH for 25 % of each period',f:H=>{const e=H.pwmEdges(B.pwm);let hi=[],per=[];for(let i=1;i+1<e.length;i++)if(e[i][1]===1&&e[i+1][1]===0){hi.push(e[i+1][0]-e[i][0]);const nx=e.slice(i+1).find(x=>x[1]===1);if(nx)per.push(nx[0]-e[i][0])}
    if(!hi.length||!per.length)return 'No complete period was seen.';const d=pbMed(hi)/pbMed(per);return Math.abs(d-0.25)<0.02||`The output is HIGH ${(d*100).toFixed(1)} % of the time; it should be 25 %.`}}]}});

// ---------- 8. Read a potentiometer
prDefine('pr-pot',BOTH,b=>{const B=PRB[b],lpc=b==='lpc1768',f=t=>1000+2000*t;return{
 pins:[['Potentiometer',B.adcHow],['Serial out',B.tx+', '+B.baud+' baud']],
 text:`Read the potentiometer on <code>${B.adc}</code> with the 12-bit ADC every 200 ms and print the value, like <code>pot = 1400</code> (0 to 4095).`,
 steps:lpc?['Power the ADC (PCONP bit 12) and give P1.31 to AD0.5 (PINSEL3). Turn the pin\'s pull resistor off (PINMODE3).','Start a conversion on channel 5 and wait for DONE.','Every 200 ms, print the 12-bit result.']:['Clock GPIOA and ADC1; PA1 is an analog input (GPIO_ANALOG).','Turn the ADC on (ADON = 1), wait a moment, calibrate (CAL), and pick channel 1 (SQR3 = 1).','Every 200 ms, start a conversion (write ADON = 1 again), wait for EOC, and print DR.'],
 hints:lpc?['The ADC result is in bits 15:4 of the data register.','A pull-up left on the pin pulls the reading up: set PINMODE to 10 (neither).']:['Writing ADON a second time starts a conversion.','The result is DR (12 bits, right-aligned). Without calibration it reads about 10 counts off.'],
 expect:'pot = 1400\npot = 1800\n…',
 circuit:prCircuit(b,[prPotPart(b)]),run:{tmax:1.25,analog:{[B.adcCh]:f}},
 starter:prUartStarter(b,{what:`Potentiometer on ${B.adcHow}.`,setup:'    /* TODO 1: set up the ADC and its pin */\n    uint32_t next = 200;',loop:'        /* TODO 2: when ms reaches next (then add 200): read the ADC, print "pot = <value>" and \\r\\n */'}),
 checks:[
  {t:'The serial port runs at '+B.baud+' baud',f:H=>prBaud(H,b)},
  {t:'A value every 200 ms',f:H=>{const ts=[];let i=-1;while((i=H.ser.indexOf('pot = ',i+1))>=0)ts.push(H.serTime(i));if(ts.length<4)return H.ser?`Only ${ts.length} values in 1.2 s; print one every 200 ms.`:'Nothing arrived on the Serial Monitor.';
    const g=pbMed(ts.slice(1).map((t,k)=>t-ts[k]));return Math.abs(g-0.2)<0.01||`The values come every ${pbMs(g)}; they should come every 200 ms.`}},
  {t:'The values follow the knob',f:H=>{const re=/pot = (\d+)\n/g;let m,bad=null,n=0;while((m=re.exec(H.ser))){const t=H.serTime(m.index),want=f(t);n++;if(Math.abs(+m[1]-want)>60)bad=[+m[1],Math.round(want),t]}
    if(!n)return 'No line looks like "pot = <number>".';return !bad||`At ${pbMs(bad[2])} the value was ${bad[0]}, but the knob was at about ${bad[1]}.${lpc&&bad[0]>bad[1]?' Is the pin\'s pull-up still on (PINMODE3)?':''}`}}]}});

// ---------- 9. Toggle the LED from an interrupt
// A bouncing button gives a falling edge on the press AND one on the release bounce, so "ignore 50 ms after a flip" is not enough for a
// long press. The rule taught: SysTick counts how long the button has been up; the handler flips only if it was up for 20 ms or more.
prDefine('pr-button-irq',BOTH,b=>{const B=PRB[b],lpc=b==='lpc1768',P=[[0.2006,0.10],[0.6007,0.10],[1.0004,0.20]];return{
 pins:[['LED',B.led],['Button',B.btnHow]],
 text:`Each press of the button on <code>${B.btn}</code> must flip the LED on <code>${B.led}</code> once. Do it in the button's interrupt handler: the main loop stays empty. The button bounces when it is pressed and when it is let go, so a falling edge counts only if the button had been up for at least 20 ms before it.`,
 steps:[...(lpc?['Make P1.18 an output; give P2.11 to EINT1 (PINSEL4 bits 23:22 = 01).','EINT1 on a falling edge: EXTMODE bit 1 = 1, EXTPOLAR bit 1 = 0; clear EXTINT bit 1; enable EINT1_IRQn.']:['Make PA5 an output; PA0 an input with pull-up. Clock AFIO; EXTICR[0] = 0 picks port A for line 0.','EXTI line 0 on a falling edge: FTSR bit 0, IMR bit 0; enable EXTI0_IRQn.']),
  'In SysTick_Handler (every 1 ms): if the button reads 1, add 1 to <code>up_ms</code>, else set it to 0.',`In ${lpc?'EINT1_IRQHandler':'EXTI0_IRQHandler'}: clear the flag; if <code>up_ms</code> ≥ 20, flip the LED; then set <code>up_ms</code> to 0.`],
 hints:['One press gives two or three falling edges in a millisecond, and letting go gives one more. Only the first edge after a quiet 20 ms is a real press.','Set up_ms to 0 in the handler every time, used or not: the bounces that follow then find it small.',lpc?'EXTINT is cleared by writing 1 to the bit.':'PR is cleared by writing 1 to the bit, not 0.'],
 circuit:prCircuit(b,[prLedPart(b,B.led),prBtnPart(b)]),run:{tmax:1.6,inputs:prBtn(b,P)},
 starter:lpc?`#include <stdint.h>
#include "lpc17xx.h"

/* LED on P1.18, button on P2.11 = EINT1 (to GND). The core runs at 4 MHz. */
static volatile uint32_t up_ms = 100;     /* how long the button has been up */

void SysTick_Handler(void) {
    /* TODO 3: up_ms + 1 while P2.11 reads 1, else 0 */
}

void EINT1_IRQHandler(void) {
    /* TODO 4: clear the flag; flip the LED if up_ms >= 20; then up_ms = 0 */
}

int main(void) {
    SysTick->LOAD = 4000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;   /* 1 ms */
    /* TODO 1: P1.18 output; P2.11 = EINT1 */
    /* TODO 2: EINT1 on a falling edge, flag cleared, interrupt enabled */
    for (;;);
}
`:`#include <stdint.h>
#include "stm32f1.h"

/* LED on PA5, button on PA0 = EXTI line 0 (to GND). The core runs at 8 MHz. */
static volatile uint32_t up_ms = 100;     /* how long the button has been up */

void SysTick_Handler(void) {
    /* TODO 3: up_ms + 1 while PA0 reads 1, else 0 */
}

void EXTI0_IRQHandler(void) {
    /* TODO 4: clear the flag; flip the LED if up_ms >= 20; then up_ms = 0 */
}

int main(void) {
    SysTick->LOAD = 8000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;   /* 1 ms */
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_AFIOEN;
    /* TODO 1: PA5 output; PA0 input with pull-up; EXTI line 0 from port A */
    /* TODO 2: falling edge, unmasked, interrupt enabled */
    for (;;);
}
`,
 checks:[
  {t:`${B.led} is an output`,f:H=>H.isOut(B.led)||`${B.led} is not an output.`},
  prPullCheck(b),
  {t:'The button interrupt is used',f:H=>{const iser=H.reg(0xE000E100);if(lpc){if(((H.reg(0x4002C010)>>22)&3)!==1)return 'P2.11 is not EINT1: set PINSEL4 bits 23:22 to 01.';return !!(iser&(1<<19))||'EINT1_IRQn (19) is not enabled in the NVIC.'}
    if(!(H.reg(0x40010400)&1))return 'EXTI line 0 is masked: set IMR bit 0.';return !!(iser&(1<<6))||'EXTI0_IRQn (6) is not enabled in the NVIC.'}},
  {t:'Each press flips the LED exactly once',f:H=>{const e=H.edges(B.led);for(let i=0;i<P.length;i++){const [t0,d]=P[i],n=e.filter(t=>t>=t0-0.001&&t<t0+d+0.05).length;
    if(n!==1)return n===0?`Press ${i+1} (at ${pbMs(t0)}) did not change the LED. ${lpc?'Is EINT1 edge-sensitive (EXTMODE bit 1)?':'Is FTSR bit 0 set, and PA0 an input with its pull-up?'}`:`Press ${i+1} changed the LED ${n} times: bounces are counted too. Flip only when the button had been up for 20 ms.`}
    return e.length===3||`The LED changed ${e.length} times for 3 presses.`}},
  {t:'The LED flips within 2 ms of the press',f:H=>{const e=H.edges(B.led);for(const [t0] of P){const x=e.find(t=>t>=t0-0.001);if(x==null||x-t0>0.002)return `The LED flipped ${x==null?'never':pbMs(x-t0)+' after a press'}; an interrupt should react at once.`}return true}}]}});

// ---------- 10. Blink from a timer interrupt
prDefine('pr-timer-blink',BOTH,b=>{const B=PRB[b],lpc=b==='lpc1768';return{
 pins:[['LED',B.led]],
 text:`Make the LED on <code>${B.led}</code> change every 500 ms exactly, from a hardware timer's interrupt (${lpc?'Timer0':'TIM2'}). SysTick stays off and the main loop stays empty.`,
 steps:lpc?['Timer0 counts PCLK = 1 MHz. PR = 999 makes TC count milliseconds.','MR0 = 499 with "interrupt and reset on MR0" (MCR = 3) gives an interrupt every 500 ms.','Enable TIMER0_IRQn and start the timer (TCR = 1). In TIMER0_IRQHandler, clear IR bit 0 and flip the LED.']:['Clock TIM2 (APB1). PSC = 7999 makes it count milliseconds at 8 MHz.','ARR = 499 gives an update every 500 ms; turn on its interrupt (DIER bit 0).','Enable TIM2_IRQn and start the counter (CR1 bit 0). In TIM2_IRQHandler, clear SR bit 0 and flip the LED.'],
 hints:lpc?['The period is MR0 + 1 ticks.','Clear the interrupt by writing 1 to IR bit 0; a flag left set calls the handler again at once.']:['The period is ARR + 1 counts.','Clear UIF by writing 0 to SR bit 0; a flag left set calls the handler again at once.'],
 circuit:prCircuit(b,[prLedPart(b,B.led)]),run:{tmax:2.1},
 starter:lpc?`#include <stdint.h>
#include "lpc17xx.h"

/* LED on P1.18. Timer0 counts PCLK = 1 MHz. */
void TIMER0_IRQHandler(void) {
    /* TODO 3: clear the MR0 flag and flip the LED */
}

int main(void) {
    /* TODO 1: P1.18 output */
    /* TODO 2: Timer0: count ms, interrupt and reset every 500 ms, interrupt enabled, timer on */
    for (;;);
}
`:`#include <stdint.h>
#include "stm32f1.h"

/* LED on PA5. TIM2 counts at 8 MHz. */
void TIM2_IRQHandler(void) {
    /* TODO 3: clear the update flag and flip the LED */
}

int main(void) {
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN;
    /* TODO 1: PA5 output */
    /* TODO 2: TIM2: count ms, update every 500 ms, interrupt enabled, timer on */
    for (;;);
}
`,
 checks:[
  {t:`${B.led} is an output`,f:H=>H.isOut(B.led)||`${B.led} is not an output.`},
  {t:'A timer interrupt does the work',f:H=>{if(H.reg(0xE000E010)&1)return 'SysTick is running: use '+(lpc?'Timer0':'TIM2')+' for this one.';
    if(lpc){const mcr=H.reg(0x40004014),iser=H.reg(0xE000E100);if(!(mcr&1))return 'MCR bit 0 (interrupt on MR0) is off.';return !!(iser&2)||'TIMER0_IRQn is not enabled in the NVIC.'}
    const dier=H.reg(0x4000000C),iser=H.reg(0xE000E100);if(!(dier&1))return 'TIM2 DIER bit 0 (update interrupt) is off.';return !!(iser&(1<<28))||'TIM2_IRQn is not enabled in the NVIC.'}},
  {t:'The LED changes every 500 ms',f:H=>{const h=H.halves(B.led);if(h.length<2)return `${B.led} changed ${H.edges(B.led).length} times in 2 s.`;const m=pbMed(h);return Math.abs(m-0.5)<=0.0004||`The LED changes every ${(m*1000).toFixed(1)} ms; it should be 500 ms. The period is ${lpc?'MR0 + 1':'ARR + 1'} counts.`}}]}});

// ---------- 11 to 20: the module tests of the LPC1768 course, on that board (Blue Pill versions follow)
prDefine('pr-traffic',['lpc1768'],prFromLab('lpc1768-5-7',[['Car red, yellow, green','P1.18, P1.19, P1.20'],['Walk red, green','P1.21, P1.23'],['Button','P2.11 (EINT1), to GND']]));
prDefine('pr-sonar',['lpc1768'],prFromLab('lpc1768-6-9',[['HC-SR04 TRIG','P1.27'],['HC-SR04 ECHO','P1.26 (CAP0.0)'],['Serial out','P0.2 (TXD0), 9600 baud']]));
prDefine('pr-servo',['lpc1768'],prFromLab('lpc1768-7-7',[['Servo signal','P1.20 (PWM1.2)']]));
prDefine('pr-dac-sine',['lpc1768'],prFromLab('lpc1768-8-7',[['DAC out','P0.26 (AOUT)']]));
prDefine('pr-cli',['lpc1768'],prFromLab('lpc1768-9-8',[['LED','P1.18'],['Serial','P0.2 / P0.3 (UART0), 9600 baud']]));
prDefine('pr-hang',['lpc1768'],prFromLab('lpc1768-13-7',[['Heartbeat LED','P1.18'],['COUNT button','P2.11'],['FAULT button','P2.12'],['Serial out','P0.2 (TXD0), 9600 baud']]));
prDefine('pr-weather',['lpc1768'],prFromLab('lpc1768-10-9',[['I2C2 SDA, SCL','P0.10, P0.11'],['DS3231','0x68'],['BH1750','0x23'],['Serial out','P0.2 (TXD0), 9600 baud']]));
prDefine('pr-tft',['lpc1768'],prFromLab('lpc1768-11-8',[['SCK0, MOSI0','P0.15, P0.18'],['CS, DC, RST','P0.16, P0.4, P0.5']]));
prDefine('pr-dac-dma',['lpc1768'],prFromLab('lpc1768-12-7',[['DAC out','P0.26 (AOUT)']]));
prDefine('pr-process',['lpc1768'],prFromLab('lpc1768-14-6',[['Level sensor','P1.31 (AD0.5)'],['Pump relay','P0.4'],['Alarm LED','P1.18'],['Serial','P0.2 / P0.3 (UART0), 9600 baud']]));


// ---------- Blue Pill versions of the module tests (11 to 20)
const prOut=(H,ps)=>{const n=ps.filter(p=>!H.isOut(p));return !n.length||n.join(', ')+(n.length>1?' stay inputs':' stays an input')+': configure '+(n.length>1?'them':'it')+' as push-pull outputs with gpio_cfg().'};

// 11. Interrupt-driven pedestrian crossing: car red PB10, yellow PB11, green PB12; walk red PB13, green PB14; button PA0 = EXTI line 0
const PRT_BP=[['PB10','car red'],['PB11','car yellow'],['PB12','car green'],['PB13','walk red'],['PB14','walk green']];
function prTraffic(H,t,L){return L.filter(x=>H.levelAt(x[0],t)===1).map(x=>x[1]).join(', ')||'nothing lit'}
prDefine('pr-traffic',['bluepill'],()=>{const L=PRT_BP,lt=(H,t)=>prTraffic(H,t,L),P=[[2.40,0.04],[5.40,0.04],[8.40,0.04]];return{
 pins:[['Car red, yellow, green','PB10, PB11, PB12'],['Walk red, green','PB13, PB14'],['Button','PA0 (EXTI0), to GND']],
 text:'A pedestrian crossing. Car lights: red PB10, yellow PB11, green PB12. Pedestrian lights: red PB13, green PB14. The pedestrian button is on PA0 (to GND), which is <b>EXTI line 0</b>. At the start the cars have green and the pedestrians red. A press of the button must be caught by the EXTI0 interrupt, even a short one while the program is busy, and then: car yellow 500 ms, all red 300 ms, walk green 1500 ms, all red 300 ms, car green again. The cars keep green for at least 2 s before the next cycle, and a press while people are crossing is ignored.',
 steps:['Make PB10 to PB14 outputs and show car green, walk red. PA0 is an input with its pull-up.','Clock AFIO; <code>AFIO-&gt;EXTICR[0]</code> bits 3:0 = 0 connect line 0 to port A. Set <code>EXTI-&gt;FTSR</code> bit 0 (falling edge) and <code>EXTI-&gt;IMR</code> bit 0, then <code>NVIC_EnableIRQ(EXTI0_IRQn)</code>.','In <code>EXTI0_IRQHandler</code> clear the flag (<code>EXTI-&gt;PR = 1</code>) and set a request flag, unless people are crossing.','In the main loop: when there is a request and the cars have had green for 2 s, run the sequence, then clear the request.'],
 hints:['The button bounces, so the interrupt may come several times for one press. That is fine: it only sets a flag.','A handler that does not clear <code>EXTI-&gt;PR</code> bit 0 is called again at once, for ever. PR is cleared by writing 1.','<code>lights(CAR_Y | WALK_R)</code> in the starter turns those two on and every other light off (BSRR sets and clears in one write).','Clear the request after the walk phase too, so a press during the crossing does not start another cycle.'],
 note:'On the real board put a 330 Ω resistor in series with each LED.',
 circuit:{parts:[['red','PB10'],['yellow','PB11'],['green','PB12'],['red','PB13'],['green','PB14']].map(([c,p],i)=>({id:'led'+(i+1),type:'led',x:560+i*50,y:200+(i>2?120:0),attrs:{color:c}})).concat([{id:'btn1',type:'btn',x:560,y:420,attrs:{color:'blue'}}]),
  wires:[['led1:A','bluepill:PB10','green'],['led2:A','bluepill:PB11','green'],['led3:A','bluepill:PB12','green'],['led4:A','bluepill:PB13','green'],['led5:A','bluepill:PB14','green'],
   ...[1,2,3,4,5].map(i=>['led'+i+':C','bluepill:GND.3','black']),['btn1:1.l','bluepill:PA0','blue'],['btn1:2.l','bluepill:GND.3','black']]},
 run:{tmax:12.0,inputs:prBtn('bluepill',P)},
 starter:`#include <stdint.h>
#include "stm32f1.h"

/* Car lights: red PB10, yellow PB11, green PB12. Pedestrian lights: red PB13, green PB14.
   Pedestrian button on PA0 (EXTI line 0) to GND. 8 MHz HSI. */
#define CAR_R (1u << 10)
#define CAR_Y (1u << 11)
#define CAR_G (1u << 12)
#define WALK_R (1u << 13)
#define WALK_G (1u << 14)
#define ALL (CAR_R | CAR_Y | CAR_G | WALK_R | WALK_G)

static volatile uint32_t ms, request;
void SysTick_Handler(void) { ms++; }
static void delay_ms(uint32_t n) { uint32_t t = ms; while (ms - t < n); }
static void lights(uint32_t on) { GPIOB->BSRR = on | ((ALL & ~on) << 16); }   /* set "on", clear the rest, in one write */

/* TODO 3: void EXTI0_IRQHandler(void) { clear the EXTI line 0 flag, set request unless people are crossing } */

int main(void) {
    SysTick->LOAD = 8000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;   /* 1 ms */
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_IOPBEN | RCC_APB2ENR_AFIOEN;
    for (int p = 10; p <= 14; p++) gpio_cfg(GPIOB, p, GPIO_OUT_PP_2MHZ);
    gpio_cfg(GPIOA, 0, GPIO_IN_PULL); GPIOA->BSRR = 1u << 0;          /* PA0: input with pull-up */
    lights(CAR_G | WALK_R);

    /* TODO 1: EXTI line 0 from port A, falling edge, unmasked; enable EXTI0_IRQn in the NVIC */

    for (;;) {
        /* TODO 2: when there is a request and the cars have had green for 2 s:
                   yellow 500 ms, all red 300 ms, walk green 1500 ms, all red 300 ms, car green */
    }
}
`,checks:[
 {t:'The five lights are outputs',f:H=>prOut(H,L.map(x=>x[0]))},
 {t:'At the start: car green, walk red',f:H=>{const l=lt(H,0.3);return l==='car green, walk red'||'At the start the lights show '+l+'.'}},
 {t:'EXTI line 0 is set up on PA0, falling edge',f:H=>{if(H.reg(0x40010008)&15)return 'EXTI line 0 is connected to port '+'ABCDEFG'[H.reg(0x40010008)&15]+': AFIO->EXTICR[0] bits 3:0 must be 0 for port A.';
   if(!(H.reg(0x4001040C)&1))return 'EXTI line 0 has no falling edge: set EXTI->FTSR bit 0.';if(H.reg(0x40010408)&1)return 'EXTI line 0 also reacts to the rising edge (the release): clear EXTI->RTSR bit 0.';
   if(!(H.reg(0x40010400)&1))return 'EXTI line 0 is masked: set EXTI->IMR bit 0.';return !!(H.reg(0xE000E100)&(1<<6))||'EXTI0_IRQn (6) is not enabled in the NVIC: NVIC_EnableIRQ(EXTI0_IRQn).'}},
 {t:'A press turns the car light yellow at once',f:H=>{const l=lt(H,2.46);if(l==='car yellow, walk red')return true;
   if(H.reg(0x40010414)&1)return 'The EXTI0 handler runs again and again and the main loop never gets a turn: clear the flag in the handler with EXTI->PR = 1u << 0.';
   if(l==='car green, walk red')return 'Still car green 60 ms after the press: the EXTI0 handler must set the request, and the main loop must start the sequence.';return 'Just after the press the lights show '+l+'; it should be car yellow, walk red.'}},
 {t:'Yellow 500 ms, all red 300 ms, walk green 1500 ms, all red 300 ms',f:H=>{const w=[[2.7,'car yellow, walk red'],[3.05,'car red, walk red'],[3.4,'car red, walk green'],[4.6,'car red, walk green'],[4.85,'car red, walk red'],[5.1,'car green, walk red']];
   for(const [t,want] of w){const l=lt(H,t);if(l!==want)return Math.round((t-2.4)*1000)+' ms after the press the lights show '+l+'; it should be '+want+'.'}return true}},
 {t:'Cars and pedestrians never have green together',f:H=>{for(let t=0;t<H.tEnd;t+=0.005)if(H.levelAt('PB12',t)===1&&H.levelAt('PB14',t)===1)return 'At '+Math.round(t*1000)+' ms car green and walk green are on together: always switch the car light to red before walk green.';return true}},
 {t:'A press during the crossing is ignored',f:H=>{const l=lt(H,11.8);return l==='car green, walk red'||'After the crossing the lights show '+l+' at 11.8 s: the press while people crossed started a new cycle. Clear the request after the walk phase, or ignore presses during it.'}},
 {t:'The cars keep green for at least 2 s',f:H=>{const e=lt(H,5.8),f=lt(H,6.9),g=lt(H,7.25);
   if(e!=='car green, walk red'||f!=='car green, walk red')return 'The press at 5.4 s started the next cycle before the cars had green for 2 s (green came back at 5.0 s).';
   return g==='car yellow, walk red'||'The cars had their 2 s of green at 7.0 s, but then the lights show '+g+' instead of car yellow: a press made while the cars wait must be remembered.'}}]}});


// 12. Ultrasonic distance meter: TRIG PB8, ECHO PB6 = TIM4_CH1 (PB6 is 5 V tolerant; PA0 to PA7 are not)
prDefine('pr-sonar',['bluepill'],()=>({
 pins:[['HC-SR04 TRIG','PB8'],['HC-SR04 ECHO','PB6 (TIM4_CH1)'],['Serial out','PA9 (USART1 TX), 115200 baud']],
 text:'Build a distance meter with an HC-SR04 ultrasonic sensor: TRIG on PB8, ECHO on PB6, which is <b>TIM4_CH1</b>. Every 100 ms send a TRIG pulse of at least 10 µs. The sensor answers with an ECHO pulse that lasts 58 µs per cm of distance (38 ms when nothing is within 4 m). Measure the ECHO pulse with TIM4\'s input capture, not by watching the pin, and print <code>distance N cm</code> (whole cm, rounded), or <code>out of range</code> above 400 cm.',
 steps:['TIM4 counts microseconds: <code>PSC = 7</code> (8 MHz / 8), <code>ARR = 0xFFFF</code>, then <code>EGR = 1</code> and start it.','Channel 1 as an input from TI1: <code>CCMR1</code> CC1S = 01. Enable it (<code>CCER</code> CC1E) and its interrupt (<code>DIER</code> CC1IE); <code>NVIC_EnableIRQ(TIM4_IRQn)</code>. PB8 is an output, LOW.','In <code>TIM4_IRQHandler</code>: read <code>CCR1</code> (that clears the flag). On the rising edge keep it and set CC1P (falling edge next); on the falling edge, width = CCR1 − rise, clear CC1P, done.','Every 100 ms: a 12 µs TRIG pulse, wait for the result (at most 60 ms), print it.'],
 hints:['The counter is 16 bit: do the subtraction in <code>uint16_t</code> and a wrap in the middle of a pulse does not matter (an echo is at most 38 ms).','cm = (width + 29) / 58 rounds to the nearest cm.','CC1P = 0 captures rising edges, CC1P = 1 falling ones. You may change it while the channel is on.'],
 note:'The HC-SR04 runs from 5 V and its ECHO is a 5 V signal: on the Blue Pill only the pins marked FT take 5 V. PB6 is one; PA6 is not.',
 circuit:{parts:[{id:'us1',type:'hcsr04',x:600,y:300,attrs:{distance:'20'}},{id:'psu1',type:'psu5',x:820,y:330,attrs:{}}],
  wires:[['psu1:5V','us1:VCC','red'],['psu1:GND','bluepill:GND.3','black'],['us1:GND','bluepill:GND.3','black'],['us1:TRIG','bluepill:PB8','yellow'],['us1:ECHO','bluepill:PB6','green']]},
 run:{tmax:2.05,sonar:{trig:'PB8',echo:'PB6',dist:pbSonarDist}},
 starter:prUartStarter('bluepill',{what:'HC-SR04: TRIG on PB8, ECHO on PB6 = TIM4_CH1. TIM4 counts microseconds.',
  top:'static volatile uint16_t t_rise, width;\nstatic volatile uint32_t done;\n/* TODO 3: void TIM4_IRQHandler(void) { read CCR1; rising edge: keep it, capture the falling edge next;\n                                      falling edge: width = CCR1 - t_rise, back to rising, done = 1 } */\n',
  setup:'    RCC->APB2ENR |= RCC_APB2ENR_IOPBEN;\n    RCC->APB1ENR |= RCC_APB1ENR_TIM4EN;\n    /* TODO 1: PB8 output LOW; TIM4 at 1 us per count, started; channel 1 captures TI1 with its interrupt; TIM4_IRQn enabled */\n    uart_puts("distance meter\\r\\n");\n    uint32_t next = 0;',
  loop:'        /* TODO 2: every 100 ms (ms >= next): a 12 us TRIG pulse, wait for done (at most 60 ms),\n                   print "distance N cm" or "out of range" (width above 400 x 58 us) */'}),
 checks:[
 {t:'TRIG pulses of 10 µs or more, every 100 ms',f:H=>{if(!H.isOut('PB8'))return 'PB8 (TRIG) is not an output.';const e=H.edges('PB8');if(e.length<6)return 'TRIG hardly pulses: '+e.length+' edges.';
   const hi=[],per=[];for(let i=0;i+1<e.length;i+=2){hi.push(e[i+1]-e[i]);if(i>=2)per.push(e[i]-e[i-2])}const w=Math.min(...hi),p=pbMed(per);
   if(w<9.5e-6)return 'A TRIG pulse lasts only '+(w*1e6).toFixed(1)+' µs: the sensor needs at least 10 µs.';return Math.abs(p-0.1)<0.005||'The measurements come every '+(p*1000).toFixed(1)+' ms: one every 100 ms.'}},
 {t:'ECHO is measured with TIM4 input capture',f:H=>{if((H.reg(0x40000818)&3)!==1)return 'TIM4 channel 1 is not an input from TI1: set CCMR1 bits 1:0 (CC1S) to 01.';if(!(H.reg(0x40000820)&1))return 'Channel 1 is not enabled: set CCER bit 0 (CC1E).';
   if(!(H.reg(0x4000080C)&2))return 'The capture interrupt is off: set DIER bit 1 (CC1IE).';return !!(H.reg(0xE000E100)&(1<<30))||'TIM4_IRQn (30) is not enabled in the NVIC.'}},
 {t:'20 cm',f:H=>{const v=pbCm(H,0.1,0.5);if(!v.length)return 'No "distance N cm" line in the first 0.5 s.';return v.every(x=>Math.abs(x-20)<=1)||'The object is at 20 cm but the output says '+v[0]+' cm: cm = (width + 29) / 58, with the counter at 1 µs (PSC = 7).'}},
 {t:'100 cm and 5 cm',f:H=>{const a=pbCm(H,0.6,1.0),b=pbCm(H,1.1,1.5);if(!a.length||!a.every(x=>Math.abs(x-100)<=1))return 'Between 0.5 s and 1 s the object is at 100 cm; the output says '+(a.length?a[0]+' cm':'nothing')+'.';
   return (b.length&&b.every(x=>Math.abs(x-5)<=1))||'Between 1 s and 1.5 s the object is at 5 cm; the output says '+(b.length?b[0]+' cm':'nothing')+'.'}},
 {t:'Nothing in range',f:H=>{const s=H.ser,i=s.lastIndexOf('distance 5 cm');return /out of range\n/.test(s.slice(i))||'After 1.5 s nothing is within 4 m and the echo lasts 38 ms: print "out of range" for more than 400 cm.'}},
 {t:'One line per measurement',f:H=>{const n=(H.ser.match(/\n(distance \d+ cm|out of range)/g)||[]).length,m=H.sonar.length;return (m>=15&&Math.abs(n-m)<=1)||'The sensor was triggered '+m+' times and the program printed '+n+' results.'}}]}));

// 13. Servo sweep: the servo signal on PA6 = TIM3_CH1
prDefine('pr-servo',['bluepill'],()=>{const SP='PA6';return{
 pins:[['Servo signal','PA6 (TIM3_CH1)']],
 text:'A hobby servo turns to the angle given by the width of a pulse sent every 20 ms: 1000 µs for 0°, 2000 µs for 180°. Its signal wire is on PA6, which is <b>TIM3_CH1</b>. Make it sweep: start at 1000 µs, add 20 µs every period until 2000 µs (that takes 1 s), then go back down to 1000 µs in the same way, for ever. Every pulse must have a clean width: no glitches when the width changes.',
 steps:['Clock GPIOA and TIM3; PA6 is an alternate-function push-pull output.','The core runs at 8 MHz: <code>PSC = 7</code> makes one tick 1 µs, <code>ARR = 20000 - 1</code> gives 20 ms, <code>CCR1 = 1000</code> the first pulse.','PWM mode 1 with preload on channel 1 (<code>CCMR1</code> OC1M = 110, OC1PE = 1), the output on (<code>CCER</code> CC1E), <code>EGR = 1</code> to load it all, then the counter on (<code>CR1</code> CEN).','In the loop: wait for the update flag (<code>SR</code> bit 0, UIF), clear it, change the width by 20 µs and write <code>CCR1</code>.'],
 hints:['With OC1PE = 1 a new CCR1 only takes effect at the next update event, the start of the next period: that is what keeps every pulse clean.','Turn round when the width reaches 2000 or 1000: <code>if (pulse &gt;= 2000 || pulse &lt;= 1000) step = -step;</code>','UIF is cleared by writing 0 to it: <code>TIM3-&gt;SR = ~1u;</code>'],
 note:'On the real board power the servo from 5 V, not from the board\'s 3.3 V, and join the grounds. A 3.3 V signal is enough for most servos.',
 circuit:{parts:[{id:'sv1',type:'servo',x:620,y:300,attrs:{min:'1000',max:'2000'}},{id:'psu1',type:'psu5',x:860,y:330,attrs:{}}],
  wires:[['psu1:5V','sv1:V+','red'],['psu1:GND','bluepill:GND.3','black'],['sv1:GND','bluepill:GND.3','black'],['sv1:PWM','bluepill:PA6','orange']]},
 run:{tmax:2.6},
 starter:`#include <stdint.h>
#include "stm32f1.h"

/* Servo signal on PA6 = TIM3_CH1. 50 Hz; the pulse sweeps 1000 us to 2000 us and back. 8 MHz HSI. */
int main(void) {
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN;
    RCC->APB1ENR |= RCC_APB1ENR_TIM3EN;
    /* TODO 1: PA6 alternate-function push-pull */

    /* TODO 2: TIM3: PSC for 1 us, ARR for 20 ms, CCR1 = 1000, PWM mode 1 with preload on channel 1,
               output on (CC1E), EGR = 1, counter on */

    int pulse = 1000, step = 20;
    for (;;) {
        /* TODO 3: wait for SR bit 0 (UIF), clear it; pulse += step; turn round at 2000 and 1000; CCR1 = pulse */
    }
}
`,checks:[
 {t:'PA6 is TIM3 channel 1',f:H=>{const c=(H.reg(0x40010800)>>24)&15;if(c!==0xA&&c!==0xB&&c!==0x9)return 'PA6 is set to 0x'+c.toString(16)+': it should be an alternate-function push-pull output (GPIO_AF_PP_2MHZ, 0xA).';return !!(H.reg(0x40000420)&1)||'TIM3 channel 1 is not connected to the pin: set CCER bit 0 (CC1E).'}},
 {t:'A pulse every 20 ms',f:H=>{const p=pbPulses(H,SP);if(p.length<5)return 'There are no pulses on PA6: PWM mode 1 is OC1M = 110 in CCMR1, and the counter needs CR1 bit 0.';
   const d=[];for(let i=1;i<p.length;i++)d.push(p[i][0]-p[i-1][0]);const m=pbMed(d);return Math.abs(m-0.02)<0.0002||'The pulses come every '+(m*1000).toFixed(2)+' ms: PSC = 7 and ARR = 20000 - 1 give 20 ms at 8 MHz.'}},
 {t:'The width goes from 1000 µs to 2000 µs',f:H=>{const w=pbPulses(H,SP).map(x=>x[1]*1e6);if(!w.length)return 'No pulses yet.';const lo=Math.min(...w),hi=Math.max(...w);
   if(lo<980||hi>2020)return 'The widths go from '+Math.round(lo)+' to '+Math.round(hi)+' µs: keep them between 1000 and 2000 µs.';return (lo<1030&&hi>1970)||'The widths only go from '+Math.round(lo)+' to '+Math.round(hi)+' µs: sweep the whole way, 1000 to 2000 µs.'}},
 {t:'Up in 1 s, down in 1 s',f:H=>{const p=pbPulses(H,SP);let a=null,b=null,c=null;for(const [t,w] of p){const u=w*1e6;if(a===null&&u<1030)a=t;else if(a!==null&&b===null&&u>1970)b=t;else if(b!==null&&c===null&&u<1030)c=t}
   if(a===null||b===null||c===null)return 'The width does not go up to 2000 µs and back down within the run.';return (Math.abs(b-a-1)<0.1&&Math.abs(c-b-1)<0.1)||'Up takes '+(b-a).toFixed(2)+' s and down '+(c-b).toFixed(2)+' s: 20 µs per 20 ms period gives 1 s each way.'}},
 {t:'Every pulse is clean',f:H=>{const w=pbPulses(H,SP).map(x=>x[1]*1e6);if(w.length<5)return 'No pulses yet.';for(let i=1;i<w.length;i++)if(Math.abs(w[i]-w[i-1])>40)
   return 'Two pulses in a row are '+Math.round(w[i-1])+' and '+Math.round(w[i])+' µs: a jump or a glitch. Change CCR1 once per period, after the update flag, with preload on (OC1PE).';return true}}]}});

// 15. A command line over the serial port: USART1 (PA9 / PA10, 115200 baud) with its receive interrupt; the LED on PA5
prDefine('pr-cli',['bluepill'],()=>({
 pins:[['LED','PA5'],['Serial','PA9 TX / PA10 RX (USART1), 115200 baud']],
 text:'Build a small command line on USART1 (115200 baud, 8N1) that controls the LED on PA5. Print <code>command line ready</code>, then the prompt <code>&gt; </code>. Echo every character typed. Backspace (0x08 or 0x7F) removes the last character, on the screen too. At Enter, run the command and print a new prompt: <code>led on</code>, <code>led off</code>, <code>status</code> (prints the LED state) and <code>help</code>. Anything else gets <code>unknown command: </code> and the text. A line longer than 32 characters gets <code>line too long</code> and is not run. Characters must arrive through the USART1 receive interrupt.',
 steps:['USART1 at 115200 baud is in the starter. Turn on its receive interrupt: <code>CR1</code> bit 5 (RXNEIE), and <code>NVIC_EnableIRQ(USART1_IRQn)</code>.','In <code>USART1_IRQHandler</code> read every waiting character (<code>SR</code> bit 5, RXNE) from <code>DR</code> into a ring buffer.','In the main loop take characters out of the buffer: store and echo ordinary ones, handle Backspace, run the line at Enter.','Compare the line with each command; print the replies exactly as given.'],
 hints:['Reading <code>DR</code> clears RXNE, and with it the interrupt.','To remove a character on the screen send <code>"\\b \\b"</code>: back, a space over it, back again.','The Serial Monitor sends Enter as <code>\\r</code>.','Keep a flag for an overlong line, so the rest of it is thrown away until Enter.'],
 expect:'command line ready\n> led on\nLED is on\n> led off\nLED is off\n> blink\nunknown command: blink\n> ',
 circuit:prCircuit('bluepill',[prLedPart('bluepill','PA5')]),
 run:{tmax:2.3,type:[[0.30,'led on\r'],[0.60,'led off\r'],[0.90,'lex\bd on\r'],[1.20,'blink\r'],[1.50,'status\r'],[1.80,'a'.repeat(40)+'\r'],[2.10,'help\r']]},
 starter:`#include <stdint.h>
#include "stm32f1.h"

/* A command line over USART1 (PA9 TX, PA10 RX), 115200 baud, 8N1. LED on PA5. 8 MHz HSI. */
#define LED (1u << 5)

static volatile char rx[64];
static volatile uint32_t rx_in, rx_out;
/* TODO 2: void USART1_IRQHandler(void) { while SR bit 5 (RXNE) is set: put DR into rx[rx_in], move rx_in on } */

static void putc_(char c) { while (!(USART1->SR & 0x80)); USART1->DR = c; }
static void puts_(const char *s) { while (*s) putc_(*s++); }

int main(void) {
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_USART1EN;
    gpio_cfg(GPIOA, 5, GPIO_OUT_PP_2MHZ);
    gpio_cfg(GPIOA, 9, GPIO_AF_PP_2MHZ);                 /* TX; RX (PA10) is a floating input after reset */
    USART1->BRR = 69;                                    /* 8 MHz / 115200 */
    USART1->CR1 = (1u << 13) | (1u << 3) | (1u << 2);    /* UE, TE, RE */
    /* TODO 1: the receive interrupt: CR1 bit 5 (RXNEIE) and the NVIC */
    puts_("command line ready\\r\\n> ");

    for (;;) {
        /* TODO 3: take characters from rx[]: echo, Backspace, Enter runs the line, then "> " again */
    }
}
`,checks:[
 {t:'The banner and the prompt',f:H=>/^command line ready\n> /.test(H.ser)||'The output should start with "command line ready", a new line and "> "; it starts '+JSON.stringify(H.ser.slice(0,30))+'.'},
 {t:'Characters come in by the receive interrupt',f:H=>{if(!(H.reg(0x4001380C)&(1<<5)))return 'USART1 CR1 bit 5 (RXNEIE) is 0: enable the receive interrupt.';return !!(H.reg(0xE000E104)&(1<<5))||'USART1_IRQn (37) is not enabled in the NVIC.'}},
 {t:'Typed characters are echoed',f:H=>/> led on\n/.test(H.ser)||(/> \n|> LED/.test(H.ser)?'"led on" was typed but not echoed: send each character back as it comes.':'"led on" was typed at 0.3 s and nothing came back.')},
 {t:'led on and led off switch the LED',f:H=>{const a=H.levelAt('PA5',0.45),b=H.levelAt('PA5',0.75);if(a!==1)return 'After "led on" the LED on PA5 is off.';if(b!==0)return 'After "led off" the LED is still on.';
   return /led on\nLED is on\n> led off\nLED is off\n> /.test(H.ser)||'The replies should be "LED is on" and "LED is off", each followed by a new prompt.'}},
 {t:'Backspace edits the line',f:H=>{if(H.levelAt('PA5',1.05)!==1)return '"lex", Backspace, "d on" should run "led on": remove the last character from the line when 0x08 comes.';
   return /lex\x08 \x08d on\n/.test(H.ser)||'The LED is right, but the screen still shows the x: send "\\b \\b" for a Backspace.'}},
 {t:'An unknown command is reported',f:H=>/unknown command: blink\n> /.test(H.ser)||'"blink" should get "unknown command: blink" and a new prompt.'},
 {t:'status reports the LED',f:H=>/status\nLED is on\n> /.test(H.ser)||'"status" (with the LED on) should print "LED is on".'},
 {t:'An overlong line is refused',f:H=>{const s=H.ser;if(/line too long\n> /.test(s))return true;return /unknown command: a{20}/.test(s)?'A 40-character line was cut and run as a command: refuse it with "line too long".':'A 40-character line should get "line too long" and a new prompt (the program must not write past its 32-byte line).'}},
 {t:'help lists the commands',f:H=>/help\ncommands: led on, led off, status, help\n> /.test(H.ser)||'"help" should print "commands: led on, led off, status, help".'}]}));

// 16. Recover from a hang with the watchdog: heartbeat PA5, COUNT button PA0, FAULT button PA1; IWDG; the count in BKP_DR1
const prIwdgT=H=>{const pr=H.reg(0x40003004)&7,rl=H.reg(0x40003008)&0xFFF;return (rl+1)*(4<<Math.min(pr,6))/40000};
prDefine('pr-hang',['bluepill'],()=>({
 pins:[['Heartbeat LED','PA5'],['COUNT button','PA0, to GND'],['FAULT button','PA1, to GND'],['Serial out','PA9 (USART1 TX), 115200 baud']],
 text:'A small controller blinks a heartbeat LED on PA5 and counts presses of the COUNT button (PA0), printing <code>count N</code> on USART1. The FAULT button (PA1) triggers a bug: the program hangs. Make it recover by itself: the independent watchdog (IWDG, clocked by the 40 kHz LSI) resets the chip 0.5 s after the main loop stops reloading it. After the restart the program must say <code>recovered from a hang (watchdog), resets: N</code>, and the count must go on where it was, so keep it in the backup register <code>BKP-&gt;DR1</code>.',
 steps:['Open the backup domain: clock PWR and BKP (<code>RCC-&gt;APB1ENR</code> PWREN, BKPEN) and set <code>PWR-&gt;CR</code> bit 8 (DBP).','Read <code>RCC-&gt;CSR</code>, then clear its flags (RMVF, bit 24). After a power-on (PORRSTF, bit 27) clear DR1 (the count) and DR2 (the resets). If IWDGRSTF (bit 29) is set, add one to DR2 and print the recovery line; otherwise print <code>power-on</code>.','Keep the count in <code>BKP-&gt;DR1</code> instead of a RAM variable, and print it at start.','Start the IWDG: <code>KR = 0xCCCC</code>, <code>KR = 0x5555</code> (unlock), <code>PR</code> and <code>RLR</code> for 0.5 s, <code>KR = 0xAAAA</code>.','Reload it (<code>KR = 0xAAAA</code>) once per pass of the main loop, and nowhere else.'],
 hints:['The LSI is 40 kHz. PR = 3 divides by 32: 1250 counts a second, so RLR = 624 times out after (624 + 1) / 1250 = 0.5 s.','Reloading in <code>SysTick_Handler</code> would keep the watchdog happy while the main loop hangs: the interrupt still runs.','Variables in RAM start again at every reset. The ten backup registers keep their values through it (and through a power-off, with a battery on VBAT).','A reset stops the IWDG (unless the option bytes make it a hardware watchdog), so the program starts it again after the restart.'],
 expect:'power-on\ncount 0\ncount 1\ncount 2\nfault: hanging\nrecovered from a hang (watchdog), resets: 1\ncount 2\ncount 3',
 circuit:{parts:[{id:'led1',type:'led',x:600,y:240,attrs:{color:'green'}},{id:'btn1',type:'btn',x:600,y:360,attrs:{color:'blue'}},{id:'btn2',type:'btn',x:720,y:360,attrs:{color:'red'}}],
  wires:[['led1:A','bluepill:PA5','green'],['led1:C','bluepill:GND.3','black'],['btn1:1.l','bluepill:PA0','blue'],['btn1:2.l','bluepill:GND.3','black'],['btn2:1.l','bluepill:PA1','orange'],['btn2:2.l','bluepill:GND.3','black']]},
 run:{tmax:3.1,inputs:{PA0:t=>pbButton(t,[[0.60,0.08],[1.00,0.08],[2.60,0.08]]),PA1:t=>pbButton(t,[[1.50,0.08]])}},
 starter:`#include <stdint.h>
#include "stm32f1.h"

/* Heartbeat LED on PA5 (every 250 ms), COUNT button on PA0, FAULT button on PA1 (makes the program hang),
   both to GND. USART1 (PA9) at 115200 baud. 8 MHz HSI. */
#define LED   (1u << 5)
#define COUNT (1u << 0)
#define FAULT (1u << 1)

static volatile uint32_t ms, presses;
static uint32_t level = 1, n = 10;              /* the COUNT button, debounced: 10 ms of the same level */
void SysTick_Handler(void) {
    ms++;
    if (GPIOA->IDR & COUNT) { if (n < 10) n++; } else if (n > 0) n--;
    if (n == 0 && level) { level = 0; presses++; } else if (n == 10) level = 1;
}

static void putc_(char c) { while (!(USART1->SR & 0x80)); USART1->DR = c; }
static void puts_(const char *s) { while (*s) putc_(*s++); }
static void put_uint(uint32_t v) { char b[10]; int k = 0; do { b[k++] = '0' + v % 10; v /= 10; } while (v); while (k) putc_(b[--k]); }

int main(void) {
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_USART1EN;
    gpio_cfg(GPIOA, 5, GPIO_OUT_PP_2MHZ);
    gpio_cfg(GPIOA, 0, GPIO_IN_PULL); gpio_cfg(GPIOA, 1, GPIO_IN_PULL); GPIOA->BSRR = COUNT | FAULT;   /* pull-ups */
    gpio_cfg(GPIOA, 9, GPIO_AF_PP_2MHZ); USART1->BRR = 69; USART1->CR1 = (1u << 13) | (1u << 3);
    SysTick->LOAD = 8000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;
    uint32_t count = 0;                         /* TODO 2: keep the count in BKP->DR1 instead */

    /* TODO 1: open the backup domain. Read RCC->CSR and clear its flags: power-on? clear DR1 and DR2.
               IWDGRSTF? DR2 + 1 and print the recovery line, else "power-on" */
    puts_("power-on\\r\\n");
    puts_("count "); put_uint(count); puts_("\\r\\n");

    /* TODO 3: start the IWDG: 0.5 s, then a first reload */

    uint32_t seen = 0, next = 250;
    for (;;) {
        if (ms >= next) { next += 250; GPIOA->ODR ^= LED; }
        if (presses != seen) {
            seen = presses;
            count++;
            puts_("count "); put_uint(count); puts_("\\r\\n");
        }
        if (!(GPIOA->IDR & FAULT)) { puts_("fault: hanging\\r\\n"); for (;;) { } }   /* the bug */
        /* TODO 4: reload the watchdog */
    }
}
`,checks:[
 {t:'The heartbeat blinks every 250 ms',f:H=>{const h=H.halves('PA5');if(h.length<3)return 'The LED on PA5 does not blink: keep the heartbeat code from the starter.';const m=pbMed(h);return Math.abs(m-0.25)<0.03||'The heartbeat changes every '+pbMs(m)+'; it should be 250 ms.'}},
 {t:'Power-on: "power-on" and count 0',f:H=>{const s=H.ser;if(/^recovered/.test(s))return 'The first start says recovered: check RCC->CSR bit 29 (IWDGRSTF), and clear the flags with RMVF.';
   return /^power-on\ncount 0\n/.test(s)||'The output should start with "power-on" and "count 0"; it starts '+JSON.stringify(s.slice(0,40))+'.'}},
 {t:'Each press of COUNT adds one',f:H=>{const a=H.serAt('count 1\n'),b=H.serAt('count 2\n');return (a&&a>0.6&&a<0.75&&b&&b>1.0&&b<1.15)||'Presses at 0.6 s and 1.0 s should print "count 1" and "count 2".'}},
 {t:'The watchdog resets the hung program after 0.5 s',f:H=>{const h=H.serAt('fault: hanging\n'),r=H.diag(/independent watchdog was not reloaded/);
   if(!h)return r?'The watchdog reset the chip before the fault, while the program was working: the time-out is '+prIwdgT(H).toFixed(2)+' s or the loop does not reload it.':'The FAULT press at 1.5 s did not make the program hang: keep the starter\'s fault line.';
   if(!r)return 'The program hung at 1.5 s and nothing reset it: start the IWDG (KR = 0xCCCC). If it is started, something still reloads it: reload only in the main loop, never in an interrupt handler.';
   const t=prIwdgT(H);return Math.abs(t-0.5)<=0.03||'The IWDG times out after '+t.toFixed(3)+' s: for 0.5 s use PR = 3 (divide by 32) and RLR = 624.'}},
 {t:'No reset while the program works',f:H=>{const s=H.ser,i=s.indexOf('fault: hanging');
   if(i<0)return H.diag(/independent watchdog was not reloaded/)?'The chip resets again and again while the program works: the time-out is too short, or the loop does not reload the IWDG.':'The run never got to the fault.';
   return !/recovered|power-on[\s\S]*power-on/.test(s.slice(0,i))||'The chip reset before the fault, while the program was healthy: the time-out is too short, or the main loop does not reload the watchdog.'}},
 {t:'After the restart it says why',f:H=>{const s=H.ser;if(/\nrecovered from a hang \(watchdog\), resets: 1\n/.test(s))return true;
   return /fault: hanging\npower-on/.test(s)?'After the watchdog reset the program says power-on: check RCC->CSR bit 29 (IWDGRSTF) and print the recovery line.':'After the reset the output should be "recovered from a hang (watchdog), resets: 1".'}},
 {t:'The count goes on after the reset',f:H=>{const s=H.ser;if(/resets: 1\ncount 2\ncount 3\n/.test(s))return true;
   const m=s.match(/resets: 1\ncount (\d+)/);return m?'After the reset the count is '+m[1]+' instead of 2: keep it in BKP->DR1, which survives the reset (a RAM variable starts again from 0). Writing it needs PWR->CR bit 8 (DBP).':'After the reset the program should print "count 2", then "count 3" for the next press.'}}]}));

// 17. Weather station on I2C: I2C1 (SCL PB6, SDA PB7), a DS3231 at 0x68 and a BH1750 at 0x23
prDefine('pr-weather',['bluepill'],()=>({
 pins:[['I2C1 SCL, SDA','PB6, PB7'],['DS3231','0x68'],['BH1750','0x23'],['Serial out','PA9 (USART1 TX), 115200 baud']],
 text:'Two modules share I2C1 (SCL PB6, SDA PB7): a DS3231 at 0x68, whose temperature is in registers 0x11 (whole degrees, signed) and 0x12 (bits 7:6, quarters of a degree), and a BH1750 light sensor at 0x23. Run the bus at 100 kHz. Half a second after start and then every second, print one line: <code>temp 21.25 C, light 340 lx</code>. If a sensor does not answer, print <code>sensor missing</code> in its place and carry on. The light sensor is unplugged for a while during the test: when it answers again it has forgotten its settings, so set it up again and print <code>sensor starting</code> for that second.',
 steps:['Clock GPIOB and I2C1; PB6 and PB7 are alternate-function <b>open-drain</b> outputs (the modules have the pull-ups). <code>CR2</code> FREQ = 8 (PCLK1 is 8 MHz), <code>CCR = 40</code> for 100 kHz, <code>TRISE = 9</code>, then <code>CR1</code> PE.','Write one I2C function that writes some bytes and then reads two, checking every flag (SB, ADDR, TXE, BTF), and returns an error instead of hanging: a NACK sets AF in <code>SR1</code>; time out after a few ms too.','At start send 0x10 to the BH1750 (continuous measurement, 1 lx resolution).','Each second: write 0x11 to the DS3231 and read 2 bytes; read 2 bytes from the BH1750 (lux = count × 10 / 12); print the line.'],
 hints:['ADDR is cleared by reading SR1 and then SR2. After a NACK, clear AF (write 0 to it), send STOP, and report the error.','Reading exactly 2 bytes on this I2C needs the POS method: set ACK and POS before START; after ADDR clear ACK, wait for BTF, set STOP, then read DR twice.','The temperature is a 10-bit two\'s complement number of quarter degrees: <code>(int8_t)r[0] * 4 + (r[1] &gt;&gt; 6)</code>. Print negative ones with a minus sign.','Remember that the BH1750 failed; next time, send 0x10 again before reading it.'],
 expect:'weather station\ntemp 21.25 C, light 340 lx\ntemp 21.25 C, light 340 lx\ntemp -5.75 C, light 12000 lx\ntemp -5.75 C, light sensor missing\ntemp -5.75 C, light sensor starting\ntemp -5.75 C, light 80 lx',
 circuit:{parts:[{id:'rtc1',type:'ds3231',x:600,y:240,attrs:{}},{id:'lux1',type:'bh1750',x:600,y:420,attrs:{}}],
  wires:[['rtc1:VCC','bluepill:3V3.2','red'],['rtc1:GND','bluepill:GND.3','black'],['rtc1:SCL','bluepill:PB6','yellow'],['rtc1:SDA','bluepill:PB7','blue'],
   ['lux1:VCC','bluepill:3V3.2','red'],['lux1:GND','bluepill:GND.3','black'],['lux1:SCL','bluepill:PB6','yellow'],['lux1:SDA','bluepill:PB7','blue']]},
 run:{tmax:5.8,i2c:()=>[pbDS3231(0,pbWxTemp),pbBH1750(0,pbWxLux,pbWxHere)]},
 starter:`#include <stdint.h>
#include "stm32f1.h"

/* Weather station: I2C1 (SCL PB6, SDA PB7), DS3231 at 0x68 (temperature in 0x11 and 0x12), BH1750 at 0x23.
   USART1 (PA9) at 115200 baud. 8 MHz HSI, PCLK1 = 8 MHz. */
static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }
static void putc_(char c) { while (!(USART1->SR & 0x80)); USART1->DR = c; }
static void puts_(const char *s) { while (*s) putc_(*s++); }
static void put_uint(uint32_t v) { char b[10]; int n = 0; do { b[n++] = '0' + v % 10; v /= 10; } while (v); while (n) putc_(b[--n]); }

/* TODO 2: int i2c_xfer(uint8_t addr, const uint8_t *w, int nw, uint8_t *r, int nr): START, address + W, nw bytes,
           then (if nr is 2) repeated START, address + R, 2 bytes (the POS method), STOP; return 0 or an error, never hang */

int main(void) {
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_IOPBEN | RCC_APB2ENR_USART1EN;
    gpio_cfg(GPIOA, 9, GPIO_AF_PP_2MHZ); USART1->BRR = 69; USART1->CR1 = (1u << 13) | (1u << 3);
    SysTick->LOAD = 8000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;
    /* TODO 1: I2C1 clock, PB6 / PB7 alternate-function open-drain, FREQ, CCR and TRISE for 100 kHz, enable */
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
 {t:'I2C1 on PB6 and PB7, open-drain, enabled',f:H=>{const c=H.reg(0x40010C00);for(const [p,sh] of [['PB6',24],['PB7',28]]){const n=(c>>>sh)&15;if(n<0xD)return p+' is set to 0x'+n.toString(16)+': I2C pins must be alternate-function open-drain (GPIO_AF_OD_2MHZ, 0xE).'}
   return !!(H.reg(0x40005400)&1)||'I2C1 is not enabled: set CR1 bit 0 (PE) after the timing registers.'}},
 {t:'The bus runs at 100 kHz',f:H=>{const fr=H.reg(0x40005404)&0x3F,cc=H.reg(0x4000541C);if(fr!==8)return 'CR2 FREQ is '+fr+': it must be the APB1 clock in MHz, 8.';if(cc&0x8000)return 'CCR has F/S set (fast mode): for 100 kHz use standard mode.';
   const n=cc&0xFFF;if(!n)return 'CCR is 0: set it for 100 kHz.';const f=8e6/(2*n);return Math.abs(f-100000)<=5000||'CCR = '+n+' gives '+Math.round(f/1000)+' kHz: in standard mode f = 8 MHz / (2 x CCR), so CCR = 40.'}},
 {t:'A line every second',f:H=>{const n=(H.ser.match(/\ntemp /g)||[]).length;return (n>=5&&n<=6)||'There are '+n+' lines in '+H.tEnd.toFixed(1)+' s: one at 0.5 s and then one every second.'}},
 {t:'temp 21.25 C, light 340 lx',f:H=>/\ntemp 21\.25 C, light 340 lx\n/.test(H.ser)||'The first line should be "temp 21.25 C, light 340 lx"; it is '+JSON.stringify((H.ser.split('\n')[1]||'').slice(0,60))+'.'},
 {t:'Below zero and bright',f:H=>{if(!/\ntemp -5\.75 C/.test(H.ser))return (/\ntemp 250\.25 C/.test(H.ser)?'-5.75 C comes out as 250.25 C: register 0x11 is signed, use (int8_t).':'At 2.5 s it is -5.75 C; the output never says "temp -5.75 C".');
   return /light 12000 lx\n/.test(H.ser)||'At 2.5 s the light is 12000 lx; the output never says "light 12000 lx".'}},
 {t:'A missing sensor is reported, and the station goes on',f:H=>{if(/temp -5\.75 C, light sensor missing\n/.test(H.ser))return true;const t=H.serAt('light 12000 lx\n');
   if(t&&!/\ntemp /.test(H.ser.slice(H.ser.indexOf('light 12000 lx')+15)))return 'After the light sensor was unplugged (3 to 4 s) the station printed nothing more: a NACK (AF in SR1) must end the transfer with STOP and return an error.';
   return 'With the light sensor unplugged the line should be "temp -5.75 C, light sensor missing".'}},
 {t:'The sensor is set up again when it comes back',f:H=>{if(/light 80 lx\n/.test(H.ser))return true;return /light 0 lx\n/.test(H.ser)?'After it came back the sensor reads 0: it forgot its settings while unplugged. Send 0x10 again, and skip its reading for that second ("sensor starting").':'After 4 s the light is 80 lx; the output never says "light 80 lx".'}}]}));

// 18. Colour bars on a TFT display: SPI1 (SCK PA5, MOSI PA7), CS PA4, DC PA3, RST PA2
prDefine('pr-tft',['bluepill'],()=>({
 pins:[['SPI1 SCK, MOSI','PA5, PA7'],['CS, DC, RST','PA4, PA3, PA2']],
 text:'A 1.8" ST7735 colour display (128 × 160 pixels) is on SPI1: SCK on PA5, MOSI on PA7, chip select on PA4, DC on PA3 (LOW = a command byte, HIGH = data) and RST on PA2. Start the display and fill it with eight vertical colour bars, 16 pixels wide and the full 160 pixels high, from left to right: white, yellow, cyan, green, magenta, red, blue, black. Pixels are 16 bit (RGB565), high byte first.',
 steps:['Clock GPIOA and SPI1. PA5 and PA7 are alternate-function push-pull outputs; CS, DC and RST are ordinary outputs, HIGH.','SPI1 as master, 8-bit frames, SPI mode 0, SCK = 8 MHz / 2: <code>CR1</code> = MSTR | SSM | SSI | SPE (BR = 000).','Reset the display: RST LOW for 10 ms, then HIGH and wait 120 ms. Pull CS LOW. Send SLPOUT (0x11) and wait 120 ms; COLMOD (0x3A) with 0x05; then DISPON (0x29).','For each bar: CASET (0x2A) with the first and last column, RASET (0x2B) with rows 0 to 159, RAMWR (0x2C), then 16 × 160 pixels of its colour.'],
 hints:['DC must not change while a byte is still being sent: wait until <code>SR</code> bit 7 (BSY) is 0 before you switch it. TXE alone only says the buffer is free.','With SSM = 1 the chip ignores the NSS pin; SSI = 1 keeps it from thinking another master took the bus (MODF).','After power-up the ST7735 uses 18-bit pixels (3 bytes each): without COLMOD = 0x05, every colour comes out wrong.','The colours in RGB565: white 0xFFFF, yellow 0xFFE0, cyan 0x07FF, green 0x07E0, magenta 0xF81F, red 0xF800, blue 0x001F, black 0x0000.'],
 circuit:{parts:[{id:'tft1',type:'tft7735',x:620,y:300,attrs:{board:'bare 3.3 V'}}],wires:[['tft1:VCC','bluepill:3V3.2','red'],['tft1:LED','bluepill:3V3.2','red'],['tft1:GND','bluepill:GND.3','black'],
  ['tft1:SCK','bluepill:PA5','yellow'],['tft1:MOSI','bluepill:PA7','green'],['tft1:CS','bluepill:PA4','blue'],['tft1:DC','bluepill:PA3','orange'],['tft1:RST','bluepill:PA2','purple']]},
 run:{tmax:2.0,spi:()=>[pbST7735(0,{cs:'PA4',dc:'PA3',rst:'PA2'})]},
 starter:`#include <stdint.h>
#include "stm32f1.h"

/* ST7735 TFT (128 x 160) on SPI1: SCK PA5, MOSI PA7, CS PA4, DC PA3 (0 = command), RST PA2. 8 MHz HSI. */
#define RST (1u << 2)
#define DC  (1u << 3)
#define CS  (1u << 4)

static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }
static void wait(uint32_t t) { uint32_t e = ms + t; while (ms < e) { } }

/* TODO 2: tx(byte) sends one byte; cmd(c) sends a command byte with DC LOW (only change DC when SPI1 is not busy);
           tx16(v) sends v high byte first; fill(x, y, w, h, colour) draws a rectangle */

int main(void) {
    SysTick->LOAD = 8000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_SPI1EN;
    /* TODO 1: CS, DC, RST outputs HIGH; PA5 and PA7 alternate function; SPI1 master, mode 0, 8 bit, enabled */

    /* TODO 3: hardware reset, CS LOW, SLPOUT + 120 ms, COLMOD 0x05, DISPON */

    static const uint16_t bars[8] = { 0xFFFF, 0xFFE0, 0x07FF, 0x07E0, 0xF81F, 0xF800, 0x001F, 0x0000 };
    /* TODO 4: the eight bars */
    (void)bars;
    for (;;) { }
}
`,checks:[
 {t:'SPI1 on PA5 and PA7, master, enabled',f:H=>{const c=H.reg(0x40010800);for(const [p,sh] of [['PA5',20],['PA7',28]]){const n=(c>>>sh)&15;if(n!==0x9&&n!==0xA&&n!==0xB)return p+' is set to 0x'+n.toString(16)+': SPI1 needs it as an alternate-function push-pull output (GPIO_AF_PP_2MHZ, 0xA).'}
   const r=H.reg(0x40013000);if(!(r&4))return 'SPI1 is not a master: set CR1 bit 2 (MSTR).';if(!(r&0x40))return 'SPI1 is not enabled: set CR1 bit 6 (SPE).';return true}},
 {t:'The display is reset and woken up',f:H=>{const d=H.spiDev[0],L=d.log;if(!L.some(x=>x[1]==='reset'))return 'The display was never reset: RST LOW for 10 ms, then HIGH.';
   const so=L.find(x=>x[1]===0x11);if(!so)return 'SLPOUT (0x11) never reached the display as a command: DC must be LOW (and CS LOW) while its last bit is sent. Wait until SPI1 is idle (SR bit 7, BSY = 0) before you change DC.';
   const on=L.find(x=>x[1]===0x29);if(!on)return 'DISPON (0x29) was never sent: the display stays dark.';return on[0]-so[0]>=0.119||'DISPON came only '+((on[0]-so[0])*1000).toFixed(0)+' ms after SLPOUT: wait 120 ms after SLPOUT.'}},
 {t:'16-bit pixels',f:H=>{const d=H.spiDev[0];return d.colmod===0x05||'COLMOD is 0x'+d.colmod.toString(16).toUpperCase().padStart(2,'0')+(d.colmod===6?' (the power-up value, 18 bit)':'')+': send 0x3A with 0x05 for 16-bit pixels.'}},
 {t:'The whole screen is drawn',f:H=>{const d=H.spiDev[0];let n=0;for(let i=0;i<d.wr.length;i++)if(!d.wr[i])n++;if(!n)return true;
   let x=-1,y=-1;for(let i=0;i<d.wr.length;i++)if(!d.wr[i]){x=i%128;y=(i/128)|0;break}return n+' pixels were never written, the first at x '+x+', y '+y+': each bar is 16 columns by rows 0 to 159.'}},
 {t:'Eight bars in the right colours',f:H=>{const d=H.spiDev[0];for(let k=0;k<8;k++)for(const [x,y] of [[k*16,0],[k*16+8,80],[k*16+15,159]]){const v=d.fb[y*128+x];if(!d.wr[y*128+x])return 'Nothing was drawn at x '+x+', y '+y+' (bar '+(k+1)+').';if(v!==PB_BARS[k][0])
   return 'At x '+x+', y '+y+' the colour is '+pbHex(v)+'; bar '+(k+1)+' should be '+PB_BARS[k][1]+' ('+pbHex(PB_BARS[k][0])+')'+(d.colmod!==5?': without COLMOD 0x05 the bytes are read as 18-bit pixels.':(v===((PB_BARS[k][0]>>8)|((PB_BARS[k][0]&255)<<8))?': send the high byte first.':'.'))}return true}}]}));

// 20. Watchdog-protected tank controller: level pot on PA1 (ADC1_IN1), pump relay on PB0, alarm LED on PA5; IWDG 0.5 s
prDefine('pr-process',['bluepill'],()=>({
 pins:[['Level sensor','PA1 (ADC1_IN1)'],['Pump relay','PB0 (HIGH = on)'],['Alarm LED','PA5'],['Serial','PA9 / PA10 (USART1), 115200 baud']],
 text:'Control the level of a tank. The level sensor is the potentiometer on PA1 (ADC1 channel 1): 0 to 4095 is 0 to 100 %. The pump is switched by a relay on PB0 (HIGH = on); the alarm LED is on PA5. Rules: the pump goes on below 40 % and off above 60 %, and keeps its state in between. Above 90 % is HIGH LEVEL: pump off, alarm LED on. A reading below 40 or above 4055 counts is a broken sensor wire, SENSOR FAULT: pump off, alarm LED on. Every 0.5 s print a status line. A 0.5 s independent watchdog (IWDG) must restart a hung program: typing <code>hang</code> (already in the starter) makes it hang, and after the restart the program prints <code>restarted by the watchdog</code> and controls the pump again.',
 steps:['Make PB0 and PA5 outputs, LOW first, so the pump cannot start while the program starts.','Each pass: read the level, decide fault, high level, and the pump state with the 40 % / 60 % band; drive the pump and the alarm LED.','Every 0.5 s print <code>level N %, pump ON</code> (or <code>off</code>), with <code>, HIGH LEVEL</code> or <code>, SENSOR FAULT</code> when they apply; for a fault print <code>--</code> instead of the level.','At start read <code>RCC-&gt;CSR</code> and clear its flags (RMVF): print <code>restarted by the watchdog</code> after an IWDG reset (bit 29), <code>level controller</code> otherwise. Then start the IWDG for 0.5 s and reload it once per pass.'],
 hints:['level = count × 100 / 4095 in whole percent.','Keep the pump state in a variable that only changes below 40 % or above 60 %: that is the band.','Check the fault and the high level first: they switch the pump off whatever the level rule says.','The LSI is 40 kHz: PR = 3 (divide by 32) and RLR = 624 give (624 + 1) / 1250 = 0.5 s.'],
 expect:'level controller\nlevel 20 %, pump ON\nlevel 20 %, pump ON\nlevel 50 %, pump ON\n...',
 circuit:{parts:[{id:'pot1',type:'pot',x:600,y:200,attrs:{}},{id:'rly1',type:'relay',x:640,y:400,attrs:{trigger:'high',coil:'5V'}},{id:'psu1',type:'psu5',x:880,y:560,attrs:{}},{id:'led1',type:'led',x:860,y:380,attrs:{color:'yellow'}},{id:'res1',type:'res',x:860,y:480,attrs:{value:'220'}},{id:'led2',type:'led',x:760,y:200,attrs:{color:'red'}}],
  wires:[['pot1:SIG','bluepill:PA1','orange'],['pot1:VCC','bluepill:3V3.2','red'],['pot1:GND','bluepill:GND.3','black'],['psu1:5V','rly1:VCC','red'],['psu1:GND','bluepill:GND.3','black'],['rly1:GND','bluepill:GND.3','black'],['rly1:IN','bluepill:PB0','orange'],['rly1:COM','psu1:5V','red'],['rly1:NO','led1:A','green'],['led1:C','res1:1','green'],['res1:2','bluepill:GND.2','black'],['led2:A','bluepill:PA5','green'],['led2:C','bluepill:GND.3','black']]},
 run:{tmax:9.2,analog:{1:t=>pbTank(t)},type:[[8.0,'hang']]},
 starter:`#include <stdint.h>
#include "stm32f1.h"

/* A tank level controller. Level sensor: the potentiometer on PA1 (ADC1 channel 1). Pump: relay on PB0 (HIGH = on).
   Alarm LED on PA5. USART1 (PA9 / PA10) at 115200 baud. Typing "hang" makes the program hang. 8 MHz HSI. */
#define PUMP  (1u << 0)
#define ALARM (1u << 5)

static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }

static void putc_(char c) { while (!(USART1->SR & 0x80)); USART1->DR = c; }
static void puts_(const char *s) { while (*s) putc_(*s++); }
static void put_uint(uint32_t v) { char b[10]; int k = 0; do { b[k++] = '0' + v % 10; v /= 10; } while (v); while (k) putc_(b[--k]); }
static volatile uint32_t hang_req;          /* "hang" typed: the receive interrupt catches it (no FIFO here) */
void USART1_IRQHandler(void) {
    static uint32_t match;
    char ch = USART1->DR;
    match = ch == "hang"[match] ? match + 1 : ch == 'h';
    if (match == 4) hang_req = 1;
}
static uint32_t adc_level(void) {               /* ADC1 channel 1: 0 to 4095 */
    ADC1->CR2 |= ADC_CR2_ADON;                  /* ADON again: one conversion */
    while (!(ADC1->SR & ADC_SR_EOC)) { }
    return ADC1->DR & 0xFFF;
}

int main(void) {
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_IOPBEN | RCC_APB2ENR_USART1EN | RCC_APB2ENR_ADC1EN;
    gpio_cfg(GPIOA, 9, GPIO_AF_PP_2MHZ); USART1->BRR = 69; USART1->CR1 = (1u << 13) | (1u << 5) | (1u << 3) | (1u << 2); NVIC_EnableIRQ(USART1_IRQn);
    gpio_cfg(GPIOA, 1, GPIO_ANALOG);
    ADC1->SMPR2 = 7u << 3; ADC1->SQR3 = 1;      /* channel 1, the longest sample time */
    ADC1->CR2 = ADC_CR2_ADON;                   /* wake the ADC up */
    SysTick->LOAD = 8000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;

    /* TODO 1: the pump and alarm pins: LOW, then outputs */
    /* TODO 2: RCC->CSR: "restarted by the watchdog" or "level controller", clear the flags; the 0.5 s IWDG */
    puts_("level controller\\r\\n");

    for (;;) {
        uint32_t c = adc_level();
        put_uint(c);                            /* TODO 3: the rules, the outputs, a status line every 0.5 s */
        puts_("\\r\\n");
        if (hang_req) { puts_("hanging\\r\\n"); for (;;) { } }   /* "hang" makes the program hang: a test of the watchdog */
        /* TODO 4: reload the watchdog */
    }
}
`,checks:[
 {t:'The pump and the alarm LED are outputs',f:H=>prOut(H,['PB0','PA5'])},
 {t:'The pump goes on below 40 %',f:H=>H.levelAt('PB0',0.8)===1||'At 20 % (0 to 1 s) the pump on PB0 is off: switch it on below 40 %.'},
 {t:'The band: on below 40 %, off above 60 %',f:H=>{if(H.levelAt('PB0',1.8)!==1)return 'At 50 % after 20 % the pump went off: between 40 and 60 % it must keep its state.';
   if(H.levelAt('PB0',2.8)!==0)return 'At 70 % the pump is still on: switch it off above 60 %.';return H.levelAt('PB0',3.8)===0||'At 50 % after 70 % the pump went back on: between 40 and 60 % it must keep its state.'}},
 {t:'HIGH LEVEL: pump off, alarm on',f:H=>{if(H.levelAt('PB0',4.8)!==0)return 'At 95 % the pump is on.';if(H.levelAt('PA5',4.8)!==1)return 'At 95 % the alarm LED on PA5 is off.';
   return /level 95 %, pump off, HIGH LEVEL\n/.test(H.ser)||'At 95 % the status line should be "level 95 %, pump off, HIGH LEVEL".'}},
 {t:'Back to normal: the alarm clears',f:H=>(H.levelAt('PA5',5.8)===0&&H.levelAt('PB0',5.8)===1)||'At 30 % after the high level the alarm should be off and the pump on.'},
 {t:'SENSOR FAULT: pump off, alarm on',f:H=>{if(H.levelAt('PB0',6.8)!==0)return 'With the sensor wire broken (reading 0) the pump is on: a reading below 40 counts is a fault, pump off.';if(H.levelAt('PA5',6.8)!==1)return 'With the sensor wire broken the alarm LED is off.';
   return /level --, pump off, SENSOR FAULT\n/.test(H.ser)||'With the wire broken the status line should be "level --, pump off, SENSOR FAULT".'}},
 {t:'A status line every 0.5 s',f:H=>{const a=H.serAt('level 20 %, pump ON\n');if(!a)return 'There is no line "level 20 %, pump ON" in the first second.';
   const n=(H.ser.match(/\nlevel /g)||[]).length;return (n>=14&&n<=20)||'There are '+n+' status lines in '+H.tEnd.toFixed(1)+' s: print one every 0.5 s.'}},
 {t:'The watchdog restarts the hung program',f:H=>{const h=H.serAt('hanging\n');if(!h)return 'Typing "hang" at 8.0 s did not make the program hang: keep the starter\'s hang code.';
   if(!H.diag(/independent watchdog was not reloaded/))return 'The program hung at 8.0 s and nothing restarted it: a 0.5 s IWDG, reloaded only in the main loop.';
   const r=H.serAt('restarted by the watchdog\n');if(!r)return 'After the watchdog reset the program should print "restarted by the watchdog" (RCC->CSR bit 29, IWDGRSTF).';
   if(r-h<0.4||r-h>0.65)return 'The restart came '+((r-h)*1000).toFixed(0)+' ms after the hang: the time-out should be 0.5 s (PR = 3, RLR = 624).';
   return H.levelAt('PB0',9.1)===1||'After the restart the pump does not come back on at 30 %.'}},
 {t:'No reset while the program works',f:H=>{const s=H.ser,i=s.indexOf('hanging');return !/restarted/.test(i<0?s:s.slice(0,i))||'The chip was reset before the hang: the time-out is too short, or the loop does not reload the watchdog.'}}]}));

// ---------- the Blue Pill course's labs and module tests are these practice problems: the same text, circuit, starter and checks, but
// marked as a lesson of the course (passing every check marks the lesson done, like the LPC1768 course's labs)
const BP_COURSE={slug:'stm32-blue-pill',title:'STM32 Blue Pill from the registers up',url:'/courses/stm32-blue-pill/'};
function prCourseLab(id,from,lesson,module,title,kind){const S=PROBLEMS[from],P=Object.assign({},S,{title,course:BP_COURSE,lesson,url:BP_COURSE.url+module+'/'+lesson.replace('.','-')+'/',
  tags:[kind,'Blue Pill',S.practice.topic],sol:S.sol||from,alias:from});delete P.practice;PROBLEMS[id]=P}
[['bp-2-6','pr-count-presses','2.6','gpio-inputs','Count button presses','Module test'],['bp-4-4','pr-systick','4.4','systick','A millisecond clock','Lab'],
 ['bp-5-6','pr-button-irq','5.6','interrupts','Toggle the LED from an interrupt','Lab'],['bp-5-7','pr-traffic','5.7','interrupts','Interrupt-driven pedestrian crossing','Module test'],
 ['bp-6-8','pr-timer-blink','6.8','timers','Blink from a timer interrupt','Lab'],['bp-6-9','pr-sonar','6.9','timers','Ultrasonic distance meter','Module test'],
 ['bp-7-5','pr-pwm-led','7.5','pwm','Dim an LED','Lab'],['bp-7-7','pr-servo','7.7','pwm','Servo sweep','Module test'],['bp-8-9','pr-pot','8.9','adc','Read a potentiometer','Lab'],
 ['bp-9-8','pr-cli','9.8','usart','A command line','Module test'],['bp-10-8','pr-weather','10.8','i2c','Weather station','Module test'],['bp-11-7','pr-tft','11.7','spi','TFT colour bars','Module test'],
 ['bp-13-7','pr-hang','13.7','rtc-power','Recover from a hang','Module test'],['bp-15-5','pr-process','15.5','projects','Final test: watchdog-protected tank controller','Final test']]
 .forEach(([id,base,n,mod,t,k])=>prCourseLab(id,base+'--bluepill',n,mod,t,k));

// the boards each problem can be solved on (keep this at the very end of the file: every prDefine must come before it)
for(const m of PRACTICE_META){m.boards=Object.keys(PRB).filter(b=>PROBLEMS[m.id+'--'+b]);for(const b of m.boards)PROBLEMS[m.id+'--'+b].practice.boards=m.boards}
