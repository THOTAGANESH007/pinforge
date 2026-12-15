---
id: stm32-blue-pill-5-4
course: stm32-blue-pill
status: published
writer: PinForge team
circuit: btn PA0; bar PB8 8
test: run 5ms; press PA0; run 20ms; release PA0; run 60ms; expect bits PB8 8 = 0x01; press PA0; run 20ms; release PA0; run 60ms; press PA0; run 20ms; release PA0; run 60ms; expect bits PB8 8 = 0x03
tested: 2026-12-15
seo_title: Writing a safe STM32 interrupt handler: short handlers, flags, clearing the source first, no waiting
description: The rules for STM32 (Cortex-M3) interrupt handlers, each with its reason: keep them short and hand the work to the main loop, clear the interrupt source first, never wait, share data through volatile variables, mind the stack and non-reentrant functions, and tame a bouncing button by masking its EXTI line for a quiet time.
---
# Writing a safe interrupt handler

## What you will build

A press counter driven by an interrupt, done properly. A button on PA0 interrupts the CPU on every press; the count appears in binary on an 8-LED bar on PB8 to PB15. A real button **bounces**: one press makes several quick edges, each one an interrupt. This program counts each press exactly once, and its interrupt handler stays four lines long.

The trick is a pattern used in almost every interrupt-driven program: the handler does the minimum (note what happened, quieten the source) and the rest of the work happens elsewhere, at its own pace.

### What you will learn

- The rules for writing an interrupt handler, each with the reason behind it.
- Why the interrupt source is cleared first.
- The flag pattern: the handler reports, `main()` works.
- How to debounce a button that interrupts: mask its EXTI line for a quiet time.
- What not to call from a handler, and why.
- How much time a handler may take.

### Before you start

Lessons 2.3 (debouncing), 4.1 (SysTick) and 5.3 (EXTI).

## In simple words

> An interrupt handler is a phone call that interrupts someone at work. Be quick: say what happened, hang up, and let them deal with it when they are ready.

While a handler runs, the code it interrupted waits, and so does every interrupt of the same or lower priority. A slow handler makes the whole program slow and late. So the best handlers do almost nothing: they read what must be read **now** (a received byte, a captured time), clear the request, leave a note for the main loop, and return.

The note is usually a variable: a flag, a counter, a byte in a buffer. The main loop checks it, takes it, and does the real work: printing, calculating, deciding, waiting if it must.

### Words to know

| Word | Meaning |
|---|---|
| Flag | A variable a handler sets to say "this happened" |
| Deferred work | Work a handler leaves for the main loop |
| Bounce | The quick on-off-on of a switch's contacts as it closes or opens |
| Interrupt storm | Interrupts arriving so fast that the main loop hardly runs |
| Reentrant | A function that works correctly even if it is interrupted and called again in the middle |
| Quiet time | A period during which an input is ignored on purpose |

## How it works

### The rules

| # | Rule | Why |
|---|---|---|
| 1 | **Be short**: microseconds, not milliseconds | everything of equal or lower priority waits; SysTick ticks get lost (lesson 5.2) |
| 2 | **Clear the source first** | so the request is gone before the handler returns (below) |
| 3 | **Never wait**: no `delay_ms()`, no waiting for a flag, no slow printing | `ms` may not move while you wait (lesson 4.2), and everything else is blocked |
| 4 | **Share data through `volatile`** variables, read once | the compiler must not cache them (lesson 4.1); several fields need care (lesson 5.5) |
| 5 | **Call only reentrant functions** | `printf()`, `malloc()`, and functions with static buffers break if the main loop was inside them |
| 6 | **Keep locals small** | handlers use the main stack; each nesting level adds 32 bytes of frame plus the locals |
| 7 | **Get the name exactly right** | a wrong name means `Default_Handler` (lesson 5.1) |
| 8 | **Choose the priority on purpose** | priority 0 for a slow handler blocks everything |

### Clear the source first

The order inside a handler matters because of how a peripheral's request reaches the NVIC. The request stays up as long as the peripheral's flag (here EXTI_PR bit 0) is set. When the handler returns, the NVIC looks again: if the request is still up, the handler runs again.

On a real Cortex-M3, a write to a peripheral travels through a write buffer and the bus to the peripheral, which takes a few cycles. If the clearing write is the **last** instruction, the CPU can finish the exception return before the write has arrived, see the request still up, and run the handler a second time for the same event. Arm documents this, and it has caught many people. Two cures:

```c
EXTI->PR = EXTI_PR_PR0;     /* first line of the handler: plenty of time before the return */
/* or, if the clear must come last: */
EXTI->PR = EXTI_PR_PR0;
__DSB();                    /* wait until the write is done */
```

The simulator completes writes at once, so it will not show the double run. Write it right anyway: the board is what counts.

### The flag pattern

```flow
@caption The handler reports, main() works
irq[EXTI0 interrupt] -> h[handler: clear PR, mask the line,\npresses++, return]
h -> var[(volatile presses)]
var -> loop[main loop: n = presses;\nif it changed, show it]
st[SysTick every 1 ms] -> re[button up for 30 ms?\nunmask the line]
```

Here the "note" is a counter, `presses`, rather than a yes/no flag, so no press is lost even if the main loop is slow to look: it sees 5 instead of 4, and shows 5.

### Debouncing with interrupts

A bounce lasts a few milliseconds and each falling edge in it is an interrupt. Three bad answers:

| Idea | Why it fails |
|---|---|
| `delay_ms(20)` in the handler | breaks rule 3; and `ms` may not even count |
| count every interrupt | 3 to 10 counts per press |
| ignore interrupts for 20 ms after a press | the **release** bounces too, and its falling edges look like presses |

The program's answer: on the first edge, **mask the line** (IMR bit 0 = 0) so the bounce cannot interrupt at all. SysTick then watches the button once a millisecond, and unmasks the line only when the button has been **up for 30 ms in a row**: after the press, the hold, the release and the release's bounce are all over.

```timeline
@caption One press with bounce: only the first edge interrupts
@scale 0 120
@unit ms
@ticks 0, 10, 40, 75
PA0: 0-10 "up" a, 10-13 "bounce" w, 13-40 "held" b, 40-44 "bounce" w, 44-120 "up" a
line 0: 0-10 "listening" b, 10-74 "masked" w, 74-120 "listening" b
presses: 0-10 "0" a, 10-120 "1" b
^ 10 "interrupt"
^ 74 "up 30 ms: unmask"
```

Masking is safe here for a subtle reason: while IMR bit 0 is 0, the EXTI does not set PR, so nothing is left pending to fire the moment the line is unmasked.

### Who changes IMR, and can they collide?

Two handlers write `EXTI->IMR`: EXTI0's (clears bit 0) and SysTick's (sets bit 0). Both use read-modify-write, which can go wrong if one interrupts the other between the read and the write (lesson 5.5). Here it cannot: SysTick only touches IMR while line 0 is masked, and while it is masked EXTI0 cannot run. Thinking this through for every shared register is part of writing safe handlers.

### The time budget

| Source | Next event can come after | A handler must be shorter than |
|---|---|---|
| USART at 115 200 baud | 87 µs (one byte) | a few µs, so other handlers fit too |
| SysTick at 1 ms | 1 ms | well under 1 ms |
| A button | about 1 ms (bounce) | not critical, but see rule 1 |
| An ADC conversion at full speed | 1 µs | DMA instead (Module 12) |

At 72 MHz, 1 µs is 72 cycles: a dozen lines of C.

## The registers, explained

| Register | Who writes it | Why |
|---|---|---|
| EXTI_PR bit 0 | the handler, first line | clears the request |
| EXTI_IMR bit 0 | the handler (0), SysTick (1) | masks the bounces, unmasks after the quiet time |
| EXTI_FTSR bit 0 | `main()` once | a press is a falling edge |
| NVIC_ISER0 bit 6 | `main()` once | EXTI0 may interrupt |
| GPIOB_CRH | `main()` once | PB8-PB15 outputs for the bar |

```bits
EXTI_IMR
0 MR0 = 0 line 0 resting (masked) during the quiet time
```

## The code

```c
#include <stdint.h>
#include "stm32f1.h"

static volatile uint32_t ms;                         /* SysTick's clock */
static volatile uint32_t presses;                    /* written by the EXTI handler, read by main() */
static volatile uint32_t up_ms;                      /* how long the button has been up, while the line rests */

void SysTick_Handler(void) {
    ms++;
    if (!(EXTI->IMR & EXTI_IMR_MR0)) {               /* line 0 is resting after a press */
        if (GPIOA->IDR & 1u) {                       /* button up... */
            if (++up_ms >= 30) EXTI->IMR |= EXTI_IMR_MR0;   /* ...for 30 ms in a row: listen again */
        } else {
            up_ms = 0;                               /* still held, or bouncing: start counting again */
        }
    }
}

void EXTI0_IRQHandler(void) {                        /* short, and nothing that waits */
    EXTI->PR = EXTI_PR_PR0;                          /* 1. clear the source first */
    EXTI->IMR &= ~EXTI_IMR_MR0;                      /* 2. ignore the bounces that follow */
    up_ms = 0;
    presses++;                                       /* 3. tell main(), and leave */
}

static void clock_72mhz(void) {                      /* lesson 3.3 */
    RCC->CR |= RCC_CR_HSEON;
    while (!(RCC->CR & RCC_CR_HSERDY)) { }
    FLASH->ACR = FLASH_ACR_PRFTBE | 2;
    RCC->CFGR = RCC_CFGR_PPRE1_DIV2 | RCC_CFGR_ADCPRE_DIV6 | RCC_CFGR_PLLSRC | RCC_CFGR_PLLMULL9;
    RCC->CR |= RCC_CR_PLLON;
    while (!(RCC->CR & RCC_CR_PLLRDY)) { }
    RCC->CFGR |= RCC_CFGR_SW_PLL;
    while ((RCC->CFGR & RCC_CFGR_SWS_Msk) != RCC_CFGR_SWS_PLL) { }
}

int main(void) {
    clock_72mhz();
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_IOPBEN | RCC_APB2ENR_AFIOEN;
    gpio_cfg(GPIOA, 0, GPIO_IN_PULL);
    GPIOA->BSRR = 1u << 0;                           /* the button: PA0 to GND, pull-up */
    GPIOB->CRH = 0x22222222;                         /* PB8-PB15: the LED bar */
    SysTick_Config(72000000 / 1000);

    EXTI->FTSR |= EXTI_FTSR_TR0;                     /* a press: falling edge (EXTICR1 = port A) */
    EXTI->IMR |= EXTI_IMR_MR0;
    NVIC_EnableIRQ(EXTI0_IRQn);

    uint32_t shown = 0;
    for (;;) {                                       /* the real work happens here, at its own pace */
        uint32_t n = presses;                        /* one read of the shared variable */
        if (n != shown) {
            shown = n;
            GPIOB->ODR = (n & 0xFFu) << 8;           /* the count in binary on PB8-PB15 */
        }
    }
}
```

### Line by line

1. Three `volatile` variables are shared between handlers and `main()`.
2. `EXTI0_IRQHandler` is four lines: clear, mask, reset the quiet-time counter, count. No loop, no wait, no call.
3. `SysTick_Handler` keeps its clock and, only while the line rests, counts how long the button has been up.
4. `main()` reads `presses` once per pass into `n`, so it compares and shows the same value.
5. The bar shows the count's low 8 bits; the counter itself goes on to 4 billion.

## Try it

[Open in simulator](/simulator/?lesson=stm32-blue-pill-5-4)

### Step by step

1. Build and Run. Press the button a few times: the bar counts 1, 2, 3 in binary.
2. Logic Analyzer on PA0: press slowly, then quickly. Each press counts once.
3. Hold the button for two seconds: still one count. Release: nothing more.

### Experiments

- **No quiet time.** Delete the IMR line in the handler. On a bouncing button each press counts several times (in the Logic Analyzer, every bounce edge becomes a count).
- **Re-arm on a timer only.** Replace the SysTick logic by "unmask 30 ms after the press, whatever the button does". Hold the button for longer than 30 ms and release: the release bounce now counts as an extra press.
- **Break rule 3.** Put a 20 ms busy wait in the handler instead of masking. It debounces the press, but the release still bounces, and while the handler waits, SysTick (priority 15) cannot run: `ms` loses 19 of every 20 ticks.
- **Clear last.** Move `EXTI->PR = EXTI_PR_PR0;` to the end of the handler. It still works here; on a real board it is the line that may run the handler twice. Add `__DSB();` after it, or put it back first.

## Mistakes the simulator catches

- **A wait inside a handler.** What you see: SysTick-based timing falls behind; with a `delay_ms()` inside a handler of equal or higher priority than SysTick, the program hangs for good (IPSR stuck at the handler's number). Fix: rule 3.
- **The source never cleared.** What you see: the handler runs back to back and the main loop stops. Fix: rule 2.
- **A shared variable without `volatile`.** What you see: `main()` never sees the change; the bar stays at 0. Fix: rule 4.
- **The handler's name.** What you see: a freeze in `Default_Handler` at the first interrupt. Fix: rule 7.

## Check yourself

1. Why should a handler return in microseconds?
2. Why is the request cleared on the first line of the handler and not the last?
3. Why is `presses` a counter and not a yes/no flag?
4. Why does masking the line for 20 ms after a press still count the release bounce, and how does this program avoid it?
5. Why can `printf()` be dangerous in a handler even when it is fast enough?
6. Two handlers do read-modify-write on the same register. When is that safe?

### Answers

1. While it runs, the interrupted code and every interrupt of equal or lower priority wait; long handlers make everything late and lose SysTick ticks.
2. On a real Cortex-M3 the write needs a few cycles to reach the peripheral; cleared at the very end, the request may still look active at the return, and the handler runs twice.
3. If two presses happen before the main loop looks, a flag would show one; a counter shows both.
4. If the button is still held after 20 ms, the line listens again, and the release's bounce has falling edges. This program unmasks only after the button has been up for 30 ms in a row.
5. If the main loop was inside `printf()` when the interrupt came, a second call can corrupt its buffers: it is not reentrant.
6. When they can never interrupt each other in the middle of it: same priority, or (as here) one only runs while the other cannot.
