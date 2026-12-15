---
id: stm32-blue-pill-8-7
course: stm32-blue-pill
status: published
writer: PinForge team
test: run 5ms; run 600ms; expect serial "VDDA 3300 mV, sensor 1430 mV, chip 24.9 C"; temp 60; run 1100ms; expect serial "sensor 1279 mV, chip 60.0 C"; temp -10; run 1100ms; expect serial "chip -10.0 C"
tested: 2026-12-15
seo_title: STM32F103 internal temperature sensor and VREFINT: TSVREFE, channels 16 and 17, the 17.1 µs sample time, V25 and Avg_Slope, measuring VDDA
description: The two inputs inside the STM32F103's ADC1. Switch them on with TSVREFE, read channel 16 (temperature sensor) and channel 17 (VREFINT, 1.20 V) with a long enough sample time, turn the temperature sensor's voltage into degrees with V25 and Avg_Slope, measure the real supply VDDA with VREFINT, and learn why the sensor is good for changes but poor for absolute temperature.
---
# The temperature sensor and VREFINT

## What you will build

A program that measures two things **without a single wire**: the temperature of the STM32F103 chip itself, and the real voltage of its own analog supply, VDDA. Twice a second it prints:

```text
VDDA 3300 mV, sensor 1430 mV, chip 24.9 C
```

Both measurements come from two ADC1 channels that are not on any pin: channel 16, a temperature sensor built into the chip, and channel 17, VREFINT, a fixed 1.20 V reference.

### What you will learn

- What channels 16 and 17 are, and how to switch them on (TSVREFE).
- Why they need a long sample time, and what "17.1 µs" means in ADC cycles.
- The temperature formula with V25 and Avg_Slope, and how to do it in integer maths.
- How VREFINT lets the chip measure its own supply, and why that matters for every analog reading.
- How accurate the sensor really is: good for changes, poor for absolute degrees.

### Before you start

Lessons 8.2 (one conversion), 8.3 (calibration) and 8.4 (sample time).

## In simple words

> The chip has a thermometer inside it and a "known 1.20 V battery" inside it. You can point the ADC at either one, just like at a pin.

The temperature sensor is a small circuit next to the ADC whose output voltage goes **down** by about 4.3 mV for every degree the chip warms up. At 25 °C it gives about 1.43 V. Read it with the ADC, turn the code back into volts, and a line equation gives degrees.

VREFINT is a band-gap reference: a circuit that makes about 1.20 V whatever the supply does. The ADC measures everything as a fraction of VDDA (its supply, usually 3.3 V). If you read VREFINT and get 1 489, you can work backwards: VDDA = 1.20 V × 4 095 / 1 489 = 3.30 V. If the board's regulator gives 3.25 V instead, the code rises to about 1 512 and the program knows.

Both are off after reset to save current. One bit, TSVREFE, switches them on, and they exist on ADC1 only.

### Words to know

| Word | Meaning |
|---|---|
| Channel 16 | The internal temperature sensor (ADC1 only) |
| Channel 17 | VREFINT, the internal 1.20 V reference (ADC1 only) |
| TSVREFE | ADC1_CR2 bit 23: switches both on |
| V25 | The sensor's voltage at 25 °C: 1.43 V typical |
| Avg_Slope | How much it changes per degree: 4.3 mV/°C typical |
| VDDA | The ADC's supply and full-scale voltage |
| tSTART | Time the sensor needs after TSVREFE: up to 10 µs |

## How it works

### Two inputs that are not on any pin

```flow
@caption The ADC1 input multiplexer: 10 channels from the Blue Pill's pins, 2 from inside the chip
pins[IN0-IN7: PA0-PA7\nIN8-IN9: PB0-PB1] -> mux{ADC1 multiplexer}
ts[Temperature sensor\nchannel 16] -> mux
vref[VREFINT 1.20 V\nchannel 17] -> mux
en[TSVREFE = 1\nswitches both on] -> ts
mux -> adc[12-bit ADC\ncode = V x 4095 / VDDA]
```

Channels 10 to 15 exist inside the chip but go to pins only on bigger packages: on the Blue Pill's 48-pin chip they lead nowhere. Channels 16 and 17 are always inside. Select them in SQR3 (or JSQR) like any channel number.

### The sample time: at least 17.1 µs

The temperature sensor has a high output resistance, so the ADC's sample capacitor (lesson 8.4) needs a long time to charge to its voltage. The data sheet gives a minimum sample time of **17.1 µs** for it. At an ADC clock of 12 MHz:

| SMP | Cycles | Time at 12 MHz | Enough? |
|---|---|---|---|
| 110 | 71.5 | 6.0 µs | no |
| 111 | 239.5 | 20.0 µs | yes |

So channel 16 needs the longest setting, 239.5 cycles, unless you slow the ADC clock down. Use the same for VREFINT: it costs only microseconds and removes a source of error. The sample times of channels 16 and 17 are in SMPR1 (SMP16 at bits 20:18, SMP17 at bits 23:21).

### From code to degrees

```formula
@caption Step 1: the code back to millivolts, with the real VDDA
VSENSE = code × VDDA / 4095 = 1775 × 3300 mV / 4095 = 1430 mV
```

```formula
@caption Step 2: the reference manual's line (RM0008, 11.10)
T = (V25 − VSENSE) / Avg_Slope + 25 = (1430 − 1430) / 4.3 + 25 = 25 °C
```

The sensor's voltage goes **down** as it warms, which is why the formula is V25 minus VSENSE. At 60 °C it gives 1.43 − 35 × 0.0043 = 1.28 V.

One ADC step is 3 300 / 4 095 = 0.81 mV, which is 0.19 °C. That is why the program prints 24.9 at 25 °C: 1 775 is the nearest code, and it sits just below the exact value.

### Measuring VDDA with VREFINT

```formula
@caption VREFINT is fixed, so its code tells you the supply
VDDA = 1.20 V × 4095 / VREFINT code = 1.20 V × 4095 / 1489 = 3.30 V
```

Every ADC reading is a fraction of VDDA. Code 2 048 means 1.65 V only if VDDA is 3.30 V; with 3.20 V it means 1.60 V. Using the measured VDDA in step 1 removes that error. It matters most on battery-powered boards, where the supply falls as the battery runs down.

### How good is it, honestly?

| Value | Minimum | Typical | Maximum |
|---|---|---|---|
| V25 | 1.34 V | 1.43 V | 1.52 V |
| Avg_Slope | 4.0 mV/°C | 4.3 mV/°C | 4.6 mV/°C |
| VREFINT | 1.16 V | 1.20 V | 1.24 V |
| tSTART (sensor) | 4 µs | | 10 µs |

V25 alone can be 90 mV off: 90 / 4.3 = about 21 degrees. The reference manual says plainly that the offset changes from chip to chip and that the sensor suits measuring **changes** of temperature (is the chip heating up?) rather than the exact temperature. For a real thermometer, use an outside sensor (Module 10 reads one over I²C). VREFINT's ±3 % also makes the VDDA measurement ±3 %: good for "the battery is getting low", not for a precision meter.

Unlike newer STM32 families, the STM32F103 stores **no factory calibration values** for either of them. If you need better, calibrate one chip yourself: read it at a known temperature and save the difference (see Experiments).

Note also that the sensor measures the **die**, not the room. A chip running at 72 MHz is a few degrees warmer than the air around it.

## The registers, explained

### ADC1_CR2 (the bits this lesson adds)

```bits
ADC1_CR2
23 TSVREFE = 1 temperature sensor and VREFINT on
22 SWSTART = 1 start a regular conversion
20 EXTTRIG = 1 allow the external trigger...
19:17 EXTSEL = 111 ...which is SWSTART
3 RSTCAL = 0 lesson 8.3
2 CAL = 0 lesson 8.3
0 ADON = 1 ADC on
```

### ADC1_SMPR1

```bits
ADC1_SMPR1
23:21 SMP17 = 111 VREFINT: 239.5 cycles
20:18 SMP16 = 111 temperature sensor: 239.5 cycles
17:0 SMP10-15 = 0 channels 10-15: not on the Blue Pill's pins
```

### This program's values

| Register | Value | Meaning |
|---|---|---|
| RCC_CFGR ADCPRE | 10 | ADC clock = 72 / 6 = 12 MHz |
| ADC1_CR2 | ADON, TSVREFE, EXTTRIG, EXTSEL = 111 | on, internal channels on, started by SWSTART |
| ADC1_SMPR1 | 0x00FC 0000 | SMP16 = SMP17 = 239.5 cycles |
| ADC1_SQR3 | 16 or 17 | the channel of the next conversion |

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
    USART1->BRR = 625;
    USART1->CR1 = USART_CR1_UE | USART_CR1_TE;
}
static void uart_putc(char c) { while (!(USART1->SR & USART_SR_TXE)) { } USART1->DR = c; }
static void uart_puts(const char *s) { while (*s) uart_putc(*s++); }
static void uart_int(int32_t v) { char b[12]; int i = 0; uint32_t u = v < 0 ? -(uint32_t)v : (uint32_t)v;
    do { b[i++] = '0' + u % 10; u /= 10; } while (u); if (v < 0) uart_putc('-'); while (i) uart_putc(b[--i]); }
static void uart_tenths(int32_t t) {                 /* 253 -> "25.3", -47 -> "-4.7" */
    if (t < 0) { uart_putc('-'); t = -t; }
    uart_int(t / 10); uart_putc('.'); uart_putc((char)('0' + t % 10));
}

static void clock_72mhz(void) {                      /* lesson 3.3: ADC clock = 72 / 6 = 12 MHz */
    RCC->CR |= RCC_CR_HSEON;
    while (!(RCC->CR & RCC_CR_HSERDY)) { }
    FLASH->ACR = FLASH_ACR_PRFTBE | 2;
    RCC->CFGR = RCC_CFGR_PPRE1_DIV2 | RCC_CFGR_ADCPRE_DIV6 | RCC_CFGR_PLLSRC | RCC_CFGR_PLLMULL9;
    RCC->CR |= RCC_CR_PLLON;
    while (!(RCC->CR & RCC_CR_PLLRDY)) { }
    RCC->CFGR |= RCC_CFGR_SW_PLL;
    while ((RCC->CFGR & RCC_CFGR_SWS_Msk) != RCC_CFGR_SWS_PLL) { }
}

static uint32_t adc_read(uint32_t ch) {              /* one conversion of one channel, started by software */
    ADC1->SQR3 = ch;
    ADC1->CR2 |= ADC_CR2_SWSTART;
    while (!(ADC1->SR & ADC_SR_EOC)) { }
    return ADC1->DR;                                 /* reading DR clears EOC */
}
static uint32_t adc_sum16(uint32_t ch) {             /* 16 conversions added up: 0 to 65 520 */
    uint32_t s = 0;
    for (int i = 0; i < 16; i++) s += adc_read(ch);
    return s;
}

int main(void) {
    clock_72mhz();
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_ADC1EN;   /* port A for the USART pin */
    SysTick_Config(72000000 / 1000);
    uart_init();

    ADC1->CR2 = ADC_CR2_ADON;                        /* power up */
    uint32_t t = ms; while (ms - t < 2) { }
    ADC1->CR2 |= ADC_CR2_CAL;                        /* lesson 8.3 */
    while (ADC1->CR2 & ADC_CR2_CAL) { }

    ADC1->CR2 |= ADC_CR2_TSVREFE;                    /* switch on the temperature sensor and VREFINT */
    t = ms; while (ms - t < 2) { }                   /* the sensor needs up to 10 us to start (data sheet: tSTART) */
    ADC1->SMPR1 = (7u << ADC_SMPR1_SMP16_Pos)        /* 239.5 cycles = 20 us at 12 MHz: at least 17.1 us */
                | (7u << ADC_SMPR1_SMP17_Pos);
    ADC1->CR2 |= ADC_CR2_EXTTRIG | ADC_CR2_EXTSEL;   /* EXTSEL = 111: conversions start with SWSTART */

    for (;;) {
        uint32_t vref16 = adc_sum16(17);             /* VREFINT: 1.20 V, whatever VDDA is */
        uint32_t temp16 = adc_sum16(16);             /* the temperature sensor */

        uint32_t vdda = (1200u * 4095u * 16u + vref16 / 2) / vref16;   /* mV: VDDA = 1.20 V x 4095 / code */
        uint32_t v10 = (temp16 * vdda * 10u + 4095u * 8u) / (4095u * 16u); /* the sensor's voltage in 0.1 mV */
        int32_t d = 14300 - (int32_t)v10;            /* V25 - VSENSE, in 0.1 mV (V25 = 1.43 V) */
        int32_t tenths = 250 + (d * 10 + (d < 0 ? -21 : 21)) / 43;     /* / 4.3 mV per degree, rounded */

        uart_puts("VDDA "); uart_int((int32_t)vdda);
        uart_puts(" mV, sensor "); uart_int((int32_t)(v10 / 10));
        uart_puts(" mV, chip "); uart_tenths(tenths);
        uart_puts(" C\r\n");
        t = ms; while (ms - t < 500) { }
    }
}
```

### Line by line

1. `clock_72mhz()` sets the ADC clock to 12 MHz (ADCPRE = 6), at most 14 MHz.
2. The ADC is powered up, waits, and calibrates (lesson 8.3).
3. `TSVREFE` switches on the sensor and VREFINT; the program then waits 2 ms, far more than the 10 µs the sensor needs.
4. SMP16 and SMP17 are set to 239.5 cycles: 20 µs, more than 17.1 µs.
5. `adc_read()` puts a channel number in SQR3, starts one conversion with SWSTART and waits for EOC.
6. `adc_sum16()` adds 16 conversions. On a real chip this averages away noise; the sum also keeps 4 extra bits for the maths.
7. VDDA in millivolts = 1 200 × 4 095 × 16 / (sum of 16 VREFINT codes). The `+ vref16 / 2` rounds instead of cutting off.
8. The sensor voltage is worked out in tenths of a millivolt, so the division by 4.3 mV can be done as "× 10 / 43" in whole numbers; the ±21 rounds to the nearest tenth of a degree.
9. `uart_tenths()` prints 253 as "25.3" and −100 as "-10.0".

No `float` is used: on the Cortex-M3 (no floating-point unit) the integer version is smaller and faster. Lesson 9.5 shows printf with floats when you want it.

## Try it

[Open in simulator](/simulator/?lesson=stm32-blue-pill-8-7)

### Step by step

1. Build and Run, open the Serial Monitor: "VDDA 3300 mV, sensor 1430 mV, chip 24.9 C".
2. With nothing selected, the bar under the board shows **chip temperature**. Drag it to 60: the sensor voltage falls to 1 279 mV and the program prints 60.0 C.
3. Drag it to −10: 1 580 mV, −10.0 C. The colder the chip, the higher the voltage.
4. In the simulator VDDA is always 3.30 V. On a real Blue Pill the line shows what your regulator really gives, usually a little different.

### Experiments

- **Too short a sample time.** Set SMP16 to 0 (1.5 cycles). The simulator warns that the sensor needs 17.1 µs, and the reading moves by a degree or two, depending on the channel converted just before (the capacitor never finishes charging).
- **Forget TSVREFE.** Remove that line: channels 16 and 17 read 0 and the simulator says why. VDDA becomes a division by zero (the Cortex-M3 returns 0 for it, with no fault by default).
- **ADC2.** Try reading channel 16 on ADC2: it reads 0. The internal channels are wired to ADC1 only.
- **One-point calibration.** On a real board, write down the reading at a known room temperature and keep the difference as a constant, `#define T_OFFSET_TENTHS (-37)`, added to every result. The slope's ±7 % still remains, but near room temperature the error drops to about a degree.
- **Watch the chip warm up.** On a real board, print once a second for ten minutes after power-up: the die temperature climbs a few degrees and settles. That is the kind of question the sensor answers well.

## Mistakes the simulator catches

- **TSVREFE not set.** What you see: "channel 16 (temperature sensor) needs TSVREFE (ADC1->CR2 bit 23) and exists on ADC1 only: it reads 0."
- **Reading channel 16 or 17 on ADC2.** The same message: these channels are ADC1's.
- **Sample time under 17.1 µs.** What you see: "the temperature sensor needs a sample time of at least 17.1 us (data sheet: TS_temp); with 1.5 cycles at 12 MHz it reads too low." The number of cycles and the ADC clock in the message are yours.
- **SWSTART without EXTTRIG and EXTSEL = 111.** The lesson 8.2 warning: nothing is converted and the program waits for EOC for ever.

## Check yourself

1. Which channels are the temperature sensor and VREFINT, and on which ADC?
2. The ADC clock is 9 MHz. Which is the shortest sample time setting that gives at least 17.1 µs for channel 16?
3. The sensor reads 1.34 V. With the typical values, what temperature is that?
4. VREFINT reads 1 552 counts. Roughly what is VDDA?
5. Why does the program print 24.9 rather than 25.0 at exactly 25 °C?
6. Your chip prints 31 °C in a 22 °C room. Is it broken?

### Answers

1. Channel 16 and channel 17, on ADC1 only.
2. 239.5 cycles: 239.5 / 9 MHz = 26.6 µs. The next one down, 71.5 cycles, is only 7.9 µs.
3. (1.43 − 1.34) / 0.0043 + 25 = 20.9 + 25, about 46 °C.
4. 1.20 × 4 095 / 1 552 = 3.17 V.
5. One ADC step is about 0.19 °C, and the code nearest the exact voltage is a little low; the integer maths shows that small step.
6. Probably not: the die is warmer than the air, and V25 alone can be off by about 20 degrees from chip to chip. Calibrate it, or use an outside sensor for real temperatures.
