---
id: stm32-blue-pill-11-4
course: stm32-blue-pill
status: published
writer: PinForge team
circuit: hc595 PA5 PA7 PA4 PA6
test: run 5ms; run 30ms; expect serial "one at a time: 64 bytes in 3"; expect serial ", data ok\r\noverlapped:    64 bytes in 1"; expect serial "us, data ok\r\nthe bits alone: 128 us"; expect hc595 = 0x1C
tested: 2026-12-15
seo_title: STM32F103 SPI data transfer: TXE, RXNE and BSY, the TX buffer and the shift register, overlapped full-duplex transfers, OVR, and ending a transfer safely
description: How data moves through the STM32F103's SPI: a TX buffer, a shift register and an RX buffer, and the TXE, RXNE and BSY flags that describe them. A simple one-byte-at-a-time exchange, an overlapped exchange that keeps the bus busy, the overrun (OVR) that happens when received bytes are not read, and the reference manual's rule for ending a transfer: TXE, then BSY, then CS. Measured with a 74HC595 that echoes every byte.
---
# Sending and receiving: TXE, RXNE and BSY

## What you will build

Two ways to exchange 64 bytes with a 74HC595, timed and checked. The 595 sends every byte back one exchange later (on QH'), so the program can verify that nothing was lost:

```text
one at a time: 64 bytes in 315 us, data ok
overlapped:    64 bytes in 163 us, data ok
the bits alone: 128 us
```

Same clock (4 MHz), same data, half the time: the second version keeps the SPI busy by giving it the next byte before the current one is finished. Getting that right means understanding exactly what TXE, RXNE and BSY say.

### What you will learn

- The three parts of the SPI's data path: TX buffer, shift register, RX buffer.
- What TXE, RXNE and BSY mean, precisely.
- How to overlap transfers safely, and why every received byte must be read.
- The overrun (OVR) error.
- The correct way to end a transfer before raising CS or latching.

### Before you start

Lessons 11.1 to 11.3, and lesson 9.3 (TXE and TC on the USART: the same idea).

## In simple words

> The SPI has a waiting seat (the TX buffer), the stage (the shift register) and an exit door (the RX buffer). TXE says the waiting seat is empty: put the next byte there. RXNE says someone is at the exit door: take the byte. BSY says somebody is on stage.

When the stage is free, a byte in the waiting seat goes straight on, and TXE says "seat free" again almost at once. So the program can put the **next** byte in the waiting seat while the current one is on stage: no pause between bytes. But the exit door holds only one byte. If the program does not take it before the next byte comes off stage, that byte has nowhere to go: an overrun.

### Words to know

| Word | Meaning |
|---|---|
| TX buffer | Where a written byte waits until the shift register is free |
| Shift register | Sends one byte bit by bit while receiving another |
| RX buffer | Holds the last received byte until DR is read |
| TXE | TX buffer empty (SR bit 1): write DR now |
| RXNE | RX buffer not empty (SR bit 0): read DR now |
| BSY | Busy (SR bit 7): a frame is being shifted (or about to be) |
| OVR | Overrun (SR bit 6): a byte arrived while RXNE was still 1 |

## How it works

### The data path

```flow
@caption Writing DR fills the TX buffer; reading DR empties the RX buffer; the shift register sits between them
w[DR write] -> txb[TX buffer\nTXE = 0 while full]
txb -> sh[shift register\nBSY = 1 while shifting]
sh -> mosi[MOSI]
miso[MISO] -> sh
sh -> rxb[RX buffer\nRXNE = 1 while full]
rxb -> r[DR read]
```

| Flag | Becomes 1 when | Becomes 0 when |
|---|---|---|
| TXE | the TX buffer's byte moves into the shift register | DR is written |
| RXNE | a complete byte arrives in the RX buffer | DR is read |
| BSY | a frame starts | the last frame is out and nothing waits |
| OVR | a byte arrives while RXNE = 1 | DR is read, then SR is read |

### One at a time

`spi_simple()` writes a byte, waits for it to come back, reads it, then writes the next. The bus stops between bytes for as long as the program takes to read, store, loop and write: about 3 µs at 8 MHz. 64 bytes take 315 µs for 128 µs of bits.

### Overlapped

```timeline
@caption The overlapped loop: byte i is written as soon as TXE says the buffer is free, while byte i − 1 is still being shifted; then byte i − 1 is read
@scale 0 8
@unit µs
@ticks 0, 2, 4, 6, 8
shift register: 0-2 "byte 0" a, 2.4-4.4 "byte 1" a, 4.8-6.8 "byte 2" a
program: 0.1-0.3 "write 0" w, 0.3-0.6 "write 1" w, 2.0-2.3 "read 0" b, 2.6-2.9 "write 2" w, 4.4-4.7 "read 1" b
```

1. Write byte 0. It goes straight into the shift register; TXE is 1 again.
2. Loop: wait for TXE, write byte i (it waits behind byte i − 1); wait for RXNE, read byte i − 1.
3. After the loop: wait for RXNE and read the last byte.

The read must happen before byte i completes, that is within one byte time after RXNE appears (2 µs at 4 MHz, 0.44 µs at 18 MHz). At high clock speeds or with interrupts in the way, that becomes tight: that is where DMA takes over (Module 12).

### Why read bytes you do not need?

Even when the program only sends (the 595 needs no answer), every frame lands in the RX buffer. If DR is not read, the second frame finds RXNE still 1: OVR is set and the byte is lost. In transmit-only code that loss does not matter, but the flags do: RXNE stays 1, and the next real read gets an old byte. Either read DR after every frame, or, after sending, read DR and then SR to clear RXNE and OVR before the next receive.

### Ending a transfer

RM0008 (25.3.8) gives the rule: **wait for TXE = 1, then wait for BSY = 0**, and only then raise CS, latch the 595, change the mode, or clear SPE.

- BSY alone is not enough: just after DR is written, the byte may still be in the TX buffer, BSY can read 0 for a moment, and the program would raise CS before the last byte has even started.
- TXE alone is not enough: TXE = 1 means the last byte has moved to the shift register, not that it has left it.

`spi_wait_done()` does both.

## The registers, explained

### SPI_SR

```bits
SPI_SR
7 BSY = 0 a frame is being shifted
6 OVR = 0 overrun
5 MODF = 0 mode fault (lesson 11.3)
4 CRCERR = 0 CRC error (hardware CRC)
1 TXE = 1 TX buffer empty
0 RXNE = 0 RX buffer not empty
```

### SPI_DR

| Access | Effect |
|---|---|
| write | fills the TX buffer, TXE = 0 |
| read | empties the RX buffer, RXNE = 0 (and, followed by a read of SR, clears OVR) |

With DFF = 1 (16-bit frames), DR carries 16 bits each way.

## The code

```c
#include <stdint.h>
#include "stm32f1.h"

static void uart_putc(char c) { while (!(USART1->SR & USART_SR_TXE)) { } USART1->DR = (uint8_t)c; }
static void uart_puts(const char *s) { while (*s) uart_putc(*s++); }
static void uart_uint(uint32_t v) { char b[11]; int i = 0; do { b[i++] = '0' + v % 10; v /= 10; } while (v); while (i) uart_putc(b[--i]); }

#define LATCH (1u << 4)                              /* PA4 -> 74HC595 RCLK */

/* 1. One byte at a time: simple, but the bus waits while the CPU reads and writes */
static void spi_simple(const uint8_t *tx, uint8_t *rx, int n) {
    for (int i = 0; i < n; i++) {
        while (!(SPI1->SR & SPI_SR_TXE)) { }
        SPI1->DR = tx[i];
        while (!(SPI1->SR & SPI_SR_RXNE)) { }
        rx[i] = (uint8_t)SPI1->DR;
    }
}

/* 2. Overlapped: the next byte is already waiting in the TX buffer while the current one is shifted out */
static void spi_overlapped(const uint8_t *tx, uint8_t *rx, int n) {
    SPI1->DR = tx[0];                                /* TXE is 1 when idle: the first byte goes straight into the shift register */
    for (int i = 1; i < n; i++) {
        while (!(SPI1->SR & SPI_SR_TXE)) { }         /* the TX buffer is free again... */
        SPI1->DR = tx[i];                            /* ...so queue byte i behind byte i - 1 */
        while (!(SPI1->SR & SPI_SR_RXNE)) { }        /* byte i - 1 has come in */
        rx[i - 1] = (uint8_t)SPI1->DR;               /* read it before byte i completes, or OVR */
    }
    while (!(SPI1->SR & SPI_SR_RXNE)) { }
    rx[n - 1] = (uint8_t)SPI1->DR;
}

/* the end of every transfer (RM0008 25.3.8): TXE = 1, then BSY = 0, before CS or a latch changes */
static void spi_wait_done(void) {
    while (!(SPI1->SR & SPI_SR_TXE)) { }
    while (SPI1->SR & SPI_SR_BSY) { }
}

static uint8_t tx[64], rx[64];

static int check(void) {                             /* the 595 returns each byte one exchange later: rx[i] must be tx[i - 1] */
    for (int i = 1; i < 64; i++) if (rx[i] != tx[i - 1]) return 0;
    return 1;
}

int main(void) {
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_USART1EN | RCC_APB2ENR_SPI1EN;
    gpio_cfg(GPIOA, 9, GPIO_AF_PP_2MHZ);
    USART1->BRR = 69; USART1->CR1 = USART_CR1_UE | USART_CR1_TE;
    CoreDebug->DEMCR |= CoreDebug_DEMCR_TRCENA_Msk;
    DWT->CTRL |= DWT_CTRL_CYCCNTENA_Msk;

    gpio_cfg(GPIOA, 5, GPIO_AF_PP_50MHZ);            /* SCK */
    gpio_cfg(GPIOA, 7, GPIO_AF_PP_50MHZ);            /* MOSI */
    gpio_cfg(GPIOA, 6, GPIO_IN_FLOATING);            /* MISO <- the 595's QH' */
    gpio_cfg(GPIOA, 4, GPIO_OUT_PP_2MHZ);            /* latch */
    SPI1->CR1 = SPI_CR1_MSTR | SPI_CR1_SSM | SPI_CR1_SSI | SPI_CR1_SPE;   /* BR = 000: SCK = 4 MHz, 2 us per byte */

    for (int i = 0; i < 64; i++) tx[i] = (uint8_t)(i * 37 + 1);

    uint32_t t0 = DWT->CYCCNT;
    spi_simple(tx, rx, 64);
    spi_wait_done();
    uint32_t t1 = DWT->CYCCNT;
    uart_puts("one at a time: 64 bytes in "); uart_uint((t1 - t0) / 8u); uart_puts(" us, data "); uart_puts(check() ? "ok" : "WRONG"); uart_puts("\r\n");

    t0 = DWT->CYCCNT;
    spi_overlapped(tx, rx, 64);
    spi_wait_done();
    t1 = DWT->CYCCNT;
    uart_puts("overlapped:    64 bytes in "); uart_uint((t1 - t0) / 8u); uart_puts(" us, data "); uart_puts(check() ? "ok" : "WRONG"); uart_puts("\r\n");
    uart_puts("the bits alone: 128 us\r\n");

    GPIOA->BSRR = LATCH; GPIOA->BRR = LATCH;         /* show the last byte on the LEDs */
    for (;;) { }
}
```

### Line by line

1. `spi_simple()` is lesson 11.1's exchange in a loop.
2. `spi_overlapped()` writes byte 0, then for every next byte: wait TXE, write it, wait RXNE, read the previous one. The last byte is read after the loop.
3. `spi_wait_done()` waits for TXE, then BSY: the end-of-transfer rule.
4. `check()` relies on the 595: each byte returned is the byte sent one exchange before.
5. `main` sets SPI1 to 4 MHz (BR = 000), fills 64 test bytes, runs and times both versions, and latches the last byte onto the LEDs (0x1C).

## Try it

[Open in simulator](/simulator/?lesson=stm32-blue-pill-11-4)

### Step by step

1. Build and Run: both versions report "data ok"; the overlapped one is about twice as fast.
2. In the Logic Analyzer, compare SCK (PA5) in both parts: gaps between bytes in the first, almost none in the second.
3. The LED bar shows 0x1C, the last byte sent.

### Experiments

- **Skip the reads.** In `spi_overlapped()`, delete the RXNE wait and the read inside the loop: the time drops to 129 µs, the bits alone, but the data is WRONG. The RX buffer kept the first byte that arrived, and every later one was discarded: OVR.
- **Measure the gaps.** In the Logic Analyzer, measure the time from the last clock of one byte to the first clock of the next, in both versions.
- **Slower clock.** BR = 011 (500 kHz): the gap between the two versions shrinks, because the bits now take far longer than the program's work.
- **16-bit frames.** Set DFF and send the 64 bytes as 32 half-words: how much faster?

## Mistakes the simulator catches

- **Data lost to overrun.** The check reports "data WRONG": compare what came back with what the 595 should echo.
- **DR written while TXE = 0.** The byte waiting in the TX buffer is replaced and never sent: the data check fails.
- **Changing CR1 while BSY = 1.** "SPI1: BR, CPOL, CPHA or LSBFIRST changed while a frame was being sent (BSY = 1) ..."

## Check yourself

1. Why is TXE set again almost immediately after the first DR write?
2. In the overlapped loop, how long does the program have to read byte i − 1?
3. What is OVR, and why can it happen in a program that only sends?
4. Why is waiting for BSY = 0 alone not a safe end of transfer?
5. At 18 MHz, what is the time for one byte, and what does that mean for a byte-by-byte loop at 72 MHz?
6. A program writes 4 bytes back to back, waiting only for TXE, then reads DR once. Which byte does it get?

### Answers

1. The shift register is free, so the byte moves there at once and the TX buffer is empty again.
2. Until byte i finishes shifting: one byte time (2 µs at 4 MHz).
3. A byte arrived while RXNE was still 1, so it was lost. Every frame also receives, so a program that never reads DR gets OVR from the second byte on.
4. Right after a DR write the byte may still be waiting in the TX buffer and BSY may read 0; the transfer has not finished, it has not even started.
5. 8 bits / 18 MHz = 0.44 µs, about 32 CPU cycles at 72 MHz: a loop that waits, writes, waits and reads uses most of them; DMA is the comfortable answer.
6. The first byte received. On an overrun the new byte is discarded and the RX buffer keeps the old one (RM0008, the overrun condition), so bytes 2 to 4 are lost. Read after every byte.
