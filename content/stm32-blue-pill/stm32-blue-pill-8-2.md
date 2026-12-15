---
id: stm32-blue-pill-8-2
course: stm32-blue-pill
status: published
writer: PinForge team
circuit: pot PA0; pot PA1; bar PB8 8; led PA6 green
test: analog 0 4095; analog 1 1024; run 5ms; run 100ms; expect bits PB8 8 = 0xFF; expect duty PA6 25 1; analog 0 2048; analog 1 4095; run 100ms; expect bits PB8 8 = 0x0F; expect duty PA6 100 1; analog 0 0; run 100ms; expect bits PB8 8 = 0x00
tested: 2026-12-15
seo_title: STM32F103 ADC registers: ADON, SWSTART, EXTSEL, SQR3, SMPR, EOC, DR and left alignment for one conversion
description: One ADC conversion on the STM32F103, register by register: powering up with ADON, the three ways to start (ADON again, SWSTART with EXTTRIG and EXTSEL = 111, a timer trigger), the regular sequence registers SQR1-3, sample times in SMPR1/2, EOC and DR, single against continuous mode, and right against left alignment. Two knobs drive a LED bar and a 16-bit PWM.
---
# One conversion: ADON, SQR3 and DR

## What you will build

A two-knob control panel. Knob A on **PA0** fills an 8-LED bar graph on PB8 to PB15: the higher the voltage, the more LEDs light. Knob B on **PA1** sets the brightness of an LED on **PA6** through a 16-bit PWM. The program reads both knobs 50 times a second, one conversion at a time.

Lesson 8.1 showed what the converter does; this one shows exactly how a program asks for one conversion and gets its result, and two details that make life easier: starting with SWSTART, and **left alignment**, which turns a 12-bit result into a ready-made 16-bit PWM duty.

### What you will learn

- How to power the ADC up and wait for it.
- The three ways to start a conversion, and the trap in the simplest one.
- How a channel is chosen: the regular sequence and SQR3.
- Sample times in SMPR1 and SMPR2.
- EOC and DR: when the result is ready and how it is read.
- Single against continuous mode; right against left alignment.

### Before you start

Lesson 8.1 (how the SAR ADC works). Lesson 7.1 for the PWM.

## In simple words

> Tell the ADC which channel, tell it to start, wait for "done", read the number.

The ADC has a list, the **regular sequence**, of up to 16 channels to convert one after another. For one conversion the list has one entry: SQ1 in register SQR3. A start signal makes it sample that channel and convert it; about 6 µs later the flag EOC (end of conversion) goes to 1 and the result is in the data register, DR. Reading DR clears EOC, ready for the next one.

There are three ways to give the start signal. The oldest (write ADON = 1 again) has a catch: it only works if no other bit of CR2 changes in the same write. The clearest is the SWSTART bit, which works once you choose "software" as the trigger source.

### Words to know

| Word | Meaning |
|---|---|
| ADON | CR2 bit 0: power the ADC on (and, written again, start) |
| Regular sequence | The list of channels converted in order (SQ1 to SQ16) |
| SQR3 | Holds SQ1 to SQ6: the first six channels of the sequence |
| SMPR1/2 | The sample time of each channel |
| EOC | SR bit 1: the conversion (or sequence) is done |
| DR | The data register: the result |
| SWSTART | CR2 bit 22: start the regular sequence by software |
| Alignment | Where the 12 bits sit in the 16-bit DR |

## How it works

### Power-up

| Step | Write | Why |
|---|---|---|
| 1 | RCC APB2ENR.ADC1EN | the ADC's bus clock |
| 2 | the pin to analog (CNF/MODE = 0000) | the digital input off |
| 3 | CR2.ADON = 1 | wakes the ADC from power-down |
| 4 | wait tSTAB (1 µs) | the analog parts settle |
| 5 | calibrate (lesson 8.3) | removes the offset |

The ADC stays powered while ADON = 1, using about 1 mA. Writing ADON = 0 powers it down.

### Three ways to start

| Method | How | Catch |
|---|---|---|
| ADON again | write CR2 with ADON = 1 while it is already 1 | no other CR2 bit may change in that write, or it is not a start (RM0008: protection against accidental starts) |
| SWSTART | EXTTRIG = 1, EXTSEL = 111, then set SWSTART | SWSTART does nothing unless EXTSEL = 111 and EXTTRIG = 1 |
| A trigger | EXTTRIG = 1, EXTSEL = a timer event (TIM1_CC1, TIM3_TRGO, ...) | the timer sets the pace exactly (lesson 8.5) |

This program uses SWSTART. In lesson 8.1, `ADC1->CR2 |= ADC_CR2_ADON` worked because CR2 held only ADON: the write changed nothing else. In a program that also sets CAL, RSTCAL or ALIGN in the same write, it would quietly not start.

### Choosing the channel: the regular sequence

| Register | Fields |
|---|---|
| SQR1 | L (bits 23:20): sequence length − 1; SQ13 to SQ16 |
| SQR2 | SQ7 to SQ12 |
| SQR3 | SQ1 to SQ6, 5 bits each: SQ1 in bits 4:0 |

With L = 0 (one conversion), only SQ1 matters: `ADC1->SQR3 = ch;`. Lesson 8.5 uses longer sequences with scan mode.

### Sample time per channel

| SMPx | Cycles | At 12 MHz |
|---|---|---|
| 000 | 1.5 | 0.125 µs |
| 011 | 28.5 | 2.4 µs |
| 101 | 55.5 | 4.6 µs (this program) |
| 111 | 239.5 | 20 µs |

SMPR2 holds channels 0 to 9 (3 bits each), SMPR1 channels 10 to 17. Lesson 8.4 explains how to choose.

### Single and continuous

With CONT = 0 (single mode) the ADC converts the sequence once per start and stops. With CONT = 1 it starts again by itself as soon as it finishes: DR always holds a fresh value, and the program reads it whenever it likes (or DMA collects every result, lesson 8.5).

### Right or left alignment

```bits
ADC_DR right-aligned (ALIGN = 0)
11:0 DATA = code 0 to 4 095
```

```bits
ADC_DR left-aligned (ALIGN = 1)
15:4 DATA = code, times 16: 0 to 65 520
```

Left alignment puts the code in the top 12 bits: DR reads as a 16-bit number. For a 16-bit PWM (ARR = 65 535) that is the duty directly; and `DR >> 8` is an 8-bit value with no rounding work.

## The registers, explained

### ADC_CR2

```bits
ADC_CR2
22 SWSTART = 1 start the regular sequence (with EXTSEL = 111)
20 EXTTRIG = 1 start by a trigger
19:17 EXTSEL = 111 the trigger: SWSTART
11 ALIGN = 1 left-aligned
3 RSTCAL = 1 reset the calibration
2 CAL = 1 calibrate
1 CONT = 0 single mode
0 ADON = 1 powered on
```

### This program's values

| Register | Value | Meaning |
|---|---|---|
| ADC1_SMPR2 | 0x0000 002D | channels 0 and 1: 55.5 cycles |
| ADC1_SQR1 | 0 | one conversion (L = 0) |
| ADC1_SQR3 | 0 or 1 | the channel |
| ADC1_CR2 | 0x001E 0801 + SWSTART | ADON, EXTSEL = 111, EXTTRIG, ALIGN |
| ADC1_SR | EOC polled | |
| ADC1_DR | 0 to 65 520 | the left-aligned result |

## The code

```c
#include <stdint.h>
#include "stm32f1.h"

static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }

static void clock_72mhz(void) {                      /* lesson 3.3: ADC clock = 72 MHz / 6 = 12 MHz */
    RCC->CR |= RCC_CR_HSEON;
    while (!(RCC->CR & RCC_CR_HSERDY)) { }
    FLASH->ACR = FLASH_ACR_PRFTBE | 2;
    RCC->CFGR = RCC_CFGR_PPRE1_DIV2 | RCC_CFGR_ADCPRE_DIV6 | RCC_CFGR_PLLSRC | RCC_CFGR_PLLMULL9;
    RCC->CR |= RCC_CR_PLLON;
    while (!(RCC->CR & RCC_CR_PLLRDY)) { }
    RCC->CFGR |= RCC_CFGR_SW_PLL;
    while ((RCC->CFGR & RCC_CFGR_SWS_Msk) != RCC_CFGR_SWS_PLL) { }
}

static void adc_init(void) {
    RCC->APB2ENR |= RCC_APB2ENR_ADC1EN;
    gpio_cfg(GPIOA, 0, GPIO_ANALOG);                 /* channel 0: knob A */
    gpio_cfg(GPIOA, 1, GPIO_ANALOG);                 /* channel 1: knob B */
    ADC1->SMPR2 = (5u << ADC_SMPR2_SMP0_Pos)         /* 55.5 cycles of sample time: 5.7 us at 12 MHz */
                | (5u << ADC_SMPR2_SMP1_Pos);
    ADC1->CR2 = ADC_CR2_ADON                         /* power on */
              | ADC_CR2_EXTTRIG                      /* start conversions by a trigger... */
              | ADC_CR2_EXTSEL                       /* ...EXTSEL = 111: the trigger is the SWSTART bit */
              | ADC_CR2_ALIGN;                       /* left-aligned: the code in DR bits 15:4 */
    uint32_t t = ms; while (ms - t < 2) { }          /* power-up time (1 us is enough) */
    ADC1->CR2 |= ADC_CR2_RSTCAL;                     /* reset the calibration register... */
    while (ADC1->CR2 & ADC_CR2_RSTCAL) { }
    ADC1->CR2 |= ADC_CR2_CAL;                        /* ...then calibrate (lesson 8.3) */
    while (ADC1->CR2 & ADC_CR2_CAL) { }
}

static uint16_t adc_read(uint32_t ch) {              /* one conversion, left-aligned: 0 to 65 520 */
    ADC1->SQR3 = ch;                                 /* SQ1, the first (only) conversion of the sequence */
    ADC1->CR2 |= ADC_CR2_SWSTART;                    /* start */
    while (!(ADC1->SR & ADC_SR_EOC)) { }
    return (uint16_t)ADC1->DR;                       /* reading DR clears EOC */
}

static void pwm_init(void) {                          /* TIM3_CH1 on PA6: a 16-bit PWM for the LED */
    RCC->APB1ENR |= RCC_APB1ENR_TIM3EN;
    gpio_cfg(GPIOA, 6, GPIO_AF_PP_2MHZ);
    TIM3->ARR = 0xFFFF;                              /* 72 MHz / 65 536 = 1.1 kHz, 65 536 steps */
    TIM3->CCMR1 = (6u << TIM_CCMR1_OC1M_Pos) | TIM_CCMR1_OC1PE;
    TIM3->CCER = TIM_CCER_CC1E;
    TIM3->EGR = TIM_EGR_UG;
    TIM3->CR1 = TIM_CR1_CEN;
}

int main(void) {
    clock_72mhz();
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_IOPBEN;
    GPIOB->CRH = 0x22222222;                         /* PB8-PB15: the bar graph */
    SysTick_Config(72000000 / 1000);
    adc_init();
    pwm_init();

    for (;;) {
        uint16_t a = adc_read(0), b = adc_read(1);
        uint32_t lit = ((uint32_t)(a >> 4) * 9) / 4096;   /* the 12-bit code -> 0 to 8 LEDs */
        GPIOB->ODR = ((1u << lit) - 1) << 8;         /* that many LEDs on, from PB8 up */
        TIM3->CCR1 = b;                              /* left-aligned: already a 16-bit duty */
        uint32_t t = ms; while (ms - t < 20) { }     /* 50 readings a second */
    }
}
```

### Line by line

1. `adc_init()` powers the ADC with SWSTART chosen as its trigger and left alignment, then calibrates (RSTCAL first, then CAL).
2. `adc_read()` puts the channel in SQ1, sets SWSTART, waits for EOC and returns DR.
3. `pwm_init()` is lesson 7.1's PWM with ARR = 65 535: a 16-bit duty.
4. In the loop, knob A's code (DR >> 4: back to 0 to 4 095) becomes 0 to 8 lit LEDs; knob B's left-aligned DR goes straight into CCR1.
5. 20 ms between readings: 50 a second, more than a person can turn a knob.

## Try it

[Open in simulator](/simulator/?lesson=stm32-blue-pill-8-2)

### Step by step

1. Build and Run. Turn knob A: the bar fills and empties. Turn knob B: the LED on PA6 dims and brightens.
2. Pause and look at CPU Registers' TIM3 line: CCR1 is a multiple of 16 (the left-aligned code has four zero bits at the bottom).

### Experiments

- **Right alignment.** Remove `ADC_CR2_ALIGN`: the bar stays dark and the LED barely glows, because every value is now 16 times smaller. Fix the arithmetic to match (drop the `>> 4`, and shift the duty left by 4).
- **The ADON trap.** Replace the SWSTART method: `ADC1->CR2 = ADC_CR2_ADON | ADC_CR2_ALIGN;` once, then start with `ADC1->CR2 |= ADC_CR2_ADON;`. Works. Now start with `ADC1->CR2 = ADC_CR2_ADON;` (dropping ALIGN in the same write): the write changes ALIGN, so it is not a start, and the loop waits for EOC for ever.
- **Continuous mode.** Set CONT and start once with SWSTART: DR updates by itself. Read it without waiting for EOC: but now both knobs share one DR... which channel is it? (Lesson 8.5 answers with scan mode and DMA.)
- **Without EXTSEL.** Leave EXTSEL at 000 and set SWSTART: nothing happens, and the simulator says why.

## Mistakes the simulator catches

- **SWSTART without EXTTRIG and EXTSEL = 111.** What you see: a warning that SWSTART only starts a conversion with EXTTRIG = 1 and EXTSEL = 111; the program waits for ever.
- **A conversion started before power-up finished.** What you see: a note; the conversion starts once the ADC is ready.
- **CAL set with ADON = 0.** What you see: a warning that calibration does not run while the ADC is off.
- **The ADC written with its clock off.** What you see: a warning naming RCC_APB2ENR bit 9.
- **The pin not analog.** What you see: a note naming the channel and pin.

## Check yourself

1. Why must the program wait after the first ADON?
2. Why can `ADC1->CR2 |= ADC_CR2_ADON` fail to start a conversion?
3. Which register and bits select the channel for a single conversion?
4. What do you get from DR for a code of 1 000, right- and left-aligned?
5. What does CONT = 1 change?
6. What clears EOC?

### Answers

1. The ADC needs tSTAB (1 µs) after power-up before it can convert.
2. Writing ADON = 1 again only starts a conversion if no other CR2 bit changes in the same write; and with SWSTART chosen as trigger, it is not the intended start method anyway.
3. SQR3 bits 4:0 (SQ1), with SQR1.L = 0.
4. Right: 1 000. Left: 16 000.
5. The ADC starts the sequence again by itself after each conversion: DR always holds a fresh result.
6. Reading DR (or writing 0 to it in SR).
