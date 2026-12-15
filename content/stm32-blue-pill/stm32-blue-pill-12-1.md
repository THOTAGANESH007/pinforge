---
id: stm32-blue-pill-12-1
course: stm32-blue-pill
status: published
writer: PinForge team
circuit: bar PB8 8
test: run 50ms; expect bits PB8 8 = 0x00; run 100ms; expect bits PB8 8 = 0x01; run 100ms; expect bits PB8 8 = 0x02; run 600ms; expect bits PB8 8 = 0x80; run 100ms; expect bits PB8 8 = 0x40; mark; run 1400ms; expect toggles PB15 = 2
tested: 2026-12-15
seo_title: What DMA does on the STM32F103: a second bus master that moves data without the CPU, requests, channels, and a running light made by DMA while the CPU sleeps
description: An introduction to DMA on the STM32 Blue Pill. What a DMA controller is (a second bus master), what one transfer does, how peripherals ask for transfers, the ingredients of every DMA set-up (source, destination, count, sizes, increments, direction, circular mode), what it costs the CPU, and when to use it. With a running light on 8 LEDs driven entirely by DMA1 and TIM2 while the CPU sleeps in WFI.
---
# What DMA does

## What you will build

A running light on 8 LEDs (PB8 to PB15) in which the CPU does **nothing at all**. After setting things up, it goes to sleep with `__WFI()` and never wakes up, because no interrupt is enabled. Yet the light runs back and forth for ever, one step every 100 ms.

The work is done by the DMA controller: every 100 ms, TIM2 asks it for one transfer, and it copies the next 32-bit word from a table in flash to GPIOB's BSRR register. The table holds the 14 steps of the pattern; circular mode starts it again at the end.

### What you will learn

- What a DMA controller is and what "one transfer" means.
- How a peripheral asks for a transfer (a DMA request).
- The ingredients of every DMA set-up.
- What DMA costs the CPU and the bus.
- When DMA is the right tool, and when it is not.

### Before you start

Lesson 6.2 (PSC, ARR and the update event) and lesson 9.6 (a first DMA transfer). Module 12 then goes through DMA1 in detail.

## In simple words

> The DMA controller is a helper with one simple skill: "copy a value from address A to address B, then move on". It does this when someone rings its bell, and it never gets tired.

Normally only the CPU reads and writes memory and peripheral registers. The DMA controller is a second device on the same buses that can do the same: read a word from one address and write it to another. It does not run a program; you give it a source, a destination and a count, and connect it to a "bell": a request from a peripheral (a timer update, a byte received, a conversion finished). Each ring, one copy.

Because the CPU and the DMA share the bus, the DMA occasionally makes the CPU wait a cycle or two. But the CPU no longer has to notice each event, run an interrupt handler, or poll a flag: for streams of data, that saves almost all of its time.

### Words to know

| Word | Meaning |
|---|---|
| DMA | Direct Memory Access: data moved without the CPU |
| Bus master | A device that can start reads and writes on the bus (the CPU, the DMA) |
| Transfer | One read from the source and one write to the destination |
| Request | A peripheral's signal "do a transfer for me now" |
| Channel | One of DMA1's 7 independent copy engines, each with fixed request lines |
| Circular mode | At the end of the count, start again from the beginning |

## How it works

### Two bus masters

```flow
@caption The CPU and DMA1 both reach memory and peripherals through the bus matrix; the arbiter takes turns between them
cpu[Cortex-M3 CPU] -> bm{bus matrix}
dma[DMA1: 7 channels] -> bm
bm -> flash[flash: the steps table]
bm -> sram[SRAM]
bm -> apb[APB bridges:\nGPIOB, TIM2, USART, ADC ...]
tim[TIM2 update] -> dma
```

### One transfer, step by step

1. TIM2 overflows (every 100 ms) and raises its update DMA request, because DIER.UDE is set.
2. DMA1 channel 2, which is wired to TIM2_UP, takes the bus for a moment.
3. It reads 32 bits at its memory address (CMAR + offset), writes them to its peripheral address (CPAR: GPIOB->BSRR).
4. It moves the memory address on by 4 (MINC, 32-bit), counts CNDTR down by one, and acknowledges the request.
5. When CNDTR reaches 0, circular mode reloads it (14) and the start address: the pattern repeats.

The CPU is not involved in any of it.

### The ingredients of a DMA set-up

| Question | Register | This program |
|---|---|---|
| Where from? | CMAR (memory) or CPAR (peripheral) | CMAR = the table in flash |
| Where to? | the other one | CPAR = &GPIOB->BSRR |
| Which way? | CCR.DIR | 1: memory to peripheral |
| How many? | CNDTR | 14 |
| How wide? | CCR.MSIZE, PSIZE | 32 bits on both sides |
| Step the addresses? | CCR.MINC, PINC | memory yes, peripheral no |
| When? | the peripheral's DMA enable | TIM2 DIER.UDE |
| Again at the end? | CCR.CIRC | yes |
| Tell the CPU? | CCR.TCIE, HTIE, TEIE | no interrupts at all |

### Why BSRR, and why 32 bits

Writing ODR would set all 16 pins of port B at once, including ones this program does not own. BSRR sets and clears only the pins whose bits are 1: its low half sets pins, its high half resets them (lesson 1.4). Each table entry sets the LEDs that should be on **and** resets the others, so one 32-bit write gives the complete pattern without disturbing PB0 to PB7.

### Starting the timer cleanly

PSC is preloaded: a new value only takes effect at the next update (lesson 6.2). Without the `EGR = UG` line, TIM2 first counts with PSC = 0, overflows after 12.5 µs, and that early update already triggers a transfer: the light starts one step ahead. Generating the update **before** enabling UDE loads PSC without a DMA request.

### What it costs

| Method | CPU work per step |
|---|---|
| Polling the timer's flag | the CPU checks the flag continuously |
| Update interrupt | about 30 to 50 cycles for entry, handler and exit |
| DMA | none; the DMA uses the bus for a few cycles |

Each DMA transfer takes a few bus cycles (the read and the write, plus arbitration); if the CPU wants the bus at that moment, it waits. For one transfer every 100 ms that is nothing. For a stream of a million transfers a second it is noticeable but still far cheaper than an interrupt per transfer.

### When to use DMA

| Good for DMA | Better without |
|---|---|
| streams: ADC samples, UART/SPI/I2C data, audio, display pixels | a single value now and then |
| copying blocks of memory | data that needs a decision per item |
| precise timing paced by a timer (waveforms, LED patterns) | very short transfers where set-up costs more than the copy |

## The registers, explained

### DMA1 channel 2 in this program

```bits
DMA_CCR2
11:10 MSIZE = 10 32-bit memory side
9:8 PSIZE = 10 32-bit peripheral side
7 MINC = 1 step through the table
6 PINC = 0 always BSRR
5 CIRC = 1 repeat
4 DIR = 1 memory to peripheral
0 EN = 1 channel on
```

| Register | Value | Meaning |
|---|---|---|
| RCC_AHBENR bit 0 | DMA1EN | DMA1's clock |
| DMA1_CPAR2 | 0x4001 0C10 | GPIOB->BSRR |
| DMA1_CMAR2 | address of `steps` | in flash, 0x0800 xxxx |
| DMA1_CNDTR2 | 14 | steps in the table |
| TIM2_DIER bit 8 | UDE = 1 | update DMA request |
| TIM2_PSC, ARR | 7999, 99 | 1 kHz count, 100 ms period |

## The code

```c
#include <stdint.h>
#include "stm32f1.h"

/* 8 LEDs on PB8..PB15. Each table entry is a BSRR value: the high half switches LEDs off, the low half on. */
#define ON(p)  ((uint32_t)(p) << 8)                  /* pattern bits 0..7 -> PB8..PB15, set */
#define OFF(p) ((uint32_t)(p) << 24)                 /* pattern bits 0..7 -> PB8..PB15, reset (BSRR bits 31:16) */
#define STEP(p) (ON(p) | OFF((uint8_t)~(p)))
static const uint32_t steps[14] = {
    STEP(0x01), STEP(0x02), STEP(0x04), STEP(0x08), STEP(0x10), STEP(0x20), STEP(0x40),
    STEP(0x80), STEP(0x40), STEP(0x20), STEP(0x10), STEP(0x08), STEP(0x04), STEP(0x02)
};

int main(void) {
    RCC->APB2ENR |= RCC_APB2ENR_IOPBEN;
    RCC->APB1ENR |= RCC_APB1ENR_TIM2EN;
    RCC->AHBENR |= RCC_AHBENR_DMA1EN;
    GPIOB->CRH = 0x22222222;                         /* PB8..PB15: outputs, push-pull, 2 MHz */

    /* DMA1 channel 2 = TIM2_UP (RM0008 table 78): one word from steps[] to GPIOB->BSRR at each TIM2 update */
    DMA1_Channel2->CPAR = (uint32_t)&GPIOB->BSRR;
    DMA1_Channel2->CMAR = (uint32_t)steps;
    DMA1_Channel2->CNDTR = 14;
    DMA1_Channel2->CCR = DMA_CCR_MSIZE_1 | DMA_CCR_PSIZE_1   /* 32-bit on both sides */
                       | DMA_CCR_MINC                        /* step through the table */
                       | DMA_CCR_CIRC                        /* and start again at the end */
                       | DMA_CCR_DIR                         /* memory -> peripheral */
                       | DMA_CCR_EN;

    /* TIM2: an update every 100 ms, and a DMA request (UDE) with each one */
    TIM2->PSC = 8000 - 1;                            /* 8 MHz / 8000 = 1 kHz */
    TIM2->ARR = 100 - 1;                             /* 100 ms */
    TIM2->EGR = TIM_EGR_UG;                          /* load PSC now (lesson 6.2), before UDE: this update makes no request */
    TIM2->DIER = TIM_DIER_UDE;
    TIM2->CR1 = TIM_CR1_CEN;

    for (;;) __WFI();                                /* the CPU sleeps: no interrupt is enabled, so it never wakes */
}
```

### Line by line

1. `STEP(p)` builds a BSRR word: the bits of p set those LEDs, the bits of ~p reset the others.
2. `steps[]` is `const`, so it stays in flash: DMA1 can read flash as well as SRAM.
3. Port B's high pins become outputs (CRH = 0x22222222).
4. Channel 2 gets its addresses, its count, and CCR: 32-bit sizes, MINC, CIRC, DIR, EN.
5. TIM2 is set to 100 ms, an update is generated to load PSC, then UDE connects its updates to DMA, and the counter starts.
6. The CPU sleeps for ever.

## Try it

[Open in simulator](/simulator/?lesson=stm32-blue-pill-12-1)

### Step by step

1. Build and Run: the light runs back and forth on the bar.
2. Open the CPU Registers tab: PC stays at the WFI instruction. The CPU is asleep.
3. In the Logic Analyzer, PB8 to PB15 change every 100 ms exactly.

### Experiments

- **Faster.** Set ARR = 50 − 1: the light runs twice as fast, still without the CPU.
- **Without EGR.** Delete the `EGR = UG` line: the first step appears after 12.5 µs instead of 100 ms.
- **A different pattern.** Make the table a counter (0x00 to 0xFF would need 256 entries) or a two-LED chaser.
- **Stop at the end.** Remove CIRC: the light runs once and stops; CNDTR reads 0.

## Mistakes the simulator catches

- **DMA1's clock off.** "DMA1 was written while its clock is off: set RCC->AHBENR bit 0 (DMA1EN) first." The light never moves.
- **The wrong channel.** TIM2_UP is on channel 2: channel 1 never gets its request, and nothing happens.
- **CNDTR written with the channel on.** "DMA1 channel 2: CNDTR / CPAR / CMAR were written while the channel is on (EN = 1): the write is ignored (RM0008 13.4). Clear EN first."
- **UDE not set.** The timer runs, but no request reaches DMA1: the LEDs stay off.

## Check yourself

1. What does the DMA controller do in one transfer?
2. Why is the table written to BSRR and not to ODR?
3. Which bit makes TIM2's update ask for a DMA transfer?
4. Why must PSC be loaded with an update before UDE is set?
5. What does circular mode change?
6. Name two jobs well suited to DMA and one that is not.

### Answers

1. It reads one value (8, 16 or 32 bits) from its source address and writes it to its destination address, then moves the addresses and the count on.
2. BSRR changes only the pins whose bits are 1, so PB0 to PB7 are left alone; ODR would overwrite all 16 pins.
3. DIER.UDE (bit 8).
4. Otherwise the first update comes almost at once (with PSC = 0) and already triggers a transfer.
5. When CNDTR reaches 0 it is reloaded, and so are the addresses: the transfer repeats for ever.
6. Good: ADC sample streams, UART/SPI data, LED or waveform patterns paced by a timer, memory copies. Not good: a single value now and then, or data that needs a decision for each item.
