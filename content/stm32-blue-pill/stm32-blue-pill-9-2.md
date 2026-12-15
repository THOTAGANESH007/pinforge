---
id: stm32-blue-pill-9-2
course: stm32-blue-pill
status: published
writer: PinForge team
test: run 5ms; run 200ms; expect serial "USART1 on APB2, PCLK2 = 72 MHz"; expect serial "115200: BRR 625 = 0x271 (USARTDIV 39 + 1/16), 115200 baud, error +0.00 %"; expect serial "115200: BRR 313 = 0x139 (USARTDIV 19 + 9/16), 115016 baud, error -0.16 %"
tested: 2026-12-15
seo_title: STM32F103 USART baud rate: the BRR register, USARTDIV mantissa and fraction, PCLK1 vs PCLK2, baud rate error and receiver tolerance
description: How the STM32F103 USART makes its baud rate. The formula baud = PCLK / (16 × USARTDIV), how BRR stores USARTDIV as 12 bits plus sixteenths, why USART1 (APB2) and USART2/3 (APB1) need different BRR values, how to compute BRR from the RCC settings, the error of each setting, the receiver's tolerance, and the classic "garbage after changing the clock" bug.
---
# BRR: the baud rate

## What you will build

A program that runs the Blue Pill at 72 MHz, **works out** the bus clocks from the RCC registers, and prints a table of BRR values for common baud rates on both buses, with the baud rate each one really gives and its error:

```text
USART1 on APB2, PCLK2 = 72 MHz
  115200: BRR 625 = 0x271 (USARTDIV 39 + 1/16), 115200 baud, error +0.00 %
USART2 and USART3 on APB1, PCLK1 = 36 MHz
  115200: BRR 313 = 0x139 (USARTDIV 19 + 9/16), 115016 baud, error -0.16 %
```

After this lesson you will be able to set any baud rate on any USART at any clock, and to tell in advance whether it will work.

### What you will learn

- The baud rate formula of the STM32F1 USART.
- How BRR holds USARTDIV: a whole part and sixteenths.
- Which bus clock each USART uses, and how to read it from RCC_CFGR.
- How to compute the error of a BRR value, and how much error a receiver tolerates.
- Why changing the system clock breaks the serial port, and how to avoid it.

### Before you start

Lessons 9.1 (the frame) and 3.5 (bus prescalers).

## In simple words

> The USART does not know what "115 200" is. It only knows its bus clock and one number, BRR: "make one bit last BRR clock cycles".

At 72 MHz, one bit of 115 200 baud lasts 72 000 000 / 115 200 = 625 clock cycles. So BRR = 625. That is really all there is to it: **BRR = bus clock / baud rate**, rounded.

The reference manual describes the same thing in a more roundabout way, with a number called USARTDIV that is BRR divided by 16 (the USART samples each bit 16 times). The register just holds USARTDIV with four binary places after the point, which is the same as BRR.

Two things make it tricky in practice: the USARTs do not all run from the same clock, and when the program changes the clock, the bit length changes with it.

### Words to know

| Word | Meaning |
|---|---|
| fCK | The USART's clock: PCLK2 for USART1, PCLK1 for USART2 and USART3 |
| USARTDIV | fCK / (16 × baud): a number with a fraction |
| DIV_Mantissa | BRR bits 15:4: USARTDIV's whole part |
| DIV_Fraction | BRR bits 3:0: USARTDIV's fraction, in sixteenths |
| Baud error | (real baud − wanted baud) / wanted baud |

## How it works

### The formula

```formula
@caption The reference manual's formula (RM0008, 27.3.4) and what it means for BRR
baud = fCK / (16 × USARTDIV)     →     BRR = 16 × USARTDIV = fCK / baud
72 MHz / 115200 = 625 = 0x271:  mantissa 0x27 = 39, fraction 0x1 = 1/16,  USARTDIV = 39.0625
```

```bits
USART_BRR
15:4 DIV_Mantissa = 0x027 39: the whole part
3:0 DIV_Fraction = 0x1 1/16: the fraction
```

So `USART1->BRR = 72000000 / 115200;` is correct. Rounding to the nearest whole number, `(fCK + baud / 2) / baud`, keeps the error as small as possible.

### Which clock?

| USART | Bus | Clock after reset (8 MHz HSI) | With lesson 3.3's 72 MHz set-up |
|---|---|---|---|
| USART1 | APB2 | 8 MHz | PCLK2 = 72 MHz |
| USART2 | APB1 | 8 MHz | PCLK1 = 36 MHz |
| USART3 | APB1 | 8 MHz | PCLK1 = 36 MHz |

The same baud rate needs **different BRR values** on USART1 and USART2 once the APB1 prescaler is 2: 625 against 313. Copying USART1's code to USART2 without changing BRR gives exactly half the baud rate.

Instead of typing the clock in, the program reads the prescalers from RCC_CFGR: PPRE1 (bits 10:8) for APB1 and PPRE2 (bits 13:11) for APB2. Values 0 to 3 mean "divide by 1"; 4, 5, 6 and 7 mean 2, 4, 8 and 16.

### How big an error is too big?

BRR is a whole number, so most baud rates cannot be hit exactly. The error is:

```formula
@caption The real baud rate of a BRR value, and its error
real baud = fCK / BRR = 36 000 000 / 313 = 115 016     error = (115 016 − 115 200) / 115 200 = −0.16 %
```

The receiver samples each bit in its middle, timed from the start bit. A rate error moves the sampling point a little at every bit; by the stop bit (bit 9.5 of the frame) it must still be inside the right bit. The reference manual's tolerance table gives about 3 to 4.4 % in total, depending on the word length, on whether BRR has a fraction and on whether the noise flag counts as an error. That budget is shared between the two sides, so:

| Error of one side | Verdict |
|---|---|
| under 1 % | fine with any partner |
| 1 to 2 % | works with an accurate partner |
| over 2 to 3 % | unreliable or garbage |

The internal HSI oscillator itself is only accurate to 1 or 2 % at room temperature (and worse over the full temperature range), which eats into the budget: for reliable serial links at high speed, run from the crystal (HSE), as lesson 3.3 does.

### Limits

With USARTDIV at least 1 (BRR ≥ 16), the fastest rate is fCK / 16: 4.5 Mbit/s for USART1 at 72 MHz and 2.25 Mbit/s for USART2 and USART3 at 36 MHz. At the top end the steps are coarse: BRR 16, 17, 18 give 4.5, 4.24 and 4 Mbit/s, nothing in between.

### The classic bug: changing the clock after setting BRR

```flow
@caption BRR counts bus clock cycles: if the clock changes afterwards, the baud rate changes with it
init[uart_init() at 8 MHz\nBRR = 69] -> clk[clock_72mhz()\nPCLK2 becomes 72 MHz]
clk -> bad[one bit = 69 cycles of 72 MHz\n= 1 043 478 baud: garbage]
```

Always set the clock first and the USART after it, or recompute BRR after every clock change. Computing BRR from the RCC registers, as this program does, makes the code right even if someone changes the clock set-up later.

## The registers, explained

### RCC_CFGR (the bus prescalers)

```bits
RCC_CFGR
13:11 PPRE2 = 000 APB2 = HCLK / 1: USART1
10:8 PPRE1 = 100 APB1 = HCLK / 2: USART2, USART3
7:4 HPRE = 0000 HCLK = SYSCLK / 1
```

### This program's values

| Register | Value | Meaning |
|---|---|---|
| RCC_CFGR | PPRE1 = 100, PLL × 9 from HSE | 72 MHz, APB1 36 MHz, APB2 72 MHz |
| USART1_BRR | 625 = 0x271 | 115 200 baud from 72 MHz |
| USART1_CR1 | UE, TE | on, transmitter only |

## The code

```c
#include <stdint.h>
#include "stm32f1.h"

static void clock_72mhz(void) {                      /* lesson 3.3: SYSCLK 72 MHz, APB1 = 36 MHz, APB2 = 72 MHz */
    RCC->CR |= RCC_CR_HSEON;
    while (!(RCC->CR & RCC_CR_HSERDY)) { }
    FLASH->ACR = FLASH_ACR_PRFTBE | 2;
    RCC->CFGR = RCC_CFGR_PPRE1_DIV2 | RCC_CFGR_PLLSRC | RCC_CFGR_PLLMULL9;
    RCC->CR |= RCC_CR_PLLON;
    while (!(RCC->CR & RCC_CR_PLLRDY)) { }
    RCC->CFGR |= RCC_CFGR_SW_PLL;
    while ((RCC->CFGR & RCC_CFGR_SWS_Msk) != RCC_CFGR_SWS_PLL) { }
}

/* The bus clocks, worked out from RCC_CFGR instead of being typed in (HCLK = 72 MHz: no AHB prescaler) */
#define HCLK 72000000u
static uint32_t apb_div(uint32_t ppre) { return ppre < 4 ? 1u : 2u << (ppre - 4); }   /* 0xx: 1, 100: 2, 101: 4, 110: 8, 111: 16 */
static uint32_t pclk1(void) { return HCLK / apb_div((RCC->CFGR >> 8) & 7u); }        /* PPRE1, bits 10:8: USART2, USART3 */
static uint32_t pclk2(void) { return HCLK / apb_div((RCC->CFGR >> 11) & 7u); }       /* PPRE2, bits 13:11: USART1 */

/* BRR = bus clock / baud, rounded: the top 12 bits are USARTDIV's whole part, the low 4 bits its sixteenths */
static uint32_t brr_for(uint32_t pclk, uint32_t baud) { return (pclk + baud / 2) / baud; }

static void uart_putc(char c) { while (!(USART1->SR & USART_SR_TXE)) { } USART1->DR = (uint8_t)c; }
static void uart_puts(const char *s) { while (*s) uart_putc(*s++); }
static void uart_int(int32_t v) { char b[12]; int i = 0; uint32_t u = v < 0 ? -(uint32_t)v : (uint32_t)v;
    do { b[i++] = '0' + u % 10; u /= 10; } while (u); if (v < 0) uart_putc('-'); while (i) uart_putc(b[--i]); }
static void uart_hex(uint32_t v) { uart_puts("0x"); int s = 28; while (s > 0 && !(v >> s)) s -= 4;
    for (; s >= 0; s -= 4) uart_putc("0123456789ABCDEF"[(v >> s) & 15]); }

static void row(uint32_t pclk, uint32_t baud) {     /* one line of the table */
    uint32_t brr = brr_for(pclk, baud);
    uint32_t real = (pclk + brr / 2) / brr;          /* the baud rate this BRR really gives */
    int32_t d = ((int32_t)real - (int32_t)baud) * 10000;                     /* the error in 0.01 %, rounded */
    int32_t err = (d + (d < 0 ? -(int32_t)baud / 2 : (int32_t)baud / 2)) / (int32_t)baud;
    uart_puts("  "); uart_int((int32_t)baud); uart_puts(": BRR "); uart_int((int32_t)brr);
    uart_puts(" = "); uart_hex(brr);
    uart_puts(" (USARTDIV "); uart_int((int32_t)(brr >> 4)); uart_puts(" + "); uart_int((int32_t)(brr & 15)); uart_puts("/16), ");
    uart_int((int32_t)real); uart_puts(" baud, error ");
    if (err < 0) { uart_putc('-'); err = -err; } else uart_putc('+');
    uart_int(err / 100); uart_putc('.'); uart_putc((char)('0' + err / 10 % 10)); uart_putc((char)('0' + err % 10)); uart_puts(" %\r\n");
}

int main(void) {
    clock_72mhz();
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_USART1EN;
    gpio_cfg(GPIOA, 9, GPIO_AF_PP_2MHZ);
    USART1->BRR = brr_for(pclk2(), 115200);          /* 625 at 72 MHz: exactly 115 200 baud */
    USART1->CR1 = USART_CR1_UE | USART_CR1_TE;

    static const uint32_t bauds[] = { 9600, 57600, 115200, 230400, 921600 };
    uart_puts("USART1 on APB2, PCLK2 = "); uart_int((int32_t)(pclk2() / 1000000)); uart_puts(" MHz\r\n");
    for (unsigned i = 0; i < sizeof bauds / sizeof bauds[0]; i++) row(pclk2(), bauds[i]);
    uart_puts("USART2 and USART3 on APB1, PCLK1 = "); uart_int((int32_t)(pclk1() / 1000000)); uart_puts(" MHz\r\n");
    for (unsigned i = 0; i < sizeof bauds / sizeof bauds[0]; i++) row(pclk1(), bauds[i]);
    for (;;) { }
}
```

### Line by line

1. `clock_72mhz()` is lesson 3.3's set-up: 72 MHz from the crystal, APB1 divided by 2. It runs **before** any USART set-up.
2. `apb_div()` turns a 3-bit prescaler field into a divider: 0 to 3 mean 1, 4 means 2, 5 means 4, and so on (2 shifted left by field − 4).
3. `pclk1()` and `pclk2()` read PPRE1 and PPRE2 from RCC_CFGR and divide HCLK.
4. `brr_for()` rounds fCK / baud to the nearest whole number.
5. USART1 is set to 115 200 baud with the computed value: 625.
6. `row()` computes BRR, the real baud rate fCK / BRR, and the error in hundredths of a percent, all in integers, and prints one line.
7. `uart_hex()` skips leading zeros, so 625 prints as 0x271.

## Try it

[Open in simulator](/simulator/?lesson=stm32-blue-pill-9-2)

### Step by step

1. Build and Run with the Serial Monitor at 115 200 baud: the two tables appear.
2. Compare the rows for 115 200: USART1 is exact, USART2 is 0.16 % slow. Both are fine.
3. Look at 921 600: still only 0.16 % off on both buses, because 72 MHz and 36 MHz divide well.

### Experiments

- **The classic bug.** Move the USART set-up (the gpio_cfg, BRR and CR1 lines) before `clock_72mhz()` and write BRR = 69 (right for 8 MHz). The Serial Monitor shows garbage, and the simulator notes that USART1 sends at about 1 043 478 baud while the monitor listens at 115 200.
- **Half speed.** Write BRR = 313 into USART1 (the value for USART2) and set the monitor to 230 400: the text is readable there. USART1 is running at twice the planned speed because its clock is twice as fast.
- **An odd clock.** Change the PLL to × 6 (48 MHz, HCLK 48000000): the program computes new values. Which baud rates now have the biggest error?
- **Too far off.** Write BRR = 650 at 72 MHz (110 769 baud, −3.8 %): the simulator's Serial Monitor, like a real receiver, no longer reads it correctly.

## Mistakes the simulator catches

- **BRR set for the wrong clock.** What you see: garbage, and "USART1 sends at ... baud but the Serial Monitor listens at 115200 baud, so the text arrives garbled". The number it gives tells you which clock BRR was computed for.
- **Clock changed after the USART was set up.** The same note, with the rate multiplied by the clock change.
- **BRR = 0** (forgotten). The reference manual requires USARTDIV of at least 1 (BRR of at least 16); with BRR = 0 the simulator sends nothing at all.

## Check yourself

1. What BRR gives 9 600 baud on USART1 at 8 MHz? What is the real rate and the error?
2. The same 9 600 baud on USART2 at 72 MHz system clock with PPRE1 = 100. What BRR?
3. BRR = 0x1D4C. What are DIV_Mantissa, DIV_Fraction and USARTDIV?
4. Why is computing BRR from RCC_CFGR safer than typing 625?
5. What is the fastest baud rate USART3 can make with a 36 MHz APB1?
6. A program prints correctly at 115 200 at 8 MHz, but garbage after a colleague adds `clock_72mhz()` at the end of the set-up. Why?

### Answers

1. 8 000 000 / 9 600 = 833.3 → 833: 9 603.8 baud, +0.04 %.
2. PCLK1 = 36 MHz: 36 000 000 / 9 600 = 3 750 (exact).
3. Mantissa 0x1D4 = 468, fraction 0xC = 12/16, USARTDIV = 468.75 (and 16 × 468.75 = 7 500 = 72 MHz / 9 600).
4. If the clock set-up changes, the value follows it automatically.
5. 36 MHz / 16 = 2.25 Mbit/s.
6. BRR = 69 was set for 8 MHz; at 72 MHz the same 69 cycles are 9 times shorter, so the USART sends at about 1 Mbit/s.
