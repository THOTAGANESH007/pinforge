---
id: embedded-c-0-3
course: embedded-c
status: published
writer: PinForge team
circuit: led P1.18 green
test: run 400ms; expect uart0 "temperature 31: hot, fan on"; expect high P1.18; expect uart0 "7 is odd"; expect uart0 "battery 3700 mV: OK"; expect uart0 "alarm: something is open"; expect uart0 "the door is closed"; expect uart0 "5 > 3 gives 1, 5 < 3 gives 0"
tested: 2026-12-22
seo_title: C if and else for beginners - comparisons, else if, and, or, not, with an LED on a microcontroller
description: Make decisions in C from zero - if, else and else if, the six comparison operators, combining conditions with && || and !, why true is 1 and false is 0, and the classic = versus == mistake. Run on an LPC1768 with an LED.
---
# Decisions: if and else

## What you will build

A program that looks at a few values and decides what to do. When the temperature is above 30 it reports "hot" and switches on a green LED, standing in for a fan:

```text
temperature 31: hot, fan on
7 is odd
battery 3700 mV: OK
alarm: something is open
the door is closed
5 > 3 gives 1, 5 < 3 gives 0
```

This is the first time your program controls something on the board. Change the temperature to 20 and the LED stays off.

### What you will learn

- How `if` runs code only when a condition is true.
- How `else` and `else if` choose between several paths.
- The six comparison operators.
- How to combine conditions with `&&` (and), `||` (or) and `!` (not).
- What "true" and "false" really are in C.
- The most famous C mistake: `=` instead of `==`.

### Before you start

Lessons 0.1 and 0.2: printing, and variables with `int`.

## In simple words

> `if` asks a yes-or-no question. If the answer is yes, the code in its braces runs. If not, it is skipped, or the `else` part runs instead.

You make decisions like this all day: if it is raining, take an umbrella; otherwise, wear sunglasses. A thermostat does the same: if it is too hot, start the fan; else if it is too cold, start the heater; else do nothing.

### Words to know

| Word | Meaning |
|---|---|
| Condition | The question inside the brackets of `if ( )` |
| Block | Statements grouped in braces `{ }` |
| Branch | One of the possible paths through the code |
| Comparison | An operator that compares two values: `>`, `==` and others |
| Boolean | A true-or-false value. In C, 0 is false and anything else is true |

## How it works

### if, else if, else

```c
if (temperature > 30) {
    print("hot, fan on\r\n");
    led_on();
} else if (temperature < 10) {
    print("cold\r\n");
} else {
    print("comfortable\r\n");
}
```

```flow
@dir down
@caption Exactly one branch runs
q1{temperature > 30?} -> hot[hot, fan on] : yes
q1 -> q2{temperature < 10?} : no
q2 -> cold[cold] : yes
q2 -> ok[comfortable] : no
```

C checks the conditions from the top. The first one that is true wins, its block runs, and the rest are skipped. `else` catches everything that was not caught before. Both `else if` and `else` are optional.

### Comparing values

| Operator | Means | `5 ? 3` gives |
|---|---|---|
| `==` | Equal to | 0 |
| `!=` | Not equal to | 1 |
| `>` | Greater than | 1 |
| `<` | Less than | 0 |
| `>=` | Greater than or equal to | 1 |
| `<=` | Less than or equal to | 0 |

### True is 1, false is 0

C has no special "yes" and "no" values in its basic types. A comparison gives the `int` 1 when it is true and 0 when it is false: the program prints `5 > 3 gives 1`. And `if` treats any value that is not 0 as true. So `if (count)` means "if count is not zero".

### Combining conditions

| Operator | Name | True when | Example |
|---|---|---|---|
| `&&` | and | both sides are true | `mv >= 3300 && mv <= 4200` |
| `\|\|` | or | at least one side is true | `door_open \|\| window_open` |
| `!` | not | the value is false | `!door_open` |

To check that a value is inside a range, you need two comparisons joined with `&&`. Writing `3300 <= mv <= 4200` looks right but means something else in C: it compares `3300 <= mv` first, gets 1 or 0, and then checks whether that 1 or 0 is at most 4200, which is always true. The compiler warns: *comparisons like 'X<=Y<=Z' do not have their mathematical meaning*.

C stops early when it can: with `&&`, if the left side is false, the right side is never checked. With `||`, if the left side is true, the answer is already known.

### Even or odd

From lesson 0.2: `n % 2` is the remainder after dividing by 2. It is 0 for even numbers and 1 for odd ones:

```c
if (number % 2 == 0) { ... even ... } else { ... odd ... }
```

### Decisions inside decisions

A block can hold another `if`. A charger might first check whether a battery is connected at all, and only then look at its voltage:

```c
if (battery_connected) {
    if (battery_mv < 3300) {
        print("charging\r\n");
    } else {
        print("full\r\n");
    }
} else {
    print("no battery\r\n");
}
```

The inner question is only asked when the outer answer is yes. Indent each level by four spaces so the shape of the decision is easy to see; C ignores the spaces, but people do not.

### = is not ==

`=` puts a value in a variable. `==` compares. Writing `if (temperature = 10)` puts 10 into `temperature` and then tests 10, which is never 0, so the branch **always** runs, and the temperature is lost. GCC warns: *suggest parentheses around assignment used as truth value*. When you see that warning, you almost certainly meant `==`.

### Always use braces

Without braces, `if` controls only the next single statement. The indentation does not matter to C:

```c
if (temperature > 30)
    print("hot\r\n");
    print("fan on\r\n");     /* runs every time, whatever the temperature */
```

GCC warns *this 'if' clause does not guard...*. Writing the braces every time avoids the problem completely.

### Where you will see this

Every embedded program decides: is the button pressed, is the battery low, has the time come, did the sensor answer. The battery check here (between 3300 and 4200 mV) is the kind of test a phone charger makes.

## The registers, explained

Three new helpers control the LED on pin P1.18:

```bits
FIO1DIR
18 P1.18: 1 = output (led_start sets it)
```

| Helper | Register | What it does |
|---|---|---|
| `led_start()` | `FIO1DIR`, bit 18 = 1 | Makes P1.18 an output, so it can drive the LED |
| `led_on()` | `FIO1SET`, bit 18 | Sets P1.18 HIGH: the LED lights |
| `led_off()` | `FIO1CLR`, bit 18 | Sets P1.18 LOW: the LED goes out |

Module 2 explains the `1u << 18` in these lines, and Module 3 explains the `->`.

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
static void led_start(void) { LPC_GPIO1->FIODIR |= 1u << 18; }   /* P1.18 becomes an output */
static void led_on(void)    { LPC_GPIO1->FIOSET = 1u << 18; }
static void led_off(void)   { LPC_GPIO1->FIOCLR = 1u << 18; }
/* ==== your program ==== */

int main(void) {
    serial_start();
    led_start();
    led_off();

    /* 1. three ways to go */
    int temperature = 31;
    print("temperature "); print_int(temperature); print(": ");
    if (temperature > 30) {
        print("hot, fan on\r\n");
        led_on();                              /* the LED stands for a fan */
    } else if (temperature < 10) {
        print("cold\r\n");
    } else {
        print("comfortable\r\n");
    }

    /* 2. even or odd, with the remainder */
    int number = 7;
    print_int(number);
    if (number % 2 == 0) {
        print(" is even\r\n");
    } else {
        print(" is odd\r\n");
    }

    /* 3. a range needs two comparisons and && */
    int battery_mv = 3700;
    print("battery "); print_int(battery_mv); print(" mV: ");
    if (battery_mv >= 3300 && battery_mv <= 4200) {
        print("OK\r\n");
    } else {
        print("check the battery\r\n");
    }

    /* 4. || and ! */
    int door_open = 0;                         /* 0 means no, 1 means yes */
    int window_open = 1;
    if (door_open || window_open) {
        print("alarm: something is open\r\n");
    }
    if (!door_open) {
        print("the door is closed\r\n");
    }

    /* 5. a comparison is a number */
    print("5 > 3 gives "); print_int(5 > 3);
    print(", 5 < 3 gives "); print_int(5 < 3); print("\r\n");

    while (1) {
    }
}
```

### Line by line

1. `led_start()` makes the LED pin an output; `led_off()` starts it dark.
2. Part 1 picks one of three branches. At 31 the first one runs and the LED lights.
3. Part 2 uses `%` to test for even numbers.
4. Part 3 checks a range with two comparisons joined by `&&`.
5. Part 4 uses 0 and 1 as no and yes, with `||` and `!`.
6. Part 5 prints the value a comparison gives: 1 or 0.

## Try it

[Open in simulator](/simulator/?lesson=embedded-c-0-3)

### Your task, step by step

1. Run it. The LED lights and the first line says "hot, fan on".
2. Set `temperature` to 20, then 5. Check the message and the LED each time.
3. Set `battery_mv` to 3100. The battery check fails.
4. Set both `door_open` and `window_open` to 0. The alarm line disappears.
5. Add a fourth temperature branch: above 40, print "too hot!". Where must it go in the chain, and why?

### Experiments

- **The famous mistake.** Change `temperature > 30` to `temperature = 10` and build. Read the warning, run, and see which branch runs.
- **The empty if.** Put a `;` right after `if (temperature > 30)`. The build warns *suggest braces around empty body*, and the block now runs every time.
- **A grade.** Turn a score from 0 to 100 into a letter: A from 80, B from 60, C from 40, otherwise D. Test it with 80, 79 and 0.
- **Order matters.** In the `else if` chain, a branch for `> 40` placed after `> 30` never runs. Why?

## Mistakes the simulator catches

- **= instead of ==.** What you see: the warning *suggest parentheses around assignment used as truth value*, and a branch that always runs. Fix: `==` to compare.
- **A semicolon after if.** What you see: *suggest braces around empty body in an 'if' statement*. Why: `;` ends the `if` right there, with nothing in it. Fix: remove that semicolon.
- **Missing braces.** What you see: *this 'if' clause does not guard...*, and a line that runs every time. Why: without braces, `if` controls only one statement. Fix: always write the braces.

## Check yourself

1. In an `if` / `else if` / `else` chain, how many branches run?
2. What does `7 > 9` give as a number?
3. How do you check that `x` is between 10 and 20, both included?
4. What is the difference between `=` and `==`?
5. What does `if (!ready)` mean?

### Answers

1. Exactly one: the first whose condition is true, or the `else` if none is.
2. 0, because it is false.
3. `if (x >= 10 && x <= 20)`.
4. `=` stores a value in a variable; `==` compares two values and gives 1 or 0.
5. "If `ready` is 0", that is, if it is not ready.
