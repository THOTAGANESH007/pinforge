---
id: stm32-blue-pill-1-3
course: stm32-blue-pill
status: published
writer: PinForge team
test: run 30ms; expect low PC13; run 250ms; expect high PC13; mark; run 2600ms; expect period PC13 500ms 3%; expect toggles PC13 >= 9
tested: 2026-12-15
seo_title: Blink the Blue Pill PC13 LED: from a flowchart to register-level C
description: The classic first STM32 program done properly. Plan it as a flowchart, set up PC13 with RCC and CRH, switch it with BRR and BSRR, time it with a SysTick millisecond counter, and measure 2 Hz and 50 percent.
---
# Blink the PC13 LED

## What you will build

The Blue Pill's own LED blinking twice a second: 250 ms on, 250 ms off, forever. This time the waits are exact, timed by **SysTick**, the Cortex-M3's built-in timer, instead of lesson 0.6's counting loop.

It is the "Hello, world" of microcontrollers, and it holds the shape of every embedded program: set up once, then repeat forever. You will design it the way engineers do, from a flowchart, then turn each box into C.

### What you will learn

- How to plan a program as a flowchart before writing C.
- The structure of every embedded program: setup, then an endless loop.
- Why a blink needs a delay, and how short the program's loop is without one.
- How a SysTick millisecond counter and `delay_ms()` work, line by line.
- Why LOAD is 8000 − 1 at 8 MHz.
- How to calculate period, frequency and duty cycle.

### Before you start

Lessons 1.1 (RCC) and 1.2 (CRL and CRH). Lesson 0.1 explains why this LED lights when PC13 is LOW.

## In simple words

> A program for a microcontroller never ends. It sets things up once, then repeats the same few steps for as long as it has power.

In plain words, the blink is three steps:

1. Make PC13 an output.
2. Switch the LED on, wait a quarter of a second, switch it off, wait a quarter of a second.
3. Go back to step 2.

The waiting is the important part. The chip runs at 8 MHz: eight million clock ticks every second, one or two per instruction. Without a pause, the LED would switch about a million times a second and look dimly lit, never blinking.

Think of a lighthouse keeper: the setup is climbing the tower and lighting the lamp; the routine, all night, is uncover, count, cover, count. The counting is what turns light into a signal. Our counting is done by SysTick.

### Words to know

| Word | Meaning |
|---|---|
| Flowchart | A drawing of a program's steps as boxes and arrows |
| Setup | The code that runs once at the start |
| Main loop | The code that repeats forever after the setup |
| SysTick | A 24-bit down-counting timer built into every Cortex-M3 |
| Interrupt | A signal that makes the CPU pause, run a short function, and come back |
| Period | The time of one full on-and-off cycle |
| Frequency | Periods per second, in hertz (Hz) |
| Duty cycle | The share of the period the LED is on |

## How it works

### Start with a flowchart

```flow
@dir down
@caption The blink program: the setup runs once, then the main loop forever
start(Start) -> setup[port C clock on\nPC13 an output\nstart the 1 ms tick] -> on[LED on: PC13 LOW] -> w1[wait 250 ms] -> off[LED off: PC13 HIGH] -> w2[wait 250 ms]
w2 -> on : main loop, forever
```

The arrow back from the last box has no exit. In embedded work that is normal: there is no operating system to return to. A flowchart takes two minutes and catches mistakes before they are code: a missing wait, a step in the wrong order, a loop that never repeats.

### From flowchart to C

| Box | C |
|---|---|
| port C clock on | `RCC->APB2ENR \|= RCC_APB2ENR_IOPCEN;` |
| PC13 an output | `gpio_cfg(GPIOC, 13, GPIO_OUT_PP_2MHZ);` |
| start the 1 ms tick | three SysTick lines |
| loop forever | `for (;;) { ... }` |
| LED on: PC13 LOW | `GPIOC->BRR = 1u << 13;` |
| wait 250 ms | `delay_ms(250);` |
| LED off: PC13 HIGH | `GPIOC->BSRR = 1u << 13;` |

### How long is the loop without a delay?

Without the waits, the loop compiles to a handful of instructions: two stores and a branch, plus loading the constant. At 8 MHz that is well under a microsecond per trip: over a million on-off cycles per second. We need each half to last 250 ms, a quarter of a million times longer.

### SysTick: a kitchen timer that rings every millisecond

SysTick is part of the Cortex-M3 core itself, not one of ST's peripherals: it works the same on every Cortex-M3 chip, and it needs no RCC clock bit. It works like this:

1. It counts down from the value in its LOAD register, one step per CPU clock tick.
2. When it reaches 0, it reloads that value and carries on, and it raises an **interrupt**.
3. The interrupt makes the CPU pause, run the function `SysTick_Handler()`, then continue exactly where it was.
4. Our `SysTick_Handler()` adds 1 to a counter, `ms`.

So `ms` goes up by one every millisecond, in the background, whatever the main loop is doing. Module 4 covers SysTick in depth; here it is our clock.

### Why 8000 − 1

After reset the CPU runs at 8 MHz from the HSI: 8000 ticks per millisecond. SysTick counts from LOAD down to 0 **inclusive**, which is LOAD + 1 ticks. So LOAD = 8000 − 1 = 7999 gives exactly 8000 ticks: 1 ms.

`LOAD = SYSCLK / 1000 − 1 = 8 000 000 / 1000 − 1 = 7999`

When Module 3 raises the clock to 72 MHz, this becomes 72 000 − 1. Forget to change it and every "millisecond" lasts a ninth of a millisecond.

### How delay_ms() waits

```c
static void delay_ms(uint32_t n) { uint32_t t = ms; while (ms - t < n); }
```

It remembers `ms` when it starts, then waits until `ms` has gone up by `n`. Writing `ms - t < n` rather than `ms < t + n` is deliberate: unsigned subtraction gives the right answer even when `ms` wraps from 0xFFFF FFFF back to 0, after about 49.7 days. Lesson 4.2 shows why.

### Worked example: period, frequency, duty

| Quantity | Calculation | Value |
|---|---|---|
| LED on | first delay | 250 ms |
| LED off | second delay | 250 ms |
| Period | on + off | 500 ms |
| Frequency | 1 / period | 1 / 0.5 s = **2 Hz** |
| Duty cycle (LED on) | on / period | **50 %** |

```wave
@caption PC13 over one second: LOW is LED on (the board's LED is active-low)
@ticks "0" 0, "250 ms" 1, "500 ms" 2, "750 ms" 3, "1 s" 4
!PC13: 01010 ; LED on, LED off, LED on, LED off
```

### Where you will see this

Blinking is how devices talk without a screen: a router's activity light, a smoke alarm's "I am alive" flash, a boiler's error code (three blinks, pause, two blinks). Each one is a setup and a loop like this one.

### On a real board

This program runs unchanged on a real Blue Pill: the LED is on PC13 on almost every version of the board. The timing will match the simulator's to within the HSI's accuracy, about 1 % at room temperature. Module 3 switches to the crystal for better accuracy.

## The registers, explained

### GPIOC_BSRR and GPIOC_BRR: HIGH and LOW

| Register | Address | Writing 1 to bit 13 | Writing 0 |
|---|---|---|---|
| GPIOC_BSRR | 0x4001 1010 | PC13 goes HIGH: LED off | nothing changes |
| GPIOC_BRR | 0x4001 1014 | PC13 goes LOW: LED on | nothing changes |

Because writing 0 does nothing, `GPIOC->BRR = 1u << 13;` touches PC13 only; the other 15 pins of port C keep their states, in a single write. Lesson 1.4 explains why that matters.

### SysTick: the 1 ms tick

| Register | Value | Why |
|---|---|---|
| `SysTick->LOAD` | 8000 − 1 | 8000 ticks of 8 MHz = 1 ms |
| `SysTick->VAL` | 0 | Clear the count, so the first tick is a full millisecond |
| `SysTick->CTRL` | 7 | Bit 0 starts it, bit 1 enables its interrupt, bit 2 counts CPU clock ticks |

```bits
SysTick_CTRL
2 CLKSOURCE = 1 the CPU clock (HCLK)
1 TICKINT = 1 interrupt at every reload
0 ENABLE = 1 counting
```

With CLKSOURCE = 0, SysTick counts HCLK / 8 instead: 1 MHz here, and every "millisecond" would last 8 ms.

## The code

```c
#include <stdint.h>
#include "stm32f1.h"

/* a millisecond counter and a wait, built on SysTick (Module 4) */
static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }
static void delay_ms(uint32_t n) { uint32_t t = ms; while (ms - t < n); }

int main(void) {
    RCC->APB2ENR |= RCC_APB2ENR_IOPCEN;         /* port C gets its clock */
    gpio_cfg(GPIOC, 13, GPIO_OUT_PP_2MHZ);       /* PC13: push-pull output, 2 MHz */

    SysTick->LOAD = 8000 - 1;                    /* 1 ms at 8 MHz */
    SysTick->VAL = 0;
    SysTick->CTRL = 7;                           /* CPU clock, interrupt, on */

    for (;;) {
        GPIOC->BRR = 1u << 13;                   /* PC13 LOW: LED on */
        delay_ms(250);
        GPIOC->BSRR = 1u << 13;                  /* PC13 HIGH: LED off */
        delay_ms(250);
    }
}
```

### Line by line

1. `static volatile uint32_t ms;` is the millisecond counter. `static` keeps it private to this file; `volatile` tells the compiler it changes behind its back (in the interrupt). Without `volatile`, the compiler may read `ms` once and wait forever. Globals start at 0 (lesson 0.4).
2. `void SysTick_Handler(void) { ms++; }` runs once per millisecond. The name must be exactly this: the vector table points at it by name (lesson 0.4).
3. `delay_ms()` waits until `n` milliseconds have passed.
4. The RCC and `gpio_cfg()` lines set up PC13 (lessons 1.1 and 1.2).
5. The three SysTick lines set the reload value, clear the count, start the timer with its interrupt.
6. The loop: LED on, wait, LED off, wait, forever.

### What happens when it runs

| Time | Event |
|---|---|
| 0 ms | Setup: PC13 becomes an output, LOW at once (see below) |
| 0 ms | LED on |
| every 1 ms | SysTick interrupt: `ms` + 1 (a fraction of a microsecond of work) |
| 250 ms | LED off |
| 500 ms | LED on again, and so on |

A detail in the first line: when PC13 becomes an output, it drives whatever its ODR bit holds, and ODR resets to 0. So PC13 goes LOW at once and the LED flashes on a few microseconds before the BRR line even runs. Harmless here; for a relay or a motor it would not be (lesson 1.4 shows how to set the level first).

## Try it

[Open in simulator](/simulator/?lesson=stm32-blue-pill-1-3)

### Step by step

1. Build and Run. The LED blinks twice a second.
2. Logic Analyzer, PC13: 250 ms LOW, 250 ms HIGH; 2 Hz, 50 %.
3. CPU Registers: `SysTick on load 7999`.

### Experiments

- **Faster.** Make both waits 50 ms: ten blinks a second.
- **A flash.** On 100 ms, off 900 ms: one short flash per second, duty cycle 10 %.
- **No delay.** Remove both `delay_ms()` lines. The LED looks dim, not blinking; zoom in on the Logic Analyzer to see a pulse train under a microsecond per cycle.
- **The wrong tick.** Make LOAD `1000 - 1`. Every "millisecond" lasts an eighth of one: the LED blinks eight times faster.
- **CLKSOURCE = 0.** Make CTRL 3. SysTick counts HCLK / 8: the blink is eight times slower.

## Mistakes the simulator catches

- **Forgetting the port's clock.** What you see: the LED never lights; GPIOC is `(clock off)`. Fix: the RCC line first.
- **Forgetting `volatile` on `ms`.** What you see: the LED turns on and stays on. Why: at `-Os` the compiler may keep `ms` in a CPU register inside `delay_ms()`. Fix: shared variables are `volatile`.
- **A misspelled handler.** What you see: the program freezes at the first tick. Why: `Systick_Handler` is a new, unused function; the real slot keeps the default handler, an endless loop. Fix: `SysTick_Handler`, exactly.
- **HIGH for on.** What you see: the LED is on when you expected it off. Why: the board's LED is active-low. Fix: BRR (LOW) for on.

## Check yourself

1. Why must the loop never end?
2. What value of LOAD gives a 10 ms tick at 8 MHz?
3. What does bit 1 of SysTick_CTRL do?
4. On 300 ms, off 700 ms: period, frequency and duty cycle?
5. Why `ms - t < n` and not `ms < t + n`?
6. Why does PC13 go LOW the moment it becomes an output?

### Answers

1. There is nothing to return to; the device must keep working while it has power.
2. 80 000 − 1 (80 000 ticks of 8 MHz = 10 ms).
3. TICKINT: it makes SysTick raise an interrupt each time it reloads.
4. Period 1 s, frequency 1 Hz, duty cycle 30 %.
5. The subtraction gives the right answer even when `ms` wraps around to 0; the addition can overflow and stop waiting too early.
6. An output drives its ODR bit, and ODR resets to 0.
