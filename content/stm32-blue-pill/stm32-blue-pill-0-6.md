---
id: stm32-blue-pill-0-6
course: stm32-blue-pill
status: published
writer: PinForge team
test: run 10ms; mark; run 2000ms; expect toggles PC13 >= 8; expect period PC13 350ms 10%
tested: 2026-12-15
seo_title: Using the PinForge simulator with the STM32 Blue Pill
description: A tour of PinForge for the Blue Pill: choose the board, build with arm-none-eabi-gcc, run, watch pins in the Logic Analyzer, read the CPU Registers tab, use the Serial Monitor and wire parts, with a first blinking program.
---
# Using PinForge with the Blue Pill

## What you will build

The first blinking LED of the course: the Blue Pill's PC13 LED switches on and off about three times a second, timed by a simple counting loop. You will build it, run it, and then look at it with every tool PinForge offers: the Logic Analyzer, the CPU Registers tab, the Build Log and the chip's own warnings.

This lesson is a tour of the simulator. Everything in the course runs in it, so ten minutes here save hours later.

### What you will learn

- How to choose the Blue Pill and open a lesson's program in the simulator.
- What Build and Run do, and what the Build Log tells you.
- How to measure a pin's timing with the Logic Analyzer.
- How to read the CPU Registers tab: core registers and peripheral state.
- How to add and wire parts, and where the Serial Monitor is.
- What the chip model's warnings mean, and why they matter on a real board.

### Before you start

Lessons 0.1 to 0.3. You need nothing installed: PinForge runs in the browser and builds your code on its server with the same compiler as a real STM32 project.

## In simple words

> PinForge is a Blue Pill that lives in your browser: the same chip, the same registers, the same compiler, without a board or a cable.

When you press **Build**, your C file goes to a server that compiles it with **arm-none-eabi-gcc**, the free compiler used for real STM32 projects, and sends back the machine code. When you press **Run**, a model of the STM32F103 runs that machine code instruction by instruction, with its registers, its timers and its pins. The model follows ST's reference manual closely: when the real chip would ignore a write because a clock is off, so does the model.

On top of the chip sits a workbench: a drawing of the board with the parts you add, and measuring tools that a real lab would charge a lot for, such as an oscilloscope and a logic analyzer.

### Words to know

| Word | Meaning |
|---|---|
| Build | Compile your C code into machine code for the chip |
| Firmware | The machine code that runs on a microcontroller |
| Run / Stop | Start and stop the simulated chip |
| Logic Analyzer | A tool that records digital pins over time as square waves |
| Oscilloscope | A tool that draws voltages over time |
| Serial Monitor | A terminal that shows what the chip sends over its serial port |
| Busy-wait | A delay made by keeping the CPU busy counting |

## How it works

### The screen

| Area | What it is for |
|---|---|
| Top bar | Code, Split and Circuit views; **Build**, **Run**, **Stop**, **Debug**; the simulated time; the light and dark theme |
| Board menu | Chooses the board: **STM32 Blue Pill** for this course |
| Code | `main.c` (your program) and `diagram.json` (the circuit as text) |
| Circuit | The board and your parts, with wires; the **+** button adds parts |
| Bottom panel | Serial Monitor, CPU Registers, Logic Analyzer, Oscilloscope, I²C Monitor, Build Log |
| Status line | The chip and its clock (**STM32F103C8 · 8 MHz**), and the flash used out of 65 536 bytes |

Every lesson of this course has an **Open in simulator** button. It opens PinForge with the board chosen, the lesson's code in `main.c` and its circuit wired. You can change anything; nothing you do can break the lesson.

### Build: from C to machine code

Build sends `main.c` to the compiler with the course's start-up code and linker script (lesson 0.4), at optimisation level `-Os` (small code). The **Build Log** shows:

| Line | Means |
|---|---|
| warnings and errors | with the line number; a warning is often a real bug, so the course's programs have none |
| `Build OK: N bytes (text T, data D, bss B)` | the program's size: code and constants, start values, zeroed variables |

A Blue Pill has 64 KB of flash. A blink program takes a few hundred bytes.

### Run: the chip comes alive

Run resets the simulated chip and starts it: it reads the vector table, runs the reset handler, then your `main()`. The time in the top bar is **simulated time**: how long the program would have run on a real chip. On a fast computer it keeps up with real time; on a slow phone it may run slower, but every measurement uses simulated time, so 175 ms on the Logic Analyzer is 175 ms on a real board.

### A first blink with a counting loop

To blink, the program must wait between on and off. We have no timer yet (that is Module 4), so this lesson waits by counting:

```c
static void pause(void) { for (volatile uint32_t i = 0; i < 100000; i++) { } }
```

The CPU counts to 100 000 and does nothing else. Each round of the loop takes 14 clock cycles in this build (load `i`, compare, add one, store, branch, with the memory accesses that `volatile` forces), so the pause lasts:

`100 000 × 14 cycles / 8 000 000 cycles per second = 0.175 s`

On and off make one period of 350 ms: a bit less than three blinks per second.

Why `volatile` on `i`? Without it, the compiler sees a loop that changes nothing anyone reads, and removes it entirely: no pause at all. With `volatile`, every count must really happen.

A counting loop is a rough tool. Its time depends on the compiler, the optimisation level and the clock: at 72 MHz the same loop runs several times faster. Module 4 replaces it with SysTick, which counts real time.

### Measuring with the Logic Analyzer

The Logic Analyzer records every change of the pins you choose. For PC13 it shows a square wave, and measures for you:

| Measurement | Expected here |
|---|---|
| Width of a LOW part (LED on) | about 175 ms |
| Width of a HIGH part (LED off) | about 175 ms |
| Period | about 350 ms |
| Frequency | about 2.86 Hz |
| Duty cycle | about 50 % |

### The CPU Registers tab

It shows four things:

1. **The core**: R0 to R12, SP (the stack pointer, near 0x2000 5000), LR, PC (the instruction being run, in flash at 0x0800 xxxx), the flags, IPSR, PRIMASK and BASEPRI (Module 5), the clock speed and SysTick's state.
2. **The ports**: CRL, CRH, ODR and IDR of GPIOA, GPIOB and GPIOC in hexadecimal, with `(clock off)` after a port whose clock is off. Here GPIOC's CRH reads 0x4424 4444 (PC13 an output), and GPIOA and GPIOB are marked `(clock off)`.
3. **The clocks**: the RCC registers (CR, CFGR and the clock-enable registers), the bus clocks they give (HCLK, PCLK1, PCLK2, the timer clocks), the flash interface (ACR, SR, CR, OBR and WRPR, Module 14), a line for each timer whose clock is on (Module 3 and Module 6), a line for each ADC whose clock is on: CR1, CR2, SR, the last result in DR, the watchdog thresholds and SQR3 (Module 8), and a line for each USART whose clock is on: CR1, BRR, SR, CR2 and CR3 (Module 9).
4. **The NVIC**: which interrupts are enabled, pending and active (Module 5).

When a program does nothing, look here first: a port marked `(clock off)`, or a CRL / CRH nibble that is still 4, explains most "nothing happens" problems.

### Wiring parts

Press **+** in the Circuit view to add parts: LEDs, buttons, potentiometers, displays, sensors, motors. Click a pin, then another pin, to draw a wire; click empty space on the way to bend it. Hovering over a board pin shows its other functions (PA9: USART1_TX, TIM1_CH2). The lessons wire their circuits for you, but the labs ask you to change them.

### The chip model's warnings

The model watches for things a real chip would do badly or silently: 5 V on a pin that is not tolerant, too much current from a pin, a flash wait-state setting that is wrong for the clock, a register written in the wrong order, a bus fault with its address. Each appears as a short note in the Build Log or under the board, with the reason and usually the fix. On a real board none of these produce a message; the program just misbehaves. Read them: they are the fastest teacher in the course.

### Simulated, but honest

The simulator is built from ST's documents and checked against real boards wherever we could. When a real board and the simulator disagree, the board is right, and we fix the simulator. A few things a browser cannot do are left out (the USB port, for one), and the lessons say so when it matters.

## The registers, explained

The same registers as in lesson 0.3, plus the two writes that make the blink:

| Register | Write | Effect |
|---|---|---|
| `RCC->APB2ENR` | bit 4, IOPCEN | port C gets its clock |
| `GPIOC->CRH` | 0x2 in bits 23:20 (`gpio_cfg`) | PC13 is a push-pull output, 2 MHz |
| `GPIOC->BRR` | `1u << 13` | PC13 LOW: LED on |
| `GPIOC->BSRR` | `1u << 13` | PC13 HIGH: LED off |

```bits
GPIOC_BSRR
29 BR13 = 0 bits 31:16 drive pins LOW
13 BS13 = 1 bits 15:0 drive pins HIGH
```

BSRR has two halves: the lower 16 bits drive pins HIGH, the upper 16 drive them LOW. Lesson 1.4 explains why that is useful. Here we only use the lower half, and BRR for LOW.

## The code

```c
#include <stdint.h>
#include "stm32f1.h"

/* a rough wait: count to 100 000 (about 175 ms at 8 MHz in this build) */
static void pause(void) { for (volatile uint32_t i = 0; i < 100000; i++) { } }

int main(void) {
    RCC->APB2ENR |= RCC_APB2ENR_IOPCEN;        /* port C gets its clock */
    gpio_cfg(GPIOC, 13, GPIO_OUT_PP_2MHZ);      /* PC13: push-pull output, 2 MHz */
    for (;;) {
        GPIOC->BRR = 1u << 13;                  /* PC13 LOW: LED on */
        pause();
        GPIOC->BSRR = 1u << 13;                 /* PC13 HIGH: LED off */
        pause();
    }
}
```

### Line by line

1. `pause()` counts with a `volatile` variable, so the compiler keeps every count.
2. The two set-up lines give port C its clock and make PC13 an output.
3. The loop: LED on, wait, LED off, wait, forever.

## Try it

[Open in simulator](/simulator/?lesson=stm32-blue-pill-0-6)

### Step by step

1. Press **Build**. The Build Log ends with `Build OK` and the sizes.
2. Press **Run**. The LED blinks, a little less than three times a second.
3. Open the **Logic Analyzer**, add PC13, and measure: 175 ms LOW, 175 ms HIGH.
4. Open **CPU Registers** while it runs: PC jumps around a small range of flash addresses, mostly inside `pause()`.
5. Press **Stop**, change 100000 to 50000, Build and Run again: twice as fast.

### Experiments

- **Remove `volatile`.** Build and Run. The LED looks always on, dimly: the compiler removed the loop, and the pin now switches every few cycles. Zoom the Logic Analyzer in to see it.
- **Uneven times.** Give the "on" pause a count of 20 000 and the "off" pause 180 000 (make two functions). The LED flashes briefly: a duty cycle of 10 %.
- **Clock off.** Delete the RCC line. The LED never blinks, and the CPU Registers tab marks GPIOC `(clock off)`: every write to it was ignored.

## Mistakes the simulator catches

- **Forgetting Build after a change.** What you see: Run runs the old program; the status chip says "Source changed". Fix: Build, then Run.
- **A loop without `volatile`.** What you see: no visible delay. Why: the optimiser deleted a loop with no effect. Fix: `volatile` on the counter, or better, a timer (Module 4).
- **Expecting a counting loop to keep its time.** What you see: delays change when you change the clock or the compiler settings. Why: the loop counts cycles, not time. Fix: SysTick or a hardware timer.
- **Ignoring warnings.** What you see: a note under the board or in the Build Log. Why: the model found something a real chip would get wrong without telling you. Fix: read it; it names the register.

## Check yourself

1. What does the Build button do, and with which compiler?
2. Each round of `pause()` takes 14 cycles at 8 MHz. How long does counting to 40 000 take?
3. Why does `i` need `volatile`?
4. Where do you look first when a program does nothing?
5. Is the time shown by the simulator real time or simulated time?
6. Why is a counting loop a poor way to make an accurate delay?

### Answers

1. It compiles `main.c` with arm-none-eabi-gcc (at `-Os`), the same compiler used for real STM32 projects, and loads the machine code into the simulated chip.
2. 40 000 × 14 / 8 000 000 = 0.07 s = 70 ms.
3. Without it, the compiler removes a loop whose result nobody uses.
4. The CPU Registers tab (is the port's clock on? is the pin's nibble an output setting?), and the chip model's warnings.
5. Simulated time: what a real chip would take, whatever the speed of your computer.
6. Its length depends on the compiler, the optimisation and the clock speed, and an interrupt can stretch it.
