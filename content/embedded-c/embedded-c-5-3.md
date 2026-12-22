---
id: embedded-c-5-3
course: embedded-c
status: published
writer: PinForge team
circuit: pot P1.31
test: analog 5 2048; run 600ms; expect uart0 "ADC 2048 = 1650 mV = 1.650 V = 50.0 % [#####.....]"; analog 5 1000; mark; run 600ms; expect uart0 "ADC 1000 = 806 mV = 0.806 V = 24.4 % [##........]"; analog 5 4095; mark; run 600ms; expect uart0 "ADC 4095 = 3300 mV = 3.300 V = 100.0 % [##########]"; analog 5 0; mark; run 600ms; expect uart0 "ADC 0 = 0 mV = 0.000 V = 0.0 % [..........]"
tested: 2026-12-22
seo_title: Embedded C lab - convert ADC counts to millivolts, volts and percent with integer maths
description: Lab for Module 5. Read a potentiometer with the LPC1768's 12-bit ADC and turn the raw count into millivolts, volts with three decimals and a percentage with one decimal, using only rounded integer maths, plus a text bar graph on the Serial Monitor.
---
# Lab: ADC counts to millivolts

## What you will build

A potentiometer on P1.31 is read by the 12-bit ADC twice a second. The raw count (0 to 4095) is turned into useful units with integer maths only, and printed with a bar graph:

```text
ADC 2048 = 1650 mV = 1.650 V = 50.0 % [#####.....]
ADC 1000 = 806 mV = 0.806 V = 24.4 % [##........]
ADC 4095 = 3300 mV = 3.300 V = 100.0 % [##########]
```

Turn the knob in the simulator and watch the numbers follow.

### What you will learn

- How to turn a raw ADC count into millivolts with one rounded integer formula.
- How one scaled value (mV) gives you volts with decimals for free.
- How to compute a percentage with one decimal place.
- Why some code divides by 4096 and other code by 4095.
- How to check a formula for overflow before trusting it.

### Before you start

Lessons 5.1 (integer traps) and 5.2 (fixed-point maths). The ADC itself is explained in the LPC1768 course, Module 8; here we use it as a black box that returns a number.

## In simple words

> The ADC gives you a count, not a voltage. Multiply by the reference voltage and divide by the number of steps, in the right order and with rounding, and you have millivolts. Everything else is printing.

A 12-bit ADC splits its 0 to 3.3 V range into 4096 steps. A count of 2048 means "about halfway". To show a person something they understand, you convert that count into millivolts, volts or a percentage. On a chip without floating point, all three come from integers.

### Words to know

| Word | Meaning |
|---|---|
| ADC count | The raw number the converter returns, 0 to 4095 for 12 bits |
| Reference voltage | The voltage that the top of the range stands for: 3.3 V here |
| Step (LSB) | The voltage of one count: 3300 mV / 4096 ≈ 0.806 mV |
| Full scale | The largest count, 4095 |

## How it works

### From count to millivolts

```flow
@dir right
@caption One reading, four ways to show it
c(ADC count\n0..4095) -> mv(millivolts\ncount x 3300 / 4095) -> v(volts\nmv / 1000 . mv % 1000)
c -> p(percent x 10\ncount x 1000 / 4095) -> b(bar\npercent / 10 marks)
```

The formula, rounded as in lesson 5.2:

```c
uint32_t mv = (code * 3300u + 4095u / 2) / 4095u;
```

Check the worst case first: 4095 × 3300 = 13 513 500, far below the 4 294 967 295 a `uint32_t` holds. Safe. If you wanted microvolts (× 3 300 000), the product would be 13.5 billion: that one would need 64 bits.

### 4095 or 4096?

You will see both in real code, including in this site's LPC1768 course:

| Divide by | Full scale 4095 gives | Meaning |
|---|---|---|
| 4096 | 3299 mV | The datasheet view: each count is a step of 3300/4096 mV, and the top count covers 3299.2 to 3300 mV |
| 4095 | 3300 mV | The display view: the top count is shown as exactly 3.3 V |

The difference is less than one step (0.8 mV), smaller than the noise on a real ADC. This lab divides by 4095 so a knob turned fully shows 3.300 V; measuring instruments often use 4096. Pick one, write it down in a comment, and use it everywhere.

### Volts with decimals, for free

Once you have millivolts, volts are just the same number printed with a decimal point three places in:

```c
put_uint(mv / 1000); putc_('.'); put_digits(mv % 1000, 3);   /* 1650 -> 1.650 */
```

`put_digits()` always prints three digits, so 806 mV prints as 0.806 and 50 mV as 0.050, not 0.50.

### Percent with one decimal

Work in tenths of a percent: the full scale is 1000.

```c
uint32_t pct10 = (code * 1000u + 4095u / 2) / 4095u;   /* 2048 -> 500 = 50.0 % */
```

And the bar graph is `pct10 / 100` marks out of 10.

### Testing a conversion

Before trusting a formula, try it at the edges and in the middle, by hand or in the simulator:

| Count | Expected | Catches |
|---|---|---|
| 0 | 0 mV, 0.0 % | An offset added by mistake |
| 2048 | about 1650 mV, 50.0 % | Wrong reference or wrong divisor |
| 4095 | 3300 mV, 100.0 % | Overflow, and the 4095 or 4096 choice |

The lesson's automatic test does exactly this, using the simulator's `analog` control to set the knob.

### Where you will see this

Battery gauges, volume knobs, light meters, pressure readings and every "percent" shown on a device's screen are made this way. A battery monitor adds one more step: the voltage divider in front of the pin, for example × 2 for two equal resistors.

### On a real board

A real ADC reading jumps by a few counts from one sample to the next, so the last digit of the millivolts flickers. Lesson 5.4 smooths it with a moving average. The reference voltage is also never exactly 3.300 V: precise designs measure it and use the measured value in the formula.

## The registers, explained

```bits
ADGDR (ADC global data register)
31 DONE = 1 when a conversion has finished
15:4 RESULT = the 12-bit count
```

| Register | Bits | Value | Why |
|---|---|---|---|
| `PCONP` | 12 | 1 | Power the ADC |
| `PINSEL3` | 31:30 | 11 | P1.31 becomes AD0.5 |
| `PINMODE3` | 31:30 | 10 | No pull resistor on the analog input |
| `ADCR` | 7:0 | bit 5 | Channel 5 selected |
| `ADCR` | 15:8 | 3 | Divide PCLK by 4 for the ADC clock |
| `ADCR` | 21 | 1 | ADC on |
| `ADCR` | 26:24 | 001 | Start a conversion now |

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
static void put_digits(uint32_t v, uint32_t n) {      /* exactly n digits, with leading zeros */
    uint32_t p = 1; while (--n) p *= 10;
    for (; p; p /= 10) putc_('0' + v / p % 10);
}

static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }
static void delay_ms(uint32_t n) { uint32_t t = ms; while (ms - t < n); }

/* ---- ADC on P1.31 = AD0.5 (LPC1768 course, lesson 8.2) ---- */
static void adc_init(void) {
    LPC_SC->PCONP |= 1u << 12;
    LPC_PINCON->PINSEL3 = (LPC_PINCON->PINSEL3 & ~(3u << 30)) | (3u << 30);
    LPC_PINCON->PINMODE3 = (LPC_PINCON->PINMODE3 & ~(3u << 30)) | (2u << 30);
    LPC_ADC->ADCR = (1u << 5) | (3u << 8) | (1u << 21);
}
static uint32_t adc_read(void) {
    LPC_ADC->ADCR |= 1u << 24;                                   /* start */
    uint32_t g; do { g = LPC_ADC->ADGDR; } while (!(g & (1u << 31)));
    LPC_ADC->ADCR &= ~(7u << 24);
    return (g >> 4) & 0xFFF;                                     /* the 12-bit count */
}

/* ---- the conversions: integers only, rounded ---- */
#define FULL   4095u                       /* this lab: the top count shows as 3.300 V */
#define VREF   3300u                       /* mV */
static uint32_t to_mv(uint32_t code)    { return (code * VREF + FULL / 2) / FULL; }
static uint32_t to_pct10(uint32_t code) { return (code * 1000u + FULL / 2) / FULL; }

int main(void) {
    uart0_init();
    adc_init();
    SysTick->LOAD = 4000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;

    for (;;) {
        uint32_t code  = adc_read();
        uint32_t mv    = to_mv(code);
        uint32_t pct10 = to_pct10(code);

        puts_("ADC "); put_uint(code);
        puts_(" = "); put_uint(mv); puts_(" mV = ");
        put_uint(mv / 1000); putc_('.'); put_digits(mv % 1000, 3); puts_(" V = ");
        put_uint(pct10 / 10); putc_('.'); put_digits(pct10 % 10, 1); puts_(" % [");
        for (uint32_t i = 0; i < 10; i++) putc_(i < pct10 / 100 ? '#' : '.');
        puts_("]\r\n");

        delay_ms(500);
    }
}
```

### Line by line

1. `put_digits()` prints a fixed number of digits with leading zeros: the part after the decimal point.
2. `adc_init()` and `adc_read()` are the ADC driver: they return a count and nothing else.
3. `FULL` and `VREF` keep the two constants in one place, with a comment saying which convention is used.
4. `to_mv()` and `to_pct10()` each do one rounded multiply-then-divide.
5. The loop prints the count, millivolts, volts and percent, then a bar of 10 marks.

## Try it

[Open in simulator](/simulator/?lesson=embedded-c-5-3)

### Your task, step by step

1. Write `adc_read()` alone and print the raw count. Turn the knob end to end: 0 to 4095.
2. Add `to_mv()` and print millivolts. Check: middle of the knob, about 1650 mV.
3. Print volts with three decimals. Set the knob near the bottom and check that a value like 0.050 V does not lose its zero.
4. Add the percentage and the bar.
5. Change `FULL` to 4096 and turn the knob fully: 3299 mV. Explain why.

### Experiments

- **A battery divider.** Pretend two equal resistors halve a battery's voltage before the pin: print the battery voltage as `mv * 2`. Full scale is now 6.600 V.
- **Only on change.** Print a line only when the count moved by more than 4 since the last print. The Serial Monitor goes quiet when the knob is still.
- **Microvolts.** Compute the voltage in µV with `(uint64_t)code * 3300000u / 4096u` and print it. Why is 64 bits needed here and not for millivolts?

## Mistakes the simulator catches

- **Zero volts at mid-scale.** What you see: 0 mV for every reading below full scale. Why: dividing first, `code / 4095 * 3300`, which is 0 until the count reaches 4095. Fix: multiply first.
- **A missing zero.** What you see: 0.86 V instead of 0.086 V. Why: the decimals were printed with `put_uint()`. Fix: `put_digits(mv % 1000, 3)`.
- **A stuck reading.** What you see: the same count whatever the knob does. Why: the pin is still a GPIO (PINSEL3 not set) or the ADC is not powered (PCONP bit 12). Fix: check `adc_init()`.

## Check yourself

1. What is one ADC step in millivolts on a 3.3 V, 12-bit ADC?
2. Why is `code * 3300` safe in 32 bits?
3. How do you print 806 mV as volts with three decimals?
4. What does `+ FULL / 2` do in `to_mv()`?
5. Which is "right", dividing by 4095 or by 4096?

### Answers

1. 3300 / 4096 ≈ 0.806 mV.
2. The largest product is 4095 × 3300 = 13 513 500, well under the 32-bit limit.
3. Whole part `806 / 1000` = 0, a point, then `806 % 1000` as three digits: 0.806.
4. It rounds to the nearest millivolt instead of always down.
5. Both are used; they differ by less than one step. 4096 matches the datasheet's step size, 4095 makes full scale show exactly 3.3 V. What matters is choosing one and saying so.
