---
id: embedded-c-2-4
course: embedded-c
status: published
writer: PinForge team
circuit: bar P2.0 8
test: run 600ms; expect uart0 "BIT(3)              = 0x00000008"; expect uart0 "~BIT(3)             = 0xFFFFFFF7"; expect uart0 "~BAD_BIT(3)         = 0xFFFFFFF0"; expect uart0 "SQUARE(1 + 2)       = 9"; expect uart0 "SQUARE_BAD(1 + 2)   = 5"; expect uart0 "FIELD(2, 0x3, 4)    = 0x00000020"; expect uart0 "LEDs after SET and CLR = 0x80"; expect bits P2.0 8 = 0x80
tested: 2026-12-22
seo_title: C macros for bits - BIT(n), SET and CLEAR macros, and why every bracket matters
description: How embedded code names its bits and fields with #define macros, why a macro is text pasted in by the preprocessor, and how a missing bracket turns ~BIT(3) or SQUARE(1 + 2) into a wrong number that compiles without a warning. With static inline functions as the safer choice.
---
# Bit macros, and why the brackets matter

## What you will build

A program that defines the usual bit macros, uses them on a register, and puts a correct macro next to a broken one so you can see the difference:

```text
BIT(3)              = 0x00000008
~BIT(3)             = 0xFFFFFFF7
~BAD_BIT(3)         = 0xFFFFFFF0
SQUARE(1 + 2)       = 9
SQUARE_BAD(1 + 2)   = 5
FIELD(2, 0x3, 4)    = 0x00000020
LEDs after SET and CLR = 0x80
```

The broken macros look almost the same and compile cleanly. They are missing brackets, nothing else.

### What you will learn

- How `#define` works: the preprocessor pastes text before the compiler runs.
- The usual macros for bits and fields: `BIT(n)`, set, clear and field macros.
- The two bracket rules: around every parameter, and around the whole result.
- Why a macro that uses its argument twice is dangerous with `x++`.
- When a `static inline` function is the better choice.

### Before you start

Lessons 2.2 and 2.3: the bit idioms and fields.

## In simple words

> A macro is a find-and-replace done before compiling. It does not calculate anything: it pastes text. If the pasted text reads differently from what you meant, the compiler happily compiles what it reads.

Register code is full of names: `LED`, `BTN`, `LSR_THRE`, `PCONP_PCUART0`. Each one is a macro, a name for a number or an expression. Macros make code readable, but they have one sharp edge: the replacement is plain text, and C's operator precedence applies to the text after pasting.

Think of a template letter "Dear NAME, your order NUMBER has shipped". Fill in NAME with "Mr Rao, and his family" and the letter still reads fine. Fill in a maths formula the same way, and "2 × SIZE" with SIZE = "3 + 1" reads "2 × 3 + 1", which is 7, not 8.

### Words to know

| Word | Meaning |
|---|---|
| Macro | A name that the preprocessor replaces with text |
| Object-like macro | A macro without parameters: `#define LED (1u << 18)` |
| Function-like macro | A macro with parameters: `#define BIT(n) (1u << (n))` |
| Expansion | The text after the preprocessor replaced the macro |
| Precedence | Which operator C applies first: `*` before `+`, `+` before `<<` |
| Side effect | A change an expression makes, such as `i++` |

## How it works

### What the preprocessor does

With `#define BIT(n) (1u << (n))`, the line `x = ~BIT(3);` becomes, before the compiler sees it:

```c
x = ~(1u << (3));
```

Nothing is calculated by the preprocessor. The compiler then works out `1u << 3` = 8, and `~8` = 0xFFFF FFF7.

### Rule 1: brackets around the whole result

Without them, `#define BAD_BIT(n) 1u << n` expands `~BAD_BIT(3)` to:

```c
~1u << 3
```

`~` binds tighter than `<<`, so this is `(~1u) << 3` = 0xFFFF FFFE shifted left 3 = 0xFFFF FFF0. You meant 0xFFFF FFF7. Use it to clear a bit (`reg &= ~BAD_BIT(3);`) and it clears bits 0, 1, 2 **and** 3: three extra bits gone.

### Rule 2: brackets around every parameter

`#define SQUARE_BAD(x) x * x` expands `SQUARE_BAD(1 + 2)` to:

```c
1 + 2 * 1 + 2
```

`*` comes before `+`, so this is 1 + 2 + 2 = 5, not 9. With brackets around each use, `#define SQUARE(x) ((x) * (x))` expands to `((1 + 2) * (1 + 2))` = 9.

Both rules together, for every function-like macro:

| Macro | Correct? |
|---|---|
| `#define BIT(n) 1u << n` | No: no outer brackets, no parameter brackets |
| `#define BIT(n) (1u << n)` | Almost: `BIT(a ? 1 : 2)` still goes wrong |
| `#define BIT(n) (1u << (n))` | Yes |

### The usual bit macros

| Macro | Expands to | Used as |
|---|---|---|
| `BIT(n)` | `(1u << (n))` | `LPC_GPIO1->FIOSET = BIT(18);` |
| `SET_BITS(r, m)` | `((r) \|= (m))` | `SET_BITS(LPC_SC->PCONP, BIT(15));` |
| `CLR_BITS(r, m)` | `((r) &= ~(m))` | `CLR_BITS(reg, BIT(0));` |
| `FIELD(v, m, p)` | `(((v) & (m)) << (p))` | `FIELD(2, 0x3, 4)` = 0x20 |

### Arguments used twice

`SQUARE(i++)` expands to `((i++) * (i++))`: `i` goes up twice, and the result is undefined. A function call evaluates its argument once; a macro pastes it as often as it appears. Rule of thumb: never pass anything with `++`, `--` or a function call to a macro.

### static inline: a function the compiler pastes for you

```c
static inline uint32_t bit(uint32_t n) { return 1u << n; }
```

This is a real function: its argument is evaluated once, it has a type, and precedence cannot surprise you. Because it is `static inline` and tiny, the compiler pastes its code where it is called, so it costs nothing at run time. Use macros for constants and register names (the chip's header does); prefer `static inline` functions for anything with logic.

### Where you will see this

Every chip header is thousands of macros: the LPC1768's `lpc17xx.h` defines `LSR_THRE`, `LCR_DLAB` and `PCONP_PCUART0` this way, and CMSIS headers define masks and positions such as `UART_LSR_THRE_Msk`. Coding standards for cars and medical devices (MISRA C) have rules that are exactly this lesson's two bracket rules.

### On a real board

Nothing here depends on the board: macros disappear before compiling. That is also why a wrong macro is hard to debug on real hardware: the debugger shows the expanded code's result, not the macro's text.

## The registers, explained

Macros in `lpc17xx.h` that you have already used, and what they expand to:

| Macro | Value | Meaning |
|---|---|---|
| `LSR_THRE` | `(1u << 5)` | UART line status: room to send |
| `LCR_DLAB` | `(1u << 7)` | UART line control: open the divisor latch |
| `LPC_GPIO2` | a pointer to address 0x2009 C040 | Port 2's registers (lesson 4.2) |

The LEDs in this lesson are written with `SET_BITS()` and `CLR_BITS()` on `LPC_GPIO2->FIOPIN`.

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
static void hex_line(const char *label, uint32_t v) { puts_(label); put_hex(v, 8); puts_("\r\n"); }
static void dec_line(const char *label, uint32_t v) { puts_(label); put_dec(v); puts_("\r\n"); }

/* good macros: brackets around every parameter and around the whole result */
#define BIT(n)            (1u << (n))
#define SET_BITS(r, m)    ((r) |= (m))
#define CLR_BITS(r, m)    ((r) &= ~(m))
#define FIELD(v, m, p)    (((v) & (m)) << (p))
#define SQUARE(x)         ((x) * (x))

/* broken macros: they compile, and give wrong numbers */
#define BAD_BIT(n)        1u << n
#define SQUARE_BAD(x)     x * x

int main(void) {
    uart0_init();
    LPC_GPIO2->FIODIR |= 0xFF;

    hex_line("BIT(3)              = ", BIT(3));
    hex_line("~BIT(3)             = ", ~BIT(3));
    hex_line("~BAD_BIT(3)         = ", ~BAD_BIT(3));        /* (~1u) << 3 */
    dec_line("SQUARE(1 + 2)       = ", SQUARE(1 + 2));
    dec_line("SQUARE_BAD(1 + 2)   = ", SQUARE_BAD(1 + 2));  /* 1 + 2 * 1 + 2 */
    hex_line("FIELD(2, 0x3, 4)    = ", FIELD(2, 0x3, 4));

    CLR_BITS(LPC_GPIO2->FIOPIN, 0xFFu);                     /* all eight LEDs off */
    SET_BITS(LPC_GPIO2->FIOPIN, BIT(0) | BIT(7));           /* P2.0 and P2.7 on */
    CLR_BITS(LPC_GPIO2->FIOPIN, BIT(0));                    /* P2.0 off again */
    puts_("LEDs after SET and CLR = "); put_hex(LPC_GPIO2->FIOPIN & 0xFF, 2); puts_("\r\n");

    for (;;) { }
}
```

### Line by line

1. `hex_line()` and `dec_line()` print a label and a number, in hex or decimal.
2. The five good macros follow both bracket rules.
3. `BAD_BIT` has no brackets at all; `SQUARE_BAD` has none around its parameter.
4. `~BIT(3)` becomes `~(1u << (3))`: every bit except bit 3.
5. `~BAD_BIT(3)` becomes `~1u << 3`: the `~` happens first, then the shift.
6. `SQUARE_BAD(1 + 2)` becomes `1 + 2 * 1 + 2`.
7. `FIELD(2, 0x3, 4)` puts the value 2 into a 2-bit field at bit 4: 0x20.
8. The last block uses `SET_BITS` and `CLR_BITS` on a real register: P2.7 stays on, P2.0 goes on and off again.

## Try it

[Open in simulator](/simulator/?lesson=embedded-c-2-4)

### Step by step

1. Build and Run. Compare each good line with its broken twin.
2. Check `~BAD_BIT(3)` by hand: `~1` is ...1111 1110; shifted left 3 it is ...1111 0000.
3. The LED bar shows only P2.7.

### Experiments

- **Clear with the broken macro.** Light all eight LEDs with `SET_BITS(LPC_GPIO2->FIOPIN, 0xFFu);`, then clear one with `LPC_GPIO2->FIOPIN &= ~BAD_BIT(1);`. Two LEDs go off, P2.0 and P2.1: the line became `&= ~1u << 1`, which is `&= 0xFFFFFFFC`.
- **Fix BAD_BIT halfway.** Make it `(1u << n)` and print `BIT_HALF(1 ? 2 : 3)`: the missing parameter brackets still bite.
- **Use a function.** Write `static inline uint32_t bit(uint32_t n) { return 1u << n; }` and print `~bit(3)`. Same result as the good macro, and no brackets to forget.

## Mistakes the simulator catches

- **A clear macro without outer brackets.** What you see: clearing one bit also clears its neighbours. Why: `~` and `<<` apply in the wrong order after pasting. Fix: brackets around the whole macro.
- **A parameter without brackets.** What you see: `BIT(n + 1)` or `SQUARE(a + b)` gives a different number than you worked out. Fix: brackets around every use of every parameter.
- **`i++` passed to a macro.** What you see: a counter jumps by two, or random results. Why: the macro uses the argument twice. Fix: increment on a separate line, or use a `static inline` function.

## Check yourself

1. What does the preprocessor do with `#define LED (1u << 18)`?
2. What do `#define TWICE(x) x + x` and `3 * TWICE(2)` give?
3. Write a correct macro `MASK(w)` that gives a mask of w ones (for w below 32).
4. Why is `MAX(a++, b)` dangerous if `MAX` is a macro?
5. When would you choose a `static inline` function over a macro?

### Answers

1. It replaces every `LED` in the code with the text `(1u << 18)` before compiling.
2. `3 * 2 + 2` = 8, not 12. Correct: `#define TWICE(x) ((x) + (x))`.
3. `#define MASK(w) ((1u << (w)) - 1u)`.
4. The macro may paste `a++` twice, so `a` may go up by two.
5. Whenever there is logic or a parameter used more than once: it is type-checked and evaluates its argument once, at no extra cost.
