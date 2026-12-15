---
id: stm32-blue-pill-5-6
course: stm32-blue-pill
status: published
writer: PinForge team
circuit: btn PA0; led PA5 green
starter: yes
test: run 50ms; expect input PA5
tested: 2026-12-15
seo_title: STM32 Blue Pill lab: toggle an LED from the EXTI interrupt, debounced with a quiet-time rule
description: Lab for Module 5. Each press of a bouncing button on PA0 must flip the LED on PA5 exactly once, from EXTI0_IRQHandler, with an empty main loop. A 20 ms "quiet before the edge" rule kept by SysTick rejects the bounces of both the press and the release. Plan it, write it from the starter, and pass the automatic checks.
---
# Lab: toggle the LED from an interrupt

## What you will build

A light switch made of a push-button and an interrupt. Each press of the button on **PA0** flips the LED on **PA5**: off to on, on to off. All the work is done in interrupt handlers; the main loop is empty.

The button bounces like a real one. A press makes two falling edges within a millisecond, and letting go makes one more. Each falling edge is an EXTI interrupt. Your handler must flip the LED **once per press**, and within 2 ms of it.

This lab runs in PinForge's **problem mode**: the task and its checks on the left, the starter in the editor. Fill in the four TODOs, press **Check my work**, and the simulator presses the button three times, with bounce, and checks what the LED did.

### What you will learn

- How to set up an EXTI interrupt from start to finish without help: GPIO, AFIO, EXTI, NVIC.
- A second way to debounce in interrupts: the "quiet before the edge" rule.
- How two handlers cooperate through one shared variable.
- Why this rule rejects the release bounce, which simpler rules do not.
- How the checks find bounce problems and slow reactions.

### Before you start

Lessons 5.3 (EXTI) and 5.4 (safe handlers, debouncing by masking).

## In simple words

> A falling edge is a real press only if the button had been quietly up for a while just before it. Bounces always come right after another edge, so they never pass.

Lesson 5.4 debounced by switching the EXTI line off for a while after each press. This lab uses another rule, which needs no switching at all:

- SysTick, once a millisecond, measures **how long the button has been up**: `up_ms` grows by one while PA0 reads 1, and goes back to 0 whenever it reads 0.
- The EXTI handler runs on every falling edge. It flips the LED only if `up_ms` is at least 20, and then always sets `up_ms` to 0.

A real press comes after a long time up: `up_ms` is large, the LED flips. Its bounces come less than a millisecond later: `up_ms` was just set to 0 by the first edge, so they are ignored. The release's bounce comes after the button was held down: `up_ms` has been 0 all that time, so it is ignored too.

### Words to know

| Word | Meaning |
|---|---|
| `up_ms` | Milliseconds the button has been up without a break |
| Quiet time | The 20 ms of "up" a real press needs before it |
| Falling edge | PA0 going from 1 to 0: a press, or a bounce |
| Bounce | The extra edges a switch makes as its contacts settle |
| Problem mode | PinForge's mode with a task, a starter and automatic checks |

## How it works

### The plan

```flow
@caption Two handlers, one shared variable
st[SysTick, every 1 ms] -> u{PA0 reads 1?}
u -> inc[yes: up_ms + 1]
u -> zero[no: up_ms = 0]
ex[EXTI0: every falling edge] -> clr[clear PR0]
clr -> q{up_ms >= 20?}
q -> flip[yes: flip PA5]
q -> keep[no: a bounce, ignore]
flip -> z2[up_ms = 0]
keep -> z2
```

### One press, edge by edge

```timeline
@caption The check's first press: 0.4 and 0.7 ms after it come two bounces; the release at 300 ms bounces once more
@scale 180 320
@unit ms
@ticks 200, 300
PA0: 180-200.6 "up (up_ms grows)" a, 200.6-200.8 "edges" w, 200.8-300.6 "held: up_ms = 0" b, 300.6-301.4 "bounce" w, 301.4-320 "up" a
LED: 180-200.6 "off" a, 200.6-320 "on" b
^ 200.6 "flip"
```

| Edge | `up_ms` just before | Result |
|---|---|---|
| the press (200.6 ms) | over 100 | flip, `up_ms` = 0 |
| bounce: up again at +0.4 ms | (a rising edge: no interrupt) | |
| bounce: down again at +0.7 ms | 0 | ignored |
| release bounce (falling edge at +100.5 ms) | 0: the button was held | ignored |
| next real press | over 20 again | flip |

### Why the rule beats "ignore 20 ms after a press"

A rule that only ignores edges for 20 ms **after** a press lets the release bounce through whenever the button is held for more than 20 ms, which is nearly always. The "quiet before the edge" rule asks the right question: was the button really up before this edge?

### Two handlers, one variable

`up_ms` is written by both handlers: SysTick adds to it or zeroes it, EXTI0 zeroes it. Lesson 5.5 says to look hard at that. EXTI0 only ever writes 0, and so does SysTick when PA0 reads 0; so the only conflict is SysTick's `up_ms + 1` being interrupted by EXTI0 between its read and its write: EXTI0's 0 is then overwritten by the old value plus one. Can that happen here? SysTick has priority 15 and EXTI0 priority 0, so yes, EXTI0 can interrupt SysTick. But SysTick only adds while PA0 reads 1, and EXTI0 only runs on a falling edge: the edge would have to fall in the few cycles between SysTick's read of PA0 and its write. The worst case is one bounce seen as "up for 1 ms": far below 20, still ignored. Knowing **why** a shared variable is safe is the habit to keep.

### What the checks measure

| Check | Passes when | Typical message when it fails |
|---|---|---|
| PA5 is an output | PA5's nibble is an output | "PA5 is not an output." |
| PA0 is an input with its pull-up | nibble 0x8, ODR bit 0 = 1 | "PA0 has a pull-DOWN: set ODR bit 0 to 1 for a pull-up, or the pin reads 0 with the button up." |
| The button interrupt is used | IMR bit 0 and NVIC ISER0 bit 6 | "EXTI line 0 is masked: set IMR bit 0." |
| Each press flips the LED exactly once | one LED change per press, three in all | "Press 1 changed the LED 3 times: bounces are counted too." |
| The LED flips within 2 ms of the press | each first change within 2 ms | "The LED flipped never; an interrupt should react at once." |

## The registers, explained

| Register | Write | Why |
|---|---|---|
| GPIOA_CRL | PA5 nibble 0x2, PA0 nibble 0x8 | LED output; button input with pull |
| GPIOA_ODR | bit 0 = 1 | pull-up on PA0 |
| AFIO_EXTICR1 | EXTI0 field 0000 | line 0 from port A (the reset value, but say it) |
| EXTI_FTSR | bit 0 | a press is a falling edge |
| EXTI_IMR | bit 0 | unmask line 0 |
| NVIC_ISER0 | bit 6 | EXTI0_IRQn |
| EXTI_PR | write bit 0 = 1, in the handler | clear the request |

```bits
EXTI_PR
0 PR0 = 1 written to clear the request (write 1 to clear)
```

The starter already sets SysTick to 1 ms at 8 MHz and enables the clocks of port A and AFIO.

## The code

This is the starter. Fill in the four TODOs.

```c
#include <stdint.h>
#include "stm32f1.h"

/* LED on PA5, button on PA0 = EXTI line 0 (to GND). The core runs at 8 MHz. */
static volatile uint32_t up_ms = 100;     /* how long the button has been up */

void SysTick_Handler(void) {
    /* TODO 3: up_ms + 1 while PA0 reads 1, else 0 */
}

void EXTI0_IRQHandler(void) {
    /* TODO 4: clear the flag; flip the LED if up_ms >= 20; then up_ms = 0 */
}

int main(void) {
    SysTick->LOAD = 8000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;   /* 1 ms */
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_AFIOEN;
    /* TODO 1: PA5 output; PA0 input with pull-up; EXTI line 0 from port A */
    /* TODO 2: falling edge, unmasked, interrupt enabled */
    for (;;);
}
```

### Line by line

1. `up_ms` starts at 100, so a press right after start-up counts.
2. TODO 3 (SysTick) is an `if` on PA0: plus one, or zero.
3. TODO 4 (EXTI0) is three steps in this order: clear PR0, flip if `up_ms >= 20`, set `up_ms = 0`.
4. TODO 1 is the pins and the AFIO line choice: `gpio_cfg()` twice, the pull-up, EXTICR.
5. TODO 2 is three lines: FTSR, IMR, `NVIC_EnableIRQ()`.

## Try it

[Open in simulator](/simulator/?problem=bp-5-6)

### Step by step

1. Open the lab. Read the task, the steps and the five checks.
2. Write TODO 1 and TODO 2 and press **Check my work**. The output, pull-up and interrupt checks pass; the LED checks fail.
3. Write TODO 4 without the `up_ms` test (always flip) and check: "Press 1 changed the LED 3 times". That is the bounce.
4. Write TODO 3 and the test in TODO 4, and check again.
5. When all checks pass, compare your code with the **Solution** tab.

### Extensions

- Use lesson 5.4's masking method instead and pass the same checks. Which needs fewer lines? Which uses less CPU time?
- Count presses too, and show the count on a few LEDs from the main loop.
- Make a long press (held 1 s) do something else, using `up_ms`'s twin, a `down_ms` counter.

## Mistakes the simulator catches

- **Flip on every edge.** The check says a press changed the LED several times. Fix: the `up_ms >= 20` test.
- **`up_ms` reset only when used.** The press's bounces find `up_ms` still large and flip again. Fix: set it to 0 on every edge.
- **PR cleared with 0.** The handler runs again and again: writing 0 changes nothing. Fix: `EXTI->PR = EXTI_PR_PR0`.
- **A delay in the handler to debounce.** `delay_ms()` inside EXTI0's handler waits for SysTick, which cannot run while the more urgent EXTI0 is active: the program hangs at the first press. Fix: the rule above, no waiting.

## Check yourself

1. Why does the bounce 0.7 ms after a press not flip the LED?
2. Why does the release bounce not flip it, even though it is a falling edge?
3. Why must the handler set `up_ms` to 0 even when it does not flip?
4. Why does `up_ms` start at 100 and not 0?
5. Which handler can interrupt which, and why is `up_ms` still safe?
6. The button is pressed twice, 15 ms apart (a fast double tap). What happens?

### Answers

1. The press's first edge set `up_ms` to 0, and the bounce (the falling edge 0.7 ms later) finds it at 0 or 1, far below 20.
2. While the button was held, SysTick kept `up_ms` at 0; the release bounce finds it at 0 or 1.
3. Otherwise the bounces right after a real press find the old large value and flip the LED again.
4. So that a press in the first 20 ms after start-up still counts.
5. EXTI0 (priority 0) can interrupt SysTick (priority 15). The only clash is a falling edge inside SysTick's few-cycle read-add-write, which at worst makes `up_ms` 1: still far below 20.
6. The second press comes after only about 15 ms up (less the release's bounce): below 20, so it is ignored. 20 ms is the price of rejecting bounce; a faster tapper needs a shorter quiet time and a cleaner button.
