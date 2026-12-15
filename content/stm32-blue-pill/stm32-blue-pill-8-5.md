---
id: stm32-blue-pill-8-5
course: stm32-blue-pill
status: published
writer: PinForge team
circuit: pot PA0; pot PA1; pot PA2; pot PA3; led PA6 green; led PA7 yellow; led PB0 red; led PB1 blue
test: analog 0 1024; analog 1 2048; analog 2 3072; analog 3 4095; run 5ms; run 50ms; expect duty PA6 25 1; expect duty PA7 50 1; expect duty PB0 75 1; expect duty PB1 100 1; analog 0 4095; analog 3 0; run 20ms; expect duty PA6 100 1; expect duty PB1 0 1
tested: 2026-12-15
seo_title: STM32F103 ADC scan mode with DMA: SCAN, SQR1 L, continuous conversion and DMA1 channel 1 in circular mode
description: Read several ADC channels continuously on the STM32F103 with no CPU work: scan mode converts a sequence of channels (SQR1 L, SQ1 to SQ4), continuous mode repeats it, and DMA1 channel 1 copies every result from ADC1_DR into an array, in circular mode, for ever. Four knobs drive four PWM LEDs.
---
# Scan mode with DMA

## What you will build

Four knobs, four LEDs, and a CPU that does nothing but copy four numbers. Potentiometers on **PA0 to PA3** (ADC channels 0 to 3) set the brightness of LEDs on PA6, PA7, PB0 and PB1, TIM3's four PWM channels.

The ADC converts the four channels one after another, again and again, about 44 000 times a second. After each conversion the **DMA** copies the result from the ADC's data register into an array, `knob[4]`, and moves on to the next element; after the fourth it starts again at the first. The main loop never waits for the ADC: whenever it looks, `knob[]` holds the latest four readings.

### What you will learn

- Scan mode: converting a sequence of channels with one start.
- The regular sequence: SQR1's length L and the SQ1 to SQ16 fields.
- Continuous mode: starting the sequence again automatically.
- Why scan mode needs DMA on this ADC.
- How to set up DMA1 channel 1 for the ADC: CPAR, CMAR, CNDTR, CCR, circular mode.
- How fast it runs, and what the main loop sees.

### Before you start

Lessons 8.2 and 8.4. DMA gets its own module (12); here you use just what this job needs.

## In simple words

> The ADC goes down a list of channels, over and over. The DMA is a conveyor belt that carries each result to the next box of an array, round and round.

The ADC has one data register, DR. In scan mode it converts channel 0, puts the result in DR, converts channel 1, puts that result in DR, and so on: each result overwrites the one before. Nobody could read DR fast enough with code, and the STM32F103's ADC only raises EOC at the end of the whole sequence. So a second piece of hardware, the DMA controller, takes each result away the moment it appears, and stores it in RAM. Nothing is lost, and the CPU is free.

### Words to know

| Word | Meaning |
|---|---|
| Scan mode | CR1.SCAN = 1: convert every channel of the sequence, not only SQ1 |
| Sequence length L | SQR1 bits 23:20: the number of conversions − 1 |
| Continuous mode | CR2.CONT = 1: start again after each sequence |
| DMA | Direct memory access: copies data between peripherals and memory without the CPU |
| DMA request | The ADC's signal "a result is ready" (CR2.DMA = 1) |
| Circular mode | The DMA starts again from the beginning after the last transfer |
| CNDTR | The number of transfers per round |

## How it works

### The flow of one round

```flow
@caption ADC scan + DMA: four conversions, four transfers, repeat
seq[sequence: ch0, ch1,\nch2, ch3] -> conv[convert one channel\n(68 ADC cycles)]
conv -> dr[ADC1_DR = result]
dr -> req[DMA request]
req -> dma[DMA1 channel 1:\nDR -> knob[i], i++]
dma -> conv
dma -> wrap[after knob[3]:\nback to knob[0]]
```

### Setting up the sequence

| Register | Value | Meaning |
|---|---|---|
| SQR1 | L = 3 | 4 conversions |
| SQR3 | SQ1 = 0, SQ2 = 1, SQ3 = 2, SQ4 = 3 | the channels, in order |
| SMPR2 | 5 for each | 55.5 cycles of sample time |
| CR1 | SCAN | go through the whole sequence |
| CR2 | CONT, DMA, ADON, ALIGN, EXTTRIG, EXTSEL = 111 | repeat; DMA request after each conversion |

The sequence can hold up to 16 entries, and a channel may appear more than once (to read an important one twice as often, say).

### Setting up the DMA channel

The ADC1 request is wired to DMA1 **channel 1**; that is fixed in hardware (RM0008's DMA request table, Module 12).

| Register | Value | Meaning |
|---|---|---|
| CPAR | `&ADC1->DR` | the peripheral address: where data comes from |
| CMAR | `knob` | the memory address: where it goes |
| CNDTR | 4 | transfers per round |
| CCR | MINC, PSIZE = 16, MSIZE = 16, CIRC, EN | step through memory; 16-bit; circular; enabled |

Without MINC every result would land in `knob[0]`. Without CIRC the DMA would stop after four transfers and the array would freeze.

### The order of the steps

1. Power up and **calibrate** the ADC before anything else: calibration leaves its code in DR, and a waiting DMA would store it as a reading.
2. Configure the sequence.
3. Configure and enable the DMA channel.
4. Set CONT and DMA in the ADC, then start once with SWSTART.

### How fast

```formula
@caption One round of the four-channel sequence at ADCCLK = 12 MHz
per conversion = 55.5 + 12.5 = 68 cycles = 5.7 µs
per round = 4 × 5.7 µs = 22.7 µs: about 44 000 rounds a second
```

Each DMA transfer takes a few bus cycles, stolen from the CPU only when the CPU also wants the bus: invisible here.

### What the main loop sees

Each element is a 16-bit value written in one go, so reading one element is atomic. The four elements are not from the same instant: while you read `knob[0]`, the DMA may be writing `knob[2]`. For knobs it does not matter. For values that must belong together (a current and a voltage measured together), use the DMA's half-transfer and transfer-complete flags to know which half of a buffer is stable (lesson 12.4).

## The registers, explained

### ADC_SQR1 and ADC_SQR3

```bits
ADC_SQR1
23:20 L = 0011 four conversions
```

```bits
ADC_SQR3
19:15 SQ4 = 00011 channel 3
14:10 SQ3 = 00010 channel 2
9:5 SQ2 = 00001 channel 1
4:0 SQ1 = 00000 channel 0
```

### DMA_CCR for this job

```bits
DMA1_CCR1
11:10 MSIZE = 01 16 bits in memory
9:8 PSIZE = 01 16 bits at the peripheral
7 MINC = 1 the memory address steps after each transfer
5 CIRC = 1 circular: start again after the last transfer
4 DIR = 0 from the peripheral to memory
0 EN = 1 enabled
```

DIR = 0 means "read from the peripheral address, write to the memory address": exactly ADC to RAM.

## The code

```c
#include <stdint.h>
#include "stm32f1.h"

static volatile uint16_t knob[4];                    /* filled by the DMA, over and over: no CPU involved */
static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }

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

static void adc_scan_start(void) {
    RCC->APB2ENR |= RCC_APB2ENR_ADC1EN;
    RCC->AHBENR |= RCC_AHBENR_DMA1EN;                /* the DMA is on the AHB bus */
    for (int p = 0; p <= 3; p++) gpio_cfg(GPIOA, p, GPIO_ANALOG);   /* channels 0 to 3 */

    ADC1->CR2 = ADC_CR2_ADON | ADC_CR2_EXTTRIG | ADC_CR2_EXTSEL | ADC_CR2_ALIGN;
    uint32_t t = ms; while (ms - t < 2) { }
    ADC1->CR2 |= ADC_CR2_CAL;                        /* calibrate before the DMA is set up (lesson 8.3) */
    while (ADC1->CR2 & ADC_CR2_CAL) { }

    ADC1->SMPR2 = 05555u;                            /* channels 0 to 3: 55.5 cycles each (octal: 3 bits per channel) */
    ADC1->SQR1 = (4u - 1) << ADC_SQR1_L_Pos;         /* a sequence of 4 conversions */
    ADC1->SQR3 = (0u << 0) | (1u << ADC_SQR3_SQ2_Pos) | (2u << 10) | (3u << 15);   /* SQ1..SQ4 = channels 0, 1, 2, 3 */
    ADC1->CR1 = ADC_CR1_SCAN;                        /* convert the whole sequence, not just SQ1 */

    DMA1_Channel1->CPAR = (uint32_t)&ADC1->DR;       /* from: the ADC's data register (ADC1 = DMA1 channel 1) */
    DMA1_Channel1->CMAR = (uint32_t)knob;            /* to: the array */
    DMA1_Channel1->CNDTR = 4;                        /* 4 results per round */
    DMA1_Channel1->CCR = DMA_CCR_MINC                /* next array element after each result */
                       | DMA_CCR_PSIZE_0 | DMA_CCR_MSIZE_0   /* 16 bits on both sides */
                       | DMA_CCR_CIRC                /* back to knob[0] after knob[3]: for ever */
                       | DMA_CCR_EN;

    ADC1->CR2 |= ADC_CR2_CONT | ADC_CR2_DMA;         /* continuous, a DMA request after each conversion */
    ADC1->CR2 |= ADC_CR2_SWSTART;                    /* start once: it never stops now */
}

static void pwm4_start(void) {                       /* TIM3 CH1-CH4 on PA6, PA7, PB0, PB1: 16-bit PWM */
    RCC->APB1ENR |= RCC_APB1ENR_TIM3EN;
    gpio_cfg(GPIOA, 6, GPIO_AF_PP_2MHZ); gpio_cfg(GPIOA, 7, GPIO_AF_PP_2MHZ);
    gpio_cfg(GPIOB, 0, GPIO_AF_PP_2MHZ); gpio_cfg(GPIOB, 1, GPIO_AF_PP_2MHZ);
    TIM3->ARR = 0xFFFF;
    TIM3->CCMR1 = (6u << TIM_CCMR1_OC1M_Pos) | TIM_CCMR1_OC1PE | (6u << TIM_CCMR1_OC2M_Pos) | TIM_CCMR1_OC2PE;
    TIM3->CCMR2 = (6u << TIM_CCMR2_OC3M_Pos) | TIM_CCMR2_OC3PE | (6u << TIM_CCMR2_OC4M_Pos) | TIM_CCMR2_OC4PE;
    TIM3->CCER = TIM_CCER_CC1E | TIM_CCER_CC2E | TIM_CCER_CC3E | TIM_CCER_CC4E;
    TIM3->EGR = TIM_EGR_UG;
    TIM3->CR1 = TIM_CR1_CEN;
}

int main(void) {
    clock_72mhz();
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_IOPBEN;
    SysTick_Config(72000000 / 1000);
    adc_scan_start();
    pwm4_start();
    for (;;) {                                       /* the latest four readings are always in knob[] */
        TIM3->CCR1 = knob[0];
        TIM3->CCR2 = knob[1];
        TIM3->CCR3 = knob[2];
        TIM3->CCR4 = knob[3];
    }
}
```

### Line by line

1. `knob[4]` is `volatile`: the DMA changes it behind the compiler's back.
2. `adc_scan_start()` powers up and calibrates first, then sets the sample times, the four-entry sequence and SCAN.
3. The DMA channel gets its two addresses, the count of 4, and MINC, 16-bit sizes, CIRC and EN.
4. Last, CONT and DMA are switched on in the ADC and one SWSTART starts the endless conversions.
5. `pwm4_start()` is lesson 7.1's PWM on four channels with a 16-bit range.
6. The main loop copies the four left-aligned readings into the four CCRs.

## Try it

[Open in simulator](/simulator/?lesson=stm32-blue-pill-8-5)

### Step by step

1. Build and Run. Turn each knob: its LED follows at once.
2. Pause and look at RAM (or add a watch on `knob`): the four values, refreshed continuously.
3. CPU Registers: the CPU spends its time in the copy loop; the ADC and DMA need nothing from it.

### Experiments

- **No MINC.** Remove `DMA_CCR_MINC`: every result goes to `knob[0]`, which flickers between the four knobs; the other three stay 0.
- **No CIRC.** Remove `DMA_CCR_CIRC`: the LEDs follow the knobs at start-up, then freeze.
- **Slower sample times.** Set SMPR2 to `07777` (239.5 cycles each): a round now takes 84 µs, and the LEDs still follow the knobs instantly. Fast enough is fast enough.
- **Read one knob twice as often.** Make the sequence 5 long with channel 0 at SQ1 and SQ3, and `knob[5]`.

## Mistakes the simulator catches

- **SCAN without DMA.** Only the last channel's result is in DR when you look; the others are overwritten. Fix: DMA (or one conversion at a time, lesson 8.2).
- **The DMA clock not enabled.** What you see: a warning that DMA1 was written while its clock is off; nothing is copied. Fix: `RCC_AHBENR_DMA1EN`.
- **A DMA register changed while the channel runs.** What you see: a warning that CNDTR, CPAR or CMAR were written with EN = 1 and the write was ignored. Fix: clear EN first.
- **The wrong DMA channel.** ADC1 requests go only to DMA1 channel 1; a different channel waits for ever.
- **Sizes that do not match.** PSIZE 32-bit with a `uint16_t` array overwrites neighbours. Fix: 16 and 16.

## Check yourself

1. Why does scan mode on the STM32F103 need DMA?
2. What value of L converts six channels?
3. Which register holds SQ7 to SQ12?
4. What do MINC and CIRC do?
5. How long is one round of a 3-channel sequence with 239.5-cycle sample times at 12 MHz?
6. Why calibrate before enabling the DMA?

### Answers

1. Each conversion overwrites DR and EOC comes only at the end of the sequence; only DMA can take every result in time.
2. L = 5.
3. SQR2.
4. MINC moves the memory address on after each transfer; CIRC restarts the transfers from the first element after the last.
5. 3 × (239.5 + 12.5) / 12 MHz = 63 µs.
6. Calibration leaves its code in DR; a waiting DMA would store it as a reading.
