---
id: stm32-blue-pill-7-1
course: stm32-blue-pill
status: published
writer: PinForge team
circuit: led PA6 green; led PA7 yellow; led PB0 red; led PB1 blue; dso PA6 PA7
test: run 5ms; mark; run 10ms; expect period PA6 1ms 0.5%; expect duty PA6 25 1; expect duty PA7 75 1; expect duty PB0 75 1; expect duty PB1 100 1
tested: 2026-12-15
seo_title: STM32 PWM mode 1 and mode 2: frequency, duty cycle, polarity, 0 % and 100 % on TIM3's four channels
description: Hardware PWM on the STM32F103 Blue Pill. What PWM is and why it dims LEDs and drives motors, PWM mode 1 (OCxM = 110) and mode 2 (111), the frequency from PSC and ARR, the duty cycle from CCRx, inverting with CCxP, and how to get exactly 0 % and 100 %. Four 1 kHz outputs from TIM3 with no CPU.
---
# PWM mode 1 and mode 2

## What you will build

Four PWM signals at 1 kHz from TIM3's four channels, each on its own LED, all made by the hardware while the CPU sleeps:

| Pin | Channel | Setting | High for |
|---|---|---|---|
| PA6 | CH1 | PWM mode 1, CCR = 250 | 25 % |
| PA7 | CH2 | PWM mode 2, CCR = 250 | 75 % |
| PB0 | CH3 | PWM mode 1, CCR = 250, output inverted | 75 % |
| PB1 | CH4 | PWM mode 1, CCR = 1 000 (above ARR) | 100 % |

The green LED glows dimly, the yellow and red brightly, the blue at full brightness. An oscilloscope on PA6 and PA7 shows the two waveforms: the same period, one the mirror of the other.

### What you will learn

- What PWM is, and why a fast on-off signal can stand for a level.
- PWM mode 1 and mode 2: how the channel compares CNT with CCR.
- The frequency from PSC and ARR, the duty cycle from CCR.
- Two ways to invert a PWM output: mode 2, or the polarity bit.
- How to get exactly 0 % and exactly 100 %.
- Why the CCR preload bit (OCxPE) is switched on.

### Before you start

Lessons 6.2 (PSC and ARR) and 6.4 (output compare).

## In simple words

> PWM switches a pin on and off so fast that whatever it drives only feels the average.

An LED switched on for 25 % of each millisecond looks about a quarter as bright: your eye cannot follow 1 000 flashes a second and averages them. A motor fed 75 % of the time turns at roughly three quarters of its speed: its rotor is too heavy to follow the switching. A heater, a fan, a loudspeaker: all respond to the average. That average is set by the **duty cycle**, the share of each period the pin is high.

On the STM32 the timer makes PWM by itself. The counter runs 0 to ARR again and again; that is the period. Each channel compares the counter with its CCR: in **PWM mode 1** the output is high while CNT is below CCR, and low after. So CCR is "how many of the ARR + 1 steps are high". **PWM mode 2** is the exact opposite.

### Words to know

| Word | Meaning |
|---|---|
| PWM | Pulse-width modulation: a level set by the share of time a pin is high |
| Period | One full on-off cycle: ARR + 1 counter steps |
| Duty cycle | High time / period, in % |
| PWM mode 1 | OCxM = 110: high while CNT < CCRx |
| PWM mode 2 | OCxM = 111: low while CNT < CCRx |
| CCxP | Output polarity: 1 inverts the pin |
| OCxPE | CCRx preload: a new duty waits for the next period |

## How it works

### Mode 1 and mode 2

```wave
@caption One period with ARR = 9 and CCR = 3 (ten steps): mode 1 high for steps 0 to 2, mode 2 the opposite
@ticks "0" 0, "CCR = 3" 3, "ARR = 9" 9
mode 1: 1110000000
mode 2: 0001111111
```

| | CNT < CCR | CNT ≥ CCR |
|---|---|---|
| PWM mode 1 | high | low |
| PWM mode 2 | low | high |

### The two formulas

```formula
@caption Frequency and duty cycle of edge-aligned PWM (counting up)
frequency = CK_INT / ((PSC + 1) × (ARR + 1)) = 72 MHz / (72 × 1 000) = 1 kHz
duty (mode 1) = CCR / (ARR + 1) = 250 / 1 000 = 25 %
```

ARR sets both the frequency and the **resolution**: with ARR + 1 = 1 000 there are 1 000 possible duty values, steps of 0.1 %. A faster PWM with the same timer clock means fewer steps:

| Frequency | PSC | ARR | Duty steps |
|---|---|---|---|
| 50 Hz (servo) | 71 | 19 999 | 20 000 |
| 1 kHz (LED) | 71 | 999 | 1 000 |
| 20 kHz (motor, silent) | 0 | 3 599 | 3 600 |
| 72 kHz | 0 | 999 | 1 000 |

20 kHz is above human hearing: motors and coils driven slower than that whine at the PWM frequency.

### Inverting: two ways

Mode 2 inverts the comparison; CCxP inverts the pin after it. CH2 (mode 2) and CH3 (mode 1 with CC3P = 1) give the same 75 % wave. The difference matters only in special cases: the comparison (OCxREF) also feeds other things (the trigger output, TIM1's complementary outputs), while CCxP only affects the pin.

### 0 % and 100 %

| Want | Mode 1 setting | Why |
|---|---|---|
| 0 % | CCR = 0 | CNT is never below 0: always low |
| 100 % | CCR > ARR (here 1 000) | CNT is always below CCR: always high |
| 99.9 % | CCR = ARR (999) | low for one step of the 1 000 |

A common surprise: CCR = ARR is **not** 100 %. The counter's last step (CNT = ARR) is not below CCR, so there is one low step each period.

### Preload: why OCxPE is on

With OCxPE = 1 a new CCR value waits in its preload register and takes effect at the next update event, the start of the next period. Without it, a new value acts at once, in the middle of a period, and can produce one odd pulse: for example, lowering CCR below the current CNT ends this pulse early, raising it above can give one pulse that is too long. Lesson 7.2 shows it. For PWM, set OCxPE (and ARPE for ARR) always.

### The GPIO side

As for output compare (lesson 6.4): each channel's pin must be an **alternate-function** output, and the channel enabled in CCER. TIM3's channels are PA6, PA7, PB0 and PB1. For an LED 2 MHz output speed is plenty; for a 20 kHz motor PWM with a MOSFET driver, a faster edge (10 or 50 MHz) is better.

## The registers, explained

### TIMx_CCMR1 for PWM

```bits
TIMx_CCMR1
14:12 OC2M = 111 channel 2: PWM mode 2
11 OC2PE = 1 CCR2 preloaded
6:4 OC1M = 110 channel 1: PWM mode 1
3 OC1PE = 1 CCR1 preloaded
1:0 CC1S = 00 channel 1 is an output
```

### This program's values

| Register | Value | Meaning |
|---|---|---|
| PSC / ARR | 71 / 999 | 1 µs steps, 1 kHz |
| CCR1-3 / CCR4 | 250 / 1 000 | 25 % / always high |
| CCMR1 | 0x7868 | CH1 PWM1 + preload, CH2 PWM2 + preload |
| CCMR2 | 0x6868 | CH3 and CH4 PWM1 + preload |
| CCER | 0x1311 | CC1E, CC2E, CC3E + CC3P, CC4E |
| CR1 | ARPE + CEN | ARR preloaded, counting |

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

#define PWM1 6u                                      /* OCxM = 110: high while CNT < CCR */
#define PWM2 7u                                      /* OCxM = 111: low while CNT < CCR */

int main(void) {
    clock_72mhz();
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_IOPBEN;
    RCC->APB1ENR |= RCC_APB1ENR_TIM3EN;
    gpio_cfg(GPIOA, 6, GPIO_AF_PP_2MHZ);             /* TIM3_CH1 */
    gpio_cfg(GPIOA, 7, GPIO_AF_PP_2MHZ);             /* TIM3_CH2 */
    gpio_cfg(GPIOB, 0, GPIO_AF_PP_2MHZ);             /* TIM3_CH3 */
    gpio_cfg(GPIOB, 1, GPIO_AF_PP_2MHZ);             /* TIM3_CH4 */

    TIM3->PSC = 72 - 1;                              /* 1 MHz: 1 us steps */
    TIM3->ARR = 1000 - 1;                            /* 1 000 steps: a 1 kHz PWM */
    TIM3->CCR1 = 250;                                /* 250 of 1 000: 25 % */
    TIM3->CCR2 = 250;
    TIM3->CCR3 = 250;
    TIM3->CCR4 = 1000;                               /* more than ARR: always high, 100 % */
    TIM3->CCMR1 = (PWM1 << TIM_CCMR1_OC1M_Pos) | TIM_CCMR1_OC1PE     /* CH1: mode 1 */
                | (PWM2 << TIM_CCMR1_OC2M_Pos) | TIM_CCMR1_OC2PE;    /* CH2: mode 2 */
    TIM3->CCMR2 = (PWM1 << TIM_CCMR2_OC3M_Pos) | TIM_CCMR2_OC3PE     /* CH3: mode 1... */
                | (PWM1 << TIM_CCMR2_OC4M_Pos) | TIM_CCMR2_OC4PE;    /* CH4: mode 1 */
    TIM3->CCER = TIM_CCER_CC1E | TIM_CCER_CC2E
               | TIM_CCER_CC3E | TIM_CCER_CC3P       /* ...with its output inverted */
               | TIM_CCER_CC4E;
    TIM3->CR1 = TIM_CR1_ARPE;
    TIM3->EGR = TIM_EGR_UG;                          /* load PSC, ARR and the four CCRs */
    TIM3->CR1 |= TIM_CR1_CEN;

    for (;;) { __WFI(); }                            /* the four PWM outputs need no CPU */
}
```

### Line by line

1. The four channel pins are alternate-function outputs.
2. PSC and ARR give a 1 kHz period of 1 000 steps.
3. The four CCRs: 250 for 25 % (or 75 % inverted), and 1 000, above ARR, for 100 %.
4. CCMR1 and CCMR2 choose the mode of each channel and switch its preload on.
5. CCER enables the four outputs and inverts channel 3.
6. UG copies all the preloaded values into the active registers before the counter starts, so the first period is already right.
7. The CPU sleeps: the outputs need nothing from it.

## Try it

[Open in simulator](/simulator/?lesson=stm32-blue-pill-7-1)

### Step by step

1. Build and Run. Four LEDs: green dim, yellow and red bright, blue fully on.
2. The oscilloscope shows PA6 (25 % high) and PA7 (75 % high), both at 1 kHz, PA7 low exactly while PA6 is high.
3. CPU Registers: the TIM3 line shows PSC 71, ARR 999 and CNT running through the period, and SR's compare flags set at each match.

### Experiments

- **CCR = ARR.** Set CCR4 = 999: the blue LED's duty drops to 99.9 %. Zoom in on PB1 with the Logic Analyzer to find the one-step dip each millisecond.
- **0 %.** CCR1 = 0: the green LED goes dark.
- **A slow PWM.** PSC = 7 199 (100 µs steps) and ARR = 9 999: 1 s periods. Now you can watch the LEDs blink instead of dim: the same PWM, too slow to average.
- **Change resolution.** ARR = 99 and CCRs of 25 and 100: the same duties at 10 kHz, with only 100 steps.

## Mistakes the simulator catches

- **The pin left as a GPIO output.** The LED stays off: the timer does not drive it. Fix: an alternate-function mode.
- **CCxE not set.** Same symptom. Fix: CCER.
- **No UG before starting.** With preload on, the first period runs with CCR = 0 and the prescaler at 0 until the first update: a short glitch at start-up. Fix: UG after setting everything.
- **CCR = ARR for "full on".** A tiny dip every period; for an LED invisible, for a motor driver that needs a true 100 % it is a problem. Fix: CCR > ARR.

## Check yourself

1. In PWM mode 1, when is the output high?
2. PSC = 0, ARR = 1 799, timer clock 72 MHz. What frequency, and how many duty steps?
3. Which CCR gives 40 % with ARR = 499?
4. Give two ways to get a 75 % output from CCR = 250 with ARR = 999.
5. Why is CCR = ARR not 100 %?
6. What does OCxPE change?

### Answers

1. While CNT is less than CCRx.
2. 72 MHz / 1 800 = 40 kHz, with 1 800 steps.
3. 200: 200 / 500 = 40 %.
4. PWM mode 2, or PWM mode 1 with CCxP = 1.
5. At CNT = ARR the counter is not below CCR, so the output is low for that one step.
6. A new CCR value waits for the next update event (the next period) instead of acting at once, so no period is ever cut or stretched.
