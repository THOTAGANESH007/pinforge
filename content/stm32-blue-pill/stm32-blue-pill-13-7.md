---
id: stm32-blue-pill-13-7
course: stm32-blue-pill
status: published
writer: PinForge team
circuit: led PA5 green; btn PA0; btn PA1
starter: yes
test: run 5ms; run 600ms; expect serial "power-on\r\ncount 0"; expect toggles PA5 >= 2
tested: 2026-12-15
seo_title: STM32 Blue Pill Module 13 test: recover from a hang with the independent watchdog, report the reset cause and keep a count in a backup register
description: The Module 13 test. A small controller blinks a heartbeat LED and counts button presses; a FAULT button makes it hang. Start the IWDG for 0.5 s and reload it only in the main loop, find out after the restart that the watchdog reset the chip (RCC_CSR.IWDGRSTF), count the recoveries and keep the button count in the backup registers so it survives the reset. Plan it, write it from the starter, pass the automatic checks.
---
# Module test: recover from a hang

## What you will build

A controller that heals itself. It blinks a heartbeat LED on PA5 every 250 ms and counts presses of the COUNT button (PA0). The FAULT button (PA1) triggers a bug: the program hangs in an endless loop. Your job is to make it come back by itself, know what happened, and not lose its count:

```text
power-on
count 0
count 1
count 2
fault: hanging
recovered from a hang (watchdog), resets: 1
count 2
count 3
```

Half a second after the hang, the independent watchdog resets the chip. The program starts again, sees in RCC_CSR that the watchdog did it, counts the recovery, and carries on counting from 2, because the count lives in a backup register.

### What you will learn

- Combining the IWDG (lesson 13.3), the reset flags and the backup registers (lesson 13.1) into one recovery design.
- Where the reload must go, and why not in an interrupt.
- Telling a power-on from a watchdog restart, and acting differently on each.
- Keeping state across a reset.

### Before you start

Lessons 13.1 and 13.3.

## In simple words

> The program cannot stop itself from hanging: a bug is a bug. But it can arrange to be restarted when it does, and to remember enough to carry on.

Three pieces work together. The watchdog restarts a program that stopped reloading it. The reset flags tell the new start whether it is a fresh power-on or a rescue. The backup registers carry the important state (the count, and the number of rescues) across the restart, because ordinary variables start from zero at every start.

### Words to know

| Word | Meaning |
|---|---|
| Heartbeat | A regular sign of life: here the LED toggling every 250 ms |
| Recovery | Restarting after a fault, and continuing correctly |
| IWDGRSTF | RCC_CSR bit 29: the IWDG caused the last reset |
| PORRSTF | RCC_CSR bit 27: a power-on (clear the stored state) |
| BKP->DR1 / DR2 | the count / the number of watchdog resets |

## How it works

### The plan

```flow
@caption At every start: open the backup domain, find out why, act on it, start the watchdog
st[start] -> bk[PWR, BKP clocks, DBP]
bk -> csr{RCC_CSR}
csr -> por[PORRSTF: DR1 = DR2 = 0,\nprint power-on]
csr -> iw[IWDGRSTF: DR2 + 1,\nprint recovered ... resets: DR2]
por -> go[print count DR1;\nstart IWDG 0.5 s]
iw -> go
go -> loop[main loop: heartbeat,\ncount into DR1, reload]
```

Read CSR once into a variable, then clear the flags with RMVF, so the next start sees only its own cause. Check IWDGRSTF before PINRSTF: every internal reset also sets PINRSTF (lesson 13.1).

### The count in a backup register

The starter keeps `count` in a RAM variable. After the watchdog reset it would be 0 again. Replace it by `BKP->DR1`: read it at start, add to it on each press, and the restart finds it intact. The register is 16 bits: enough for 65 535 presses.

### The watchdog

| Setting | Value | Why |
|---|---|---|
| PR | 3 | LSI / 32 = 1 250 counts a second |
| RLR | 624 | 625 counts = 0.5 s |
| Reload | once per main loop pass | proves the main loop is running |

The main loop passes thousands of times a second, so 0.5 s is a generous margin, even with the LSI 50 % fast. The reload must not be in `SysTick_Handler`: in the starter, SysTick also debounces the button, and it keeps running while the main loop is stuck in the fault's endless loop. A reload there would keep the watchdog happy for ever.

A reset stops the IWDG (unless an option byte makes it a hardware watchdog), so it has to be started again at every start, after the reset-cause check.

### What the checks measure

The checker presses COUNT at 0.6 s and 1.0 s, FAULT at 1.5 s, and COUNT again at 2.6 s.

| Check | Passes when |
|---|---|
| The heartbeat blinks every 250 ms | PA5 changes every 250 ± 30 ms |
| Power-on: "power-on" and count 0 | the output starts with them |
| Each press of COUNT adds one | "count 1" and "count 2" after the presses at 0.6 s and 1.0 s |
| The watchdog resets the hung program after 0.5 s | the IWDG resets the chip, with a time-out of 0.5 ± 0.03 s |
| No reset while the program works | no restart before the fault |
| After the restart it says why | "recovered from a hang (watchdog), resets: 1" |
| The count goes on after the reset | "count 2", then "count 3" after the last press |

## The registers, explained

| Register | Use |
|---|---|
| RCC_APB1ENR | PWREN (bit 28), BKPEN (bit 27) |
| PWR_CR | DBP (bit 8): backup domain writable |
| RCC_CSR | IWDGRSTF (bit 29), PORRSTF (bit 27); RMVF (bit 24) to clear |
| BKP_DR1, DR2 | the count, the resets |
| IWDG_KR | 0xCCCC start, 0x5555 unlock, 0xAAAA reload |
| IWDG_PR, RLR | 3, 624 |

### RCC_CSR after the watchdog reset

```bits
RCC_CSR
29 IWDGRSTF = 1 the watchdog
27 PORRSTF = 0 not a power-on
26 PINRSTF = 1 set with every internal reset
24 RMVF = 0 write 1 to clear the flags
```

## The code

This is the starter. Fill in the four TODOs.

```c
#include <stdint.h>
#include "stm32f1.h"

/* Heartbeat LED on PA5 (every 250 ms), COUNT button on PA0, FAULT button on PA1 (makes the program hang),
   both to GND. USART1 (PA9) at 115200 baud. 8 MHz HSI. */
#define LED   (1u << 5)
#define COUNT (1u << 0)
#define FAULT (1u << 1)

static volatile uint32_t ms, presses;
static uint32_t level = 1, n = 10;              /* the COUNT button, debounced: 10 ms of the same level */
void SysTick_Handler(void) {
    ms++;
    if (GPIOA->IDR & COUNT) { if (n < 10) n++; } else if (n > 0) n--;
    if (n == 0 && level) { level = 0; presses++; } else if (n == 10) level = 1;
}

static void putc_(char c) { while (!(USART1->SR & 0x80)); USART1->DR = c; }
static void puts_(const char *s) { while (*s) putc_(*s++); }
static void put_uint(uint32_t v) { char b[10]; int k = 0; do { b[k++] = '0' + v % 10; v /= 10; } while (v); while (k) putc_(b[--k]); }

int main(void) {
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_USART1EN;
    gpio_cfg(GPIOA, 5, GPIO_OUT_PP_2MHZ);
    gpio_cfg(GPIOA, 0, GPIO_IN_PULL); gpio_cfg(GPIOA, 1, GPIO_IN_PULL); GPIOA->BSRR = COUNT | FAULT;   /* pull-ups */
    gpio_cfg(GPIOA, 9, GPIO_AF_PP_2MHZ); USART1->BRR = 69; USART1->CR1 = (1u << 13) | (1u << 3);
    SysTick->LOAD = 8000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;
    uint32_t count = 0;                         /* TODO 2: keep the count in BKP->DR1 instead */

    /* TODO 1: open the backup domain. Read RCC->CSR and clear its flags: power-on? clear DR1 and DR2.
               IWDGRSTF? DR2 + 1 and print the recovery line, else "power-on" */
    puts_("power-on\r\n");
    puts_("count "); put_uint(count); puts_("\r\n");

    /* TODO 3: start the IWDG: 0.5 s, then a first reload */

    uint32_t seen = 0, next = 250;
    for (;;) {
        if (ms >= next) { next += 250; GPIOA->ODR ^= LED; }
        if (presses != seen) {
            seen = presses;
            count++;
            puts_("count "); put_uint(count); puts_("\r\n");
        }
        if (!(GPIOA->IDR & FAULT)) { puts_("fault: hanging\r\n"); for (;;) { } }   /* the bug */
        /* TODO 4: reload the watchdog */
    }
}
```

### Line by line

1. SysTick counts milliseconds and debounces the COUNT button (10 ms of the same level), counting presses in `presses`.
2. `main` sets up the LED, the two buttons with pull-ups, the USART and SysTick.
3. TODO 1 opens the backup domain and handles the reset cause; TODO 2 moves the count into BKP->DR1.
4. TODO 3 starts the watchdog; TODO 4 reloads it at the end of each pass of the main loop.
5. The loop toggles the heartbeat, prints the count after each press, and hangs for ever when FAULT is pressed: the bug the watchdog must catch.

## Try it

[Open in simulator](/simulator/?problem=bp-13-7)

### Step by step

1. Open the module test and read the task, the steps and the hints.
2. Write TODO 1 and 2 first and test by hand: press COUNT a few times; the count works as before.
3. Add TODO 3 and 4. Press FAULT: half a second later the program restarts and reports the recovery.
4. Press **Check my work**.

### Extensions

- **Three strikes.** After three watchdog resets within a minute, start in a "safe mode" that disables the FAULT button and prints a warning.
- **Log the time.** With the RTC (lesson 13.2), store the time of the last recovery in two backup registers.
- **A hardware watchdog.** Read about the WDG_SW option byte: the IWDG then starts by itself at reset, even before `main`.

## Mistakes the simulator catches

- **No watchdog.** "The program hung at 1.5 s and nothing reset it: start the IWDG (KR = 0xCCCC). If it is started, something still reloads it: reload only in the main loop, never in an interrupt handler."
- **The reload in SysTick.** The same message: the interrupt keeps feeding the watchdog during the hang.
- **The wrong time-out.** "The IWDG times out after ... s: for 0.5 s use PR = 3 (divide by 32) and RLR = 624."
- **The count in RAM.** "After the reset the count is 0 instead of 2: keep it in BKP->DR1, which survives the reset (a RAM variable starts again from 0). Writing it needs PWR->CR bit 8 (DBP)."
- **Flags not checked.** "After the watchdog reset the program says power-on: check RCC->CSR bit 29 (IWDGRSTF) and print the recovery line."

## Check yourself

1. Why must the reset flags be cleared after reading them?
2. Why is the count lost after the reset if it stays in a RAM variable?
3. Why would a reload in `SysTick_Handler` defeat the watchdog here?
4. What must the program do after a power-on that it must not do after a watchdog reset?
5. Why must the IWDG be started again after the watchdog reset?
6. With the LSI at 30 kHz, how long is the time-out set here, and is the main loop still safe?

### Answers

1. Otherwise they accumulate: a later start would still see the old IWDGRSTF and report a rescue that did not happen.
2. The start-up code clears (or re-initialises) every RAM variable before `main`; only the backup domain keeps its contents.
3. SysTick keeps interrupting the endless loop of the fault, so the reload would continue while the main loop is stuck.
4. Clear the stored count and the reset counter (DR1 and DR2).
5. A reset stops the IWDG (in software mode); without starting it again, the next hang would not be caught.
6. 32 × 625 / 30 000 = 0.67 s (PR = 3 divides by 32). The loop reloads thousands of times a second, so it is safe; the hang is just caught a little later.
