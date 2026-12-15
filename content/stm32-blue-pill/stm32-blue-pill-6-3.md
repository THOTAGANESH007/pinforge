---
id: stm32-blue-pill-6-3
course: stm32-blue-pill
status: published
writer: PinForge team
circuit: led PB13 red
test: run 5ms; mark; run 1300ms; expect period PC13 500ms 0.5%; expect period PB13 200ms 0.5%; expect period PB12 1ms 0.5%
tested: 2026-12-15
seo_title: STM32 timer update interrupt: DIER.UIE, TIMx_IRQHandler, shared flags, a 1 kHz tick and measuring CPU load
description: Use a timer's update event as an interrupt on the STM32F103: DIER.UIE, the NVIC, the TIM1-TIM4 handler names, checking and clearing the right flag, slower jobs from one fast tick, sleeping with WFI between interrupts, and measuring how much CPU time a handler takes with a pin and the Logic Analyzer.
---
# The update interrupt

## What you will build

A 1 kHz heartbeat for a program, made by TIM3. Its update event interrupts the CPU every millisecond. From that one interrupt the program runs two jobs at their own rates: the board's LED on PC13 changes every 250 ms (a 2 Hz blink) and a red LED on PB13 every 100 ms (5 Hz). Between interrupts the CPU sleeps.

A third pin, PB12, goes high when the handler starts and low when it ends. On the Logic Analyzer it shows a narrow pulse every millisecond: its width is exactly how much CPU time the handler costs. It is the simplest and most honest way to measure an interrupt's load.

### What you will learn

- How to turn the update event into an interrupt: DIER.UIE and the NVIC.
- The handler names of TIM1 to TIM4, and why TIM1 has four.
- Why a timer handler checks which flag is set, and clears it first.
- How to derive slow jobs from one fast tick.
- How to sleep between interrupts with `__WFI()`.
- How to measure a handler's CPU load with a pin.

### Before you start

Lessons 5.2 (the NVIC) and 6.2 (PSC, ARR, the update event).

## In simple words

> In lesson 6.2 the main loop kept looking at UIF: "has the round ended yet?". Here the round's end taps the CPU on the shoulder instead.

One bit, UIE in the timer's DIER register, connects the update event to the timer's interrupt line. Enable that line in the NVIC, write a handler with the right name, and your function runs at every update, exactly on time, whatever the main loop is doing.

Then the main loop has nothing left to do, so it sleeps: `__WFI()` (wait for interrupt) stops the CPU's clock until the next interrupt. The CPU wakes, runs the handler, returns into the loop, and sleeps again. A program built this way spends most of its life asleep.

### Words to know

| Word | Meaning |
|---|---|
| DIER | DMA/interrupt enable register of a timer |
| UIE | Update interrupt enable, DIER bit 0 |
| Tick | One periodic interrupt, here every 1 ms |
| Divider | Doing something every Nth tick |
| `__WFI()` | Wait For Interrupt: sleep until any interrupt |
| CPU load | The share of time the CPU spends in a handler |

## How it works

### From update event to handler

```flow
@caption Three switches between the update event and your function
uev[update event] -> uif[SR.UIF = 1]
uif -> uie{DIER.UIE?}
uie -> nvic{NVIC: TIM3_IRQn\nenabled?}
nvic -> h[TIM3_IRQHandler()]
```

| Timer | IRQ number | Handler |
|---|---|---|
| TIM2 | 28 | `TIM2_IRQHandler` |
| TIM3 | 29 | `TIM3_IRQHandler` |
| TIM4 | 30 | `TIM4_IRQHandler` |
| TIM1 update | 25 | `TIM1_UP_IRQHandler` |
| TIM1 capture/compare | 27 | `TIM1_CC_IRQHandler` |
| TIM1 break | 24 | `TIM1_BRK_IRQHandler` |
| TIM1 trigger and commutation | 26 | `TIM1_TRG_COM_IRQHandler` |

TIM2 to TIM4 have **one** interrupt each, shared by all their events: the update, the four channels (CC1IF to CC4IF), the trigger. TIM1 splits them over four IRQs so that, in a motor drive, the break (an emergency stop) can have its own, most urgent priority.

### Check the flag, clear it first

Because one handler serves several flags, it should check the one it handles:

```c
if (TIM3->SR & TIM_SR_UIF) { TIM3->SR = ~TIM_SR_UIF; /* update work */ }
if (TIM3->SR & TIM_SR_CC1IF) { TIM3->SR = ~TIM_SR_CC1IF; /* channel 1 work */ }
```

Only flags whose interrupt is enabled in DIER can bring the CPU here, but the SR bits of the others are set too (CC1IF is set at every compare match whether or not you use it). Testing the bit you want avoids doing the update's work for the wrong reason. Clearing it first (lesson 5.4) avoids running twice. Writing `~flag` clears only that flag (timer flags clear on 0).

### Slow jobs from a fast tick

```c
ticks++;
if (ticks % 250 == 0) toggle(PC13);   /* every 250 ms */
if (ticks % 100 == 0) toggle(PB13);   /* every 100 ms */
```

One timer, any number of jobs at multiples of its period: the same idea as SysTick's millisecond in Module 4, now from a timer you chose. Why use a timer and not SysTick? SysTick is often taken by an operating system or a library; a timer's period can be anything (125 µs for an audio sample rate, 2 ms for a control loop); and its interrupt can be given any priority.

The jobs here are tiny, so they run inside the handler. A longer job sets a flag and runs in the main loop (lesson 5.4).

### Sleeping between ticks

```c
for (;;) { __WFI(); }
```

WFI stops the CPU's clock until an interrupt is pending. The peripherals keep running: TIM3 counts, and its update wakes the CPU. After the handler, the CPU returns to the instruction after WFI, the loop goes round, and it sleeps again. On a real Blue Pill this cuts the current noticeably; Module 13 measures it.

### Measuring the load

```timeline
@caption PB12 is high while the handler runs: about 1 µs in every millisecond (drawn wider here so it shows)
@scale 0 3
@unit ms
@ticks 0, 1, 2, 3
PB12: 0-0.05 b, 0.05-1 a, 1-1.05 b, 1.05-2 a, 2-2.05 b, 2.05-3 a
```

In the simulator the pulse is about 0.7 µs wide, plus the 12 cycles of entry and 12 of exit that no pin can see: about 1 µs of every 1 000. A load of 0.1 %. If a handler's pulse is 300 µs wide at 1 kHz, the load is 30 %, and you know where your time goes. On a real board the flash wait states make it a bit wider.

## The registers, explained

### TIMx_DIER

```bits
TIMx_DIER
8 UDE = 0 DMA request on update (Module 12)
4:1 CCxIE = 0000 channel interrupts (lessons 6.4, 6.5)
0 UIE = 1 update interrupt enable
```

### This program's values

| Register | Value | Meaning |
|---|---|---|
| TIM3_PSC | 71 | 1 MHz: 1 µs steps |
| TIM3_ARR | 999 | 1 000 steps: 1 ms |
| TIM3_DIER | 0x0001 | UIE |
| NVIC_ISER0 | bit 29 | TIM3_IRQn |
| NVIC IP[29] | 0x20 | priority 2 |

## The code

```c
#include <stdint.h>
#include "stm32f1.h"

static volatile uint32_t ticks;                      /* milliseconds, counted by TIM3 */

void TIM3_IRQHandler(void) {                         /* 1 000 times a second */
    GPIOB->BSRR = 1u << 12;                          /* PB12 high: "inside the handler" */
    if (TIM3->SR & TIM_SR_UIF) {                     /* which of TIM3's flags? (it has several) */
        TIM3->SR = ~TIM_SR_UIF;                      /* clear it first (write 0) */
        ticks++;
        if (ticks % 250 == 0) GPIOC->ODR ^= 1u << 13;    /* every 250 ms: a 2 Hz blink */
        if (ticks % 100 == 0) GPIOB->ODR ^= 1u << 13;    /* every 100 ms: a 5 Hz blink */
    }
    GPIOB->BRR = 1u << 12;                           /* PB12 low: the handler is done */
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
    RCC->APB2ENR |= RCC_APB2ENR_IOPBEN | RCC_APB2ENR_IOPCEN;
    RCC->APB1ENR |= RCC_APB1ENR_TIM3EN;
    gpio_cfg(GPIOC, 13, GPIO_OUT_PP_2MHZ);
    gpio_cfg(GPIOB, 12, GPIO_OUT_PP_50MHZ);          /* the "load" pin: fast edges */
    gpio_cfg(GPIOB, 13, GPIO_OUT_PP_2MHZ);

    TIM3->PSC = 72 - 1;                              /* 1 MHz: one step per microsecond */
    TIM3->ARR = 1000 - 1;                            /* 1 000 steps: an update every millisecond */
    TIM3->EGR = TIM_EGR_UG;
    TIM3->SR = 0;                                    /* forget the UIF that UG set */
    TIM3->DIER = TIM_DIER_UIE;                       /* the update event raises TIM3's interrupt */
    NVIC_SetPriority(TIM3_IRQn, 2);
    NVIC_EnableIRQ(TIM3_IRQn);
    TIM3->CR1 = TIM_CR1_CEN;

    for (;;) {
        __WFI();                                     /* nothing to do between interrupts: sleep (Module 13) */
    }
}
```

### Line by line

1. The handler raises PB12 first and lowers it last, so the pulse covers the whole of it.
2. It checks UIF, clears it, counts the tick, and runs the two dividers.
3. The time base gives 1 µs steps and 1 000 of them per round: a 1 ms update.
4. UG loads the prescaler; clearing SR afterwards stops UG's own UIF from causing a first, early interrupt.
5. `DIER = UIE` connects the update to the interrupt; the NVIC lines enable TIM3_IRQn at priority 2.
6. CEN starts the counter last, when everything is ready.
7. The main loop only sleeps.

## Try it

[Open in simulator](/simulator/?lesson=stm32-blue-pill-6-3)

### Step by step

1. Build and Run. The board's LED blinks at 2 Hz, the red one at 5 Hz.
2. Logic Analyzer on PB12: a narrow spike every millisecond. Zoom in on one to read its width.
3. Pause and look at CPU Registers: almost every time, PC is at the instruction after WFI, and the TIM3 line shows CNT somewhere between 0 and 999.

### Experiments

- **A slower tick.** ARR = `10000 - 1` and the dividers 25 and 10: the same blinks from a 100 Hz tick, ten times fewer interrupts.
- **Make the handler heavy.** Add `for (volatile int i = 0; i < 2000; i++) { }` inside it. The PB12 pulses widen to about 400 µs: a 40 % load, visible at a glance.
- **Forget to clear UIF.** The handler runs back to back; the blinks run far too fast and the PB12 "pulse" becomes almost a solid high.
- **Clear SR before UG instead of after.** The first interrupt comes at once, at start-up, from UG's own update: the dividers start one tick early.

## Mistakes the simulator catches

- **UIE set, NVIC not enabled.** What you see: nothing runs; UIF sits at 1 in SR. Fix: `NVIC_EnableIRQ(TIM3_IRQn)`.
- **The handler named `TIM3_Handler` or `TIM1_IRQHandler`.** What you see: the first update freezes the program in `Default_Handler`. Fix: the names in the table above.
- **UIF never cleared.** What you see: the handler runs continuously, the main loop never gets another instruction. Fix: `TIM3->SR = ~TIM_SR_UIF;`.
- **Timer written with its clock off.** What you see: a warning naming the RCC bit. Fix: `RCC_APB1ENR_TIM3EN` first.

## Check yourself

1. Which three things must be set for TIM4's update to run `TIM4_IRQHandler`?
2. Why does a TIM2 handler test UIF before doing its update work?
3. Why does TIM1 have four interrupt handlers?
4. The handler's PB12 pulse is 50 µs wide at a 2 kHz tick. What is the CPU load?
5. What does the CPU do during `__WFI()`, and what wakes it?
6. Why clear SR between UG and enabling the interrupt?

### Answers

1. DIER.UIE in TIM4, TIM4_IRQn enabled in the NVIC (ISER0 bit 30), and PRIMASK clear (the reset state).
2. All of TIM2's events share one interrupt; the handler may have been called for a channel event, and the update work must run only on an update.
3. So its events can have different priorities, the break input above all: in a motor drive it must stop the outputs before anything else runs.
4. 50 µs every 500 µs: 10 %.
5. Its clock stops; any interrupt that is enabled and pending wakes it, here TIM3's update.
6. UG sets UIF; with UIE on and the NVIC enabled, that stale flag would cause an interrupt at once, one tick early.
