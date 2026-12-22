---
id: embedded-c-2-2
course: embedded-c
status: published
writer: PinForge team
circuit: bar P2.0 8
test: run 250ms; expect bits P2.0 8 = 0x00; run 500ms; expect bits P2.0 8 = 0x08; run 500ms; expect bits P2.0 8 = 0x09; run 500ms; expect bits P2.0 8 = 0x89; run 500ms; expect bits P2.0 8 = 0x81; run 500ms; expect bits P2.0 8 = 0x01; run 500ms; expect uart0 "set bit 3     -> 0x08"; expect uart0 "toggle bit 7  -> 0x89"; expect uart0 "clear bit 3   -> 0x81"; expect uart0 "P2.0 is ON, P2.3 is OFF"; run 500ms; expect bits P2.0 8 = 0x00
tested: 2026-12-22
seo_title: Set, clear, toggle and test a bit in C - the four idioms of register programming
description: The four lines behind almost every register write - reg |= mask to set, reg &= ~mask to clear, reg ^= mask to toggle and reg & mask to test - shown step by step on eight LEDs of the LPC1768, with why each one leaves the other bits alone.
---
# Set, clear, toggle and test one bit

## What you will build

Eight LEDs on P2.0 to P2.7 that act out the four idioms of register programming, one step every half second, while the Serial Monitor says what each step did:

```text
all off       -> 0x00
set bit 3     -> 0x08
set bit 0     -> 0x09
toggle bit 7  -> 0x89
clear bit 3   -> 0x81
toggle bit 7  -> 0x01
P2.0 is ON, P2.3 is OFF
```

Watch the LEDs that are **not** named in a step: they never change. That is the whole point of these idioms.

### What you will learn

- The four idioms: set, clear, toggle and test a bit.
- Why `|=`, `&= ~` and `^=` leave every other bit as it was.
- Why a test needs `&` and a comparison with 0, not with 1.
- How to write each idiom for a register, such as P2.3 on port 2.

### Before you start

Lesson 2.1: the operators `|`, `&`, `^`, `~` and `<<`.

## In simple words

> Set means "make this bit 1", clear means "make it 0", toggle means "flip it", test means "is it 1?". Each one touches one bit and leaves all the others exactly as they were.

A register controls many things at once: port 2's FIOPIN controls 14 pins. If you want to switch on the LED on P2.3, you must not switch off the motor on P2.5 by accident. Writing `FIOPIN = 0x08` would do exactly that: it sets bit 3, and clears every other bit. The idioms change only the bit you name.

Think of a hotel switchboard: to call room 3 you press only button 3; you do not unplug every other call.

### Words to know

| Word | Meaning |
|---|---|
| Set a bit | Make it 1 |
| Clear a bit | Make it 0 |
| Toggle a bit | Change 0 to 1 or 1 to 0 |
| Test a bit | Find out whether it is 1 |
| Mask | A number with 1s at the bits to act on, here `1u << n` |
| Compound assignment | `x \|= m` means `x = x \| m`; the same for `&=` and `^=` |

## How it works

### The four idioms

| Idiom | Code | What happens to bit n | Other bits |
|---|---|---|---|
| Set | `reg \|= (1u << n);` | becomes 1 | unchanged |
| Clear | `reg &= ~(1u << n);` | becomes 0 | unchanged |
| Toggle | `reg ^= (1u << n);` | flips | unchanged |
| Test | `if (reg & (1u << n))` | read, not changed | ignored |

Learn these four lines by heart: they are most of what register code is.

### Why the other bits stay

Each idiom combines `reg` with a mask that has one 1 and seven 0s (here for bit 3, `0000 1000`). Look at what the operator does with a 0 in the mask:

| Operator | With a mask bit of 0 | With a mask bit of 1 |
|---|---|---|
| `x \| 0` | x (unchanged) | `x \| 1` = 1 (set) |
| `x & 1` (from `~mask`) | x (unchanged) | `x & 0` = 0 (cleared) |
| `x ^ 0` | x (unchanged) | `x ^ 1` = not x (toggled) |

For clear, the mask is turned inside out with `~`: `~0000 1000` is `1111 0111`, all ones except bit 3. Then `&` keeps every bit where the mask has a 1, and clears bit 3.

### Following the LEDs step by step

| Step | Code | Before | After | LEDs lit |
|---|---|---|---|---|
| start | `&= ~0xFFu` | ? | 0000 0000 | none |
| 1 | `\|= 1u << 3` | 0000 0000 | 0000 1000 | P2.3 |
| 2 | `\|= 1u << 0` | 0000 1000 | 0000 1001 | P2.3, P2.0 |
| 3 | `^= 1u << 7` | 0000 1001 | 1000 1001 | P2.7, P2.3, P2.0 |
| 4 | `&= ~(1u << 3)` | 1000 1001 | 1000 0001 | P2.7, P2.0 |
| 5 | `^= 1u << 7` | 1000 0001 | 0000 0001 | P2.0 |

Step 2 is the key one: setting bit 0 did not switch off bit 3.

### Testing: compare with 0, never with 1

`reg & (1u << 3)` is **not** 1 when bit 3 is set: it is `0000 1000`, which is 8. So:

| Test | Bit 3 set | Bit 3 clear | Correct? |
|---|---|---|---|
| `if (reg & (1u << 3))` | 8: true | 0: false | Yes |
| `if ((reg & (1u << 3)) != 0)` | true | false | Yes, the same, said out loud |
| `if ((reg & (1u << 3)) == 1)` | 8 == 1: **false** | false | **No**: never true for bits above 0 |

### Where you will see this

Every driver: `PCONP |= ...` to power a peripheral, `IntEnable &= ~...` to switch off one interrupt, `FIOPIN ^= LED` to blink, `if (LSR & LSR_THRE)` to check a status flag (you used that one in `putc_()`).

### On a real board

One detail matters on real silicon: `reg |= mask` is three steps for the CPU (read the register, OR, write it back). If an interrupt changes the same register between the read and the write, its change is lost. For GPIO, the LPC1768 offers FIOSET and FIOCLR, which set or clear bits in a single write; lesson 2.3 and Module 6 come back to this.

## The registers, explained

| Register | Width | Used here for |
|---|---|---|
| `LPC_GPIO2->FIODIR` | 32 bits | Bits 0 to 7 = 1: P2.0 to P2.7 are outputs |
| `LPC_GPIO2->FIOPIN` | 32 bits | Reading gives the pins' levels; writing sets the output levels |

```bits
FIO2PIN (low byte)
7 P2.7 = LED 7
3 P2.3 = LED 3
0 P2.0 = LED 0
```

The idioms work on FIOPIN as on any variable: the compiler reads it, changes the one bit, and writes it back.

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
static void put_hex(uint32_t v, int digits) { puts_("0x"); for (int s = (digits - 1) * 4; s >= 0; s -= 4) putc_("0123456789ABCDEF"[(v >> s) & 0xF]); }

static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }
static void delay_ms(uint32_t n) { uint32_t t = ms; while (ms - t < n); }

/* print what a step did, then hold it for half a second */
static void step(const char *what) {
    puts_(what); puts_(" -> "); put_hex(LPC_GPIO2->FIOPIN & 0xFF, 2); puts_("\r\n");
    delay_ms(500);
}

int main(void) {
    uart0_init();
    SysTick->LOAD = 4000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;
    LPC_GPIO2->FIODIR |= 0xFF;                       /* P2.0 to P2.7 outputs */

    for (;;) {
        LPC_GPIO2->FIOPIN &= ~0xFFu;                 step("all off      ");
        LPC_GPIO2->FIOPIN |= (1u << 3);              step("set bit 3    ");
        LPC_GPIO2->FIOPIN |= (1u << 0);              step("set bit 0    ");
        LPC_GPIO2->FIOPIN ^= (1u << 7);              step("toggle bit 7 ");
        LPC_GPIO2->FIOPIN &= ~(1u << 3);             step("clear bit 3  ");
        LPC_GPIO2->FIOPIN ^= (1u << 7);              step("toggle bit 7 ");

        /* test two bits: never compare with 1 */
        puts_((LPC_GPIO2->FIOPIN & (1u << 0)) ? "P2.0 is ON" : "P2.0 is OFF");
        puts_((LPC_GPIO2->FIOPIN & (1u << 3)) ? ", P2.3 is ON\r\n" : ", P2.3 is OFF\r\n");
        delay_ms(500);
    }
}
```

### Line by line

1. The UART block, `put_hex()` and the millisecond tick are the ones from earlier lessons.
2. `step()` prints a label and the low byte of FIOPIN (the eight LEDs), then waits 500 ms so you can see the LEDs.
3. `FIODIR |= 0xFF` is itself a "set" idiom, for eight bits at once: P2.0 to P2.7 become outputs, P2.8 to P2.13 keep their setting.
4. `FIOPIN &= ~0xFFu` clears eight bits at once: all LEDs off.
5. The five idiom lines are the table above, one per step.
6. The two tests use `? :` to pick a text: `(FIOPIN & mask)` is non-zero (true) when the bit is set.

## Try it

[Open in simulator](/simulator/?lesson=embedded-c-2-2)

### Step by step

1. Build and Run. Watch the LED bar and the Serial Monitor together.
2. At each step, check that only the named LED changed.
3. Open **Signals ▾ > Logic Analyzer**: P2.0 stays HIGH from step 2 to the end of each round, while P2.3 and P2.7 go on and off around it.

### Experiments

- **The destroying version.** Replace `LPC_GPIO2->FIOPIN |= (1u << 0);` with `LPC_GPIO2->FIOPIN = (1u << 0);`. Step 2 now switches P2.3 off: a plain `=` writes every bit.
- **Compare with 1.** Change the first test to `(LPC_GPIO2->FIOPIN & (1u << 3)) == 1 ? ...`. It always says OFF, even when P2.3 is lit.
- **Several bits at once.** Set bits 1 and 6 in one line: `|= (1u << 1) | (1u << 6);`.

## Mistakes the simulator catches

- **`=` instead of `|=`.** What you see: switching on one LED switches the others off. Why: `=` writes the whole register. Fix: `|=` to set, `&= ~` to clear.
- **`&= (1u << n)` to clear.** What you see: every LED goes off except the one you meant to clear. Why: the mask was not inverted; `&` with it keeps only bit n. Fix: `&= ~(1u << n)`.
- **Comparing a test with 1.** What you see: a button or flag on any bit above 0 is never seen. Fix: test for non-zero.

## Check yourself

1. Write the line that sets bit 5 of `x`, and the one that clears it.
2. Why does `x &= ~(1u << 2)` leave bit 7 of `x` alone?
3. What does `x ^= (1u << 4)` do if run twice?
4. `x` is 0x40. What is `x & (1u << 6)`, and is `(x & (1u << 6)) == 1` true?
5. Why is `FIO2PIN = 0x08` a bad way to switch on P2.3?

### Answers

1. `x |= (1u << 5);` and `x &= ~(1u << 5);`.
2. `~(1u << 2)` has a 1 at bit 7, and `x & 1` keeps x's bit.
3. It flips bit 4 and then flips it back: `x` is unchanged.
4. 0x40 (64); the comparison with 1 is false, though the bit is set.
5. It also clears every other bit of the port, switching off whatever else is on port 2.
