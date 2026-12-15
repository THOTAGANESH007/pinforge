---
id: stm32-blue-pill-7-4
course: stm32-blue-pill
status: published
writer: PinForge team
circuit: btn PB12; dso PA8 PB13
test: run 5ms; mark; run 2ms; expect period PA8 0.05ms 1%; expect duty PA8 49 0.6; expect duty PB13 49 0.6; press PB12; run 1ms; expect low PA8; expect low PB13; expect low PC13
tested: 2026-12-15
seo_title: STM32 TIM1 complementary PWM, dead time (DTG), MOE and the break input for a half-bridge
description: TIM1, the advanced-control timer of the STM32F103: complementary outputs CH1 and CH1N for a half-bridge, why shoot-through destroys transistors and how dead time (BDTR.DTG) prevents it, the main output enable MOE, idle states (OSSI, OISx), an emergency stop on the break input BKIN (PB12), AOE, BIF and the lock levels.
---
# TIM1: complementary outputs and dead time

## What you will build

The control signals for one leg of a motor drive, a "half-bridge". TIM1 makes a 20 kHz PWM on **PA8** (CH1, for the upper transistor) and its exact opposite on **PB13** (CH1N, for the lower one). Between the moment one switches off and the other switches on, both are held off for **500 ns**: the dead time. An oscilloscope on PA8 and PB13 shows the two signals and the small gaps between them.

A button on **PB12** is an emergency stop wired to TIM1's **break input**. Press it and, within nanoseconds and without the CPU, both outputs go low and stay low. The break interrupt then lights the board's LED to report the fault.

### What you will learn

- What a half-bridge is, and why its two switches must never be on together.
- TIM1's complementary outputs: CHx and CHxN.
- Dead time: how BDTR.DTG delays every switch-on, and how to compute it.
- MOE, the main output enable: why TIM1's outputs are dead until you set it.
- The idle states (OSSI, OISx) and the break input (BKE, BKP, BIF).
- AOE, the lock levels, and TIM1's separate interrupts.

### Before you start

Lessons 7.1 (PWM) and 7.3 (center-aligned PWM).

## In simple words

> Two switches in series across a power supply: if both are on at the same time, even for a microsecond, the supply is short-circuited through them.

A half-bridge is two transistors stacked between the supply and ground, with the motor (or a coil, or a loudspeaker) connected to the point between them. Turn the upper one on and the point is at the supply; turn the lower one on and it is at ground. PWM between the two sets the average voltage the motor sees.

The danger is the switch-over. A transistor does not stop conducting the instant its control signal goes low; it takes a little while. If the other one is switched on at that same instant, both conduct for a moment, and a huge current shoots straight through them: "shoot-through". It heats them and, done 20 000 times a second, destroys them.

TIM1 solves this in hardware. Its channel 1 has two outputs, CH1 and CH1N, always opposite. And a **dead-time generator** delays every switch-on by a set time, so there is always a short gap with both off.

### Words to know

| Word | Meaning |
|---|---|
| Half-bridge | Two switches in series with the load at their middle point |
| Shoot-through | Both switches on together: a short circuit |
| Complementary outputs | CHx and CHxN: one is the other inverted |
| Dead time | A short time in which both outputs are off |
| MOE | Main output enable: TIM1's master switch for its outputs |
| Break input | A pin (BKIN) that switches all outputs off at once |
| Idle state | The level each output takes when MOE is 0 |

## How it works

### The half-bridge

```schematic
@caption One half-bridge leg: PA8 drives the upper switch, PB13 the lower one
vcc 2 1 "+12 V"
box 1 3 3 2 "upper switch"
box 1 7 3 2 "lower switch"
wire 2 1 2 3
wire 2 5 2 7
wire 2 9 2 10
gnd 2 10
dot 2 6
wire 2 6 7 6
box 7 5 3 2 "motor"
label 5 3.5 "PA8 (CH1)"
label 5 7.5 "PB13 (CH1N)"
```

| PA8 (CH1) | PB13 (CH1N) | Middle point |
|---|---|---|
| high | low | at +12 V |
| low | high | at GND |
| low | low | floating: the dead time, safe |
| high | high | **short circuit: never** |

### Dead time

```timeline
@caption Around one edge of the PWM (dead time drawn much wider than its real 500 ns)
@scale 0 10
@unit steps
@ticks 0, 3, 4, 7
OC1REF: 0-3 "high" b, 3-7 "low" a, 7-10 "high" b
PA8 CH1: 0-3 "on" b, 3-7 "off" a, 7-8 "dead" w, 8-10 "on" b
PB13 CH1N: 0-3 "off" a, 3-4 "dead" w, 4-7 "on" b, 7-10 "off" a
```

The dead-time generator delays only the **rising** edges: each output switches off with OC1REF but switches on a dead time later. So:

```formula
@caption Each output's high time per period, with dead time DT
CH1 high = CCR1 × t_step − DT = 25 µs − 0.5 µs = 24.5 µs (49 %)
CH1N high = (ARR + 1 − CCR1) × t_step − DT = 25 µs − 0.5 µs = 24.5 µs (49 %)
```

The right dead time comes from the transistors' datasheets (their turn-off time plus a margin): typically 100 ns to 2 µs.

### Computing DTG

BDTR.DTG (8 bits) encodes the dead time in four ranges. tDTS is the timer clock period, here 13.9 ns at 72 MHz (CKD = 00).

| DTG[7:5] | Dead time | Range at 72 MHz |
|---|---|---|
| 0xx | DTG[6:0] × tDTS | 0 to 1.76 µs in 13.9 ns steps |
| 10x | (64 + DTG[5:0]) × 2 × tDTS | 1.78 to 3.5 µs |
| 110 | (32 + DTG[4:0]) × 8 × tDTS | 3.6 to 7 µs |
| 111 | (32 + DTG[4:0]) × 16 × tDTS | 7.1 to 14 µs |

500 ns / 13.9 ns = 36: DTG = 36 (0010 0100), in the first range.

### MOE: TIM1's master switch

None of TIM1's outputs is driven while BDTR.MOE is 0, whatever CCER says. This surprises everyone the first time: a TIM1 PWM set up exactly like a TIM3 one stays silent. It is a safety feature: after reset, a motor drive's switches stay off until the software deliberately turns them on.

| MOE | OSSI | The outputs |
|---|---|---|
| 1 | | run: PWM with dead time |
| 0 | 0 | not driven by the timer (the pins float or follow GPIO) |
| 0 | 1 | forced to their idle levels OISx and OISxN (CR2), after a dead time |

For a bridge, OSSI = 1 with both idle levels 0 is the safe choice: both switches firmly off.

### The break input

With BDTR.BKE = 1, the BKIN pin (PB12, or PA6 with AFIO remap) becomes an emergency stop. When it reaches its active level (BKP = 0: low), the hardware:

1. clears MOE at once, asynchronously, with no clock or CPU involved;
2. drives the outputs to their idle state (with OSSI = 1);
3. sets BIF in SR and, if BIE is on, raises the TIM1_BRK interrupt.

While BKIN stays active, MOE cannot be set again and BIF cannot be cleared. After it is released, the software decides: set MOE again (after checking why the fault happened), or, with AOE = 1, let the hardware set MOE automatically at the next update event. In a real drive, BKIN is connected to an over-current comparator: the transistors are protected faster than any software could react.

### TIM1's other extras

| Feature | Register | Use |
|---|---|---|
| Repetition counter | RCR | an update only every RCR + 1 periods |
| Lock levels | BDTR.LOCK | freeze the dead time, polarity and idle settings until reset |
| Separate IRQs | TIM1_BRK, TIM1_UP, TIM1_TRG_COM, TIM1_CC | the break can have its own, most urgent priority |
| COM event | CR2.CCPC, EGR.COMG | change all channels' configuration at one instant (six-step commutation) |

## The registers, explained

### TIMx_BDTR

```bits
TIM1_BDTR
15 MOE = 1 main output enable
14 AOE = 0 MOE back on only by software
13 BKP = 0 break input active low
12 BKE = 1 break input enabled
10 OSSI = 1 when MOE = 0: outputs at their idle levels
7:0 DTG = 00100100 dead time: 36 x 13.9 ns = 500 ns
```

### This program's values

| Register | Value | Meaning |
|---|---|---|
| PSC / ARR | 0 / 3 599 | 13.9 ns steps, 20 kHz |
| CCR1 | 1 800 | 50 % before dead time |
| CCMR1 | 0x0068 | PWM mode 1, preload |
| CCER | 0x0005 | CC1E and CC1NE |
| CR2 | 0 | idle levels: both low |
| BDTR | 0x9424 | MOE, BKE, OSSI, DTG = 36 |
| DIER | BIE | the break interrupt |

## The code

```c
#include <stdint.h>
#include "stm32f1.h"

void TIM1_BRK_IRQHandler(void) {                     /* the break input fired: the outputs are already off */
    TIM1->SR = ~TIM_SR_BIF;
    TIM1->DIER &= ~TIM_DIER_BIE;                     /* report once */
    GPIOC->BRR = 1u << 13;                           /* board LED on: "fault" */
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
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_IOPBEN | RCC_APB2ENR_IOPCEN | RCC_APB2ENR_TIM1EN;
    gpio_cfg(GPIOC, 13, GPIO_OUT_PP_2MHZ);
    GPIOC->BSRR = 1u << 13;                          /* board LED off */
    gpio_cfg(GPIOA, 8, GPIO_AF_PP_50MHZ);            /* TIM1_CH1: the high-side switch */
    gpio_cfg(GPIOB, 13, GPIO_AF_PP_50MHZ);           /* TIM1_CH1N: the low-side switch */
    gpio_cfg(GPIOB, 12, GPIO_IN_PULL);               /* TIM1_BKIN: the emergency stop, a button to GND */
    GPIOB->BSRR = 1u << 12;

    TIM1->PSC = 0;                                   /* 72 MHz: 13.9 ns steps */
    TIM1->ARR = 3600 - 1;                            /* 3 600 steps = 50 us: 20 kHz, above hearing */
    TIM1->CCR1 = 1800;                               /* 50 % */
    TIM1->CCMR1 = (6u << TIM_CCMR1_OC1M_Pos) | TIM_CCMR1_OC1PE;     /* PWM mode 1, preload */
    TIM1->CCER = TIM_CCER_CC1E | TIM_CCER_CC1NE;     /* CH1 and its complement CH1N */
    TIM1->CR2 = 0;                                   /* OIS1 = OIS1N = 0: both low when stopped */
    TIM1->BDTR = 36                                  /* DTG = 36: 36 x 13.9 ns = 500 ns of dead time */
               | TIM_BDTR_BKE                        /* the break input is enabled... */
               | TIM_BDTR_OSSI                       /* ...and when it acts, the outputs go to their idle level */
               | TIM_BDTR_MOE;                       /* main output enable: without it, TIM1 drives no pin at all */
    TIM1->CR1 = TIM_CR1_ARPE;
    TIM1->EGR = TIM_EGR_UG;
    TIM1->SR = 0;
    TIM1->DIER = TIM_DIER_BIE;                       /* tell the CPU when a break happens */
    NVIC_SetPriority(TIM1_BRK_IRQn, 0);              /* the most urgent thing in the system */
    NVIC_EnableIRQ(TIM1_BRK_IRQn);
    TIM1->CR1 |= TIM_CR1_CEN;

    for (;;) { __WFI(); }
}
```

### Line by line

1. The break handler clears BIF, switches its own interrupt off (BIF would come back at once while the button is held), and lights the LED. The outputs were already off before it ran.
2. PA8 and PB13 are fast alternate-function outputs; PB12 is an input with pull-up for the stop button.
3. PSC = 0 and ARR = 3 599: 20 kHz with 3 600 duty steps.
4. CCER enables both CH1 and CH1N.
5. BDTR sets the dead time, enables the break input, chooses the idle state on stop, and sets MOE.
6. The break interrupt gets priority 0: in a real drive it is the most urgent event.

## Try it

[Open in simulator](/simulator/?lesson=stm32-blue-pill-7-4)

### Step by step

1. Build and Run. The oscilloscope shows PA8 and PB13: opposite square waves at 20 kHz.
2. Zoom in on an edge: when one goes low, the other rises 500 ns later.
3. Press the button on PB12: both traces drop to 0 at once and the board's LED lights. Release it: the outputs stay off (MOE is 0 and AOE is off).
4. CPU Registers: the TIM1 line shows SR with BIF (bit 7) set while you hold the button.

### Experiments

- **No dead time.** DTG = 0: the edges of PA8 and PB13 now coincide. On a real bridge, the switches' slow turn-off would now cause shoot-through at every edge.
- **Forget MOE.** Remove `TIM_BDTR_MOE`: nothing comes out at all, though CCER is set.
- **Self-restart.** Add `TIM_BDTR_AOE`: after you release the button, the PWM restarts by itself at the next update. Convenient, and dangerous: a real drive should restart only after checking the fault.
- **Idle high.** Set `TIM_CR2_OIS1`: on stop, PA8 goes high instead of low. Think about which switch that turns on before you do it on real hardware.

## Mistakes the simulator catches

- **MOE never set.** What you see: no output on any TIM1 pin. Fix: BDTR.MOE (the most common TIM1 problem by far).
- **CHxN not enabled.** Only PA8 switches. Fix: CCER.CCxNE.
- **The handler trying to clear BIF while the button is held.** BIF stays 1; without disabling BIE the handler runs again and again. Fix: disable BIE, or wait for the input to go inactive.
- **PB13 used as a GPIO elsewhere.** It must be an alternate-function output for CH1N. Fix: plan the pins (PB13 to PB15 are TIM1's CH1N to CH3N, and also SPI2's pins).

## Check yourself

1. What is shoot-through, and why does it happen without dead time?
2. Which edges does the dead-time generator delay?
3. What DTG gives 1 µs at 72 MHz?
4. Why are TIM1's outputs silent after reset even when CCER is set?
5. What happens, step by step, when BKIN goes active?
6. With a 20 kHz PWM, CCR1 = 900 of 3 600, and 500 ns dead time, how long is CH1N high per period?

### Answers

1. Both switches of a half-bridge conducting at once, a short circuit across the supply. A transistor takes time to stop conducting, so switching the other on at the same instant overlaps them.
2. The rising edges (switch-on) of both CHx and CHxN; the falling edges are not delayed.
3. 1 µs / 13.9 ns = 72: DTG = 72 (0100 1000), still in the first range (below 128).
4. MOE is 0 after reset: TIM1's outputs are disabled until software sets it.
5. MOE is cleared at once, the outputs go to their idle state (with OSSI = 1), BIF is set and the break interrupt raised if BIE; MOE cannot be set again until BKIN is inactive.
6. (3 600 − 900) × 13.9 ns − 0.5 µs = 37.5 − 0.5 = 37 µs.
