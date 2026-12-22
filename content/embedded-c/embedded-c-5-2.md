---
id: embedded-c-5-2
course: embedded-c
status: published
writer: PinForge team
test: run 700ms; expect uart0 "23.5 C = 74.3 F"; expect uart0 "-4.0 C = 24.8 F"; expect uart0 "ADC 1000: 805 mV cut, 806 mV rounded"; expect uart0 "gain 1.25 x 1000 = 1250"; expect uart0 "2.50 x 1.50 = 3.75"; expect uart0 "average of 7 and 8 = 7.5"
tested: 2026-12-22
seo_title: Fixed-point maths in embedded C - decimals without float on a Cortex-M3
description: How to work with decimals on a microcontroller with no floating-point unit - scaled integers (tenths, millivolts), rounding instead of cutting, Q16.16 fixed point and printing a decimal point, all on a real LPC1768.
---
# Fixed-point maths

## What you will build

A program that does decimal maths using only integers and prints the results with a decimal point:

```text
23.5 C = 74.3 F
-4.0 C = 24.8 F
ADC 1000: 805 mV cut, 806 mV rounded
gain 1.25 x 1000 = 1250
2.50 x 1.50 = 3.75
average of 7 and 8 = 7.5
```

No `float` and no `double` anywhere: every number is an `int32_t` that **means** something with a decimal point.

### What you will learn

- Why `float` is expensive on a Cortex-M3.
- How to store decimals as scaled integers (tenths of a degree, millivolts).
- How to round instead of cutting off.
- What Q16.16 fixed point is and how to multiply two such numbers.
- How to print a scaled integer with a decimal point.

### Before you start

Lesson 5.1 (integer traps). Overflow before division matters a lot here.

## In simple words

> Instead of storing 23.5, store 235 and remember that it is in tenths. All the maths stays in whole numbers; the decimal point only appears when you print.

People do this every day without thinking: prices are kept in cents, distances in millimetres, time in milliseconds. A shop's till never stores €4.99; it stores 499 cents. That is fixed-point maths: the decimal point sits at a fixed place you agreed on in advance.

### Words to know

| Word | Meaning |
|---|---|
| Scale | What one unit of the integer is worth: 0.1 °C, 1 mV, 1/65536 |
| Scaled integer | An integer with an agreed scale, like 235 meaning 23.5 |
| Q16.16 | A 32-bit number with 16 bits before the binary point and 16 after |
| Rounding | Going to the nearest whole value instead of always down |
| FPU | Floating-point unit: hardware for `float`. The Cortex-M3 has none |

## How it works

### Why not float?

The Cortex-M3 has no floating-point hardware. Every `float` add, multiply or divide is done by a library routine of dozens of instructions, and that library has to be in flash. Measured with this course's compiler settings:

| Program | One line of maths | Code size |
|---|---|---|
| Integers | `out = in * 9 / 5 + 320;` | 304 bytes |
| Float | `out = (int32_t)((fin * 1.8f + 32.0f) * 10.0f);` | 1300 bytes |

One line added about 1 KB. On a chip with an FPU (a Cortex-M4F) floats are fine; on the M3, and on most 8-bit chips, integers win.

### Scaled integers

Pick a scale that gives enough precision and still fits:

| Quantity | Scale | Stored as | Range in an int32_t |
|---|---|---|---|
| Temperature | 0.1 °C | 235 = 23.5 °C | ±214 million °C |
| Voltage | 1 mV | 1650 = 1.650 V | ±2147 V |
| Money | 1 cent | 499 = €4.99 | ±€21 million |

Maths on scaled numbers follows two rules:

1. **Add and subtract** directly, if both use the same scale: 235 + 15 = 250 (23.5 + 1.5 = 25.0).
2. **Multiply by a decimal constant** with a fraction: × 1.8 becomes `* 9 / 5`. Multiply first, then divide, so the precision is not lost (and check the multiplication cannot overflow).

Celsius to Fahrenheit in tenths, F = C × 9 / 5 + 32:

```c
int32_t f10 = c10 * 9 / 5 + 320;      /* 32.0 °F is 320 tenths */
```

### Rounding instead of cutting

Integer division always drops the fraction. An ADC reading of 1000 on a 3.3 V, 12-bit converter is 805.86 mV:

```c
raw * 3300 / 4095                 /* 805: cut */
(raw * 3300 + 4095 / 2) / 4095    /* 806: rounded */
```

Adding half the divisor before dividing pushes anything with a fraction of .5 or more up to the next number. This trick works for positive numbers; for negative numbers subtract the half instead.

### Q16.16: binary fixed point

Decimal scales (10, 100, 1000) are easy to read. Binary scales are faster: with a scale of 1/65536, dividing by the scale is just `>> 16`.

```bits
Q16.16 value 1.25 = 0x00014000
31:16 integer part = 1
15:0 fraction = 0x4000 = 16384 / 65536 = 0.25
```

| Operation | Code | Why |
|---|---|---|
| Make 1.25 | `(5 << 16) / 4` = 81920 | 1.25 × 65536 |
| Q16.16 × integer | `(x * gain) >> 16` | One scale cancels |
| Q16.16 × Q16.16 | `(int32_t)(((int64_t)a * b) >> 16)` | The product has two scales; remove one. It needs 64 bits |
| Integer part | `q >> 16` | |
| Two decimals | `((q & 0xFFFF) * 100) >> 16` | Fraction scaled to hundredths |

Digital filters, motor control loops and audio code on small chips use Q formats all the time; DSP chips often use Q15 (one sign bit, 15 fraction bits).

### Printing a decimal point

```c
static void put_fixed(int32_t v, uint32_t scale) {   /* scale 10: one decimal, 100: two */
    if (v < 0) { putc_('-'); v = -v; }
    put_uint((uint32_t)v / scale); putc_('.');
    uint32_t f = (uint32_t)v % scale;
    for (uint32_t s = scale / 10; s; s /= 10) putc_('0' + f / s % 10);
}
```

The whole part is `v / scale`, the decimals are `v % scale`, printed digit by digit so 4.05 does not come out as 4.5.

### Choosing a scale

Pick the smallest unit you care about, then check the largest value you will ever hold. A thermometer that reads to 0.1 °C needs tenths; a battery monitor that reads to 1 mV needs millivolts. Write the scale in the variable name (`temp_c10`, `batt_mv`) so nobody adds tenths to hundredths by mistake.

### On a real board

Everything here is plain integer maths and behaves the same on real hardware. Check your worst case: the largest input times the largest constant must fit in 32 bits, or use 64-bit maths only in that one place.

## The registers, explained

No register is used here except the UART. Fixed point is how you turn register values into units: the ADC result register (lesson 5.3) gives a 12-bit count, and a scaled integer turns it into millivolts without a single `float`.

| Register value | Scale formula | Result unit |
|---|---|---|
| ADC count, 0 to 4095 | `count * 3300 / 4095` | mV |
| Timer count at 1 MHz | `count / 1000` | ms |
| Die temperature counts | Chip-specific gain and offset in Q format | 0.1 °C |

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

/* print v with a decimal point: scale 10 = one decimal, 100 = two */
static void put_fixed(int32_t v, uint32_t scale) {
    if (v < 0) { putc_('-'); v = -v; }
    put_uint((uint32_t)v / scale); putc_('.');
    uint32_t f = (uint32_t)v % scale;
    for (uint32_t s = scale / 10; s; s /= 10) putc_('0' + f / s % 10);
}

/* Q16.16 helpers */
#define Q16(n, d)   ((int32_t)(((int64_t)(n) << 16) / (d)))     /* n/d as Q16.16 */
static int32_t q_mul(int32_t a, int32_t b) { return (int32_t)(((int64_t)a * b) >> 16); }
static void put_q16(int32_t q) {                                 /* positive values, 2 decimals */
    put_fixed((q >> 16) * 100 + (int32_t)(((uint32_t)(q & 0xFFFF) * 100) >> 16), 100);
}

static void c_to_f(int32_t c10) {
    int32_t f10 = c10 * 9 / 5 + 320;                 /* tenths of a degree */
    put_fixed(c10, 10); puts_(" C = "); put_fixed(f10, 10); puts_(" F\r\n");
}

int main(void) {
    uart0_init();

    /* scaled integers: tenths of a degree */
    c_to_f(235);
    c_to_f(-40);

    /* cutting versus rounding */
    uint32_t raw = 1000;
    puts_("ADC 1000: "); put_uint(raw * 3300 / 4095);
    puts_(" mV cut, "); put_uint((raw * 3300 + 4095 / 2) / 4095); puts_(" mV rounded\r\n");

    /* Q16.16 */
    int32_t gain = Q16(5, 4);                          /* 1.25 */
    puts_("gain 1.25 x 1000 = "); put_uint((uint32_t)((1000 * gain) >> 16)); puts_("\r\n");
    int32_t a = Q16(5, 2), b = Q16(3, 2);              /* 2.5 and 1.5 */
    put_q16(a); puts_(" x "); put_q16(b); puts_(" = "); put_q16(q_mul(a, b)); puts_("\r\n");

    /* an average that keeps its half */
    int32_t x = 7, y = 8;
    puts_("average of 7 and 8 = "); put_fixed((x + y) * 10 / 2, 10); puts_("\r\n");

    for (;;) { }
}
```

### Line by line

1. `put_fixed()` prints a scaled integer: the sign, the whole part, a point and each decimal digit.
2. `Q16(n, d)` builds a Q16.16 constant from a fraction, at compile time when both are constants.
3. `q_mul()` multiplies two Q16.16 numbers in 64 bits, then removes one scale with `>> 16`.
4. `put_q16()` turns a Q16.16 value into hundredths and prints it with `put_fixed()`.
5. `c_to_f()` works entirely in tenths of a degree.
6. The ADC line shows the same division cut and rounded.
7. The average is computed in tenths, so 7.5 keeps its half instead of becoming 7.

## Try it

[Open in simulator](/simulator/?lesson=embedded-c-5-2)

### Your task, step by step

1. Build and run, and check each line against a calculator.
2. Add `c_to_f(1000)` (100.0 °C). You should get 212.0 F.
3. Change the ADC line to use raw = 4095. Cut and rounded now agree at 3300 mV. Why?
4. Compute 2.5 × 1.5 with `(a * b) >> 16` in 32 bits only. Print the result and see what overflow does to it.

### Experiments

- **More decimals.** Store the temperature in hundredths (scale 100) and print with `put_fixed(v, 100)`.
- **Q8.8.** Write a `uint16_t` version with 8 fraction bits, as used on 8-bit chips. What is the smallest step? (1/256 ≈ 0.004.)
- **Measure float.** Write `c_to_f` with `float` and compare the program size in the Build tab.

## Mistakes the simulator catches

- **Decimals that drop a zero.** What you see: 4.05 printed as 4.5. Why: the fraction was printed as a plain number. Fix: print each decimal digit, as `put_fixed()` does.
- **Lost precision.** What you see: 23.7 °C gives 74.3 F instead of 74.6 F. Why: dividing before multiplying (`c10 / 5 * 9`) drops the fraction too early: 237 / 5 is 47, not 47.4. Fix: multiply first. (With 23.5 °C you would not notice, because 235 divides by 5 exactly: test with awkward values.)
- **A product that overflows.** What you see: a Q16.16 result that is negative or tiny. Why: two Q16.16 numbers multiplied in 32 bits. Fix: 64 bits for the product, as in `q_mul()`.

## Check yourself

1. How would you store 3.7 V as a scaled integer in millivolts?
2. Why do `c10 * 9 / 5` and `c10 / 5 * 9` give different results?
3. What does adding `4095 / 2` before dividing by 4095 do?
4. What is 0.5 in Q16.16?
5. Why does multiplying two Q16.16 numbers need a `>> 16`?

### Answers

1. 3700.
2. Integer division drops the fraction; dividing first throws away precision before the multiplication.
3. It rounds to the nearest whole number instead of always rounding down.
4. 32768 (0x8000).
5. Each number carries a factor of 65536, so the product carries 65536²; shifting right by 16 removes one of them.
