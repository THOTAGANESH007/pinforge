---
id: embedded-c-3-5
course: embedded-c
status: published
writer: PinForge team
circuit: led P1.18 green; led P1.19 red
test: run 250ms; expect high P1.18; expect low P1.19; run 500ms; expect low P1.18; expect high P1.19; mark; run 3100ms; expect period P1.18 1000ms 3%; expect period P1.19 1000ms 3%; expect toggles P1.19 >= 5
tested: 2026-12-22
seo_title: Embedded C lab - blink two LEDs on the LPC1768 with no header file
description: Lab for Module 3. Write every register yourself, from the LPC1768 user manual and the Cortex-M3 architecture manual - port 1's FIODIR, FIOSET and FIOCLR, and SysTick's CSR, RVR and CVR - and blink a green and a red LED in turn with no vendor header at all.
---
# Lab: blink with no header file

## What you will build

A green LED on P1.18 and a red LED on P1.19 that take turns, half a second each, forever. The program includes only `<stdint.h>`: no `lpc17xx.h`. Every register it uses, you define yourself, from the chip's manuals.

```text
time     0 ms   500 ms   1000 ms   1500 ms
green    ON     off      ON        off
red      off    ON       off       ON
```

When this works, you have proved to yourself that a chip header holds nothing but names for addresses.

### What you will learn

- How to look up a register's address for a GPIO port and for SysTick.
- Where the addresses come from: the chip's user manual and the core's architecture manual.
- How to write a small header of your own with `REG32()`.
- How an interrupt handler is connected by its name alone.
- How to check your work with the Logic Analyzer.

### Before you start

Lessons 3.2 (`REG32`) and 3.3 (`volatile`).

## In simple words

> The header file is a phone book: names on one side, addresses on the other. For this lab you throw the phone book away and look up the five numbers you need yourself.

You need two groups of registers:

| Group | Made by | Described in |
|---|---|---|
| GPIO port 1: FIO1DIR, FIO1SET, FIO1CLR | NXP, the chip maker | LPC1768 user manual (UM10360) |
| SysTick: CSR, RVR, CVR | Arm, the CPU core designer | ARMv7-M architecture reference manual |

SysTick is part of the Cortex-M3 core, so it is at the same address on every Cortex-M3 and Cortex-M4 chip, from any vendor. GPIO belongs to NXP's design, so its addresses are LPC17xx-specific.

### Words to know

| Word | Meaning |
|---|---|
| Vendor header | The file a chip maker gives you with every register's name |
| User manual | The chip maker's document of every peripheral and register |
| Architecture manual | Arm's document of the core: registers like SysTick and the NVIC |
| System Control Space | The block of core registers at 0xE000 E000 |
| Reload value | The number SysTick counts down from |

## How it works

### Plan: the five addresses

| Our name | Address | Source | What it does |
|---|---|---|---|
| `FIO1DIR` | 0x2009 C020 | UM10360, GPIO register map | 1 = output |
| `FIO1SET` | 0x2009 C038 | same | 1 = pin HIGH |
| `FIO1CLR` | 0x2009 C03C | same | 1 = pin LOW |
| `SYST_CSR` | 0xE000 E010 | ARMv7-M, SysTick | Control and status: enable, interrupt, clock |
| `SYST_RVR` | 0xE000 E014 | same | Reload value |
| `SYST_CVR` | 0xE000 E018 | same | Current value; writing clears it |

The header names these `LPC_GPIO1->FIODIR` and `SysTick->CTRL`, `SysTick->LOAD`, `SysTick->VAL`. Different names, same addresses.

### The steps, as a flowchart

```flow
@dir down
@caption Setup once, then swap the LEDs every 500 ms
s1[P1.18 and P1.19 outputs] -> s2[SysTick: reload 3999,\nclear, start with interrupt] -> g[green on, red off] -> w1[wait 500 ms] -> r[green off, red on] -> w2[wait 500 ms]
w2 -> g : forever
```

### Reading the manual's table: base plus offset

Manuals rarely print every address in full. They give a **base address** for a block and an **offset** for each register in it. SysTick's block starts at 0xE000 E010:

| Register | Offset | Address = base + offset |
|---|---|---|
| CSR | 0x0 | 0xE000 E010 |
| RVR | 0x4 | 0xE000 E014 |
| CVR | 0x8 | 0xE000 E018 |
| CALIB | 0xC | 0xE000 E01C (read-only, not needed here) |

Offsets go up by 4 because each register is 4 bytes wide. Adding them yourself, carefully, is most of the work of writing a header.

### SysTick without the header

The three SysTick lines from every earlier lesson become:

| Header version | Our version | Value |
|---|---|---|
| `SysTick->LOAD = 4000 - 1;` | `SYST_RVR = 4000 - 1;` | 1 ms at 4 MHz |
| `SysTick->VAL = 0;` | `SYST_CVR = 0;` | Start the count fresh |
| `SysTick->CTRL = 7;` | `SYST_CSR = 7;` | Enable, interrupt, CPU clock |

```bits
SYST_CSR
16 COUNTFLAG = read reached 0 since last read
2 CLKSOURCE = 1 the CPU clock
1 TICKINT = 1 interrupt at every reload
0 ENABLE = 1 counting
```

### How SysTick_Handler is found without a header

The interrupt handler is not registered anywhere in our code. The startup code's vector table already has a slot named `SysTick_Handler`, filled with a default that loops forever. When you write a function with exactly that name, the linker uses yours instead (the default is marked "weak"). So the name is the connection: spell it differently and the program hangs at the first tick.

### Where you will see this

Bring-up of a new chip, before the vendor's header exists; tiny chips where the vendor gives no header; boot code; and reviewing a header you do not trust. It is also how you check a suspicious line: look up the address yourself.

### On a real board

The program runs unchanged on a real LPC1768 board with LEDs on P1.18 and P1.19 (many boards have LEDs on port 1 or port 2; change the bit numbers to match). Without the vendor header, nothing tells you if an address is wrong, so the Logic Analyzer, or a real LED, is your check.

## The registers, explained

```bits
FIO1DIR / FIO1SET / FIO1CLR
19 P1.19 = red LED
18 P1.18 = green LED
```

| Register | Written | Effect |
|---|---|---|
| `FIO1DIR` | `\|= GREEN \| RED` | Both pins outputs, the rest unchanged |
| `FIO1SET` | `GREEN` or `RED` | That LED on |
| `FIO1CLR` | `RED` or `GREEN` | The other LED off |
| `SYST_RVR`, `SYST_CVR`, `SYST_CSR` | 3999, 0, 7 | A 1 ms interrupt |

## The code

Try to write it yourself first, with the steps in "Try it" below. Then compare with this solution.

```c
#include <stdint.h>                     /* the only include: no chip header */

#define REG32(addr)  (*(volatile uint32_t *)(addr))

/* GPIO port 1: LPC1768 user manual UM10360, GPIO register map */
#define FIO1DIR   REG32(0x2009C020)
#define FIO1SET   REG32(0x2009C038)
#define FIO1CLR   REG32(0x2009C03C)

/* SysTick: part of the Cortex-M3 core, ARMv7-M architecture manual */
#define SYST_CSR  REG32(0xE000E010)     /* control and status */
#define SYST_RVR  REG32(0xE000E014)     /* reload value */
#define SYST_CVR  REG32(0xE000E018)     /* current value */

#define GREEN (1u << 18)                /* P1.18 */
#define RED   (1u << 19)                /* P1.19 */

static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }    /* found by its name: the vector table has this slot */
static void delay_ms(uint32_t n) { uint32_t t = ms; while (ms - t < n); }

int main(void) {
    FIO1DIR |= GREEN | RED;             /* both LED pins outputs */

    SYST_RVR = 4000 - 1;                /* 4000 ticks of 4 MHz = 1 ms */
    SYST_CVR = 0;
    SYST_CSR = 7;                       /* CPU clock, interrupt, enable */

    for (;;) {
        FIO1SET = GREEN; FIO1CLR = RED;   /* green on, red off */
        delay_ms(500);
        FIO1CLR = GREEN; FIO1SET = RED;   /* green off, red on */
        delay_ms(500);
    }
}
```

### Line by line

1. Only `<stdint.h>` is included, for `uint32_t`.
2. `REG32()` turns an address into a volatile 32-bit register (lesson 3.2).
3. The six register names come from the two manuals, with a comment saying which.
4. `GREEN` and `RED` are masks for bits 18 and 19 of port 1.
5. `SysTick_Handler()` counts milliseconds. Its exact name connects it to the vector table.
6. In `main()`, both pins become outputs with one set idiom.
7. The three SysTick writes start a 1 ms interrupt.
8. The loop swaps the LEDs every 500 ms, each with one FIOSET and one FIOCLR write.

## Try it

[Open in simulator](/simulator/?lesson=embedded-c-3-5)

### Your task, step by step

1. Start a new `main.c` with only `#include <stdint.h>`.
2. Define `REG32()` and the three port-1 registers. Light the green LED and check it.
3. Add the red LED on P1.19.
4. Define the three SysTick registers and the handler. Blink the green LED alone first.
5. Make the two LEDs take turns.
6. Open **Signals ▾ > Logic Analyzer**: P1.18 and P1.19 both have a 1 s period, and are never HIGH at the same time.

### Experiments

- **Misspell the handler.** Rename it `Systick_Handler`. The LEDs freeze after the first tick: the real slot still holds the default endless loop. Open the debugger and Pause to see where the CPU is stuck.
- **Uneven turns.** Make green 300 ms and red 700 ms. The period stays 1 s; measure each LED's high time with the Logic Analyzer: 30 % and 70 % of the time.
- **Both at once.** Write the two LEDs in a single register write: `FIO1SET = GREEN | RED;`. One write can change many pins at the same instant.

## Mistakes the simulator catches

- **A wrong digit in an address.** What you see: an LED never lights, or the simulator stops with a fault at that address. Fix: compare each address with the manual's table, one digit at a time.
- **SYST_CVR not cleared.** What you see: the first millisecond may be a little short. Not a disaster here; in exact timing code it matters. Fix: write 0 to CVR before enabling.
- **A misspelled handler.** What you see: the program hangs at the first SysTick interrupt. Fix: `SysTick_Handler`, exactly, with that capitalisation.

## Check yourself

1. Why is SysTick at the same address on an LPC1768 and an STM32F103?
2. Which manual gives you the address of FIO1SET?
3. What three values do you write to SysTick for a 1 ms tick at 4 MHz, and to which registers?
4. How does the CPU find your `SysTick_Handler()` without any registration code?
5. What would `FIO1CLR = GREEN | RED;` do?

### Answers

1. SysTick is part of the Cortex-M3 core designed by Arm, which both chips use; Arm fixed its address.
2. The LPC1768 user manual (UM10360), in the GPIO chapter's register map.
3. RVR = 3999, CVR = 0, CSR = 7.
4. The startup code's vector table refers to a function called `SysTick_Handler`; the linker uses yours because it has that exact name.
5. Switch both LEDs off in one write.
