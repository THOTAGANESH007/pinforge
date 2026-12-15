---
id: stm32-blue-pill-6-1
course: stm32-blue-pill
status: published
writer: PinForge team
circuit: bar PB12 4; bar PA4 4; bar PA0 4
test: run 5ms; run 948ms; expect bits PB12 4 = 0x9; expect bits PA4 4 = 0x6; expect bits PA0 4 = 0x9; run 1050ms; expect bits PB12 4 = 0x3; expect bits PA4 4 = 0xC; expect bits PA0 4 = 0xC
tested: 2026-12-15
seo_title: How the STM32F103 timers count: TIM1 to TIM4, the time-base unit, up, down and center-aligned counting
description: The timers of the STM32F103 on the Blue Pill. What TIM1, TIM2, TIM3 and TIM4 have in common, the time-base unit (prescaler, counter, auto-reload), counting up, down and center-aligned, where the timer clock comes from, which pins each channel uses, and three counters shown side by side on LEDs.
---
# How TIM2 to TIM4 count

## What you will build

Three timers counting side by side, each in a different way, shown on three bars of 4 LEDs:

| Timer | Counting mode | LEDs |
|---|---|---|
| TIM2 | up: 0, 1, 2 ... 16 383, then 0 again | PB12 to PB15 |
| TIM3 | down: 16 383 ... 1, 0, then 16 383 again | PA4 to PA7 |
| TIM4 | center-aligned: 0 up to 16 383 and back down to 0 | PA0 to PA3 |

Each counter advances 10 000 times a second. The LEDs show its top 4 bits, so you can watch it: the TIM2 bar counts up in binary, the TIM3 bar counts down, and the TIM4 bar climbs and then falls.

This is the first lesson of the timers module. Before using a timer to blink, measure or drive a motor, you need a clear picture of the one thing at the heart of every timer: a counter and its clock.

### What you will learn

- Which timers the Blue Pill's STM32F103 has, and what they have in common.
- The time-base unit: prescaler, counter, auto-reload register.
- The three ways to count: up, down, center-aligned.
- Where a timer's clock comes from.
- The timers' channels and their pins.
- How to start a timer correctly.

### Before you start

Lesson 3.5 (the timer clock and the ×2 rule). Lesson 4.3 used TIM2 as a stopwatch.

## In simple words

> A timer is a counter with its own clock. It counts by itself, whatever the CPU is doing, and when it reaches its limit it starts again and raises a flag.

Think of a car's odometer that you can set to roll over at any number you like. A gearbox in front of it (the **prescaler**) decides how many turns of the wheel make one click. The odometer itself (the **counter**, CNT) clicks up by one at each step. When it reaches the number you chose (the **auto-reload** value, ARR) it goes back to 0 and rings a bell (the **update event**).

Everything a timer does is built on that: an interrupt every 500 ms is "ring the bell every 500 ms"; a PWM output is "switch a pin when the odometer passes a certain number"; measuring a pulse is "write down the odometer reading when the pin changes".

### Words to know

| Word | Meaning |
|---|---|
| Time-base unit | The prescaler, the counter and the auto-reload register together |
| CK_INT | The timer's input clock: 72 MHz for TIM2 to TIM4 in our set-up |
| PSC | The prescaler: the counter steps once every PSC + 1 clocks |
| CNT | The counter itself, 16 bits |
| ARR | The auto-reload value: the top of the count |
| Update event (UEV) | The moment the counter rolls over |
| Channel | One of the four compare or capture units attached to the counter |

## How it works

### The timers of the STM32F103

| Timer | Type | Bus | Channels | Extra |
|---|---|---|---|---|
| TIM1 | advanced-control | APB2 | 4, three with complementary outputs | dead time, break input, repetition counter (lesson 7.4) |
| TIM2, TIM3, TIM4 | general-purpose | APB1 | 4 | everything in this module |
| SysTick | core timer | (core) | none | Module 4 |
| IWDG, WWDG | watchdogs | | none | Module 13 |
| RTC | real-time clock | backup domain | none | Module 13 |

All four TIMx have a 16-bit counter, a 16-bit prescaler and four channels. TIM1 adds motor-control features. The bigger STM32F103 chips also have TIM5 to TIM8; the Blue Pill's chip does not.

### The time-base unit

```flow
@caption The time-base unit of a general-purpose timer
clk[CK_INT 72 MHz] -> psc[prescaler:\ncounts 0 ... PSC]
psc -> cnt[CNT: steps once\nevery PSC + 1 clocks]
cnt -> cmp{CNT reaches\nARR?}
cmp -> uev[update event:\nCNT back to 0, UIF = 1]
uev -> cnt
cnt -> ch[channels 1-4:\ncompare / capture]
```

The prescaler is itself a small counter: it counts input clocks from 0 to PSC and gives the main counter one step each time it wraps. So:

```formula
@caption How fast the counter steps, and how long one round takes
counter clock = CK_INT / (PSC + 1) = 72 MHz / 7 200 = 10 kHz
one round (up-counting) = (ARR + 1) / counter clock = 16 384 / 10 kHz = 1.6384 s
```

Lesson 6.2 goes through PSC and ARR in detail, including why both are "plus one".

### Three ways to count

| Mode | CR1 bits | Counts | Update event | Period |
|---|---|---|---|---|
| Up | DIR = 0, CMS = 00 | 0 → ARR, then 0 | at the overflow | ARR + 1 steps |
| Down | DIR = 1, CMS = 00 | ARR → 0, then ARR | at the underflow | ARR + 1 steps |
| Center-aligned | CMS = 01, 10 or 11 | 0 → ARR → 0 | at both ends | 2 × ARR steps |

```timeline
@caption Where each counter is in its first 3.3 s (ARR = 16 383, 10 000 steps a second)
@scale 0 3.4
@unit s
@ticks 0, 1.64, 3.28
TIM2 up: 0-1.64 "0 rising to 16 383" b, 1.64-3.28 "0 rising to 16 383" b
TIM3 down: 0-1.64 "16 383 falling to 0" a, 1.64-3.28 "16 383 falling to 0" a
TIM4 center: 0-1.64 "0 rising to 16 383" b, 1.64-3.28 "falling back to 0" a
```

Up-counting is what you use most. Down-counting is the same thing mirrored. Center-aligned counting matters for PWM (lesson 7.3): the pulses it makes are centred in the period, which is what motor drives want. The three center-aligned modes (CMS = 01, 10, 11) count the same way and differ only in when the channel flags are set; and in those modes DIR is read-only: it shows which way the counter is going right now.

### Where the clock comes from

| Clock source | Set by | Counts |
|---|---|---|
| Internal clock (CK_INT) | the reset default | TIMxCLK: 72 MHz here (lesson 3.5's ×2 rule) |
| External clock mode 1 | SMCR.SMS = 111 | edges on a channel pin (TI1 or TI2) |
| External clock mode 2 | SMCR.ECE = 1 | edges on the ETR pin |
| Internal trigger | SMS + TS | another timer's output (timers can be chained) |

This module uses the internal clock. The external modes turn a timer into an event counter (count the teeth of a gear, the pulses of a flow meter).

### Channels and pins

| Timer | CH1 | CH2 | CH3 | CH4 |
|---|---|---|---|---|
| TIM1 | PA8 | PA9 | PA10 | PA11 |
| TIM2 | PA0 | PA1 | PA2 | PA3 |
| TIM3 | PA6 | PA7 | PB0 | PB1 |
| TIM4 | PB6 | PB7 | PB8 | PB9 |

These are the default pins; AFIO_MAPR can move some of them (lesson 6.4). The counter itself needs no pin: in this lesson the timers drive nothing, the CPU copies their counts to LEDs.

### Starting a timer

1. Enable its clock in RCC (APB1ENR for TIM2-4, APB2ENR for TIM1).
2. Write PSC and ARR, and the counting mode in CR1.
3. Write EGR = UG: an update event by software. It loads PSC into the real prescaler (PSC is "preloaded": a new value otherwise waits for the next update) and restarts the count: 0 for up and center-aligned, ARR for down.
4. Set CEN in CR1: the counter runs.

## The registers, explained

### TIMx_CR1

```bits
TIMx_CR1
7 ARPE = 0 ARR not buffered (lesson 6.2)
6:5 CMS = 01 center-aligned mode 1 (00: edge-aligned)
4 DIR = 1 count down (read-only in center-aligned modes)
3 OPM = 0 one-pulse mode off
0 CEN = 1 counter enabled
```

### The time-base registers

| Register | Offset | Width | This program |
|---|---|---|---|
| TIMx_CR1 | 0x00 | 10 bits | 0x01 (TIM2), 0x11 (TIM3), 0x21 (TIM4) |
| TIMx_EGR | 0x14 | write-only | UG (bit 0) |
| TIMx_CNT | 0x24 | 16 bits | the count |
| TIMx_PSC | 0x28 | 16 bits | 7 199 |
| TIMx_ARR | 0x2C | 16 bits | 16 383 (0x3FFF) |

| Timer | Base address | Clock enable |
|---|---|---|
| TIM2 | 0x4000 0000 | APB1ENR bit 0 |
| TIM3 | 0x4000 0400 | APB1ENR bit 1 |
| TIM4 | 0x4000 0800 | APB1ENR bit 2 |
| TIM1 | 0x4001 2C00 | APB2ENR bit 11 |

## The code

```c
#include <stdint.h>
#include "stm32f1.h"

static void clock_72mhz(void) {                      /* lesson 3.3 */
    RCC->CR |= RCC_CR_HSEON;
    while (!(RCC->CR & RCC_CR_HSERDY)) { }
    FLASH->ACR = FLASH_ACR_PRFTBE | 2;
    RCC->CFGR = RCC_CFGR_PPRE1_DIV2 | RCC_CFGR_ADCPRE_DIV6 | RCC_CFGR_PLLSRC | RCC_CFGR_PLLMULL9;
    RCC->CR |= RCC_CR_PLLON;
    while (!(RCC->CR & RCC_CR_PLLRDY)) { }
    RCC->CFGR |= RCC_CFGR_SW_PLL;
    while ((RCC->CFGR & RCC_CFGR_SWS_Msk) != RCC_CFGR_SWS_PLL) { }
}

static void time_base(TIM_TypeDef *t, uint32_t cr1) {   /* 10 000 counts a second, 0 to 16 383 */
    t->PSC = 7200 - 1;                               /* 72 MHz / 7 200 = 10 kHz */
    t->ARR = 0x3FFF;                                 /* the top: 16 383 */
    t->CR1 = cr1;                                    /* the counting mode (CEN still 0) */
    t->EGR = TIM_EGR_UG;                             /* load PSC and ARR, restart the count */
    t->CR1 = cr1 | TIM_CR1_CEN;                      /* go */
}

int main(void) {
    clock_72mhz();
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_IOPBEN;
    RCC->APB1ENR |= RCC_APB1ENR_TIM2EN | RCC_APB1ENR_TIM3EN | RCC_APB1ENR_TIM4EN;
    GPIOA->CRL = 0x22222222;                         /* PA0-PA7: two 4-LED bars */
    GPIOB->CRH = (GPIOB->CRH & 0x0000FFFF) | 0x22220000;   /* PB12-PB15: one 4-LED bar */

    time_base(TIM2, 0);                              /* up:       0, 1, 2 ... 16 383, 0, 1 ... */
    time_base(TIM3, TIM_CR1_DIR);                    /* down:     16 383 ... 1, 0, 16 383 ... */
    time_base(TIM4, TIM_CR1_CMS_0);                  /* center:   0 ... 16 383 ... 0 ... */

    for (;;) {                                       /* show the top 4 bits of each counter */
        uint32_t up = TIM2->CNT >> 10, down = TIM3->CNT >> 10, ctr = TIM4->CNT >> 10;
        GPIOB->ODR = (GPIOB->ODR & 0x0FFF) | (up << 12);   /* TIM2 on PB12-PB15 */
        GPIOA->ODR = (down << 4) | ctr;                    /* TIM3 on PA4-PA7, TIM4 on PA0-PA3 */
    }
}
```

### Line by line

1. `time_base()` sets up one timer: PSC for 10 kHz, ARR for a top of 16 383, the counting mode, the UG event, then CEN.
2. The mode is written into CR1 **before** UG: in down mode, UG then starts the count from ARR.
3. The three calls differ only in CR1: 0 (up), DIR (down), CMS_0 (center-aligned mode 1).
4. The main loop reads each CNT, keeps its top 4 bits (`>> 10`: 16 384 / 1 024 = 16 steps), and writes them to the bars.
5. The timers count by themselves; the loop only looks. Stop the loop with a breakpoint and the counters carry on.

## Try it

[Open in simulator](/simulator/?lesson=stm32-blue-pill-6-1)

### Step by step

1. Build and Run. The PB12-PB15 bar counts up in binary, the PA4-PA7 bar counts down, the PA0-PA3 bar counts up and then down.
2. Pause. CPU Registers: the TIM2, TIM3 and TIM4 lines show PSC 7199, ARR 16383, and three different CNT values.
3. After 0.95 s: TIM2 shows 9 (1001), TIM3 shows 6 (0110), TIM4 shows 9. After 2 s: 3, 12 and 12. Work out why from the timeline above.

### Experiments

- **A faster counter.** Set PSC to `720 - 1`: everything counts 10 times faster. Now the LEDs blur: the top bits change every 10 ms.
- **A smaller top.** Set ARR to `0x0FFF` and shift by 8 instead of 10: the same 16 steps on the LEDs, four times faster.
- **Forget UG.** Remove the EGR line. The first round runs with the prescaler still at 0 (72 MHz): the counter whizzes through its first 16 384 counts in 0.23 ms, and only from the first update on does PSC take effect. For a free-running counter you hardly notice; for a one-shot delay you would.
- **Write CNT.** In `main()`, after the three calls, write `TIM2->CNT = 8000;`. TIM2's bar jumps half-way and carries on from there.

## Mistakes the simulator catches

- **The timer's clock not enabled.** What you see: CNT stays 0, writes are ignored, and the simulator reports writes to a peripheral whose clock is off. Fix: TIM2-4 in APB1ENR, TIM1 in APB2ENR.
- **PSC or ARR above 65 535.** What you see: a warning that the register is 16 bits wide and what the value was cut to (lesson 3.5).
- **CMS changed while the counter runs.** What you see: a warning: RM0008 does not allow switching from edge-aligned to center-aligned with CEN = 1. Fix: set CMS before CEN.
- **The ×2 rule forgotten.** No warning, but everything runs twice as fast as you calculated (lesson 3.5).

## Check yourself

1. Which timers does the Blue Pill's chip have, and which bus is each on?
2. With PSC = 7 199 and a 72 MHz timer clock, how often does CNT step?
3. In down mode with ARR = 99, what does CNT do after it reaches 0?
4. How long is one period in center-aligned mode with ARR = 1 000 and a 1 MHz counter clock?
5. Why write EGR = UG before starting the counter?
6. Which pin is TIM3's channel 3?

### Answers

1. TIM1 (APB2), and TIM2, TIM3, TIM4 (APB1). Plus SysTick in the core, and the watchdogs and RTC.
2. 72 MHz / 7 200 = 10 000 times a second: every 100 µs.
3. It reloads 99 and counts down again; the underflow is an update event.
4. 2 × 1 000 steps = 2 000 µs = 2 ms.
5. PSC is preloaded: UG copies it into the real prescaler at once (otherwise the first round runs undivided), and it restarts the count from its starting value.
6. PB0.
