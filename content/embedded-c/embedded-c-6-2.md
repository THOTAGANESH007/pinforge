---
id: embedded-c-6-2
course: embedded-c
status: published
writer: PinForge team
circuit: led P1.18 green; led P1.20 yellow; btn P2.10
test: run 1050ms; expect uart0 "uptime 1 s, presses 0"; mark; run 1000ms; expect toggles P1.18 >= 3; press P2.10; run 60ms; release P2.10; run 60ms; expect high P1.20; press P2.10; run 60ms; expect low P1.20; release P2.10; run 900ms; expect uart0 "uptime 3 s, presses 2"
tested: 2026-12-22
seo_title: Embedded C - a super loop of tasks without blocking, using a task table and function pointers
description: How to run several jobs at once on a microcontroller with no operating system - a heartbeat LED, a debounced button and a once-a-second report - each as a short task in a table of function pointers, scheduled by elapsed time in a super loop on the LPC1768.
---
# A super loop of tasks without blocking

## What you will build

One program doing three jobs at the same time, with no operating system:

| Task | Every | Does |
|---|---|---|
| Heartbeat | 250 ms | Toggles the green LED on P1.18 |
| Button | 10 ms | Reads P2.10, debounces it, and toggles the yellow LED on P1.20 on each clean press |
| Report | 1000 ms | Prints the uptime and the number of presses |

```text
uptime 1 s, presses 0
uptime 2 s, presses 0
uptime 3 s, presses 2
```

The heartbeat never stutters while you press the button, and no press is missed while the report prints.

### What you will learn

- Why `delay_ms()` inside a job stops every other job.
- How to split a program into short tasks that never wait.
- How to schedule tasks by elapsed time, with one `ms` counter.
- What a function pointer is, and how a table of them makes a tiny scheduler.
- How `static` local variables keep a task's state between calls.

### Before you start

Lesson 4.3 (non-blocking timing), lab 2.6 (button edges) and lesson 6.1 (`ms` written only by the interrupt).

## In simple words

> Instead of one long program that waits, write several tiny jobs that each check "is it my turn?", do a little work, and leave. A loop calls them all, over and over, thousands of times a second.

Think of a cook with three pans. A cook who stands watching one pan for ten minutes burns the other two. A good cook glances at each pan in turn, stirs if needed, and moves on. Each glance is short, so every pan gets attention often.

### Words to know

| Word | Meaning |
|---|---|
| Super loop | The endless `for (;;)` that calls every task in turn |
| Task | A short function that does one job and returns quickly |
| Blocking | Waiting inside a function, so nothing else can run |
| Period | How often a task should run |
| Function pointer | A variable that holds the address of a function, so it can be called later |

## How it works

### Why blocking fails

With blocking code, the heartbeat would be:

```c
LED on; delay_ms(250); LED off; delay_ms(250);
```

While it sits in `delay_ms()`, nobody reads the button. A press shorter than 250 ms can be missed completely. Add a second blocking job and the two slow each other down.

### Every task asks "is it my turn?"

Each task has a period and the time it last ran. The loop checks each one:

```c
if (ms - t->last >= t->period) {    /* elapsed time, safe across the wrap (lesson 5.1) */
    t->last += t->period;           /* the next slot, on a fixed timeline */
    t->run();
}
```

`t->last += t->period` rather than `t->last = ms` keeps the average rate exact even when a task is late, the same trick as lab 5.4.

```flow
@dir right
@caption The super loop: thousands of rounds a second
l[for each task] -> c{its turn?} -> r[run it:\na few microseconds] : yes
c -> n[next task] : no
r -> n
n -> l
```

### A table of function pointers

A function's name, without brackets, is its address. You can store it in a variable and call it later:

```c
void (*run)(void) = task_blink;   /* run holds the address of task_blink */
run();                            /* calls task_blink */
```

Read `void (*run)(void)` from the name outwards: `run` is a pointer to a function that takes nothing and returns nothing. Put one in a struct with the timing, and the whole schedule becomes a table:

```c
struct task { void (*run)(void); uint32_t period; uint32_t last; };

static struct task tasks[] = {
    { task_blink,  250,  0 },
    { task_button, 10,   0 },
    { task_report, 1000, 0 },
};
```

Adding a fourth job means writing one function and adding one row.

### Static locals: memory that stays

A task runs and returns, so its normal local variables are gone between calls. A `static` local lives for the whole program, but only the task can see it:

```c
static void task_report(void) {
    static uint32_t seconds;    /* starts at 0, keeps its value between calls */
    seconds++;
    ...
}
```

### Debouncing as a task

The button task runs every 10 ms and accepts a new state only after it has been seen 3 samples in a row: 30 ms of steady contact. Contact bounce, which lasts a few milliseconds, never gets that far.

### The slowest task sets the limit

Every task must return quickly. The report task is the slow one: printing a 23-character line at 9600 baud takes about 24 ms, because `putc_()` waits for the UART. During that time the button task is late, and catches up afterwards. Real programs avoid this with a transmit buffer filled by the task and emptied by the UART interrupt. Lab 6.4 builds the receive side of that idea.

### Where you will see this

Most small products, such as remote controls, kitchen scales and chargers, run exactly this: a super loop with a handful of timed tasks and a few interrupts. When the jobs become many and their timing strict, engineers move to a real-time operating system such as FreeRTOS, which adds priorities and lets tasks wait without blocking each other.

### On a real board

Everything here runs unchanged. A logic analyzer on the heartbeat pin shows a steady 2 Hz square wave whatever the button and the report do.

## The registers, explained

```bits
FIO1PIN
20 P1.20 = yellow LED, toggled by each press
18 P1.18 = green LED, the heartbeat
```

| Register | Use |
|---|---|
| `LPC_GPIO1->FIODIR` | P1.18 and P1.20 as outputs |
| `LPC_GPIO1->FIOSET` / `FIOCLR` | Turn an LED on or off without touching other pins |
| `LPC_GPIO2->FIOPIN` bit 10 | The button, LOW when pressed |
| SysTick | The 1 ms counter every task's timing is based on |

## The code

```c
#include <stdint.h>
#include "lpc17xx.h"

/* ---- UART0 at 9600 8N1 and printing (lesson 1.4) ---- */
static void uart0_init(void) {
    LPC_PINCON->PINSEL0 = (LPC_PINCON->PINSEL0 & ~(0xFu << 4)) | (1u << 4) | (1u << 6);
    LPC_UART0->LCR = LCR_DLAB | 3; LPC_UART0->DLL = 6; LPC_UART0->DLM = 0;
    LPC_UART0->FDR = (12u << 4) | 1; LPC_UART0->LCR = 3; LPC_UART0->FCR = 7;
}
static void putc_(char c) { while (!(LPC_UART0->LSR & LSR_THRE)); LPC_UART0->THR = c; }
static void puts_(const char *s) { while (*s) putc_(*s++); }
static void put_uint(uint32_t v) { char d[10]; int n = 0; do { d[n++] = '0' + v % 10; v /= 10; } while (v); while (n) putc_(d[--n]); }

static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }

#define LED_BEAT  (1u << 18)       /* P1.18, green: the heartbeat */
#define LED_LAMP  (1u << 20)       /* P1.20, yellow: toggled by the button */
#define BTN       (1u << 10)       /* P2.10, pressed = LOW */

static void toggle(uint32_t bit) {
    if (LPC_GPIO1->FIOPIN & bit) LPC_GPIO1->FIOCLR = bit; else LPC_GPIO1->FIOSET = bit;
}

static uint32_t presses;

/* ---- the tasks: each one is short and never waits ---- */
static void task_blink(void) { toggle(LED_BEAT); }

static void task_button(void) {               /* every 10 ms */
    static int state, count;                  /* the debounced state, and how long raw has differed */
    int raw = !(LPC_GPIO2->FIOPIN & BTN);
    if (raw == state) { count = 0; return; }
    if (++count < 3) return;                  /* not steady for 30 ms yet */
    state = raw;
    count = 0;
    if (state) { presses++; toggle(LED_LAMP); }   /* a new, clean press */
}

static void task_report(void) {               /* every second */
    static uint32_t seconds;
    seconds++;
    puts_("uptime "); put_uint(seconds); puts_(" s, presses "); put_uint(presses); puts_("\r\n");
}

/* ---- the schedule ---- */
struct task { void (*run)(void); uint32_t period; uint32_t last; };

static struct task tasks[] = {
    { task_blink,  250,  0 },
    { task_button, 10,   0 },
    { task_report, 1000, 0 },
};
#define TASK_COUNT (sizeof tasks / sizeof tasks[0])

int main(void) {
    uart0_init();
    SysTick->LOAD = 4000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;
    LPC_GPIO1->FIODIR |= LED_BEAT | LED_LAMP;
    LPC_GPIO2->FIODIR &= ~BTN;

    for (;;) {                                /* the super loop */
        for (uint32_t i = 0; i < TASK_COUNT; i++) {
            struct task *t = &tasks[i];
            if (ms - t->last >= t->period) {  /* its turn? */
                t->last += t->period;
                t->run();
            }
        }
    }
}
```

### Line by line

1. `toggle()` flips one LED with SET or CLR, never a read-modify-write of FIOPIN.
2. `task_blink()` is one line: the scheduler decides when it runs.
3. `task_button()` keeps its debounced state and counter in `static` locals, and counts only clean presses.
4. `task_report()` keeps its own seconds count.
5. `tasks[]` is the whole schedule: which function, how often, and when it last ran.
6. `TASK_COUNT` lets the compiler count the rows, so adding a task needs no other change.
7. The super loop asks each task "is it your turn?" and runs it if so.

## Try it

[Open in simulator](/simulator/?lesson=embedded-c-6-2)

### Your task, step by step

1. Write `task_blink()` and the scheduler with only that one task. The green LED blinks at 2 Hz.
2. Add `task_report()`. The Serial Monitor counts seconds; the blinking is unchanged.
3. Add `task_button()`. Each press toggles the yellow LED and the report counts it.
4. **Signals ▾ > Logic Analyzer** on P1.18: press the button many times; the heartbeat stays perfectly regular.

### Experiments

- **Break it on purpose.** Add a 300 ms wait, `uint32_t t0 = ms; while (ms - t0 < 300);`, inside `task_report()`. Quick presses are now missed, and the heartbeat jumps.
- **A fourth task.** Write `task_fast()` that toggles another LED every 50 ms, and add one row to the table.
- **Measure idle time.** Count the super loop's rounds in a variable and print the count each second. Most rounds find nothing to do: that spare time is what lets you add more tasks.

## Mistakes the simulator catches

- **A task that waits.** What you see: other LEDs freeze or presses are missed. Why: a `delay_ms()` or a `while` loop inside a task. Fix: split the job into steps and remember the step in a `static` variable.
- **A task that forgets.** What you see: the debounce never accepts a press. Why: `state` and `count` were normal locals, reset on every call. Fix: `static`.
- **Drifting timing.** What you see: the heartbeat slowly falls behind the uptime. Why: `t->last = ms` instead of `t->last += t->period`, so every late start delays all later ones. Fix: add the period.

## Check yourself

1. Why does a `delay_ms(250)` inside one task harm the others?
2. What does `void (*run)(void)` declare?
3. Why does `task_button()` use `static` locals?
4. Why `t->last += t->period` instead of `t->last = ms`?
5. Which task here takes the longest, and why?

### Answers

1. The super loop cannot call any other task until it returns.
2. A pointer named `run` to a function that takes no arguments and returns nothing.
3. Its state must survive between calls; normal locals are lost when the function returns.
4. It keeps every run on a fixed timeline, so lateness does not add up.
5. `task_report()`: `putc_()` waits for the UART to send each character, about 1 ms each at 9600 baud.
