---
id: embedded-c-3-1
course: embedded-c
status: published
writer: PinForge team
circuit: led P1.18 green
test: run 800ms; expect uart0 "x = 42, and x is at 0x1000"; expect uart0 "p = &x holds 0x1000"; expect uart0 "*p = 42"; expect uart0 "after *p = 99, x = 99"; expect uart0 "swapped: a = 2, b = 1"; expect uart0 "arr + 1 is 2 bytes after arr"; expect uart0 "*(arr + 2) = 30, arr[2] = 30"; expect uart0 "LED on through a pointer to FIOSET"; expect high P1.18
tested: 2026-12-22
seo_title: Pointers in embedded C - addresses, * and &, explained with memory you can see
description: What a pointer really is (a variable holding an address), what & and * do, how a function changes its caller's variables through pointers, why arr + 1 moves by the size of an element, and a first pointer that points at a hardware register instead of RAM.
---
# Pointers: addresses, * and &

## What you will build

A program that takes the mystery out of pointers by printing them: real addresses, the values at those addresses, and an LED switched on through a pointer:

```text
x = 42, and x is at 0x10007FCC
p = &x holds 0x10007FCC
*p = 42
after *p = 99, x = 99
swapped: a = 2, b = 1
arr + 1 is 2 bytes after arr
*(arr + 2) = 30, arr[2] = 30
FIOSET is at 0x2009C038
LED on through a pointer to FIOSET
```

Your addresses may differ; what they mean will not.

### What you will learn

- That every variable lives at an address, and `&x` gives it.
- That a pointer is just a variable holding an address.
- That `*p` means "the thing at the address in p", for reading and for writing.
- How a function changes its caller's variables through pointers.
- Why adding 1 to a pointer moves it by the size of one element.
- That a pointer can point at a hardware register as easily as at RAM.

### Before you start

Lesson 1.2: memory, addresses and where variables live.

## In simple words

> Memory is a long street of numbered houses. A variable is a house; its address is the house number. A pointer is a piece of paper with a house number written on it.

`&x` asks "what is the house number of x?". `*p` says "go to the house whose number is written on p". With the number written down, a function can visit your house and change what is inside, even though it never had your variable itself.

The reason this matters so much on a microcontroller: the chip's peripherals are houses on the same street. The house numbered 0x2009 C038 is not RAM at all: writing to it switches pins on. A pointer with that number written on it is how C reaches hardware (lesson 3.2).

### Words to know

| Word | Meaning |
|---|---|
| Address | The number of a byte in memory |
| Pointer | A variable that holds an address |
| `&x` | "Address of x" |
| `*p` | "The value at the address in p" (dereference) |
| Dereference | Following a pointer to the thing it points at |
| `NULL` | An address meaning "points at nothing" (0) |
| Pointer arithmetic | Adding to a pointer moves it by whole elements |

## How it works

### & and *: two sides of the same thing

```c
uint32_t x = 42;
uint32_t *p = &x;     /* p holds x's address */
```

| Expression | Means | Value here |
|---|---|---|
| `x` | the value of x | 42 |
| `&x` | the address of x | 0x1000 7FCC (say) |
| `p` | the value of p: an address | 0x1000 7FCC |
| `*p` | the value at that address | 42 |
| `&p` | the address of p itself | another address |

`uint32_t *p` reads "p is a pointer to a uint32_t": the `*` in a declaration says what kind of thing p points at. In an expression, `*p` follows the pointer. Same symbol, two jobs.

```text
address      contents
0x10007FCC   42          <- x
0x10007FD0   0x10007FCC  <- p, holding x's address
```

### Writing through a pointer

`*p = 99;` stores 99 at the address in p, which is x. Afterwards `x` is 99, though the line never mentions x. This is the whole power, and the whole danger, of pointers.

### Functions that change their caller's variables

C passes arguments **by value**: a function gets copies. `swap(a, b)` with plain `int` parameters swaps its copies and the caller sees nothing. To change the caller's variables, pass their addresses:

```c
static void swap(uint32_t *x, uint32_t *y) {
    uint32_t t = *x;  *x = *y;  *y = t;
}
swap(&a, &b);
```

You have used this before without noticing: every function that "fills in" a result through a parameter works this way.

### Pointer arithmetic moves by elements

For an array `uint16_t arr[4] = {10, 20, 30, 40};`, the name `arr` is the address of its first element. `arr + 1` is not one byte further: it is one **element** further, 2 bytes for a `uint16_t`:

| Expression | Address | Value at it |
|---|---|---|
| `arr` | A | 10 |
| `arr + 1` | A + 2 | 20 |
| `arr + 2` | A + 4 | 30 |

`*(arr + 2)` and `arr[2]` are exactly the same thing: C defines `arr[i]` as `*(arr + i)`. With a `uint32_t` array, `+ 1` would move 4 bytes. The type of the pointer tells the compiler the step size.

### A pointer to a register

The address of `LPC_GPIO1->FIOSET` is a fixed number: 0x2009 C038. A pointer can hold it like any other address:

```c
volatile uint32_t *set = &LPC_GPIO1->FIOSET;
*set = LED;           /* the same as LPC_GPIO1->FIOSET = LED */
```

`volatile` is new: it tells the compiler that this address is not plain memory and every access must really happen. Lesson 3.3 is all about it. Lesson 3.2 takes the next step: writing the address as a number, with no header at all.

### NULL and bad pointers

A pointer that holds 0 (`NULL`) points at nothing. On the LPC1768, address 0 is the start of flash, so reading through a NULL pointer silently gives the vector table, and writing to it does nothing at all: a bug that hides. A pointer to a local variable that has gone out of scope is worse: it points at stack memory now used by someone else. Rule: a pointer is only valid while the thing it points at exists.

### Where you will see this

Drivers take pointers to buffers (`uart_send(const uint8_t *data, uint32_t len)`), to results (`adc_read(uint16_t *out)`) and to peripherals (`gpio_init(LPC_GPIO_TypeDef *port, ...)`). DMA controllers are given addresses as plain numbers. All of it is this lesson.

### On a real board

On real silicon, a pointer to an address where nothing exists (between peripherals, say) gives a bus fault: the chip stops with a HardFault. The simulator does the same and tells you the address that faulted.

## The registers, explained

| Register | Address | Reached here through |
|---|---|---|
| `LPC_GPIO1->FIODIR` | 0x2009 C020 | the header's name |
| `LPC_GPIO1->FIOSET` | 0x2009 C038 | a pointer, `set`, that holds its address |

The address of FIOSET is printed by the program too, so you can check it against the chip's user manual (UM10360, table "GPIO register map").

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

#define LED (1u << 18)

/* swap two variables of the caller, through their addresses */
static void swap(uint32_t *x, uint32_t *y) {
    uint32_t t = *x;
    *x = *y;
    *y = t;
}

int main(void) {
    uart0_init();
    LPC_GPIO1->FIODIR |= LED;

    uint32_t x = 42;
    uint32_t *p = &x;                                  /* p holds the address of x */
    puts_("x = "); put_dec(x); puts_(", and x is at "); put_hex((uint32_t)&x); puts_("\r\n");
    puts_("p = &x holds "); put_hex((uint32_t)p); puts_("\r\n");
    puts_("*p = "); put_dec(*p); puts_("\r\n");      /* follow the pointer: 42 */

    *p = 99;                                           /* write through the pointer */
    puts_("after *p = 99, x = "); put_dec(x); puts_("\r\n");

    uint32_t a = 1, b = 2;
    swap(&a, &b);                                      /* pass the addresses */
    puts_("swapped: a = "); put_dec(a); puts_(", b = "); put_dec(b); puts_("\r\n");

    uint16_t arr[4] = { 10, 20, 30, 40 };
    puts_("arr + 1 is "); put_dec((uint32_t)(arr + 1) - (uint32_t)arr); puts_(" bytes after arr\r\n");
    puts_("*(arr + 2) = "); put_dec(*(arr + 2)); puts_(", arr[2] = "); put_dec(arr[2]); puts_("\r\n");

    volatile uint32_t *set = &LPC_GPIO1->FIOSET;       /* a pointer to a register */
    puts_("FIOSET is at "); put_hex((uint32_t)set); puts_("\r\n");
    *set = LED;                                        /* LED on, through the pointer */
    puts_("LED on through a pointer to FIOSET\r\n");

    for (;;) { }
}
```

### Line by line

1. `uint32_t *p = &x;` makes a pointer and fills it with x's address.
2. `(uint32_t)&x` turns the address into a plain number for printing.
3. `*p` reads x through the pointer: 42. `*p = 99;` writes x through it.
4. `swap()` receives two addresses; `*x` and `*y` are the caller's `a` and `b`.
5. `(uint32_t)(arr + 1) - (uint32_t)arr` is the distance in bytes between two element addresses: 2 for a `uint16_t`.
6. `*(arr + 2)` and `arr[2]` print the same 30.
7. `&LPC_GPIO1->FIOSET` is the address of a register, 0x2009 C038; writing through it switches the LED on.

## Try it

[Open in simulator](/simulator/?lesson=embedded-c-3-1)

### Step by step

1. Build and Run. Read the nine lines; the LED lights at the end.
2. Check that `p` holds exactly the address printed for `x`.
3. Check the FIOSET address against 0x2009 C038.
4. Open the debugger (Debug), step over the lines, and add `x`, `p` and `*p` to a Watch window: watch `x` change when `*p = 99;` runs.

### Experiments

- **Swap by value.** Write `swap_copy(uint32_t x, uint32_t y)` with the same body (without the stars) and call it: a and b do not change.
- **A bigger step.** Make `arr` a `uint32_t` array: `arr + 1` is now 4 bytes on.
- **A pointer to the pin register.** Make `volatile uint32_t *pin = &LPC_GPIO1->FIOPIN;` and print `(*pin >> 18) & 1`: the LED's level, 1.

## Mistakes the simulator catches

- **Using an uninitialised pointer.** What you see: a write goes "somewhere", often a HardFault at a strange address. Why: the pointer holds whatever was on the stack. Fix: always give a pointer a value when you declare it.
- **Forgetting `&` when calling.** What you see: a compiler warning ("makes pointer from integer"), then a fault. Why: `swap(a, b)` passes 1 and 2 as addresses. Fix: `swap(&a, &b)`.
- **Returning the address of a local.** What you see: values change by themselves later. Why: the local's stack space is reused after the function returns. Fix: return the value, or point at something that lives longer.
- **Pointing at nothing.** What you see: the simulator stops with a bus fault at the address. Why: no memory or peripheral exists there. Fix: check the address in the memory map.

## Check yourself

1. What is the difference between `p` and `*p`?
2. After `uint32_t y = 5; uint32_t *q = &y; *q += 10;`, what is `y`?
3. Why can't a function swap two variables if it receives them by value?
4. `uint32_t data[5];` is at 0x1000 0100. What is the address `data + 3`?
5. What makes a pointer to a register different from a pointer to a variable, for the CPU?

### Answers

1. `p` is the address it holds; `*p` is the value stored at that address.
2. 15.
3. It receives copies; changing them does not change the caller's variables.
4. 0x1000 010C (3 elements × 4 bytes = 12 = 0xC).
5. Nothing: both are addresses, and the CPU reads and writes them the same way. Only the memory map decides that 0x2009 C038 is a register, which is why C reaches hardware so easily.
