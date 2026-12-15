---
id: stm32-blue-pill-1-2
course: stm32-blue-pill
status: published
writer: PinForge team
circuit: bar PA0 8
test: run 20ms; expect bits PA0 8 = 0x55; expect reg 0x40010800 = 0x22222222; run 200ms; expect bits PA0 8 = 0x55
tested: 2026-12-15
seo_title: STM32F103 GPIO configuration: CRL and CRH, MODE and CNF bits explained
description: How the STM32F1 configures each pin with four bits in GPIOx_CRL or GPIOx_CRH: the MODE and CNF fields, all input and output settings, output speeds, the reset value 0x4444 4444, and eight LEDs set up in one write.
---
# CRL and CRH: four bits per pin

## What you will build

Eight LEDs on PA0 to PA7, every second one lit: the pattern 0101 0101. All eight pins are made outputs with **one** write to the register GPIOA_CRL, and then lit with one write to GPIOA_ODR.

To get there, you will learn the STM32F1's way of configuring a pin: four bits per pin, two registers per port. Once you can read and write those four bits, you can set up any pin of the chip for any job: LED, button, analog input, UART, timer output.

### What you will learn

- Why each pin has four configuration bits, split into MODE and CNF.
- Every setting: analog, floating, pull-up/down, push-pull, open-drain, alternate function.
- What the output speeds 2, 10 and 50 MHz mean.
- How to find a pin's four bits: CRL for pins 0 to 7, CRH for 8 to 15.
- How to compute one 32-bit value that configures eight pins at once.
- Which pins start out belonging to the debugger.

### Before you start

Lessons 0.3 (changing a field) and 1.1 (the port's clock).

## In simple words

> Every pin has a small settings box of four bits. Two bits say input or output (and how fast). The other two say what kind.

A GPIO pin can do many jobs: drive an LED, read a button, measure a voltage, carry a UART's data. The chip needs to be told which, and on the STM32F1 that takes four bits per pin. Sixteen pins per port, four bits each, makes 64 bits: two 32-bit registers.

- **CRL** (configuration register low) holds pins 0 to 7.
- **CRH** (configuration register high) holds pins 8 to 15.

The four bits of a pin are two fields:

- **MODE** (the lower two bits): 00 means input. Anything else means output, and says how fast the output may switch.
- **CNF** (the upper two bits, "configuration"): its meaning depends on MODE. For an input: analog, floating or with a pull resistor. For an output: push-pull or open-drain, and whether the pin is driven by your program or by a peripheral.

Newer STM32 families split this into separate registers (MODER, OTYPER, PUPDR). The F1 packs it all into these four bits, which is why F1 code looks different from STM32F4 code.

### Words to know

| Word | Meaning |
|---|---|
| CRL / CRH | Configuration registers for pins 0 to 7 and 8 to 15 |
| MODE | Two bits: input (00) or output with a speed (01, 10, 11) |
| CNF | Two bits: the kind of input or output |
| Floating input | An input with no resistor: it reads whatever drives it |
| Pull-up / pull-down | A weak resistor that holds an unconnected input HIGH or LOW |
| Push-pull | An output that drives both HIGH and LOW |
| Open-drain | An output that only pulls LOW; HIGH means "let go" |
| Alternate function (AF) | The pin is driven by a peripheral (UART, timer, SPI), not by ODR |
| Nibble | Four bits: one hexadecimal digit |

## How it works

### The sixteen settings

| MODE | CNF | Nibble | Meaning | `gpio_cfg` name |
|---|---|---|---|---|
| 00 | 00 | 0x0 | Analog input (for the ADC) | `GPIO_ANALOG` |
| 00 | 01 | 0x4 | Floating input (**reset state**) | `GPIO_IN_FLOATING` |
| 00 | 10 | 0x8 | Input with pull-up or pull-down (chosen by ODR) | `GPIO_IN_PULL` |
| 00 | 11 | 0xC | Reserved: do not use | |
| 01 | 00 | 0x1 | Output 10 MHz, push-pull | `GPIO_OUT_PP_10MHZ` |
| 10 | 00 | 0x2 | Output 2 MHz, push-pull | `GPIO_OUT_PP_2MHZ` |
| 11 | 00 | 0x3 | Output 50 MHz, push-pull | `GPIO_OUT_PP_50MHZ` |
| 10 | 01 | 0x6 | Output 2 MHz, open-drain | `GPIO_OUT_OD_2MHZ` |
| 10 | 10 | 0xA | Alternate function 2 MHz, push-pull | `GPIO_AF_PP_2MHZ` |
| 11 | 10 | 0xB | Alternate function 50 MHz, push-pull | `GPIO_AF_PP_50MHZ` |
| 10 | 11 | 0xE | Alternate function 2 MHz, open-drain | `GPIO_AF_OD_2MHZ` |

(The 10 MHz and 50 MHz versions of open-drain and AF exist too: 0x5, 0x7, 0x9, 0xD, 0xF.)

Read a nibble as CNF first, then MODE: 0x2 is 00 10, "general-purpose push-pull, output 2 MHz". 0xB is 10 11, "alternate function push-pull, 50 MHz".

### Inputs

| Setting | What the pin does | Use it for |
|---|---|---|
| Analog (0x0) | The digital input is switched off; the pin goes straight to the ADC | Potentiometers, sensors (Module 8) |
| Floating (0x4) | Reads HIGH or LOW from whatever drives it; with nothing connected, it reads noise | Signals driven by another chip |
| Pull (0x8) | A resistor of about 40 kΩ holds the pin: up if ODR's bit is 1, down if 0 | Buttons and switches (Module 2) |

### Outputs: speed

The MODE value of an output is a **slew rate** setting: how fast the pin's driver moves between LOW and HIGH. It is not the frequency your program switches the pin at.

| MODE | Speed | Good for |
|---|---|---|
| 10 | 2 MHz | LEDs, relays, anything slow; also the quietest (least electrical noise) |
| 01 | 10 MHz | UART, I²C, slow SPI |
| 11 | 50 MHz | Fast SPI, fast timers' outputs |

Faster edges cost current and make more electrical noise and ringing on long wires. Choose the slowest speed that does the job: for an LED, 2 MHz is plenty. PC13, PC14 and PC15 may only be used at 2 MHz (data sheet).

### Outputs: push-pull or open-drain, GPIO or alternate function

| CNF | Kind | Who drives the pin |
|---|---|---|
| 00 | General-purpose push-pull | Your program, through ODR / BSRR / BRR |
| 01 | General-purpose open-drain | Your program; HIGH lets go of the pin |
| 10 | Alternate function push-pull | A peripheral: USART TX, SPI SCK, a timer channel |
| 11 | Alternate function open-drain | A peripheral: I²C's SDA and SCL |

Lesson 1.5 explains push-pull against open-drain in detail. "Alternate function" is the key to every peripheral module: a USART cannot send a single bit on PA9 until PA9's nibble says "alternate function".

### Finding a pin's four bits

| Pin | Register | Bits |
|---|---|---|
| 0 to 7 | CRL | (pin × 4) + 3 down to pin × 4 |
| 8 to 15 | CRH | ((pin − 8) × 4) + 3 down to (pin − 8) × 4 |

Examples: PA5 is CRL bits 23:20. PC13 is CRH bits 23:20 (13 − 8 = 5, and 5 × 4 = 20). PB10 is CRH bits 11:8.

In C, the position is `(pin & 7) * 4`, and the register is CRL for pins below 8. That is exactly what `gpio_cfg()` computes.

### The reset value, decoded

Both registers reset to **0x4444 4444**: every nibble 0x4, "floating input". After reset, no pin drives anything; they all listen. That is a safety choice: a pin that starts as an output could fight whatever is connected to it.

### Eight pins in one write

Because each pin is one hexadecimal digit, a whole register value can be written as a row of digits, pin 7 on the left, pin 0 on the right:

| Pin | 7 | 6 | 5 | 4 | 3 | 2 | 1 | 0 |
|---|---|---|---|---|---|---|---|---|
| Wanted | output | output | output | output | output | output | output | output |
| Nibble | 2 | 2 | 2 | 2 | 2 | 2 | 2 | 2 |

So `GPIOA->CRL = 0x22222222;` makes PA0 to PA7 push-pull outputs at once. Another example: PA0 to PA3 outputs, PA4 to PA7 inputs with pulls: `0x88882222`.

A whole-register write is fine when you know every pin of that half-port, typically at the very start of a program. When other code may already have set some pins, change only your nibbles (`gpio_cfg()`), so you do not undo someone else's setup.

### Pins that start busy: the debug port

Five pins do not start as plain GPIO: they belong to the debug port.

| Pin | After reset | Freed by |
|---|---|---|
| PA13 | SWDIO | AFIO_MAPR SWJ_CFG = 100 (all debug off) |
| PA14 | SWCLK | the same |
| PA15 | JTDI | SWJ_CFG = 010 (JTAG off, SWD kept) |
| PB3 | JTDO / TRACESWO | the same |
| PB4 | NJTRST | the same |

Writing their nibbles does nothing until the debug port lets go of them. The simulator tells you so. On a real board, switch off only JTAG (`010`) and keep SWD: with SWD off, you can no longer program the chip normally (you then need BOOT0 or a reset trick). Later lessons do this whenever they need PB3, PB4 or PA15.

### The lock register

GPIOx_LCKR can freeze a pin's configuration until the next reset, with a special write sequence. Safety-critical products use it so that a program bug cannot turn an output into an input. This course does not need it, but now you know what that register is.

## The registers, explained

### GPIOA_CRL for eight outputs

```bits
GPIOA_CRL
31:28 PA7 = 0010 output 2 MHz push-pull
27:24 PA6 = 0010 output
23:20 PA5 = 0010 output
19:16 PA4 = 0010 output
15:12 PA3 = 0010 output
11:8 PA2 = 0010 output
7:4 PA1 = 0010 output
3:0 PA0 = 0010 output
```

| Address | Reset | We write | Why |
|---|---|---|---|
| 0x4001 0800 | 0x4444 4444 | 0x2222 2222 | All eight pins of the low half of port A become outputs |

### GPIOA_ODR

```bits
GPIOA_ODR
7:0 ODR = 0x55 PA6, PA4, PA2, PA0 HIGH
```

| Address | Reset | We write | Why |
|---|---|---|---|
| 0x4001 080C | 0 | 0x55 (0101 0101) | One bit per pin: 1 drives HIGH, the LED lights |

Writing the whole ODR sets all 16 pins of the port at once. Here that is what we want; lesson 1.4 shows the safer way to change just one pin.

## The code

```c
#include <stdint.h>
#include "stm32f1.h"

int main(void) {
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN;     /* port A gets its clock */
    GPIOA->CRL = 0x22222222u;               /* PA0 to PA7: push-pull outputs, 2 MHz, one nibble each */
    GPIOA->ODR = 0x55u;                     /* 0101 0101: PA0, PA2, PA4, PA6 HIGH */
    for (;;) { }
}
```

### Line by line

1. Port A's clock, as in lesson 1.1.
2. `0x22222222u`: eight nibbles of 0x2, one per pin, PA7 on the left. The `u` makes it unsigned, which matters for values with the top bit set (0xA... and above).
3. `0x55u` is binary 0101 0101: bits 0, 2, 4 and 6 are 1, so PA0, PA2, PA4 and PA6 go HIGH and their LEDs light.

## Try it

[Open in simulator](/simulator/?lesson=stm32-blue-pill-1-2)

### Step by step

1. Build and Run. Four of the eight LEDs light, every second one.
2. CPU Registers: GPIOA's CRL reads 0x2222 2222 and its ODR 0x0055.

### Experiments

- **The other half.** Write `0xAA` to ODR: the other four LEDs light.
- **Only some outputs.** Write `GPIOA->CRL = 0x22224444u;`. Only PA4 to PA7 are outputs; PA0 to PA3 stay inputs, so with ODR = 0x55 only PA4 and PA6 light.
- **Analog.** Make CRL `0x00000000` and look at IDR in the CPU Registers tab: analog pins always read 0 digitally.
- **One nibble.** Use `gpio_cfg(GPIOA, 3, GPIO_IN_PULL);` after the CRL line. Only PA3 changes: the LED on it goes out (an input does not drive it).

## Mistakes the simulator catches

- **CRL for a pin above 7, or CRH for one below 8.** What you see: the wrong pin changes, or nothing. Why: PB10 lives in CRH, at bits 11:8; CRL bits 11:8 belong to PB2. Fix: pins 8 to 15 are in CRH, at `(pin - 8) * 4`.
- **Nibble 0xC.** What you see: a pin that behaves unpredictably. Why: input with CNF 11 is reserved. Fix: use 0x0, 0x4 or 0x8 for inputs.
- **An "output" written as alternate function.** What you see: ODR changes, the pin does not. Why: with CNF 10 or 11 the pin follows a peripheral, not ODR. Fix: 0x2 (GPIO push-pull) for pins your program drives.
- **Using PA15, PB3 or PB4 straight away.** What you see: the simulator notes that the pin still belongs to the JTAG port. Fix: AFIO clock on, then SWJ_CFG = 010 in AFIO_MAPR.

## Check yourself

1. Which register and bits configure PB7? And PB9?
2. What does the nibble 0x8 mean, and what decides between pull-up and pull-down?
3. Decode 0xB and 0x6.
4. Why do all pins start as floating inputs?
5. Write the CRL value that makes PA0 and PA1 analog inputs and PA2 to PA7 push-pull outputs at 2 MHz.
6. What does "50 MHz" in MODE = 11 limit: the pin's switching frequency or the speed of its edges?

### Answers

1. PB7: CRL bits 31:28. PB9: CRH bits 7:4.
2. Input with a pull resistor; the pin's ODR bit chooses: 1 pull-up, 0 pull-down.
3. 0xB: alternate function, push-pull, 50 MHz. 0x6: general-purpose open-drain output, 2 MHz.
4. So that no pin drives anything until the program decides: an output at reset could fight the circuit connected to it.
5. 0x2222 2200 (pins 7 to 2 are 2, pins 1 and 0 are 0).
6. The speed of its edges (the slew rate); it also sets how much current and noise each edge makes.
