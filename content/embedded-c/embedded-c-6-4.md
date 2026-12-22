---
id: embedded-c-6-4
course: embedded-c
status: published
writer: PinForge team
circuit: led P1.18 green
test: run 100ms; expect uart0 "type help"; type "help\rstatus\r"; run 400ms; expect uart0 "led on|off|toggle  switch the LED"; expect uart0 "LED off, 2 lines, 0 dropped"; type "led on\r"; run 100ms; expect high P1.18; expect uart0 "LED on"; type "lex\bd off\r"; run 100ms; expect low P1.18; type "led blink\r"; run 100ms; expect uart0 "led: say on, off or toggle"; type "fly\r"; run 100ms; expect uart0 "unknown command: fly (type help)"; type "led toggle\r"; run 100ms; expect high P1.18; type "status\r"; run 200ms; expect uart0 "LED on, 8 lines, 0 dropped"
tested: 2026-12-22
seo_title: Embedded C lab - a UART command line with an interrupt-driven ring buffer and a command table
description: Lab for Module 6. Build a small command line on the LPC1768 - the UART0 receive interrupt fills a ring buffer, main() edits a line with echo and backspace, and a table of names and function pointers runs commands like "led on" and "status".
---
# Lab: a UART command line with a ring buffer

## What you will build

A command line on the Serial Monitor that controls the board:

```text
type help
> help
help               this list
led on|off|toggle  switch the LED
status             LED, lines, dropped characters
> led on
LED on
> fly
unknown command: fly (type help)
> status
LED on, 4 lines, 0 dropped
```

Characters are received by an interrupt and stored in a ring buffer, so nothing is lost even while the program is busy printing. Backspace works, and every command is one row in a table.

### What you will learn

- How an interrupt and `main()` pass bytes through a ring buffer.
- Why a ring buffer with one writer per index needs no critical section.
- How to edit a line: echo, backspace and a length limit.
- How to split a line into a command word and its argument.
- How a table of names and function pointers turns text into actions.

### Before you start

Lessons 6.1 (shared data), 6.2 (function pointers) and 5.4 (ring buffers).

## In simple words

> The interrupt is the postman: it drops each character into a letterbox the moment it arrives. `main()` empties the letterbox when it has time. As long as the box is big enough, no letter is lost while `main()` is busy.

The UART has a small letterbox of its own, a 16-character hardware FIFO, but at 9600 baud that fills in about 17 ms, less than the time it takes to print the help list. A ring buffer in RAM can be as big as you need, so `main()` can be slow now and then, as long as it catches up on average.

### Words to know

| Word | Meaning |
|---|---|
| Ring buffer | A fixed array used in a circle, with a write index and a read index |
| Producer, consumer | The side that adds data (the interrupt), and the side that takes it (`main()`) |
| Echo | Sending each typed character back, so the user sees what they type |
| Parse | Split text into parts the program understands |
| Dispatch | Pick and call the function that matches a command |

## How it works

### The ring buffer

```text
          rx_out (main reads here)               8 of the 64 slots shown
            v
  [ . | . | s | t | a | t | . | . ]
                            ^
                          rx_in (the interrupt writes here)
```

| Event | What happens |
|---|---|
| A character arrives | The interrupt stores it at `rx_in` and moves `rx_in` on |
| `main()` reads | It takes the character at `rx_out` and moves `rx_out` on |
| `rx_in == rx_out` | The buffer is empty |
| `rx_in + 1 == rx_out` | The buffer is full: one slot is always left free to tell full from empty |

Both indexes wrap with `% RX_SIZE`, and a power-of-two size makes that a single AND.

### Why no critical section?

Lesson 6.1 said that variables written by both sides need protection. Here each index has exactly **one** writer: only the interrupt changes `rx_in`, only `main()` changes `rx_out`. Each reads the other's index, a single 32-bit load. And the interrupt writes the character **before** moving `rx_in`, so `main()` never sees an index pointing at a slot that is not filled yet. This one-producer, one-consumer ring is the most common lock-free structure in embedded code.

### Two buffers, two jobs

| Buffer | Size | Who empties it |
|---|---|---|
| The UART's hardware FIFO | 16 characters, fixed | The interrupt, at once: `FCR = 7` sets the receive trigger to 1 character |
| The ring in RAM | `RX_SIZE`, your choice | `main()`, whenever it has time |

Because the interrupt drains the hardware FIFO after every character, the ring is the real storage, and its size decides how much input can wait.

### When the buffer is full

The interrupt cannot wait for `main()`. It drops the character and counts it in `rx_dropped`, so the problem is visible in `status` instead of silent.

### Editing a line

```flow
@dir down
@caption What main() does with each character
c{character} -> e[end the line,\nrun it, new prompt] : Enter (\r)
c -> b[remove one character,\nsend "\b \b"] : backspace
c -> s[store it and echo it] : anything else, if there is room
c -> i[ignore it] : line full, or \n
```

Sending `"\b \b"` moves the cursor back, overwrites the character with a space, and moves back again: that is how a terminal shows a deleted character. A `\n` after `\r` (some terminals send both) is simply ignored.

### Command word and argument

`run_line()` finds the first space, replaces it with `'\0'` to end the command word, then skips any further spaces: what is left is the argument.

```text
before:  l e d ␣ o n \0
after:   l e d \0 o n \0
         ^ s       ^ arg
```

### A table of commands

```c
struct command { const char *name; void (*run)(const char *arg); const char *help; };
```

`run_line()` looks for the name in the table and calls its function with the argument. `help` walks the same table to print its list, so the help text can never forget a command. Adding a command means writing one function and adding one row.

There is no C library in these programs (`-nostdlib`), so `same()` is a 1-line string comparison of our own.

### On a real board

Connect a USB-serial adapter to P0.2 (TX) and P0.3 (RX), open any terminal at 9600 baud, 8 data bits, no parity, 1 stop bit, and set it to send only CR (`\r`) on Enter, or let the program ignore the `\n`.

## The registers, explained

```bits
LSR (UART0 line status)
5 THRE = 1: the transmit register is free for the next character
0 RDR = 1: at least one received character is waiting in RBR
```

| Register | Value | Why |
|---|---|---|
| `LPC_UART0->IER` | 1 | An interrupt when received data is available |
| `LPC_UART0->RBR` | read | Takes one character out of the receive FIFO |
| `LPC_UART0->LSR` bit 0 | RDR | Keep reading while characters remain |
| `NVIC_EnableIRQ(UART0_IRQn)` | | Let the UART interrupt reach the CPU |

## The code

```c
#include <stdint.h>
#include "lpc17xx.h"

/* ---- UART0 at 9600 8N1 (lesson 1.4) ---- */
static void uart0_init(void) {
    LPC_PINCON->PINSEL0 = (LPC_PINCON->PINSEL0 & ~(0xFu << 4)) | (1u << 4) | (1u << 6);
    LPC_UART0->LCR = LCR_DLAB | 3; LPC_UART0->DLL = 6; LPC_UART0->DLM = 0;
    LPC_UART0->FDR = (12u << 4) | 1; LPC_UART0->LCR = 3; LPC_UART0->FCR = 7;
}
static void putc_(char c) { while (!(LPC_UART0->LSR & LSR_THRE)); LPC_UART0->THR = c; }
static void puts_(const char *s) { while (*s) putc_(*s++); }
static void put_uint(uint32_t v) { char d[10]; int n = 0; do { d[n++] = '0' + v % 10; v /= 10; } while (v); while (n) putc_(d[--n]); }

#define LED (1u << 18)                       /* P1.18, green */

/* ---- receive ring buffer: the interrupt writes, main() reads ---- */
#define RX_SIZE 64                           /* a power of two */
static volatile char rx[RX_SIZE];
static volatile uint32_t rx_in;              /* written only by the interrupt */
static volatile uint32_t rx_out;             /* written only by main() */
static volatile uint32_t rx_dropped;         /* written only by the interrupt */

void UART0_IRQHandler(void) {
    while (LPC_UART0->LSR & LSR_RDR) {       /* empty the hardware FIFO */
        char c = LPC_UART0->RBR;
        uint32_t next = (rx_in + 1) % RX_SIZE;
        if (next == rx_out) rx_dropped++;    /* full: drop it, but count it */
        else { rx[rx_in] = c; rx_in = next; } /* store first, then move the index */
    }
}

static int rx_get(char *c) {                 /* 1 and a character, or 0 if empty */
    if (rx_out == rx_in) return 0;
    *c = rx[rx_out];
    rx_out = (rx_out + 1) % RX_SIZE;
    return 1;
}

/* ---- commands ---- */
static uint32_t lines;

static int same(const char *a, const char *b) { while (*a && *a == *b) { a++; b++; } return *a == *b; }

static void cmd_led(const char *arg) {
    if      (same(arg, "on"))     LPC_GPIO1->FIOSET = LED;
    else if (same(arg, "off"))    LPC_GPIO1->FIOCLR = LED;
    else if (same(arg, "toggle")) { if (LPC_GPIO1->FIOPIN & LED) LPC_GPIO1->FIOCLR = LED; else LPC_GPIO1->FIOSET = LED; }
    else { puts_("led: say on, off or toggle\r\n"); return; }
    puts_(LPC_GPIO1->FIOPIN & LED ? "LED on\r\n" : "LED off\r\n");
}

static void cmd_status(const char *arg) {
    (void)arg;                               /* no argument needed */
    puts_(LPC_GPIO1->FIOPIN & LED ? "LED on, " : "LED off, ");
    put_uint(lines); puts_(" lines, "); put_uint(rx_dropped); puts_(" dropped\r\n");
}

static void cmd_help(const char *arg);

struct command { const char *name; void (*run)(const char *arg); const char *help; };
static const struct command commands[] = {
    { "help",   cmd_help,   "help               this list" },
    { "led",    cmd_led,    "led on|off|toggle  switch the LED" },
    { "status", cmd_status, "status             LED, lines, dropped characters" },
};
#define COMMAND_COUNT (sizeof commands / sizeof commands[0])

static void cmd_help(const char *arg) {
    (void)arg;
    for (uint32_t i = 0; i < COMMAND_COUNT; i++) { puts_(commands[i].help); puts_("\r\n"); }
}

static void run_line(char *s) {
    lines++;
    char *arg = s;
    while (*arg && *arg != ' ') arg++;       /* find the end of the command word */
    if (*arg) *arg++ = '\0';                 /* end it there */
    while (*arg == ' ') arg++;               /* skip extra spaces */
    for (uint32_t i = 0; i < COMMAND_COUNT; i++)
        if (same(s, commands[i].name)) { commands[i].run(arg); return; }
    puts_("unknown command: "); puts_(s); puts_(" (type help)\r\n");
}

int main(void) {
    uart0_init();
    LPC_GPIO1->FIODIR |= LED;
    LPC_UART0->IER = 1;                      /* interrupt on received data */
    NVIC_EnableIRQ(UART0_IRQn);
    puts_("type help\r\n> ");

    char line[32];
    uint32_t len = 0;
    for (;;) {
        char c;
        if (!rx_get(&c)) continue;           /* nothing new */

        if (c == '\r') {                     /* Enter: run the line */
            puts_("\r\n");
            line[len] = '\0';
            if (len) run_line(line);
            len = 0;
            puts_("> ");
        } else if (c == '\b' || c == 0x7F) { /* backspace (or DEL) */
            if (len) { len--; puts_("\b \b"); }
        } else if (c != '\n' && len < sizeof line - 1) {
            line[len++] = c;                 /* store and echo */
            putc_(c);
        }
    }
}
```

### Line by line

1. `UART0_IRQHandler()` moves every waiting character from the UART into the ring, or counts it as dropped.
2. `rx_get()` takes one character out, if there is one.
3. `same()` compares two strings: equal only if both end at the same place.
4. Each `cmd_` function receives the argument text; `(void)arg` tells the compiler an unused argument is intentional.
5. `commands[]` connects names to functions and help text.
6. `run_line()` splits the line in place and dispatches.
7. `main()` edits the line: Enter runs it, backspace deletes, anything else is stored and echoed.

## Try it

[Open in simulator](/simulator/?lesson=embedded-c-6-4)

### Your task, step by step

1. Write the interrupt and `rx_get()`, and echo every character back. Type in the Serial Monitor.
2. Collect characters into `line[]` and print the whole line on Enter.
3. Add backspace.
4. Add `run_line()` with only `led`. Then the table, `help` and `status`.
5. Paste two commands at once, such as `help` and `status` with Enter after each: both run, because the second waits in the ring while the first prints.

### Experiments

- **A tiny buffer.** Set `RX_SIZE` to 4 and paste a long line while `help` is printing. `status` now shows dropped characters.
- **A new command.** Add `blink N` that toggles the LED N times. Convert the argument with your own `to_uint()` that stops at the first non-digit.
- **Case.** Make commands work in capitals too, by lowering each character as it is stored.

## Mistakes the simulator catches

- **Lost characters.** What you see: a long line pasted during a long print arrives incomplete. Why: reading `RBR` directly in `main()`, so only the 16-character hardware FIFO holds the input meanwhile. Fix: the interrupt and the ring.
- **A garbled line.** What you see: old characters reappear. Why: the interrupt moved `rx_in` before storing the character, so `main()` read an unfilled slot. Fix: store first, then move the index.
- **Commands that never match.** What you see: `led on` gives "unknown command". Why: the line still ends with `\n` or the word was not cut at the space. Fix: ignore `\n`, and end the command word with `'\0'`.

## Check yourself

1. How do you tell a full ring from an empty one?
2. Why does this ring buffer need no critical section?
3. Why must the interrupt store the character before moving `rx_in`?
4. What does `"\b \b"` do on a terminal?
5. What do you change to add a command?

### Answers

1. Empty: `rx_in == rx_out`. Full: the next `rx_in` would equal `rx_out`; one slot is kept free.
2. Each index has one writer, and each side only reads the other's index with a single load.
3. Otherwise `main()` could see the new index and read the slot before the character is in it.
4. Moves the cursor left, prints a space over the old character, and moves left again.
5. Write one function and add one row to `commands[]`; `help` lists it automatically.
