---
id: embedded-c-0-7
course: embedded-c
status: published
writer: PinForge team
circuit: led P1.18 green
test: run 100ms; expect uart0 "sending: SOS"; expect uart0 "S ..."; expect high P1.18; run 150ms; expect low P1.18; run 1050ms; expect uart0 "O ---"; expect high P1.18; run 450ms; expect low P1.18; mark; run 1800ms; expect uart0 "S ..."; expect toggles P1.18 = 6; run 1850ms; expect uart0 "sending: SOS"
tested: 2026-12-22
seo_title: C lab for beginners - Morse code on an LED with arrays, strings, loops and functions
description: The lab that ends C from zero. Flash any message in Morse code on an LED of an LPC1768 - a table of codes for A to Z, a loop over the message, characters turned into table rows, dots and dashes timed to the international rules, and the code printed as it is sent.
---
# Lab: Morse code on an LED

## What you will build

A program that flashes a message in Morse code on the green LED and prints each letter's code as it sends it:

```text
sending: SOS
S ...
O ---
S ...
sending: SOS
```

Short flashes are dots, long flashes are dashes. Change the message to your own name, and the LED spells it. This lab uses everything from Module 0: variables, decisions, loops, functions, arrays and strings.

### What you will learn

- How to keep a table of text in a two-dimensional array.
- How to turn a letter into a table row with character arithmetic.
- How to break a job into small functions that call each other.
- How to follow timing rules exactly with a loop and a pause.
- How to handle unexpected input (spaces, small letters, other symbols).

### Before you start

Lessons 0.1 to 0.6. This is the module's practical: try to write it yourself first.

## In simple words

> Morse code gives every letter a short pattern of dots and dashes. The program looks up each letter of the message in a table, then flashes its pattern: a short flash for a dot, a long one for a dash, with set pauses in between.

Before radio could carry voices, ships and railways sent messages this way, by tapping a key that switched a current on and off. SOS, three dots, three dashes and three dots, is the famous distress call because it is easy to send and hard to mistake.

### Words to know

| Word | Meaning |
|---|---|
| Unit | The length of one dot: 150 ms here. Everything else is a number of units |
| Dot, dash | A flash of 1 unit, a flash of 3 units |
| Two-dimensional array | An array of rows, each one itself an array |
| Lookup table | An array you read by position instead of calculating |

## How it works

### The timing rules

International Morse timing is measured in units:

| Part | Length |
|---|---|
| Dot | LED on for 1 unit |
| Dash | LED on for 3 units |
| Gap inside a letter | LED off for 1 unit |
| Gap between letters | LED off for 3 units |
| Gap between words | LED off for 7 units |

```wave
@caption SOS on the LED: each step is one unit, 150 ms. Dots are 1 unit on, dashes 3; letters are 3 units apart
LED P1.18: 101010001110111011100010101
```

Read the pattern from left to right: the three short pulses are S, the three long ones O, then S again. Every pause inside a letter is 1 unit, and the pauses between letters are 3.

### The table

```c
const char codes[26][5] = {
    ".-",   "-...", "-.-.", "-..",  ".",  ...  "--.."
};
```

This is an array of 26 rows, one per letter from A to Z. Each row is a small string of up to 4 symbols plus its `'\0'`, so 5 characters. `codes[0]` is `".-"`, the code for A. `const` means the table never changes, so the compiler can leave it in flash memory (lesson 3.4).

### From a letter to its row

From lesson 0.6: letters are numbers, and `'A'` to `'Z'` follow each other. So `c - 'A'` is 0 for A, 1 for B and 18 for S. That number is the row:

```c
int row = c - 'A';          /* 'S' - 'A' = 83 - 65 = 18 */
```

Before that, the program makes small letters into capitals, and skips anything that is not a letter, so a stray `!` cannot make it read outside the table.

### Three functions, each with one job

```flow
@dir right
@caption Who calls whom
m[main: forever] -> s[send_message:\nevery character] -> l[send_letter:\nlook up, print,\nflash each symbol] -> f[flash: on, wait,\noff, wait]
```

| Function | Its job |
|---|---|
| `flash(units)` | One dot or dash, followed by the 1-unit gap |
| `send_letter(c)` | Look up the code, print it, flash each symbol, then add the letter gap |
| `send_message(text)` | Go through the text; a space means a word gap |

Each gap is built from pieces: every flash already ends with 1 unit off, so `send_letter()` adds 2 more for the 3-unit letter gap, and a space adds 4 more on top of that for the 7-unit word gap.

### On a real board

Wire an LED with a 330 Ω resistor to P1.18, or a buzzer through a transistor, and you have a working Morse beacon. Radio amateurs still use Morse today, often at 15 to 25 words a minute, which is a unit of about 50 to 80 ms.

## The registers, explained

The lab uses the helpers from lessons 0.3 and 0.4:

| Helper | Register | Job |
|---|---|---|
| `led_start()` | `FIO1DIR` bit 18 | P1.18 becomes an output |
| `led_on()` / `led_off()` | `FIO1SET` / `FIO1CLR` bit 18 | Light or darken the LED |
| `clock_start()`, `wait_ms()` | `SysTick` | Count milliseconds and wait |
| `print()`, `print_char()` | UART0 | Show what is being sent |

From Module 1 on, you will write code like these helpers yourself, register by register.

## The code

Try to write it yourself first, following the steps in "Try it" below. Then compare with this solution.

```c
#include <stdint.h>
#include "lpc17xx.h"

/* ==== helpers: ready-made for this module; Module 1 explains how they work ==== */
static void serial_start(void) {
    LPC_PINCON->PINSEL0 = (LPC_PINCON->PINSEL0 & ~(0xFu << 4)) | (1u << 4) | (1u << 6);
    LPC_UART0->LCR = LCR_DLAB | 3; LPC_UART0->DLL = 6; LPC_UART0->DLM = 0;
    LPC_UART0->FDR = (12u << 4) | 1; LPC_UART0->LCR = 3; LPC_UART0->FCR = 7;
}
static void print_char(char c) { while (!(LPC_UART0->LSR & LSR_THRE)); LPC_UART0->THR = c; }
static void print(const char *s) { while (*s) print_char(*s++); }
static void led_start(void) { LPC_GPIO1->FIODIR |= 1u << 18; }
static void led_on(void)    { LPC_GPIO1->FIOSET = 1u << 18; }
static void led_off(void)   { LPC_GPIO1->FIOCLR = 1u << 18; }
static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }
static void clock_start(void) { SysTick->LOAD = 4000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7; }
static void wait_ms(uint32_t n) { uint32_t t = ms; while (ms - t < n) { } }
/* ==== your program ==== */

int unit_ms = 150;                             /* the length of one dot */

const char codes[26][5] = {                    /* Morse for A to Z: up to 4 symbols plus '\0' */
    ".-",   "-...", "-.-.", "-..",  ".",    "..-.", "--.",  "....", "..",   ".---",
    "-.-",  ".-..", "--",   "-.",   "---",  ".--.", "--.-", ".-.",  "...",  "-",
    "..-",  "...-", ".--",  "-..-", "-.--", "--.."
};

void flash(int units) {                        /* a dot (1) or a dash (3), then a 1-unit gap */
    led_on();
    wait_ms(units * unit_ms);
    led_off();
    wait_ms(unit_ms);
}

void send_letter(char c) {
    if (c >= 'a' && c <= 'z') {                /* small letters are sent as capitals */
        c = c - 'a' + 'A';
    }
    if (c < 'A' || c > 'Z') {                  /* not a letter: skip it */
        return;
    }
    int row = c - 'A';                         /* 'A' is row 0, 'B' row 1 ... */
    print_char(c); print(" "); print(codes[row]); print("\r\n");

    for (int i = 0; codes[row][i] != '\0'; i++) {
        if (codes[row][i] == '.') {
            flash(1);
        } else {
            flash(3);
        }
    }
    wait_ms(2 * unit_ms);                      /* 1 + 2 = 3 units between letters */
}

void send_message(char text[]) {
    for (int i = 0; text[i] != '\0'; i++) {
        if (text[i] == ' ') {
            wait_ms(4 * unit_ms);              /* 3 + 4 = 7 units between words */
        } else {
            send_letter(text[i]);
        }
    }
}

int main(void) {
    serial_start();
    led_start();
    clock_start();

    char message[] = "SOS";

    while (1) {
        print("sending: "); print(message); print("\r\n");
        send_message(message);
        wait_ms(4 * unit_ms);                  /* a word gap before it starts again */
    }
}
```

### Line by line

1. `unit_ms` sets the speed; every pause is a number of units, so changing it speeds everything up or slows it down together.
2. `codes` is the lookup table: 26 rows of up to 4 symbols.
3. `flash()` does one dot or dash and the gap after it.
4. `send_letter()` cleans up the character, finds its row, prints the code and flashes it.
5. `send_message()` walks along the string until its `'\0'`, treating spaces as word gaps.
6. `main()` sends the message again and again, with a word gap in between.

## Try it

[Open in simulator](/simulator/?lesson=embedded-c-0-7)

### Your task, step by step

1. Start with `flash()` only: call `flash(1)` three times and `flash(3)` three times in `main()`, and watch the LED.
2. Add the `codes` table and `send_letter()`. Send `'S'`, then `'O'`.
3. Add `send_message()` and send `"SOS"`.
4. Change the message to your name, in small letters. It should still work.
5. **Signals ▾ > Logic Analyzer** on P1.18: measure a dot (150 ms), a dash (450 ms) and the gap between letters (450 ms).

### Experiments

- **Faster.** Set `unit_ms` to 60. That is about 20 words a minute, the speed of an experienced operator.
- **Digits.** Add the codes for 0 to 9 (0 is `-----`, 1 is `.----`, up to 9, `----.`) in a second table, and look them up with `c - '0'`.
- **Count the time.** Write a function that works out how many units a message takes, without flashing it, and print the answer before sending.

## Mistakes the simulator catches

- **Wrong letters.** What you see: the LED sends a different letter than the one printed. Why: the row was worked out as `c - 'a'` for a capital, or the table has a typo. Fix: check the row number for A (0) and Z (25).
- **Letters that run together.** What you see: SOS looks like one long letter on the analyzer. Why: the extra letter gap is missing. Fix: `wait_ms(2 * unit_ms)` after each letter.
- **A crash on a symbol.** What you see: random flashes after a `!` or a digit in the message. Why: `c - 'A'` gave a row outside 0 to 25, and C does not check. Fix: skip anything that is not a letter, before using it as an index.

## Check yourself

1. Which row of `codes` holds the letter E, and what is its code?
2. Why does each row have 5 characters when no code is longer than 4 symbols?
3. How long, in units, is the letter O followed by a letter gap?
4. Why does `send_letter()` check the character before using it as an index?
5. What single change makes the whole message twice as fast?

### Answers

1. Row 4 (`'E' - 'A'`), and its code is `.`, a single dot.
2. Every string needs one more character for its `'\0'`.
3. 14 units: three dashes of 3 with a 1-unit gap after each (12), plus 2 more for the 3-unit letter gap.
4. Anything outside A to Z would give a row outside the table, and C would read memory that is not part of it.
5. Halve `unit_ms`, to 75.
