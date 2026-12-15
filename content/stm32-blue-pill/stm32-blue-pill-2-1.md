---
id: stm32-blue-pill-2-1
course: stm32-blue-pill
status: published
writer: PinForge team
circuit: btn PA0
test: run 20ms; expect high PC13; press PA0; run 5ms; expect low PC13; release PA0; run 5ms; expect high PC13; press PA0; run 5ms; expect low PC13
tested: 2026-12-15
seo_title: Reading an STM32 input pin with GPIOx_IDR
description: How an STM32F103 pin reads a voltage: the input buffer, the Schmitt trigger and the IDR register. Read a button on PA0 and copy it to the PC13 LED, and learn the input voltage levels and why IDR is read-only.
---
# Reading a pin with IDR

## What you will build

A button on PA0 that lights the board's LED while you hold it. Press: LED on. Let go: LED off. The program reads the button about a million times a second and copies what it sees to the LED.

It is the first time the chip listens instead of talking. You will learn how a pin turns a voltage into a 0 or a 1, which voltages count as which, and how your program reads that result from the register **IDR**.

### What you will learn

- What happens inside a pin set as an input: protection, Schmitt trigger, sampling.
- Which voltages read as LOW and which as HIGH on a 3.3 V STM32.
- How to read one pin's bit from GPIOx_IDR.
- Why IDR is read-only, and how it differs from ODR.
- What "polling" means, and how fast this loop polls.
- Why a button needs a pull-up (the details are lesson 2.2).

### Before you start

Lessons 1.2 (pin settings) and 1.4 (ODR and BSRR).

## In simple words

> An input pin measures the voltage on its wire, decides "low" or "high", and puts the answer, 0 or 1, into a register your program can read.

A button is a switch: two contacts that touch when you press. Ours connects PA0 to GND when pressed. Then PA0 is at 0 V, which reads as **0**.

When the button is up, the contacts do not touch, and PA0 is connected to nothing. A wire connected to nothing has no defined voltage, so the pin needs help: a resistor inside the chip, the **pull-up**, gently holds it at 3.3 V, which reads as **1**. Pressing the button overpowers the weak resistor and pulls the pin to 0 V. Lesson 2.2 is about pull-ups; for now, one line switches it on.

So for this button: up = 1, pressed = 0. "Pressed is 0" surprises everyone at first. It is the most common way to wire a button, and you will see it again and again.

### Words to know

| Word | Meaning |
|---|---|
| Input | A pin that reads the voltage on its wire |
| IDR | Input data register: one bit per pin, the level the pin sees right now |
| Threshold | The voltage that separates "reads 0" from "reads 1" |
| Schmitt trigger | An input circuit with two thresholds, so a slow or noisy edge gives one clean change |
| Pull-up | A resistor to 3.3 V that makes an unconnected input read 1 |
| Polling | Reading an input over and over in a loop to see when it changes |
| Active-low | Meaning "on" when LOW: this button, and the PC13 LED |

## How it works

### Inside an input

```flow
@caption The input path of a pin: from the wire to a bit in IDR
pin[pin PA0] -> prot[protection diodes\nand the pull resistor] -> st[Schmitt trigger:\nvoltage to 0 or 1] -> s[sampled every\nAPB2 clock cycle] -> idr[GPIOA_IDR bit 0]
```

1. **Protection**: diodes clamp the voltage so small spikes do not hurt the chip. On FT pins they are built to allow 5 V.
2. **Pull resistor** (if switched on): about 40 kΩ to 3.3 V or to GND.
3. **Schmitt trigger**: compares the voltage with two thresholds and gives a clean 0 or 1.
4. **Sampling**: on every clock cycle of the APB2 bus, the result is stored in IDR. Your program reads that stored copy.

In output mode the input path stays on: IDR then shows what the pin really carries, which is how you can check that an output is not overloaded.

### What counts as 0 and as 1

For a 3.3 V STM32F103 (the data sheet's I/O static characteristics):

```levels
@caption Input levels of a standard STM32F103 pin at VDD = 3.3 V (data sheet limits)
3.3 V-1.85 V | always reads 1 (HIGH): at or above VIH | hi
1.85 V-1.15 V | not guaranteed: the switching point lies in here | warn
1.15 V-0 V | always reads 0 (LOW): at or below VIL | lo
```

The data sheet promises two limits: at 1.85 V or more a pin reads 1, at 1.15 V or less it reads 0. In between, the result depends on the chip and its temperature, so a good signal never stays there; it only passes through on its way up or down.

While it passes, a second feature helps: the **Schmitt trigger** has two switching points about 0.2 V apart, the **hysteresis**. A rising voltage must climb past the upper point to become 1; once it is 1, it must fall below the lower point to become 0 again. A slow edge, or one with noise riding on it, would make a single-threshold input flicker 0-1-0-1 while it crossed; with hysteresis it gives one clean change.

The 5 V tolerant pins have the same thresholds but accept up to 5.5 V on them. That is how a 3.3 V STM32 reads a 5 V signal directly, on an FT pin.

### IDR: what the pins see

GPIOx_IDR has one bit per pin. Bit 0 is PA0, bit 13 is PC13. To test one pin, AND with its mask:

```c
if (GPIOA->IDR & (1u << 0)) { /* PA0 reads 1 */ } else { /* PA0 reads 0 */ }
```

The `&` keeps only bit 0. The result is 0 when the pin reads 0, and 1 (more exactly, `1u << 0`) when it reads 1. For PA5 the test would give 0 or 0x20; C treats any non-zero value as true, so `if` works for every pin.

IDR is **read-only**. Writing to it does nothing: a program cannot decide what a pin sees. ODR is what the program **wants** an output to drive; IDR is what the pins **are**.

### Polling: how fast this program reads

```c
for (;;) {
    if (GPIOA->IDR & 1u) LED off; else LED on;
}
```

The loop is a handful of instructions: at 8 MHz it goes round about a million times per second. A human press lasts at least 50 ms, so the program sees it tens of thousands of times. Polling like this is simple and fast, but it keeps the CPU busy doing nothing else. Module 5 shows the alternative: an interrupt that runs code only when the pin changes.

### From button to LED: two active-lows

| Button | PA0 reads | Program does | PC13 | Board LED |
|---|---|---|---|---|
| up | 1 | BSRR (HIGH) | HIGH | off |
| pressed | 0 | BRR (LOW) | LOW | on |

Both the button and the LED are active-low, so the logic comes out simple: copy LOW to LOW.

### On a real board

Any momentary push button works: one leg to PA0, the other to GND. The internal pull-up does the rest. Real buttons **bounce**: for a millisecond or so the contacts touch and separate several times. This program does not care (the LED follows each bounce, faster than an eye can see), but a program that counts presses does: lesson 2.3. The simulator's button bounces like a real one.

## The registers, explained

### PA0 as an input with its pull-up

| Write | Effect |
|---|---|
| `gpio_cfg(GPIOA, 0, GPIO_IN_PULL);` | CRL bits 3:0 = 1000: input with a pull resistor |
| `GPIOA->BSRR = 1u << 0;` | ODR bit 0 = 1: the pull resistor goes to 3.3 V (pull-up) |

### GPIOx_IDR

```bits
GPIOA_IDR
0 IDR0 = r PA0's level: 1 up, 0 pressed
```

| Offset | Reset | Access |
|---|---|---|
| 0x08 | depends on the pins (0x0000 XXXX) | r: read-only |

The reset value is "XXXX" in the manual: it is whatever the pins carry.

## The code

```c
#include <stdint.h>
#include "stm32f1.h"

int main(void) {
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_IOPCEN;   /* ports A and C */

    gpio_cfg(GPIOA, 0, GPIO_IN_PULL);          /* PA0: input with a pull resistor... */
    GPIOA->BSRR = 1u << 0;                     /* ...pulled up: reads 1 until the button is pressed */
    gpio_cfg(GPIOC, 13, GPIO_OUT_PP_2MHZ);     /* PC13: the board's LED */
    GPIOC->BSRR = 1u << 13;                    /* LED off to start */

    for (;;) {
        if (GPIOA->IDR & (1u << 0))            /* PA0 = 1: button up */
            GPIOC->BSRR = 1u << 13;            /* LED off */
        else                                   /* PA0 = 0: button pressed */
            GPIOC->BRR = 1u << 13;             /* LED on */
    }
}
```

### Line by line

1. Both ports need their clocks: A for the button, C for the LED.
2. `GPIO_IN_PULL` plus ODR bit 0 = 1 make PA0 an input with its pull-up.
3. PC13 becomes an output and starts with the LED off.
4. The loop reads bit 0 of IDR and drives the LED: up, off; pressed, on.

## Try it

[Open in simulator](/simulator/?lesson=stm32-blue-pill-2-1)

### Step by step

1. Build and Run. The board's LED is off.
2. Press and hold the button on PA0 (click and hold it in the circuit). The LED lights. Let go: it goes out.
3. CPU Registers: GPIOA's IDR shows 0x0001 with the button up, 0x0000 while you hold it.

### Experiments

- **Invert it.** Swap the two branches. The LED is now on except while you press.
- **No pull-up.** Change `GPIO_IN_PULL` to `GPIO_IN_FLOATING`. In the simulator, a floating pin reads 0, so the LED stays on. On a real board a floating pin reads whatever noise it picks up: a finger near the wire can switch it. Never leave an input floating.
- **Watch an output through IDR.** Add `if (GPIOC->IDR & (1u << 13))` checks: the IDR bit of PC13 follows what it drives.

## Mistakes the simulator catches

- **Testing `GPIOA->IDR == 1`.** What you see: it works until some other pin of port A changes, then never again. Why: `==` compares all 16 bits. Fix: mask: `GPIOA->IDR & (1u << 0)`.
- **Reading ODR instead of IDR.** What you see: the button "never changes". Why: ODR holds what the program wrote (the pull-up choice), not what the pin sees. Fix: IDR for inputs.
- **A floating button input.** What you see in the simulator: the input reads 0 when the button is up. On a real board: random readings. Why: nothing holds the pin when the button is open. Fix: a pull-up (or pull-down) resistor, internal or external.
- **Forgetting port A's clock.** What you see: IDR always reads 0 and the button seems pressed all the time. Why: a stopped port reads 0. Fix: IOPAEN.

## Check yourself

1. The button connects PA0 to GND. What does PA0 read when it is pressed, and when it is up?
2. Write the test for "PB7 reads 1".
3. Why can't a program write to IDR?
4. What is the gap between the two thresholds of a Schmitt trigger for?
5. A sensor gives 5 V for HIGH. Which pins can read it directly?
6. Roughly how many times a second does this program read the button?

### Answers

1. Pressed: 0 (the pin is joined to GND). Up: 1 (the pull-up holds it at 3.3 V).
2. `if (GPIOB->IDR & (1u << 7))`
3. IDR reports what the pins carry; the pins' voltages are set by the circuit, not by a register.
4. Hysteresis: a slow or noisy edge gives one clean change instead of a burst of flickers.
5. Only 5 V tolerant (FT) pins, such as PA8 to PA15 and most of port B; not PA0 to PA7, PB0, PB1, PB5 or PC13 to PC15.
6. About a million: the loop is a few instructions long at 8 MHz.
