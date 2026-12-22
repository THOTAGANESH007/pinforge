---
id: embedded-c-0-6
course: embedded-c
status: published
writer: PinForge team
test: run 400ms; expect uart0 "temperatures: 21 23 19 25 22"; expect uart0 "total = 110, average = 22, highest = 25"; expect uart0 "after temps[2] = 30: 21 23 30 25 22"; expect uart0 "'A' is stored as 65, 'A' + 1 is B"; expect uart0 "\"PinForge\" has 8 letters and takes 9 bytes"; expect uart0 "backwards: egroFniP"; expect uart0 "in capitals: PINFORGE"
tested: 2026-12-22
seo_title: C arrays, characters and strings for beginners - indexes, loops over arrays, char and the hidden zero
description: Learn arrays and text in C from zero on a real microcontroller - an array of numbers and its indexes from 0, looping over it for a total and a maximum, characters as numbers, strings as arrays ending with a zero, string length, reversing and capitals.
---
# Arrays, characters and text

## What you will build

A program that keeps five temperatures in one array and works through them, then takes a word apart letter by letter:

```text
temperatures: 21 23 19 25 22
total = 110, average = 22, highest = 25
after temps[2] = 30: 21 23 30 25 22
'A' is stored as 65, 'A' + 1 is B
"PinForge" has 8 letters and takes 9 bytes
backwards: egroFniP
in capitals: PINFORGE
```

Notice the last two numbers on the fifth line: 8 letters, but 9 bytes. That hidden extra byte is the key to how C handles all text.

### What you will learn

- How to keep many values in one array.
- Why the first element is number 0.
- How to work through an array with a `for` loop.
- How to count an array's elements with `sizeof`.
- That a character is really a small number.
- That a string is an array of characters ending with a zero.

### Before you start

Lessons 0.4 (loops) and 0.5 (functions).

## In simple words

> An array is a row of boxes with one name, numbered from 0. A piece of text is just an array of letters, with an invisible 0 at the end that says "the text stops here".

Think of a row of lockers in a school corridor. They all share one name, "the corridor lockers", and each has a number on its door. To use one, you give its number. In C the first locker is number 0, not 1.

### Words to know

| Word | Meaning |
|---|---|
| Array | Several values of the same type, side by side, under one name |
| Element | One value in an array |
| Index | The number of an element, from 0 to size − 1 |
| `char` | A type for one character, stored as a small number |
| String | Text: an array of `char` ending with `'\0'` |
| `'\0'` | The character with the value 0, marking the end of a string |

## How it works

### Creating an array

```c
int temps[5] = { 21, 23, 19, 25, 22 };
```

This makes five `int` boxes in a row. `temps[0]` is 21 and `temps[4]` is 22. There is no `temps[5]`: five elements are numbered 0 to 4.

```text
index:    [0]  [1]  [2]  [3]  [4]
temps:     21   23   19   25   22
```

You read and change an element with its index, just like a normal variable: `temps[2] = 30;`.

### Looping over an array

The `for` loop from lesson 0.4, counting from 0 with `<`, fits arrays perfectly:

```c
for (int i = 0; i < count; i++) {
    total += temps[i];
}
```

The same loop finds the highest value: start with the first element as the best so far, then compare each element with it.

### How many elements?

`sizeof` gives the size of something in bytes. An `int` takes 4 bytes here, so the whole array takes 20, and:

```c
int count = sizeof temps / sizeof temps[0];     /* 20 / 4 = 5 */
```

Write it this way, and if you add a sixth temperature, `count` follows by itself.

### C does not check the index

`temps[5]` or `temps[-1]` is not an error in C. The program simply reads or writes whatever memory lies next to the array, which belongs to some other variable. The compiler usually says nothing. It is your job to keep indexes between 0 and size − 1; a loop with `i < count` does exactly that.

### Characters are numbers

A `char` holds one character, written in **single** quotes: `'A'`. Inside the chip it is a number from a standard table called ASCII:

| Character | `'0'` | `'9'` | `'A'` | `'B'` | `'Z'` | `'a'` | `'z'` | `' '` |
|---|---|---|---|---|---|---|---|---|
| Value | 48 | 57 | 65 | 66 | 90 | 97 | 122 | 32 |

Because characters are numbers, you can calculate with them. `'A' + 1` is 66, which is `'B'`. The letters `a` to `z` are 32 above `A` to `Z`, so `c - 'a' + 'A'` turns a small letter into a capital.

### Strings: text with a zero at the end

Text in double quotes is a string: an array of `char` with a `'\0'` added at the end.

```text
index:   [0] [1] [2] [3] [4] [5] [6] [7]  [8]
name:     P   i   n   F   o   r   g   e   \0
```

`"PinForge"` has 8 letters but needs 9 bytes. The zero is how every string function knows where the text ends. `print()` sends characters until it meets that zero, and counting letters is just walking along until the zero:

```c
int length = 0;
while (name[length] != '\0') {
    length++;
}
```

Single and double quotes are not the same: `'A'` is one character, a number; `"A"` is a string, two bytes, `'A'` and `'\0'`.

### Where you will see this

Embedded programs keep readings in arrays to average them (lab 5.4), step through tables of settings, and build text to send over a serial port. Every command a device receives, such as `led on`, arrives as an array of characters ending in a zero, ready to be compared letter by letter (lab 6.4).

## The registers, explained

Nothing new here: arrays and strings are plain memory, so this program only uses the serial helpers. One thing worth knowing for later: an array is stored as one block, element after element, which is also how the chip's registers are laid out in memory. Module 3 uses exactly this idea to reach the hardware.

| What | Where it lives |
|---|---|
| `temps`, `name` | RAM: they can be changed |
| The text inside `print("...")` | Flash: it never changes (Module 3, lesson 3.4) |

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
/* ==== your program ==== */

void print_temps(int values[], int count) {      /* an array can be passed to a function */
    for (int i = 0; i < count; i++) {
        print(" "); print_int(values[i]);
    }
    print("\r\n");
}

int main(void) {
    serial_start();

    /* 1. an array of numbers */
    int temps[5] = { 21, 23, 19, 25, 22 };
    int count = sizeof temps / sizeof temps[0];   /* 20 bytes / 4 bytes = 5 elements */

    print("temperatures:");
    print_temps(temps, count);

    int total = 0;
    int highest = temps[0];                        /* the best so far: the first one */
    for (int i = 0; i < count; i++) {
        total += temps[i];
        if (temps[i] > highest) {
            highest = temps[i];
        }
    }
    print("total = "); print_int(total);
    print(", average = "); print_int(total / count);
    print(", highest = "); print_int(highest); print("\r\n");

    temps[2] = 30;                                 /* change one element: the third */
    print("after temps[2] = 30:");
    print_temps(temps, count);

    /* 2. a character is a number */
    char letter = 'A';
    print("'A' is stored as "); print_int(letter);
    print(", 'A' + 1 is "); print_char(letter + 1); print("\r\n");

    /* 3. a string is an array of characters ending with '\0' */
    char name[] = "PinForge";                      /* 8 letters plus the hidden '\0' */
    int length = 0;
    while (name[length] != '\0') {
        length++;
    }
    print("\"PinForge\" has "); print_int(length);
    print(" letters and takes "); print_int(sizeof name); print(" bytes\r\n");

    print("backwards: ");
    for (int i = length - 1; i >= 0; i--) {
        print_char(name[i]);
    }
    print("\r\n");

    for (int i = 0; i < length; i++) {             /* small letters become capitals */
        if (name[i] >= 'a' && name[i] <= 'z') {
            name[i] = name[i] - 'a' + 'A';
        }
    }
    print("in capitals: "); print(name); print("\r\n");

    while (1) {
    }
}
```

### Line by line

1. `print_temps()` receives an array and its length; arrays are usually passed together with their size.
2. `count` is worked out with `sizeof`, so it is always right.
3. One loop adds up the values and keeps the highest.
4. `temps[2] = 30;` changes the third element, because counting starts at 0.
5. `print_int(letter)` shows the number behind `'A'`; `print_char(letter + 1)` shows the character after it.
6. The `while` loop counts letters up to the `'\0'`; `sizeof name` includes the `'\0'`.
7. The last two loops walk the string backwards and change small letters to capitals.

## Try it

[Open in simulator](/simulator/?lesson=embedded-c-0-6)

### Your task, step by step

1. Run it and match each line to its part of the code.
2. Add a sixth temperature to the array. The count, total and average all follow.
3. Find the lowest temperature as well.
4. Change `name` to your own name. Check the letters, bytes, backwards and capitals.
5. Count how many times the letter `o` appears in the name.

### Experiments

- **Print a digit's value.** Print `print_int('7')`. It is 55, not 7. How do you get 7 from `'7'`? (Subtract `'0'`.)
- **Make it lowercase.** Write the opposite loop: capitals to small letters.
- **No room for the zero.** Change `char name[] = "PinForge";` to `char name[8] = "PinForge";` and run. There is no room for the `'\0'`, so the compiler gives no warning, but anything that looks for the end of the text, like the letter count, now runs into whatever memory follows.

## Mistakes the simulator catches

- **Counting from 1.** What you see: the first element is skipped and a strange number appears at the end. Why: the loop ran from 1 to 5 instead of 0 to 4. Fix: `for (int i = 0; i < count; i++)`.
- **Single and double quotes mixed up.** What you see: a warning or an error about types, such as passing an `int` where a string was expected. Why: `'A'` is a number, `"A"` is a string. Fix: single quotes for one character, double quotes for text.
- **A string with no end.** What you see: extra rubbish printed after the text. Why: the `'\0'` is missing, so `print()` keeps going into the next memory. Fix: leave room for the zero; let the compiler size the array with `[]`.

## Check yourself

1. An array has 10 elements. What are the first and last indexes?
2. What does `sizeof temps / sizeof temps[0]` give, and why use it?
3. What number is `'C'`?
4. How many bytes does `"hi"` take?
5. Does C stop you from using `temps[7]` on a five-element array?

### Answers

1. 0 and 9.
2. The number of elements: the whole size divided by the size of one. It stays right when the array changes.
3. 67: `'A'` is 65, so `'C'` is two more.
4. Three: `'h'`, `'i'` and the `'\0'` at the end.
5. No. C does not check indexes; the program reads or writes memory that belongs to something else.
