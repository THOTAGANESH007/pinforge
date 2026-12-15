---
id: stm32-blue-pill-7-2
course: stm32-blue-pill
status: published
writer: PinForge team
circuit: led PA6 green; dso PA6
test: run 5ms; run 512ms; expect duty PA6 25 1.5; run 509ms; expect duty PA6 100 1; run 1024ms; expect duty PA6 0 1
tested: 2026-12-15
seo_title: STM32 PWM duty cycle at run time: CCR updates, OCxPE preload, glitch-free changes and a gamma-corrected breathing LED
description: Change a PWM duty cycle while the timer runs on the STM32F103: writing CCRx, what preload (OCxPE) guarantees, the mid-period glitch without it, updating in the update interrupt, duty from a percentage, and a breathing LED on PA6 with gamma correction so the fade looks even to the eye.
---
# Duty cycle, CCR and preload

## What you will build

A "breathing" LED, like the sleep light of a laptop. The LED on **PA6** (TIM3_CH1) fades smoothly up to full brightness in about a second, then down to dark in another second, for ever. The PWM runs at 1 kHz; at the start of every period the update interrupt may move the duty cycle one small step.

Two details make it look right. The duty cycle is always changed at a **period boundary**, thanks to the preload, so no single period is ever cut short or doubled. And the steps follow a **gamma curve**: equal steps of duty do not look like equal steps of brightness to a human eye, so the program squares the level first.

### What you will learn

- How to change a PWM's duty cycle while it runs.
- What the CCR preload (OCxPE) guarantees, and the glitch you get without it.
- Why the update interrupt is the right place to change the duty.
- How to compute CCR from a percentage or a level, in integer arithmetic.
- Why brightness needs gamma correction, and a simple way to do it.

### Before you start

Lessons 6.3 (the update interrupt) and 7.1 (PWM modes).

## In simple words

> To change the duty cycle, write a new number into CCR. Preload makes the timer wait until the current period is finished before using it.

The channel compares CNT with CCR all the time. If CCR changes in the middle of a period, the comparison changes in the middle too, and that one period can come out wrong. With **preload** on, the number you write goes into a waiting register; the timer copies it into the one it really uses at the next update event, the instant a new period starts. Every period then has either the old duty or the new one, never a mix.

The eye adds another twist. Going from 1 % to 2 % duty doubles the light and looks like a big jump; going from 90 % to 91 % is invisible. The eye responds roughly to the logarithm of the light. Squaring the level (gamma 2) spreads the steps so they look even: small duties change slowly, large ones fast.

### Words to know

| Word | Meaning |
|---|---|
| Preload register | The CCR you write; the timer uses its copy, the "shadow" |
| Update event | Start of a period: the shadow is refreshed then |
| Glitch | One period with a wrong pulse (too short, too long or doubled) |
| Gamma correction | Bending the duty curve so brightness looks linear |
| Fade | A smooth change of brightness over time |

## How it works

### With and without preload

```timeline
@caption CCR changed from 800 to 200 while CNT is at 500 (PWM mode 1, ARR = 999)
@scale 0 2000
@unit us
@ticks 0, 500, 800, 1000, 1200, 2000
preload on: 0-800 "high (old 800)" b, 800-1000 "low" a, 1000-1200 "high (new 200)" b, 1200-2000 "low" a
preload off: 0-500 "high" b, 500-1000 "low: cut at 500" w, 1000-1200 "high" b, 1200-2000 "low" a
^ 500 "CCR1 = 200 written"
```

| CCR change during a period | Without preload | With preload |
|---|---|---|
| lower, below the current CNT | this pulse ends at once: one short pulse | this period keeps the old duty |
| higher, above CNT, after the pulse ended | the output goes high again: two pulses in one period | this period keeps the old duty |
| any | the new duty starts mid-period | the new duty starts with the next period |

For an LED a glitch is a flicker you might not notice. For a motor driver, a servo, or a switching power supply, a doubled pulse can be a real fault. So: **OCxPE = 1 for PWM, always**, and ARPE = 1 if the period may change.

### Where to write the new duty

With preload, CCR may be written at any time. The update interrupt is still a good place for changes that must follow the PWM periods (a fade with exact timing, an audio sample per period, a control loop): the new value is written right after a period starts and will be used from the next one. Here the fade advances one step every 4 periods, every 4 ms.

### From a percentage or a level to CCR

```formula
@caption CCR for a duty cycle, in integer arithmetic (PWM mode 1, ARR + 1 steps)
CCR = duty_percent × (ARR + 1) / 100 = 25 × 1 000 / 100 = 250
CCR = level² × (ARR + 1) / 255² (gamma 2 from a 0 to 255 level)
```

Multiply first, divide last, so nothing is lost to rounding, and check that the product fits in 32 bits: 255² × 1 000 = 65 025 000, fine.

| level | level / 255 | duty with gamma 2 | how it looks |
|---|---|---|---|
| 32 | 12.5 % | 1.6 % | faint glow |
| 64 | 25 % | 6.3 % | dim |
| 128 | 50 % | 25.2 % | half as bright as full, to the eye |
| 192 | 75 % | 56.7 % | bright |
| 255 | 100 % | 100 % | full |

Real LED dimmers often use gamma 2.2 to 2.8 and a lookup table; gamma 2 needs only a multiplication and is close enough.

### The fade's timing

256 levels up at 4 ms each is 1.024 s, and the same down: a breath of about 2 s. The interrupt counts periods (`ticks`), so the fade is timed by the crystal, not by a delay loop.

## The registers, explained

### TIMx_CCMR1: preload

```bits
TIMx_CCMR1
6:4 OC1M = 110 PWM mode 1
3 OC1PE = 1 CCR1 preloaded: new values wait for the update event
```

### This program's values

| Register | Value | Meaning |
|---|---|---|
| PSC / ARR | 71 / 999 | 1 kHz, 1 000 steps |
| CCR1 | 0 to 1 000, written in the handler | the duty |
| CCMR1 | 0x0068 | PWM mode 1, preload |
| CCER | CC1E | output on PA6 |
| CR1 | ARPE + CEN | |
| DIER | UIE | an interrupt per period |

## The code

```c
#include <stdint.h>
#include "stm32f1.h"

static uint32_t level, ticks;                        /* brightness 0 to 255, and periods counted */
static int32_t dir = 1;                              /* +1 getting brighter, -1 getting darker */

void TIM3_IRQHandler(void) {                         /* at the start of every PWM period (1 kHz) */
    if (TIM3->SR & TIM_SR_UIF) {
        TIM3->SR = ~TIM_SR_UIF;
        if (++ticks % 4 == 0) {                      /* every 4 ms: one step of the fade */
            if ((dir > 0 && level == 255) || (dir < 0 && level == 0)) dir = -dir;
            level += dir;
            TIM3->CCR1 = level * level * 1000u / (255u * 255u);   /* gamma 2: what the eye sees as even steps */
        }
    }
}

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

int main(void) {
    clock_72mhz();
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN;
    RCC->APB1ENR |= RCC_APB1ENR_TIM3EN;
    gpio_cfg(GPIOA, 6, GPIO_AF_PP_2MHZ);             /* TIM3_CH1: the LED */

    TIM3->PSC = 72 - 1;                              /* 1 us steps */
    TIM3->ARR = 1000 - 1;                            /* 1 kHz, 1 000 duty steps */
    TIM3->CCR1 = 0;                                  /* start dark */
    TIM3->CCMR1 = (6u << TIM_CCMR1_OC1M_Pos)         /* PWM mode 1 */
                | TIM_CCMR1_OC1PE;                   /* CCR1 preloaded: a new duty starts with the next period */
    TIM3->CCER = TIM_CCER_CC1E;
    TIM3->CR1 = TIM_CR1_ARPE;
    TIM3->EGR = TIM_EGR_UG;
    TIM3->SR = 0;
    TIM3->DIER = TIM_DIER_UIE;                       /* an interrupt at each period's start */
    NVIC_EnableIRQ(TIM3_IRQn);
    TIM3->CR1 |= TIM_CR1_CEN;

    for (;;) { __WFI(); }
}
```

### Line by line

1. `level` (0 to 255) is the brightness the program thinks in; `dir` says which way it is going.
2. The handler runs at the start of each 1 ms period. Every fourth time it moves `level` one step, turning round at 0 and 255.
3. CCR1 gets the squared level scaled to 0 to 1 000. Because of OC1PE, the value is used from the next period.
4. `main()` sets up the PWM as in lesson 7.1, plus UIE and the NVIC.
5. The CPU sleeps between interrupts.

## Try it

[Open in simulator](/simulator/?lesson=stm32-blue-pill-7-2)

### Step by step

1. Build and Run. The LED breathes: two seconds a breath.
2. The oscilloscope on PA6 shows the pulse growing and shrinking within the 1 ms period.
3. Pause at random moments and look at the TIM3 line in CPU Registers: CNT runs through the period while CCR1's value changes only every 4 ms.

### Experiments

- **No gamma.** Write `TIM3->CCR1 = level * 1000u / 255u;`. The LED seems to rush up to bright and spend most of the breath almost fully on.
- **Faster breathing.** Step every period instead of every fourth: a half-second breath.
- **Preload off.** Clear OC1PE. Nothing changes here, because the handler always writes right at the start of a period, before the old pulse would end. Now write CCR1 from the main loop instead, at random times, without preload, and look for odd pulses in the Logic Analyzer.
- **256 steps are not enough.** At very low brightness the steps are visible as little jumps (level 1 is 0.0015 %: rounded to 0). Use a 0 to 1 023 level with ARR = 9 999 for a smoother bottom end.

## Mistakes the simulator catches

- **No preload for a duty written mid-period.** No warning, but the Logic Analyzer shows a cut or doubled pulse. Fix: OCxPE = 1.
- **An integer overflow.** `level * level * 1000` with a larger level range can pass 2³²: the duty jumps. Fix: a smaller scale or 64-bit arithmetic.
- **Divide first.** `level / 255 * 1000` is 0 for every level below 255. Fix: multiply first.
- **UIF not cleared.** The handler runs back to back and the fade races. Fix: `TIM3->SR = ~TIM_SR_UIF;`.

## Check yourself

1. What does OC1PE = 1 change when you write CCR1?
2. CCR changes from 800 to 200 while CNT = 500, without preload. What happens in that period?
3. Why is the update interrupt a natural place to change the duty?
4. ARR = 999. What CCR gives 30 %?
5. Why does a fade look uneven without gamma correction?
6. What is wrong with `CCR1 = level / 255 * 1000`?

### Answers

1. The value waits in the preload register and is used from the next update event, the next period.
2. CNT (500) is already above the new CCR (200), so the output goes low at once: that pulse is 500 µs instead of 800.
3. It runs just after a period starts, so the new value is ready long before it is used, and changes can be counted in periods.
4. 300.
5. The eye's response is roughly logarithmic: equal duty steps look large at the dark end and tiny at the bright end.
6. Integer division happens first: level / 255 is 0 for every level below 255, so the LED is off until it jumps to full.
