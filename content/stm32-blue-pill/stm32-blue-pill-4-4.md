---
id: stm32-blue-pill-4-4
course: stm32-blue-pill
status: published
writer: PinForge team
circuit: led PA5 green
starter: yes
test: run 50ms; expect input PA5
tested: 2026-12-15
seo_title: STM32 Blue Pill lab: a millisecond clock with SysTick that prints the time
description: Lab for Module 4. Make SysTick interrupt every millisecond, count in SysTick_Handler, flip an LED every 500 ms and print "ms = 1000", "ms = 2000" over the serial port exactly on time. Plan it, write it from the starter, and pass the automatic checks in PinForge's problem mode.
---
# Lab: a millisecond clock

## What you will build

A program that keeps time and proves it. SysTick interrupts every millisecond and a counter, `ms`, goes up by one each time. From that one counter the main loop does two jobs:

1. It flips an LED on **PA5** every 500 ms: on for half a second, off for half a second.
2. Every second it prints the time over the serial port, one line each:

```text
ms = 1000
ms = 2000
ms = 3000
```

The lines must come out on time: `ms = 1000` exactly one second after start-up, `ms = 2000` one second later, and so on. The checks measure that against the simulator's own clock, so a counter that runs fast or slow is caught.

This lab runs in PinForge's **problem mode**: the task and its checks on the left, the starter in the editor. You fill in three TODOs, press **Check my work**, and the simulator runs your program and checks it. Pass all checks and the lab is marked done.

### What you will learn

- How to write a whole SysTick time base from memory: LOAD, VAL, CTRL, the handler.
- How to run two jobs at different rates from one counter, with no delay loop.
- How to keep both jobs on time (no drift) by moving their due times, not resetting them.
- Why printing belongs in the main loop and not in the interrupt.
- How an automatic check measures time, and what its messages mean.

### Before you start

Lessons 4.1 (SysTick) and 4.2 (delays that do not drift).

## In simple words

> One clock, two alarms. The clock ticks every millisecond in the interrupt. The main loop keeps looking at it, and rings each alarm when its time has come, then sets it again for its next time.

The interrupt does one tiny thing: `ms++`. Everything else happens in the main loop, which runs round and round thousands of times a millisecond. Each pass it asks two questions:

- "Has `ms` reached the LED's next time?" If yes: flip the LED, and set the next time 500 ms later.
- "Has `ms` reached the next printing time?" If yes: print it, and set the next time 1 000 ms later.

That is lesson 4.2's timetable twice. Each alarm is moved forward by its period from where it **was due**, never from "now", so neither job drifts.

### Words to know

| Word | Meaning |
|---|---|
| Time base | The `ms` counter the whole program reads |
| Due time | `led_at`, `print_at`: when each job should run next |
| Problem mode | PinForge's mode with a task, a starter and automatic checks |
| Check | One automatic test of your running program |
| Real time | The simulator's own clock, which the checks use |

## How it works

### The plan

```flow
@caption One interrupt, one loop, two jobs
st[SysTick: every 8 000 cycles] -> h[SysTick_Handler:\nms++]
h -> loop{main loop:\nms >= led_at? ms >= print_at?}
loop -> led[flip PA5,\nled_at += 500]
loop -> pr[print "ms = print_at",\nprint_at += 1000]
```

### Step 1: the tick

The lab runs at the chip's reset clock, 8 MHz, so the starter's serial code (set up for 8 MHz) works unchanged.

```formula
@caption The reload for 1 ms at 8 MHz
LOAD = 8 000 000 / 1 000 − 1 = 7 999
```

Three writes: LOAD = 7 999, VAL = 0 (start from a clean count), CTRL = 7 (processor clock, interrupt on, counter on). The handler is one line, and its name must be exactly `SysTick_Handler`.

### Step 2: the LED

PA5 must be an output: `gpio_cfg(GPIOA, 5, GPIO_OUT_PP_2MHZ)`. Port A's clock is already on, because the starter's `uart_init()` needs it for PA9. Then, in the loop:

```c
if (ms - led_at < 0x80000000u) { GPIOA->ODR ^= 1u << 5; led_at += 500; }
```

Or the simpler form `if (ms >= led_at)`, which is fine for a lab that runs for seconds, not for 49 days (lesson 4.1 explains the wrap). Either way: `led_at += 500`, never `led_at = ms + 500`.

### Step 3: the print

The starter has `uart_puts()` for text and `uart_num()` for a number. A line is the text, the number, and `"\r\n"`. Print **`print_at`**, not `ms`: if the loop is a little late, `ms` could already be 1 001, but the line should say the time it was due.

### Why not print in the interrupt

Printing `ms = 1000\r\n` sends 11 characters. At 115 200 baud each takes about 87 µs: almost 1 ms in all. Inside `SysTick_Handler` that would block the next tick, and the clock would lose time. In the main loop it costs nothing: SysTick keeps interrupting during the print and `ms` keeps counting. The rule from lesson 4.2 again: interrupts stay short.

### What the checks measure

| Check | Passes when | Typical message when it fails |
|---|---|---|
| SysTick ticks every 1 ms with its interrupt | CTRL has ENABLE, TICKINT, CLKSOURCE; LOAD = 7 999 | "TICKINT (CTRL bit 1) is off, so SysTick_Handler never runs." |
| PA5 changes every 500 ms | PA5 is an output and its median half period is 500 ms ± 12 ms | "PA5 changes every 1 ms; it should be 500 ms." |
| Prints ms = 1000 and ms = 2000 on time | each line arrives within 20 ms of 1 s and 2 s of real time | "ms = 1000 arrived at 1125 ms of real time: the count runs slow." |

The third check is the interesting one. It does not believe the number in the text; it compares it with the simulator's clock. A LOAD of 8 000 instead of 7 999 would make each tick 0.0125 % long: invisible over two seconds. A LOAD of 9 000 would print `ms = 1000` at 1.125 s, and the check says so.

## The registers, explained

### SysTick (lesson 4.1)

| Register | Write | Why |
|---|---|---|
| LOAD (0xE000 E014) | 7 999 | 8 000 counts at 8 MHz = 1 ms |
| VAL (0xE000 E018) | 0 | start from a fresh count |
| CTRL (0xE000 E010) | 7 | CLKSOURCE, TICKINT, ENABLE |

```bits
SYST_CSR
2 CLKSOURCE = 1 the processor clock (0 would be HCLK / 8: 8 times slower)
1 TICKINT = 1 call SysTick_Handler at 0
0 ENABLE = 1 count
```

### PA5

```bits
GPIOA_CRL
23:20 PA5 = 0010 output, push-pull, 2 MHz
```

USART1 is set up by the starter; its registers are Module 9's subject.

## The code

This is the starter. Fill in the three TODOs.

```c
#include <stdint.h>
#include "stm32f1.h"

/* LED on PA5. Serial on USART1 (PA9 TX, PA10 RX), 115200 baud at 8 MHz. */
static volatile uint32_t ms;
/* TODO 2: void SysTick_Handler(void) that adds 1 to ms */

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
    uart_init();
    /* TODO 1: SysTick every 1 ms with its interrupt, and the LED pin as an output */
    uint32_t led_at = 500, print_at = 1000;
    for (;;) {
        /* TODO 3: flip the LED when ms reaches led_at (then add 500),
           print "ms = <print_at>" and \r\n when ms reaches print_at (then add 1000) */
    }
}
```

### Line by line

1. `ms` is declared for you, `volatile`, as lesson 4.1 requires.
2. TODO 2 is one line: the handler.
3. TODO 1 is four lines: three SysTick writes and one `gpio_cfg()`.
4. `led_at` and `print_at` are the two due times, ready to use.
5. TODO 3 is two `if` blocks of two or three lines each, following the plan above.

## Try it

[Open in simulator](/simulator/?problem=bp-4-4)

### Step by step

1. Open the lab. Read the task and the three checks.
2. Write TODO 1 and TODO 2, and press **Check my work**. The SysTick check passes; the LED and print checks still fail (nothing uses `ms` yet).
3. Write TODO 3 and check again. Read every failing message before changing code: it usually names the number that is wrong.
4. When all checks pass, the solution opens in the **Solution** tab. Compare it with yours.

### Extensions

- Print `hh:mm:ss` instead of milliseconds: 00:00:01, 00:00:02, ... (`ms / 1000` seconds, then `/ 60` and `% 60`).
- Add a second LED that blinks at 3 Hz from its own due time, without disturbing the other two jobs.
- Move the program to 72 MHz with lesson 3.3's `clock_72mhz()`. Two numbers must change: SysTick's LOAD and the serial port's BRR (72 MHz / 115 200 = 625).

## Mistakes the simulator catches

- **CLKSOURCE left at 0.** The check says: "CLKSOURCE (CTRL bit 2) is 0, so SysTick counts slower than the core. Use CTRL = 7." With HCLK / 8 the tick is 8 ms.
- **LOAD = 8000.** The check names the tick length it found and asks for 8000 − 1.
- **A misspelled handler.** Nothing changes `ms`: the LED never flips and nothing prints. The CPU may end up in the default handler (lesson 0.4).
- **`led_at = ms + 500`.** The LED drifts; over two seconds the check may still pass, but your program is wrong for a longer run. Use `+= 500`.
- **Printing `ms` instead of `print_at`.** Usually it prints the same number; when the loop is late it prints 1001. Print the due time.

## Check yourself

1. Why is LOAD 7 999 and not 8 000?
2. What happens to the time base if `SysTick_Handler` prints a line?
3. Why does the program print `print_at` rather than `ms`?
4. How does the third check know the count runs slow?
5. Port A's clock is never enabled in your code. Why does PA5 work?
6. What two numbers change if the program moves to 72 MHz?

### Answers

1. SysTick counts LOAD, ..., 1, 0: LOAD + 1 counts per tick. 8 000 counts at 8 MHz = 1 ms.
2. The handler takes about 1 ms, so it blocks the next tick: the clock loses time, and the main loop hardly runs.
3. `print_at` is the due time, exact by construction; `ms` may be a millisecond past it when the loop gets there.
4. It notes the simulator's time when each line arrives and compares it with 1 s and 2 s.
5. `uart_init()` enables port A for PA9, USART1's TX pin, and that clock serves every pin of port A.
6. SysTick's LOAD (71 999) and USART1's BRR (625).
