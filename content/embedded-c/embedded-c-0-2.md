---
id: embedded-c-0-2
course: embedded-c
status: published
writer: PinForge team
test: run 400ms; expect uart0 "length = 12, width = 5"; expect uart0 "area = 60"; expect uart0 "perimeter = 34"; expect uart0 "2 + 3 * 4 = 14"; expect uart0 "(2 + 3) * 4 = 20"; expect uart0 "7 / 2 = 3, 7 % 2 = 1"; expect uart0 "135 seconds = 2 min 15 s"; expect uart0 "count = 12"; expect uart0 "temperature = -4"
tested: 2026-12-22
seo_title: C variables and arithmetic for beginners - int, assignment, + - * / %, order of operations
description: Learn C variables from zero on a real microcontroller - declaring an int, giving it a value, changing it, the five arithmetic operators, whole-number division and the remainder, order of operations, ++ and +=, and printing numbers.
---
# Variables and arithmetic

## What you will build

A program that stores numbers in variables, calculates with them, and prints the results:

```text
length = 12, width = 5
area = 60
perimeter = 34
2 + 3 * 4 = 14
(2 + 3) * 4 = 20
7 / 2 = 3, 7 % 2 = 1
135 seconds = 2 min 15 s
count = 12
temperature = -4
```

Two of those lines may surprise you: 7 divided by 2 is 3, not 3.5. By the end of this lesson you will know why, and why it is often exactly what you want on a microcontroller.

### What you will learn

- What a variable is, and how to create one.
- How to give a variable a value and change it later.
- The arithmetic operators `+`, `-`, `*`, `/` and `%`.
- Why whole-number division drops the fraction, and what `%` gives you.
- The order C does the maths in, and how brackets change it.
- The short forms `++`, `--`, `+=` and `-=`.
- How to print a number with `print_int()`.

### Before you start

Lesson 0.1: you can build a program and print text.

## In simple words

> A variable is a named box that holds a number. You choose the name, put a number in, read it back, and change it whenever you like. The chip keeps the box in its memory.

When you write `int width = 5;`, you ask for a box, label it `width`, and put 5 in it. Later, `width` in your code means "whatever is in that box right now".

### Words to know

| Word | Meaning |
|---|---|
| Variable | A named place in memory that holds a value |
| Type | What kind of value it holds. `int` is a whole number |
| Declare | Create a variable: `int width;` |
| Assign | Put a value in it: `width = 5;` |
| Initialise | Declare and assign at once: `int width = 5;` |
| Expression | Something that gives a value: `length * width` |
| Operator | A symbol that does maths: `+ - * / %` |

## How it works

### Creating and using variables

```c
int length = 12;               /* a box called length, holding 12 */
int width = 5;
int area = length * width;     /* 12 * 5 = 60, stored in area */
```

The `=` sign in C does **not** mean "is equal to". It means "put the value on the right into the box on the left". The right side is worked out first, then stored. That is why this works:

```c
count = count + 1;    /* read count, add 1, store the result back in count */
```

In maths that line would be nonsense. In C it is one of the most common lines there is.

### Naming rules

| Allowed | Not allowed |
|---|---|
| Letters, digits and `_` | Spaces, `-`, `.` or other symbols |
| `seconds`, `led_count`, `temp2` | `2temp` (cannot start with a digit) |
| Any length | C's own words, such as `int`, `while`, `return` |

Capitals matter: `Width` and `width` are two different variables. Choose names that say what the value means: `seconds` is better than `s`.

### The int type

`int` holds whole numbers, positive or negative, with no fraction. On this chip an `int` uses 32 bits of memory and can hold values from about minus 2.1 billion to plus 2.1 billion. Module 1 introduces types with exact sizes, which embedded programmers use for registers; `int` is fine for everyday counting.

### The operators

| Operator | Meaning | Example | Result |
|---|---|---|---|
| `+` | Add | `12 + 5` | 17 |
| `-` | Subtract | `5 - 9` | -4 |
| `*` | Multiply | `12 * 5` | 60 |
| `/` | Divide | `7 / 2` | 3 |
| `%` | Remainder after dividing | `7 % 2` | 1 |

### Whole-number division

When both numbers are `int`, the answer is an `int` too: the fraction is simply dropped. 7 / 2 is 3 with 1 left over, and `%` gives you that left-over part.

This is very useful. To split 135 seconds into minutes and seconds:

```c
int minutes = seconds / 60;    /* 135 / 60 = 2  */
int rest    = seconds % 60;    /* 135 % 60 = 15 */
```

`%` also tells you whether a number is even (`n % 2` is 0) and makes counters go round (lesson 0.4).

### Order of operations

C follows the same rules as school maths: `*`, `/` and `%` are done before `+` and `-`, and brackets come first of all.

```flow
@dir right
@caption 2 + 3 * 4: the multiplication happens first
a[3 * 4 = 12] -> b[2 + 12 = 14]
```

When in doubt, add brackets. `(2 + 3) * 4` is 20, and brackets make your intention clear to the next reader too.

### Short forms

Changing a variable by a small amount is so common that C has short forms:

| Short form | Same as |
|---|---|
| `count++;` | `count = count + 1;` |
| `count--;` | `count = count - 1;` |
| `count += 10;` | `count = count + 10;` |
| `count -= 3;` | `count = count - 3;` |
| `count *= 2;` | `count = count * 2;` |

### Printing numbers

`print()` sends text. To show a number, use the helper `print_int()`. It turns the number into digits and sends them, with a minus sign if needed. Put text and numbers together with several calls:

```c
print("area = "); print_int(area); print("\r\n");
```

### Where you will see this

Every embedded program calculates like this: a reading times a scale, a count divided by time, a position remainder a length. Converting milliseconds into seconds and the leftover milliseconds is exactly the 135-seconds example.

## The registers, explained

Your code still uses no registers. The new helper, `print_int()`, does not either: it only uses arithmetic you have just learned. It takes the last digit with `% 10`, removes it with `/ 10`, and repeats until nothing is left. The digits come out last-first, so it stores them and sends them in reverse. You will write one like it yourself in lab 1.4.

| Helper | Uses registers? | What it does |
|---|---|---|
| `serial_start()` | Yes, the serial port's | Gets the serial port ready |
| `print()` | Through `print_char()` | Sends text |
| `print_int()` | Through `print_char()` | Turns a number into digits and sends them |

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
static void print_int(int n) {                 /* a whole number, with a minus sign if needed */
    char digits[11];
    int k = 0;
    unsigned int u = n < 0 ? 0u - (unsigned int)n : (unsigned int)n;
    if (n < 0) print_char('-');
    do { digits[k++] = (char)('0' + u % 10); u /= 10; } while (u);
    while (k > 0) print_char(digits[--k]);
}
/* ==== your program ==== */

int main(void) {
    serial_start();

    int length = 12;                           /* create a variable and give it a value */
    int width = 5;
    int area = length * width;
    int perimeter = 2 * (length + width);

    print("length = "); print_int(length); print(", width = "); print_int(width); print("\r\n");
    print("area = "); print_int(area); print("\r\n");
    print("perimeter = "); print_int(perimeter); print("\r\n");

    print("2 + 3 * 4 = "); print_int(2 + 3 * 4); print("\r\n");          /* * before + */
    print("(2 + 3) * 4 = "); print_int((2 + 3) * 4); print("\r\n");      /* brackets first */

    print("7 / 2 = "); print_int(7 / 2);                                  /* the fraction is dropped */
    print(", 7 % 2 = "); print_int(7 % 2); print("\r\n");                 /* what is left over */

    int seconds = 135;
    int minutes = seconds / 60;
    int rest = seconds % 60;
    print("135 seconds = "); print_int(minutes); print(" min "); print_int(rest); print(" s\r\n");

    int count = 0;
    count = count + 1;                         /* 1 */
    count++;                                   /* 2 */
    count += 10;                               /* 12 */
    print("count = "); print_int(count); print("\r\n");

    int temperature = 5;
    temperature = temperature - 9;             /* a variable can go below zero */
    print("temperature = "); print_int(temperature); print("\r\n");

    while (1) {
    }
}
```

### Line by line

1. The helpers now include `print_int()`, for numbers.
2. `int length = 12;` creates a variable and puts 12 in it; `area` is calculated from two others.
3. Each output line is built from several `print` and `print_int` calls, ending with `"\r\n"`.
4. The two bracket lines show the order of operations.
5. `/` and `%` split 135 seconds into minutes and seconds.
6. `count` changes three times; only its last value is printed.
7. `temperature` shows that an `int` can be negative.

## Try it

[Open in simulator](/simulator/?lesson=embedded-c-0-2)

### Your task, step by step

1. Run the program and compare each line with the table above.
2. Change `length` and `width`. The area and perimeter follow.
3. Change `seconds` to 3725 and add hours: `seconds / 3600`, then minutes from what is left.
4. Add `count *= 2;` before the print. Predict the value first, then run.

### Experiments

- **Divide by a bigger number.** Print `2 / 5`. It is 0: the whole part of 0.4.
- **Average of three.** Compute `(4 + 5 + 7) / 3`. The answer is 5, not 5.33. How would you keep one decimal? (Hint: work in tenths, `(4 + 5 + 7) * 10 / 3`; lesson 5.2 goes deeper.)
- **Swap two variables.** With `a = 1` and `b = 2`, make `a` hold 2 and `b` hold 1. You will need a third variable.

## Mistakes the simulator catches

- **A variable used before it has a value.** What you see: the warning `'total' is used uninitialized`, and a strange number. Why: a new variable inside a function holds whatever was in that memory before. Fix: give it a value when you create it, `int total = 0;`.
- **A variable used before it is declared.** What you see: `error: 'area' undeclared`. Why: C reads from top to bottom, and the name does not exist yet. Fix: declare it above the line that uses it.
- **Expecting a fraction.** What you see: 3 where you expected 3.5. Why: whole-number division. Fix: decide what you need: the whole part, the remainder, or more precision by scaling first.

## Check yourself

1. What does `count = count + 1;` do?
2. What are `17 / 5` and `17 % 5`?
3. What is `10 - 2 * 3`?
4. Which is a valid name: `2nd_value`, `second-value` or `second_value`?
5. Why should you write `int total = 0;` instead of `int total;` before adding to it?

### Answers

1. It reads `count`, adds 1, and stores the result back in `count`.
2. 3 and 2: five goes into seventeen 3 times, with 2 left over.
3. 4: the multiplication happens first, 2 × 3 = 6, then 10 − 6.
4. `second_value`. Names cannot start with a digit or contain `-`.
5. A new local variable holds an unknown value until you assign one, so adding to it gives a random result.
