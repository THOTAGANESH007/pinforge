---
id: stm32-blue-pill-2-5
course: stm32-blue-pill
status: published
writer: PinForge team
circuit: btn PA0
test: run 30ms; expect high PC13; press PA0; run 100ms; release PA0; run 50ms; expect low PC13; press PA0; run 100ms; release PA0; run 50ms; expect high PC13; press PA0; run 1200ms; release PA0; run 50ms; mark; run 2000ms; expect period PC13 250ms 5%; press PA0; run 100ms; release PA0; run 50ms; expect high PC13; mark; run 500ms; expect toggles PC13 = 0
tested: 2026-12-15
seo_title: STM32 Blue Pill lab: one button, short and long presses, three LED modes
description: Lab for Module 2. A debounced button on PA0 controls the board's LED: a short press switches it on and off, holding it for a second makes it blink. Press events, press duration and a three-state machine, all without blocking.
---
# Lab: button-controlled LED

## What you will build

One button, one LED, three behaviours. A **short press** on PA0 switches the board's LED on, the next short press switches it off. **Holding** the button for one second makes the LED blink four times a second; a short press then switches it off.

Phones, watches and appliances do this all the time: one button, different meanings for a tap and a long hold. Building it needs everything from Module 2 (a pulled-up input, debouncing) plus two new ideas: measuring how long a press lasts, and a state machine with three states.

### What you will learn

- How to turn a debounced button into events: "short press" and "long press".
- How to measure how long a button has been held, without ever waiting.
- How to fire the long press while the button is still held, not on release.
- How a three-state machine (OFF, ON, BLINK) decides what each press does.
- How to blink from a time stamp instead of a delay.
- How to test a timing behaviour with the Logic Analyzer.

### Before you start

Lessons 1.3 (SysTick), 2.2 (pull-ups) and 2.3 (the sampling counter).

## In simple words

> The button reports what happened: a tap, or a hold. The LED's mode decides what that means.

Split the problem in two halves that do not know about each other:

1. **The button half** runs every millisecond in the SysTick interrupt. It debounces the pin (lesson 2.3), counts how long the button has been held, and raises one of two flags: "a short press happened" when the button is released before one second, or "a long press happened" the moment it has been held for one second.
2. **The LED half** runs in the main loop. It keeps the mode (OFF, ON or BLINK), changes it when a flag comes, and drives the LED.

Keeping them apart makes each one simple, and lets you change the meaning of a press without touching the debouncing.

### Words to know

| Word | Meaning |
|---|---|
| Event | Something that happens once: a short press, a long press |
| Flag | A variable set by one part of a program to tell another part that an event happened |
| Short press | Pressed and released within one second |
| Long press | Held for one second; reported at that moment, while still held |
| Mode | The LED's state: OFF, ON or BLINK |
| Time stamp | The value of `ms` remembered at some moment, to measure time from it |

## How it works

### The rules, as a table

| Mode now | Short press | Long press |
|---|---|---|
| OFF | ON | BLINK |
| ON | OFF | BLINK |
| BLINK | OFF | stays BLINK |

```flow
@caption The LED's three modes and the presses that move between them
off(OFF) -> on(ON) : short
on -> off : short
off -> blink(BLINK) : long
on -> blink : long
blink -> off : short
```

### The button half: from samples to events

Every millisecond, in `SysTick_Handler()`:

1. **Debounce**, exactly as in lesson 2.3: a counter `n` from 0 to 10 follows the pin, and the stable level changes only at the ends.
2. **Time the hold**: while the stable level is "pressed", `held` goes up by one each millisecond.
3. **Long press**: when `held` reaches 1000, set the `long_press` flag. It fires once, at that exact millisecond, while the finger is still down. Holding longer does nothing more.
4. **Short press**: when the level goes back to "up", if `held` was under 1000, set the `short_press` flag. Then reset `held` to 0.

Why report the long press while the button is still held? Because people do not know when a second has passed: they hold until something happens. If the LED only started blinking on release, they would hold for three seconds and wonder.

### The LED half: a state machine and a time stamp

The main loop looks at the flags. A flag is cleared as soon as it is handled, so each event acts once:

```c
if (short_press) { short_press = 0; mode = (mode == OFF) ? ON : OFF; }
if (long_press)  { long_press = 0;  mode = BLINK; }
```

Then it drives the LED. In BLINK mode it must not use `delay_ms()`: a 125 ms wait would make the program miss button flags for 125 ms at a time. Instead it compares the time with a stamp:

```c
if (ms - last_toggle >= 125) { last_toggle += 125; toggle the LED; }
```

The loop goes round thousands of times a millisecond, checks the clock, and toggles only when 125 ms have passed. This pattern, "has it been long enough since X?", is how a program does several timed things at once without an operating system.

### Timing

| Behaviour | Value |
|---|---|
| Debounce time | 10 ms |
| Long press threshold | 1000 ms of stable "pressed" |
| BLINK toggle interval | 125 ms |
| BLINK period | 250 ms (4 Hz), duty cycle 50 % |

### Sharing flags with an interrupt

`short_press` and `long_press` are written in the interrupt and read and cleared in the main loop. They are `volatile` (lesson 1.3), and each is a single 32-bit variable, which the Cortex-M3 reads and writes in one instruction. Here that is enough. Lesson 5.5 covers the cases where it is not.

### On a real board

Any push button from PA0 to GND. With a real button, the debouncing matters: without it, a single short press would toggle the LED two or three times, and you would see it end up in a random state.

## The registers, explained

| Pin | Setting | Role |
|---|---|---|
| PA0 | nibble 0x8, ODR bit 0 = 1 | the button, input with pull-up |
| PC13 | nibble 0x2 | the board's LED (LOW = on) |

```bits
GPIOA_CRL
3:0 PA0 = 1000 input with pull (ODR0 = 1: up)
```

SysTick runs at 1 ms as in lesson 1.3. The LED is switched with BRR (on) and BSRR (off).

## The code

```c
#include <stdint.h>
#include "stm32f1.h"

#define BTN (1u << 0)                   /* PA0, to GND */
#define LED (1u << 13)                  /* PC13, LOW = on */
enum { OFF, ON, BLINK };

static volatile uint32_t ms, short_press, long_press;
static uint32_t n = 10, level = 1, held;

void SysTick_Handler(void) {            /* every 1 ms: the button half */
    ms++;
    if (GPIOA->IDR & BTN) { if (n < 10) n++; } else if (n > 0) n--;   /* debounce (lesson 2.3) */
    if (n == 0) level = 0; else if (n == 10) level = 1;
    if (!level) {                                     /* held */
        held++;
        if (held == 1000) long_press = 1;             /* one second: report it now, once */
    } else if (held) {                                /* just released */
        if (held < 1000) short_press = 1;
        held = 0;
    }
}

int main(void) {
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_IOPCEN;
    gpio_cfg(GPIOA, 0, GPIO_IN_PULL); GPIOA->BSRR = BTN;          /* pull-up */
    GPIOC->BSRR = LED; gpio_cfg(GPIOC, 13, GPIO_OUT_PP_2MHZ);     /* LED off from the start */
    SysTick->LOAD = 8000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;

    int mode = OFF;
    uint32_t last_toggle = 0;
    for (;;) {                                        /* the LED half */
        if (short_press) { short_press = 0; mode = (mode == OFF) ? ON : OFF; }
        if (long_press)  { long_press = 0; mode = BLINK; last_toggle = ms; GPIOC->BRR = LED; }

        if (mode == ON) GPIOC->BRR = LED;
        else if (mode == OFF) GPIOC->BSRR = LED;
        else if (ms - last_toggle >= 125) {           /* BLINK: toggle every 125 ms */
            last_toggle += 125;
            GPIOC->BSRR = (GPIOC->ODR & LED) ? LED << 16 : LED;
        }
    }
}
```

### Line by line

1. `enum { OFF, ON, BLINK };` names the three modes (0, 1, 2).
2. The handler's first two lines are lesson 2.3's debouncing, with `level` 0 for pressed.
3. While pressed, `held` counts milliseconds; at exactly 1000 the long-press flag is raised.
4. On release, a hold under 1000 ms becomes a short press; `held` goes back to 0 either way.
5. In `main()`, the LED's level is set before PC13 becomes an output, so the LED does not flash at start (lesson 1.4).
6. Each flag is cleared as soon as it is read, so it acts once.
7. Entering BLINK, the LED goes on and the time stamp starts; then it toggles every 125 ms, measured from the stamp, never with a delay.

## Try it

[Open in simulator](/simulator/?lesson=stm32-blue-pill-2-5)

### Do the lab properly

1. Draw the three modes and the arrows on paper before reading the code.
2. Build and Run. Tap the button: on. Tap: off. Hold it: after one second the LED starts blinking, while you are still holding. Tap: off.
3. Remove the bodies of `SysTick_Handler()` and the main loop and write them again from your drawing.

### Check your result

1. Logic Analyzer on PC13 in BLINK mode: 125 ms LOW, 125 ms HIGH, period 250 ms.
2. Hold the button for 3 seconds: the blinking starts at 1 s, and releasing does not change anything.
3. Tap very briefly (under 10 ms is hard by hand, but try): a tap too short to pass the debouncing is ignored.

### Extensions

- **Double tap.** Two short presses within 300 ms switch to a fast blink (10 Hz). You need the time of the last short press.
- **Brightness steps.** Later, with PWM (Module 7), make each short press step the LED through four brightness levels.

## Mistakes the simulator catches

- **Reporting the long press on release.** What you see: the LED only starts blinking when you let go, after an unknown hold. Fix: raise the flag when `held` reaches 1000.
- **A flag that is never cleared.** What you see: the mode changes again and again by itself. Why: the main loop acts on the same flag on every pass. Fix: clear it as soon as it is handled.
- **`delay_ms(125)` in BLINK mode.** What you see: presses are sometimes ignored, or acted on late. Why: during a delay the loop does not look at the flags. Fix: time stamps.
- **No debouncing.** What you see on a real button: a tap leaves the LED in a random state. Fix: the sampling counter.

## Check yourself

1. Why is the button handled in the SysTick interrupt and the LED in the main loop?
2. When exactly is the long press reported?
3. What happens if a short-press flag is not cleared after it is handled?
4. Why does BLINK mode use `ms - last_toggle >= 125` instead of `delay_ms(125)`?
5. The LED is ON. What does a long press do, and then a short press?
6. Why `last_toggle += 125` rather than `last_toggle = ms`?

### Answers

1. The interrupt runs every millisecond whatever the main loop is doing, so the button is sampled on time; the main loop is free to do the slower work of deciding and driving.
2. At the millisecond the button has been stably pressed for 1000 ms, while it is still held.
3. The main loop sees it on every pass and toggles the LED again and again.
4. A delay stops the loop from noticing new presses; comparing with a time stamp keeps the loop running.
5. The long press switches to BLINK; the short press then switches to OFF.
6. Adding 125 keeps the blink on an exact 125 ms grid even if the loop noticed a little late; `= ms` would let small delays add up.
