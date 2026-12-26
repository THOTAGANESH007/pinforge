---
id: embedded-c-3-3
course: embedded-c
status: published
writer: PinForge team
circuit: led P1.18 green
test: run 1500ms; expect uart0 "plain loop of 100000:    0 ms"; expect uart0 "volatile loop of 100000:"; expect uart0 "the compiler removed the plain loop"; mark; run 2100ms; expect period P1.18 500ms 3%
tested: 2026-12-22
seo_title: volatile in embedded C - why the compiler deletes your delay loop, and how volatile stops it
description: An optimising compiler removes code that has no visible effect, which is right for normal variables and wrong for registers, interrupt flags and delay loops. A program that times the same loop with and without volatile, and the three places embedded code needs it.
---
# volatile: when the compiler deletes your loop

## What you will build

A program that runs the same empty counting loop twice, once with a plain counter and once with a `volatile` one, and times both with SysTick:

```text
plain loop of 100000:    0 ms
volatile loop of 100000: 352 ms
the compiler removed the plain loop
```

Same C, one keyword apart, and one of them takes no time at all. Then the LED blinks, timed by a millisecond counter that only works because it is `volatile`.

### What you will learn

- What an optimising compiler is allowed to remove.
- Why that is right for normal code and wrong for hardware.
- What `volatile` tells the compiler, exactly.
- The three places embedded code needs `volatile`: registers, variables shared with interrupts, and delay loops.
- What `volatile` does **not** do.

### Before you start

Lessons 3.1 and 3.2: pointers and registers as addresses.

## In simple words

> The compiler is a very clever editor. If a line has no effect it can see, it deletes it to make your program faster. `volatile` is a note on a variable that says: "you cannot see the effects of this; do every read and write exactly as I wrote them".

The compiler reasons about your program as if nothing else exists: only your code changes variables, and only your code looks at them. That is true on a PC most of the time. On a microcontroller it is false in three places: a register changes by itself (a pin goes LOW, a flag sets), an interrupt changes a variable behind the main loop's back, and a "useless" loop is there only to waste time.

Think of a secretary who tidies your desk while you are away. A pile of blank paper looks useless, so it goes in the bin. But you were using it to keep a window from closing. `volatile` is the "do not touch" sticker.

### Words to know

| Word | Meaning |
|---|---|
| Optimiser | The part of the compiler that makes code smaller or faster |
| `-Os` | Optimise for size: the setting PinForge's Run uses, as most firmware does |
| Dead code | Code whose result is never used: the optimiser removes it |
| Side effect | An effect outside the code: a pin changes, a flag clears |
| `volatile` | Every access really happens, in order, and is never cached in a CPU register |
| Interrupt | Code that runs between two instructions of the main loop (Module 6) |

## How it works

### What the optimiser sees

```c
static void wait_plain(uint32_t n) {
    for (uint32_t i = 0; i < n; i++) { }
}
```

The loop changes only `i`, and nobody reads `i` afterwards. The result is the same with or without the loop, so the compiler deletes it. `wait_plain(100000)` becomes a function that returns at once. The program is correct C: the optimiser did nothing wrong. Your intention, "spend time", is simply not something C can express without help.

### What volatile changes

```c
static void wait_volatile(uint32_t n) {
    for (volatile uint32_t i = 0; i < n; i++) { }
}
```

Now each read and each write of `i` must really happen, in order, in memory. The loop survives: about eleven CPU cycles per pass (two loads and a store of `i` on the stack, the add, the compare and the branches, as a real LPC1768 runs them), so 100 000 passes at 4 MHz take about 280 ms.

| Loop | What the compiler made | Time for 100 000 |
|---|---|---|
| plain `uint32_t i` | nothing | 0 ms |
| `volatile uint32_t i` | load, add, store, compare, every pass | about 280 ms |

### The three places you need volatile

**1. Registers.** `REG32()` and every header use `volatile` (lesson 3.2). Without it, `while (!(LSR & THRE));` could read the register once, keep the value in a CPU register, and spin forever even after the UART is ready.

**2. Variables shared with an interrupt.** The millisecond counter:

```c
static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }
static void delay_ms(uint32_t n) { uint32_t t = ms; while (ms - t < n); }
```

Inside `delay_ms()`, nothing in the loop changes `ms`. Without `volatile`, the compiler may read it once and loop forever on that copy: the LED switches on and never off. The interrupt does change it, but the compiler cannot know that.

**3. Delay loops.** As measured above. In practice, prefer a timer (`delay_ms()` on SysTick) to a counting loop: its timing does not change with the clock or the optimiser.

### What volatile does not do

| Myth | Truth |
|---|---|
| "volatile makes it thread-safe" | No: `ms++` is still read, add, write; an interrupt can come between them (lesson 6.1) |
| "volatile makes it faster" | No: it makes it slower, on purpose |
| "put volatile everywhere to be safe" | No: it stops useful optimisation; use it exactly where something outside the code is involved |

### Where you will see this

Every hardware header declares its registers `volatile`. Every flag set in an interrupt and read in the main loop is `volatile`. "Works in debug, breaks in release" is the classic symptom of a missing `volatile`: debug builds do not optimise (the PinForge debugger's "All variables" build is one), release builds do.

### On a real board

Exactly the same: the optimiser does not know about the board. The loop timing in cycles is the same too, but a real LPC1768 running from flash at 100 MHz adds flash wait states, which is one more reason counting loops are a poor way to keep time.

## The registers, explained

| Register | Why it must be volatile |
|---|---|
| `SysTick->CTRL`, `->LOAD`, `->VAL` | VAL counts by itself; CTRL's COUNTFLAG clears when read |
| `LPC_GPIO1->FIOSET` | Each write switches pins: two writes must stay two |
| `LPC_UART0->LSR` | THRE changes when the UART finishes sending: it must be re-read every pass |
| `ms` (a variable, not a register) | Changed by SysTick_Handler, read by the main loop |

## The code

```c
#include <stdint.h>
#include "lpc17xx.h"

/* ---- UART0 at 9600 8N1, and printing functions (lesson 1.4) ---- */
static void uart0_init(void) {
    LPC_PINCON->PINSEL0 = (LPC_PINCON->PINSEL0 & ~(0xFu << 4)) | (1u << 4) | (1u << 6);
    LPC_UART0->LCR = LCR_DLAB | 3; LPC_UART0->DLL = 6; LPC_UART0->DLM = 0;
    LPC_UART0->FDR = (12u << 4) | 1; LPC_UART0->LCR = 3; LPC_UART0->FCR = 7;
}
static void putc_(char c) { while (!(LPC_UART0->LSR & LSR_THRE)); LPC_UART0->THR = c; }
static void puts_(const char *s) { while (*s) putc_(*s++); }
static void put_dec(uint32_t v) { char d[10]; int n = 0; do { d[n++] = '0' + v % 10; v /= 10; } while (v); while (n) putc_(d[--n]); }

/* the millisecond counter: changed by the interrupt, so volatile */
static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }
static void delay_ms(uint32_t n) { uint32_t t = ms; while (ms - t < n); }

/* two "waits" that differ by one keyword */
static void wait_plain(uint32_t n)    { for (uint32_t i = 0; i < n; i++) { } }
static void wait_volatile(uint32_t n) { for (volatile uint32_t i = 0; i < n; i++) { } }

#define LED (1u << 18)

int main(void) {
    uart0_init();
    SysTick->LOAD = 4000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;
    LPC_GPIO1->FIODIR |= LED;

    uint32_t t0 = ms;
    wait_plain(100000);
    uint32_t plain = ms - t0;

    t0 = ms;
    wait_volatile(100000);
    uint32_t vol = ms - t0;

    puts_("plain loop of 100000:    "); put_dec(plain); puts_(" ms\r\n");
    puts_("volatile loop of 100000: "); put_dec(vol);   puts_(" ms\r\n");
    if (plain == 0) puts_("the compiler removed the plain loop\r\n");

    for (;;) {                                         /* a blink timed by the volatile ms */
        LPC_GPIO1->FIOSET = LED; delay_ms(250);
        LPC_GPIO1->FIOCLR = LED; delay_ms(250);
    }
}
```

### Line by line

1. `static volatile uint32_t ms;` is shared between `SysTick_Handler()` and `delay_ms()`: it must be `volatile`.
2. `wait_plain()` counts with a normal variable; `wait_volatile()` with a `volatile` one. Nothing else differs.
3. `t0 = ms; ...; ms - t0` measures how many milliseconds each call took.
4. The two results are printed, and the program says what it found.
5. The loop blinks the LED with `delay_ms()`, which works because `ms` is `volatile`.

## Try it

[Open in simulator](/simulator/?lesson=embedded-c-3-3)

### Step by step

1. Build and Run. Read the three lines: 0 ms against about 280 ms.
2. Open the debugger (Debug) and choose **Build: All variables**, which turns optimisation off. Continue (F5): now the plain loop takes time too. Switch back to **Like Run**: 0 ms again. "Works in debug, breaks in release", live.
3. The LED blinks with a 500 ms period.

### Experiments

- **Remove volatile from ms.** Make it `static uint32_t ms;` and Run. The LED switches on and stays on: `delay_ms()` now waits on a copy that never changes. Put it back.
- **Use the result.** Make `wait_plain()` return `i` and print what it returns. Now the loop's result is used, and depending on the compiler it may calculate it without looping at all: measure it.
- **Double the count.** `wait_volatile(200000)` takes about twice as long. Change the clock (the LPC1768 course's Module 4) and it would change again: this is why timers beat loops.

## Mistakes the simulator catches

- **A flag without volatile.** What you see: the main loop never notices what the interrupt did, but only in the optimised build. Fix: `volatile` on every variable written in an interrupt and read elsewhere.
- **A delay loop without volatile.** What you see: no delay at all; the LED looks always on, or blinks far too fast. Fix: a `volatile` counter, or better, a timer.
- **Thinking volatile makes `x++` safe.** What you see: a counter shared with an interrupt sometimes loses counts. Fix: lesson 6.1's critical sections.

## Check yourself

1. Why is the compiler allowed to delete `for (uint32_t i = 0; i < n; i++) { }`?
2. What two promises does `volatile` make the compiler keep?
3. Name the three kinds of thing that need `volatile` in embedded C.
4. A program works when built for the debugger and fails in Run. What do you suspect first?
5. Does `volatile` stop an interrupt from changing a variable in the middle of `x++`?

### Answers

1. The loop has no effect that the rest of the program can see, so removing it gives the same result.
2. Every read and write really happens (none skipped, none cached in a CPU register), and they happen in the order written.
3. Hardware registers, variables shared with interrupt handlers, and loops that exist only to take time.
4. A missing `volatile`: the debug build does not optimise, the Run build does.
5. No. `volatile` only makes each access real; `x++` is still three steps, and an interrupt can come between them.
