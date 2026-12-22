---
id: embedded-c-0-5
course: embedded-c
status: published
writer: PinForge team
circuit: led P1.18 green
test: run 1400ms; expect uart0 "square(7) = 49"; expect uart0 "3*3 + 4*4 = 25"; expect uart0 "bigger(12, 30) = 30"; expect uart0 "10 is even: 1, 7 is even: 0"; expect uart0 "25 C = 77 F"; expect uart0 "----------\r\n"; expect uart0 "inside the function: x = 100"; expect uart0 "after the call: n = 5"; expect uart0 "square was called 3 times"; expect uart0 "blinking 3 times"; expect toggles P1.18 >= 6; expect toggles P1.18 <= 7
tested: 2026-12-22
seo_title: C functions for beginners - parameters, return values, void, prototypes and local variables
description: Learn C functions from zero on a real microcontroller - how to write and call a function, pass it values, get a result back with return, void functions, prototypes, local and global variables, and why a parameter is only a copy.
---
# Functions

## What you will build

A program made of small functions of your own: one squares a number, one picks the bigger of two, one tests for even numbers, one converts Celsius to Fahrenheit, one prints a line, and one blinks the LED:

```text
square(7) = 49
3*3 + 4*4 = 25
bigger(12, 30) = 30
10 is even: 1, 7 is even: 0
25 C = 77 F
----------
inside the function: x = 100
after the call: n = 5
square was called 3 times
blinking 3 times
```

You have been calling functions since lesson 0.1: `print()` and `led_on()` are functions. Now you write your own.

### What you will learn

- How to write a function and call it.
- How to pass values in through parameters.
- How to get a result back with `return`.
- What `void` means.
- What a prototype is, and when you need one.
- Local and global variables, and why a parameter is only a copy.

### Before you start

Lessons 0.2 to 0.4: variables, `if` and loops.

## In simple words

> A function is a small, named piece of program. You give it some values, it does its job, and it may hand back an answer. Once written, you can use it as often as you like, just by its name.

A function is like a kitchen appliance. A toaster takes bread in, does one job, and gives toast back. You do not need to think about how it works every time you use it; you just use it. And if it ever breaks, you know exactly which box to open.

### Words to know

| Word | Meaning |
|---|---|
| Function | A named block of code that does one job |
| Call | Run a function: `square(7)` |
| Parameter | A value the function receives, named in its first line |
| Argument | The actual value you pass in a call, like the 7 in `square(7)` |
| Return value | The answer the function gives back |
| `void` | "Nothing": no return value, or no parameters |
| Prototype | A line that announces a function before its full definition |

## How it works

### Anatomy of a function

```c
int square(int x) {
    return x * x;
}
```

| Part | Meaning |
|---|---|
| `int` (first) | The type of the answer it returns |
| `square` | Its name |
| `(int x)` | One parameter, a whole number, called `x` inside the function |
| `return x * x;` | Work out the answer, hand it back, and leave the function |

Calling it: `int a = square(7);` runs the function with `x` = 7, and the call itself becomes the value 49. A call can go anywhere a value can, even inside a larger expression: `square(3) + square(4)` is 25.

```flow
@dir right
@caption A call: the value goes in, the answer comes back
m[main: square(7)] -> f[square: x = 7\nreturn x * x] : 7
f -> m2[main: the call becomes 49] : 49
```

### Several parameters, several returns

```c
int bigger(int a, int b) {
    if (a > b) {
        return a;
    }
    return b;
}
```

Parameters are separated by commas, and so are the arguments: `bigger(12, 30)`. A function can have several `return` statements; the first one reached ends it.

### void: no answer

Some functions do a job but have no answer to give, like printing a line or blinking an LED. Their type is `void`, and they end at the closing brace (or at a plain `return;`):

```c
void blink(int times) { ... }
```

`void` inside the brackets, as in `int main(void)`, means "takes no parameters".

### Parameters are copies

When you call `try_to_change(n)`, the function receives a **copy** of `n`'s value. Changing the copy inside the function does not touch `n`:

```text
inside the function: x = 100
after the call: n = 5
```

This is a safety feature: a function cannot secretly change your variables. When you really want a function to change a variable, you pass its address; Module 3 shows how with pointers.

### Local and global variables

| Kind | Declared | Exists | Seen by |
|---|---|---|---|
| Local | Inside a function | Only while the function runs | That function only |
| Global | Outside all functions | For the whole program | Every function below it |

`calls` in this program is global, so `square()` can add to it and `main()` can print it. Globals are handy but easy to misuse: any function can change them. Prefer parameters and return values, and keep globals for things that truly belong to the whole program, such as a millisecond counter.

### Prototypes

C reads from top to bottom. To call a function, the compiler must already know its name, parameters and return type. Either define the function above the code that calls it, or put a **prototype** at the top:

```c
int to_fahrenheit(int celsius);      /* a prototype: the first line plus a semicolon */
```

and write the full function anywhere later. This program defines `to_fahrenheit()` after `main()` to show it.

### Why bother with functions?

- **No repetition.** Write the blink code once and use it everywhere.
- **Names explain.** `if (is_even(n))` reads like English.
- **Smaller pieces.** Each function can be checked on its own. When something goes wrong, you know which one to look at.

## The registers, explained

Your functions use no registers directly, but `blink()` calls the LED helpers, which do. Wrapping register code inside a well-named function is exactly what embedded programmers do all day:

| Your call | Helper | Register it touches |
|---|---|---|
| `blink(3)` | `led_on()` | `FIO1SET`, bit 18 |
| `blink(3)` | `led_off()` | `FIO1CLR`, bit 18 |
| `blink(3)` | `wait_ms()` | none: it watches the SysTick counter |

The rest of the program never needs to know which pin the LED is on. If the LED moves to another pin, only the helpers change.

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
static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }
static void clock_start(void) { SysTick->LOAD = 4000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7; }
static void wait_ms(uint32_t n) { uint32_t t = ms; while (ms - t < n) { } }
/* ==== your program ==== */

int calls = 0;                                 /* a global: every function below can see it */

int to_fahrenheit(int celsius);                /* a prototype: the full function is after main() */

int square(int x) {                            /* takes an int, gives back an int */
    calls++;
    return x * x;
}

int bigger(int a, int b) {
    if (a > b) {
        return a;
    }
    return b;
}

int is_even(int n) {
    return n % 2 == 0;                         /* 1 for even, 0 for odd */
}

void print_line(int length) {                  /* void: does a job, returns nothing */
    for (int i = 0; i < length; i++) {
        print("-");
    }
    print("\r\n");
}

void try_to_change(int x) {
    x = 100;                                   /* changes only this copy */
    print("inside the function: x = "); print_int(x); print("\r\n");
}

void blink(int times) {
    for (int b = 0; b < times; b++) {
        led_on();
        wait_ms(150);
        led_off();
        wait_ms(150);
    }
}

int main(void) {
    serial_start();
    led_start();
    clock_start();

    print("square(7) = "); print_int(square(7)); print("\r\n");
    print("3*3 + 4*4 = "); print_int(square(3) + square(4)); print("\r\n");
    print("bigger(12, 30) = "); print_int(bigger(12, 30)); print("\r\n");
    print("10 is even: "); print_int(is_even(10));
    print(", 7 is even: "); print_int(is_even(7)); print("\r\n");
    print("25 C = "); print_int(to_fahrenheit(25)); print(" F\r\n");
    print_line(10);

    int n = 5;
    try_to_change(n);
    print("after the call: n = "); print_int(n); print("\r\n");

    print("square was called "); print_int(calls); print(" times\r\n");

    print("blinking 3 times\r\n");
    blink(3);

    while (1) {
    }
}

int to_fahrenheit(int celsius) {               /* defined after main(): the prototype made it known */
    return celsius * 9 / 5 + 32;
}
```

### Line by line

1. `calls` is global, so `square()` can count its own calls and `main()` can print the total.
2. The prototype of `to_fahrenheit()` lets `main()` call it before its definition.
3. `square()`, `bigger()` and `is_even()` each return an answer; `print_line()`, `try_to_change()` and `blink()` are `void`.
4. In `main()`, each call is used as a value inside a `print_int(...)`.
5. `try_to_change(n)` prints 100 inside, but `n` is still 5 afterwards.
6. `blink(3)` hides all the LED and timing details behind one clear name.

## Try it

[Open in simulator](/simulator/?lesson=embedded-c-0-5)

### Your task, step by step

1. Run it and match each line to the function that produced it.
2. Write `int cube(int x)` and print `cube(3)` (27).
3. Write `int smaller(int a, int b)` and test it with both orders of arguments.
4. Give `print_line()` a second parameter, the character to use, and draw a line of `=`.
5. Make `blink()` take the on-time as a parameter too.

### Experiments

- **Remove the prototype.** Delete the `int to_fahrenheit(int celsius);` line and build. The warning *implicit declaration of function 'to_fahrenheit'* means the compiler met the call before it knew the function, and had to guess its shape. Here the guess happens to work; often it does not. Put the prototype back.
- **Ignore an answer.** Call `square(9);` on a line of its own. It works, but the answer is thrown away. `calls` still goes up.
- **Return early.** In `bigger()`, what happens when both numbers are equal? Follow the code by hand.

## Mistakes the simulator catches

- **A call before the function is known.** What you see: *implicit declaration of function*. Why: no prototype and no definition above the call. Fix: add a prototype at the top, or move the function up.
- **A missing return.** What you see: the warning *control reaches end of non-void function*, and a random answer. Why: some path through an `int` function ends without `return`. Fix: every path must return a value.
- **The wrong number of arguments.** What you see: *too few arguments to function* or *too many arguments*. Fix: match the call to the parameter list.

## Check yourself

1. What does `return` do?
2. What does `void` mean before a function's name?
3. After `int n = 5; try_to_change(n);`, what is `n`, and why?
4. What is the difference between a local and a global variable?
5. When do you need a prototype?

### Answers

1. It hands the answer back to the caller and ends the function at once.
2. The function returns no value.
3. Still 5: the function received a copy of the value and changed only the copy.
4. A local exists only inside its function while it runs; a global exists for the whole program and every function below it can use it.
5. When a function is called before its full definition appears in the file.
