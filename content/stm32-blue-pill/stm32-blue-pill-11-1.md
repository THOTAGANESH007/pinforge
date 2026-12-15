---
id: stm32-blue-pill-11-1
course: stm32-blue-pill
status: published
writer: PinForge team
circuit: hc595 PA5 PA7 PA4 PA6
test: run 5ms; run 900ms; expect serial "sent 0x01, got back 0x00\r\nsent 0x02, got back 0x01\r\nsent 0x04, got back 0x02\r\nsent 0xA5, got back 0x04"; expect hc595 = 0xA5
tested: 2026-12-15
seo_title: How SPI works: SCK, MOSI, MISO and chip select, the shift-register exchange, SPI against I2C, and the STM32 Blue Pill's SPI pins, with a 74HC595
description: The SPI bus explained from the shift registers up: a master's clock, data out and data in at the same time, one chip-select line per device, no addresses and no acknowledgements, speeds of many megahertz, and when to choose SPI over I2C. With a first program that sends bytes to a 74HC595 shift register on SPI1 and gets the previous byte back on MISO.
---
# How SPI works

## What you will build

A first SPI program. The Blue Pill sends four bytes to a 74HC595 shift register, which shows each one on 8 LEDs, and **at the same time** receives a byte back from it:

```text
sent 0x01, got back 0x00
sent 0x02, got back 0x01
sent 0x04, got back 0x02
sent 0xA5, got back 0x04
```

The byte that comes back is always the one sent before: the new byte has pushed the old one out of the 595, bit by bit, while it went in. That is SPI in one picture: two shift registers joined in a ring, swapping their contents.

### What you will learn

- The four SPI signals and who drives each.
- Why every SPI transfer sends and receives at once.
- How a master talks to several devices: one chip select each.
- Why SPI is fast and simple, and what it gives up compared with I2C.
- The Blue Pill's SPI pins.

### Before you start

Lesson 10.1 (I2C) is useful for the comparison; Module 1 for GPIO.

## In simple words

> Two people each hold a row of 8 beads. On every clap, each passes their last bead to the other, who puts it at the front of their row. After 8 claps, they have swapped rows.

The master makes the claps: the clock, **SCK**. On each clock it puts one bit out on **MOSI** (master out, slave in) and reads one bit from **MISO** (master in, slave out). After 8 clocks, a byte has gone each way. There is no "now I send, now you answer": every transfer is an exchange. If the master only wants to send, it ignores what comes back; if it only wants to read, it sends a dummy byte to make the clocks.

A device listens only while its **chip select** (CS, also called SS or NSS) is low. Several devices can share SCK, MOSI and MISO, each with its own CS line; the master pulls low the CS of the one it wants.

### Words to know

| Word | Meaning |
|---|---|
| SCK | Serial clock, made by the master |
| MOSI | Master Out, Slave In: data from the master |
| MISO | Master In, Slave Out: data to the master (driven only by the selected device) |
| CS / SS / NSS | Chip select, active low: "you, listen" |
| Full duplex | Sending and receiving at the same time |
| 74HC595 | An 8-bit shift register with output latches: 3 pins give 8 outputs |

## How it works

### One exchange on the wire

```wave
@caption Sending 0xA5 (1010 0101) while 0x04 (0000 0100) comes back, SPI mode 0, most significant bit first: each bit is set while SCK is low and read on its rising edge
@ticks "bit 7" 1, "bit 0" 15, "latch" 17
SCK: 0010101010101010100
MOSI: 0110011000011001100
MISO: 0000000000011000000
LATCH: 0000000000000000010
```

Each SCK pulse moves one bit each way. The device reads MOSI on the rising edge, and the master reads MISO on the same edge. Which edge, and whether SCK rests high or low, is the "SPI mode" (lesson 11.2). Here it is mode 0: SCK low when idle, data read on the rising edge.

### The 74HC595

```flow
@caption The 74HC595: bits enter a shift register on SRCLK; a rising edge on RCLK copies all 8 to the outputs at once; the last bit falls out on QH'
mosi[PA7 MOSI] -> ser[SER: data in]
sck[PA5 SCK] -> sr[SRCLK: shift]
ser -> shift[8-bit shift register]
sr -> shift
shift -> qh[QH': the bit that falls out\n-> PA6 MISO]
shift -> latch[output latch]
rclk[PA4 RCLK] -> latch
latch -> leds[QA to QH: 8 LEDs]
```

- Every SCK rising edge shifts the bits along one place and takes a new one from MOSI.
- The outputs do not change while bits shift: they only take the shift register's contents on a rising edge of **RCLK** (the latch). The program pulses PA4 after each byte, so the LEDs jump from one pattern to the next without flicker.
- The bit that is pushed out of the far end appears on **QH'**. Wired to MISO, it gives the master the 595's previous contents. (QH' is also how 595s are chained: QH' of one into SER of the next makes a 16-bit register, and so on.)

The 595 has no chip select of its own here; it listens to every clock, which is fine as long as it is the only device on SCK.

### SPI against I2C

| | SPI | I2C |
|---|---|---|
| Wires | SCK, MOSI, MISO + one CS per device | SDA, SCL for all devices |
| Addressing | by CS line | by 7-bit address |
| Acknowledge | none: the master cannot tell if anybody listened | ACK / NACK on every byte |
| Direction | both ways at once | one way at a time |
| Speed | several MHz to tens of MHz | 100 or 400 kHz (1 MHz with Fm+) |
| Drivers | push-pull, fast clean edges | open-drain with pull-ups |
| Typical parts | displays, SD cards, flash memory, fast ADCs, shift registers | sensors, clocks, EEPROMs, small displays |

SPI wins on speed and simplicity; I2C on wire count and on knowing whether a device is there. With no ACK, an SPI master sends happily into an empty socket: the only way to check is to read something back, such as an ID register, as the next labs do.

### The Blue Pill's SPI pins

| Block | NSS | SCK | MISO | MOSI | Bus |
|---|---|---|---|---|---|
| SPI1 | PA4 | PA5 | PA6 | PA7 | APB2 |
| SPI1 remapped (AFIO_MAPR bit 0) | PA15 | PB3 | PB4 | PB5 | APB2 |
| SPI2 | PB12 | PB13 | PB14 | PB15 | APB1 |

SCK and MOSI are alternate-function push-pull outputs; MISO is an input. The data sheet allows SCK up to 18 MHz.

## The registers, explained

Lessons 11.3 and 11.4 go through them bit by bit. This program uses:

| Register | Value | Meaning |
|---|---|---|
| RCC_APB2ENR | IOPAEN, SPI1EN (bit 12) | clocks |
| SPI1_CR1 | MSTR, BR = 010, SSM, SSI, SPE | master, SCK = 8 MHz / 8 = 1 MHz, software NSS, on |
| SPI1_SR | TXE (bit 1), RXNE (bit 0), BSY (bit 7) | can write / byte received / busy |
| SPI1_DR | 8 bits | written: sent; read: received |

### SPI1_SR

```bits
SPI_SR (the three flags of an exchange)
7 BSY = 0 a frame is being shifted
1 TXE = 1 DR can take the next byte
0 RXNE = 0 a received byte waits in DR
```

## The code

```c
#include <stdint.h>
#include "stm32f1.h"

static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }

static void uart_putc(char c) { while (!(USART1->SR & USART_SR_TXE)) { } USART1->DR = (uint8_t)c; }
static void uart_puts(const char *s) { while (*s) uart_putc(*s++); }
static void uart_hex8(uint32_t v) { uart_puts("0x"); uart_putc("0123456789ABCDEF"[(v >> 4) & 15]); uart_putc("0123456789ABCDEF"[v & 15]); }

#define LATCH (1u << 4)                              /* PA4 -> the 74HC595's RCLK (latch) */

static void spi1_init(void) {                        /* lesson 11.3 explains each bit */
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_SPI1EN;
    gpio_cfg(GPIOA, 5, GPIO_AF_PP_50MHZ);            /* SCK: the master's clock */
    gpio_cfg(GPIOA, 7, GPIO_AF_PP_50MHZ);            /* MOSI: master out, slave in */
    gpio_cfg(GPIOA, 6, GPIO_IN_FLOATING);            /* MISO: master in, slave out */
    gpio_cfg(GPIOA, 4, GPIO_OUT_PP_2MHZ);            /* the latch: an ordinary output */
    SPI1->CR1 = SPI_CR1_MSTR                         /* master */
              | (2u << SPI_CR1_BR_Pos)               /* SCK = 8 MHz / 8 = 1 MHz */
              | SPI_CR1_SSM | SPI_CR1_SSI            /* NSS managed by software (lesson 11.3) */
              | SPI_CR1_SPE;                         /* on; CPOL = CPHA = 0: SPI mode 0 */
}

/* one SPI exchange: 8 bits go out on MOSI while 8 bits come in on MISO */
static uint8_t spi_xfer(uint8_t out) {
    while (!(SPI1->SR & SPI_SR_TXE)) { }
    SPI1->DR = out;
    while (!(SPI1->SR & SPI_SR_RXNE)) { }            /* the byte that came in during those 8 clocks */
    return (uint8_t)SPI1->DR;
}

static void latch(void) {                            /* RCLK rising edge: the 595's outputs take the new byte */
    while (SPI1->SR & SPI_SR_BSY) { }
    GPIOA->BSRR = LATCH;
    GPIOA->BRR = LATCH;
}

int main(void) {
    SysTick_Config(8000000 / 1000);
    RCC->APB2ENR |= RCC_APB2ENR_USART1EN;
    spi1_init();
    gpio_cfg(GPIOA, 9, GPIO_AF_PP_2MHZ);
    USART1->BRR = 69; USART1->CR1 = USART_CR1_UE | USART_CR1_TE;

    static const uint8_t send[] = { 0x01, 0x02, 0x04, 0xA5 };
    for (unsigned i = 0; i < sizeof send; i++) {
        uint8_t back = spi_xfer(send[i]);            /* out goes the new byte, back comes what the 595 held */
        latch();
        uart_puts("sent "); uart_hex8(send[i]); uart_puts(", got back "); uart_hex8(back); uart_puts("\r\n");
        uint32_t t = ms; while (ms - t < 200) { }
    }
    for (;;) { }
}
```

### Line by line

1. `spi1_init()` clocks port A and SPI1, gives PA5 and PA7 to SPI1, makes PA6 an input and PA4 an ordinary output for the latch, and switches SPI1 on as a master at 1 MHz.
2. `spi_xfer()` waits for TXE, writes the byte, waits for RXNE and returns the byte that arrived during those 8 clocks.
3. `latch()` waits until SPI1 is no longer busy, then gives RCLK a short HIGH pulse: the LEDs take the new byte.
4. `main` sends 0x01, 0x02, 0x04 and 0xA5, 200 ms apart, and prints what came back each time.

## Try it

[Open in simulator](/simulator/?lesson=stm32-blue-pill-11-1)

### Step by step

1. Build and Run: the LED bar shows 0x01, 0x02, 0x04 and finally 0xA5; the Serial Monitor shows each exchange.
2. Open the Logic Analyzer and zoom in on one byte: 8 clocks on PA5, the data on PA7, the old byte on PA6, then the latch pulse on PA4.
3. Count the clock: one SCK period is 1 µs (1 MHz).

### Experiments

- **No latch.** Remove the `latch()` call: the bytes go into the 595 (and come back on MISO) but the LEDs never change.
- **A running light.** Send 1 << (i % 8) every 100 ms in a loop.
- **Least significant bit first.** Set LSBFIRST (CR1 bit 7): 0x01 now lights the LED on QH instead of QA.
- **Faster.** BR = 000 gives 4 MHz: the byte takes 2 µs instead of 8.

## Mistakes the simulator catches

- **SCK or MOSI not alternate-function.** The simulator says that SPI1 sends but its pins are not alternate-function outputs: nothing reaches the 595.
- **SPI1's clock off** (APB2ENR bit 12). Its registers ignore writes; the program waits for TXE or RXNE for ever.
- **No SSM / SSI.** "SPI1: mode fault (MODF): the master saw its NSS low ..., so SPE and MSTR were cleared" (lesson 11.3).
- **The latch pin left as an input.** Without `gpio_cfg(GPIOA, 4, GPIO_OUT_PP_2MHZ)`, writing PA4 through BSRR changes nothing on the pin: the bytes go in and come back, but the LEDs never change.

## Check yourself

1. Which pin carries data from the 595 to the Blue Pill, and which from the Blue Pill to the 595?
2. Why does the program receive a byte even though it only wanted to send?
3. How would the master read a device that has nothing to receive?
4. Why do the 595's outputs not flicker while the bits shift in?
5. Name two things SPI does better than I2C and one thing it does worse.
6. Three SPI devices share SCK, MOSI and MISO. How many pins does the master need in all?

### Answers

1. MISO (PA6) from the 595 (its QH'); MOSI (PA7) to the 595 (its SER).
2. SPI always exchanges: 8 clocks move a bit each way; the master can ignore what comes back.
3. Send dummy bytes (usually 0x00 or 0xFF) to make the clocks, and keep what comes back.
4. The outputs only copy the shift register on a rising edge of RCLK, after all 8 bits are in.
5. Better: speed, full duplex (and simple push-pull wiring). Worse: more wires, and no acknowledge to show a device is there.
6. SCK, MOSI, MISO and three CS lines: 6 pins.
