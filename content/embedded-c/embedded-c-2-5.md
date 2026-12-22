---
id: embedded-c-2-5
course: embedded-c
status: published
writer: PinForge team
circuit: bar P2.0 8
test: run 50ms; expect bits P2.0 8 = 0x00; run 100ms; expect bits P2.0 8 = 0x01; run 100ms; expect bits P2.0 8 = 0x02; run 100ms; expect bits P2.0 8 = 0x03; run 1200ms; expect bits P2.0 8 = 0x0F; mark; run 5200ms; expect period P2.0 200ms 3%; expect period P2.3 1600ms 3%; run 18930ms; expect bits P2.0 8 = 0x00; expect uart0 "wrapped to 0 after 256 steps"
tested: 2026-12-22
seo_title: Embedded C lab - a binary counter on eight LEDs with a uint8_t
description: Lab for Module 2. Show a byte on eight LEDs of the LPC1768 without disturbing the rest of the port, count from 0 to 255 in binary with a uint8_t that wraps by itself, and measure how each LED is half the frequency of the one before.
---
# Lab: a byte on eight LEDs

## What you will build

Eight LEDs on P2.0 to P2.7 that count in binary, one step every 100 ms: 0000 0000, 0000 0001, 0000 0010, 0000 0011, ... up to 1111 1111, then back to 0000 0000. The counter is a `uint8_t`, so it wraps from 255 to 0 by itself, and the Serial Monitor says when:

```text
counting on P2.0 to P2.7
wrapped to 0 after 256 steps
```

You will also measure a lovely property of binary counting: each LED blinks at exactly half the speed of the one to its right.

### What you will learn

- How to show a byte on eight pins without touching the other pins of the port.
- Two ways to do it: a field write on FIOPIN, or a FIOSET and FIOCLR pair.
- Why a `uint8_t` counter needs no "if it reaches 256" check.
- How to predict each LED's frequency from its bit number.

### Before you start

Lessons 2.2 and 2.3 (idioms and fields), and lesson 1.3 (wrap-around).

## In simple words

> A byte is eight bits, and eight LEDs are eight lamps. Put bit 0 on the first lamp, bit 1 on the second, and so on, and the lamps show the byte.

Counting in binary on lamps is the oldest computer display there is: early computers had rows of lamps on the front panel showing exactly this. Bit 0 changes every step, bit 1 every two steps, bit 2 every four, and bit 7 only every 128 steps.

Think of a car's odometer again, with only the digits 0 and 1 on each wheel. The right-hand wheel turns every kilometre; the next one turns when the first goes from 1 back to 0; and so on to the left.

### Words to know

| Word | Meaning |
|---|---|
| Binary counter | A number shown bit by bit as it counts up |
| LSB | Bit 0, the rightmost LED here (P2.0) |
| MSB | Bit 7, the leftmost LED here (P2.7) |
| Wrap | Going from the largest value back to 0 |
| FIOSET / FIOCLR | Registers that set or clear only the bits written as 1 |

## How it works

### Plan it on paper

| Step | Time | Count | LEDs (P2.7 … P2.0) |
|---|---|---|---|
| 0 | 0 ms | 0 | 0000 0000 |
| 1 | 100 ms | 1 | 0000 0001 |
| 2 | 200 ms | 2 | 0000 0010 |
| 3 | 300 ms | 3 | 0000 0011 |
| 15 | 1.5 s | 15 | 0000 1111 |
| 255 | 25.5 s | 255 | 1111 1111 |
| 256 | 25.6 s | 0 | 0000 0000 |

```flow
@dir down
@caption The counter: show, wait, add one, forever
setup[P2.0 to P2.7 outputs\ncount = 0] -> show[show count on the LEDs] -> wait[wait 100 ms] -> inc[count = count + 1] -> z{count == 0?} -> say[print: wrapped] : yes
z -> show : no
say -> show
```

### Writing 8 bits without touching the rest

Port 2 has 14 pins; our LEDs are only 8 of them. There are two good ways to write just those 8:

| Way | Code | Writes |
|---|---|---|
| Field write (lesson 2.3) | `FIOPIN = (FIOPIN & ~0xFFu) \| v;` | One read, one write |
| SET and CLR | `FIOSET = v; FIOCLR = (uint8_t)~v;` | Two writes, no read |

FIOSET makes HIGH every pin whose bit you write as 1, and does nothing for the 0s. FIOCLR makes LOW every pin whose bit you write as 1. So `FIOSET = v` lights the LEDs that should be on, and `FIOCLR = (uint8_t)~v` switches off the ones that should be off; the `(uint8_t)` keeps `~v` to the 8 LED bits, so P2.8 to P2.13 are never named. This lab uses the SET and CLR pair: it never reads the port, so nothing else can be changed by accident.

### Why the counter wraps by itself

`count` is a `uint8_t`. Adding 1 to 255 gives 256 in 32-bit maths, and storing it back into 8 bits keeps 256 − 256 = 0 (lesson 1.3). No `if (count > 255)` is needed; in fact it could never be true. Here the wrap is exactly what we want; the trick is to choose it on purpose.

### Each LED is half the speed of the one before

Bit n of a counter changes every 2ⁿ steps, so it repeats (on then off) every 2ⁿ⁺¹ steps:

| LED | Changes every | Period | Frequency |
|---|---|---|---|
| P2.0 (bit 0) | 1 step = 100 ms | 200 ms | 5 Hz |
| P2.1 (bit 1) | 2 steps | 400 ms | 2.5 Hz |
| P2.3 (bit 3) | 8 steps | 1.6 s | 0.625 Hz |
| P2.7 (bit 7) | 128 steps | 25.6 s | 0.039 Hz |

This is how a digital clock divider works: a counter turns one fast clock into many slower ones, each half the one before.

### Where you will see this

Binary counters are inside every timer peripheral, every frequency divider and every address generator. LED bars showing a byte are still used on test benches and industrial I/O modules to show the state of eight inputs or outputs at a glance.

### On a real board

With real LEDs, put one 330 Ω resistor in series with each LED, as the simulator's LED bar does: 3.3 V across a red LED and 330 Ω is about 4 mA per pin, comfortably inside what an LPC1768 pin can drive.

## The registers, explained

| Register | Bits | Written | Why |
|---|---|---|---|
| `LPC_GPIO2->FIODIR` | 7:0 | `\|= 0xFF` | P2.0 to P2.7 outputs, the others unchanged |
| `LPC_GPIO2->FIOSET` | 7:0 | `v` | The 1 bits of v: those LEDs on |
| `LPC_GPIO2->FIOCLR` | 7:0 | `(uint8_t)~v` | The 0 bits of v: those LEDs off |

```bits
FIO2SET / FIO2CLR
31:8 = 0 never written: P2.8 to P2.13 untouched
7:0 = v or ~v the eight LEDs
```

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

/* show a byte on P2.0 to P2.7, and leave P2.8 to P2.13 alone */
static void show_byte(uint8_t v) {
    LPC_GPIO2->FIOSET = v;                 /* LEDs that should be on */
    LPC_GPIO2->FIOCLR = (uint8_t)~v;       /* LEDs that should be off */
}

int main(void) {
    uart0_init();
    SysTick->LOAD = 4000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;
    LPC_GPIO2->FIODIR |= 0xFF;
    puts_("counting on P2.0 to P2.7\r\n");

    uint8_t count = 0;
    for (;;) {
        show_byte(count);
        delay_ms(100);
        count++;                           /* 255 + 1 wraps to 0 by itself */
        if (count == 0) puts_("wrapped to 0 after 256 steps\r\n");
    }
}
```

### Line by line

1. `show_byte()` writes the 1 bits of `v` to FIOSET and the 0 bits (as 1s, via `~`) to FIOCLR. Only bits 7:0 are ever written.
2. `(uint8_t)~v` matters: `~v` alone is 32 bits with 24 extra ones on top, which would switch off P2.8 to P2.13 too.
3. `FIODIR |= 0xFF` makes the eight LED pins outputs and keeps the rest.
4. The loop shows the count, waits 100 ms and adds 1.
5. `count == 0` after `count++` happens exactly when it wrapped from 255.

## Try it

[Open in simulator](/simulator/?lesson=embedded-c-2-5)

### Your task, step by step

1. Make P2.0 to P2.7 outputs and light only P2.0, to check the wiring.
2. Write `show_byte(v)` and test it with 0xA5: LEDs 7, 5, 2 and 0 lit.
3. Add the 1 ms tick and a `uint8_t` counter that goes up every 100 ms.
4. Print a message when it wraps.
5. Open **Signals ▾ > Logic Analyzer** and press Fit to screen: P2.0 has a period of 200 ms, P2.1 400 ms, P2.3 1.6 s. Check them against the table.

### Experiments

- **Count down.** `count--`: the LEDs run 255, 254, ... and wrap from 0 to 255.
- **Rotate a single light.** Start at 1 and do `count = (uint8_t)((count << 1) | (count >> 7));` each step: the light runs round the bar forever.
- **Gray code.** Show `count ^ (count >> 1)` instead of `count`. Now exactly one LED changes at each step, the way rotary encoders count.

## Mistakes the simulator catches

- **`FIOCLR = ~v` without the cast.** What you see: anything else on port 2 (a buzzer on P2.8, say) switches off. Why: `~v` has bits 8 to 31 set. Fix: `(uint8_t)~v` or `~v & 0xFF`.
- **`FIOPIN = v`.** What you see: the LEDs count, and other port-2 outputs go LOW. Why: a plain write sets all 32 bits. Fix: a field write, or the SET and CLR pair.
- **An `int` counter with `if (count > 255)`.** What you see: it works, but needs code a `uint8_t` does not. Not a bug, but know why the `uint8_t` version needs no check.

## Check yourself

1. Which LEDs are lit for count = 0x5A?
2. What does `FIOCLR = 0x0F` do to P2.0 to P2.7, and to P2.8?
3. Why must `~v` be cut to 8 bits before writing it to FIOCLR?
4. At 100 ms per step, what is the period of P2.5?
5. Why is `if (count > 255)` never true for a `uint8_t`?

### Answers

1. 0101 1010: P2.6, P2.4, P2.3 and P2.1.
2. P2.0 to P2.3 go LOW; P2.4 to P2.7 and P2.8 are untouched.
3. In 32 bits it has 1s above bit 7, which would clear P2.8 to P2.13 as well.
4. 2⁵⁺¹ steps = 64 × 100 ms = 6.4 s.
5. A `uint8_t` can only hold 0 to 255.
