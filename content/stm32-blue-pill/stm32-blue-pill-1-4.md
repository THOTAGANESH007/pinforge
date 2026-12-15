---
id: stm32-blue-pill-1-4
course: stm32-blue-pill
status: published
writer: PinForge team
circuit: led PB12 green; led PB13 red
test: run 20ms; expect high PB12; expect low PB13; run 250ms; expect low PB12; expect high PB13; mark; run 3200ms; expect period PB12 500ms 3%; expect period PB13 500ms 3%; expect period PC13 1000ms 3%
tested: 2026-12-15
seo_title: STM32 GPIO outputs: ODR, BSRR and BRR, and why atomic writes matter
description: Three ways to change STM32F103 output pins: the output data register ODR, the bit set/reset register BSRR and BRR. Read-modify-write races with interrupts, setting and clearing pins in one write, and two LEDs that swap at the same instant.
---
# ODR, BSRR and BRR

## What you will build

A green and a red LED on PB12 and PB13 that take turns, four times a second, switching at exactly the same instant. At the same time, the board's PC13 LED blinks at its own pace, driven from inside the SysTick interrupt.

Three pieces of code change pins on two ports, one of them from an interrupt, and none of them can disturb the others. The tool that makes that safe is BSRR, the "bit set/reset register". By the end you will know when to use ODR, BSRR and BRR, and why the choice matters.

### What you will learn

- What ODR holds, and how it relates to the pin.
- What read-modify-write is, and how an interrupt can break it.
- How BSRR sets and clears pins in a single write, and what happens if you ask for both.
- What BRR adds, and how to toggle a pin safely.
- How to switch one pin on and another off at the very same moment.
- How to set an output's level before the pin starts driving.

### Before you start

Lesson 1.3 (the blink and SysTick) and lesson 0.3 (the four bit operations).

## In simple words

> ODR is the list of what every output pin of a port should show. BSRR and BRR are notes that say "change only these pins".

Each port has a 16-bit **output data register**, ODR: one bit per pin, 1 for HIGH, 0 for LOW. An output pin simply shows its ODR bit. To change one pin with ODR, a program must read the whole register, change one bit, and write all 16 back.

That is like editing a shared shopping list by copying it, crossing out one item, and putting your copy back in place of the original. If somebody else added an item while you were copying, your copy erases it.

BSRR and BRR avoid copying altogether. They are not lists, they are instructions: "set pin 12", "reset pin 13". The hardware changes exactly those pins and leaves the rest alone. Nothing can be lost, because nothing is copied.

### Words to know

| Word | Meaning |
|---|---|
| ODR | Output data register: the level every output pin of the port drives |
| BSRR | Bit set/reset register: writing 1s sets or resets the chosen pins |
| BRR | Bit reset register: writing 1s resets (drives LOW) the chosen pins |
| Read-modify-write | Read a register, change some bits, write it back: three steps |
| Atomic | Done in one step that nothing can interrupt halfway |
| Race condition | A bug that depends on the exact timing of two pieces of code |

## How it works

### ODR: what the pins drive

For a pin set up as a general-purpose output, the pin's level is its ODR bit. Writing `GPIOB->ODR = 0x1000;` drives PB12 HIGH and **every other pin of port B LOW**, because a plain write sets all 16 bits. To change only PB12, a program has to keep the others:

```c
GPIOB->ODR |= 1u << 12;      /* PB12 HIGH, others kept */
```

That one line is three steps for the CPU:

1. **Read** ODR into a CPU register.
2. **Modify** it: OR in bit 12.
3. **Write** it back.

### How an interrupt breaks read-modify-write

Interrupts can arrive between any two instructions. Suppose the main loop sets PB12 with `ODR |=`, and an interrupt handler toggles PB13 with `ODR ^=`:

```timeline
@scale 0 6
@caption A race on ODR: the interrupt's change to PB13 is lost
Main loop: 0-1 "read ODR (PB13 = 0)" a, 4-5 "write back: PB12 = 1, PB13 = 0" r
Interrupt: 2-3 "ODR ^= PB13: PB13 = 1" b
^ 1.5 "interrupt arrives"
^ 5 "PB13 is 0 again"
```

1. Main reads ODR: PB13 is 0.
2. The interrupt arrives, toggles PB13 to 1, and returns.
3. Main finishes its change on the **old** copy (PB13 = 0) and writes it back.

PB13 is 0 again: the interrupt's work silently vanished. This bug appears maybe once in a million loops, so it survives testing and shows up in the field. It is a classic **race condition**.

### BSRR: set and reset in one write

BSRR is 32 bits, in two halves:

| Bits | Name | Writing 1 | Writing 0 |
|---|---|---|---|
| 15:0 | BS0 to BS15 (set) | drives that pin HIGH | nothing |
| 31:16 | BR0 to BR15 (reset) | drives that pin LOW | nothing |

```c
GPIOB->BSRR = 1u << 12;            /* PB12 HIGH, nothing else touched */
GPIOB->BSRR = 1u << (13 + 16);     /* PB13 LOW, nothing else touched */
```

It is one write, with no read: **atomic**. An interrupt can arrive before or after it, never in the middle, and it cannot undo anybody else's change, because it only names the pins it changes. If a program writes 1 to both BS12 and BR12, set wins: the pin goes HIGH.

The best part: one write can set some pins and reset others **at the same instant**:

```c
GPIOB->BSRR = (1u << 12) | (1u << (13 + 16));   /* PB12 HIGH and PB13 LOW, together */
```

With two separate writes there would be a short moment with both LEDs on (or both off). For LEDs nobody notices. For an H-bridge driving a motor, both switches on at once is a short circuit. BSRR removes that moment.

### BRR: the reset half on its own

BRR is BSRR's upper half moved down to bits 15:0: writing 1 to bit 13 drives PB13 LOW. `GPIOB->BRR = 1u << 13;` and `GPIOB->BSRR = 1u << 29;` do the same thing. BRR just saves you the "+ 16". Newer STM32 families dropped BRR (they only have BSRR), so code that must be portable uses BSRR for both.

### Toggling safely

`GPIOC->ODR ^= 1u << 13;` toggles PC13, but it is a read-modify-write. A safe toggle reads ODR once and then uses BSRR:

```c
GPIOC->BSRR = (GPIOC->ODR & (1u << 13)) ? 1u << (13 + 16) : 1u << 13;
```

It still reads ODR, but the write changes only PC13: if another pin changed in between, its new level is kept. When only one piece of code ever touches a port, `ODR ^=` is fine and shorter.

### Which one when

| Situation | Use |
|---|---|
| Set or clear one pin | BSRR (or BRR) |
| Change several pins together, some up and some down | one BSRR write |
| Write a whole 8- or 16-bit value to a port you own completely | ODR |
| Toggle, when interrupts also touch the port | read ODR, write BSRR |
| Read back what an output was told to drive | ODR (IDR gives the real pin level) |

### Choosing the level before the pin drives

When a pin becomes an output, it drives its ODR bit at once. ODR resets to 0, so a freshly configured output starts LOW. For a relay or a motor driver that may be the wrong state for a moment. Write the level first, then configure:

```c
GPIOB->BSRR = 1u << 12;                   /* the level PB12 will start with: HIGH */
gpio_cfg(GPIOB, 12, GPIO_OUT_PP_2MHZ);    /* now it drives, already HIGH */
```

This works because ODR exists and can be written while the pin is still an input.

## The registers, explained

### GPIOx_ODR

```bits
GPIOx_ODR
15:0 ODR = rw one bit per pin: 1 HIGH, 0 LOW
```

| Offset | Reset | Access |
|---|---|---|
| 0x0C | 0x0000 0000 | rw: read gives the last value written |

For an input with a pull (nibble 0x8), the same bit chooses pull-up (1) or pull-down (0): lesson 2.2.

### GPIOx_BSRR

```bits
GPIOx_BSRR
29 BR13 = 1 PB13 LOW
12 BS12 = 1 PB12 HIGH
```

| Offset | Reset | Access |
|---|---|---|
| 0x10 | 0x0000 0000 | w: reading gives 0 |

### GPIOx_BRR

```bits
GPIOx_BRR
13 BR13 = 1 PB13 LOW
```

| Offset | Reset | Access |
|---|---|---|
| 0x14 | 0x0000 0000 | w |

## The code

```c
#include <stdint.h>
#include "stm32f1.h"

#define GREEN (1u << 12)   /* PB12 */
#define RED   (1u << 13)   /* PB13 */

static volatile uint32_t ms;
void SysTick_Handler(void) {
    ms++;
    if (ms % 500 == 0)                                             /* every 500 ms: toggle PC13, safely */
        GPIOC->BSRR = (GPIOC->ODR & (1u << 13)) ? 1u << (13 + 16) : 1u << 13;
}
static void delay_ms(uint32_t n) { uint32_t t = ms; while (ms - t < n); }

int main(void) {
    RCC->APB2ENR |= RCC_APB2ENR_IOPBEN | RCC_APB2ENR_IOPCEN;

    GPIOB->BSRR = GREEN | (RED << 16);           /* levels first: green HIGH, red LOW */
    gpio_cfg(GPIOB, 12, GPIO_OUT_PP_2MHZ);       /* then the pins start driving */
    gpio_cfg(GPIOB, 13, GPIO_OUT_PP_2MHZ);
    gpio_cfg(GPIOC, 13, GPIO_OUT_PP_2MHZ);

    SysTick->LOAD = 8000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;   /* 1 ms */

    for (;;) {
        delay_ms(250);
        GPIOB->BSRR = RED | (GREEN << 16);       /* red on, green off: one write, the same instant */
        delay_ms(250);
        GPIOB->BSRR = GREEN | (RED << 16);       /* green on, red off */
    }
}
```

### Line by line

1. `GREEN` and `RED` are pin masks, so the code says what it means.
2. In the handler, `ms % 500 == 0` is true once every 500 ms. The toggle reads ODR once and writes through BSRR, so it cannot overwrite anything else on port C.
3. `GPIOB->BSRR = GREEN | (RED << 16);` sets the starting levels before the pins drive. `RED << 16` moves PB13's mask into the reset half.
4. The three `gpio_cfg()` lines turn the pins into outputs; PB12 starts HIGH, PB13 LOW.
5. In the loop, each swap is a single BSRR write: one LED on and the other off in the same clock cycle.

## Try it

[Open in simulator](/simulator/?lesson=stm32-blue-pill-1-4)

### Step by step

1. Build and Run. The green and red LEDs take turns four times a second; the board's LED blinks once a second.
2. Logic Analyzer: add PB12 and PB13 and zoom in on a swap. Both edges are at exactly the same time.
3. CPU Registers: GPIOB's ODR changes between 0x1000 and 0x2000.

### Experiments

- **Two writes.** Replace each swap with two lines, for example `GPIOB->BSRR = RED;` then `GPIOB->BSRR = GREEN << 16;`. Zoom in: for a few instructions both LEDs are on.
- **A plain ODR write.** Write `GPIOB->ODR = GREEN;`. It works here, but every other pin of port B is driven LOW too: in a bigger program that would switch off something else.
- **Set and reset together.** Write `GPIOB->BSRR = GREEN | (GREEN << 16);`. PB12 goes HIGH: set wins.
- **Late levels.** Move the first BSRR line after the `gpio_cfg()` lines. Zoom in at time 0: PB12 starts LOW for a moment, then goes HIGH.

## Mistakes the simulator catches

- **`ODR |=` in both an interrupt and the main loop.** What you see: very rarely, a pin that does not change when it should. Why: a read-modify-write race. Fix: BSRR in at least one of them, better in both.
- **Forgetting `<< 16`.** What you see: the pin you wanted LOW goes HIGH. Why: the lower half of BSRR sets. Fix: `mask << 16` to reset, or use BRR.
- **Reading BSRR or BRR.** What you see: always 0. Why: they are write-only. Fix: read ODR for the commanded levels, IDR for the actual pin levels.
- **`GPIOB->ODR = mask;` on a shared port.** What you see: other outputs on the port switch off. Why: a plain write sets all 16 bits. Fix: BSRR.

## Check yourself

1. What does `GPIOB->BSRR = 1u << 20;` do?
2. Why is `GPIOB->ODR |= 1u << 12;` not atomic?
3. Write one line that drives PB0 and PB1 HIGH and PB2 LOW at the same time.
4. What happens if bit 5 and bit 21 of BSRR are both written as 1?
5. How do you make a pin start HIGH the moment it becomes an output?
6. When is a plain write to ODR the right choice?

### Answers

1. Bit 20 is in the reset half: BR4, so PB4 goes LOW.
2. It is a read, a change and a write: an interrupt between the read and the write can change the port, and the write then puts back the old value.
3. `GPIOB->BSRR = (1u << 0) | (1u << 1) | (1u << (2 + 16));`
4. Set has priority: the pin goes HIGH.
5. Write its ODR bit to 1 first (through BSRR), then configure it as an output.
6. When the program owns every pin of the port and wants to set them all together, for example an 8-bit bus or a LED bar.
