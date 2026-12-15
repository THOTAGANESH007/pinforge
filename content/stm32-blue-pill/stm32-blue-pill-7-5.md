---
id: stm32-blue-pill-7-5
course: stm32-blue-pill
status: published
writer: PinForge team
circuit: led PA6 green
starter: yes
test: run 20ms; expect input PA6
tested: 2026-12-15
seo_title: STM32 Blue Pill lab: dim an LED with TIM3 hardware PWM at 1 kHz and 25 % duty
description: Lab for Module 7. Dim the LED on PA6 with TIM3 channel 1 PWM: a 1 kHz signal, high 25 % of the time, made entirely by the timer at 8 MHz with an empty main loop. Choose PSC, ARR and CCR1, set PWM mode 1 and the alternate-function pin, and pass the automatic checks.
---
# Lab: dim an LED

## What you will build

A dimmed LED, the classic first PWM. The LED on **PA6** must receive a **1 kHz** square wave that is **high 25 %** of each period, made entirely by TIM3's channel 1. The main loop stays empty.

To your eye the LED shines at roughly a quarter of its brightness (a little more, because the eye is not linear: lesson 7.2). To the checks, PA6 must have a period of 1 ms and a high time of 250 µs, measured edge by edge.

The chip runs at its reset clock, 8 MHz. This lab runs in PinForge's **problem mode**: fill in the three TODOs, press **Check my work**.

### What you will learn

- How to set up a PWM output from nothing, on your own.
- How to pick PSC, ARR and CCR at a clock other than 72 MHz.
- Why the pin must be an alternate-function output.
- How the checks measure a PWM signal from its edges.
- Why PWM dims an LED without wasting power.

### Before you start

Lesson 7.1 (PWM modes 1 and 2).

## In simple words

> Count microseconds from 0 to 999, again and again. Keep the pin high while the count is below 250.

That sentence is the whole PWM. TIM3 counts at 1 MHz (8 MHz divided by 8), so a round of 1 000 counts lasts 1 ms: the 1 kHz period. In PWM mode 1, channel 1 keeps its output high while CNT is below CCR1, so with CCR1 = 250 the pin is high for the first 250 µs of each millisecond and low for the other 750.

### Words to know

| Word | Meaning |
|---|---|
| PWM mode 1 | OC1M = 110: high while CNT < CCR1 |
| Period | ARR + 1 counts |
| Duty cycle | CCR1 / (ARR + 1) |
| Alternate function | The pin is driven by a peripheral, here TIM3 |
| TIM3_CH1 | TIM3's channel 1, on PA6 |

## How it works

### The numbers at 8 MHz

```formula
@caption PSC, ARR and CCR1 for 1 kHz and 25 % at 8 MHz
PSC + 1 = 8 MHz / 1 MHz = 8  →  PSC = 7
ARR + 1 = 1 ms / 1 µs = 1 000  →  ARR = 999
CCR1 = 25 % × 1 000 = 250
```

At 8 MHz there is no ×2 rule to think about: APB1 is not divided after reset, so TIM3's clock is 8 MHz.

### What to switch on

```flow
@caption From clocks to a PWM pin
rcc[clocks: GPIOA (APB2),\nTIM3 (APB1)] -> pin[PA6: alternate-function\npush-pull]
pin -> tb[PSC = 7, ARR = 999,\nCCR1 = 250]
tb -> mode[CCMR1: OC1M = 110]
mode -> out[CCER: CC1E]
out -> go[CR1: CEN]
```

| TODO | Lines |
|---|---|
| 1 | `RCC->APB2ENR \|= RCC_APB2ENR_IOPAEN;`, `RCC->APB1ENR \|= RCC_APB1ENR_TIM3EN;`, `gpio_cfg(GPIOA, 6, GPIO_AF_PP_2MHZ);` |
| 2 | PSC, ARR, CCR1 |
| 3 | CCMR1 (OC1M = 110, and OC1PE if you like), CCER (CC1E), CR1 (CEN) |

The order matters in one way: set CEN last, once everything else is ready. Adding `TIM3->EGR = TIM_EGR_UG;` before CEN loads PSC at once (otherwise the very first period runs at 8 MHz undivided, 125 µs long); the checks skip the first edges, so it is good practice rather than required.

### Looking at it on the Logic Analyzer

Open the Logic Analyzer on PA6 after **Run**. Each millisecond starts with a rising edge (CNT went back to 0), and 250 µs later comes the falling edge (CNT reached CCR1). Measure between two rising edges: 1.000 ms. Measure from a rising to the next falling edge: 0.250 ms. Those two numbers are exactly what the checks compute, from the same edges, over the first 50 ms. If the signal looks right but a check disagrees, compare your measurement with its message: one of the two numbers will be off, and the formula above tells you which register to change.

### Why PWM, not a resistor

A resistor could dim the LED too, by turning the extra power into heat. PWM switches the LED fully on or fully off, and a fully-on or fully-off transistor (here, the pin's output driver) wastes almost nothing. That is why every dimmer, every motor controller and every switching power supply uses PWM.

### Why 1 kHz

Below about 100 Hz the eye sees the flicker. 1 kHz is comfortably above, and still slow enough for long LED wires and simple drivers. Cameras can still show stripes at 1 kHz (their rolling shutter samples the image line by line); LED lamps made for video use 20 kHz or more.

### What the checks measure

| Check | Passes when | Typical message when it fails |
|---|---|---|
| PA6 carries a 1 kHz signal | the median period of PA6's rising edges is within 2 % of 1 000 µs | "PA6 has no PWM signal. Is PA6 alternate-function, and CC1E on?" or "The period is 1250 µs; it should be 1000 µs (1 kHz)." |
| HIGH for 25 % of each period | the median high time / period is within 2 points of 25 % | "The output is HIGH 2.5 % of the time; it should be 25 %." |

The checks use the edges the timer drives onto PA6 (the same edges the Logic Analyzer shows), so a "PWM" made by toggling the pin in software would not reach 1 kHz cleanly with an empty loop.

## The registers, explained

| Register | Value | Meaning |
|---|---|---|
| RCC_APB2ENR | IOPAEN | port A |
| RCC_APB1ENR | TIM3EN | TIM3 |
| GPIOA_CRL | PA6 nibble 0xA | alternate-function push-pull, 2 MHz |
| TIM3_PSC | 7 | 1 MHz |
| TIM3_ARR | 999 | 1 ms |
| TIM3_CCR1 | 250 | 25 % |
| TIM3_CCMR1 | 0x0060 (or 0x0068 with preload) | PWM mode 1 |
| TIM3_CCER | 0x0001 | CC1E |
| TIM3_CR1 | 0x0001 | CEN |

```bits
GPIOA_CRL
27:24 PA6 = 1010 alternate-function push-pull, 2 MHz
```

## The code

This is the starter. Fill in the three TODOs.

```c
#include <stdint.h>
#include "stm32f1.h"

/* LED on PA6 = TIM3_CH1. The core runs at 8 MHz. */
int main(void) {
    /* TODO 1: clock GPIOA and TIM3; PA6 alternate-function push-pull */
    /* TODO 2: 1 MHz count (PSC), 1 kHz period (ARR), 25 % HIGH (CCR1) */
    /* TODO 3: PWM mode 1 on channel 1, output on, counter on */
    for (;;);
}
```

### Line by line

1. The starter gives only the structure: three TODOs and the empty loop.
2. TODO 1 switches on the two clocks and hands PA6 to the timer.
3. TODO 2 is three numbers from the formula above.
4. TODO 3 chooses PWM mode 1, connects channel 1 to the pin and starts the counter.

## Try it

[Open in simulator](/simulator/?problem=bp-7-5)

### Step by step

1. Open the lab and read the task, the three steps and the hints.
2. Write all three TODOs and press **Check my work**.
3. If a check fails, read its number: a period of 1 250 µs means the timer counts too slowly (PSC = 9?), a duty of 2.5 % means CCR1 was written as a percentage.
4. When both checks pass, look at the **Solution** tab.

### Extensions

- Change CCR1 to 50, 500 and 900 and watch the LED.
- Make the LED breathe (lesson 7.2) with the update interrupt.
- Move the same PWM to 72 MHz: PSC becomes 71, everything else stays.

## Mistakes the simulator catches

- **PA6 as a plain output.** No signal on PA6: the check says so. Fix: `GPIO_AF_PP_2MHZ`.
- **ARR = 1000.** A period of 1 001 µs: inside the check's 2 %, so it passes, but it is wrong in principle and the error grows with slower timers. Fix: 999.
- **CCR1 = 25.** A duty of 2.5 %: the check gives the duty it measured. Fix: 250, a share of ARR + 1, not a percentage.
- **CC1E missing.** The timer runs, the pin stays silent. Fix: CCER.
- **TIM3 enabled in APB2ENR.** TIM3 is on APB1: the bit set in APB2ENR is something else entirely, and TIM3's writes are reported as made with its clock off. Fix: APB1ENR.

## Check yourself

1. What PSC gives 1 MHz at 8 MHz, and why is it not 8?
2. What does CCR1 = 250 mean with ARR = 999?
3. Why must PA6 be an alternate-function output?
4. What would CCR1 = 1 000 give? And CCR1 = 0?
5. Why is PWM better than a series resistor for dimming?
6. The same PWM at 72 MHz with APB1 / 2: what PSC?

### Answers

1. 7: the prescaler divides by PSC + 1.
2. The pin is high while CNT is 0 to 249: 250 of 1 000 counts, 25 %.
3. As a plain output it follows ODR; only in alternate-function mode does TIM3's channel drive it.
4. 1 000 is above ARR: always high, 100 %. 0: always low, 0 %.
5. The switch is either fully on or fully off, so it wastes almost no power; a resistor turns the difference into heat.
6. TIM3 gets 2 × 36 = 72 MHz: PSC = 71.
