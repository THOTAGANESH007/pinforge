---
id: stm32-blue-pill-2-3
course: stm32-blue-pill
status: published
writer: PinForge team
circuit: btn PB11; bar PA0 8
test: run 30ms; expect bits PA0 8 = 0x00; press PB11; run 60ms; release PB11; run 60ms; expect bits PA0 8 = 0x01; press PB11; run 60ms; release PB11; run 60ms; press PB11; run 60ms; release PB11; run 60ms; expect bits PA0 8 = 0x03; press PB11; run 5ms; release PB11; run 60ms; expect bits PA0 8 = 0x03
tested: 2026-12-15
seo_title: Switch bounce and debouncing on the STM32: count every press once
description: Why a mechanical button gives several edges for one press, how long bounce lasts, and three ways to debounce on the STM32F103: wait and check again, a SysTick sampling counter, and an interrupt with a lockout. A press counter shown in binary on eight LEDs.
---
# Switch bounce and debouncing

## What you will build

A press counter. Each press of a button on PB11 adds one to a count, shown in binary on eight LEDs (PA0 is the lowest bit). Press three times, see 0000 0011.

A naive version counts two, three or five for one press, because a real button **bounces**. This one counts each press exactly once, using a method that never makes the CPU wait: a small counter, updated every millisecond in the SysTick interrupt, decides when the button has really changed.

### What you will learn

- What contact bounce is, what it looks like, and how long it lasts.
- Why "count every falling edge" fails with a real button.
- Three ways to debounce: wait and check again, a sampling counter, an interrupt with a lockout.
- How a sampling counter (an "integrator") works, step by step.
- How to turn a stable level into one event per press.
- How to show a number in binary on a row of LEDs.

### Before you start

Lessons 1.3 (SysTick), 1.4 (BSRR) and 2.2 (pull-ups).

## In simple words

> When a button is pressed, its metal contacts hit each other and bounce apart a few times before they settle, like a ball dropped on the floor.

To a person, a press is one event. To a chip that reads its pin a million times a second, it looks like this: LOW, HIGH, LOW, HIGH, LOW, then LOW for good. Each little bounce lasts a fraction of a millisecond, and the whole flurry is over within a few milliseconds. Releasing the button does the same in reverse.

A program that adds one at every HIGH-to-LOW change counts every bounce. The cure, called **debouncing**, is to believe a new level only after it has stayed the same for a while, say 10 ms. Bounces never last that long; real presses always do.

### Words to know

| Word | Meaning |
|---|---|
| Contact bounce | The quick on-off flurry of a mechanical switch as it opens or closes |
| Debouncing | Ignoring the flurry and reporting one clean change |
| Edge | A change of level: falling (1 to 0) or rising (0 to 1) |
| Stable | Not changing for a chosen time, such as 10 ms |
| Integrator | A counter that moves towards the input's level one step per sample |
| Event | Something that happens once: "the button was pressed" |

## How it works

### What a bounce looks like

```wave
@caption One press and one release of a real button on PB11 (pull-up, button to GND)
@ticks "press" 2, "stable" 7, "release" 13, "stable" 17
PB11: 1101010000001010111
!stable level: 1111111000000000001 ; up, pressed, up
```

The raw pin (top) shows several falling edges for one press and several rising edges for one release. The debounced level (bottom) changes once each time, a little later than the first edge.

How long does bounce last? It depends on the switch: small tactile buttons usually settle in well under a millisecond to a few milliseconds; old or large switches can take 10 to 20 ms. A debounce time of 10 to 20 ms covers almost everything, and is still too short for a person to notice.

### Why counting edges fails

```c
int last = 1;
for (;;) {
    int now = GPIOB->IDR & (1u << 11) ? 1 : 0;
    if (last && !now) count++;     /* a falling edge */
    last = now;
}
```

The loop runs a million times a second, so it sees every bounce: one press adds 2, 3 or more. It works perfectly with an ideal button, and the bug appears only with real hardware. The simulator's button bounces too, so you can see it fail.

### Method 1: wait and check again

When the pin goes LOW, wait 20 ms; if it is still LOW, it is a real press. Then wait until it goes HIGH again (and wait 20 ms more for the release bounce).

```c
if (!(GPIOB->IDR & (1u << 11))) {                 /* looks pressed */
    delay_ms(20);
    if (!(GPIOB->IDR & (1u << 11))) {             /* still pressed: real */
        count++;
        while (!(GPIOB->IDR & (1u << 11))) { }    /* wait for the release */
        delay_ms(20);                             /* and its bounce */
    }
}
```

Simple and correct, and good enough for many small programs. Its cost: while the button is held, the program is stuck in the `while`, doing nothing else. Hold the button for ten seconds and the rest of the program stops for ten seconds.

### Method 2: a sampling counter in SysTick (this lesson's code)

Read the pin once every millisecond, in the SysTick interrupt, and keep a small counter `n` between 0 and 10:

- the pin reads 1: `n` goes up by one (but not above 10);
- the pin reads 0: `n` goes down by one (but not below 0).

The **debounced level** changes only when `n` reaches an end: at 0 it becomes "pressed", at 10 it becomes "up". A bounce moves `n` a step or two and back; only a level that lasts about 10 ms walks it all the way across.

| Time | Pin | n | Level | Event |
|---|---|---|---|---|
| before | 1 | 10 | up | |
| 0 ms | 0 | 9 | up | |
| 1 ms (bounce) | 1 | 10 | up | |
| 2 ms | 0 | 9 | up | |
| 3 ms to 11 ms | 0 | 8 down to 0 | **pressed** at 0 | count + 1 |
| held | 0 | 0 | pressed | |
| release, with bounce | 1 0 1 1 ... | climbs to 10 | **up** at 10 | |

The interrupt does all of it in a few instructions each millisecond. The main loop never waits: it just looks at the count. This is the method to reach for in any program that has other work to do.

### Method 3: an interrupt with a lockout

Module 5 adds a third way: an EXTI interrupt on the falling edge, which accepts an edge only if the pin had been up for a while before it, and ignores edges for a short time after. It reacts within microseconds instead of 10 ms. The practice problem "Toggle the LED from an interrupt" uses it.

### From a level to an event

The debounced level says "pressed" for as long as the button is held. To count presses we want one **event** per press: the moment the level changes from up to pressed. In the code, that is the line `if (n == 0 && level) { level = 0; presses++; }`: it runs once, when the counter first reaches 0, and not again until the level has gone back to up.

### Showing the count in binary

Eight LEDs show a number from 0 to 255: PA0 is bit 0 (worth 1), PA7 is bit 7 (worth 128). Three presses: 0000 0011, PA0 and PA1 lit. One BSRR write updates all eight:

```c
GPIOA->BSRR = (count & 0xFFu) | ((~count & 0xFFu) << 16);
```

The lower half sets the bits that are 1; the upper half resets the bits that are 0.

## The registers, explained

| Pin | Nibble | ODR | Role |
|---|---|---|---|
| PB11 | 0x8 (CRH bits 15:12) | 1 (pull-up) | the button, to GND |
| PA0 to PA7 | 0x2 each (CRL = 0x2222 2222) | the count | eight LEDs |

```bits
GPIOB_CRH
15:12 PB11 = 1000 input with pull
```

The button is read once per millisecond, inside `SysTick_Handler()`, with `GPIOB->IDR & (1u << 11)`.

## The code

```c
#include <stdint.h>
#include "stm32f1.h"

#define BTN (1u << 11)   /* PB11, to GND */

static volatile uint32_t presses;           /* debounced presses: written in the interrupt, read in main */
static uint32_t n = 10, level = 1;           /* the sampling counter (0..10) and the debounced level (1 = up) */

void SysTick_Handler(void) {                 /* every 1 ms */
    if (GPIOB->IDR & BTN) { if (n < 10) n++; } else if (n > 0) n--;
    if (n == 0 && level) { level = 0; presses++; }    /* stable LOW for 10 ms: one press */
    else if (n == 10) level = 1;                      /* stable HIGH: released */
}

int main(void) {
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_IOPBEN;
    gpio_cfg(GPIOB, 11, GPIO_IN_PULL); GPIOB->BSRR = BTN;   /* PB11: input with pull-up */
    GPIOA->CRL = 0x22222222u;                               /* PA0 to PA7: the eight LEDs */
    SysTick->LOAD = 8000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;

    for (;;) {
        uint32_t c = presses;                                /* read the shared count once */
        GPIOA->BSRR = (c & 0xFFu) | ((~c & 0xFFu) << 16);   /* show it in binary */
    }
}
```

### Line by line

1. `presses` is `volatile`: the interrupt changes it and the main loop reads it.
2. `n` starts at 10 and `level` at 1: the button is assumed up at the start.
3. In the handler, the first line moves `n` one step towards the pin's level.
4. The second and third lines change the level only at the ends, and count one press on each change to "pressed".
5. In `main()`, the loop copies the count to the LEDs, forever. It never waits for the button.

## Try it

[Open in simulator](/simulator/?lesson=stm32-blue-pill-2-3)

### Step by step

1. Build and Run. All eight LEDs are off.
2. Press and release the button three times. The LEDs show 0000 0011.
3. Logic Analyzer: add PB11 and zoom in on a press. You see the bounce: several edges in the first millisecond. The count still goes up by one.

### Experiments

- **Count edges.** Replace the handler's body with a plain edge counter (count a 1-to-0 change at each sample). Press a few times: the count jumps by more than one now and then.
- **Too short.** Make the limit 2 instead of 10 (in all three places). Bounces start to slip through as extra presses.
- **Too long.** Make it 200. A quick tap is not counted at all: it never stays down for 200 ms.
- **Method 1.** Replace the SysTick debouncing with the "wait and check again" code in `main()`, and hold the button down: the LEDs stop updating while you hold it.

## Mistakes the simulator catches

- **Counting raw edges.** What you see: one press counts as two or three. Why: bounce. Fix: debounce for 10 to 20 ms.
- **`presses` not `volatile`.** What you see: the LEDs never change. Why: the compiler kept a copy of `presses` in a register in the main loop. Fix: `volatile` on variables shared with an interrupt.
- **Debouncing only the press.** What you see: the release bounce counts as a new press. Why: a HIGH-LOW-HIGH flicker on release looks like a short press. Fix: also wait for a stable release (the counter has to go back to 10).
- **A pull-down on a button to GND.** What you see: no presses at all. Fix: pull-up (nibble 0x8, ODR bit 1).

## Check yourself

1. Why does one press give several falling edges?
2. What debounce time covers almost every button, and why can a person not notice it?
3. In Method 2, what happens to `n` during a 1 ms bounce?
4. Why does Method 1 freeze the rest of the program?
5. What BSRR value shows the count 5 on PA0 to PA7?
6. Why is `level` needed, and not only `n`?

### Answers

1. The contacts hit and spring apart a few times before they settle; each touch and release is an edge.
2. 10 to 20 ms; a person's own press lasts 50 ms or more, and reactions are far slower than 20 ms.
3. It moves one step and comes back; it never reaches the other end, so the level does not change.
4. It waits in a loop while the button is held, and nothing else runs.
5. 0x00FA 0005: set bits 0 and 2, reset bits 1, 3, 4, 5, 6, 7.
6. `n` sits at 0 for as long as the button is held; `level` makes sure the press is counted once, when it first reaches 0, not at every millisecond after.
