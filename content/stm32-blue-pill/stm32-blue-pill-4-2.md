---
id: stm32-blue-pill-4-2
course: stm32-blue-pill
status: published
writer: PinForge team
circuit: led PB12 green; led PB13 red
test: run 5ms; mark; run 6100ms; expect period PB12 1000ms 0.2%; expect period PB13 1008ms 0.2%
tested: 2026-12-15
seo_title: STM32 timing without drift: blocking delays, time stamps and schedules that keep time
description: Why delay loops and "last = now" make an STM32 program's timing drift, and how "last += period" keeps it exact. A delay_ms() that waits at least n milliseconds, several jobs at different rates without blocking, catching up after a long stall, and why delays never belong in interrupts.
---
# Delays that do not drift

## What you will build

Two LEDs that are supposed to blink at exactly the same rate, once a second, from the same main loop and the same millisecond counter. The loop also does a "job" that takes a few milliseconds each time round, as real programs do (reading a sensor, updating a display). The green LED on PB12 keeps perfect time. The red LED on PB13 falls behind by 8 ms every second, about 11 minutes a day. The only difference between them is one line.

### What you will learn

- What drift is, and where it comes from.
- Why `delay_ms(n)` waits "about n" and how to make it "at least n".
- The two ways of scheduling a repeating job, and why one drifts.
- How to run several jobs at different rates in one loop, without blocking.
- What happens after a long stall, and how to choose between catching up and skipping.
- Why a delay must never be used inside an interrupt handler.

### Before you start

Lesson 4.1 (SysTick and `millis()`).

## In simple words

> A repeating job should be due a fixed time after it was **due** the last time, not a fixed time after it **ran** the last time.

Think of a train timetable. A train leaves at 9:00, 9:30, 10:00. If the 9:00 train leaves two minutes late, the next one still leaves at 9:30, not at 9:32. If the railway planned each departure "30 minutes after the last train actually left", every small delay would push the whole day later, and by evening the trains would be an hour off.

The red LED is planned like that bad railway: "500 ms after I last toggled". Each toggle happens a little late (the loop only looks every 8 ms), and every lateness is added to the schedule for good. The green LED follows the timetable: "500 ms after the last toggle was **due**". Its toggles are just as late, sometimes, but the lateness never adds up.

### Words to know

| Word | Meaning |
|---|---|
| Drift | A timing error that grows over time |
| Jitter | A timing error that comes and goes but does not grow |
| Blocking | Code that waits and does nothing else meanwhile |
| Due time | When a job should run next |
| Time stamp | A value of `ms` saved at some moment |
| Stall | A moment when the loop is held up much longer than usual |

## How it works

### delay_ms() is never exact

The simplest delay waits until `ms` has moved on by n:

```c
void delay_ms(uint32_t n) { uint32_t t = ms; while (ms - t < n) { } }
```

If it is called 0.9 ms after a tick, the first tick comes 0.1 ms later and counts as a whole millisecond. So it waits somewhere between n − 1 and n ms. `delay_ms(1)` can last 0.01 ms.

A safer version waits for a fresh tick first:

```c
void delay_ms(uint32_t n) {
    uint32_t t = ms;
    while (ms == t) { }          /* to the start of a millisecond */
    t = ms;
    while (ms - t < n) { }       /* then n whole milliseconds */
}
```

Now it waits between n and n + 1 ms: **at least** n, which is what most code needs (a sensor that wants 10 ms after a command is happy with 10.8, not with 9.2). In this lesson's loop it lasts 8 ms for `delay_ms(7)`, because the loop always calls it just after a tick.

### Why a delay-based blink drifts

```c
for (;;) { toggle(); delay_ms(500); }
```

Each pass takes 500 ms plus the remainder of a millisecond plus the toggle: about 501 ms. 0.2 % slow, 3 minutes a day. And as soon as the loop does anything else, its time adds up too. A delay measures the time from **now**, and "now" is always a bit late.

### Two ways to schedule

```timeline
@caption Due every 500 ms, checked every 8 ms: green stays on 1000 and 2000, red slides later each time
@scale 0 2100
@unit ms
@ticks 0, 500, 1000, 1500, 2000
green: 0-504 "off" a, 504-1000 "on" b, 1000-1504 "off" a, 1504-2000 "on" b, 2000-2100 a
red: 0-504 "off" a, 504-1008 "on" w, 1008-1512 "off" a, 1512-2016 "on" w, 2016-2100 a
```

| Line | When the next toggle is due | After a late toggle |
|---|---|---|
| `red = now;` | 500 ms after it ran | the lateness stays in the schedule: **drift** |
| `green += 500;` | 500 ms after it was due | the lateness is forgotten: only **jitter** |

The red LED's toggles are due at 504, 1008, 1512, 2016 ms...: each one adds the 4 ms it waited. The green LED's are due at 500, 1000, 1500, 2000 ms, always. Some of its toggles happen late (at 504), the next one on time (at 1000): it jitters by up to one loop pass, but in an hour it has toggled exactly 7 200 times.

### Many jobs, one loop

The same pattern runs any number of jobs at their own rates:

```c
static uint32_t t_led, t_button, t_display;
for (;;) {
    uint32_t now = ms;
    if (now - t_button  >=  10) { t_button  +=  10; read_button(); }    /* 100 times a second */
    if (now - t_led     >= 500) { t_led     += 500; toggle_led(); }     /* twice a second */
    if (now - t_display >= 200) { t_display += 200; show_value(); }     /* 5 times a second */
}
```

None of them waits. Each checks whether it is due, does a short piece of work, and lets the loop go on. This is called **cooperative** scheduling: it works as long as every job is short. A job that blocks for 300 ms delays all the others by 300 ms. That is why the long `delay_ms(500)` of the early lessons has to go once a program does more than one thing.

### After a long stall

Suppose the loop is held up once for 3 seconds (a slow SD card, a debugger break). With `t += 500`, the job is now 6 periods behind, and on the next six passes it runs six times in quick succession: it **catches up**. For a clock counting seconds that is exactly right. For an LED or a display it looks odd. To **skip** missed periods instead and stay on the timetable:

```c
if (now - t >= 500) {
    t += 500 * ((now - t) / 500);    /* jump over every period that was missed */
    toggle_led();
}
```

| Job | After a stall |
|---|---|
| a clock, a counter of events, a sample rate | catch up |
| an LED, a display refresh, a status message | skip |

### Never wait inside an interrupt

`ms` only moves forward when SysTick's interrupt runs. Code inside another interrupt handler with a higher priority blocks SysTick; a `delay_ms()` there waits for a tick that can never come, and the program hangs for good. Interrupt handlers must be short and never wait for time (Module 5).

## The registers, explained

No new registers: SysTick runs as in lesson 4.1. The two LEDs are plain outputs on GPIOB:

| Pin | CRH nibble | Job |
|---|---|---|
| PB12 | 0x2 (push-pull, 2 MHz) | green: `+= 500`, keeps time |
| PB13 | 0x2 | red: `= now`, drifts |

```bits
GPIOB_CRH
23:20 PB13 = 0010 output, push-pull, 2 MHz
19:16 PB12 = 0010 output, push-pull, 2 MHz
```

## The code

```c
#include <stdint.h>
#include "stm32f1.h"

static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }

static void delay_ms(uint32_t n) {                   /* at least n whole milliseconds */
    uint32_t t = ms;
    while (ms == t) { }                              /* wait for the start of a millisecond... */
    t = ms;
    while (ms - t < n) { }                           /* ...then count n of them */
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
    gpio_cfg(GPIOB, 12, GPIO_OUT_PP_2MHZ);           /* green: the schedule that keeps time */
    gpio_cfg(GPIOB, 13, GPIO_OUT_PP_2MHZ);           /* red: the one that drifts */
    SysTick_Config(72000000 / 1000);

    uint32_t green = 0, red = 0;
    for (;;) {
        delay_ms(7);                                 /* "the work": a job that takes 7 ms */
        uint32_t now = ms;
        if (now - green >= 500) {                    /* due 500 ms after it was last DUE */
            green += 500;
            GPIOB->ODR ^= 1u << 12;
        }
        if (now - red >= 500) {                      /* due 500 ms after it last RAN: drifts */
            red = now;
            GPIOB->ODR ^= 1u << 13;
        }
    }
}
```

### Line by line

1. `delay_ms()` waits for a fresh tick, then n ticks: at least n ms.
2. `delay_ms(7)` stands for real work. Each pass of the loop lasts 8 ms: 7 plus the wait for the next tick.
3. Both LEDs use the same test, `now - x >= 500`, which is safe at the wrap (lesson 4.1).
4. Green moves its time stamp by exactly 500: the timetable.
5. Red sets its time stamp to the moment it noticed: every lateness becomes part of the schedule.

## Try it

[Open in simulator](/simulator/?lesson=stm32-blue-pill-4-2)

### Step by step

1. Build and Run. The two LEDs start together.
2. Open the Logic Analyzer on PB12 and PB13 and let it run for 10 seconds. The red edges slide further and further right of the green ones: 8 ms more each second.
3. Measure a green period between two rising edges: 1 000 ms on average (single halves can read 496 or 504). A red period: always 1 008 ms.

### Experiments

- **Change the work.** Use `delay_ms(2)` (a 3 ms pass). The red LED now drifts by 2 × 2 = 4 ms per second... or does it? Work out the first multiple of 3 that is at least 500, then check in the simulator.
- **A long stall.** Add, once, `if (ms > 2000 && ms < 2010) delay_ms(3000);` to the loop. Watch the green LED catch up with a burst of quick toggles after the stall. Then use the skipping version from this lesson and watch the difference.
- **The delay blink.** Replace the whole loop with `GPIOB->ODR ^= 1u << 12; delay_ms(500);`. Measure the period: a little over 1 000 ms, every time.

## Mistakes the simulator catches

- **Drift.** No warning (the code is legal), but the Logic Analyzer shows it at once: compare an edge with a fixed time after a few seconds. Fix: `t += period`, never `t = now`.
- **A delay in an interrupt.** What you see: the program hangs; the CPU Registers tab shows it stuck in the handler (IPSR is the interrupt's number). Fix: set a flag in the handler, wait in the main loop.
- **`ms` without `volatile`.** What you see: `delay_ms()` never returns. Fix: `volatile` (lesson 4.1).
- **A blocking job in a cooperative loop.** What you see: every other job late by the job's length (Logic Analyzer). Fix: split the job into short steps, each due at its own time.

## Check yourself

1. What is the difference between drift and jitter?
2. `delay_ms(n)` without the wait for a fresh tick: what is its shortest wait for n = 1?
3. A loop pass takes 8 ms. A job uses `t = now` and a period of 100 ms. What is its real period?
4. The same job with `t += 100`: what is its average period?
5. After a 2-second stall, a job with `t += 100` runs 20 times in a burst. When is that right, and how do you avoid it when it is not?
6. Why can `delay_ms()` hang a program when it is called inside an interrupt handler?

### Answers

1. Drift grows with time; jitter varies around the right time without growing.
2. Almost zero: if it starts just before a tick, that tick ends it.
3. The first multiple of 8 that is at least 100: 104 ms.
4. Exactly 100 ms; single periods are 96 or 104 ms.
5. When the job counts real time (a clock, a sample count). Otherwise, jump `t` over the missed periods: `t += 100 * ((now - t) / 100)`.
6. `ms` only moves in the SysTick interrupt. Inside a handler of the same or higher priority, SysTick cannot run, so `ms` never changes.
