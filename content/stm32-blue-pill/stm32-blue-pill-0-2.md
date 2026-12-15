---
id: stm32-blue-pill-0-2
course: stm32-blue-pill
status: published
writer: PinForge team
test: run 20ms; expect low PC13; run 200ms; expect low PC13
tested: 2026-12-15
seo_title: The STM32F103 memory map: flash, SRAM and peripheral addresses
description: Every byte the Cortex-M3 can reach has an address. See where the STM32F103's flash, SRAM, peripherals and factory data live, why a register is just an address, and light an LED by writing to raw addresses.
---
# The memory map: flash, RAM and peripherals

## What you will build

A program that lights the Blue Pill's LED without using any register names at all: only raw addresses like `0x40011014`. Before switching the LED on, it also checks two facts about the chip by reading memory: that the flash is 64 KB (ST writes that number into the chip at the factory) and that its own variable really lives in SRAM.

The point is not to write programs this way. It is to see, once, that a register is nothing more than an address. Every name you use later (`GPIOC->BRR`, `RCC->APB2ENR`) is a friendly label for a number on the map in this lesson.

### What you will learn

- What an address space is, and why the Cortex-M3 has one of 4 GB.
- Where the flash, the SRAM, the peripherals and the core's own blocks sit.
- Why peripherals are split over three buses: AHB, APB2 and APB1.
- How to find any register's address: base address plus offset.
- How to read and write an address in C with a `volatile` pointer.
- What lives in "system memory": the bootloader, the flash size and the unique ID.

### Before you start

Lesson 0.1. Hexadecimal numbers (0x40011014) are explained in lesson 0.4 of the LPC1768 course if they are new to you.

## In simple words

> The CPU reaches everything through addresses. Memory, LEDs, timers and the serial port are all just numbered places in one long street.

Picture a very long street with 4 294 967 296 house numbers, from 0x0000 0000 to 0xFFFF FFFF. The CPU can visit any house by its number: it can leave a value there (a **write**) or look at what is there (a **read**).

Most of the street is empty land. A few stretches have buildings:

- A stretch of houses that are a **library** (the flash): the CPU reads the program from there.
- A stretch that is a **notepad** (the SRAM): the CPU writes its variables there and reads them back.
- A stretch where each house is a **control panel** of a peripheral: writing a number into one of these houses switches something in the real world.

The CPU does not know which kind of house it is visiting. It just reads and writes addresses. That is why the same instruction that stores a variable can also switch on an LED: the LED's control panel happens to live at address 0x4001 1014.

### Words to know

| Word | Meaning |
|---|---|
| Address | A number that names one byte in the address space |
| Address space | Every address the CPU can use: 0x0000 0000 to 0xFFFF FFFF on a 32-bit CPU |
| Memory map | The table that says what lives at each range of addresses |
| Memory-mapped register | A peripheral register that the CPU reaches like a memory address |
| Base address | The first address of a peripheral's block of registers |
| Offset | How far a register sits from its peripheral's base address |
| Bus | The wires (and rules) that carry reads and writes between the CPU and a block |
| Pointer | A C variable that holds an address |

## How it works

### The map of the STM32F103C8T6

The Cortex-M3 divides its 4 GB into fixed regions, and ST fills them in:

| Address range | What lives there |
|---|---|
| 0x0000 0000 to 0x0000 FFFF | An alias: the boot memory (normally the flash) appears here too |
| 0x0800 0000 to 0x0800 FFFF | **Flash**, 64 KB: your program and its constants |
| 0x1FFF F000 to 0x1FFF F7FF | **System memory**: ST's serial bootloader, written at the factory |
| 0x1FFF F7E0 | The flash size in KB (16 bits, read-only) |
| 0x1FFF F7E8 to 0x1FFF F7F3 | The 96-bit unique device ID |
| 0x1FFF F800 to 0x1FFF F80F | The option bytes (lesson 14.2) |
| 0x2000 0000 to 0x2000 4FFF | **SRAM**, 20 KB: variables and the stack |
| 0x4000 0000 to 0x4000 7FFF | **APB1** peripherals: TIM2 to TIM4, USART2 and 3, I²C1 and 2, SPI2, USB, CAN, BKP, PWR, RTC, watchdogs |
| 0x4001 0000 to 0x4001 3FFF | **APB2** peripherals: AFIO, EXTI, GPIO ports A to C, ADC1 and 2, TIM1, SPI1, USART1 |
| 0x4002 0000 to 0x4002 33FF | **AHB** peripherals: DMA1, RCC, the flash interface, CRC |
| 0xE000 0000 to 0xE00F FFFF | The core's private peripherals: SysTick, NVIC, the System Control Block |

```levels
@caption The address space of the STM32F103C8T6, top to bottom (not to scale)
0xE000 0000 | Cortex-M3 private peripherals: SysTick, NVIC, SCB | hi
0x4000 0000 | Peripherals: APB1, APB2, AHB | warn
0x2000 0000 | SRAM, 20 KB | hi
0x1FFF F000 | System memory: bootloader, flash size, unique ID | lo
0x0800 0000 | Flash, 64 KB: your program | hi
```

Everything else is empty: reading or writing an address where nothing lives makes the CPU stop with a **fault** (lesson 14.3). The simulator tells you which address it was.

### Why there are three peripheral buses

A bus is a road with its own speed limit. The fast core is on the **AHB** (Advanced High-performance Bus). Two slower roads branch off it through bridges:

| Bus | Fastest clock | Who is on it | Why there |
|---|---|---|---|
| AHB | 72 MHz | DMA, RCC, flash interface, CRC | Need the full speed of the core |
| APB2 | 72 MHz | GPIO, ADC, TIM1, SPI1, USART1, AFIO, EXTI | Fast peripherals |
| APB1 | 36 MHz | TIM2 to TIM4, USART2 and 3, I²C, SPI2, USB, CAN, PWR, BKP, RTC | Slower peripherals, lower power |

You will meet the buses again in two places: every peripheral's clock switch is in the RCC register named after its bus (`APB2ENR` for GPIO, `APB1ENR` for I²C), and in Module 3 the clock of each bus can be divided. A common surprise: at 72 MHz, APB1 must be divided by 2, so the peripherals on it see 36 MHz.

### Base address plus offset

Each peripheral owns a block of addresses, starting at its **base address**. Its registers sit at fixed **offsets** inside the block, given in the reference manual. For a GPIO port:

| Register | Offset | Port A (base 0x4001 0800) | Port B (base 0x4001 0C00) | Port C (base 0x4001 1000) |
|---|---|---|---|---|
| CRL | 0x00 | 0x4001 0800 | 0x4001 0C00 | 0x4001 1000 |
| CRH | 0x04 | 0x4001 0804 | 0x4001 0C04 | 0x4001 1004 |
| IDR | 0x08 | 0x4001 0808 | 0x4001 0C08 | 0x4001 1008 |
| ODR | 0x0C | 0x4001 080C | 0x4001 0C0C | 0x4001 100C |
| BSRR | 0x10 | 0x4001 0810 | 0x4001 0C10 | 0x4001 1010 |
| BRR | 0x14 | 0x4001 0814 | 0x4001 0C14 | 0x4001 1014 |

The three ports are identical blocks, 0x400 (1024) bytes apart. Learn a port once and you know all three: only the base changes. This pattern repeats everywhere: TIM2, TIM3 and TIM4 are the same block at three bases, and so are USART2 and USART3.

### Reading and writing an address in C

C reaches an address through a pointer. To write 0x2000 into address 0x4001 1014:

```c
*(volatile uint32_t *)0x40011014u = 1u << 13;
```

Read it from the inside out:

1. `0x40011014u` is just a number.
2. `(volatile uint32_t *)` tells the compiler: treat this number as the address of a 32-bit value.
3. The `*` in front means "the value at that address". Assigning to it is a write.

`volatile` is essential. It tells the compiler that this address may change by itself or may have side effects, so every read and write in your code must really happen, in order. Without it, the compiler may drop a write it thinks nobody reads, or read a status register only once and keep a stale copy.

To keep code readable, a `#define` hides the cast: `#define GPIOC_BRR (*(volatile uint32_t *)0x40011014u)`, then `GPIOC_BRR = 1u << 13;`. Lesson 0.3 shows how ST's header goes one step further with structures.

### The factory data in system memory

ST stores some facts about each chip in system memory before it leaves the factory:

| Address | Size | Content |
|---|---|---|
| 0x1FFF F7E0 | 16 bits | Flash size in KB: 64 (0x0040) on the C8 |
| 0x1FFF F7E8 | 96 bits | A unique ID, different on every chip: useful as a serial number |

A program can read them like any memory. Bootloaders use the flash size to know how much they may write; products use the unique ID to make a serial number or a default network address.

### Where your variables go

The compiler and the **linker** decide where each part of your program lands (lesson 0.4 covers the details):

| What | Where | Example |
|---|---|---|
| Machine code | Flash, from 0x0800 0000 | `main()` itself |
| Constants (`const`) | Flash | a table of 7-segment patterns |
| Variables with a start value | SRAM, start value copied from flash at reset | `uint32_t counter = 5;` |
| Variables without one | SRAM, cleared to 0 at reset | `uint32_t total;` |
| The stack | The top of SRAM, growing down from 0x2000 5000 | local variables, return addresses |

So `&counter`, the address of a global variable, is always somewhere between 0x2000 0000 and 0x2000 4FFF on this chip. The program in this lesson checks exactly that.

## The registers, explained

This program uses the same three registers as lesson 0.1, written as raw addresses, plus one read-only value from system memory.

### The addresses, worked out

| Name | Base | Offset | Address |
|---|---|---|---|
| RCC_APB2ENR | RCC 0x4002 1000 | 0x18 | **0x4002 1018** |
| GPIOC_CRH | GPIOC 0x4001 1000 | 0x04 | **0x4001 1004** |
| GPIOC_BSRR | GPIOC 0x4001 1000 | 0x10 | **0x4001 1010** |
| GPIOC_BRR | GPIOC 0x4001 1000 | 0x14 | **0x4001 1014** |
| F_SIZE | system memory | | **0x1FFF F7E0** |

### F_SIZE: the flash size

```bits
F_SIZE 16
15:0 F_SIZE = 0x0040 flash size in KB: 64
```

It is read-only: writing to it does nothing. It is 16 bits wide, so the program reads it through a `uint16_t` pointer.

## The code

```c
#include <stdint.h>

/* raw addresses from the memory map: no header file at all */
#define RCC_APB2ENR (*(volatile uint32_t *)0x40021018u)
#define GPIOC_CRH   (*(volatile uint32_t *)0x40011004u)
#define GPIOC_BSRR  (*(volatile uint32_t *)0x40011010u)
#define GPIOC_BRR   (*(volatile uint32_t *)0x40011014u)
#define F_SIZE      (*(volatile uint16_t *)0x1FFFF7E0u)   /* flash size in KB, written by ST */

uint32_t counter = 5;                       /* a variable with a start value: it lives in SRAM */

int main(void) {
    RCC_APB2ENR |= 1u << 4;                                  /* IOPCEN: port C gets its clock */
    GPIOC_CRH = (GPIOC_CRH & ~(0xFu << 20)) | (0x2u << 20);  /* PC13: push-pull output, 2 MHz */

    uint32_t where = (uint32_t)&counter;    /* the address of our variable */
    int in_sram = where >= 0x20000000u && where < 0x20005000u;

    if (F_SIZE == 64 && in_sram && counter == 5)
        GPIOC_BRR = 1u << 13;               /* everything as the map says: PC13 LOW, LED on */
    else
        GPIOC_BSRR = 1u << 13;              /* something is wrong: LED off */
    for (;;) { }
}
```

### Line by line

1. No `stm32f1.h` this time: the five `#define`s are the whole "header". Each turns an address into something you can assign to and read from.
2. `F_SIZE` uses `uint16_t` because the value is 16 bits wide.
3. `uint32_t counter = 5;` is a global variable with a start value. The start-up code copies the 5 into its SRAM home before `main()` runs.
4. `RCC_APB2ENR |= 1u << 4;` is a **read-modify-write**: read the address, set bit 4, write it back.
5. The CRH line is lesson 0.1's line with a raw address.
6. `(uint32_t)&counter` turns the variable's address into a number we can compare.
7. The `if` checks three facts. All true: LED on. Any false: LED off.

## Try it

[Open in simulator](/simulator/?lesson=stm32-blue-pill-0-2)

### Step by step

1. Press **Build**, then **Run**. The LED lights: the flash is 64 KB, and `counter` is in SRAM with its start value.
2. Open the **CPU Registers** tab and look at **SP**, the stack pointer: it starts at 0x2000 5000, the top of the 20 KB of SRAM, and moves down a little as functions run.
3. Look at **PC**, the program counter: it holds an address between 0x0800 0000 and 0x0800 FFFF. The CPU is reading its instructions from the flash.

### Experiments

- **A wrong address.** Change `GPIOC_BRR`'s address to 0x40010C14 (port B's BRR). Port B has no clock, so nothing happens. Then also set bit 3 (IOPBEN) in RCC_APB2ENR: now PB13 goes LOW, and PC13's LED stays dark. Same offset, different base.
- **An empty address.** Add `*(volatile uint32_t *)0x30000000u = 1;` before the `if`. Nothing lives there: the program stops with a fault, and the simulator shows the bad address.
- **Ask for 128.** Change the test to `F_SIZE == 128`. The LED stays off: this chip says 64.

## Mistakes the simulator catches

- **Forgetting `volatile`.** What you see: at `-Os` the program may behave differently from what you wrote, for example a register read only once in a wait loop. Why: without `volatile`, the compiler is allowed to remove "useless" accesses. Fix: every register pointer is `volatile`.
- **A typo in an address.** What you see: nothing happens, or the program stops with a fault. Why: the write went to another register or to empty space. Fix: compute base plus offset carefully, or use the header's names (lesson 0.3).
- **Reading a 16-bit value through a 32-bit pointer.** What you see: a number with junk in the upper half. Why: you also read the next two bytes. Fix: match the pointer type to the register width.
- **Writing to flash like RAM.** What you see: the value never changes. Why: flash is written through the flash interface, with a special procedure (lesson 14.1), not with an ordinary store. Fix: variables go in SRAM.

## Check yourself

1. Where does the flash start, and how big is the SRAM?
2. GPIOB's base is 0x4001 0C00. What is the address of GPIOB_ODR?
3. Is USART2 on APB1 or APB2? What about USART1?
4. Why is the stack pointer 0x2000 5000 at the start?
5. What does `volatile` promise in `*(volatile uint32_t *)0x40011014u`?
6. What happens if a program writes to an address where nothing lives?

### Answers

1. The flash starts at 0x0800 0000; the SRAM is 20 KB, from 0x2000 0000 to 0x2000 4FFF.
2. 0x4001 0C00 + 0x0C = 0x4001 0C0C.
3. USART2 is on APB1; USART1 is on APB2.
4. The stack grows downward, so it starts at the top of SRAM: 0x2000 0000 + 20 KB = 0x2000 5000.
5. That every read and write in the code really happens, in order, because the address can change by itself or has side effects.
6. The CPU stops with a fault (a bus fault, escalated to a HardFault), and the program goes no further.
