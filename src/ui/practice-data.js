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
 {id:'pr-process',n:20,title:'Watchdog-protected tank controller',topic:'Watchdog and power',diff:'Hard'},
 {id:'pr-eeprom',n:21,title:'Save a message in an I2C EEPROM',topic:'I2C',diff:'Hard'},
 {id:'pr-flash-log',n:22,title:'Rewrite a record in SPI flash',topic:'SPI',diff:'Hard'},
 {id:'pr-encoder',n:23,title:'A volume knob from a bouncing rotary encoder',topic:'Interrupts',diff:'Medium'},
 {id:'pr-c-popcount',n:24,title:'Count the set bits',topic:'Bits and bytes',diff:'Easy'},
 {id:'pr-c-pow2',n:25,title:'Is it a power of two?',topic:'Bits and bytes',diff:'Easy'},
 {id:'pr-c-bitops',n:26,title:'Set, clear, toggle and test a bit',topic:'Bits and bytes',diff:'Easy'},
 {id:'pr-c-swap32',n:27,title:'Swap the byte order (endianness)',topic:'Bits and bytes',diff:'Easy'},
 {id:'pr-c-revbits',n:28,title:'Reverse the bits of a word',topic:'Bits and bytes',diff:'Easy'},
 {id:'pr-c-nibbles',n:29,title:'Swap the nibbles of a byte',topic:'Bits and bytes',diff:'Easy'},
 {id:'pr-c-atoi',n:30,title:'Text to a number (atoi)',topic:'Strings and parsing',diff:'Easy'},
 {id:'pr-c-itoa',n:31,title:'A number to text (itoa)',topic:'Strings and parsing',diff:'Easy'},
 {id:'pr-c-strrev',n:32,title:'Reverse a string in place',topic:'Strings and parsing',diff:'Easy'},
 {id:'pr-c-palindrome',n:33,title:'Is it a palindrome?',topic:'Strings and parsing',diff:'Easy'},
 {id:'pr-c-bitfield',n:34,title:'Read and write a register bit field',topic:'Bits and bytes',diff:'Medium'},
 {id:'pr-c-bcd',n:35,title:'Binary to BCD and back',topic:'Bits and bytes',diff:'Medium'},
 {id:'pr-c-ringbuf',n:36,title:'A ring buffer (circular FIFO)',topic:'Data structures',diff:'Medium'},
 {id:'pr-c-crc8',n:37,title:'CRC-8 of a message',topic:'Checksums and framing',diff:'Medium'},
 {id:'pr-c-crc16',n:38,title:'CRC-16 of a Modbus frame',topic:'Checksums and framing',diff:'Medium'},
 {id:'pr-c-debounce',n:39,title:'Debounce a switch in software',topic:'Algorithms and control',diff:'Medium'},
 {id:'pr-c-movavg',n:40,title:'A moving average of 4 samples',topic:'Algorithms and control',diff:'Medium'},
 {id:'pr-c-isqrt',n:41,title:'Integer square root',topic:'Algorithms and control',diff:'Medium'},
 {id:'pr-c-cmdparse',n:42,title:'Parse commands from a terminal',topic:'Strings and parsing',diff:'Medium'},
 {id:'pr-c-q15',n:43,title:'Fixed-point multiply (Q15)',topic:'Algorithms and control',diff:'Medium'},
 {id:'pr-c-fsm',n:44,title:'A traffic-light state machine',topic:'Algorithms and control',diff:'Medium'},
 {id:'pr-c-slip',n:45,title:'Frame a packet with SLIP',topic:'Checksums and framing',diff:'Hard'},
 {id:'pr-c-printf',n:46,title:'A small sprintf',topic:'Strings and parsing',diff:'Hard'},
 {id:'pr-c-pid',n:47,title:'One step of a PID controller in integers',topic:'Algorithms and control',diff:'Hard'},
 {id:'pr-c-pool',n:48,title:'A fixed-block memory pool',topic:'Data structures',diff:'Hard'},
 {id:'pr-running-light',n:49,title:'A running light on four LEDs',topic:'GPIO',diff:'Easy'},
 {id:'pr-sos',n:50,title:'SOS in Morse code',topic:'GPIO',diff:'Easy'},
 {id:'pr-rgb',n:51,title:'Mix a colour on an RGB LED',topic:'PWM',diff:'Easy'},
 {id:'pr-tone',n:52,title:'A 300 ms beep',topic:'PWM',diff:'Easy'},
 {id:'pr-heartbeat',n:53,title:'A heartbeat LED',topic:'Timers',diff:'Easy'},
 {id:'pr-adc-avg',n:54,title:'Average a noisy ADC input',topic:'ADC and DAC',diff:'Easy'},
 {id:'pr-pot-led',n:55,title:'A knob sets the LED brightness',topic:'ADC and DAC',diff:'Easy'},
 {id:'pr-isr-count',n:56,title:'Count presses in an interrupt (volatile)',topic:'Interrupts',diff:'Easy'},
 {id:'pr-hexdump',n:57,title:'A hex dump of the flash',topic:'UART',diff:'Easy'},
 {id:'pr-lux',n:58,title:'Read a light sensor on I2C',topic:'I2C',diff:'Easy'},
 {id:'pr-long-press',n:59,title:'Short press and long press',topic:'GPIO',diff:'Medium'},
 {id:'pr-stopwatch',n:60,title:'A stopwatch on a button',topic:'Timers',diff:'Medium'},
 {id:'pr-freq-meter',n:61,title:'Measure a frequency with input capture',topic:'Timers',diff:'Medium'},
 {id:'pr-oneshot',n:62,title:'An exact 2 ms pulse from a timer',topic:'Timers',diff:'Medium'},
 {id:'pr-breathe',n:63,title:'A breathing LED',topic:'PWM',diff:'Medium'},
 {id:'pr-hysteresis',n:64,title:'A thermostat with hysteresis',topic:'ADC and DAC',diff:'Medium'},
 {id:'pr-i2c-scan',n:65,title:'Scan the I2C bus',topic:'I2C',diff:'Medium'},
 {id:'pr-rtc',n:66,title:'Set and read a real-time clock (BCD)',topic:'I2C',diff:'Medium'},
 {id:'pr-595',n:67,title:'A binary counter on a 74HC595',topic:'SPI',diff:'Medium'},
 {id:'pr-uart-rx-irq',n:68,title:'Receive by interrupt into a ring buffer',topic:'UART',diff:'Medium'},
 {id:'pr-adc-scan',n:69,title:'Read three ADC channels',topic:'ADC and DAC',diff:'Medium'},
 {id:'pr-modbus',n:70,title:'A Modbus RTU slave',topic:'UART',diff:'Hard'},
 {id:'pr-irq-priority',n:71,title:'Interrupt priorities',topic:'Interrupts',diff:'Hard'},
 {id:'pr-uart-dma',n:72,title:'Send over the UART by DMA',topic:'UART',diff:'Hard'},
 {id:'pr-scheduler',n:73,title:'A cooperative task scheduler',topic:'Timers',diff:'Hard'}];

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

// ---------- 21. Save a message in an I2C EEPROM (both boards): page writes, the page boundary, ACK polling, a random + sequential read
// The EEPROM is the AT24Cxx engine of the parts (at24.js): 32-byte pages that wrap, a 5 ms write cycle during which it does not answer.
const PR_EE_MSG='PinForge: this line lives in the EEPROM.';
function prEeprom(bus){const spec={size:4096,aw:2,page:32},mem=new Uint8Array(4096).fill(0xFF),ee=eeNew(),d={bus,addr:0x50,mem,writes:[],reads:[]};
 d.present=t=>t>=ee.busy;   // busy writing: no ACK to its address (the runner logs it as not answered)
 d.start=(rw,t)=>{const ok=eeStart(ee,mem,spec,rw,t);if(ok&&rw)d.reads.push({t,at:ee.ptr,n:0});return ok};
 d.write=b=>eeWrite(ee,mem,spec,b);
 d.read=()=>{const r=d.reads[d.reads.length-1];if(r)r.n++;return eeRead(ee,mem,spec)};
 d.stop=t=>{const w=ee.mode=='w'&&ee.awLeft==0&&ee.buf.length?{t,at:ee.pg+ee.off,n:ee.buf.length}:null;eeStop(ee,mem,spec,t);if(w){w.end=ee.busy;d.writes.push(w)}};
 return d}
const PR_EE_STARTER={bluepill:"#include <stdint.h>\n#include \"stm32f1.h\"\n\n/* A 24C32 EEPROM (4 KB, 32-byte pages, I2C address 0x50) on I2C1: SCL PB6, SDA PB7, 100 kHz.\n   USART1 (PA9) at 115200 baud. 8 MHz HSI. The I2C functions below are done: the EEPROM part is yours. */\nstatic volatile uint32_t ms;\nvoid SysTick_Handler(void) { ms++; }\nstatic void putc_(char c) { while (!(USART1->SR & 0x80)); USART1->DR = c; }\nstatic void puts_(const char *s) { while (*s) putc_(*s++); }\n\nstatic int i2c_wait(uint32_t flag) {             /* 0 = the flag came, 1 = NACK (AF), -1 = time-out */\n    uint32_t t = ms;\n    while (!(I2C1->SR1 & flag)) { if (I2C1->SR1 & I2C_SR1_AF) return 1; if (ms - t > 5) return -1; }\n    return 0;\n}\nstatic int i2c_end(int err) {                    /* STOP (and clear AF after a NACK), then wait for the bus */\n    I2C1->SR1 &= ~I2C_SR1_AF; I2C1->CR1 |= I2C_CR1_STOP;\n    uint32_t t = ms; while ((I2C1->CR1 & I2C_CR1_STOP) && ms - t < 2) { }\n    return err;\n}\nstatic int i2c_addr(uint8_t a) {                 /* START and an address byte: 0, 1 (no ACK) or -1 */\n    I2C1->CR1 |= I2C_CR1_START; if (i2c_wait(I2C_SR1_SB)) return -1;\n    I2C1->DR = a; int e = i2c_wait(I2C_SR1_ADDR); if (e) return e;\n    (void)I2C1->SR2; return 0;                   /* SR1 then SR2 clears ADDR */\n}\n/* START, address + W, n bytes (n may be 0), STOP.\n   0 = done, 1 = the address got no ACK (the chip is busy or absent), 2 = a data byte got no ACK, -1 = time-out */\nstatic int i2c_write(uint8_t addr, const uint8_t *w, int n) {\n    int e = i2c_addr(addr << 1); if (e) return i2c_end(e);\n    for (int i = 0; i < n; i++) { if ((e = i2c_wait(I2C_SR1_TXE))) return i2c_end(e > 0 ? 2 : -1); I2C1->DR = w[i]; }\n    if (n && (e = i2c_wait(I2C_SR1_BTF))) return i2c_end(e > 0 ? 2 : -1);\n    return i2c_end(0);\n}\n/* write nw bytes, repeated START, read nr bytes (nr = 1 or 3 and more), STOP. Same results as i2c_write. */\nstatic int i2c_write_read(uint8_t addr, const uint8_t *w, int nw, uint8_t *r, int nr) {\n    int e = i2c_addr(addr << 1); if (e) return i2c_end(e);\n    for (int i = 0; i < nw; i++) { if ((e = i2c_wait(I2C_SR1_TXE))) return i2c_end(e > 0 ? 2 : -1); I2C1->DR = w[i]; }\n    if ((e = i2c_wait(I2C_SR1_BTF))) return i2c_end(e > 0 ? 2 : -1);\n    I2C1->CR1 |= I2C_CR1_ACK;\n    if ((e = i2c_addr((addr << 1) | 1))) return i2c_end(e);\n    if (nr == 1) {                               /* one byte: NACK it and ask for STOP before it comes */\n        I2C1->CR1 &= ~I2C_CR1_ACK; I2C1->CR1 |= I2C_CR1_STOP;\n        if (i2c_wait(I2C_SR1_RXNE)) return -1; r[0] = I2C1->DR; return 0;\n    }\n    for (int i = 0; i < nr - 3; i++) { if (i2c_wait(I2C_SR1_RXNE)) return i2c_end(-1); r[i] = I2C1->DR; }\n    if (i2c_wait(I2C_SR1_BTF)) return i2c_end(-1);          /* the last three (RM0008, master receiver, N > 2) */\n    I2C1->CR1 &= ~I2C_CR1_ACK; r[nr - 3] = I2C1->DR;\n    if (i2c_wait(I2C_SR1_BTF)) return i2c_end(-1);\n    I2C1->CR1 |= I2C_CR1_STOP; r[nr - 2] = I2C1->DR;\n    if (i2c_wait(I2C_SR1_RXNE)) return -1; r[nr - 1] = I2C1->DR;\n    uint32_t t = ms; while ((I2C1->CR1 & I2C_CR1_STOP) && ms - t < 2) { }\n    return 0;\n}\n\n#define EE 0x50\n/* TODO 1: int ee_ready(void): ACK polling. While the EEPROM writes a page (up to 5 ms) it does not answer its address:\n           call i2c_write(EE, 0, 0) until it returns 0; give up (return -1) after 20 ms or on any other error */\n/* TODO 2: int ee_write(uint16_t mem, const uint8_t *d, int n): send [address high, address low, data...] page by page.\n           A page is 32 bytes (0x0000-0x001F, 0x0020-0x003F, ...) and one write must stay inside its page. Call ee_ready() first. */\n/* TODO 3: int ee_read(uint16_t mem, uint8_t *d, int n): ee_ready(), then i2c_write_read(EE, two address bytes, 2, d, n) */\n\nstatic const char MSG[41] = \"PinForge: this line lives in the EEPROM.\";   /* 40 characters */\n\nint main(void) {\n    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_IOPBEN | RCC_APB2ENR_USART1EN;\n    RCC->APB1ENR |= RCC_APB1ENR_I2C1EN;\n    gpio_cfg(GPIOA, 9, GPIO_AF_PP_2MHZ); USART1->BRR = 69; USART1->CR1 = (1u << 13) | (1u << 3);\n    SysTick->LOAD = 8000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;\n    gpio_cfg(GPIOB, 6, GPIO_AF_OD_2MHZ); gpio_cfg(GPIOB, 7, GPIO_AF_OD_2MHZ);\n    I2C1->CR2 = 8; I2C1->CCR = 40; I2C1->TRISE = 9; I2C1->CR1 = I2C_CR1_PE;   /* 100 kHz from PCLK1 = 8 MHz */\n\n    /* TODO 4: write the 40 characters of MSG at 0x0010, read 40 bytes back from 0x0010, print them and \"\\r\\n\",\n               then \"verify ok\\r\\n\" if they match MSG, else \"verify failed\\r\\n\" */\n    for (;;) { }\n}\n",lpc1768:"#include <stdint.h>\n#include \"lpc17xx.h\"\n\n/* A 24C32 EEPROM (4 KB, 32-byte pages, I2C address 0x50) on I2C2: SDA P0.10, SCL P0.11, 100 kHz.\n   UART0 (P0.2) at 9600 baud. CCLK = 4 MHz, PCLK = 1 MHz. The I2C functions below are done: the EEPROM part is yours. */\n#define I2C LPC_I2C2\nstatic volatile uint32_t ms;\nvoid SysTick_Handler(void) { ms++; }\nstatic void putc_(char c) { while (!(LPC_UART0->LSR & LSR_THRE)); LPC_UART0->THR = c; }\nstatic void puts_(const char *s) { while (*s) putc_(*s++); }\n\nstatic uint32_t wait_si(void) { uint32_t t = ms; while (!(I2C->I2CONSET & I2C_SI)) if (ms - t > 5) return 0xFFFF; return I2C->I2STAT; }\nstatic uint32_t next(uint32_t clr) { I2C->I2CONCLR = clr; return wait_si(); }\nstatic int end(int err) {                        /* STOP, then wait for the bus */\n    I2C->I2CONCLR = I2C_STA; I2C->I2CONSET = I2C_STO; I2C->I2CONCLR = I2C_SI;\n    uint32_t t = ms; while ((I2C->I2CONSET & I2C_STO) && ms - t < 2) { }\n    return err;\n}\n/* START, address + W, n bytes (n may be 0), STOP.\n   0 = done, 1 = the address got no ACK (the chip is busy or absent), 2 = a data byte got no ACK, -1 = time-out */\nstatic int i2c_write(uint8_t addr, const uint8_t *w, int n) {\n    I2C->I2CONSET = I2C_STA; if (wait_si() != 0x08) return end(-1);\n    I2C->I2DAT = addr << 1; uint32_t s = next(I2C_STA | I2C_SI);\n    if (s == 0x20) return end(1); if (s != 0x18) return end(-1);\n    for (int i = 0; i < n; i++) { I2C->I2DAT = w[i]; s = next(I2C_SI); if (s == 0x30) return end(2); if (s != 0x28) return end(-1); }\n    return end(0);\n}\n/* write nw bytes, repeated START, read nr bytes, STOP. Same results as i2c_write. */\nstatic int i2c_write_read(uint8_t addr, const uint8_t *w, int nw, uint8_t *r, int nr) {\n    I2C->I2CONSET = I2C_STA; if (wait_si() != 0x08) return end(-1);\n    I2C->I2DAT = addr << 1; uint32_t s = next(I2C_STA | I2C_SI);\n    if (s == 0x20) return end(1); if (s != 0x18) return end(-1);\n    for (int i = 0; i < nw; i++) { I2C->I2DAT = w[i]; s = next(I2C_SI); if (s == 0x30) return end(2); if (s != 0x28) return end(-1); }\n    I2C->I2CONSET = I2C_STA; I2C->I2CONCLR = I2C_SI; if (wait_si() != 0x10) return end(-1);\n    I2C->I2DAT = (addr << 1) | 1; s = next(I2C_STA | I2C_SI);\n    if (s == 0x48) return end(1); if (s != 0x40) return end(-1);\n    for (int i = 0; i < nr; i++) {\n        if (i < nr - 1) I2C->I2CONSET = I2C_AA; else I2C->I2CONCLR = I2C_AA;   /* ACK all but the last byte */\n        if (next(I2C_SI) != (i < nr - 1 ? 0x50u : 0x58u)) return end(-1);\n        r[i] = I2C->I2DAT;\n    }\n    return end(0);\n}\n\n#define EE 0x50\n/* TODO 1: int ee_ready(void): ACK polling. While the EEPROM writes a page (up to 5 ms) it does not answer its address:\n           call i2c_write(EE, 0, 0) until it returns 0; give up (return -1) after 20 ms or on any other error */\n/* TODO 2: int ee_write(uint16_t mem, const uint8_t *d, int n): send [address high, address low, data...] page by page.\n           A page is 32 bytes (0x0000-0x001F, 0x0020-0x003F, ...) and one write must stay inside its page. Call ee_ready() first. */\n/* TODO 3: int ee_read(uint16_t mem, uint8_t *d, int n): ee_ready(), then i2c_write_read(EE, two address bytes, 2, d, n) */\n\nstatic const char MSG[41] = \"PinForge: this line lives in the EEPROM.\";   /* 40 characters */\n\nint main(void) {\n    LPC_PINCON->PINSEL0 = (LPC_PINCON->PINSEL0 & ~(0xFu << 4)) | (1u << 4) | (1u << 6);   /* TXD0, RXD0 */\n    LPC_UART0->LCR = LCR_DLAB | 3; LPC_UART0->DLL = 6; LPC_UART0->DLM = 0;\n    LPC_UART0->FDR = (12u << 4) | 1; LPC_UART0->LCR = 3; LPC_UART0->FCR = 7;\n    SysTick->LOAD = 4000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;\n    LPC_SC->PCONP |= PCONP_PCI2C2;\n    LPC_PINCON->PINSEL0 = (LPC_PINCON->PINSEL0 & ~(0xFu << 20)) | (2u << 20) | (2u << 22);   /* SDA2, SCL2 */\n    LPC_PINCON->PINMODE0 = (LPC_PINCON->PINMODE0 & ~(0xFu << 20)) | (2u << 20) | (2u << 22); /* the module has pull-ups */\n    I2C->I2SCLL = 5; I2C->I2SCLH = 5;           /* PCLK 1 MHz / (5 + 5) = 100 kHz */\n    I2C->I2CONCLR = I2C_AA | I2C_SI | I2C_STA | I2C_I2EN; I2C->I2CONSET = I2C_I2EN;\n\n    /* TODO 4: write the 40 characters of MSG at 0x0010, read 40 bytes back from 0x0010, print them and \"\\r\\n\",\n               then \"verify ok\\r\\n\" if they match MSG, else \"verify failed\\r\\n\" */\n    for (;;) { }\n}\n"};
prDefine('pr-eeprom',BOTH,b=>{const lpc=b==='lpc1768',bus=lpc?2:0,sda=lpc?'P0.10':'PB7',scl=lpc?'P0.11':'PB6',dev=H=>H.i2cDev[0],hx=v=>'0x'+v.toString(16).toUpperCase().padStart(4,'0');return{
 pins:[[lpc?'I2C2 SDA, SCL':'I2C1 SCL, SDA',lpc?'P0.10, P0.11':'PB6, PB7'],['24C32 EEPROM','0x50'],['Serial out',lpc?'P0.2 (TXD0), 9600 baud':'PA9 (USART1 TX), 115200 baud']],
 text:`A 24C32 EEPROM (4 KB) is on ${lpc?'I2C2':'I2C1'} at address 0x50. The I2C functions are already written in the starter; your job is the EEPROM. Store the 40 characters <code>${PR_EE_MSG}</code> at EEPROM address <code>0x0010</code>, read them back from the chip, print them, and then print <code>verify ok</code> (or <code>verify failed</code> if what came back is different). Two things make this harder than it looks: the EEPROM writes in <b>32-byte pages</b>, and a write that runs past the end of its page wraps round to the start of the same page; and after each page write the chip is busy for up to 5 ms and does not answer at all.`,
 steps:['A write is one I2C transfer: the memory address (high byte, then low byte) followed by the data. The EEPROM keeps the bytes and writes them when it sees STOP.','0x0010 to 0x0037 crosses a page boundary at 0x0020: send 16 bytes for 0x0010-0x001F, then a second write for the other 24 at 0x0020.','Before each write and before the read, ask the chip if it is ready: send just its address; while it is writing it does not ACK (that is <b>ACK polling</b>). Do not wait a fixed time.','To read: write the two address bytes, then a repeated START and read 40 bytes; the chip counts on by itself (a sequential read).'],
 hints:['If the second half of the text turns up at 0x0000, one write ran past 0x001F and wrapped: split the writes at page boundaries (address % 32 == 0).','i2c_write(0x50, 0, 0) returns 1 while the chip is busy: loop until it returns 0, but give up after about 20 ms so a missing chip does not hang the program.','Compare the bytes that came back from the chip, not the text in your program, before you print verify ok.'],
 expect:PR_EE_MSG+'\nverify ok',
 circuit:{parts:[{id:'ee1',type:'at24',x:lpc?250:600,y:lpc?420:300,attrs:{size:'24C32'}}],
  wires:[['ee1:VCC',lpc?'lpc1768:3V3.1':'bluepill:3V3.2','red'],['ee1:GND',PRB[b].gnd,'black'],['ee1:A0',PRB[b].gnd,'black'],['ee1:A1',PRB[b].gnd,'black'],['ee1:A2',PRB[b].gnd,'black'],
   ['ee1:WP',PRB[b].gnd,'black'],['ee1:SDA',b+':'+sda,'blue'],['ee1:SCL',b+':'+scl,'yellow']]},
 run:{tmax:0.6,i2c:()=>[prEeprom(bus)]},
 starter:PR_EE_STARTER[b],
 checks:[
  {t:'The program sends the message to the EEPROM',f:H=>dev(H).writes.length>0||(H.i2c.some(x=>x[1]===0xA0)?'The EEPROM answered, but no write reached it: a write ends with STOP after the two address bytes and the data.':'Nothing was sent to the EEPROM at 0x50 (address byte 0xA0 for a write).')},
  {t:'Page writes, one per page: 2 here',f:H=>{const w=dev(H).writes;if(!w.length)return 'No page write was made.';
    const over=w.find(x=>(x.at%32)+x.n>32);if(over)return `A write of ${over.n} bytes at ${hx(over.at)} runs past the end of its page (${hx(over.at-over.at%32+31)}): the bytes after it wrapped to ${hx(over.at-over.at%32)}. Split the write at the page boundary.`;
    return w.length<=2||`${w.length} write cycles were used; a page write stores up to 32 bytes at once, so 2 are enough (0x0010-0x001F and 0x0020-0x0037). Each extra one costs up to 5 ms.`}},
  {t:'The 40 bytes are in the EEPROM at 0x0010-0x0037',f:H=>{const m=dev(H).mem,got=String.fromCharCode(...m.slice(0x10,0x38));if(got===PR_EE_MSG)return true;
    if(String.fromCharCode(...m.slice(0,0x10))===PR_EE_MSG.slice(16,32))return 'The second half of the text was written at 0x0000: a page write wrapped inside the page 0x0000-0x001F. Split the write at 0x0020.';
    return 'At 0x0010 the EEPROM holds "'+got.replace(/[^ -~]/g,'.')+'"; it should hold the 40 characters of the message.'}},
  {t:'ACK polling: the next transfer starts as soon as the write cycle is over',f:H=>{const w=dev(H).writes;if(!w.length)return 'No page write was made.';
    for(const x of w){const tries=H.i2c.filter(e=>(e[1]>>1)===0x50&&e[0]>x.t);const nack=tries.filter(e=>!e[2]&&e[0]<x.end),next=tries.find(e=>e[2]);
     if(!next)continue;if(!nack.length)return `After the write at ${hx(x.at)} the program waited ${pbMs(next[0]-x.t)} without asking the chip: poll it with its address (it does not ACK while busy) instead of a fixed wait.`;
     if(next[0]-x.end>0.001)return `The chip was ready ${pbMs(next[0]-x.end)} before the program went on: keep polling without long pauses.`}
    const busyHit=H.i2c.some(e=>(e[1]>>1)===0x50&&!e[2])&&!w.some(x=>H.i2c.some(e=>(e[1]>>1)===0x50&&!e[2]&&e[0]>x.t&&e[0]<x.end));
    return !busyHit||'The EEPROM did not answer at a moment it was not busy: check the address (0x50).'}},
  {t:'The text is read back from the chip and printed, then verify ok',f:H=>{const d=dev(H),lastW=d.writes.length?d.writes[d.writes.length-1].t:Infinity,
    rd=d.reads.find(r=>r.t>lastW&&r.at===0x10&&r.n>=40);if(!rd)return 'The program did not read 40 bytes from 0x0010 after writing them: write the address 0x0010, then a repeated START and read 40 bytes.';
    if(!H.ser.includes(PR_EE_MSG+'\n'))return 'The Serial Monitor shows "'+prSer(H.ser)+'"; the text read back should be printed on its own line.';
    return /verify ok\n/.test(H.ser)||'After the text, the program should print "verify ok" when what it read equals the message.'}}]}});

// ---------- 22. Rewrite a record in SPI flash (both boards): JEDEC ID, Write Enable, erase before program, BUSY polling, read back
// The flash follows the W25Q rules of the W25Q part (spi-parts.js): commands act when CS goes high, WEL clears itself after each erase or
// program, programming can only clear bits (new = old AND data), a 4 KB sector erase takes 45 ms and a page program 0.8 ms, and while
// BUSY every command except Read Status (05h) is ignored.
const PR_FL_REC='T=23.5C H=41% new record #00042!',PR_FL_OLD='T=19.0C H=55% old record #00041 ';
function prFlash(bus,csPin){const mem=new Uint8Array(0x10000).fill(0xFF),d={bus,mem,cs:1,fr:null,wel:0,busyTo:0,log:[],progs:[],erases:[],reads:[],jedec:0,polls:0};
 for(let i=0;i<0x1000;i++)mem[0x1000+i]=PR_FL_OLD.charCodeAt(i%32);   // the sector at 0x1000 holds the old records
 const busy=t=>{if(d.busyTo&&t>=d.busyTo){d.busyTo=0;d.wel=0}return d.busyTo>0},adr=f=>((f.b[1]<<16)|(f.b[2]<<8)|f.b[3])&0xFFFF;
 const end=(f,t)=>{const c=f.b[0];if(c===undefined||f.ign||c===0x05||c===0x9F||c===0x03)return;
  if(c===0x06){d.wel=1;return}if(c===0x04){d.wel=0;return}
  if(c!==0x20&&c!==0x02){d.log.push({t,c,res:'unknown'});return}
  if(f.b.length<4){d.log.push({t,c,res:'short'});return}if(!d.wel){d.log.push({t,c,res:'nowel'});return}
  const a=adr(f);
  if(c===0x20){const s=a&~0xFFF;mem.fill(0xFF,s,s+0x1000);d.busyTo=t+0.045;d.kind='erase';d.erases.push({t,at:s});return}
  const data=f.b.slice(4);if(!data.length){d.log.push({t,c,res:'nodata'});return}const pg=a&~255;let erased=true;
  data.forEach((x,i)=>{const o=pg+((a+i)&255);if(mem[o]!==0xFF)erased=false;mem[o]&=x});d.progs.push({t,at:a,n:data.length,erased});d.busyTo=t+0.0008;d.kind='prog'};
 d.pin=(n,v,t)=>{if(n!==csPin||v===d.cs)return;d.cs=v;if(!v)d.fr={b:[],t};else if(d.fr){end(d.fr,t);d.fr=null}};
 d.xfer=(o,t)=>{if(d.cs||!d.fr)return 0xFF;const f=d.fr,i=f.b.length;f.b.push(o);const c=f.b[0];
  if(i===0&&c!==0x05&&busy(t)){f.ign=1;d.log.push({t,c,res:'busy'})}
  if(f.ign)return 0xFF;
  if(c===0x9F){if(i===3)d.jedec++;return i>=1&&i<=3?[0xEF,0x40,0x16][i-1]:0xFF}
  if(c===0x05){if(i===0)return 0xFF;const s=(busy(t)?1:0)|(d.wel?2:0);if(s&1&&d.kind==='erase')d.polls++;return s}   // polls: status reads during an erase
  if(c===0x03){if(i<4)return 0xFF;if(i===4)d.reads.push({t,at:adr(f),n:0});const r=d.reads[d.reads.length-1],v=mem[(r.at+r.n)&0xFFFF];r.n++;return v}
  return 0xFF};
 return d}
const PR_FL_STARTER={bluepill:"#include <stdint.h>\n#include \"stm32f1.h\"\n\n/* A W25Q32 SPI flash on SPI1: SCK PA5, MISO PA6, MOSI PA7, CS PA4 (a GPIO pin, active low). SPI mode 0, 1 MHz.\n   USART1 (PA9) at 115200 baud. 8 MHz HSI. The SPI functions below are done: the flash part is yours. */\nstatic volatile uint32_t ms;\nvoid SysTick_Handler(void) { ms++; }\nstatic void putc_(char c) { while (!(USART1->SR & 0x80)); USART1->DR = c; }\nstatic void puts_(const char *s) { while (*s) putc_(*s++); }\nstatic void puthex(uint8_t v) { const char *h = \"0123456789ABCDEF\"; putc_(h[v >> 4]); putc_(h[v & 15]); }\n\nstatic void cs_low(void)  { GPIOA->BRR = 1u << 4; }\nstatic void cs_high(void) { while (SPI1->SR & SPI_SR_BSY) { } GPIOA->BSRR = 1u << 4; }   /* only after the last bit is out */\nstatic uint8_t spi(uint8_t b) {                  /* send one byte, return the byte that came back */\n    while (!(SPI1->SR & SPI_SR_TXE)) { }\n    SPI1->DR = b;\n    while (!(SPI1->SR & SPI_SR_RXNE)) { }\n    return SPI1->DR;\n}\n\n#define SECTOR 0x001000u\n/* TODO 1: read the JEDEC ID: CS low, 9Fh, three bytes back (send 0xFF to clock them in), CS high.\n   TODO 2: erase the 4 KB sector at SECTOR: Write Enable (06h, a CS pulse of its own), then 20h and three address bytes\n           (high byte first) in one CS-low frame; the erase starts when CS goes high.\n   TODO 3: wait until the flash is ready: CS low, 05h, then read status bytes until bit 0 (BUSY) is 0, CS high.\n   TODO 4: program the 32 bytes of REC at SECTOR: Write Enable again, then 02h, three address bytes and the data in one frame.\n   TODO 5: read 32 bytes back with 03h and the address. */\n\nstatic const char REC[33] = \"T=23.5C H=41% new record #00042!\";   /* 32 bytes */\n\nint main(void) {\n    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_USART1EN | RCC_APB2ENR_SPI1EN;\n    gpio_cfg(GPIOA, 9, GPIO_AF_PP_2MHZ); USART1->BRR = 69; USART1->CR1 = (1u << 13) | (1u << 3);\n    SysTick->LOAD = 8000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;\n    GPIOA->BSRR = 1u << 4; gpio_cfg(GPIOA, 4, GPIO_OUT_PP_2MHZ);              /* CS high */\n    gpio_cfg(GPIOA, 5, GPIO_AF_PP_50MHZ); gpio_cfg(GPIOA, 7, GPIO_AF_PP_50MHZ); /* SCK, MOSI; MISO PA6 is an input */\n    SPI1->CR1 = SPI_CR1_MSTR | SPI_CR1_SSM | SPI_CR1_SSI | (2u << 3);         /* master, mode 0, 8 bit, 8 MHz / 8 = 1 MHz */\n    SPI1->CR1 |= SPI_CR1_SPE;\n\n    /* TODO 6: print \"JEDEC EF 40 16\" (the three ID bytes in hex), replace the old record at SECTOR with REC,\n               read it back from the chip, print it and \"\\r\\n\", then \"verify ok\\r\\n\" or \"verify failed\\r\\n\" */\n    for (;;) { }\n}\n",lpc1768:"#include <stdint.h>\n#include \"lpc17xx.h\"\n\n/* A W25Q32 SPI flash on SSP0: SCK0 P0.15, MISO0 P0.17, MOSI0 P0.18, CS P0.16 (a GPIO pin, active low). SPI mode 0, 500 kHz.\n   UART0 (P0.2) at 9600 baud. CCLK = 4 MHz, PCLK = 1 MHz. The SPI functions below are done: the flash part is yours. */\nstatic volatile uint32_t ms;\nvoid SysTick_Handler(void) { ms++; }\nstatic void putc_(char c) { while (!(LPC_UART0->LSR & LSR_THRE)); LPC_UART0->THR = c; }\nstatic void puts_(const char *s) { while (*s) putc_(*s++); }\nstatic void puthex(uint8_t v) { const char *h = \"0123456789ABCDEF\"; putc_(h[v >> 4]); putc_(h[v & 15]); }\n\nstatic void cs_low(void)  { LPC_GPIO0->FIOCLR = 1u << 16; }\nstatic void cs_high(void) { while (LPC_SSP0->SR & SSP_SR_BSY) { } LPC_GPIO0->FIOSET = 1u << 16; }   /* only after the last bit is out */\nstatic uint8_t spi(uint8_t b) {                  /* send one byte, return the byte that came back */\n    LPC_SSP0->DR = b;\n    while (!(LPC_SSP0->SR & SSP_SR_RNE)) { }\n    return LPC_SSP0->DR;\n}\n\n#define SECTOR 0x001000u\n/* TODO 1: read the JEDEC ID: CS low, 9Fh, three bytes back (send 0xFF to clock them in), CS high.\n   TODO 2: erase the 4 KB sector at SECTOR: Write Enable (06h, a CS pulse of its own), then 20h and three address bytes\n           (high byte first) in one CS-low frame; the erase starts when CS goes high.\n   TODO 3: wait until the flash is ready: CS low, 05h, then read status bytes until bit 0 (BUSY) is 0, CS high.\n   TODO 4: program the 32 bytes of REC at SECTOR: Write Enable again, then 02h, three address bytes and the data in one frame.\n   TODO 5: read 32 bytes back with 03h and the address. */\n\nstatic const char REC[33] = \"T=23.5C H=41% new record #00042!\";   /* 32 bytes */\n\nint main(void) {\n    LPC_PINCON->PINSEL0 = (LPC_PINCON->PINSEL0 & ~(0xFu << 4)) | (1u << 4) | (1u << 6);   /* TXD0, RXD0 */\n    LPC_UART0->LCR = LCR_DLAB | 3; LPC_UART0->DLL = 6; LPC_UART0->DLM = 0;\n    LPC_UART0->FDR = (12u << 4) | 1; LPC_UART0->LCR = 3; LPC_UART0->FCR = 7;\n    SysTick->LOAD = 4000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;\n    LPC_GPIO0->FIOSET = 1u << 16; LPC_GPIO0->FIODIR |= 1u << 16;               /* CS high */\n    LPC_PINCON->PINSEL0 = (LPC_PINCON->PINSEL0 & ~(3u << 30)) | (2u << 30);    /* P0.15 = SCK0 */\n    LPC_PINCON->PINSEL1 = (LPC_PINCON->PINSEL1 & ~(0xFu << 2)) | (2u << 2) | (2u << 4);   /* P0.17 = MISO0, P0.18 = MOSI0 */\n    LPC_SC->PCONP |= PCONP_PCSSP0;\n    LPC_SSP0->CR0 = 7;                          /* 8-bit frames, SPI mode 0 */\n    LPC_SSP0->CPSR = 2;                         /* PCLK 1 MHz / 2 = 500 kHz */\n    LPC_SSP0->CR1 = SSP_CR1_SSE;\n\n    /* TODO 6: print \"JEDEC EF 40 16\" (the three ID bytes in hex), replace the old record at SECTOR with REC,\n               read it back from the chip, print it and \"\\r\\n\", then \"verify ok\\r\\n\" or \"verify failed\\r\\n\" */\n    for (;;) { }\n}\n"};
prDefine('pr-flash-log',BOTH,b=>{const lpc=b==='lpc1768',cs=lpc?'P0.16':'PA4',dev=H=>H.spiDev[0],hx=c=>c.toString(16).toUpperCase().padStart(2,'0')+'h';return{
 pins:[[lpc?'SSP0 SCK, MISO, MOSI':'SPI1 SCK, MISO, MOSI',lpc?'P0.15, P0.17, P0.18':'PA5, PA6, PA7'],['Flash CS',cs],['Serial out',lpc?'P0.2 (TXD0), 9600 baud':'PA9 (USART1 TX), 115200 baud']],
 text:`A W25Q32 SPI flash chip is on ${lpc?'SSP0':'SPI1'} with its chip select on <code>${cs}</code>. The SPI functions are already in the starter. First print the chip's JEDEC ID as <code>JEDEC EF 40 16</code>. The 4 KB sector at <code>0x001000</code> holds an old record; replace it with the 32 bytes <code>${PR_FL_REC}</code> at 0x001000, read them back from the chip, print them, then <code>verify ok</code>. Flash is not RAM: programming can only turn 1 bits into 0 bits, so the sector must be <b>erased</b> (all bits back to 1) first, every erase and program needs a <b>Write Enable</b> just before it, and while the chip is busy erasing or programming it ignores everything except a status read.`,
 steps:['JEDEC ID: CS low, send 9Fh, clock in three bytes (send 0xFF for each), CS high.','Each command is one CS-low frame and acts when CS goes high. Write Enable (06h) is a frame of its own.','Sector Erase: 06h, then 20h and the address (three bytes, high first). Then read the status register (05h) until bit 0, BUSY, is 0: about 45 ms here, up to 400 ms on a real chip.','Page Program: 06h again (WEL cleared itself when the erase ended), then 02h, the address and the 32 bytes; wait for BUSY again.','Read Data: 03h, the address, then 32 bytes.'],
 hints:['If the record reads back as a mix of the old and the new text, the sector was not erased: programming ANDs the new bits into the old ones.','If the erase or the program does nothing at all, look for the Write Enable just before it: the chip forgets it after every erase and program.','Do not wait a fixed time for the erase: read the status register until BUSY is 0. Erase times differ from chip to chip.'],
 expect:'JEDEC EF 40 16\n'+PR_FL_REC+'\nverify ok',
 circuit:{parts:[{id:'fl1',type:'w25q',x:lpc?250:600,y:lpc?420:300,attrs:{model:'W25Q32'}}],
  wires:[['fl1:VCC',lpc?'lpc1768:3V3.1':'bluepill:3V3.2','red'],['fl1:GND',PRB[b].gnd,'black'],['fl1:WP',lpc?'lpc1768:3V3.1':'bluepill:3V3.2','red'],['fl1:HOLD',lpc?'lpc1768:3V3.1':'bluepill:3V3.2','red'],
   ['fl1:CLK',b+':'+(lpc?'P0.15':'PA5'),'yellow'],['fl1:DO',b+':'+(lpc?'P0.17':'PA6'),'purple'],['fl1:DI',b+':'+(lpc?'P0.18':'PA7'),'green'],['fl1:CS',b+':'+cs,'blue']]},
 run:{tmax:0.4,spi:()=>[prFlash(0,cs)]},
 starter:PR_FL_STARTER[b],
 checks:[
  {t:'JEDEC ID read from the chip and printed',f:H=>{if(!dev(H).jedec)return 'The chip was never asked for its ID: CS low, 9Fh, three bytes, CS high.';
    return /JEDEC EF 40 16\n/.test(H.ser)||'The first line should be "JEDEC EF 40 16" (each byte as two hex digits); it is "'+prSer(H.ser.split('\n')[0]||'')+'".'}},
  {t:'Write Enable before every erase and program',f:H=>{const x=dev(H).log.find(e=>e.res==='nowel');
    return !x||`The ${x.c===0x20?'Sector Erase (20h)':'Page Program (02h)'} was ignored: Write Enable (06h) was not set just before it. The chip clears it after every erase and program, so send 06h before each one.`}},
  {t:'The sector is erased before it is programmed',f:H=>{const d=dev(H);if(!d.progs.length)return 'Nothing was programmed at 0x001000.';
    const p=d.progs.find(x=>!x.erased);if(!p)return true;return d.erases.some(e=>e.t<p.t)?'A program came after the erase but the bytes were not FFh: erase the sector that holds 0x001000 (address 0x001000 with 20h).':'The record was programmed over the old data without an erase: flash bits only go from 1 to 0 when programmed, so the result is old AND new. Erase the 4 KB sector (20h) first.'}},
  {t:'BUSY is polled: no command while the chip is busy',f:H=>{const d=dev(H),x=d.log.find(e=>e.res==='busy');
    if(x)return `A command (${hx(x.c)}) came while the chip was still ${d.erases.some(e=>x.t>=e.t&&x.t<e.t+0.045)?'erasing':'programming'} and was ignored: read the status register (05h) until bit 0 (BUSY) is 0.`;
    if(d.erases.length&&!d.polls)return 'The program waited a fixed time for the erase: read the status register (05h) until BUSY is 0 instead. A real chip can take anywhere up to 400 ms.';
    return true}},
  {t:'The new record is in the flash at 0x001000',f:H=>{const m=dev(H).mem,got=String.fromCharCode(...m.slice(0x1000,0x1020));
    return got===PR_FL_REC||'At 0x001000 the flash holds "'+got.replace(/[^ -~]/g,'.')+'"; it should hold the new record.'}},
  {t:'The record is read back from the chip and printed, then verify ok',f:H=>{const d=dev(H),last=d.progs.length?d.progs[d.progs.length-1].t:Infinity;
    if(!d.reads.some(r=>r.t>last&&r.at===0x1000&&r.n>=32))return 'The program did not read 32 bytes from 0x001000 after programming them: 03h, the address, then 32 bytes.';
    if(!H.ser.includes(PR_FL_REC+'\n'))return 'The Serial Monitor shows "'+prSer(H.ser)+'"; the record read back should be printed on its own line.';
    return /verify ok\n/.test(H.ser)||'After the record, the program should print "verify ok" when what it read equals the record.'}}]}});

// ---------- 23. A volume knob from a bouncing rotary encoder (both boards): edge interrupts on two pins and a quadrature decoder
// The encoder: an EC11 with 20 clicks a turn and one full A/B cycle per click (A leads clockwise; both high at rest). Every edge bounces:
// 0 to 2 short pulses of 30-120 us within 0.45 ms after it (Alps allows up to 3 ms; here they are kept short so that a 100-clicks-a-second
// flick still has clean quarter steps 1.5 ms apart). The script: 4 slow clicks up, 2 down, 60 fast up (past 100), 110 very fast down
// (past 0), then 7 up: the knob must end at 7.
const PR_ENC_SCRIPT=[[0.05,4,12],[0.45,-2,12],[0.70,60,60],[1.80,-110,100],[3.00,7,20]];
function prEncWave(){let seed=0x2468ACE1;const rnd=()=>{seed=(Math.imul(seed,1103515245)+12345)>>>0;return(seed>>>8)/16777216},ev=[];
 for(const [t0,n,rate] of PR_ENC_SCRIPT){const per=1/rate,seq=n>0?[['a',0],['b',0],['a',1],['b',1]]:[['b',0],['a',0],['b',1],['a',1]];
  for(let k=0;k<Math.abs(n);k++)seq.forEach(([ch,v],j)=>{const te=t0+k*per+j*per*0.15;ev.push([te,ch,v]);
   for(let q=Math.floor(rnd()*3);q>0;q--){const s0=te+0.00005+rnd()*0.0003;ev.push([s0,ch,1-v],[s0+0.00003+rnd()*0.00009,ch,v])}})}
 ev.sort((x,y)=>x[0]-y[0]);const tl=[[0,1,1]];let A=1,B=1;for(const [t,ch,v] of ev){if(ch==='a')A=v;else B=v;tl.push([t,A,B])}return tl}
function prEncInputs(pa,pb){const tl=prEncWave(),at=t=>{let lo=0,hi=tl.length-1;while(lo<hi){const m=(lo+hi+1)>>1;if(tl[m][0]<=t)lo=m;else hi=m-1}return lo},
 nx=t=>{const i=at(t)+1;return i<tl.length?tl[i][0]:null},fa=t=>tl[at(t)][1],fb=t=>tl[at(t)][2];fa.next=nx;fb.next=nx;return{[pa]:fa,[pb]:fb}}
// the printed lines with their times: [[t, value]]
const prEncLines=H=>{const out=[];let i=0;for(const line of H.ser.split('\n')){i+=line.length+1;const m=/^volume (\d+)$/.exec(line);if(m)out.push([H.serTime(i-1),+m[1]])}return out};
const PR_ENC_STARTER={bluepill:"#include <stdint.h>\n#include \"stm32f1.h\"\n\n/* An EC11 rotary encoder module (20 clicks a turn, one full A/B cycle per click, 10 k pull-ups on the module): A on PA0, B on PA1.\n   Clockwise, A falls first; at rest both are high. The contacts bounce. USART1 (PA9) at 115200 baud. 8 MHz HSI. */\nstatic void putc_(char c) { while (!(USART1->SR & 0x80)); USART1->DR = c; }\nstatic void puts_(const char *s) { while (*s) putc_(*s++); }\nstatic void put_uint(uint32_t v) { char b[10]; int n = 0; do { b[n++] = '0' + v % 10; v /= 10; } while (v); while (n) putc_(b[--n]); }\nstatic volatile int32_t vol = 50;               /* 0 to 100 */\n\n/* TODO 1: an interrupt on BOTH edges of A (EXTI0) and B (EXTI1): RTSR, FTSR and IMR bits 0 and 1, and both IRQs in the NVIC.\n   TODO 2: in the handlers (clear EXTI->PR first) decode the quadrature: keep the last A/B state, and from the change to the new one\n           work out a quarter step +1, -1 or 0. Add them up; when both pins are high again a click is over: change vol by one\n           (only 0 to 100) if the sum says so, then start again from 0. Counting edges does not work: the contacts bounce. */\n\nint main(void) {\n    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_AFIOEN | RCC_APB2ENR_USART1EN;\n    gpio_cfg(GPIOA, 9, GPIO_AF_PP_2MHZ); USART1->BRR = 69; USART1->CR1 = (1u << 13) | (1u << 3);\n    /* PA0, PA1: floating inputs after reset (the module has the pull-ups) */\n    int32_t shown = -1;\n    for (;;) {\n        int32_t v = vol;\n        if (v != shown) { shown = v; puts_(\"volume \"); put_uint(v); puts_(\"\\r\\n\"); }\n    }\n}\n",lpc1768:"#include <stdint.h>\n#include \"lpc17xx.h\"\n\n/* An EC11 rotary encoder module (20 clicks a turn, one full A/B cycle per click, 10 k pull-ups on the module): A on P2.11, B on P2.12.\n   Clockwise, A falls first; at rest both are high. The contacts bounce. UART0 (P0.2) at 9600 baud. CCLK = 4 MHz. */\nstatic void putc_(char c) { while (!(LPC_UART0->LSR & LSR_THRE)); LPC_UART0->THR = c; }\nstatic void puts_(const char *s) { while (*s) putc_(*s++); }\nstatic void put_uint(uint32_t v) { char b[10]; int n = 0; do { b[n++] = '0' + v % 10; v /= 10; } while (v); while (n) putc_(b[--n]); }\nstatic volatile int32_t vol = 50;               /* 0 to 100 */\n\n/* TODO 1: an interrupt on BOTH edges of A (P2.11) and B (P2.12): IO2IntEnR and IO2IntEnF, and EINT3 in the NVIC\n           (the GPIO interrupts of ports 0 and 2 share it).\n   TODO 2: in EINT3_IRQHandler (clear IO2IntClr first) decode the quadrature: keep the last A/B state, and from the change to the new\n           one work out a quarter step +1, -1 or 0. Add them up; when both pins are high again a click is over: change vol by one\n           (only 0 to 100) if the sum says so, then start again from 0. Counting edges does not work: the contacts bounce. */\n\nint main(void) {\n    LPC_PINCON->PINSEL0 = (LPC_PINCON->PINSEL0 & ~(0xFu << 4)) | (1u << 4) | (1u << 6);   /* TXD0, RXD0 */\n    LPC_UART0->LCR = LCR_DLAB | 3; LPC_UART0->DLL = 6; LPC_UART0->DLM = 0;\n    LPC_UART0->FDR = (12u << 4) | 1; LPC_UART0->LCR = 3; LPC_UART0->FCR = 7;\n    /* P2.11 and P2.12 are GPIO inputs after reset */\n    int32_t shown = -1;\n    for (;;) {\n        int32_t v = vol;\n        if (v != shown) { shown = v; puts_(\"volume \"); put_uint(v); puts_(\"\\r\\n\"); }\n    }\n}\n"};
prDefine('pr-encoder',BOTH,b=>{const lpc=b==='lpc1768',pa=lpc?'P2.11':'PA0',pb=lpc?'P2.12':'PA1',upTo=(L,t)=>{let v=null;for(const [ts,x] of L){if(ts>t)break;v=x}return v};return{
 pins:[['Encoder A, B',pa+', '+pb+' (the module has pull-ups)'],['Serial out',lpc?'P0.2 (TXD0), 9600 baud':'PA9 (USART1 TX), 115200 baud']],
 text:`A rotary encoder (an EC11 with 20 clicks a turn) is a volume knob. Its A contact is on <code>${pa}</code>, B on <code>${pb}</code>; both are high at rest, and each click runs one full cycle: turning clockwise, A falls, then B falls, then A rises, then B rises; anticlockwise B goes first. Keep a volume from 0 to 100 that starts at 50: one up per clockwise click, one down per anticlockwise click, never past 0 or 100. Print <code>volume 50</code> at the start and then <code>volume N</code> whenever it changes (if it changes faster than you can print, print the latest value). The contacts <b>bounce</b>, and during the test the knob is also flicked fast, up to 100 clicks a second.`,
 steps:[lpc?'Interrupts on both edges of P2.11 and P2.12: <code>IO2IntEnR</code> and <code>IO2IntEnF</code>, then EINT3 in the NVIC (the port 0 and 2 GPIO interrupts share it).':'Interrupts on both edges of PA0 and PA1: EXTI lines 0 and 1 (port A after reset), <code>RTSR</code>, <code>FTSR</code> and <code>IMR</code>, then EXTI0 and EXTI1 in the NVIC.','In the interrupt, read A and B and compare with the last state you saw: each legal change is a quarter step, +1 one way and -1 the other (a 16-entry table indexed by old and new state is the usual way). A bounce goes one way and straight back, so it adds nothing.','When both pins are high again a click has ended: if the quarter steps add up to +2 or more it was clockwise, -2 or less anticlockwise. Change the volume within 0 to 100, then start the sum again.','The main loop prints the volume when it differs from the last one printed.'],
 hints:['Counting falling edges of A counts a click two or three times when A bounces: decode the quadrature instead.','Reading the pins in the main loop misses steps while a line is being printed: the decoding belongs in the interrupt.','The variables the interrupt changes must be volatile.'],
 expect:'volume 50\nvolume 51\nvolume 52\nvolume 53\nvolume 54\nvolume 53\nvolume 52\n...\nvolume 100\n...\nvolume 0\n...\nvolume 7',
 circuit:{parts:[{id:'enc1',type:'ec11',x:lpc?250:600,y:lpc?420:300,attrs:{}}],
  wires:[['enc1:VCC',lpc?'lpc1768:3V3.1':'bluepill:3V3.2','red'],['enc1:GND',PRB[b].gnd,'black'],['enc1:S1',b+':'+pa,'yellow'],['enc1:S2',b+':'+pb,'green']]},
 run:{tmax:3.45,inputs:prEncInputs(pa,pb)},
 starter:PR_ENC_STARTER[b],
 checks:[
  {t:'Both encoder pins interrupt on both edges',f:H=>{
    if(lpc){const r=H.reg(0x400280B0),f=H.reg(0x400280B4);for(const [p,bit] of [['P2.11',11],['P2.12',12]]){if(!((r>>bit)&1)||!((f>>bit)&1))return `${p} needs an interrupt on both edges: set bit ${bit} in IO2IntEnR and in IO2IntEnF.`}
     return ((H.reg(0xE000E100)>>21)&1)===1||'EINT3 (IRQ 21) is not enabled in the NVIC: NVIC_EnableIRQ(EINT3_IRQn).'}
    const imr=H.reg(0x40010400),rt=H.reg(0x40010408),ft=H.reg(0x4001040C);for(const [p,bit] of [['PA0',0],['PA1',1]]){if(!((imr>>bit)&1))return `EXTI line ${bit} (${p}) is masked: set IMR bit ${bit}.`;if(!((rt>>bit)&1)||!((ft>>bit)&1))return `EXTI line ${bit} (${p}) needs both edges: set bit ${bit} in RTSR and in FTSR.`}
    const en=H.reg(0xE000E100);return (((en>>6)&1)===1&&((en>>7)&1)===1)||'EXTI0 and EXTI1 must both be enabled in the NVIC (IRQs 6 and 7).'}},
  {t:'Slow clicks count one by one: 50 to 54, then back to 52',f:H=>{const L=prEncLines(H).filter(x=>x[0]<0.69).map(x=>x[1]),want=[50,51,52,53,54,53,52];
    if(!L.length)return 'Nothing like "volume 50" arrived on the Serial Monitor.';if(L.join()===want.join())return true;
    if(L.some((v,i)=>i&&Math.abs(v-L[i-1])>1))return 'One slow click moved the volume by more than one ('+L.join(', ')+'): the bouncing contacts are being counted. Decode the A/B quadrature.';
    return 'For 4 clicks up and 2 down the lines should be '+want.join(', ')+'; they are '+L.join(', ')+'.'}},
  {t:'A fast turn up stops at 100',f:H=>{const L=prEncLines(H);if(L.some(x=>x[1]>100))return 'The volume went past 100 (or below 0 into a huge unsigned number): '+Math.max(...L.map(x=>x[1]))+'.';
    const v=upTo(L,1.78);return v===100||'After 60 fast clicks up the volume should be 100; it is '+v+'. A fast turn needs every edge: decode in the interrupt.'}},
  {t:'A very fast turn down stops at 0',f:H=>{const v=upTo(prEncLines(H),2.98);return v===0||'After 110 very fast clicks down (100 a second) the volume should be 0; it is '+v+'.'}},
  {t:'Every click counts once: it ends at 7',f:H=>{const L=prEncLines(H),v=L.length?L[L.length-1][1]:null;return v===7||'After 7 clicks up from 0 the volume should be 7; the last line says '+v+'.'}}]}});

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

// ================= Embedded C interview problems (21 Dec 2026) =================
// The judge sends one test per line over the serial port; the program reads it, calls the student's function and sends the answer back on
// a line of its own. The same function is written on either board: only the serial port code around it differs (prCStarter). The answers
// are checked line by line (prCChecks); the reference solutions (src/problems/<id>.c) are made by tools/gen-practice-c.js from the same
// template with the solution's function bodies.
const prCIo=b=>b==='lpc1768'?{head:'#include "lpc17xx.h"',port:'UART0 (P0.2 TX, P0.3 RX), 9600 baud',
 init:`static void uart_init(void) {
    LPC_PINCON->PINSEL0 = (LPC_PINCON->PINSEL0 & ~(0xFu << 4)) | (1u << 4) | (1u << 6);   /* P0.2 TXD0, P0.3 RXD0 */
    LPC_UART0->LCR = 0x83; LPC_UART0->DLL = 6; LPC_UART0->DLM = 0; LPC_UART0->FDR = (12u << 4) | 1u; LPC_UART0->LCR = 0x03; LPC_UART0->FCR = 7;
}
static void uart_putc(char c) { while (!(LPC_UART0->LSR & 0x20)); LPC_UART0->THR = c; }
static char uart_getc(void) { while (!(LPC_UART0->LSR & 0x01)); return (char)LPC_UART0->RBR; }`}
 :{head:'#include "stm32f1.h"',port:'USART1 (PA9 TX, PA10 RX), 115200 baud',
 init:`static void uart_init(void) {
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_USART1EN;
    gpio_cfg(GPIOA, 9, GPIO_AF_PP_2MHZ);
    USART1->BRR = 69; USART1->CR1 = (1u << 13) | (1u << 3) | (1u << 2);
}
static void uart_putc(char c) { while (!(USART1->SR & 0x80)); USART1->DR = c; }
static char uart_getc(void) { while (!(USART1->SR & 0x20)); return (char)USART1->DR; }`};
// the template: the serial helpers, the student's part between the marks, the test loop
function prCStarter(b,c,body){const io=prCIo(b);return `#include <stdint.h>
${io.head}

/* ${c.title}: ${c.brief}
   The judge sends one test per line on ${io.port}; main() reads it, calls your code and sends the answer back.
   Write only the part between the two marks. */
${io.init}
static inline void put_s(const char *s) { while (*s) uart_putc(*s++); }
static inline void put_u(uint32_t v) { char b[11]; int i = 0; do { b[i++] = (char)('0' + v % 10); v /= 10; } while (v); while (i) uart_putc(b[--i]); }
static inline void put_i(int32_t v) { if (v < 0) { uart_putc('-'); put_u(0u - (uint32_t)v); } else put_u((uint32_t)v); }
static inline void put_x(uint32_t v, int digits) { put_s("0x"); for (int i = digits - 1; i >= 0; i--) uart_putc("0123456789ABCDEF"[(v >> (4 * i)) & 15]); }
static inline void read_line(char *s, int max) {         /* one line, without its \\r / \\n; empty lines are skipped */
    int n = 0;
    for (;;) { char c = uart_getc(); if (c == '\\r' || c == '\\n') { if (n) break; continue; } if (n < max - 1) s[n++] = c; }
    s[n] = 0;
}
static inline uint32_t num(const char **p) {             /* the next number on the line: decimal, -decimal or 0x hex */
    const char *s = *p; while (*s == ' ') s++;
    int neg = 0; if (*s == '-') { neg = 1; s++; }
    uint32_t v = 0;
    if (s[0] == '0' && (s[1] == 'x' || s[1] == 'X')) { s += 2; for (;;) { char c = *s; int d = c >= '0' && c <= '9' ? c - '0' : c >= 'a' && c <= 'f' ? c - 'a' + 10 : c >= 'A' && c <= 'F' ? c - 'A' + 10 : -1; if (d < 0) break; v = v * 16 + (uint32_t)d; s++; } }
    else while (*s >= '0' && *s <= '9') v = v * 10 + (uint32_t)(*s++ - '0');
    *p = s; return neg ? 0u - v : v;
}
${c.top?c.top+'\n':''}
/* ======================= your code ======================= */
${body}
/* ========================================================== */

int main(void) {
    uart_init();
    char ln[96];
    for (;;) {
        read_line(ln, sizeof ln);
        const char *p = ln; (void)p;
${c.main}
        put_s("\\r\\n");
    }
}
`}
// the checks: the i-th answer line belongs to the i-th test; one check for each group of tests
function prCChecks(c){const T=c.tests;return c.groups.map(([t,from,to])=>({t,f:H=>{const L=H.ser.split('\n');
 for(let i=from;i<to;i++){const got=L[i]==null?null:L[i].replace(/\r/g,''),[inp,want]=T[i];
  if(got==null)return i===0&&!H.ser?'Nothing came back on the serial port.':`No answer came back for "${inp}" (test ${i+1}).`;
  if(got!==want)return `For "${inp}" your code gave "${got}"; the answer is "${want}".`}return true}}))}
const PR_C={};   // the problems' definitions (tools/gen-practice-c.js makes the solutions from them)
function prCDefine(base,c){PR_C[base]=c;prDefine(base,BOTH,b=>{const B=PRB[b],n=c.tests.length,typed=[];let t=0.05;
 for(const [inp] of c.tests){typed.push([t,inp+'\r']);t+=(inp.length+1)*0.0011+(b==='lpc1768'?0.05:0.012)+(c.slow||0)}
 return{pins:[['Serial',B.tx+' / '+B.rx+', '+B.baud+' baud']],text:c.text,steps:c.steps,hints:c.hints,expect:c.tests.slice(0,3).map(x=>x[1]).join('\n'),
  circuit:{parts:[],wires:[]},run:{tmax:t+0.1,type:typed},starter:prCStarter(b,c,c.starter),checks:prCChecks(c)}})}

// ---------- 24. Count the set bits
prCDefine('pr-c-popcount',{title:'Count the set bits',brief:'how many bits of x are 1.',
 text:'Write <code>int popcount(uint32_t x)</code>: how many of the 32 bits of x are 1. Interviewers like the trick that clears the lowest set bit: <code>x &amp;= x - 1</code>.',
 steps:['Loop while x is not 0.','Each pass, clear the lowest 1 bit with x &amp;= x - 1 and count the pass.'],hints:['x - 1 turns the lowest 1 into 0 and the 0s below it into 1s, so x &amp; (x - 1) drops exactly one bit.','Shifting right 32 times also works, but takes 32 passes every time.'],
 starter:'int popcount(uint32_t x) {\n    /* TODO: count the 1 bits of x */\n    return 0;\n}',main:'        put_i(popcount(num(&p)));',
 tests:[['0','0'],['1','1'],['0xFF','8'],['0x80000000','1'],['0xFFFFFFFF','32'],['0x12345678','13'],['0xF0F0F0F0','16']],groups:[['0, 1 and 0xFF',0,3],['The top bit and all 32 bits',3,5],['Any pattern',5,7]]});
// ---------- 25. Is it a power of two?
prCDefine('pr-c-pow2',{title:'Is it a power of two?',brief:'1 if x is a power of two, else 0.',
 text:'Write <code>int is_pow2(uint32_t x)</code>: 1 when x is a power of two (1, 2, 4, … 2<sup>31</sup>), 0 otherwise. Zero is not a power of two. One line of C is enough.',
 steps:['A power of two has exactly one 1 bit.','x &amp; (x - 1) clears the lowest 1 bit: the result is 0 only when there was one bit.','Treat 0 on its own.'],hints:['0 &amp; (0 - 1) is 0 too, so 0 needs its own test.'],
 starter:'int is_pow2(uint32_t x) {\n    /* TODO */\n    return 0;\n}',main:'        put_i(is_pow2(num(&p)));',
 tests:[['1','1'],['2','1'],['1024','1'],['0x80000000','1'],['0','0'],['3','0'],['6','0'],['0x80000001','0']],groups:[['Powers of two give 1',0,4],['Zero gives 0',4,5],['Other numbers give 0',5,8]]});
// ---------- 26. Set, clear, toggle and test a bit
prCDefine('pr-c-bitops',{title:'Set, clear, toggle and test a bit',brief:'the register tricks: OR, AND NOT, XOR and AND with 1u << n.',
 text:'Write <code>uint32_t bit_op(uint32_t v, char op, int n)</code> for bit n (0-31) of v: <code>S</code> sets it, <code>C</code> clears it, <code>T</code> toggles it, <code>G</code> returns the bit itself (0 or 1). The judge sends <code>S 0x0F 4</code> and expects <code>0x0000001F</code>.',
 steps:['Make the mask 1u &lt;&lt; n (unsigned: 1 &lt;&lt; 31 on a signed int is undefined).','Set: v | mask. Clear: v &amp; ~mask. Toggle: v ^ mask. Get: (v &gt;&gt; n) &amp; 1.'],hints:['Use 1u, not 1: shifting a signed 1 into the sign bit is undefined behaviour in C.'],
 starter:'uint32_t bit_op(uint32_t v, char op, int n) {\n    /* TODO: S set, C clear, T toggle, G get bit n of v */\n    return v;\n}',
 main:'        char op = ln[0]; p = ln + 1; uint32_t v = num(&p); int n = (int)num(&p); put_x(bit_op(v, op, n), 8);',
 tests:[['S 0x0F 4','0x0000001F'],['S 0 31','0x80000000'],['C 0xFF 0','0x000000FE'],['C 0xFFFFFFFF 31','0x7FFFFFFF'],['T 0xAA 1','0x000000A8'],['T 0 7','0x00000080'],['G 0x10 4','0x00000001'],['G 0x10 3','0x00000000']],
 groups:[['S sets the bit (also bit 31)',0,2],['C clears the bit',2,4],['T toggles the bit',4,6],['G reads the bit',6,8]]});
// ---------- 27. Swap the byte order
prCDefine('pr-c-swap32',{title:'Swap the byte order (endianness)',brief:'0x12345678 becomes 0x78563412.',
 text:'Write <code>uint32_t swap32(uint32_t x)</code> that reverses the order of the four bytes: big-endian to little-endian and back. Network protocols and many sensors send the most significant byte first; the Cortex-M3 stores the least significant byte first.',
 steps:['Take each byte with a shift and a mask (x &gt;&gt; 24, (x &gt;&gt; 8) &amp; 0xFF00, ...).','Put each one in its new place and OR them together.'],hints:['The Cortex-M3 has an instruction for it (REV), and GCC has __builtin_bswap32: here write it yourself.'],
 starter:'uint32_t swap32(uint32_t x) {\n    /* TODO */\n    return x;\n}',main:'        put_x(swap32(num(&p)), 8);',
 tests:[['0x12345678','0x78563412'],['0x000000FF','0xFF000000'],['0xAABBCCDD','0xDDCCBBAA'],['0','0x00000000'],['0x01020304','0x04030201']],groups:[['0x12345678 becomes 0x78563412',0,1],['Every byte moves',1,5]]});
// ---------- 28. Reverse the bits
prCDefine('pr-c-revbits',{title:'Reverse the bits of a word',brief:'bit 0 becomes bit 31, bit 1 becomes bit 30, ...',
 text:'Write <code>uint32_t reverse_bits(uint32_t x)</code>: bit 0 goes to bit 31, bit 1 to bit 30 and so on (a CRC reflected in or out, or a bus wired the other way round, needs it).',
 steps:['Start with r = 0.','32 times: shift r left by one, add the lowest bit of x, shift x right by one.'],hints:['The Cortex-M3 has RBIT for this; the loop is what interviewers want first, then maybe the swap-halves trick (16, 8, 4, 2, 1).'],
 starter:'uint32_t reverse_bits(uint32_t x) {\n    /* TODO */\n    return x;\n}',main:'        put_x(reverse_bits(num(&p)), 8);',
 tests:[['1','0x80000000'],['0x80000000','0x00000001'],['0x12345678','0x1E6A2C48'],['0xFFFF0000','0x0000FFFF'],['0','0x00000000']],groups:[['The end bits swap',0,2],['Any pattern',2,5]]});
// ---------- 29. Swap the nibbles of a byte
prCDefine('pr-c-nibbles',{title:'Swap the nibbles of a byte',brief:'0xAB becomes 0xBA.',
 text:'Write <code>uint8_t swap_nibbles(uint8_t x)</code>: the high four bits and the low four bits change places (0xAB becomes 0xBA).',
 steps:['The low nibble moves up: x &lt;&lt; 4. The high one moves down: x &gt;&gt; 4.','OR them and keep 8 bits.'],hints:['A uint8_t is promoted to int before the shift: cast the result back to uint8_t.'],
 starter:'uint8_t swap_nibbles(uint8_t x) {\n    /* TODO */\n    return x;\n}',main:'        put_x(swap_nibbles((uint8_t)num(&p)), 2);',
 tests:[['0xAB','0xBA'],['0x0F','0xF0'],['0x10','0x01'],['0x00','0x00'],['0x96','0x69']],groups:[['0xAB becomes 0xBA',0,1],['Any byte',1,5]]});
// ---------- 30. Text to a number (atoi)
prCDefine('pr-c-atoi',{title:'Text to a number (atoi)',brief:'"-42" becomes -42.',
 text:'Write <code>int32_t my_atoi(const char *s)</code> as the C library\'s atoi: skip leading spaces, take one optional + or -, then digits until the first character that is not a digit. No digits at all gives 0. The judge sends the text itself.',
 steps:['Skip spaces.','Note a sign.','Add up the digits: v = v * 10 + (c - \'0\').','Apply the sign at the end.'],hints:['"-2147483648" is the smallest int32_t: build the value in a uint32_t and negate it at the end, so nothing overflows.'],
 starter:'int32_t my_atoi(const char *s) {\n    /* TODO */\n    return 0;\n}',main:'        put_i(my_atoi(ln));',
 tests:[['42','42'],['-17','-17'],['  +7','7'],['123abc','123'],['abc','0'],['0','0'],['-2147483648','-2147483648'],['2147483647','2147483647']],
 groups:[['Plain numbers and a minus sign',0,2],['Spaces, a plus sign, text after the digits',2,4],['No digits gives 0',4,6],['The int32_t limits',6,8]]});
// ---------- 31. A number to text (itoa)
prCDefine('pr-c-itoa',{title:'A number to text (itoa)',brief:'-1234 becomes "-1234".',
 text:'Write <code>void my_itoa(int32_t v, char *out)</code>: the decimal text of v in out, ending with a 0 byte, a minus sign first when v is negative. No printf: an embedded program often cannot afford it.',
 steps:['If v is negative, write \'-\' and work with its size (as a uint32_t).','Take digits from the right with % 10 and / 10 into a small buffer.','Copy them to out in the reverse order and end with 0.'],hints:['-(-2147483648) does not fit in an int32_t: 0u - (uint32_t)v does.','Do not forget the single digit 0.'],
 starter:'void my_itoa(int32_t v, char *out) {\n    /* TODO */\n    out[0] = 0;\n}',main:'        char s[16]; my_itoa((int32_t)num(&p), s); put_s(s);',
 tests:[['0','0'],['7','7'],['1234567','1234567'],['-1','-1'],['-2147483648','-2147483648'],['2147483647','2147483647']],groups:[['0 and one digit',0,2],['Many digits',2,3],['Negative numbers',3,5],['The largest int32_t',5,6]]});
// ---------- 32. Reverse a string in place
prCDefine('pr-c-strrev',{title:'Reverse a string in place',brief:'"hello" becomes "olleh", without a second buffer.',
 text:'Write <code>void str_reverse(char *s)</code>: reverse the characters of s in place (no second array). The judge sends the text.',
 steps:['Find the end (the 0 byte).','Swap the first and the last character, then move both ends one step in, until they meet.'],hints:['Two indexes, i from the start and j from the end, while i &lt; j.'],
 starter:'void str_reverse(char *s) {\n    /* TODO */\n    (void)s;\n}',main:'        str_reverse(ln); put_s(ln);',
 tests:[['hello','olleh'],['ab','ba'],['a','a'],['PinForge','egroFniP'],['racecar','racecar'],['1 2 3','3 2 1']],groups:[['Short strings',0,3],['Longer ones, spaces kept',3,6]]});
// ---------- 33. Is it a palindrome?
prCDefine('pr-c-palindrome',{title:'Is it a palindrome?',brief:'YES or NO, ignoring case, spaces and punctuation.',
 text:'Write <code>int is_palindrome(const char *s)</code>: 1 when s reads the same forwards and backwards, counting only letters and digits and ignoring upper / lower case ("A man, a plan, a canal: Panama" is one). The program prints YES or NO.',
 steps:['Two indexes from the two ends.','Skip what is not a letter or a digit on each side.','Compare the two characters in lower case; stop at the first difference.'],hints:['A letter c in A-Z becomes lower case with c + 32.'],
 starter:'int is_palindrome(const char *s) {\n    /* TODO */\n    (void)s;\n    return 0;\n}',main:'        put_s(is_palindrome(ln) ? "YES" : "NO");',
 tests:[['racecar','YES'],['abba','YES'],['hello','NO'],['A man, a plan, a canal: Panama','YES'],['No lemon, no melon','YES'],['ab','NO'],['12321','YES']],groups:[['Simple words',0,3],['Case, spaces and punctuation ignored',3,5],['Short and numeric',5,7]]});
// ---------- 34. Read and write a bit field
prCDefine('pr-c-bitfield',{title:'Read and write a register bit field',brief:'the width-bit field at bit pos of a register.',
 text:'Registers pack several settings into fields. Write <code>uint32_t field_get(uint32_t reg, int pos, int width)</code> (the field of width bits starting at bit pos) and <code>uint32_t field_set(uint32_t reg, int pos, int width, uint32_t val)</code> (reg with that field replaced by val, the other bits kept). width can be 1 to 32. The judge sends <code>G reg pos width</code> or <code>S reg pos width val</code>.',
 steps:['The field\'s mask: width ones, shifted to pos.','Get: (reg &gt;&gt; pos) &amp; ones.','Set: clear the field with &amp; ~mask, then OR in (val &lt;&lt; pos) &amp; mask.'],hints:['(1u &lt;&lt; 32) is undefined in C: make the ones for width 32 separately (0xFFFFFFFF).','Mask val too: a value too large must not spill into the next field.'],
 starter:'uint32_t field_get(uint32_t reg, int pos, int width) {\n    /* TODO */\n    return reg;\n}\nuint32_t field_set(uint32_t reg, int pos, int width, uint32_t val) {\n    /* TODO */\n    return reg;\n}',
 main:'        char op = ln[0]; p = ln + 1; uint32_t r = num(&p); int pos = (int)num(&p), w = (int)num(&p);\n        if (op == \'G\') put_x(field_get(r, pos, w), 8); else { uint32_t v = num(&p); put_x(field_set(r, pos, w, v), 8); }',
 tests:[['G 0x12345678 4 8','0x00000067'],['G 0x12345678 28 4','0x00000001'],['G 0xDEADBEEF 0 32','0xDEADBEEF'],['S 0x12345678 4 8 0xAB','0x12345AB8'],['S 0 30 2 3','0xC0000000'],['S 0xFFFFFFFF 8 4 0','0xFFFFF0FF'],['S 0 0 4 0x1F','0x0000000F'],['S 0 0 32 0x1234','0x00001234']],
 groups:[['field_get reads the field',0,2],['A 32-bit field',2,3],['field_set writes it, the other bits stay',3,6],['A value too big is cut to the field; width 32 works',6,8]]});
// ---------- 35. Binary to BCD and back
prCDefine('pr-c-bcd',{title:'Binary to BCD and back',brief:'59 is 0x59 in BCD, as in a real-time clock\'s registers.',
 text:'Real-time clocks (DS3231, the STM32 RTC in calendar mode) keep each decimal digit in a nibble: BCD. Write <code>uint8_t to_bcd(uint8_t v)</code> (0-99 to BCD) and <code>uint8_t from_bcd(uint8_t b)</code>. The judge sends <code>B 59</code> (expects 0x59) or <code>D 0x23</code> (expects 23).',
 steps:['To BCD: tens in the high nibble ((v / 10) &lt;&lt; 4), units in the low one (v % 10).','From BCD: (b &gt;&gt; 4) * 10 + (b &amp; 0x0F).'],hints:['A seconds register of 0x59 is 59 s, not 89.'],
 starter:'uint8_t to_bcd(uint8_t v) {\n    /* TODO */\n    return v;\n}\nuint8_t from_bcd(uint8_t b) {\n    /* TODO */\n    return b;\n}',
 main:'        p = ln + 1; uint32_t v = num(&p);\n        if (ln[0] == \'B\') put_x(to_bcd((uint8_t)v), 2); else put_u(from_bcd((uint8_t)v));',
 tests:[['B 59','0x59'],['B 7','0x07'],['B 0','0x00'],['B 99','0x99'],['D 0x23','23'],['D 0x59','59'],['D 0x00','0'],['D 0x10','10']],groups:[['Binary to BCD',0,4],['BCD to binary',4,8]]});
// ---------- 36. A ring buffer
prCDefine('pr-c-ringbuf',{title:'A ring buffer (circular FIFO)',brief:'put and get bytes in a fixed array that wraps round.',
 top:'#define RB_SIZE 4                                  /* the buffer holds up to 4 bytes */\nstatic uint8_t rb[RB_SIZE];\nstatic int rb_head, rb_tail, rb_count;          /* head: where the next byte goes; tail: the oldest byte */',
 text:'Every UART driver has one. With the array <code>rb[4]</code> and the indexes given, write <code>int rb_put(uint8_t v)</code> (1 = stored, 0 = full) and <code>int rb_get(uint8_t *v)</code> (1 = a byte taken, the oldest first; 0 = empty). The judge sends <code>P 5</code> (answer OK or FULL) and <code>G</code> (the byte, or EMPTY); the indexes must wrap round the end of the array.',
 steps:['put: if count == RB_SIZE it is full; else store at head, move head on (wrap to 0 at RB_SIZE), count + 1.','get: if count == 0 it is empty; else take from tail, move tail on (wrap), count - 1.'],hints:['head = (head + 1) % RB_SIZE wraps round; with a size that is a power of two, &amp; (RB_SIZE - 1) does the same.','The count tells full from empty (or keep one slot always free).'],
 starter:'int rb_put(uint8_t v) {\n    /* TODO */\n    (void)v;\n    return 0;\n}\nint rb_get(uint8_t *v) {\n    /* TODO */\n    (void)v;\n    return 0;\n}',
 main:'        if (ln[0] == \'P\') { p = ln + 1; put_s(rb_put((uint8_t)num(&p)) ? "OK" : "FULL"); }\n        else { uint8_t v; if (rb_get(&v)) put_u(v); else put_s("EMPTY"); }',
 tests:[['G','EMPTY'],['P 1','OK'],['P 2','OK'],['G','1'],['P 3','OK'],['P 4','OK'],['P 5','OK'],['P 6','FULL'],['G','2'],['G','3'],['P 7','OK'],['G','4'],['G','5'],['G','7'],['G','EMPTY']],
 groups:[['Empty at the start',0,1],['Bytes come out first in, first out',1,4],['Full after 4 bytes',4,8],['The indexes wrap round the end of the array',8,15]]});
// ---------- 37. CRC-8
prCDefine('pr-c-crc8',{title:'CRC-8 of a message',brief:'polynomial 0x07, start 0x00 (CRC-8/SMBUS).',
 text:'Write <code>uint8_t crc8(const uint8_t *d, int n)</code>: the CRC-8 with polynomial x<sup>8</sup>+x<sup>2</sup>+x+1 (0x07), starting from 0x00, most significant bit first (SMBus PEC, many sensors). The judge sends the bytes in hex: <code>31 32 33</code>. "123456789" must give 0xF4 (the standard check value).',
 steps:['crc = 0. For each byte: crc ^= byte.','8 times: if the top bit (0x80) is set, crc = (crc &lt;&lt; 1) ^ 0x07, else crc &lt;&lt;= 1; keep 8 bits.'],hints:['Keep crc in a uint8_t, or mask with 0xFF after each shift.'],
 starter:'uint8_t crc8(const uint8_t *d, int n) {\n    /* TODO */\n    (void)d; (void)n;\n    return 0;\n}',
 main:'        uint8_t b[32]; int n = 0; while (*p && n < 32) { b[n++] = (uint8_t)num(&p); while (*p == \' \') p++; }\n        put_x(crc8(b, n), 2);',
 tests:[['0x31 0x32 0x33 0x34 0x35 0x36 0x37 0x38 0x39','0xF4'],['0x00','0x00'],['0x01','0x07'],['0xFF','0xF3'],['0xBE 0xEF','0x1A']],groups:[['"123456789" gives the check value 0xF4',0,1],['Single bytes',1,4],['Two bytes',4,5]]});
// ---------- 38. CRC-16 (Modbus)
prCDefine('pr-c-crc16',{title:'CRC-16 of a Modbus frame',brief:'polynomial 0xA001 (reflected 0x8005), start 0xFFFF.',
 text:'Write <code>uint16_t crc16_modbus(const uint8_t *d, int n)</code>: start with 0xFFFF; for each byte XOR it into the low byte, then 8 times shift right and XOR 0xA001 when the bit shifted out was 1. A Modbus RTU frame ends with this CRC, low byte first. "123456789" gives 0x4B37; the request 01 03 00 00 00 0A gives 0xCDC5 (sent as C5 CD).',
 steps:['crc = 0xFFFF.','For each byte: crc ^= byte; then 8 times: if (crc &amp; 1) crc = (crc &gt;&gt; 1) ^ 0xA001; else crc &gt;&gt;= 1.'],hints:['This is the bit-reversed form of polynomial 0x8005: that is why it shifts right.'],
 starter:'uint16_t crc16_modbus(const uint8_t *d, int n) {\n    /* TODO */\n    (void)d; (void)n;\n    return 0;\n}',
 main:'        uint8_t b[32]; int n = 0; while (*p && n < 32) { b[n++] = (uint8_t)num(&p); while (*p == \' \') p++; }\n        put_x(crc16_modbus(b, n), 4);',
 tests:[['0x31 0x32 0x33 0x34 0x35 0x36 0x37 0x38 0x39','0x4B37'],['0x01 0x03 0x00 0x00 0x00 0x0A','0xCDC5'],['0x01 0x06 0x20 0x00 0x00 0x01','0xCA43'],['0x00','0x40BF']],groups:[['"123456789" gives the check value 0x4B37',0,1],['Modbus requests',1,3],['A single byte',3,4]]});
// ---------- 39. Debounce in software
prCDefine('pr-c-debounce',{title:'Debounce a switch in software',brief:'the level changes only after 5 equal samples in a row.',
 top:'struct deb { int stable; int count; };            /* the debounced level, and how many samples in a row differed from it */',
 text:'A switch chatters for a few milliseconds. Write <code>int debounce(struct deb *d, int raw)</code>, called once a millisecond with the raw level (0 or 1): it returns the debounced level, which changes only when the raw level has been different from it for 5 calls in a row (a sample equal to it starts the count again). The judge sends a line of samples like <code>1110000011</code> (it starts each line with stable = 1, count = 0) and expects the returned levels.',
 steps:['If raw equals stable: count = 0.','Else count + 1; when count reaches 5, stable = raw and count = 0.','Return stable.'],hints:['A single 0 in a run of 1s (a glitch) must not change anything.'],
 starter:'int debounce(struct deb *d, int raw) {\n    /* TODO */\n    (void)raw;\n    return d->stable;\n}',
 main:'        struct deb d = { 1, 0 };\n        for (const char *s = ln; *s; s++) uart_putc((char)(\'0\' + debounce(&d, *s == \'1\')));',
 tests:[['1111111111','1111111111'],['1100000000','1111110000'],['1101011111','1111111111'],['0000011111','1111000001'],['1000010000011111','1111111111000001']],groups:[['A steady level stays',0,1],['Five low samples make it 0',1,2],['A glitch changes nothing',2,3],['Back to 1 after five high samples',3,5]]});
// ---------- 40. A moving average
prCDefine('pr-c-movavg',{title:'A moving average of 4 samples',brief:'smooth a noisy reading.',
 top:'struct avg { int32_t buf[4]; int n; int i; int32_t sum; };   /* the last samples, how many so far, where the next goes, their sum */',
 text:'Write <code>int32_t avg4(struct avg *a, int32_t x)</code>: add sample x and return the mean of the last 4 samples (of the samples so far while there are fewer than 4), rounded towards zero (C\'s /). Keep a running sum: no loop over the buffer. The judge sends a line of samples and starts each line with a cleared struct.',
 steps:['Take the oldest sample out of the sum when the buffer is full, then put x in its place and add it.','Move the index on (wrap at 4); count up to 4.','Return sum / n.'],hints:['With the running sum the cost is the same for 4 or 400 samples.'],
 starter:'int32_t avg4(struct avg *a, int32_t x) {\n    /* TODO */\n    return x;\n}',
 main:'        struct avg a; for (int k = 0; k < 4; k++) a.buf[k] = 0;\n        a.n = 0; a.i = 0; a.sum = 0; int first = 1;\n        while (*p) { int32_t x = (int32_t)num(&p); if (!first) uart_putc(\' \'); first = 0; put_i(avg4(&a, x)); while (*p == \' \') p++; }',
 tests:[['4 8 12 16','4 6 8 10'],['100 100 100 100 0 0 0 0','100 100 100 100 75 50 25 0'],['-4 -8 3 5 7','-4 -6 -3 -1 1'],['10','10']],groups:[['While it fills up',0,1],['A step goes through in 4 samples',1,2],['Negative numbers round towards zero',2,4]]});
// ---------- 41. Integer square root
prCDefine('pr-c-isqrt',{title:'Integer square root',brief:'the largest r with r x r <= x, no floating point.',
 text:'Write <code>uint32_t isqrt(uint32_t x)</code>: the largest r with r × r ≤ x, using integers only (the Cortex-M3 has no FPU). It must be right up to 0xFFFFFFFF.',
 steps:['Binary search between 0 and 65535, or the bit-by-bit method: try each bit of the result from bit 15 down, keep it if (r | bit)² ≤ x.'],hints:['r × r overflows 32 bits above 65535: keep r ≤ 65535, or compare x / r with r.'],
 starter:'uint32_t isqrt(uint32_t x) {\n    /* TODO */\n    return x;\n}',main:'        put_u(isqrt(num(&p)));',
 tests:[['0','0'],['1','1'],['15','3'],['16','4'],['17','4'],['1000000','1000'],['2147395600','46340'],['0xFFFFFFFF','65535']],groups:[['Small numbers',0,5],['Large numbers',5,7],['The largest 32-bit number',7,8]]});
// ---------- 42. A command parser
prCDefine('pr-c-cmdparse',{title:'Parse commands from a terminal',brief:'LED ON, LED OFF, LED?, SET n, GET.',
 text:'Write <code>void handle(const char *cmd, char *reply)</code>: <code>LED ON</code> / <code>LED OFF</code> switch a (pretend) LED and reply <code>OK</code>; <code>LED?</code> replies <code>ON</code> or <code>OFF</code>; <code>SET n</code> stores n (0-100) and replies <code>OK</code>, a value above 100 replies <code>ERR</code>; <code>GET</code> replies the stored value; anything else replies <code>ERR</code>. The LED starts OFF and the value at 0; keep them in static variables.',
 steps:['Compare the start of cmd with each command (write a small starts-with function, or compare character by character).','For SET, read the digits after the space.','Write the reply into reply (end it with 0).'],hints:['"LED ONX" is not "LED ON": compare the whole command.'],
 starter:'void handle(const char *cmd, char *reply) {\n    /* TODO */\n    (void)cmd;\n    reply[0] = 0;\n}',main:'        char r[32]; handle(ln, r); put_s(r);',
 tests:[['LED?','OFF'],['LED ON','OK'],['LED?','ON'],['LED OFF','OK'],['LED?','OFF'],['GET','0'],['SET 42','OK'],['GET','42'],['SET 101','ERR'],['GET','42'],['HELLO','ERR'],['LED ONX','ERR']],
 groups:[['LED ON / OFF / LED?',0,5],['SET and GET',5,8],['A value above 100 is refused',8,10],['Unknown commands give ERR',10,12]]});
// ---------- 43. Fixed-point multiply (Q15)
prCDefine('pr-c-q15',{title:'Fixed-point multiply (Q15)',brief:'fractions in 16-bit integers, rounded and saturated.',
 text:'In Q15 a 16-bit integer x means x / 32768 (-1 ≤ value &lt; 1). Write <code>int16_t q15_mul(int16_t a, int16_t b)</code>: the product in Q15, rounded to the nearest (add 0x4000 before the shift), and saturated: -1 × -1 = +1 does not fit, so it gives 32767. The judge sends <code>a b</code>.',
 steps:['Multiply in 32 bits: int32_t p = (int32_t)a * b.','Round and scale: (p + 0x4000) &gt;&gt; 15.','If the result is above 32767, return 32767.'],hints:['Only -32768 × -32768 overflows.','&gt;&gt; on a negative int is an arithmetic shift on GCC for ARM.'],
 starter:'int16_t q15_mul(int16_t a, int16_t b) {\n    /* TODO */\n    (void)b;\n    return a;\n}',main:'        int16_t a = (int16_t)num(&p), b = (int16_t)num(&p); put_i(q15_mul(a, b));',
 tests:[['16384 16384','8192'],['32767 32767','32766'],['-16384 16384','-8192'],['1 16384','1'],['3 16384','2'],['-32768 -32768','32767'],['-32768 32767','-32767'],['0 -32768','0']],
 groups:[['0.5 x 0.5 = 0.25 and others',0,3],['Rounded to the nearest',3,5],['-1 x -1 saturates to 32767',5,6],['The other extremes',6,8]]});
// ---------- 44. A state machine
prCDefine('pr-c-fsm',{title:'A traffic-light state machine',brief:'a transition function from (state, event) to the next state.',
 top:'enum light { RED, GREEN, YELLOW };',
 text:'Write <code>enum light next_state(enum light s, char ev)</code>. Events: <code>T</code> (the timer ran out) moves RED → GREEN → YELLOW → RED; <code>P</code> (a pedestrian pressed the button) turns GREEN into YELLOW at once and is ignored in the other states; <code>E</code> (emergency) goes to RED from any state. Any other event changes nothing. The judge sends a line of events (each line starts in RED) and expects the state after each, as R, G or Y.',
 steps:['A switch on the state, and in each case a switch (or ifs) on the event.','Handle E first: it wins in every state.'],hints:['A table next[3][event] is the other classic way: interviewers like both.'],
 starter:'enum light next_state(enum light s, char ev) {\n    /* TODO */\n    (void)ev;\n    return s;\n}',
 main:'        enum light s = RED;\n        for (const char *e = ln; *e; e++) { s = next_state(s, *e); uart_putc("RGY"[s]); }',
 tests:[['TTT','GYR'],['TP','GY'],['PPT','RRG'],['TTE','GYR'],['TPPT','GYYR'],['TXT','GGY'],['TETT','GRGY']],groups:[['The timer cycles R, G, Y',0,1],['The button only acts in GREEN',1,3],['E goes to RED',3,4],['Other events change nothing',4,7]]});
// ---------- 45. SLIP framing
prCDefine('pr-c-slip',{title:'Frame a packet with SLIP',brief:'escape the special bytes and mark the ends (RFC 1055).',
 text:'SLIP sends a packet between two END bytes (0xC0). Inside, an END byte becomes ESC ESC_END (0xDB 0xDC) and an ESC byte (0xDB) becomes ESC ESC_ESC (0xDB 0xDD). Write <code>int slip_encode(const uint8_t *in, int n, uint8_t *out)</code>: the frame (C0, the escaped data, C0) in out, returning its length. The judge sends the bytes in hex and expects the frame in hex.',
 steps:['out[0] = END.','For each byte: END → ESC, ESC_END; ESC → ESC, ESC_ESC; anything else as it is.','End with END and return the length.'],hints:['The output can be twice as long as the input, plus 2.'],
 starter:'#define END 0xC0\n#define ESC 0xDB\n#define ESC_END 0xDC\n#define ESC_ESC 0xDD\nint slip_encode(const uint8_t *in, int n, uint8_t *out) {\n    /* TODO */\n    (void)in; (void)n; (void)out;\n    return 0;\n}',
 main:'        uint8_t b[24], o[52]; int n = 0; while (*p && n < 24) { b[n++] = (uint8_t)num(&p); while (*p == \' \') p++; }\n        int m = slip_encode(b, n, o); for (int i = 0; i < m; i++) { if (i) uart_putc(\' \'); put_x(o[i], 2); }',
 tests:[['0x01 0x02','0xC0 0x01 0x02 0xC0'],['0xC0','0xC0 0xDB 0xDC 0xC0'],['0xDB','0xC0 0xDB 0xDD 0xC0'],['0x7E 0xC0 0xDB 0x00','0xC0 0x7E 0xDB 0xDC 0xDB 0xDD 0x00 0xC0'],['0xDC 0xDD','0xC0 0xDC 0xDD 0xC0']],
 groups:[['Plain bytes between two END bytes',0,1],['END and ESC are escaped',1,4],['ESC_END and ESC_ESC on their own are not',4,5]]});
// ---------- 46. A small printf
prCDefine('pr-c-printf',{title:'A small sprintf',brief:'%d %u %x %X %c %% and a zero-padded width, without the C library.',slow:0.004,
 text:'Write <code>int mini_sprintf(char *out, const char *fmt, int32_t a, int32_t b)</code>: copy fmt to out, replacing each conversion with the next argument (a, then b): <code>%d</code> signed decimal, <code>%u</code> unsigned decimal, <code>%x</code> / <code>%X</code> hexadecimal in small / capital letters, <code>%c</code> one character, <code>%%</code> a percent sign; a width like <code>%04X</code> or <code>%5d</code> pads on the left (with 0s when it starts with 0, else spaces). End out with 0; return its length. The judge sends <code>format|a|b</code>.',
 steps:['Walk through fmt; copy normal characters.','At %: read an optional 0, then digits for the width, then the conversion letter.','Turn the argument into digits in a small buffer (right to left), add the sign, pad to the width, copy.'],hints:['For %d of a negative number with zero padding, the minus sign comes before the zeros (%05d of -42 is -0042).','%u and %x take the argument as a uint32_t.'],
 starter:'int mini_sprintf(char *out, const char *fmt, int32_t a, int32_t b) {\n    /* TODO */\n    (void)a; (void)b;\n    int n = 0; while (fmt[n]) { out[n] = fmt[n]; n++; }\n    out[n] = 0; return n;\n}',
 main:'        char f[48]; int k = 0; while (*p && *p != \'|\' && k < 47) f[k++] = *p++; f[k] = 0;\n        if (*p == \'|\') p++;\n        int32_t a = (int32_t)num(&p);\n        if (*p == \'|\') p++;\n        int32_t b = (int32_t)num(&p);\n        char o[80]; mini_sprintf(o, f, a, b); put_s(o);',
 tests:[['T=%d C|25|0','T=25 C'],['%d,%d|-7|123','-7,123'],['%u|-1|0','4294967295'],['0x%x / 0x%X|255|48879','0xff / 0xBEEF'],['%c%c|72|105','Hi'],['100%%|0|0','100%'],['[%5d]|42|0','[   42]'],['%04X|10|0','000A'],['%05d|-42|0','-0042']],
 groups:[['%d with one and two arguments',0,2],['%u, %x and %X',2,4],['%c and %%',4,6],['Width and zero padding',6,9]]});
// ---------- 47. A PI(D) controller step
prCDefine('pr-c-pid',{title:'One step of a PID controller in integers',brief:'gains in 1/256, the output limited to 0-1000, the integral limited (anti-windup).',
 top:'struct pid { int32_t kp, ki, kd;                  /* gains x 256 */\n             int32_t imax;                         /* the integral stays within -imax ... +imax */\n             int32_t integ, prev_e; };',
 text:'Write <code>int32_t pid_step(struct pid *c, int32_t sp, int32_t pv)</code> exactly as follows: e = sp − pv; integ += e, then limited to −imax … +imax; d = e − prev_e, then prev_e = e; u = (kp·e + ki·integ + kd·d) / 256 (C\'s division); u limited to 0 … 1000; return u. The judge sends <code>kp ki kd imax sp pv1 pv2 …</code> (integ and prev_e start at 0) and expects u for each pv.',
 steps:['Follow the steps in order: the limits on the integral and on u are what keeps a real loop stable.','Use int32_t everywhere.'],hints:['Limiting the integral is "anti-windup": without it, a long error charges the integral so much that the output overshoots for a long time.'],
 starter:'int32_t pid_step(struct pid *c, int32_t sp, int32_t pv) {\n    /* TODO */\n    (void)c; (void)sp; (void)pv;\n    return 0;\n}',
 main:'        struct pid c; c.kp = (int32_t)num(&p); c.ki = (int32_t)num(&p); c.kd = (int32_t)num(&p); c.imax = (int32_t)num(&p); c.integ = 0; c.prev_e = 0;\n        int32_t sp = (int32_t)num(&p); int first = 1;\n        while (*p) { while (*p == \' \') p++; if (!*p) break; int32_t pv = (int32_t)num(&p); if (!first) uart_putc(\' \'); first = 0; put_i(pid_step(&c, sp, pv)); }',
 tests:[['512 0 0 1000 100 0 50 90 100','200 100 20 0'],['256 64 0 1000 100 0 0 0 0','125 150 175 200'],['256 64 0 150 100 0 0 0 0','125 137 137 137'],['256 0 512 1000 100 0 50 50','300 0 50'],['2560 0 0 1000 1000 0 500','1000 1000'],['256 0 0 1000 0 100','0']],
 groups:[['P only',0,1],['The integral adds up',1,2],['Anti-windup: the integral stops at imax',2,3],['The D term reacts to the change of the error',3,4],['The output is limited to 0 ... 1000',4,6]]});
// ---------- 48. A fixed-block allocator
prCDefine('pr-c-pool',{title:'A fixed-block memory pool',brief:'malloc without the heap: 8 blocks of 16 bytes, O(1) alloc and free.',
 top:'#define NBLK 8\n#define BLKSZ 16\nstatic uint8_t pool[NBLK][BLKSZ];                /* the memory handed out, 16 bytes at a time */',
 text:'Embedded code avoids malloc (fragmentation, no bound on its time). Write <code>void pool_init(void)</code>, <code>void *blk_alloc(void)</code> (NULL when all 8 blocks are in use) and <code>void blk_free(void *p)</code> (NULL is ignored) with a free list: the free blocks are chained through their own first bytes, alloc takes the block at the head, free puts the block back at the head. So after pool_init the blocks come out in order 0, 1, 2…, and a freed block is the next one handed out. The judge calls pool_init once, then sends <code>A</code> (expects the block\'s number or NULL) or <code>F n</code> (frees block n, expects OK).',
 steps:['pool_init: link block 0 → 1 → … → 7 → NULL by storing the next pointer in each block\'s first bytes; head = block 0.','alloc: take head, head = the pointer stored in it.','free: store head in the block, head = the block.'],hints:['A void * fits in 16 bytes; copy it with memcpy-like code or a cast to void **.'],
 starter:'void pool_init(void) {\n    /* TODO: chain the blocks */\n}\nvoid *blk_alloc(void) {\n    /* TODO */\n    return 0;\n}\nvoid blk_free(void *p) {\n    /* TODO */\n    (void)p;\n}',
 main:'        static int ready = 0; if (!ready) { pool_init(); ready = 1; }\n        if (ln[0] == \'A\') { void *b = blk_alloc(); if (!b) put_s("NULL"); else put_i((int32_t)(((uint8_t *)b - &pool[0][0]) / BLKSZ)); }\n        else { p = ln + 1; blk_free(pool[num(&p) & 7]); put_s("OK"); }',
 tests:[['A','0'],['A','1'],['A','2'],['F 1','OK'],['A','1'],['A','3'],['A','4'],['A','5'],['A','6'],['A','7'],['A','NULL'],['F 4','OK'],['F 2','OK'],['A','2'],['A','4'],['A','NULL']],
 groups:[['Blocks come out in order after pool_init',0,3],['A freed block is handed out next',3,5],['NULL when all 8 are in use',5,11],['Last freed, first out',11,16]]});
// ================= Peripheral interview problems (21 Dec 2026): GPIO, timers, PWM, ADC, interrupts, UART, I2C, SPI on both boards =================
const PRX={lpc1768:{leds:['P1.18','P1.20','P1.21','P1.23'],rgb:['P2.0','P2.1','P2.2'],cap:'P1.26',capHow:'P1.26 (CAP0.0)',adc3:[['P1.31',5],['P0.23',0],['P0.24',1]],
  i2cBus:2,i2cHow:'I2C2: SDA P0.10, SCL P0.11',sda:'P0.10',scl:'P0.11',spiBus:1,sck:'P0.7',mosi:'P0.9',latch:'P0.6',spiHow:'SSP1: SCK P0.7, MOSI P0.9; RCLK on P0.6'},
 bluepill:{leds:['PB12','PB13','PB14','PB15'],rgb:['PA6','PA7','PB0'],cap:'PA0',capHow:'PA0 (TIM2_CH1)',adc3:[['PA1',1],['PA2',2],['PA3',3]],
  i2cBus:0,i2cHow:'I2C1: SCL PB6, SDA PB7',sda:'PB7',scl:'PB6',spiBus:0,sck:'PA5',mosi:'PA7',latch:'PA4',spiHow:'SPI1: SCK PA5, MOSI PA7; RCLK on PA4'}};
// a clean button (no bounce): low during each [start, length]
function prClean(presses){const f=t=>{for(const [t0,d] of presses)if(t>=t0&&t<t0+d)return 0;return 1};f.next=t=>{for(const [t0,d] of presses)for(const x of [t0,t0+d])if(x>t)return x;return null};return f}
// the duty of a PWM pin in the period around time t (from its exact edges); null when it does not switch there
function prDutyAt(H,pin,t){const e=H.pwmEdges(pin);let r=null;for(let i=0;i+2<e.length;i++)if(e[i][1]===1&&e[i+1][1]===0&&e[i+2][1]===1&&e[i][0]<=t+0.0015&&e[i+2][0]>=t-0.0015){r={d:(e[i+1][0]-e[i][0])/(e[i+2][0]-e[i][0]),p:e[i+2][0]-e[i][0]};if(e[i][0]>=t-0.0015)break}return r}
const prLines=(H,re)=>{const o=[];let m;const g=new RegExp(re.source,'g');while((m=g.exec(H.ser)))o.push({m,t:H.serTime(m.index+m[0].length-1)});return o};
const prLed4=(b)=>prCircuit(b,PRX[b].leds.map((p,i)=>prLedPart(b,p,['red','yellow','green','blue'][i])));

// ---------- 49. A running light
prDefine('pr-running-light',BOTH,b=>{const B=PRB[b],X=PRX[b],lpc=b==='lpc1768';return{
 pins:[['LEDs',X.leds.join(', ')]],
 text:`Four LEDs on <code>${X.leds.join('</code>, <code>')}</code>: light one at a time, moving on every 200 ms (${X.leds[0]} first, after ${X.leds[3]} back to ${X.leds[0]}), for ever.`,
 steps:['Make the four pins outputs.','Keep the index of the lit LED; every 200 ms turn it off, add 1 (back to 0 after 3) and turn the next one on.'],
 hints:['index = (index + 1) &amp; 3 wraps 3 back to 0.',lpc?'On the LPC1768 the four are the mbed LEDs; FIOSET / FIOCLR of LPC_GPIO1.':'PB12-PB15 are in GPIOB->CRH (gpio_cfg does it).'],
 circuit:prLed4(b),run:{tmax:1.0},
 starter:prUartStarter(b,{what:`LEDs on ${X.leds.join(', ')}.`,setup:'    /* TODO 1: the four LED pins as outputs */\n    int i = 0;',loop:'        /* TODO 2: only LED i on, wait 200 ms, i to the next LED */\n        (void)i;'}),
 checks:[
  {t:'The four pins are outputs',f:H=>{const n=X.leds.filter(p=>!H.isOut(p));return !n.length||`${n.join(', ')} ${n.length>1?'are':'is'} not an output.`}},
  {t:'One LED at a time, in order, 200 ms each',f:H=>{const lit=t=>X.leds.map((p,i)=>H.levelAt(p,t)===1?i:-1).filter(i=>i>=0).join(',');
    for(const [t,w] of [[0.1,'0'],[0.3,'1'],[0.5,'2'],[0.7,'3'],[0.9,'0']]){const g=lit(t);if(g!==w)return `At ${t*1000} ms ${g?'LED '+g.split(',').map(i=>X.leds[i]).join(' and ')+(g.includes(',')?' are':' is'):'no LED is'} lit; it should be ${X.leds[+w]} alone.`}return true}},
  {t:'Each step is 200 ms',f:H=>{const r=H.edges(X.leds[0]).filter(t=>H.levelAt(X.leds[0],t+1e-6)===1);if(r.length<2)return `${X.leds[0]} came on only ${r.length} time(s) in 1 s.`;const p=r[1]-r[0];return Math.abs(p-0.8)<0.008||`The light goes round in ${pbMs(p)}; four steps of 200 ms make 800 ms.`}}]}});

// ---------- 50. SOS in Morse code
prDefine('pr-sos',BOTH,b=>{const B=PRB[b],U=0.15;return{
 pins:[['LED',B.led]],
 text:`Blink SOS in Morse code on <code>${B.led}</code>, starting at once: a dot is 150 ms on, a dash 450 ms on; the gap inside a letter is 150 ms, between letters 450 ms, and after SOS 1050 ms before it starts again.`,
 steps:['Write dot() and dash(): LED on, wait, LED off, wait 150 ms.','S = three dots, O = three dashes; after each letter wait 300 ms more (450 in all).','After SOS wait 900 ms more (1050 in all) and repeat.'],
 hints:['Write the pattern as a string ("...---...") and walk through it: one loop instead of nine calls.'],
 circuit:prCircuit(b,[prLedPart(b,B.led)]),run:{tmax:5.4},
 starter:prUartStarter(b,{what:`LED on ${B.led}.`,setup:'    /* TODO 1: the LED pin as an output */',loop:'        /* TODO 2: S O S, then the long gap */'}),
 checks:[
  {t:'Dots 150 ms and dashes 450 ms on',f:H=>{const e=H.edges(B.led),on=[];for(let i=0;i+1<e.length;i++)if(H.levelAt(B.led,e[i]+1e-6)===1)on.push(e[i+1]-e[i]);if(e.length&&H.levelAt(B.led,e[0]+1e-6)===0)on.unshift(e[0]);
    if(on.length<9)return `Only ${on.length} flashes; SOS has 9.`;const w=[1,1,1,3,3,3,1,1,1];for(let i=0;i<9;i++)if(Math.abs(on[i]-w[i]*U)>0.006)return `Flash ${i+1} is ${pbMs(on[i])} on; it should be ${w[i]*150} ms (${w[i]>1?'a dash':'a dot'}).`;return true}},
  {t:'Gaps of 150 ms inside a letter, 450 ms between letters',f:H=>{const e=H.edges(B.led),off=[];for(let i=0;i+1<e.length;i++)if(H.levelAt(B.led,e[i]+1e-6)===0)off.push(e[i+1]-e[i]);const w=[1,1,3,1,1,3,1,1];if(off.length<8)return 'Not enough gaps were seen.';
    for(let i=0;i<8;i++)if(Math.abs(off[i]-w[i]*U)>0.006)return `Gap ${i+1} is ${pbMs(off[i])}; it should be ${w[i]*150} ms.`;return true}},
  {t:'1050 ms after SOS, then it starts again',f:H=>{const e=H.edges(B.led),off=[];for(let i=0;i+1<e.length;i++)if(H.levelAt(B.led,e[i]+1e-6)===0)off.push(e[i+1]-e[i]);return off.length>8&&Math.abs(off[8]-7*U)<0.01||`After SOS the LED stays off ${off.length>8?pbMs(off[8]):'too long (no second SOS)'}; it should be 1050 ms.`}}]}});

// ---------- 51. Mix a colour on an RGB LED
prDefine('pr-rgb',BOTH,b=>{const X=PRX[b],lpc=b==='lpc1768';return{
 pins:[['Red, green, blue',X.rgb.join(', ')+(lpc?' (PWM1.1-1.3)':' (TIM3 CH1-CH3)')]],
 text:`An RGB LED (common cathode) on <code>${X.rgb.join('</code>, <code>')}</code>. With hardware PWM at 1 kHz, make red 80 %, green 40 % and blue 10 % (an orange-pink). The loop stays empty.`,
 steps:lpc?['Give P2.0-P2.2 to PWM1.1-PWM1.3 (PINSEL4).','MR0 = 999 (1 ms at PCLK 1 MHz), MR1 = 800, MR2 = 400, MR3 = 100; latch them all (LER).','Enable outputs 1-3 (PCR bits 9-11), reset on MR0 (MCR), start in PWM mode (TCR).']:['PA6, PA7, PB0 are TIM3 CH1, CH2, CH3: alternate-function push-pull.','PSC = 7, ARR = 999: 1 kHz. CCR1 = 800, CCR2 = 400, CCR3 = 100.','PWM mode 1 on the three channels (CCMR1, CCMR2), CC1E / CC2E / CC3E (CCER), CEN.'],
 hints:['One timer, three compare channels: the three outputs share the period.'],
 circuit:prCircuit(b,[{type:'rgb',attrs:{common:'cathode'},wires:[['R',X.rgb[0],'red'],['G',X.rgb[1],'green'],['B',X.rgb[2],'blue'],['COM',PRB[b].gnd,'black']]}]),run:{tmax:0.03},
 starter:prUartStarter(b,{what:`RGB LED: R ${X.rgb[0]}, G ${X.rgb[1]}, B ${X.rgb[2]}.`,systick:false,setup:'    /* TODO: three PWM channels at 1 kHz: 80 %, 40 %, 10 % */',loop:'        /* nothing: the timer does it */'}),
 checks:[0,1,2].map(i=>({t:`${['Red','Green','Blue'][i]} (${X.rgb[i]}): 1 kHz, ${[80,40,10][i]} %`,f:H=>{const d=prDutyAt(H,X.rgb[i],0.02);if(!d)return `${X.rgb[i]} has no PWM signal.`;
   if(Math.abs(d.p-0.001)>0.00002)return `The period on ${X.rgb[i]} is ${(d.p*1e6).toFixed(0)} µs; it should be 1000 µs.`;return Math.abs(d.d-[0.8,0.4,0.1][i])<0.015||`${X.rgb[i]} is high ${(d.d*100).toFixed(1)} % of the time; it should be ${[80,40,10][i]} %.`}}))}});

// ---------- 52. A 300 ms beep
prDefine('pr-tone',BOTH,b=>{const B=PRB[b];return{
 pins:[['Buzzer (PWM)',B.pwmHow]],
 text:`A buzzer on <code>${B.pwm}</code>: play a 1 kHz tone (a square wave, 50 %) for 300 ms from the start, then silence: the pin stays low.`,
 steps:['Start the timer\'s PWM at 1 kHz, 50 %.','Wait 300 ms (SysTick).','Make the output low for good (compare value 0).'],hints:['Stopping the counter can leave the pin high: set the duty to 0 instead.'],
 circuit:prCircuit(b,[{type:'buzz',wires:[['1',B.pwm,'orange'],['2',B.gnd,'black']]}]),run:{tmax:0.5},
 starter:prUartStarter(b,{what:`Buzzer on ${B.pwmHow}.`,setup:'    /* TODO 1: 1 kHz, 50 % PWM on the buzzer pin */\n    /* TODO 2: after 300 ms, silence (the pin low) */',loop:'        /* nothing */'}),
 checks:[
  {t:'A 1 kHz square wave',f:H=>{const d=prDutyAt(H,B.pwm,0.1);if(!d)return `There is no tone on ${B.pwm} at 100 ms.`;if(Math.abs(d.p-0.001)>0.00002)return `The period is ${(d.p*1e6).toFixed(0)} µs; 1 kHz is 1000 µs.`;return Math.abs(d.d-0.5)<0.02||`It is high ${(d.d*100).toFixed(1)} % of the time; a square wave is 50 %.`}},
  {t:'For 300 ms, then the pin stays low',f:H=>{const e=H.pwmEdges(B.pwm).filter(x=>x[1]===1).map(x=>x[0]);if(!e.length)return 'There is no tone on the pin at all.';const last=e[e.length-1];
    if(last<0.29)return `The tone stops after ${pbMs(last)}; it should last 300 ms.`;if(last>0.302)return `The tone goes on until ${pbMs(last)}; it should stop at 300 ms.`;const lv=H.pwmEdges(B.pwm).filter(x=>x[0]<0.45).pop();return !lv||lv[1]===0||'After the tone the pin stays high: make it low (duty 0).'}}]}});

// ---------- 53. A heartbeat
prDefine('pr-heartbeat',BOTH,b=>{const B=PRB[b];return{
 pins:[['LED',B.led]],
 text:`Make the LED on <code>${B.led}</code> beat like a heart: on 100 ms, off 100 ms, on 100 ms, then off until the next second, starting at once.`,
 steps:['Count milliseconds with SysTick.','Within each second (ms % 1000) the LED is on from 0 to 100 and from 200 to 300.'],hints:['Working from ms % 1000 keeps the beat in step even if something takes a while.'],
 circuit:prCircuit(b,[prLedPart(b,B.led)]),run:{tmax:2.5},
 starter:prUartStarter(b,{what:`LED on ${B.led}.`,setup:'    /* TODO 1: the LED pin as an output */',loop:'        /* TODO 2: on in 0-100 ms and 200-300 ms of each second */'}),
 checks:[{t:'Two 100 ms flashes at the start of every second',f:H=>{for(const [t,w] of [[0.05,1],[0.15,0],[0.25,1],[0.5,0],[0.95,0],[1.05,1],[1.15,0],[1.25,1],[1.6,0],[2.05,1],[2.25,1]])if(H.levelAt(B.led,t)!==w)return `At ${t*1000} ms the LED is ${w?'off':'on'}; it should be ${w?'on':'off'}.`;return true}},
  {t:'Exactly on time',f:H=>{const e=H.edges(B.led),want=[0.1,0.2,0.3,1.0,1.1,1.2,1.3];for(const w of want)if(!e.some(t=>Math.abs(t-w)<0.003))return `There is no change of the LED at ${w*1000} ms (within 3 ms).`;return true}}]}});

// ---------- 54. Average the ADC
prDefine('pr-adc-avg',BOTH,b=>{const B=PRB[b],lpc=b==='lpc1768';let k=0;const base=t=>t<0.5?2000:1000,f=t=>base(t)+((k++)&1?300:-300);return{
 pins:[['Potentiometer',B.adcHow],['Serial out',B.tx+', '+B.baud+' baud']],
 text:`The signal on <code>${B.adc}</code> is noisy: each sample is 300 counts above or below the true value. Every 200 ms, take 16 samples in a row, print their mean as <code>avg = 2000</code>.`,
 steps:['Set up the ADC as in "Read a potentiometer".','Every 200 ms: 16 conversions, add them up in a uint32_t, divide by 16 (or shift by 4).'],hints:['A sum of 16 12-bit values needs 16 bits: a uint32_t is safe.'],
 circuit:prCircuit(b,[prPotPart(b)]),run:{tmax:1.1,analog:{[B.adcCh]:t=>f(t)}},
 starter:prUartStarter(b,{what:`Potentiometer on ${B.adcHow}.`,setup:'    /* TODO 1: the ADC on the potentiometer\'s pin */',loop:'        /* TODO 2: every 200 ms: 16 samples, print "avg = <mean>" */'}),
 checks:[{t:'A value every 200 ms',f:H=>{const L=prLines(H,/avg = (\d+)\n/);if(L.length<4)return H.ser?`${L.length} values in 1 s; print one every 200 ms.`:'Nothing arrived on the Serial Monitor.';const p=pbMed(L.slice(1).map((x,i)=>x.t-L[i].t));return Math.abs(p-0.2)<0.01||`The values come every ${pbMs(p)}; it should be 200 ms.`}},
  {t:'The mean of 16 samples (the noise cancels out)',f:H=>{const L=prLines(H,/avg = (\d+)\n/);if(!L.length)return 'No "avg = " lines.';for(const x of L){const v=+x.m[1],want=base(x.t-0.01);if(Math.abs(v-want)>5&&!(x.t>0.45&&x.t<0.56))return `At ${pbMs(x.t)} you printed ${v}; the true value is ${want}${Math.abs(Math.abs(v-want)-300)<5?' (one sample, not a mean of 16)':''}.`}return true}}]}});

// ---------- 55. The potentiometer sets the LED's brightness
prDefine('pr-pot-led',BOTH,b=>{const B=PRB[b],f=t=>Math.min(4095,Math.max(0,t*4095));return{
 pins:[['Potentiometer',B.adcHow],['LED (PWM)',B.pwmHow]],
 text:`Make the brightness of the LED on <code>${B.pwm}</code> follow the potentiometer on <code>${B.adc}</code>: PWM at 1 kHz with duty = ADC value / 4095, updated at least every 10 ms.`,
 steps:['Start the PWM at 1 kHz (period 1000 counts).','In the loop: read the ADC, set the compare value to value x 1000 / 4095.'],hints:['Multiply before dividing: value * 1000 / 4095 (a uint32_t holds it).'],
 circuit:prCircuit(b,[prPotPart(b),prLedPart(b,B.pwm)]),run:{tmax:1.0,analog:{[B.adcCh]:f}},
 starter:prUartStarter(b,{what:`Potentiometer on ${B.adcHow}, LED on ${B.pwmHow}.`,setup:'    /* TODO 1: the ADC and a 1 kHz PWM on the LED */',loop:'        /* TODO 2: duty = ADC / 4095 */'}),
 checks:[{t:'1 kHz PWM on the LED',f:H=>{const d=prDutyAt(H,B.pwm,0.5);if(!d)return `${B.pwm} has no PWM at 500 ms.`;return Math.abs(d.p-0.001)<0.00002||`The period is ${(d.p*1e6).toFixed(0)} µs; it should be 1000 µs.`}},
  {t:'The duty follows the knob',f:H=>{for(const t of [0.25,0.5,0.75]){const d=prDutyAt(H,B.pwm,t),w=f(t-0.006)/4095;if(!d)return `No PWM at ${t*1000} ms.`;if(Math.abs(d.d-w)>0.03)return `At ${t*1000} ms the knob is at ${(w*100).toFixed(0)} % but the LED is at ${(d.d*100).toFixed(0)} %.`}return true}}]}});

// ---------- 56. Count edges in an interrupt
prDefine('pr-isr-count',BOTH,b=>{const B=PRB[b],lpc=b==='lpc1768',P=[[0.1,0.05],[0.3,0.05],[0.65,0.05],[0.8,0.05]],F=prClean(P);return{
 pins:[['Button',B.btnHow],['Serial out',B.tx+', '+B.baud+' baud']],
 text:`Count the presses of the button on <code>${B.btn}</code> in its interrupt (falling edge; this button does not bounce), and print <code>presses = N</code> from the main loop every 500 ms. The counter is shared between the interrupt and the loop: declare it <code>volatile</code>.`,
 steps:[lpc?'P2.11 is EINT1: PINSEL4, edge mode (EXTMODE), falling (EXTPOLAR), clear EXTINT, enable EINT1_IRQn.':'PA0 with its pull-up; EXTI line 0 on port A (AFIO), falling edge (FTSR), unmasked (IMR), enable EXTI0_IRQn.','In the handler: clear the flag, add 1.','In the loop: every 500 ms print the count.'],hints:['Without volatile the compiler may keep the count in a register in the loop and never see it change.'],
 circuit:prCircuit(b,[prBtnPart(b)]),run:{tmax:1.1,inputs:{[B.btn]:F}},
 starter:prUartStarter(b,{what:`Button on ${B.btnHow}.`,top:'static volatile uint32_t presses;\n/* TODO 2: the button\'s interrupt handler: clear its flag, presses++ */\n',setup:'    /* TODO 1: the button pin with its pull-up, its interrupt on the falling edge */\n    uint32_t next = 500;',loop:'        /* TODO 3: every 500 ms print "presses = <n>" */\n        (void)next;'}),
 checks:[{t:'The button\'s interrupt is enabled',f:H=>{const ise=H.reg(0xE000E100);return lpc?(((ise>>19)&1||(ise>>21)&1)?true:'Neither EINT1 nor the GPIO interrupt (EINT3) is enabled in the NVIC.'):((ise>>6)&1?true:'EXTI0_IRQn is not enabled in the NVIC.')}},
  prPullCheck(b),
  {t:'presses = 2 at 0.5 s and 4 at 1 s',f:H=>{const L=prLines(H,/presses = (\d+)\n/);if(L.length<2)return H.ser?`Expected two lines; got "${prSer(H.ser)}".`:'Nothing arrived on the Serial Monitor.';const a=L.find(x=>Math.abs(x.t-0.5)<0.02),c=L.find(x=>Math.abs(x.t-1.0)<0.02);
    if(!a||!c)return 'Print every 500 ms (at 0.5 s and 1.0 s).';return (+a.m[1]===2&&+c.m[1]===4)||`You printed ${a.m[1]} and ${c.m[1]}; there were 2 presses by 0.5 s and 4 by 1 s.`}}]}});

// ---------- 57. A hex dump of the flash
prDefine('pr-hexdump',BOTH,b=>{const B=PRB[b],lpc=b==='lpc1768',base=lpc?0:0x08000000;return{
 pins:[['Serial out',B.tx+', '+B.baud+' baud']],
 text:`Print the first 16 bytes of the flash (the start of the vector table, address <code>0x${base.toString(16).padStart(8,'0').toUpperCase()}</code>) once, as a hex dump line: the address, a colon, then the 16 bytes in two-digit capital hex separated by spaces: <code>${base.toString(16).padStart(8,'0').toUpperCase()}: 00 50 00 20 ...</code>`,
 steps:['Read the bytes through a const uint8_t * pointer set to the address.','Print each byte as two hex digits: "0123456789ABCDEF"[b >> 4], then [b &amp; 15].'],hints:['The first word is the initial stack pointer, the second the reset handler\'s address (odd: Thumb).'],
 circuit:{parts:[],wires:[]},run:{tmax:0.25},
 starter:prUartStarter(b,{what:'A hex dump.',systick:false,setup:'    /* TODO: print the address, ":", and the 16 bytes from it */',loop:'        /* nothing */'}),
 checks:[{t:'The address and 16 bytes in hex',f:H=>{const by=[];for(let i=0;i<16;i+=4){const w=H.reg(base+i);for(let k=0;k<4;k++)by.push(((w>>(8*k))&255).toString(16).toUpperCase().padStart(2,'0'))}
   const want=base.toString(16).toUpperCase().padStart(8,'0')+': '+by.join(' ');const got=(H.ser.split('\n')[0]||'').trim();return got===want||(H.ser?`You printed "${got}"; it should be "${want}".`:'Nothing arrived on the Serial Monitor.')}}]}});

// ---------- 58. Read a light sensor on I2C
prDefine('pr-lux',BOTH,b=>{const B=PRB[b],X=PRX[b],lpc=b==='lpc1768',lux=t=>t<0.6?345:1200;return{
 pins:[['I2C',X.i2cHow],['BH1750','0x23'],['Serial out',B.tx+', '+B.baud+' baud']],
 text:`A BH1750 light sensor at address 0x23 on ${X.i2cHow}. Every 500 ms: power it on (0x01), start one high-resolution measurement (0x20), wait 180 ms, read the two result bytes (high first) and print <code>lux = N</code> with N = raw / 1.2 (integers: raw x 10 / 12).`,
 steps:[lpc?'Power I2C2 (it is on after reset), give P0.10 / P0.11 to SDA2 / SCL2 (PINSEL0), 100 kHz at PCLK 1 MHz: I2SCLH = I2SCLL = 5.':'Clock GPIOB and I2C1; PB6 / PB7 alternate-function open-drain; CR2 = 8 (MHz), CCR = 40, TRISE = 9, PE.','Write 0x01, then 0x20 (a one-byte write each).','Wait 180 ms, read 2 bytes, lux = (b0 &lt;&lt; 8 | b1) x 10 / 12.'],hints:['The sensor drops back to power-down after a one-time measurement: power it on again each time.'],
 circuit:{parts:[{id:'lux1',type:'bh1750',x:PRB[b].x,y:PRB[b].y,attrs:{}}],wires:[['lux1:VCC',B.v33,'red'],['lux1:GND',B.gnd,'black'],['lux1:SCL',b+':'+X.scl,'yellow'],['lux1:SDA',b+':'+X.sda,'blue']]},
 run:{tmax:1.6,i2c:()=>[pbBH1750(X.i2cBus,lux)]},
 starter:prUartStarter(b,{what:`BH1750 at 0x23 on ${X.i2cHow}.`,setup:'    /* TODO 1: the I2C master at 100 kHz */',loop:'        /* TODO 2: every 500 ms: 0x01, 0x20, wait 180 ms, read 2 bytes, print "lux = <raw x 10 / 12>" */'}),
 checks:[{t:'The sensor is asked for one-time measurements',f:H=>H.i2c.some(x=>x[1]===0x46&&x[2])||(H.i2c.length?'The address phases did not reach 0x23 (0x46 to write).':'Nothing happened on the I2C bus.')},
  {t:'lux = 345, then 1200 after the light changes',f:H=>{const L=prLines(H,/lux = (\d+)\n/);if(!L.length)return H.ser?`Expected "lux = ..." lines; got "${prSer(H.ser)}".`:'Nothing arrived on the Serial Monitor.';
    if(+L[0].m[1]!==345)return `The first value is ${L[0].m[1]}; the sensor reads 345 lux (raw 414).`;const last=L[L.length-1];return +last.m[1]===1200||`The last value is ${last.m[1]}; after 0.6 s the light is 1200 lux.`}}]}});

// ---------- 59. Short and long press
prDefine('pr-long-press',BOTH,b=>{const B=PRB[b],P=[[0.2,0.15],[0.6,1.4],[2.3,0.1]];return{
 pins:[['Button',B.btnHow],['LED',B.led],['Serial out',B.tx+', '+B.baud+' baud']],
 text:`A short press of the button on <code>${B.btn}</code> (let go within 1 s) toggles the LED on <code>${B.led}</code>. Holding the button for 1 s sends <code>long press</code> as soon as the second is up (not at the release), and the LED does not change. The contacts bounce for about 1 ms: a bounce is not a press.`,
 steps:['Every 1 ms (SysTick) read the button; take its new level only once it has stayed the same for 20 ms.','On a press, note the time. If it is still held 1000 ms later, send "long press" once and mark the press as long.','On the release, toggle the LED unless the press was long.'],
 hints:['Toggle on the release, not the press: at the press you cannot know yet whether it will be a long one.','Three states are enough: UP, DOWN (counting) and LONG (already reported).'],
 circuit:prCircuit(b,[prBtnPart(b),prLedPart(b,B.led)]),run:{tmax:2.7,inputs:prBtn(b,P)},
 starter:prUartStarter(b,{what:`Button on ${B.btnHow}, LED on ${B.led}.`,setup:'    /* TODO 1: the LED pin as an output, the button pin as an input with its pull-up */',loop:'        /* TODO 2: debounce the button every 1 ms; a short press toggles the LED at the release,\n                   a press held for 1000 ms sends "long press" at once */'}),
 checks:[prPullCheck(b),
  {t:'A short press toggles the LED',f:H=>{if(H.levelAt(B.led,0.5)!==1)return 'After the first short press (0.2 s to 0.35 s) the LED is not on.';return H.levelAt(B.led,2.6)===0||'After the second short press (2.3 s) the LED is not off again.'}},
  {t:'A long press leaves the LED alone',f:H=>{const e=H.edges(B.led).filter(t=>t>0.5&&t<2.25);return !e.length||`The LED changed at ${pbMs(e[0])}, during the long press (0.6 s to 2.0 s).`}},
  {t:'"long press" once, 1 s after the press, while the button is still held',f:H=>{const n=H.ser.split('long press').length-1;
   if(n!==1)return n?`"long press" was sent ${n} times; send it once for each long press.`:(H.ser?`"long press" was never sent (got "${prSer(H.ser)}").`:'Nothing arrived on the Serial Monitor.');
   const t=H.serAt('long press');return (t>1.59&&t<1.66)||`"long press" arrived at ${pbMs(t)}; the button went down at 600 ms, so it should come at about 1600 ms${t>1.99?' (not at the release)':''}.`}}]}});

// ---------- 60. A stopwatch
prDefine('pr-stopwatch',BOTH,b=>{const B=PRB[b],P=[[0.3,0.08],[1.534,0.08],[1.9,0.08],[2.4,0.08]];return{
 pins:[['Button',B.btnHow],['Serial out',B.tx+', '+B.baud+' baud']],
 text:`A stopwatch on the button (<code>${B.btn}</code>): the first press starts it, the next press stops it and sends the time between the two presses in milliseconds, as <code>time = 1234 ms</code>. The press after that starts it again, and so on. The contacts bounce: time from the first edge of each press.`,
 steps:['Count milliseconds with SysTick.','Catch each press on its falling edge (interrupt or polling), but ignore edges until the button has been up again for 20 ms.','Start: keep the time. Stop: send the difference.'],
 hints:['If both presses are seen the same way, the delays cancel out: only the difference matters.'],
 circuit:prCircuit(b,[prBtnPart(b)]),run:{tmax:2.6,inputs:prBtn(b,P)},
 starter:prUartStarter(b,{what:`Button on ${B.btnHow}.`,setup:'    /* TODO 1: the button pin as an input with its pull-up */',loop:'        /* TODO 2: start / stop on each press (not on the bounces), send "time = <ms> ms" at each stop */'}),
 checks:[prPullCheck(b),{t:'time = 1234 ms, then time = 500 ms',f:H=>{const L=prLines(H,/time = (\d+) ms\n/);if(L.length<2)return H.ser?`Expected two times; got "${prSer(H.ser)}".`:'Nothing arrived on the Serial Monitor.';
  if(L.length>2)return `${L.length} times were sent; there were 2 start / stop pairs (a bounce counted as a press?).`;
  if(Math.abs(+L[0].m[1]-1234)>2)return `The first time is ${L[0].m[1]} ms; the presses were 1234 ms apart.`;return Math.abs(+L[1].m[1]-500)<=2||`The second time is ${L[1].m[1]} ms; the presses were 500 ms apart.`}},
  {t:'Each time is sent at the stop press',f:H=>{const L=prLines(H,/time = (\d+) ms\n/);if(L.length<2)return 'Not two times.';return (L[0].t>1.534&&L[0].t<1.6&&L[1].t>2.4&&L[1].t<2.47)||'Send the time right after the press that stops the watch.'}}]}});

// ---------- 61. A frequency meter
// a square wave from [[start time, Hz], ...]: f(t) is its level, f.next(t) its next edge
function prWave(segs,tmax){const e=[];let t=0;
 for(let i=0;i<segs.length;i++){const [t0,hz]=segs[i],t1=i+1<segs.length?segs[i+1][0]:tmax,h=0.5/hz;for(let x=Math.max(t,t0);x<t1;x+=h){e.push(x);t=x+h}}
 const at=t=>{let lo=0,hi=e.length;while(lo<hi){const m=(lo+hi)>>1;if(e[m]<=t)lo=m+1;else hi=m}return lo};
 const f=t=>at(t)&1?0:1;f.next=t=>{const i=at(t);return i<e.length?e[i]:null};return f}
prDefine('pr-freq-meter',BOTH,b=>{const B=PRB[b],X=PRX[b],lpc=b==='lpc1768';return{
 pins:[['Signal in',X.capHow],['Serial out',B.tx+', '+B.baud+' baud']],
 text:`A 3.3 V square wave is on <code>${X.cap}</code>. Measure its frequency with the timer's <b>input capture</b> (the time between two rising edges) and send it every 250 ms as <code>f = 1000 Hz</code>, in whole hertz and within 0.5 %. The frequency changes while the program runs.`,
 steps:lpc?['Power Timer 0 is on after reset; give P1.26 to CAP0.0 (PINSEL3 bits 21:20 = 11).','Let TC count at 1 MHz (PCLK) and capture on rising edges into CR0 with an interrupt (CCR = 5).','In TIMER0_IRQHandler: clear IR bit 4, period = CR0 - the last CR0 (unsigned subtraction handles the wrap).','Every 250 ms send 1 000 000 / period, rounded.']:['Clock TIM2; PA0 stays an input (TIM2_CH1).','PSC = 7: 1 MHz. ARR = 0xFFFF. CC1S = 01 (CCMR1): CH1 captures TI1, rising edge (CCER CC1P = 0), CC1E, CC1IE, start.','In TIM2_IRQHandler: period = CCR1 - the last CCR1, in 16 bits (unsigned subtraction handles the wrap).','Every 250 ms send 1 000 000 / period, rounded.'],
 hints:['Round with (1000000 + period / 2) / period.','Counting edges for 250 ms gives only 4 Hz resolution at 1 kHz. Timing one period with a 1 MHz count is good to one count: 0.1 % at 1 kHz, 0.25 % at 2.5 kHz.','For even more precision, time many periods at once: (edges - 1) x 1 000 000 / (last capture - first capture).'],
 circuit:{parts:[],wires:[]},run:{tmax:1.05,inputs:{[X.cap]:prWave([[0,1000],[0.5,2500]],1.1)}},
 starter:prUartStarter(b,{what:`A square wave on ${X.capHow}.`,top:'static volatile uint32_t period;      /* in timer ticks, set by the capture interrupt */\n/* TODO 2: the capture interrupt handler */\n',setup:'    /* TODO 1: the timer at 1 MHz, capturing the rising edges of the signal with an interrupt */\n    uint32_t next = 250;',loop:'        /* TODO 3: every 250 ms send "f = <Hz> Hz" */\n        (void)next;'}),
 checks:[{t:'f = 1000 Hz at the start',f:H=>{const L=prLines(H,/f = (\d+) Hz\n/);if(!L.length)return H.ser?`Expected "f = ... Hz" lines; got "${prSer(H.ser)}".`:'Nothing arrived on the Serial Monitor.';return Math.abs(+L[0].m[1]-1000)<=5||`The first value is ${L[0].m[1]} Hz; the signal is 1000 Hz (within 0.5 %).`}},
  {t:'f = 2500 Hz after it changes',f:H=>{const L=prLines(H,/f = (\d+) Hz\n/).filter(x=>x.t>0.6);if(!L.length)return 'Nothing was sent after 0.6 s: send a value every 250 ms.';const w=L.find(x=>Math.abs(+x.m[1]-2500)>12);return !w||`At ${pbMs(w.t)} you sent ${w.m[1]} Hz; the signal is 2500 Hz (within 0.5 %).`}},
  {t:'A value every 250 ms',f:H=>{const L=prLines(H,/f = (\d+) Hz\n/);return L.length>=4&&L.length<=5||`${L.length} values in 1.05 s; send one every 250 ms.`}}]}});

// ---------- 62. A one-shot pulse
prDefine('pr-oneshot',BOTH,b=>{const B=PRB[b],lpc=b==='lpc1768',P=[[0.1,0.05],[0.4,0.05],[0.7,0.05]];return{
 pins:[['Button',B.btnHow],['Pulse out',B.led]],
 text:`Each press of the button on <code>${B.btn}</code> must give one pulse on <code>${B.led}</code>: high for 2.000 ms (within 20 µs), starting within 100 µs of the press. This button does not bounce. SysTick's 1 ms steps are too coarse: use a timer.`,
 steps:[lpc?'The button\'s interrupt: EINT1 on the falling edge.':'The button\'s interrupt: EXTI0 on the falling edge.','In it: the pin high, the timer from 0 counting at 1 MHz, with a match / update at 2000.',lpc?'Timer 0: MR0 = 2000, MCR = 7 (interrupt, reset and stop on MR0). In TIMER0_IRQHandler: clear IR, pin low.':'TIM2: PSC = 7, ARR = 1999, one-pulse mode (CR1 OPM) and the update interrupt. In TIM2_IRQHandler: clear SR, pin low.'],
 hints:['Both ends of the pulse come from interrupts with the same delay, so the width stays exact.'],
 circuit:prCircuit(b,[prBtnPart(b),prLedPart(b,B.led)]),run:{tmax:0.8,inputs:{[B.btn]:prClean(P)}},
 starter:prUartStarter(b,{what:`Button on ${B.btnHow}, pulse out on ${B.led}.`,systick:false,top:'/* TODO 2: the button\'s interrupt handler: pin high, start the timer\n   TODO 3: the timer\'s interrupt handler: pin low */\n',setup:'    /* TODO 1: the pulse pin as an output, the button\'s interrupt on the falling edge, a timer at 1 MHz */',loop:'        /* nothing */'}),
 checks:[prPullCheck(b),{t:'One pulse for each press',f:H=>{const r=H.edges(B.led).filter(t=>H.levelAt(B.led,t+1e-7)===1);return r.length===3||`There ${r.length===1?'was 1 pulse':'were '+r.length+' pulses'} for 3 presses.`}},
  {t:'Each pulse starts within 100 µs of its press',f:H=>{const r=H.edges(B.led).filter(t=>H.levelAt(B.led,t+1e-7)===1);for(const [t0] of P){const x=r.find(t=>t>=t0&&t<t0+0.01);if(x==null)return `No pulse after the press at ${t0*1000} ms.`;if(x-t0>100e-6)return `The pulse came ${((x-t0)*1e6).toFixed(0)} µs after the press at ${t0*1000} ms; start it in the button's interrupt.`}return true}},
  {t:'Each pulse is 2.000 ms long',f:H=>{const e=H.edges(B.led);for(let i=0;i+1<e.length;i++)if(H.levelAt(B.led,e[i]+1e-7)===1){const w=e[i+1]-e[i];if(Math.abs(w-0.002)>20e-6)return `A pulse is ${(w*1e3).toFixed(3)} ms long; it should be 2.000 ms (within 20 µs).`}return e.length>1||'No pulse was seen on the pin at all.'}}]}});

// ---------- 63. A breathing LED
prDefine('pr-breathe',BOTH,b=>{const B=PRB[b],tri=t=>{const p=t%2;return p<1?p:2-p};return{
 pins:[['LED (PWM)',B.pwmHow]],
 text:`Make the LED on <code>${B.pwm}</code> "breathe": hardware PWM at 1 kHz whose duty rises from 0 to 100 % in 1 s, falls back to 0 in the next second, and so on. Change the duty every 10 ms.`,
 steps:['Start the PWM at 1 kHz (1000 counts a period).','Every 10 ms add or take away 10 counts; turn round at 0 and at 1000.'],hints:['A step and a direction (+1 / -1) make the triangle.','Real products use a curve (the eye is not linear), but a straight ramp is what is asked here.'],
 circuit:prCircuit(b,[prLedPart(b,B.pwm)]),run:{tmax:2.0},
 starter:prUartStarter(b,{what:`LED on ${B.pwmHow}.`,setup:'    /* TODO 1: 1 kHz PWM on the LED pin */',loop:'        /* TODO 2: every 10 ms move the duty one step up or down (0 to 100 % in 1 s, then back) */'}),
 checks:[{t:'1 kHz hardware PWM',f:H=>{const d=prDutyAt(H,B.pwm,0.5);if(!d)return `${B.pwm} has no PWM signal at 500 ms.`;return Math.abs(d.p-0.001)<0.00002||`The period is ${(d.p*1e6).toFixed(0)} µs; it should be 1000 µs.`}},
  {t:'Up in the first second, down in the next',f:H=>{for(const t of [0.25,0.5,0.75,1.25,1.5,1.75]){const d=prDutyAt(H,B.pwm,t),w=tri(t);if(!d)return `No PWM at ${t*1000} ms.`;if(Math.abs(d.d-w)>0.04)return `At ${t*1000} ms the duty is ${(d.d*100).toFixed(0)} %; it should be about ${(w*100).toFixed(0)} %.`}return true}}]}});

// ---------- 64. A thermostat with hysteresis
prDefine('pr-hysteresis',BOTH,b=>{const B=PRB[b];let k=0;const v=t=>(t<1?3000-2000*t:1000+2000*(t-1))+((k++)&1?40:-40);return{
 pins:[['Temperature sensor',B.adcHow],['Heater (LED)',B.led]],
 text:`A temperature sensor is on <code>${B.adc}</code> (the ADC value goes down as it gets colder) and a heater (an LED here) on <code>${B.led}</code>. Read it every 10 ms. Turn the heater <b>on</b> when the value is below 1500 and <b>off</b> when it is above 2500; in between, leave it as it is. The readings are noisy (±40).`,
 steps:['Set up the ADC and the heater pin (off at the start).','Every 10 ms: below 1500 turn it on, above 2500 turn it off, else change nothing.'],
 hints:['With one threshold, the noise switches the heater on and off many times near it. Two thresholds (hysteresis) stop that chatter.'],
 circuit:prCircuit(b,[prPotPart(b),prLedPart(b,B.led)]),run:{tmax:2.0,analog:{[B.adcCh]:v}},
 starter:prUartStarter(b,{what:`Sensor on ${B.adcHow}, heater on ${B.led}.`,setup:'    /* TODO 1: the ADC and the heater pin */',loop:'        /* TODO 2: every 10 ms: on below 1500, off above 2500 */'}),
 checks:[{t:'On when it gets cold, off when it is warm',f:H=>{for(const [t,w] of [[0.6,0],[0.85,1],[1.2,1],[1.85,0]])if(H.levelAt(B.led,t)!==w)return `At ${t*1000} ms (value ${Math.round(t<1?3000-2000*t:1000+2000*(t-1))}) the heater is ${w?'off':'on'}; it should be ${w?'on':'off'}.`;return true}},
  {t:'Between 1500 and 2500 it keeps its state',f:H=>{if(H.levelAt(B.led,0.4)!==0)return 'At 400 ms (value 2200, cooling down) the heater is on: it may only come on below 1500.';return H.levelAt(B.led,1.5)===1||'At 1500 ms (value 2000, warming up) the heater is off: it may only go off above 2500.'}},
  {t:'No chatter: it switches once each way',f:H=>{const e=H.edges(B.led);if(e.length!==2)return `The heater switched ${e.length} times; it should come on once and go off once.`;return (Math.abs(e[0]-0.75)<0.03&&Math.abs(e[1]-1.75)<0.03)||`It switched at ${pbMs(e[0])} and ${pbMs(e[1])}; the value crosses 1500 at 750 ms and 2500 at 1750 ms.`}}]}});

// ---------- 65. Scan the I2C bus
function prI2cDummy(bus,addr){return{bus,addr,start:()=>true,write:()=>true,read:()=>0xFF}}
const prI2cParts=(b,list)=>{const B=PRB[b],X=PRX[b],ps=[],ws=[];list.forEach(([id,type,dx,pins],i)=>{ps.push({id,type,x:B.x+dx,y:B.y,attrs:{}});
  ws.push([id+':'+pins[0],B.v33,'red'],[id+':'+pins[1],B.gnd,'black'],[id+':'+pins[2],b+':'+X.scl,'yellow'],[id+':'+pins[3],b+':'+X.sda,'blue'])});return{parts:ps,wires:ws}};
prDefine('pr-i2c-scan',BOTH,b=>{const B=PRB[b],X=PRX[b],lpc=b==='lpc1768';return{
 pins:[['I2C',X.i2cHow],['Serial out',B.tx+', '+B.baud+' baud']],
 text:`Some modules are on ${X.i2cHow}, and you do not know their addresses. Scan the bus: try every 7-bit address from 0x08 to 0x77 (START, the address with W, STOP); for each one that answers (ACK) send <code>found 0x23</code> (two hex digits, capitals), and at the end <code>3 devices</code> (the number found).`,
 steps:['Set up the I2C master at 100 kHz.','For each address: START, send address << 1, wait for the address to be acknowledged or not, STOP.',lpc?'I2STAT after the address: 0x18 = ACK, 0x20 = NACK.':'After the address: ADDR set = ACK (read SR1 then SR2 to clear it); AF set = NACK (clear it).'],
 hints:['After a NACK the bus must be released with a STOP, or the next START fails.','Addresses 0x00-0x07 and 0x78-0x7F are reserved: skip them.'],
 circuit:prI2cParts(b,[['lux1','bh1750',0,['VCC','GND','SCL','SDA']],['ee1','at24',180,['VCC','GND','SCL','SDA']],['rtc1','ds3231',420,['VCC','GND','SCL','SDA']]]),
 run:{tmax:0.25,i2c:()=>[prI2cDummy(X.i2cBus,0x23),prI2cDummy(X.i2cBus,0x50),prI2cDummy(X.i2cBus,0x68)]},
 starter:prUartStarter(b,{what:`I2C modules on ${X.i2cHow}.`,setup:'    /* TODO 1: the I2C master at 100 kHz\n       TODO 2: try every address from 0x08 to 0x77, send "found 0x.." for each ACK, then "<n> devices" */',loop:'        /* nothing */'}),
 checks:[{t:'Every address from 0x08 to 0x77 is tried',f:H=>{const s=new Set(H.i2c.map(x=>x[1]>>1)),m=[];for(let a=8;a<=0x77;a++)if(!s.has(a))m.push(a);
   return !m.length||(H.i2c.length?`${m.length} addresses were not tried (the first: 0x${m[0].toString(16).toUpperCase().padStart(2,'0')})${m[0]>0x23?'; maybe the bus got stuck after a NACK (STOP after each one)':''}.`:'Nothing happened on the I2C bus.')}},
  {t:'found 0x23, found 0x50, found 0x68, 3 devices',f:H=>{const want='found 0x23\nfound 0x50\nfound 0x68\n3 devices\n',got=H.ser;return got===want||(got?`You sent "${prSer(got)}"; expected "${prSer(want)}".`:'Nothing arrived on the Serial Monitor.')}}]}});

// ---------- 66. Set and read a real-time clock
function prRtc(bus){const d={bus,addr:0x68,ptr:0,fresh:false,bad:[],base:{t:0,s:12*3600}};
 const bcd=v=>(v>>4)*10+(v&15),tob=v=>((v/10|0)<<4)|(v%10),now=t=>{const s=Math.floor(d.base.s+(t-d.base.t)+1e-9)%86400;return [tob(s%60),tob((s/60|0)%60),tob(s/3600|0)]};
 d.start=rw=>{d.fresh=!rw;return true};
 d.write=(b,t)=>{if(d.fresh){d.fresh=false;d.ptr=b&31;return true}if(d.ptr<=2){if((b&15)>9||(b>>4)>(d.ptr<2?5:2))d.bad.push([d.ptr,b]);const c=now(t).map(bcd);c[d.ptr]=bcd(b&(d.ptr===2?0x3F:0x7F));d.base={t,s:c[2]*3600+c[1]*60+c[0]}}d.ptr=(d.ptr+1)&31;return true};
 d.read=t=>{const v=d.ptr<=2?now(t)[d.ptr]:0;d.ptr=(d.ptr+1)&31;return v};return d}
prDefine('pr-rtc',BOTH,b=>{const B=PRB[b],X=PRX[b];return{
 pins:[['I2C',X.i2cHow],['DS3231','0x68'],['Serial out',B.tx+', '+B.baud+' baud']],
 text:`A DS3231 clock (address 0x68) is on ${X.i2cHow}. Its registers 0x00, 0x01 and 0x02 hold the seconds, minutes and hours in <b>BCD</b> (0x59 means 59; hours in 24-hour mode). Set the time to 23:59:58 at the start, then 500 ms later and every second after that read it back and send it as <code>23:59:58</code>. Watch it roll over midnight.`,
 steps:['Write 3 bytes from register 0: 0x58, 0x59, 0x23 (one write: the register number, then the data).','Every second: write the register number 0, then read 3 bytes.','Turn each BCD byte into two digits: the high nibble, then the low nibble.'],
 hints:['BCD is what a clock chip uses so that each nibble is one decimal digit: 59 is 0x59, not 0x3B.','Reading straight after a full second could catch the old or the new value: that is why the reads are half a second off.'],
 circuit:prI2cParts(b,[['rtc1','ds3231',0,['VCC','GND','SCL','SDA']]]),run:{tmax:2.7,i2c:()=>[prRtc(X.i2cBus)]},
 starter:prUartStarter(b,{what:`DS3231 at 0x68 on ${X.i2cHow}.`,setup:'    /* TODO 1: the I2C master at 100 kHz\n       TODO 2: set the clock to 23:59:58 (BCD) */\n    uint32_t next = 500;',loop:'        /* TODO 3: at 500 ms and every second after: read registers 0-2 and send "hh:mm:ss" */\n        (void)next;'}),
 checks:[{t:'The time is written in BCD',f:H=>{const d=H.i2cDev[0];if(d.bad.length)return `Register ${d.bad[0][0]} got 0x${d.bad[0][1].toString(16).toUpperCase().padStart(2,'0')}, which is not BCD: 58 is written 0x58.`;return H.i2c.some(x=>x[1]===0xD0)||'Nothing was written to the DS3231 (0x68).'}},
  {t:'23:59:58, 23:59:59, 00:00:00, one each second',f:H=>{const L=prLines(H,/(\d\d:\d\d:\d\d)\n/),want=['23:59:58','23:59:59','00:00:00'];if(!L.length)return H.ser?`Expected times like "23:59:58"; got "${prSer(H.ser)}".`:'Nothing arrived on the Serial Monitor.';
   for(let i=0;i<3;i++){if(!L[i])return `Only ${i} times were sent; there should be 3 (at 0.5 s, 1.5 s and 2.5 s).`;if(L[i].m[1]!==want[i])return `Time ${i+1} is ${L[i].m[1]}; it should be ${want[i]}.`;if(Math.abs(L[i].t-0.5-i)>0.06)return `Time ${i+1} came at ${pbMs(L[i].t)}; it should come at ${500+1000*i} ms.`}return L.length===3||`${L.length} times were sent; expected 3.`}}]}});

// ---------- 67. A binary counter on a 74HC595
// a 74HC595 on the SPI bus: a byte is in its shift register once its last bit is in (end); a rising RCLK copies the shift register out
function pr595(bus,latch){const d={bus,sr:0,pend:null,lat:[],ll:1,bytes:0,early:0};const done=t=>{if(d.pend&&t>=d.pend.end){d.sr=d.pend.b;d.pend=null}};
 d.pin=(n,l,t)=>{if(n!==latch)return;done(t);if(l&&!d.ll){if(d.pend)d.early++;d.lat.push([t,d.sr])}d.ll=l};d.xfer=(b,t,end)=>{done(t);d.pend={b,end:end||t};d.bytes++;return 0};return d}
const prRev8=v=>{let r=0;for(let i=0;i<8;i++)if(v&(1<<i))r|=0x80>>i;return r};
prDefine('pr-595',BOTH,b=>{const B=PRB[b],X=PRX[b],lpc=b==='lpc1768';return{
 pins:[['SPI',X.spiHow]],
 text:`A 74HC595 shift register drives 8 LEDs. Its SER is on MOSI, SRCLK on SCK and RCLK on <code>${X.latch}</code> (${X.spiHow}). Show a binary counter: 0 at the start, then 1, 2, 3 ... every 100 ms. Send each value as one SPI byte (mode 0, MSB first), then pulse RCLK high to copy it to the outputs.`,
 steps:[lpc?'Power SSP1 (on after reset), give P0.7 to SCK1 and P0.9 to MOSI1 (PINSEL0), CPSR = 2 (500 kHz), CR0 = 7 (8 bits, mode 0), CR1 SSE.':'Clock SPI1; PA5 and PA7 alternate-function push-pull; CR1: master, SSM and SSI, baud rate PCLK / 8, SPE.','RCLK is a plain output, low.','Every 100 ms: send the byte, wait until the SPI is not busy, then RCLK high and low again.'],
 hints:['Pulse RCLK only after the last bit is out (BSY clear), or the old value is copied.'],
 circuit:prCircuit(b,[{type:'hc595',y:PRB[b].y+40,wires:[['VCC',B.v33,'red'],['GND',B.gnd,'black'],['SER',X.mosi,'green'],['SRCLK',X.sck,'yellow'],['RCLK',X.latch,'blue'],['OE',B.gnd,'black'],['SRCLR',B.v33,'red']]}]),
 run:{tmax:1.05,spi:()=>[pr595(X.spiBus,X.latch)]},
 starter:prUartStarter(b,{what:`74HC595 on ${X.spiHow}.`,setup:'    /* TODO 1: the SPI master (mode 0, MSB first) and RCLK as an output */\n    uint8_t n = 0;',loop:'        /* TODO 2: send n, pulse RCLK, n++, wait 100 ms */\n        (void)n;'}),
 checks:[{t:'Bytes go out on the SPI bus',f:H=>H.spiDev[0].bytes>0||'Nothing was sent on the SPI bus (are SCK and MOSI given to the SPI?).'},
  {t:'0, 1, 2 ... 10 latched every 100 ms',f:H=>{const L=H.spiDev[0].lat;if(!L.length)return 'RCLK never went high: the outputs never change.';
   for(let i=0;i<=10;i++){const x=L[i];if(!x)return `Only ${L.length} values were latched in 1 s; there should be 11 (0 to 10).`;if(x[1]!==i)return H.spiDev[0].early?'RCLK went high while the byte was still being shifted in: wait until the SPI is no longer busy (BSY), then pulse RCLK.':x[1]===prRev8(i)?`Value ${i} arrived bit-reversed (0x${x[1].toString(16)}): send MSB first.`:`Latch ${i+1} copied 0x${x[1].toString(16).toUpperCase()}; it should be ${i}.`;
    if(Math.abs(x[0]-0.1*i)>0.006)return `Value ${i} was latched at ${pbMs(x[0])}; it should be at ${i*100} ms.`}return true}}]}});

// ---------- 68. Receive by interrupt into a ring buffer
prDefine('pr-uart-rx-irq',BOTH,b=>{const B=PRB[b],lpc=b==='lpc1768',L=['hello world','the quick brown fox','ring buffers'];return{
 pins:[['Serial',B.tx+' / '+B.rx+', '+B.baud+' baud']],
 text:`Lines arrive quickly, one after the other, while your main loop is busy: after answering a line it calls <code>work()</code>, which takes 20 ms. Answer every line with its length, as <code>len 11</code>. Polling the receiver loses characters while work() runs, so receive in the ${lpc?'UART0':'USART1'} interrupt into a 64-byte ring buffer, and let the main loop take whole lines out of it.`,
 steps:[lpc?'Enable the receive interrupt (U0IER bit 0) and UART0_IRQn.':'Enable the receive interrupt (CR1 RXNEIE) and USART1_IRQn.','In the handler: read the character, store it at head, head = (head + 1) % 64 (drop it if the buffer is full).','In the main loop: take characters from tail until a \\r; then send "len n" and call work().'],
 hints:['head is written only by the interrupt and tail only by the main loop: make both volatile, and the ring buffer needs no lock.',lpc?'The LPC1768 has a 16-byte receive FIFO: 20 ms at 1.1 ms a character is more than that.':'The STM32 has only one receive register: the second character overwrites it (overrun).'],
 circuit:{parts:[],wires:[]},run:{tmax:0.3,type:[[0.05,L.join('\r')+'\r']]},
 starter:prUartStarter(b,{what:'Lines in, their lengths out.',top:'static void work(void) { delay_ms(20); }    /* the other work of the main loop: do not change it */\n/* TODO 1: a 64-byte ring buffer (volatile head and tail) and the receive interrupt handler that fills it */\n',setup:'    /* TODO 2: the receive interrupt on */',loop:'        /* TODO 3: take a line from the ring buffer, send "len <n>", then call work() */'}),
 checks:[{t:'The receive interrupt is on',f:H=>{if(lpc){if(!(H.reg(0xE000E100)&(1<<5)))return 'UART0_IRQn is not enabled in the NVIC.';return (H.reg(0x4000C004)&1)?true:'U0IER bit 0 (receive data available) is not set.'}
   if(!(H.reg(0xE000E104)&(1<<5)))return 'USART1_IRQn is not enabled in the NVIC.';return (H.reg(0x4001380C)&(1<<5))?true:'USART1 CR1 RXNEIE (bit 5) is not set.'}},
  {t:'len 11, len 19, len 12',f:H=>{const want=L.map(s=>'len '+s.length+'\n').join('');return H.ser===want||(H.ser?`You sent "${prSer(H.ser)}"; expected "${prSer(want)}"${/len/.test(H.ser)?' (characters were lost?)':''}.`:'Nothing arrived on the Serial Monitor.')}}]}});

// ---------- 69. Scan three ADC channels
prDefine('pr-adc-scan',BOTH,b=>{const B=PRB[b],X=PRX[b],lpc=b==='lpc1768',v=[[1000,2000,3000],[3000,2000,500]],an={};X.adc3.forEach(([p,ch],i)=>an[ch]=t=>v[t<0.5?0:1][i]);return{
 pins:X.adc3.map(([p,ch],i)=>['Input '+'abc'[i],p+' (AD'+(lpc?'0.':'C1_IN')+ch+')']),
 text:`Three potentiometers are on <code>${X.adc3.map(x=>x[0]).join('</code>, <code>')}</code>. Every 250 ms read all three and send <code>a = 1000, b = 2000, c = 3000</code> (a is ${X.adc3[0][0]}, b ${X.adc3[1][0]}, c ${X.adc3[2][0]}).`,
 steps:lpc?['Give the three pins to the ADC (PINSEL1 for P0.23 / P0.24, PINSEL3 for P1.31).','For each channel: ADCR with that one channel bit and START, wait for DONE in ADGDR (or read ADDRn).']:['Set the three pins to analog mode.','For each channel: SQR3 = the channel, start, wait for EOC, read DR.'],
 hints:['One converter, many channels: convert them one after the other (or let scan mode / burst mode do it).'],
 circuit:prCircuit(b,X.adc3.map(([p])=>({type:'pot',wires:[['SIG',p,'orange'],['VCC',B.v33,'red'],['GND',B.gnd,'black']]}))),run:{tmax:1.05,analog:an},
 starter:prUartStarter(b,{what:`Pots on ${X.adc3.map(x=>x[0]).join(', ')}.`,setup:'    /* TODO 1: the ADC on the three pins */',loop:'        /* TODO 2: every 250 ms send "a = .., b = .., c = .." */'}),
 checks:[{t:'All three, every 250 ms',f:H=>{const L=prLines(H,/a = (\d+), b = (\d+), c = (\d+)\n/);return L.length>=4||(H.ser?`${L.length} lines like "a = 1000, b = 2000, c = 3000" in 1 s; send one every 250 ms.`:'Nothing arrived on the Serial Monitor.')}},
  {t:'The right value from each input',f:H=>{const L=prLines(H,/a = (\d+), b = (\d+), c = (\d+)\n/);if(!L.length)return 'No lines like "a = 1000, b = 2000, c = 3000" arrived.';for(const x of L){if(x.t>0.48&&x.t<0.53)continue;const w=v[x.t<0.5?0:1];for(let i=0;i<3;i++)if(Math.abs(+x.m[i+1]-w[i])>2)return `At ${pbMs(x.t)} ${'abc'[i]} = ${x.m[i+1]}; ${X.adc3[i][0]} is at ${w[i]}.`}return true}}]}});

// ---------- 70. A Modbus RTU slave
const prCrc16=a=>{let c=0xFFFF;for(const x of a){c^=x;for(let i=0;i<8;i++)c=c&1?(c>>1)^0xA001:c>>1}return[c&255,c>>8]};
const prMb=a=>a.concat(prCrc16(a)),prHex=a=>a.map(x=>x.toString(16).toUpperCase().padStart(2,'0')).join(' ');
const PR_MB_REGS=[1234,2018,560,7];
const PR_MB=[[prMb([0x11,3,0,0,0,2]),prMb([0x11,3,4,0x04,0xD2,0x07,0xE2])],[prMb([0x11,3,0,1,0,3]),prMb([0x11,3,6,0x07,0xE2,0x02,0x30,0x00,0x07])],
 [prMb([0x12,3,0,0,0,1]),null],[prMb([0x11,3,0,0,0,2]).map((x,i)=>i===7?x^0x55:x),null],[prMb([0x11,3,0,5,0,1]),prMb([0x11,0x83,2])]];
prDefine('pr-modbus',BOTH,b=>{const B=PRB[b],lpc=b==='lpc1768';return{
 pins:[['Serial (RS-485 side)',B.tx+' / '+B.rx+', '+B.baud+' baud']],
 text:`Make the board a Modbus RTU slave at address <b>0x11</b> with four holding registers 0-3 = ${PR_MB_REGS.join(', ')}. A request is a binary frame: address, function, data, then a CRC-16 (low byte first). A frame ends when the line is quiet for 5 ms. Answer function 03 (read holding registers: start register and count, 2 bytes each, high byte first) with <code>11 03 [byte count] [values, high byte first] [CRC]</code>. Stay silent when the frame is for another address or its CRC is wrong. A register outside 0-3 gets the exception reply <code>11 83 02 [CRC]</code>.`,
 steps:['Collect the bytes as they arrive and note the time of the last one.','5 ms after the last byte: check the CRC (computed over all bytes but the last two), then the address.','Build the answer in a buffer, add its CRC and send it.'],
 hints:['CRC-16/MODBUS: start at 0xFFFF; for each byte XOR it in, then 8 times: if bit 0 is 1, shift right and XOR 0xA001, else just shift right.','The CRC of a whole frame including its own CRC bytes is 0: an easy way to check it.'],
 circuit:{parts:[],wires:[]},run:{tmax:0.6,type:PR_MB.map(([q],i)=>[0.05+0.1*i,String.fromCharCode(...q)])},
 starter:prUartStarter(b,{what:'A Modbus RTU slave, address 0x11.',top:`static const uint16_t regs[4] = {${PR_MB_REGS.join(', ')}};\n/* TODO 1: uint16_t crc16(const uint8_t *p, int n) */\n`,setup:'    /* TODO 2: the receiver on */',loop:'        /* TODO 3: collect a frame (it ends after 5 ms of silence), check it, answer function 03 */'}),
 checks:[{t:'Two read requests answered correctly',f:H=>{const fr=prFrames(H);for(const k of [0,1]){const want=prHex(PR_MB[k][1]),got=fr.find(f=>f.t>0.05+0.1*k&&f.t<0.05+0.1*k+0.09);if(!got)return `No answer to request ${k+1} (${prHex(PR_MB[k][0])}).`;if(got.h!==want)return `Request ${k+1} (${prHex(PR_MB[k][0])}) got "${got.h}"; expected "${want}".`}return true}},
  {t:'Silent for another address and for a bad CRC',f:H=>{const fr=prFrames(H);for(const k of [2,3]){const got=fr.find(f=>f.t>0.05+0.1*k&&f.t<0.05+0.1*k+0.09);if(got)return `Request ${k+1} (${prHex(PR_MB[k][0])}${k===2?', for address 0x12':', with a wrong CRC'}) got an answer ("${got.h}"); stay silent.`}return true}},
  {t:'Exception 02 for a register outside 0-3',f:H=>{const fr=prFrames(H),got=fr.find(f=>f.t>0.45&&f.t<0.54),want=prHex(PR_MB[4][1]);return got&&got.h===want||(got?`Got "${got.h}"; expected "${want}".`:`No answer to ${prHex(PR_MB[4][0])} (register 5).`)}}]}});
// the bytes the board sent, cut into frames at gaps of 3 ms or more
function prFrames(H){const s=H.ser,out=[];let cur=null;for(let i=0;i<s.length;i++){const t=H.serTime(i);if(!cur||t-cur.last>0.003){cur={t,last:t,b:[]};out.push(cur)}cur.b.push(s.charCodeAt(i));cur.last=t}return out.map(f=>({t:f.t,h:prHex(f.b)}))}

// ---------- 71. Interrupt priorities
prDefine('pr-irq-priority',BOTH,b=>{const B=PRB[b],lpc=b==='lpc1768',P=[[0.17,0.05],[0.47,0.05],[0.68,0.05]],N=lpc?22000:40000;return{
 pins:[['Button',B.btnHow],['LED',B.led],['Serial out',B.tx+', '+B.baud+' baud']],
 text:`The SysTick interrupt counts milliseconds and toggles the LED on <code>${B.led}</code> every 100 ms (done in the starter). Each press of the button on <code>${B.btn}</code> must run <code>work_50ms()</code> (given: about 50 ms of CPU time) in the button's interrupt and count it in <code>jobs</code>; at 1000 ms send <code>jobs = 3</code>. The LED must keep its 100 ms rhythm even while work_50ms() runs: set the interrupt priorities so that SysTick can interrupt the button's handler.`,
 steps:[lpc?'The button\'s interrupt: EINT1, falling edge.':'The button\'s interrupt: EXTI0 from PA0, falling edge.','In its handler: clear the flag, work_50ms(), jobs++.','Priorities: SysTick 0 (most urgent), the button 2: NVIC_SetPriority(SysTick_IRQn, 0) and NVIC_SetPriority(the button\'s IRQ, 2).'],
 hints:['Both start at priority 0, and an interrupt cannot interrupt one of the same priority: the millisecond ticks wait (and get lost) while work_50ms() runs.','A smaller number is more urgent.'],
 circuit:prCircuit(b,[prBtnPart(b),prLedPart(b,B.led)]),run:{tmax:1.1,inputs:{[B.btn]:prClean(P)}},
 starter:prUartStarter(b,{what:`Button on ${B.btnHow}, LED on ${B.led}.`,systick:false,top:`static volatile uint32_t ms, jobs;\nvoid SysTick_Handler(void) { ms++; if (ms % 100 == 0) ${lpc?'LPC_GPIO1->FIOPIN ^= 1u << 18':'GPIOA->ODR ^= 1u << 5'}; }\nstatic void work_50ms(void) { for (volatile uint32_t i = 0; i < ${N}; i++) { } }   /* about 50 ms; it does not use ms */\n/* TODO 2: the button's interrupt handler: clear its flag, work_50ms(), jobs++ */\n`,setup:`    SysTick->LOAD = ${PRB[b].hz/1000} - 1; SysTick->VAL = 0; SysTick->CTRL = 7;   /* 1 ms */\n    ${lpc?'LPC_GPIO1->FIODIR |= 1u << 18;':'RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_AFIOEN;\n    gpio_cfg(GPIOA, 5, GPIO_OUT_PP_2MHZ);'}\n    /* TODO 1: the button's interrupt on the falling edge\n       TODO 3: the priorities */\n    int sent = 0;`,loop:'        if (!sent && ms >= 1000) { sent = 1; uart_puts("jobs = "); uart_num(jobs); uart_puts("\\r\\n"); }'}),
 checks:[{t:'The button\'s interrupt is less urgent than SysTick',f:H=>{const st=(H.reg(0xE000ED20)>>>24)>>(lpc?3:4),irq=lpc?19:6,ip=((H.reg(0xE000E400+(irq&~3))>>>(8*(irq&3)))&255)>>(lpc?3:4);
   return ip>st||`SysTick has priority ${st} and the button's interrupt ${ip}: give the button a larger number (less urgent) than SysTick.`}},
  {t:'All three jobs ran: jobs = 3',f:H=>/jobs = 3\n/.test(H.ser)||(H.ser?`You sent "${prSer(H.ser)}"; expected "jobs = 3".`:'Nothing arrived on the Serial Monitor (is ms still counting?).')},
  {t:'The LED keeps its 100 ms rhythm during the jobs',f:H=>{const e=H.edges(B.led).filter(t=>t<0.95);if(e.length<8)return `The LED changed only ${e.length} times in 950 ms; it should change every 100 ms (ticks were lost while work_50ms() ran).`;
   for(let i=0;i<e.length;i++){const w=0.1*(i+1);if(Math.abs(e[i]-w)>0.002)return `Change ${i+1} of the LED came at ${pbMs(e[i])}; it should be at ${w*1000} ms (ticks were lost while work_50ms() ran).`}return true}}]}});

// ---------- 72. Send by DMA
const PR_DMA_MSG='DMA moves these bytes to the UART while the CPU blinks the LED.';
prDefine('pr-uart-dma',BOTH,b=>{const B=PRB[b],lpc=b==='lpc1768';return{
 pins:[['Serial out',B.tx+', '+B.baud+' baud'],['LED',B.led]],
 text:`Send the line <code>MSG</code> (given, ${PR_DMA_MSG.length} characters and \\r\\n) over the serial port by <b>DMA</b>, and while it goes out toggle the LED on <code>${B.led}</code> every 1 ms from the main loop, for 100 ms. When the DMA says the transfer is complete, send <code>done</code> and a new line (without DMA is fine).`,
 steps:lpc?['Power the GPDMA (PCONP bit 29), DMACConfig = 1. UART0: FCR with DMA mode (bit 3) and the FIFOs on.','A channel: source = MSG, destination = &amp;LPC_UART0->THR, control = the length, source increment, byte widths and the terminal count bit (I, bit 31); config = destination peripheral 8 (UART0 TX), memory to peripheral (type 1), enable.','Toggle the LED every 1 ms for 100 ms; then wait for the channel\'s terminal count (DMACRawIntTCStat), and send "done".']:['Clock DMA1. USART1 CR3 DMAT (bit 7).','DMA1 channel 4 (USART1_TX): CPAR = &amp;USART1->DR, CMAR = MSG, CNDTR = the length, CCR = memory increment, read from memory (DIR), enable.','Toggle the LED every 1 ms for 100 ms; then wait for the channel\'s TCIF4 in DMA1->ISR, and send "done".'],
 hints:['The CPU only starts the transfer; the UART asks the DMA for each byte when it has room.','Do not touch the UART data register while the DMA is using it.'],
 circuit:prCircuit(b,[prLedPart(b,B.led)]),run:{tmax:0.18},
 starter:prUartStarter(b,{what:`LED on ${B.led}.`,top:`static const char MSG[] = "${PR_DMA_MSG}\\r\\n";\n`,setup:'    /* TODO 1: the LED pin as an output\n       TODO 2: start sending MSG by DMA */\n    uint32_t until = ms + 100;',loop:'        /* TODO 3: toggle the LED every 1 ms until "until"; then wait for the DMA to finish and send "done" */\n        (void)until;'}),
 checks:[{t:'The DMA sends the line',f:H=>{if(lpc){let ok=false;for(let c=0;c<8;c++){const cfg=H.reg(0x50004110+0x20*c);if(((cfg>>6)&31)===8&&((cfg>>11)&7)===1)ok=true}if(!ok)return 'No DMA channel is set up for UART0 TX (destination peripheral 8, memory to peripheral).'}
   else{if(!(H.reg(0x40013814)&0x80))return 'USART1 CR3 DMAT is not set: the UART does not ask the DMA for bytes.';if(H.reg(0x4002004C)!==0x40013804)return 'DMA1 channel 4 does not write to USART1->DR (CPAR).'}
   return H.ser.startsWith(PR_DMA_MSG+'\n')||(H.ser?`The line arrived as "${prSer(H.ser)}".`:'Nothing arrived on the Serial Monitor.')}},
  {t:'The LED toggles every 1 ms while the bytes go out',f:H=>{const t1=H.serTime(PR_DMA_MSG.length-1);if(t1==null)return 'The line did not arrive.';const e=H.edges(B.led).filter(t=>t<Math.min(t1,0.1));if(e.length<5)return `The LED changed ${e.length} times while the line was going out: the CPU was busy sending it (not the DMA).`;
   const g=e.slice(1).map((t,i)=>t-e[i]),bad=g.find(x=>Math.abs(x-0.001)>0.0003);return !bad||`The LED waited ${(bad*1000).toFixed(2)} ms between two changes; it should toggle every 1 ms.`}},
  {t:'"done" after the transfer',f:H=>H.ser===PR_DMA_MSG+'\ndone\n'||(H.ser.startsWith(PR_DMA_MSG)?`After the line you sent "${prSer(H.ser.slice(PR_DMA_MSG.length+1))}"; expected "done".`:'The line did not arrive first.')}]}});

// ---------- 73. A cooperative scheduler
prDefine('pr-scheduler',BOTH,b=>{const B=PRB[b],X=PRX[b],per=[0.05,0.12,0.3];return{
 pins:[['LEDs',X.leds.slice(0,3).join(', ')],['Serial out',B.tx+', '+B.baud+' baud']],
 text:`Write a small time-triggered scheduler: a table of tasks, each with its period, the time it last ran and a function, and a main loop that runs every task whose period is up (SysTick counts milliseconds). Four tasks: toggle <code>${X.leds[0]}</code> every 50 ms, <code>${X.leds[1]}</code> every 120 ms, <code>${X.leds[2]}</code> every 300 ms, and send <code>uptime 1 s</code> (2 s, ...) every 1000 ms.`,
 steps:['struct task { uint32_t period, last; void (*run)(void); } and an array of four.','In the loop: take now = ms once, then for each task, if now - last >= period, then last += period and call run().'],
 hints:['last += period (not last = ms) keeps each task on its own grid even when a task starts a little late.','Read ms once per pass: if a tick comes while the loop is at the last task, a slow task (sending text) could otherwise run before a quick one that is due at the same moment.','now - last works across the wrap of the 32-bit counter (after 49 days).'],
 circuit:prCircuit(b,X.leds.slice(0,3).map((p,i)=>prLedPart(b,p,['red','yellow','green'][i]))),run:{tmax:1.25},
 starter:prUartStarter(b,{what:`LEDs on ${X.leds.slice(0,3).join(', ')}.`,top:'/* TODO 1: the four task functions, struct task, and the table */\n',setup:'    /* TODO 2: the three LED pins as outputs */',loop:'        /* TODO 3: run every task whose period is up */'}),
 checks:[...[0,1,2].map(i=>({t:`${X.leds[i]} toggles every ${per[i]*1000} ms`,f:H=>{const e=H.edges(X.leds[i]);if(e.length<2)return `${X.leds[i]} changed ${e.length} times.`;for(let k=0;k<e.length;k++){const w=per[i]*(k+1);if(Math.abs(e[k]-w)>0.0015)return `Change ${k+1} of ${X.leds[i]} came at ${pbMs(e[k])}; it should be at ${Math.round(w*1000)} ms.`}return true}})),
  {t:'uptime 1 s at 1000 ms',f:H=>{const t=H.serAt('uptime 1 s\n');return t!=null&&t>1&&t<1.03||(H.ser?`Expected "uptime 1 s" at 1000 ms; got "${prSer(H.ser)}".`:'Nothing arrived on the Serial Monitor.')}}]}});

// the boards each problem can be solved on (keep this at the very end of the file: every prDefine must come before it)
for(const m of PRACTICE_META){m.boards=Object.keys(PRB).filter(b=>PROBLEMS[m.id+'--'+b]);for(const b of m.boards)PROBLEMS[m.id+'--'+b].practice.boards=m.boards}
