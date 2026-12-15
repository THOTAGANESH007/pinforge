---
id: stm32-blue-pill-10-2
course: stm32-blue-pill
status: published
writer: PinForge team
circuit: mpu PB7 PB6
test: run 5ms; run 20ms; expect serial "100 kHz: FREQ 36, CCR 180, TRISE 37 -> WHO_AM_I 0x68 in 39"; expect serial "400 kHz: FREQ 36, CCR 30 + F/S, TRISE 11 -> WHO_AM_I 0x68 in 9"
tested: 2026-12-15
seo_title: STM32F103 I2C set-up: pins, clocks, CR2.FREQ, the CCR formula for 100 kHz and 400 kHz, DUTY, TRISE, remapping and software reset
description: Setting up the STM32F103's I2C block, step by step. Open-drain alternate-function pins on PB6/PB7 (or PB8/PB9 remapped) and PB10/PB11, the APB1 clock, CR2.FREQ, computing CCR for standard mode and fast mode (with and without DUTY), TRISE from the maximum rise time, why CCR and TRISE are written with PE = 0, and measuring how long one register read takes at 100 and 400 kHz.
---
# The I2C block of the STM32F103

## What you will build

A set-up function that works out the I2C timing registers from the bus clock instead of using magic numbers. At 72 MHz (APB1 = 36 MHz) it sets I2C1 for 100 kHz and then 400 kHz, reads the MPU-6050's WHO_AM_I each time, and measures how long the read took:

```text
PCLK1 36 MHz
100 kHz: FREQ 36, CCR 180, TRISE 37 -> WHO_AM_I 0x68 in 390 us
400 kHz: FREQ 36, CCR 30 + F/S, TRISE 11 -> WHO_AM_I 0x68 in 98 us
```

### What you will learn

- The pins of I2C1 and I2C2, the remap option, and why they must be alternate-function open-drain.
- The three timing registers: CR2.FREQ, CCR and TRISE, and their formulas.
- Standard mode and fast mode, and the DUTY bit.
- The order of the set-up, and how to reset a confused I2C block.
- How long an I2C transfer really takes.

### Before you start

Lesson 10.1 (how I2C works) and lessons 3.3 and 3.5 (clocks and bus prescalers).

## In simple words

> The I2C block makes the SCL clock by counting APB1 clock cycles. You tell it how fast APB1 runs (FREQ), how many cycles each half of SCL lasts (CCR), and how long the bus needs to rise (TRISE).

The block does not know the speed of your bus wires or your pull-up resistors; it only knows its own clock. So the program has to translate "I want 100 kHz" into "180 cycles of 36 MHz for the high part and 180 for the low part". Get it wrong and the bus runs at the wrong speed, or not at all.

### Words to know

| Word | Meaning |
|---|---|
| PCLK1 | The APB1 bus clock that feeds I2C1 and I2C2 |
| FREQ | CR2 bits 5:0: PCLK1 in MHz (2 to 36) |
| CCR | Clock control register: the SCL high and low times, in PCLK1 cycles |
| F/S | CCR bit 15: 0 = standard mode (up to 100 kHz), 1 = fast mode (up to 400 kHz) |
| DUTY | CCR bit 14: fast mode low/high ratio, 2:1 (0) or 16:9 (1) |
| TRISE | The maximum SCL rise time in PCLK1 cycles, + 1 |
| SWRST | CR1 bit 15: puts the I2C block back to its reset state |

## How it works

### Pins

| Block | SCL | SDA | Remap |
|---|---|---|---|
| I2C1 | PB6 | PB7 | AFIO_MAPR bit 1 (I2C1_REMAP): PB8 / PB9 |
| I2C2 | PB10 | PB11 | none |

Both pins must be **alternate-function open-drain** (CNF = 11): alternate function so that the I2C block, not ODR, drives them; open-drain because I2C devices may only pull low. The pull-up resistors are outside (usually on the sensor modules).

### FREQ: tell the block its clock

CR2.FREQ is PCLK1 in MHz: 8 after reset (APB1 = 8 MHz), 36 at the usual 72 MHz set-up. The block uses it for its internal timings (data set-up and hold times). It must be at least 2 MHz for standard mode and 4 MHz for fast mode.

### CCR: the SCL frequency

```formula
@caption RM0008 26.6.8: SCL high and low times in PCLK1 periods, and CCR for a target frequency
standard mode:          T_high = T_low = CCR × T_PCLK1        →  CCR = PCLK1 / (2 × f) = 36 MHz / 200 kHz = 180
fast mode, DUTY = 0:    T_low = 2 × T_high, T_high = CCR × T_PCLK1  →  CCR = PCLK1 / (3 × f) = 36 MHz / 1.2 MHz = 30
fast mode, DUTY = 1:    T_low : T_high = 16 : 9                →  CCR = PCLK1 / (25 × f)
```

```timeline
@caption SCL in the two modes the program uses: standard mode is symmetrical, fast mode spends twice as long low as high
@scale 0 10
@unit µs
@ticks 0, 2.5, 5, 7.5, 10
100 kHz: 0-5 "low 5 µs" w, 5-10 "high 5 µs" b
400 kHz: 0-1.67 "low" w, 1.67-2.5 "high" b, 2.5-4.17 "low" w, 4.17-5 "high" b, 5-6.67 "low" w, 6.67-7.5 "high" b, 7.5-9.17 "low" w, 9.17-10 "high" b
```

Why is fast mode lopsided? The I2C specification asks for at least 1.3 µs low and 0.6 µs high at 400 kHz: the low part needs the extra time because data changes then. 1.67 µs and 0.83 µs meet both.

| PCLK1 | 100 kHz (standard) | 400 kHz (fast, DUTY = 0) |
|---|---|---|
| 8 MHz (after reset) | CCR = 40 | CCR = 6 (444 kHz!) or 7 (381 kHz) |
| 36 MHz | CCR = 180 | CCR = 30 + F/S |

At 8 MHz, 400 kHz cannot be hit: 6 gives 444 kHz, above the limit; use 7. Exact 400 kHz needs a PCLK1 that divides well, such as 36 MHz. DUTY = 1 exists to reach 400 kHz from clocks that are multiples of 10 MHz.

### TRISE: the rise time

```formula
@caption RM0008 26.6.9: the maximum SCL rise time of the bus, in PCLK1 cycles, plus 1
standard mode (1000 ns):  TRISE = FREQ + 1 = 37          fast mode (300 ns):  TRISE = FREQ × 0.3 + 1 = 10 + 1 = 11
```

After letting SCL go, the block waits TRISE cycles before it starts timing the high part, giving the pull-up time to raise the line. If TRISE is too small for a slow bus, each high period starts counting late and the SCL clock runs slower than planned. TRISE values are the maxima the I2C specification allows, so the formula above is right for any bus that meets the specification.

### Order of the set-up

1. Clocks: port B (APB2) and I2C1 (APB1, bit 21).
2. Pins: alternate-function open-drain.
3. With PE = 0: FREQ, CCR, TRISE. RM0008 allows CCR and TRISE to be written **only while the peripheral is disabled**.
4. PE = 1.

To change speed later, clear PE first, as the program does. If the block ever gets confused (BUSY stuck after a glitch, a START that never comes), set SWRST in CR1, clear it, and set everything up again (lesson 10.5).

### How long does a transfer take?

A register read is: START, address, register number, repeated START, address, data, STOP: four bytes of 9 bits plus the START and STOP conditions, about 39 SCL periods. At 100 kHz that is 390 µs; at 400 kHz, 98 µs. Reading 14 bytes of motion data at once takes about 1.6 ms at 100 kHz and 0.4 ms at 400 kHz: a good reason to use fast mode when the devices support it (most do).

## The registers, explained

### I2C_CR2 and I2C_CCR

```bits
I2C_CCR (400 kHz at 36 MHz)
15 F/S = 1 fast mode
14 DUTY = 0 low = 2 x high
11:0 CCR = 30 high time = 30 cycles of 36 MHz
```

```bits
I2C_CR2 (the part used here)
10 ITBUFEN = 0 buffer interrupts (lesson 10.5)
9 ITEVTEN = 0 event interrupts
8 ITERREN = 0 error interrupts
5:0 FREQ = 100100 36 MHz
```

### This program's values

| Register | 100 kHz | 400 kHz |
|---|---|---|
| I2C1_CR2.FREQ | 36 | 36 |
| I2C1_CCR | 180 | 0x801E (F/S + 30) |
| I2C1_TRISE | 37 | 11 |
| I2C1_CR1 | PE | PE |
| GPIOB_CRL, PB6 / PB7 | 0xE (AF open-drain, 2 MHz) | same |

## The code

```c
#include <stdint.h>
#include "stm32f1.h"

static void clock_72mhz(void) {                      /* lesson 3.3: SYSCLK 72 MHz, PCLK1 = 36 MHz, PCLK2 = 72 MHz */
    RCC->CR |= RCC_CR_HSEON;
    while (!(RCC->CR & RCC_CR_HSERDY)) { }
    FLASH->ACR = FLASH_ACR_PRFTBE | 2;
    RCC->CFGR = RCC_CFGR_PPRE1_DIV2 | RCC_CFGR_PLLSRC | RCC_CFGR_PLLMULL9;
    RCC->CR |= RCC_CR_PLLON;
    while (!(RCC->CR & RCC_CR_PLLRDY)) { }
    RCC->CFGR |= RCC_CFGR_SW_PLL;
    while ((RCC->CFGR & RCC_CFGR_SWS_Msk) != RCC_CFGR_SWS_PLL) { }
}
#define PCLK1 36000000u

static void uart_putc(char c) { while (!(USART1->SR & USART_SR_TXE)) { } USART1->DR = (uint8_t)c; }
static void uart_puts(const char *s) { while (*s) uart_putc(*s++); }
static void uart_uint(uint32_t v) { char b[11]; int i = 0; do { b[i++] = '0' + v % 10; v /= 10; } while (v); while (i) uart_putc(b[--i]); }
static void uart_hex8(uint32_t v) { uart_puts("0x"); uart_putc("0123456789ABCDEF"[(v >> 4) & 15]); uart_putc("0123456789ABCDEF"[v & 15]); }

/* Set up I2C1 for 100 kHz (standard mode) or 400 kHz (fast mode), from the APB1 clock. RM0008 26.6.2, 26.6.8, 26.6.9. */
static void i2c1_setup(uint32_t hz) {
    uint32_t mhz = PCLK1 / 1000000u;                 /* 36 */
    uint32_t ccr, trise;
    if (hz <= 100000u) {                             /* standard mode: high = low = CCR x T(PCLK1) */
        ccr = PCLK1 / (2u * hz);                     /* 36 MHz / 200 kHz = 180 */
        if (ccr < 4) ccr = 4;
        trise = mhz + 1;                             /* 1000 ns max rise time: 36 + 1 = 37 */
    } else {                                         /* fast mode, DUTY = 0: low = 2 x high, high = CCR x T */
        ccr = PCLK1 / (3u * hz);                     /* 36 MHz / 1.2 MHz = 30 */
        if (ccr < 4) ccr = 4;
        ccr |= I2C_CCR_FS;                           /* F/S = 1: fast mode */
        trise = mhz * 300u / 1000u + 1;              /* 300 ns max rise time: 10.8 -> 10, + 1 = 11 */
    }
    I2C1->CR1 = 0;                                   /* PE = 0: CCR and TRISE may only be written now */
    I2C1->CR2 = mhz;                                 /* FREQ: the APB1 clock in MHz */
    I2C1->CCR = ccr;
    I2C1->TRISE = trise;
    I2C1->CR1 = I2C_CR1_PE;
    uart_uint(hz / 1000); uart_puts(" kHz: FREQ "); uart_uint(mhz); uart_puts(", CCR "); uart_uint(ccr & 0xFFFu);
    if (ccr & I2C_CCR_FS) uart_puts(" + F/S");
    uart_puts(", TRISE "); uart_uint(trise);
}

static uint8_t i2c_read_reg(uint8_t addr7, uint8_t reg) {   /* lesson 10.1's register read */
    I2C1->CR1 |= I2C_CR1_START;
    while (!(I2C1->SR1 & I2C_SR1_SB)) { }
    I2C1->DR = (uint8_t)(addr7 << 1);
    while (!(I2C1->SR1 & I2C_SR1_ADDR)) { }
    (void)I2C1->SR2;
    I2C1->DR = reg;
    while (!(I2C1->SR1 & I2C_SR1_BTF)) { }
    I2C1->CR1 |= I2C_CR1_START;
    while (!(I2C1->SR1 & I2C_SR1_SB)) { }
    I2C1->DR = (uint8_t)((addr7 << 1) | 1);
    while (!(I2C1->SR1 & I2C_SR1_ADDR)) { }
    I2C1->CR1 &= ~I2C_CR1_ACK;
    (void)I2C1->SR2;
    I2C1->CR1 |= I2C_CR1_STOP;
    while (!(I2C1->SR1 & I2C_SR1_RXNE)) { }
    uint8_t v = (uint8_t)I2C1->DR;
    while (I2C1->SR2 & I2C_SR2_BUSY) { }             /* until the STOP is out */
    return v;
}

int main(void) {
    clock_72mhz();
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_IOPBEN | RCC_APB2ENR_USART1EN;
    RCC->APB1ENR |= RCC_APB1ENR_I2C1EN;
    gpio_cfg(GPIOA, 9, GPIO_AF_PP_2MHZ);
    USART1->BRR = 625; USART1->CR1 = USART_CR1_UE | USART_CR1_TE;   /* 115 200 baud at 72 MHz */
    gpio_cfg(GPIOB, 6, GPIO_AF_OD_2MHZ);             /* SCL */
    gpio_cfg(GPIOB, 7, GPIO_AF_OD_2MHZ);             /* SDA */
    CoreDebug->DEMCR |= CoreDebug_DEMCR_TRCENA_Msk;
    DWT->CTRL |= DWT_CTRL_CYCCNTENA_Msk;

    uart_puts("PCLK1 "); uart_uint(PCLK1 / 1000000u); uart_puts(" MHz\r\n");
    static const uint32_t speeds[] = { 100000u, 400000u };
    for (int i = 0; i < 2; i++) {
        i2c1_setup(speeds[i]);
        uint32_t t0 = DWT->CYCCNT;
        uint8_t who = i2c_read_reg(0x68, 0x75);
        uint32_t us = (DWT->CYCCNT - t0) / 72u;
        uart_puts(" -> WHO_AM_I "); uart_hex8(who); uart_puts(" in "); uart_uint(us); uart_puts(" us\r\n");
    }
    for (;;) { }
}
```

### Line by line

1. `clock_72mhz()` gives PCLK1 = 36 MHz (APB1 divided by 2), as in lesson 3.3.
2. `i2c1_setup()` computes CCR and TRISE for the requested speed. Standard mode: CCR = PCLK1 / (2f), TRISE = FREQ + 1. Fast mode: CCR = PCLK1 / (3f) with F/S, TRISE = FREQ × 0.3 + 1. CCR is never below 4, the minimum the reference manual allows in these modes.
3. It clears PE before writing CCR and TRISE, then sets PE again.
4. `i2c_read_reg()` is lesson 10.1's register read, now also waiting for BUSY to clear, so the STOP is complete before the timing ends.
5. `main` sets up USART1 for 115 200 baud at 72 MHz (BRR = 625, lesson 9.2), the I2C pins, and the DWT counter, then tries both speeds.

## Try it

[Open in simulator](/simulator/?lesson=stm32-blue-pill-10-2)

### Step by step

1. Build and Run: both speeds read 0x68, the second about four times faster.
2. Open the Logic Analyzer and measure one SCL period on PB6 in each part: 10 µs, then 2.5 µs.
3. Compare the low and high parts of SCL at 400 kHz: about 1.67 µs low and 0.83 µs high.

### Experiments

- **A wrong idea of the clock.** In `clock_72mhz()` change `RCC_CFGR_PPRE1_DIV2` to `RCC_CFGR_PPRE1_DIV4` (APB1 = 18 MHz) but leave `#define PCLK1 36000000u`. The values printed are the same, but every SCL period is now twice as long: the reads take 780 µs and 195 µs. The block only counts cycles; it cannot know the program's idea of PCLK1 is wrong.
- **FREQ = 0.** Write 0 to CR2: the simulator refuses the START and says that CR2.FREQ must be set to the PCLK1 frequency in MHz.
- **DUTY = 1.** Use `ccr = PCLK1 / (25 * hz)` with F/S and DUTY: 36 MHz / 10 MHz = 3.6 rounds down to 3, giving 480 kHz: too fast. Which CCR is the closest legal one?
- **Remap.** Set AFIO_MAPR bit 1 (with AFIO's clock on) and move the pins to PB8/PB9 in the program and the circuit.

## Mistakes the simulator catches

- **FREQ missing or out of range.** What you see: "START ignored: CR2.FREQ is 0 MHz: it must be set to the PCLK1 frequency in MHz ...".
- **Fast mode with too slow a clock.** What you see: "START ignored: PCLK1 is 2 MHz, but fast mode needs at least 4 MHz".
- **Pins not alternate-function open-drain.** What you see: "arbitration lost (ARLO): SCL and SDA are not set to alternate-function open-drain outputs ...".
- **I2C1's clock off** (APB1ENR bit 21): the registers ignore writes, the program waits for SB for ever.

## Check yourself

1. Which register tells the I2C block how fast its own clock is, and what is its value after reset?
2. Compute CCR for 100 kHz at PCLK1 = 8 MHz, and TRISE for standard mode at the same clock.
3. Why is fast mode's SCL not symmetrical?
4. Why must PE be 0 while CCR and TRISE are written?
5. A 6-byte read takes how long at 400 kHz, roughly?
6. Your I2C works at 8 MHz, but after switching to 72 MHz every transfer is very slow. What did you forget?

### Answers

1. CR2.FREQ; after reset it is 0, so the program must set it (8 for the 8 MHz APB1 clock after reset).
2. CCR = 8 MHz / 200 kHz = 40; TRISE = 8 + 1 = 9.
3. The specification needs at least 1.3 µs low and 0.6 µs high at 400 kHz; a 2:1 split meets both at 2.5 µs per period.
4. The reference manual allows writing them only with the peripheral disabled; changing them while a transfer runs could produce an invalid clock.
5. Address + register, repeated START, address + 6 data bytes: about 9 × 9 + 3 = 84 SCL periods, about 210 µs.
6. FREQ, CCR and TRISE were computed for 8 MHz. Recompute them for PCLK1 = 36 MHz (FREQ 36, CCR 180, TRISE 37).
