---
id: embedded-c-4-3
course: embedded-c
status: published
writer: PinForge team
circuit: led P1.18 green; btn P2.10
test: run 100ms; expect low P1.18; expect uart0 "mode: OFF"; press P2.10; run 60ms; release P2.10; run 60ms; expect high P1.18; expect uart0 "mode: ON"; press P2.10; run 60ms; expect uart0 "mode: BLINK"; release P2.10; mark; run 1100ms; expect toggles P1.18 >= 3; press P2.10; run 60ms; release P2.10; run 60ms; expect low P1.18; expect uart0 "mode: OFF (2 full rounds: no)"
tested: 2026-12-22
seo_title: enum and switch in embedded C - building a state machine for a button and an LED
description: A small state machine done the professional way - the states named with an enum, the behaviour of each state in a switch, the transitions on a button press, and a lookup table of names for printing. A one-button LED controller with OFF, ON and BLINK modes on the LPC1768.
---
# enum and switch: state machines

## What you will build

A one-button LED controller: each press of the button on P2.10 moves the green LED on P1.18 to the next mode, OFF, ON, BLINK, then OFF again. The program says which mode it is in:

```text
mode: OFF
mode: ON
mode: BLINK
mode: OFF (2 full rounds: no)
```

Simple on the outside; inside it is a state machine, the most useful design pattern in embedded software, built with `enum` and `switch`.

### What you will learn

- What a state machine is: states, events and transitions.
- How `enum` gives states names instead of magic numbers.
- How `switch` runs the right code for the current state.
- How to move to the next state on an event (a button press).
- How to blink inside one state without blocking the others.
- How a `const` table turns a state into its name.

### Before you start

Lab 2.6 (button edges) and lesson 3.4 (`const` tables).

## In simple words

> A state machine is a program that is always in exactly one state, does what that state says, and moves to another state only when a particular event happens.

The controller has three states. In OFF, the LED is off. In ON, it is on. In BLINK, it blinks. The only event is a button press, and it always moves to the next state. Written that way, the behaviour is obvious from the code, and adding a fourth mode is one line in a list.

Think of a ceiling fan with a pull chain: off, slow, fast, off. The fan does not need to remember how it got to "slow"; it only needs to know it is in "slow", what "slow" means, and that one pull moves it on.

### Words to know

| Word | Meaning |
|---|---|
| State | What the system is doing now: OFF, ON or BLINK |
| Event | Something that can cause a change: a button press |
| Transition | A move from one state to another |
| `enum` | A list of named integer constants: `MODE_OFF` is 0, `MODE_ON` is 1 ... |
| `switch` | Chooses a block of code by the value of an integer |
| `case` / `break` | A labelled block in a switch, and the end of it |

## How it works

### Draw the machine first

```flow
@dir right
@caption Three states; every press moves on to the next
off(OFF\nLED off) -> on(ON\nLED on) : press
on -> blink(BLINK\nLED toggles\nevery 250 ms) : press
blink -> off : press
```

| State | While in it | On a press, go to |
|---|---|---|
| OFF | LED off | ON |
| ON | LED on | BLINK |
| BLINK | toggle the LED every 250 ms | OFF |

The table is the program; the C is just a careful copy of it.

### enum: names for the states

```c
enum mode { MODE_OFF, MODE_ON, MODE_BLINK, MODE_COUNT };
```

The compiler numbers them 0, 1, 2, 3. `MODE_COUNT` is a common trick: it is always the number of real states, so "next state" is `(mode + 1) % MODE_COUNT`, and adding a state between the others keeps it right. Compared with `#define OFF 0` lines, an `enum` keeps the values together, numbers them for you, and lets the compiler warn when a `switch` forgets one (`-Wswitch`).

### switch: one block per state

```c
switch (mode) {
case MODE_OFF:   led_off(); break;
case MODE_ON:    led_on();  break;
case MODE_BLINK: /* toggle every 250 ms */ break;
default:         break;
}
```

`switch` jumps straight to the `case` whose value matches, runs it, and `break` leaves the switch. Forget a `break` and execution falls through into the next case: a classic bug, which `-Wextra` warns about.

### Blinking without blocking

BLINK cannot use `delay_ms(250)`: during that quarter of a second, a press would be missed. Instead the loop runs every 10 ms, and BLINK counts passes:

```c
if (++ticks >= 25) { ticks = 0; toggle the LED; }   /* 25 × 10 ms = 250 ms */
```

Every state finishes its work in a moment and returns to the loop, so the button is read every 10 ms whatever the mode. Module 6 builds on this idea.

### A table of names

```c
static const char *const names[MODE_COUNT] = { "OFF", "ON", "BLINK" };
puts_(names[mode]);
```

The enum value is the index. The two `const`s keep both the table and the texts in flash. If you add a state to the enum but not to the table, `[MODE_COUNT]` makes the compiler notice a missing name.

### Where you will see this

Washing machines, traffic lights, lifts, vending machines, communication protocols, battery chargers, menus on a display: all are state machines, written exactly like this. Engineers draw the state diagram first, review it, and then code it as an `enum` and a `switch`.

### On a real board

A real button bounces; reading it every 10 ms, as here and in lab 2.6, keeps one press from moving through two states. On a real LED the BLINK mode looks the same as in the simulator: 2 Hz, half on, half off.

## The registers, explained

| Register | Bit | Use |
|---|---|---|
| `LPC_GPIO1->FIODIR` | 18 | LED pin: output |
| `LPC_GPIO1->FIOSET` / `FIOCLR` | 18 | LED on / off |
| `LPC_GPIO1->FIOPIN` | 18 | Read back to toggle in BLINK |
| `LPC_GPIO2->FIOPIN` | 10 | The button: 0 = pressed |

## The code

```c
#include <stdint.h>
#include "lpc17xx.h"

/* ---- UART0 at 9600 8N1, and printing functions (lesson 1.4) ---- */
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

#define LED (1u << 18)                 /* P1.18 */
#define BTN (1u << 10)                 /* P2.10, pressed = LOW */

enum mode { MODE_OFF, MODE_ON, MODE_BLINK, MODE_COUNT };
static const char *const names[MODE_COUNT] = { "OFF", "ON", "BLINK" };

int main(void) {
    uart0_init();
    SysTick->LOAD = 4000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;
    LPC_GPIO1->FIODIR |= LED;
    LPC_GPIO2->FIODIR &= ~BTN;

    enum mode mode = MODE_OFF;
    uint32_t ticks = 0, presses = 0;
    int was_down = 0;
    puts_("mode: OFF\r\n");

    for (;;) {
        /* the event: a press (an edge, as in lab 2.6) */
        int down = !(LPC_GPIO2->FIOPIN & BTN);
        if (down && !was_down) {
            mode = (enum mode)((mode + 1) % MODE_COUNT);   /* the transition */
            ticks = 0;
            presses++;
            puts_("mode: "); puts_(names[mode]);
            if (mode == MODE_OFF) puts_(presses >= 6 ? " (2 full rounds: yes)" : " (2 full rounds: no)");
            puts_("\r\n");
        }
        was_down = down;

        /* what each state does, every 10 ms */
        switch (mode) {
        case MODE_OFF:
            LPC_GPIO1->FIOCLR = LED;
            break;
        case MODE_ON:
            LPC_GPIO1->FIOSET = LED;
            break;
        case MODE_BLINK:
            if (++ticks >= 25) {                           /* 25 × 10 ms = 250 ms */
                ticks = 0;
                if (LPC_GPIO1->FIOPIN & LED) LPC_GPIO1->FIOCLR = LED;
                else                         LPC_GPIO1->FIOSET = LED;
            }
            break;
        default:
            break;
        }
        delay_ms(10);
    }
}
```

### Line by line

1. `enum mode` names the three states and `MODE_COUNT`; `names[]` gives each one its text, in flash.
2. `enum mode mode = MODE_OFF;` is the state variable: the machine starts in OFF.
3. The edge test finds a press. The transition is one line: the next state, wrapping round with `% MODE_COUNT`. The cast back to `enum mode` is needed because the arithmetic gives an `int`.
4. `ticks = 0;` restarts the blink timing on every change, so BLINK always starts with a full 250 ms.
5. The print uses the table; when it comes back to OFF it also says whether two full rounds have been done.
6. The `switch` does the current state's job. OFF and ON just set the LED; BLINK toggles it every 25 passes.
7. `default:` handles `MODE_COUNT` and keeps `-Wswitch` quiet; it never runs.
8. `delay_ms(10)` paces the loop: the button is read every 10 ms in every state.

## Try it

[Open in simulator](/simulator/?lesson=embedded-c-4-3)

### Step by step

1. Build and Run. The LED is off; the Serial Monitor says `mode: OFF`.
2. Click the button: ON. Again: BLINK. Again: OFF.
3. In BLINK, open **Signals ▾ > Logic Analyzer**: P1.18 at 2 Hz, and P2.10's presses taking effect within 10 ms.

### Experiments

- **A fourth mode.** Add `MODE_FAST` before `MODE_COUNT`, its name in the table, and a case that toggles every 5 passes. The press order becomes OFF, ON, BLINK, FAST.
- **Forget a break.** Remove the `break` after `MODE_ON`. The compiler warns ("this statement may fall through"); run it and ON blinks too, because it falls into BLINK's code.
- **A long press.** Count how many passes the button stays down, and go back to OFF from any mode on a press longer than 1 s: a second event, a second kind of transition.

## Mistakes the simulator catches

- **Using `delay_ms(250)` inside BLINK.** What you see: presses in BLINK are often missed. Why: the loop is stuck waiting for a quarter of a second. Fix: count loop passes, as here.
- **A missing `break`.** What you see: one state also does the next state's job. Fix: end every case with `break`, and read the fall-through warning.
- **A state added to the enum but not to the names table.** What you see: printing the new state prints garbage or nothing. Fix: size the table with `[MODE_COUNT]` and fill every entry.

## Check yourself

1. Name the three parts of a state machine.
2. What values does the compiler give `MODE_OFF`, `MODE_ON`, `MODE_BLINK` and `MODE_COUNT`?
3. Why is `(mode + 1) % MODE_COUNT` better than `if (mode == MODE_BLINK) mode = MODE_OFF; else mode++;`?
4. Why does BLINK count `ticks` instead of calling `delay_ms(250)`?
5. What happens if the `break` after `case MODE_OFF:` is missing?

### Answers

1. States, events and transitions.
2. 0, 1, 2 and 3.
3. It keeps working when states are added, with no list of special cases to update.
4. So the loop comes back every 10 ms and the button is always read; a 250 ms delay would block it.
5. OFF falls through into ON's code: the LED is switched off and immediately on again, so OFF shows the LED on.
