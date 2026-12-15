---
id: stm32-blue-pill-0-4
course: stm32-blue-pill
status: published
writer: PinForge team
test: run 20ms; expect low PC13; run 200ms; expect low PC13
tested: 2026-12-15
seo_title: STM32 start-up explained: vector table, reset handler and linker script
description: What the STM32F103 does between power-on and main(): BOOT pins, the vector table, the initial stack pointer, the reset handler that copies .data and clears .bss, and the linker script that places everything.
---
# From reset to main(): vector table and start-up code

## What you will build

A program that inspects its own start. Before lighting the LED, it reads the first two words of the flash, the **vector table**, and checks that they hold what this lesson says: the starting stack pointer and the address of the reset handler. It also checks that a variable with a start value really got it, and that a variable without one really is 0.

If all four facts hold, the LED lights. You will then understand every step from the moment the chip leaves reset to the first line of your `main()`, which is where most "my program does nothing" mysteries are solved.

### What you will learn

- What BOOT0 and BOOT1 choose, and why the flash also appears at address 0.
- What the vector table is, and why its first word is not code.
- What the reset handler does before `main()`: copy `.data`, clear `.bss`.
- How the linker script decides where code, constants and variables go.
- What `.text`, `.rodata`, `.data`, `.bss` and the stack are.
- Why an interrupt handler's name must be spelled exactly right.

### Before you start

Lessons 0.2 (the memory map) and 0.3 (registers in C).

## In simple words

> Before your `main()` runs, a few lines of start-up code prepare the memory: the CPU cannot do it alone, and your program would find its variables full of garbage.

When power arrives, the CPU knows almost nothing. It does not know where your program is, where the stack should be, or what your variables should contain. Arm solved the first two problems with a simple rule: **the first two words of memory tell the CPU where to start**.

Think of it as the first page of a book that says "put your bookmark on page 20480, and start reading at page 2". The CPU reads that first page, puts its stack pointer where it says, and jumps to the start address. From there, ordinary code takes over: the **reset handler**. It sets up the variables, then calls your `main()`.

The **linker** writes that first page. When your program is built, the linker gathers every piece of code and data and decides its address, following a small text file: the **linker script**.

### Words to know

| Word | Meaning |
|---|---|
| Reset | The state the chip starts from: at power-on, after the RESET button, or after a watchdog |
| Vector table | A table of addresses at the start of the program: the stack top, then one handler per exception |
| Stack pointer (SP) | The CPU register that marks the top of the stack |
| Reset handler | The first function that runs: it prepares memory and calls `main()` |
| Linker | The build tool that places code and data at their addresses |
| Linker script | The file that tells the linker where flash and RAM are and what goes where |
| `.text` | The machine code |
| `.data` | Variables with a start value |
| `.bss` | Variables without one (they start at 0) |

## How it works

### Step 0: the BOOT pins choose a memory

At reset the STM32F103 samples two pins, BOOT0 and BOOT1 (BOOT1 is PB2), set by the Blue Pill's yellow jumpers:

| BOOT1 | BOOT0 | Boots from | Used for |
|---|---|---|---|
| x | 0 | Main flash (0x0800 0000) | Running your program: the normal setting |
| 0 | 1 | System memory (0x1FFF F000) | ST's serial bootloader: programming over USART1 |
| 1 | 1 | SRAM (0x2000 0000) | Rare: debugging |

The chosen memory is also **aliased** at address 0x0000 0000: the same bytes appear at both addresses. That matters because the Cortex-M3 always reads its first two words from address 0. With BOOT0 at 0, address 0 shows the flash, so the CPU reads your vector table.

### Step 1: the CPU reads two words

```packet
@caption The start of the flash: the vector table. Each box is one 32-bit word
Initial SP | Reset_Handler | NMI_Handler | HardFault_Handler | ... | SysTick_Handler | WWDG_IRQHandler | ...
```

| Offset | Word | Content in this course's start-up code |
|---|---|---|
| 0x00 | Initial stack pointer | 0x2000 5000, the top of SRAM |
| 0x04 | Reset vector | the address of `Reset_Handler` (with bit 0 set: Thumb code) |
| 0x08 to 0x3C | Core exceptions | NMI, HardFault, MemManage, BusFault, UsageFault, SVC, PendSV, SysTick |
| 0x40 onwards | Interrupts | one word per peripheral interrupt: WWDG, PVD, ..., EXTI0, ..., USART1, ... |

The CPU loads word 0 into SP and word 1 into PC. That is all the hardware does. Everything else is software.

Notice that **word 0 is not code**: it is an address in RAM. A common beginner mistake when writing a vector table by hand is to put a function there.

Bit 0 of every handler address is 1. The Cortex-M3 only runs Thumb instructions, and an address with bit 0 set means "Thumb code". The C compiler and linker set it for you.

### Step 2: the reset handler prepares the memory

At this moment SRAM holds random values: it was never written since power-on. Your C program expects two things that are not true yet:

1. Global variables with a start value (`uint32_t speed = 7;`) contain that value.
2. Global variables without one (`uint32_t count;`) contain 0.

The C language promises both. Since SRAM forgets everything without power, the start values are stored in flash, and the reset handler copies them over. This course's start-up code does it in four lines:

```c
void Reset_Handler(void) {
    unsigned *s = &_etext, *d = &_sdata;
    while (d < &_edata) *d++ = *s++;             /* copy .data: start values from flash to SRAM */
    for (d = &_sbss; d < &_ebss;) *d++ = 0;      /* clear .bss: zeros */
    main();
    for (;;);                                    /* main() should never return; if it does, stay here */
}
```

The names `_etext`, `_sdata`, `_edata`, `_sbss` and `_ebss` are not variables. They are addresses invented by the linker: "where the code ends", "where .data starts in SRAM", and so on.

ST's own start-up code (`startup_stm32f103xb.s`, in assembly) also calls `SystemInit()` first, which sets up the clock. This course's start-up code does not: every program starts at 8 MHz on the HSI, and Module 3 sets the clock from your own code, so you see every step.

### Step 3: main()

Only now does `main()` run, with a stack, initialised variables, and the clock at 8 MHz. Every peripheral is still in its reset state, clock off.

```flow
@dir down
@caption From power-on to main()
p(Power on or RESET) -> b[BOOT pins sampled\nflash aliased at address 0] -> v[CPU reads word 0 into SP\nword 1 into PC] -> r[Reset_Handler: copy .data\nclear .bss] -> m(main)
```

### The linker script: who goes where

This course's linker script, `link.ld`, is short enough to read in full:

```c
MEMORY { FLASH (rx) : ORIGIN = 0x08000000, LENGTH = 64K
         RAM (rwx)  : ORIGIN = 0x20000000, LENGTH = 20K }
SECTIONS {
  .isr_vector : { KEEP(*(.isr_vector)) } > FLASH
  .text : { *(.text*) *(.rodata*) . = ALIGN(4); _etext = .; } > FLASH
  .data : AT(_etext) { _sdata = .; *(.data*) . = ALIGN(4); _edata = .; } > RAM
  .bss : { _sbss = .; *(.bss*) *(COMMON) . = ALIGN(4); _ebss = .; } > RAM
  _estack = ORIGIN(RAM) + LENGTH(RAM);
}
```

| Line | Means |
|---|---|
| `MEMORY` | The chip has 64 KB of flash at 0x0800 0000 and 20 KB of RAM at 0x2000 0000 |
| `.isr_vector` first | The vector table goes at the very start of the flash, where the CPU looks |
| `.text` | Then all code (`.text`) and constants (`.rodata`), in flash |
| `.data ... > RAM AT(_etext)` | Variables with start values live in RAM, but their start values are stored in flash right after the code: two addresses for one section |
| `.bss > RAM` | Zeroed variables, in RAM after `.data` |
| `_estack` | The stack top: the end of RAM, 0x2000 5000 |

The stack has no section of its own: it simply grows down from `_estack` into the free RAM above `.bss`. If it grows too far, it overwrites your variables. With 20 KB of RAM that takes a lot of recursion or a big local array, but it can happen.

### Handlers find their slots by name

The vector table lists every handler by name: `SysTick_Handler`, `EXTI0_IRQHandler`, `USART1_IRQHandler` and so on. The start-up code fills every slot with a **weak** default, `Default_Handler`, an endless loop. When you write a function with exactly the same name, the linker uses yours instead.

So the name is a contract. Spell it `Systick_Handler` and the linker sees a new, unrelated function; the real SysTick slot keeps the default, and the first SysTick interrupt freezes the program in `Default_Handler`.

### Where it all ends up: an example

For a program like this lesson's:

| Item | Section | Lives at |
|---|---|---|
| Vector table | `.isr_vector` | 0x0800 0000 |
| `main()`, `Reset_Handler` | `.text` | 0x0800 00EC and onwards |
| the text of a `const` table | `.rodata` | flash, after the code |
| `with_value = 7` | `.data` | 0x2000 0000 (its 7 is stored in flash at `_etext`) |
| `without_value` | `.bss` | 0x2000 0004 |
| the stack | | from 0x2000 5000 downwards |

## The registers, explained

This lesson reads memory rather than peripheral registers. The table it reads is at the start of the flash:

| Address | Value | Checked against |
|---|---|---|
| 0x0800 0000 | 0x2000 5000 | `&_estack`, from the linker script |
| 0x0800 0004 | address of `Reset_Handler` + 1 (Thumb) | `(uint32_t)Reset_Handler` (the compiler adds the + 1 too) |

The Cortex-M3 can move the table elsewhere with the **VTOR** register (Vector Table Offset Register, `SCB->VTOR` at 0xE000 ED08). Bootloaders use it so that the application's own table takes over. After reset VTOR is 0, so the table at address 0 (the flash alias) is used.

The LED part is lesson 0.3's, written with PinForge's `gpio_cfg()` helper.

## The code

```c
#include <stdint.h>
#include "stm32f1.h"

extern void Reset_Handler(void);          /* in the start-up code */
extern uint32_t _estack;                  /* from the linker script: the top of SRAM */

uint32_t with_value = 7;                  /* .data: the 7 is copied from flash at reset */
uint32_t without_value;                   /* .bss: cleared to 0 at reset */

int main(void) {
    const uint32_t *vectors = (const uint32_t *)0x08000000u;   /* the vector table */
    int ok = vectors[0] == (uint32_t)&_estack                     /* word 0: the starting stack pointer */
          && vectors[1] == (uint32_t)Reset_Handler                /* word 1: where the program starts */
          && with_value == 7                                      /* .data was copied */
          && without_value == 0;                                  /* .bss was cleared */

    RCC->APB2ENR |= RCC_APB2ENR_IOPCEN;
    gpio_cfg(GPIOC, 13, GPIO_OUT_PP_2MHZ);
    if (ok) GPIOC->BRR = 1u << 13;        /* all four facts hold: LED on */
    else GPIOC->BSRR = 1u << 13;          /* LED off */
    for (;;) { }
}
```

### Line by line

1. `extern void Reset_Handler(void);` declares the start-up code's function, so we can take its address.
2. `extern uint32_t _estack;` declares the linker's symbol. It is not really a variable: only its address means something, so the code uses `&_estack`.
3. `with_value` and `without_value` land in `.data` and `.bss`.
4. `vectors` points at the start of the flash and reads it as an array of 32-bit words.
5. The four comparisons check the stack top, the reset vector, the copy and the clear.
6. The last lines light the LED when everything holds.

## Try it

[Open in simulator](/simulator/?lesson=stm32-blue-pill-0-4)

### Step by step

1. Press **Build**. The Build Log ends with the sizes: `text` (code and constants, in flash), `data` (variables with start values: in RAM, with a copy of the start values in flash) and `bss` (zeroed variables, in RAM only).
2. Press **Run**. The LED lights.
3. Open the **CPU Registers** tab. SP starts at 0x2000 5000 and sits just below it while `main()` runs.

### Experiments

- **A bigger .data.** Add `uint32_t table[100] = {1};` (and use it somewhere so the compiler keeps it, for example `ok = ok && table[0] == 1;`). `data` in the Build Log grows by 400 bytes, and so does the total: the start values must be stored in flash.
- **A bigger .bss.** Change it to `uint32_t table[100];` (and `table[0] == 0`). Now `bss` grows instead: zeros are not stored in flash, the reset handler just writes them.
- **A wrong handler name.** Add `void Systick_Handler(void) { }` and start SysTick (`SysTick->LOAD = 7999; SysTick->CTRL = 7;`). The LED still lights, but the program then hangs in `Default_Handler`: the CPU Registers tab shows PC stuck in one place.

## Mistakes the simulator catches

- **BOOT0 at 1 on a real board.** What you see: your program never runs after a reset; the chip waits in ST's bootloader. Why: BOOT0 = 1 boots from system memory. Fix: BOOT0 jumper to 0, then reset.
- **A misspelled handler name.** What you see: the program freezes as soon as that interrupt fires. Why: the slot still holds `Default_Handler`, an endless loop. Fix: copy the exact name from the start-up code's table.
- **Expecting variables to keep their value through a reset.** What you see: a counter starts again at its start value after every reset. Why: the reset handler copies `.data` and clears `.bss` every time. Fix: for a value that must survive, use the backup registers (lesson 13.1).
- **A stack that runs into the variables.** What you see: variables change by themselves, or a HardFault. Why: a large local array or deep recursion pushed SP below `.bss`. Fix: make big arrays global or `static`.

## Check yourself

1. Which two words does the Cortex-M3 read at reset, and from which address?
2. With BOOT0 = 0, what appears at address 0x0000 0000?
3. Why is the first word of the vector table not the address of a function?
4. What does the reset handler do with `.data`, and with `.bss`?
5. Why does a variable with a start value take room in flash as well as in RAM?
6. You write `void USART1_IRQhandler(void)`. What happens when USART1 interrupts?

### Answers

1. Word 0 (into SP) and word 1 (into PC), from address 0x0000 0000.
2. The main flash, so the CPU reads the vector table at 0x0800 0000 through the alias.
3. It is the starting value of the stack pointer, an address in RAM.
4. It copies `.data`'s start values from flash into RAM, and writes zeros over `.bss`.
5. RAM forgets at power-off, so the start value must be stored in flash and copied into RAM at every reset.
6. The name does not match `USART1_IRQHandler` (capital H), so the default handler runs and the program freezes in its endless loop.
