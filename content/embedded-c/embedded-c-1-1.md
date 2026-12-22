---
id: embedded-c-1-1
course: embedded-c
status: published
writer: PinForge team
circuit: led P1.18 green
test: run 30ms; expect high P1.18; run 500ms; expect low P1.18; mark; run 4100ms; expect period P1.18 1000ms 3%; expect toggles P1.18 >= 7
tested: 2026-12-22
seo_title: What is different about C on a microcontroller (no OS, main never returns)
description: The same C language, a very different place to run it. No operating system, no screen, a program that never ends, code that starts before main(), and hardware you reach through registers. With a first program on the LPC1768.
---
# What is different about C on a microcontroller

## What you will build

A first embedded C program: a green LED on P1.18 that blinks once a second, forever. It is short on purpose. Every line is there because a microcontroller has no operating system to do the work for us, and this lesson is about exactly that difference.

### What you will learn

- What a microcontroller program has that a PC program does not, and what it lacks.
- Why `main()` must never return, and what happens if it does.
- What runs before `main()`: the startup code and the vector table.
- How a program "talks" without a screen: pins, LEDs and the serial port.
- How much memory you have, and why it changes how you write C.

### Before you start

Basic C: variables, `if`, loops, functions and arrays. Module 0 teaches all of them from zero; if you already know them from C on a PC, start here.

## In simple words

> On a PC, your program is a guest: the operating system starts it, gives it a screen, files and memory, and cleans up when it ends. On a microcontroller, your program is the only thing there. Nobody starts it, nobody cleans up, and it never ends.

The C language is the same: the same `if`, `for`, functions and variables. What changes is the world around it:

| On a PC | On a microcontroller |
|---|---|
| Windows or Linux starts your program | The chip starts it at power-on, by itself |
| `printf()` shows text on a screen | There is no screen: you light an LED or send text out of a pin |
| The program ends and you go back to the desktop | The program runs until the power goes off |
| Gigabytes of RAM | 64 KB of RAM on the LPC1768, often much less |
| Files, keyboard, network, all through the OS | Pins and peripherals, through their registers |

Think of a PC program as a passenger on a train: the railway does the driving. A microcontroller program is the driver: if it stops, the train stops.

### Words to know

| Word | Meaning |
|---|---|
| Microcontroller | A whole small computer on one chip: CPU, flash, RAM and peripherals |
| Operating system (OS) | The software that runs other programs on a PC (Windows, Linux) |
| Bare metal | A program that runs on the chip with no OS underneath |
| Firmware | The program stored in a microcontroller's flash memory |
| Peripheral | A hardware block inside the chip: GPIO, timers, UART, ADC |
| Register | A memory address that controls a peripheral (lesson 3.2) |
| Startup code | The code that runs between power-on and `main()` |

## How it works

### Power on: who runs first?

When the LPC1768 gets power, there is no menu and no loader. The CPU does exactly this:

```flow
@dir right
@caption From power-on to your loop: the chip and the startup code do everything before main()
pwr(power on) -> vt[read the vector table\nat address 0] -> sc[startup code:\nset up RAM] -> m[main(): setup] -> loop[the main loop\nforever]
loop -> loop : repeat
```

1. It reads two numbers from the very start of flash: the starting value of the stack pointer, and the address of the **reset handler**. This list of addresses is the **vector table**.
2. It jumps to the reset handler, which is the **startup code**. In PinForge it comes from a file the build adds for you.
3. The startup code prepares RAM: it copies the starting values of your global variables from flash into RAM, and fills every other global with 0 (lesson 1.2 shows this).
4. It calls `main()`.

So `main()` is not the first code that runs; it is the first code **you** wrote that runs.

### Why main() never returns

On a PC, `return 0;` at the end of `main()` hands control back to the OS. On a microcontroller there is nothing to return to. If `main()` does return, the startup code catches it in an endless empty loop: the chip sits there doing nothing, and from outside it looks frozen.

That is why every embedded program has the same shape:

```c
int main(void) {
    /* setup: runs once */
    for (;;) {
        /* the main loop: runs until the power goes off */
    }
}
```

`for (;;)` and `while (1)` mean the same thing: loop forever. You will see both.

### No screen, so how does it talk?

The program's only way out is through its pins:

| Way | What you see | Used in this course |
|---|---|---|
| An LED on a pin | On or off, blinking patterns | From this lesson |
| The serial port (UART) | Text in the Serial Monitor | From lesson 1.4 |
| The Logic Analyzer and oscilloscope | Pins over time | In every lesson |

In PinForge, the Serial Monitor plays the role of the screen. On a real board, the same text goes over a USB-to-serial cable to a terminal on your PC.

### Small memory changes how you write C

| Memory | LPC1768 | A typical PC |
|---|---|---|
| Flash (the program) | 512 KB | Hundreds of GB of disk |
| RAM (variables) | 64 KB | 8 to 32 GB |

64 KB of RAM is about the size of a short email with a picture. A `float buf[20000];` that a PC would not even notice does not fit. So embedded C uses exact-size types (lesson 1.3), keeps tables in flash (lesson 3.4) and avoids memory that grows at run time, such as `malloc()`.

### Hardware through registers

A PC program reaches hardware through the OS. Here, you write to it directly: each peripheral is controlled by **registers**, special memory addresses. Writing a 1 to the right bit of the right address makes a pin go HIGH. The whole of Module 3 is about how C does that; for now, `LPC_GPIO1->FIOSET` is "the register that sets port 1 pins HIGH".

### Where you will see this

Every product with a microcontroller runs like this: a washing machine, a smart meter, a car's window controller. None of them has an OS, all of them start at power-on, and none of them ever "exits".

### On a real board

The same program, built for a real LPC1768 board, blinks a real LED: the build makes a binary file, and a programmer writes it into flash. Nothing in the C changes. That is the point of this course: the C you learn here is the C of real firmware.

## The registers, explained

You will meet registers properly in Module 3. This program uses four:

| Register | What it does here |
|---|---|
| `LPC_GPIO1->FIODIR` | Bit 18 = 1 makes P1.18 an output |
| `LPC_GPIO1->FIOSET` | Writing bit 18 makes P1.18 HIGH: the LED is on |
| `LPC_GPIO1->FIOCLR` | Writing bit 18 makes P1.18 LOW: the LED is off |
| `SysTick` | The core's timer, set to tick every millisecond |

`1u << 18` is a number with only bit 18 set. Module 2 explains it.

## The code

```c
#include <stdint.h>
#include "lpc17xx.h"

#define LED (1u << 18)                 /* the LED is on P1.18 */

/* a millisecond tick (lesson 6.1 explains how this works) */
static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }
static void delay_ms(uint32_t n) { uint32_t t = ms; while (ms - t < n); }

uint32_t blinks;                       /* a global: the startup code sets it to 0 */

int main(void) {
    /* setup: runs once */
    LPC_GPIO1->FIODIR |= LED;          /* P1.18 is an output */
    SysTick->LOAD = 4000 - 1;          /* 1 ms at the 4 MHz clock after reset */
    SysTick->VAL = 0;
    SysTick->CTRL = 7;

    /* the main loop: runs until the power goes off */
    for (;;) {
        LPC_GPIO1->FIOSET = LED;       /* LED on */
        delay_ms(500);
        LPC_GPIO1->FIOCLR = LED;       /* LED off */
        delay_ms(500);
        blinks++;
    }
    /* never reached: there is nothing to return to */
}
```

### Line by line

1. `#include <stdint.h>` gives the exact-size types such as `uint32_t` (lesson 1.3).
2. `#include "lpc17xx.h"` gives the names of the chip's registers, such as `LPC_GPIO1`.
3. `#define LED (1u << 18)` gives bit 18 a name, so the code says what it means.
4. The three lines with `ms` make a millisecond clock and a `delay_ms()` that waits on it. Use them as they are for now; lesson 6.1 takes them apart.
5. `uint32_t blinks;` is a global variable. Nobody writes `= 0`, yet it starts at 0: the startup code clears every such global before `main()`.
6. The setup makes P1.18 an output and starts the 1 ms tick.
7. The loop switches the LED on, waits, switches it off, waits, counts, and repeats forever.
8. There is no `return`: the loop never ends.

## Try it

[Open in simulator](/simulator/?lesson=embedded-c-1-1)

### Step by step

1. Build and Run. The green LED blinks once a second.
2. Open **Signals ▾ > Logic Analyzer**: P1.18 is HIGH for 500 ms and LOW for 500 ms, 1.00 Hz, high 50 % of the time.
3. Look at the Build Log: the size of the program in flash. A few hundred bytes for the whole thing, startup code included.

### Experiments

- **Let main() return.** Replace `for (;;) { ... }` with the loop's body once, then `return 0;`. The LED switches once and then never again: the chip has fallen into the startup code's endless loop.
- **Faster.** Make both waits 100 ms. Five blinks a second.
- **Count them.** Open the debugger (Debug, then Continue) and add `blinks` to a Watch window: it goes up by one each second.

## Mistakes the simulator catches

- **Forgetting FIODIR.** What you see: the LED never lights, though FIOSET is written. Why: P1.18 is still an input after reset, so it does not drive anything. Fix: the FIODIR line first.
- **Returning from main().** What you see: the program does its setup and stops. Why: nothing calls `main()` again. Fix: an endless loop at the end of every embedded `main()`.
- **A loop with no wait.** What you see: the LED looks dimly lit instead of blinking. Why: without `delay_ms()` it switches about a million times a second. Fix: always pace the loop.

## Check yourself

1. What runs before `main()` on a microcontroller?
2. Why must the main loop never end?
3. The program has no screen. Name two ways it can show what it is doing.
4. A global `uint32_t count;` has no `= 0`. What value does it start with, and who set it?
5. Why is `float big[20000];` a problem on the LPC1768?

### Answers

1. The CPU reads the vector table, then runs the startup code, which prepares RAM and calls `main()`.
2. There is no operating system to return to; the device must keep working while it has power.
3. Any two of: an LED on a pin, text over the serial port (UART), signals seen on a logic analyzer or an oscilloscope.
4. 0: the startup code fills all globals without a starting value with zeros before `main()`.
5. It needs 80 000 bytes (4 bytes each), more than the chip's 64 KB of RAM.
