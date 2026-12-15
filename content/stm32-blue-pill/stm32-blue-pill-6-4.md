---
id: stm32-blue-pill-6-4
course: stm32-blue-pill
status: published
writer: PinForge team
circuit: dso PA0
test: run 5ms; mark; run 20ms; expect period PA0 2ms 0.5%; expect period PA1 2ms 0.5%; expect period PA3 0.6ms 0.5%
tested: 2026-12-15
seo_title: STM32 timer output compare: CCRx, OCxM toggle mode, CCER, alternate-function pins and moving CCR in the interrupt
description: Output compare on the STM32F103: a timer switches a pin by itself when CNT matches CCRx. The OCxM modes (frozen, active, inactive, toggle, forced, PWM), CCxE and CCxP in CCER, the pin as an alternate-function output, AFIO remaps, two phase-shifted square waves with no CPU, and any frequency by moving CCR forward in the compare interrupt.
---
# Output compare: a pin toggled by hardware

## What you will build

Three square waves made by TIM2's channels, with the CPU asleep:

| Pin | Channel | Wave | How |
|---|---|---|---|
| PA0 | TIM2_CH1 | 500 Hz (toggles every 1 ms) | toggle when CNT = 0 |
| PA1 | TIM2_CH2 | 500 Hz, 250 µs later than PA0 | toggle when CNT = 250 |
| PA3 | TIM2_CH4 | 1 667 Hz (toggles every 300 µs) | toggle at CCR4, which the interrupt moves 300 µs ahead each time |

The first two need no code at all once they are set up: the timer compares its counter with each channel's value and flips the pin by itself, to the exact counter step. The third shows how one counter can make a different frequency on each channel, with a two-line interrupt.

### What you will learn

- What a timer channel is, and the compare register CCRx.
- The output compare modes (OCxM): frozen, active, inactive, toggle, forced, PWM.
- How a channel reaches its pin: CCER (enable, polarity) and the alternate-function pin mode.
- Which pins the channels use, and AFIO remapping.
- How to shift two waves in phase.
- How to make any frequency by moving CCR forward in the compare interrupt.

### Before you start

Lessons 6.2 (PSC and ARR) and 6.3 (timer interrupts).

## In simple words

> A channel is an alarm clock attached to the timer's counter. You set the alarm time (CCRx), and choose what happens when it rings: switch the pin on, switch it off, or flip it. The timer does it on the exact count, without asking the CPU.

The counter runs 0 to 999 and starts again, one step per microsecond. Channel 1's alarm is at 0, so every millisecond, at count 0, it flips PA0: PA0 is high for 1 ms, low for 1 ms, a 500 Hz square wave. Channel 2's alarm is at 250: it flips PA1 at count 250, the same wave a quarter millisecond later.

Channel 4 is cleverer. Each time its alarm rings, its interrupt moves the alarm 300 µs later (wrapping round at 1 000, like the counter). The pin flips every 300 µs, a frequency that has nothing to do with the counter's 1 ms round.

### Words to know

| Word | Meaning |
|---|---|
| Channel | One compare/capture unit of a timer: TIM2 has four |
| CCRx | Capture/compare register x: the alarm time |
| Match | The moment CNT equals CCRx |
| OCxREF | The channel's internal output, before polarity |
| OCxM | The output compare mode: what a match does |
| CCER | Enables each channel's output and sets its polarity |
| Alternate function | A pin mode in which a peripheral, not ODR, drives the pin |

## How it works

### Inside a channel

```flow
@caption Output compare: from a match to the pin
cnt[CNT] -> cmp{CNT = CCRx?}
ccr[CCRx] -> cmp
cmp -> mode[OCxM: set, clear,\ntoggle, PWM]
mode -> ref[OCxREF]
ref -> pol{CCxP:\ninvert?}
pol -> en{CCxE:\nenabled?}
en -> pin[pin in AF mode]
cmp -> flag[CCxIF = 1,\ninterrupt if CCxIE]
```

### The modes

| OCxM | Name | At a match, OCxREF... |
|---|---|---|
| 000 | Frozen | does nothing (the channel only sets its flag: a pure "alarm") |
| 001 | Active on match | goes high |
| 010 | Inactive on match | goes low |
| 011 | Toggle | flips |
| 100 | Force inactive | is low at once, no match needed |
| 101 | Force active | is high at once |
| 110 | PWM mode 1 | high while CNT < CCRx, low otherwise (Module 7) |
| 111 | PWM mode 2 | the opposite |

Frozen mode is useful too: the flag and interrupt still come at the exact count, which makes a channel a precise alarm for software (as channel 4 shows, a toggle is not even needed for that).

### From the channel to the pin

Two things must be true for the channel to drive its pin:

1. **CCER.CCxE = 1**: the channel's output is enabled. CCxP = 1 would invert it.
2. **The pin is an alternate-function output** (`GPIO_AF_PP_2MHZ` or similar): CNF = 10 or 11. As an ordinary output, the pin follows ODR and ignores the timer.

| Timer | CH1 | CH2 | CH3 | CH4 | Remap (AFIO_MAPR) |
|---|---|---|---|---|---|
| TIM2 | PA0 | PA1 | PA2 | PA3 | partial and full remaps to PA15, PB3, PB10, PB11 |
| TIM3 | PA6 | PA7 | PB0 | PB1 | partial: PB4, PB5; full: port C (not on the Blue Pill's pins) |
| TIM4 | PB6 | PB7 | PB8 | PB9 | (on 100-pin chips only: port D) |
| TIM1 | PA8 | PA9 | PA10 | PA11 | |

PA2 is free here, but on many projects it is USART2's TX: plan your channels with the whole pin map in mind.

### Phase

Channels 1 and 2 share the counter, so their waves have the same frequency. Their CCR values set the delay between them:

```formula
@caption The delay between two toggling channels on the same timer
delay = (CCR2 − CCR1) × step = (250 − 0) × 1 µs = 250 µs
```

250 µs of a 2 ms period is 45°. CCR2 = 500 would give 90° (quadrature: what an encoder or a two-phase stepper uses).

### Any frequency: move CCR forward

In toggle mode a channel flips its pin at each match. If the interrupt adds a fixed amount to CCRx at each match, the next match comes exactly that much later:

```c
uint32_t next = TIM2->CCR4 + 300;               /* 300 us after this match */
TIM2->CCR4 = next >= 1000 ? next - 1000 : next;  /* the counter wraps at 1 000: so must CCR */
```

The timing is set by the hardware (the match), not by when the interrupt runs, so the wave stays exact even if the interrupt is a few microseconds late, as long as it rewrites CCR before the counter gets there. Each channel can have its own step: four frequencies from one timer.

## The registers, explained

### TIMx_CCMR1 (output mode)

```bits
TIMx_CCMR1
14:12 OC2M = 011 channel 2: toggle on match
11 OC2PE = 0 CCR2 not buffered
9:8 CC2S = 00 channel 2 is an output
6:4 OC1M = 011 channel 1: toggle on match
3 OC1PE = 0 CCR1 not buffered
1:0 CC1S = 00 channel 1 is an output
```

CCMR2 has the same layout for channels 3 and 4.

### TIMx_CCER

```bits
TIMx_CCER
12 CC4E = 1 channel 4 drives its pin
5 CC2P = 0 channel 2 not inverted
4 CC2E = 1 channel 2 drives its pin
1 CC1P = 0 channel 1 not inverted
0 CC1E = 1 channel 1 drives its pin
```

### This program's values

| Register | Value |
|---|---|
| PSC / ARR | 71 / 999: 1 µs steps, 1 ms round |
| CCR1 / CCR2 / CCR4 | 0 / 250 / moving |
| CCMR1 | 0x3030 |
| CCMR2 | 0x3000 |
| CCER | 0x1011 |
| DIER | CC4IE (0x0010) |

## The code

```c
#include <stdint.h>
#include "stm32f1.h"

void TIM2_IRQHandler(void) {                         /* only for channel 4 */
    if (TIM2->SR & TIM_SR_CC4IF) {
        TIM2->SR = ~TIM_SR_CC4IF;
        uint32_t next = TIM2->CCR4 + 300;            /* the next match, 300 us later... */
        TIM2->CCR4 = next >= 1000 ? next - 1000 : next;   /* ...wrapped like the counter (0 to 999) */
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
    RCC->APB1ENR |= RCC_APB1ENR_TIM2EN;
    gpio_cfg(GPIOA, 0, GPIO_AF_PP_2MHZ);             /* TIM2_CH1: the timer drives the pin */
    gpio_cfg(GPIOA, 1, GPIO_AF_PP_2MHZ);             /* TIM2_CH2 */
    gpio_cfg(GPIOA, 3, GPIO_AF_PP_2MHZ);             /* TIM2_CH4 */

    TIM2->PSC = 72 - 1;                              /* 1 us steps */
    TIM2->ARR = 1000 - 1;                            /* a 1 ms round */
    TIM2->CCR1 = 0;                                  /* CH1 matches at 0 us of each round */
    TIM2->CCR2 = 250;                                /* CH2 at 250 us: the same wave, a quarter round later */
    TIM2->CCR4 = 300;                                /* CH4: moved on by the interrupt */
    TIM2->CCMR1 = (3u << TIM_CCMR1_OC1M_Pos)         /* OC1M = 011: toggle on match */
                | (3u << TIM_CCMR1_OC2M_Pos);        /* OC2M = 011 */
    TIM2->CCMR2 = (3u << TIM_CCMR2_OC4M_Pos);        /* OC4M = 011 */
    TIM2->CCER = TIM_CCER_CC1E | TIM_CCER_CC2E | TIM_CCER_CC4E;   /* connect the three outputs to their pins */
    TIM2->EGR = TIM_EGR_UG;
    TIM2->SR = 0;
    TIM2->DIER = TIM_DIER_CC4IE;                     /* an interrupt on channel 4's match only */
    NVIC_EnableIRQ(TIM2_IRQn);
    TIM2->CR1 = TIM_CR1_CEN;

    for (;;) { __WFI(); }                            /* CH1 and CH2 need no CPU at all */
}
```

### Line by line

1. The handler checks CC4IF, clears it, and moves CCR4 300 µs on, wrapping at 1 000.
2. PA0, PA1 and PA3 are alternate-function outputs: the timer, not ODR, drives them.
3. PSC and ARR give a 1 ms round of 1 µs steps.
4. CCMR1 sets channels 1 and 2 to toggle mode, CCMR2 channel 4. CC1S, CC2S, CC4S stay 00: outputs.
5. CCER connects the three channel outputs to their pins.
6. Only CC4IE is enabled: channels 1 and 2 need no software at all.
7. The main loop sleeps; the waves go on.

## Try it

[Open in simulator](/simulator/?lesson=stm32-blue-pill-6-4)

### Step by step

1. Build and Run. The oscilloscope on PA0 shows a 500 Hz square wave.
2. Logic Analyzer on PA0, PA1 and PA3: PA1 is PA0 shifted by 250 µs; PA3 changes every 300 µs.
3. Pause: the PC is at the WFI almost every time. The waves do not need the CPU.

### Experiments

- **Quadrature.** CCR2 = 500: PA1 is now exactly a quarter period (90°) behind PA0.
- **Polarity.** Add `TIM_CCER_CC2P`: PA1 is inverted.
- **Forget the AF mode.** Make PA0 `GPIO_OUT_PP_2MHZ`: PA0 stays low; the channel still toggles inside the timer (CC1IF still sets) but nothing reaches the pin.
- **A note.** 440 Hz (the A above middle C) needs a toggle every 1 136 µs, longer than the 1 ms round. Make the counter free-running (ARR = `0xFFFF`; PA0 and PA1 now toggle only every 65.5 ms) and let 16-bit arithmetic do the wrap: `TIM2->CCR4 = (uint16_t)(TIM2->CCR4 + 1136);`. PA3 now plays 440 Hz on a buzzer.
- **Frozen alarm.** Set OC4M to 000: PA3 stays still, but the interrupt still comes every 300 µs. Toggle PB12 in software inside it and compare its edges with the timer's.

## Mistakes the simulator catches

- **The pin left as a GPIO output.** No warning, but the scope stays flat. Fix: an alternate-function mode.
- **CCxE not set.** The same flat line. Fix: CCER.
- **CCR above ARR.** No match ever happens, so no toggle and no interrupt. Fix: keep CCR within 0 to ARR (the wrap in the handler does).

## Check yourself

1. What does OCxM = 011 do at a match?
2. Name the two settings, outside CCMR, that a channel needs to drive its pin.
3. TIM2 counts 1 µs steps with ARR = 999. CCR1 = 100 and CCR2 = 600, both in toggle mode. What do PA0 and PA1 look like?
4. Why does moving CCR forward in the interrupt give exact timing even if the interrupt is late?
5. With ARR = 999, the interrupt moves CCR by 1 500. What goes wrong?
6. Which pin is TIM4_CH3?

### Answers

1. It flips OCxREF: in toggle mode each match changes the pin.
2. CCER.CCxE = 1, and the pin set to an alternate-function output mode.
3. Two 500 Hz square waves, PA1 500 µs (a quarter period, 90°) after PA0.
4. The pin flips at the hardware match. The interrupt only has to write the next CCR before the counter reaches it.
5. Adding 1 500 and wrapping once gives a value 500 further on in the next round, so the match comes 500 µs later, not 1 500 µs. A step longer than the counter's round needs the counter's round made longer (a larger ARR), or the wraps counted.
6. PB8.
