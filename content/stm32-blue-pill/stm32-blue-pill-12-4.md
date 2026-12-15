---
id: stm32-blue-pill-12-4
course: stm32-blue-pill
status: published
writer: PinForge team
circuit: pot PA0
test: analog 0 1000; run 5ms; run 320ms; expect serial "block 1 (first half) : avg 1000, min 1000, max 1000, late 0\r\nblock 2 (second half): avg 1000"; analog 0 3000; run 210ms; expect serial "block 4 (second half): avg 2500, min 1000, max 3000, late 0"; expect serial "block 5 (first half) : avg 3000"
tested: 2026-12-15
seo_title: STM32F103 DMA circular mode and half-transfer interrupts: double buffering (ping-pong) a continuous ADC stream paced by TIM3, with a check for late processing
description: Continuous data streams with DMA1 on the STM32 Blue Pill. Circular mode reloads the channel for ever; the half-transfer and transfer-complete interrupts split one buffer into two halves, so the CPU processes one half while DMA fills the other (double buffering). A 1 kHz ADC stream paced by TIM3 is averaged in blocks of 100 samples, and the program detects when its processing is too slow.
---
# Circular mode and half-transfer

## What you will build

A data logger that never stops sampling. TIM3 triggers an ADC conversion every millisecond, DMA puts each result in a 200-sample buffer, round and round for ever, and every 100 ms the program summarises the last 100 samples:

```text
block 1 (first half) : avg 1000, min 1000, max 1000, late 0
block 2 (second half): avg 1000, min 1000, max 1000, late 0
block 3 (first half) : avg 1000, min 1000, max 1000, late 0
block 4 (second half): avg 2500, min 1000, max 3000, late 0
block 5 (first half) : avg 3000, min 3000, max 3000, late 0
```

Block 4 caught the moment the input changed: 25 samples at 1 000 and 75 at 3 000. Not a single sample is missed, and the CPU spends almost all its time asleep.

### What you will learn

- Circular mode: a DMA transfer that never ends.
- The half-transfer (HT) and transfer-complete (TC) interrupts.
- Double buffering ("ping-pong"): processing one half while DMA fills the other.
- The time budget of the processing, and how to detect when it is exceeded.
- A complete timer → ADC → DMA chain with no CPU involvement per sample.

### Before you start

Lesson 8.5 (ADC with DMA), lesson 12.2 (flags and interrupts), lesson 6.3 (timer update).

## In simple words

> Imagine a conveyor belt with 200 slots going round in a circle. A machine drops one sample in the next slot every millisecond. A bell rings when the first 100 slots are full, and again when the second 100 are full. When it rings, you read the 100 slots that were just filled, and you have 100 ms before the machine comes round to them again.

That is double buffering with one buffer: two halves, one being written by DMA while the other is read by the program. The half-transfer interrupt says "first half ready", the transfer-complete interrupt says "second half ready", and circular mode makes the channel start again at the beginning, without the program touching it.

### Words to know

| Word | Meaning |
|---|---|
| Circular mode | CIRC = 1: at CNDTR = 0, reload CNDTR and the addresses, and go on |
| HTIF | Half transfer: CNDTR has gone below half of its start value |
| TCIF | Transfer complete: CNDTR reached 0 (and, in circular mode, was reloaded) |
| Double buffering | Writing into one buffer while the other is read |
| Time budget | How long the program may take before its half is overwritten |

## How it works

### The chain

```flow
@caption Nothing in this chain needs the CPU per sample: TIM3 starts the ADC, the ADC asks for DMA, DMA stores the result
tim[TIM3: update every 1 ms\nTRGO] -> adc[ADC1: one conversion\n(EXTSEL = 100)]
adc -> dma[DMA1 channel 1:\nDR -> buf[i], i + 1]
dma -> ht[i = 100: HTIF1\nfirst half ready]
dma -> tc[i = 200: TCIF1\nsecond half ready, i = 0 again]
```

### Ping-pong in time

```timeline
@caption DMA fills one half while the program reads the other; the program has until the DMA comes back to that half: 100 ms here
@scale 0 400
@unit ms
@ticks 0, 100, 200, 300, 400
DMA writes: 0-100 "first half" a, 100-200 "second half" b, 200-300 "first half" a, 300-400 "second half" b
program reads: 100-110 "first" a, 200-210 "second" b, 300-310 "first" a
```

At the HT interrupt (t = 100 ms) the first half is complete and DMA is already writing the second half. The program has until t = 200 ms, when DMA starts overwriting the first half again, to finish reading it. Here it needs a few milliseconds (mostly printing): plenty of margin.

### Signalling from the interrupt

The handler stays short: it clears the flag, records which half is ready in `ready`, and counts. The main loop sleeps with `__WFI()` until `ready` is set, takes a copy of it, clears it, and processes that half.

If a new half becomes ready while `ready` still holds the previous one, the main loop was too slow: one half was skipped and probably partly overwritten. The handler counts that in `late`. In a real logger, a growing `late` count says "increase the buffer, or make the processing faster".

### Choosing the buffer size

```formula
@caption The time budget of each half, and the memory it costs
time budget = HALF / sample rate = 100 / 1 000 Hz = 100 ms        memory = 2 × HALF × 2 bytes = 400 bytes
```

| Sample rate | HALF | Budget | Memory |
|---|---|---|---|
| 1 kHz | 100 | 100 ms | 400 bytes |
| 10 kHz | 100 | 10 ms | 400 bytes |
| 10 kHz | 1 000 | 100 ms | 4 KB |
| 100 kHz | 1 000 | 10 ms | 4 KB |

The Blue Pill has 20 KB of SRAM: buffers of a few kilobytes are fine, but not much more.

### Reading a half safely

While the program reads the first half, DMA writes the second half. The two never touch the same slots, so no locking is needed, as long as the program keeps to its half and its time budget. Two details make this work:

- `buf` is `volatile`: the compiler must read the samples from memory, where DMA put them, and not keep old copies in registers.
- The pointer `p` is set once to the start of the ready half; the loop only reads `p[0]` to `p[99]`.

If the processing needs longer than the budget, copy the half to a second array first (a fast memory-to-memory copy, lesson 12.3) and process the copy at leisure: the budget then only has to cover the copy.

### Why not "transfer complete" alone?

With TC only, the whole buffer would have to be processed before the first sample of the next round overwrites slot 0, which is 1 ms later at 1 kHz: an impossible budget. HT gives the program half the buffer's time. More elaborate chips have a "double buffer mode" with two separate memory addresses; on the F1, HT and TC on one circular buffer do the same job.

## The registers, explained

### DMA_CCR1

```bits
DMA_CCR1
13:12 PL = 10 high: the stream must not wait
11:10 MSIZE = 01 16-bit buffer
9:8 PSIZE = 01 16-bit ADC1->DR
7 MINC = 1 step through buf
5 CIRC = 1 for ever
4 DIR = 0 peripheral to memory
2 HTIE = 1 first half ready
1 TCIE = 1 second half ready
0 EN = 1 on
```

### The rest of the chain

| Register | Value | Meaning |
|---|---|---|
| TIM3_PSC, ARR | 7, 999 | 1 MHz count, 1 ms period |
| TIM3_CR2 | MMS = 010 | TRGO = update |
| ADC1_CR2 | EXTTRIG, EXTSEL = 100, DMA, ADON | TIM3_TRGO starts conversions, each makes a DMA request |
| ADC1_SMPR2 | SMP0 = 101 | 55.5 cycles |
| DMA1_CPAR1, CMAR1, CNDTR1 | &ADC1->DR, buf, 200 | |

## The code

```c
#include <stdint.h>
#include "stm32f1.h"

static void uart_putc(char c) { while (!(USART1->SR & USART_SR_TXE)) { } USART1->DR = (uint8_t)c; }
static void uart_puts(const char *s) { while (*s) uart_putc(*s++); }
static void uart_uint(uint32_t v) { char b[11]; int i = 0; do { b[i++] = '0' + v % 10; v /= 10; } while (v); while (i) uart_putc(b[--i]); }

#define HALF 100                                     /* samples per half: 100 ms at 1 kHz */
static volatile uint16_t buf[2 * HALF];              /* DMA writes here for ever: first half, second half, first half ... */
static volatile int ready = -1;                      /* which half is complete: 0 or 1, -1 = none waiting */
static volatile uint32_t blocks, late;

void DMA1_Channel1_IRQHandler(void) {
    uint32_t isr = DMA1->ISR;
    int half = -1;
    if (isr & DMA_ISR_HTIF1) { DMA1->IFCR = DMA_IFCR_CHTIF1; half = 0; }   /* buf[0..99] is full; DMA now fills 100..199 */
    if (isr & DMA_ISR_TCIF1) { DMA1->IFCR = DMA_IFCR_CTCIF1; half = 1; }   /* buf[100..199] is full; DMA now fills 0..99 */
    if (half >= 0) {
        if (ready >= 0) late++;                      /* the main loop has not taken the previous half yet: too slow */
        ready = half;
        blocks++;
    }
}

int main(void) {
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_USART1EN | RCC_APB2ENR_ADC1EN;
    RCC->APB1ENR |= RCC_APB1ENR_TIM3EN;
    RCC->AHBENR |= RCC_AHBENR_DMA1EN;
    gpio_cfg(GPIOA, 9, GPIO_AF_PP_2MHZ);
    USART1->BRR = 69; USART1->CR1 = USART_CR1_UE | USART_CR1_TE;
    gpio_cfg(GPIOA, 0, GPIO_ANALOG);

    /* ADC1: channel 0, started by TIM3_TRGO (EXTSEL = 100), a DMA request after each conversion */
    ADC1->CR2 = ADC_CR2_ADON;
    for (volatile int d = 0; d < 100; d++) { }       /* tSTAB */
    ADC1->CR2 |= ADC_CR2_CAL; while (ADC1->CR2 & ADC_CR2_CAL) { }
    ADC1->SMPR2 = 5u << ADC_SMPR2_SMP0_Pos;          /* 55.5 cycles */
    ADC1->SQR3 = 0;
    ADC1->CR2 |= ADC_CR2_EXTTRIG | (4u << ADC_CR2_EXTSEL_Pos) | ADC_CR2_DMA;

    /* DMA1 channel 1 = ADC1: DR -> buf, 16-bit, circular, interrupts at half and at the end */
    DMA1_Channel1->CPAR = (uint32_t)&ADC1->DR;
    DMA1_Channel1->CMAR = (uint32_t)buf;
    DMA1_Channel1->CNDTR = 2 * HALF;
    DMA1_Channel1->CCR = DMA_CCR_PL_1 | DMA_CCR_MSIZE_0 | DMA_CCR_PSIZE_0 | DMA_CCR_MINC | DMA_CCR_CIRC
                       | DMA_CCR_HTIE | DMA_CCR_TCIE | DMA_CCR_EN;
    NVIC_EnableIRQ(DMA1_Channel1_IRQn);

    /* TIM3: TRGO at every update, 1 kHz: one conversion per millisecond */
    TIM3->PSC = 8 - 1; TIM3->ARR = 1000 - 1;
    TIM3->CR2 = 2u << TIM_CR2_MMS_Pos;               /* MMS = 010: TRGO = update */
    TIM3->CR1 = TIM_CR1_CEN;

    for (;;) {
        while (ready < 0) __WFI();                   /* sleep until a half is complete */
        int h = ready; ready = -1;
        const volatile uint16_t *p = buf + h * HALF; /* this half will not be touched for the next 100 ms */
        uint32_t sum = 0, lo = 4095, hi = 0;
        for (int i = 0; i < HALF; i++) { uint32_t v = p[i]; sum += v; if (v < lo) lo = v; if (v > hi) hi = v; }
        uart_puts("block "); uart_uint(blocks); uart_puts(h ? " (second half)" : " (first half) ");
        uart_puts(": avg "); uart_uint((sum + HALF / 2) / HALF); uart_puts(", min "); uart_uint(lo);
        uart_puts(", max "); uart_uint(hi); uart_puts(", late "); uart_uint(late); uart_puts("\r\n");
    }
}
```

### Line by line

1. `buf[]` holds two halves of 100 samples; `ready`, `blocks` and `late` are shared with the interrupt, so `volatile`.
2. The handler clears HTIF1 or TCIF1, notes which half is ready, counts the blocks, and counts a "late" if the previous half was not taken.
3. The ADC is calibrated, set to channel 0 with 55.5-cycle sampling, external trigger TIM3_TRGO, and DMA requests.
4. Channel 1 runs circularly over the 200 slots with both interrupts.
5. TIM3 gives a TRGO pulse every millisecond.
6. The main loop sleeps until a half is ready, then computes its average, minimum and maximum and prints them.

## Try it

[Open in simulator](/simulator/?lesson=stm32-blue-pill-12-4)

### Step by step

1. Build and Run with the Serial Monitor open: a line every 100 ms.
2. Turn the potentiometer slowly: the block in which you moved it shows different min and max.
3. Open the CPU Registers tab: the CPU is in WFI most of the time.

### Experiments

- **Too slow.** After printing, add a busy loop of about 150 ms (`for (volatile uint32_t d = 0; d < 150000; d++) { }`): only every second block is printed (1, 3, 5, ...) and `late` grows by one each time.
- **Faster sampling.** ARR = 100 − 1 (10 kHz): the lines now come every 10 ms. How much time does the printing take, and is the budget still met?
- **A moving average.** Keep the last 10 block averages and print their mean: a smoother value.
- **No HT.** Remove HTIE and process the whole buffer at TC: compare the time budget.

## Mistakes the simulator catches

- **The ADC's DMA bit missing.** No requests: the buffer stays empty, and no interrupt ever comes.
- **EXTSEL not 100, or EXTTRIG not set.** TIM3's TRGO does not start conversions: nothing happens.
- **Flags not cleared in IFCR.** The interrupt fires again and again and the main loop never runs.
- **MMS left at 000.** TIM3 runs but produces no TRGO: no conversions.

## Check yourself

1. What happens at the end of a circular transfer?
2. When exactly does HTIF1 come for CNDTR = 200?
3. Why is the processing budget 100 ms and not 1 ms?
4. What does `late` count, and what would you change if it grows?
5. How much SRAM does a 2 × 1 000-sample buffer of 16-bit values need?
6. Why is the CPU free between interrupts?

### Answers

1. CNDTR and the addresses are reloaded with their start values, TCIF is set, and the transfers go on.
2. When CNDTR has counted down to 100: after the 100th sample.
3. The program processes one half while DMA fills the other; it has until DMA returns to its half, 100 samples later.
4. Halves that became ready before the previous one was taken: the processing is too slow. Use a bigger HALF, faster processing, or less printing.
5. 4 000 bytes.
6. The timer starts the conversions, the ADC requests the transfers and the DMA stores them; only two interrupts per buffer reach the CPU.
