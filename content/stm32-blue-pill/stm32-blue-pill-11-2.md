---
id: stm32-blue-pill-11-2
course: stm32-blue-pill
status: published
writer: PinForge team
circuit: mcp3008 PA5 PA7 PA6 PB0
test: run 5ms; run 30ms; expect serial "mode 0 (CPOL 0, CPHA 0): channel 0 = 512"; expect serial "mode 3 (CPOL 1, CPHA 1): channel 0 = 512"; expect serial "mode 1 (CPOL 0, CPHA 1): channel 0 = 0  <- the MCP3008 does not work in this mode"
tested: 2026-12-15
seo_title: SPI clock polarity and phase: CPOL, CPHA and the four SPI modes, which edge samples the data, how to read a data sheet's mode, and changing modes on the STM32F103
description: The four SPI modes explained with timing diagrams: CPOL sets the idle level of SCK, CPHA whether data is sampled on the first or second edge. Why modes 0 and 3 often both work, how to find a device's mode in its data sheet, when CPOL and CPHA may be changed on the STM32F103, and an MCP3008 ADC read in all four modes to see which ones work.
---
# Clock polarity and phase

## What you will build

A program that reads an MCP3008 analog-to-digital converter four times, once in each SPI mode:

```text
mode 0 (CPOL 0, CPHA 0): channel 0 = 512
mode 1 (CPOL 0, CPHA 1): channel 0 = 0  <- the MCP3008 does not work in this mode
mode 2 (CPOL 1, CPHA 0): channel 0 = 0  <- the MCP3008 does not work in this mode
mode 3 (CPOL 1, CPHA 1): channel 0 = 512
```

Two modes give the right answer (1.65 V on a 3.3 V, 10-bit converter is 512), two give nonsense. SPI has no handshake to tell the master it is using the wrong mode: the data is simply wrong. Knowing the four modes, and how to read a device's mode in its data sheet, prevents that.

### What you will learn

- What CPOL and CPHA mean, and the four modes they make.
- Which clock edge puts data out and which edge reads it, in each mode.
- Why many devices work in both mode 0 and mode 3.
- How to find the mode in a data sheet.
- How and when to change the mode on the STM32F103.

### Before you start

Lesson 11.1.

## In simple words

> Master and device must agree on two things: is the clock line normally low or high, and do we read the data at the first change of the clock or the second?

The first is **CPOL** (clock polarity): 0 means SCK rests low, 1 means it rests high. The second is **CPHA** (clock phase): 0 means the data bit is read on the first clock edge of the bit (so it must be ready before that edge), 1 means it is read on the second edge (and the first edge is when it changes). Two bits, four combinations: modes 0 to 3, written mode = CPOL × 2 + CPHA.

### Words to know

| Word | Meaning |
|---|---|
| CPOL | Clock polarity: SCK's level when idle (0 low, 1 high) |
| CPHA | Clock phase: data sampled on the first (0) or second (1) edge of each bit |
| Sampling edge | The edge on which the receiver reads the data line |
| Shift edge | The edge on which the sender changes the data line |
| Mode 0..3 | CPOL × 2 + CPHA |

## How it works

### The four modes on the wire

```wave
@caption Three data bits (1, 0, 1) in each mode. Modes 0 and 3 read the data on the rising edge in the middle of each bit; modes 1 and 2 on the falling edge
@ticks "bit 2" 1, "bit 1" 3, "bit 0" 5
SCK mode 0: 00101010
SCK mode 1: 01010100
SCK mode 2: 11010101
SCK mode 3: 10101011
data: 01100110
```

| Mode | CPOL | CPHA | SCK idle | Data changes on | Data is read on |
|---|---|---|---|---|---|
| 0 | 0 | 0 | low | falling edge | rising edge |
| 1 | 0 | 1 | low | rising edge | falling edge |
| 2 | 1 | 0 | high | rising edge | falling edge |
| 3 | 1 | 1 | high | falling edge | rising edge |

Look at modes 0 and 3: in the middle of every bit there is a rising edge, and that is where the data is read. The only difference is where SCK rests between transfers. A device that simply reads MOSI on every rising edge of SCK (like the 74HC595, whose shift clock is "rising edge") works in both. That is why so many data sheets say "SPI modes 0,0 and 1,1": they mean CPOL,CPHA = 0,0 and 1,1, that is, modes 0 and 3.

### Reading a data sheet

Data sheets rarely say "mode 0". They show a timing diagram, and you check two things:

1. **The idle level of SCK** (or SCLK, CLK) when /CS goes low: low means CPOL = 0, high means CPOL = 1.
2. **Which edge the device reads its input on**, often drawn as "data latched on the rising edge": combine it with CPOL using the table above.

| Device | Data sheet says | Use |
|---|---|---|
| MCP3008 ADC | modes 0,0 and 1,1 | mode 0 or 3 |
| 74HC595 | shifts on the SRCLK rising edge | mode 0 or 3 |
| SD card (SPI mode) | data read on the rising edge, clock low at rest | mode 0 |
| W25Q flash | modes 0 and 3 | mode 0 or 3 |
| ST7735 TFT | data latched on the rising edge | mode 0 (or 3) |
| ADXL345 accelerometer | clock high at rest, rising edge | mode 3 |

### What a wrong mode does

With the wrong phase, the device reads each bit half a clock early or late: it may see the right bits shifted by one place, or bits at the moment they change. The result can be all zeros, the value doubled or halved, or a device that never sees its start bit and stays silent, as the MCP3008 does here. Nothing in SPI reports it. When an SPI device gives strange values, the mode is the first suspect.

### Changing the mode on the STM32F103

CPOL and CPHA are bits 1 and 0 of SPI_CR1. The reference manual says not to change them while a transfer is running. The safe order, as `spi1_mode()` does:

1. Wait until BSY = 0 (the last frame is out).
2. Clear SPE.
3. Change CPOL and CPHA.
4. Set SPE again.

Do it while every chip select is high: changing CPOL moves SCK's idle level, which is an edge on the clock line. A selected device would count it as a clock.

## The registers, explained

### SPI_CR1 (the format bits)

```bits
SPI_CR1
11 DFF = 0 8-bit frames
7 LSBFIRST = 0 most significant bit first
6 SPE = 1 SPI on
5:3 BR = 010 f_PCLK / 8
2 MSTR = 1 master
1 CPOL = 0 or 1 SCK idle level
0 CPHA = 0 or 1 sampling edge
```

### The MCP3008's 3-byte read

| Byte | Master sends | MCP3008 sends back |
|---|---|---|
| 1 | 0x01: the start bit | nothing useful |
| 2 | 0x80 \| channel << 4: single-ended, channel number | bits 9 and 8 of the result (in bits 1:0) |
| 3 | 0x00: dummy | bits 7 to 0 of the result |

The result is ((byte 2 & 3) << 8) | byte 3: 0 to 1 023 for 0 to VREF (3.3 V here).

## The code

```c
#include <stdint.h>
#include "stm32f1.h"

static void uart_putc(char c) { while (!(USART1->SR & USART_SR_TXE)) { } USART1->DR = (uint8_t)c; }
static void uart_puts(const char *s) { while (*s) uart_putc(*s++); }
static void uart_uint(uint32_t v) { char b[11]; int i = 0; do { b[i++] = '0' + v % 10; v /= 10; } while (v); while (i) uart_putc(b[--i]); }

#define CS (1u << 0)                                 /* PB0 -> the MCP3008's /CS */

static void spi1_mode(uint32_t mode) {               /* mode 0..3 = CPOL * 2 + CPHA */
    while (SPI1->SR & SPI_SR_BSY) { }
    SPI1->CR1 &= ~SPI_CR1_SPE;                       /* change the format only with SPE = 0 */
    SPI1->CR1 = (SPI1->CR1 & ~(SPI_CR1_CPOL | SPI_CR1_CPHA))
              | ((mode & 2) ? SPI_CR1_CPOL : 0)      /* CPOL: the level of SCK when idle */
              | ((mode & 1) ? SPI_CR1_CPHA : 0);     /* CPHA: 0 = sample on the first edge, 1 = on the second */
    SPI1->CR1 |= SPI_CR1_SPE;
}

static uint8_t spi_xfer(uint8_t out) {
    while (!(SPI1->SR & SPI_SR_TXE)) { }
    SPI1->DR = out;
    while (!(SPI1->SR & SPI_SR_RXNE)) { }
    return (uint8_t)SPI1->DR;
}

static uint32_t mcp3008_read(uint32_t ch) {          /* the data sheet's 3-byte exchange (MCP3008 figure 6-1) */
    GPIOB->BRR = CS;                                 /* select */
    spi_xfer(0x01);                                  /* start bit */
    uint8_t hi = spi_xfer((uint8_t)(0x80 | (ch << 4)));   /* single-ended, channel: the reply holds bits 9:8 */
    uint8_t lo = spi_xfer(0x00);                     /* a dummy byte: the reply holds bits 7:0 */
    while (SPI1->SR & SPI_SR_BSY) { }
    GPIOB->BSRR = CS;                                /* deselect */
    return ((uint32_t)(hi & 3) << 8) | lo;
}

int main(void) {
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_IOPBEN | RCC_APB2ENR_USART1EN | RCC_APB2ENR_SPI1EN;
    gpio_cfg(GPIOA, 9, GPIO_AF_PP_2MHZ);
    USART1->BRR = 69; USART1->CR1 = USART_CR1_UE | USART_CR1_TE;

    gpio_cfg(GPIOA, 5, GPIO_AF_PP_50MHZ);            /* SCK */
    gpio_cfg(GPIOA, 7, GPIO_AF_PP_50MHZ);            /* MOSI */
    gpio_cfg(GPIOA, 6, GPIO_IN_FLOATING);            /* MISO */
    GPIOB->BSRR = CS;
    gpio_cfg(GPIOB, 0, GPIO_OUT_PP_2MHZ);            /* CS, high = not selected */
    SPI1->CR1 = SPI_CR1_MSTR | (2u << SPI_CR1_BR_Pos) | SPI_CR1_SSM | SPI_CR1_SSI | SPI_CR1_SPE;   /* 1 MHz */

    for (uint32_t m = 0; m < 4; m++) {
        spi1_mode(m);
        uint32_t v = mcp3008_read(0);
        uart_puts("mode "); uart_uint(m);
        uart_puts(" (CPOL "); uart_uint(m >> 1); uart_puts(", CPHA "); uart_uint(m & 1); uart_puts("): channel 0 = "); uart_uint(v);
        uart_puts(m == 0 || m == 3 ? "\r\n" : "  <- the MCP3008 does not work in this mode\r\n");
    }
    for (;;) { }
}
```

### Line by line

1. `spi1_mode()` waits for BSY to clear, switches SPI1 off, sets CPOL and CPHA from the mode number, and switches it on again.
2. `spi_xfer()` is lesson 11.1's exchange.
3. `mcp3008_read()` pulls CS low, exchanges the three bytes, waits for BSY, and raises CS. It puts the 10-bit result together from bytes 2 and 3.
4. `main` sets up the pins (CS on PB0, high), SPI1 at 1 MHz, and reads channel 0 in modes 0, 1, 2 and 3.

## Try it

[Open in simulator](/simulator/?lesson=stm32-blue-pill-11-2)

### Step by step

1. Build and Run: modes 0 and 3 read 512.
2. In the Logic Analyzer, compare PA5 (SCK) between the mode 0 and mode 3 reads: same rising edges, different idle level.
3. Change the voltage on the MCP3008's channel 0 and run again.

### Experiments

- **Change the mode with CS low.** Move `spi1_mode(m)` inside `mcp3008_read()`, after CS goes low: the extra edge when CPOL changes can confuse the device.
- **Only one mode.** Delete the loop and keep mode 0: that is all a real program needs. Which mode would you choose for an ADXL345?
- **LSB first.** Set LSBFIRST: the MCP3008 now gets its start bit and channel bits in the wrong order, and the result is wrong in every mode.

## Mistakes the simulator catches

- **The wrong mode.** The MCP3008 reads 0 here; on the page, a 74HC595 in mode 1 or 2 is reported: "SPI mode 1 ... Set SPI_CR1.CPOL / CPHA".
- **CS left high.** The MCP3008 only listens while /CS is low: every read gives 0.
- **No dummy byte.** Reading only two bytes gives bits 9:8 but never bits 7:0.
- **Clearing SSI while changing CR1.** Writing CR1 without SSM and SSI makes SPI1 see its NSS low: "SPI1: mode fault (MODF) ...", and SPE and MSTR clear themselves. Change only CPOL and CPHA, as `spi1_mode()` does.

## Check yourself

1. What does CPOL = 1 mean?
2. In mode 1, on which edge is the data read?
3. Why do many devices work in both mode 0 and mode 3?
4. A data sheet shows SCK high when /CS falls, and data latched on rising edges. Which mode?
5. Why change the mode only while every chip select is high?
6. An SPI temperature sensor reads exactly double the expected value. What would you check first?

### Answers

1. SCK rests high between transfers.
2. On the falling edge (the second edge of each bit, since SCK rests low).
3. In both, the data is read on the rising edge in the middle of each bit; only the idle level differs, which such devices ignore.
4. CPOL = 1 and rising-edge sampling: mode 3.
5. Changing CPOL moves SCK's idle level, an edge a selected device would take as a clock.
6. The SPI mode (a bit shifted by one place doubles the value), then the bit order.
