---
id: embedded-c-2-1
course: embedded-c
status: published
writer: PinForge team
test: run 600ms; expect uart0 "a      = 0b1100 0101 (0xC5)"; expect uart0 "a & b  = 0b0000 0100 (0x04)"; expect uart0 "a | b  = 0b1111 1101 (0xFD)"; expect uart0 "a ^ b  = 0b1111 1001 (0xF9)"; expect uart0 "~a     = 0b0011 1010 (0x3A)"; expect uart0 "a << 1 = 0b1000 1010 (0x8A)"; expect uart0 "a >> 2 = 0b0011 0001 (0x31)"; expect uart0 "a && b = 1"; expect uart0 "5 << 1 = 10, 200 >> 2 = 50"
tested: 2026-12-22
seo_title: Bitwise operators in C - AND, OR, XOR, NOT and shifts, explained for microcontrollers
description: The six bitwise operators of C, & | ^ ~ << >>, with truth tables, worked examples in binary, and what each one is used for on a microcontroller. Plus the traps - & against &&, precedence, and why 1u << 31 needs the u.
---
# Bitwise operators: & | ^ ~ << >>

## What you will build

A program that applies each bitwise operator to two bytes and prints the result in binary, so you can see every bit move:

```text
a      = 0b1100 0101 (0xC5)
b      = 0b0011 1100 (0x3C)
a & b  = 0b0000 0100 (0x04)
a | b  = 0b1111 1101 (0xFD)
a ^ b  = 0b1111 1001 (0xF9)
~a     = 0b0011 1010 (0x3A)
a << 1 = 0b1000 1010 (0x8A)
a >> 2 = 0b0011 0001 (0x31)
a && b = 1
5 << 1 = 10, 200 >> 2 = 50
```

### What you will learn

- What each of the six bitwise operators does, bit by bit.
- What each one is used for when you program registers.
- Why shifting left by one doubles a number, and shifting right halves it.
- The difference between `&` and `&&`, and `|` and `||`.
- Three traps: precedence, shifting into the sign bit, and `~` on small types.

### Before you start

Lesson 1.4: binary, hex and the printing functions used here.

## In simple words

> Ordinary maths treats a number as one value. Bitwise operators treat it as a row of separate switches, and work on each switch on its own.

A register is a row of 32 switches, each one controlling something: a pin, a feature, a flag. You almost never want to change the whole row; you want to flip one switch, or read one. The bitwise operators are the tools for that.

Think of a row of light switches in a hall. `|` is "turn these on", `&` with a mask is "keep only these", `^` is "flip these", `~` is "the opposite of every switch", and the shifts slide the whole pattern along the row.

### Words to know

| Word | Meaning |
|---|---|
| Bitwise | Working on each bit on its own |
| Mask | A number whose 1 bits select the bits you care about |
| Truth table | A table of every input combination and its result |
| Shift | Moving all bits left or right by some places |
| LSB / MSB | Least significant bit (bit 0) / most significant bit (the top bit) |
| Logical operator | `&&`, `\|\|`, `!`: they treat a whole number as true (not 0) or false (0) |

## How it works

### AND, OR, XOR: one bit at a time

Each of these takes two numbers and combines bit 0 with bit 0, bit 1 with bit 1, and so on, with these rules:

| x | y | x & y (AND) | x \| y (OR) | x ^ y (XOR) |
|---|---|---|---|---|
| 0 | 0 | 0 | 0 | 0 |
| 0 | 1 | 0 | 1 | 1 |
| 1 | 0 | 0 | 1 | 1 |
| 1 | 1 | 1 | 1 | 0 |

In words: **AND** gives 1 only if both are 1; **OR** gives 1 if either is 1; **XOR** gives 1 if they are different.

Worked example with a = 0xC5 and b = 0x3C:

```text
a      1100 0101
b      0011 1100
a & b  0000 0100   only bit 2 is 1 in both
a | b  1111 1101   every bit that is 1 in either
a ^ b  1111 1001   every bit where they differ
```

### NOT: flip every bit

`~a` turns every 0 into 1 and every 1 into 0: `~1100 0101` is `0011 1010`. It is mostly used to build "everything except" masks: `~(1u << 3)` is all ones except bit 3.

### Shifts: slide the bits

`x << n` moves every bit n places left; zeros come in on the right, and bits that fall off the top are lost. `x >> n` moves them right; for unsigned numbers, zeros come in on the left.

```text
a       1100 0101
a << 1  1000 1010   (the top 1 fell off: in 8 bits, 0x18A becomes 0x8A)
a >> 2  0011 0001   (the two lowest bits fell off)
```

Each place left multiplies by 2, each place right divides by 2 (dropping the remainder): `5 << 1` is 10, `200 >> 2` is 50. Compilers use this trick for you; you will use it mostly to **build masks**: `1u << 18` is "only bit 18", the mask for P1.18.

### What each operator is for

| Operator | Used to | Example |
|---|---|---|
| `\|` | Set bits (turn on) | `reg \|= 1u << 3;` |
| `&` with `~` | Clear bits (turn off) | `reg &= ~(1u << 3);` |
| `^` | Toggle bits | `reg ^= 1u << 3;` |
| `&` | Test bits, or keep some bits | `if (reg & (1u << 3))` |
| `<<` | Build a mask, put a value in place | `1u << 18`, `val << 4` |
| `>>` | Bring a field down to bit 0 | `(reg >> 4) & 0xF` |

Lesson 2.2 turns the first four rows into the four idioms you will write every day.

### & is not &&

`&` works bit by bit; `&&` works on the whole number as true or false. With a = 0xC5 and b = 0x3C:

| Expression | Result | Why |
|---|---|---|
| `a & b` | 0x04 | bit 2 is set in both |
| `a && b` | 1 | both are non-zero, so "true and true" |
| `0x40 & 0x04` | 0 | no bit in common |
| `0x40 && 0x04` | 1 | both are non-zero |

The last two lines are why mixing them up is so dangerous: `if (flags && MASK)` is true whenever `flags` is non-zero, whatever bit you meant to test.

### Three traps

1. **Precedence.** `==` binds tighter than `&`. `if (reg & 0x0F == 0x05)` means `reg & (0x0F == 0x05)`, which is `reg & 0`: always false. Write `if ((reg & 0x0F) == 0x05)`.
2. **The sign bit.** `1 << 31` shifts a 1 into the sign bit of a signed `int`: undefined behaviour. `1u << 31` is unsigned and fine. Make every mask unsigned: `1u`.
3. **`~` on a small type.** `~a` with `uint8_t a = 0xC5` is calculated in 32 bits: `0xFFFFFF3A`. Stored back into a `uint8_t` it becomes `0x3A`, but compared directly (`if (~a == 0x3A)`) it is not equal. Lesson 5.1 explains why.

### Where you will see this

Every line of register code in every embedded project: enabling a clock (`|=`), stopping a timer (`&= ~`), checking a status flag (`&`), packing a value into a field (`<<`). Network code uses the same operators to build packets, and graphics code to pack colours.

### On a real board

Nothing changes on a real chip: these operators compile to single Cortex-M3 instructions (AND, ORR, EOR, MVN, LSL, LSR), each taking one clock cycle.

## The registers, explained

No register is changed in this lesson; it prints values. The connection with registers, using P1.18 as the example:

| Goal | Code |
|---|---|
| Make a mask for bit 18 | `1u << 18` = 0x0004 0000 |
| Set it in a register | `LPC_GPIO1->FIODIR \|= 1u << 18;` |
| Test it | `if (LPC_GPIO1->FIOPIN & (1u << 18))` |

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
static void put_dec(uint32_t v) { char d[10]; int n = 0; do { d[n++] = '0' + v % 10; v /= 10; } while (v); while (n) putc_(d[--n]); }
static void put_hex(uint32_t v, int digits) { puts_("0x"); for (int s = (digits - 1) * 4; s >= 0; s -= 4) putc_("0123456789ABCDEF"[(v >> s) & 0xF]); }
static void put_bin(uint32_t v, int bits) { puts_("0b"); for (int b = bits - 1; b >= 0; b--) { putc_(((v >> b) & 1) ? '1' : '0'); if (b > 0 && b % 4 == 0) putc_(' '); } }

/* print a byte as "label 0b.... .... (0x..)" */
static void show(const char *label, uint8_t v) {
    puts_(label); put_bin(v, 8); puts_(" ("); put_hex(v, 2); puts_(")\r\n");
}

int main(void) {
    uart0_init();
    uint8_t a = 0xC5;                    /* 1100 0101 */
    uint8_t b = 0x3C;                    /* 0011 1100 */

    show("a      = ", a);
    show("b      = ", b);
    show("a & b  = ", a & b);            /* AND: 1 where both are 1 */
    show("a | b  = ", a | b);            /* OR: 1 where either is 1 */
    show("a ^ b  = ", a ^ b);            /* XOR: 1 where they differ */
    show("~a     = ", (uint8_t)~a);      /* NOT: every bit flipped, kept to 8 bits */
    show("a << 1 = ", (uint8_t)(a << 1));/* the top bit falls off */
    show("a >> 2 = ", a >> 2);           /* the two lowest bits fall off */

    puts_("a && b = "); put_dec(a && b); puts_("\r\n");   /* logical: true and true */
    puts_("5 << 1 = "); put_dec(5u << 1); puts_(", 200 >> 2 = "); put_dec(200u >> 2); puts_("\r\n");

    for (;;) { }
}
```

### Line by line

1. The UART block and the printing functions are the ones you wrote in lab 1.4.
2. `show()` prints one line: a label, the byte in binary, and the same byte in hex.
3. `a & b`, `a | b`, `a ^ b`: the three two-input operators. Their results fit in 8 bits.
4. `(uint8_t)~a`: `~` works in 32 bits (lesson 5.1), so the cast keeps the low 8 bits, the ones we mean.
5. `(uint8_t)(a << 1)`: the shift gives 0x18A in 32 bits; the cast drops the bit that "fell off" an 8-bit value.
6. `a && b` is the logical AND: 1 (true) because both are non-zero.
7. `5u << 1` and `200u >> 2` show the doubling and halving.

## Try it

[Open in simulator](/simulator/?lesson=embedded-c-2-1)

### Step by step

1. Build and Run. Read the ten lines in the Serial Monitor.
2. For each line, check every bit yourself with the truth table. Start with `a & b`: only bit 2 is 1 in both.
3. Look at `a << 1` and `a >> 2`: find the bits that fell off.

### Experiments

- **Without the casts.** Remove `(uint8_t)` from the `~a` line. The value passed to `show()` is cut to 8 bits anyway, so nothing changes here; but add `put_hex(~a, 8)` and see the 32-bit result, `0xFFFFFF3A`.
- **XOR twice.** Print `(a ^ b) ^ b`. You get `a` back: XOR with the same mask twice undoes itself. That is why `^=` toggles.
- **The precedence trap.** Print `a & 0x0F == 0x05` and `(a & 0x0F) == 0x05`. The first is 0, the second is 1. (The compiler warns about the first: read the warning.)

## Mistakes the simulator catches

- **`&&` instead of `&`.** What you see: a test of one bit is true whenever any bit is set. Why: `&&` looks at the whole number. Fix: `&` for bits, `&&` only between true/false conditions.
- **Missing brackets around `&`.** What you see: `if (x & MASK == MASK)` is never true. Why: `==` is done first. Fix: `if ((x & MASK) == MASK)`.
- **`1 << 31` without `u`.** What you see: the compiler warns, and the result may be negative or optimised away. Why: it shifts into the sign bit of an `int`. Fix: `1u << 31`.

## Check yourself

1. What are `0xF0 & 0x3C`, `0xF0 | 0x3C` and `0xF0 ^ 0x3C`?
2. What is `~0x0F` kept to 8 bits?
3. What is `1u << 5`, in binary and in hex?
4. Why is `0x80 && 0x01` equal to 1 but `0x80 & 0x01` equal to 0?
5. What does `(0xA7 >> 4) & 0xF` give, and what is it used for?

### Answers

1. 0x30, 0xFC and 0xCC.
2. 0xF0.
3. 0b0010 0000, 0x20.
4. `&&` asks "are both non-zero?" (yes); `&` asks "which bits are 1 in both?" (none).
5. 0xA (10): it brings the top nibble down to bit 0, to read a 4-bit field.
