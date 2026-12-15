---
id: stm32-blue-pill-8-3
course: stm32-blue-pill
status: published
writer: PinForge team
circuit: pot PA0
test: analog 0 1024; run 5ms; run 100ms; expect serial "not calibrated: 1037"; expect serial "calibration code in DR: 42"; expect serial "calibrated: 1024"
tested: 2026-12-15
seo_title: STM32F103 ADC calibration: CAL and RSTCAL, what self-calibration fixes, when to run it, and averaging
description: The STM32F103 ADC's built-in self-calibration: why an uncalibrated ADC reads with an offset, the RSTCAL and CAL bits, the calibration code left in DR, the 83-cycle timing, when to calibrate (after power-up, with ADON on for two ADC cycles), what it does not fix (gain, VDDA), and averaging several readings to reduce noise.
---
# Calibration

## What you will build

A before-and-after test of the ADC's self-calibration. A fixed voltage on **PA0**, a quarter of the range, is measured twice: once straight after power-up, once after calibration. Each measurement is the average of 16 readings, so noise does not hide the difference. The program prints:

```text
not calibrated: 1037
calibration code in DR: 42
calibrated: 1024
PA0: 1024
```

The input is exactly code 1 024 (0.825 V). Uncalibrated, the converter reads 13 codes too high in the simulator; calibrated, it reads 1 024. On your own board the uncalibrated error and the calibration code will be different numbers (every chip differs, and the simulator uses example values), but the lesson is the same: calibrate first.

### What you will learn

- What the ADC's offset error is, and where it comes from.
- How the self-calibration works and how long it takes.
- RSTCAL and CAL, and the rules for using them.
- When to calibrate, and when to calibrate again.
- What calibration does not fix.
- How averaging reduces noise, and what it costs.

### Before you start

Lesson 8.2 (one conversion).

## In simple words

> Before measuring anything, the ADC measures its own error, and from then on subtracts it.

The converter's test voltages come from a bank of tiny capacitors (the internal DAC of lesson 8.1). Manufacturing makes their sizes slightly uneven, so every chip's converter is a little off: it reads a few codes high or low, the **offset**. The STM32F103 can measure this itself: when you set the CAL bit, it runs an internal routine that finds the error and stores a correction code. Every later conversion has the correction applied.

It takes about 7 µs, costs one line of code, and should be done once after each power-up. There is no reason to skip it.

### Words to know

| Word | Meaning |
|---|---|
| Offset error | A constant shift of every reading |
| Gain error | A slope error: right near 0, wrong near the top |
| Self-calibration | The ADC measuring and correcting its own offset |
| Calibration code | The correction the ADC computed, left in DR |
| RSTCAL | CR2 bit 3: reset the calibration registers |
| CAL | CR2 bit 2: run the calibration |
| Averaging | Adding n readings and dividing by n |

## How it works

### The sequence

```flow
@caption Power-up and calibration
on[ADON = 1:\npower up] -> wait[wait at least\n2 ADC clock cycles]
wait -> rst[RSTCAL = 1:\nwait until 0]
rst -> cal[CAL = 1:\nwait until 0 (83 ADC cycles)]
cal -> code[the calibration\ncode is in DR]
code -> go[convert as usual]
```

| Step | Rule (RM0008, ADC chapter) |
|---|---|
| ADON must be 1 | CAL with the ADC off does nothing (the simulator warns) |
| At least 2 ADC clock cycles after ADON | otherwise the calibration is not valid (the simulator warns) |
| Wait for CAL to clear | the hardware clears it at the end: 83 ADC cycles, 6.9 µs at 12 MHz |
| No conversion during calibration | a start during CAL is ignored (a note) |
| RSTCAL first | optional after reset, recommended when calibrating again |

### The calibration code in DR

When CAL clears, DR holds the calibration code (7 bits). It is there for information; the ADC applies it by itself. One consequence: if a DMA channel is already set up to collect ADC results (lesson 8.5), it would take this code as a first "sample". Calibrate before enabling the DMA request.

### When to calibrate

| Situation | Calibrate? |
|---|---|
| After power-up (ADON from 0 to 1) | yes, always |
| After a reset | yes: the calibration is lost with the reset |
| The ADC was powered down (ADON = 0) and up again | yes, recommended |
| A large change of temperature or supply | recommended |
| Before every conversion | no: once is enough |

### What it does not fix

| Error | Calibration helps? | What does |
|---|---|---|
| Offset | yes | |
| Gain (slope) | no | measure a known voltage, or VREFINT (lesson 8.7) |
| VDDA not exactly 3.3 V | no: it is the reference | measure VREFINT and scale (lesson 8.7) |
| Noise | no | averaging, a longer sample time, a capacitor on the input |
| A high source resistance | no | a longer sample time (lesson 8.4) |

### How big is the error?

The data sheet's accuracy figures (a total error of a few LSB) are for a calibrated converter; without calibration the offset alone can be several LSB more, and it differs from chip to chip. A dozen codes is about 10 mV: harmless for a volume knob, a real error for a battery gauge that must tell 3.70 V from 3.68 V. The calibration costs 7 µs once, so the question "is it worth it?" never really arises.

### Averaging

Noise moves single readings up and down by a few codes. The average of n readings has about √n times less random noise: 16 readings, 4 times less. Each reading here takes (239.5 + 12.5) / 12 MHz = 21 µs, so 16 take 336 µs: no problem for a voltage that changes slowly. The sum of 16 12-bit codes fits easily in 32 bits; adding n / 2 before dividing rounds to the nearest code.

```formula
@caption Averaging n readings, with rounding
average = (sum of n readings + n / 2) / n
```

Averaging also hides the 13-code offset only if it is random; a constant offset survives any amount of averaging. That is why the two averaged measurements above differ by exactly the offset.

## The registers, explained

### ADC_CR2: calibration bits

```bits
ADC_CR2
3 RSTCAL = 1 reset the calibration (cleared by hardware when done)
2 CAL = 1 calibrate (cleared by hardware when done)
0 ADON = 1 must be on
```

### ADC_DR after calibration

```bits
ADC_DR
6:0 CALIBRATION CODE = 0101010 the correction (an example value)
```

| Register | When | Value |
|---|---|---|
| CR2 | power-up | ADON, EXTTRIG, EXTSEL = 111 |
| CR2 | RSTCAL, then CAL | each set, then polled until 0 |
| SMPR2 | channel 0 | 239.5 cycles |
| DR | after CAL | the calibration code |

## The code

```c
#include <stdint.h>
#include "stm32f1.h"

static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }
static void wait_ms(uint32_t n) { uint32_t t = ms; while (ms - t < n) { } }

/* USART1 on PA9 at 115200 baud (Module 9 explains these lines) */
static void uart_init(void) {
    RCC->APB2ENR |= RCC_APB2ENR_USART1EN;
    gpio_cfg(GPIOA, 9, GPIO_AF_PP_2MHZ);
    USART1->BRR = 625;
    USART1->CR1 = USART_CR1_UE | USART_CR1_TE;
}
static void uart_putc(char c) { while (!(USART1->SR & USART_SR_TXE)) { } USART1->DR = c; }
static void uart_puts(const char *s) { while (*s) uart_putc(*s++); }
static void uart_num(uint32_t v) { char b[11]; int i = 0; do { b[i++] = '0' + v % 10; v /= 10; } while (v); while (i) uart_putc(b[--i]); }

static void clock_72mhz(void) {                      /* lesson 3.3: ADC clock = 12 MHz */
    RCC->CR |= RCC_CR_HSEON;
    while (!(RCC->CR & RCC_CR_HSERDY)) { }
    FLASH->ACR = FLASH_ACR_PRFTBE | 2;
    RCC->CFGR = RCC_CFGR_PPRE1_DIV2 | RCC_CFGR_ADCPRE_DIV6 | RCC_CFGR_PLLSRC | RCC_CFGR_PLLMULL9;
    RCC->CR |= RCC_CR_PLLON;
    while (!(RCC->CR & RCC_CR_PLLRDY)) { }
    RCC->CFGR |= RCC_CFGR_SW_PLL;
    while ((RCC->CFGR & RCC_CFGR_SWS_Msk) != RCC_CFGR_SWS_PLL) { }
}

static uint32_t adc_read(uint32_t ch) {              /* lesson 8.2 */
    ADC1->SQR3 = ch;
    ADC1->CR2 |= ADC_CR2_SWSTART;
    while (!(ADC1->SR & ADC_SR_EOC)) { }
    return ADC1->DR;
}

static uint32_t average(uint32_t ch, uint32_t n) {   /* n readings averaged: less noise */
    uint32_t sum = 0;
    for (uint32_t i = 0; i < n; i++) sum += adc_read(ch);
    return (sum + n / 2) / n;
}

int main(void) {
    clock_72mhz();
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_ADC1EN;
    SysTick_Config(72000000 / 1000);
    uart_init();
    gpio_cfg(GPIOA, 0, GPIO_ANALOG);
    ADC1->SMPR2 = 7u << ADC_SMPR2_SMP0_Pos;          /* 239.5 cycles: a slow, quiet reading */
    ADC1->CR2 = ADC_CR2_ADON | ADC_CR2_EXTTRIG | ADC_CR2_EXTSEL;   /* on; SWSTART starts conversions */
    wait_ms(2);                                      /* power-up: at least tSTAB = 1 us */

    uart_puts("not calibrated: "); uart_num(average(0, 16)); uart_puts("\r\n");

    ADC1->CR2 |= ADC_CR2_RSTCAL;                     /* 1. reset the calibration registers */
    while (ADC1->CR2 & ADC_CR2_RSTCAL) { }
    ADC1->CR2 |= ADC_CR2_CAL;                        /* 2. calibrate: 83 ADC clock cycles, about 7 us */
    while (ADC1->CR2 & ADC_CR2_CAL) { }
    uart_puts("calibration code in DR: "); uart_num(ADC1->DR & 0x7F); uart_puts("\r\n");

    uart_puts("calibrated: "); uart_num(average(0, 16)); uart_puts("\r\n");
    for (;;) {
        wait_ms(1000);
        uart_puts("PA0: "); uart_num(average(0, 16)); uart_puts("\r\n");
    }
}
```

### Line by line

1. The ADC is powered up with SWSTART as its trigger (lesson 8.2), and the program waits 2 ms (far more than needed).
2. The first measurement, averaged over 16 readings, is made without calibration.
3. RSTCAL, then CAL, each polled until the hardware clears it.
4. The calibration code is read from DR (low 7 bits) and printed.
5. The same measurement again, now calibrated; then once a second.

## Try it

[Open in simulator](/simulator/?lesson=stm32-blue-pill-8-3)

### Step by step

1. Set the potentiometer near a quarter of its range, Build and Run, and open the Serial Monitor.
2. Compare "not calibrated" with "calibrated": the difference is the offset the calibration removed.
3. Turn the potentiometer: the PA0 lines follow, calibrated.

### Experiments

- **Calibrate too early.** Move the RSTCAL and CAL lines to straight after the ADON write, and remove `wait_ms(2)`. The simulator warns that calibration started less than 2 ADC cycles after ADON, and the "calibrated" readings keep their offset.
- **Calibrate with the ADC off.** Move the CAL lines before the ADON write: the simulator warns, and nothing is corrected.
- **One reading instead of 16.** Use `adc_read(0)` instead of `average(0, 16)`. In the simulator the input is perfectly still; on a board, single readings jump by a few codes.
- **Average 256.** The noise drops by 16 times; each measurement now takes about 5 ms. Find the point where more averaging is not worth the time.

## Mistakes the simulator catches

- **CAL with ADON = 0.** What you see: a warning; calibration does not run.
- **CAL right after ADON.** What you see: a warning that calibration started less than 2 ADC clock cycles after ADON (RM0008 11.4); the result is not valid.
- **A conversion started during calibration.** What you see: a note; the start is ignored.
- **Not waiting for CAL to clear.** The first conversion may be ignored or uncorrected. Fix: poll until CAL is 0.

## Check yourself

1. What is an offset error?
2. What must be true before CAL is set?
3. How long does calibration take at ADCCLK = 12 MHz?
4. Why should calibration be done before the DMA request is enabled?
5. Name two errors calibration does not remove.
6. Averaging 64 readings reduces random noise by about how much?

### Answers

1. A constant shift of every reading: the converter reads a fixed amount too high or too low.
2. ADON = 1, and at least two ADC clock cycles since it was set.
3. 83 cycles / 12 MHz = 6.9 µs.
4. The calibration code is left in DR; a DMA channel already waiting for results would take it as data.
5. Gain error, an inexact VDDA, noise, and errors from a high source resistance.
6. √64 = 8 times.
