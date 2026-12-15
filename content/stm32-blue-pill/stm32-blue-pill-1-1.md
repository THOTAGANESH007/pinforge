---
id: stm32-blue-pill-1-1
course: stm32-blue-pill
status: published
writer: PinForge team
circuit: led PB12 green
test: run 20ms; expect high PB12; expect low PC13; expect reg 0x40021018 & 0x18 = 0x18; run 200ms; expect high PB12
tested: 2026-12-15
seo_title: STM32 RCC explained: why every peripheral starts with its clock off
description: The reset and clock control (RCC) of the STM32F103: what a peripheral clock is, why they are all off after reset, the enable registers AHBENR, APB2ENR and APB1ENR, the reset registers, and lighting LEDs on two ports.
---
# RCC: every peripheral starts with its clock off

## What you will build

Two LEDs lit at once: the board's own LED on PC13, and a green LED you add on PB12. The two pins belong to two different ports, B and C, and each port needs its clock switched on before it obeys. You will switch both on with a single write to the RCC.

It sounds like a small step. It is the step every STM32 program starts with, and the one beginners forget most often.

### What you will learn

- What a peripheral clock is, and what a peripheral does without one.
- Why the STM32 starts with almost every clock off.
- The three enable registers: AHBENR, APB2ENR and APB1ENR, and which peripheral is in which.
- How to switch on several clocks in one line.
- What the reset registers APB2RSTR and APB1RSTR are for.
- How to recognise "the clock is off" when a program does nothing.

### Before you start

Lessons 0.2 (the buses) and 0.3 (the four bit operations).

## In simple words

> In an STM32, every peripheral is a machine that only moves while its clock ticks. After reset, almost every clock is stopped.

A digital circuit does its work on the beats of a clock: at every tick, its flip-flops take their new values. Stop the clock and the circuit freezes. It still exists, but it does nothing: registers ignore writes, inputs are not read, outputs stay where they are.

The STM32 uses that on purpose. A chip with dozens of peripherals would waste power running all of them, and most programs use only a few. So the chip starts with nearly every peripheral's clock **off**, and your program switches on the ones it needs. The switches live in the **RCC**, the reset and clock control block.

It is like a building where every room's lights are off when you arrive. Before you can work in a room, you flip its switch at the main panel by the door. Forget, and you are working in the dark: nothing you do in that room seems to have any effect.

### Words to know

| Word | Meaning |
|---|---|
| Clock | A steady on-off signal; each tick lets digital circuits move one step |
| Peripheral clock | The clock that feeds one peripheral; it can be switched on or off |
| Clock gating | Stopping a block's clock to save power |
| RCC | Reset and clock control: the block that makes and distributes clocks |
| Enable register | A register whose bits switch peripheral clocks on (1) or off (0) |
| Reset register | A register whose bits hold a peripheral in reset while they are 1 |

## How it works

### One clock, many branches

The chip makes one main clock, **SYSCLK** (8 MHz from the HSI after reset; Module 3 changes it). The RCC splits it into the clocks of the buses (lesson 0.2), then each bus clock into one branch per peripheral. On each branch sits a switch: a gate that is either open or closed.

```flow
@caption SYSCLK reaches each peripheral through a bus and its own gate in the RCC
sys[SYSCLK\n8 MHz after reset] -> ahb[AHB clock] -> apb2[APB2 clock] -> g1{IOPCEN}
g1 -> c[GPIO port C]
apb2 -> g2{IOPBEN}
g2 -> b[GPIO port B]
ahb -> apb1[APB1 clock] -> g3{USART2EN}
g3 -> u[USART2]
```

A peripheral whose gate is closed is frozen:

| You do | With the clock off |
|---|---|
| Write a register | The write is lost |
| Read a register | You get 0 |
| Expect an output to change | It stays as it was (an input, after reset) |
| Expect an interrupt | None comes |

No error, no fault: the chip just carries on. That is why "nothing happens" is the typical symptom of a forgotten clock.

### Why off by default

Every running peripheral costs current, even when it does nothing useful: its flip-flops still switch at every tick. A product running on a coin cell needs every microamp. So ST's design rule is: off until asked. The few exceptions are the blocks the chip cannot run without:

| Always on after reset | Why |
|---|---|
| The flash interface (FLITF) | The CPU reads its program through it |
| The SRAM | The CPU needs its stack and variables |
| The core's own blocks (NVIC, SysTick) | They belong to the CPU, not to the RCC's gates |

Everything else, including all three GPIO ports, starts with its clock off.

### The three enable registers

Each bus has its own enable register, one bit per peripheral:

| Register | Address | Reset value | Peripherals (bit) |
|---|---|---|---|
| RCC_AHBENR | 0x4002 1014 | 0x0000 0014 | DMA1 (0), SRAM (2), FLITF (4), CRC (6) |
| RCC_APB2ENR | 0x4002 1018 | 0x0000 0000 | AFIO (0), IOPA (2), IOPB (3), IOPC (4), ADC1 (9), ADC2 (10), TIM1 (11), SPI1 (12), USART1 (14) |
| RCC_APB1ENR | 0x4002 101C | 0x0000 0000 | TIM2 (0), TIM3 (1), TIM4 (2), WWDG (11), SPI2 (14), USART2 (17), USART3 (18), I2C1 (21), I2C2 (22), USB (23), CAN (25), BKP (27), PWR (28) |

The AHBENR reset value 0x14 is bits 2 and 4: SRAM and FLITF, the two that must run from the start.

To use a peripheral, find its bus (lesson 0.2), then set its bit in that bus's enable register. The header names follow the pattern `RCC_<register>_<bit>`: `RCC_APB2ENR_IOPBEN`, `RCC_APB1ENR_USART2EN`.

### Several clocks in one write

The bits are independent, so you can OR several masks together and set them in one line:

```c
RCC->APB2ENR |= RCC_APB2ENR_IOPBEN | RCC_APB2ENR_IOPCEN;   /* ports B and C */
```

`|=` keeps whatever clocks were already on. A plain `=` would switch off every other APB2 peripheral, which in a bigger program can stop a UART or a timer that some other part of the code had started.

### The reset registers

Next to the enable registers sit two **reset** registers, RCC_APB2RSTR and RCC_APB1RSTR, with the same bit layout. Writing 1 to a bit holds that peripheral in reset; writing 0 releases it. A peripheral that has been reset is back in its power-on state: every register at its reset value.

```c
RCC->APB2RSTR |= RCC_APB2RSTR_IOPBRST;    /* port B back to its reset state */
RCC->APB2RSTR &= ~RCC_APB2RSTR_IOPBRST;   /* and released */
```

You rarely need them. They are handy when a peripheral got into a strange state (an I²C block stuck after a bus error is the classic case, lesson 10.5) or when a function wants to start a peripheral from a known state no matter what ran before.

### On a real board

The simulator and a real chip agree here exactly: writes to a port without its clock are lost. One more real-world detail: some families of STM32 need a couple of clock cycles between enabling a clock and the first access. The STM32F1 does not document such a delay, and the compiler's code always has a few instructions in between anyway, but if you ever port this code to another family, look up the "delay after an RCC peripheral clock enabling" note in its errata.

### Where you will see this

Every module of this course starts its code the same way: the RCC line first. USART1 needs `RCC_APB2ENR_USART1EN` and port A (for its pins); I²C1 needs `RCC_APB1ENR_I2C1EN` and port B. A pin used by a peripheral needs **both** clocks: the peripheral's and its port's.

## The registers, explained

### RCC_APB2ENR

```bits
RCC_APB2ENR
14 USART1EN = 0 USART1
12 SPI1EN = 0 SPI1
11 TIM1EN = 0 TIM1
9 ADC1EN = 0 ADC1
4 IOPCEN = 1 port C
3 IOPBEN = 1 port B
2 IOPAEN = 0 port A
0 AFIOEN = 0 alternate functions and EXTI lines
```

| Address | Reset | We write | Why |
|---|---|---|---|
| 0x4002 1018 | 0x0000 0000 | `\|=` IOPBEN \| IOPCEN (0x18) | Our two LEDs are on ports B and C |

### The pins

Once the clocks run, the pins are set up as in lessons 0.1 to 0.3, here with `gpio_cfg()`:

| Pin | Setting | Then | LED |
|---|---|---|---|
| PB12 | `GPIO_OUT_PP_2MHZ` | HIGH (`GPIOB->BSRR = 1u << 12`) | the green LED: from PB12 through 330 Ω to GND, lights when HIGH |
| PC13 | `GPIO_OUT_PP_2MHZ` | LOW (`GPIOC->BRR = 1u << 13`) | the board's LED: lights when LOW (lesson 0.1) |

The two LEDs are wired opposite ways, so one lights on HIGH and the other on LOW. Both are common; always check the schematic.

## The code

```c
#include <stdint.h>
#include "stm32f1.h"

int main(void) {
    RCC->APB2ENR |= RCC_APB2ENR_IOPBEN | RCC_APB2ENR_IOPCEN;   /* clocks for ports B and C, in one write */

    gpio_cfg(GPIOB, 12, GPIO_OUT_PP_2MHZ);       /* PB12: push-pull output */
    gpio_cfg(GPIOC, 13, GPIO_OUT_PP_2MHZ);       /* PC13: push-pull output */

    GPIOB->BSRR = 1u << 12;                      /* PB12 HIGH: the green LED lights */
    GPIOC->BRR = 1u << 13;                       /* PC13 LOW: the board's LED lights */
    for (;;) { }
}
```

### Line by line

1. The RCC line sets bits 3 and 4 of APB2ENR together and keeps every other bit.
2. The two `gpio_cfg()` lines would be ignored without the line above: the ports would still be frozen.
3. `GPIOB->BSRR = 1u << 12;` drives PB12 HIGH. Current flows from the pin through the resistor and the LED to GND.
4. `GPIOC->BRR = 1u << 13;` drives PC13 LOW. Current flows from 3.3 V through the board's LED into the pin.

## Try it

[Open in simulator](/simulator/?lesson=stm32-blue-pill-1-1)

### Step by step

1. Build and Run. Both LEDs light: the green one on PB12 and the board's on PC13.
2. Open the **CPU Registers** tab. GPIOA is marked `(clock off)`; GPIOB and GPIOC are not.

### Experiments

- **Forget port B.** Remove `RCC_APB2ENR_IOPBEN` from the RCC line. Only the board's LED lights. GPIOB is `(clock off)`, and its CRH still reads 0x4444 4444: the `gpio_cfg()` write was lost.
- **Late clock.** Put the RCC line after the two `gpio_cfg()` lines. Neither LED lights: the configuration writes came before the clocks and were lost, and the BSRR / BRR writes then went to inputs.
- **Use `=`.** Write `RCC->APB2ENR = RCC_APB2ENR_IOPBEN;` and then `RCC->APB2ENR = RCC_APB2ENR_IOPCEN;` on the next line. The second write switches port B off again.
- **Reset a port.** After lighting the LEDs, add the two APB2RSTR lines for port B. The green LED goes out: port B is back in its reset state, every pin an input.

## Mistakes the simulator catches

- **No clock for the port.** What you see: the LED never lights; the CPU Registers tab marks the port `(clock off)` and its CRL / CRH still read 0x4444 4444. Why: writes to a stopped peripheral are lost. Fix: set its bit in the right enable register first.
- **The right bit in the wrong register.** What you see: nothing happens. Why: `RCC->APB1ENR |= RCC_APB2ENR_IOPBEN;` sets bit 3 of APB1ENR, which is nothing useful. Fix: GPIO, USART1, SPI1, ADC and TIM1 are on APB2; TIM2 to TIM4, USART2 and 3, I²C, SPI2 on APB1.
- **The peripheral's clock but not the port's.** What you see: a UART that sends nothing, a timer whose pin stays still. Why: the peripheral runs, but its pin's port is frozen and cannot be set to its alternate function. Fix: enable both.
- **`=` instead of `|=`.** What you see: something that worked stops after you add new code. Why: a plain write switched other clocks off. Fix: always `|=` on enable registers.

## Check yourself

1. What happens to a write to GPIOA while IOPAEN is 0?
2. Which two blocks have their clocks on after reset, and why?
3. Which register and bit enable USART2? And USART1?
4. Write one line that enables ports A, B and C.
5. What does writing 1 to a bit of RCC_APB2RSTR do?
6. A timer's output pin is on PA6. Which clocks does the program need?

### Answers

1. It is lost: the port is frozen, and the pin stays a floating input.
2. The flash interface (FLITF) and the SRAM: the CPU needs them to read its program and to keep its stack and variables.
3. USART2: RCC_APB1ENR bit 17 (USART2EN). USART1: RCC_APB2ENR bit 14 (USART1EN).
4. `RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_IOPBEN | RCC_APB2ENR_IOPCEN;`
5. It holds that peripheral in reset (all its registers at their reset values) until the bit is cleared again.
6. The timer's clock (TIM3 on APB1 for PA6) and port A's clock (IOPAEN on APB2).
