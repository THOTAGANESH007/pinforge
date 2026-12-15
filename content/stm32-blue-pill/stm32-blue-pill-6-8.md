---
id: stm32-blue-pill-6-8
course: stm32-blue-pill
status: published
writer: PinForge team
circuit: led PA5 green
starter: yes
test: run 50ms; expect input PA5
tested: 2026-12-15
seo_title: STM32 Blue Pill lab: blink an LED from a TIM2 update interrupt, exactly every 500 ms
description: Lab for Module 6. Make the LED on PA5 change every 500 ms exactly from TIM2's update interrupt, with SysTick off and an empty main loop: choose PSC and ARR at 8 MHz, enable the update interrupt and the NVIC, clear UIF the right way. Plan it, write it from the starter, and pass the automatic checks.
---
# Lab: blink from a timer interrupt

## What you will build

The blink of lesson 1.3 once more, but this time every part of the timing is done by a hardware timer. The LED on **PA5** must change every 500 ms, to within 0.4 ms, driven by **TIM2's update interrupt**. Two rules make sure you really use the timer:

- SysTick must stay **off**;
- the main loop stays **empty** (`for (;;);`).

The chip runs at its reset clock, 8 MHz from the HSI, so TIM2 counts at 8 MHz too (APB1 is not divided at reset, so there is no ×2 to think about).

This lab runs in PinForge's **problem mode**: the task, its three steps and its checks on the left, the starter in the editor. Fill in the three TODOs and press **Check my work**.

### What you will learn

- How to choose PSC and ARR from a clock and a period, on your own.
- How to switch on a timer's update interrupt, from the timer to the NVIC.
- How to write a correct timer handler: the right name, the flag cleared the right way.
- How the checks measure 500 ms to within 0.4 ms.
- Why a timer interrupt is a better time base than a delay loop.

### Before you start

Lessons 6.2 (PSC and ARR) and 6.3 (the update interrupt).

## In simple words

> Make TIM2 count milliseconds, let it roll over every 500 of them, and flip the LED each time it does.

At 8 MHz, dividing by 8 000 gives one count per millisecond. A round of 500 counts is 500 ms. At the end of each round, the update event sets UIF and, with DIER.UIE on, interrupts the CPU. The handler clears UIF and flips the LED. Nothing else is needed: the main loop has nothing to do.

### Words to know

| Word | Meaning |
|---|---|
| PSC | The prescaler: the counter steps every PSC + 1 clocks |
| ARR | The top of the count: a round is ARR + 1 steps |
| UIF | SR bit 0: an update happened (write 0 to clear) |
| UIE | DIER bit 0: the update raises the interrupt |
| TIM2_IRQn | IRQ 28: TIM2's line into the NVIC |

## How it works

### The numbers

```formula
@caption PSC and ARR for 500 ms at 8 MHz
PSC + 1 = 8 000 000 / 1 000 = 8 000  →  PSC = 7 999  (one count per ms)
ARR + 1 = 500 ms / 1 ms = 500  →  ARR = 499
```

Both fit in 16 bits (PSC at most 65 535, ARR at most 65 535). Other pairs work too (PSC = 799 with ARR = 4 999 gives 0.1 ms steps); the check only measures the result.

### The chain, from counter to LED

```flow
@caption Four things to switch on
clk[RCC: TIM2EN] -> tb[PSC = 7999, ARR = 499]
tb -> uie[DIER: UIE]
uie -> nvic[NVIC_EnableIRQ(TIM2_IRQn)]
nvic -> cen[CR1: CEN]
cen -> h[TIM2_IRQHandler:\nSR = ~UIF; flip PA5]
```

| Step in the problem | What to write |
|---|---|
| Clock TIM2, PSC for milliseconds | `RCC->APB1ENR \|= RCC_APB1ENR_TIM2EN;` then PSC |
| ARR for 500 ms, update interrupt on | ARR, and `TIM2->DIER = TIM_DIER_UIE;` |
| NVIC, start, handler | `NVIC_EnableIRQ(TIM2_IRQn);`, `TIM2->CR1 = TIM_CR1_CEN;`, then the handler's two lines |

### The first round

PSC is preloaded: a new value is used only from the next update event (lesson 6.2). If you start the counter without an update first, the first round runs with the prescaler still at 0: 500 counts at 8 MHz, 62.5 µs, and the LED flips almost at once. The check measures the **median** half-period, so one short first round does not fail it, but it is better to write `TIM2->EGR = TIM_EGR_UG;` before starting, and clear SR after it (UG sets UIF).

### Clearing UIF

Timer flags are cleared by writing **0**, and writing 1 leaves them alone:

```c
TIM2->SR = ~TIM_SR_UIF;     /* right: 0 to UIF, 1 (no effect) to the rest */
TIM2->SR |= TIM_SR_UIF;     /* wrong: does nothing, the handler runs again at once */
```

This is the opposite of EXTI_PR (write 1 to clear). The hint in the problem warns about it.

### What the checks measure

| Check | Passes when | Typical message when it fails |
|---|---|---|
| PA5 is an output | PA5's nibble is an output | "PA5 is not an output." |
| A timer interrupt does the work | SysTick off, DIER bit 0 on, NVIC bit 28 on | "TIM2 DIER bit 0 (update interrupt) is off." |
| The LED changes every 500 ms | the median half-period within 0.4 ms of 500 ms | "The LED changes every 501.0 ms; it should be 500 ms. The period is ARR + 1 counts." |

The 0.4 ms tolerance is tight on purpose: a PSC or ARR off by one gives 500.06 ms or 501 ms, and only the second one fails. A delay loop could never stay within it reliably.

### Why the timer keeps better time

A delay loop measures time by counting its own instructions, so anything that makes those instructions slower or faster changes the blink: a different compiler setting, flash wait states, an interrupt arriving in the middle. TIM2 counts the clock itself. Its rounds are exactly 4 000 000 clock cycles long whatever the CPU is doing, even if the handler is a few microseconds late now and then, because the next round has already started counting in hardware. The handler's lateness shifts one LED edge a little but never adds up: that is lesson 4.2's timetable, built into the timer.

## The registers, explained

| Register | Value | Meaning |
|---|---|---|
| RCC_APB1ENR | bit 0 TIM2EN | TIM2's clock |
| TIM2_PSC | 7 999 | 1 ms steps at 8 MHz |
| TIM2_ARR | 499 | 500 steps per round |
| TIM2_DIER | 0x0001 | UIE |
| TIM2_CR1 | 0x0001 | CEN |
| NVIC_ISER0 | bit 28 | TIM2_IRQn |
| SysTick CTRL | 0 | off, as the task requires |

```bits
TIM2_SR
0 UIF = 1 the update happened (write 0 to clear)
```

## The code

This is the starter. Fill in the three TODOs.

```c
#include <stdint.h>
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
```

### Line by line

1. The handler is already named `TIM2_IRQHandler`: TODO 3 is its body, two lines.
2. TODO 1 is one `gpio_cfg()` for PA5 (port A's clock is already on).
3. TODO 2 is the timer: clock, PSC, ARR, (UG and SR = 0), DIER, NVIC, CEN.
4. The main loop is `for (;;);` and stays so.

## Try it

[Open in simulator](/simulator/?problem=bp-6-8)

### Step by step

1. Open the lab and read the task, the steps and the hints.
2. Write TODO 1 and TODO 2 without the handler's body, and check. The LED check says PA5 never changed, or it changes far too often: the flag is never cleared, so the handler runs back to back.
3. Write TODO 3 and check again.
4. When all checks pass, compare with the **Solution** tab.

### Extensions

- Make it 72 MHz with lesson 3.3's `clock_72mhz()`. What do PSC and ARR become? (Careful with the ×2 rule: APB1 is now divided by 2.)
- Use TIM3 instead: which three names change?
- Blink a second LED at 3 Hz from the same interrupt, with a divider (lesson 6.3).

## Mistakes the simulator catches

- **SysTick left running.** The check says SysTick is running: use TIM2 for this one.
- **`PSC = 8000`.** The LED changes every 500.06 ms: within the tolerance, but wrong in principle. Make it 7 999.
- **`ARR = 500`.** Every 501 ms: the check fails and reminds you that the period is ARR + 1 counts.
- **UIF cleared with 1.** The handler runs continuously; the LED flips every few microseconds.
- **No NVIC.** The check says TIM2_IRQn is not enabled in the NVIC; UIF sits at 1.
- **A misspelled handler.** The first update freezes the program in `Default_Handler`.

## Check yourself

1. Why are PSC and ARR 7 999 and 499, and not 8 000 and 500?
2. What happens if UIF is never cleared?
3. Why does the first round come too early without UG?
4. At 72 MHz with APB1 / 2, what clock does TIM2 get, and what PSC gives 1 ms steps?
5. Why can a delay loop not meet the 0.4 ms tolerance reliably?
6. Name the four things that must be on for the handler to run.

### Answers

1. The prescaler divides by PSC + 1 and a round has ARR + 1 counts.
2. The request stays active, the handler is called again as soon as it returns, and the CPU does nothing else.
3. PSC is preloaded and used only after an update; until the first update the counter runs at the full 8 MHz.
4. 72 MHz (2 × 36 MHz); PSC = 71 999 does not fit, so use PSC = 7 199 (0.1 ms steps) and ARR = 4 999.
5. Its time depends on the compiler, the flash wait states and the interrupts; a timer counts the crystal's clock.
6. TIM2's clock (RCC), DIER.UIE, TIM2_IRQn in the NVIC, and CR1.CEN.
