---
id: stm32-blue-pill-6-9
course: stm32-blue-pill
status: published
writer: PinForge team
starter: yes
test: run 50ms; expect serial "distance meter"
tested: 2026-12-15
seo_title: STM32 Blue Pill Module 6 test: an HC-SR04 ultrasonic distance meter with TIM4 input capture
description: The Module 6 test. Drive an HC-SR04's TRIG pin on PB8 every 100 ms, measure its ECHO pulse on PB6 (TIM4_CH1, 5 V tolerant) with input capture at 1 µs resolution, convert to centimetres with rounding, report "out of range" above 4 m, and print one line per measurement. Plan it, write it from the starter, pass the automatic checks.
---
# Module test: ultrasonic distance meter

## What you will build

A distance meter with the classic HC-SR04 ultrasonic sensor, the "two eyes" module found in countless robots and parking sensors.

| Signal | Pin | Direction |
|---|---|---|
| TRIG | PB8 | Blue Pill → sensor: a 10 µs pulse starts a measurement |
| ECHO | PB6 = TIM4_CH1 | sensor → Blue Pill: a pulse as long as the sound's round trip |
| Serial out | PA9 (USART1 TX), 115 200 baud | the results |

Every 100 ms the program sends a TRIG pulse. The sensor sends out a burst of 40 kHz sound and raises ECHO; when the echo comes back, it lowers ECHO. The pulse lasts **58 µs per centimetre** of distance (the sound goes there and back at 343 m/s). If nothing is within 4 m, ECHO stays high for about 38 ms. The program measures the pulse with TIM4's **input capture** and prints:

```text
distance meter
distance 20 cm
distance 20 cm
...
distance 100 cm
...
distance 5 cm
...
out of range
```

The check moves an object: 20 cm for the first half second, then 100 cm, then 5 cm, then nothing. This is the Module 6 test, in PinForge's **problem mode**.

### What you will learn

- How to combine an output pulse, an input capture and a serial report into one measuring cycle.
- How to measure a pulse with lesson 6.5's method, on a real sensor.
- How to convert a time into a distance with correct rounding.
- How to handle "no answer" with a time-out.
- Why the ECHO pin must be 5 V tolerant.

### Before you start

Lessons 6.2, 6.3 and 6.5. Lesson 4.2 for the 100 ms timetable.

## In simple words

> Shout, start a stopwatch, stop it when you hear the echo. The stopwatch here is TIM4, and it is started and stopped by the ECHO pin's edges.

The program does three things in turn, every 100 ms: it gives TRIG a short pulse, it waits for the measurement to be finished (at most 60 ms), and it prints the result. The measuring itself is done by the timer and a small interrupt handler, exactly as in lesson 6.5: capture the rising edge, switch to the falling edge, capture it, subtract.

### Words to know

| Word | Meaning |
|---|---|
| TRIG | The sensor's start input: a pulse of at least 10 µs |
| ECHO | The sensor's output: high for the sound's round trip |
| Round trip | The sound's way to the object and back |
| Time-out | The longest the program waits before giving up |
| FT pin | Five-volt tolerant: may receive 5 V signals |

## How it works

### One measuring cycle

```timeline
@caption One measurement of an object at 20 cm (1 166 µs echo), inside the 100 ms timetable
@scale 0 2.5
@unit ms
@ticks 0, 0.5, 1.666, 2.5
TRIG: 0-0.012 "12 us" b, 0.012-2.5 "low" a
ECHO: 0-0.5 "low" a, 0.5-1.666 "high: 20 cm x 58 us" b, 1.666-2.5 "low" a
CPU: 0-0.012 "pulse" w, 0.012-1.67 "waits for done" a, 1.67-2.5 "prints" w
^ 0.5 "capture rise"
^ 1.666 "capture fall: done"
```

### The plan

| Part | Where | What |
|---|---|---|
| TIM4 | `main()`, once | PSC = 7 (8 MHz / 8 = 1 MHz: 1 µs per count), ARR = 0xFFFF, UG, CEN |
| Channel 1 | `main()`, once | CC1S = 01 (TI1), CC1E, CC1IE; TIM4_IRQn in the NVIC |
| The handler | TIM4_IRQHandler | rise: keep `t_rise`, CC1P = 1; fall: `width = t − t_rise`, CC1P = 0, `done = 1` |
| The cycle | main loop, every 100 ms | `done = 0`; TRIG high 12 µs; wait for `done` up to 60 ms; print |

The chip runs at its reset clock, 8 MHz, so the starter's serial port works unchanged (BRR = 69).

### The TRIG pulse

```c
GPIOB->BSRR = 1u << 8;                       /* TRIG high */
uint16_t t0 = TIM4->CNT;
while ((uint16_t)(TIM4->CNT - t0) < 12) { }   /* 12 us, timed by TIM4 itself */
GPIOB->BRR = 1u << 8;                        /* TRIG low */
```

TIM4 already counts microseconds, so it times the TRIG pulse too (lesson 4.3's `delay_us()`). 12 µs gives a margin over the required 10.

### From microseconds to centimetres

The datasheet's rule is 58 µs per cm. Integer division cuts off the fraction, so 1 160 µs / 58 = 20 but 1 159 / 58 = 19. To round to the **nearest** centimetre, add half the divisor first:

```formula
@caption Rounding to the nearest centimetre
cm = (width + 29) / 58
```

Above 400 cm (width above 400 × 58 = 23 200 µs) the sensor is out of its range, and with nothing in front of it the echo lasts about 38 000 µs: print "out of range".

### The time-out

If the sensor is disconnected, ECHO never rises, `done` never becomes 1, and a plain `while (!done);` waits for ever. So the loop waits at most 60 ms: longer than the longest echo (38 ms), shorter than the 100 ms period. The 16-bit capture arithmetic is safe too: a 38 ms echo is far below the counter's 65.5 ms round, so `(uint16_t)(fall − rise)` is right even when the counter wraps in the middle.

### 5 V and the ECHO pin

The HC-SR04 runs from 5 V, and its ECHO is a 5 V signal. Only the pins marked FT on the Blue Pill can take 5 V on an input. PB6 is one of them; PA6 (TIM3_CH1), for example, is not and could be damaged. TRIG is fine on any pin: the sensor accepts 3.3 V as high.

### What the checks measure

| Check | Passes when |
|---|---|
| TRIG pulses of 10 µs or more, every 100 ms | PB8 is an output; the shortest high pulse ≥ 9.5 µs; the median period 100 ms ± 5 ms |
| ECHO is measured with TIM4 input capture | CC1S = 01, CC1E, CC1IE, TIM4_IRQn enabled |
| 20 cm | every result in the first 0.5 s within 1 cm of 20 |
| 100 cm and 5 cm | the same for the next two half-seconds |
| Nothing in range | "out of range" after the object goes away |
| One line per measurement | as many results as TRIG pulses (± 1) |

## The registers, explained

| Register | Value | Meaning |
|---|---|---|
| GPIOB_CRH | PB8 nibble 0x2 | TRIG: output |
| GPIOB_CRL | PB6 nibble 0x4 (reset value) | ECHO: floating input, driven by the sensor |
| TIM4_PSC / ARR | 7 / 0xFFFF | 1 µs counts, free-running |
| TIM4_CCMR1 | CC1S = 01 | channel 1 from TI1 |
| TIM4_CCER | CC1E, CC1P switched in the handler | capture on, edge chosen |
| TIM4_DIER | CC1IE | interrupt at each capture |
| NVIC_ISER0 | bit 30 | TIM4_IRQn |

```bits
TIM4_CCER
1 CC1P = 0 rising edge next (1: falling)
0 CC1E = 1 capture enabled
```

## The code

This is the starter. Fill in the three TODOs.

```c
#include <stdint.h>
#include "stm32f1.h"

/* HC-SR04: TRIG on PB8, ECHO on PB6 = TIM4_CH1. TIM4 counts microseconds. Serial on USART1 (PA9 TX, PA10 RX), 115200 baud at 8 MHz. */
static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }
static void delay_ms(uint32_t n) { uint32_t s = ms; while (ms - s < n); }
static volatile uint16_t t_rise, width;
static volatile uint32_t done;
/* TODO 3: void TIM4_IRQHandler(void) { read CCR1; rising edge: keep it, capture the falling edge next;
                                      falling edge: width = CCR1 - t_rise, back to rising, done = 1 } */

static void uart_init(void) {
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_USART1EN;
    gpio_cfg(GPIOA, 9, GPIO_AF_PP_2MHZ);         /* TX; RX (PA10) is a floating input after reset */
    USART1->BRR = 69;                            /* 8 MHz / 115200 */
    USART1->CR1 = (1u << 13) | (1u << 3) | (1u << 2);   /* UE, TE, RE */
}
static void uart_putc(char c) { while (!(USART1->SR & 0x80)); USART1->DR = c; }
static void uart_puts(const char *s) { while (*s) uart_putc(*s++); }
static void uart_num(uint32_t v) { char b[11]; int i = 0; do { b[i++] = '0' + v % 10; v /= 10; } while (v); while (i) uart_putc(b[--i]); }

int main(void) {
    SysTick->LOAD = 8000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;   /* 1 ms */
    uart_init();
    RCC->APB2ENR |= RCC_APB2ENR_IOPBEN;
    RCC->APB1ENR |= RCC_APB1ENR_TIM4EN;
    /* TODO 1: PB8 output LOW; TIM4 at 1 us per count, started; channel 1 captures TI1 with its interrupt; TIM4_IRQn enabled */
    uart_puts("distance meter\r\n");
    uint32_t next = 0;
    for (;;) {
        /* TODO 2: every 100 ms (ms >= next): a 12 us TRIG pulse, wait for done (at most 60 ms),
                   print "distance N cm" or "out of range" (width above 400 x 58 us) */
    }
}
```

### Line by line

1. `ms`, `delay_ms()`, the serial helpers and the variables `t_rise`, `width`, `done` are ready.
2. TODO 3 is the handler: read CCR1 once; on a rise (CC1P = 0) keep it and set CC1P; on a fall compute `width`, clear CC1P, set `done`.
3. TODO 1 sets PB8 as an output (low), TIM4 to 1 µs counts and starts it, makes channel 1 a capture input with its interrupt, and enables TIM4_IRQn.
4. TODO 2 is the 100 ms cycle: wait until `ms >= next`, move `next` on by 100, clear `done`, pulse TRIG, wait for `done` with a 60 ms limit, print.

## Try it

[Open in simulator](/simulator/?problem=bp-6-9)

### Step by step

1. Open the test. Read the task, the note about 5 V, and the six checks.
2. Write TODO 1 and TODO 3 first. Check: the capture check passes.
3. Write TODO 2. Check, and read each failing message: they give the distance you printed and the one expected.
4. When everything passes, compare with the **Solution** tab.

### Extensions

- Print millimetres: `(width * 10 + 29) / 58`.
- Correct for the temperature: the speed of sound is 331.3 + 0.606 × T m/s. At 35 °C an object at 1 m reads about 3 cm short with the fixed 58.
- Rebuild the measurement with lesson 6.6's PWM input mode: no edge switching, and the high time is ready in CCR2.

## Mistakes the simulator catches

- **A TRIG pulse shorter than 10 µs.** The check gives its length. Fix: time it with TIM4, 12 µs.
- **Measuring by polling the pin.** The capture check fails: CC1S, CC1E or CC1IE is missing. Fix: input capture.
- **`width / 58`.** Usually within 1 cm, but 1 159 µs reads 19 cm: round with + 29.
- **No time-out.** In the simulator the sensor always answers (38 ms with nothing in range), so a plain `while (!done);` passes the checks; on a board with a loose ECHO wire it hangs for good. Fix: give up after 60 ms. The check "one line per measurement" does catch a loop that waits too long and so skips TRIG pulses.
- **A 32-bit subtraction.** When the counter wraps during an echo, the width is huge. Fix: `(uint16_t)`.

## Check yourself

1. Why 58 µs per centimetre?
2. Which pins can receive the 5 V ECHO signal, and why does it matter?
3. Why is PSC 7 and not 8?
4. ECHO lasts 2 900 µs. What does the program print?
5. Why wait at most 60 ms for `done`?
6. Why read CCR1 only once, into a variable, in the handler?

### Answers

1. Sound travels 343 m/s, 1 cm in 29.15 µs; there and back is 58.3 µs per cm of distance.
2. The FT pins (PB6 among them); a 5 V signal on a non-FT pin can damage it.
3. The prescaler divides by PSC + 1: 8 MHz / 8 = 1 MHz.
4. (2 900 + 29) / 58 = 50: "distance 50 cm".
5. Longer than the longest echo (38 ms), shorter than the 100 ms cycle, so a missing sensor cannot hang the program.
6. Reading CCR1 clears CC1IF, and the value must be the same in both uses; one read keeps it consistent.
