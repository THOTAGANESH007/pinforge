---
id: stm32-blue-pill-7-7
course: stm32-blue-pill
status: published
writer: PinForge team
starter: yes
test: run 20ms; expect input PA6
tested: 2026-12-15
seo_title: STM32 Blue Pill Module 7 test: a hobby servo sweep with TIM3 PWM, 50 Hz, 1000 to 2000 us, glitch-free
description: The Module 7 test. Drive a hobby servo from PA6 (TIM3_CH1): a 50 Hz PWM with 1 us resolution, a pulse that sweeps from 1000 us to 2000 us and back in one second each way, changed once per period with CCR1 preload so no pulse is ever cut or doubled. Plan it, write it from the starter, pass the automatic checks.
---
# Module test: servo sweep

## What you will build

A hobby servo (the small SG90 kind used in robot arms and RC models) sweeping smoothly from one end to the other and back, for ever. Its signal wire is on **PA6**, which is TIM3's channel 1.

A servo is told its angle by a pulse sent every 20 ms (50 times a second): the **width** of the pulse is the angle.

| Pulse width | Angle |
|---|---|
| 1 000 µs | 0° |
| 1 500 µs | 90° (centre) |
| 2 000 µs | 180° |

The program must:

1. send a pulse every 20 ms exactly;
2. start at 1 000 µs and add 20 µs every period, up to 2 000 µs, which takes 50 periods: 1 s;
3. come back down the same way, and repeat;
4. never produce a glitch: every pulse is either the old width or the new one, never something in between or doubled.

This is the Module 7 test, in PinForge's **problem mode**. The chip runs at 8 MHz.

### What you will learn

- How a servo signal is just a slow PWM with a precise pulse width.
- How to get 1 µs resolution at 50 Hz.
- How to step a PWM's width once per period, from the update flag.
- Why preload is essential here, and what the "clean pulse" check looks for.
- How a sweep turns into a timing requirement: 20 µs per 20 ms.

### Before you start

Lessons 7.1 and 7.2. Lesson 6.2 for the update flag.

## In simple words

> A 50 Hz PWM whose high time is the angle. Make the timer count microseconds, 20 000 to a period, and the high time is just CCR1.

With PSC = 7 the timer counts at 1 MHz; with ARR = 19 999 a period is 20 000 µs; in PWM mode 1, CCR1 is directly the pulse width in microseconds. So the program only has to change CCR1: 1 000, 1 020, 1 040 ... 2 000, 1 980 ... and so on, once per period. The update flag (UIF) says when a new period has begun; with preload on, the value written then is used for the next pulse.

### Words to know

| Word | Meaning |
|---|---|
| Servo | A motor with a built-in position control, steered by pulse width |
| Frame | One 20 ms period of the servo signal |
| Pulse width | The high time of each frame: the angle |
| Sweep | Moving steadily from one end to the other |
| Glitch | A wrong pulse caused by changing CCR1 mid-period |

## How it works

### The numbers at 8 MHz

```formula
@caption The servo PWM at 8 MHz
PSC + 1 = 8  →  1 µs per count
ARR + 1 = 20 000  →  a 20 ms frame (50 Hz)
CCR1 = the pulse width in µs: 1 000 to 2 000
```

20 000 fits in 16 bits, and 1 µs steps give 1 000 steps between 0° and 180°: 0.18° per step, finer than any hobby servo can follow.

### One step per frame

```timeline
@caption Three frames of the sweep: each pulse 20 µs wider than the last (widths drawn wider than scale)
@scale 0 62
@unit ms
@ticks 0, 20, 40, 60
PA6: 0-1 "1000 us" b, 1-20 "low" a, 20-21.02 "1020" b, 21.02-40 "low" a, 40-41.04 "1040" b, 41.04-60 "low" a
CCR1 written: 0-0.5 "1020" w, 20-20.5 "1040" w, 40-40.5 "1060" w
^ 0 "UIF"
^ 20 "UIF"
^ 40 "UIF"
```

The loop:

```c
while (!(TIM3->SR & TIM_SR_UIF)) { }   /* wait for a new frame */
TIM3->SR = ~TIM_SR_UIF;                 /* clear the flag (write 0) */
pulse += step;                          /* 20 us more, or less */
if (pulse >= 2000 || pulse <= 1000) step = -step;   /* turn round at the ends */
TIM3->CCR1 = pulse;                     /* used from the next frame on (preload) */
```

50 steps of 20 µs from 1 000 to 2 000, one per 20 ms frame: 1 s up, 1 s down.

### Why preload is not optional here

The loop writes CCR1 right after the update, when the counter is near 0. Without preload, the new value would act immediately: going up from 1 000 to 1 020 in the current frame is harmless (the pulse simply ends 20 µs later), but any write that lands after the pulse has ended can make a second pulse in the same frame, and a write while a long pulse is still high, lowering CCR1 below the counter, cuts it short. With OC1PE = 1 the hardware guarantees each frame has exactly one pulse with exactly one width. The "every pulse is clean" check compares each pulse with the one before: a difference above 40 µs (twice the step) is a glitch or a jump.

### What the checks measure

| Check | Passes when | Message when it fails, for example |
|---|---|---|
| PA6 is TIM3 channel 1 | PA6 is an alternate-function output; CC1E is set | "PA6 is set to 0x4: it should be an alternate-function push-pull output (GPIO_AF_PP_2MHZ, 0xA)." |
| A pulse every 20 ms | the median frame is within 0.2 ms of 20 ms | "The pulses come every 20.00 ms..." (with the PSC and ARR to use) |
| The width goes from 1000 µs to 2000 µs | widths stay within 980 to 2 020 µs and reach both ends | "The widths only go from 1000 to 1500 µs: sweep the whole way, 1000 to 2000 µs." |
| Up in 1 s, down in 1 s | 1 000 to 2 000 µs takes 1 s ± 0.1 s, and back | "Up takes 0.50 s and down 0.50 s: 20 µs per 20 ms period gives 1 s each way." |
| Every pulse is clean | no two consecutive pulses differ by more than 40 µs | "Two pulses in a row are 1500 and 20000 µs: a jump or a glitch..." |

### Servos in the real world

A hobby servo runs from 5 V (often 4.8 to 6 V) and accepts a 3.3 V signal as high. Its motor can draw a few hundred milliamps when it moves, more when it is blocked: power it from its own 5 V supply, not from the Blue Pill's 3.3 V regulator, and join the grounds. Many servos only accept roughly 1 000 to 2 000 µs; some go further (500 to 2 500 µs for 180°). Pushing beyond its end stops makes it buzz and heat up.

## The registers, explained

| Register | Value | Meaning |
|---|---|---|
| GPIOA_CRL | PA6 nibble 0xA | alternate-function push-pull |
| TIM3_PSC | 7 | 1 MHz |
| TIM3_ARR | 19 999 | 20 ms frames |
| TIM3_CCR1 | 1 000 to 2 000 | the pulse width in µs |
| TIM3_CCMR1 | 0x0068 | PWM mode 1, OC1PE |
| TIM3_CCER | 0x0001 | CC1E |
| TIM3_EGR | UG | load everything before starting |
| TIM3_CR1 | CEN (and ARPE) | counting |

```bits
TIM3_CCMR1
6:4 OC1M = 110 PWM mode 1
3 OC1PE = 1 CCR1 preloaded: a new width starts with the next frame
```

## The code

This is the starter. Fill in the three TODOs.

```c
#include <stdint.h>
#include "stm32f1.h"

/* Servo signal on PA6 = TIM3_CH1. 50 Hz; the pulse sweeps 1000 us to 2000 us and back. 8 MHz HSI. */
int main(void) {
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN;
    RCC->APB1ENR |= RCC_APB1ENR_TIM3EN;
    /* TODO 1: PA6 alternate-function push-pull */

    /* TODO 2: TIM3: PSC for 1 us, ARR for 20 ms, CCR1 = 1000, PWM mode 1 with preload on channel 1,
               output on (CC1E), EGR = 1, counter on */

    int pulse = 1000, step = 20;
    for (;;) {
        /* TODO 3: wait for SR bit 0 (UIF), clear it; pulse += step; turn round at 2000 and 1000; CCR1 = pulse */
    }
}
```

### Line by line

1. The clocks of GPIOA and TIM3 are already on.
2. TODO 1 is one `gpio_cfg()`: PA6 alternate-function push-pull.
3. TODO 2 is the timer: PSC, ARR, CCR1 = 1 000, CCMR1 with PWM mode 1 and OC1PE, CCER, EGR = UG, CR1 = CEN.
4. `pulse` and `step` are ready; TODO 3 is the five-line loop body shown above.

## Try it

[Open in simulator](/simulator/?problem=bp-7-7)

### Step by step

1. Open the test and read the task, the steps and the hints.
2. Write TODO 1 and TODO 2 only, and check: the pin and the 20 ms checks pass; the sweep checks fail (the width stays 1 000 µs).
3. Write TODO 3 and check again.
4. If "every pulse is clean" fails, check OC1PE and that CCR1 is written once per frame, right after UIF.
5. Compare with the **Solution** tab.

### Extensions

- Make it 0° → 180° in 2 s with 10 µs steps.
- Ease in and out: bigger steps in the middle of the sweep, smaller near the ends.
- Drive a second servo on PA7 (TIM3_CH2) sweeping the opposite way: one more CCR, same timer.

## Mistakes the simulator catches

- **PSC = 8 or ARR = 20000.** Frames of 22.5 ms or 20.001 ms; the first fails the 20 ms check.
- **CCR1 changed in every loop pass instead of once per frame.** The width races to the end in microseconds: the sweep check shows it.
- **No preload.** Writes land mid-frame; the "clean" check names the two pulses that differ too much.
- **Turning round too late.** `if (pulse > 2000 || pulse < 1000)` sends one 2 020 µs pulse at the top and one 980 µs pulse at the bottom of each sweep: inside the check's 20 µs margin, but beyond the range you meant to give the servo. Fix: `>=` and `<=`, as in the hint.

## Check yourself

1. Why is CCR1 directly the pulse width in this set-up?
2. How many frames does one sweep from 1 000 to 2 000 µs take?
3. What angle does a 1 250 µs pulse give?
4. Why wait for UIF before writing CCR1?
5. What does OC1PE guarantee?
6. Why should a servo not be powered from the Blue Pill's 3.3 V pin?

### Answers

1. The timer counts 1 µs steps from the start of each frame, and PWM mode 1 keeps the pin high while CNT < CCR1.
2. (2 000 − 1 000) / 20 = 50 frames, 1 s.
3. 45°: a quarter of the way from 1 000 to 2 000 µs.
4. To change the width exactly once per frame; UIF marks the start of a new frame.
5. A new CCR1 is used only from the next update event, so every frame has one clean pulse of one width.
6. Its motor draws hundreds of milliamps (more when blocked), more than the small regulator should give, and it wants about 5 V.
