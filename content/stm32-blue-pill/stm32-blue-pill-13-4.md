---
id: stm32-blue-pill-13-4
course: stm32-blue-pill
status: published
writer: PinForge team
circuit: btn PA0; btn PA1
test: run 5ms; run 1000ms; expect serial "start: power-on"; press PA0; run 50ms; release PA0; run 400ms; expect serial "now refreshing every 50 ms (too early)\r\nstart: the window watchdog reset the chip while refreshing every 50 ms (too early)\r\n"; run 1000ms; press PA1; run 50ms; release PA1; run 600ms; expect serial "start: the window watchdog reset the chip while refreshing every 300 ms (too late) (the early-wakeup interrupt saw it coming)"
tested: 2026-12-15
seo_title: STM32F103 window watchdog WWDG: a counter on PCLK1, the window W, too-early and too-late refreshes, WDGTB, the early-wakeup interrupt EWI, against the IWDG
description: The STM32 Blue Pill's window watchdog explained. Its 7-bit down-counter on the APB1 clock, the reset when it falls below 0x40, the window that also resets the chip if the program refreshes too early, choosing WDGTB, W and the start value from the required timing, the early-wakeup interrupt as a last chance to save information, and when to choose the WWDG, the IWDG, or both. Two buttons make the program refresh too early and too late.
---
# The window watchdog

## What you will build

A program that must refresh its watchdog **neither too late nor too early**. Normally it refreshes every 200 ms and runs for ever. One button makes it refresh every 50 ms, the other every 300 ms; both end in a reset:

```text
start: power-on
now refreshing every 50 ms (too early)
start: the window watchdog reset the chip while refreshing every 50 ms (too early)
now refreshing every 300 ms (too late)
start: the window watchdog reset the chip while refreshing every 300 ms (too late) (the early-wakeup interrupt saw it coming)
```

A refresh that comes too early is as suspicious as one that comes too late: it means the program is not running the way it was designed to, for example a loop that skips its work and goes straight to the refresh.

### What you will learn

- How the WWDG counts and when it resets.
- The window: why "too early" is also a fault.
- Choosing WDGTB, W and the start value for a given timing.
- The early-wakeup interrupt (EWI).
- WWDG or IWDG: which to use, and when to use both.

### Before you start

Lesson 13.3 (the independent watchdog).

## In simple words

> The independent watchdog only asks "are you still alive?". The window watchdog asks "are you on time?": the refresh must come inside a time window, not before and not after.

Its counter starts at a value you choose (at most 0x7F) and counts down. When it falls from 0x40 to 0x3F, the chip resets: that is "too late". You also choose a window value W: refreshing while the counter is still above W resets the chip as well: that is "too early". In between, a refresh is welcome and puts the counter back to its start value. Just before the end (at 0x40), the WWDG can raise an interrupt, a last chance to write down what was going on.

### Words to know

| Word | Meaning |
|---|---|
| WWDG | Window watchdog, clocked from PCLK1 |
| T[6:0] | The 7-bit down-counter (WWDG_CR) |
| W[6:0] | The window value (WWDG_CFR) |
| WDGTB | Timer base: divides PCLK1 / 4096 by 1, 2, 4 or 8 |
| WDGA | Activation bit: once set, only a reset clears it |
| EWI / EWIF | Early-wakeup interrupt enable / flag, at counter = 0x40 |
| WWDGRSTF | RCC_CSR flag: the last reset came from the WWDG |

## How it works

### The window in time

```timeline
@caption After a refresh the counter goes 0x7F, 0x7E, ... one step every 4.096 ms. Refreshing above W = 0x5F resets; reaching 0x3F resets; between them is the window
@scale 0 280
@unit ms
@ticks 0, 50, 131, 200, 262
counter: 0-131 "0x7F to 0x60: too early" w, 131-262 "0x5F to 0x40: the window" b, 262-280 "0x3F: reset" a
refresh: 50-51 "50 ms: reset!" a, 200-201 "200 ms: fine" b
```

### The timing formula

```formula
@caption RM0008 20.3: one count, and the two edges of the window
t_count = 4096 × 2^WDGTB / PCLK1 = 4096 × 8 / 8 MHz = 4.096 ms
earliest refresh = (T_start − W) × t_count = (0x7F − 0x5F) × 4.096 ms = 131 ms
latest refresh = (T_start − 0x3F) × t_count = 64 × 4.096 ms = 262 ms
```

| WDGTB | t_count at PCLK1 = 8 MHz | at 36 MHz | Longest timeout (64 counts) at 36 MHz |
|---|---|---|---|
| 0 | 0.512 ms | 0.114 ms | 7.3 ms |
| 1 | 1.024 ms | 0.228 ms | 14.6 ms |
| 2 | 2.048 ms | 0.455 ms | 29.1 ms |
| 3 | 4.096 ms | 0.910 ms | 58.3 ms |

The WWDG is a short-range watchdog: at most about 58 ms at 72 MHz (with PCLK1 = 36 MHz). It is meant for tight, regular loops, such as a motor control loop that must run every 10 ms, give or take a little.

### Rules worth knowing

- **Bit 6 must be 1 in every write to CR**: writing a value with T6 = 0 (0x3F or less) resets the chip at once. Always refresh with a value from 0x40 to 0x7F; 0x7F is the usual.
- **WDGA cannot be cleared** by software: once started, the WWDG runs until the next reset.
- It is clocked from PCLK1: it stops in Stop and Standby mode (unlike the IWDG), and a slower APB1 clock makes it slower.
- The early-wakeup interrupt comes at 0x40, one count (here 4 ms) before the reset. It is not meant to "save" the program by refreshing there (that would defeat the watchdog), but to store a few bytes of evidence: here a flag in BKP_DR4, which the next start reads.

### What a too-early refresh catches

Imagine a control loop that reads a sensor, computes, sets a PWM output and refreshes the watchdog, every 10 ms. A bug makes the "read the sensor" step return at once with an error, and the loop now races round in 1 ms: the output is never updated properly, yet the loop still refreshes the watchdog. An IWDG would be perfectly happy. The window watchdog sees refreshes arriving far too early and resets the chip. Checking the timing of the work, not just its presence, is what the window adds.

### WWDG, IWDG, or both?

| | IWDG | WWDG |
|---|---|---|
| Clock | LSI, independent | PCLK1 |
| Catches | hangs | hangs, and loops running too fast |
| Timeout | 0.1 ms to 26 s | 0.1 ms to 58 ms (at 36 MHz) |
| In Stop / Standby | keeps counting | stops |
| If the main clock fails | still works | stops too |
| Early warning | no | EWI |

Safety-related products often use both: the IWDG as a last-resort net with a long timeout, the WWDG to check the timing of the main control loop.

## The registers, explained

### WWDG_CR and WWDG_CFR

```bits
WWDG_CR
7 WDGA = 1 activated (cannot be cleared)
6:0 T = 1111111 the counter, 0x7F after a refresh
```

```bits
WWDG_CFR
9 EWI = 1 early-wakeup interrupt
8:7 WDGTB = 11 PCLK1 / 4096 / 8
6:0 W = 1011111 window 0x5F
```

| Register | Bit | Meaning |
|---|---|---|
| WWDG_SR | 0 EWIF | set at 0x40; cleared by writing 0 |
| RCC_APB1ENR | 11 WWDGEN | the WWDG's clock |
| RCC_CSR | 30 WWDGRSTF | the WWDG reset the chip |
| NVIC | WWDG_IRQn = 0 | the early-wakeup interrupt |

## The code

```c
#include <stdint.h>
#include "stm32f1.h"

static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }

static void uart_putc(char c) { while (!(USART1->SR & USART_SR_TXE)) { } USART1->DR = (uint8_t)c; }
static void uart_puts(const char *s) { while (*s) uart_putc(*s++); }

#define EARLY (1u << 0)                              /* PA0: refresh too early (every 50 ms) */
#define LATE  (1u << 1)                              /* PA1: refresh too late (every 300 ms) */
static const char *const what[] = { "refreshing every 200 ms", "refreshing every 50 ms (too early)", "refreshing every 300 ms (too late)" };

/* the early-wakeup interrupt: the counter has reached 0x40, the reset follows one count later (4 ms here) */
void WWDG_IRQHandler(void) {
    WWDG->SR = 0;                                    /* clear EWIF */
    BKP->DR4 = 1;                                    /* last words: "the window watchdog is about to fire" */
}

int main(void) {
    SysTick_Config(8000000 / 1000);
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_USART1EN;
    RCC->APB1ENR |= RCC_APB1ENR_PWREN | RCC_APB1ENR_BKPEN | RCC_APB1ENR_WWDGEN;
    gpio_cfg(GPIOA, 9, GPIO_AF_PP_2MHZ);
    USART1->BRR = 69; USART1->CR1 = USART_CR1_UE | USART_CR1_TE;
    GPIOA->BSRR = EARLY | LATE;
    gpio_cfg(GPIOA, 0, GPIO_IN_PULL);
    gpio_cfg(GPIOA, 1, GPIO_IN_PULL);
    PWR->CR |= PWR_CR_DBP;

    uint32_t csr = RCC->CSR;
    RCC->CSR |= RCC_CSR_RMVF;
    if (csr & RCC_CSR_WWDGRSTF) {
        uart_puts("start: the window watchdog reset the chip while ");
        uart_puts(what[BKP->DR3 % 3]);
        uart_puts(BKP->DR4 ? " (the early-wakeup interrupt saw it coming)\r\n" : "\r\n");
    } else uart_puts("start: power-on\r\n");
    BKP->DR3 = 0; BKP->DR4 = 0;

    /* PCLK1 = 8 MHz, WDGTB = 3: one count every 4096 x 8 / 8 MHz = 4.096 ms.
       Counter from 0x7F: a refresh is allowed once it is at or below W = 0x5F (after 32 counts, 131 ms);
       the reset comes when it falls from 0x40 to 0x3F (after 64 counts, 262 ms). */
    WWDG->CFR = WWDG_CFR_EWI | (3u << WWDG_CFR_WDGTB_Pos) | 0x5F;
    WWDG->SR = 0;
    NVIC_EnableIRQ(WWDG_IRQn);
    WWDG->CR = WWDG_CR_WDGA | 0x7F;                  /* start: once WDGA is set, only a reset clears it */

    uint32_t last = ms, period = 200;
    for (;;) {
        if (!(GPIOA->IDR & EARLY) && period == 200) { period = 50;  BKP->DR3 = 1; uart_puts("now "); uart_puts(what[1]); uart_puts("\r\n"); }
        if (!(GPIOA->IDR & LATE)  && period == 200) { period = 300; BKP->DR3 = 2; uart_puts("now "); uart_puts(what[2]); uart_puts("\r\n"); }
        if (ms - last >= period) {
            last = ms;
            WWDG->CR = 0x7F;                         /* the refresh: write the counter back to 0x7F */
        }
    }
}
```

### Line by line

1. `WWDG_IRQHandler` clears EWIF and leaves a note in BKP_DR4: the window watchdog is about to fire.
2. `main` reads RCC_CSR: after a WWDG reset it prints what the program was doing (BKP_DR3) and whether the early warning came (BKP_DR4).
3. CFR gets EWI, WDGTB = 3 and W = 0x5F; CR gets WDGA and 0x7F, which starts the WWDG.
4. The loop refreshes every `period` ms: 200 normally, 50 or 300 after a button press, noted in BKP_DR3 for the next start.

## Try it

[Open in simulator](/simulator/?lesson=stm32-blue-pill-13-4)

### Step by step

1. Build and Run: nothing happens, which is the point: 200 ms is inside the window.
2. Press PA0: the next refresh is too early, and the chip resets at once (no early warning: the counter never got to 0x40).
3. Press PA1: the refresh comes too late; the early-wakeup interrupt fires 4 ms before the reset.

### Experiments

- **Find the edges.** Try periods of 120, 140, 250 and 270 ms: which work, and does it match 131 and 262 ms?
- **No window.** Set W = 0x7F: refreshing early is now allowed; only "too late" resets.
- **Refresh in the EWI.** Write `WWDG->CR = 0x7F` in the handler: the program never resets any more, even when it hangs. Never do this.
- **At 72 MHz.** Use lesson 3.3's clock: PCLK1 = 36 MHz, one count is 0.91 ms. Recompute W and the period for a window of 30 to 50 ms.

## Mistakes the simulator catches

- **Refreshing too early.** The chip resets at once with WWDGRSTF set, and no early warning: the counter never got down to 0x40.
- **Refreshing too late.** The chip resets with WWDGRSTF set, 4 ms after the early-wakeup interrupt.
- **Writing CR with T6 = 0** (for example `WWDG->CR = 0x3F`). An immediate reset, at the first write.
- **EWIF not cleared.** The interrupt repeats until the reset, and the main loop gets no time in those last milliseconds.

## Check yourself

1. What are the two ways to get a WWDG reset?
2. With WDGTB = 2 and PCLK1 = 8 MHz, how long is one count?
3. T_start = 0x7F, W = 0x50. When may the program refresh, with one count of 4.096 ms?
4. Why must every value written to CR have bit 6 set?
5. What is the early-wakeup interrupt for, and what must it not do?
6. Why does the WWDG not suit a program that sleeps in Stop mode for a second?

### Answers

1. Letting the counter fall below 0x40 (too late), or writing CR while the counter is above W (too early).
2. 4096 × 4 / 8 MHz = 2.048 ms.
3. After (0x7F − 0x50) = 47 counts (192.5 ms) and before 64 counts (262 ms).
4. A value with T6 = 0 means "already below 0x40": the chip resets at once.
5. To record what happened (a flag, an error code) just before the reset; it must not refresh the WWDG, which would hide the fault.
6. The WWDG's clock (PCLK1) stops in Stop mode; and its longest timeout is a few tens of milliseconds, far below a second. The IWDG fits better.
