---
id: stm32-blue-pill-1-6
course: stm32-blue-pill
status: published
writer: PinForge team
circuit: bar PA0 8
test: run 30ms; expect bits PA0 8 = 0x01; run 100ms; expect bits PA0 8 = 0x02; run 600ms; expect bits PA0 8 = 0x80; run 100ms; expect bits PA0 8 = 0x40; run 600ms; expect bits PA0 8 = 0x01; run 100ms; expect bits PA0 8 = 0x02; mark; run 4300ms; expect period PA0 1400ms 3%; expect period PA7 1400ms 3%
tested: 2026-12-15
seo_title: STM32 Blue Pill lab: a knight-rider LED chaser on eight LEDs
description: Lab for Module 1. One lit LED runs from PA0 to PA7 and back, 100 ms per step, planned as a tiny state machine with a position and a direction, switched with one BSRR write per step, then measured.
---
# Lab: knight-rider on eight LEDs

## What you will build

Eight LEDs in a row on PA0 to PA7. One of them is lit at a time, and the light runs from PA0 to PA7, turns round, runs back to PA0, and so on forever, one step every 100 ms: the scanner on the front of the car in an old TV series.

This lab puts Module 1 together: the port's clock (1.1), eight pins configured in one write (1.2), SysTick timing (1.3), and BSRR to change several pins in a single write (1.4). It adds one new idea: planning a program as a small **state machine**.

### What you will learn

- How to plan a behaviour on paper before coding it.
- How a position and a direction describe the whole state of the chaser.
- Why the obvious first version lights the end LEDs twice as long.
- How one BSRR write lights one LED and switches the other seven off.
- How to work out the period of a pattern and check it with the Logic Analyzer.
- How to extend the pattern without rewriting it.

### Before you start

Lessons 1.1 to 1.4.

## In simple words

> The chaser only needs to remember two things: which LED is lit, and which way the light is moving.

Write the sequence down: PA0, PA1, PA2, ..., PA7, then PA6, PA5, ..., PA0, then PA1 again. Each step, the light moves one place; at either end, it turns round. That is all.

A program that remembers "where am I" and "which way am I going" and updates them each step is a **state machine**: a fixed set of facts (the **state**) and a rule that turns the current state into the next one. Traffic lights, washing machines and vending machines are all state machines. This is the smallest useful one.

### Words to know

| Word | Meaning |
|---|---|
| State | The facts a program keeps to know what to do next: here, position and direction |
| State machine | A state, plus the rule that gives the next state |
| Position | Which LED is lit: 0 for PA0 up to 7 for PA7 |
| Direction | +1 (moving up) or −1 (moving down) |
| Step | One update of the state, every 100 ms |

## How it works

### Plan it on paper first

| Step | Time | Lit | Position | Direction after the step |
|---|---|---|---|---|
| 0 | 0 ms | PA0 | 0 | +1 |
| 1 | 100 ms | PA1 | 1 | +1 |
| ... | | | | |
| 7 | 700 ms | PA7 | 7 | turns to −1 |
| 8 | 800 ms | PA6 | 6 | −1 |
| ... | | | | |
| 14 | 1400 ms | PA0 | 0 | turns to +1 |
| 15 | 1500 ms | PA1 | 1 | +1 |

Each end LED is lit for **one** step, like every other LED. The whole pattern repeats every 14 steps: 14 × 100 ms = **1.4 s**.

### The steps, as a flowchart

```flow
@dir down
@caption The chaser: show the position, wait, turn round at an end, move one step
start(Start) -> setup[clock, PA0-PA7 outputs, 1 ms tick\npos = 0, dir = +1] -> show[light LED pos only] -> wait[wait 100 ms] -> edge{pos + dir outside 0..7?}
edge -> turn[dir = -dir] : yes
edge -> move[pos = pos + dir] : no
turn -> move
move -> show
```

### A common wrong version, and why it fails

A first idea is two loops: count up from 0 to 7, then down from 7 to 0.

```c
for (;;) {
    for (int i = 0; i <= 7; i++) { show(i); delay_ms(100); }
    for (int i = 7; i >= 0; i--) { show(i); delay_ms(100); }
}
```

It runs, but PA7 is shown at the end of the first loop and again at the start of the second: 200 ms instead of 100. The same happens to PA0 at the turn back. The light seems to pause at both ends. The period also becomes 16 steps (1.6 s) instead of 14. Write the steps out in a table and the doubled ends jump out; that is why we plan on paper first.

### A tiny state machine

The state is two variables:

```c
int pos = 0, dir = 1;
```

and the rule, run once per step:

```c
if (pos + dir < 0 || pos + dir > 7) dir = -dir;   /* at an end: turn round */
pos += dir;                                        /* move one place */
```

The check looks at where the light **would** go: from 7, the next position would be 8, which is outside, so the direction turns first and the light moves to 6. No position is ever shown twice in a row.

### Why a signed type for dir

`dir` must hold −1. In an `unsigned` variable, −1 becomes 4 294 967 295, and `pos + dir` wraps around in ways that are hard to see. `int` is signed: −1 stays −1.

### One write per step

To show position `pos`, LED `pos` must go on and the other seven off. With BSRR that is a single write:

```c
GPIOA->BSRR = (1u << pos) | ((0xFFu & ~(1u << pos)) << 16);
```

| Part | Example for pos = 2 | Effect |
|---|---|---|
| `1u << pos` | 0000 0100 | set half: PA2 HIGH |
| `0xFFu & ~(1u << pos)` | 1111 1011 | the other seven of PA0 to PA7 |
| `<< 16` | moved to bits 23:16 | reset half: those seven LOW |

All eight pins change in the same clock cycle: never two LEDs on, never all off for a moment. And PA8 to PA15 are not touched at all, so other code may use them freely.

### Timing

| Quantity | Value |
|---|---|
| One step | 100 ms |
| Steps per pattern | 14 |
| Period of the pattern | 1.4 s |
| Each LED lights (end LEDs) | once per period: every 1.4 s |
| Each LED lights (middle LEDs) | twice per period, unevenly spaced |

PA0 and PA7 are the easiest to measure: one 100 ms pulse every 1.4 s.

### Where you will see this

Chasers are everywhere a device wants to say "working": progress bars on printers, the sweeping lights of a scanner, "busy" animations on LED panels. The state-machine pattern underneath is everywhere else too.

### On a real board

Eight LEDs, each with its own 330 Ω resistor, on PA0 to PA7 (one row of the Blue Pill's right-hand header). Only one LED is lit at a time, so the current stays at about 4 mA. A program that lights all eight would draw about 32 mA through the chip: still within the 150 mA total, but worth noticing.

## The registers, explained

| Register | Value | Why |
|---|---|---|
| `RCC->APB2ENR` | `\|=` IOPAEN | port A's clock |
| `GPIOA->CRL` | 0x2222 2222 | PA0 to PA7 push-pull outputs (lesson 1.2) |
| `SysTick->LOAD` / `VAL` / `CTRL` | 7999 / 0 / 7 | 1 ms tick at 8 MHz (lesson 1.3) |
| `GPIOA->BSRR` | one write per step | one LED on, seven off (lesson 1.4) |

```bits
GPIOA_BSRR
23:16 BR7..BR0 = 1111 1011 the other seven LOW (pos = 2)
7:0 BS7..BS0 = 0000 0100 PA2 HIGH
```

## The code

```c
#include <stdint.h>
#include "stm32f1.h"

static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }
static void delay_ms(uint32_t n) { uint32_t t = ms; while (ms - t < n); }

int main(void) {
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN;          /* port A gets its clock */
    GPIOA->CRL = 0x22222222u;                     /* PA0 to PA7: push-pull outputs */
    SysTick->LOAD = 8000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;   /* 1 ms tick */

    int pos = 0, dir = 1;                         /* the state: where the light is, which way it moves */
    for (;;) {
        GPIOA->BSRR = (1u << pos) | ((0xFFu & ~(1u << pos)) << 16);  /* LED pos on, the other seven off */
        delay_ms(100);
        if (pos + dir < 0 || pos + dir > 7) dir = -dir;              /* at an end: turn round */
        pos += dir;                                                  /* one step */
    }
}
```

### Line by line

1. The SysTick counter and `delay_ms()` are lesson 1.3's.
2. `GPIOA->CRL = 0x22222222u;` configures all eight pins in one write: this program owns PA0 to PA7.
3. `int pos = 0, dir = 1;` is the whole state.
4. The BSRR line shows the state.
5. The `if` turns round before the light would leave the row; `pos += dir` moves it.

## Try it

[Open in simulator](/simulator/?lesson=stm32-blue-pill-1-6)

### Do the lab properly

1. Before opening the simulator, write the first 16 steps on paper, as in the table above.
2. Open the lesson and press Build and Run. Compare the light with your table.
3. Remove the code in the loop and write it again from your flowchart, without looking.

### Check your result

1. Logic Analyzer: add PA0 and PA7. Each shows a 100 ms pulse every 1.4 s.
2. Add PA3: two pulses per period, 100 ms each, unevenly spaced (on the way up and on the way down).
3. Watch the ends: the light must not pause at PA0 or PA7.

### Extensions

- **Speed.** Make the step 50 ms. Predict the period first: 700 ms.
- **A tail.** Light two neighbouring LEDs: `(1u << pos) | (1u << (pos - dir))`, with care at the ends (a negative shift is not allowed in C).
- **The wrong version.** Type in the two-loop version above and measure PA7's pulse: 200 ms.

## Mistakes the simulator catches

- **Ends shown twice.** What you see: the light pauses at PA0 and PA7; PA7's pulse is 200 ms and the period 1.6 s. Why: two loops that both include the end position. Fix: one state machine that turns round before moving.
- **`unsigned dir`.** What you see: the light leaves the row and the LEDs go dark (or a fault). Why: −1 became a huge number, and `1u << pos` with a huge `pos` is undefined. Fix: `int`.
- **Lighting a new LED without clearing the old ones.** What you see: the row fills up and stays lit. Why: only the set half of BSRR was written. Fix: reset the other seven in the same write.
- **No clock for port A.** What you see: nothing lights; GPIOA is `(clock off)`. Fix: IOPAEN.

## Check yourself

1. What two variables make up the chaser's state?
2. Why does the check use `pos + dir` and not `pos`?
3. With a step of 80 ms, what is the period of the pattern?
4. Write the BSRR value that lights PA5 only, among PA0 to PA7.
5. Why is the two-loop version's period 16 steps?
6. Why is `dir` an `int`?

### Answers

1. The position (which LED) and the direction (+1 or −1).
2. It checks where the light would go next, so it turns round before leaving the row, and no LED is shown twice in a row.
3. 14 × 80 ms = 1.12 s.
4. `(1u << 5) | ((0xFFu & ~(1u << 5)) << 16)`, which is 0x00DF 0020.
5. Each end LED is shown twice: 8 steps up plus 8 steps down.
6. It must hold −1; an unsigned type cannot.
