---
id: stm32-blue-pill-0-1
course: stm32-blue-pill
status: published
writer: PinForge team
test: run 20ms; expect low PC13; run 300ms; expect low PC13; expect reg 0x40011004 & 0xF00000 = 0x200000
tested: 2026-12-15
seo_title: The Blue Pill and the STM32F103C8T6, explained for beginners
description: What is on the STM32 Blue Pill board, what the name STM32F103C8T6 means, what the Cortex-M3 core and ST's peripherals do, and a first three-line program that lights the board's LED.
---
# The Blue Pill and the STM32F103

## What you will build

A first program for the Blue Pill that does one thing: it lights the small LED soldered on the board, the one next to the PC13 pin. It takes three lines of C.

Before the code, this lesson takes the board apart in words. You will learn what every component on the little blue board is for, what each letter of **STM32F103C8T6** means, which parts of the chip come from Arm and which from ST, and what the chip is doing in the first microsecond after you power it. Everything later in the course builds on this picture.

### What you will learn

- What a Blue Pill is and why it became the most popular cheap STM32 board.
- What the part number STM32F103C8T6 tells you, letter by letter.
- The difference between the Cortex-M3 core (Arm) and the peripherals (ST).
- What is on the board: crystals, regulator, LEDs, jumpers, connectors and pins.
- Which pins take 5 V and which do not, and how much current a pin may give.
- Why the board's LED lights when its pin is LOW.

### Before you start

Nothing. If voltage, current or binary numbers are new to you, lessons 0.2 to 0.5 of the LPC1768 course explain them from zero; everything there applies to this chip too.

## In simple words

> A microcontroller is a whole small computer on one chip: a processor, memory for the program, memory for the data, and many small helpers that talk to the outside world through pins.

The **Blue Pill** is a small blue circuit board, about the size of a stick of chewing gum, with such a microcontroller in the middle: the **STM32F103C8T6** made by STMicroelectronics (ST). Around the chip the board adds only what the chip needs to run: a 3.3 V regulator, two crystals, a reset button, two LEDs, a USB socket and two rows of pins.

It got its nickname from the colour and the shape, like a pill. Because it cost about the same as an Arduino Nano but ran four times faster with eight times the program memory, millions were sold to students and hobbyists.

Think of the chip as a small factory. The **core** is the manager: it reads the program one instruction at a time and decides what happens. The **peripherals** are the workshops: one makes timing pulses, one sends serial data, one measures voltages. The manager gives orders by writing numbers into the workshops' **registers**, which are like the switches and dials on each workshop's control panel. Most of this course is about those control panels.

### Words to know

| Word | Meaning |
|---|---|
| Microcontroller (MCU) | A computer on one chip: CPU, flash, RAM and peripherals |
| Core | The processor that runs the program; here Arm's Cortex-M3 |
| Peripheral | A hardware block on the chip with one job: GPIO, a timer, a UART, the ADC |
| Register | A memory address that is really a peripheral's control or status panel |
| Flash | Memory that keeps the program when the power is off |
| SRAM | Fast memory for variables; it forgets everything at power-off |
| GPIO | General-purpose input/output: a pin your program switches or reads |
| Crystal | A small quartz part that makes a very accurate clock frequency |
| 5 V tolerant | A pin that survives 5 V on it even though the chip runs at 3.3 V |

## How it works

### The name, letter by letter

ST's part numbers are not random. Read STM32F103C8T6 from left to right:

| Part | Means | For this chip |
|---|---|---|
| STM32 | ST's family of 32-bit Arm microcontrollers | 32-bit Arm |
| F | Foundation: general-purpose parts | general purpose |
| 1 | The series: F1 uses the Cortex-M3 core | Cortex-M3 |
| 03 | The line within the series: "performance line" | 72 MHz, USB, CAN |
| C | Number of pins | 48 pins |
| 8 | Flash size | 64 KB |
| T | Package | LQFP, a flat square package with legs on four sides |
| 6 | Temperature range | −40 °C to 85 °C |

So an STM32F103RBT6 is the same chip family in a 64-pin package with 128 KB of flash. Once you can read the code, a data sheet's first page tells you at a glance whether a part fits your project.

A side note you will meet on forums: many C8 chips really contain 128 KB of flash, because ST uses the same silicon for both sizes. Only 64 KB is tested and guaranteed, so this course never counts on the rest.

### Two companies in one chip

The **Cortex-M3** core is designed by Arm, a company that sells designs, not chips. ST buys the design, adds its own peripherals around it, and manufactures the chip. Many other companies do the same: NXP's LPC1768 has the very same core with completely different peripherals.

This split matters when you read documents:

| Comes from Arm (same on every Cortex-M3) | Comes from ST (special to the STM32F1) |
|---|---|
| The instruction set and the CPU registers | GPIO ports A, B and C |
| SysTick, the 24-bit system timer | RCC, the clock and reset controller |
| NVIC, the interrupt controller | Timers TIM1 to TIM4 |
| The fault handlers and the vector table | USART, SPI, I²C, ADC, DMA, RTC, watchdogs |
| Described in Arm's Cortex-M3 manuals | Described in ST's reference manual RM0008 |

When you learn SysTick on this board, you have also learned it for every other Cortex-M3 chip. When you learn the GPIO registers, they are ST's own design; another vendor's chip will be different.

### Inside the STM32F103C8T6

```flow
@caption The main blocks of the STM32F103C8T6 and the buses that join them
core[Cortex-M3 core\n72 MHz at most] -> bus{bus matrix}
bus -> flash[Flash\n64 KB: the program]
bus -> sram[SRAM\n20 KB: the variables]
bus -> ahb[AHB: DMA, RCC, flash interface]
ahb -> apb2[APB2, up to 72 MHz:\nGPIO A-C, ADC, TIM1, SPI1, USART1]
ahb -> apb1[APB1, up to 36 MHz:\nTIM2-4, USART2-3, I2C1-2, SPI2, USB, CAN]
```

| Feature | STM32F103C8T6 |
|---|---|
| Core | Arm Cortex-M3, Thumb-2 instructions, hardware divide, no floating-point unit |
| Speed | 8 MHz from the internal RC oscillator after reset, 72 MHz at most with the PLL |
| Memory | 64 KB flash, 20 KB SRAM |
| Pins | 48 in the package, 37 of them GPIO |
| Timers | TIM1 (advanced, for motors), TIM2, TIM3, TIM4, SysTick, two watchdogs, the RTC |
| Serial | 3 USART, 2 SPI, 2 I²C, USB full speed, CAN |
| Analog | Two 12-bit ADCs sharing 10 input pins; no DAC |
| Other | 7-channel DMA, CRC unit, 96-bit unique ID |
| Supply | 2.0 V to 3.6 V; the Blue Pill runs it at 3.3 V |

There is no DAC: a program cannot output a true analog voltage. Module 7 makes "almost analog" voltages with PWM instead.

### What is on the board

| Component | Job |
|---|---|
| STM32F103C8T6 | The microcontroller |
| 8 MHz crystal | An accurate clock (HSE) for the PLL; Module 3 uses it to reach 72 MHz |
| 32.768 kHz crystal | A clock for the real-time clock (LSE), on pins PC14 and PC15 |
| 3.3 V regulator | Turns the 5 V from USB into the chip's 3.3 V (a small 662K part, 6 V input at most) |
| Power LED | Lights when the board has power |
| PC13 LED | The one LED your program controls |
| RESET button | Restarts the chip |
| BOOT0 and BOOT1 jumpers | Choose where the chip starts: with both at 0, from your program in flash |
| Micro USB socket | Power, and the chip's USB on PA11 and PA12 |
| SWD header (4 pins) | 3.3 V, SWDIO (PA13), SWCLK (PA14), GND: where a programmer connects |
| Two rows of 20 pins | Every usable GPIO, plus 5 V, 3.3 V and GND |

### Why the LED lights when PC13 is LOW

On the Blue Pill the LED is wired from 3.3 V, through a resistor, to the PC13 pin. Current flows only when PC13 is at 0 V: then there are 3.3 V across the LED and its resistor, and it lights. When PC13 is HIGH, both ends of the LED are at 3.3 V and nothing flows.

```schematic
@caption The board's user LED: from 3.3 V through a resistor to PC13. PC13 LOW: current flows and the LED lights
vcc 6 1 "3.3 V"
wire 6 1 6 1.5
res 6 1.5 v "resistor"
led 6 3.5 v "PC13 LED"
wire 6 5.5 6 6
label 6 6.5 "PC13 (LOW = LED on)" c b
```

This is called **active-low**: LOW means on. The board is built this way for a good reason. The data sheet allows PC13, PC14 and PC15 to sink only about 3 mA and says they must not be used as a current source. Wired to 3.3 V, the LED makes PC13 sink current, the direction it can handle.

### Pins, voltages and currents

The chip runs at 3.3 V, so a HIGH output is about 3.3 V. Three rules keep a chip alive:

1. **Most pins are 5 V tolerant**, marked FT in the data sheet: they survive a 5 V input. **PA0 to PA7, PB0, PB1, PB5 and PC13 to PC15 are not.** Feed 5 V into PA0 and you may damage the chip. The simulator checks this and warns you.
2. **A pin should give or take at most about 8 mA** for clean logic levels, and 25 mA is the absolute limit. An LED with a 330 Ω resistor draws about 4 mA: fine.
3. **The whole chip should not carry more than 150 mA** through all its pins together.

### What happens at power-on

1. The supply reaches 3.3 V and the chip holds itself in reset for a moment until it is stable.
2. The internal **HSI** RC oscillator starts at 8 MHz. Every program starts at 8 MHz; the crystal is off until your code turns it on.
3. With BOOT0 at 0, the chip reads the first two words of the flash: the starting stack pointer and the address of the reset handler (lesson 0.4).
4. The reset handler copies your variables' starting values into SRAM and calls `main()`.
5. Every peripheral sits switched off, with its clock stopped. Your program wakes up the ones it needs, one by one.

That last point is the first thing every STM32 program does, and lesson 1.1 is all about it.

### A word about clones

Cheap boards sometimes carry a copy of the chip: GD32F103, CS32F103, CKS32F103, or chips with the STM32 logo that are not ST's. Most code runs on them, but some details differ (start-up times, flash speed, ADC behaviour). This course follows ST's reference manual and the genuine chip; when your board misbehaves in a strange way, check the marking on the chip.

## The registers, explained

This lesson's program touches three registers. Lessons 1.1 to 1.4 explain each one in full; here is what they do in short.

### RCC_APB2ENR: switch on port C's clock

```bits
RCC_APB2ENR
4 IOPCEN = 1 port C gets its clock
```

| Address | Reset | We write | Why |
|---|---|---|---|
| 0x4002 1018 | 0 (everything off) | bit 4 to 1, with `\|=` | A port without its clock ignores every write |

### GPIOC_CRH: make PC13 an output

Each pin of a port has four configuration bits. Pins 8 to 15 live in CRH; PC13's four bits are bits 23 to 20.

```bits
GPIOC_CRH
23:22 CNF13 = 00 general-purpose push-pull
21:20 MODE13 = 10 output, 2 MHz
```

| Address | Reset | We write | Why |
|---|---|---|---|
| 0x4001 1004 | 0x4444 4444 (every pin a floating input) | 0x2 into bits 23:20 | PC13 becomes an output; 2 MHz is the speed the data sheet allows for PC13 |

### GPIOC_BRR: drive PC13 LOW

```bits
GPIOC_BRR
13 BR13 = 1 PC13 goes LOW
```

Writing 1 to a bit of BRR drives that pin LOW; writing 0 changes nothing. On this board LOW means the LED is on.

## The code

```c
#include <stdint.h>
#include "stm32f1.h"

int main(void) {
    RCC->APB2ENR |= RCC_APB2ENR_IOPCEN;                          /* port C gets its clock */
    GPIOC->CRH = (GPIOC->CRH & ~(0xFu << 20)) | (0x2u << 20);    /* PC13: push-pull output, 2 MHz */
    GPIOC->BRR = 1u << 13;                                       /* PC13 LOW: the board's LED lights */
    for (;;) { }                                                 /* nothing more to do, forever */
}
```

### Line by line

1. `#include <stdint.h>` gives exact-size types such as `uint32_t`.
2. `#include "stm32f1.h"` gives the register names: `RCC`, `GPIOC` and the bit names such as `RCC_APB2ENR_IOPCEN`. Lesson 0.3 shows what is inside.
3. `RCC->APB2ENR |= RCC_APB2ENR_IOPCEN;` sets bit 4 and keeps all the others. Port C now has a clock.
4. The CRH line clears PC13's four bits with `& ~(0xFu << 20)`, then puts 0x2 there with `| (0x2u << 20)`. The other seven pins of CRH keep their settings.
5. `GPIOC->BRR = 1u << 13;` drives PC13 LOW. The LED lights.
6. `for (;;) { }` keeps the program alive. A microcontroller program must never leave `main()`: there is no operating system to return to.

## Try it

[Open in simulator](/simulator/?lesson=stm32-blue-pill-0-1)

### Step by step

1. Press **Build**, then **Run**. The small LED on the drawn board, next to PC13, lights up.
2. Look at the status line at the bottom of the page: **STM32F103C8 · 8 MHz**. Open the **CPU Registers** tab: it also says `clock 8 MHz`. The chip runs from its 8 MHz internal oscillator, as after every reset.
3. Hover over the pins of the board. Each label shows the pin's other jobs: PA9, for example, is also USART1's TX and a TIM1 channel.

### Experiments

- **Turn it off.** Replace `BRR` with `BSRR` (the same `1u << 13`). PC13 goes HIGH and the LED stays dark: active-low.
- **Forget the clock.** Delete the RCC line. The LED never lights. Every write to port C is ignored while its clock is off. You will meet this mistake often.
- **The wrong four bits.** Shift by 16 instead of 20. You configured PC12, which the Blue Pill does not even bring out, and PC13 stays an input.

## Mistakes the simulator catches

- **No clock for the port.** What you see: nothing happens at all, and the CPU Registers tab shows GPIOC with `(clock off)`. Why: every STM32 peripheral starts with its clock off and ignores writes. Fix: set the port's bit in `RCC->APB2ENR` first.
- **Expecting HIGH to mean on.** What you see: the LED does the opposite of what you planned. Why: the board's LED is active-low. Fix: LOW (BRR) for on, HIGH (BSRR) for off.
- **Writing `GPIOC->CRH = 0x2u << 20;`.** What you see: other pins of port C stop working in a bigger program. Why: the plain `=` turned PC8 to PC15 into analog inputs (configuration 0). Fix: clear and set only your four bits.
- **5 V on a pin that is not tolerant.** What you see: the simulator warns that the pin is damaged. Why: PA0 to PA7, PB0, PB1, PB5 and PC13 to PC15 take 3.6 V at most. Fix: use a 5 V tolerant pin or a level shifter.

## Check yourself

1. What do the letters C and 8 in STM32F103C8T6 mean?
2. Which company designed the Cortex-M3 core, and which designed the GPIO ports?
3. At what clock speed does every program start, and from which oscillator?
4. Why is the Blue Pill's LED wired so that it lights when PC13 is LOW?
5. Is PA3 5 V tolerant? Is PA9?
6. Why must `main()` never return?

### Answers

1. C: the package has 48 pins. 8: 64 KB of flash.
2. Arm designed the core; ST designed the GPIO ports and the other peripherals.
3. At 8 MHz, from the internal HSI RC oscillator.
4. PC13 may only sink a little current and must not be a current source, so the LED is fed from 3.3 V and PC13 pulls its other end LOW.
5. PA3 is not (PA0 to PA7 are not 5 V tolerant). PA9 is.
6. There is nothing to return to: no operating system. The program must keep running for as long as the chip has power.
