---
id: embedded-c-4-4
course: embedded-c
status: published
writer: PinForge team
circuit: led P2.0 red; led P2.1 yellow; led P2.2 green; btn P2.10
test: run 1500ms; expect high P2.0; expect low P2.1; expect low P2.2; run 3000ms; expect high P2.2; expect low P2.0; run 2000ms; expect high P2.1; expect low P2.2; run 1000ms; expect high P2.0; expect low P2.1; run 3000ms; expect high P2.2; press P2.10; run 60ms; release P2.10; run 600ms; expect high P2.1; expect low P2.2; expect uart0 "walk request: green ends in 0.5 s"; run 1100ms; expect high P2.0; expect uart0 "RED"
tested: 2026-12-22
seo_title: Embedded C lab - a traffic light state machine with an enum and a const table of phases
description: Lab for Module 4. A road traffic light on the LPC1768 - red, green, yellow - built as a state machine whose phases (lamps, duration, next phase, name) live in a const array of structs, plus a pedestrian button that shortens green. Data-driven state machines in practice.
---
# Lab: a traffic light state machine

## What you will build

A traffic light with red on P2.0, yellow on P2.1 and green on P2.2, running the usual cycle:

| Phase | Lamp | Lasts | Then |
|---|---|---|---|
| RED | red | 3 s | GREEN |
| GREEN | green | 3 s | YELLOW |
| YELLOW | yellow | 1 s | RED |

A pedestrian button on P2.10 asks for the road to stop: pressed during green, it cuts green short to half a second. The Serial Monitor follows along:

```text
RED
GREEN
YELLOW
RED
GREEN
walk request: green ends in 0.5 s
YELLOW
RED
```

The whole sequence lives in one `const` table. Changing the timing, or adding a phase, does not touch the logic.

### What you will learn

- How to describe a state machine as data: a `const` array of structs.
- How an `enum` indexes that array, with designated initialisers.
- How to time each state without blocking, so a button is always read.
- How an event (the button) changes a transition only in one state.
- Why table-driven state machines are easy to check and to change.

### Before you start

Lessons 4.1 (structs), 4.3 (enum, switch, non-blocking timing) and lab 2.6 (button edges).

## In simple words

> Every phase of the light is the same kind of thing: which lamp is on, for how long, and what comes next. Write those facts down in a table, and the program only needs to read the table.

In lesson 4.3 each state had its own code in a `switch`. That is fine for states that behave differently. Here, every state behaves the same way (light a lamp, wait, move on); only the numbers differ. So the states become rows of a table, and one short loop works through it.

Think of a bus timetable: the driver does not need a different set of instructions for each stop. The timetable lists stop, time and next stop; the driver follows the same routine at every one.

### Words to know

| Word | Meaning |
|---|---|
| Phase | One state of the traffic light |
| Table-driven | Behaviour decided by data in a table, not by separate code per case |
| Designated initialiser | `[GREEN] = {...}` fills the array element for GREEN by name |
| Dwell time | How long the machine stays in a state |
| Request | An event that changes what happens next (the walk button) |

## How it works

### The state diagram

```flow
@dir right
@caption The cycle, and the one place the button changes it
red(RED\n3 s) -> green(GREEN\n3 s) : time up
green -> yellow(YELLOW\n1 s) : time up, or 0.5 s after a walk request
yellow -> red : time up
```

### Phases as a table

```c
enum light { RED, GREEN, YELLOW, LIGHT_COUNT };

struct phase {
    uint32_t    lamps;   /* the bits to light on port 2 */
    uint32_t    ms;      /* how long the phase lasts */
    enum light  next;    /* the phase after this one */
    const char *name;    /* for printing */
};

static const struct phase phases[LIGHT_COUNT] = {
    [RED]    = { LAMP_RED,    3000, GREEN,  "RED"    },
    [GREEN]  = { LAMP_GREEN,  3000, YELLOW, "GREEN"  },
    [YELLOW] = { LAMP_YELLOW, 1000, RED,    "YELLOW" },
};
```

`[GREEN] = {...}` fills the element whose index is `GREEN`, so the table stays correct even if someone reorders the enum. It is `const`: the whole timetable sits in flash (lesson 3.4).

### The loop: same routine for every phase

Every 10 ms:

1. If the button has just been pressed, and the light is GREEN, and more than 0.5 s of green is left: shorten the phase.
2. Add 10 ms to the time spent in this phase.
3. If the time is up: move to `phases[now].next`, light its lamps, print its name, start its timer at 0.

```flow
@dir down
@caption Every 10 ms
b{press during GREEN,\nmore than 0.5 s left?} -> sh[limit = elapsed + 500 ms] : yes
b -> t[elapsed += 10 ms] : no
sh -> t
t -> up{elapsed >= limit?} -> nx[now = next\nlamps, print, elapsed = 0] : yes
up -> w[wait 10 ms] : no
nx -> w
```

Because the loop never waits longer than 10 ms, the button is read 100 times a second in every phase.

### Showing one lamp

All three lamps are on port 2, bits 0 to 2. Lab 2.5's SET and CLR pair lights the phase's lamps and switches off the others, in two writes, without touching the rest of port 2:

```c
LPC_GPIO2->FIOSET = p->lamps;
LPC_GPIO2->FIOCLR = LAMPS & ~p->lamps;
```

### Table or switch?

| Use a table when | Use a switch when |
|---|---|
| Every state does the same kind of thing | States do very different things |
| Only numbers and names differ | Each state reads different inputs |
| You expect to add or retune states often | The set of states rarely changes |

Many real programs mix the two: a table for the timing and lamps, and a small switch for the one or two states that need special handling, like the walk request here.

### Where you will see this

Real traffic controllers, washing machine programmes (fill, wash, rinse, spin), battery charging stages, and the start-up sequences of machines are table-driven state machines. Engineers change timings in the table, often from a configuration memory, without touching the code that runs it.

### On a real board

Real traffic signals are safety equipment: they check that the lamps really light (by measuring their current) and never show two conflicting greens, even if the software fails. A hardware or software watchdog (the LPC1768 course, Module 13) forces them into a safe flashing state if the program stops.

## The registers, explained

```bits
FIO2PIN
10 P2.10 = button (0 = pressed)
2 P2.2 = green lamp
1 P2.1 = yellow lamp
0 P2.0 = red lamp
```

| Register | Bits | Use |
|---|---|---|
| `LPC_GPIO2->FIODIR` | 2:0 = 1, 10 = 0 | Lamps are outputs, the button an input |
| `LPC_GPIO2->FIOSET` / `FIOCLR` | 2:0 | Light the phase's lamp, switch off the others |
| `LPC_GPIO2->FIOPIN` | 10 | Read the button |

## The code

Try to write it yourself first, with the steps in "Try it" below. Then compare with this solution.

```c
#include <stdint.h>
#include "lpc17xx.h"

/* ---- UART0 at 9600 8N1 (lesson 1.4) ---- */
static void uart0_init(void) {
    LPC_PINCON->PINSEL0 = (LPC_PINCON->PINSEL0 & ~(0xFu << 4)) | (1u << 4) | (1u << 6);
    LPC_UART0->LCR = LCR_DLAB | 3; LPC_UART0->DLL = 6; LPC_UART0->DLM = 0;
    LPC_UART0->FDR = (12u << 4) | 1; LPC_UART0->LCR = 3; LPC_UART0->FCR = 7;
}
static void putc_(char c) { while (!(LPC_UART0->LSR & LSR_THRE)); LPC_UART0->THR = c; }
static void puts_(const char *s) { while (*s) putc_(*s++); }

static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }
static void delay_ms(uint32_t n) { uint32_t t = ms; while (ms - t < n); }

#define LAMP_RED    (1u << 0)          /* P2.0 */
#define LAMP_YELLOW (1u << 1)          /* P2.1 */
#define LAMP_GREEN  (1u << 2)          /* P2.2 */
#define LAMPS       (LAMP_RED | LAMP_YELLOW | LAMP_GREEN)
#define BTN         (1u << 10)         /* P2.10, pressed = LOW */

enum light { RED, GREEN, YELLOW, LIGHT_COUNT };

struct phase {
    uint32_t    lamps;
    uint32_t    ms;
    enum light  next;
    const char *name;
};

static const struct phase phases[LIGHT_COUNT] = {
    [RED]    = { LAMP_RED,    3000, GREEN,  "RED"    },
    [GREEN]  = { LAMP_GREEN,  3000, YELLOW, "GREEN"  },
    [YELLOW] = { LAMP_YELLOW, 1000, RED,    "YELLOW" },
};

static void enter(enum light l) {
    const struct phase *p = &phases[l];
    LPC_GPIO2->FIOSET = p->lamps;                  /* this phase's lamp on */
    LPC_GPIO2->FIOCLR = LAMPS & ~p->lamps;         /* the other lamps off */
    puts_(p->name); puts_("\r\n");
}

int main(void) {
    uart0_init();
    SysTick->LOAD = 4000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;
    LPC_GPIO2->FIODIR |= LAMPS;
    LPC_GPIO2->FIODIR &= ~BTN;

    enum light now = RED;
    uint32_t elapsed = 0, limit = phases[now].ms;
    int was_down = 0;
    enter(now);

    for (;;) {
        int down = !(LPC_GPIO2->FIOPIN & BTN);
        if (down && !was_down && now == GREEN && limit - elapsed > 500) {
            limit = elapsed + 500;                     /* the walk request: green ends soon */
            puts_("walk request: green ends in 0.5 s\r\n");
        }
        was_down = down;

        elapsed += 10;
        if (elapsed >= limit) {                        /* time up: next phase */
            now = phases[now].next;
            elapsed = 0;
            limit = phases[now].ms;
            enter(now);
        }
        delay_ms(10);
    }
}
```

### Line by line

1. The lamp masks and `LAMPS` name the three lamp bits; `BTN` is the button.
2. `enum light` names the phases; `LIGHT_COUNT` sizes the table.
3. `struct phase` holds one row: lamps, duration, next phase and name.
4. `phases[]` is the timetable, `const` and filled by name.
5. `enter()` lights a phase's lamp, switches off the others and prints its name.
6. `now`, `elapsed` and `limit` are the machine's whole memory: the phase, the time spent in it, and when it ends.
7. The button test only acts on a press during GREEN with more than 0.5 s left; it moves the limit, not the phase.
8. Every pass adds 10 ms; when the limit is reached, the table says what comes next.

## Try it

[Open in simulator](/simulator/?lesson=embedded-c-4-4)

### Your task, step by step

1. Light the three lamps one by one to check the wiring.
2. Write the `enum`, the `struct phase` and the table, and run the cycle with `delay_ms(phases[now].ms)`, the simplest version.
3. Replace the long delay with the 10 ms loop and the `elapsed` and `limit` counters. The cycle looks the same.
4. Add the walk button. Press it during green: yellow comes half a second later. Press it during red: nothing happens.
5. **Signals ▾ > Logic Analyzer**: P2.0, P2.1 and P2.2 are never HIGH together, and one full cycle lasts 7 s.

### Experiments

- **Red and yellow together.** Some countries show red and yellow together before green. Add a phase `RED_YELLOW` with `LAMP_RED | LAMP_YELLOW` for 1 s between RED and GREEN. Only the enum and the table change.
- **Night mode.** Add a phase that flashes yellow: give it a duration of 500 ms and itself as the next phase, with the lamp toggled on each entry.
- **Faster.** Halve every duration in the table. The logic stays as it is.

## Mistakes the simulator catches

- **Two lamps at once.** What you see: red and green both lit for a moment. Why: the new lamp was set before the old one was cleared, and the analyzer catches the overlap. Fix: write the lamps as here, or clear before set if overlaps matter.
- **A blocking wait.** What you see: walk presses during a phase are ignored. Why: `delay_ms(3000)` stops the button from being read. Fix: the 10 ms loop.
- **A wrong `next`.** What you see: the light skips yellow or gets stuck. Why: a typo in the table. Fix: read the table against the state diagram, row by row.

## Check yourself

1. What four facts describe each phase in the table?
2. Why are the phases filled with `[RED] = {...}` instead of in order?
3. How long is one full cycle without the button?
4. Why does the walk button change `limit` and not `now`?
5. How would you make yellow last 2 s?

### Answers

1. Its lamps, its duration, the next phase and its name.
2. Each element is filled by its enum value, so the table stays right even if the enum's order changes.
3. 3 + 3 + 1 = 7 seconds.
4. Green must still end normally through yellow; the button only makes it end sooner.
5. Change `1000` to `2000` in the YELLOW row of the table; nothing else.
