---
id: embedded-c-5-4
course: embedded-c
status: published
writer: PinForge team
circuit: pot P1.31
test: analog 5 2048; run 1100ms; expect uart0 "raw 2033 to 2060, average 2048 to 2048"; analog 5 1000; mark; run 1100ms; expect uart0 "raw 985 to 2060, average 1000 to 2048"; expect uart0 "raw 985 to 1012, average 1000 to 1000"
tested: 2026-12-22
seo_title: Embedded C lab - a moving-average filter with a ring buffer and a running sum
description: Lab for Module 5. Smooth noisy ADC readings on the LPC1768 with an 8-sample moving average - a ring buffer, a running sum, a power-of-two window and a fixed 10 ms sampling rate - and see the ripple vanish while the average follows a step in 80 ms.
---
# Lab: a moving-average filter

## What you will build

The potentiometer from lab 5.3 is sampled every 10 ms. Each sample has ripple added to it, like a real ADC, and an 8-sample moving average smooths it. Every half second the program prints how far the raw samples and the averages spread:

```text
raw 2033 to 2060, average 2048 to 2048
raw 2033 to 2060, average 2048 to 2048
raw 985 to 2060, average 1000 to 2048
raw 985 to 1012, average 1000 to 1000
```

The raw readings jump by 27 counts; the average does not move at all. When the knob moves (third line), the average follows it.

### What you will learn

- How a moving average works, and what it costs in memory and delay.
- How a ring buffer keeps the last N samples without moving any data.
- Why a running sum makes each new average cost two additions.
- Why a window of 8 (a power of two) is a good choice.
- How to sample at a steady rate even when printing takes time.

### Before you start

Lab 5.3 (ADC counts) and lesson 5.1 (overflow). Arrays from lesson 3.4.

## In simple words

> Keep the last 8 readings. Each time a new one arrives, throw away the oldest, and report the average of the 8. Random ups and downs cancel out; a real change shows up, a little later.

A real ADC reading is never perfectly still: power-supply ripple, nearby digital signals and the converter itself add a few counts of noise. A display that shows every sample flickers. Averaging trades a short delay for a steady number.

### An honest note about the simulator

PinForge's ADC returns exactly the voltage you set, with no noise. To see the filter work, the program adds a known ripple of up to ±15 counts to each sample. On a real board you would delete `noisy()` and the real noise would take its place.

### Words to know

| Word | Meaning |
|---|---|
| Window | How many recent samples are averaged: 8 here |
| Ring buffer | An array used in a circle: after the last slot, write to the first |
| Running sum | The total of the window, updated instead of recomputed |
| Lag | How long the average takes to follow a real change |
| Sampling rate | How often a sample is taken: 100 per second here |

## How it works

### The ring buffer and the running sum

```flow
@dir right
@caption Adding one sample: three steps, whatever the window size
a[sum -= oldest] -> b[write the new sample\nover the oldest] -> c[sum += new] -> d[pos = next slot] -> e[average = sum / 8]
```

Adding up all 8 samples every time would cost 8 additions. The running sum removes the oldest and adds the newest: 2 operations for any window size. The position `pos` walks round the array, so nothing is ever copied.

```text
slot:     0     1     2     3     4     5     6     7
        2060  2039  2052  2033  2056  2045  2059 [2040]  <- pos: the next write replaces 2040
```

### Why 8

| Window | Ripple left | Lag at 10 ms | Memory |
|---|---|---|---|
| 4 | More | 40 ms | 8 bytes |
| 8 | Less | 80 ms | 16 bytes |
| 64 | Very little | 640 ms | 128 bytes |

A bigger window smooths more but reacts more slowly. A power of two lets the compiler turn `sum / 8` into `sum >> 3` (a single shift) for unsigned values, and makes `% 8` a single AND.

Overflow check (lesson 5.1): the sum is at most 8 × 4095 = 32 760, which would fit even in 16 bits. A window of 2 000 000 would not fit in 32 bits; nobody needs that.

### Steady sampling

Printing a line takes about 40 ms at 9600 baud, longer than one 10 ms sample period. Two ways to wait:

| Code | After a slow print |
|---|---|
| `delay_ms(10)` | The gap becomes 50 ms; the rate drifts |
| `while (ms - t < 10); t += 10;` | The loop catches up with a few quick samples, then runs at 10 ms again |

The second keeps 100 samples per second on average, which matters when the average is used to measure time-based things.

### Filling the window at start

If the window starts full of zeros, the first average is an eighth of the real value and climbs for 80 ms. `avg_fill()` fills every slot with the first reading, so the output is close from the start.

### The ripple cancels completely here

The added ripple repeats every 8 samples and its 8 values add up to zero. An 8-sample window always holds all 8, so the average is exact: 2048. Real noise is random, so a real average still wobbles by a count or two, but far less than the raw samples.

### Where you will see this

Every digital thermometer, battery gauge and scale display averages its readings. Audio equalisers and motor speed controllers use the same ring buffer with more advanced filters.

### On a real board

Remove `noisy()`. With the ADC pin wired directly to a pot, expect the raw readings to spread over a few counts and the average over 1 or 2. If the raw spread is large (50 counts or more), fix the hardware first: a 100 nF capacitor from the pin to ground, and short wires.

## The registers, explained

The ADC is set up exactly as in lab 5.3.

| Register | Use here |
|---|---|
| `ADCR` | Channel 5, clock divider, ADC on, start a conversion |
| `ADGDR` | DONE flag (bit 31) and the 12-bit result (bits 15:4) |
| SysTick | The 1 ms counter that sets the 10 ms sampling rate |

## The code

```c
#include <stdint.h>
#include "lpc17xx.h"

/* ---- UART0 at 9600 8N1 and printing (lesson 1.4) ---- */
static void uart0_init(void) {
    LPC_PINCON->PINSEL0 = (LPC_PINCON->PINSEL0 & ~(0xFu << 4)) | (1u << 4) | (1u << 6);
    LPC_UART0->LCR = LCR_DLAB | 3; LPC_UART0->DLL = 6; LPC_UART0->DLM = 0;
    LPC_UART0->FDR = (12u << 4) | 1; LPC_UART0->LCR = 3; LPC_UART0->FCR = 7;
}
static void putc_(char c) { while (!(LPC_UART0->LSR & LSR_THRE)); LPC_UART0->THR = c; }
static void puts_(const char *s) { while (*s) putc_(*s++); }
static void put_uint(uint32_t v) { char d[10]; int n = 0; do { d[n++] = '0' + v % 10; v /= 10; } while (v); while (n) putc_(d[--n]); }

static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }

/* ---- ADC on P1.31 = AD0.5 (lab 5.3) ---- */
static void adc_init(void) {
    LPC_SC->PCONP |= 1u << 12;
    LPC_PINCON->PINSEL3 = (LPC_PINCON->PINSEL3 & ~(3u << 30)) | (3u << 30);
    LPC_PINCON->PINMODE3 = (LPC_PINCON->PINMODE3 & ~(3u << 30)) | (2u << 30);
    LPC_ADC->ADCR = (1u << 5) | (3u << 8) | (1u << 21);
}
static uint16_t adc_read(void) {
    LPC_ADC->ADCR |= 1u << 24;
    uint32_t g; do { g = LPC_ADC->ADGDR; } while (!(g & (1u << 31)));
    LPC_ADC->ADCR &= ~(7u << 24);
    return (uint16_t)((g >> 4) & 0xFFF);
}

/* ---- the simulator's ADC is perfectly clean: add a known ripple (delete on a real board) ---- */
static const int8_t ripple[8] = { 12, -9, 4, -15, 8, -3, 11, -8 };
static uint16_t noisy(uint16_t clean, uint32_t k) {
    int32_t v = (int32_t)clean + ripple[k % 8];
    if (v < 0) v = 0;
    if (v > 4095) v = 4095;
    return (uint16_t)v;
}

/* ---- moving average: ring buffer plus running sum ---- */
#define N 8                                   /* window: a power of two */
static uint16_t win[N];
static uint32_t sum, pos;

static void avg_fill(uint16_t x) {
    for (uint32_t i = 0; i < N; i++) win[i] = x;
    sum = (uint32_t)x * N;
    pos = 0;
}
static uint16_t avg_add(uint16_t x) {
    sum -= win[pos];                          /* the oldest sample leaves */
    win[pos] = x;                             /* the newest takes its slot */
    sum += x;
    pos = (pos + 1) % N;                      /* round the circle */
    return (uint16_t)(sum / N);
}

int main(void) {
    uart0_init();
    adc_init();
    SysTick->LOAD = 4000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;

    uint32_t k = 0, t = ms, count = 0;
    avg_fill(noisy(adc_read(), k++));
    uint16_t rmin = 4095, rmax = 0, amin = 4095, amax = 0;

    for (;;) {
        while (ms - t < 10);                  /* wait for the next 10 ms slot */
        t += 10;                              /* a fixed rate, even after a slow print */

        uint16_t raw = noisy(adc_read(), k++);
        uint16_t avg = avg_add(raw);

        if (raw < rmin) rmin = raw;
        if (raw > rmax) rmax = raw;
        if (avg < amin) amin = avg;
        if (avg > amax) amax = avg;

        if (++count == 50) {                  /* every half second */
            puts_("raw "); put_uint(rmin); puts_(" to "); put_uint(rmax);
            puts_(", average "); put_uint(amin); puts_(" to "); put_uint(amax); puts_("\r\n");
            count = 0;
            rmin = amin = 4095;
            rmax = amax = 0;
        }
    }
}
```

### Line by line

1. `noisy()` adds the ripple and keeps the result inside 0 to 4095.
2. `win[]`, `sum` and `pos` are the filter's whole state: 16 bytes of samples and two numbers.
3. `avg_fill()` starts the window full of the first reading.
4. `avg_add()` swaps the oldest sample for the newest, keeps the sum right and returns the average.
5. The loop samples every 10 ms with `t += 10`, so the rate stays steady.
6. Every 50 samples it prints the smallest and largest raw and average values, then starts again.

## Try it

[Open in simulator](/simulator/?lesson=embedded-c-5-4)

### Your task, step by step

1. Print every raw sample (comment out the summary) for one second and see the ripple.
2. Add the ring buffer and running sum. Print raw and average side by side.
3. Switch to the half-second summary. The raw spread is 27 counts, the average spread 0.
4. Turn the knob quickly. The average reaches the new value within 8 samples, 80 ms.
5. **Signals ▾ > Logic Analyzer** on the UART pin: the print lines come every 500 ms.

### Experiments

- **Window of 4.** Change `N` to 4. The ripple no longer cancels exactly; how big is the average's spread now?
- **No fill.** Remove `avg_fill()` and start with zeros. Watch the first line.
- **An exponential average.** Replace the window with one variable: `avg16 += (raw * 16 - avg16) / 8;` and print `avg16 / 16`. It needs no buffer at all. How quickly does it follow a step? (Use `int32_t` for `avg16`: the difference can be negative.)

## Mistakes the simulator catches

- **A sum that drifts.** What you see: the average slowly creeps away from the knob. Why: the oldest sample was not subtracted, or was subtracted after being overwritten. Fix: subtract first, then write, as in `avg_add()`.
- **A crash after a few seconds.** What you see: the program stops or prints garbage. Why: `pos` was never wrapped, so writes ran past the end of `win[]` into other variables. Fix: `pos = (pos + 1) % N`.
- **A slow start.** What you see: the first line reports an average far below the knob. Why: the window began full of zeros. Fix: `avg_fill()`.

## Check yourself

1. How many additions does `avg_add()` do, whatever the window size?
2. What is the lag of an 8-sample average taken every 10 ms?
3. Why is a power-of-two window cheaper?
4. What happens if `pos` is not wrapped?
5. Why does `t += 10` give a steadier rate than `delay_ms(10)`?

### Answers

1. One subtraction and one addition.
2. About 80 ms to fully follow a step.
3. `/ 8` and `% 8` become a shift and an AND, single instructions.
4. Writes go past the end of the array and corrupt other variables.
5. It schedules samples against a fixed timeline, so time lost printing is caught up instead of added to every period.
