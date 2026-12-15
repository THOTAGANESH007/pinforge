---
id: stm32-blue-pill-1-5
course: stm32-blue-pill
status: published
writer: PinForge team
circuit: led PB12 green; led PB14 red
test: run 20ms; expect reg 0x40011004 & 0xF00000 = 0x600000; expect reg 0x40010C04 & 0xF0F0000 = 0x6020000; mark; run 2000ms; expect period PC13 500ms 3%; expect period PB12 500ms 3%
tested: 2026-12-15
seo_title: STM32 push-pull vs open-drain outputs, and what output speed means
description: What is inside an STM32F103 output pin: push-pull drives both ways, open-drain only pulls LOW. Wired-AND buses, 5 V pull-ups on tolerant pins, why an open-drain pin cannot light an LED to GND, and choosing 2, 10 or 50 MHz.
---
# Push-pull, open-drain and output speed

## What you will build

Three LEDs and two kinds of output. The board's LED on PC13 blinks from an **open-drain** output, and so does a red LED on PB14; a green LED on PB12 blinks from an ordinary **push-pull** output. Two of them blink. The red one never lights, although its pin is switched exactly like the others.

That dark red LED is the lesson. By the end you will know why it stays dark, why the board's LED does not, and when an open-drain output is exactly what a circuit needs.

### What you will learn

- What is inside an output pin: two transistors, and what each one does.
- How push-pull and open-drain differ, and what "HIGH" means for each.
- Why open-drain needs a pull-up resistor.
- How several open-drain outputs can share one wire (wired-AND), as I²C does.
- How a 5 V tolerant pin talks to a 5 V circuit through open-drain.
- What the output speed setting really changes.

### Before you start

Lessons 1.2 (the CNF and MODE bits) and 1.4 (BSRR).

## In simple words

> A push-pull output can push the wire up to 3.3 V and pull it down to 0 V. An open-drain output can only pull it down; to go HIGH, it lets go and something else must pull it up.

Inside every output pin there are two electronic switches (transistors):

- one between the pin and **3.3 V**: when it closes, it **pushes** the pin HIGH;
- one between the pin and **GND**: when it closes, it **pulls** the pin LOW.

A **push-pull** output uses both: for HIGH the top switch closes, for LOW the bottom one. The pin is always firmly driven one way or the other.

An **open-drain** output disables the top switch. For LOW, the bottom switch closes, as before. For "HIGH", both are open: the pin is simply let go, floating, connected to nothing inside the chip. If nothing outside pulls it up, its voltage is undefined.

Think of a door. Push-pull is a door with a motor that can open and close it. Open-drain is a door that can only be pulled shut; a spring on the other side opens it when you let go. Without the spring, it just hangs wherever it was.

### Words to know

| Word | Meaning |
|---|---|
| Push-pull | An output that drives both HIGH (to 3.3 V) and LOW (to GND) |
| Open-drain | An output that can only drive LOW; "HIGH" leaves the pin floating |
| Pull-up resistor | A resistor from the pin to a supply that makes a floating pin read HIGH |
| Source current | Current flowing out of a pin (into the load) |
| Sink current | Current flowing into a pin (from the load) |
| Wired-AND | Several open-drain outputs on one wire: LOW if any of them pulls |
| Slew rate | How fast a pin's voltage changes on an edge |

## How it works

### Inside the pin

```schematic
@caption An output stage: P-MOS to 3.3 V, N-MOS to GND. Open-drain keeps the P-MOS always off
vcc 4 1 "3.3 V"
wire 4 1 4 1.5
sw 4 1.5 v "P-MOS: pushes HIGH"
wire 4 3.5 4 4 8 4
dot 4 4
sw 4 4 v "N-MOS: pulls LOW"
wire 4 6 4 6.5
gnd 4 6.5
label 8.3 4 "pin" b
```

| Setting | Program writes 1 | Program writes 0 |
|---|---|---|
| Push-pull (CNF 00) | top switch on: pin at 3.3 V, can source current | bottom switch on: pin at 0 V, can sink current |
| Open-drain (CNF 01) | both off: pin floats (Hi-Z) | bottom switch on: pin at 0 V, can sink current |

"Hi-Z" means high impedance: the pin behaves as if it were disconnected.

### Why the red LED stays dark

The red LED on PB14 is wired like every LED in this course: pin, resistor, LED, GND. To light, it needs current flowing **out** of the pin. Open-drain cannot do that: with a 1 the pin lets go, with a 0 it pulls to GND, where the LED's other end already is. No voltage across the LED, ever. It stays dark.

### Why the board's LED blinks fine

The PC13 LED is wired the other way: 3.3 V, resistor, LED, pin (lesson 0.1). It needs the pin to **sink** current, by pulling LOW. Open-drain does exactly that. When the pin lets go, both ends of the LED sit at 3.3 V (through the resistor) and it goes dark. Open-drain and push-pull behave the same for this LED.

So: an LED to GND needs push-pull. An LED to the supply works with either. PC13 is a pin that should not source current anyway (lesson 0.1), so for the board's LED, open-drain is a natural choice.

### What open-drain is for

**1. Sharing a wire (wired-AND).** Connect several open-drain outputs to one wire with one pull-up resistor. If nobody pulls, the resistor holds it HIGH. If **any** output pulls LOW, the wire is LOW, and no output is ever fighting another one. Two push-pull outputs on one wire, one HIGH and one LOW, would form a short circuit through the two chips.

```levels
@caption Wired-AND: the shared line is HIGH only while every device lets go
3.3 V | every device lets go: the pull-up holds the line HIGH | hi
0 V | any one device pulls LOW: the line is LOW | lo
```

This is how I²C works: every chip on the bus drives SDA and SCL open-drain (Module 10). It is also how "interrupt request" lines from several chips are often joined.

**2. Talking to a higher voltage.** The STM32 runs at 3.3 V, but a pin marked FT survives 5 V. Set such a pin to open-drain and pull it up to **5 V** with an external resistor: LOW is 0 V, "HIGH" is 5 V, set by the resistor. The pin never pushes, so the 3.3 V supply never meets the 5 V one. PB14 is FT; PA0 to PA7 are not, and must never be pulled to 5 V.

**3. Sinking a load from another supply**, as with the board's LED.

### The internal pull-up does not help outputs

On the STM32F1 the ~40 kΩ pull resistors exist only in **input** mode (nibble 0x8). In output mode they are disconnected. An open-drain output on the F1 always needs an external pull-up; I²C modules come with theirs on the board (typically 4.7 kΩ or 10 kΩ).

### Output speed: the edges

The MODE bits choose 2, 10 or 50 MHz. That number is a class, not a frequency limit set in stone: it tells the driver how hard to switch, and so how fast an edge rises and falls.

| MODE | Class | Edge time with a 50 pF load (order of magnitude) | Use |
|---|---|---|---|
| 10 | 2 MHz | about a hundred nanoseconds | LEDs, relays, buttons' outputs, slow signals |
| 01 | 10 MHz | a few tens of nanoseconds | UART, I²C, slow SPI |
| 11 | 50 MHz | around ten nanoseconds | fast SPI, fast timer outputs |

Faster edges cost more current at each switch, make more electrical noise (a sharp edge radiates, and rings on long wires), and can upset nearby signals. Slow edges limit how fast a signal can toggle cleanly. The rule: the slowest class that is still fast enough. The exact edge times are in the data sheet's I/O characteristics table. The simulator treats a pin's levels as ideal and does not draw the edges' slope; on a real board an oscilloscope shows the difference clearly.

### Current limits, both kinds

| Limit | Value |
|---|---|
| Per pin, for proper logic levels | 8 mA sourced or sunk |
| Per pin, absolute | 25 mA |
| All pins together | 150 mA |
| PC13, PC14, PC15 | sink 3 mA at most, never source |

An LED with 330 Ω draws about 4 mA: fine on any pin, sinking on PC13 too, given the board's resistor.

## The registers, explained

The kind of output is the CNF field of the pin's nibble (lesson 1.2):

| Pin | Nibble | CNF | MODE | Meaning |
|---|---|---|---|---|
| PB12 | 0x2 | 00 | 10 | general-purpose push-pull, 2 MHz |
| PB14 | 0x6 | 01 | 10 | general-purpose open-drain, 2 MHz |
| PC13 | 0x6 | 01 | 10 | general-purpose open-drain, 2 MHz |

```bits
GPIOB_CRH
27:26 CNF14 = 01 open-drain
25:24 MODE14 = 10 output 2 MHz
19:18 CNF12 = 00 push-pull
17:16 MODE12 = 10 output 2 MHz
```

The pins are switched with BSRR as in lesson 1.4. For the open-drain pins, a "set" (BS) means "let go" and a "reset" (BR) means "pull LOW".

## The code

```c
#include <stdint.h>
#include "stm32f1.h"

static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }
static void delay_ms(uint32_t n) { uint32_t t = ms; while (ms - t < n); }

#define PB_ALL ((1u << 12) | (1u << 14))

int main(void) {
    RCC->APB2ENR |= RCC_APB2ENR_IOPBEN | RCC_APB2ENR_IOPCEN;
    gpio_cfg(GPIOB, 12, GPIO_OUT_PP_2MHZ);       /* push-pull: drives HIGH and LOW */
    gpio_cfg(GPIOB, 14, GPIO_OUT_OD_2MHZ);       /* open-drain: drives LOW, lets go for HIGH */
    gpio_cfg(GPIOC, 13, GPIO_OUT_OD_2MHZ);       /* open-drain is all the board's LED needs */

    SysTick->LOAD = 8000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;

    for (;;) {
        GPIOB->BSRR = PB_ALL;                    /* "HIGH": PB12 pushes 3.3 V, PB14 lets go */
        GPIOC->BRR = 1u << 13;                   /* PC13 pulls LOW: the board's LED lights */
        delay_ms(250);
        GPIOB->BRR = PB_ALL;                     /* LOW: both pull to GND */
        GPIOC->BSRR = 1u << 13;                  /* PC13 lets go: the board's LED goes dark */
        delay_ms(250);
    }
}
```

### Line by line

1. Three `gpio_cfg()` lines: one push-pull (0x2), two open-drain (0x6).
2. In the loop, PB12 and PB14 always get the same command. PB12 lights its green LED when "HIGH"; PB14 never lights its red one.
3. PC13 is pulled LOW for the first half: the board's LED, wired to 3.3 V, lights.

## Try it

[Open in simulator](/simulator/?lesson=stm32-blue-pill-1-5)

### Step by step

1. Build and Run. The green LED and the board's LED blink; the red LED stays dark.
2. CPU Registers: GPIOB's CRH reads 0x4642 4444 (PB14 = 6, PB12 = 2); GPIOC's CRH has 6 for PC13.
3. Logic Analyzer, PB12 and PB14: the program commands both pins exactly alike. The difference is outside the chip: in its "HIGH" half PB14 lets go, and nothing pulls the red LED's end up.

### Experiments

- **Make it push-pull.** Change PB14 to `GPIO_OUT_PP_2MHZ`. The red LED blinks with the green one.
- **Make the green open-drain.** Change PB12 to `GPIO_OUT_OD_2MHZ`. Now neither LED on port B lights.
- **The board's LED, push-pull.** Change PC13 back to `GPIO_OUT_PP_2MHZ`: no visible difference, because this LED only ever needs the pin to sink.
- **A faster class.** Make PB12 `GPIO_OUT_PP_50MHZ`. Nothing changes for an LED, as expected: speed matters for fast signals, and costs noise for slow ones.

## Mistakes the simulator catches

- **An open-drain output driving an LED to GND.** What you see: the LED never lights. Why: open-drain cannot source current. Fix: push-pull, or wire the LED from the supply to the pin.
- **Open-drain without a pull-up.** What you see: a line that reads randomly when released, or an I²C bus that never goes HIGH. Why: "HIGH" is only a let-go; the F1's internal pulls do not work in output mode. Fix: an external pull-up resistor.
- **Two push-pull outputs on one wire.** What you see on a real board: wrong levels, hot chips, sometimes a dead pin. Why: one drives 3.3 V, the other 0 V, with nothing in between to limit the current. Fix: open-drain for shared lines.
- **Pulling a non-FT pin up to 5 V.** What you see: the simulator marks the pin as damaged. Why: PA0 to PA7, PB0, PB1, PB5 and PC13 to PC15 take 3.6 V at most. Fix: an FT pin, such as PB6 or PA9.

## Check yourself

1. Which transistor does open-drain disable?
2. What level does an open-drain output have when it writes 1 and nothing is connected?
3. Why does the board's PC13 LED work with open-drain?
4. Three chips share an interrupt line with one pull-up. Two let go, one pulls LOW. What is the line?
5. How can a 3.3 V STM32 send a 5 V signal, and which pins may do it?
6. What does the output speed setting change, and which one should an LED use?

### Answers

1. The one to the supply (the P-MOS): the pin can no longer push HIGH.
2. None: it floats (Hi-Z), and its voltage is undefined.
3. The LED goes from 3.3 V to the pin, so it only needs the pin to sink current, which open-drain does.
4. LOW: one device pulling is enough (wired-AND).
5. Through an open-drain output with an external pull-up to 5 V, on a 5 V tolerant (FT) pin only.
6. How fast the edges rise and fall (and so the current and noise of each switch); an LED should use 2 MHz.
