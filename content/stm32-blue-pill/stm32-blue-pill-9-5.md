---
id: stm32-blue-pill-9-5
course: stm32-blue-pill
status: published
writer: PinForge team
test: run 5ms; run 150ms; expect serial "int: [  42] [42  ] [0042] [-7]"; expect serial "hex: 0xbeef 0XBEEF  char: A  string: [Blue Pill]  percent: 100%"; expect serial "float: 3.14 -0.50 23.750 2.0 0.100000"; expect serial "temperature 23.75 C, voltage 3.300 V"; expect serial "usnprintf into 8 bytes: [too lon], needed 18"
tested: 2026-12-15
seo_title: printf on the STM32 Blue Pill without a C library: stdarg.h, a small printf with width, zero padding and %f floats, snprintf, and what floats cost on a Cortex-M3
description: Formatted output over the USART on a bare-metal STM32F103. How variadic functions work (stdarg.h, va_list, default promotions), a compact printf with %d %u %x %c %s %f, width, '-' and '0' flags and precision, a safe snprintf that never overflows its buffer, and the real cost of floating point on a Cortex-M3 with no FPU: flash size and CPU cycles, measured.
---
# printf over the USART

## What you will build

Your own `uprintf()`, a small printf that sends formatted text over USART1, and `usnprintf()`, its safe "print into a buffer" twin. The demo prints:

```text
uprintf demo
int: [  42] [42  ] [0042] [-7]
hex: 0xbeef 0XBEEF  char: A  string: [Blue Pill]  percent: 100%
float: 3.14 -0.50 23.750 2.0 0.100000
temperature 23.75 C, voltage 3.300 V
"%d" took 508 cycles, "%.2f" took 1952 cycles
usnprintf into 8 bytes: [too lon], needed 18
```

Until now, every program has had its own `uart_int()` and `uart_puts()` calls glued together. With a printf, one line does it: `uprintf("temperature %.2f C\r\n", t);`.

### What you will learn

- Why there is no ready-made printf in this course's toolchain, and what a real one costs.
- How functions with a variable number of arguments work: `stdarg.h`, `va_list`, and the default promotions.
- The parts of a format specifier: flags, width, precision, conversion.
- How to print a floating-point number with integer arithmetic.
- How to write a printf into a buffer that can never overflow.
- What floating point costs on a Cortex-M3: measured in bytes and cycles.

### Before you start

Lesson 9.3 (sending), lesson 4.3 (the DWT cycle counter) and a C book's chapter on printf formats if they are new to you.

## In simple words

> printf reads its format string one character at a time. Ordinary characters are copied out. A `%` means "take the next argument from the pile and turn it into text this way".

The "pile" is the list of extra arguments. C passes them without telling the function how many there are or what types they have; the format string is the only description. `%d` says "the next one is an int", `%f` "the next one is a double". If the format and the arguments disagree, printf reads garbage. GCC knows the standard printf's rules and checks every call; for our own function we ask it to do the same with one attribute, `format(printf, ...)`.

This course's compiler runs **without a C library** (`-nostdlib`): your program is everything that goes into the chip. There is no `stdio.h`, so `#include <stdio.h>` fails. A few headers come with the compiler itself and always work: `stdint.h`, `stddef.h`, `stdbool.h` and `stdarg.h`. That last one is all a printf needs.

### Words to know

| Word | Meaning |
|---|---|
| Variadic function | A function with `...` in its parameters: printf, uprintf |
| `va_list` | A pointer that walks through the extra arguments |
| `va_arg(ap, type)` | Takes the next argument, as that type |
| Default promotions | char and short travel as int; float travels as double |
| Format specifier | `%` [flags] [width] [.precision] conversion, e.g. `%-6.2f` |
| Soft float | Floating-point maths done by library functions, because the CPU has no FPU |

## How it works

### Anatomy of a format specifier

```flow
@caption How vfmt() reads "%-08.3f": each part is optional except the conversion letter
pct[%] -> flags[flags\n- left, 0 zeros]
flags -> width[width\n8: at least 8 characters]
width -> prec[.precision\n.3: three decimals]
prec -> conv[conversion\nd i u x X c s f %]
```

| Specifier | Argument | Output |
|---|---|---|
| `%d`, `%i` | int | −7 |
| `%u` | unsigned | 4000000000 |
| `%x`, `%X` | unsigned | beef, BEEF |
| `%c` | int (a char) | A |
| `%s` | char * | Blue Pill |
| `%f` | double (a float) | 0.100000 (6 decimals by default) |
| `%.2f` | double | 3.14 |
| `%4d`, `%-4d`, `%04d` | int | "  42", "42  ", "0042" |
| `%%` | none | % |

### stdarg.h in four lines

```c
int uprintf(const char *fmt, ...) {
    va_list ap; va_start(ap, fmt);          /* ap points just after fmt */
    int n = vfmt(b, sizeof b, fmt, ap);     /* vfmt calls va_arg(ap, int32_t), va_arg(ap, double) ... */
    va_end(ap);
```

`va_start` needs the last named parameter (`fmt`). Each `va_arg` takes the next argument and moves on. Passing the `va_list` to another function (`vfmt`) is how `uprintf` and `usnprintf` share one formatter: the standard library does the same with printf and vprintf.

Remember the promotions: a `char` argument arrives as an `int`, so `va_arg(ap, int)` for `%c`; a `float` arrives as a `double`, so `va_arg(ap, double)` for `%f`. Asking `va_arg` for `float` or `char` is a bug (GCC warns about it).

### Printing a float with integers

There is no "float to text" instruction. The formatter does it in three steps:

```formula
@caption %.2f of 3.14159: scale by 10^precision, round, split at the decimal point
3.14159 × 100 + 0.5 = 314.659  →  314  →  whole 314 / 100 = 3,  fraction 314 mod 100 = 14  →  "3.14"
```

1. Remember the sign and make the number positive.
2. Multiply by 10^precision and add 0.5 to round; convert to a 64-bit integer.
3. Divide by 10^precision: the quotient is the whole part, the remainder the decimals, printed with leading zeros (so 3.05 does not become "3.5").

Rounding happens once, at the end, so 1.96 with `%.1f` correctly becomes 2.0. Very large values (over 10^18) print as "inf", and NaN as "nan".

### What floating point costs on a Cortex-M3

The STM32F103's Cortex-M3 has **no floating-point unit**. Every `+`, `*` or conversion on a `float` or `double` becomes a call to a library function (from libgcc) that does it with integer instructions. Measured with this program at `-Os`:

| | Flash used | Time to format |
|---|---|---|
| printf without `%f` (UPRINTF_FLOAT = 0) | 1 508 bytes | `%d` of 12345: about 500 cycles |
| printf with `%f` | 4 756 bytes | `%.2f` of 123.45: about 1 950 cycles |

So `%f` costs about 3 KB of flash (the double-precision multiply, add, compare and conversions, and 64-bit division) and roughly four times the time of an integer. At 72 MHz, 2 000 cycles are 28 µs: fine for a display line a few times a second, wasteful in an interrupt handler at 10 kHz. That is why earlier lessons kept values as integers (millivolts, tenths of a degree) and only placed the decimal point when printing.

In other toolchains the standard printf comes from a C library such as newlib. Its small version, newlib-nano, leaves `%f` out unless you link with `-u _printf_float`, for exactly these reasons.

### A printf that cannot overflow

`usnprintf(buf, size, ...)` writes at most `size − 1` characters and always ends the string with 0. It returns how many characters the **whole** text needed, so the program can tell it was cut: "[too lon], needed 18". This is the behaviour of the standard `snprintf`. A plain `sprintf` has no size and is a classic cause of memory corruption.

## The registers, explained

This lesson is about software, but it uses two hardware features:

| Register | Value | Meaning |
|---|---|---|
| USART1_CR1 | UE, TE | send only (lesson 9.1) |
| CoreDebug->DEMCR bit 24 | TRCENA = 1 | the debug and trace blocks on, so the DWT works |
| DWT->CTRL bit 0 | CYCCNTENA = 1 | CYCCNT counts CPU cycles (lesson 4.3) |
| DWT->CYCCNT | a 32-bit counter | read before and after: the difference is the time in cycles |

### The argument registers

On the Cortex-M3 the first four 32-bit arguments travel in R0 to R3 and the rest on the stack; a `double` takes two registers (or 8 bytes of stack, aligned to 8). `va_arg` knows these rules, which is why you must give it the right type.

## The code

```c
#include <stdint.h>
#include <stdarg.h>                                  /* va_list, va_start, va_arg, va_end: part of the compiler, always there */
#include "stm32f1.h"

static void uart_init(void) {
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_USART1EN;
    gpio_cfg(GPIOA, 9, GPIO_AF_PP_2MHZ);
    USART1->BRR = 69;                                /* 115 200 baud at 8 MHz */
    USART1->CR1 = USART_CR1_UE | USART_CR1_TE;
}
static void uart_putc(char c) { while (!(USART1->SR & USART_SR_TXE)) { } USART1->DR = (uint8_t)c; }
static void uart_puts(const char *s) { while (*s) uart_putc(*s++); }

/* ---- a small printf: %d %i %u %x %X %c %s %f %%, with '-' (left), '0' (zero fill), a width and .precision ---- */
#define UPRINTF_FLOAT 1                              /* 0: no %f, and none of the floating-point library is linked in */
typedef struct { char *buf; int size, n; } out_t;    /* where the text goes; n counts every character, even ones that did not fit */
static void put(out_t *o, char c) { if (o->n < o->size - 1) o->buf[o->n] = c; o->n++; }

/* text s of length len, padded to width: spaces on the left (or right with '-'), or zeros after the sign with '0' */
static void field(out_t *o, const char *s, int len, int width, int left, int zero) {
    int pad = width > len ? width - len : 0;
    if (zero && !left && (*s == '-')) { put(o, *s++); len--; }   /* "-0042", not "00-42" */
    if (!left) while (pad-- > 0) put(o, zero ? '0' : ' ');
    while (len-- > 0) put(o, *s++);
    if (left) while (pad-- > 0) put(o, ' ');
}

/* an unsigned number in base 10 or 16, written backwards into the end of t[]; returns its start */
static char *utoa_r(char *end, uint32_t v, unsigned base, int upper) {
    const char *dig = upper ? "0123456789ABCDEF" : "0123456789abcdef";
    *--end = 0;
    do { *--end = dig[v % base]; v /= base; } while (v);
    return end;
}

static int vfmt(char *buf, int size, const char *f, va_list ap) {
    out_t o = { buf, size, 0 };
    char t[32];
    for (; *f; f++) {
        if (*f != '%') { put(&o, *f); continue; }
        int left = 0, zero = 0, width = 0, prec = -1;
        for (f++; *f == '-' || *f == '0'; f++) { if (*f == '-') left = 1; else zero = 1; }
        while (*f >= '0' && *f <= '9') width = width * 10 + (*f++ - '0');
        if (*f == '.') { prec = 0; for (f++; *f >= '0' && *f <= '9'; f++) prec = prec * 10 + (*f - '0'); }
        if (*f == 'l') f++;                          /* long is the same size as int on the Cortex-M3 */
        char *s; int neg = 0;
        switch (*f) {
        case 'd': case 'i': {
            int v = va_arg(ap, int);
            neg = v < 0;
            s = utoa_r(t + sizeof t, neg ? -(uint32_t)v : (uint32_t)v, 10, 0);
            if (neg) *--s = '-';
            break; }
        case 'u': s = utoa_r(t + sizeof t, va_arg(ap, unsigned), 10, 0); break;
        case 'x': case 'X': s = utoa_r(t + sizeof t, va_arg(ap, unsigned), 16, *f == 'X'); break;
        case 'c': t[0] = (char)va_arg(ap, int); t[1] = 0; s = t; break;   /* a char travels as an int */
        case 's': s = va_arg(ap, char *); if (!s) s = "(null)"; break;
#if UPRINTF_FLOAT
        case 'f': {
            double v = va_arg(ap, double);           /* a float travels as a double */
            if (prec < 0) prec = 6;
            if (prec > 9) prec = 9;
            if (v != v) { s = "nan"; break; }
            neg = v < 0; if (neg) v = -v;
            if (v > 1e18) { s = neg ? "-inf" : "inf"; break; }
            uint64_t scale = 1; for (int i = 0; i < prec; i++) scale *= 10;
            uint64_t all = (uint64_t)(v * (double)scale + 0.5);   /* rounded to the precision */
            char *e = t + sizeof t; *--e = 0;
            uint64_t frac = all % scale, whole = all / scale;
            for (int i = 0; i < prec; i++) { *--e = (char)('0' + frac % 10); frac /= 10; }
            if (prec) *--e = '.';
            do { *--e = (char)('0' + whole % 10); whole /= 10; } while (whole);
            if (neg) *--e = '-';
            s = e;
            break; }
#endif
        case '%': s = "%"; break;
        default: s = "?"; break;                     /* an unknown conversion: show it rather than crash */
        }
        int len = 0; while (s[len]) len++;
        field(&o, s, len, width, left, zero);
    }
    if (size > 0) buf[o.n < size ? o.n : size - 1] = 0;
    return o.n;
}

/* "works like printf": GCC then checks every call's arguments against its format string */
int usnprintf(char *buf, int size, const char *fmt, ...) __attribute__((format(printf, 3, 4)));
int uprintf(const char *fmt, ...) __attribute__((format(printf, 1, 2)));

int usnprintf(char *buf, int size, const char *fmt, ...) {
    va_list ap; va_start(ap, fmt);
    int n = vfmt(buf, size, fmt, ap);
    va_end(ap);
    return n;
}
int uprintf(const char *fmt, ...) {
    char b[128];
    va_list ap; va_start(ap, fmt);
    int n = vfmt(b, sizeof b, fmt, ap);
    va_end(ap);
    uart_puts(b);
    return n;
}

int main(void) {
    uart_init();
    CoreDebug->DEMCR |= CoreDebug_DEMCR_TRCENA_Msk;  /* the cycle counter (lesson 4.3) */
    DWT->CTRL |= DWT_CTRL_CYCCNTENA_Msk;

    uprintf("uprintf demo\r\n");
    uprintf("int: [%4d] [%-4d] [%04d] [%d]\r\n", 42, 42, 42, -7);
    uprintf("hex: 0x%x 0X%X  char: %c  string: [%s]  percent: 100%%\r\n", 0xBEEFu, 0xBEEFu, 'A', "Blue Pill");
    uprintf("float: %.2f %.2f %.3f %.1f %f\r\n", 3.14159, -0.5, 23.75, 1.96, 0.1);
    float temp = 23.75f, volts = 3.3f;
    uprintf("temperature %.2f C, voltage %.3f V\r\n", temp, volts);

    char b[40];
    uint32_t t0 = DWT->CYCCNT; usnprintf(b, sizeof b, "%d", 12345);   uint32_t c1 = DWT->CYCCNT - t0;
    t0 = DWT->CYCCNT;          usnprintf(b, sizeof b, "%.2f", 123.45); uint32_t c2 = DWT->CYCCNT - t0;
    uprintf("\"%%d\" took %u cycles, \"%%.2f\" took %u cycles\r\n", (unsigned)c1, (unsigned)c2);
    int n = usnprintf(b, 8, "%s", "too long for eight");
    uprintf("usnprintf into 8 bytes: [%s], needed %d\r\n", b, n);
    for (;;) { }
}
```

### Line by line

1. `out_t` collects the output: a buffer, its size, and `n`, the count of characters produced (also the ones that did not fit).
2. `put()` stores a character only while there is room for it and the final 0.
3. `field()` pads a piece of text to the width: spaces before it, spaces after it with `-`, or zeros after the sign with `0`.
4. `utoa_r()` writes the digits backwards from the end of a small buffer, so no reversing is needed. Base 16 uses the upper or lower digit table.
5. `vfmt()` walks the format: flags, width, precision, an ignored `l`, then the conversion. Each conversion makes a string `s`, and `field()` prints it.
6. The `%f` case scales, rounds and splits the number as above, in 64-bit integers. It is inside `#if UPRINTF_FLOAT`, so setting that to 0 removes all floating-point code.
7. The two declarations with `__attribute__((format(printf, ...)))` tell GCC that the format is argument 1 (or 3) and the values start at argument 2 (or 4). From then on a wrong argument type is a compiler warning, as with the real printf.
8. `usnprintf()` and `uprintf()` only set up the `va_list` and call `vfmt()`.
9. `main` prints the demo lines, then times one `%d` and one `%.2f` with the DWT cycle counter, and shows `usnprintf` cutting a string. The cycle counts are `uint32_t`, which is `unsigned long` on this compiler, so they are cast to `unsigned` for `%u`.

## Try it

[Open in simulator](/simulator/?lesson=stm32-blue-pill-9-5)

### Step by step

1. Build and Run, open the Serial Monitor: all the demo lines appear.
2. Look at the flash figure in the status line: about 4 750 bytes.
3. Set UPRINTF_FLOAT to 0, remove the two float lines and the `%.2f` timing from `main`, and build again: about 1 500 bytes.

### Experiments

- **Mismatch the format.** Write `uprintf("%d\r\n", 3.5);`. GCC warns that `%d` expects an int but the argument is a double. Run it anyway: you get a meaningless number, because the formatter reads bits that are not the int it expected. Now delete the `format` attribute from the declaration: the warning disappears and the bug stays. The attribute is what protects you.
- **Change the precision.** Print 2.0 / 3.0 with `%.0f`, `%.3f`, `%.9f`.
- **Right-align a table.** Print the numbers 1, 22, 333 with `%5d|` on three lines.
- **Measure at 72 MHz.** Add lesson 3.3's `clock_72mhz()` (and BRR = 625): the cycle counts stay the same, the time drops by 9.
- **Add `%b` for binary**: a third base in `utoa_r` and one more case in the switch.

## Mistakes the simulator catches

- **`#include <stdio.h>`.** What you see: the build fails with "stdio.h: No such file or directory". This course's toolchain has no C library: use `stdarg.h` and your own functions.
- **A long string into a small buffer with a plain loop.** Without `usnprintf`'s check, the characters run past the array and overwrite other variables or the stack; the program then misbehaves far from the cause, or the simulator reports a HardFault.
- **`va_arg(ap, float)`.** GCC warns that a float is promoted to double when passed through `...`, and that the program will abort if this code is reached: use `double`.
- **A wrong argument type.** Thanks to the `format` attribute, GCC warns at build time, for example "format '%u' expects argument of type 'unsigned int', but argument 2 has type 'uint32_t' {aka 'long unsigned int'}". Cast the value or fix the format.
- **Forgetting the TX pin or the clock.** The same messages as in lesson 9.1: printf is only as good as `uart_putc()`.

## Check yourself

1. Why does `#include <stdarg.h>` work when `#include <stdio.h>` does not?
2. What type must `va_arg` use for a `%c` argument, and for a `%f` argument? Why?
3. What do `%6.2f` of −3.14159 and `%06.2f` of −3.14159 print?
4. Why does the formatter add 0.5 before converting to an integer?
5. `usnprintf(b, 10, "count=%d", 123456)` returns what, and what is in b?
6. A 1 kHz timer interrupt prints a float with `%.3f` at 72 MHz. Roughly what share of the CPU does that take?

### Answers

1. `stdarg.h` comes with the compiler itself (it is part of freestanding C); `stdio.h` belongs to a C library, which this toolchain does not link.
2. `int` for `%c` and `double` for `%f`, because of the default promotions: char becomes int and float becomes double when passed through `...`.
3. " -3.14" (6 characters, a space in front) and "-03.14" (zeros after the sign).
4. To round to the nearest value instead of cutting the extra decimals off (1.96 → 2.0, not 1.9).
5. 12 (the length of "count=123456"); b holds "count=123" (9 characters and the 0).
6. About 2 000 cycles per call, 1 000 times a second: 2 million of 72 million cycles, about 3 %, before the time to send the characters.
