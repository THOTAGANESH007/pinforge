---
id: stm32-blue-pill-6-2
course: stm32-blue-pill
status: published
writer: PinForge team
circuit: btn PA0
test: run 5ms; mark; run 2700ms; expect period PC13 1000ms 1%; press PA0; run 50ms; release PA0; run 600ms; mark; run 1100ms; expect period PC13 250ms 1%
tested: 2026-12-15
seo_title: STM32 timer PSC and ARR: choosing a period, the update event, preload (ARPE), UG, URS and UDIS
description: How to choose PSC and ARR on an STM32F103 timer for any period, why both are "plus one", resolution against range, the update event and UIF, why PSC and ARR are preloaded, the ARPE trap that makes a timer pause for 6 seconds, and the UG, URS, UDIS and one-pulse bits.
---
# PSC, ARR and the update event

## What you will build

An LED on PC13 that blinks from TIM2's update event, with no SysTick and no delay in the timing. TIM2 counts at 10 kHz and rolls over every 5 000 steps: an update every 500 ms, a 1 Hz blink. A button on PA0 switches the timer to 1 250 steps (125 ms, a 4 Hz blink) and back, **while it runs**, without a glitch.

That last part is where most timer bugs live. Change ARR at the wrong moment, without buffering, and the timer goes silent for six and a half seconds. You will see why, and see the bit that prevents it.

### What you will learn

- How to choose PSC and ARR for any period, and why both are "+ 1".
- Resolution against range: what the choice costs.
- The update event and its flag, UIF.
- Preload: why a new PSC (always) and a new ARR (with ARPE) wait for the next update.
- The ARPE trap: an ARR written below the current count.
- UG, URS, UDIS and one-pulse mode.

### Before you start

Lesson 6.1 (how the timers count).

## In simple words

> PSC decides how long one step is; ARR decides how many steps make one round. The round ends with an update event.

The counter's clock is the timer clock divided by PSC + 1. The counter counts 0, 1, ... ARR, so one round has ARR + 1 steps. The time of a round is the product:

```formula
@caption The update period of an up-counting timer
period = (PSC + 1) × (ARR + 1) / CK_INT
(7 199 + 1) × (4 999 + 1) / 72 000 000 = 0.5 s
```

Many pairs give the same period: 7 200 × 5 000, 3 600 × 10 000, 720 × 50 000. (72 × 500 000 does not work: ARR + 1 cannot be more than 65 536.) The choice is about **resolution**: how fine a step is. A step of 100 µs is plenty for a blink. For measuring a pulse to the microsecond, or for a smooth PWM, you want small steps and a large ARR.

### Words to know

| Word | Meaning |
|---|---|
| Resolution | The length of one counter step |
| Range | The longest period: 65 536 steps |
| UIF | Update interrupt flag, SR bit 0: an update happened |
| Preload (shadow) register | The register you write; the one the counter uses is updated from it at the update event |
| ARPE | Auto-reload preload enable, CR1 bit 7 |
| UG | Update generation, EGR bit 0: an update event made by software |

## How it works

### Choosing PSC and ARR

Steps:

1. Pick the step you need (the resolution), for example 1 µs, 100 µs, 1 ms.
2. PSC + 1 = CK_INT × step. It must be at most 65 536.
3. ARR + 1 = period / step. It must be at most 65 536.

| Want | Step | PSC | ARR | Note |
|---|---|---|---|---|
| 1 ms tick | 1 µs | 71 | 999 | fine-grained |
| 500 ms blink | 100 µs | 7 199 | 4 999 | this lesson |
| 1 s | 100 µs | 7 199 | 9 999 | |
| 10 s | 500 µs | 35 999 | 19 999 | 0.5 ms steps |
| 20 ms servo frame | 1 µs | 71 | 19 999 | pulse width to the µs (Module 7) |
| 20 kHz PWM | 13.9 ns | 0 | 3 599 | 3 600 duty steps |
| the longest possible | 910 µs | 65 535 | 65 535 | 59.65 s |

The two "+ 1"s are the most common timer mistake. With PSC = 7 200 and ARR = 5 000, the period is 7 201 × 5 001 / 72 MHz = 500.17 ms: 0.03 % slow, 30 s a day.

### The update event

At the end of each round (overflow when counting up, underflow when counting down, both ends in center-aligned mode) the timer makes an **update event** (UEV). It:

- sets UIF in SR (if URS allows, below);
- requests the update interrupt, if DIER.UIE = 1 (lesson 6.3), and a DMA request if DIER.UDE = 1 (Module 12);
- copies the preload registers into the active ones: PSC always, ARR if ARPE = 1, the CCRx if their preload is on (Module 7).

UIF stays 1 until software clears it. Timer flags are cleared by writing **0**: `TIM2->SR = ~TIM_SR_UIF;` writes 0 to UIF and 1 (no effect) to the others. This is the opposite of EXTI_PR (lesson 5.3).

### Preload, and the 6.5-second pause

PSC is always buffered: a new value is used from the next update. ARR is buffered only when ARPE = 1. Without buffering, a new ARR is used at once, and that is dangerous when it is smaller than the counter:

```timeline
@caption ARR changed from 4 999 to 1 249 when CNT is already 2 980
@scale 2000 9000
@unit ms
@ticks 2002, 2300, 2502, 8680
ARPE = 1: 2002-2502 "old round ends at 4 999" b, 2502-9000 "rounds of 125 ms" b
ARPE = 0: 2002-2300 "counting" b, 2300-8680 "CNT > ARR: counts on to 65 535 and wraps" w, 8680-9000 "125 ms" b
^ 2300 "ARR = 1 249"
```

With ARPE = 0, the counter is at 2 980 and the new top is 1 249. It has already passed it, so it never "reaches" it: it counts on to 65 535 and wraps to 0, 62 556 steps later. At 10 kHz that is 6.26 s without a single update. With ARPE = 1, the new value waits for the end of the current round, so the 500 ms round finishes normally and the 125 ms rounds start cleanly.

Rule: **set ARPE whenever ARR may change while the timer runs.**

### UG: an update by software

`TIM2->EGR = TIM_EGR_UG;` makes an update event now: the preload registers are copied, the prescaler and counter restart (0, or ARR when counting down). Use it after setting PSC and ARR, before CEN. It also sets UIF (and fires the interrupt if enabled), which is why the code clears SR right after it, or sets URS first.

### URS, UDIS and OPM

| Bit (CR1) | Name | When set |
|---|---|---|
| 2 | URS | only a real overflow or underflow sets UIF and interrupts; UG still updates the registers but stays silent |
| 1 | UDIS | no update events at all: the preload registers are frozen (useful while you change several of them) |
| 3 | OPM | one-pulse mode: the counter stops (CEN = 0) at the next update. One round, then off |

One-pulse mode makes a one-shot delay: "do something exactly 2.5 ms from now" is PSC, ARR, OPM, CEN, and wait for UIF.

## The registers, explained

### TIMx_SR and TIMx_EGR

```bits
TIMx_SR
0 UIF = 1 an update happened (write 0 to clear)
```

```bits
TIMx_EGR
0 UG = 1 make an update event now (write-only)
```

### This program's values

| Register | Value | Meaning |
|---|---|---|
| PSC | 7 199 | 10 kHz steps |
| ARR | 4 999 or 1 249 | 500 ms or 125 ms rounds |
| CR1 | ARPE + CEN = 0x81 | ARR buffered, counting up |
| SR | UIF polled and cleared | one LED change per update |

## The code

```c
#include <stdint.h>
#include "stm32f1.h"

static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }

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
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_IOPCEN;
    RCC->APB1ENR |= RCC_APB1ENR_TIM2EN;
    gpio_cfg(GPIOC, 13, GPIO_OUT_PP_2MHZ);
    gpio_cfg(GPIOA, 0, GPIO_IN_PULL);
    GPIOA->BSRR = 1u << 0;                           /* button to GND, pull-up */
    SysTick_Config(72000000 / 1000);                 /* only for reading the button */

    TIM2->PSC = 7200 - 1;                            /* 72 MHz / 7 200 = 10 kHz: one step every 100 us */
    TIM2->ARR = 5000 - 1;                            /* 5 000 steps: an update every 500 ms */
    TIM2->CR1 = TIM_CR1_ARPE;                        /* ARR buffered: a new value waits for the next update */
    TIM2->EGR = TIM_EGR_UG;                          /* load PSC and ARR now */
    TIM2->SR = 0;                                    /* UG set UIF too: clear it */
    TIM2->CR1 |= TIM_CR1_CEN;

    uint32_t fast = 0, look = 0, was_up = 1;
    for (;;) {
        if (TIM2->SR & TIM_SR_UIF) {                 /* an update event happened */
            TIM2->SR = ~TIM_SR_UIF;                  /* clear UIF (write 0 to it) */
            GPIOC->ODR ^= 1u << 13;
        }
        if (ms - look >= 10) {                       /* the button, every 10 ms */
            look = ms;
            uint32_t up = GPIOA->IDR & 1u;
            if (was_up && !up) {                     /* a press: 500 ms <-> 125 ms */
                fast = !fast;
                TIM2->ARR = fast ? 1250 - 1 : 5000 - 1;   /* takes effect at the next update (ARPE) */
            }
            was_up = up;
        }
    }
}
```

### Line by line

1. PSC and ARR give 500 ms rounds; ARPE buffers ARR; UG loads everything; SR is cleared because UG set UIF.
2. The main loop polls UIF. Each update flips the LED: 500 ms on, 500 ms off.
3. `TIM2->SR = ~TIM_SR_UIF` clears only UIF: zeros clear, ones leave flags alone.
4. SysTick is used only to read the button every 10 ms. The blink timing is TIM2's alone.
5. A press writes the other ARR. Because of ARPE, the current round ends at the old value and the new rounds start at the next update.

## Try it

[Open in simulator](/simulator/?lesson=stm32-blue-pill-6-2)

### Step by step

1. Build and Run: a 1 Hz blink.
2. Press the button: 4 Hz, starting at the next update. Press again: back to 1 Hz.
3. CPU Registers: the TIM2 line shows ARR 4999 or 1249, and CNT counting up to it.

### Experiments

- **Remove ARPE.** Write `TIM2->CR1 = 0;` instead. Press while the LED is in the second half of a round (CNT above 1 249): the LED stops changing for over 6 seconds, then goes on at 4 Hz.
- **The "+ 1" mistake.** Write PSC = 7200 and ARR = 5000. Measure the period with the Logic Analyzer over a long run: 1 000.3 ms.
- **One pulse.** Set `TIM_CR1_OPM` too: the LED changes once, 500 ms after start, and never again; CEN is 0 in the TIM2 line.
- **Silent UG.** Set `TIM_CR1_URS` before the UG and remove `TIM2->SR = 0;`: no spurious first toggle at start-up.

## Mistakes the simulator catches

- **PSC or ARR above 65 535.** What you see: a warning that the register is 16 bits wide, with the value it was cut to. Fix: move part of the division to the other register.
- **UIF cleared with `|=` or by writing 1.** What you see: the flag stays set, and the LED flips on every pass of the loop. Fix: write 0: `TIM2->SR = ~TIM_SR_UIF;`.
- **No UG before starting.** What you see: the first round is far too short (the prescaler is still 0 until the first update). Fix: EGR = UG after PSC and ARR.
- **ARR changed without ARPE.** No warning (it is legal), but the Logic Analyzer shows a gap of up to 65 536 steps. Fix: ARPE = 1.

## Check yourself

1. Give PSC and ARR for a 250 ms period with 10 µs resolution at 72 MHz.
2. What period do PSC = 71 and ARR = 999 give?
3. Why does the code clear SR right after UG?
4. Why is `TIM2->SR &= ~TIM_SR_UIF` slightly worse than `TIM2->SR = ~TIM_SR_UIF`?
5. ARPE = 0, CNT = 3 000, ARR is changed from 4 999 to 9 999. What happens?
6. What does OPM do?

### Answers

1. Step 10 µs: PSC + 1 = 720, PSC = 719. ARR + 1 = 250 ms / 10 µs = 25 000, ARR = 24 999.
2. (72 × 1 000) / 72 MHz = 1 ms.
3. UG also sets UIF; without clearing it, the loop would see a "first update" at once.
4. The read-modify-write can clear a flag that the hardware set between the read and the write (it reads 0, writes 0). Writing `~UIF` directly touches only UIF.
5. Nothing bad: the counter has not reached the new top yet, so this round simply ends at 9 999. The danger is only a new ARR below the current count.
6. The counter stops at the next update event: one round, then CEN goes to 0.
