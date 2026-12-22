---
id: embedded-c-3-4
course: embedded-c
status: published
writer: PinForge team
circuit: seg7 P2.0
test: run 250ms; expect bits P2.0 8 = 0x3F; run 500ms; expect bits P2.0 8 = 0x06; run 500ms; expect bits P2.0 8 = 0x5B; run 500ms; expect bits P2.0 8 = 0x4F; expect uart0 "digits (const) at 0x0000"; expect uart0 "copy (no const) at 0x1000"; expect uart0 "the text \"Hi\" at 0x0000"; run 3100ms; expect bits P2.0 8 = 0x6F; run 500ms; expect bits P2.0 8 = 0x3F; expect uart0 "show_digit() has run 11 times"
tested: 2026-12-22
seo_title: const in embedded C - tables in flash, variables in RAM, and a 7-segment lookup table
description: What const really does on a microcontroller - a const table stays in flash and costs no RAM, a plain one is copied into RAM at every start. A 7-segment display driven from a const lookup table, plus static locals, string literals and the Build Log sizes that show the difference.
---
# const, flash and RAM: where variables live

## What you will build

A 7-segment digit on P2.0 to P2.7 that counts 0 to 9, half a second per digit, driven by a lookup table that lives in flash. The Serial Monitor shows where the table is, compared with an identical table without `const`:

```text
digits (const) at 0x000002F3
copy (no const) at 0x10000000
the text "Hi" at 0x000002D1
show_digit() has run 11 times
```

### What you will learn

- What `const` means to the compiler, and what it means on a microcontroller.
- Why a `const` table costs flash only, and a plain one costs flash and RAM.
- How a lookup table replaces a long `switch`.
- Where text in quotes ("string literals") lives.
- What a `static` local variable is, and where it lives.

### Before you start

Lesson 1.2 (sections and the memory map) and lesson 3.1 (addresses).

## In simple words

> `const` says "this never changes". On a microcontroller that is a big deal: things that never change can stay in flash, where there is plenty of room, instead of being copied into the small RAM.

The LPC1768 has 512 KB of flash and 32 KB of RAM for your program. Fonts, lookup tables, menu texts and calibration curves are often bigger than all the variables together. If they are not `const`, every one of them is copied from flash into RAM at every power-on, using RAM that never changes. With `const`, they stay where they are and the program reads them straight from flash.

Think of a library's reference books: they stay on the shelf and everyone reads them there. Only the books you will write notes in get photocopied to your desk.

### Words to know

| Word | Meaning |
|---|---|
| `const` | The program promises never to change this value |
| Lookup table | An array that turns a number into a result by indexing: `digits[3]` |
| String literal | Text in quotes in the code: `"Hi"` |
| `static` local | A local variable that keeps its value between calls |
| Read-only | Can be read but not written (flash, while the program runs) |
| 7-segment display | Seven LED bars (a to g) that make a digit, plus a dot |

## How it works

### Where each kind of variable lives

| Declaration | Section | Flash | RAM |
|---|---|---|---|
| `const uint8_t digits[10] = {...};` | `.rodata` | 10 bytes | 0 |
| `uint8_t copy[10] = {...};` | `.data` | 10 bytes (the starting values) | 10 bytes |
| `uint32_t count;` (global, no value) | `.bss` | 0 | 4 bytes |
| `static uint32_t calls;` inside a function | `.bss` | 0 | 4 bytes |
| `uint32_t i;` inside a function | stack | 0 | while the function runs |
| `"Hi"` in the code | `.rodata` | 3 bytes (with the 0 at the end) | 0 |

The second row is the one to remember: a table without `const` is stored **twice**.

### const is a promise the compiler checks

Write `digits[0] = 0;` and the build stops with an error: "assignment of read-only location". This is the other half of `const`'s value: a table nobody can change by accident. On a PC, `const` mainly prevents mistakes; on a microcontroller it also decides where the data lives.

### A lookup table for the 7-segment digit

Each digit is a pattern of segments. With segment a on P2.0, b on P2.1, up to g on P2.6:

```bits
digit 3 = 0x4F
6 g = 1 middle bar
5 f = 0
4 e = 0
3 d = 1 bottom
2 c = 1 lower right
1 b = 1 upper right
0 a = 1 top
```

| Digit | Segments lit | Pattern |
|---|---|---|
| 0 | a b c d e f | 0x3F |
| 1 | b c | 0x06 |
| 2 | a b d e g | 0x5B |
| 3 | a b c d g | 0x4F |
| 4 | b c f g | 0x66 |
| 5 | a c d f g | 0x6D |
| 6 | a c d e f g | 0x7D |
| 7 | a b c | 0x07 |
| 8 | all seven | 0x7F |
| 9 | a b c d f g | 0x6F |

The whole conversion is then one line, `digits[n]`, instead of a ten-case `switch`. Lookup tables are the embedded way to turn numbers into anything: segment patterns, sine values, temperature curves.

### static locals: a global that only one function can see

```c
static void show_digit(uint8_t n) {
    static uint32_t calls;        /* kept between calls, starts at 0 */
    calls++;
    ...
}
```

A normal local is born on the stack at each call and dies when the function returns. A `static` local lives in `.bss` like a global, so it keeps its value from call to call, but only `show_digit()` can use it. It is the tidy way to remember something inside a function.

### Text in quotes lives in flash

`puts_("Hi")` passes the address of three bytes, 'H', 'i' and 0, stored in `.rodata`. That is why `puts_()` takes a `const char *`: the text is read-only. Every message your program prints costs flash, not RAM.

### Where you will see this

Fonts for displays, CRC tables, sine tables for audio and motor control, calibration tables, USB descriptors, menu texts: all `const`, all in flash. Reviewers of embedded code look for big tables without `const` as an easy RAM saving.

### On a real board

Reading flash on a real LPC1768 at high clock speeds takes extra wait states; the chip's flash accelerator hides most of them. For tables read in tight loops, that is the only cost of `const`, and it is almost always worth the RAM saved.

## The registers, explained

| Register | Bits | Value | Why |
|---|---|---|---|
| `LPC_GPIO2->FIODIR` | 7:0 | 1s | P2.0 to P2.7 drive the eight segments |
| `LPC_GPIO2->FIOSET` | 7:0 | `digits[n]` | The segments of digit n on |
| `LPC_GPIO2->FIOCLR` | 7:0 | `(uint8_t)~digits[n]` | The other segments off (lab 2.5's SET and CLR pair) |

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
static void put_hex(uint32_t v) { puts_("0x"); for (int s = 28; s >= 0; s -= 4) putc_("0123456789ABCDEF"[(v >> s) & 0xF]); }

static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }
static void delay_ms(uint32_t n) { uint32_t t = ms; while (ms - t < n); }

/* segment patterns for 0 to 9: a on bit 0 ... g on bit 6. const: they stay in flash */
static const uint8_t digits[10] = { 0x3F, 0x06, 0x5B, 0x4F, 0x66, 0x6D, 0x7D, 0x07, 0x7F, 0x6F };

/* the same table without const: copied into RAM at every start */
uint8_t copy[10] = { 0x3F, 0x06, 0x5B, 0x4F, 0x66, 0x6D, 0x7D, 0x07, 0x7F, 0x6F };

static uint32_t calls_so_far;

static void show_digit(uint8_t n) {
    static uint32_t calls;                     /* keeps its value between calls */
    calls++;
    calls_so_far = calls;
    LPC_GPIO2->FIOSET = digits[n];             /* the digit's segments on */
    LPC_GPIO2->FIOCLR = (uint8_t)~digits[n];   /* the others off */
}

int main(void) {
    uart0_init();
    SysTick->LOAD = 4000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;
    LPC_GPIO2->FIODIR |= 0xFF;

    puts_("digits (const) at ");  put_hex((uint32_t)digits);  puts_("\r\n");
    puts_("copy (no const) at "); put_hex((uint32_t)copy);    puts_("\r\n");
    puts_("the text \"Hi\" at ");  put_hex((uint32_t)"Hi");    puts_("\r\n");
    copy[0]++;                                 /* a RAM table can change; digits[0]++ would not build */

    for (uint8_t n = 0; ; n = (n + 1) % 10) {
        show_digit(n);
        if (calls_so_far == 11) { puts_("show_digit() has run "); put_dec(calls_so_far); puts_(" times\r\n"); }
        delay_ms(500);
    }
}
```

### Line by line

1. `static const uint8_t digits[10]` is the lookup table: `const` keeps it in flash, `static` keeps the name private to this file.
2. `uint8_t copy[10]` has the same contents without `const`: it lands in RAM at 0x1000 0000.
3. `static uint32_t calls;` inside `show_digit()` counts its calls; `calls_so_far` copies the count out for printing.
4. `show_digit()` lights `digits[n]` and switches off the rest, with the SET and CLR pair.
5. The three `put_hex()` lines print the addresses of the const table, the RAM copy and a string literal.
6. `copy[0]++;` shows that the RAM copy can be changed. Change it to `digits[0]++;` and the build stops.
7. The loop counts `n` from 0 to 9 and back to 0 with `% 10`, one digit every 500 ms. On the eleventh call (the second 0), it prints the call count.

## Try it

[Open in simulator](/simulator/?lesson=embedded-c-3-4)

### Step by step

1. Build. In the Build Log, note **data**: it includes the 10 bytes of `copy` (rounded up).
2. Run. The digit counts 0 to 9; the Serial Monitor shows two flash addresses and one RAM address.
3. After the digit wraps from 9 to 0, the call count line appears.

### Experiments

- **Add const to copy.** Build again: **data** goes down by the table's size, and `copy` moves to a 0x0000 .... address.
- **Write to the const table.** Add `digits[1] = 0;` in `main()`. The build fails with "assignment of read-only location": the promise is checked.
- **Remove static from calls.** Make it a plain local. It is reborn at 0 on every call, so it never reaches 11 and the line never prints.

## Mistakes the simulator catches

- **A big table without const.** What you see: the Build Log's data and bss grow, and the program can run out of RAM long before flash is full. Fix: `const` on every table that never changes.
- **An index past the end.** What you see: `digits[10]` shows a random pattern: it reads whatever byte follows the table. Why: C does not check array bounds. Fix: keep the index in range, here with `% 10`.
- **Expecting a local to remember.** What you see: a counter inside a function is always 1. Fix: `static`, or a global.

## Check yourself

1. A 1 KB font table is declared without `const`. How much flash and how much RAM does it use?
2. Why does `digits[0] = 1;` fail to build?
3. What does `digits[7]` give, and which segments does it light?
4. How is a `static` local different from a normal local, and from a global?
5. Where does the text in `puts_("Done")` live, and how many bytes does it take?

### Answers

1. About 1 KB of flash (its starting values) and 1 KB of RAM (the copy).
2. `digits` is `const`: the compiler refuses any write to it.
3. 0x07: segments a, b and c, the shape of a 7.
4. It keeps its value between calls (a normal local does not); only its own function can use it (a global can be used anywhere).
5. In flash, in `.rodata`: 5 bytes, the four letters and the 0 that ends the text.
