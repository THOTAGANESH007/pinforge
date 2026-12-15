---
id: stm32-blue-pill-5-7
course: stm32-blue-pill
status: published
writer: PinForge team
circuit: btn PA0; led PB10 red; led PB11 yellow; led PB12 green; led PB13 red; led PB14 green
starter: yes
test: run 50ms; expect high PB12; expect high PB13; expect low PB14
tested: 2026-12-15
seo_title: STM32 Blue Pill Module 5 test: an interrupt-driven pedestrian crossing with EXTI
description: The Module 5 test. Car and pedestrian lights on PB10 to PB14, a pedestrian button on PA0 caught by the EXTI0 interrupt even while the program is busy, a timed sequence, a 2-second minimum green for the cars, and presses during the crossing ignored. Plan it, write it from the starter, pass the automatic checks.
---
# Module test: interrupt-driven pedestrian crossing

## What you will build

The pedestrian crossing at the end of every street, run by a Blue Pill.

| Light | Pin |
|---|---|
| Car red, yellow, green | PB10, PB11, PB12 |
| Pedestrian red, green ("walk") | PB13, PB14 |
| Pedestrian button (to GND) | PA0, EXTI line 0 |

At the start, the cars have green and the pedestrians red. When someone presses the button:

| Step | Cars | Pedestrians | How long |
|---|---|---|---|
| 1 | yellow | red | 500 ms |
| 2 | red | red | 300 ms |
| 3 | red | **green** | 1 500 ms |
| 4 | red | red | 300 ms |
| 5 | green | red | until the next press |

Three rules make it a real crossing rather than a toy:

1. **Every press counts**, even a 40 ms tap while the program is busy timing something else. The press is caught by the EXTI0 interrupt, not by polling.
2. **The cars keep green for at least 2 seconds** between two crossings. A press during those 2 s is remembered and served when they are over.
3. **A press while people are crossing is ignored**: it must not start another cycle.

This is the Module 5 test, in PinForge's **problem mode**. The checks press the button three times (at 2.4 s, 5.4 s and 8.4 s) and look at the lights at chosen moments.

### What you will learn

- How to split a program between an interrupt that **catches** an event and a main loop that **acts** on it.
- How to remember a request, and when to forget it.
- How to enforce a minimum time between two actions.
- Why `delay_ms()` is acceptable in the main loop here, and why the button must not depend on it.
- How eight automatic checks look at a timed sequence.

### Before you start

All of Module 5, and lesson 4.2 (time stamps).

## In simple words

> The button's interrupt is a receptionist who writes "someone wants to cross" on a note. The main loop is the traffic controller: when the cars have had their green long enough, it reads the note, runs the sequence, and throws the note away.

The handler does almost nothing: it clears the EXTI flag and sets `request = 1`, unless people are walking right now. The main loop owns the lights and all the timing. Because the press is caught by hardware, the main loop can spend 2.6 seconds inside `delay_ms()` running the sequence and still not miss a press.

### Words to know

| Word | Meaning |
|---|---|
| Request | A flag the handler sets: "someone pressed" |
| `walking` | A flag the main loop sets while the pedestrians have green |
| Minimum green | The 2 s the cars always get before the next cycle |
| `lights()` | The starter's function: turns some lights on and all others off, in one BSRR write |
| Phase | One step of the sequence (yellow, all red, walk, all red) |

## How it works

### The plan

```flow
@caption Who does what
btn[button press] -> exti[EXTI0_IRQHandler:\nclear PR0; if not walking:\nrequest = 1]
exti -> req[(request)]
req -> loop{main loop: request,\nand green for 2 s?}
loop -> seq[yellow, all red; walking = 1, request = 0;\nwalk, all red; walking = 0, request = 0;\ngreen, green_since = ms]
```

### The main loop's two conditions

The sequence starts only when **both** are true:

| Condition | Code |
|---|---|
| someone has pressed | `request` |
| the cars have had green for 2 s | `ms - green_since >= 2000` |

`green_since` is a time stamp taken when the car light turns green (at start-up, and at the end of each cycle). That is lesson 4.2's pattern: subtract times, never add them.

### What the check presses do

```timeline
@caption The three presses of the check, and what each one causes
@scale 0 12
@unit s
@ticks 0, 2.4, 5, 7, 9.6, 12
cars: 0-2.4 "green" b, 2.4-2.9 "yellow" w, 2.9-5 "red" a, 5-7 "green (2 s)" b, 7-7.5 "yellow" w, 7.5-9.6 "red" a, 9.6-12 "green" b
walk: 0-3.2 "red" a, 3.2-4.7 "walk" b, 4.7-7.8 "red" a, 7.8-9.3 "walk" b, 9.3-12 "red" a
^ 2.4 "press 1"
^ 5.4 "press 2"
^ 8.4 "press 3"
```

| Press | When | Expected |
|---|---|---|
| 1 | 2.4 s, cars green for 2.4 s | yellow at once |
| 2 | 5.4 s, cars green for only 0.4 s | remembered; yellow at 7.0 s, when the 2 s are over |
| 3 | 8.4 s, people crossing | ignored: after this cycle the cars stay green |

### When to clear `request`

Twice. When the walk phase starts, set `walking = 1` and clear `request`: the press that started this cycle has been served, and so has any extra press during yellow or all red (those people are about to cross anyway). At the end of the cycle, set `walking = 0` and clear `request` again, so nothing left over from the crossing can start a new cycle. While `walking` is 1, the handler sets nothing at all. The hint in the problem says the same.

### Why the lights are set in one write

`lights(CAR_Y | WALK_R)` writes BSRR once: the bits to turn on in the low half, the bits to turn off in the high half. No moment exists where both car yellow and car green are on, or where all are off. The check "Cars and pedestrians never have green together" samples the lights every 5 ms; one BSRR write per phase can never fail it.

### Is `delay_ms()` allowed?

In the main loop, yes, here. The only other job, catching presses, is done by the interrupt, so blocking the loop for 2.6 s loses nothing. (In a program with more jobs, lesson 4.2's time stamps would be needed.) In the **handler**, never: it would freeze the program (lesson 5.4).

## The registers, explained

| Register | Value | Why |
|---|---|---|
| GPIOB_CRH | PB10-PB14 nibbles 0x2 (the starter does it) | five outputs |
| GPIOB_BSRR | one write per phase | atomic light changes |
| AFIO_EXTICR1 | EXTI0 = 0000 | line 0 from port A |
| EXTI_FTSR | bit 0 = 1 | a press is a falling edge |
| EXTI_RTSR | bit 0 = **0** | the release must not count as a press |
| EXTI_IMR | bit 0 = 1 | unmask line 0 |
| NVIC_ISER0 | bit 6 | EXTI0_IRQn |
| EXTI_PR | bit 0 written 1, in the handler | clear the request |

```bits
GPIOB_BSRR (lights(CAR_Y | WALK_R))
30 BR14 = 1 walk green off
28 BR12 = 1 car green off
26 BR10 = 1 car red off
13 BS13 = 1 walk red on
11 BS11 = 1 car yellow on
```

## The code

This is the starter. Fill in the three TODOs.

```c
#include <stdint.h>
#include "stm32f1.h"

/* Car lights: red PB10, yellow PB11, green PB12. Pedestrian lights: red PB13, green PB14.
   Pedestrian button on PA0 (EXTI line 0) to GND. 8 MHz HSI. */
#define CAR_R (1u << 10)
#define CAR_Y (1u << 11)
#define CAR_G (1u << 12)
#define WALK_R (1u << 13)
#define WALK_G (1u << 14)
#define ALL (CAR_R | CAR_Y | CAR_G | WALK_R | WALK_G)

static volatile uint32_t ms, request;
void SysTick_Handler(void) { ms++; }
static void delay_ms(uint32_t n) { uint32_t t = ms; while (ms - t < n); }
static void lights(uint32_t on) { GPIOB->BSRR = on | ((ALL & ~on) << 16); }   /* set "on", clear the rest, in one write */

/* TODO 3: void EXTI0_IRQHandler(void) { clear the EXTI line 0 flag, set request unless people are crossing } */

int main(void) {
    SysTick->LOAD = 8000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;   /* 1 ms */
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_IOPBEN | RCC_APB2ENR_AFIOEN;
    for (int p = 10; p <= 14; p++) gpio_cfg(GPIOB, p, GPIO_OUT_PP_2MHZ);
    gpio_cfg(GPIOA, 0, GPIO_IN_PULL); GPIOA->BSRR = 1u << 0;          /* PA0: input with pull-up */
    lights(CAR_G | WALK_R);

    /* TODO 1: EXTI line 0 from port A, falling edge, unmasked; enable EXTI0_IRQn in the NVIC */

    for (;;) {
        /* TODO 2: when there is a request and the cars have had green for 2 s:
                   yellow 500 ms, all red 300 ms, walk green 1500 ms, all red 300 ms, car green */
    }
}
```

### Line by line

1. The light names and `lights()` are ready; so are SysTick, `ms`, `request` and `delay_ms()`.
2. TODO 1 is four lines: EXTICR, FTSR, IMR, `NVIC_EnableIRQ()`.
3. TODO 3 is the handler: clear PR0, then `if (!walking) request = 1;`. You need a `walking` variable: `static volatile uint32_t`, next to `request`.
4. TODO 2 is the main loop: a `green_since` time stamp before the loop, the two-condition `if`, and the five phases with `lights()` and `delay_ms()`.

## Try it

[Open in simulator](/simulator/?problem=bp-5-7)

### Step by step

1. Open the test. Read the task, the hints and the eight checks.
2. Write TODO 1 and TODO 3 and press **Check my work**: the set-up checks pass.
3. Write TODO 2 without the 2 s rule and without `walking`. Check: two checks fail, and their messages say why.
4. Add the 2 s rule, then the `walking` flag. Check after each.
5. When everything passes, compare with the **Solution** tab.

### Extensions

- A countdown: blink the walk light for its last 500 ms.
- A "wait" light (an extra LED) that lights as soon as a request is remembered, and goes out when walk turns green.
- Rewrite the main loop with time stamps instead of `delay_ms()`, as a state machine (lesson 2.5's style), so it could do other jobs too.

## Mistakes the simulator catches

- **PR not cleared.** The check says the EXTI0 handler runs again and again and the main loop never gets a turn. Fix: `EXTI->PR = EXTI_PR_PR0;`.
- **RTSR set too.** The check says line 0 also reacts to the release. Not dangerous here (the flag is set twice), but it shows the edges were not thought through.
- **No minimum green.** The check says the press at 5.4 s started the next cycle before the cars had green for 2 s.
- **The waiting press forgotten.** The check says the cars had their 2 s at 7.0 s but stayed green: the press at 5.4 s must be remembered, not dropped.
- **A press during the crossing.** The check says a new cycle started after the crossing. Fix: `walking`, and clear `request` at the end.
- **Green together.** The check names the moment car green and walk green were on together. Fix: one `lights()` call per phase, in the order of the table.

## Check yourself

1. Why must the button be caught by an interrupt in this program?
2. Why does the handler check `walking` instead of the main loop ignoring requests later?
3. Press 2 comes 0.4 s after the cars turn green. When does yellow come, and why?
4. Why is RTSR bit 0 left at 0?
5. Why is `lights()` one BSRR write and not several?
6. Which variables must be `volatile`, and why?

### Answers

1. The main loop spends seconds inside `delay_ms()`; a 40 ms press during that time would be missed by polling.
2. Both work if done right. Checking in the handler means a press during the walk phase never sets `request` at all, and clearing `request` at the end removes anything that slipped through.
3. At 7.0 s: the press is remembered, and the sequence waits until the cars have had 2 s of green (green came back at 5.0 s).
4. A rising edge is the release; it is not a new press.
5. One write changes all five lights at the same instant, so no wrong combination is ever visible, not even for a microsecond.
6. `ms`, `request` and `walking`: each is shared between a handler and the main loop.
