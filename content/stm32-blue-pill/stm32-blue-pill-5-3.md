---
id: stm32-blue-pill-5-3
course: stm32-blue-pill
status: published
writer: PinForge team
circuit: btn PA1; btn PB5; btn PB14; led PA5 green; led PA6 yellow; led PA7 red
test: run 5ms; press PA1; run 1ms; expect high PA5; expect low PA6; release PA1; run 1ms; expect low PA5; press PB5; run 1ms; expect high PA6; release PB5; run 1ms; expect low PA6; press PB14; run 1ms; expect high PA7; expect low PA5; release PB14; run 1ms; expect low PA7
tested: 2026-12-15
seo_title: STM32F103 EXTI and AFIO_EXTICR: an interrupt from any GPIO pin, shared EXTI IRQs and the pending register
description: How the STM32F103 turns a pin change into an interrupt. The 16 EXTI lines and the one-port-per-line rule, AFIO_EXTICR1-4, rising and falling edges, IMR and EMR, the write-1-to-clear pending register (and why |= loses events), the shared EXTI9_5 and EXTI15_10 IRQs, and the software trigger.
---
# EXTI and AFIO: an interrupt from any pin

## What you will build

A three-button panel, each button with its own interrupt. Button A on **PA1**, button B on **PB5** and button C on **PB14** each light their own LED (PA5, PA6, PA7) for exactly as long as they are held. The main loop is empty.

The three buttons were chosen to show the three kinds of EXTI interrupt on this chip: line 1 has an IRQ of its own, line 5 shares one with lines 6 to 9, and line 14 shares one with lines 10 to 15. Along the way you will meet the rule that decides which pins can have interrupts at the same time.

### What you will learn

- What the EXTI is: 19 lines, each an edge detector with a mask and a pending bit.
- The rule: line n listens to pin n of **one** port, chosen in AFIO_EXTICRx.
- Rising, falling or both edges (RTSR, FTSR).
- IMR (interrupt), EMR (event), SWIER (software trigger), PR (pending).
- Why the pending register is cleared with `=` and never with `|=`.
- How one handler serves several lines (EXTI9_5, EXTI15_10).

### Before you start

Lessons 5.1 and 5.2.

## In simple words

> The EXTI is a row of 16 doorbells, numbered 0 to 15. Bell number 5 can be wired to pin 5 of port A, or of port B, or of port C, but only to one of them at a time.

Every GPIO pin has a number (the 5 in PB5). The EXTI has one line per number. A small switch in the AFIO block, one per line, chooses which port that line listens to. So PA5 and PB5 cannot both ring bell 5. PA1 and PB5 can both ring, because they have different numbers. When you plan which pins get buttons, sensors or interrupt outputs, the pin **numbers** must be different.

Each line watches for an edge: falling (high to low), rising (low to high), or both. When the chosen edge comes and the line is unmasked, its **pending** bit is set, and the line's IRQ goes to the NVIC. The handler must clear the pending bit, or the IRQ stays on.

### Words to know

| Word | Meaning |
|---|---|
| EXTI line | One edge detector, 0 to 18 |
| AFIO_EXTICRx | Chooses the port each line 0 to 15 listens to |
| RTSR / FTSR | Rising / falling trigger selection |
| IMR | Interrupt mask: 1 lets the line interrupt |
| EMR | Event mask: 1 lets the line send an event (wakes the CPU from WFE, no handler) |
| PR | Pending register: 1 = this line's edge came; write 1 to clear |
| SWIER | Software interrupt event register: fake an edge |

## How it works

### One line, from pin to NVIC

```flow
@caption EXTI line 5: AFIO picks the port, EXTI picks the edge and the mask, PR remembers
pa[PA5] -> mux{AFIO_EXTICR2\nEXTI5 field}
pb[PB5] -> mux
pc[PC5] -> mux
mux -> edge[edge detector:\nRTSR / FTSR]
edge -> imr{IMR5}
imr -> pr[PR5 = 1]
pr -> nvic[NVIC: EXTI9_5, IRQ 23]
edge -> emr{EMR5} -> ev[event: wakes WFE]
```

### The port switch: AFIO_EXTICR1 to 4

Four registers, four bits per line, four lines per register:

| Register | Lines | Field for line n |
|---|---|---|
| AFIO_EXTICR1 (`AFIO->EXTICR[0]`) | 0 to 3 | bits 4n+3 : 4n |
| AFIO_EXTICR2 (`AFIO->EXTICR[1]`) | 4 to 7 | bits 4(n−4)+3 : 4(n−4) |
| AFIO_EXTICR3 (`AFIO->EXTICR[2]`) | 8 to 11 | ... |
| AFIO_EXTICR4 (`AFIO->EXTICR[3]`) | 12 to 15 | ... |

| Field value | Port |
|---|---|
| 0000 | A (the reset value) |
| 0001 | B |
| 0010 | C |

Two things to remember: AFIO has its own clock (`RCC_APB2ENR_AFIOEN`), and with it off, EXTICR ignores writes and every line stays on port A. Note also the C array starts at 0: `EXTICR[0]` is EXTICR**1**.

### Which pins can have interrupts together

| Pins | Possible together? | Why |
|---|---|---|
| PA1, PB5, PB14 | yes | lines 1, 5, 14 |
| PA0, PB0 | no | both need line 0 |
| PB12, PC13 | yes | lines 12, 13 |
| PB13, PC13 | no | both need line 13 |

### Edges

| RTSR bit | FTSR bit | Interrupt on |
|---|---|---|
| 0 | 1 | falling edge: a button to GND being pressed |
| 1 | 0 | rising edge: released, or a sensor output going high |
| 1 | 1 | both: the handler reads the pin to know which |

There is no "level" mode: the EXTI only sees changes. A pin that is already low when the line is enabled does not interrupt until it goes high and low again.

### IRQs: own and shared

| Lines | IRQ | Handler |
|---|---|---|
| 0, 1, 2, 3, 4 | 6, 7, 8, 9, 10 | `EXTI0_IRQHandler` ... `EXTI4_IRQHandler` |
| 5 to 9 | 23 | `EXTI9_5_IRQHandler` |
| 10 to 15 | 40 | `EXTI15_10_IRQHandler` |
| 16 (PVD), 17 (RTC alarm), 18 (USB wake-up) | 1, 41, 42 | their own peripherals' handlers |

A shared handler must look at PR to find out which line rang, and may find several. Handle every line that is set, and clear each one you handled. If lines 0 to 4 are free, put the most important signals there: an IRQ of their own, no searching.

### Clearing PR: `=` and never `|=`

PR is "write 1 to clear": writing 1 to a bit clears it, writing 0 does nothing.

```c
EXTI->PR = EXTI_PR_PR5;      /* right: clears line 5 only */
EXTI->PR |= EXTI_PR_PR5;     /* wrong: clears EVERY pending line */
```

The `|=` reads PR first. If line 14 is pending too, the read returns bit 14 as 1, and the write of that value clears line 14 as well, before its handler has run. That event is lost. With `=`, only the bit you name is written as 1. The same holds for every "write 1 to clear" register on the chip (timer status flags are the opposite: "write 0 to clear", lesson 3.5).

### The software trigger

Writing 1 to a bit of SWIER makes the line behave as if its edge had come: PR is set (if IMR allows) and the handler runs. It is handy for testing a handler without touching the hardware. The SWIER bit clears itself when you clear PR.

### Events instead of interrupts

With EMR instead of IMR, the line does not set PR and runs no handler: it sends an **event**, which only wakes a CPU sleeping in `__WFE()`. Module 13 uses it for low power.

## The registers, explained

```bits
EXTI_IMR
14 MR14 = 1 line 14 may interrupt
5 MR5 = 1 line 5 may interrupt
1 MR1 = 1 line 1 may interrupt
```

| Register | Address | This program |
|---|---|---|
| EXTI_IMR | 0x4001 0400 | bits 1, 5, 14 = 1 |
| EXTI_EMR | 0x4001 0404 | 0 |
| EXTI_RTSR | 0x4001 0408 | bits 1, 5, 14 = 1 |
| EXTI_FTSR | 0x4001 040C | bits 1, 5, 14 = 1 |
| EXTI_SWIER | 0x4001 0410 | 0 |
| EXTI_PR | 0x4001 0414 | write 1 to clear |
| AFIO_EXTICR1 | 0x4001 0008 | EXTI1 = 0000 (PA) |
| AFIO_EXTICR2 | 0x4001 000C | EXTI5 = 0001 (PB): bits 7:4 |
| AFIO_EXTICR4 | 0x4001 0014 | EXTI14 = 0001 (PB): bits 11:8 |

```bits
AFIO_EXTICR4
11:8 EXTI14 = 0001 line 14 listens to port B
```

## The code

```c
#include <stdint.h>
#include "stm32f1.h"

#define LINES (EXTI_IMR_MR1 | EXTI_IMR_MR5 | EXTI_IMR_MR14)  /* the three EXTI lines this program uses */

static void follow(GPIO_TypeDef *port, int pin, int led) {   /* LED on PAled while the button (to GND) is held */
    if (port->IDR & (1u << pin)) GPIOA->BRR = 1u << led;
    else                         GPIOA->BSRR = 1u << led;
}

void EXTI1_IRQHandler(void) {                        /* line 1 has an IRQ of its own */
    EXTI->PR = EXTI_PR_PR1;                          /* "=", never "|=": see the lesson */
    follow(GPIOA, 1, 5);
}

void EXTI9_5_IRQHandler(void) {                      /* lines 5 to 9 share this IRQ: ask PR which one it was */
    if (EXTI->PR & EXTI_PR_PR5) { EXTI->PR = EXTI_PR_PR5; follow(GPIOB, 5, 6); }
}

void EXTI15_10_IRQHandler(void) {                    /* lines 10 to 15 share this IRQ */
    if (EXTI->PR & EXTI_PR_PR14) { EXTI->PR = EXTI_PR_PR14; follow(GPIOB, 14, 7); }
}

int main(void) {
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_IOPBEN | RCC_APB2ENR_AFIOEN;
    gpio_cfg(GPIOA, 1, GPIO_IN_PULL);  GPIOA->BSRR = 1u << 1;    /* button A: PA1, pull-up */
    gpio_cfg(GPIOB, 5, GPIO_IN_PULL);  GPIOB->BSRR = 1u << 5;    /* button B: PB5 */
    gpio_cfg(GPIOB, 14, GPIO_IN_PULL); GPIOB->BSRR = 1u << 14;   /* button C: PB14 */
    for (int p = 5; p <= 7; p++) gpio_cfg(GPIOA, p, GPIO_OUT_PP_2MHZ);   /* LEDs on PA5, PA6, PA7 */

    /* AFIO: which port each line listens to (4 bits per line: 0 = port A, 1 = B, 2 = C) */
    AFIO->EXTICR[0] = (AFIO->EXTICR[0] & ~AFIO_EXTICR1_EXTI1)  | AFIO_EXTICR1_EXTI1_PA;    /* line 1  <- PA1  */
    AFIO->EXTICR[1] = (AFIO->EXTICR[1] & ~AFIO_EXTICR2_EXTI5)  | AFIO_EXTICR2_EXTI5_PB;    /* line 5  <- PB5  */
    AFIO->EXTICR[3] = (AFIO->EXTICR[3] & ~AFIO_EXTICR4_EXTI14) | AFIO_EXTICR4_EXTI14_PB;   /* line 14 <- PB14 */

    EXTI->FTSR |= LINES;                             /* press: falling edge */
    EXTI->RTSR |= LINES;                             /* release: rising edge */
    EXTI->IMR |= LINES;                              /* the three lines may interrupt */

    NVIC_EnableIRQ(EXTI1_IRQn);
    NVIC_EnableIRQ(EXTI9_5_IRQn);
    NVIC_EnableIRQ(EXTI15_10_IRQn);

    for (;;) { }
}
```

### Line by line

1. `LINES` gathers the three line bits, so the EXTI set-up is three short lines.
2. `follow()` reads the button and sets its LED: one function for all three handlers.
3. `EXTI1_IRQHandler` clears line 1 with `=` and follows button A.
4. The shared handlers test PR for their line before doing anything. In a real program, each would test every line it serves.
5. The three EXTICR lines clear the line's 4-bit field and write the port, leaving the other lines in the same register alone.
6. The edges are chosen before IMR unmasks the lines. PR can only be set while a line is unmasked, so nothing that happened during the set-up (such as the pull-ups switching on) is left pending.

## Try it

[Open in simulator](/simulator/?lesson=stm32-blue-pill-5-3)

### Step by step

1. Build and Run. Hold each button in turn: its LED is lit exactly while it is held.
2. Hold two at once: both LEDs, each from its own interrupt.
3. Logic Analyzer on PA1 and PA5: the LED follows the button within microseconds on both edges.

### Experiments

- **Two pins, one line.** Add a button on PC14 to the circuit and try to give it an interrupt too: line 14 can listen to PB14 or PC14, not both. Set EXTICR4's field to port C (`AFIO_EXTICR4_EXTI14_PC`): now PC14 rings bell 14 and button C goes deaf.
- **Forget the AFIO clock.** Remove `RCC_APB2ENR_AFIOEN`. Lines 5 and 14 stay on port A, so buttons B and C do nothing, and the simulator says why.
- **One edge only.** Remove the RTSR line. LEDs now turn on but never off: nothing runs on release.
- **Fake a press.** In `main()`, just before the loop, write `EXTI->SWIER = EXTI_SWIER_SWIER1;`. The line 1 handler runs once at start-up, reads PA1 (up), and leaves the LED off: the handler cannot tell a fake edge from a real one, which is exactly why SWIER is good for testing.

## Mistakes the simulator catches

- **EXTICR written with AFIO's clock off.** What you see: a warning; the line stays on port A. Fix: `RCC_APB2ENR_AFIOEN` before the EXTICR writes.
- **IRQ not enabled in the NVIC.** What you see: a note that the edge was caught (PR = 1) but its IRQ is not enabled. Fix: `NVIC_EnableIRQ()` for the line's IRQ, the shared one for lines 5 to 15.
- **The wrong handler name for a shared line.** What you see: line 7's edge freezes the program in `Default_Handler`, because there is no `EXTI7_IRQHandler`. Fix: `EXTI9_5_IRQHandler`.
- **PR never cleared.** What you see: the handler runs again and again; the main loop stops. Fix: write 1 to the line's PR bit.
- **`|=` on PR.** No warning (it is legal code), but an event on another line can disappear. Fix: always `EXTI->PR = bit;`.

## Check yourself

1. Can PA3 and PB3 both have interrupts? PA3 and PB4?
2. Which register and bits make line 9 listen to port C?
3. Which handler serves a falling edge on PB12?
4. Why must a shared handler read PR?
5. Line 5 and line 7 are both pending. What does `EXTI->PR |= EXTI_PR_PR5;` do?
6. A pin is low when its line is enabled with FTSR only. When does the first interrupt come?

### Answers

1. PA3 and PB3: no, both need line 3. PA3 and PB4: yes.
2. AFIO_EXTICR3 (`AFIO->EXTICR[2]`), bits 7:4 (line 9 is the second field of EXTICR3), value 0010.
3. `EXTI15_10_IRQHandler` (line 12, IRQ 40).
4. Several lines share its IRQ; only PR tells which one (or ones) caused it.
5. It reads PR (bits 5 and 7 set) and writes it back: both lines are cleared, and line 7's event is lost.
6. Only after the pin goes high and then falls again: the EXTI reacts to edges, not levels.
