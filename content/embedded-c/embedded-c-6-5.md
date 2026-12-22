---
id: embedded-c-6-5
course: embedded-c
status: published
writer: PinForge team
circuit: led P1.18 green; btn P2.10
starter: yes
test: run 1100ms; expect uart0 "ready"; expect toggles P1.18 >= 2
tested: 2026-12-22
seo_title: Embedded C module test - blink, button and UART together, with interrupts and no blocking
description: The Module 6 test of the Embedded C course. One LPC1768 program that blinks an LED, pauses it with a debounced GPIO-interrupt button and takes commands over a UART ring buffer, all at once and with nothing that waits. Checked automatically in PinForge.
---
# Module test: blink, button and UART together

## What you will build

One program that does three jobs at the same time:

- The green LED on P1.18 **blinks**: it changes every 500 ms.
- The button on P2.10 **pauses and resumes** the blinking. While paused, the LED is off. Each press prints `paused` or `running`.
- UART0 is a **command line**: `rate 100` makes the LED change every 100 ms, `status` reports the state, anything else is answered with `unknown command:`.

```text
ready
> rate 100
rate 100 ms
> rate 5
rate: give 50 to 2000 ms
>
paused
> status
paused, rate 100 ms, presses 1
> fly
unknown command: fly
>
running
>
```

This is a test: PinForge checks your program automatically and tells you which part does not work yet. This lesson does not give you the solution; it gives you the requirements, a plan and the pieces. The starter already contains the parts you have built before (the printing, the line editor and the task loop), so the work is in joining them up.

### What this test checks

- A GPIO interrupt that counts presses, debounced on both edges (lesson 6.3).
- A receive interrupt that fills a ring buffer (lesson 6.4).
- Data shared between interrupts and `main()` with one writer each (lesson 6.1).
- Tasks that never wait (lesson 6.2).
- A number parsed and checked before it is used (lessons 5.1 and 6.4).

### Before you start

All of Module 6. If one of the lessons above feels shaky, read it again first.

## In simple words

> The interrupts only collect: one counts presses, the other stores characters. `main()` runs short tasks that look at what was collected and decide what to do. Nothing ever waits.

That split is the whole idea of this module. An interrupt is fast and short; it records that something happened. A task runs a moment later, in `main()`, where it is safe to print, to change state and to take time.

### Words to know

| Word | Meaning |
|---|---|
| Event | Something that happened: a press, a character |
| State | What the program remembers: paused or running, the rate |
| Owner | The one piece of code allowed to change a variable |
| Response time | How long after an event the program reacts |

## How it works

### The requirements, precisely

1. At the start, print `ready`, a new line and the prompt `> `.
2. The LED on P1.18 changes every 500 ms.
3. P2.10 uses a pin interrupt (port 2 interrupts arrive through `EINT3_IRQn`).
4. Typed characters are echoed, and Enter runs the line. Replies come at once: within 80 ms of Enter.
5. `rate N` with N from 50 to 2000 sets the time between LED changes and answers `rate N ms`. Any other value, or no number, gets `rate: give 50 to 2000 ms` and changes nothing.
6. A press while running prints `paused` on its own line, then a new prompt, and the LED stays off.
7. `status` prints `paused, rate 100 ms, presses 1`: the state, the rate and the number of presses.
8. Anything else gets `unknown command: ` and the command word.
9. The next press prints `running`, and the LED blinks again at the same rate.

The test types four commands, presses the button twice **with bounce on press and release**, and watches the LED and the Serial Monitor. Each requirement is one check, and each failed check says what it saw.

### A plan

```flow
@dir right
@caption Who writes what: every variable has one owner
b(button) -> h1[EINT3 handler:\npresses++] : edges
u(UART0) -> h2[UART0 handler:\nrx ring] : characters
h1 -> tb[task_button:\npaused, prints]
h2 -> ti[task_input:\nline editor, run_line]
ti -> r[(rate in\ntasks table)]
tb -> bl[task_blink:\nLED, unless paused]
r -> bl
```

1. **The handlers** (TODO 1 and 2): count clean presses; move characters into the ring.
2. **Enable them** (TODO 6): both edges of P2.10, `EINT3_IRQn`, `IER = 1`, `UART0_IRQn`.
3. **The button task** (TODO 4): it remembers how many presses it has handled. For each new one, flip `paused` and print.
4. **The blink task** (TODO 3): return at once while paused.
5. **The commands** (TODO 5): split the line, then handle `rate` and `status`.

### The pieces you need

| Piece | From lesson | Hint |
|---|---|---|
| Quiet-time debounce | 5.3 | A falling edge counts only 20 ms after the last edge of any kind |
| Ring buffer | 5.4 | Store first, then move `rx_in` |
| One writer each | 5.1 | The handler counts presses; `main()` owns `paused` |
| Change a task's period | 5.2 | `tasks[T_BLINK].period = n;` |
| Parse a number | 4.1 | The starter's `to_uint()` refuses letters and overflow |
| Split a line | 5.4 | End the word at the first space with `'\0'` |

### Why `paused` belongs to main()

You could flip `paused` inside the interrupt handler. Then the handler and `task_blink()` would both use it, and the handler would also have to switch the LED off and print, which it must not do. Counting in the handler and deciding in a task keeps the handler tiny and gives every variable exactly one writer, so no critical section is needed anywhere.

### Test your own code before the checks

- **Signals ▾ > Logic Analyzer** on P1.18: changes every 500 ms, then every 100 ms after `rate 100`, nothing while paused.
- Type `rate 100` while the LED blinks: the reply must come at once, not at the next blink.
- Hold the button down for a second: one press, one message.

### Where you will see this

A fan with a remote, a 3D printer's control board, a lab power supply: each reacts to buttons, accepts commands from a serial port or USB, and keeps an output running, all at once, on one small microcontroller with no operating system.

## The registers, explained

| Register | Bits | Use |
|---|---|---|
| `LPC_GPIOINT->IO2IntEnF` / `IO2IntEnR` | 10 | Interrupt on falling and rising edges of P2.10 |
| `LPC_GPIOINT->IO2IntStatF` / `StatR` | 10 | Which edge happened |
| `LPC_GPIOINT->IO2IntClr` | 10 | Clear the flags you read |
| `LPC_UART0->IER` | 0 | Receive data interrupt |
| `LPC_UART0->LSR` / `RBR` | 0 / 7:0 | A character is waiting / the character |
| NVIC | 21, 5 | `EINT3_IRQn`, `UART0_IRQn` |

## The code

The starting code. Open it in the simulator with the link below; your code is saved in the browser as you work.

```c
#include <stdint.h>
#include "lpc17xx.h"

/* Module 6 test: blink, button and UART together. LED on P1.18, button on P2.10 (to GND, internal pull-up),
   UART0 at 9600 baud 8N1. CCLK = 4 MHz, PCLK = 1 MHz. */
#define LED    (1u << 18)
#define BTN    (1u << 10)
#define QUIET  20                              /* ms without edges before a new press counts */

static void uart0_init(void) {
    LPC_PINCON->PINSEL0 = (LPC_PINCON->PINSEL0 & ~(0xFu << 4)) | (1u << 4) | (1u << 6);
    LPC_UART0->LCR = LCR_DLAB | 3; LPC_UART0->DLL = 6; LPC_UART0->DLM = 0;
    LPC_UART0->FDR = (12u << 4) | 1; LPC_UART0->LCR = 3; LPC_UART0->FCR = 7;
}
static void putc_(char c) { while (!(LPC_UART0->LSR & LSR_THRE)); LPC_UART0->THR = c; }
static void puts_(const char *s) { while (*s) putc_(*s++); }
static void put_uint(uint32_t v) { char d[10]; int n = 0; do { d[n++] = '0' + v % 10; v /= 10; } while (v); while (n) putc_(d[--n]); }

static volatile uint32_t ms;                   /* written only by SysTick */
void SysTick_Handler(void) { ms++; }

/* ---- the button ---- */
static volatile uint32_t presses;              /* written only by the handler */
static uint32_t last_edge;                     /* used only by the handler */

void EINT3_IRQHandler(void) {
    /* TODO 1: read IO2IntStatR and IO2IntStatF, clear them with IO2IntClr.
               For an edge on P2.10: count a press when it is a falling edge and the last edge
               was at least QUIET ms ago; then remember the time of this edge. */
}

/* ---- received characters ---- */
#define RX_SIZE 64
static volatile char rx[RX_SIZE];
static volatile uint32_t rx_in, rx_out;        /* rx_in: the handler only; rx_out: main() only */

void UART0_IRQHandler(void) {
    /* TODO 2: while LSR bit 0 (LSR_RDR) is set, read RBR and store it at rx[rx_in],
               then move rx_in on, unless the ring is full. */
}
static int rx_get(char *c) {                   /* 1 and a character, or 0 if the ring is empty */
    if (rx_out == rx_in) return 0;
    *c = rx[rx_out];
    rx_out = (rx_out + 1) % RX_SIZE;
    return 1;
}

/* ---- small helpers ---- */
static int same(const char *a, const char *b) { while (*a && *a == *b) { a++; b++; } return *a == *b; }
static int to_uint(const char *s, uint32_t *out) {      /* 1 for a whole number that fits, else 0 */
    uint32_t v = 0;
    if (!*s) return 0;
    for (; *s; s++) {
        if (*s < '0' || *s > '9') return 0;
        uint32_t d = (uint32_t)(*s - '0');
        if (v > (0xFFFFFFFFu - d) / 10) return 0;       /* it would overflow (lesson 5.1) */
        v = v * 10 + d;
    }
    *out = v;
    return 1;
}

/* ---- the tasks ---- */
static void task_blink(void);
static void task_button(void);
static void task_input(void);

struct task { void (*run)(void); uint32_t period; uint32_t last; };
enum { T_BLINK, T_BUTTON, T_INPUT, TASK_COUNT };
static struct task tasks[TASK_COUNT] = {
    [T_BLINK]  = { task_blink,  500, 0 },
    [T_BUTTON] = { task_button, 10,  0 },
    [T_INPUT]  = { task_input,  0,   0 },      /* every round of the loop */
};

static int paused;                             /* owned by main(): the handler only counts presses */
static char line[32];
static uint32_t len;

static void task_blink(void) {
    /* TODO 3: do nothing while paused */
    if (LPC_GPIO1->FIOPIN & LED) LPC_GPIO1->FIOCLR = LED; else LPC_GPIO1->FIOSET = LED;
}

static void task_button(void) {
    /* TODO 4: for each press the handler counted since the last call:
               flip paused, switch the LED off when pausing,
               and print "\r\npaused\r\n> " or "\r\nrunning\r\n> " */
}

static void run_line(char *s) {
    /* TODO 5: split the command word from its argument, then:
               rate N   N from 50 to 2000: set the blink period, print "rate N ms"
                        anything else: print "rate: give 50 to 2000 ms"
               status   print "running, rate 500 ms, presses 0" (or "paused, ...")      */
    puts_("unknown command: "); puts_(s); puts_("\r\n");
}

static void task_input(void) {                 /* the line editor from lab 6.4 */
    char c;
    while (rx_get(&c)) {
        if (c == '\r') {
            puts_("\r\n");
            line[len] = '\0';
            if (len) run_line(line);
            len = 0;
            puts_("> ");
        } else if (c == '\b' || c == 0x7F) {
            if (len) { len--; puts_("\b \b"); }
        } else if (c != '\n' && len < sizeof line - 1) {
            line[len++] = c;
            putc_(c);
        }
    }
}

int main(void) {
    uart0_init();
    LPC_GPIO1->FIODIR |= LED;
    SysTick->LOAD = 4000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;

    /* TODO 6: interrupts on both edges of P2.10 (clear old flags first) and EINT3_IRQn in the NVIC;
               the UART0 receive interrupt (IER) and UART0_IRQn in the NVIC */

    puts_("ready\r\n> ");
    for (;;) {
        for (uint32_t i = 0; i < TASK_COUNT; i++) {
            struct task *t = &tasks[i];
            if (ms - t->last >= t->period) { t->last += t->period; t->run(); }
        }
    }
}
```

### What the starter already does

1. Sets up UART0 at 9600 baud and gives `putc_()`, `puts_()` and `put_uint()`.
2. Runs the 1 ms SysTick tick.
3. Has the ring buffer's storage and `rx_get()` for the reading side.
4. Has `same()` and `to_uint()` for the commands.
5. Has the task table and the super loop: the LED already changes every 500 ms.
6. Has the line editor in `task_input()`, which calls `run_line()` at Enter. For now `run_line()` answers every command with `unknown command`.

Building shows a few warnings that `same`, `to_uint`, `put_uint`, `paused` and `last_edge` are not used yet: they disappear as you complete the TODOs.

### What you must add

- **TODO 1:** the EINT3 handler: clear the flags, count debounced presses. About six lines.
- **TODO 2:** the UART0 handler: fill the ring. About five lines.
- **TODO 3:** one line in `task_blink()`.
- **TODO 4:** the button task: about eight lines.
- **TODO 5:** `rate` and `status` in `run_line()`: about fifteen lines.
- **TODO 6:** enable the two interrupts: about six lines.

## Try it

[Open in simulator](/simulator/?problem=embedded-c-6-5)

### Step by step

1. The test opens in PinForge's problem mode, with this circuit and the starting code.
2. Do TODO 2 and TODO 6 (the UART part) first and press **Check my work**: the echo and the unknown-command checks should pass.
3. Do TODO 5: the rate checks pass.
4. Do TODO 1, 3 and 4: the button checks pass.
5. Each check shows a tick, or a message saying what went wrong and where to look.

If you are stuck, open the **Hints** tab. Try without it first. The **Solution** tab opens when every check passes.

## Mistakes the simulator catches

- **A double press.** What you see: one press prints `paused` and then `running`. Why: only falling edges are enabled, so bounce at release looks like a new press. Fix: enable both edges and update the last-edge time on every edge.
- **Late replies.** What you see: `rate 100 ms` arrives long after Enter. Why: a task waits, for example a delay inside `task_blink()`. Fix: tasks only do a little work and return.
- **A frozen program.** What you see: nothing reacts after the first press or the first character. Why: a handler does not clear its flag, so it runs again at once, forever. Fix: write `IO2IntClr`; read every character from `RBR`.
- **A rate of 5.** What you see: `rate 5` is accepted and the LED flickers. Why: the range was not checked. Fix: refuse anything outside 50 to 2000.

## Check yourself

1. Why does the EINT3 handler only count, instead of pausing the LED itself?
2. Why do `presses` and `rx_in` need no critical section?
3. How does the new rate reach the blink task?
4. What would a `delay_ms(100)` inside `task_blink()` do to the command line?
5. Why must the debounce also see rising edges?

### Answers

1. So it stays short and `paused` has a single owner, `main()`. Printing and changing state belong in a task.
2. Each has one writer (its handler), and `main()` reads it with a single 32-bit load.
3. `run_line()` writes it into `tasks[T_BLINK].period`, which the super loop uses for the next run.
4. Every reply, and every echoed character, could be delayed by up to 100 ms.
5. Bounce at release includes falling edges; the rising edge at release restarts the quiet time, so those are ignored.
