---
id: stm32-blue-pill-6-6
course: stm32-blue-pill
status: published
writer: PinForge team
circuit: btn PB6
test: run 5ms; set PB6 0; run 1ms; set PB6 1; run 0.05ms; set PB6 0; run 0.95ms; set PB6 1; run 0.05ms; set PB6 0; run 0.95ms; set PB6 1; run 0.05ms; set PB6 0; run 0.95ms; set PB6 1; run 0.05ms; set PB6 0; run 0.95ms; run 0.5ms; expect serial "period 1000 us, high 50 us"; mark; set PB6 1; run 0.002ms; set PB6 0; run 0.998ms; set PB6 1; run 0.002ms; set PB6 0; run 0.998ms; set PB6 1; run 0.002ms; set PB6 0; run 0.998ms; set PB6 1; run 0.002ms; set PB6 0; run 0.998ms; run 0.5ms; expect serial "period 1000 us, high 2 us"
tested: 2026-12-15
seo_title: STM32 PWM input mode: period and duty cycle in hardware with two channels on TI1 and slave reset mode
description: PWM input mode on the STM32F103: TIM4 channel 1 captures rising edges and channel 2 falling edges of the same pin, and the slave controller resets the counter at every rise, so CCR1 holds the period and CCR2 the high time with no software in between. CC2S = 10, TS = TI1FP1, SMS = reset, measuring microsecond pulses.
---
# PWM input mode

## What you will build

The pulse meter of lesson 6.5, rebuilt so the hardware does all of it. A signal on **PB6** (TIM4_CH1) is measured to the microsecond, and each period the program prints:

```text
period 1000 us, high 50 us
```

In lesson 6.5 the handler switched the capture between rising and falling edges, and a pulse shorter than the handler's reaction time would be missed. Here two channels watch the same pin at once, one for each edge, and the counter restarts by itself at every rising edge. At the end of each period CCR1 **is** the period and CCR2 **is** the high time. The test proves it with pulses of 50 µs and of only 2 µs.

### What you will learn

- How two channels can capture the same input: direct and indirect mapping (CC2S = 10).
- The slave mode controller: a trigger input (TS) and reset mode (SMS = 100).
- Why the counter's reset makes CCR1 the period and CCR2 the high time.
- Which channels can do this, and why only channels 1 and 2.
- How to read a duty cycle from it.
- Where this is used: servo signals, RC receivers, PWM fans, sensors with PWM output.

### Before you start

Lesson 6.5 (input capture).

## In simple words

> Point two stopwatches at the same signal. One clicks on the way up, the other on the way down. And each time the signal goes up, the clock face is put back to zero.

The counter counts microseconds. At a rising edge, three things happen at once in the hardware: channel 1 copies the counter into CCR1, and the counter is reset to 0. Since it was reset at the **previous** rising edge, the value just copied is the time from rise to rise: the period. Later the signal falls, and channel 2, also watching PB6 but for falling edges, copies the counter into CCR2: the time since the rise, the high time.

The interrupt comes once per period, at the rise. By then both numbers are sitting in CCR1 and CCR2. The handler only reads them. Nothing depends on how quickly it runs.

### Words to know

| Word | Meaning |
|---|---|
| Direct mapping | Channel 1 from TI1, channel 2 from TI2 (each its own pin) |
| Indirect mapping | Channel 1 from TI2, channel 2 from TI1 (the other's pin) |
| TI1FP1, TI1FP2 | TI1 after the filter and edge choice, going to channel 1 and to channel 2 |
| Slave mode controller | The part of a timer that a trigger can reset, start, gate or clock |
| TS | Trigger selection, SMCR bits 6:4 |
| SMS | Slave mode selection, SMCR bits 2:0 |
| Duty cycle | High time / period |

## How it works

### Two channels, one pin

```flow
@caption PWM input on TIM4: PB6 feeds both channels; its rising edge also resets the counter
pin[PB6 = TI1] -> f[filter]
f -> e1[TI1FP1: rising\n(CC1P = 0)]
f -> e2[TI1FP2: falling\n(CC2P = 1)]
e1 -> c1[CCR1 = CNT]
e2 -> c2[CCR2 = CNT]
e1 -> trg[trigger TS = 101]
trg -> rst[SMS = 100:\nCNT = 0]
```

Each input TI1 is split in two after its filter: TI1FP1 goes to channel 1, TI1FP2 to channel 2, each with its own edge selection. That is what CC2S = 10 means: channel 2 takes its input from TI1 instead of its own pin TI2. The same works the other way round (CC1S = 10, TI2 on channel 1). Only channels 1 and 2 have this pairing (and 3 and 4 between themselves, but they cannot be triggers), so PWM input uses channel 1 or 2's pin.

### The order of events at a rising edge

| Step | What happens |
|---|---|
| 1 | channel 1 captures: CCR1 = CNT (the time since the last rise) |
| 2 | the trigger (TI1FP1) resets the counter and prescaler: CNT = 0 |
| 3 | CC1IF is set; the interrupt runs and reads CCR1 and CCR2 |
| later, at the fall | channel 2 captures: CCR2 = CNT (the time since this rise) |

```timeline
@caption One period of a 1 kHz signal, high for 50 µs: the counter, and when each register is written
@scale 0 2100
@unit us
@ticks 0, 50, 1000, 1050, 2000
PB6: 0-50 "high" b, 50-1000 "low" a, 1000-1050 "high" b, 1050-2000 "low" a, 2000-2100 "high" b
CNT: 0-1000 "0 counting to 999" w, 1000-2000 "reset to 0, counting" w, 2000-2100 "reset" w
^ 50 "CCR2 = 50"
^ 1000 "CCR1 = 1000"
```

### Duty cycle

```formula
@caption The duty cycle from the two captures
duty = CCR2 / CCR1 = 50 / 1 000 = 5 %
```

A PWM fan's tachometer, a servo signal (1 000 to 2 000 µs high every 20 ms), an RC receiver's channel output, a sensor whose output's duty cycle is the reading (some temperature and air-quality sensors work this way): all are PWM inputs.

### Limits

| Limit | Value with 1 µs steps |
|---|---|
| longest period | 65 535 µs (the counter would wrap before the next rise) |
| resolution | 1 µs (use PSC = 0 for 13.9 ns) |
| shortest pulse | one counter step, and what the filter lets through |
| first reading | meaningless: there was no rise before it (the program skips it) |

If the signal stops, nothing is captured and the last values stay in CCR1 and CCR2. A program that must notice a missing signal also watches the update event: with ARR = 0xFFFF, an update means 65.5 ms with no rising edge.

### Compared with lesson 6.5

| | Lesson 6.5: one channel, edge switched | PWM input |
|---|---|---|
| Channels used | 1 | 2 (on one pin) |
| Software per period | every edge, and it must be quick | one read per period, any time before the next rise |
| Short pulses | missed if shorter than the reaction | fine |
| Any pin | any channel | channel 1 or 2's pin only |

## The registers, explained

### TIMx_SMCR

```bits
TIMx_SMCR
6:4 TS = 101 trigger: TI1FP1 (filtered TI1, channel 1's edge)
2:0 SMS = 100 reset mode: the trigger resets the counter
```

| TS | Trigger | | SMS | Mode |
|---|---|---|---|---|
| 000 to 011 | ITR0 to ITR3 (other timers) | | 000 | slave mode off |
| 100 | TI1F_ED (both edges of TI1) | | 100 | reset |
| 101 | TI1FP1 | | 101 | gated |
| 110 | TI2FP2 | | 110 | trigger (start) |
| 111 | ETRF (the ETR pin) | | 111 | external clock mode 1 |

### This program's values

| Register | Value | Meaning |
|---|---|---|
| CCMR1 | 0x0201 | CC1S = 01 (TI1), CC2S = 10 (TI1) |
| CCER | 0x0031 | CC1E, CC2E, CC2P: channel 1 rising, channel 2 falling |
| SMCR | 0x0054 | TS = 101, SMS = 100 |
| PSC / ARR | 71 / 0xFFFF | 1 µs steps |
| DIER | CC1IE | once per period |

## The code

```c
#include <stdint.h>
#include "stm32f1.h"

static volatile uint16_t period, high;               /* in microseconds */
static volatile uint32_t fresh, cycles;

void TIM4_IRQHandler(void) {                         /* once per period, at the rising edge */
    if (TIM4->SR & TIM_SR_CC1IF) {
        period = TIM4->CCR1;                         /* rise to rise (the counter restarted at the last rise) */
        high = TIM4->CCR2;                           /* rise to fall */
        if (++cycles >= 2) fresh = 1;                /* the very first capture has no start: skip it */
    }
}

/* USART1 on PA9 at 115200 baud, to print the results (Module 9 explains these lines) */
static void uart_init(void) {
    RCC->APB2ENR |= RCC_APB2ENR_USART1EN;
    gpio_cfg(GPIOA, 9, GPIO_AF_PP_2MHZ);
    USART1->BRR = 625;                               /* 72 MHz / 115200 */
    USART1->CR1 = USART_CR1_UE | USART_CR1_TE;
}
static void uart_putc(char c) { while (!(USART1->SR & USART_SR_TXE)) { } USART1->DR = c; }
static void uart_puts(const char *s) { while (*s) uart_putc(*s++); }
static void uart_num(uint32_t v) { char b[11]; int i = 0; do { b[i++] = '0' + v % 10; v /= 10; } while (v); while (i) uart_putc(b[--i]); }

static void clock_72mhz(void) {                      /* lesson 3.3 */
    RCC->CR |= RCC_CR_HSEON;
    while (!(RCC->CR & RCC_CR_HSERDY)) { }
    FLASH->ACR = FLASH_ACR_PRFTBE | 2;
    RCC->CFGR = RCC_CFGR_PPRE1_DIV2 | RCC_CFGR_ADCPRE_DIV6 | RCC_CFGR_PLLSRC | RCC_CFGR_PLLMULL9;
    RCC->CR |= RCC_CR_PLLON;
    while (!(RCC->CR & RCC_CR_PLLRDY)) { }
    RCC->CFGR |= RCC_CFGR_SW_PLL;
    while ((RCC->CFGR & RCC_CFGR_SWS_Msk) != RCC_CFGR_SWS_PLL) { }
}

int main(void) {
    clock_72mhz();
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_IOPBEN;
    RCC->APB1ENR |= RCC_APB1ENR_TIM4EN;
    uart_init();
    gpio_cfg(GPIOB, 6, GPIO_IN_PULL);                /* PB6 = TIM4_CH1: the signal */
    GPIOB->BSRR = 1u << 6;

    TIM4->PSC = 72 - 1;                              /* 1 MHz: 1 us steps */
    TIM4->ARR = 0xFFFF;
    TIM4->CCMR1 = TIM_CCMR1_CC1S_0                   /* CC1S = 01: channel 1 from TI1 (direct) */
                | TIM_CCMR1_CC2S_1;                  /* CC2S = 10: channel 2 ALSO from TI1 (indirect) */
    TIM4->CCER = TIM_CCER_CC1E                       /* channel 1: rising edges */
               | TIM_CCER_CC2E | TIM_CCER_CC2P;      /* channel 2: falling edges */
    TIM4->SMCR = (5u << TIM_SMCR_TS_Pos)             /* TS = 101: the trigger is TI1FP1 (the rising edge)... */
               | (4u << TIM_SMCR_SMS_Pos);           /* ...and SMS = 100: each trigger resets the counter */
    TIM4->EGR = TIM_EGR_UG;
    TIM4->SR = 0;
    TIM4->DIER = TIM_DIER_CC1IE;                     /* one interrupt per period */
    NVIC_EnableIRQ(TIM4_IRQn);
    TIM4->CR1 = TIM_CR1_CEN;

    for (;;) {
        if (fresh) {
            __disable_irq();                         /* the pair must come from the same period (lesson 5.5) */
            uint32_t p = period, h = high;
            fresh = 0;
            __enable_irq();
            uart_puts("period "); uart_num(p);
            uart_puts(" us, high "); uart_num(h);
            uart_puts(" us\r\n");
        }
    }
}
```

### Line by line

1. The handler runs at each rising edge. CCR1 and CCR2 are complete at that moment, so it just copies them; reading CCR1 also clears CC1IF.
2. The first capture is skipped: the counter had not been reset by a previous rise, so it means nothing.
3. CCMR1 maps channel 1 to TI1 directly and channel 2 to TI1 indirectly; CCER chooses their edges and enables both.
4. SMCR makes TI1FP1 the trigger and puts the timer in reset mode.
5. Only CC1IE is enabled: one interrupt per period, not two.
6. The main loop copies the pair with interrupts off and prints it.

## Try it

[Open in simulator](/simulator/?lesson=stm32-blue-pill-6-6)

### Step by step

1. Build and Run; open the Serial Monitor.
2. A hand on a button is far slower than 65 ms, the longest period 1 µs steps can measure. Change PSC to `7200 - 1` (100 µs steps, up to 6.5 s): the printed numbers are now tenths of a millisecond.
3. Press and release the button on PB6 a few times. Each line is one period, from release to release: "high" is how long the button was up before your press.
4. CPU Registers: the TIM4 line shows CNT going back to 0 at each release (a rising edge).

### Experiments

- **Whole cycle in software.** Read CCR2 in the main loop at random times: it is always the last high time, ready to use, with no interrupt at all.
- **Swap the roles.** Make channel 1 capture falling edges (CC1P = 1) and channel 2 rising: now the counter resets at the fall, and CCR2 is the **low** time. Which TS do you need? (Still TI1FP1: it follows channel 1's edge choice.)
- **Duty in percent.** Print `h * 100 / p` too. With the 100 µs steps of step 2, press in a steady rhythm and try to hold the button exactly half the time.
- **Faster steps.** PSC = 0: the numbers are now in 13.9 ns steps; divide by 72 for microseconds. What is the longest period now?

## Mistakes the simulator catches

- **CC2S = 01 instead of 10.** Channel 2 listens to its own pin (PB7), which has no signal: CCR2 stays 0. Fix: CC2S = 10 for TI1.
- **Both channels on the same edge.** CCR2 equals CCR1, or 0: both captured at the rise. Fix: CC2P = 1.
- **TS = TI2FP2 by mistake.** The counter is never reset by PB6: CCR1 grows without limit until it wraps. Fix: TS = 101.
- **The channel's interrupt on CC2 instead.** The pair read at the fall mixes this period's high time with the previous period. Fix: read at the rise (CC1IF), when both belong together.

## Check yourself

1. What does CC2S = 10 mean?
2. Why does CCR1 hold the period and not the time since start-up?
3. When is CCR2 written, and what does it hold?
4. Why is the interrupt taken on channel 1 and not channel 2?
5. With 1 µs steps, what is the longest period this can measure, and what happens with a longer one?
6. A sensor's output reads "period 1000 us, high 250 us". What is its duty cycle?

### Answers

1. Channel 2 is an input taken from TI1 (channel 1's pin), not from its own pin TI2.
2. The counter is reset to 0 at every rising edge, so at each rise it holds the time since the previous one.
3. At each falling edge; the time since the last rise, which is the high time.
4. At the rise both registers belong to the period that just ended; at the fall CCR1 would still hold the previous period.
5. 65 535 µs. Longer, and the counter wraps before the next rise: the reading is the true period minus 65 536 µs (an update event shows it happened).
6. 250 / 1 000 = 25 %.
