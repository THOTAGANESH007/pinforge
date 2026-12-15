---
id: stm32-blue-pill-12-3
course: stm32-blue-pill
status: published
writer: PinForge team
test: run 5ms; run 60ms; expect serial "CPU, byte by byte:     8192 cycles"; expect serial "DMA, 8-bit items:"; expect serial "DMA, 32-bit items:"; expect serial "DMA fill, 32-bit:"; expect serial "us  ok\r\nDMA fill"
tested: 2026-12-15
seo_title: STM32F103 DMA memory to memory: MEM2MEM, copying and filling buffers, item sizes, CNDTR in items, and DMA against a CPU copy loop, measured
description: Using DMA1 to copy memory on the STM32 Blue Pill. The MEM2MEM bit (no request, full speed), which side is the source, CNDTR counted in items, 8-, 16- and 32-bit transfers, filling a buffer from a fixed source address, the transfer-complete interrupt, and measured timings against CPU byte and word loops: when a DMA copy pays off and when it does not.
---
# Memory to memory

## What you will build

A benchmark that copies the same 1 024 bytes five ways and checks every result:

```text
copying 1024 bytes at 8 MHz
CPU, byte by byte:     8192 cycles,  1024 us  ok
CPU, word by word:     2310 cycles,   288 us  ok
DMA, 8-bit items:      6198 cycles,   774 us  ok
DMA, 32-bit items:     1592 cycles,   199 us  ok
DMA fill, 32-bit:      1593 cycles,   199 us  ok
```

The numbers tell two stories. Moving 4 bytes at a time is about four times faster than 1 byte at a time, for the CPU and for DMA alike. And DMA is not magic: a word-by-word CPU loop is in the same range as a DMA copy. DMA's real gain is that **the CPU is free** during the copy.

### What you will learn

- Memory-to-memory mode (MEM2MEM): a DMA channel that needs no request.
- Which register is the source and which the destination.
- CNDTR counts items, not bytes; the item sizes MSIZE and PSIZE.
- Filling memory with a constant from a fixed source address.
- Measuring, and choosing between a CPU loop and DMA.

### Before you start

Lessons 12.1 and 12.2; lesson 4.3 for the DWT cycle counter.

## In simple words

> For copying memory there is no peripheral to ring the bell. MEM2MEM tells the channel: "don't wait for a bell, just copy, as fast as you can, until the count reaches 0".

The channel still has its two address registers. In memory-to-memory mode, CPAR (normally the peripheral) simply holds the source and CMAR the destination (with DIR = 0, the channel reads the "peripheral" side and writes the "memory" side). Both addresses step on after each item (PINC and MINC). For a fill, the source does not step: the same word is read every time.

### Words to know

| Word | Meaning |
|---|---|
| MEM2MEM | CCR bit 14: transfer without a request |
| Item | One transfer: 1, 2 or 4 bytes (MSIZE / PSIZE) |
| CNDTR | Number of items left, up to 65 535 |
| PINC / MINC | Step the source / destination after each item |
| Aligned | An address that is a multiple of the item size |
| Fill | Copying one fixed value into a whole buffer |

## How it works

### A copy

```flow
@caption Memory to memory on channel 1: the CPAR side is read, the CMAR side written, CNDTR items, no request needed
en[CCR: MEM2MEM, EN] -> rd[read item at CPAR]
rd -> wr[write it at CMAR]
wr -> step[CPAR += size, CMAR += size,\nCNDTR - 1]
step -> more{CNDTR = 0?}
more -> rd
more -> tc[TCIF1: interrupt,\nthe channel stops]
```

### Items, not bytes

| Item size | MSIZE = PSIZE | CNDTR for 1 024 bytes | Address step |
|---|---|---|---|
| 8-bit | 00 | 1 024 | 1 |
| 16-bit | 01 | 512 | 2 |
| 32-bit | 10 | 256 | 4 |

`dma_copy()` takes a size in the same code (0, 1, 2) and computes `CNDTR = bytes >> size`. Forgetting this is a classic: CNDTR = 1 024 with 32-bit items copies 4 KB and overwrites whatever lies after the buffer.

For 16- and 32-bit items, both addresses must be multiples of the size. The arrays here are declared as `uint32_t`, which the compiler aligns to 4 bytes; a `uint8_t` array may start at any address.

### Filling

A fill reads the same source over and over: PINC = 0, MINC = 1. The source is a variable holding the pattern (`static const uint32_t pattern`), and the channel writes it 256 times. This is DMA's `memset`.

### What the measurements say

| Method | Cycles | Per byte |
|---|---|---|
| CPU, bytes | 8 192 | 8 |
| CPU, words | 2 310 | 2.3 |
| DMA, 8-bit items | 6 198 | 6 |
| DMA, 32-bit items | 1 592 | 1.6 |

- **Wider is better**, for everyone: each bus access moves 4 bytes instead of 1.
- **DMA and a good CPU loop are close.** A DMA transfer is a read and a write on the bus plus arbitration; the CPU's word loop is a load, a store, an add and a branch. The simulator's DMA timing (about 5 bus cycles per item) is an estimate still to be checked against a board, but the conclusion does not depend on it.
- **DMA's gain is the CPU's freedom.** While a DMA copy runs, the CPU can compute, or sleep. For a copy started and waited for in the same line, there is little gain; for a copy that overlaps with other work, there is a lot.

The CPU waits here (`while (!dma_done)`) only to time it. Lesson 9.6 showed the CPU counting during a DMA transfer.

### Sharing the bus

While a memory-to-memory copy runs, the channel asks for the bus for every item. The CPU fetches its instructions from flash through its own path (the I-code bus), so a CPU busy with code and registers is hardly slowed. But when the CPU itself reads or writes SRAM or a peripheral, the bus matrix makes the two take turns, and each may wait a cycle. A long copy at full speed can therefore stretch a time-critical CPU loop slightly. Two ways to soften that: give the copy a low priority (PL = 00) so that peripheral channels with real-time needs go first, and split very long copies into blocks started one after another. Peripheral channels, paced by their requests, only take the bus now and then, and are rarely noticed.

### When to use a DMA copy

| Situation | Choice |
|---|---|
| a few bytes | the CPU: setting up the channel costs more than the copy |
| a large buffer while the CPU has other work | DMA |
| a frame for a display, prepared in SRAM | DMA, then a second channel to SPI |
| copying inside a time-critical interrupt | DMA started there, finished later |

## The registers, explained

### DMA_CCR1 for a 32-bit copy

```bits
DMA_CCR1
14 MEM2MEM = 1 no request: start at once
11:10 MSIZE = 10 32-bit destination
9:8 PSIZE = 10 32-bit source
7 MINC = 1 destination steps
6 PINC = 1 source steps (0 for a fill)
5 CIRC = 0 must be 0 in memory-to-memory mode
4 DIR = 0 read CPAR, write CMAR
1 TCIE = 1 interrupt at the end
0 EN = 1 start
```

| Register | Copy | Fill |
|---|---|---|
| CPAR1 | src (SRAM) | &pattern (flash) |
| CMAR1 | dst (SRAM) | dst |
| CNDTR1 | 256 | 256 |

Circular mode cannot be used with MEM2MEM (the reference manual forbids it): the channel stops when CNDTR reaches 0.

## The code

```c
#include <stdint.h>
#include "stm32f1.h"

static void uart_putc(char c) { while (!(USART1->SR & USART_SR_TXE)) { } USART1->DR = (uint8_t)c; }
static void uart_puts(const char *s) { while (*s) uart_putc(*s++); }
static void uart_uint(uint32_t v, int w) { char b[11]; int i = 0; do { b[i++] = '0' + v % 10; v /= 10; } while (v); for (int k = i; k < w; k++) uart_putc(' '); while (i) uart_putc(b[--i]); }

#define N 1024                                       /* bytes */
static uint32_t src[N / 4], dst[N / 4];              /* 32-bit arrays: word-aligned, so 32-bit transfers are allowed */

static volatile int dma_done;
void DMA1_Channel1_IRQHandler(void) {
    if (DMA1->ISR & DMA_ISR_TCIF1) { DMA1->IFCR = DMA_IFCR_CTCIF1; dma_done = 1; }
}

/* memory to memory on channel 1: no request needed, it runs flat out as soon as EN is set.
   size: 0 = 8-bit, 1 = 16-bit, 2 = 32-bit; fixed_src: read the same address every time (a fill) */
static void dma_copy(void *to, const void *from, uint32_t bytes, uint32_t size, int fixed_src) {
    DMA1_Channel1->CCR = 0;
    DMA1_Channel1->CPAR = (uint32_t)from;            /* in MEM2MEM the "peripheral" side is simply the source */
    DMA1_Channel1->CMAR = (uint32_t)to;
    DMA1_Channel1->CNDTR = bytes >> size;            /* the count is in items, not bytes */
    dma_done = 0;
    DMA1_Channel1->CCR = DMA_CCR_MEM2MEM
                       | (size << DMA_CCR_MSIZE_Pos) | (size << DMA_CCR_PSIZE_Pos)
                       | DMA_CCR_MINC | (fixed_src ? 0 : DMA_CCR_PINC)
                       | DMA_CCR_TCIE                /* DIR = 0: read the "peripheral" side, write memory */
                       | DMA_CCR_EN;
}

static int same(void) { for (int i = 0; i < N / 4; i++) if (dst[i] != src[i]) return 0; return 1; }
static void clear(void) { for (int i = 0; i < N / 4; i++) dst[i] = 0; }

static void report(const char *what, uint32_t cycles, int ok) {
    uart_puts(what); uart_uint(cycles, 7); uart_puts(" cycles, "); uart_uint(cycles / 8u, 5); uart_puts(" us"); uart_puts(ok ? "  ok\r\n" : "  WRONG\r\n");
}

int main(void) {
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_USART1EN;
    RCC->AHBENR |= RCC_AHBENR_DMA1EN;
    gpio_cfg(GPIOA, 9, GPIO_AF_PP_2MHZ);
    USART1->BRR = 69; USART1->CR1 = USART_CR1_UE | USART_CR1_TE;
    CoreDebug->DEMCR |= CoreDebug_DEMCR_TRCENA_Msk;
    DWT->CTRL |= DWT_CTRL_CYCCNTENA_Msk;
    NVIC_EnableIRQ(DMA1_Channel1_IRQn);
    for (int i = 0; i < N / 4; i++) src[i] = 0x01010101u * (uint32_t)i + 0x12345678u;

    uart_puts("copying 1024 bytes at 8 MHz\r\n");
    clear(); uint32_t t = DWT->CYCCNT;
    { const uint8_t *s = (const uint8_t *)src; uint8_t *d = (uint8_t *)dst; for (int i = 0; i < N; i++) d[i] = s[i]; }
    report("CPU, byte by byte:  ", DWT->CYCCNT - t, same());

    clear(); t = DWT->CYCCNT;
    for (int i = 0; i < N / 4; i++) dst[i] = src[i];
    report("CPU, word by word:  ", DWT->CYCCNT - t, same());

    clear(); t = DWT->CYCCNT;
    dma_copy(dst, src, N, 0, 0); while (!dma_done) { }
    report("DMA, 8-bit items:   ", DWT->CYCCNT - t, same());

    clear(); t = DWT->CYCCNT;
    dma_copy(dst, src, N, 2, 0); while (!dma_done) { }
    report("DMA, 32-bit items:  ", DWT->CYCCNT - t, same());

    static const uint32_t pattern = 0xA5A5A5A5u;     /* a fill: the same source word, again and again */
    t = DWT->CYCCNT;
    dma_copy(dst, &pattern, N, 2, 1); while (!dma_done) { }
    uint32_t c = DWT->CYCCNT - t; int ok = 1;
    for (int i = 0; i < N / 4; i++) if (dst[i] != pattern) ok = 0;
    report("DMA fill, 32-bit:   ", c, ok);
    for (;;) { }
}
```

### Line by line

1. `src` and `dst` are `uint32_t` arrays, so they are word-aligned.
2. The channel 1 interrupt clears TCIF1 and sets `dma_done`.
3. `dma_copy()` switches the channel off, writes CPAR (source), CMAR (destination) and CNDTR in items, and starts it with MEM2MEM, the sizes, the address steps and TCIE.
4. `same()` checks the copy; `clear()` empties `dst` between tests, so a test cannot pass by accident.
5. `main` fills `src`, then times the five methods with the DWT counter and prints cycles, microseconds and the check.

## Try it

[Open in simulator](/simulator/?lesson=stm32-blue-pill-12-3)

### Step by step

1. Build and Run: five lines, all "ok".
2. Change N to 4 096 (with the arrays): every time grows four times.
3. Run at 72 MHz (lesson 3.3, BRR = 625, and µs = cycles / 72): which cycle counts change, and why do the flash wait states matter for the CPU loops but not for the DMA copy from SRAM?

### Experiments

- **Work during the copy.** Replace `while (!dma_done) { }` by a counting loop, as in lesson 9.6, and print the count.
- **16-bit items.** Add a line with size 1 and compare.
- **Copy from flash.** Make the source a `const` table: DMA1 reads flash as well as SRAM.
- **The CNDTR bug.** Pass the byte count as CNDTR with 32-bit items, with a second array right after `dst`: it gets overwritten.

## Mistakes the simulator catches

- **DMA1's clock off.** "DMA1 was written while its clock is off: set RCC->AHBENR bit 0 (DMA1EN) first."
- **Addresses written with EN = 1.** "DMA1 channel 1: CNDTR / CPAR / CMAR were written while the channel is on (EN = 1): the write is ignored (RM0008 13.4). Clear EN first."
- **A source or destination where nothing answers.** TEIF1 is set and the channel stops, as on the chip; `dma_done` never comes.
- **The interrupt not enabled in the NVIC.** The copy happens, but `dma_done` is never set and the program waits for ever.

## Check yourself

1. In memory-to-memory mode, which register holds the source?
2. What CNDTR copies 600 bytes with 16-bit items?
3. How is a fill different from a copy?
4. Why are the arrays declared as `uint32_t`?
5. Why is circular mode not used here?
6. A program copies 16 bytes with DMA and waits for the end. Is that a good idea?

### Answers

1. CPAR (with DIR = 0 the channel reads the peripheral side).
2. 300.
3. The source address does not step (PINC = 0): the same value is written to every destination item.
4. 32-bit items need 4-byte-aligned addresses; `uint32_t` arrays are aligned that way.
5. The reference manual does not allow circular mode with MEM2MEM.
6. Not really: setting up the channel and waiting cost about as much as a 16-byte CPU loop, and the CPU gains nothing while it waits.
