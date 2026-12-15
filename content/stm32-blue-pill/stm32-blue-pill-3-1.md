---
id: stm32-blue-pill-3-1
course: stm32-blue-pill
status: published
writer: PinForge team
circuit: dso PA8
test: run 20ms; expect low PC13; expect reg 0x40021004 & 0x700000F = 0x4000000; expect reg 0x40010804 & 0xF = 0xB
tested: 2026-12-15
seo_title: The STM32F103 clock tree explained: SYSCLK, HCLK, PCLK1, PCLK2 and the timers
description: Where every clock of the STM32F103 comes from: HSI, HSE and the PLL, the system clock switch, the AHB, APB1 and APB2 prescalers, the timer x2 rule, the ADC and USB clocks, and SYSCLK made visible on the MCO pin PA8.
---
# The clock tree of the STM32F103

## What you will build

A program that shows you the chip's heartbeat. It sends the system clock, SYSCLK, out of pin PA8 through the **MCO** (microcontroller clock output), where the simulator's oscilloscope can measure it: an 8 MHz square wave. It also reads the RCC's status bits to check which oscillator the chip is running from, and lights the LED when the answer is the expected one: the internal 8 MHz HSI.

This module is about the **clock tree**: the network that takes one or two oscillators and turns them into the clocks of the core, the buses, the timers, the ADC and the USB. Lesson 3.1 is the map; lessons 3.2 to 3.5 walk each road; the lab runs the chip at its full 72 MHz.

### What you will learn

- The three oscillators that can drive the chip: HSI, HSE and the PLL.
- How the system clock switch chooses SYSCLK, and how to read which one is in use.
- The prescalers that make HCLK, PCLK1 and PCLK2 from SYSCLK, and their limits.
- The timer clock rule: "×2 when the APB prescaler is not 1".
- Where the ADC, USB, SysTick and watchdog clocks come from.
- How to put a clock on a pin with MCO, and what MCO is good for.

### Before you start

Lessons 0.2 (the buses) and 1.1 (RCC enable bits).

## In simple words

> Every part of the chip moves in step with a clock. The clock tree is the plumbing that brings the right clock to each part.

Think of a factory with one big engine and many machines. The engine turns a main shaft (SYSCLK). Belts and gearboxes take power from that shaft to each hall: the CPU hall runs at full speed, the slow hall (APB1) through a gearbox that halves the speed, and so on. Some machines have their own small gearbox (the ADC, the USB).

The STM32F103 has two possible engines: a small built-in one that starts instantly but is not very precise (the **HSI**, an RC oscillator), and a connection to an outside quartz crystal that is very precise (the **HSE**). A speed multiplier, the **PLL**, can take either one and multiply its speed, up to 72 MHz.

After reset the chip always runs from the HSI at 8 MHz. Everything faster is up to your program.

### Words to know

| Word | Meaning |
|---|---|
| Oscillator | A circuit that makes a steady clock signal |
| HSI | High-speed internal: an 8 MHz RC oscillator inside the chip, about 1 % accurate |
| HSE | High-speed external: a crystal outside the chip; 8 MHz on the Blue Pill, very accurate |
| PLL | Phase-locked loop: multiplies a clock, ×2 to ×16 here |
| SYSCLK | The system clock, chosen from HSI, HSE or PLL |
| HCLK | The AHB clock: the CPU, memory, DMA; SYSCLK divided by the AHB prescaler |
| PCLK1, PCLK2 | The APB1 and APB2 bus clocks |
| Prescaler | A divider that slows a clock by a fixed factor |
| MCO | Microcontroller clock output: a pin (PA8) that can show a clock |

## How it works

### The tree

```flow
@caption The STM32F103's clock tree, simplified (the LSI, LSE and RTC branch is in lesson 13.2)
hsi[HSI\n8 MHz RC] -> sw{SW:\nsystem clock switch}
hse[HSE\n8 MHz crystal] -> sw
hsi -> half[/2] -> pll[PLL\nx2 to x16]
hse -> pll
pll -> sw
sw -> sys[SYSCLK\n72 MHz max] -> ahb[AHB prescaler\n/1 to /512] -> hclk[HCLK: CPU, memory, DMA]
hclk -> apb1[APB1 prescaler] -> p1[PCLK1, 36 MHz max:\nI2C, USART2-3, SPI2]
hclk -> apb2[APB2 prescaler] -> p2[PCLK2, 72 MHz max:\nGPIO, USART1, SPI1]
p2 -> adc[ADC prescaler /2 to /8] -> ac[ADCCLK, 14 MHz max]
```

### The sources

| Source | Frequency | Accuracy | Start-up | When to use |
|---|---|---|---|---|
| HSI (RC inside the chip) | 8 MHz | about ±1 % at 25 °C, worse over temperature | about 2 µs | after reset; when timing is not critical |
| HSE (crystal on the board) | 8 MHz on the Blue Pill (4 to 16 MHz possible) | about ±0.005 % | about 2 ms | serial links, USB, accurate time |
| PLL | input × 2 to × 16, 72 MHz at most | as accurate as its input | up to 200 µs to lock | for full speed |

The PLL's input is either the HSE (optionally divided by 2) or the HSI **divided by 2**, that is 4 MHz. So with the HSI alone the top speed is 4 MHz × 16 = 64 MHz. 72 MHz needs the crystal: 8 MHz × 9.

### The system clock switch

Two bits of RCC_CFGR, **SW**, choose SYSCLK: 00 HSI, 01 HSE, 10 PLL. Two more, **SWS** (switch status), report which source is really in use. They are not always equal: the switch only happens once the new source is ready, so a program writes SW and then **waits for SWS** to agree. Lesson 3.2 does it.

### The bus clocks and their limits

| Clock | Made from | Prescaler | Limit | Who uses it |
|---|---|---|---|---|
| HCLK | SYSCLK | HPRE: /1, /2, /4 ... /512 | 72 MHz | the CPU, memories, DMA, SysTick |
| PCLK1 | HCLK | PPRE1: /1, /2, /4, /8, /16 | **36 MHz** | APB1: TIM2-4, USART2-3, I²C, SPI2, USB, CAN, PWR, BKP |
| PCLK2 | HCLK | PPRE2: /1 ... /16 | 72 MHz | APB2: GPIO, AFIO, EXTI, ADC, TIM1, SPI1, USART1 |
| ADCCLK | PCLK2 | ADCPRE: /2, /4, /6, /8 | **14 MHz** | the ADC |
| USB clock | PLL output | /1 or /1.5 | must be exactly 48 MHz | the USB (72 MHz / 1.5) |

The two bold limits are the ones that bite. At 72 MHz, APB1 **must** be divided by 2 (36 MHz), and the ADC by 6 (12 MHz). Leaving them at /1 overclocks those blocks; some things then appear to work and fail now and then.

### The timer ×2 rule

The timers do not simply use their bus clock:

| APB prescaler | Timer clock |
|---|---|
| /1 | the same as PCLK |
| anything else | **2 × PCLK** |

So at 72 MHz with APB1 at /2 (PCLK1 = 36 MHz), TIM2 to TIM4 count at **72 MHz**, not 36. Forgetting this rule doubles or halves every timer setting by surprise. It exists so that timers keep their full resolution when the bus is slowed down.

### Clocks that are not in the main tree

| Clock | Source | Used by |
|---|---|---|
| SysTick | HCLK, or HCLK / 8 (CLKSOURCE bit) | SysTick |
| LSI | an internal ~40 kHz RC | the independent watchdog, optionally the RTC |
| LSE | a 32.768 kHz crystal (PC14, PC15 on the Blue Pill) | the RTC (lesson 13.2) |

### MCO: a clock on a pin

The **MCO** field of RCC_CFGR can send one clock out on **PA8**:

| MCO | Output |
|---|---|
| 0xx | nothing |
| 100 | SYSCLK |
| 101 | HSI |
| 110 | HSE |
| 111 | PLL / 2 |

PA8 must be set as an alternate-function output, at 50 MHz (an 8 MHz or faster clock needs fast edges). Uses: checking with an oscilloscope that a clock really runs at the frequency you think, or feeding a clock to another chip that has no crystal of its own. The data sheet limits the MCO pin to 50 MHz, which is why the PLL choice is divided by 2.

### Accuracy, in practice

1 % sounds small. For a blinking LED it is nothing. For a UART at 115 200 baud, the two ends may differ by only a few percent in total, so a 1 % HSI is usually fine at room temperature, but in a hot or cold box it may not be. For USB (which needs 0.25 %) and for a clock that keeps the time of day, the HSI is not good enough: use the crystal.

## The registers, explained

### RCC_CFGR: what this program sets and reads

```bits
RCC_CFGR
26:24 MCO = 100 SYSCLK on PA8
3:2 SWS = 00 the HSI is in use (read-only)
1:0 SW = 00 choose the HSI (reset value)
```

| Address | Reset | We write | We read |
|---|---|---|---|
| 0x4002 1004 | 0x0000 0000 | MCO = 100 | SWS, to check the source |

### PA8 for MCO

| Pin | Nibble | Why |
|---|---|---|
| PA8 | 0xB: alternate function push-pull, 50 MHz (CRH bits 3:0) | the RCC drives it, at 8 MHz |

## The code

```c
#include <stdint.h>
#include "stm32f1.h"

int main(void) {
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_IOPCEN;
    gpio_cfg(GPIOA, 8, GPIO_AF_PP_50MHZ);                          /* PA8: alternate function, fast edges */
    RCC->CFGR = (RCC->CFGR & ~RCC_CFGR_MCO_Msk) | RCC_CFGR_MCO_SYSCLK;   /* MCO = SYSCLK on PA8 */

    gpio_cfg(GPIOC, 13, GPIO_OUT_PP_2MHZ);
    uint32_t sws = (RCC->CFGR & RCC_CFGR_SWS_Msk) >> RCC_CFGR_SWS_Pos;    /* which source is in use? */
    if (sws == 0 && (RCC->CR & RCC_CR_HSIRDY))                     /* the HSI, and it is running */
        GPIOC->BRR = 1u << 13;                                     /* LED on */
    else
        GPIOC->BSRR = 1u << 13;
    for (;;) { }
}
```

### Line by line

1. Port A for PA8, port C for the LED.
2. `GPIO_AF_PP_50MHZ` (0xB): the pin is driven by a peripheral (here the RCC), with fast edges.
3. The CFGR line clears the MCO field and puts SYSCLK (100) in it, keeping every other clock setting.
4. `sws` extracts bits 3:2 of CFGR: 0 means the HSI.
5. `RCC_CR_HSIRDY` is the HSI's "ready" flag, set by the hardware once it runs stably.

## Try it

[Open in simulator](/simulator/?lesson=stm32-blue-pill-3-1)

### Step by step

1. Build and Run. The LED lights: the chip runs from the HSI.
2. Open the **Oscilloscope**. Channel 1 is on PA8: a square wave of 8 MHz (a period of 125 ns).
3. CPU Registers: `clock 8 MHz`.

### Experiments

- **HSI on MCO.** Use `RCC_CFGR_MCO_HSI` (101): still 8 MHz, the same oscillator.
- **HSE on MCO.** Use `RCC_CFGR_MCO_HSE` (110): nothing, because the crystal oscillator is off until a program starts it (lesson 3.2).
- **Slow the AHB.** Set HPRE to /2: `RCC->CFGR |= RCC_CFGR_HPRE_DIV2;`. The MCO still shows 8 MHz (SYSCLK), but the CPU now runs at 4 MHz: the CPU Registers tab shows `clock 4 MHz`.
- **A slow pin.** Configure PA8 as `GPIO_AF_PP_2MHZ`. On a real board an 8 MHz clock through a 2 MHz-class driver comes out as a rounded, smaller wave.

## Mistakes the simulator catches

- **Forgetting the ×2 timer rule.** What you see: a timer runs twice as fast or slow as computed. Why: with APB1 at /2, TIM2 to TIM4 get 2 × PCLK1. Fix: compute from the timer clock, not the bus clock (lesson 3.5).
- **APB1 above 36 MHz.** What you see: the chip model warns that PCLK1 is beyond its limit. Fix: PPRE1 = /2 at 72 MHz.
- **Waiting on SW instead of SWS.** What you see: code that assumes a switch happened when it did not. Fix: SW is your request; SWS is the answer.
- **MCO without the alternate function.** What you see: PA8 stays still. Why: as a GPIO output it follows ODR. Fix: nibble 0xB.

## Check yourself

1. Which oscillator runs the chip after reset, and at what speed?
2. Why can the HSI alone not give 72 MHz?
3. At 72 MHz with APB1 at /2, what clock do TIM2, USART2 and TIM1 get?
4. What does SWS tell you that SW does not?
5. What is the fastest ADC clock you can get from PCLK2 = 72 MHz, within the 14 MHz limit?
6. Name two uses of the MCO pin.

### Answers

1. The HSI, 8 MHz.
2. The PLL takes the HSI divided by 2 (4 MHz) and multiplies by 16 at most: 64 MHz.
3. TIM2: 72 MHz (2 × 36); USART2: 36 MHz (PCLK1); TIM1: 72 MHz (APB2 at /1, so PCLK2 itself).
4. Which source is really in use: a switch only happens when the new source is ready.
5. 72 / 6 = 12 MHz (72 / 4 = 18 MHz would be over the limit).
6. Checking a clock's frequency with an oscilloscope, and clocking another chip.
