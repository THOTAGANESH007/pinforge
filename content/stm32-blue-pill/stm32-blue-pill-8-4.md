---
id: stm32-blue-pill-8-4
course: stm32-blue-pill
status: published
writer: PinForge team
circuit: pot PA0; pot PA1
test: analog 0 3723; analog 1 1241; source 1 50000; run 5ms; run 50ms; expect serial "1.5 cycles: 3068"; expect serial "28.5 cycles: 1248"; expect serial "55.5 cycles: 1241"; expect serial "239.5 cycles: 1241"
tested: 2026-12-15
seo_title: STM32F103 ADC sample time and source resistance: RAIN, the 8 pF sample capacitor, channel crosstalk and choosing SMPx
description: Why an STM32F103 ADC reading can be wrong although the code is right: the 8 pF sample-and-hold capacitor must charge through the source resistance in the sample time. The RC time constant, the data sheet's RAIN formula, a 50 kOhm sensor read after a 3 V channel with all eight sample times, and the remedies.
---
# Sample time and source resistance

## What you will build

An experiment that shows the most common hidden ADC error. Two inputs are measured one after the other:

- **channel 0** (PA0): a "stiff" 3.0 V, from a source with almost no resistance;
- **channel 1** (PA1): a sensor at exactly 1.0 V, but behind **50 kΩ**, like a high-value voltage divider or a sensor with a weak output.

Channel 1 is converted right after channel 0, once with each of the eight sample times, and the program prints the result:

```text
1.5 cycles: 3068 (2471 mV)
7.5 cycles: 1777 (1431 mV)
13.5 cycles: 1399 (1127 mV)
28.5 cycles: 1248 (1005 mV)
41.5 cycles: 1242 (1000 mV)
55.5 cycles: 1241 (999 mV)
71.5 cycles: 1241 (999 mV)
239.5 cycles: 1241 (999 mV)
```

With the shortest sample time the sensor reads 2.47 V instead of 1.0 V. Nothing in the code is wrong. The electricity simply had no time.

### What you will learn

- What happens during the sample time, electrically.
- Why the previous channel's voltage leaks into the next reading.
- The RC time constant, and how many of them a 12-bit reading needs.
- The data sheet's formula for the largest source resistance.
- How to choose SMPx for each channel.
- The remedies: a longer sample time, a buffer, a capacitor.

### Before you start

Lessons 8.1 and 8.2.

## In simple words

> The ADC measures a tiny capacitor, not the pin. The capacitor has to be filled through whatever resistance the signal comes through, and filling takes time.

Inside the ADC an 8 pF capacitor is connected to the pin during the sample time and then disconnected and measured. Before this conversion it still held the **previous** channel's voltage: 3.0 V. Now it must change to 1.0 V, through the sensor's 50 kΩ plus about 1 kΩ inside the chip. Like a bucket filled through a thin pipe, it gets most of the way quickly and the last bit slowly. If the sample time ends too soon, the capacitor still holds some of the old 3.0 V, and the reading is too high.

A source with a low resistance (a potentiometer of a few kΩ, an op-amp output) fills it almost instantly. A high-resistance source needs time.

### Words to know

| Word | Meaning |
|---|---|
| CADC | The sample-and-hold capacitor: 8 pF on the STM32F103 |
| RADC | The resistance inside the ADC's input path: about 1 kΩ |
| RAIN | The external source resistance in front of the pin |
| Time constant τ | (RAIN + RADC) × CADC: the time to cover 63 % of a step |
| Crosstalk | One channel's voltage showing up in the next channel's reading |
| Settling | Getting close enough to the final value |

## How it works

### The circuit during the sample time

```schematic
@caption The input during sampling: the source, its resistance, the ADC's switch and capacitor
label 0 1 "sensor 1.0 V" s
res 2 2 h "RAIN 50k"
wire 0 2 2 2
res 5 2 h "RADC 1k"
wire 4 2 5 2
wire 7 2 9 2
dot 9 2
wire 9 2 9 3
label 9.5 3.5 "CADC 8 pF" s
gnd 9 5
wire 9 4 9 5
```

### How fast it settles

```formula
@caption The capacitor's error after a sample time ts
error = (V_previous − V_input) × e^(−ts / τ),   τ = (RAIN + RADC) × CADC
τ = (50 kΩ + 1 kΩ) × 8 pF = 408 ns
```

| Sample time | ts at 12 MHz | ts / τ | Error left of the 2 V step | Reading |
|---|---|---|---|---|
| 1.5 cycles | 0.125 µs | 0.31 | 74 % | 3 068 |
| 7.5 cycles | 0.625 µs | 1.5 | 22 % | 1 777 |
| 13.5 cycles | 1.125 µs | 2.8 | 6 % | 1 399 |
| 28.5 cycles | 2.375 µs | 5.8 | 0.3 % | 1 248 |
| 55.5 cycles | 4.625 µs | 11.3 | 0.001 % | 1 241 |

For 12 bits the error must be below half a step: 1 / 8 192 of the range. That needs ln(8 192) ≈ 9 time constants for a full-scale step: here 9 × 408 ns = 3.7 µs, so 55.5 cycles (4.6 µs).

### The data sheet's rule

The STM32F103 data sheet turns this into a formula for the largest source resistance a sample time allows:

```formula
@caption Largest source resistance for a 12-bit result (data sheet, ADC characteristics)
RAIN < ts / (CADC × ln(2^14)) − RADC = ts / (8 pF × 9.7) − 1 kΩ
```

| Sample time (12 MHz) | ts | Largest RAIN |
|---|---|---|
| 1.5 cycles | 0.125 µs | about 0.6 kΩ |
| 7.5 cycles | 0.625 µs | about 7 kΩ |
| 28.5 cycles | 2.4 µs | about 30 kΩ |
| 55.5 cycles | 4.6 µs | about 58 kΩ |
| 239.5 cycles | 20 µs | far above any sensible source |

The data sheet also gives 50 kΩ as the absolute maximum source resistance; beyond that, leakage currents add errors whatever the sample time.

### Where the source resistance hides

| Source | Its resistance |
|---|---|
| An op-amp output | a few ohms |
| A 10 kΩ potentiometer | 0 to 2.5 kΩ (the most in the middle) |
| A divider of 10 kΩ and 10 kΩ | 5 kΩ |
| A divider of 100 kΩ and 100 kΩ (to save battery current) | 50 kΩ |
| An NTC module (10 kΩ and 10 kΩ) | about 5 kΩ |

### The remedies

| Remedy | Cost |
|---|---|
| A longer sample time | slower conversions; fine for most sensors |
| Read the channel twice, keep the second reading | double time; the first reading "pre-charges" the capacitor |
| A capacitor (10 to 100 nF) from the pin to GND | the pin's own charge fills CADC instantly; the signal must change slowly |
| An op-amp buffer | an extra part; the classic answer for fast, high-impedance signals |
| Lower-value dividers | more current through them |

## The registers, explained

### ADC_SMPR2 (channels 0 to 9)

```bits
ADC_SMPR2
5:3 SMP1 = 101 channel 1: 55.5 cycles
2:0 SMP0 = 111 channel 0: 239.5 cycles
```

SMPR1 holds channels 10 to 17 the same way. Each channel keeps its own sample time, so a fast low-impedance channel and a slow high-impedance one can live in the same sequence.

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

static const char *const NAME[8] = { "1.5", "7.5", "13.5", "28.5", "41.5", "55.5", "71.5", "239.5" };

int main(void) {
    clock_72mhz();
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_ADC1EN;
    SysTick_Config(72000000 / 1000);
    uart_init();
    gpio_cfg(GPIOA, 0, GPIO_ANALOG);                 /* channel 0: a stiff 3.0 V (low source resistance) */
    gpio_cfg(GPIOA, 1, GPIO_ANALOG);                 /* channel 1: a sensor at 1.0 V behind 50 kOhm */
    ADC1->CR2 = ADC_CR2_ADON | ADC_CR2_EXTTRIG | ADC_CR2_EXTSEL;
    wait_ms(2);
    ADC1->CR2 |= ADC_CR2_CAL;
    while (ADC1->CR2 & ADC_CR2_CAL) { }

    for (uint32_t smp = 0; smp < 8; smp++) {         /* try every sample time on channel 1 */
        ADC1->SMPR2 = (7u << ADC_SMPR2_SMP0_Pos)     /* channel 0 always slow */
                    | (smp << ADC_SMPR2_SMP1_Pos);   /* channel 1: the one under test */
        adc_read(0);                                 /* channel 0 first: the capacitor now holds 3.0 V */
        uint32_t v = adc_read(1);                    /* then the 50 kOhm sensor */
        uart_puts(NAME[smp]); uart_puts(" cycles: "); uart_num(v);
        uart_puts(" ("); uart_num(v * 3300 / 4096); uart_puts(" mV)\r\n");
    }
    for (;;) { }
}
```

### Line by line

1. Both pins are analog inputs; the ADC is powered and calibrated as in lesson 8.3.
2. The loop tries the eight sample times on channel 1, leaving channel 0 at the longest.
3. Each time it converts channel 0 first, which leaves 3.0 V on the sample capacitor, then channel 1.
4. The result is printed as a code and in millivolts.

## Try it

[Open in simulator](/simulator/?lesson=stm32-blue-pill-8-4)

### Step by step

1. Set the potentiometer on PA0 near the top (about 3 V) and the one on PA1 to about 1 V.
2. Build and Run, and open the Serial Monitor. A potentiometer is a low-resistance source: all eight lines read about the same.
3. Turn PA1's potentiometer to its middle: its source resistance is now the highest it gets (a quarter of its value). The short sample times show a small error.

### Experiments

- **Swap the order.** Read channel 1 twice in a row instead of after channel 0: even 1.5 cycles is close now, because the capacitor already held 1.0 V.
- **Read the other way.** Set channel 0 to 0 V: now the short sample times read too **low**.
- **Choose a sample time.** For the 50 kΩ sensor, which is the shortest sample time that gives the right answer? Check it against the RAIN table.

## Mistakes the simulator catches

- **A high-impedance source with a short sample time.** The simulator charges the 8 pF capacitor through the source resistance of whatever is wired to the pin, so the reading is wrong exactly as on a board. Fix: a longer SMPx, or one of the remedies.
- **The temperature sensor with a short sample time.** What you see: a warning that it needs at least 17.1 µs (lesson 8.7).
- **An open input.** A pin with nothing connected reads whatever the capacitor last held: often the previous channel's value. On a board, an unconnected ADC pin is never "0".

## Check yourself

1. What does the ADC really measure at the end of the sample time?
2. Why does the previous channel matter?
3. Compute τ for a 10 kΩ source.
4. Why are about 9 time constants needed for 12 bits?
5. A sensor has 20 kΩ of source resistance. Which sample times are safe at 12 MHz?
6. Name three remedies for a high-impedance source.

### Answers

1. The voltage on its 8 pF sample capacitor.
2. The capacitor starts the sample time at the previous channel's voltage and must change from there.
3. (10 kΩ + 1 kΩ) × 8 pF = 88 ns.
4. The leftover error must be below half a step, 1 / 8 192 of the range: e^(−n) < 1 / 8 192 gives n ≈ 9.
5. 20 kΩ needs about 9 × 168 ns = 1.5 µs: 28.5 cycles (2.4 µs) and longer.
6. A longer sample time, a capacitor from the pin to GND for slow signals, an op-amp buffer (or lower-value dividers, or a double read).
