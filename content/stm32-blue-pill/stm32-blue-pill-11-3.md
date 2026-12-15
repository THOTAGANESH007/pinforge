---
id: stm32-blue-pill-11-3
course: stm32-blue-pill
status: published
writer: PinForge team
circuit: mcp3008 PA5 PA7 PA6 PA4
test: run 5ms; run 60ms; expect serial "hardware NSS (SSOE): channel 0 = 512\r\nsoftware NSS (SSM, SSI): channel 0 = 512"; expect serial "BR 0: SCK 4000 kHz, 16 bytes in"; expect serial "BR 7: SCK 31 kHz, 16 bytes in"
tested: 2026-12-15
seo_title: STM32F103 SPI1 set-up: master mode, the NSS pin, SSM and SSI, SSOE hardware chip select, MODF, the baud rate prescaler BR, and pins
description: Setting up the STM32F103's SPI as a master, register by register. The three ways to handle NSS (software with SSM and SSI, hardware output with SSOE, input for multi-master) and the mode fault MODF they prevent, why SSOE keeps NSS low for as long as SPE is set, the baud rate SCK = PCLK / 2^(BR+1) and its 18 MHz limit, SPI1 against SPI2 and the remap, measured: what really limits the speed of a simple exchange loop.
---
# Setting up SPI1: master, NSS, SSM and SSI

## What you will build

A program that drives an MCP3008's chip select in the two ways the STM32F103 offers, and then measures SPI1 at all eight clock speeds:

```text
hardware NSS (SSOE): channel 0 = 512
software NSS (SSM, SSI): channel 0 = 512
BR 0: SCK 4000 kHz, 16 bytes in 90 us (the bits alone: 32 us)
BR 1: SCK 2000 kHz, 16 bytes in 114 us (the bits alone: 64 us)
BR 2: SCK 1000 kHz, 16 bytes in 186 us (the bits alone: 128 us)
...
BR 7: SCK 31 kHz, 16 bytes in 4146 us (the bits alone: 4096 us)
```

The last lines hold a surprise: at the fastest settings, the time is set by the program's loop, not by the clock.

### What you will learn

- Every field of SPI_CR1 and SPI_CR2 that a master needs.
- What NSS is, and the three ways to handle it: software (SSM, SSI), hardware output (SSOE), input.
- The mode fault (MODF), and why most programs set SSM and SSI.
- The baud rate prescaler, its limits, and what really limits a byte-by-byte loop.
- SPI1 and SPI2: pins, buses, remap.

### Before you start

Lessons 11.1 and 11.2.

## In simple words

> The SPI block was designed so that several chips could take turns being the master. Its NSS input says "somebody else is the master now". A master that sees its NSS go low stops at once, to avoid two masters fighting. If you are the only master, you must tell the block that NSS is high, or it will stop itself.

That is the whole story behind SSM and SSI: **SSM = 1** says "ignore the NSS pin, use the SSI bit instead", and **SSI = 1** says "NSS is high". With both set, the block never stops on its own, and the program drives the chip-select lines of its devices with ordinary GPIO pins. That is what almost every program does.

The other option, **SSOE = 1**, turns NSS into an output that the block drives low while SPI is on. It saves a GPIO pin for a single device, but the NSS goes low when SPE is set and high only when SPE is cleared, not per byte or per transaction.

### Words to know

| Word | Meaning |
|---|---|
| NSS | The SPI block's slave-select pin (PA4 for SPI1) |
| SSM | Software slave management (CR1 bit 9): the NSS pin is ignored |
| SSI | Internal slave select (CR1 bit 8): the NSS level the block sees when SSM = 1 |
| SSOE | SS output enable (CR2 bit 2): NSS becomes an output, low while SPE = 1 |
| MODF | Mode fault (SR bit 5): a master saw NSS low and switched itself off |
| BR | Baud rate control (CR1 bits 5:3): SCK = PCLK / 2^(BR+1) |

## How it works

### Three ways to handle NSS

```flow
@caption What the SPI block sees as NSS, and what happens when it is low
ssm{SSM = 1?} -> soft[NSS = SSI bit:\nset SSI = 1, CS by GPIO]
ssm -> ssoe{SSOE = 1?}
ssoe -> out[NSS pin is an output:\nlow while SPE = 1]
ssoe -> in[NSS pin is an input:\nlow means another master]
in -> modf[a master seeing NSS low:\nMODF, SPE and MSTR cleared]
```

| Set-up | SSM | SSI | SSOE | NSS pin | Use |
|---|---|---|---|---|---|
| Software chip selects | 1 | 1 | 0 | free for anything | the usual choice: any number of devices, CS on GPIOs |
| Hardware NSS output | 0 | - | 1 | output, low while SPE = 1 | one device, one transaction per SPE cycle |
| NSS input | 0 | - | 0 | input, must be high | multi-master systems |

With SSM = 1 and SSI = 0, or with SSM = 0, SSOE = 0 and the NSS pin low (it floats low, or something pulls it), a master gets a **mode fault**: MODF is set, and SPE and MSTR clear themselves. The program then waits for TXE or RXNE for ever. That is the classic "my SPI does nothing" bug.

### Hardware NSS: one transaction per SPE

```timeline
@caption With SSOE = 1, NSS follows SPE, not the bytes: one SPE cycle frames one MCP3008 read
@scale 0 32
@unit µs
@ticks 0, 8, 16, 24, 32
SPE: 1-29 "SPE = 1" b
NSS (PA4): 1-29 "low: selected" w
bytes: 2-10 "0x01" a, 10-18 "0x80" a, 18-26 "0x00" a
```

Devices like the MCP3008 need CS to go high between transactions (that is when they reset their state). So the program sets SPE, exchanges the three bytes, waits for BSY = 0, and clears SPE. It works, but every transaction costs two CR1 writes, and only one device can use it. Software chip selects are simpler and more flexible.

### The clock speed

```formula
@caption RM0008 25.5.1: the SCK frequency set by BR (PCLK2 for SPI1, PCLK1 for SPI2)
SCK = f_PCLK / 2^(BR + 1)        BR = 000: / 2 ... BR = 111: / 256        8 MHz / 8 = 1 MHz (BR = 010)
```

| BR | Divider | SCK at PCLK2 = 8 MHz | at PCLK2 = 72 MHz |
|---|---|---|---|
| 000 | 2 | 4 MHz | 36 MHz: too fast, the data sheet allows 18 MHz (the simulator does not check this) |
| 001 | 4 | 2 MHz | 18 MHz |
| 010 | 8 | 1 MHz | 9 MHz |
| 011 | 16 | 500 kHz | 4.5 MHz |
| 111 | 256 | 31.25 kHz | 281 kHz |

Pick the fastest setting the **device** allows: the MCP3008 manages about 1.35 MHz at 2.7 V and 3.6 MHz at 5 V; an SD card starts at 400 kHz or less, then 25 MHz; a W25Q flash runs at tens of MHz.

### What really limits the speed

The measurements show it: at BR = 7, 16 bytes take 4 146 µs, almost exactly the 4 096 µs of the bits themselves. At BR = 0 they take 90 µs, almost three times the 32 µs of the bits. Each exchange waits for TXE, writes DR, waits for RXNE, reads DR and goes round the loop: about 3.6 µs at 8 MHz, longer than the 2 µs a byte needs at 4 MHz. To go faster, write the next byte as soon as TXE is set without waiting for the previous RXNE (lesson 11.4 shows the care that needs), run the CPU at 72 MHz, or let DMA do it (Module 12).

### Pins and buses

| | SPI1 | SPI1 remapped | SPI2 |
|---|---|---|---|
| NSS, SCK, MISO, MOSI | PA4, PA5, PA6, PA7 | PA15, PB3, PB4, PB5 | PB12, PB13, PB14, PB15 |
| Bus clock | PCLK2 (APB2) | PCLK2 | PCLK1 (APB1) |
| RCC enable | APB2ENR bit 12 | + AFIO, MAPR bit 0 | APB1ENR bit 14 |

The remapped pins PB3, PB4 and PA15 belong to the debug interface (JTAG) after reset: to use them, also free them in AFIO_MAPR (SWJ_CFG).

## The registers, explained

### SPI_CR1

```bits
SPI_CR1 (this program, software NSS)
15 BIDIMODE = 0 two data lines
11 DFF = 0 8-bit frames (1: 16-bit)
10 RXONLY = 0 full duplex
9 SSM = 1 ignore the NSS pin
8 SSI = 1 NSS seen as high
7 LSBFIRST = 0 MSB first
6 SPE = 1 on
5:3 BR = 010 PCLK / 8
2 MSTR = 1 master
1:0 CPOL, CPHA = 00 mode 0
```

### SPI_CR2

```bits
SPI_CR2
7 TXEIE = 0 interrupt on TXE
6 RXNEIE = 0 interrupt on RXNE
5 ERRIE = 0 interrupt on MODF, OVR, CRCERR
2 SSOE = 0 or 1 NSS as an output
1 TXDMAEN = 0 DMA for sending (Module 12)
0 RXDMAEN = 0 DMA for receiving
```

## The code

```c
#include <stdint.h>
#include "stm32f1.h"

static void uart_putc(char c) { while (!(USART1->SR & USART_SR_TXE)) { } USART1->DR = (uint8_t)c; }
static void uart_puts(const char *s) { while (*s) uart_putc(*s++); }
static void uart_uint(uint32_t v) { char b[11]; int i = 0; do { b[i++] = '0' + v % 10; v /= 10; } while (v); while (i) uart_putc(b[--i]); }

static uint8_t spi_xfer(uint8_t out) {
    while (!(SPI1->SR & SPI_SR_TXE)) { }
    SPI1->DR = out;
    while (!(SPI1->SR & SPI_SR_RXNE)) { }
    return (uint8_t)SPI1->DR;
}
static uint32_t mcp_exchange(void) {                 /* MCP3008 channel 0, the 3 bytes of lesson 11.2 (CS handled by the caller) */
    spi_xfer(0x01);
    uint8_t hi = spi_xfer(0x80), lo = spi_xfer(0x00);
    while (SPI1->SR & SPI_SR_BSY) { }
    return ((uint32_t)(hi & 3) << 8) | lo;
}

int main(void) {
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_USART1EN | RCC_APB2ENR_SPI1EN;
    gpio_cfg(GPIOA, 9, GPIO_AF_PP_2MHZ);
    USART1->BRR = 69; USART1->CR1 = USART_CR1_UE | USART_CR1_TE;
    CoreDebug->DEMCR |= CoreDebug_DEMCR_TRCENA_Msk;
    DWT->CTRL |= DWT_CTRL_CYCCNTENA_Msk;

    gpio_cfg(GPIOA, 5, GPIO_AF_PP_50MHZ);            /* SCK */
    gpio_cfg(GPIOA, 7, GPIO_AF_PP_50MHZ);            /* MOSI */
    gpio_cfg(GPIOA, 6, GPIO_IN_FLOATING);            /* MISO */

    /* 1. Hardware NSS: PA4 is SPI1's NSS output (SSOE = 1). It goes low when SPE is set and high when SPE is cleared. */
    gpio_cfg(GPIOA, 4, GPIO_AF_PP_50MHZ);
    SPI1->CR2 = SPI_CR2_SSOE;
    SPI1->CR1 = SPI_CR1_MSTR | (2u << SPI_CR1_BR_Pos);   /* SSM = 0: the NSS pin is used; 1 MHz */
    SPI1->CR1 |= SPI_CR1_SPE;                        /* NSS (PA4) goes low: the MCP3008 is selected */
    uint32_t a = mcp_exchange();
    SPI1->CR1 &= ~SPI_CR1_SPE;                       /* NSS goes high: deselected (one SPE cycle = one transaction) */
    uart_puts("hardware NSS (SSOE): channel 0 = "); uart_uint(a); uart_puts("\r\n");

    /* 2. Software NSS: SSM = 1, SSI = 1, and PA4 is an ordinary GPIO that the program drives. */
    GPIOA->BSRR = 1u << 4;
    gpio_cfg(GPIOA, 4, GPIO_OUT_PP_2MHZ);
    SPI1->CR2 = 0;
    SPI1->CR1 = SPI_CR1_MSTR | (2u << SPI_CR1_BR_Pos) | SPI_CR1_SSM | SPI_CR1_SSI | SPI_CR1_SPE;
    GPIOA->BRR = 1u << 4;                            /* select */
    uint32_t b = mcp_exchange();
    GPIOA->BSRR = 1u << 4;                           /* deselect */
    uart_puts("software NSS (SSM, SSI): channel 0 = "); uart_uint(b); uart_puts("\r\n");

    /* 3. The baud rate: SCK = PCLK2 / 2^(BR + 1). 16 bytes with the MCP3008 not selected. */
    for (uint32_t br = 0; br < 8; br++) {
        SPI1->CR1 &= ~SPI_CR1_SPE;
        SPI1->CR1 = (SPI1->CR1 & ~SPI_CR1_BR) | (br << SPI_CR1_BR_Pos);
        SPI1->CR1 |= SPI_CR1_SPE;
        uint32_t t0 = DWT->CYCCNT;
        for (int i = 0; i < 16; i++) spi_xfer(0x00);
        uint32_t us = (DWT->CYCCNT - t0) / 8u;       /* 8 cycles per microsecond at 8 MHz */
        uart_puts("BR "); uart_uint(br); uart_puts(": SCK "); uart_uint(8000u / (2u << br)); uart_puts(" kHz, 16 bytes in ");
        uart_uint(us); uart_puts(" us (the bits alone: "); uart_uint(16u * 8u * (2u << br) / 8u); uart_puts(" us)\r\n");
    }
    for (;;) { }
}
```

### Line by line

1. The pins: SCK and MOSI alternate-function push-pull, MISO a floating input.
2. Part 1 makes PA4 alternate-function too and sets SSOE: setting SPE pulls PA4 low, the three bytes go out, and clearing SPE raises it.
3. Part 2 makes PA4 an ordinary output, sets SSM and SSI, and drives the chip select by hand around the same three bytes.
4. Part 3 changes BR (with SPE off) through all 8 values and times 16 exchanges with the DWT counter, printing the clock, the measured time and the time of the bits alone.

## Try it

[Open in simulator](/simulator/?lesson=stm32-blue-pill-11-3)

### Step by step

1. Build and Run: both chip-select methods read 512.
2. In the Logic Analyzer, find PA4 during part 1: it goes low with SPE and back high after the third byte.
3. Compare the measured times with the times of the bits alone.

### Experiments

- **Provoke MODF.** In part 2, leave out SSI (`SSM` only): the simulator reports the mode fault and the program stops at the first exchange.
- **Forget to clear SPE.** In part 1, keep SPE set: PA4 stays low, and the MCP3008 never sees the end of its transaction, so the next read is wrong.
- **Faster at 72 MHz.** Add lesson 3.3's `clock_72mhz()` and BR = 001 (18 MHz): how long do 16 bytes take now, and why?
- **16-bit frames.** Set DFF (with SPE off) and exchange 0x0180 and 0x0000: the MCP3008 read in two frames instead of three. The result is ((first & 3) << 8) | (second >> 8): the data bits sit where the three-byte version had them.

## Mistakes the simulator catches

- **SSM without SSI, or SSM = 0 with nothing on NSS.** What you see: "SPI1: mode fault (MODF): the master saw its NSS low (RM0008 25.3.10), so SPE and MSTR were cleared. With software NSS set SSM = 1 and SSI = 1 (CR1 bits 9 and 8), or SSOE = 1 ..."
- **SCK or MOSI not alternate-function.** The simulator says SPI1's frames do not reach the pins.
- **SPI1's clock off.** The registers ignore every write: TXE never comes.
- **Changing BR while a frame is going out.** What you see: "SPI1: BR, CPOL, CPHA or LSBFIRST changed while a frame was being sent (BSY = 1). RM0008 (25.5.1): do not change them during a transfer ...". Wait for BSY = 0 and clear SPE first, as part 3 does.
- **DFF changed with SPE = 1.** "SPI1: DFF changed while SPE = 1 (RM0008: set DFF only while the SPI is disabled)."

## Check yourself

1. What do SSM = 1 and SSI = 1 together mean?
2. When exactly does NSS go low and high with SSOE = 1?
3. What is MODF and what does the SPI block do when it happens?
4. Which BR gives 2.25 MHz for SPI2 when PCLK1 = 36 MHz?
5. Why does the exchange loop not reach 4 MHz's speed at 8 MHz CPU clock?
6. Why is software NSS the usual choice?

### Answers

1. Ignore the NSS pin and act as if it were high: the master never gets a mode fault, and the pin is free.
2. Low when SPE is set, high when SPE is cleared; not per byte.
3. A mode fault: a master saw its NSS low (another master?). MODF is set, and SPE and MSTR are cleared, so the block stops.
4. 36 MHz / 16 = 2.25 MHz: BR = 011.
5. Each byte also costs the program's waits, writes and reads, about 3.6 µs at 8 MHz, more than the 2 µs of its bits.
6. Any number of devices, a chip select per device on any GPIO, and full control over when each transaction starts and ends.
