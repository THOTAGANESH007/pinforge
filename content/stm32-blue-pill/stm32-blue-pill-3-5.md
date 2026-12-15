---
id: stm32-blue-pill-3-5
course: stm32-blue-pill
status: published
writer: PinForge team
test: run 5ms; expect cclk 72MHz; expect reg 0x40021004 & 0x3FF0 = 0x400; mark; run 3200ms; expect period PC13 1000ms 2%
tested: 2026-12-15
seo_title: STM32F103 AHB, APB1 and APB2 prescalers, and the timer clock x2 rule
description: HCLK, PCLK1 and PCLK2 on the STM32F103: which peripheral sits on which bus, the 72 / 36 / 72 MHz limits, the HPRE, PPRE1 and PPRE2 fields, and the rule that doubles the timer clock when an APB prescaler divides. Blink the LED from TIM2 at exactly 1 Hz.
---
# AHB, APB1 and APB2 prescalers

## What you will build

The LED blinks once a second again, but this time the timing comes from a hardware timer, TIM2, instead of SysTick. To set the timer up you must know exactly which clock it gets. That turns out to be a small puzzle: TIM2 sits on APB1, APB1 runs at 36 MHz, and yet TIM2 counts at 72 MHz. This lesson explains why.

Timers have their own module (6). Here TIM2 is only a clock meter: it shows you that the numbers in the clock tree are real.

### What you will learn

- The three buses: AHB, APB1, APB2, and their speed limits.
- Which peripheral sits on which bus, and why that matters for your code.
- The three prescaler fields: HPRE, PPRE1, PPRE2.
- The rule that doubles a timer's clock when its APB prescaler divides.
- What the AHB prescaler slows down, and when that is useful.

### Before you start

Lesson 3.3 (the PLL to 72 MHz).

## In simple words

> The chip has one main road and two side roads. Each road has its own speed limit, and a prescaler at each junction slows the traffic down to that limit.

The main road is the **AHB**: it connects the CPU, the flash, the RAM and the DMA. It can run at the full 72 MHz. Two bridges lead from it to the peripherals: **APB2**, the fast side road (up to 72 MHz), and **APB1**, the slow side road (up to 36 MHz). Each peripheral is built on one of them and gets that road's clock.

A **prescaler** is a clock divider at the start of a road: /1, /2, /4 and so on. At 72 MHz, APB1 must divide by 2 to stay at 36 MHz. Everything on APB1 (USART2, I2C, TIM2 and more) then lives at 36 MHz, and every baud rate or timer setting on it must be calculated from 36 MHz, not 72.

### Words to know

| Word | Meaning |
|---|---|
| AHB | Advanced High-performance Bus: CPU, memories, DMA |
| APB1 / APB2 | Advanced Peripheral Buses: the slow one / the fast one |
| HCLK | The AHB clock: SYSCLK / HPRE |
| PCLK1 / PCLK2 | The APB1 / APB2 clocks: HCLK / PPRE1, HCLK / PPRE2 |
| Prescaler | A clock divider |
| TIMxCLK | The clock a timer counts with |

## How it works

### The buses and their limits

```flow
@caption From SYSCLK to the peripherals (at 72 MHz)
sys[SYSCLK 72 MHz] -> hpre[HPRE /1] -> hclk[HCLK 72 MHz:\nCPU, flash, RAM, DMA, SysTick]
hclk -> p1[PPRE1 /2] -> pclk1[PCLK1 36 MHz:\nUSART2-3, I2C, SPI2, USB, CAN]
p1 -> t1[x2 for timers] -> tim1[72 MHz:\nTIM2, TIM3, TIM4]
hclk -> p2[PPRE2 /1] -> pclk2[PCLK2 72 MHz:\nGPIO, USART1, SPI1, ADC]
p2 -> t2[x1 for timers] -> tim2[72 MHz:\nTIM1]
```

| Clock | Maximum | At 72 MHz, usual setting |
|---|---|---|
| HCLK | 72 MHz | HPRE / 1 → 72 MHz |
| PCLK1 | **36 MHz** | PPRE1 / 2 → 36 MHz |
| PCLK2 | 72 MHz | PPRE2 / 1 → 72 MHz |
| ADCCLK | 14 MHz | ADCPRE / 6 → 12 MHz |

### Who sits where

| Bus | Peripherals on the Blue Pill's STM32F103 |
|---|---|
| AHB | DMA1, the flash interface, CRC, SRAM |
| APB2 | GPIOA, GPIOB, GPIOC, AFIO, ADC1, ADC2, TIM1, SPI1, USART1 |
| APB1 | TIM2, TIM3, TIM4, USART2, USART3, SPI2, I2C1, I2C2, USB, CAN, WWDG, BKP, PWR |

This table is why the enable bits are split between `RCC->APB2ENR` and `RCC->APB1ENR`: GPIO ports are enabled in APB2ENR, TIM2 in APB1ENR. It also tells you which clock to use in your calculations:

| You set up | It counts with | At 72 MHz |
|---|---|---|
| USART1 baud rate | PCLK2 | 72 MHz |
| USART2 / USART3 baud rate | PCLK1 | 36 MHz |
| I2C1 / I2C2 timing | PCLK1 | 36 MHz |
| SPI1 / SPI2 speed | PCLK2 / PCLK1 | 72 / 36 MHz |
| TIM1 | TIM1CLK (APB2) | 72 MHz |
| TIM2, TIM3, TIM4 | TIMxCLK (APB1, ×2) | **72 MHz** |

### The timer ×2 rule

The reference manual fixes the timer clock in hardware:

| APB prescaler | Timer clock |
|---|---|
| / 1 | the same as PCLK |
| / 2, / 4, / 8, / 16 | **2 ×** PCLK |

So with PPRE1 = / 2, PCLK1 is 36 MHz but TIM2 to TIM4 count at 72 MHz. The design gives the timers as much clock as possible while the APB peripherals stay within their limit. It is the single most common source of "my timer runs twice as fast as I calculated".

```formula
@caption TIM2's counting clock, and the prescaler for 10 000 counts a second
TIM2CLK = 2 × PCLK1 = 2 × 72 MHz / 2 = 72 MHz
PSC + 1 = 72 000 000 / 10 000 = 7 200
```

### The AHB prescaler

HPRE divides everything: the CPU, SysTick, the memories, the DMA, and both APB buses after it. Its job is to save power: a program that waits most of the time can run its CPU at 9 MHz (HPRE / 8) and use much less current, while the PLL stays locked for a quick return to full speed. The price is that every clock below it changes too, so every baud rate and timer setting must be recalculated. One rule goes with it: the prefetch buffer must stay on while HPRE divides (lesson 3.4).

## The registers, explained

### RCC_CFGR: the prescalers

```bits
RCC_CFGR
15:14 ADCPRE = 10 PCLK2 / 6 for the ADC
13:11 PPRE2 = 000 HCLK / 1 for APB2
10:8 PPRE1 = 100 HCLK / 2 for APB1
7:4 HPRE = 0000 SYSCLK / 1 for the AHB
```

| PPRE1 / PPRE2 | Divide by | | HPRE | Divide by |
|---|---|---|---|---|
| 0xx | 1 | | 0xxx | 1 |
| 100 | 2 | | 1000 | 2 |
| 101 | 4 | | 1001 | 4 |
| 110 | 8 | | 1010 to 1011 | 8, 16 |
| 111 | 16 | | 1100 to 1111 | 64, 128, 256, 512 |

Note the pattern: the top bit says "divide", the bits below say by how much. HPRE skips / 32.

## The code

```c
#include <stdint.h>
#include "stm32f1.h"

static void clock_72mhz(void) {                      /* lesson 3.3, without the fallback */
    RCC->CR |= RCC_CR_HSEON;
    while (!(RCC->CR & RCC_CR_HSERDY)) { }
    FLASH->ACR = FLASH_ACR_PRFTBE | 2;
    RCC->CFGR = RCC_CFGR_HPRE_DIV1                   /* HCLK  = 72 MHz */
              | RCC_CFGR_PPRE1_DIV2                  /* PCLK1 = 36 MHz: TIM2-4 get 2 x 36 = 72 MHz */
              | RCC_CFGR_PPRE2_DIV1                  /* PCLK2 = 72 MHz */
              | RCC_CFGR_ADCPRE_DIV6
              | RCC_CFGR_PLLSRC | RCC_CFGR_PLLMULL9;
    RCC->CR |= RCC_CR_PLLON;
    while (!(RCC->CR & RCC_CR_PLLRDY)) { }
    RCC->CFGR |= RCC_CFGR_SW_PLL;
    while ((RCC->CFGR & RCC_CFGR_SWS_Msk) != RCC_CFGR_SWS_PLL) { }
}

int main(void) {
    clock_72mhz();
    RCC->APB2ENR |= RCC_APB2ENR_IOPCEN;              /* GPIOC is on APB2 */
    RCC->APB1ENR |= RCC_APB1ENR_TIM2EN;              /* TIM2 is on APB1 */
    gpio_cfg(GPIOC, 13, GPIO_OUT_PP_2MHZ);

    TIM2->PSC = 7200 - 1;                            /* 72 MHz / 7 200 = 10 000 counts a second */
    TIM2->ARR = 5000 - 1;                            /* 5 000 counts: an update every 500 ms */
    TIM2->EGR = TIM_EGR_UG;                          /* load PSC now, not at the first update */
    TIM2->SR = 0;                                    /* UG also set the update flag: clear it */
    TIM2->CR1 = TIM_CR1_CEN;                         /* count */

    for (;;) {
        if (TIM2->SR & TIM_SR_UIF) {                 /* 500 ms have passed */
            TIM2->SR = ~TIM_SR_UIF;                  /* clear the flag (writing 0 clears it) */
            GPIOC->ODR ^= 1u << 13;
        }
    }
}
```

### Line by line

1. `clock_72mhz()` is lesson 3.3's function, with every prescaler written out so you can see all three.
2. GPIOC is enabled in APB2ENR and TIM2 in APB1ENR, as the bus table says.
3. PSC = 7 200 − 1: the counter advances once every 7 200 timer clocks, 10 000 times a second. It is 7 200 and not 3 600 because of the ×2 rule.
4. ARR = 5 000 − 1: the counter goes 0 to 4 999 and starts again, raising UIF each time: every 500 ms.
5. Why not PSC = 72 000 − 1 for one count per millisecond? PSC is 16 bits wide: 65 535 at most. 71 999 does not fit; the chip keeps only the low 16 bits (6 463) and the timer runs 11 times too fast. So the division by 36 000 000 is shared: 7 200 in PSC, 5 000 in ARR.
6. `TIM2->EGR = TIM_EGR_UG` makes the prescaler value take effect now; it would otherwise wait for the first update (module 6 explains this).
7. The main loop toggles the LED at every update: on 500 ms, off 500 ms, a 1 Hz blink with no SysTick at all.

## Try it

[Open in simulator](/simulator/?lesson=stm32-blue-pill-3-5)

### Step by step

1. Build and Run. The LED blinks once a second.
2. Open CPU Registers. The RCC line shows CFGR = 0x001D840A: PPRE1 = 100 (/ 2), PPRE2 = 000 (/ 1).
3. The same tab shows HCLK 72 MHz, PCLK1 36 MHz, PCLK2 72 MHz and the timer clocks: APB1 timers 72 MHz. The TIM2 line shows PSC 7199, ARR 4999, and CNT counting up, again and again.

### Experiments

- **Forget the ×2.** Set PSC to `3600 - 1`, as if TIM2 counted at PCLK1. The LED blinks twice as fast: the timer really gets 72 MHz.
- **APB1 at / 1.** Change `RCC_CFGR_PPRE1_DIV2` to `RCC_CFGR_PPRE1_DIV1`. The simulator warns that PCLK1 is 72 MHz, above its 36 MHz. The LED blink does not change: with / 1, the timer gets PCLK1 itself, still 72 MHz.
- **APB1 at / 4.** Use `RCC_CFGR_PPRE1_DIV4`: PCLK1 = 18 MHz, so TIM2 gets 2 × 18 = 36 MHz, and the LED blinks at half speed.
- **Slow the whole AHB.** Use `RCC_CFGR_HPRE_DIV2`: HCLK = 36 MHz, PCLK1 = 18 MHz, TIM2 = 36 MHz. The blink halves again, and so does the CPU's speed.

## Mistakes the simulator catches

- **APB1 above 36 MHz.** What you see: a warning naming PCLK1's real frequency. Why: PPRE1 left at / 1 at 72 MHz. Fix: `RCC_CFGR_PPRE1_DIV2`.
- **ADC clock above 14 MHz.** What you see: a warning once the ADC is enabled. Why: ADCPRE left at / 2 (36 MHz). Fix: `RCC_CFGR_ADCPRE_DIV6`.
- **A peripheral enabled on the wrong bus.** What you see: its registers stay at 0 and writes do nothing; the simulator reports writes to a peripheral whose clock is off. Fix: check the bus table and use the right ENR register.
- **A prescaler that does not fit.** What you see: a warning that PSC (or ARR, or a CCR) is 16 bits wide, with the value it was cut to. Fix: share the division between PSC and ARR.
- **The ×2 forgotten.** No warning (the code is legal), but the timing is off by exactly 2: if something runs twice as fast as you calculated, check this rule first.

## Check yourself

1. What is the highest allowed frequency for PCLK1, and for PCLK2?
2. USART1 and USART2: which bus clock does each use for its baud rate at 72 MHz?
3. PPRE1 = / 2 and HCLK = 72 MHz. What clock does TIM3 count with?
4. PPRE1 = / 1 and HCLK = 36 MHz. What clock does TIM3 count with now?
5. You set HPRE to / 4. Which clocks change?
6. Why is TIM2 enabled in APB1ENR but GPIOC in APB2ENR?

### Answers

1. PCLK1: 36 MHz. PCLK2: 72 MHz.
2. USART1: PCLK2 (72 MHz). USART2: PCLK1 (36 MHz).
3. 72 MHz: the prescaler divides, so the timer gets 2 × 36 MHz.
4. 36 MHz: the prescaler is / 1, so the timer gets PCLK1 itself.
5. All of them: HCLK (the CPU, SysTick, DMA), and PCLK1, PCLK2 and the timer clocks below it. Only the PLL and SYSCLK stay the same.
6. TIM2 is built on the APB1 bus and GPIOC on APB2; each bus has its own clock-enable register.
