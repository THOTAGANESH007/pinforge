---
id: stm32-blue-pill-15-1
course: stm32-blue-pill
status: published
writer: PinForge team
circuit: ntc PA0; pot PA1; relay PB0; led PA5 red
test: analog 1 2048; ntc 20; run 1100ms; expect serial "temperature controller\r\nT 20.0 C  set 25.0 C  heater ON"; expect high PB0; ntc 25.3; run 1000ms; expect high PB0; ntc 26; mark; run 2000ms; expect low PB0; expect serial "set 25.0 C  heater off"; ntc 20; run 1000ms; expect low PB0; run 2500ms; expect high PB0; analog 1 4095; mark; run 1500ms; expect serial "set 40.0 C"; ntc 51; mark; run 1500ms; expect serial "OVERHEAT"; expect low PB0; expect high PA5; ntc 30; analog 0 4095; mark; run 1500ms; expect serial "T --.- C  set 40.0 C  heater off  SENSOR FAULT"; expect low PB0; expect high PA5
tested: 2026-12-15
seo_title: STM32 Blue Pill project: NTC thermostat with a set-point knob, ADC scan and DMA, lookup table, hysteresis, relay protection, fail-safe and watchdog
description: A complete STM32F103 temperature controller. An NTC module and a set-point knob are read together by an ADC1 scan moved by DMA, the count becomes degrees through a lookup table with interpolation, a moving average smooths it, on/off control with a 1 C band drives a relay that may switch at most every 3 s, faults switch the heater off, and an IWDG guards it all.
---
# Project: temperature controller

## What you will build

A thermostat for a small heater: the kind that keeps an incubator, a seed tray or a drying box at a set temperature. An NTC sensor measures the temperature, a knob sets the wanted temperature, a relay switches the heater (in the simulator it switches a lamp, easier to watch), and a red LED shows a fault. Every two seconds it reports over the Serial Monitor:

```text
temperature controller
T 20.0 C  set 25.0 C  heater ON
T 25.9 C  set 25.0 C  heater ON
T 26.0 C  set 25.0 C  heater off
T 20.0 C  set 25.0 C  heater off
T 20.0 C  set 25.0 C  heater ON
```

Module 15 builds whole products from the pieces of the course, so this lesson starts from a specification, as a real project does:

| Requirement | Value |
|---|---|
| Set point | 10 to 40 C from the knob, in 0.5 C steps |
| Control | Heater on at 0.5 C below the set point, off at 0.5 C above |
| Relay protection | At most one change every 3 seconds |
| Measuring | Both inputs every 100 ms, the average of the last 8 |
| Sensor fault | A reading outside -10 to 100 C: heater off, red LED |
| Overheat | More than 10 C above the set point: heater off, red LED |
| Reporting | A status line every 2 s and at every change; `?` for one now |
| Safety net | A 1 s independent watchdog |

### What you will learn

- Reading two analog inputs together with an ADC scan and DMA.
- Turning an NTC's voltage into degrees with a lookup table.
- Choosing the ADC sample time from the source's resistance.
- Smoothing readings with a moving average.
- On/off control with a band, and why the band is needed.
- Protecting a relay, failing safe, and guarding the program with a watchdog.

### Before you start

Module 8 (the ADC: calibration in 8.3, sample time in 8.4, scan mode with DMA in 8.5), Module 9 (the USART) and lesson 13.3 (the independent watchdog).

## In simple words

A thermostat in a house does three things: it measures the temperature, compares it with the temperature you want, and switches the heating on or off. It does not switch at exactly 20 degrees both ways, or it would click on and off all day: it switches on a little below and off a little above.

This project does the same with a Blue Pill. The hard parts are the details a real product must get right: turning a voltage into degrees correctly, not reacting to every small jitter, not wearing out the relay, and switching the heater off whenever something is wrong.

### Words to know

| Word | Meaning |
|---|---|
| Set point | The temperature the controller tries to keep |
| Band (hysteresis) | The gap between the switch-on and switch-off temperatures |
| NTC | A resistor whose resistance falls as it gets warmer |
| Lookup table | Known values the program searches instead of calculating |
| Interpolation | A straight line between two table entries |
| Moving average | The average of the last few readings, updated with each new one |
| Relay | A switch moved by an electromagnet |
| Fail-safe | Going to the harmless state when something is wrong: here, heater off |

## How it works

### The parts

| Part | Pin | Job |
|---|---|---|
| NTC module | PA0 (ADC1 channel 0) | The temperature, as a voltage |
| Knob (potentiometer) | PA1 (ADC1 channel 1) | The set point |
| Relay module | PB0 | HIGH = relay on = heater on |
| Red LED | PA5 | A fault |
| Serial Monitor | USART1 (PA9, PA10) | Status, and `?` |

### Both inputs in one go: scan and DMA

The ADC is set to **scan** two channels, 0 then 1, and the DMA moves each result into a two-entry array, `adc[0]` and `adc[1]`, in circular mode. Every 100 ms the program reads the array (filled by the previous scan) and starts the next scan with SWSTART. Converting both channels takes about 0.12 ms, so the results are always ready long before they are read, and the CPU never waits for the ADC.

```flow
@caption Every 100 ms: read the last results, start a new scan; the ADC and the DMA do the rest alone
tick[SysTick: 100 ms] -> read[read adc 0 and adc 1,\nstart the next scan]
read -> scan[ADC: channel 0,\nthen channel 1]
scan -> dma[DMA1 channel 1:\nDR to adc 0, adc 1]
```

### The NTC module

The module is a voltage divider: the NTC from OUT to GND and a fixed 10 kΩ from 3.3 V to OUT. The NTC has 10 kΩ at 25 C, so at 25 C OUT is half of 3.3 V and the ADC reads 2048. When it gets warmer the NTC's resistance falls, and so does OUT.

The relation is not a straight line: R = 10 kΩ × e^(3950 × (1/T − 1/298.15)) with T in kelvin, and the count is 4095 × R / (R + 10 kΩ). The program has no logarithms (there is no maths library here), and a microcontroller should not spend its time on them anyway.

### From a count to degrees: a lookup table

The table `NTC[]` holds the count every 5 C from −10 C to 100 C, worked out once on a PC with the formula. The program finds the two entries around the reading and draws a straight line between them.

**Worked example: a count of 2093.** The table has 2278 at 20 C and 2048 at 25 C. From 20 C the count has fallen by 2278 − 2093 = 185 of the 230 counts the 5 degrees span: 20 + 5 × 185 / 230 = 24.0 C. In tenths of a degree with whole numbers: 200 + 185 × 50 / 230 = 240.

Between the 5-degree points the real curve bends a little away from the straight line; over the whole table the error stays under 0.2 C, finer than the sensor's own accuracy.

### The sample time

The ADC's 8 pF sampling capacitor charges through the source's resistance. The NTC module's output behaves like 5 kΩ at 25 C (10 kΩ in parallel with 10 kΩ), and the capacitor last held the knob's voltage, so it must recharge in the sampling time. The data sheet's formula gives the largest source resistance for a given sample time:

R_max = T_s / (f_ADC × C_ADC × ln(2^14)) − R_ADC

With the ADC clock at 4 MHz and 1.5 cycles, R_max is about 3.8 kΩ: less than the module's 5 kΩ. With 239.5 cycles it is more than 600 kΩ. Since the program only needs a reading every 100 ms, it takes the longest sample time: both channels still take only about 0.12 ms.

### The knob

The knob's count, averaged like the temperature, becomes 60 steps of 0.5 C from 10 C: set = 10.0 + 0.5 × round(count × 60 / 4095). In the middle (2048) that is 25.0 C. Averaging 8 readings stops the set point from flickering between two steps.

### Smoothing: a moving average

Real readings jitter by a few counts. The program keeps the last 8 samples of each channel in a ring and their sum. For each new sample it subtracts the oldest from the sum and adds the newest: the average costs one subtraction and one addition, not eight additions. After a sudden change the average takes 8 samples, 0.8 s, to settle, far quicker than a heater changes a temperature.

### On/off control with a band

```wave
@unit 50
@caption The band at work: the heater switches off when the temperature passes 25.5 C and on again only below 24.5 C; inside the band it keeps doing what it was doing
^ 3 "above 25.5: OFF"
^ 7 "below 24.5: ON"
T (C): ==========; 24.3, 24.8, 25.2, 25.6, 25.3, 24.9, 24.6, 24.4, 24.9, 25.4
!heater: 1110000111
```

Below 24.5 C the heater goes on; it stays on until 25.5 C, then off until 24.5 C again. Without the band, a reading that jitters around 25.0 C would switch the relay many times a second.

### Protecting the relay

A relay's contacts wear each time they switch a load: data sheets often promise about 100 000 operations at full load. Switching once a second, that is 28 hours. So the program allows at most one change every 3 seconds, whatever the reading does. The test shows it: the temperature jumps from 20 C to 26 C, but the heater went on less than 3 s before, so it stays on until the 3 s are over (the "T 25.9 C ... heater ON" line).

### Failing safe

Two checks run on every average, before the control:

- **Sensor fault.** A broken wire leaves OUT at 3.3 V (4095); a short pulls it to 0. Both fall outside the table. The program cannot know the temperature, so the heater goes off and the red LED lights.
- **Overheat.** More than 10 C above the set point means something is wrong, such as a stuck relay contact. The program switches off what it can and shows the fault.

Off is the safe state for a heater: a cold incubator is a problem, a burning one is a disaster. That is why PB0 is set LOW **before** it becomes an output: during start-up the relay never clicks on.

### The watchdog

The longest pass through the main loop prints a status line of about 50 characters, about 4 ms at 115 200 baud. A 1 s IWDG (LSI 40 kHz / 32 = 1250 Hz, RLR = 1249) leaves a huge margin. It is reloaded only at the end of the main loop, never in an interrupt: an interrupt would keep running even if the main loop hung. After a watchdog reset the program says "restarted by the watchdog" (RCC_CSR.IWDGRSTF), and the reset has already made PB0 an input again, so the relay is off.

### On a real board

Never wire a mains heater yourself without the training to do it safely: use a certified relay box or a solid-state relay. Choose a relay module that a 3.3 V output can switch (high-level trigger, or an opto-isolated input). Keep the NTC's wires short or twisted, away from the heater's wires. And expect overshoot: a real heater stays hot after it is switched off, so the temperature keeps rising for a while.

## The registers, explained

| Register | Setting | Why |
|---|---|---|
| RCC->CFGR.ADCPRE | /2 | ADC clock 4 MHz |
| GPIOA CRL (PA0, PA1) | analog (CNF = 00, MODE = 00) | ADC inputs |
| ADC1->SMPR2 | 7 for channels 0 and 1 | 239.5-cycle samples |
| ADC1->SQR1, SQR3 | L = 1; channel 0, then 1 | A scan of two |
| ADC1->CR1 | SCAN | Convert the whole sequence |
| ADC1->CR2 | ADON, CAL, DMA, EXTTRIG, EXTSEL = 111, SWSTART | Calibrate, start by software, DMA requests |
| DMA1_Channel1 | CPAR = &ADC1->DR, CMAR = adc, CNDTR = 2, 16-bit, MINC, CIRC | Results into adc[] |
| GPIOB->BSRR / BRR bit 0 | relay | Heater on / off |
| IWDG KR, PR, RLR | 0xCCCC, 0x5555, PR = 3, RLR = 1249, 0xAAAA | 1 s watchdog |
| RCC->CSR | IWDGRSTF, RMVF | Why the chip restarted |

## The code

```c
#include <stdint.h>
#include "stm32f1.h"

/* Project: temperature controller. An NTC module on PA0 (ADC1 channel 0) measures the temperature, the knob on PA1
   (channel 1) sets the set point from 10 to 40 C, a relay on PB0 switches the heater (here a lamp), and the red LED on
   PA5 shows a fault. On/off control with a 1 C band, at most one relay change every 3 s, heater off for a broken sensor
   or an overheat. Status on USART1 (115200 baud), "?" for one now. A 1 s independent watchdog. 8 MHz HSI. */

#define RELAY (1u << 0)                          /* PB0: HIGH = relay on = heater on */
#define FAULT (1u << 5)                          /* PA5: red LED */
#define NO_T  (-1000)                            /* "no temperature" */

/* the NTC module's ADC count every 5 C from -10 C to 100 C (10k NTC, B = 3950, 10k resistor, 3.3 V) */
static const uint16_t NTC[23] = { 3495, 3337, 3156, 2955, 2738, 2510, 2278, 2048, 1825, 1614, 1419, 1241,
                                  1081, 940, 815, 707, 613, 532, 462, 401, 350, 305, 267 };

/* ---------- time ---------- */
static volatile uint32_t ms, tick;
void SysTick_Handler(void) { ms++; if (ms % 100 == 0) tick = 1; }   /* a sample every 100 ms */

/* ---------- serial: polled output, received characters by interrupt ---------- */
static void putc_(char c) { while (!(USART1->SR & USART_SR_TXE)) { } USART1->DR = (uint8_t)c; }
static void puts_(const char *s) { while (*s) putc_(*s++); }
static void put_uint(uint32_t u) { char b[11]; int n = 0; do { b[n++] = '0' + u % 10; u /= 10; } while (u); while (n) putc_(b[--n]); }
static void put_t10(int32_t t10) { if (t10 < 0) { putc_('-'); t10 = -t10; } put_uint((uint32_t)t10 / 10); putc_('.'); putc_('0' + t10 % 10); }
static volatile char rx_ch;
static volatile int rx_new;
void USART1_IRQHandler(void) { if (USART1->SR & USART_SR_RXNE) { rx_ch = (char)USART1->DR; rx_new = 1; } }

/* ---------- the ADC: channels 0 and 1 in one scan, results moved by DMA ---------- */
static volatile uint16_t adc[2];                 /* adc[0] = NTC, adc[1] = knob */

static void adc_init(void) {
    RCC->CFGR |= RCC_CFGR_ADCPRE_DIV2;           /* ADC clock = 8 MHz / 2 = 4 MHz (14 MHz at most) */
    gpio_cfg(GPIOA, 0, GPIO_ANALOG);
    gpio_cfg(GPIOA, 1, GPIO_ANALOG);
    ADC1->SMPR2 = (7u << 0) | (7u << 3);         /* 239.5 cycles on both: the NTC module is a 5 kOhm source */
    ADC1->SQR1 = (2u - 1) << 20;                 /* L: 2 conversions */
    ADC1->SQR3 = (0u << 0) | (1u << 5);          /* first channel 0, then channel 1 */
    ADC1->CR1 = ADC_CR1_SCAN;
    ADC1->CR2 = ADC_CR2_ADON;                    /* power up, then wait at least 1 us */
    for (volatile int d = 0; d < 20; d++) { }
    ADC1->CR2 |= ADC_CR2_RSTCAL; while (ADC1->CR2 & ADC_CR2_RSTCAL) { }
    ADC1->CR2 |= ADC_CR2_CAL;    while (ADC1->CR2 & ADC_CR2_CAL) { }
    DMA1_Channel1->CPAR = (uint32_t)&ADC1->DR;
    DMA1_Channel1->CMAR = (uint32_t)adc;
    DMA1_Channel1->CNDTR = 2;
    DMA1_Channel1->CCR = DMA_CCR_MINC | DMA_CCR_CIRC | DMA_CCR_PSIZE_0 | DMA_CCR_MSIZE_0 | DMA_CCR_EN;   /* 16-bit, circular */
    ADC1->CR2 |= ADC_CR2_DMA | ADC_CR2_EXTTRIG | ADC_CR2_EXTSEL;   /* EXTSEL = 111: started by SWSTART */
}
static void adc_start(void) { ADC1->CR2 |= ADC_CR2_SWSTART; }   /* both channels, about 0.12 ms; DMA fills adc[] */

/* ---------- from a count to tenths of a degree, with the table ---------- */
static int32_t count_to_t10(uint32_t c) {
    if (c > NTC[0] || c <= NTC[22]) return NO_T;   /* outside -10 to 100 C: a broken or shorted sensor */
    int i = 0;
    while (c <= NTC[i + 1]) i++;                 /* NTC[i] >= c > NTC[i + 1] */
    return (-10 + 5 * i) * 10 + (int32_t)(NTC[i] - c) * 50 / (NTC[i] - NTC[i + 1]);
}

/* ---------- the controller ---------- */
static int32_t set10 = 250;                      /* the set point, tenths of a degree */
static int heater, fault;                        /* fault: 0 none, 1 sensor, 2 overheat */
static uint32_t last_switch, next_report;

static void relay(int on) {
    if (on == heater) return;
    heater = on; last_switch = ms;
    if (on) GPIOB->BSRR = RELAY; else GPIOB->BRR = RELAY;
}
static void report(int32_t t10) {
    next_report = ms + 2000;
    puts_("T "); if (t10 == NO_T) puts_("--.-"); else put_t10(t10);
    puts_(" C  set "); put_t10(set10); puts_(" C  heater "); puts_(heater ? "ON" : "off");
    if (fault == 1) puts_("  SENSOR FAULT"); else if (fault == 2) puts_("  OVERHEAT");
    puts_("\r\n");
}

int main(void) {
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_IOPBEN | RCC_APB2ENR_USART1EN | RCC_APB2ENR_ADC1EN;
    RCC->AHBENR |= RCC_AHBENR_DMA1EN;
    GPIOB->BRR = RELAY; gpio_cfg(GPIOB, 0, GPIO_OUT_PP_2MHZ);   /* the heater is off before the pin drives */
    GPIOA->BRR = FAULT; gpio_cfg(GPIOA, 5, GPIO_OUT_PP_2MHZ);
    gpio_cfg(GPIOA, 9, GPIO_AF_PP_2MHZ);
    USART1->BRR = 69; USART1->CR1 = USART_CR1_UE | USART_CR1_TE | USART_CR1_RE | USART_CR1_RXNEIE;
    NVIC_EnableIRQ(USART1_IRQn);
    adc_init();
    SysTick_Config(8000000 / 1000);

    IWDG->KR = 0xCCCC;                           /* start the watchdog: LSI 40 kHz / 32 = 1250 Hz */
    IWDG->KR = 0x5555; IWDG->PR = 3; IWDG->RLR = 1250 - 1;   /* 1 s */
    while (IWDG->SR & (IWDG_SR_PVU | IWDG_SR_RVU)) { }   /* the values reach the LSI domain (lesson 13.3) */
    IWDG->KR = 0xAAAA;
    puts_((RCC->CSR & RCC_CSR_IWDGRSTF) ? "restarted by the watchdog\r\n" : "temperature controller\r\n");
    RCC->CSR |= RCC_CSR_RMVF;

    static uint16_t ring_t[8], ring_k[8];        /* the last 8 samples of each channel: moving averages */
    uint32_t n = 0, sum_t = 0, sum_k = 0;
    int32_t t10 = NO_T;
    adc_start();
    for (;;) {
        if (tick) {
            tick = 0;
            uint32_t c = adc[0], k = adc[1];     /* the scan started 100 ms ago has long finished */
            adc_start();                         /* the next one */
            sum_t += c - ring_t[n % 8]; ring_t[n % 8] = (uint16_t)c;
            sum_k += k - ring_k[n % 8]; ring_k[n % 8] = (uint16_t)k;
            n++;
            if (n >= 8) {
                set10 = 100 + (int32_t)((sum_k / 8 * 60 + 2047) / 4095) * 5;   /* 10.0 to 40.0 C in 0.5 C steps */
                t10 = count_to_t10(sum_t / 8);
                int was = fault, was_heater = heater;
                fault = t10 == NO_T ? 1 : t10 > set10 + 100 ? 2 : 0;    /* broken sensor, or 10 C over the set point */
                if (fault) { relay(0); GPIOA->BSRR = FAULT; }
                else {
                    GPIOA->BRR = FAULT;
                    if (last_switch == 0 || ms - last_switch >= 3000) {   /* protect the relay: 3 s between changes */
                        if (!heater && t10 <= set10 - 5) relay(1);
                        else if (heater && t10 >= set10 + 5) relay(0);
                    }
                }
                if (fault != was || heater != was_heater) report(t10);  /* every change at once */
                else if ((int32_t)(ms - next_report) >= 0) report(t10);
            }
        }
        if (rx_new) { rx_new = 0; if (rx_ch == '?') report(t10); }
        IWDG->KR = 0xAAAA;                       /* reload the watchdog: only here, in the main loop */
    }
}
```

### Line by line

1. `NTC[]` is the table; SysTick counts milliseconds and raises `tick` every 100 ms.
2. `adc_init()` sets the ADC clock, the analog pins, the sample times and the two-channel scan, calibrates, and prepares DMA1 channel 1 in circular mode.
3. `count_to_t10()` finds the table segment and interpolates, or returns `NO_T` outside the table.
4. `relay()` acts only on a real change and notes its time; `report()` prints a status line and moves the next regular one 2 s on.
5. `main()` makes PB0 and PA5 LOW outputs first, sets up the serial port, the ADC and SysTick, starts the watchdog and says why it started.
6. On each tick: the two new samples go into the moving averages; from the 8th on, the set point, the temperature, the fault checks, then the control with the band and the 3 s rule.
7. `?` asks for a status line; the watchdog is reloaded at the end of every pass.

## Try it

[Open in simulator](/simulator/?lesson=stm32-blue-pill-15-1)

### Build it in steps

1. Read channel 0 once a second and print the raw count: 2048 at 25 C.
2. Add the table and print degrees; check a few temperatures against the table.
3. Add the knob on channel 1, the scan and the DMA.
4. Add the moving average, then the control with the band, then the 3 s rule.
5. Add the fault checks and the watchdog last.

### Check your result

1. Build and Run with the knob in the middle. Click the NTC module and set 20 C: `T 20.0 C  set 25.0 C  heater ON`, and the lamp on the relay lights.
2. Set 25.3 C: nothing changes, it is inside the band. Set 26 C: the heater goes off once 3 s have passed since it went on.
3. Turn the knob fully up: `set 40.0 C`, and the heater goes on again.
4. Set 51 C: `OVERHEAT`, heater off, red LED on. Set 30 C again: the fault clears.
5. Type `?`: a status line at once.

### Extensions

1. **Latch the fault.** After a fault, keep the heater off until someone types `r`, even if the reading is good again. A real product must not quietly start heating after an overheat.
2. **Time-proportional control.** Divide time into 10 s windows and switch the heater on for a share of each window that grows with the difference from the set point: 0 % at the set point, 100 % at 2 C below. The temperature stays much steadier.
3. **A cooler too.** Add a second relay that switches a fan on at 2 C above the set point.
4. **Minimum and maximum.** Keep the lowest and highest temperatures since start in two backup registers (lesson 13.1), and print them with `?`.

## Mistakes the simulator catches

- **The DMA clock forgotten.** Remove the DMA1EN line. What you see: "DMA1 was written while its clock is off: set RCC->AHBENR bit 0 (DMA1EN) first.", `adc[]` stays 0, and the controller reports `SENSOR FAULT`. The fault check did its job: a wrong reading kept the heater off.
- **No calibration.** Remove the CAL line. What you see: at 20 C the controller reads 19.7 C, because an uncalibrated ADC has an offset. Small, but it is 0.3 C of heating for nothing, on every unit.
- **No 3 s rule.** Let the control switch at any time and move the temperature 20 C, 26 C, 20 C a second apart: the relay switches off and on again within about a second. With a noisy sensor it would chatter.

## Check yourself

1. Why does the NTC module's count fall when it gets warmer?
2. Work out the temperature for a count of 1700.
3. Why use a table instead of the formula?
4. Why is the sample time set to 239.5 cycles here?
5. What does the band do, and what happens without it?
6. Why must PB0 be set LOW before it becomes an output?

### Answers

1. The NTC's resistance falls when it warms, and it is the lower half of the divider, so OUT falls.
2. 1700 is between 1825 (30 C) and 1614 (35 C): 300 + (1825 − 1700) × 50 / 211 = 300 + 29 = 329, so 32.9 C.
3. There is no maths library, a logarithm is slow, and the table with straight lines is accurate to 0.2 C.
4. The NTC module is a 5 kΩ source; with 1.5 cycles at 4 MHz the capacitor may not recharge fully (3.8 kΩ at most), and the program has plenty of time.
5. It separates the switch-on and switch-off temperatures, so small jitter cannot switch the relay; without it the relay would chatter around the set point.
6. A reset leaves the pin an input and the output register at 0; making it an output with a 1 already in ODR would switch the heater on for a moment during every start.
