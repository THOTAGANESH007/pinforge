---
id: embedded-c-1-3
course: embedded-c
status: published
writer: PinForge team
test: run 500ms; expect uart0 "sizeof(int)       = 4"; expect uart0 "sizeof(uint8_t)   = 1"; expect uart0 "sizeof(uint16_t)  = 2"; expect uart0 "sizeof(uint64_t)  = 8"; expect uart0 "200 + 100 in a uint8_t  = 44"; expect uart0 "ADC 4095 in a uint8_t   = 255"; expect uart0 "127 + 1 in an int8_t    = -128"; expect uart0 "biggest uint32_t        = 4294967295"
tested: 2026-12-22
seo_title: Fixed-width types in embedded C - uint8_t, uint16_t, uint32_t and why int is not enough
description: Why embedded C uses uint8_t, int16_t and uint32_t from stdint.h instead of char, short and int. Sizes on the Cortex-M3, the range of each type, what happens when a value does not fit, and which type to pick for registers, ADC readings, counters and temperatures.
---
# Fixed-width types: uint8_t to uint32_t

## What you will build

A program that measures C's types on the LPC1768 and shows what happens when a number does not fit. Its Serial Monitor output:

```text
sizeof(char)      = 1
sizeof(short)     = 2
sizeof(int)       = 4
sizeof(long)      = 4
sizeof(uint8_t)   = 1
sizeof(uint16_t)  = 2
sizeof(uint32_t)  = 4
sizeof(uint64_t)  = 8
200 + 100 in a uint8_t  = 44
ADC 4095 in a uint8_t   = 255
127 + 1 in an int8_t    = -128
biggest uint32_t        = 4294967295
```

The last four lines are bugs that compile without a single warning. This lesson is about seeing them coming.

### What you will learn

- Why the size of `int` depends on the chip, and why that matters.
- The types in `<stdint.h>`: `uint8_t`, `int8_t`, `uint16_t`, `int16_t`, `uint32_t`, `int32_t`, `uint64_t`.
- The range of each one, and how to work it out.
- What happens when a value is too big for its type: wrap-around and cut-off.
- Which type to choose for registers, ADC readings, counters, bytes and temperatures.

### Before you start

Lesson 1.1. Lesson 1.4 explains the printing functions; here, just use them.

## In simple words

> A type is a box of a fixed size. A number that does not fit in its box does not make the box bigger: it gets cut down, silently.

On a PC you rarely think about it: `int` is big enough for almost anything. On a microcontroller, the size is part of the meaning. A register is exactly 32 bits. A byte sent over the serial port is exactly 8 bits. An ADC reading on the LPC1768 is exactly 12 bits. If your variable is the wrong size, the number changes without any error.

Think of a car's mileage counter with five wheels of digits. After 99 999 km it shows 00 000. Nothing broke; the counter simply has no sixth wheel. A `uint8_t` is a counter with room for 0 to 255.

### Words to know

| Word | Meaning |
|---|---|
| Bit | One binary digit, 0 or 1 |
| Byte | 8 bits |
| Type | What a variable holds and how many bytes it uses |
| Unsigned | Only zero and positive numbers |
| Signed | Negative and positive numbers |
| Overflow | A result too big (or too small) for its type |
| Wrap-around | Going past the top of an unsigned type and starting again from 0 |
| `sizeof` | The C operator that gives the size of a type or variable, in bytes |

## How it works

### The problem with int

C only promises minimums: an `int` is **at least** 16 bits. The real size is up to the compiler and the chip:

| Chip | `int` is |
|---|---|
| 8-bit AVR (Arduino Uno), MSP430 | 16 bits: −32 768 to 32 767 |
| Cortex-M3 (LPC1768, STM32), PC | 32 bits: about ±2.1 billion |

So `int count = 40000;` works on the LPC1768 and goes negative on an Arduino Uno. Code that moves between chips, and almost all firmware does, needs types whose size never changes.

### stdint.h: types that say their size

`#include <stdint.h>` gives types with the size in the name:

| Type | Bits | Range | Typical use |
|---|---|---|---|
| `uint8_t` | 8 | 0 to 255 | A byte: UART data, an I²C register, 8 LEDs |
| `int8_t` | 8 | −128 to 127 | Small signed values |
| `uint16_t` | 16 | 0 to 65 535 | ADC readings (12 bits fit), 16-bit sensor values |
| `int16_t` | 16 | −32 768 to 32 767 | Temperatures ×10, accelerometer axes |
| `uint32_t` | 32 | 0 to 4 294 967 295 | Registers, addresses, millisecond counters |
| `int32_t` | 32 | about −2.1 to +2.1 billion | Signed maths with large values |
| `uint64_t` | 64 | 0 to about 1.8 × 10¹⁹ | Rare: very long time counts |

`u` means unsigned, the number is the bits, `_t` means "type". Every embedded code base you will read uses these.

### Working out a range

An unsigned type of n bits holds 0 to 2ⁿ − 1. A signed one holds −2ⁿ⁻¹ to 2ⁿ⁻¹ − 1: one bit is spent on the sign.

| Bits | Unsigned max | Signed range |
|---|---|---|
| 8 | 2⁸ − 1 = 255 | −128 to 127 |
| 12 | 4095 | (the ADC is unsigned) |
| 16 | 65 535 | −32 768 to 32 767 |

### When a number does not fit

**Unsigned wrap-around.** `uint8_t a = 200; a = a + 100;` gives 44, because 300 − 256 = 44. For unsigned types C defines this exactly: the result is kept modulo 2ⁿ, like the mileage counter.

**Cut-off.** `uint8_t small = adc;` with `adc = 4095` keeps only the lowest 8 bits: 4095 is 0xFFF, and 0xFF = 255. Your full-scale reading becomes 255.

**Signed overflow.** `int8_t t = 127; t++;` gives −128 on this compiler. For signed types C does **not** promise anything: it is undefined behaviour, and a clever compiler may even assume it never happens and remove your check. Never rely on it.

```flow
@dir right
@caption uint8_t counting past its top
a[253] -> b[254] -> c[255] -> d[0] -> e[1]
```

### Picking a type

| What it holds | Type | Why |
|---|---|---|
| A register value or address | `uint32_t` | Registers are 32 bits |
| A byte on a bus | `uint8_t` | Exactly one byte |
| An ADC reading (0 to 4095) | `uint16_t` | 12 bits do not fit in 8 |
| A temperature in tenths of a degree (−400 to 1250) | `int16_t` | Signed, and bigger than 8 bits |
| A millisecond counter | `uint32_t` | 49.7 days before it wraps |
| A loop index up to 100 | `uint32_t` or `int` | On a 32-bit CPU, 32-bit maths is the fastest |

The last row surprises people: a `uint8_t` loop variable saves no time on a Cortex-M3, which works on 32 bits at once; the compiler even adds instructions to keep the value inside 0 to 255. Small types save RAM in arrays and structs, not speed.

### Where you will see this

Every datasheet lists sizes: "16-bit signed, two's complement" for an MPU-6050 axis, "12-bit result" for the LPC1768 ADC. Choosing the matching type is the first step of every driver. The classic field bugs, a counter that goes negative after 32 767, a reading stuck at 255, are almost always a type too small.

### On a real board

The sizes in the output are the same on every Cortex-M chip, from any vendor. On an 8-bit or 16-bit chip, `int` and `long` would print different sizes, and the `<stdint.h>` lines would not change at all. That is the whole point of them.

## The registers, explained

No new register here. One link with registers: every LPC1768 register is 32 bits wide, so its header declares them as `uint32_t` (lesson 4.2). Reading one into a `uint8_t` would lose bits 8 to 31, exactly like the ADC line in the output.

| Register | Width | Matching type |
|---|---|---|
| `LPC_GPIO1->FIOPIN` | 32 bits | `uint32_t` |
| `LPC_UART0->THR` (data byte) | 8 bits used | `uint8_t` is enough for the data |
| `LPC_ADC->ADGDR` result field | 12 bits used | `uint16_t` after extracting it |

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

int main(void) {
    uart0_init();

    /* the sizes of the types, in bytes */
    line("sizeof(char)      = ", sizeof(char));
    line("sizeof(short)     = ", sizeof(short));
    line("sizeof(int)       = ", sizeof(int));
    line("sizeof(long)      = ", sizeof(long));
    line("sizeof(uint8_t)   = ", sizeof(uint8_t));
    line("sizeof(uint16_t)  = ", sizeof(uint16_t));
    line("sizeof(uint32_t)  = ", sizeof(uint32_t));
    line("sizeof(uint64_t)  = ", sizeof(uint64_t));

    /* three numbers that do not fit */
    uint8_t a = 200;
    a = a + 100;                        /* 300 does not fit in 8 bits */
    line("200 + 100 in a uint8_t  = ", a);

    uint16_t adc = 4095;                /* a full-scale 12-bit reading */
    uint8_t small = adc;                /* only the low 8 bits are kept */
    line("ADC 4095 in a uint8_t   = ", small);

    int8_t t = 127;
    t++;                                /* signed overflow: never rely on this */
    line("127 + 1 in an int8_t    = ", t);

    uint32_t big = 0xFFFFFFFFu;
    puts_("biggest uint32_t        = "); put_uint(big); puts_("\r\n");

    for (;;) { }
}
```

### Line by line

1. `put_int()` prints a signed number: a minus sign, then the size of the number. `0u - (uint32_t)v` makes the positive value safely, even for the most negative `int32_t`.
2. `line()` prints a label, a number and a line end, to keep `main()` short.
3. `sizeof(type)` is worked out by the compiler, not at run time: it costs nothing.
4. `a = a + 100;` adds in 32 bits (lesson 5.1 explains why), gets 300, then stores it into 8 bits: 300 − 256 = 44.
5. `uint8_t small = adc;` keeps the lowest 8 bits of 4095 (0x0FFF): 0xFF = 255.
6. `t++` on 127 in an `int8_t`: this compiler gives −128, but C does not promise it.
7. `0xFFFFFFFFu` is the biggest `uint32_t`; the `u` makes the constant unsigned.
8. The empty `for (;;) { }` keeps the program alive after printing.

## Try it

[Open in simulator](/simulator/?lesson=embedded-c-1-3)

### Step by step

1. Build and Run. Read the twelve lines in the Serial Monitor.
2. Compare each size with the table above: on the Cortex-M3, `int` and `long` are both 4 bytes.
3. Check the three surprises with a calculator: 300 − 256, 0xFFF & 0xFF, and the range of an `int8_t`.

### Experiments

- **One more.** Make it `a = a + 56;` instead: 256 does not fit either, and the result is 0.
- **Keep the reading.** Change `uint8_t small` to `uint16_t small`. The line now says 4095.
- **The minimum.** Add `int8_t m = -128; m--;` and print it: the other end of the same trap.
- **A 64-bit number.** Add `uint64_t big2 = 0xFFFFFFFFu; big2 = big2 + 1;` and print `(uint32_t)(big2 >> 32)`: 1. In 64 bits the sum fits.

## Mistakes the simulator catches

- **An ADC reading in a `uint8_t`.** What you see: values above 255 come out wrong, and full scale reads 255. Why: the 12-bit result is cut to 8 bits. Fix: `uint16_t` for 12-bit readings.
- **A counter that goes negative.** What you see: after a while a "count" prints a large negative number. Why: a signed type overflowed. Fix: `uint32_t` for counts, which only wrap after 4.29 billion.
- **A loop that never ends.** What you see: `for (uint8_t i = 0; i < 300; i++)` runs forever. Why: an `uint8_t` is always below 300; after 255 it wraps to 0. Fix: a type big enough for the limit, here `uint32_t`.

## Check yourself

1. Why is `int` a risky type for firmware that may move to another chip?
2. What is the range of an `int16_t`, and of a `uint16_t`?
3. What does `uint8_t x = 250; x = x + 10;` leave in `x`?
4. Which type would you choose for: a millisecond counter, a byte received on UART, a 12-bit ADC reading, a temperature of −20.5 °C stored in tenths?
5. Why does a `uint8_t` loop index not make the program faster on a Cortex-M3?

### Answers

1. Its size depends on the chip and the compiler: 16 bits on some chips, 32 on others, so the same code can overflow on one and work on another.
2. `int16_t`: −32 768 to 32 767. `uint16_t`: 0 to 65 535.
3. 4: 260 does not fit, and 260 − 256 = 4.
4. `uint32_t`, `uint8_t`, `uint16_t`, `int16_t` (−205).
5. The CPU works on 32 bits at once; keeping a value inside 8 bits can even need extra instructions. Small types save memory in arrays and structs, not time.
