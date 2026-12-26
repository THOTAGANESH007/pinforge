---
id: stm32-blue-pill-3-6
course: stm32-blue-pill
status: published
writer: PinForge team
circuit: bar PA0 8; dso PA8
test: run 60ms; run 100ms; expect cclk 72MHz; expect bits PA0 8 = 0x08; mark; run 4200ms; expect period PC13 1000ms 2%
tested: 2026-12-15
seo_title: STM32 Blue Pill lab: run at 72 MHz with a crystal fallback and a CPU speedometer
description: Lab for Module 3. A reusable clock set-up for the Blue Pill: 72 MHz from the crystal, 64 MHz from the HSI if the crystal fails, one variable that holds the clock, and a speedometer that measures how much faster the CPU really became.
---
# Lab: run at 72 MHz

## What you will build

The clock set-up you will copy into every program from now on, and a way to prove it works. The program:

1. Measures how fast the CPU is at reset: how many times a small loop runs in 50 ms at 8 MHz.
2. Sets the clock to **72 MHz** from the crystal. If the crystal does not start, it falls back to **64 MHz** from the internal HSI, the fastest the chip can go without a crystal.
3. Keeps the result in one variable, `system_hz`, and sets SysTick from it.
4. Measures the loop again, and shows the speed-up on an 8-LED bar on PA0 to PA7, in binary. At 72 MHz the bar reads 8: 0000 1000. The clock is 9 times faster; the flash wait states take the rest.
5. Shows the PLL on PA8 (MCO, PLL / 2) for the oscilloscope.
6. Flashes the board's LED once a second at 72 MHz, or twice a second as a warning when it had to use the fallback.

### What you will learn

- How to package the whole clock set-up into one function with a fallback.
- Why every timing calculation should start from one clock variable.
- How to measure the CPU's real speed with SysTick.
- How to show a number on LEDs in binary.
- How to make a program report its own state with an LED pattern.

### Before you start

All of Module 3: lessons 3.1 to 3.5.

## In simple words

> Set the clock once, write down what you got, and let every other piece of code read it from there.

In lessons 3.3 to 3.5 the numbers 72 000 and 7 200 were typed by hand. That works until the day the clock changes: a board without a crystal, a lower speed to save power, a different chip. Then every hand-typed number is wrong, and they are scattered all over the program.

The cure is one variable. The clock function decides the speed and writes it into `system_hz`. SysTick, the timers, the UARTs and the I2C all compute their settings from `system_hz`. ST's own code does the same with a variable called `SystemCoreClock`.

The speedometer then answers a question you should always ask after changing a clock: **did it really work?** The status bar says 72 MHz, but a measurement is better than a label. If the loop runs about 9 times as often in the same 50 ms (8 here, because of the flash wait states), the switch worked.

### Words to know

| Word | Meaning |
|---|---|
| Fallback | The second-best path a program takes when the normal one fails |
| `system_hz` | Our variable holding the CPU clock in Hz |
| Speed-up | How many times faster: loops at 72 MHz divided by loops at 8 MHz |
| Binary display | A number shown as LEDs: each LED is one bit |
| Status pattern | An LED blink that tells which path a program took |

## How it works

### The plan

```flow
@caption What the program does, in order
m1[measure the loop\nfor 50 ms at 8 MHz] -> hse{crystal starts?}
hse -> x[yes: HSE x 9 = 72 MHz]
hse -> h[no: HSI / 2 x 16 = 64 MHz]
x -> sv[system_hz = the clock]
h -> sv
sv -> st[SysTick from system_hz] -> m2[measure again for 50 ms] -> bar[speed-up on the LED bar]
bar -> led[LED: 1 flash = crystal, 2 flashes = fallback]
```

### The two clock paths

| | Crystal path | Fallback path |
|---|---|---|
| PLL input | HSE, 8 MHz | HSI / 2, 4 MHz |
| PLLMUL | × 9 | × 16 |
| SYSCLK | 72 MHz | 64 MHz |
| Flash wait states | 2 | 2 |
| PCLK1 (/ 2) | 36 MHz | 32 MHz |
| MCO (PLL / 2) on PA8 | 36 MHz | 32 MHz |
| Accuracy | about 0.005 % | about 1 % |
| LED | one flash a second | two flashes a second |

Both paths need 2 wait states and APB1 / 2, so these settings are the same for both. Only the PLL's source and multiplier change.

### Measuring the CPU's speed

```c
static uint32_t loops_in(uint32_t n_ms) {
    uint32_t count = 0, t = ms;
    while (ms == t) { }              /* start exactly at a tick */
    t = ms;
    while (ms - t < n_ms) count++;   /* count until n_ms ticks have passed */
    return count;
}
```

The loop's body is always the same few instructions. SysTick measures real time (it is reloaded from `system_hz`, so 1 ms stays 1 ms). The number of rounds in 50 ms is therefore proportional to the CPU's speed. The ratio of the two counts is the speed-up.

```formula
@caption The speed-up, rounded to the nearest whole number
speed-up = (loops at 72 MHz + loops at 8 MHz / 2) / loops at 8 MHz
```

Adding half the divisor before dividing makes integer division round instead of cutting off: 7.6 becomes 8, not 7.

### What a real board shows

The bar reads 8, not 9. At 72 MHz the flash needs 2 wait states (lesson 3.4), and a tight loop that jumps back every few instructions waits for the flash at each jump, in the simulator as on the chip. On a real Blue Pill the number can come out a little different (7 or 8), depending on where the loop sits in the flash. The CPU's clock really is 9 times faster; the code runs a bit less than 9 times faster. Both numbers are worth knowing.

### Showing a number in binary

| LED | PA7 | PA6 | PA5 | PA4 | PA3 | PA2 | PA1 | PA0 |
|---|---|---|---|---|---|---|---|---|
| Bit value | 128 | 64 | 32 | 16 | 8 | 4 | 2 | 1 |
| 8 | off | off | off | off | **on** | off | off | off |
| 9 = 8 + 1 | off | off | off | off | **on** | off | off | **on** |

Writing the number to `GPIOA->ODR` puts bit 0 on PA0, bit 1 on PA1, and so on.

## The registers, explained

Nothing new: this lab uses the registers of lessons 3.2 to 3.4. The values to check when it runs:

| Register | Crystal path | Fallback path |
|---|---|---|
| RCC_CR | HSEON, HSERDY, PLLON, PLLRDY set | HSEON clear, PLLON, PLLRDY set |
| RCC_CFGR (without MCO) | 0x001D 840A | 0x0038 840A |
| FLASH_ACR | 0x32 | 0x32 |
| SysTick LOAD | 71 999 | 63 999 |

```bits
RCC_CFGR
21:18 PLLMUL = 0111 x 9 (fallback: 1110, x 16)
16 PLLSRC = 1 the HSE (fallback: 0, HSI / 2)
3:2 SWS = 10 the PLL is in use
```

## The code

```c
#include <stdint.h>
#include "stm32f1.h"

static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }

static uint32_t system_hz = 8000000;              /* the CPU clock: every timing calculation starts here */

static void systick_1ms(void) {
    SysTick->LOAD = system_hz / 1000 - 1;
    SysTick->VAL = 0;
    SysTick->CTRL = 7;
}

static int hse_start(void) {                      /* 1: the crystal runs, 0: no crystal */
    RCC->CR |= RCC_CR_HSEON;
    for (uint32_t n = 0; !(RCC->CR & RCC_CR_HSERDY); n++)
        if (n > 100000) { RCC->CR &= ~RCC_CR_HSEON; return 0; }
    return 1;
}

static void clock_init(void) {                    /* 72 MHz from the crystal, else 64 MHz from the HSI */
    int xtal = hse_start();
    FLASH->ACR = FLASH_ACR_PRFTBE | 2;             /* 2 wait states: right for 64 and for 72 MHz */
    RCC->CFGR = RCC_CFGR_PPRE1_DIV2                /* APB1 at 36 (or 32) MHz */
              | RCC_CFGR_ADCPRE_DIV6
              | (xtal ? RCC_CFGR_PLLSRC | RCC_CFGR_PLLMULL9      /* 8 MHz x 9 */
                      : RCC_CFGR_PLLMULL16);                    /* 8 MHz / 2 x 16 */
    RCC->CR |= RCC_CR_PLLON;
    while (!(RCC->CR & RCC_CR_PLLRDY)) { }
    RCC->CFGR |= RCC_CFGR_SW_PLL;
    while ((RCC->CFGR & RCC_CFGR_SWS_Msk) != RCC_CFGR_SWS_PLL) { }
    system_hz = xtal ? 72000000 : 64000000;
}

static uint32_t loops_in(uint32_t n_ms) {
    uint32_t count = 0, t = ms;
    while (ms == t) { }
    t = ms;
    while (ms - t < n_ms) count++;
    return count;
}

int main(void) {
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_IOPCEN;
    GPIOA->CRL = 0x22222222;                       /* PA0-PA7: the LED bar */
    gpio_cfg(GPIOC, 13, GPIO_OUT_PP_2MHZ);
    GPIOC->BSRR = 1u << 13;                        /* board LED off */

    systick_1ms();                                 /* 1 ms at 8 MHz */
    uint32_t slow = loops_in(50);
    clock_init();
    systick_1ms();                                 /* 1 ms at the new clock */
    uint32_t fast = loops_in(50);
    GPIOA->ODR = (fast + slow / 2) / slow;         /* the speed-up, in binary */

    gpio_cfg(GPIOA, 8, GPIO_AF_PP_50MHZ);          /* MCO: the PLL / 2 on PA8 */
    RCC->CFGR |= RCC_CFGR_MCO_PLLCLK_DIV2;

    uint32_t flashes = system_hz == 72000000 ? 1 : 2;
    for (;;) {                                     /* one flash a second, or two as a warning */
        uint32_t t0 = ms;
        for (uint32_t i = 0; i < flashes; i++) {
            GPIOC->BRR = 1u << 13;  while (ms - t0 < 200 * i + 100) { }
            GPIOC->BSRR = 1u << 13; while (ms - t0 < 200 * i + 200) { }
        }
        while (ms - t0 < 1000) { }
    }
}
```

### Line by line

1. `system_hz` starts at 8 000 000, the clock after reset, so `systick_1ms()` is right even before `clock_init()`.
2. `hse_start()` is lesson 3.2's start with a time-out, now returning a result instead of deciding what to do.
3. `clock_init()` sets everything both paths share, then chooses the PLL's source and multiplier with one `? :`. It writes `system_hz` only once the switch is confirmed.
4. `systick_1ms()` is called again after the switch: the same function, the new `system_hz`, still 1 ms.
5. `(fast + slow / 2) / slow` is the rounded speed-up, written straight to the LED bar.
6. The LED loop measures everything from `t0`, the start of each second, so the pattern never drifts.

## Try it

[Open in simulator](/simulator/?lesson=stm32-blue-pill-3-6)

### Step by step

1. Build and Run. After about 0.1 s the LED bar shows 0000 1000: PA3 lit, 8.
2. The status bar shows 72 MHz; the board's LED flashes once a second.
3. The oscilloscope on PA8 measures 36 MHz: the PLL's 72 MHz halved by MCO.
4. CPU Registers: the RCC line shows PCLK1 36 MHz and SysTick `load 71999`.

### Your tasks

1. **Kill the crystal.** In `hse_start()`, add `RCC->CR |= RCC_CR_HSEBYP;` before HSEON (lesson 3.2 explains why this stops the crystal). Expected: two flashes a second, the status bar at 64 MHz, the oscilloscope at 32 MHz, and the bar at 8: 64 / 8.
2. **A third gear.** Add a parameter to `clock_init()` for the multiplier, and try × 6 (48 MHz). Set FLASH_ACR from the table in lesson 3.4 instead of a fixed 2. The bar should read 6.
3. **The ADC rule.** At 48 MHz, which ADCPRE keeps the ADC clock at 14 MHz or less while being as fast as possible? (Hint: 48 / 4 = 12.)
4. **Measure longer.** Change both measurements to 200 ms. Does the ratio change? Why should it not?

## Mistakes the simulator catches

- **SysTick not updated after the switch.** What you see: the bar shows 1 instead of 8, because the second measurement's "50 ms" is really 5.6 ms. Why: the reload is still 7 999 at 72 MHz. Fix: call `systick_1ms()` after `clock_init()`.
- **`system_hz` written before the switch.** What you see: nothing wrong, until the fallback path or a failed lock: then every setting built on it is wrong. Fix: write it only once SWS confirms.
- **Wait states or APB1 forgotten in one path.** What you see: the warnings of lessons 3.3 to 3.5, only on that path. Fix: put the shared settings before the choice, as here.
- **Dividing by zero.** If `slow` were 0 the division would fault. It cannot be here (the loop always runs), but it is why measuring code should check its inputs.

## Check yourself

1. Why does `system_hz` start at 8 000 000 and not 0?
2. What does the bar show on the fallback path, and why?
3. Why is the ratio on a real board lower than on the simulator?
4. Which two settings differ between the crystal and the fallback path?
5. What does `(fast + slow / 2) / slow` do that `fast / slow` does not?
6. A colleague's code sets `SysTick->LOAD = 72000 - 1;` by hand. What goes wrong on a board whose crystal failed?

### Answers

1. At reset the chip runs at 8 MHz from the HSI, and `systick_1ms()` is used before `clock_init()`; 0 would give a reload of −1.
2. 8: the CPU runs at 64 MHz, 8 times its 8 MHz start.
3. The flash's wait states slow the loop's jumps at 72 MHz; the simulator checks them but does not model the delay.
4. PLLSRC (HSE or HSI / 2) and PLLMUL (× 9 or × 16).
5. It rounds to the nearest whole number instead of always rounding down.
6. On the 64 MHz fallback, every "millisecond" lasts 1.125 ms: all timing is 12.5 % slow. With `system_hz` it would still be 1 ms.
