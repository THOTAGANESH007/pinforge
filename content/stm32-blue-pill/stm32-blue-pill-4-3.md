---
id: stm32-blue-pill-4-3
course: stm32-blue-pill
status: published
writer: PinForge team
circuit: led PB12 green; led PB13 red
test: run 5ms; mark; run 40ms; expect period PB12 1ms 0.5%; expect period PB13 1ms 0.5%; expect toggles PB13 >= 70
tested: 2026-12-15
seo_title: STM32F103 microsecond delays: a TIM2 microsecond counter, 16-bit wrap arithmetic and the DWT cycle counter
description: Delays of a few microseconds on the STM32F103 at 72 MHz. Why NOP loops are unreliable, TIM2 as a free-running 1 MHz counter, delay_us() with 16-bit wrap-safe subtraction, a drift-free wait_until(), and the Cortex-M3 DWT cycle counter as an alternative.
---
# Microsecond delays with a timer

## What you will build

Two precise signals from one loop. PB12 outputs a 1 kHz square wave: its edges are exactly 500 µs apart, forever, with no drift. PB13 outputs a 10 µs pulse at each rising edge of PB12, the kind of pulse an ultrasonic distance sensor needs on its trigger pin, or a stepper driver on its step pin. Both are timed by TIM2 counting microseconds.

SysTick's millisecond is far too coarse for this. This lesson shows how to measure and wait for single microseconds, and the two traps that come with it: counter wrap-around and the interrupts that stretch your delays.

### What you will learn

- Why "count to N in a loop" is not a delay you can trust.
- How to turn TIM2 into a free-running microsecond counter.
- How `(uint16_t)(now - start)` works across the counter's wrap, and why the cast matters.
- A drift-free `wait_until()` for periodic signals.
- The DWT cycle counter: 1/72 µs resolution, built into the Cortex-M3.
- What interrupts do to short delays, and when hardware must take over.

### Before you start

Lessons 3.5 (the timer clock) and 4.2 (drift).

## In simple words

> A timer can be a stopwatch that never stops: it counts microseconds from 0 to 65 535 and starts again. To wait 10 µs, read it, and wait until it has moved on by 10.

At 72 MHz the CPU runs 72 instructions or so per microsecond. A loop that counts to some number does take time, but how much depends on what the compiler made of the loop, on the flash wait states, and on interrupts. Change the optimisation level and your 10 µs becomes 30. That is why serious code measures time with hardware.

TIM2 gets 72 MHz (the ×2 rule of lesson 3.5). Its prescaler divides by 72, so its counter advances exactly once per microsecond, as precisely as the crystal. It runs on its own, whatever the CPU is doing. Reading `TIM2->CNT` is like glancing at a stopwatch.

### Words to know

| Word | Meaning |
|---|---|
| Free-running | A counter that is never stopped or reset by the program |
| Wrap | 65 535 + 1 gives 0 again on a 16-bit counter |
| Resolution | The smallest step a timer can measure (here 1 µs) |
| Busy-wait | A loop that does nothing but check whether time is up |
| CYCCNT | The DWT's 32-bit count of CPU clock cycles |

## How it works

### Why not a NOP loop

```c
for (uint32_t i = 0; i < 72 * 10; i++) __NOP();   /* "10 us"? */
```

| What changes | Effect on the "delay" |
|---|---|
| optimisation `-O0` against `-Os` | 2 to 5 times longer or shorter |
| flash wait states (lesson 3.4) | slower on a real chip than in the simulator |
| a different clock | wrong by the clock ratio |
| an interrupt in the middle | longer by the interrupt's length |

A NOP loop is fine for "a few cycles, roughly" (a short pause after switching a pin). It is not a measurement.

### TIM2 as a microsecond counter

```c
RCC->APB1ENR |= RCC_APB1ENR_TIM2EN;
TIM2->PSC = 72 - 1;          /* 72 MHz / 72 = 1 MHz */
TIM2->ARR = 0xFFFF;          /* the whole 16 bits */
TIM2->EGR = TIM_EGR_UG;      /* make PSC take effect now */
TIM2->CR1 = TIM_CR1_CEN;
```

The counter goes 0, 1, 2, ..., 65 535, 0, 1, ...: one round every 65.536 ms. Module 6 explains every bit; here it is a stopwatch.

### Subtracting across the wrap

```c
void delay_us(uint16_t n) {
    uint16_t t0 = TIM2->CNT;
    while ((uint16_t)(TIM2->CNT - t0) < n) { }
}
```

Suppose `t0` = 65 530 and 10 µs pass: CNT is now 4. In 16-bit arithmetic, 4 − 65 530 = **10**. Right.

The `(uint16_t)` matters. C does the subtraction in 32 bits (`TIM2->CNT` is a 32-bit register), giving 4 − 65 530 = −65 526, which as an unsigned 32-bit number is 4 294 901 770: "more than n", and the delay ends at once. The cast keeps only the low 16 bits, which is exactly the counter's own arithmetic. It is the same idea as `ms - last` in lesson 4.1, only with 16 bits instead of 32.

Longest delay: 65 535 µs. For longer ones use milliseconds.

### A delay is "about n": jitter at both ends

| Source | Size |
|---|---|
| `t0` read just before the counter steps | up to 1 µs short |
| the loop checks every few cycles | up to ~0.1 µs long |
| the code around it (call, pin write) | a few tens of ns |
| an interrupt during the wait | as long as the interrupt |

For "at least n" add 1: `delay_us(n + 1)`.

### Periodic signals: wait until, not wait for

Lesson 4.2's rule again, in microseconds. Toggling with `delay_us(500)` would add the loop's own time to every half period and drift. Instead, keep a due time and wait until the counter reaches it:

```c
due += 500;
while ((int16_t)(TIM2->CNT - due) < 0) { }     /* not there yet: the difference is negative */
```

The signed cast reads the difference as −32 768 to +32 767: negative means "not yet", zero or positive means "due or past". It works as long as the target is less than 32 ms ahead.

### The DWT cycle counter

The Cortex-M3 has a cycle counter in its debug block (DWT): 32 bits, counting every CPU clock cycle. At 72 MHz that is 1/72 µs per count, wrapping every 59.6 s.

```c
CoreDebug->DEMCR |= CoreDebug_DEMCR_TRCENA_Msk;   /* switch the debug blocks on */
DWT->CYCCNT = 0;
DWT->CTRL |= DWT_CTRL_CYCCNTENA_Msk;              /* start counting */

void delay_cycles(uint32_t n) { uint32_t c0 = DWT->CYCCNT; while (DWT->CYCCNT - c0 < n) { } }
/* 10 us at 72 MHz: delay_cycles(10 * 72) */
```

| | TIM2 at 1 MHz | DWT CYCCNT |
|---|---|---|
| Resolution | 1 µs | 13.9 ns |
| Longest wait | 65.5 ms | 59.6 s |
| Uses up | a timer | nothing (part of the core) |
| Depends on the CPU clock | no (if PSC fits the clock) | yes: cycles, not µs |
| Exists on | every STM32 | Cortex-M3 / M4 / M7 (not M0) |

Both are good. TIM2 counts real microseconds whatever the CPU clock; the DWT costs no peripheral and is finer. This course uses TIM2 for microseconds and the DWT for measuring how long code takes.

### When software is not enough

An interrupt that fires during `delay_us(10)` stretches the pulse to 10 µs plus the interrupt. For a trigger pulse that is usually harmless (longer than 10 µs is still fine). For a signal whose every edge matters (a servo pulse, a tone, a stepper at full speed), the pin must be driven by the timer itself, with no CPU in the loop: output compare and PWM, Modules 6 and 7.

## The registers, explained

### TIM2 as a stopwatch

| Register | Value | Why |
|---|---|---|
| RCC_APB1ENR | bit 0 TIM2EN = 1 | TIM2 is on APB1 |
| TIM2_PSC | 71 | 72 MHz / (71 + 1) = 1 MHz |
| TIM2_ARR | 0xFFFF | count all 16 bits |
| TIM2_EGR | UG = 1 | load PSC now |
| TIM2_CR1 | CEN = 1 | count |
| TIM2_CNT | 0 to 65 535 | the microseconds |

```bits
TIM2_CR1
0 CEN = 1 the counter runs
```

### The DWT

| Register | Address | Use |
|---|---|---|
| CoreDebug DEMCR | 0xE000 EDFC | bit 24 TRCENA: power the DWT |
| DWT_CTRL | 0xE000 1000 | bit 0 CYCCNTENA: count |
| DWT_CYCCNT | 0xE000 1004 | the cycle count (read and write) |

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

static void us_timer_start(void) {                   /* TIM2 as a free-running microsecond counter */
    RCC->APB1ENR |= RCC_APB1ENR_TIM2EN;
    TIM2->PSC = 72 - 1;                              /* 72 MHz / 72 = 1 MHz: one count per microsecond */
    TIM2->ARR = 0xFFFF;                              /* all 16 bits, then back to 0 */
    TIM2->EGR = TIM_EGR_UG;                          /* load PSC now */
    TIM2->CR1 = TIM_CR1_CEN;
}

static uint16_t micros16(void) { return (uint16_t)TIM2->CNT; }

static void delay_us(uint16_t n) {                   /* about n microseconds, n up to 65 535 */
    uint16_t t0 = micros16();
    while ((uint16_t)(micros16() - t0) < n) { }      /* 16-bit subtraction: right across the wrap */
}

static void wait_until(uint16_t due) {               /* until the counter reaches "due" (at most 32 ms ahead) */
    while ((int16_t)(micros16() - due) < 0) { }
}

int main(void) {
    clock_72mhz();
    RCC->APB2ENR |= RCC_APB2ENR_IOPBEN;
    gpio_cfg(GPIOB, 12, GPIO_OUT_PP_50MHZ);          /* a 1 kHz square wave */
    gpio_cfg(GPIOB, 13, GPIO_OUT_PP_50MHZ);          /* a 10 us pulse every millisecond */
    us_timer_start();

    uint16_t due = micros16();
    for (;;) {
        due += 500;                                  /* the next edge, 500 us after the last DUE time */
        wait_until(due);
        GPIOB->ODR ^= 1u << 12;
        if (GPIOB->ODR & (1u << 12)) {               /* on each rising edge of PB12: */
            GPIOB->BSRR = 1u << 13;                  /*   PB13 high... */
            delay_us(10);                            /*   ...for 10 us... */
            GPIOB->BRR = 1u << 13;                   /*   ...then low */
        }
    }
}
```

### Line by line

1. `us_timer_start()` makes TIM2 count microseconds and never touches it again.
2. `micros16()` reads the counter as 16 bits; the cast documents that only 16 bits are meaningful.
3. `delay_us()` waits for a difference of n, safely across the wrap.
4. `wait_until()` uses a signed difference, so "past the due time" ends the wait too, even if the loop was late.
5. `due += 500` is lesson 4.2's timetable: PB12's edges stay 500 µs apart however long the pulse code takes.
6. The pins are set to 50 MHz: for microsecond edges the slowest output speed (2 MHz) would round them off.

## Try it

[Open in simulator](/simulator/?lesson=stm32-blue-pill-4-3)

### Step by step

1. Build and Run. Open the Logic Analyzer on PB12 and PB13 and zoom to a few milliseconds.
2. PB12: a square wave, 500 µs high, 500 µs low.
3. PB13: a short spike at each rising edge of PB12. Zoom in further: it lasts 10 µs.
4. CPU Registers: the TIM2 line shows PSC 71, ARR 65535 and CNT running.

### Experiments

- **Drop the cast.** Change `delay_us()`'s loop to `while (TIM2->CNT - t0 < n) { }`. Nearly every pulse stays 10 µs. Only a pulse that starts in the last few microseconds before the counter wraps ends early: in a 9-second run in the simulator, one pulse out of 9 000 came out at 4 µs. Rare, timing-dependent bugs like this are the hardest kind to find on a real board.
- **Use the DWT.** Set up the DWT as in this lesson and replace `delay_us(10)` with `delay_cycles(10 * 72)`. Same pulse, 72 times finer resolution.
- **Forget TRCENA.** Leave out the DEMCR line: CYCCNT reads 0 forever, `delay_cycles()` never ends, and the simulator says why.
- **Drift on purpose.** Replace `due += 500; wait_until(due);` with `delay_us(500);`. The square wave's period becomes slightly longer than 1 ms: the pulse code's 10 µs is added every other half.

## Mistakes the simulator catches

- **A 32-bit subtraction on a 16-bit counter.** What you see: an occasional short delay at the wrap. Fix: cast the difference to `uint16_t`.
- **PSC for the wrong clock.** What you see: every delay half as long as asked, when PSC = 35 is used because "APB1 is 36 MHz" while the timer really gets 72 MHz (the ×2 rule). Fix: PSC + 1 = the timer clock in MHz.
- **The DWT used without TRCENA.** What you see: a warning, and CYCCNT stays 0. Fix: `CoreDebug->DEMCR |= CoreDebug_DEMCR_TRCENA_Msk;` first.
- **A value above 65 535 for `delay_us()`.** What you see: a warning in the Build Log that the constant does not fit `uint16_t` (from a variable it is cut silently). Fix: use `delay_ms()` for long waits.

## Check yourself

1. Why does a NOP loop make a poor delay?
2. What PSC gives TIM2 one count per microsecond at 72 MHz? At 36 MHz with PPRE1 = / 1?
3. `t0` = 65 000, CNT = 300 now. How many microseconds have passed, and what does `(uint16_t)(CNT - t0)` give?
4. Why does `wait_until()` use a signed cast, while `delay_us()` uses an unsigned one?
5. What is the DWT's resolution at 72 MHz, and after how long does CYCCNT wrap?
6. When must a pulse be made by a timer's hardware instead of `delay_us()`?

### Answers

1. Its length depends on the compiler, the optimisation, the flash wait states and the interrupts; it measures nothing.
2. 71 at 72 MHz. At 36 MHz with / 1 the timer gets 36 MHz: PSC = 35.
3. 65 536 − 65 000 + 300 = 836 µs, and the cast gives exactly 836.
4. `wait_until()` must also end when the due time is already past (a positive difference); `delay_us()` only measures an elapsed time, which is never negative.
5. 1 / 72 MHz = 13.9 ns; 2³² / 72 MHz = 59.65 s.
6. When every edge must be exact even while interrupts run: servo pulses, tones, step pulses at speed. Output compare and PWM (Modules 6 and 7) do it with no CPU in the loop.
