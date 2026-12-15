---
id: stm32-blue-pill-13-3
course: stm32-blue-pill
status: published
writer: PinForge team
circuit: btn PA0
test: run 5ms; run 1000ms; expect serial "start: power-on, watchdog resets so far: 0"; press PA0; run 100ms; release PA0; run 700ms; expect serial "hanging...\r\nstart: the watchdog reset the chip, watchdog resets so far: 1"; mark; run 500ms; expect toggles PC13 >= 4
tested: 2026-12-15
seo_title: STM32F103 independent watchdog IWDG: the LSI clock, KR keys 0xCCCC 0x5555 0xAAAA, prescaler and reload, timeout calculation, where to reload, and detecting a watchdog reset
description: The STM32 Blue Pill's independent watchdog explained. Why a product needs a watchdog, the IWDG's own 40 kHz LSI clock, starting it (it can never be stopped), unlocking and setting PR and RLR, the timeout formula and the LSI's 30-60 kHz tolerance, where in the program the reload belongs (and why not in an interrupt), counting watchdog resets with RCC_CSR and a backup register. A button simulates a hang; the watchdog brings the program back in half a second.
---
# The independent watchdog

## What you will build

A program that cannot stay stuck. It blinks the LED and reloads a watchdog every 100 ms. Pressing the button sends it into an endless loop, standing in for a real bug. Half a second later the watchdog resets the chip, and the program starts again, knowing what happened:

```text
start: power-on, watchdog resets so far: 0
hanging...
start: the watchdog reset the chip, watchdog resets so far: 1
```

### What you will learn

- Why every product needs a watchdog.
- The IWDG: its own clock, its keys, its prescaler and reload value.
- Computing the timeout, with the LSI's tolerance in mind.
- Where to reload the watchdog, and where not to.
- Detecting and counting watchdog resets.

### Before you start

Lesson 13.1 (RCC_CSR and the backup registers).

## In simple words

> A watchdog is a timer that counts down and resets the chip when it reaches zero. A healthy program keeps pushing it back up ("I'm alive!"). A program that hangs stops pushing, and the watchdog restarts it.

Hangs happen even in well-tested programs: a loop that waits for a flag that never comes, a corrupted pointer, an electrical glitch that upsets a peripheral, a rare race between interrupts. In a product nobody may be there to press reset. The watchdog is the safety net: it turns "dead until someone notices" into "back after half a second".

The STM32F103 has two watchdogs. This lesson covers the **independent** one (IWDG): it runs from its own internal oscillator, so it keeps working even if the main clock fails, and once started it cannot be stopped by software.

### Words to know

| Word | Meaning |
|---|---|
| IWDG | Independent watchdog, clocked by the LSI |
| LSI | Low-speed internal RC oscillator: 40 kHz nominal, 30 to 60 kHz in practice |
| KR | Key register: 0xCCCC start, 0x5555 unlock, 0xAAAA reload |
| PR | Prescaler: LSI / 4 to / 256 |
| RLR | Reload value: 12 bits, 0 to 4 095 |
| Feeding / kicking | Reloading the watchdog |
| IWDGRSTF | RCC_CSR flag: the last reset came from the IWDG |

## How it works

### The countdown

```timeline
@caption Reloaded every 100 ms the counter never gets far; after the hang it runs down to 0 in 0.5 s and resets the chip
@scale 0 1000
@unit ms
@ticks 0, 200, 400, 600, 800, 1000
program: 0-300 "working, reload every 100 ms" b, 300-800 "hanging: no reloads" w, 800-1000 "restarted" b
counter: 0-300 "near 625" b, 300-800 "625 down to 0" w, 800-810 "RESET" a
```

### Starting and setting it up

| Step | Write | Effect |
|---|---|---|
| 1 | KR = 0xCCCC | start (switches the LSI on); from now on it cannot be stopped |
| 2 | KR = 0x5555 | unlock PR and RLR |
| 3 | PR = 3 | divide the LSI by 32 |
| 4 | RLR = 624 | 625 counts |
| 5 | wait for SR.PVU = SR.RVU = 0 | the values have reached the slow LSI domain |
| 6 | KR = 0xAAAA | reload: counter = RLR |

The odd key values exist so that a program running wild is unlikely to stop or change the watchdog by accident. After any key other than 0x5555, PR and RLR are locked again.

### The timeout

```formula
@caption RM0008 19.3.3: the time from a reload to the reset
timeout = 4 × 2^PR × (RLR + 1) / f_LSI = 4 × 2^3 × 625 / 40 000 Hz = 0.5 s
```

| PR | Divider | One count at 40 kHz | Longest timeout (RLR = 4 095) |
|---|---|---|---|
| 0 | 4 | 0.1 ms | 0.41 s |
| 3 | 32 | 0.8 ms | 3.3 s |
| 6 | 256 | 6.4 ms | 26.2 s |

The LSI is an RC oscillator: the data sheet allows 30 to 60 kHz. The 0.5 s timeout here really lies between 0.33 s (at 60 kHz) and 0.67 s (at 30 kHz). So the program must reload often enough for the **shortest** case: every 100 ms leaves a wide margin. If you need precise timeouts, measure the LSI with a timer (TIM5 can capture it on bigger chips; on the F103, compare it with the RTC or SysTick).

### Where to reload

The reload must prove that the **whole program** is healthy, so it belongs in one place in the main loop, after the work of each round:

- **Not in a timer interrupt.** Interrupts often keep running while the main loop is stuck: a reload there would hide exactly the hang the watchdog should catch.
- **Not scattered everywhere.** A reload inside a waiting loop lets that loop wait for ever.
- **After checks.** In bigger programs, each task sets a flag when it has run; the main loop reloads only if all flags are set, then clears them.

### After the reset

RCC_CSR.IWDGRSTF tells the new start that the watchdog fired (together with PINRSTF, lesson 13.1). The program counts these resets in BKP_DR2, which survives them. A product would log it, send it to a server, or after several in a row, start in a safe mode.

### Things to know

- In the STM32F103, the IWDG keeps counting in Stop and Standby mode: a sleeping product must wake up in time to reload it (lesson 13.5).
- An option byte (WDG_SW) can make the IWDG start by itself at every reset, before any code runs: the safest setting for products.
- While a debugger halts the CPU, the IWDG would reset the chip; DBGMCU_CR.DBG_IWDG_STOP freezes it during debugging.

## The registers, explained

### IWDG registers

```bits
IWDG_KR
15:0 KEY = 0xAAAA reload (0xCCCC start, 0x5555 unlock)
```

| Register | Bits | This program | Meaning |
|---|---|---|---|
| IWDG_PR | 2:0 | 011 | LSI / 32 |
| IWDG_RLR | 11:0 | 624 | 625 counts |
| IWDG_SR | 1 RVU, 0 PVU | wait for 0 | an update is still on its way |

### RCC_CSR

| Bit | Name | Meaning here |
|---|---|---|
| 29 | IWDGRSTF | the watchdog reset the chip |
| 27 | PORRSTF | power-on |
| 24 | RMVF | write 1: clear the flags |

## The code

```c
#include <stdint.h>
#include "stm32f1.h"

static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }

static void uart_putc(char c) { while (!(USART1->SR & USART_SR_TXE)) { } USART1->DR = (uint8_t)c; }
static void uart_puts(const char *s) { while (*s) uart_putc(*s++); }
static void uart_uint(uint32_t v) { char b[11]; int i = 0; do { b[i++] = '0' + v % 10; v /= 10; } while (v); while (i) uart_putc(b[--i]); }

#define BTN (1u << 0)                                /* PA0 to GND: "the program hangs" */
#define LED (1u << 13)                               /* PC13, low = on: blinks while the program is healthy */

static void iwdg_start(void) {                       /* RM0008 19.3: about 0.5 s */
    IWDG->KR = 0xCCCC;                               /* start: from now on it can never be stopped (it also switches the LSI on) */
    IWDG->KR = 0x5555;                               /* unlock PR and RLR */
    IWDG->PR = 3;                                    /* LSI / 32: 40 kHz / 32 = 1 250 Hz */
    IWDG->RLR = 625 - 1;                             /* 625 counts = 0.5 s */
    while (IWDG->SR & (IWDG_SR_PVU | IWDG_SR_RVU)) { }   /* the values travel to the LSI clock domain */
    IWDG->KR = 0xAAAA;                               /* reload: start a fresh 0.5 s */
}

int main(void) {
    SysTick_Config(8000000 / 1000);
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_IOPCEN | RCC_APB2ENR_USART1EN;
    RCC->APB1ENR |= RCC_APB1ENR_PWREN | RCC_APB1ENR_BKPEN;
    gpio_cfg(GPIOA, 9, GPIO_AF_PP_2MHZ);
    USART1->BRR = 69; USART1->CR1 = USART_CR1_UE | USART_CR1_TE;
    GPIOA->BSRR = BTN; gpio_cfg(GPIOA, 0, GPIO_IN_PULL);
    GPIOC->BSRR = LED; gpio_cfg(GPIOC, 13, GPIO_OUT_PP_2MHZ);
    PWR->CR |= PWR_CR_DBP;

    uint32_t csr = RCC->CSR;
    RCC->CSR |= RCC_CSR_RMVF;
    if (csr & RCC_CSR_IWDGRSTF) BKP->DR2++;          /* count the rescues in a backup register (lesson 13.1) */
    else if (csr & RCC_CSR_PORRSTF) BKP->DR2 = 0;
    uart_puts((csr & RCC_CSR_IWDGRSTF) ? "start: the watchdog reset the chip" : "start: power-on");
    uart_puts(", watchdog resets so far: "); uart_uint(BKP->DR2); uart_puts("\r\n");

    iwdg_start();
    uint32_t next = ms;
    for (;;) {
        if (!(GPIOA->IDR & BTN)) {                   /* the button stands for a bug: an endless loop */
            uart_puts("hanging...\r\n");
            for (;;) { }                             /* nobody reloads the watchdog any more */
        }
        if (ms - next < 0x80000000u) {               /* every 100 ms: the normal work, then the reload */
            next += 100;
            GPIOC->ODR ^= LED;
            IWDG->KR = 0xAAAA;                       /* "I am still alive": only a healthy loop gets here */
        }
    }
}
```

### Line by line

1. `iwdg_start()` starts the IWDG, unlocks it, sets the prescaler and reload, waits for them to arrive, and reloads.
2. `main` reads the reset flags, clears them, and keeps the number of watchdog resets in BKP_DR2 (zeroed at power-on).
3. It prints how it started and starts the watchdog.
4. The loop: if the button is pressed, it announces the hang and loops for ever without reloading. Otherwise, every 100 ms it toggles the LED and reloads the watchdog.

## Try it

[Open in simulator](/simulator/?lesson=stm32-blue-pill-13-3)

### Step by step

1. Build and Run: the LED blinks.
2. Press the button: "hanging...", the LED stops, and half a second later the program starts again with the count at 1.
3. Press it again: the count goes to 2.

### Experiments

- **Reload in SysTick.** Move `IWDG->KR = 0xAAAA;` into `SysTick_Handler`: the hang now goes undetected, because SysTick keeps interrupting the endless loop. That is why reloads do not belong in interrupts.
- **Too slow.** Reload every 600 ms instead of 100 ms: the watchdog resets the chip although nothing hangs.
- **A longer timeout.** PR = 6, RLR = 4 095: 26 seconds. Measure it.
- **Safe mode.** After three watchdog resets in a row, start without the part that hangs, and print "safe mode".

## Mistakes the simulator catches

- **PR or RLR written without the 0x5555 key.** "IWDG: PR / RLR are write-protected: write 0x5555 to KR first (RM0008 19.3.4)."
- **PR written again too soon.** "IWDG: PR was written while SR.PVU = 1 (the last value still on its way): the write is lost."
- **RLR written again too soon.** "IWDG: RLR was written while SR.RVU = 1: the write is lost."
- **No reload at all.** The chip resets every half second: the start line repeats for ever, with IWDGRSTF set.

## Check yourself

1. What makes the IWDG "independent"?
2. What does each of the three keys do?
3. Compute the timeout for PR = 4 and RLR = 1 249 at 40 kHz.
4. The LSI runs at 60 kHz. What is that timeout now, and what does it mean for the reload rate?
5. Why must the reload not be done in a timer interrupt?
6. How does the program know, after starting, that the watchdog reset it?

### Answers

1. Its own clock (the LSI), separate from the system clock, and once started it cannot be stopped by software.
2. 0xCCCC starts it, 0x5555 unlocks PR and RLR, 0xAAAA reloads the counter.
3. 4 × 16 × 1 250 / 40 000 = 2 s.
4. 4 × 16 × 1 250 / 60 000 = 1.33 s: the program must reload well within 1.33 s, not 2 s.
5. Interrupts often keep running while the main loop hangs; the watchdog would be fed and the hang never caught.
6. RCC_CSR.IWDGRSTF is set (read it, then clear the flags with RMVF).
