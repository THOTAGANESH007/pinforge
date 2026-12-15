---
id: stm32-blue-pill-8-1
course: stm32-blue-pill
status: published
writer: PinForge team
circuit: pot PA0
test: analog 0 2048; run 5ms; run 300ms; expect serial "bit 11: at least 1650 mV? yes"; expect serial "PA0: 2048 = 1650 mV"; analog 0 1000; mark; run 600ms; expect serial "PA0: 1000 = 805 mV"
tested: 2026-12-15
seo_title: How the STM32F103 SAR ADC works: sample and hold, successive approximation, 12 bits, channels and conversion time
description: The STM32F103's 12-bit successive-approximation ADC explained: what a code means in volts, the sample-and-hold capacitor, the binary search of 12 comparisons, conversion time (sample time + 12.5 cycles), ADCCLK up to 14 MHz, the channels on the Blue Pill's pins, the 3.3 V range, and a program that prints the search step by step.
---
# How the SAR ADC works

## What you will build

A voltmeter for one pin that also explains itself. A potentiometer on **PA0** gives any voltage from 0 to 3.3 V. The program converts it with ADC1 and prints, on the serial port:

```text
how the ADC found its first result:
  bit 11: at least 1650 mV? yes
  bit 10: at least 2475 mV? no
  ...
PA0: 2048 = 1650 mV
PA0: 2048 = 1650 mV
```

The first block replays the twelve questions the converter answered, one per bit, to find the number; then a reading every half second. Turn the potentiometer and the numbers follow.

This lesson is about what happens inside the converter. Lesson 8.2 goes through the registers in detail.

### What you will learn

- What an analog-to-digital converter does, and what a 12-bit result means in volts.
- How a successive-approximation (SAR) ADC finds the value: sample and hold, then a binary search.
- How long a conversion takes, and what limits the speed.
- Which Blue Pill pins can be measured, and the 0 to 3.3 V range.
- Why the result is never perfect: resolution, noise and error.

### Before you start

Lesson 3.5 (the ADC's clock and its 14 MHz limit).

## In simple words

> The ADC plays "guess my number" with the voltage. It asks: is it at least half of 3.3 V? Then: at least three quarters? Each answer halves the possibilities, and after 12 questions it knows the number exactly.

First the ADC takes a snapshot: for a short time (the **sample time**) a tiny capacitor inside it is connected to the pin and charges to the pin's voltage, then it is disconnected and holds that voltage still. Then the guessing starts. An internal digital-to-analog converter makes a test voltage, and a comparator says whether the held voltage is above or below it. Start with half of the range: "at least 1.65 V?". Yes: the top bit is 1, and the next test is three quarters. No: the top bit is 0, and the next test is one quarter. Twelve comparisons, twelve bits.

The result, the **code**, is a number from 0 to 4 095: 0 for 0 V, 4 095 for the full 3.3 V, and every step in between is 3.3 V / 4 096 = 0.806 mV.

### Words to know

| Word | Meaning |
|---|---|
| ADC | Analog-to-digital converter: voltage in, number out |
| Code | The number the ADC gives: 0 to 4 095 for 12 bits |
| LSB | Least significant bit: one step of the code, 0.806 mV here |
| Sample and hold | Charge a capacitor to the input, then hold it during the conversion |
| SAR | Successive-approximation register: the binary search |
| Channel | One of the inputs the ADC can switch to |
| VREF | The reference voltage: the top of the range (VDDA, 3.3 V, on the Blue Pill) |

## How it works

### Inside the converter

```flow
@caption A successive-approximation ADC
pin[PA0] -> sw[sample switch:\nclosed for the sample time]
sw -> cap[8 pF capacitor:\nholds the voltage]
cap -> cmp{comparator:\nheld > test?}
dac[internal DAC:\ntest voltage] -> cmp
cmp -> sar[SAR logic:\nkeeps or clears each bit]
sar -> dac
sar -> dr[DR: the 12-bit code]
```

### The binary search, step by step

For an input of 1.65 V (exactly half), the search goes:

| Bit | Test value | Test voltage | Input at least that? | Bit |
|---|---|---|---|---|
| 11 | 2 048 | 1.650 V | yes | 1 |
| 10 | 3 072 | 2.475 V | no | 0 |
| 9 | 2 560 | 2.063 V | no | 0 |
| 8 | 2 304 | 1.856 V | no | 0 |
| ... | ... | ... | no | 0 |
| 0 | 2 049 | 1.651 V | no | 0 |

Result: 1000 0000 0000 = 2 048. The bits **are** the answers, from the top bit to the bottom: the binary number written out is the record of the search.

### Volts and codes

```formula
@caption From code to voltage and back (12 bits, VREF = 3.3 V)
V = code × 3.3 V / 4 096         (2 048 → 1.650 V, 1 000 → 0.806 V)
code = V × 4 096 / 3.3 V         (rounded down, at most 4 095)
```

In integer arithmetic for millivolts: `code * 3300 / 4096`. The product fits in 32 bits easily.

### How long a conversion takes

| Part | ADC clock cycles |
|---|---|
| sample time (chosen per channel) | 1.5, 7.5, 13.5, 28.5, 41.5, 55.5, 71.5 or 239.5 |
| conversion (the 12 comparisons and their settling) | 12.5 |

At ADCCLK = 12 MHz (72 MHz / 6): 1.5 + 12.5 = 14 cycles = 1.17 µs, the fastest; 239.5 + 12.5 = 252 cycles = 21 µs, the slowest and most forgiving. The ADC clock may not exceed 14 MHz; with a 56 MHz system clock and ADCPRE / 4 it is exactly 14 MHz, and the converter reaches its maximum of 1 million samples a second. Lesson 8.4 is about choosing the sample time.

### The channels on the Blue Pill

| Pins | Channels |
|---|---|
| PA0 to PA7 | IN0 to IN7 |
| PB0, PB1 | IN8, IN9 |
| (inside the chip) | IN16 temperature sensor, IN17 VREFINT (1.20 V) |

Ten pins can be measured. The chip has two ADCs, ADC1 and ADC2, which share these pins (both can measure any of them).

### The range: 0 to 3.3 V, and no more

The Blue Pill's chip has no separate reference pin: VREF+ is connected to VDDA inside the package, so the range is 0 to the supply, about 3.3 V. Analog pins are **not** 5 V tolerant: a 5 V signal (a 5 V sensor, say) needs a voltage divider first. A voltage above VDDA reads 4 095 and, beyond a few hundred millivolts, can damage the pin.

### Imperfect, but useful

| Effect | Size, roughly | Remedy |
|---|---|---|
| Resolution | 0.806 mV per code | (built in) |
| Offset | several codes without calibration | calibrate after power-up (lesson 8.3) |
| Noise | a few codes up and down | average several readings |
| Supply as reference | VDDA's own error, typically ±1 % or more | measure VREFINT (lesson 8.7) |
| Source resistance | large errors with a slow sample time missing | longer sample time (lesson 8.4) |

So the 12 bits are better thought of as "about 10 good bits plus noise": fine for a potentiometer, a light sensor, a battery voltage; for precision instruments there are dedicated ADC chips.

## The registers, explained

This program uses five ADC registers; lesson 8.2 explains each in detail.

| Register | This program | Meaning |
|---|---|---|
| RCC_APB2ENR | ADC1EN | ADC1's clock (it is on APB2) |
| ADC_SMPR2 | SMP0 = 111 | 239.5 cycles of sample time for channel 0 |
| ADC_CR2 | ADON, then CAL | power on, calibrate; ADON again starts a conversion |
| ADC_SQR3 | 0 | convert channel 0 |
| ADC_SR | EOC | the conversion is done |
| ADC_DR | the code | reading it clears EOC |

```bits
ADC_DR
11:0 DATA = 100000000000 the code: 2 048 = 1.650 V
```

## The code

```c
#include <stdint.h>
#include "stm32f1.h"

static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }

/* USART1 on PA9 at 115200 baud (Module 9 explains these lines) */
static void uart_init(void) {
    RCC->APB2ENR |= RCC_APB2ENR_USART1EN;
    gpio_cfg(GPIOA, 9, GPIO_AF_PP_2MHZ);
    USART1->BRR = 625;                               /* 72 MHz / 115200 */
    USART1->CR1 = USART_CR1_UE | USART_CR1_TE;
}
static void uart_putc(char c) { while (!(USART1->SR & USART_SR_TXE)) { } USART1->DR = c; }
static void uart_puts(const char *s) { while (*s) uart_putc(*s++); }
static void uart_num(uint32_t v) { char b[11]; int i = 0; do { b[i++] = '0' + v % 10; v /= 10; } while (v); while (i) uart_putc(b[--i]); }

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

static void adc_init(void) {                         /* lessons 8.2 and 8.3 explain every line */
    RCC->APB2ENR |= RCC_APB2ENR_ADC1EN;
    gpio_cfg(GPIOA, 0, GPIO_ANALOG);                 /* PA0 = ADC channel 0: analog, digital input off */
    ADC1->SMPR2 = 7u << ADC_SMPR2_SMP0_Pos;          /* the longest sample time for channel 0 */
    ADC1->CR2 = ADC_CR2_ADON;                        /* wake the ADC up */
    uint32_t t = ms; while (ms - t < 2) { }          /* it needs 1 us: wait 1-2 ms */
    ADC1->CR2 |= ADC_CR2_CAL;                        /* calibrate */
    while (ADC1->CR2 & ADC_CR2_CAL) { }
}

static uint32_t adc_read(uint32_t ch) {
    ADC1->SQR3 = ch;                                 /* the channel to convert */
    ADC1->CR2 |= ADC_CR2_ADON;                       /* ADON written again while on: start a conversion */
    while (!(ADC1->SR & ADC_SR_EOC)) { }             /* about 21 us at 12 MHz with this sample time */
    return ADC1->DR;                                 /* 0 to 4095; reading DR clears EOC */
}

static void show_search(uint32_t code) {             /* the 12 questions the converter answered to find "code" */
    uint32_t found = 0;
    for (int bit = 11; bit >= 0; bit--) {
        uint32_t trial = found | (1u << bit);        /* "is the input at least this?" */
        uart_puts("  bit "); uart_num(bit);
        uart_puts(": at least "); uart_num(trial * 3300 / 4096); uart_puts(" mV? ");
        if (trial <= code) { found = trial; uart_puts("yes\r\n"); }
        else uart_puts("no\r\n");
    }
}

int main(void) {
    clock_72mhz();
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN;
    SysTick_Config(72000000 / 1000);
    uart_init();
    adc_init();

    uint32_t code = adc_read(0);
    uart_puts("how the ADC found its first result:\r\n");
    show_search(code);
    for (;;) {
        uart_puts("PA0: "); uart_num(code);
        uart_puts(" = "); uart_num(code * 3300 / 4096); uart_puts(" mV\r\n");
        uint32_t t = ms; while (ms - t < 500) { }
        code = adc_read(0);
    }
}
```

### Line by line

1. `clock_72mhz()` already sets ADCPRE / 6: the ADC clock is 12 MHz, under its 14 MHz limit.
2. `adc_init()` enables ADC1, makes PA0 analog, chooses the longest sample time, powers the ADC up, waits for it to settle, and calibrates (lesson 8.3).
3. `adc_read()` chooses the channel, starts one conversion, waits for EOC and returns DR.
4. `show_search()` replays the converter's twelve questions from the final code: for each bit from the top, "is the input at least what we have so far plus this bit?".
5. The main loop prints the code and its millivolts every 500 ms.

## Try it

[Open in simulator](/simulator/?lesson=stm32-blue-pill-8-1)

### Step by step

1. Build and Run, and open the Serial Monitor.
2. Read the first block: the search that found the first result. Count the "yes" answers: they are the 1 bits of the code.
3. Turn the potentiometer: the code and the millivolts change every half second.
4. Turn it fully both ways: 0 and 4 095 (or very close).

### Experiments

- **Half and quarter.** Set the potentiometer to about 0.825 V: the first answer is "no", the second "yes".
- **Millivolts with 4 095.** Change 4096 to 4095 in the formula and compare the top reading. Which is right? (Both are used; the difference is less than one step.)
- **No calibration.** Remove the CAL lines in `adc_init()`. The readings shift by some codes: the offset that calibration removes.
- **An 8-bit view.** Print `code >> 4`: a 0 to 255 value, enough for a volume knob and steadier.

## Mistakes the simulator catches

- **The pin left as a digital input.** What you see: a note that the channel is converted while its pin is not in analog mode. The ADC still converts, but the digital input stage stays connected and loads the pin. Fix: `GPIO_ANALOG` for every ADC pin.
- **The ADC's clock above 14 MHz.** What you see: a warning when ADCPRE leaves ADCCLK too fast (for example / 2 at 72 MHz). Fix: ADCPRE / 6.
- **A channel number that is not a pin.** Channels 10 to 15 are not on the Blue Pill's 48-pin package: they read nothing useful.
- **Reading DR before EOC.** You get the previous result. Fix: wait for EOC.

## Check yourself

1. What voltage does one code step represent with VREF = 3.3 V?
2. What code does 1.000 V give?
3. In the search, what is the first question, and what is the second if the first answer is no?
4. How long does one conversion take with a 13.5-cycle sample time at 12 MHz?
5. Which Blue Pill pins are ADC inputs?
6. Why can a 5 V sensor not be connected straight to PA0?

### Answers

1. 3.3 V / 4 096 = 0.806 mV.
2. 1.000 × 4 096 / 3.3 = 1 241.
3. "At least 1.65 V (code 2 048)?". If no: "at least 0.825 V (code 1 024)?".
4. (13.5 + 12.5) / 12 MHz = 2.17 µs.
5. PA0 to PA7 and PB0, PB1.
6. The analog input range is 0 to VDDA (3.3 V) and the analog pins are not 5 V tolerant: it would read 4 095 and could damage the pin. A voltage divider is needed.
