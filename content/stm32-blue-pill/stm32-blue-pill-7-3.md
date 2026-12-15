---
id: stm32-blue-pill-7-3
course: stm32-blue-pill
status: published
writer: PinForge team
circuit: dso PA6 PB6
test: run 5ms; mark; run 10ms; expect period PA6 1ms 0.5%; expect period PB6 1ms 0.5%; expect duty PA6 25 1; expect duty PA7 50 1; expect duty PB6 25 1; expect duty PB7 50 1
tested: 2026-12-15
seo_title: STM32 center-aligned PWM: CMS modes, duty = CCR / ARR, symmetric pulses and why motor drives use it
description: Center-aligned (phase-correct) PWM on the STM32F103: the counter counts up and down, pulses are centred in the period, all channels' pulses share the same centre, the frequency halves for the same ARR, duty = CCR / ARR, the three CMS modes, two update events per period, and a side-by-side comparison with edge-aligned PWM on TIM3 and TIM4.
---
# Center-aligned PWM

## What you will build

The same PWM made two ways, side by side, so you can see the difference on an oscilloscope:

| Pins | Timer | Alignment | Duties |
|---|---|---|---|
| PA6, PA7 | TIM3 | edge-aligned (counting up) | 25 %, 50 % |
| PB6, PB7 | TIM4 | center-aligned (counting up and down) | 25 %, 50 % |

All four signals run at 1 kHz with the duties shown. On TIM3 every pulse **starts** at the beginning of the period, so the 25 % and 50 % pulses begin together and end at different times. On TIM4 every pulse is **centred** on the same moment: the 25 % pulse sits exactly in the middle of the 50 % one.

That symmetry is why motor drives, inverters and power supplies use center-aligned PWM.

### What you will learn

- How center-aligned counting makes symmetric pulses.
- Why the period is 2 × ARR steps, and the duty CCR / ARR.
- The three center-aligned modes (CMS = 01, 10, 11) and what differs between them.
- Why the update event comes twice per period.
- When to choose center-aligned PWM, and when not to.

### Before you start

Lessons 6.1 (counting modes) and 7.1 (PWM modes).

## In simple words

> In edge-aligned PWM all pulses start at the same instant. In center-aligned PWM all pulses are centred on the same instant.

Edge-aligned: the counter climbs from 0 to ARR and jumps back to 0. In PWM mode 1 the output is high from 0 until CNT reaches CCR. Every channel switches on at the jump, together, and off at its own time.

Center-aligned: the counter climbs from 0 to ARR and then climbs **down** again to 0, like a triangle. The output is high while CNT is below CCR, which happens twice: at the end of the way down and the start of the way up. The two halves join into one pulse centred on the bottom of the triangle. A bigger CCR widens the pulse on both sides at once.

### Words to know

| Word | Meaning |
|---|---|
| Edge-aligned | Counting up only; pulses start together |
| Center-aligned | Counting up and down; pulses centred together |
| Triangle | The shape of CNT over time in center-aligned mode |
| Valley / peak | CNT = 0 / CNT = ARR |
| CMS | Center-aligned mode selection, CR1 bits 6:5 |
| Phase-correct PWM | Another name for center-aligned PWM |

## How it works

### The two counters

```timeline
@caption Two periods (1 kHz): TIM3's saw-tooth against TIM4's triangle, and where the 25 % pulses sit
@scale 0 2
@unit ms
@ticks 0, 0.5, 1, 1.5, 2
TIM3 CNT: 0-1 "0 up to 999, jump to 0" w, 1-2 "0 up to 999" w
PA6 (25 %): 0-0.25 "high" b, 0.25-1 "low" a, 1-1.25 "high" b, 1.25-2 "low" a
TIM4 CNT: 0-0.5 "0 up to 500" w, 0.5-1 "500 down to 0" w, 1-1.5 "up" w, 1.5-2 "down" w
PB6 (25 %): 0-0.125 "high" b, 0.125-0.875 "low" a, 0.875-1.125 "high" b, 1.125-1.875 "low" a, 1.875-2 "high" b
```

### The formulas

```formula
@caption Center-aligned PWM: the counter's round trip is the period
period = 2 × ARR steps = 2 × 500 × 1 µs = 1 ms
duty (PWM mode 1) = CCR / ARR = 125 / 500 = 25 %
```

| | Edge-aligned | Center-aligned |
|---|---|---|
| Period | (ARR + 1) steps | 2 × ARR steps |
| Duty (mode 1) | CCR / (ARR + 1) | CCR / ARR |
| For 1 kHz at 1 MHz steps | ARR = 999 | ARR = 500 |
| Duty steps per period | ARR + 1 | ARR (each step changes the pulse on both sides) |
| 100 % (mode 1) | CCR > ARR | CCR ≥ ARR (RM0008's center-aligned figure shows CCR = ARR as always high) |
| Highest PWM frequency at 72 MHz with 1 000 duty steps | 72 kHz | 36 kHz |

So center-aligned PWM costs half the frequency for the same resolution.

### Why symmetric pulses

1. **All channels centred together.** In a three-phase motor drive, the switching of the three legs is spread over the period instead of all happening at the start. The current ripple is smaller, and the moment in the middle of the pulses (the valley) is the quietest point to measure the motor's current with the ADC.
2. **Changing the duty moves both edges.** The pulse grows symmetrically, so its centre never moves. In edge-aligned PWM the centre of the pulse shifts with the duty, which adds a small distortion in audio and motor applications.
3. **Fewer harmonics** at the PWM frequency, for the same reason.

For an LED, a heater or a simple fan, none of this matters: edge-aligned is simpler and twice as fast.

### The three center-aligned modes

| CMS | Mode | Compare flags (CCxIF) set when counting |
|---|---|---|
| 01 | center-aligned 1 | down only |
| 10 | center-aligned 2 | up only |
| 11 | center-aligned 3 | both up and down |

The PWM waveform is the same in all three. The mode only decides when a channel's interrupt or DMA request comes, which matters when software (or the ADC) must act at a particular edge.

### Two updates per period

The update event happens at the peak (overflow, CNT = ARR) **and** at the valley (underflow, CNT = 0): twice per period. Preloaded CCR values can therefore be taken at either point. With the update interrupt on, the handler runs at 2 kHz for a 1 kHz PWM. TIM1's repetition counter (lesson 7.4) can make it every second or every n-th event.

### Rules for setting it up

- Choose CMS while the counter is stopped: RM0008 does not allow switching from edge-aligned to center-aligned while CEN = 1 (the simulator warns).
- In center-aligned modes, DIR is read-only: it shows whether the counter is going up or down.
- Use preload (OCxPE, ARPE) as always.

## The registers, explained

### TIMx_CR1 in center-aligned mode

```bits
TIMx_CR1
7 ARPE = 1 ARR preloaded
6:5 CMS = 01 center-aligned mode 1
4 DIR = 0 read-only here: the current direction
0 CEN = 1 counting
```

### This program's values

| Register | TIM3 (edge) | TIM4 (center) |
|---|---|---|
| PSC | 71 | 71 |
| ARR | 999 | 500 |
| CCR1 / CCR2 | 250 / 500 | 125 / 250 |
| CCMR1 | 0x6868 | 0x6868 |
| CCER | 0x0011 | 0x0011 |
| CR1 | 0x0081 | 0x00A1 |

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

static void pwm_channels(TIM_TypeDef *t) {           /* CH1 25 %, CH2 50 %, both PWM mode 1 with preload */
    t->CCR1 = 250;
    t->CCR2 = 500;
    t->CCMR1 = (6u << TIM_CCMR1_OC1M_Pos) | TIM_CCMR1_OC1PE
             | (6u << TIM_CCMR1_OC2M_Pos) | TIM_CCMR1_OC2PE;
    t->CCER = TIM_CCER_CC1E | TIM_CCER_CC2E;
}

int main(void) {
    clock_72mhz();
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_IOPBEN;
    RCC->APB1ENR |= RCC_APB1ENR_TIM3EN | RCC_APB1ENR_TIM4EN;
    gpio_cfg(GPIOA, 6, GPIO_AF_PP_2MHZ);             /* TIM3_CH1: edge-aligned 25 % */
    gpio_cfg(GPIOA, 7, GPIO_AF_PP_2MHZ);             /* TIM3_CH2: edge-aligned 50 % */
    gpio_cfg(GPIOB, 6, GPIO_AF_PP_2MHZ);             /* TIM4_CH1: center-aligned 25 % */
    gpio_cfg(GPIOB, 7, GPIO_AF_PP_2MHZ);             /* TIM4_CH2: center-aligned 50 % */

    /* TIM3, edge-aligned: counts 0 ... 999, 0 ...: 1 000 steps = 1 kHz */
    TIM3->PSC = 72 - 1;
    TIM3->ARR = 1000 - 1;
    pwm_channels(TIM3);

    /* TIM4, center-aligned: counts 0 ... 500 ... 0: 2 x 500 steps = the same 1 kHz */
    TIM4->PSC = 72 - 1;
    TIM4->ARR = 500;                                 /* half the period: the counter goes up AND down */
    pwm_channels(TIM4);
    TIM4->CCR1 = 125;                                /* duty = CCR / ARR: 125 / 500 = 25 % */
    TIM4->CCR2 = 250;                                /* 50 % */
    TIM4->CR1 = TIM_CR1_CMS_0 | TIM_CR1_ARPE;        /* CMS = 01: center-aligned mode 1 (set before CEN) */

    TIM3->CR1 = TIM_CR1_ARPE;
    TIM3->EGR = TIM_EGR_UG;
    TIM4->EGR = TIM_EGR_UG;
    TIM3->CR1 |= TIM_CR1_CEN;
    TIM4->CR1 |= TIM_CR1_CEN;

    for (;;) { __WFI(); }
}
```

### Line by line

1. `pwm_channels()` sets channels 1 and 2 of a timer to PWM mode 1 with preload and enables their outputs.
2. TIM3 counts 0 to 999: edge-aligned, 1 kHz, CCRs 250 and 500.
3. TIM4 gets ARR = 500, half as many, because it counts up and down; its CCRs are 125 and 250 for the same duties.
4. CMS is written into TIM4's CR1 before CEN.
5. Both timers are loaded with UG and started; then the CPU sleeps.

## Try it

[Open in simulator](/simulator/?lesson=stm32-blue-pill-7-3)

### Step by step

1. Build and Run. The oscilloscope shows PA6 (TIM3, 25 %) and PB6 (TIM4, 25 %): the same duty and frequency, but PB6's pulse straddles the moment TIM4's counter passes 0, half of it before and half after.
2. Logic Analyzer on PA6, PA7, PB6, PB7: on TIM3 the 25 % and 50 % pulses start together; on TIM4 the 25 % pulse sits in the middle of the 50 % one.
3. CPU Registers: TIM4's line shows CNT going up and down, and CR1 bit 4 (DIR) changing.

### Experiments

- **Grow a pulse.** Set TIM4's CCR1 to 250, then 400: the pulse widens on both sides, its centre stays put. Do the same on TIM3: only its end moves.
- **Same ARR.** Give TIM4 ARR = 999 too: its PWM is now 500 Hz, half the frequency.
- **Switch while running.** Set CMS after CEN instead of before: the simulator warns.
- **Interrupts per period.** Enable TIM4's update interrupt and toggle a spare pin in the handler: it toggles twice per PWM period.

## Mistakes the simulator catches

- **CMS changed while the counter runs.** What you see: a warning citing RM0008. Fix: set CMS, then CEN.
- **Edge-aligned numbers in center-aligned mode.** ARR = 999 for 1 kHz gives 500 Hz; CCR = 250 gives 25 % of 999, about the right duty but at the wrong frequency. Fix: period = 2 × ARR.
- **Expecting one update per period.** A handler that counts updates as periods counts twice as fast. Fix: count the update with DIR, or use the repetition counter on TIM1.

## Check yourself

1. What shape does CNT have in center-aligned mode?
2. ARR = 1 800 at 72 MHz, PSC = 0, center-aligned. What PWM frequency?
3. Which CCR gives 40 % with that ARR?
4. Why do motor drives prefer center-aligned PWM?
5. What do CMS = 01, 10 and 11 change?
6. How many update events per period, and when?

### Answers

1. A triangle: up from 0 to ARR, then down to 0.
2. Period 2 × 1 800 = 3 600 steps of 13.9 ns = 50 µs: 20 kHz.
3. 720: 720 / 1 800 = 40 %.
4. All phases' pulses are centred together, which spreads the switching, lowers current ripple, keeps each pulse's centre fixed as the duty changes, and leaves a quiet moment at the valley for current measurement.
5. Only when the compare flags are set: on the way down, on the way up, or both. The waveform is the same.
6. Two: at the peak (CNT = ARR) and at the valley (CNT = 0).
