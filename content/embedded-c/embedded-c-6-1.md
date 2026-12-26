---
id: embedded-c-6-1
course: embedded-c
status: published
writer: PinForge team
test: run 1300ms; expect uart0 "plain:     expected"; expect uart0 "plain: some updates were lost"; expect uart0 ", lost 0\r\nprotected: nothing was lost"
tested: 2026-12-22
seo_title: Embedded C - interrupt handlers and shared data, race conditions and critical sections
description: Why a variable changed by both main() and an interrupt handler loses updates, shown live on an LPC1768 - load, add, store and the interrupt in between - and how a short critical section with __disable_irq() fixes it. Plus the single-writer and flag patterns.
---
# Interrupt handlers and shared data

## What you will build

A program in which the main loop and the SysTick interrupt both add 1 to the same counter, as fast as they can, for half a second. Then it checks whether the counter equals the number of additions. First without protection, then with:

```text
plain:     expected 52319, got 52275, lost 44
plain: some updates were lost
protected: expected 55229, got 55229, lost 0
protected: nothing was lost
```

(Your exact numbers depend on how fast the loop runs; the verdicts do not.) Out of 500 interrupts, 91 of their additions vanish, with no error and no warning. Then two instructions fix it.

### What you will learn

- Why `count++` is three steps, not one.
- How an interrupt landing between those steps loses an update: a race condition.
- How a critical section (`__disable_irq()` … `__enable_irq()`) makes the steps uninterruptible.
- Which shared variables are safe without protection: single writers and flags.
- Why critical sections must be short.

### Before you start

Lesson 3.3 (`volatile`) and the SysTick counter used in every lab. Interrupts themselves are covered in the LPC1768 course, Module 5.

## In simple words

> An interrupt can stop `main()` between any two instructions. If `main()` was halfway through changing a variable that the interrupt also changes, one of the two changes is lost.

Picture two people updating the same score on a whiteboard. You read "10", turn to pick up the pen, and meanwhile someone else wipes it and writes "11". You turn back and write "11" too, because you read 10. The score should be 12. Nobody made a mistake on their own; the problem is the moment in between.

### Words to know

| Word | Meaning |
|---|---|
| Race condition | A bug that depends on the exact moment something happens |
| Read-modify-write | Load a value, change it, store it back: three steps |
| Critical section | Code that runs with interrupts held off, so nothing can split it |
| Atomic | Done in one step that nothing can interrupt |
| ISR | Interrupt service routine: the handler function |

## How it works

### count++ is three instructions

```c
total++;
```

on a Cortex-M3 becomes:

```text
ldr  r3, [total]     ; 1. load the value from RAM
adds r3, #1          ; 2. add 1 in a register
str  r3, [total]     ; 3. store it back
```

An interrupt can arrive after any of them.

### The lost update

```flow
@dir down
@caption An interrupt between load and store
m1[main: load total = 100] -> i[SysTick: total = 101] : interrupt
i -> m2[main: add 1 to its copy: 101] : return
m2 -> m3[main: store 101] -> x(total is 101,\nbut two additions happened)
```

The interrupt's addition is overwritten by main's stale copy. It happens only when the interrupt lands in the two-instruction gap, which is why such bugs pass most tests and appear "randomly" in the field.

The main loop also does a little other work on each pass, a different amount each time (the short `for` loop with `by_main & 3`), as a real program does. Without it, the loop and the 1 ms tick can fall into step: the tick then always arrives at the same instruction, and if that instruction is outside the load, add and store, nothing is ever lost. The bug is still there, only hidden, and it comes back the day the timing changes. (The first version of this lesson showed exactly that after the simulator's instruction timing was made more exact.)

### The fix: a critical section

```c
__disable_irq();     /* cpsid i: interrupts wait */
total++;
__enable_irq();      /* cpsie i: a waiting interrupt runs now */
```

While interrupts are disabled, the SysTick interrupt is not lost: it waits as *pending*, and runs the moment `__enable_irq()` executes. The three steps can no longer be split.

### Keep it short

Every microsecond spent with interrupts off is a microsecond of delay for every interrupt in the system. If a critical section lasted longer than 1 ms, SysTick would fire twice while waiting, but only run once: a tick would be lost. Protect the few instructions that touch the shared variable, and nothing else: no printing, no waiting, no loops.

### When protection is not needed

| Pattern | Example | Safe? |
|---|---|---|
| Single writer, 32-bit or smaller | ISR does `ms++`, main only reads `ms` | Yes: an aligned 32-bit read is one instruction |
| Flag set by ISR, cleared by main | ISR: `ready = 1;` main: `if (ready) { ready = 0; … }` | Yes, if only the ISR sets it and only main clears it |
| Both sides read-modify-write | `total++` in both | **No**: needs a critical section |
| Value wider than 32 bits | A `uint64_t` counter | **No**: it takes two loads, and can be read half-old, half-new |
| Two related variables | Seconds and milliseconds | **No**: read both inside one critical section |

That is why `ms` in every lab needs only `volatile`: only the interrupt writes it.

### Registers have the same problem

`LPC_GPIO1->FIOPIN ^= LED` in `main()` is also load, change, store. If an interrupt changes another pin of port 1 in between, main writes the old value back and undoes it. `FIOSET` and `FIOCLR` (lesson 2.2) change only the bits you write, in one store: no race.

### On a real board

Real chips behave exactly like this, and worse: more interrupts, at more random moments. Race conditions are among the hardest bugs to find on hardware because they rarely repeat. The habit that prevents them is simple: list every variable touched by an interrupt and ask, for each one, who writes it.

## The registers, explained

| Instruction or register | What it does |
|---|---|
| `cpsid i` (`__disable_irq()`) | Sets PRIMASK: no interrupt with configurable priority may run |
| `cpsie i` (`__enable_irq()`) | Clears PRIMASK: pending interrupts run now |
| `SysTick->CTRL = 7` | Counter on, interrupt on, processor clock |
| `SysTick->LOAD = 3999` | 4000 cycles at 4 MHz: an interrupt every 1 ms |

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

static volatile uint32_t ms;        /* written only by the interrupt: safe */
static volatile uint32_t total;     /* written by main AND the interrupt: dangerous */
static volatile uint32_t by_isr;    /* written only by the interrupt */

void SysTick_Handler(void) {
    ms++;
    total++;                        /* the interrupt adds 1 every millisecond */
    by_isr++;
}

static void trial(const char *name, int protect) {
    __disable_irq(); total = 0; by_isr = 0; __enable_irq();

    uint32_t by_main = 0, t0 = ms;
    while (ms - t0 < 500) {
        if (protect) {
            __disable_irq();        /* critical section: nothing can split it */
            total++;
            __enable_irq();
        } else {
            total++;                /* load, add, store: an interrupt can land in between */
        }
        by_main++;
        for (volatile uint32_t w = 0; w < (by_main & 3); w++) { }   /* other work: 0 to 3 rounds, a little different every pass */
    }

    __disable_irq();                /* read both counters at the same moment */
    uint32_t got = total, want = by_main + by_isr;
    __enable_irq();

    puts_(name); puts_(": ");
    if (name[0] == 'p' && name[1] == 'l') puts_("    ");      /* line the numbers up */
    puts_("expected "); put_uint(want); puts_(", got "); put_uint(got);
    puts_(", lost "); put_uint(want - got); puts_("\r\n");
    puts_(name); puts_(want == got ? ": nothing was lost\r\n" : ": some updates were lost\r\n");
}

int main(void) {
    uart0_init();
    SysTick->LOAD = 4000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;

    trial("plain", 0);
    trial("protected", 1);

    for (;;) { }
}
```

### Line by line

1. `total` is the shared variable; `by_isr` and `by_main` count the additions each side made, so we know the right answer.
2. `SysTick_Handler()` adds 1 to `total` every millisecond.
3. In the plain trial, `main()` adds to `total` with no protection; in the protected trial, inside a critical section.
4. The counters are reset and read with interrupts off, so the check itself has no race.
5. `want - got` is the number of updates the race destroyed.

## Try it

[Open in simulator](/simulator/?lesson=embedded-c-6-1)

### Your task, step by step

1. Run the plain trial alone. Note how many updates are lost.
2. Run it again for 2 seconds instead of 0.5. About four times as many are lost (180 in the simulator): roughly the same share of interrupts each time.
3. Add the critical section. Lost: 0.

### Experiments

- **Protect the wrong thing.** Put the critical section around `by_main++` instead of `total++`. Updates are lost again.
- **A long critical section.** Inside the protected branch, add a busy loop that lasts 2 ms. Count the SysTick interrupts: some are now lost, because a pending interrupt is only remembered once.
- **Read 64 bits.** Make `total` a `uint64_t` written only by the interrupt, and read it in `main()` without protection. Why can the read still be wrong?

## Mistakes the simulator catches

- **A counter that is slightly low.** What you see: totals a little smaller than expected, by a different amount each run on real hardware. Why: read-modify-write from both sides. Fix: a critical section, or make one side the only writer.
- **A frozen loop.** What you see: `while (!ready);` never ends although the interrupt sets `ready`. Why: `ready` is not `volatile`, so the compiler reads it once (lesson 3.3). Fix: `volatile`.
- **A forgotten enable.** What you see: the program stops reacting and the millisecond counter stops. Why: `__disable_irq()` with no matching `__enable_irq()` on one path, such as an early `return`. Fix: one way in, one way out of every critical section.

## Check yourself

1. Why can `total++` lose an update when an interrupt also does `total++`?
2. What happens to an interrupt that arrives while interrupts are disabled?
3. Why does `ms` in the labs need `volatile` but no critical section?
4. Why must a critical section be short?
5. Which is safer for an LED that an interrupt might also change: `FIOPIN ^= LED` or `FIOSET = LED`?

### Answers

1. It is load, add, store. If the interrupt runs between the load and the store, main stores its stale value over the interrupt's result.
2. It waits as pending and runs as soon as interrupts are enabled again.
3. Only the interrupt writes it, and a 32-bit aligned read is a single instruction, so main always reads a whole value.
4. Every interrupt is delayed while it runs, and an interrupt that fires twice while waiting is only run once.
5. `FIOSET = LED`: one store that changes only that bit, so nothing can come between a read and a write.
