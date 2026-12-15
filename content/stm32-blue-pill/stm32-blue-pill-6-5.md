---
id: stm32-blue-pill-6-5
course: stm32-blue-pill
status: published
writer: PinForge team
circuit: btn PB6
test: run 5ms; set PB6 0; run 5ms; set PB6 1; run 3ms; set PB6 0; run 7ms; set PB6 1; run 3ms; set PB6 0; run 7ms; set PB6 1; run 3ms; set PB6 0; run 7ms; set PB6 1; run 5ms; expect serial "period 10.0 ms, high 3.0 ms, low 7.0 ms"
tested: 2026-12-15
seo_title: STM32 timer input capture: CC1S, CC1P, the input filter, CCR1 and measuring a pulse's period and width
description: Input capture on the STM32F103: the timer writes CNT into CCRx the instant an edge arrives on a pin. Measure the period and the high time of a signal on PB6 (TIM4_CH1) with 100 us resolution: CC1S, CC1P, the digital filter IC1F, the prescaler IC1PSC, CC1IF and CC1OF, and wrap-safe subtraction.
---
# Input capture: measuring a pulse

## What you will build

A pulse meter. A signal comes in on **PB6**, which is TIM4's channel 1. For every cycle of it, the program measures:

- its **period**, from one rising edge to the next;
- its **high time** (the pulse width), from a rising edge to the falling edge after it;
- and from those two, its **low time**.

It prints them on the serial port, to a tenth of a millisecond:

```text
period 10.0 ms, high 3.0 ms, low 7.0 ms
```

The edges are timed by the timer's hardware, to the exact counter step, whatever the CPU is doing at that moment. The lesson's test feeds PB6 a signal that is high for 3 ms out of every 10 ms; in the simulator you can feed it a button and measure your own presses.

### What you will learn

- What input capture is: the timer notes the time of an edge by itself.
- How to make a channel an input: CC1S.
- How to choose the edge: CC1P, and switching it to measure a pulse's width.
- The input filter (IC1F) and the input prescaler (IC1PSC).
- The flags: CC1IF, and CC1OF when a capture is lost.
- How to subtract two captures safely across the counter's wrap.

### Before you start

Lessons 6.2 (PSC and ARR) and 6.3 (timer interrupts). Lesson 4.3's wrap-safe subtraction.

## In simple words

> Input capture is a stopwatch with a "lap" button wired to a pin. When the pin's edge arrives, the timer copies the counter into CCR1, instantly, without the CPU.

TIM4 counts in 100 µs steps, all the time. When PB6 rises, the hardware writes the counter's value into CCR1 and raises a flag. The interrupt handler reads CCR1 at its leisure: a few microseconds late does not matter, because the time was already written down at the edge. The handler then switches the channel to wait for the **falling** edge. When that comes, CCR1 holds the fall's time. Rise minus previous rise is the period; fall minus rise is the width.

Compare that with polling a pin: the measurement would be only as good as how often the loop looks, and an interrupt elsewhere would spoil it. Capture is exact to the counter step.

### Words to know

| Word | Meaning |
|---|---|
| Input capture | Copying CNT into CCRx when an edge arrives |
| TI1 | Timer input 1: the signal from the channel 1 pin |
| CC1S | Selects what channel 1 is: output (00) or an input, and from where |
| CC1P | Which edge captures: 0 rising, 1 falling |
| IC1F | The digital filter: how long the input must be stable to count |
| IC1PSC | Capture only every 2nd, 4th or 8th edge |
| CC1OF | Overcapture: a new capture came before the last one was read |

## How it works

### Inside an input channel

```flow
@caption Input capture on TIM4 channel 1
pin[PB6] -> ti1[TI1]
ti1 -> flt[filter IC1F:\nstable N samples?]
flt -> edge{edge = CC1P?\n0 rising, 1 falling}
edge -> psc[prescaler IC1PSC:\nevery 1, 2, 4, 8 edges]
psc -> cap[CCR1 = CNT,\nCC1IF = 1]
cnt[CNT] -> cap
cap -> irq[interrupt if CC1IE]
```

### One period, edge by edge

```timeline
@caption A 10 ms signal, high for 3 ms: which edges are captured and what is computed
@scale 0 22
@unit ms
@ticks 0, 3, 10, 13, 20
PB6: 0-3 "high" b, 3-10 "low" a, 10-13 "high" b, 13-20 "low" a, 20-22 "high" b
capture: 0-0.3 "rise" w, 3-3.3 "fall" w, 10-10.3 "rise" w, 13-13.3 "fall" w, 20-20.3 "rise" w
^ 3 "width = 30 steps"
^ 10 "period = 100 steps"
```

| Edge | CC1P before | The handler... | Then sets CC1P to |
|---|---|---|---|
| rise | 0 | period = this − last rise; last rise = this | 1 |
| fall | 1 | width = this − last rise | 0 |

### Subtracting across the wrap

TIM4 counts 0 to 65 535 and starts again every 6.55 s. Two captures on either side of the wrap still subtract correctly in 16-bit arithmetic, as in lesson 4.3:

```c
period = (uint16_t)(t - last_rise);   /* 200 - 65 400 = 336 in 16 bits: right */
```

This works for anything shorter than one round (6.55 s here). Longer periods need a slower counter, or a count of the update events between the two captures.

### Resolution and range

| PSC | Step | Longest period | Good for |
|---|---|---|---|
| 71 | 1 µs | 65.5 ms | ultrasonic echoes, IR remote pulses, servo pulses |
| 7 199 | 100 µs | 6.55 s | this lesson: buttons, slow signals, a wind-speed sensor |
| 0 | 13.9 ns | 0.91 ms | frequencies above a few kHz |

### The filter

IC1F makes the channel ignore short glitches. With IC1F = 0011, the input must be stable for 8 samples of the timer's clock (8 × 13.9 ns = 111 ns) before an edge counts. The higher settings sample more slowly: the longest, IC1F = 1111, needs 8 stable samples at the timer clock / 32, which is 256 timer clocks, about 3.6 µs at 72 MHz. A filter delays every accepted edge by its length, the same for rising and falling edges, so widths and periods are not affected. For a bouncing switch you still need software (milliseconds are far beyond the filter).

### The prescaler

IC1PSC = 01, 10, 11 captures only every 2nd, 4th or 8th edge. For a fast signal, capturing every 8th rising edge and dividing the difference by 8 gives a period measurement with 8 times fewer interrupts and 8 times the resolution.

### Overcapture

If an edge arrives while CC1IF is still set (the last capture not yet read), the new value overwrites CCR1 and CC1OF is set: one measurement was lost. It happens when the signal is faster than the handler. Reading CCR1 clears CC1IF; CC1OF is cleared by writing 0 to it.

### The weak point: switching the edge

This program switches CC1P in the handler. If the pulse is shorter than the time it takes the handler to run after the rise (a few microseconds), the fall has already passed when the handler switches to "falling", and the next falling edge is captured instead. For short pulses, lesson 6.6's PWM input mode measures both edges with no software in between.

## The registers, explained

### TIMx_CCMR1 (input mode)

```bits
TIMx_CCMR1
7:4 IC1F = 0011 filter: 8 samples at the timer clock
3:2 IC1PSC = 00 capture every edge
1:0 CC1S = 01 channel 1 is an input, from TI1
```

| CC1S | Channel 1 is |
|---|---|
| 00 | an output (output compare, PWM) |
| 01 | an input from TI1 (its own pin) |
| 10 | an input from TI2 (channel 2's pin) |
| 11 | an input from TRC (the trigger, Module 6.6) |

### TIMx_CCER for an input

```bits
TIMx_CCER
1 CC1P = 0 capture on the rising edge (1: falling)
0 CC1E = 1 capture enabled
```

### This program's values

| Register | Value |
|---|---|
| TIM4 PSC / ARR | 7 199 / 0xFFFF: 100 µs steps, free-running |
| TIM4 CCMR1 | 0x0031 |
| TIM4 CCER | 0x0001, then 0x0003 while waiting for a fall |
| TIM4 DIER | CC1IE |
| PB6 | input with pull-up (0x8, ODR bit 6 = 1) |

## The code

```c
#include <stdint.h>
#include "stm32f1.h"

static volatile uint16_t period, high;               /* in 100 us steps */
static volatile uint32_t fresh;                      /* 1: a new pair is ready to print */
static uint16_t last_rise, last_fall;
static uint32_t edges;

void TIM4_IRQHandler(void) {
    if (TIM4->SR & TIM_SR_CC1IF) {
        uint16_t t = TIM4->CCR1;                     /* the count at the edge; reading CCR1 clears CC1IF */
        if (!(TIM4->CCER & TIM_CCER_CC1P)) {         /* we were waiting for a rising edge */
            if (edges >= 2) {                        /* a whole cycle since the last rise */
                period = (uint16_t)(t - last_rise);  /* rise to rise */
                high = (uint16_t)(last_fall - last_rise);   /* that cycle's rise to fall */
                fresh = 1;
            }
            last_rise = t;
            TIM4->CCER |= TIM_CCER_CC1P;             /* next: the falling edge */
        } else {                                     /* a falling edge */
            last_fall = t;
            TIM4->CCER &= ~TIM_CCER_CC1P;            /* next: the rising edge */
        }
        edges++;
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
static void put_ms(uint32_t steps) {                 /* 100 us steps as "12.3" */
    char b[8]; int i = 0;
    uint32_t whole = steps / 10;
    do { b[i++] = '0' + whole % 10; whole /= 10; } while (whole);
    while (i) uart_putc(b[--i]);
    uart_putc('.'); uart_putc('0' + steps % 10);
}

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
    gpio_cfg(GPIOB, 6, GPIO_IN_PULL);                /* PB6 = TIM4_CH1, the signal in (5 V tolerant) */
    GPIOB->BSRR = 1u << 6;                           /* pull-up: a button to GND works too */

    TIM4->PSC = 7200 - 1;                            /* 10 kHz: 100 us steps */
    TIM4->ARR = 0xFFFF;                              /* free-running: one round every 6.55 s */
    TIM4->CCMR1 = TIM_CCMR1_CC1S_0                   /* CC1S = 01: channel 1 is an input, from TI1 (PB6) */
                | (3u << TIM_CCMR1_IC1F_Pos);        /* IC1F = 0011: ignore glitches shorter than 8 timer clocks */
    TIM4->CCER = TIM_CCER_CC1E;                      /* capture enabled, CC1P = 0: rising edge first */
    TIM4->EGR = TIM_EGR_UG;
    TIM4->SR = 0;
    TIM4->DIER = TIM_DIER_CC1IE;                     /* an interrupt at each capture */
    NVIC_EnableIRQ(TIM4_IRQn);
    TIM4->CR1 = TIM_CR1_CEN;

    for (;;) {
        if (fresh) {
            __disable_irq();                         /* take the pair together (lesson 5.5) */
            uint32_t p = period, h = high;
            fresh = 0;
            __enable_irq();
            uart_puts("period "); put_ms(p);
            uart_puts(" ms, high "); put_ms(h);
            uart_puts(" ms, low "); put_ms(p - h);
            uart_puts(" ms\r\n");
        }
    }
}
```

### Line by line

1. The handler reads CCR1 once into `t` (which also clears CC1IF), then decides from CC1P which edge it was.
2. On a fall it only notes the time. On a rise, once a whole cycle has been seen, it computes the period (this rise minus the last) and that cycle's high time (its fall minus its rise), and raises `fresh`.
3. Then it switches CC1P to wait for the other edge.
4. The `uart_...` lines send text on PA9 at 115 200 baud; Module 9 explains them. `put_ms()` prints 100 µs steps as milliseconds with one decimal.
5. PB6 is an input with its pull-up, so it also works with a button to GND. PB6 is 5 V tolerant: a 5 V sensor can drive it directly.
6. CC1S = 01 makes channel 1 an input from its own pin; IC1F = 3 is a light glitch filter.
7. The main loop copies `period` and `high` with interrupts off (they must belong to the same cycle, lesson 5.5), then prints them.

## Try it

[Open in simulator](/simulator/?lesson=stm32-blue-pill-6-5)

### Step by step

1. Build and Run, and open the Serial Monitor.
2. Press the button on PB6 and let it go, a few times. Each line describes one cycle of the signal: "high" is the time the button was up before a press, "low" how long you held it, and "period" the two together.
3. Tap quickly and watch the numbers. Some lines show odd values of a few tenths of a millisecond: the button's bounce, measured exactly. The timer sees every edge.
4. Pause and open CPU Registers: the TIM4 line shows CNT counting and, while the program waits for a fall, CCER = 0x3.

### Experiments

- **Finer steps.** PSC = 72 − 1 (1 µs steps) and divide by 1 000 for milliseconds: the same numbers, now from 1 µs captures. What is the longest period you can measure now?
- **Bigger filter.** Raise IC1F to 15 and tap again. The short bounce readings become rarer, but some stay: bounces last up to milliseconds, and the longest filter is a few microseconds. Bounce is a job for software (lessons 2.3 and 5.4).
- **Every fourth edge.** Set IC1PSC = 10 on a fixed signal and halve your expectations: the "period" is now four periods long.
- **Make it overcapture.** Disable the interrupt (DIER = 0) and read CCR1 in the main loop only every few seconds while you tap: CC1OF in SR shows that captures were lost in between.

## Mistakes the simulator catches

- **The pin left as an analog input.** In analog mode the pin's digital input is switched off, so the timer sees no edges. Fix: a digital input mode for the channel's pin.
- **CC1S left at 00.** The channel is an output compare: CCR1 is never written by an edge. Fix: CC1S = 01.
- **CC1E not set.** No capture. Fix: CCER.CC1E.
- **CCR1 written by mistake in input mode.** CCR1 is read-only for an input channel: the write is ignored.
- **A plain 32-bit subtraction.** At the counter's wrap the result is huge. Fix: cast to `uint16_t`.

## Check yourself

1. What does the hardware do at a captured edge?
2. Which bits make TIM3's channel 2 an input capturing falling edges from its own pin?
3. With PSC = 71, what are the resolution and the longest period?
4. Rise at CNT = 65 000, fall at CNT = 500, 1 µs steps. How long was the pulse?
5. Why is the handler's delay unimportant for the measurement?
6. When does switching CC1P in the handler fail, and what is the alternative?

### Answers

1. It copies CNT into CCRx and sets CCxIF (and CCxOF if CCxIF was still set), and requests an interrupt if CCxIE.
2. In CCMR1: CC2S = 01. In CCER: CC2E = 1 and CC2P = 1.
3. 1 µs and 65.536 ms.
4. (uint16_t)(500 − 65 000) = 1 036 µs.
5. The time was written into CCR1 by the hardware at the edge; the handler only reads it later.
6. When the pulse is shorter than the time the handler needs to switch edges: the fall is missed. PWM input mode (lesson 6.6) captures both edges in hardware.
