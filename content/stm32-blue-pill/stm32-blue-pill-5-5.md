---
id: stm32-blue-pill-5-5
course: stm32-blue-pill
status: published
writer: PinForge team
circuit: led PB12 green; led PB13 red; led PB14 yellow
test: run 5ms; run 500ms; expect high PB13; expect high PB12; expect high PB14
tested: 2026-12-15
seo_title: Sharing data with an interrupt on the STM32: race conditions, torn reads, critical sections, PRIMASK, BASEPRI and LDREX/STREX
description: What goes wrong when main() and an interrupt handler share variables on a Cortex-M3, and how to fix it. Torn reads of multi-word data, lost updates from read-modify-write, check-then-act, which accesses are atomic, critical sections with PRIMASK, BASEPRI, read-twice loops, and LDREX/STREX.
---
# Sharing data with an interrupt

## What you will build

A clock that sometimes runs backwards, and two ways to stop it. TIM2's interrupt keeps the time in two variables, 10 000 times a second: `t_lo` counts tenths of a millisecond (0 to 9) and `t_hi` counts milliseconds. The main loop reads the time over and over, three different ways, and checks one simple rule: **time never goes backwards**.

- The **red** LED (PB13) lights when the plain way of reading breaks the rule. It lights within milliseconds.
- The **green** LED (PB12) stays lit as long as reading with interrupts held off keeps the rule. It never goes out.
- The **yellow** LED (PB14) does the same for a third way: read, and read again if something moved.

This lesson is about the bugs that appear only when an interrupt comes at exactly the wrong moment: rare on the bench, certain in the field.

### What you will learn

- What a race condition is, and the three kinds you will meet: torn reads, lost updates, check-then-act.
- Which accesses the Cortex-M3 does in one piece, and which it does not.
- Critical sections with PRIMASK: `__disable_irq()`, and saving and restoring the old state.
- BASEPRI: holding off only the less urgent interrupts.
- Lock-free ways: read twice, a single writer per variable, LDREX/STREX.
- How to keep critical sections short.

### Before you start

Lessons 5.2 (priorities) and 5.4 (safe handlers).

## In simple words

> An interrupt can come between any two instructions. If the main loop needs two things to match, and the handler changes them in between, the main loop gets one old thing and one new thing.

Picture reading a clock that shows hours and minutes on two separate cards, flipped by someone else. You read the hour card: 9. You look away for a second. They flip both cards from 9:59 to 10:00. You read the minute card: 00. You think it is 9:00, an hour earlier than a moment ago.

That is exactly what happens to the red LED's reading. It reads `t_hi`, pauses, then reads `t_lo`. If the interrupt rolls `t_lo` from 9 to 0 and adds one to `t_hi` in between, the result is 10 tenths too small: time went backwards. The other two readings either stop the interrupt from coming in between, or notice that it did and read again.

### Words to know

| Word | Meaning |
|---|---|
| Race condition | A bug that depends on the timing of an interrupt |
| Atomic | Done in one step that nothing can come between |
| Torn read | Two parts of a value read at different times, so they do not match |
| Lost update | A change made by the handler overwritten by the main loop (or the reverse) |
| Critical section | A piece of code that runs with interrupts held off |
| PRIMASK | The Cortex-M3 bit that holds off all interrupts with configurable priority |
| BASEPRI | A threshold: holds off interrupts at or below a priority |

## How it works

### Three kinds of race

| Kind | Example | What goes wrong |
|---|---|---|
| Torn read | reading `t_hi` then `t_lo` | an update between the two reads: they do not belong together |
| Lost update | `count = count - taken;` in main, `count++` in the handler | main reads `count`, the handler adds 1, main writes its old value minus `taken`: the handler's +1 is gone |
| Check-then-act | `if (button up) red_off();` | the interrupt comes after the check; when main acts, the check is out of date |

The third kind happened while this module was being written. A main loop read a button, was interrupted for 20 ms by a slow handler, and on return switched an LED off because the button **had been** up 20 ms earlier. It had been pressed in the meantime. The cure there was to let the button's own handler decide (lesson 5.2's final code).

### What is atomic on the Cortex-M3

| Access | Atomic? |
|---|---|
| Read or write of an aligned 8, 16 or 32-bit variable | yes: one instruction |
| `x++`, `x |= bit`, `x = x - n` | **no**: read, change, write are three instructions |
| A 64-bit variable | not guaranteed: treat it as two words |
| A struct, an array, two related variables | no |
| GPIO BSRR / BRR writes | yes: built for it (lesson 1.4) |

`volatile` does not make anything atomic. It only makes the compiler read and write the variable every time; the read-change-write of `x++` is still three steps.

### Cure 1: a critical section with PRIMASK

```c
uint32_t pm = __get_PRIMASK();     /* 1 if interrupts were already held off */
__disable_irq();                   /* PRIMASK = 1: no interrupt can start */
/* ... the reads or writes that must stay together ... */
__set_PRIMASK(pm);                 /* back to what it was */
```

An interrupt that arrives during the critical section is not lost: it waits, pending, and runs the moment PRIMASK is cleared. Two rules:

- **Restore, do not just enable.** If you write `__enable_irq()` at the end and the code was called from a place that had already disabled interrupts, you switch them on too early for that place. Saving and restoring PRIMASK always gives back the right state.
- **Keep it short.** Every microsecond inside is a microsecond of extra latency for every interrupt. Here the pause makes it 20 µs, which TIM2's 100 µs period can stand; a real critical section is a few instructions.

### Cure 2: BASEPRI, for the urgent ones

PRIMASK holds off everything. BASEPRI holds off only interrupts whose priority number is at or above a threshold, and lets the more urgent ones through:

```c
__set_BASEPRI(2 << 4);     /* hold off priorities 2 to 15; 0 and 1 still run */
/* ... */
__set_BASEPRI(0);          /* 0 means "no threshold" */
```

Use it when the shared data belongs to a handler of priority 2 or less urgent, and a priority-0 handler (a motor safety stop, say) must never wait.

### Cure 3: read until it holds still

```c
do { h = t_hi; l = t_lo; } while (h != t_hi);
```

If `t_hi` changed while you read, the pair may be torn, so read again. It never blocks interrupts. It works here because every update that could tear the pair also changes `t_hi`. It suits a value that a handler writes and the main loop only reads.

### Cure 4: one writer per variable

Many races disappear if each variable has exactly one writer:

| Variable | Written by | Read by |
|---|---|---|
| `presses` (lesson 5.4) | the handler only | `main()` |
| a ring buffer's `head` | the handler only (it adds bytes) | `main()` |
| a ring buffer's `tail` | `main()` only (it takes bytes) | the handler |

Instead of `main()` doing `presses = 0`, it keeps its own copy of the last value it handled and compares. Module 9's ring buffer works the same way, with no critical section at all.

### Cure 5: LDREX and STREX

The Cortex-M3 has a pair of instructions for "change this word only if nobody else did meanwhile". LDREX reads and marks the address; STREX writes only if the mark is still there, and says whether it did. Taking an interrupt clears the mark.

```c
static void atomic_add(volatile uint32_t *p, uint32_t n) {
    uint32_t v;
    do { v = __LDREXW(p) + n; } while (__STREXW(v, p));   /* 1 = an interrupt came in between: again */
}
```

It never blocks interrupts and never loses an update. It is what C11's `atomic_fetch_add` compiles to on this chip.

| Cure | Blocks interrupts? | Good for |
|---|---|---|
| PRIMASK | all, briefly | any short group of accesses |
| BASEPRI | the less urgent ones | when an urgent handler must never wait |
| Read twice | none | values written by a handler, read by main |
| One writer | none | counters, buffers |
| LDREX / STREX | none | read-modify-write of one word |

## The registers, explained

| Register | How to reach it | Value |
|---|---|---|
| PRIMASK | `__disable_irq()`, `__enable_irq()`, `__get_PRIMASK()`, `__set_PRIMASK()` | 1 = hold off every interrupt but NMI and HardFault |
| BASEPRI | `__set_BASEPRI()` | 0 = off; otherwise hold off priority numbers ≥ value (top 4 bits) |
| FAULTMASK | `__set_FAULTMASK()` | holds off even HardFault: not for application code |

```bits
BASEPRI
7:4 BASEPRI = 0010 hold off priorities 2 to 15
3:0 - = 0000 not implemented on the STM32F1
```

These are core registers, not memory: they are read and written with the MRS and MSR instructions that the functions above wrap.

## The code

```c
#include <stdint.h>
#include "stm32f1.h"

/* A clock kept in two words by TIM2's interrupt, 10 000 times a second:
   t_lo counts tenths of a millisecond (0 to 9), t_hi counts milliseconds. */
static volatile uint32_t t_hi, t_lo;

void TIM2_IRQHandler(void) {
    TIM2->SR = ~TIM_SR_UIF;
    if (++t_lo == 10) { t_lo = 0; t_hi++; }          /* the two words change one after the other */
}

static void pause(void) {                            /* stands for whatever runs between two reads; */
    for (volatile int i = 0; i < 100; i++) { }       /* about 20 us here, to make the race show up quickly */
}

static uint32_t read_unsafe(void) {                  /* two reads, nothing to keep them together */
    uint32_t h = t_hi;
    pause();
    uint32_t l = t_lo;
    return h * 10 + l;
}

static uint32_t read_safe(void) {                    /* the same two reads, with interrupts held off */
    uint32_t pm = __get_PRIMASK();                   /* remember whether they were already off */
    __disable_irq();
    uint32_t h = t_hi;
    pause();
    uint32_t l = t_lo;
    __set_PRIMASK(pm);                               /* put back what was there */
    return h * 10 + l;
}

static uint32_t read_twice(void) {                   /* no masking: read until nothing changed under us */
    uint32_t h, l;
    do {
        h = t_hi;
        pause();
        l = t_lo;
    } while (h != t_hi);                             /* the high word moved: the pair may be torn, try again */
    return h * 10 + l;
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
    RCC->APB2ENR |= RCC_APB2ENR_IOPBEN;
    RCC->APB1ENR |= RCC_APB1ENR_TIM2EN;
    for (int p = 12; p <= 14; p++) gpio_cfg(GPIOB, p, GPIO_OUT_PP_2MHZ);
    GPIOB->BSRR = (1u << 12) | (1u << 14);           /* green and yellow on: "no error yet" */

    TIM2->PSC = 72 - 1;                              /* 1 MHz */
    TIM2->ARR = 100 - 1;                             /* an update every 100 us */
    TIM2->EGR = TIM_EGR_UG;
    TIM2->SR = 0;
    TIM2->DIER = TIM_DIER_UIE;
    TIM2->CR1 = TIM_CR1_CEN;
    NVIC_EnableIRQ(TIM2_IRQn);

    uint32_t last_u = 0, last_s = 0, last_t = 0;
    for (;;) {                                       /* time must never go backwards */
        uint32_t u = read_unsafe();
        if (u < last_u) GPIOB->BSRR = 1u << 13;      /* red on: the unsafe read went back in time */
        last_u = u;
        uint32_t s = read_safe();
        if (s < last_s) GPIOB->BRR = 1u << 12;       /* green off: the masked read failed (it should not) */
        last_s = s;
        uint32_t t = read_twice();
        if (t < last_t) GPIOB->BRR = 1u << 14;       /* yellow off: the read-twice failed (it should not) */
        last_t = t;
    }
}
```

### Line by line

1. The handler updates `t_lo`, and at its rollover `t_hi`: two separate writes that the main loop can see half-done.
2. `pause()` stands for whatever might run between two reads in a real program. It is long here so the race shows up within milliseconds instead of once a week.
3. `read_unsafe()` is the natural way to write it, and it is wrong.
4. `read_safe()` saves PRIMASK, disables interrupts, reads, and restores PRIMASK.
5. `read_twice()` repeats the reads while `t_hi` keeps changing.
6. The main loop checks each reading against its previous one. Red means the unsafe one went backwards; green or yellow going out would mean a cure failed.

## Try it

[Open in simulator](/simulator/?lesson=stm32-blue-pill-5-5)

### Step by step

1. Build and Run. Red lights within a few milliseconds. Green and yellow stay on.
2. Let it run for a minute: green and yellow still on.
3. Shorten `pause()` to 10 rounds. Red may light later, or in this exact program not at all: the loop and the timer can fall into step, so that the interrupt never lands in the window. Now add one line to the loop (count the passes in a variable, say) and run again: red lights within milliseconds. A race you cannot see is not a race you do not have, and a smaller window is not a fix.

### Experiments

- **Break the cure.** In `read_safe()`, move `__disable_irq()` after `uint32_t h = t_hi;`. Green goes out: one unprotected read is enough.
- **Enable instead of restore.** Call `read_safe()` from inside another critical section and end it with `__enable_irq()`. The outer section is now unprotected: work out where.
- **BASEPRI.** Give TIM2 priority 3 (`NVIC_SetPriority(TIM2_IRQn, 3)`) and protect `read_safe()` with `__set_BASEPRI(3 << 4)` ... `__set_BASEPRI(0)` instead of PRIMASK. Green stays on. Try `__set_BASEPRI(4 << 4)`: TIM2 (3) gets through, and green goes out.
- **A lost update.** Add `static volatile uint32_t events;`, `events++` in the handler, and `events = events - 1` in the main loop whenever `events > 0`, counting in a separate variable how many the loop took. After a while, compare the counts.

## Mistakes the simulator catches

- **A torn read.** No warning (the code is legal C), but this lesson's check catches it: time going backwards. Fix: a critical section or the read-twice loop.
- **A critical section that never ends.** What you see: every interrupt stops (SysTick too, so `ms` freezes); the CPU Registers tab shows `PRIMASK 1` while the main loop runs. Fix: restore PRIMASK on every path out, including early `return`s.
- **A long critical section.** What you see: interrupts late in the Logic Analyzer; serial bytes lost (Module 9). Fix: copy the data out quickly and work on the copy.
- **`volatile` taken for atomic.** No warning. Fix: `x++` on shared data needs one of the cures.

## Check yourself

1. Why can the unsafe read return a time 10 tenths too early?
2. Is `t_lo++` in the main loop safe if the handler also writes `t_lo`? Why?
3. Why save and restore PRIMASK instead of calling `__enable_irq()`?
4. An interrupt request arrives during a critical section. What happens to it?
5. When is BASEPRI better than PRIMASK?
6. Why does the read-twice loop compare `t_hi` and not `t_lo`?

### Answers

1. It reads `t_hi` before the rollover and `t_lo` after it: the old millisecond with the new tenth 0.
2. No: `t_lo++` is a read, an add and a write; a handler run in between is overwritten.
3. The code may be called where interrupts were already off; enabling them would end the caller's critical section early.
4. It stays pending and runs as soon as PRIMASK is cleared; it is delayed, not lost (unless the same request comes again meanwhile).
5. When a more urgent interrupt must never be delayed: BASEPRI holds off only priorities at or below the threshold.
6. Every update that can tear the pair changes `t_hi`. An update that changes only `t_lo` cannot tear it (the old `t_hi` still goes with the new `t_lo`), so checking `t_lo` would only make the loop retry for nothing.
