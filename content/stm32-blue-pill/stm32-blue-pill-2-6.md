---
id: stm32-blue-pill-2-6
course: stm32-blue-pill
status: published
writer: PinForge team
circuit: btn PA0
starter: yes
test: run 50ms; expect input PA0
tested: 2026-12-15
seo_title: STM32 Blue Pill Module 2 test: count button presses, each one once
description: The Module 2 test. A bouncing button on PA0, a count printed over the serial port after each press. Plan it, write it from the starter, and pass the automatic checks in PinForge's problem mode.
---
# Module test: count button presses

## What you will build

A press counter that reports over the serial port. Each press of the button on PA0 adds one to a count, and the program prints the new count, one line per press:

```text
presses = 1
presses = 2
presses = 3
```

The button bounces like a real one: a single press gives several quick edges, and a release gives a few more. Your program must count every press **exactly once**, and print its line soon after the press (within about 60 ms).

This is the Module 2 test. It runs in PinForge's **problem mode**: you write the code, press **Check my work**, and the simulator runs your program against a scripted set of presses and checks the result. Pass every check and the lesson is marked done.

### What you will learn

- How to turn a task description into a plan before writing code.
- How to combine a pull-up input, debouncing and an event counter.
- How to read the checks' messages and fix what they point at.
- How the serial port prints text (the starter does it for you; Module 9 explains it).

### Before you start

Lessons 2.1 to 2.3. Lesson 2.5 helps too.

## In simple words

> Count presses, not edges.

The difficulty is entirely in the word "once". A program that adds one every time PA0 goes from 1 to 0 will add two or three per press, because of the bounce. You have two good tools from lesson 2.3:

- **Wait and check again**: when PA0 reads 0, wait 20 ms; if it still reads 0, it is a real press. Count it, print it, then wait until the button is released, and 20 ms more for the release bounce.
- **A sampling counter** in SysTick, which turns the pin into a clean level, and a press event when the level becomes "pressed".

Either passes. The starter's comments describe the first, which fits in a few lines.

### Words to know

| Word | Meaning |
|---|---|
| Problem mode | PinForge's lab mode: the task on the left, automatic checks below it |
| Check my work | Builds your code and runs it against the test script |
| Starter | The code you begin from: the parts that are not the point of the test are already written |
| Serial Monitor | The panel that shows what the program prints |

## How it works

### What the checks do

When you press **Check my work**, the simulator builds your code, runs it for 1.4 simulated seconds with no one watching, and presses the button three times, at about 0.2 s, 0.5 s and 0.8 s, each press with real bounce. Then it checks:

| Check | It looks at |
|---|---|
| The serial port runs at 115200 baud | the starter's serial set-up (do not change it) |
| PA0 is an input with its pull-up | PA0's nibble is 0x8 and its ODR bit is 1 |
| Three presses print 1, 2 and 3 | exactly three lines, "presses = 1" to "presses = 3" |
| Each line comes soon after its press | each line ends within about 60 ms of its press |

If a check fails, its message says what it saw and usually what to change: for example, "6 lines for 3 presses: each bounce is counted".

### What the test's button does

The checks use a scripted button with a bounce like a small real one. On each press, PA0 goes LOW for 0.4 ms, back HIGH for 0.3 ms, then LOW for the rest of the press. On each release it goes HIGH for 0.5 ms, LOW again for 0.3 ms, then HIGH. So a program that counts edges sees two falling edges per press and one more per release: three presses could print up to six lines.

The presses last 100 ms, 100 ms and 300 ms. A program that waits 20 ms to confirm a press, then waits for the release and 20 ms more, sees each press once, whatever its length. The same program on a real board copes with longer bounces too, up to the 20 ms it waits.

### Plan it on paper

```flow
@dir down
@caption The plan in the starter's comments: wait and check again, then wait for the release
loop(main loop) -> low{PA0 reads 0?}
low -> loop : no
low -> w1[wait 20 ms] : yes
w1 -> still{still 0?}
still -> loop : no: it was a bounce or noise
still -> count[count + 1, print the line] : yes
count -> rel[wait until PA0 reads 1] -> w2[wait 20 ms] -> loop
```

### The timing budget

The press must be printed within about 60 ms. The plan above spends 20 ms confirming the press, then about 1.2 ms sending "presses = 1" and the line end at 115200 baud (13 characters × about 87 µs). Plenty of room. A debounce of 100 ms would not fit; 10 to 20 ms does.

### The serial port, briefly

The starter sets up USART1 at 115200 baud on PA9 and gives you three functions: `uart_putc()` sends one character, `uart_puts()` a string, `uart_num()` a number in decimal. Printing one line is:

```c
uart_puts("presses = "); uart_num(count); uart_puts("\r\n");
```

`\r\n` is the usual line end for serial terminals: carriage return, then new line. Module 9 explains how the USART works.

## The registers, explained

| Pin | Setting | How |
|---|---|---|
| PA0 | input with pull-up | `gpio_cfg(GPIOA, 0, GPIO_IN_PULL);` and `GPIOA->BSRR = 1u << 0;` |
| PA9 | USART1 TX, alternate function push-pull | in the starter |

Reading the button: `GPIOA->IDR & (1u << 0)`, which is 0 while pressed.

Port A's clock is switched on inside the starter's `uart_init()` (the USART's pins are on port A too), so you do not need another RCC line for PA0, as long as `uart_init()` runs first.

## The code

This is the starter. Fill in the two TODOs.

```c
#include <stdint.h>
#include "stm32f1.h"

/* Button on PA0 (to GND). Serial on USART1 (PA9 TX, PA10 RX), 115200 baud at 8 MHz. */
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
    /* TODO 1: PA0 input with its pull-up */
    for (;;) {
        /* TODO 2: when the button reads 0, wait 20 ms and look again; if still 0: add one to a count,
           print "presses = <n>" and \r\n, wait for the release, then wait 20 ms more */
    }
}
```

### Line by line

1. SysTick, `delay_ms()` and the serial functions are ready to use.
2. TODO 1: one `gpio_cfg()` line and one BSRR line.
3. TODO 2: the plan above, about ten lines. You need a counter variable; a `uint32_t` declared before the loop is fine.

## Try it

[Open in simulator](/simulator/?problem=bp-2-6)

### Step by step

1. Open the lab. The task is on the left, the checks under it, the starter in the editor.
2. Write TODO 1 and press **Check my work**: the pull-up check passes, the others still fail.
3. Write TODO 2 and check again. Read every failing message before changing code.
4. When all checks pass, the solution opens in the **Solution** tab. Compare it with yours: there is more than one good answer.

### Extensions

- Rewrite it with lesson 2.3's sampling counter, so the main loop never waits.
- Print `long press` when the button is held for more than a second.

## Mistakes the simulator catches

- **Counting edges.** The check says: "N lines for 3 presses: each bounce is counted". Fix: wait 20 ms and check again before counting.
- **No pull-up.** The check says PA0 has a pull-down (ODR bit 0 is 0) or is floating. Fix: nibble 0x8 and ODR bit 0 = 1.
- **Counting the release bounce.** You see 4 to 6 lines. Why: after counting, the program does not wait for a stable release, so the release's bounce looks like a new press. Fix: wait for PA0 to read 1, then 20 ms more.
- **Printing too late.** The check says a line came too long after its press. Why: a long debounce or a slow print. Fix: 10 to 20 ms of debounce.

## Check yourself

1. Why does the first check look at the baud rate, when the task is about a button?
2. What does the program print for the second press?
3. How long does it take to send "presses = 12" and its line end at 115200 baud?
4. Why must the program wait for the release before looking for the next press?
5. Which two lines make PA0 an input with its pull-up?
6. Port A's clock is not enabled in `main()`. Why does PA0 still work?

### Answers

1. A wrong baud rate would make every printed line unreadable, so it is checked first; the starter's serial code must stay as it is.
2. `presses = 2`, then a line end.
3. 14 characters (the 12 of the text plus the two line-end characters), about 87 µs each: about 1.2 ms.
4. Otherwise a held button reads 0 again on the next pass and is counted again, and the release bounce adds more.
5. `gpio_cfg(GPIOA, 0, GPIO_IN_PULL);` and `GPIOA->BSRR = 1u << 0;`
6. `uart_init()` switches on port A's clock, because USART1's TX pin is PA9 on port A.
