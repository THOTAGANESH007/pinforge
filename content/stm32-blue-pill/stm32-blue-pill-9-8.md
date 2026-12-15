---
id: stm32-blue-pill-9-8
course: stm32-blue-pill
status: published
writer: PinForge team
circuit: led PA5 green
starter: yes
test: run 20ms; expect serial "command line ready\r\n> "; expect low PA5
tested: 2026-12-15
seo_title: STM32 Blue Pill Module 9 test: a serial command line on USART1 with a receive interrupt, ring buffer, echo, backspace and line-length checks
description: The Module 9 test. Build a small command line on USART1 at 115200 baud that controls the LED on PA5: a banner and a prompt, characters received by the RXNE interrupt into a ring buffer, echo, Backspace that also erases on the screen, Enter to run "led on", "led off", "status" and "help", a clear message for unknown commands, and overlong lines refused without overflowing the buffer.
---
# Module test: a command line

## What you will build

A tiny shell for the Blue Pill. You type commands in the Serial Monitor; the board answers and switches its LED:

```text
command line ready
> led on
LED is on
> led off
LED is off
> blink
unknown command: blink
> status
LED is off
> help
commands: led on, led off, status, help
>
```

Almost every serious embedded product has something like it, hidden on a debug connector: a way for a developer or a service technician to ask the device questions and give it orders over a serial port.

This test brings the whole module together: the frame and the baud rate (9.1, 9.2), the flags (9.3), the receive interrupt and the ring buffer (9.4), and careful text handling. The checks type at the program while it runs, including a Backspace and a 40-character line, and judge every reply.

### What you will learn

- How to split the work between an interrupt (receive, fast, tiny) and the main loop (echo, edit, run).
- How a terminal shows text: echo, carriage return and line feed, and erasing with "\b \b".
- How to parse a fixed set of commands safely, with a length limit.
- How to refuse bad input without overflowing a buffer.

### Before you start

All of Module 9, especially lesson 9.4. Lesson 1.3 for the LED on PA5.

## In simple words

> The interrupt is the doorman: it takes each character from the USART and puts it on a shelf, nothing more. The main loop is the clerk: it picks characters off the shelf, writes them on a form (and shows you), crosses out when you press Backspace, and when you press Enter, it reads the form and does what it says.

The program never waits for a character to arrive: if the shelf is empty, the loop simply goes round again. And the form has room for 32 characters. If you type more, the clerk does not write on the desk next to it: it notes "too long", ignores the rest, and says so when you press Enter.

### Words to know

| Word | Meaning |
|---|---|
| Echo | Sending each received character back, so the user sees what they type |
| Prompt | The "> " that says "ready for a command" |
| Line buffer | The array that holds the command being typed |
| Backspace | 0x08 (or 0x7F, "DEL", from many terminals): remove the last character |
| "\b \b" | Back one place, print a space over the character, back again: erases it on screen |
| Parsing | Comparing the finished line with the known commands |

## How it works

### The plan

```flow
@caption Who does what: the interrupt only stores, the main loop does everything else
irq[USART1_IRQHandler\nwhile RXNE: DR -> rx ring] -> ring[rx[64], rx_in, rx_out]
ring -> loop{main loop:\na character?}
loop -> echo[ordinary: store in line,\necho it]
loop -> bs[Backspace: len - 1,\nsend b space b]
loop -> enter[Enter: new line,\nrun or refuse,\nprint the prompt]
```

### The receive side

The starter already has the ring (`rx[64]`, `rx_in`, `rx_out`) and the USART at 115 200 baud. TODO 1 switches on RXNEIE (CR1 bit 5) and the NVIC line (USART1_IRQn = 37). TODO 2 writes the handler: **while** RXNE is set, read DR and store the byte at `rx_in`, moving `rx_in` on, unless the ring is full. The handler does nothing else: no echo, no printing, so it is short and can never miss the next byte.

The starter's ring uses the "one empty place" style: `next = (rx_in + 1) % 64; if (next != rx_out) store`. It holds 63 bytes. Lesson 9.4's free-running counters are an equally good choice; what matters is that only the handler moves `rx_in` and only the main loop moves `rx_out`.

### The main loop

| Character | Action |
|---|---|
| `\r` or `\n` | print `\r\n`; if the line was too long print "line too long", else if it is not empty run it; reset; print "> " |
| 0x08 or 0x7F | if the line is not empty: remove its last character and send "\b \b" |
| anything else | if there is room (fewer than 32): store and echo it; else set the "too long" flag and drop it |

The terminal in the Serial Monitor sends Enter as `\r`. Some terminals send `\r\n`; with the rule above, the `\n` gives one extra empty prompt, which is harmless. (A neater version remembers the last character and ignores a `\n` that follows a `\r`.)

### Running a command

Compare the line with each command, **including its length**: "led" must not match "led on", and "led onx" must not match either. A small helper `is(line, len, "led on")` that checks every character and that both end together does it. Then:

| Line | Action | Reply |
|---|---|---|
| `led on` | PA5 high (BSRR) | `LED is on` |
| `led off` | PA5 low (BRR) | `LED is off` |
| `status` | read PA5's ODR bit | `LED is on` or `LED is off` |
| `help` | none | `commands: led on, led off, status, help` |
| anything else | none | `unknown command: ` and the line |

Every reply ends with `\r\n`, and then the prompt `> ` is printed.

### What the checks measure

The checker types these lines at the times shown and reads everything the program sends:

| Time | Typed | Expected |
|---|---|---|
| start | nothing | "command line ready", new line, "> " |
| 0.3 s | `led on` | echo, "LED is on", PA5 high |
| 0.6 s | `led off` | echo, "LED is off", PA5 low |
| 0.9 s | `lex`, Backspace, `d on` | "lex\b \bd on" on screen, the LED on |
| 1.2 s | `blink` | "unknown command: blink" |
| 1.5 s | `status` | "LED is on" |
| 1.8 s | 40 × `a` | "line too long", the program still working |
| 2.1 s | `help` | the command list |

It also checks the registers: RXNEIE in CR1 and USART1_IRQn in the NVIC. A program that polls the USART fails, even if its text is right.

## The registers, explained

### USART1_CR1 for this test

```bits
USART1_CR1
13 UE = 1 USART on
5 RXNEIE = 1 interrupt for each received byte (TODO 1)
3 TE = 1 transmitter on
2 RE = 1 receiver on
```

### The rest

| Register | Value | Meaning |
|---|---|---|
| USART1_BRR | 69 | 115 200 baud at 8 MHz |
| NVIC ISER1 bit 5 | 1 | USART1_IRQn = 37 (TODO 1) |
| USART1_SR bit 5 | RXNE | a byte waits in DR; reading DR clears it |
| GPIOA PA5 | output push-pull | the LED |
| GPIOA_BSRR / BRR | 1 << 5 | LED on / off |
| GPIOA_ODR bit 5 | 0 or 1 | the LED's state for "status" |

## The code

This is the starter. Fill in the three TODOs.

```c
#include <stdint.h>
#include "stm32f1.h"

/* A command line over USART1 (PA9 TX, PA10 RX), 115200 baud, 8N1. LED on PA5. 8 MHz HSI. */
#define LED (1u << 5)

static volatile char rx[64];
static volatile uint32_t rx_in, rx_out;
/* TODO 2: void USART1_IRQHandler(void) { while SR bit 5 (RXNE) is set: put DR into rx[rx_in], move rx_in on } */

static void putc_(char c) { while (!(USART1->SR & 0x80)); USART1->DR = c; }
static void puts_(const char *s) { while (*s) putc_(*s++); }

int main(void) {
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_USART1EN;
    gpio_cfg(GPIOA, 5, GPIO_OUT_PP_2MHZ);
    gpio_cfg(GPIOA, 9, GPIO_AF_PP_2MHZ);                 /* TX; RX (PA10) is a floating input after reset */
    USART1->BRR = 69;                                    /* 8 MHz / 115200 */
    USART1->CR1 = (1u << 13) | (1u << 3) | (1u << 2);    /* UE, TE, RE */
    /* TODO 1: the receive interrupt: CR1 bit 5 (RXNEIE) and the NVIC */
    puts_("command line ready\r\n> ");

    for (;;) {
        /* TODO 3: take characters from rx[]: echo, Backspace, Enter runs the line, then "> " again */
    }
}
```

### Line by line

1. `rx[64]`, `rx_in` and `rx_out` are the ring, all `volatile` because the handler and the main loop share them.
2. TODO 2 is the handler: a `while (USART1->SR & (1u << 5))` loop that moves bytes from DR into the ring.
3. `putc_()` and `puts_()` send by polling TXE: fine for the short replies of a command line.
4. `main` sets up PA5, PA9 and USART1 at 115 200 baud, then TODO 1 adds RXNEIE and the NVIC.
5. TODO 3 is the main loop of the table above, with a `char line[32]`, a length and a "too long" flag.

## Try it

[Open in simulator](/simulator/?problem=bp-9-8)

### Step by step

1. Open the module test and read the task, the steps and the hints.
2. Write TODO 1 and 2 first, and in TODO 3 only an echo: build, run, type. If what you type comes back, receiving works.
3. Add Enter, then the commands, then Backspace, then the length limit, testing each in the Serial Monitor.
4. Press **Check my work**. Read the first failing check's message: each points at one part of the plan.

### Extensions

- **`led toggle`** and **`blink <n>`**: a command with an argument (parse the number after the space).
- **History**: keep the previous line and bring it back with a key (the Serial Monitor can send any character you choose).
- **Case-insensitive** commands: compare in lower case.
- **Move the replies to the TX ring and TXE interrupt** of lesson 9.4, so the main loop never waits on the USART.

## Mistakes the simulator catches

- **Polling instead of the interrupt.** "USART1 CR1 bit 5 (RXNEIE) is 0: enable the receive interrupt."
- **The NVIC line forgotten.** "USART1_IRQn (37) is not enabled in the NVIC." Nothing typed ever arrives.
- **No echo.** "\"led on\" was typed but not echoed: send each character back as it comes."
- **Backspace removes the character from the line but not from the screen.** "The LED is right, but the screen still shows the x: send \"\\b \\b\" for a Backspace."
- **Overlong lines cut and run.** "A 40-character line was cut and run as a command: refuse it with \"line too long\"."
- **Writing past the 32-byte line.** Without a length check, the 40 characters run over the end of `line` and into whatever lies after it (other variables, or the stack): the program may still look fine for a while, then crash or misbehave. The check expects "line too long".

## Check yourself

1. Why does the handler use `while` and not `if` for RXNE?
2. Why is the echo done in the main loop and not in the handler?
3. What does the terminal show for "lex", Backspace, "d on" if the program sends only "\b" for Backspace?
4. Why must the command comparison check that both strings end together?
5. The ring has 64 places and the user pastes 100 characters at once while the main loop is printing a long reply. What happens?
6. Why set a "too long" flag instead of running the first 32 characters?

### Answers

1. On the STM32F103 only one byte can wait in DR, so `if` would work too. `while` costs nothing and is the right habit: on a UART with a receive FIFO, such as the LPC1768's 16-byte one, several bytes can be waiting and all must be taken.
2. Sending waits for TXE; waiting inside the handler would delay the next receive interrupt and could lose characters. The handler must stay short.
3. In most terminals "\b" only moves the cursor back: the "d" then overwrites the x and the line looks right. But until the next key arrives (or if Backspace is the last key), the x is still visible. "\b \b" erases it at once, and it is what the check expects.
4. Otherwise "led" (a prefix) or "led onx" (longer) would be taken for "led on".
5. Bytes that find the ring full are dropped (the handler does not store them); the program keeps working, but the pasted line is incomplete.
6. A cut command could be dangerous ("led on" from "led onboard reset", say): it is safer to refuse the whole line and say why.
