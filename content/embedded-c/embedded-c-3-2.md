---
id: embedded-c-3-2
course: embedded-c
status: published
writer: PinForge team
circuit: led P1.18 green
test: run 300ms; expect uart0 "our FIO1SET:    0x2009C038"; expect uart0 "header's FIOSET: 0x2009C038"; expect uart0 "the same register"; expect uart0 "P1.18 reads 1 after FIO1SET"; mark; run 2100ms; expect period P1.18 500ms 3%; expect toggles P1.18 >= 7
tested: 2026-12-22
seo_title: A register is an address - reaching LPC1768 hardware with volatile pointers in C
description: How C reaches a peripheral register with nothing but its address from the user manual - the cast to a volatile uint32_t pointer, the REG32 macro, and register names you define yourself - checked against the chip's own header, with a blinking LED.
---
# A register is an address

## What you will build

An LED on P1.18 that blinks twice a second, switched by registers you define yourself, from addresses copied out of the LPC1768 user manual. The program also proves that your name and the header's name are one and the same register:

```text
our FIO1SET:    0x2009C038
header's FIOSET: 0x2009C038
the same register
P1.18 reads 1 after FIO1SET
```

After this lesson, a register is no longer magic: it is a number in a table, and one line of C.

### What you will learn

- How to find a register's address in the user manual.
- What `(*(volatile uint32_t *)0x2009C038)` means, piece by piece.
- How to wrap it in a `REG32()` macro and give registers your own names.
- That the chip's header does exactly the same thing, in a neater form.
- Why reading a register can give something different from what you wrote.

### Before you start

Lesson 3.1: pointers, `&` and `*`.

## In simple words

> To the CPU, writing to a register is just writing a number to an address. The address 0x2009 C038 happens to be wired to port 1's "set" circuit instead of to memory.

The CPU does not know about LEDs or ports. It knows how to put a 32-bit number at an address. The chip's designers connected some addresses to memory and others to peripherals. Writing a 1 in bit 18 at address 0x2009 C038 is, by design, "make P1.18 HIGH". So if C can write a number to an address, C can control the hardware. Lesson 3.1 showed that a pointer is how C writes to an address.

Think of a hotel's room numbers: most are bedrooms, but number 0 is the reception desk. Leave a note at room 0 and things happen in the whole hotel. Same corridor, same numbering, different kind of room.

### Words to know

| Word | Meaning |
|---|---|
| Memory-mapped register | A register you reach by reading or writing an address |
| Memory map | The table of which addresses are what |
| Base address | The first address of a peripheral's block of registers |
| Offset | How far a register is from the base address |
| Cast | Telling C to treat a value as another type: `(uint32_t *)` |
| `volatile` | "This address can change or have effects outside the program": always really read and write it (lesson 3.3) |

## How it works

### Find the address in the manual

The LPC1768 user manual (UM10360) lists the fast GPIO registers of port 1 like this:

| Register | Address | Access | What it does |
|---|---|---|---|
| FIO1DIR | 0x2009 C020 | read/write | 1 = output |
| FIO1MASK | 0x2009 C030 | read/write | 1 = this bit is ignored |
| FIO1PIN | 0x2009 C034 | read/write | The pins' levels |
| FIO1SET | 0x2009 C038 | write | 1 = make the pin HIGH |
| FIO1CLR | 0x2009 C03C | write | 1 = make the pin LOW |

Port 1's block starts at the base address 0x2009 C020; each register is at an offset from it (FIO1SET is base + 0x18).

### From a number to a register, step by step

```c
(*(volatile uint32_t *)0x2009C038)
```

Read it from the inside out:

| Piece | Meaning |
|---|---|
| `0x2009C038` | a plain number |
| `(volatile uint32_t *)0x2009C038` | treat that number as the address of a volatile 32-bit value: a pointer |
| `*( ... )` | follow the pointer: the 32-bit value at that address itself |

The result can be used like a variable: `FIO1SET = 1u << 18;` writes to the address, `x = FIO1PIN;` reads from it.

### REG32: a macro for any register

Typing that cast for every register is error-prone, so code bases wrap it once:

```c
#define REG32(addr)  (*(volatile uint32_t *)(addr))
#define FIO1DIR      REG32(0x2009C020)
#define FIO1PIN      REG32(0x2009C034)
#define FIO1SET      REG32(0x2009C038)
#define FIO1CLR      REG32(0x2009C03C)
```

Notice lesson 2.4's bracket rules: `(addr)` inside, and brackets around the whole expansion.

### What the header does differently

`lpc17xx.h` describes port 1 as a struct laid over its block of registers, and a pointer to its base address:

```c
#define LPC_GPIO1 ((LPC_GPIO_TypeDef *)0x2009C020)
```

`LPC_GPIO1->FIOSET` then means "the FIOSET member of the struct at 0x2009 C020", which the compiler turns into the same address, 0x2009 C038. Lesson 4.2 builds such a struct yourself. Both ways produce the same machine code; the struct form is tidier when a peripheral has many registers or several copies (ports 0 to 4).

### Why volatile is not optional

For a normal variable, the compiler may skip a read if it "knows" the value, or merge two writes into one. For a register, every access is an action: reading FIO1PIN samples the pins *now*, writing FIO1SET switches a pin *now*. `volatile` forbids the compiler from skipping or merging any of them. Lesson 3.3 shows what happens without it.

### Reading is not always what you wrote

FIO1SET is write-only: reading it gives 0 or garbage, never "the pins that are set". The levels are in FIO1PIN. This is normal for registers and very abnormal for memory: the manual's "Access" column tells you what reads and writes mean.

### Where you will see this

Every chip header in the world is built on this one cast. Bootloaders, early start-up code and tiny chips without a vendor header still use `REG32`-style macros directly. Reading a datasheet's register table and turning it into these lines is a skill every embedded engineer uses.

### On a real board

Writing to an address where nothing is mapped gives a bus fault on real silicon, and the chip stops. A typo that lands on another real register is worse: nothing faults, and the wrong peripheral changes. Copy addresses carefully, and check them against the header when one exists.

## The registers, explained

```bits
FIO1SET
31:19 = 0 no effect
18 P1.18 = 1 make P1.18 HIGH: the LED is on
17:0 = 0 no effect
```

| Our name | Address | Header name |
|---|---|---|
| `FIO1DIR` | 0x2009 C020 | `LPC_GPIO1->FIODIR` |
| `FIO1PIN` | 0x2009 C034 | `LPC_GPIO1->FIOPIN` |
| `FIO1SET` | 0x2009 C038 | `LPC_GPIO1->FIOSET` |
| `FIO1CLR` | 0x2009 C03C | `LPC_GPIO1->FIOCLR` |

## The code

```c
#include <stdint.h>
#include "lpc17xx.h"        /* still used here for the UART and SysTick: lab 3.5 removes it */

/* ---- UART0 at 9600 8N1, and printing functions (lesson 1.4) ---- */
static void uart0_init(void) {
    LPC_PINCON->PINSEL0 = (LPC_PINCON->PINSEL0 & ~(0xFu << 4)) | (1u << 4) | (1u << 6);
    LPC_UART0->LCR = LCR_DLAB | 3; LPC_UART0->DLL = 6; LPC_UART0->DLM = 0;
    LPC_UART0->FDR = (12u << 4) | 1; LPC_UART0->LCR = 3; LPC_UART0->FCR = 7;
}
static void putc_(char c) { while (!(LPC_UART0->LSR & LSR_THRE)); LPC_UART0->THR = c; }
static void puts_(const char *s) { while (*s) putc_(*s++); }
static void put_hex(uint32_t v) { puts_("0x"); for (int s = 28; s >= 0; s -= 4) putc_("0123456789ABCDEF"[(v >> s) & 0xF]); }

static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }
static void delay_ms(uint32_t n) { uint32_t t = ms; while (ms - t < n); }

/* port 1's registers, from the user manual's table */
#define REG32(addr)  (*(volatile uint32_t *)(addr))
#define FIO1DIR      REG32(0x2009C020)
#define FIO1PIN      REG32(0x2009C034)
#define FIO1SET      REG32(0x2009C038)
#define FIO1CLR      REG32(0x2009C03C)

#define LED (1u << 18)

int main(void) {
    uart0_init();
    SysTick->LOAD = 4000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;

    /* proof: our name and the header's name are the same address */
    puts_("our FIO1SET:    "); put_hex((uint32_t)&FIO1SET); puts_("\r\n");
    puts_("header's FIOSET: "); put_hex((uint32_t)&LPC_GPIO1->FIOSET); puts_("\r\n");
    puts_(&FIO1SET == &LPC_GPIO1->FIOSET ? "the same register\r\n" : "different!\r\n");

    FIO1DIR |= LED;                                    /* P1.18 an output */
    FIO1SET = LED;                                     /* HIGH: LED on */
    puts_((FIO1PIN & LED) ? "P1.18 reads 1 after FIO1SET\r\n" : "P1.18 reads 0\r\n");

    for (;;) {
        FIO1CLR = LED;  delay_ms(250);                 /* LOW: LED off */
        FIO1SET = LED;  delay_ms(250);                 /* HIGH: LED on */
    }
}
```

### Line by line

1. `REG32(addr)` turns an address into "the 32-bit register at that address", with `volatile`.
2. The four `#define` lines give port 1's registers names, with addresses from the manual.
3. `&FIO1SET` is the address of our register: 0x2009 C038. `&LPC_GPIO1->FIOSET` is the header's. The comparison `==` checks they are equal.
4. `FIO1DIR |= LED;` is the set idiom on our own register name: P1.18 becomes an output.
5. `FIO1SET = LED;` drives P1.18 HIGH. Reading `FIO1PIN` straight after shows bit 18 is 1.
6. The loop blinks with FIO1CLR and FIO1SET: 250 ms each way, a 500 ms period.

## Try it

[Open in simulator](/simulator/?lesson=embedded-c-3-2)

### Step by step

1. Build and Run. Read the four lines; the LED blinks twice a second.
2. Open the CPU Registers tab: find port 1's FIODIR with bit 18 set.
3. Open **Signals ▾ > Logic Analyzer**: P1.18 has a 500 ms period.

### Experiments

- **Read the write-only register.** Print `FIO1SET` after writing it. The value is not "the pins that are set": write-only registers do not remember.
- **The mask register.** Define `FIO1MASK` (0x2009 C030), write `FIO1MASK = LED;` before the loop, and run. The LED stops changing: masked bits ignore FIOSET and FIOCLR. Write 0 to it to release them.
- **A copy-and-paste address.** Change FIO1SET's address to 0x2009C058 and run. The LED stays off: that is port 2's FIOSET, so your writes now set bit 18 of port 2, a pin that does not exist. No error, no warning: only the manual tells you the address is wrong.

## Mistakes the simulator catches

- **A wrong address.** What you see: nothing happens, or the simulator reports a fault at that address. Fix: copy addresses from the manual's table, and compare with the header when you have one.
- **No `volatile` in the cast.** What you see: with optimisation, a wait loop on `FIO1PIN` never ends, or two writes become one. Fix: `REG32` always includes `volatile` (lesson 3.3).
- **Reading FIO1SET for the pin levels.** What you see: the "level" is always 0. Why: FIO1SET is write-only. Fix: read FIO1PIN.

## Check yourself

1. What does `(volatile uint32_t *)0x2009C020` turn the number into?
2. Write a macro `FIO2SET` for port 2's FIOSET at 0x2009 C058.
3. Port 1's block starts at 0x2009 C020. At what offset is FIO1CLR?
4. Why do `FIO1SET = LED;` and `LPC_GPIO1->FIOSET = LED;` give the same machine code?
5. Why must a register access never be removed by the compiler?

### Answers

1. A pointer to a volatile 32-bit value at that address.
2. `#define FIO2SET REG32(0x2009C058)`.
3. 0x1C (0x2009 C03C − 0x2009 C020).
4. Both write to address 0x2009 C038; the header's struct only describes the same address another way.
5. Each read or write has an effect in the hardware (sampling pins, switching them), so skipping one changes what the device does.
