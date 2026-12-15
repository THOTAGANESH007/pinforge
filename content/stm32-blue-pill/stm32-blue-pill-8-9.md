---
id: stm32-blue-pill-8-9
course: stm32-blue-pill
status: published
writer: PinForge team
circuit: pot PA1
starter: yes
test: run 50ms; expect input PA1
tested: 2026-12-15
seo_title: STM32 Blue Pill lab: read a potentiometer on PA1 with ADC1 every 200 ms and print it over USART1
description: Lab for Module 8. Read a potentiometer on PA1 (ADC1 channel 1) every 200 ms at 8 MHz and print "pot = <value>" over USART1 at 115200 baud: wake the ADC, calibrate, choose the sample time and the channel, start each conversion with ADON, wait for EOC, and pass the automatic checks while the knob turns.
---
# Lab: read a potentiometer

## What you will build

The most common analog job there is: read a knob and report its position. A potentiometer is wired to PA1. Every 200 ms your program converts it with ADC1 and prints one line:

```text
pot = 1400
pot = 1800
pot = 2200
```

While the checks run, the simulator turns the knob steadily from 1 000 to 3 500 in 1.25 seconds, so each line must show where the knob was at that moment.

This lab is also a practice problem: the Practice tab has the same task for the LPC1768, so you can solve it on both boards and compare.

### What you will learn

- The whole ADC start-up sequence, in order, at the reset clock of 8 MHz.
- Starting a single conversion by writing ADON a second time.
- Timing a loop with SysTick without blocking, so the period stays exactly 200 ms.
- How the checks decide that your numbers "follow the knob".

### Before you start

Lessons 8.2 (one conversion) and 8.3 (calibration). Lesson 4.1 for SysTick. The USART code is given in the starter (Module 9 explains it).

## In simple words

> Every 200 ms: take a photo of the knob's voltage, turn it into a number from 0 to 4 095, and send that number as text.

The potentiometer is a voltage divider: its middle pin gives 0 V at one end of its travel and 3.3 V at the other. The ADC measures that voltage as a fraction of 3.3 V, in 4 096 steps. The starter already sends text over USART1 and keeps a millisecond counter, `ms`, running in the SysTick interrupt. Your two TODOs set up the ADC and do one conversion every 200 ms.

### Words to know

| Word | Meaning |
|---|---|
| Channel 1 | ADC1's input on PA1 (IN1) |
| ADON | CR2 bit 0: the first write wakes the ADC, a second write starts a conversion |
| EOC | SR bit 1: the conversion is finished; reading DR clears it |
| SMP1 | Channel 1's sample time, in SMPR2 bits 5:3 |
| SQR3 | The first channel of the regular sequence (5 bits) |

## How it works

### The steps, in order

```flow
@caption Set up once, then convert every 200 ms
clk[Clock GPIOA and ADC1\nPA1 analog] -> wake[ADON = 1: wake up\nwait at least 1 us]
wake -> cal[RSTCAL, then CAL\nwait for each to clear]
cal -> ch[SMPR2: sample time\nSQR3 = 1: channel 1]
ch -> loop{every 200 ms}
loop -> conv[ADON = 1 again: convert\nwait for EOC, read DR]
conv -> loop
```

1. **Clocks and pin.** ADC1 is on APB2 (bit 9 of APB2ENR). PA1 must be an analog input (CNF/MODE = 0000, `GPIO_ANALOG`) so its digital input stage is disconnected.
2. **Wake.** The first ADON write powers the ADC up. It needs tSTAB, 1 µs, before it can work. One millisecond of `delay_ms(1)` is more than enough.
3. **Calibrate.** RSTCAL, wait; CAL, wait (lesson 8.3). Without it each reading is off by about a dozen counts.
4. **Channel and sample time.** SQR3 = 1. For a knob, a long sample time costs nothing: 239.5 cycles (SMP1 = 111).
5. **Every 200 ms.** Write ADON = 1 again (with nothing else changed in CR2): one conversion starts. Wait for EOC, read DR, print it.

### Timing at 8 MHz

| Quantity | Value |
|---|---|
| PCLK2 | 8 MHz (no prescalers after reset) |
| ADC clock | PCLK2 / 2 = 4 MHz (ADCPRE = 00 after reset) |
| One conversion | 239.5 + 12.5 = 252 cycles = 63 µs |
| Calibration | about 83 ADC cycles = 21 µs |
| Printing "pot = 1400\r\n" | 12 characters × 87 µs = 1 ms |

The conversion is tiny compared with the 200 ms period, so a simple "start, wait for EOC" is fine here.

### Keeping 200 ms exact

The starter gives `next = 200`. In the loop: when `ms >= next`, do the work and add 200 to `next`. The next deadline is counted from the previous deadline, not from "now", so the 1 ms spent printing never adds up. A `delay_ms(200)` after the printing would give 201 ms periods: still inside the check's 10 ms tolerance, but it drifts by 5 ms a second.

### What the checks measure

| Check | Passes when | Typical message when it fails |
|---|---|---|
| The serial port runs at 115200 baud | the bit time on PA9 matches 115 200 baud | "The serial port never sent a character." |
| A value every 200 ms | at least 4 lines "pot = " in 1.25 s, with a median gap within 10 ms of 200 ms | "The values come every 400 ms; they should come every 200 ms." |
| The values follow the knob | every value is within 60 counts of the knob's position when its line was sent | "At 1200 ms the value was 3000, but the knob was at about 3400." |

The knob moves 400 counts every 200 ms during the check. A value that is one period old is 400 counts off and fails; an uncalibrated ADC (about 13 counts off) passes.

## The registers, explained

### ADC1_CR2 (what this lab uses)

```bits
ADC1_CR2
3 RSTCAL = 1 reset the calibration, cleared by the ADC
2 CAL = 1 calibrate, cleared by the ADC when done
0 ADON = 1 first write: wake up; next writes: convert
```

### The rest

| Register | Value | Meaning |
|---|---|---|
| RCC_APB2ENR | bit 2 (IOPAEN), bit 9 (ADC1EN) | clocks for port A and ADC1 |
| GPIOA_CRL bits 7:4 | 0000 | PA1 analog input |
| ADC1_SMPR2 bits 5:3 | 111 | channel 1: 239.5 cycles |
| ADC1_SQR3 bits 4:0 | 00001 | first (and only) conversion: channel 1 |
| ADC1_SR bit 1 | EOC | 1 when the result is ready |
| ADC1_DR bits 11:0 | 0 to 4 095 | the result, right-aligned |

## The code

This is the starter. It already has SysTick (1 ms), the USART and the number printing. Fill in the two TODOs.

```c
#include <stdint.h>
#include "stm32f1.h"

/* Potentiometer on PA1 (ADC1_IN1). Serial on USART1 (PA9 TX, PA10 RX), 115200 baud at 8 MHz. */
static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }
static void delay_ms(uint32_t n) { uint32_t s = ms; while (ms - s < n); }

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
    /* TODO 1: set up the ADC and its pin */
    uint32_t next = 200;
    for (;;) {
        /* TODO 2: when ms reaches next (then add 200): read the ADC, print "pot = <value>" and \r\n */
    }
}
```

### Line by line

1. `ms` counts milliseconds in `SysTick_Handler`; `delay_ms()` waits on it (you need it for the wake-up wait).
2. `uart_init()`, `uart_puts()` and `uart_num()` send text at 115 200 baud (BRR = 69 at 8 MHz).
3. TODO 1 is the set-up of the flow diagram above: clock, pin, wake, calibrate, sample time, channel.
4. TODO 2 is the 200 ms job: start, wait for EOC, print `pot = `, the number and `\r\n`.

## Try it

[Open in simulator](/simulator/?problem=bp-8-9)

### Step by step

1. Open the lab and read the task, the three steps and the hints.
2. Write the two TODOs, then Build and Run. Turn the knob on PA1 and watch the Serial Monitor.
3. Press **Check my work**. The checker turns the knob itself and compares every value with the knob's position.
4. When all three checks pass, compare with the **Solution** tab, then try the LPC1768 version in the Practice tab.

### Extensions

- Print the voltage as well: `mV = value × 3300 / 4095`.
- Average 8 conversions per line (lesson 8.3) and compare the noise on a real board.
- Light the LED bar on PB8 to PB15 like a volume meter (lesson 8.2).
- Let the analog watchdog (lesson 8.8) light an LED when the knob goes above 3 000, with no code in the loop.

## Mistakes the simulator catches

- **The wrong channel** (SQR3 = 0). "The values follow the knob" fails: "At 1200 ms the value was 0, but the knob was at about 3400." PA0 has nothing connected.
- **No second ADON write.** Nothing is converted, the loop waits for EOC for ever, and all three checks fail: "The serial port never sent a character."
- **Reading DR before EOC.** Read DR right after starting and you print the **previous** result: "At 1200 ms the value was 3000, but the knob was at about 3400." (If the read comes after `uart_puts("pot = ")` it happens to work, because printing 6 characters takes 0.5 ms, longer than the conversion. Do not rely on luck: wait for EOC.)
- **SWSTART without EXTTRIG and EXTSEL = 111.** The simulator warns that SWSTART did nothing (lesson 8.2) and the loop hangs on EOC.
- **No calibration.** Every value is about 13 counts high. The check allows 60 counts, so it passes, but the values are wrong.

## Check yourself

1. Why is the first ADON write not enough to start a conversion?
2. How long does one conversion take with SMP1 = 111 at the reset clock?
3. Why add 200 to `next` instead of setting `next = ms + 200`?
4. The knob moves 400 counts per 200 ms during the check. Why does printing a value that is one period old fail?
5. Which pin and channel would you use for a second knob, and what changes?

### Answers

1. The first write only powers the ADC up (it needs 1 µs to stabilise). A second write of ADON = 1, with no other CR2 bit changing, starts a conversion.
2. (239.5 + 12.5) cycles / 4 MHz = 63 µs.
3. So each deadline is counted from the last deadline: the time spent printing does not add up, and the period stays exactly 200 ms.
4. It is 400 counts away from the knob's position, more than the 60 the check allows.
5. For example PA2 = channel 2: make PA2 analog, set SMP2, and convert it with SQR3 = 2 (or scan both, lesson 8.5).
