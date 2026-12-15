---
id: stm32-blue-pill-8-8
course: stm32-blue-pill
status: published
writer: PinForge team
circuit: pot PA0; led PB12; led PB13
test: analog 0 2000; run 5ms; run 50ms; expect serial "watching PA0"; expect low PB12; analog 0 3500; run 20ms; expect serial "HIGH 3500"; expect high PB12; analog 0 2950; run 20ms; expect high PB12; analog 0 2800; run 20ms; expect serial "back to normal 2800"; expect low PB12; analog 0 500; run 20ms; expect serial "LOW 500"; expect high PB13; analog 0 1050; run 20ms; expect high PB13; analog 0 1200; run 20ms; expect serial "back to normal 1200"; expect low PB13
tested: 2026-12-15
seo_title: STM32F103 ADC analog watchdog: HTR and LTR thresholds, AWDEN, AWDSGL and AWDCH, the AWD interrupt, and hysteresis by moving the window
description: Let the STM32F103 ADC watch a voltage by itself and interrupt only when it leaves a safe window. HTR and LTR, AWDEN and JAWDEN, one channel (AWDSGL, AWDCH) or all, the AWD flag and AWDIE, why a plain window floods the CPU with interrupts, and how moving the window gives clean alarms with hysteresis.
---
# The analog watchdog

## What you will build

A voltage monitor on PA0 in which **the CPU never looks at a single sample**. The ADC converts PA0 about 47 000 times a second and compares every result with a safe window, 1 000 to 3 000. Only when a result leaves the window does it interrupt the CPU, which lights an alarm LED and prints:

```text
watching PA0: safe from 1000 to 3000
HIGH 3500
back to normal 2800
LOW 500
back to normal 1200
```

- PB12 lights while the voltage is too high, PB13 while it is too low.
- An alarm ends only when the voltage comes back by 100 counts (hysteresis), so a voltage sitting right on a limit does not make the LEDs flicker.

This is how a power supply watches its output, a battery charger its cell voltage, or a motor drive its DC bus: the check runs in hardware, at full speed, for free.

### What you will learn

- What the analog watchdog is and which conversions it checks.
- HTR and LTR, the high and low thresholds.
- Watching one channel (AWDSGL, AWDCH) or all of them; regular (AWDEN) and injected (JAWDEN) conversions.
- The AWD flag and its interrupt, AWDIE.
- Why a fixed window floods the CPU with interrupts, and the "move the window" trick that fixes it.

### Before you start

Lessons 8.2 (one conversion) and 5.4 (a safe interrupt handler).

## In simple words

> The analog watchdog is a guard standing next to the ADC. You tell it "the value must stay between 1 000 and 3 000". It checks every single result, and taps the CPU on the shoulder only when one is outside.

Without it, a program that wants to react quickly to a bad voltage must read every result (or many of them) and compare it, which keeps the CPU busy or adds delay. With it, the comparison is part of the conversion: zero CPU time while things are fine, and an interrupt within one conversion when they are not.

The guard has no memory, though. If the value stays outside, it raises the flag again after **every** conversion. The program in this lesson deals with that by giving the guard a new window as soon as the alarm starts: "now tell me when it comes back".

### Words to know

| Word | Meaning |
|---|---|
| Analog watchdog | A hardware comparator on the ADC's results |
| HTR | High threshold: results above it set AWD |
| LTR | Low threshold: results below it set AWD |
| AWD | The analog watchdog flag: ADC_SR bit 0 |
| AWDIE | Interrupt when AWD is set |
| AWDSGL, AWDCH | Watch a single channel, and which one |
| Hysteresis | A gap between the "alarm on" and "alarm off" levels |

## How it works

### The window

```levels
@caption The safe window: any result above HTR or below LTR sets the AWD flag
4095 | above HTR: AWD is set (too high) | warn
3000 | HTR = 3000 | hi
2000 | inside the window: nothing happens, no CPU time | hi
1000 | LTR = 1000 | hi
0 | below LTR: AWD is set (too low) | warn
```

The test is "result > HTR or result < LTR", made on the 12-bit result. A result equal to a threshold is still inside. The thresholds are 12-bit numbers whatever the alignment (ALIGN in CR2): left-aligned results are compared before they are shifted.

### Which conversions are watched

| AWDEN | JAWDEN | AWDSGL | Watched |
|---|---|---|---|
| 1 | 0 | 1 | regular conversions of channel AWDCH |
| 1 | 0 | 0 | all regular conversions |
| 0 | 1 | 1 | injected conversions of channel AWDCH |
| 1 | 1 | 0 | everything |

There is only one pair of thresholds per ADC. To watch two channels with different limits, use ADC1 for one and ADC2 for the other, or check one of them in software.

### The flood, and how to stop it

With a fixed window, a voltage that stays at 3 500 sets AWD after every conversion. With 239.5-cycle samples at 12 MHz that is one interrupt every 21 µs, about 47 000 a second. The program still runs, but most of the CPU's time goes into the handler, for no new information.

```flow
@caption The program's three states: each alarm moves the window, so the ADC interrupts only on a change
normal[NORMAL\nwindow 1000 to 3000] -> high[HIGH, PB12 on\nwindow 2900 to 4095]
normal -> low[LOW, PB13 on\nwindow 0 to 1100]
high -> normal
low -> normal
```

- In NORMAL, the window is the safe range.
- On "too high", the handler sets the window to 2 900 to 4 095. Results of 3 500 are now inside: no more interrupts. When the voltage drops below 2 900, AWD fires again: back to NORMAL.
- "Too low" works the same way with 0 to 1 100.

The 100-count gap is the hysteresis. Without it (back to normal at 3 000), a noisy voltage near 3 000 would switch the alarm on and off many times a second.

## The registers, explained

### ADC_CR1 (the watchdog bits)

```bits
ADC_CR1
23 AWDEN = 1 watch regular conversions
22 JAWDEN = 0 do not watch injected ones
9 AWDSGL = 1 one channel only...
6 AWDIE = 1 interrupt when AWD is set
4:0 AWDCH = 00000 ...channel 0
```

### ADC_HTR and ADC_LTR

| Register | Bits | Reset value | This program |
|---|---|---|---|
| ADC_HTR | 11:0 | 0x0FFF | 3 000, or 4 095 or 1 100 during an alarm |
| ADC_LTR | 11:0 | 0x0000 | 1 000, or 2 900 or 0 during an alarm |

After reset the window is 0 to 4 095: nothing can be outside it, so enabling AWDEN alone does nothing until you set the thresholds.

### ADC_SR

| Bit | Name | Meaning |
|---|---|---|
| 0 | AWD | a watched result was outside the window. Cleared by writing 0 |
| 1 | EOC | end of conversion (lesson 8.2) |
| 2 | JEOC | end of the injected group (lesson 8.6) |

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

#define LOW_LIMIT   1000                             /* the safe window: 1 000 to 3 000 */
#define HIGH_LIMIT  3000
#define HYST         100                             /* how far back it must come before "normal" again */

enum { NORMAL, HIGH, LOW };
static volatile int state = NORMAL;
static volatile int changed;                         /* set by the interrupt, printed by main */
static volatile uint32_t seen;                       /* the code that crossed the line */

static void window(uint32_t low, uint32_t high) { ADC1->LTR = low; ADC1->HTR = high; }

void ADC1_2_IRQHandler(void) {                       /* runs only when a conversion leaves the window */
    if (ADC1->SR & ADC_SR_AWD) {
        ADC1->SR = ~ADC_SR_AWD;                      /* clear AWD (write 0) */
        uint32_t v = ADC1->DR;
        int old = state;
        if (state == NORMAL && v > HIGH_LIMIT) {     /* too high: alarm, and watch for its way back down */
            state = HIGH; GPIOB->BSRR = 1u << 12;
            window(HIGH_LIMIT - HYST, 4095);
        } else if (state == NORMAL && v < LOW_LIMIT) {   /* too low: alarm, and watch for its way back up */
            state = LOW; GPIOB->BSRR = 1u << 13;
            window(0, LOW_LIMIT + HYST);
        } else if ((state == HIGH && v < HIGH_LIMIT - HYST) || (state == LOW && v > LOW_LIMIT + HYST)) {
            state = NORMAL; GPIOB->BRR = (1u << 12) | (1u << 13);   /* back to normal */
            window(LOW_LIMIT, HIGH_LIMIT);
        }
        if (state != old) { seen = v; changed = 1; }
    }
}

int main(void) {
    clock_72mhz();
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_IOPBEN | RCC_APB2ENR_ADC1EN;
    SysTick_Config(72000000 / 1000);
    uart_init();
    gpio_cfg(GPIOA, 0, GPIO_ANALOG);                 /* the voltage being watched */
    gpio_cfg(GPIOB, 12, GPIO_OUT_PP_2MHZ);           /* "too high" LED */
    gpio_cfg(GPIOB, 13, GPIO_OUT_PP_2MHZ);           /* "too low" LED */

    ADC1->CR2 = ADC_CR2_ADON;
    uint32_t t = ms; while (ms - t < 2) { }
    ADC1->CR2 |= ADC_CR2_CAL;
    while (ADC1->CR2 & ADC_CR2_CAL) { }

    ADC1->SMPR2 = 7u << ADC_SMPR2_SMP0_Pos;          /* 239.5 cycles: 21 us per conversion */
    ADC1->SQR3 = 0;                                  /* channel 0 */
    window(LOW_LIMIT, HIGH_LIMIT);
    ADC1->CR1 = ADC_CR1_AWDEN                        /* watch the regular conversions... */
              | ADC_CR1_AWDSGL | (0u << ADC_CR1_AWDCH_Pos)   /* ...of channel 0 only... */
              | ADC_CR1_AWDIE;                       /* ...and interrupt when one leaves the window */
    NVIC_EnableIRQ(ADC1_2_IRQn);
    ADC1->CR2 |= ADC_CR2_CONT;                       /* convert for ever... */
    ADC1->CR2 |= ADC_CR2_ADON;                       /* ...starting now (second ADON write) */

    uart_puts("watching PA0: safe from 1000 to 3000\r\n");
    for (;;) {                                       /* the CPU does not look at a single sample */
        if (changed) {
            changed = 0;
            int s = state; uint32_t v = seen;
            uart_puts(s == HIGH ? "HIGH " : s == LOW ? "LOW " : "back to normal "); uart_int((int32_t)v); uart_puts("\r\n");
        }
    }
}
```

### Line by line

1. The handler first checks that AWD is what brought it here (EOC and JEOC share the same ADC1_2 interrupt), then clears it by writing 0.
2. It reads the result that crossed the line from DR. With 21 µs between conversions, it is still the same one.
3. From NORMAL, a high result lights PB12 and moves the window up; a low one lights PB13 and moves it down.
4. From HIGH or LOW, it goes back to NORMAL only if the result is really back inside, past the hysteresis. This check makes the handler correct even if an old flag arrives late.
5. It tells the main loop through `changed` and `seen` (lesson 5.5: volatile, one writer).
6. `main` sets channel 0 with the longest sample time, the window, then AWDEN + AWDSGL + AWDCH = 0 + AWDIE.
7. CONT and a second ADON write start conversions that never stop. The main loop only prints messages.

## Try it

[Open in simulator](/simulator/?lesson=stm32-blue-pill-8-8)

### Step by step

1. Build and Run with the knob in the middle. Open the Serial Monitor.
2. Turn the knob up past 3 000: "HIGH ...", PB12 lights.
3. Turn it back down a little, to 2 950: nothing happens (hysteresis). Below 2 900: "back to normal", PB12 goes out.
4. Turn it down under 1 000: "LOW ...", PB13 lights. It goes out above 1 100.

### Experiments

- **The flood.** Remove the two `window(...)` calls inside the alarm branches and count the handler's runs. With the knob at 3 500 the simulator shows about 4 700 runs every 100 ms, against 0 while the knob is inside the window.
- **No hysteresis.** Set HYST to 0 and move the knob slowly across 3 000: every crossing gives a message. On a real board, the noise of the ADC adds extra crossings when the knob rests near the limit.
- **All channels.** Clear AWDSGL and scan two pots (lesson 8.5): either one leaving the window sets AWD. Read which one from the scan's results.
- **Faster reaction.** Use a shorter sample time (lesson 8.4): the ADC checks more often and the alarm comes sooner.

## Mistakes the simulator catches

- **Thresholds left at reset.** HTR = 4 095 and LTR = 0: no result is ever outside, nothing happens. Easy to spot: no alarm at any knob position.
- **AWD not cleared.** What you see: the first alarm lights its LED, then the Serial Monitor goes silent for good. The handler runs again the moment it returns, so the main loop never gets another turn.
- **Handler without the AWD check.** If EOCIE or JEOCIE is also on, the same handler runs for them: without `if (ADC1->SR & ADC_SR_AWD)` every conversion looks like an alarm.
- **The ADC1_2 interrupt not enabled in the NVIC.** What you see: no alarm ever, yet the CPU Registers tab shows bit 0 (AWD) set in the ADC1 line's SR as soon as the knob leaves the window. The ADC did its job; the NVIC kept the request out.

## Check yourself

1. HTR = 3 000, LTR = 1 000. Which of these set AWD: 3 000, 3 001, 999, 1 000?
2. What do AWDSGL = 1 and AWDCH = 5 mean?
3. The window is fixed and the voltage stays too high. How often does AWD fire with 71.5-cycle samples at 12 MHz?
4. Why does the program move the window during an alarm?
5. What is the reset value of HTR, and what does that mean for a program that only sets AWDEN?
6. You need to watch PA0 between 1 and 2 V, and PA1 between 0.5 and 3 V, both in hardware. How?

### Answers

1. 3 001 and 999. A result equal to a threshold is inside the window.
2. Watch only channel 5.
3. Every 71.5 + 12.5 = 84 cycles = 7 µs: about 143 000 times a second.
4. So the ADC stops interrupting while the voltage stays in the alarm zone, and interrupts once more when it comes back (with hysteresis).
5. 0x0FFF: with LTR = 0 the window is the whole range, so nothing ever sets AWD.
6. One pair of thresholds per ADC: watch PA0 with ADC1's watchdog and PA1 with ADC2's.
