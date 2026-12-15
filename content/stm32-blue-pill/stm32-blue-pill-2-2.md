---
id: stm32-blue-pill-2-2
course: stm32-blue-pill
status: published
writer: PinForge team
circuit: btn PA0; btnup PA1; led PB12 green; led PB13 red
test: run 20ms; expect low PB12; expect low PB13; press PA0; run 5ms; expect high PB12; expect low PB13; release PA0; run 5ms; expect low PB12; press PA1; run 5ms; expect high PB13; expect low PB12; release PA1; run 5ms; expect low PB13
tested: 2026-12-15
seo_title: STM32F1 pull-up and pull-down inputs: why ODR chooses the direction
description: Why an unconnected input must never float, how the STM32F103's internal pull resistors work, why the F1 chooses pull-up or pull-down with the ODR bit, buttons to GND and to 3.3 V, and the whole-port ODR write that silently flips a pull-up.
---
# Pull-up and pull-down through ODR

## What you will build

Two buttons wired in opposite ways, each with its own LED. The button on PA0 connects the pin to GND and uses a **pull-up**; the one on PA1 connects the pin to 3.3 V and uses a **pull-down**. Press the first and the green LED lights; press the second and the red one lights.

Along the way you will meet one of the STM32F1's quirks: there is no separate register for pull resistors. The **same ODR bit** that sets an output's level chooses, for an input, between pull-up and pull-down. Knowing that saves you from a bug that is very hard to find.

### What you will learn

- Why an input connected to nothing must never be left floating.
- How a pull-up and a pull-down hold a pin, and how a button overrides them.
- How the STM32F1 chooses pull-up or pull-down: nibble 0x8 plus the ODR bit.
- How much current flows through a pull resistor when the button is pressed.
- When to add an external resistor instead of the internal one.
- How a whole-port write to ODR can silently turn a pull-up into a pull-down.

### Before you start

Lessons 1.4 (ODR and BSRR) and 2.1 (IDR).

## In simple words

> A pull resistor is a weak spring that holds a pin at one level until something stronger moves it.

A pin connected to nothing is like a flag in the wind: its voltage drifts with every electric field nearby, a hand, a mains cable, the next wire. The chip reads it as 0 or 1 more or less at random. That is a **floating** input, and a button wired alone leaves its pin floating every time it is not pressed.

The fix is a resistor:

- A **pull-up** joins the pin to 3.3 V through a large resistance. With nothing else connected, the pin sits at 3.3 V: it reads 1. A button to GND, when pressed, connects the pin straight to 0 V; the resistor is far too weak to fight that, so the pin reads 0.
- A **pull-down** joins the pin to GND. The pin reads 0 until a button to 3.3 V pulls it up to 1.

The resistor is large on purpose: when the button is pressed, current flows through it, and a large resistor keeps that current tiny.

### Words to know

| Word | Meaning |
|---|---|
| Floating | An input connected to nothing: its level is undefined |
| Pull-up | A resistor from the pin to 3.3 V: the pin reads 1 until pulled LOW |
| Pull-down | A resistor from the pin to GND: the pin reads 0 until pulled HIGH |
| Internal pull | The chip's own pull resistor, about 40 kΩ, switched on by software |
| External pull | A resistor you add on the board, often 4.7 kΩ or 10 kΩ |

## How it works

### Two ways to wire a button

```schematic
@caption Left: a button to GND with a pull-up (pressed = 0). Right: a button to 3.3 V with a pull-down (pressed = 1)
vcc 3 1 "3.3 V"
wire 3 1 3 1.5
res 3 1.5 v "pull-up"
wire 3 3.5 3 4 5 4
label 5.3 4 "PA0" b
dot 3 4
btn 3 4 v "button"
wire 3 6 3 6.5
gnd 3 6.5
vcc 12 1 "3.3 V"
wire 12 1 12 1.5
btn 12 1.5 v "button"
wire 12 3.5 12 4 14 4
label 14.3 4 "PA1" b
dot 12 4
res 12 4 v "pull-down"
wire 12 6 12 6.5
gnd 12 6.5
```

| Wiring | Resistor | Up / released | Pressed |
|---|---|---|---|
| Button from pin to GND | pull-up | 1 | 0 (active-low) |
| Button from pin to 3.3 V | pull-down | 0 | 1 (active-high) |

The first is far more common. GND is everywhere on a board, and a button to GND cannot short the 3.3 V supply if a wire slips.

### How the STM32F1 chooses up or down

Newer STM32 families have a register just for pulls. The F1 does not. Instead:

1. Set the pin's nibble to **0x8**: input, with a pull resistor (CNF = 10, MODE = 00).
2. Its **ODR bit** decides which way: **1 = pull-up**, **0 = pull-down**.

| Nibble | ODR bit | Result |
|---|---|---|
| 0x8 | 1 | input with pull-up |
| 0x8 | 0 | input with pull-down |
| 0x4 | any | floating input: no resistor |

In output mode the ODR bit is the output level; in pull mode it is the pull's direction. One bit, two jobs. Since ODR resets to 0, a pin set to 0x8 without touching ODR gets a **pull-down**, which is the wrong one for a button to GND: it would read 0 whether pressed or not.

### Current through the pull

The internal pull resistors are about 40 kΩ (the data sheet gives 30 to 50 kΩ). With the button pressed, the full 3.3 V sits across the resistor:

`I = 3.3 V / 40 000 Ω ≈ 0.08 mA`

Tiny, which is why the internal pulls are so convenient: no extra part, almost no current. Released, no current flows at all.

### When to add an external resistor

The internal 40 kΩ is weak. That is fine on a short wire on the same board. It is not enough when:

| Situation | Why | Typical choice |
|---|---|---|
| Long wires to the button (a metre or more) | They pick up interference that a weak pull cannot hold down | 4.7 kΩ to 10 kΩ external |
| Fast signals | The pin's capacitance charges slowly through 40 kΩ | 1 kΩ to 10 kΩ |
| I²C lines | The bus needs a defined pull-up on its own | 4.7 kΩ (on most modules) |
| The pin must read 1 before your program runs | The internal pull only exists once the code sets it | external pull-up |

The last one matters for things like an "enable" input of a motor driver: during reset every pin floats until `main()` configures it.

### The trap: a whole-port ODR write

Suppose PA0 has its pull-up and PA2 to PA7 drive LEDs. Someone writes the LED pattern with one line:

```c
GPIOA->ODR = pattern << 2;    /* LEDs on PA2 to PA7 */
```

Bit 0 of that value is 0. The write turns PA0's pull-**up** into a pull-**down**. The button now reads 0 whether pressed or not. Nothing in the LED code looks wrong, and the bug appears in "the button code". The cure is the one from lesson 1.4: change outputs with BSRR, which touches only the pins it names.

### A pin that already has a pull-up on the Blue Pill

The Blue Pill puts a resistor (R10) from PA12, the USB D+ line, to 3.3 V, for the USB connection. So PA12 reads 1 by itself and is a poor choice for a button to 3.3 V. It is one more reason to read a board's schematic before choosing pins.

### Which LED, which logic

| Button | Wired to | Pull | Reads when pressed | Program lights |
|---|---|---|---|---|
| PA0 | GND | up (ODR 1) | 0 | green on PB12 when PA0 = 0 |
| PA1 | 3.3 V | down (ODR 0) | 1 | red on PB13 when PA1 = 1 |

## The registers, explained

### GPIOA_CRL: two inputs with pulls

```bits
GPIOA_CRL
7:4 PA1 = 1000 input with pull
3:0 PA0 = 1000 input with pull
```

### GPIOA_ODR: the directions

```bits
GPIOA_ODR
1 ODR1 = 0 PA1 pull-down
0 ODR0 = 1 PA0 pull-up
```

| Line | Effect |
|---|---|
| `GPIOA->BSRR = 1u << 0;` | ODR bit 0 = 1: PA0 pulled up |
| `GPIOA->BRR = 1u << 1;` | ODR bit 1 = 0: PA1 pulled down (already 0 after reset, but say what you mean) |

## The code

```c
#include <stdint.h>
#include "stm32f1.h"

#define GREEN (1u << 12)   /* PB12 */
#define RED   (1u << 13)   /* PB13 */

int main(void) {
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_IOPBEN;

    gpio_cfg(GPIOA, 0, GPIO_IN_PULL);    /* PA0: button to GND... */
    GPIOA->BSRR = 1u << 0;               /* ...so a pull-up: ODR bit 0 = 1 */
    gpio_cfg(GPIOA, 1, GPIO_IN_PULL);    /* PA1: button to 3.3 V... */
    GPIOA->BRR = 1u << 1;                /* ...so a pull-down: ODR bit 1 = 0 */

    gpio_cfg(GPIOB, 12, GPIO_OUT_PP_2MHZ);
    gpio_cfg(GPIOB, 13, GPIO_OUT_PP_2MHZ);

    for (;;) {
        uint32_t in = GPIOA->IDR;                    /* read both buttons at the same moment */
        uint32_t on = 0;
        if (!(in & (1u << 0))) on |= GREEN;          /* PA0 = 0: its button is pressed */
        if (in & (1u << 1))    on |= RED;            /* PA1 = 1: its button is pressed */
        GPIOB->BSRR = on | ((GREEN | RED) & ~on) << 16;   /* those on, the others off, one write */
    }
}
```

### Line by line

1. PA0 and PA1 both get nibble 0x8; BSRR and BRR give them opposite directions.
2. `uint32_t in = GPIOA->IDR;` reads all 16 pins of port A at once, so both buttons are seen at the same instant.
3. `!(in & (1u << 0))` is true when PA0 reads 0: its active-low button is pressed.
4. `in & (1u << 1)` is true when PA1 reads 1: its active-high button is pressed.
5. One BSRR write sets the LEDs that should be on and resets the others.

## Try it

[Open in simulator](/simulator/?lesson=stm32-blue-pill-2-2)

### Step by step

1. Build and Run. Both LEDs are off.
2. Hold the button on PA0: green. Hold the one on PA1: red. Hold both: both.
3. CPU Registers: GPIOA's ODR is 0x0001 (PA0's pull-up), and IDR shows 0x0001 with nothing pressed.

### Experiments

- **Forget the direction.** Delete the BSRR line for PA0. ODR bit 0 stays 0: a pull-down. PA0 reads 0 all the time and the green LED is always on.
- **The port write trap.** Add `GPIOA->ODR = 0x00F0;` after the setup. PA0's pull-up becomes a pull-down: same symptom, from code that looks unrelated.
- **Swap the pulls.** Give PA1 a pull-up. Its button to 3.3 V can no longer change anything: the pin reads 1 always.

## Mistakes the simulator catches

- **Nibble 0x8 with ODR left at 0 for a button to GND.** What you see: the button reads "pressed" all the time. Why: that is a pull-down. Fix: set the ODR bit (BSRR).
- **A whole-port ODR write.** What you see: a button stops working after you add output code. Why: the write changed a pull direction. Fix: BSRR for outputs.
- **A floating input.** What you see in the simulator: the pin reads 0. On a real board: random readings that change when you move your hand. Fix: a pull resistor.
- **A pull-down with a button to GND.** What you see: nothing ever changes. Why: both the resistor and the button pull to 0 V. Fix: match the pull to the button: to GND needs a pull-up.

## Check yourself

1. Why is a floating input a problem?
2. Which two settings give a pull-up on PB5?
3. What does PA1 read with a pull-down and its button (to 3.3 V) released?
4. How much current flows through a 40 kΩ pull-up when the button to GND is pressed?
5. Why can `GPIOA->ODR = 0;` break a button on PA0?
6. Give two reasons to add an external pull-up.

### Answers

1. Its voltage is undefined; it picks up interference and reads 0 or 1 at random.
2. PB5's nibble = 0x8 (CRL bits 23:20) and ODR bit 5 = 1.
3. 0: the pull-down holds it at GND.
4. About 3.3 V / 40 kΩ ≈ 0.08 mA.
5. It sets ODR bit 0 to 0, which turns PA0's pull-up into a pull-down.
6. Any two of: long wires, fast signals, I²C, or a level that must hold before the program has started.
