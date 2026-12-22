---
id: embedded-c-0-4
course: embedded-c
status: published
writer: PinForge team
circuit: led P1.18 green
test: run 2600ms; expect uart0 "counting: 1 2 3 4 5"; expect uart0 "sum of 1 to 100 = 5050"; expect uart0 "7 times table: 7 14 21 28 35 42 49 56 63 70"; expect uart0 "halving 100: 100 50 25 12 6 3 1"; expect uart0 "first multiple of 7 above 50: 56"; expect uart0 "even numbers to 10: 2 4 6 8 10"; expect uart0 "round and round: 0 1 2 3 0 1 2 3 0 1"; expect uart0 "*\r\n**\r\n***\r\n"; expect uart0 "done"; expect toggles P1.18 >= 10; expect toggles P1.18 <= 11; expect low P1.18
tested: 2026-12-22
seo_title: C loops for beginners - while, for, break, continue and nested loops, blinking an LED
description: Learn loops in C from zero on a real microcontroller - while and for, counting and adding up, loops that stop on a condition, break and continue, a loop inside a loop, counters that go round with %, and blinking an LED a set number of times.
---
# Loops: while and for

## What you will build

A program that repeats things: it counts, adds up the numbers from 1 to 100, prints a times table, draws a small triangle of stars, and finally blinks the green LED exactly five times:

```text
counting: 1 2 3 4 5
sum of 1 to 100 = 5050
7 times table: 7 14 21 28 35 42 49 56 63 70
halving 100: 100 50 25 12 6 3 1
first multiple of 7 above 50: 56
even numbers to 10: 2 4 6 8 10
round and round: 0 1 2 3 0 1 2 3 0 1
*
**
***
blinking 5 times
done
```

Loops are where a computer earns its keep: adding up a hundred numbers takes you one line and the chip a few microseconds.

### What you will learn

- How `while` repeats code as long as a condition stays true.
- How `for` packs the start, the test and the step into one line.
- How to stop a loop early with `break` and skip one round with `continue`.
- How to put a loop inside another loop.
- How `%` makes a counter go round and round.
- Why every embedded program ends in a loop that never stops.

### Before you start

Lessons 0.2 (variables) and 0.3 (conditions).

## In simple words

> A loop runs the same block of code again and again. Before each round it asks a question; as long as the answer is yes, it goes round once more.

Think of climbing stairs: while you are not at the top, take one more step. You do not need to know in advance how many steps there are; you only need to know when to stop.

### Words to know

| Word | Meaning |
|---|---|
| Loop | Code that repeats |
| Iteration | One round of a loop |
| Loop variable | The counter that changes each round, often called `i` or `n` |
| Condition | The question checked before each round |
| Infinite loop | A loop whose condition never becomes false |

## How it works

### while

```c
int i = 1;
while (i <= 5) {
    print(" "); print_int(i);
    i++;
}
```

```flow
@dir down
@caption A while loop
s[i = 1] -> q{i <= 5?} -> b[print i\ni++] : yes
b -> q
q -> e[carry on after the loop] : no
```

Three things make a counting loop work: a **start** (`i = 1`), a **test** (`i <= 5`) and a **step** (`i++`). Forget the step and `i` stays 1 forever: the loop never ends.

### for

Because start, test and step belong together, `for` puts them on one line:

```c
for (int n = 1; n <= 100; n++) {
    sum += n;
}
```

| Part | When it runs | Here |
|---|---|---|
| Start | Once, before the loop | `int n = 1` |
| Test | Before every round | `n <= 100` |
| Step | After every round | `n++` |

Use `for` when you count, and `while` when you wait for something to happen, such as halving a value until it reaches 0. A variable created in the start part, like `n` here, only exists inside the loop.

### Counting from 0

Programmers often count from 0: `for (int b = 0; b < 5; b++)` runs for b = 0, 1, 2, 3 and 4, which is exactly five times. Writing `<` with the number of rounds is a habit worth having; lesson 0.6 shows why it fits arrays perfectly.

### break and continue

| Statement | What it does |
|---|---|
| `break;` | Leaves the loop at once, and the program carries on after it |
| `continue;` | Skips the rest of this round and starts the next one |

The program uses `break` to stop at the first multiple of 7 above 50: once found, there is no point looking further. It uses `continue` to skip odd numbers.

### A loop inside a loop

```c
for (int row = 1; row <= 3; row++) {
    for (int star = 1; star <= row; star++) {
        print("*");
    }
    print("\r\n");
}
```

The inner loop runs completely for every round of the outer one: one star on row 1, two on row 2, three on row 3. Tables, grids and displays are all drawn this way.

### Round and round with %

From lesson 0.2, `%` is the remainder. `(position + 1) % 4` counts 1, 2, 3, then 4 % 4 = 0, so the counter goes back to the start by itself. That is how you step through four LEDs, seven days or sixty seconds, over and over.

### Blinking with a pause

The chip is so fast that an LED switched on and off without a pause would just look dim. The new helper `wait_ms(200)` waits 200 milliseconds:

```c
for (int b = 0; b < 5; b++) {
    led_on();  wait_ms(200);
    led_off(); wait_ms(200);
}
```

Five rounds of 400 ms: the blinking takes two seconds.

### The loop that never ends

A desktop program ends and gives control back to the operating system. A microcontroller has nothing to go back to, so every embedded program ends in an infinite loop. `while (1)` is one way to write it; `for (;;)` is another, used in later modules. Real programs put their main work inside that loop: read the sensors, decide, act, again and again.

## The registers, explained

The new helpers use the Cortex-M3's built-in timer, SysTick:

| Helper | Register | What it does |
|---|---|---|
| `clock_start()` | `SysTick->LOAD` = 3999 | Count 4000 clock cycles: 1 ms at 4 MHz |
| `clock_start()` | `SysTick->CTRL` = 7 | Start the timer, with an interrupt each time it finishes |
| `SysTick_Handler()` | none | Runs every millisecond and adds 1 to `ms` |
| `wait_ms(n)` | none | Waits until `ms` has gone up by `n` |

Module 6 explains interrupts and why `ms` is marked `volatile`.

## The code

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
static void print_int(int n) {
    char digits[11];
    int k = 0;
    unsigned int u = n < 0 ? 0u - (unsigned int)n : (unsigned int)n;
    if (n < 0) print_char('-');
    do { digits[k++] = (char)('0' + u % 10); u /= 10; } while (u);
    while (k > 0) print_char(digits[--k]);
}
static void led_start(void) { LPC_GPIO1->FIODIR |= 1u << 18; }
static void led_on(void)    { LPC_GPIO1->FIOSET = 1u << 18; }
static void led_off(void)   { LPC_GPIO1->FIOCLR = 1u << 18; }
static volatile uint32_t ms;                   /* milliseconds since clock_start() */
void SysTick_Handler(void) { ms++; }
static void clock_start(void) { SysTick->LOAD = 4000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7; }
static void wait_ms(uint32_t n) { uint32_t t = ms; while (ms - t < n) { } }
/* ==== your program ==== */

int main(void) {
    serial_start();
    led_start();
    clock_start();

    /* 1. while: count from 1 to 5 */
    print("counting:");
    int i = 1;
    while (i <= 5) {
        print(" "); print_int(i);
        i++;                                   /* the step: without it, the loop never ends */
    }
    print("\r\n");

    /* 2. for: add up 1 to 100 */
    int sum = 0;
    for (int n = 1; n <= 100; n++) {
        sum += n;
    }
    print("sum of 1 to 100 = "); print_int(sum); print("\r\n");

    /* 3. a times table */
    print("7 times table:");
    for (int n = 1; n <= 10; n++) {
        print(" "); print_int(7 * n);
    }
    print("\r\n");

    /* 4. while, when you do not know how many rounds */
    print("halving 100:");
    int value = 100;
    while (value > 0) {
        print(" "); print_int(value);
        value /= 2;
    }
    print("\r\n");

    /* 5. break: stop at the first one found */
    int found = 0;
    for (int n = 51; n < 100; n++) {
        if (n % 7 == 0) {
            found = n;
            break;
        }
    }
    print("first multiple of 7 above 50: "); print_int(found); print("\r\n");

    /* 6. continue: skip the odd numbers */
    print("even numbers to 10:");
    for (int n = 1; n <= 10; n++) {
        if (n % 2 != 0) {
            continue;
        }
        print(" "); print_int(n);
    }
    print("\r\n");

    /* 7. % makes a counter go round */
    print("round and round:");
    int position = 0;
    for (int step = 0; step < 10; step++) {
        print(" "); print_int(position);
        position = (position + 1) % 4;
    }
    print("\r\n");

    /* 8. a loop inside a loop */
    for (int row = 1; row <= 3; row++) {
        for (int star = 1; star <= row; star++) {
            print("*");
        }
        print("\r\n");
    }

    /* 9. blink the LED five times */
    print("blinking 5 times\r\n");
    for (int b = 0; b < 5; b++) {
        led_on();
        wait_ms(200);
        led_off();
        wait_ms(200);
    }
    print("done\r\n");

    while (1) {                                /* the loop that never ends */
    }
}
```

### Line by line

1. `clock_start()` starts the millisecond timer that `wait_ms()` needs.
2. Part 1 is a `while` loop with its start, test and step written separately.
3. Parts 2 and 3 are `for` loops that count.
4. Part 4 keeps halving until the value reaches 0; nobody counted the rounds in advance.
5. Parts 5 and 6 show `break` and `continue`.
6. Part 7 counts 0, 1, 2, 3 and round again.
7. Part 8 draws the triangle with two loops, one inside the other.
8. Part 9 blinks the LED five times with pauses, then the program waits forever.

## Try it

[Open in simulator](/simulator/?lesson=embedded-c-0-4)

### Your task, step by step

1. Run it and watch the LED blink five times after the text.
2. Change the times table to 9.
3. Make the triangle five rows high.
4. Make the LED blink ten times, twice as fast.
5. **Signals ▾ > Logic Analyzer** on P1.18: each blink is 200 ms on and 200 ms off.

### Experiments

- **Forget the step.** Remove `i++;` from part 1 and run. The output stops after "counting: 1 1 1 1..." and never reaches the rest. Stop the simulation and put it back.
- **Off by one.** Change `b < 5` to `b <= 5`. How many blinks now?
- **Count down.** Print 10 down to 1 and then "lift off". You need a start of 10, the test `n >= 1` and the step `n--`.
- **Blink forever.** Move the blinking into the final `while (1)` loop. This is the shape of almost every embedded program.

## Mistakes the simulator catches

- **A loop that never ends.** What you see: the output stops, or one value repeats forever. Why: the step is missing, or the condition can never become false. Fix: check that the loop variable moves towards the end.
- **A semicolon after for.** What you see: the warning *this 'for' clause does not guard...*, and the block runs only once. Why: `;` is the whole loop body. Fix: remove it.
- **One round too many or too few.** What you see: six blinks instead of five. Why: `<=` where `<` was meant, or a start of 1 instead of 0. Fix: count the rounds by hand for a small case.

## Check yourself

1. What three parts does a counting loop need?
2. How many times does `for (int k = 0; k < 3; k++)` run?
3. What is the difference between `break` and `continue`?
4. What does `(position + 1) % 4` give when `position` is 3?
5. Why does every embedded program end with an infinite loop?

### Answers

1. A start, a test and a step.
2. Three times, for k = 0, 1 and 2.
3. `break` leaves the loop completely; `continue` skips only the rest of the current round.
4. 0: (3 + 1) % 4 is 4 % 4, which is 0.
5. The chip has no operating system to return to; it must keep running, and the real work usually happens inside that loop.
