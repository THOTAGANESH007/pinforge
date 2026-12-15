---
id: stm32-blue-pill-9-1
course: stm32-blue-pill
status: published
writer: PinForge team
test: run 5ms; run 1100ms; expect serial "Hi 0\r\nHi 1\r\nHi 2"; expect toggles PC13 >= 2
tested: 2026-12-15
seo_title: How UART serial data travels: start bit, data bits LSB first, stop bit, baud rate, TTL levels and the STM32 Blue Pill USART pins
description: How asynchronous serial (UART) works, explained from the wire up: the idle line, the start bit, eight data bits sent LSB first, the stop bit, what "115200 8N1" means, how the receiver finds the middle of each bit, 3.3 V TTL against RS-232, crossing TX and RX, and the Blue Pill's three USARTs and their pins. With a first program that says "Hi" over USART1.
---
# How serial data travels

## What you will build

The first program of this module sends a short message from the Blue Pill to the Serial Monitor twice a second and blinks the board's LED each time:

```text
Hi 0
Hi 1
Hi 2
```

One wire, PA9, carries every one of those characters as a pattern of HIGH and LOW levels. This lesson explains that pattern bit by bit, so that the registers of the next lessons make sense.

### What you will learn

- What a UART frame is: start bit, data bits, optional parity, stop bit.
- What "115200 8N1" means, and how long one character takes.
- How a receiver with its own clock finds the middle of each bit.
- TTL levels, RS-232 levels and USB-serial adapters, and why TX goes to RX.
- The Blue Pill's three USARTs, their pins and their buses.

### Before you start

Module 1 (GPIO) and lesson 3.5 (bus clocks). No earlier serial knowledge is needed.

## In simple words

> Two devices agree on a speed, say 115 200 bits per second. When one has a byte to send, it pulls the line LOW for one bit time ("attention!"), then puts out the 8 bits one after the other, then lets the line go HIGH again. The other one watches the line, and when it sees the LOW, it starts timing.

There is no clock wire. That is what "asynchronous" means: each side has its own clock, and the start bit at the beginning of every character is the moment they synchronise. Because each character resynchronises, the two clocks only have to agree to within a few percent for 10 bits.

The STM32F103's serial block is called a **USART** (Universal Synchronous/Asynchronous Receiver Transmitter): it can also do a synchronous mode with a clock pin, but almost everyone uses it as a plain UART, as here.

### Words to know

| Word | Meaning |
|---|---|
| Baud rate | Bits per second on the wire: 115 200 here |
| Bit time | 1 / baud rate: 8.68 µs at 115 200 |
| Frame | One character on the wire: start + data + (parity) + stop |
| 8N1 | 8 data bits, No parity, 1 stop bit: the usual format |
| Idle | The line at rest: HIGH |
| TX / RX | Transmit pin (output) / receive pin (input) |
| TTL level | 0 V = 0, 3.3 V (or 5 V) = 1: what the chip's pins use |

## How it works

### One character on the wire

The letter 'H' is 0x48 = 0100 1000 in binary. On the wire it looks like this:

```wave
@caption 'H' (0x48) at 115 200 baud 8N1: one cell = one bit time = 8.68 µs. Data goes out least significant bit first
@ticks "idle" 0, "start" 1, "bit 0" 2, "bit 3" 5, "bit 6" 8, "bit 7" 9, "stop" 10, "idle" 11
PA9 (TX): 100001001011
```

1. **Idle**: the line is HIGH while nothing is sent.
2. **Start bit**: one bit time LOW. Its falling edge tells the receiver "a character begins now".
3. **Data bits**: bit 0 first (the least significant), bit 7 last. 0x48 has bits 3 and 6 set, so the line is HIGH in those two cells.
4. **Stop bit**: one bit time HIGH. It guarantees that the next start bit has a falling edge to start from.

That is 10 bit times for 8 bits of data: at 115 200 baud a character takes 86.8 µs, so at most 11 520 characters a second can pass.

### What "115200 8N1" means

| Part | Options | Usual |
|---|---|---|
| Baud rate | 1 200 to several Mbit/s; 9 600, 57 600, 115 200 are common | 115 200 |
| Data bits | 7, 8 or 9 (the STM32 USART: 8 or 9 on the wire) | 8 |
| Parity | None, Even, Odd: one extra bit that makes the count of 1s even or odd | None |
| Stop bits | 1, 1.5 or 2 (0.5 for smartcards) | 1 |

Both sides must use exactly the same settings. A wrong baud rate does not give "no data", it gives **wrong** data: the receiver samples at the wrong moments and the Serial Monitor shows strange characters.

### How the receiver finds the bits

The receiver has no clock from the sender. It watches the line much faster than the bit rate (the STM32 samples 16 times per bit). On the falling edge of the start bit it starts counting, waits half a bit time to land in the **middle** of the start bit, checks that the line is still LOW (otherwise it was a glitch), and then samples once per bit time, in the middle of each bit.

The STM32 actually takes three samples around the middle (samples 8, 9 and 10 of 16) and goes with the majority. If the three disagree, it sets the NE (noise) flag in SR.

A clock error moves the sampling point a little further from the middle at every bit. By the stop bit, 9.5 bit times later, it must still be inside the right bit. That is why the two clocks have to agree to within about ±3 to 4 % in total (lesson 9.2 does the numbers).

### Who drives what

```flow
@caption A Blue Pill talking to a PC through a USB-serial adapter: TX of one side goes to RX of the other, and the grounds are joined
pc[PC: Serial Monitor\nor terminal program] -> usb[USB-serial adapter\n3.3 V TTL]
usb -> rx[Blue Pill PA10\nUSART1 RX]
tx[Blue Pill PA9\nUSART1 TX] -> usb
gnd[GND to GND\nalways] -> usb
```

- **TX to RX.** Each side's output goes to the other side's input. Joining TX to TX connects two outputs together and nothing arrives.
- **Common ground.** The levels are measured against ground, so the grounds must be connected.
- **Levels.** The Blue Pill uses 3.3 V TTL levels. A PC's old COM port uses **RS-232** levels: about −12 V for a 1 and +12 V for a 0, inverted and far too high for the chip. Never connect RS-232 directly; use a level converter (MAX3232) or a USB-serial adapter set to 3.3 V.
- **The Blue Pill's own USB socket** is the chip's USB peripheral, not a serial port. It needs a USB stack to look like a serial port to the PC. The STM32's factory bootloader, however, does listen on USART1 (PA9, PA10) when BOOT0 is high: that is how many people program their Blue Pill with a USB-serial adapter.

In the simulator, the Serial Monitor is the adapter: it listens to PA9 and its keyboard drives PA10.

### The Blue Pill's three USARTs

| USART | TX | RX | Bus | Bus clock at 72 MHz |
|---|---|---|---|---|
| USART1 | PA9 (or PB6 when remapped) | PA10 (or PB7) | APB2 | 72 MHz |
| USART2 | PA2 | PA3 | APB1 | 36 MHz |
| USART3 | PB10 | PB11 | APB1 | 36 MHz |

The bus matters for the baud rate calculation (lesson 9.2). PA9, PA10, PB10 and PB11 are 5 V tolerant; PA2 and PA3 are not (they are also ADC inputs), so only feed 3.3 V levels to USART2.

## The registers, explained

Three registers are enough to send text. Lesson 9.3 covers receiving and the status flags in detail.

### USART_CR1 (the bits this lesson uses)

```bits
USART_CR1
13 UE = 1 USART enable
12 M = 0 8 data bits
10 PCE = 0 no parity
3 TE = 1 transmitter enable
2 RE = 1 receiver enable
```

### The rest

| Register | Value | Meaning |
|---|---|---|
| USART_BRR | 69 | bus clock / baud rate: 8 000 000 / 115 200 = 69.4 (lesson 9.2) |
| USART_CR2 bits 13:12 | 00 | STOP: 1 stop bit |
| USART_SR bit 7 | TXE | 1 when DR can take the next byte |
| USART_DR | a byte | written: send it; read: the received byte |
| GPIOA_CRH, PA9 | 1010 | alternate-function push-pull: the USART drives the pin |
| GPIOA_CRH, PA10 | 1000 + ODR = 1 | input with pull-up |

## The code

```c
#include <stdint.h>
#include "stm32f1.h"

static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }

static void uart_init(void) {
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_USART1EN;
    gpio_cfg(GPIOA, 9, GPIO_AF_PP_2MHZ);             /* TX: the USART drives the pin */
    gpio_cfg(GPIOA, 10, GPIO_IN_PULL);               /* RX: input with pull-up (ODR bit 10 = 1)... */
    GPIOA->BSRR = 1u << 10;                          /* ...so an unplugged RX reads idle (HIGH), not noise */
    USART1->BRR = 69;                                /* 8 MHz / 115200 = 69.4 -> 69: 115 942 baud (lesson 9.2) */
    USART1->CR1 = USART_CR1_UE | USART_CR1_TE | USART_CR1_RE;   /* USART on, transmitter on, receiver on */
}

static void uart_putc(char c) {
    while (!(USART1->SR & USART_SR_TXE)) { }         /* wait until the data register is free... */
    USART1->DR = (uint8_t)c;                         /* ...and hand over one byte: the USART frames and sends it */
}
static void uart_puts(const char *s) { while (*s) uart_putc(*s++); }

int main(void) {
    SysTick_Config(8000000 / 1000);                  /* 1 ms ticks at the reset clock, 8 MHz */
    RCC->APB2ENR |= RCC_APB2ENR_IOPCEN;
    gpio_cfg(GPIOC, 13, GPIO_OUT_PP_2MHZ);           /* the board's LED: low = on */
    uart_init();

    uint32_t n = 0;
    for (;;) {
        uart_puts("Hi ");                            /* 'H' = 0x48, 'i' = 0x69, ' ' = 0x20 */
        uart_putc((char)('0' + n % 10));
        uart_puts("\r\n");                           /* carriage return + line feed: a new line in any terminal */
        n++;
        GPIOC->ODR ^= 1u << 13;
        uint32_t t = ms; while (ms - t < 500) { }
    }
}
```

### Line by line

1. `uart_init()` switches on the clocks of port A and USART1 (both on APB2).
2. PA9 becomes an alternate-function push-pull output: from now on the USART, not ODR, decides its level. At reset it is a floating input and nothing would come out.
3. PA10 is an input with its pull-up on. When no adapter is plugged in, the pull-up keeps the line at the idle level instead of letting it float and produce random "characters".
4. BRR = 69 gives 115 942 baud from the 8 MHz clock: 0.6 % fast, well within tolerance.
5. CR1: UE switches the USART on, TE and RE the transmitter and the receiver. With TE set, the USART immediately sends one "idle frame" (10 bit times HIGH): harmless.
6. `uart_putc()` waits for TXE (the data register is empty) and writes the byte. The USART adds the start and stop bits by itself.
7. `"\r\n"` is carriage return (go to the start of the line) and line feed (go down one line): every terminal shows a new line.

## Try it

[Open in simulator](/simulator/?lesson=stm32-blue-pill-9-1)

### Step by step

1. Build and Run. Open the Serial Monitor: "Hi 0", "Hi 1", ... appear twice a second; the PC13 LED blinks with them.
2. Open the Logic Analyzer and zoom in on PA9 around a message: the characters are bursts of 87 µs each. Zoom on the first one: idle HIGH, the LOW start bit, then 'H' with bits 3 and 6 HIGH.
3. Change the Serial Monitor's baud rate to 9 600 while the program runs: the characters become garbage. Set it back to 115 200.

### Experiments

- **The wrong baud rate in the program.** Write BRR = 833 (9 600 baud at 8 MHz): with the monitor at 115 200 you see garbage; set the monitor to 9 600 and it reads correctly. Both sides must agree.
- **Forget the pin.** Remove the `gpio_cfg(GPIOA, 9, ...)` line: the simulator warns that USART1 is transmitting but PA9 is not an alternate-function output, and nothing appears.
- **Watch the timing.** Send 'U' (0x55, 01010101): with its start and stop bits it makes a perfect square wave of 57.6 kHz on the Logic Analyzer, a classic way to measure a baud rate.
- **A slower speed.** At 9 600 baud one character takes 1.04 ms: count how long "Hi 0\r\n" takes on the Logic Analyzer.

## Mistakes the simulator catches

- **TX pin not in alternate-function mode.** What you see: "USART1 is transmitting but PA9 is not set to an alternate-function output ... nothing appears on the pin."
- **USART1's clock not switched on.** What you see: a warning that USART1 was written while its clock is off, naming RCC->APB2ENR bit 14 (USART1EN). Nothing is sent.
- **A baud rate that does not match the Serial Monitor.** What you see: wrong characters, and a note such as "USART1 sends at 9604 baud but the Serial Monitor listens at 115200 baud, so the text arrives garbled". Compare BRR with lesson 9.2's formula and the monitor's setting.
- **TE not set.** What you see: "USART1: DR was written but the transmitter is off (CR1: UE bit 13 and TE bit 3): nothing is sent."

## Check yourself

1. Why is there a start bit, and why must the line be HIGH between characters?
2. Draw 'A' (0x41) on the wire, 8N1, from idle to idle.
3. How long does one character take at 9 600 baud 8N1? How many characters a second is that at most?
4. Your terminal shows garbage. Name two possible causes.
5. Why must PA9 of the Blue Pill go to the adapter's RX, not its TX?
6. Can you connect PA10 to a 5 V Arduino's TX? And PA3?

### Answers

1. The start bit's falling edge is the receiver's only timing reference: it tells it when a character begins. The line must be HIGH (the stop bit and idle) so that every start bit has a falling edge.
2. Idle 1, start 0, then bits 0 to 7 = 1, 0, 0, 0, 0, 0, 1, 0, stop 1, idle 1.
3. 10 bit times × 104 µs = 1.04 ms; about 960 characters a second.
4. Different baud rates on the two sides; a different frame format (parity or stop bits); a wrong BRR because the bus clock is not what the program assumes (lesson 9.2).
5. PA9 is an output (TX). It must reach the adapter's input, which is its RX.
6. PA10 is 5 V tolerant, so yes. PA3 is not: use a divider or a level shifter.
