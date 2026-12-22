---
id: embedded-c-6-3
course: embedded-c
status: published
writer: PinForge team
circuit: led P1.18 green; btn P2.10
test: run 50ms; expect uart0 "count presses on P2.10"; press P2.10; run 1ms; release P2.10; run 1ms; press P2.10; run 100ms; expect high P1.18; release P2.10; run 900ms; expect uart0 "at 1 s: presses 1, edges 4"; press P2.10; run 100ms; release P2.10; run 900ms; expect uart0 "at 2 s: presses 2, edges 6"; expect low P1.18
tested: 2026-12-22
seo_title: Embedded C lab - count button presses with a GPIO interrupt, debounce in the handler and sleep in main
description: Lab for Module 6. Count presses on the LPC1768's P2.10 with a pin interrupt instead of polling - a short EINT3 handler that debounces with a quiet time, counters shared safely with main(), a consistent snapshot in a critical section, and __WFI() to sleep between events.
---
# Lab: count presses with an interrupt

## What you will build

A button on P2.10 is watched by an interrupt instead of a polling loop. Every clean press toggles the green LED on P1.18 within microseconds. Once a second, if anything changed, `main()` prints the count:

```text
count presses on P2.10
at 1 s: presses 1, edges 4
at 2 s: presses 2, edges 6
```

The first press bounced: four edges, one press. Between events, `main()` sleeps.

### What you will learn

- How to write a short, safe interrupt handler in C.
- How the handler and `main()` share counters, and which rules from lesson 6.1 apply.
- How to debounce inside the handler with a quiet time.
- How to take a consistent snapshot of two related variables.
- How `__WFI()` lets the CPU sleep until the next interrupt.

### Before you start

Lessons 6.1 (shared data) and 6.2 (tasks). The GPIO interrupt registers are explained in detail in the LPC1768 course, lesson 5.4; here we use them and focus on the C.

## In simple words

> Instead of asking the button "are you pressed?" thousands of times a second, let the button tap the CPU on the shoulder when it changes. The CPU can sleep, or do other work, until then.

Polling is like checking your phone every few seconds for a message. An interrupt is the notification sound: you only look when something has arrived. Nothing is missed, even while you are busy with something else.

### Words to know

| Word | Meaning |
|---|---|
| Edge | A change of a pin: falling (HIGH to LOW) or rising (LOW to HIGH) |
| Interrupt handler | The function the hardware calls when the event happens |
| Quiet time | How long a pin must stay still before a new edge counts as a new press |
| Snapshot | A copy of several variables taken at one moment |
| `__WFI()` | Wait For Interrupt: the CPU sleeps until any interrupt arrives |

## How it works

### Who does what

```flow
@dir right
@caption The handler counts, main() reports
b(button\nP2.10) -> h[EINT3 handler:\ncount edges, debounce,\ntoggle LED] : any edge
h -> v[(presses, edges)]
v -> m[main: once a second,\nsnapshot and print]
m -> z[__WFI: sleep]
z -> m : any interrupt
```

The handler does only what must happen at once: count, decide whether it is a real press, toggle the LED. Printing is slow, so it stays in `main()`.

### The handler

```c
void EINT3_IRQHandler(void) {
    uint32_t r = LPC_GPIOINT->IO2IntStatR, f = LPC_GPIOINT->IO2IntStatF;
    LPC_GPIOINT->IO2IntClr = r | f;              /* clear what we saw, or it fires again at once */
    if (!((r | f) & BTN)) return;
    edges++;
    if ((f & BTN) && ms - last_edge >= QUIET) {   /* a falling edge after a quiet time */
        presses++;
        toggle the LED;
    }
    last_edge = ms;                               /* every edge pushes the quiet time back */
}
```

Two habits worth keeping:

1. **Clear the flag first.** If you forget, the interrupt stays pending and the handler runs again the moment it returns, forever.
2. **No waiting, no printing.** A handler that takes 20 ms blocks every lower-priority interrupt and the main program for 20 ms.

### Debouncing with a quiet time

A press is a falling edge that comes after at least 20 ms without any edge. Bounce edges arrive within a few milliseconds of each other, so each one pushes `last_edge` forward and is ignored. Enabling **both** edges matters: the rising edge at release also resets the quiet time, so bounce on release is not mistaken for a new press.

```text
pin:    HIGH ‾‾‾‾|_|‾|____________________|‾‾‾‾‾‾  (press with bounce, then release)
edges:       F R F                        R
counted:     ^ press (quiet before it)    the rest: less than 20 ms since the last edge
```

### Sharing the counters

| Variable | Written by | Read by | Protection |
|---|---|---|---|
| `ms` | SysTick handler | both | `volatile`; single writer |
| `presses`, `edges` | EINT3 handler | `main()` | `volatile`; single writer, **but** read as a pair |
| `last_edge` | EINT3 handler | EINT3 handler | none needed |

Each counter alone is safe to read. But "presses 1, edges 4" must describe the same moment: if an edge arrived between reading `presses` and `edges`, the report could be inconsistent. So `main()` copies both inside a short critical section (lesson 6.1), then prints the copies with interrupts on.

### Sleeping

```c
for (;;) {
    ... report if a second has passed and something changed ...
    __WFI();      /* sleep until the next interrupt: SysTick every 1 ms, or the button */
}
```

`__WFI()` stops the CPU until any interrupt. SysTick wakes it every millisecond to keep `ms` running; the button wakes it at once. On a real board, sleeping saves power. The deeper sleep modes are in the LPC1768 course, lesson 13.5.

### Polling or interrupt?

| | Polling (lessons 2.6 and 6.2) | Interrupt (this lab) |
|---|---|---|
| Reaction time | Up to one polling period | A few microseconds |
| CPU while idle | Busy checking | Can sleep |
| Very short pulses | Can be missed between polls | Caught as an edge |
| Complexity | Simple, all in one place | Shared data needs care |

Both are right in their place. A human pressing a button is slow, so polling every 10 ms is fine; a sensor pulse of a few microseconds needs an interrupt.

### On a real board

A real button bounces for anything from under 1 ms to over 10 ms. If you see double counts, raise `QUIET`; 20 to 50 ms suits most push buttons. Keep the pin's pull-up on (the reset default), so it rests HIGH.

## The registers, explained

| Register | Bits | Value | Why |
|---|---|---|---|
| `LPC_GPIOINT->IO2IntEnF` | 10 | 1 | Interrupt on a falling edge of P2.10 |
| `LPC_GPIOINT->IO2IntEnR` | 10 | 1 | And on a rising edge |
| `LPC_GPIOINT->IO2IntStatF` / `StatR` | 10 | read | Which edge happened |
| `LPC_GPIOINT->IO2IntClr` | 10 | write 1 | Clear the flag |
| `NVIC_EnableIRQ(EINT3_IRQn)` | | | Let the shared GPIO interrupt reach the CPU |

Port 0 and port 2 pin interrupts all share the one EINT3 interrupt, which is why the handler checks the status bits first.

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

#define LED    (1u << 18)                 /* P1.18, green */
#define BTN    (1u << 10)                 /* P2.10, pressed = LOW */
#define QUIET  20                         /* ms without edges before a new press counts */

static volatile uint32_t ms;              /* written only by SysTick */
static volatile uint32_t presses, edges;  /* written only by the EINT3 handler */
static uint32_t last_edge;                /* used only inside the EINT3 handler */

void SysTick_Handler(void) { ms++; }

/* ports 0 and 2 share this interrupt: check which pin it was */
void EINT3_IRQHandler(void) {
    uint32_t r = LPC_GPIOINT->IO2IntStatR, f = LPC_GPIOINT->IO2IntStatF;
    LPC_GPIOINT->IO2IntClr = r | f;                  /* clear first */
    if (!((r | f) & BTN)) return;

    edges++;
    if ((f & BTN) && ms - last_edge >= QUIET) {       /* a real press */
        presses++;
        if (LPC_GPIO1->FIOPIN & LED) LPC_GPIO1->FIOCLR = LED;
        else                         LPC_GPIO1->FIOSET = LED;
    }
    last_edge = ms;                                  /* bounce keeps pushing this back */
}

int main(void) {
    uart0_init();
    LPC_GPIO1->FIODIR |= LED;
    SysTick->LOAD = 4000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;
    last_edge = 0;

    LPC_GPIOINT->IO2IntEnF = BTN;                    /* both edges of P2.10 */
    LPC_GPIOINT->IO2IntEnR = BTN;
    LPC_GPIOINT->IO2IntClr = 0xFFFFFFFF;             /* no old flags */
    NVIC_EnableIRQ(EINT3_IRQn);
    puts_("count presses on P2.10\r\n");

    uint32_t shown_p = 0, shown_e = 0, next = 1000;
    for (;;) {
        if (ms - next < 0x80000000u) {               /* a second has passed (wrap-safe) */
            __disable_irq();                         /* a consistent pair */
            uint32_t p = presses, e = edges;
            __enable_irq();

            if (p != shown_p || e != shown_e) {
                puts_("at "); put_uint(next / 1000); puts_(" s: presses "); put_uint(p);
                puts_(", edges "); put_uint(e); puts_("\r\n");
                shown_p = p; shown_e = e;
            }
            next += 1000;
        }
        __WFI();                                     /* sleep until any interrupt */
    }
}
```

### Line by line

1. `presses` and `edges` are `volatile` because the handler changes them behind `main()`'s back.
2. The handler reads which edges happened, clears exactly those flags, and ignores other pins.
3. A falling edge after 20 quiet milliseconds is a press; every edge restarts the quiet time.
4. `ms - next < 0x80000000u` means "`ms` has reached `next`", even across the counter wrap: the difference is small when it has, and huge when it has not.
5. The snapshot copies both counters with interrupts off, for a few instructions only.
6. `__WFI()` sleeps until SysTick or the button wakes the CPU.

## Try it

[Open in simulator](/simulator/?lesson=embedded-c-6-3)

### Your task, step by step

1. Enable only the falling edge and count every edge. Press a few times: each press may count more than once.
2. Add the quiet time. Each press counts once.
3. Enable the rising edge too, and move `last_edge = ms;` so every edge updates it.
4. Add the once-a-second report with its snapshot.
5. Add `__WFI()`. Everything still works: the CPU now sleeps between interrupts.

### Experiments

- **Forget to clear.** Comment out the `IO2IntClr` line in the handler. The first press freezes the program: the handler runs again and again.
- **A slow handler.** Put the printing inside the handler. Then press quickly several times: watch the report and the LED fall behind.
- **Measure reaction time.** **Signals ▾ > Logic Analyzer** on P2.10 and P1.18: the LED changes microseconds after the press edge.

## Mistakes the simulator catches

- **An endless interrupt.** What you see: the program stops responding after the first press. Why: the interrupt flag was never cleared. Fix: write the status bits to `IO2IntClr`.
- **Double counts on release.** What you see: one press, two counts. Why: only falling edges were enabled, so release bounce looked like a fresh press. Fix: enable both edges and update `last_edge` on each.
- **Wrong numbers in the report.** What you see: presses and edges that do not fit together. Why: they were read at different moments. Fix: the snapshot in a critical section.

## Check yourself

1. Why must the handler clear the interrupt flag?
2. Why is printing kept out of the handler?
3. Why does the rising edge need to update `last_edge`?
4. `presses` has a single writer. Why does `main()` still use a critical section?
5. What wakes the CPU from `__WFI()` in this program?

### Answers

1. Otherwise the interrupt stays pending and the handler is called again immediately, forever.
2. Printing waits for the UART; a slow handler delays everything else, including other interrupts.
3. So bounce at release, which can include falling edges, is still inside the quiet time and not counted as a press.
4. It reads two related counters, and they must come from the same moment.
5. The SysTick interrupt every millisecond, and the GPIO interrupt when the button changes.
