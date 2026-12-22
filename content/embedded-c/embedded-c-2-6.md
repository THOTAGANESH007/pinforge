---
id: embedded-c-2-6
course: embedded-c
status: published
writer: PinForge team
circuit: led P1.18 green; btn P2.10
test: run 100ms; expect low P1.18; expect input P2.10; press P2.10; run 60ms; expect high P1.18; release P2.10; run 60ms; expect low P1.18; expect uart0 "presses: 1"; press P2.10; run 60ms; release P2.10; run 60ms; press P2.10; run 60ms; expect high P1.18; release P2.10; run 60ms; expect uart0 "presses: 3"; expect low P1.18
tested: 2026-12-22
seo_title: Embedded C lab - read a button bit, light an LED and count presses
description: Lab for Module 2. Test one input bit of the LPC1768 to read a pushbutton, make an LED follow it, and count presses by catching the moment the bit changes (an edge), sampling every 10 ms so contact bounce is not counted twice.
---
# Lab: read a button bit

## What you will build

A pushbutton on P2.10 and a green LED on P1.18. While the button is held, the LED is on. Every press is counted once, however long you hold it, and reported over the serial port:

```text
press the button on P2.10
presses: 1
presses: 2
presses: 3
```

Two ideas in one lab: **testing a bit** (is the button down now?) and **finding an edge** (did it just go down?).

### What you will learn

- How to read one input pin with the test idiom.
- Why a button with a pull-up reads 0 when pressed.
- The difference between a level ("it is down") and an edge ("it just went down").
- How remembering the previous reading finds the edge.
- Why reading every 10 ms ignores contact bounce.

### Before you start

Lesson 2.2 (the test idiom) and lab 1.4 (printing a number).

## In simple words

> The button is one bit of port 2. Test that bit to know whether it is pressed. Compare it with what it was 10 ms ago to know whether it has just been pressed.

Lighting the LED while the button is down only needs the **level**: down, LED on; up, LED off. Counting presses needs the **edge**: the moment it goes from up to down. If you counted the level, holding the button for one second would count a hundred presses, one per 10 ms.

Think of a door with a bell. "Is the door open?" is a level. "Did someone just open it?" is an edge, and that is what rings the bell once per visitor, not once per second while the door stands open.

### Words to know

| Word | Meaning |
|---|---|
| Input pin | A pin the program reads instead of drives |
| Pull-up | A resistor inside the chip that holds an unconnected input HIGH |
| Active-low | Pressed (or active) means LOW, 0 |
| Level | The state now: 0 or 1 |
| Edge | A change: falling (1 to 0) or rising (0 to 1) |
| Bounce | The metal contacts of a button chatter for a few milliseconds when pressed |

## How it works

### The button is active-low

The button connects P2.10 to GND. When it is not pressed, nothing drives the pin, so the LPC1768's built-in pull-up holds it HIGH (the reset setting for every pin). When pressed, the button connects it to GND: LOW.

| Button | P2.10 | Bit 10 of FIO2PIN |
|---|---|---|
| Up | HIGH (pull-up) | 1 |
| Down | LOW (to GND) | 0 |

So "pressed" is `!(FIO2PIN & BTN)`: the test idiom from lesson 2.2, with a `!` because pressed is 0.

### Level: the LED follows the button

```c
int down = !(LPC_GPIO2->FIOPIN & BTN);
if (down) LPC_GPIO1->FIOSET = LED; else LPC_GPIO1->FIOCLR = LED;
```

### Edge: compare with the last reading

Keep last time's reading in `was_down`. A press is the one moment where the button is down now but was not before:

| was_down | down | Meaning | Count? |
|---|---|---|---|
| 0 | 0 | still up | no |
| 0 | 1 | **just pressed (falling edge on the pin)** | yes |
| 1 | 1 | still held | no |
| 1 | 0 | just released | no |

```flow
@dir down
@caption Every 10 ms: read, show, find the edge, remember
r[down = button is LOW] -> led[LED = down] -> e{down and\nnot was_down?} -> c[presses + 1, print it] : yes
e -> m[was_down = down] : no
c -> m
m -> w[wait 10 ms] -> r
```

### One press, pass by pass

Follow a press that starts just after the 30 ms pass and lasts 25 ms:

| Pass at | Pin | down | was_down | Edge? | presses |
|---|---|---|---|---|---|
| 20 ms | HIGH | 0 | 0 | no | 0 |
| 30 ms | HIGH | 0 | 0 | no | 0 |
| 40 ms | LOW | 1 | 0 | **yes** | 1 |
| 50 ms | LOW | 1 | 1 | no | 1 |
| 60 ms | HIGH | 0 | 1 | no (a release) | 1 |

The press is seen up to 10 ms late, at the next pass. For a person pressing a button, 10 ms is far too short to notice.

### Why 10 ms: bounce

When metal contacts close, they bounce apart and together a few times for about 1 to 5 ms. A program that reads every microsecond sees down-up-down-up and counts several presses. Reading only every 10 ms samples the button after the chatter is over, so one press is one edge. This simple fix is enough for most buttons; lesson 6.3 does it with an interrupt.

### Where you will see this

Every keypad, every start button on a machine, every door switch and limit switch is read this way: test a bit for the level, compare with the last reading for the edge. Industrial controllers call the edge a "one-shot" or "rising/falling trigger".

### On a real board

On many LPC1768 boards P2.10 already has a button: it is the ISP button. Held LOW while the chip resets, it starts the chip's serial bootloader instead of your program. Pressing it while your program runs is harmless, which is why lessons like it.

## The registers, explained

| Register | Bit | Value | Why |
|---|---|---|---|
| `LPC_GPIO1->FIODIR` | 18 | 1 | P1.18 drives the LED |
| `LPC_GPIO2->FIODIR` | 10 | 0 | P2.10 is an input (the reset value, written to be sure) |
| `LPC_GPIO2->FIOPIN` | 10 | read | 1 = up, 0 = pressed |
| `LPC_PINCON->PINMODE4` | 21:20 | 00 (reset) | Pull-up on P2.10 |

## The code

Try to write it yourself first, with the steps in "Try it" below. Then compare with this solution.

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
static void put_dec(uint32_t v) { char d[10]; int n = 0; do { d[n++] = '0' + v % 10; v /= 10; } while (v); while (n) putc_(d[--n]); }

static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }
static void delay_ms(uint32_t n) { uint32_t t = ms; while (ms - t < n); }

#define LED (1u << 18)                 /* P1.18 */
#define BTN (1u << 10)                 /* P2.10, pressed = LOW */

int main(void) {
    uart0_init();
    SysTick->LOAD = 4000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;
    LPC_GPIO1->FIODIR |= LED;          /* LED pin: output */
    LPC_GPIO2->FIODIR &= ~BTN;         /* button pin: input */
    puts_("press the button on P2.10\r\n");

    uint32_t presses = 0;
    int was_down = 0;
    for (;;) {
        int down = !(LPC_GPIO2->FIOPIN & BTN);         /* the level: LOW = pressed */

        if (down) LPC_GPIO1->FIOSET = LED;             /* the LED follows the level */
        else      LPC_GPIO1->FIOCLR = LED;

        if (down && !was_down) {                       /* the edge: up before, down now */
            presses++;
            puts_("presses: "); put_dec(presses); puts_("\r\n");
        }
        was_down = down;
        delay_ms(10);                                  /* read every 10 ms: bounce is over */
    }
}
```

### Line by line

1. `LED` and `BTN` are masks for bit 18 of port 1 and bit 10 of port 2.
2. `FIODIR &= ~BTN` clears bit 10: an input. It already is after reset; writing it says so in the code.
3. `!(LPC_GPIO2->FIOPIN & BTN)` tests bit 10 and turns "0 means pressed" into `down` = 1 when pressed.
4. The `if`/`else` copies the level to the LED with FIOSET and FIOCLR.
5. `down && !was_down` is the falling edge on the pin: the one loop pass where the press starts.
6. `was_down = down;` remembers the reading for the next pass.
7. `delay_ms(10)` sets the sampling rate, and with it the bounce filter.

## Try it

[Open in simulator](/simulator/?lesson=embedded-c-2-6)

### Your task, step by step

1. Make the LED follow the button: on while pressed, off when released.
2. Print "pressed" every time through the loop while it is down. Hold the button: a flood of lines. That is the level.
3. Add `was_down` and print only on the edge. Hold the button: one line per press.
4. Turn the line into a counter, `presses: N`.
5. Open **Signals ▾ > Logic Analyzer**: P2.10 and P1.18 move together.

### Experiments

- **Count releases instead.** Change the edge test to `!down && was_down`. The count now goes up when you let go.
- **No sampling delay.** Make the wait `delay_ms(0)` and click the button in the simulator: depending on how its contacts bounce, one click may count two or three.
- **Toggle with a press.** Make each press toggle the LED (`FIOPIN ^= LED` on the edge) instead of following the level: a push-on, push-off switch.

## Mistakes the simulator catches

- **Forgetting the `!`.** What you see: the LED is on while the button is up. Why: the button is active-low. Fix: pressed is `!(FIOPIN & BTN)`.
- **Counting the level.** What you see: one press counts dozens of times. Why: every 10 ms pass while held adds one. Fix: count only when `down && !was_down`.
- **Updating `was_down` before the test.** What you see: no press is ever counted. Why: `was_down` already equals `down` when the test runs. Fix: remember the reading at the end of the pass.
- **Pull-up switched off.** What you see: with PINMODE set to "neither", the reading floats and the LED flickers by itself. Fix: keep the pull-up for a button to GND.

## Check yourself

1. Why does P2.10 read 1 when the button is not pressed?
2. Write the test for "pressed" for a button on P1.22 to GND.
3. What is the difference between a level and an edge? Which one lights the LED, and which one counts?
4. What should be in `was_down` when the edge test runs?
5. Why does reading every 10 ms stop bounce from being counted?

### Answers

1. Nothing drives the pin, and the chip's pull-up holds it HIGH.
2. `!(LPC_GPIO1->FIOPIN & (1u << 22))`.
3. A level is the state now; an edge is a change. The level lights the LED; the edge counts presses.
4. The reading from the previous pass, 10 ms ago.
5. The contacts settle in a few milliseconds, so readings 10 ms apart never see the chatter as separate presses.
