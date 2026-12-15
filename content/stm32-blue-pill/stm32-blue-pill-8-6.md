---
id: stm32-blue-pill-8-6
course: stm32-blue-pill
status: published
writer: PinForge team
circuit: pot PA0; pot PA1
test: analog 0 1234; analog 1 1536; run 5ms; run 450ms; expect serial "knob 1234, current -512"; analog 1 2560; run 400ms; expect serial "current 512"
tested: 2026-12-15
seo_title: STM32F103 ADC injected channels: JSQR, JL and JSQ4, JDR, JOFR offsets, JEOC and a timer-triggered injected conversion
description: Injected conversions on the STM32F103 ADC: a second, high-priority sequence that interrupts the regular one. JSQR and the JSQ4 trap for a single conversion, JDR1-4, signed results with JOFR offsets, JEOC and its interrupt, triggering from TIM2_TRGO with JEXTSEL, and why motor controllers measure current this way.
---
# Injected channels

## What you will build

An ADC that does two jobs at once, with different priorities:

- the **regular** job: a knob on PA0, converted continuously, read by the program whenever it likes;
- the **injected** job: a "current sensor" on PA1, converted exactly every millisecond on a trigger from TIM2, cutting into the regular conversions when its time comes. Its result is **signed**: the program subtracts the mid-scale value in hardware, so a sensor sitting at half the range reads 0, below it negative, above it positive.

Every 200 ms the program prints:

```text
knob 1234, current -512, samples 203
```

This is how a motor controller works: slow things (a temperature, a knob, the supply voltage) are scanned in the background, while the motor current is measured at precise moments in the PWM period, on a timer's trigger.

### What you will learn

- What injected conversions are, and how they differ from regular ones.
- The injected sequence register JSQR, and the JSQ4 trap.
- Where injected results go: JDR1 to JDR4, and the offsets JOFR1 to JOFR4.
- How to trigger injected conversions from a timer (JEXTSEL, JEXTTRIG).
- JEOC and the injected-end interrupt.
- Auto-injection and discontinuous mode, briefly.

### Before you start

Lessons 8.2 and 8.5. Lesson 6.3 for timer events.

## In simple words

> The regular group is the ADC's daily routine. The injected group is an urgent call: when its trigger comes, the routine is paused, the urgent channels are converted, and the routine carries on where it left off.

The STM32F103's ADC keeps two separate lists of channels. The regular group (up to 16 channels) shares one data register, DR, as you have seen. The injected group (up to 4 channels) has its own four result registers, JDR1 to JDR4, so its results never overwrite each other and never mix with the regular ones. An injected trigger has priority: if a regular conversion is running, it is stopped, the injected group runs, and the regular conversion is redone.

Each injected result can have an offset subtracted in hardware. Many current sensors output half the supply at zero current; with JOFR = 2048, zero current reads 0 and the sign tells the direction.

### Words to know

| Word | Meaning |
|---|---|
| Regular group | The normal sequence: SQR1-3, result in DR |
| Injected group | The priority sequence: JSQR, results in JDR1-4 |
| JL | The injected sequence length − 1 (0 to 3) |
| JOFRx | An offset subtracted from injected result x |
| JEOC | End of injected conversion(s): SR bit 2 |
| JEXTSEL | Which event triggers the injected group |
| Auto-injection | JAUTO: the injected group runs after every regular sequence |

## How it works

### Two groups, one converter

```timeline
@caption The regular conversions of channel 0 run continuously; TIM2's trigger cuts in with channel 1 every millisecond
@scale 0 2.1
@unit ms
@ticks 0, 1, 2
regular ch0: 0-1 "ch0, ch0, ch0 ..." a, 1.006-2 "ch0, ch0 ..." a, 2.006-2.1 "ch0" a
injected ch1: 1-1.006 "ch1" b, 2-2.006 "ch1" b
TIM2 TRGO: 1-1.01 "" w, 2-2.01 "" w
```

| | Regular | Injected |
|---|---|---|
| Channels | up to 16 (SQR1-3) | up to 4 (JSQR) |
| Results | DR (one register, shared) | JDR1 to JDR4 (one each) |
| Offset | no | JOFR1 to JOFR4, signed result |
| Start | ADON, SWSTART, EXTSEL triggers | JSWSTART, JEXTSEL triggers, or JAUTO |
| Priority | low | interrupts a regular conversion |
| End flag | EOC | JEOC (EOC is set too) |
| DMA | yes (ADC1) | no |

### JSQR and the JSQ4 trap

JSQR has four 5-bit fields, JSQ1 to JSQ4, and a length JL. The sequence is the **last** JL + 1 fields: with JL = 0 the one conversion is JSQ4; with JL = 1, JSQ3 then JSQ4; with JL = 3, JSQ1 to JSQ4. The results go to JDR1, JDR2... in conversion order.

| JL | Conversions | Results |
|---|---|---|
| 0 | JSQ4 | JDR1 |
| 1 | JSQ3, JSQ4 | JDR1, JDR2 |
| 2 | JSQ2, JSQ3, JSQ4 | JDR1, JDR2, JDR3 |
| 3 | JSQ1, JSQ2, JSQ3, JSQ4 | JDR1 to JDR4 |

Putting a single channel in JSQ1 with JL = 0 is a classic mistake: the ADC converts whatever is in JSQ4 (channel 0 after reset).

### Signed results with an offset

```formula
@caption The injected result (right-aligned): the code minus the offset, as a signed 16-bit number
JDR1 = code − JOFR1 = 1 536 − 2 048 = −512
```

Read JDR1 as `int16_t`: the hardware sign-extends it. A current sensor with 0 A at 1.65 V then reads 0 at rest, positive one way and negative the other.

### The trigger

| JEXTSEL | Event (ADC1 and ADC2) |
|---|---|
| 000 | TIM1_TRGO |
| 001 | TIM1_CC4 |
| 010 | TIM2_TRGO (this program) |
| 011 | TIM2_CC1 |
| 100 | TIM3_CC4 |
| 101 | TIM4_TRGO |
| 110 | EXTI line 15 |
| 111 | JSWSTART (software) |

TIM2's master mode MMS = 010 makes its TRGO pulse at every update event: 1 000 per second here. In a motor drive the trigger is a TIM1 channel placed at the centre of the PWM period (lesson 7.3), where the current is steadiest.

### Two more modes, briefly

- **JAUTO**: the injected group runs automatically after the regular group, every time. A simple way to get "a few more channels with their own registers".
- **Discontinuous mode** (DISCEN, JDISCEN): each trigger converts only the next n channels of a sequence instead of all of them.

## The registers, explained

### ADC_JSQR

```bits
ADC_JSQR
21:20 JL = 00 one injected conversion
19:15 JSQ4 = 00001 channel 1
14:0 JSQ1-3 = 0 not used with JL = 0
```

### This program's values

| Register | Value | Meaning |
|---|---|---|
| SQR3 | 0 | regular: channel 0 |
| JSQR | 0x0000 8000 | injected: JL = 0, JSQ4 = channel 1 |
| JOFR1 | 2 048 | subtract mid-scale |
| CR1 | JEOCIE | interrupt at the end of the injected group |
| CR2 | ADON, CONT, EXTTRIG + EXTSEL = 111, JEXTTRIG + JEXTSEL = 010 | regular continuous by software, injected by TIM2_TRGO |
| TIM2_CR2 | MMS = 010 | TRGO = update |

## The code

```c
#include <stdint.h>
#include "stm32f1.h"

static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }
static volatile int16_t current;                     /* the injected result: signed, thanks to the offset */
static volatile uint32_t samples;

void ADC1_2_IRQHandler(void) {                       /* after each injected conversion (1 000 a second) */
    if (ADC1->SR & ADC_SR_JEOC) {
        ADC1->SR = ~ADC_SR_JEOC;                     /* clear JEOC (write 0) */
        current = (int16_t)ADC1->JDR1;               /* code - JOFR1: negative below the midpoint */
        samples++;
    }
}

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

int main(void) {
    clock_72mhz();
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_ADC1EN;
    RCC->APB1ENR |= RCC_APB1ENR_TIM2EN;
    SysTick_Config(72000000 / 1000);
    uart_init();
    gpio_cfg(GPIOA, 0, GPIO_ANALOG);                 /* channel 0: a knob, the slow "regular" job */
    gpio_cfg(GPIOA, 1, GPIO_ANALOG);                 /* channel 1: a current sensor, the urgent "injected" job */

    /* TIM2 makes the injected trigger: TRGO at every update, 1 000 times a second */
    TIM2->PSC = 72 - 1; TIM2->ARR = 1000 - 1;
    TIM2->CR2 = TIM_CR2_MMS_1;                       /* MMS = 010: TRGO = the update event */

    ADC1->CR2 = ADC_CR2_ADON;
    uint32_t t = ms; while (ms - t < 2) { }
    ADC1->CR2 |= ADC_CR2_CAL;
    while (ADC1->CR2 & ADC_CR2_CAL) { }

    ADC1->SMPR2 = (5u << ADC_SMPR2_SMP0_Pos) | (5u << ADC_SMPR2_SMP1_Pos);
    ADC1->SQR3 = 0;                                  /* regular: channel 0, converted continuously */
    ADC1->JSQR = (0u << ADC_JSQR_JL_Pos)             /* injected: one conversion (JL = 0)... */
               | (1u << ADC_JSQR_JSQ4_Pos);          /* ...which is JSQ4 (not JSQ1!) = channel 1 */
    ADC1->JOFR1 = 2048;                              /* subtracted from the injected result: 0 A sits at mid-scale */
    ADC1->CR1 = ADC_CR1_JEOCIE;                      /* interrupt at the end of the injected conversion */
    ADC1->CR2 |= ADC_CR2_JEXTTRIG                    /* injected conversions start on a trigger... */
               | (2u << ADC_CR2_JEXTSEL_Pos)         /* ...JEXTSEL = 010: TIM2_TRGO */
               | ADC_CR2_EXTTRIG | ADC_CR2_EXTSEL    /* regular: started by SWSTART */
               | ADC_CR2_CONT;                       /* and repeated for ever */
    NVIC_EnableIRQ(ADC1_2_IRQn);
    ADC1->CR2 |= ADC_CR2_SWSTART;                    /* start the regular conversions */
    TIM2->CR1 = TIM_CR1_CEN;                         /* start the injected triggers */

    for (;;) {
        t = ms; while (ms - t < 200) { }
        uart_puts("knob "); uart_int((int32_t)(ADC1->DR & 0xFFF));   /* the regular result, whenever we like */
        uart_puts(", current "); uart_int(current);
        uart_puts(", samples "); uart_int((int32_t)samples);
        uart_puts("\r\n");
    }
}
```

### Line by line

1. The ADC interrupt handler checks JEOC, clears it (write 0), and stores JDR1 as a signed number.
2. TIM2 is set to 1 kHz with MMS = 010: its update event becomes TRGO, the ADC's injected trigger.
3. The regular group is channel 0, continuous, started once by SWSTART: DR always holds a fresh knob value.
4. The injected group is one conversion of channel 1, placed in JSQ4, with JOFR1 = 2048.
5. TIM2 is started last; from then on, every millisecond, channel 1 is converted on time.
6. The main loop prints the regular result straight from DR, the latest injected result, and how many injected conversions have happened.

## Try it

[Open in simulator](/simulator/?lesson=stm32-blue-pill-8-6)

### Step by step

1. Build and Run, open the Serial Monitor.
2. Turn the knob on PA0: "knob" follows. Turn the one on PA1: "current" goes from about −2 048 to +2 047, 0 in the middle.
3. "samples" grows by about 200 every 200 ms: one injected conversion per millisecond.

### Experiments

- **The JSQ4 trap.** Put channel 1 in JSQ1 instead (`1u << 0`): "current" now follows the knob on PA0, because JSQ4 is 0 (channel 0).
- **No offset.** JOFR1 = 0: "current" reads 0 to 4 095, never negative.
- **Software injection.** Set JEXTSEL = 111 and start injected conversions yourself with `ADC1->CR2 |= ADC_CR2_JSWSTART;` from the main loop.
- **Auto-injection.** Remove the trigger, set `ADC_CR1_JAUTO`: channel 1 is converted after every regular conversion; "samples" climbs very fast.

## Mistakes the simulator catches

- **JSWSTART without JEXTSEL = 111 and JEXTTRIG.** What you see: a warning that JSWSTART only starts the injected group with JEXTTRIG = 1 and JEXTSEL = 111.
- **The trigger timer not set to produce TRGO.** What you see: "current 0, samples 0": the injected group never starts. Fix: MMS = 010 for "update".
- **JEOC never cleared.** What you see: nothing is printed at all. The ADC interrupt runs again the moment it returns, so the main loop never gets a turn. Fix: write 0 to JEOC.
- **Reading JDR1 as unsigned.** What you see: −512 prints as 65 024. Fix: `int16_t`.

## Check yourself

1. How many injected channels can there be, and where do their results go?
2. With JL = 1, which JSQ fields are converted?
3. JOFR2 = 1 000 and the second injected channel's code is 900. What does JDR2 hold?
4. What happens to a regular conversion that is running when an injected trigger arrives?
5. Which JEXTSEL value makes TIM1_CC4 the injected trigger?
6. Why measure a motor's current with an injected conversion triggered by the PWM timer?

### Answers

1. Up to four; results in JDR1 to JDR4.
2. JSQ3 and JSQ4.
3. −100 (sign-extended).
4. It is stopped; the injected group runs; then the regular conversion is restarted.
5. 001.
6. So it is taken at the same point of every PWM period (where the current is steady), exactly on time, without disturbing the slower regular conversions.
