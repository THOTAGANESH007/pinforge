---
id: embedded-c-1-2
course: embedded-c
status: published
writer: PinForge team
test: run 400ms; expect uart0 "Where things live"; expect uart0 "main()    at 0x0000"; expect uart0 "table     at 0x0000"; expect uart0 "started   at 0x1000"; expect uart0 "= 1234"; expect uart0 "counter   at 0x1000"; expect uart0 "local     at 0x10007F"
tested: 2026-12-22
seo_title: From main.c to a running chip - compile, link, flash and the memory map
description: What happens between pressing Build and the first line of main(): the preprocessor, the compiler, the linker and its sections (.text, .rodata, .data, .bss, the stack), the binary in flash, and the startup code that copies and clears RAM. A program prints where its own variables live.
---
# From main.c to a running chip

## What you will build

A program that tells you where it lives. Over the serial port it prints the memory address of a function, a constant table, two global variables and a local one, and the values the globals start with:

```text
Where things live
main()    at 0x00000195  (flash)
table     at 0x00000327  (flash)
started   at 0x10000000  (RAM) = 1234
counter   at 0x10000004  (RAM) = 0
local     at 0x10007FCC  (RAM, the stack) = 7
```

Your exact numbers may differ by a few bytes. The pattern will not: code and constants in flash at 0x0000 0000 and up, variables in RAM at 0x1000 0000 and up, the stack at the top of RAM.

### What you will learn

- The four steps of a build: preprocess, compile, link, make the binary.
- What the sections `.text`, `.rodata`, `.data` and `.bss` hold, and where each one goes.
- How a global's starting value gets into RAM when RAM forgets everything at power-off.
- Where local variables live: the stack.
- How to read the Build Log's sizes.

### Before you start

Lesson 1.1. The printing functions in the code are explained in lesson 1.4; here, just use them.

## In simple words

> Your C file is a recipe. The build turns it into a list of numbers for the chip's flash. At power-on, a tiny bit of code sets up RAM from that list, and then your `main()` starts.

There are two kinds of memory on the chip, and they behave very differently:

| | Flash | RAM |
|---|---|---|
| Keeps its contents without power | Yes | No: empty after every power-on |
| Can the program write to it freely? | No (only with special steps) | Yes |
| What goes there | The program, constants, starting values | Variables, the stack |
| LPC1768 address | from 0x0000 0000 | from 0x1000 0000 |

Think of flash as a printed book and RAM as a whiteboard. The book never changes and survives the night; the whiteboard is wiped every morning. The startup code is the person who comes in each morning and copies the first page of notes from the book onto the whiteboard.

### Words to know

| Word | Meaning |
|---|---|
| Build | Turning C source into a binary the chip can run |
| Preprocessor | Handles `#include` and `#define` before the compiler sees the code |
| Compiler | Turns C into machine instructions (an object file) |
| Linker | Puts all the pieces at their final addresses, using a linker script |
| Section | A named group of the program: code, constants, variables |
| Binary | The final list of bytes written into flash |
| Stack | The RAM area where local variables and return addresses live |

## How it works

### The four steps of a build

When you press Build, the compile server runs the GNU Arm toolchain, the same one used for real products:

```flow
@dir right
@caption Build: from main.c to the bytes in flash
src[main.c] -> pre[preprocessor\n#include, #define] -> cc[compiler\nC to machine code] -> ld[linker\naddresses + startup code] -> bin[binary\nfor flash]
```

1. **Preprocessor.** Pastes in the header files (`#include`) and replaces every `#define` name with its text. `LED` becomes `(1u << 18)` before the compiler even sees it.
2. **Compiler.** Turns each function into machine instructions for the Cortex-M3, and sorts what it makes into sections.
3. **Linker.** Adds the startup code, then places every section at its address, following the **linker script**, a small file that says "flash starts at 0, RAM at 0x1000 0000".
4. **Binary.** The result is written into flash. On a real board a programmer or a USB bootloader does it; in PinForge, Run does it.

### The sections

| Section | What it holds | Example in our code | Where it ends up |
|---|---|---|---|
| `.text` | Machine code | `main()` | Flash |
| `.rodata` | Constants ("read-only data") | `const uint8_t table[]`, text in quotes | Flash |
| `.data` | Globals with a starting value | `uint32_t started = 1234;` | RAM, with the 1234 also kept in flash |
| `.bss` | Globals with no starting value | `uint32_t counter;` | RAM, set to 0 |
| Stack | Local variables | `uint32_t local = 7;` inside `main()` | The top of RAM |

### How 1234 gets into RAM

RAM is empty at power-on, so where does `started = 1234` come from? The linker stores the number 1234 in flash, right after the code. The startup code, before `main()`, copies it into the RAM address of `started`. Then it fills the whole `.bss` section with zeros, which is why `counter` starts at 0 although nobody wrote `= 0`.

```flow
@dir down
@caption The startup code, before main()
a[copy the .data starting values\nfrom flash to RAM] -> b[fill .bss with 0] -> c[call main()]
```

This is the reason for two rules you will meet often in embedded C:

- A global with a starting value costs **flash and RAM** (the value is stored twice).
- A `const` table costs **flash only**, which is why big tables are made `const` (lesson 3.4).

### The stack grows down

The stack starts at the top of RAM, 0x1000 7FE0 here, and grows **down** as functions call other functions. Each call pushes its local variables and its return address. That is why `local` has an address near 0x1000 7F.., far above the globals.

```text
0x1000 7FE0  top of RAM: the stack starts here and grows down
     |  locals of main(), then of the functions it calls ...
     v
     (free RAM)
0x1000 0004  counter   (.bss)
0x1000 0000  started   (.data)
```

If the stack grows down far enough to reach the globals, it overwrites them: a **stack overflow**, one of the nastiest embedded bugs. A big local array is the usual cause.

### The odd address of main()

`main()` prints as an odd number, such as 0x0000 0195. Instructions are always at even addresses, but a Cortex-M marks the address of a function with a 1 in its lowest bit to say "Thumb code", the only kind of instructions it runs. The function really starts at 0x0000 0194.

### Where you will see this

The same four steps build the firmware of every microcontroller product, and the same sections appear in every Build Log and map file. When a project "does not fit", engineers look exactly here: is it `.text` (too much code), `.data` (too many initialised globals) or `.bss` (too big arrays)?

### On a real board

On the LPC1768, the boot ROM checks a checksum in the vector table before it runs a program from flash; PinForge's build adds it for you, as tools like Keil and MCUXpresso do. The chip has 64 KB of RAM in three blocks; programs use the 32 KB block at 0x1000 0000, and the two other 16 KB blocks are usually kept for USB, Ethernet and DMA buffers.

## The registers, explained

No new peripheral here: the lesson is about memory. The memory map of what the program used:

| Address range | Memory | Our program puts there |
|---|---|---|
| 0x0000 0000 to 0x0007 FFFF | Flash, 512 KB | The vector table, the code, the constants, the `.data` starting values |
| 0x1000 0000 to 0x1000 7FFF | Local SRAM, 32 KB | `.data`, `.bss`, and the stack from the top down |
| 0x2009 C000 and up | GPIO registers | (Module 3) |
| 0x4000 0000 and up | Peripheral registers (UART0 at 0x4000 C000) | (Module 3) |

## The code

```c
#include <stdint.h>
#include "lpc17xx.h"

/* ---- UART0 at 9600 8N1, and three printing functions (lesson 1.4 explains them) ---- */
static void uart0_init(void) {
    LPC_PINCON->PINSEL0 = (LPC_PINCON->PINSEL0 & ~(0xFu << 4)) | (1u << 4) | (1u << 6);
    LPC_UART0->LCR = LCR_DLAB | 3; LPC_UART0->DLL = 6; LPC_UART0->DLM = 0;
    LPC_UART0->FDR = (12u << 4) | 1; LPC_UART0->LCR = 3; LPC_UART0->FCR = 7;
}
static void putc_(char c) { while (!(LPC_UART0->LSR & LSR_THRE)); LPC_UART0->THR = c; }
static void puts_(const char *s) { while (*s) putc_(*s++); }
static void put_uint(uint32_t v) { char d[10]; int n = 0; do { d[n++] = '0' + v % 10; v /= 10; } while (v); while (n) putc_(d[--n]); }
static void put_hex(uint32_t v) { puts_("0x"); for (int s = 28; s >= 0; s -= 4) putc_("0123456789ABCDEF"[(v >> s) & 0xF]); }

const uint8_t table[4] = { 10, 20, 30, 40 };   /* .rodata: flash only */
uint32_t started = 1234;                       /* .data: RAM, its 1234 kept in flash */
uint32_t counter;                              /* .bss: RAM, cleared to 0 */

int main(void) {
    uint32_t local = 7;                        /* a local: on the stack */
    uart0_init();

    puts_("Where things live\r\n");
    puts_("main()    at "); put_hex((uint32_t)main);    puts_("  (flash)\r\n");
    puts_("table     at "); put_hex((uint32_t)table);   puts_("  (flash)\r\n");
    puts_("started   at "); put_hex((uint32_t)&started); puts_("  (RAM) = "); put_uint(started); puts_("\r\n");
    puts_("counter   at "); put_hex((uint32_t)&counter); puts_("  (RAM) = "); put_uint(counter); puts_("\r\n");
    puts_("local     at "); put_hex((uint32_t)&local);   puts_("  (RAM, the stack) = "); put_uint(local); puts_("\r\n");

    for (;;) {
        counter++;                             /* keep the program busy, forever */
    }
}
```

### Line by line

1. The UART block sets up the serial port and gives three helpers: `puts_()` prints text, `put_uint()` a number in decimal, `put_hex()` a number in hexadecimal. Lesson 1.4 builds them from scratch.
2. `const uint8_t table[4]` is a constant array: the compiler puts it in `.rodata`, in flash.
3. `uint32_t started = 1234;` has a starting value: `.data`.
4. `uint32_t counter;` has none: `.bss`, cleared to 0 by the startup code.
5. `uint32_t local = 7;` is inside `main()`: it lives on the stack.
6. `&started` means "the address of `started`" (lesson 3.1). `(uint32_t)` turns the address into a number so `put_hex()` can print it. A function's or an array's name is already its address, so `main` and `table` need no `&`.
7. The loop keeps the program running; `counter` keeps changing.

## Try it

[Open in simulator](/simulator/?lesson=embedded-c-1-2)

### Step by step

1. Build. Read the Build Log's sizes: **text** (code, constants and the `.data` values, all in flash), **data** (bytes of `.data`) and **bss** (bytes of `.bss`).
2. Run. The Serial Monitor shows the five addresses.
3. Check the pattern: two addresses at 0x0000 ...., three at 0x1000 ...., and `local` the highest.

### Experiments

- **A big local.** Add `uint8_t buf[100];` inside `main()` before `local`, and use it (`buf[0] = 1;`). `local` moves 100 bytes or so lower: the stack grew.
- **Initialise counter.** Change it to `uint32_t counter = 5;`. Build: **data** grows by 4 and **bss** shrinks by 4. `counter` moved from `.bss` to `.data`.
- **Remove const.** Make `table` a plain `uint8_t table[4] = {...}`. Its address moves from 0x0000 .... to 0x1000 ....: now it is a variable in RAM, and its values are copied there from flash at every start.

## Mistakes the simulator catches

- **A huge local array.** What you see: other variables change by themselves, or the chip stops with a HardFault. Why: the stack grew down into the globals or below the start of RAM. Fix: make big arrays global or `static`, so the Build Log counts them in `.bss`, and keep locals small.
- **Expecting a global to keep its value after power-off.** What you see: it is back to its starting value after a reset. Why: RAM is cleared and refilled from flash at every start. Fix: values that must survive a power cut go into an EEPROM or the flash, with special code.
- **Forgetting the `&`.** What you see: `put_hex(started)` prints 0x000004D2, the value 1234 in hex, not an address. Fix: `&started` is the address; `started` is the value.

## Check yourself

1. Name the four steps of a build.
2. Which section holds `uint8_t buf[256];` written outside any function, and which holds `const char msg[] = "Hi";`?
3. RAM is empty at power-on. How does a global's starting value get there?
4. Which way does the stack grow on a Cortex-M, and why can that be dangerous?
5. Why does `main()`'s address print as an odd number?

### Answers

1. Preprocess, compile, link, and make the binary for flash.
2. `buf` goes in `.bss` (RAM, cleared to 0); `msg` goes in `.rodata` (flash).
3. The linker stores the value in flash, and the startup code copies it into RAM before `main()`.
4. Down, from the top of RAM. If it grows too far it overwrites the global variables below it (a stack overflow).
5. The lowest bit of a Cortex-M code address is set to 1 to mark Thumb code; the instructions really start one byte lower.
