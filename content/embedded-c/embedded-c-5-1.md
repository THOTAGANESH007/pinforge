---
id: embedded-c-5-1
course: embedded-c
status: published
writer: PinForge team
test: run 900ms; expect uart0 "1. a + b              = 300"; expect uart0 "2. ~m                 = -16"; expect uart0 "   (uint8_t)~m == 0xF0 = 1"; expect uart0 "3. -5 as uint32_t     = 4294967291"; expect uart0 "   fits(-5, 10)       = 0"; expect uart0 "4. done * 100 / total = 8"; expect uart0 "   done / (total/100) = 62"; expect uart0 "   64-bit maths       = 62"; expect uart0 "5. -7 / 2             = -3"; expect uart0 "   -7 % 2             = -1"; expect uart0 "   -7 >> 1            = -4"; expect uart0 "6. now - start        = 21"; expect uart0 "   now >= start + 10  = 0"; expect uart0 "   now - start >= 10  = 1"
tested: 2026-12-22
seo_title: Embedded C integer traps - promotion, signed vs unsigned, overflow, negative division and timer wrap
description: The six integer mistakes that cause most embedded bugs, each printed on a real LPC1768 - integer promotion, ~ on small types, negative values passed as unsigned, overflow before division, negative division and shifts, and timer wrap-around.
---
# Integer traps

## What you will build

A program that runs six small experiments and prints what the chip really computes. Each one is a mistake that has shipped in real products:

```text
1. a + b              = 300
2. ~m                 = -16
   (uint8_t)~m == 0xF0 = 1
3. -5 as uint32_t     = 4294967291
   fits(-5, 10)       = 0
4. done * 100 / total = 8
   done / (total/100) = 62
   64-bit maths       = 62
5. -7 / 2             = -3
   -7 % 2             = -1
   -7 >> 1            = -4
6. now - start        = 21
   now >= start + 10  = 0
   now - start >= 10  = 1
```

Some of these look wrong. They are all correct C. The lesson is about why.

### What you will learn

- Integer promotion: small types are widened to `int` before any maths.
- Why `~` on a `uint8_t` gives a surprising number.
- What happens when a negative number meets an unsigned one.
- How a multiplication can overflow before a division brings the result back down.
- How C divides and shifts negative numbers.
- The one safe way to compare times that wrap around.

### Before you start

Lesson 1.3 (fixed-width types and what happens when a value does not fit) and lesson 2.1 (bitwise operators).

## In simple words

> C does maths in `int` or wider, and it quietly converts numbers to make both sides of an operator the same type. Most surprises come from those quiet conversions, not from the maths itself.

On a desktop, these traps hide behind big numbers and fast processors. On a microcontroller, you use `uint8_t` and `uint16_t` to save memory, you count milliseconds in a `uint32_t` that wraps after 49 days, and you read sensors that can return negative error codes. That is exactly where the conversions bite.

### Words to know

| Word | Meaning |
|---|---|
| Integer promotion | `char`, `short`, `uint8_t` and `uint16_t` become `int` before maths |
| Usual arithmetic conversion | When signed meets unsigned of the same size, the signed one becomes unsigned |
| Overflow | A result too big for its type; unsigned wraps, signed is undefined |
| Truncation | Dropping the fractional part of a division |
| Wrap-around | A counter going from its largest value back to 0 |

## How it works

### 1. Promotion: small types become int

```c
uint8_t a = 200, b = 100;
a + b      /* 300, not 44 */
```

Before adding, C turns both `uint8_t` values into `int`. The sum is computed in 32 bits and is 300. Only when you store it back into a `uint8_t` is it cut to 8 bits (44, as lesson 1.3 showed). So `if (a + b > 255)` works as you would hope, but `uint8_t sum = a + b;` loses data with no warning.

### 2. ~ on a small type

```c
uint8_t m = 0x0F;
~m         /* -16, not 0xF0 */
```

`m` is promoted to the `int` 0x0000000F first. Inverting all 32 bits gives 0xFFFFFFF0, which is -16 as an `int`. So `~m == 0xF0` is always false, and GCC with `-Wall -Wextra` warns: *comparison of promoted bitwise complement of an unsigned value with constant*. Cast back to the small type, `(uint8_t)~m`, to keep the low 8 bits.

### 3. A negative number meets unsigned

```c
static int fits(uint32_t len, uint32_t room) { return len <= room; }
int32_t len = -5;             /* an error code from a driver */
fits(len, 10)                 /* 0: -5 arrives as 4294967291 */
```

Passing an `int32_t` to a `uint32_t` parameter converts it silently: -5 becomes 4294967291 (2³² − 5). The same thing happens in `len <= 10u` written directly, but there GCC warns: *comparison of integer expressions of different signedness*. Treat that warning as an error. Check for negative values **before** they meet unsigned code.

```flow
@dir right
@caption What -5 looks like in 32 bits
s(int32_t -5\n0xFFFFFFFB) -> u(uint32_t\n4294967291) : same bits,\nread as unsigned
```

### 4. Overflow before division

A progress bar: 50 000 000 of 80 000 000 bytes sent. The real answer is 62 %.

```c
done * 100 / total     /* 8  */
```

`done * 100` is 5 000 000 000, more than a `uint32_t` can hold (4 294 967 295). It wraps to 705 032 704 first, and then the division gives 8. Two fixes:

| Fix | Code | Cost |
|---|---|---|
| Divide first | `done / (total / 100)` | Loses a little precision if `total` is not a multiple of 100 |
| Do it in 64 bits | `(uint64_t)done * 100 / total` | Bigger and slower: the Cortex-M3 has no 64-bit divide instruction, so a library routine does it |

The cast must be on an operand, not on the result: `(uint64_t)(done * 100)` still overflows, because the multiplication already happened in 32 bits.

### 5. Dividing and shifting negatives

| Expression | Result | Why |
|---|---|---|
| `-7 / 2` | -3 | C truncates towards zero |
| `-7 % 2` | -1 | The remainder takes the sign of the left side |
| `-7 >> 1` | -4 | GCC shifts in copies of the sign bit, which rounds down |

So for negative numbers, `x >> 1` is **not** the same as `x / 2`. On unsigned values they are the same, which is why bit-shifting tricks belong with unsigned types.

### 6. Time that wraps

A millisecond counter in a `uint32_t` wraps from 4 294 967 295 to 0 after about 49.7 days. Suppose a wait started at `start = 0xFFFFFFF0` and the counter now reads 5: 21 ms have passed.

```text
ms:  0xFFFFFFF0 ... 0xFFFFFFFA ... 0xFFFFFFFF  0  1  2  3  4  5
     ^ start        ^ start + 10               (wrapped)      ^ now
```

| Test | Result | Right? |
|---|---|---|
| `now >= start + 10` | 0 | No: `start + 10` is near the top, and 5 is small |
| `now - start >= 10` | 1 | Yes: unsigned subtraction wraps too, giving 21 |

That is why every `delay_ms()` in this course is written `ms - t < n`: it keeps working across the wrap.

### On a real board

All six results are the same on real hardware, because they come from the C rules and the Cortex-M3's instructions, not from the simulator. The 49.7-day wrap is a classic field bug: the device passes every test in the lab and then hangs after seven weeks on site.

## The registers, explained

No register is used here except the UART. These rules matter most when you compute values that go into registers: a baud-rate divider, a timer reload or a PWM duty, where an overflowed intermediate silently gives the wrong setting.

| Where it bites | Example |
|---|---|
| Timer reload | `SYSTEM_HZ * ms / 1000` overflows for long periods; divide first |
| ADC scaling | `raw * 3300 / 4095` fits in 32 bits; `raw * 3300000` would not |
| Register masks | `~MASK` on a `uint8_t` mask sets 24 unwanted high bits |

## The code

```c
#include <stdint.h>
#include "lpc17xx.h"

/* ---- UART0 at 9600 8N1, and printing functions (lesson 1.4 explains them) ---- */
static void uart0_init(void) {
    LPC_PINCON->PINSEL0 = (LPC_PINCON->PINSEL0 & ~(0xFu << 4)) | (1u << 4) | (1u << 6);
    LPC_UART0->LCR = LCR_DLAB | 3; LPC_UART0->DLL = 6; LPC_UART0->DLM = 0;
    LPC_UART0->FDR = (12u << 4) | 1; LPC_UART0->LCR = 3; LPC_UART0->FCR = 7;
}
static void putc_(char c) { while (!(LPC_UART0->LSR & LSR_THRE)); LPC_UART0->THR = c; }
static void puts_(const char *s) { while (*s) putc_(*s++); }
static void put_uint(uint32_t v) { char d[10]; int n = 0; do { d[n++] = '0' + v % 10; v /= 10; } while (v); while (n) putc_(d[--n]); }
static void put_int(int32_t v) { if (v < 0) { putc_('-'); put_uint(0u - (uint32_t)v); } else put_uint((uint32_t)v); }
static void line(const char *label, int32_t v) { puts_(label); put_int(v); puts_("\r\n"); }
static void uline(const char *label, uint32_t v) { puts_(label); put_uint(v); puts_("\r\n"); }

/* trap 3: a length check that trusts its caller */
static int fits(uint32_t len, uint32_t room) { return len <= room; }

int main(void) {
    uart0_init();

    /* 1. promotion: the sum is an int */
    uint8_t a = 200, b = 100;
    line("1. a + b              = ", a + b);

    /* 2. ~ works on the promoted int */
    uint8_t m = 0x0F;
    line("2. ~m                 = ", ~m);
    line("   (uint8_t)~m == 0xF0 = ", (uint8_t)~m == 0xF0);

    /* 3. negative meets unsigned */
    int32_t len = -5;
    uline("3. -5 as uint32_t     = ", (uint32_t)len);
    line("   fits(-5, 10)       = ", fits(len, 10));

    /* 4. overflow before division */
    uint32_t done = 50000000, total = 80000000;
    uline("4. done * 100 / total = ", done * 100 / total);
    uline("   done / (total/100) = ", done / (total / 100));
    uline("   64-bit maths       = ", (uint32_t)((uint64_t)done * 100 / total));

    /* 5. negative division and shift */
    int32_t n = -7;
    line("5. -7 / 2             = ", n / 2);
    line("   -7 % 2             = ", n % 2);
    line("   -7 >> 1            = ", n >> 1);

    /* 6. a counter that wrapped */
    uint32_t start = 0xFFFFFFF0u, now = 5;
    uline("6. now - start        = ", now - start);
    line("   now >= start + 10  = ", now >= start + 10);
    line("   now - start >= 10  = ", now - start >= 10);

    for (;;) { }
}
```

### Line by line

1. `line()` prints signed results, `uline()` unsigned ones, so each value appears as C really holds it.
2. Experiments 1 and 2 show promotion: the maths happens on `int`.
3. Experiment 3 hides the conversion inside a function call, where the compiler does not warn.
4. Experiment 4 compares the overflowing formula with the two fixes.
5. Experiment 5 shows that `/` and `>>` round differently for negatives.
6. Experiment 6 compares a deadline test with an elapsed-time test across the wrap.

## Try it

[Open in simulator](/simulator/?lesson=embedded-c-5-1)

### Your task, step by step

1. Build and run. Compare every line with the table above and explain it to yourself before reading the reason.
2. Add `if (len < 10u) puts_("small\r\n");` and build. Read the warning in the Build tab, then remove the line.
3. Change `fits()` so it takes an `int32_t len` and returns 0 for negative values first. Run: `fits(-5, 10)` still prints 0, but now for the right reason.
4. Change `total` to 80 000 and `done` to 50 000. All three methods of experiment 4 now agree, because nothing overflows.

### Experiments

- **Store it.** Add `uint8_t s = a + b;` and print it: 44. The maths was right; the store cut it.
- **Unsigned shift.** Print `(uint32_t)n >> 1`. The sign bit is no longer copied, and you get 2147483644.
- **Real wrap.** In a SysTick program, start the counter at `0xFFFFF000` instead of 0 and check that `delay_ms()` still works 4 seconds later.

## Mistakes the simulator catches

- **A warning ignored.** What you see: the Build tab shows a sign-compare warning and the program misbehaves. Why: a signed value was compared with an unsigned one. Fix: check the sign first, then convert on purpose.
- **A progress value that jumps backwards.** What you see: 0, 5, 1, 6… on the Serial Monitor. Why: the multiplication wraps for larger values. Fix: divide first or use 64-bit maths.
- **A timeout that never ends.** What you see: a loop waiting on `ms >= deadline` hangs after a counter wrap. Fix: compare elapsed time, `ms - start >= n`.

## Check yourself

1. Why is `a + b` 300 when both are `uint8_t`?
2. A driver returns -1 for an error. What happens if you pass it to a function taking `uint32_t`?
3. Where must the `(uint64_t)` cast go in `done * 100 / total`?
4. Is `x >> 1` the same as `x / 2` for `x = -7`?
5. Why is `ms - start >= n` safe across a wrap when `ms >= start + n` is not?

### Answers

1. Both are promoted to `int` before the addition, so the sum is 300; only storing it in a `uint8_t` would cut it.
2. It becomes 4294967295, the largest `uint32_t`, so a size check will think it is huge.
3. On `done`, before the multiplication: `(uint64_t)done * 100 / total`.
4. No: the shift gives -4 (rounds down), the division gives -3 (rounds towards zero).
5. Unsigned subtraction also wraps, so `ms - start` is the true elapsed time; `start + n` can wrap to a small number and make the comparison wrong.
