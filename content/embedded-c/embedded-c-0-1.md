---
id: embedded-c-0-1
course: embedded-c
status: published
writer: PinForge team
test: run 200ms; expect uart0 "Hello from the LPC1768!"; expect uart0 "This is my first C program."; expect uart0 "C runs one line after another."
tested: 2026-12-22
seo_title: Your first C program - main, statements, comments and printing text, on a real microcontroller
description: Start C from zero. Write and run your first C program on an LPC1768 in the browser - what main() is, statements and semicolons, braces, comments, text in double quotes, the end-of-line characters, and how to read the compiler's error messages.
---
# Your first C program

## What you will build

A program that runs on an LPC1768 microcontroller and prints three lines on the Serial Monitor:

```text
Hello from the LPC1768!
This is my first C program.
C runs one line after another.
```

It is small, but it has everything every C program has: a starting point, instructions in order, and a way to show you what happened. You do not need any experience with C or with microcontrollers. Everything runs in your browser, in the PinForge simulator.

### What you will learn

- What a C program is, and what the compiler does with it.
- What `main()` is and why every program has one.
- Statements, semicolons and braces.
- How to write comments that the compiler ignores.
- How to print text, and what `\r\n` means.
- How to read a compiler error message and fix it.

### Before you start

Nothing. If you have never written a line of code, this is the right place to begin.

## In simple words

> A C program is a list of instructions in a text file. The compiler translates it into the numbers the chip understands. The chip then carries out the instructions one after another, from the top of `main()` down.

Think of a recipe. It is written in words a person understands; it starts at step 1; each step ends clearly; and the steps are done in order. A C program is the same, except that the "person" is a chip, the words must follow C's strict rules exactly, and the chip never gets bored.

### Words to know

| Word | Meaning |
|---|---|
| Source code | The text you write: your program in C |
| Compiler | The program that turns source code into machine code for the chip |
| Build | Running the compiler. In PinForge, the **Run** button builds first |
| Statement | One instruction, ending with a semicolon `;` |
| Function | A named group of statements. `main` is one |
| Serial Monitor | The panel that shows the text the chip sends |

## How it works

### From your text to a running chip

```flow
@dir right
@caption What happens when you press Run
s[your C code] -> c[compiler] : build
c -> m[machine code:\nnumbers for the chip] -> r[the chip runs it] -> o[text on the\nSerial Monitor]
c -> e[error message] : a mistake
```

If the compiler finds a mistake, it stops and tells you where. Nothing runs until the program builds.

### The parts of the program

```c
int main(void) {
    serial_start();
    print("Hello from the LPC1768!\r\n");
    ...
    while (1) {
    }
}
```

| Part | What it means |
|---|---|
| `int main(void)` | The program starts here. `main` is a function; `void` means it takes nothing in |
| `{` and `}` | Braces group statements together: everything between them belongs to `main` |
| `serial_start();` | A statement: call the function `serial_start`, which gets the serial port ready |
| `print("...");` | A statement: send the text in the double quotes to the Serial Monitor |
| `;` | Ends each statement, like a full stop ends a sentence |
| `while (1) { }` | Repeat forever. A chip has nowhere to go when `main` ends, so it waits here |

The order matters: `serial_start()` comes first, because the serial port must be set up before it can send anything.

### Text and the end of a line

Text in C goes between double quotes: `"Hello"`. Some characters cannot be typed directly inside the quotes, so C uses a backslash to write them:

| Write | Means |
|---|---|
| `\n` | New line: move down one line |
| `\r` | Return: go back to the start of the line |
| `\"` | A double quote inside the text |
| `\\` | One backslash |

A serial terminal needs both `\r` and `\n` to start a fresh line, so every line you print ends with `\r\n`.

### Comments

Comments are notes for people. The compiler skips them completely.

```c
/* A comment can be
   several lines long. */
print("Hi\r\n");   // or run to the end of the line
```

Good comments say **why** something is done. The code already says what.

### The helpers at the top

Above `main()` there are three short functions: `serial_start()`, `print_char()` and `print()`. They talk to the chip's serial port directly, using its registers. You do not need to understand them yet: for this module, treat them like the buttons on a microwave. Module 1 opens them up and shows every line.

### Reading an error message

Delete the semicolon at the end of the first `print` line and press Run. The Build tab shows something like:

```text
main.c:17:41: error: expected ';' before 'print'
```

| Part | Meaning |
|---|---|
| `main.c` | The file |
| `17` | The line number |
| `41` | The position in that line: the end of the `print` line |
| `error:` | The program cannot be built |
| `expected ';' before 'print'` | What the compiler wanted and did not find |

Notice that the compiler only noticed the problem when it reached the **next** statement, `print`, on the following line. The line number points at the end of the line that is missing the semicolon. When an error makes no sense, look at the line above it too.

Errors stop the build. **Warnings** do not, but they point at code that is probably wrong. Read both, and fix both: this course keeps every program free of warnings.

### On a real board

The same program runs on a real LPC1768 board. Connect a USB-serial adapter to P0.2 (the chip's transmit pin) and ground, open a terminal program at 9600 baud, and you will see the same three lines.

## The registers, explained

There are no registers in your part of the code. The helpers use three groups of them, which you will meet properly later:

| Registers | Used by | What they do |
|---|---|---|
| `PINSEL0` | `serial_start()` | Connect pins P0.2 and P0.3 to the serial port |
| `LCR`, `DLL`, `DLM`, `FDR`, `FCR` | `serial_start()` | Set the speed, 9600 bits a second, and the format |
| `LSR`, `THR` | `print_char()` | Wait until the port is free, then send one character |

Module 1, lesson 1.4 explains each line, and the LPC1768 course has a whole module on the serial port.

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
/* ==== your program ==== */

int main(void) {
    serial_start();                            /* get the serial port ready first */

    print("Hello from the LPC1768!\r\n");      /* text goes between double quotes */
    print("This is my first C program.\r\n");
    print("C runs one line after another.\r\n");

    while (1) {                                /* a chip's program never ends: wait here */
    }
}
```

### Line by line

1. The two `#include` lines bring in definitions the helpers need, such as the names of the chip's registers.
2. The helpers set up the serial port and send text. Leave them as they are.
3. `int main(void) {` starts the program.
4. `serial_start();` must come before any printing.
5. Each `print(...)` sends one line. They run in the order they are written.
6. `while (1) { }` keeps the chip busy doing nothing, forever, once the work is done.

## Try it

[Open in simulator](/simulator/?lesson=embedded-c-0-1)

### Your task, step by step

1. Press **Run**. The three lines appear on the Serial Monitor.
2. Change the first line to greet you by name. Run again.
3. Add a fourth `print` line of your own.
4. Remove `\r\n` from one line and run. The next line now continues on the same line: that is what `\r\n` was doing.
5. Delete a semicolon, run, and read the error. Put it back.

### Experiments

- **Swap two lines.** The output order changes with them: the chip follows your order exactly.
- **Print before starting.** Move the first `print` above `serial_start();`. That line never appears, because the port was not ready yet, and the simulator shows a warning about how the serial port was used.
- **A quote in the text.** Print `She said "hi"` using `\"`.

## Mistakes the simulator catches

- **A missing semicolon.** What you see: `error: expected ';' before ...`. Why: every statement must end with `;`. Fix: add it at the end of the line the error points to, or the line above.
- **A misspelled name.** What you see: a warning, `implicit declaration of function 'prnt'; did you mean 'print'?`. Why: C only knows names that were defined. Fix: spell it exactly; C also cares about capitals, so `Print` is not `print`.
- **A missing quote or brace.** What you see: several confusing errors at once. Why: the compiler lost track of where the text or the block ends. Fix the **first** error first; the rest often disappear with it.

## Check yourself

1. Where does every C program start?
2. What ends a statement in C?
3. Why does `serial_start();` come before the first `print`?
4. What do `\r\n` do at the end of a line?
5. Why does the program end with `while (1) { }`?

### Answers

1. At the first line inside `main()`.
2. A semicolon `;`.
3. The serial port must be set up before it can send anything; the chip does the steps in the order written.
4. `\r` goes back to the start of the line and `\n` moves down one line, so the next text starts on a fresh line.
5. A microcontroller has no operating system to return to, so the program must keep running; this loop waits forever.
