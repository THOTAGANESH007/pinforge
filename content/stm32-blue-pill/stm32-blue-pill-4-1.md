---
id: stm32-blue-pill-4-1
course: stm32-blue-pill
status: published
writer: PinForge team
circuit: bar PA0 8
test: run 5ms; mark; run 3100ms; expect bits PA0 8 = 0x03; expect reg 0xE000E014 = 71999; expect reg 0xE000E010 & 0x7 = 0x7; expect period PC13 1000ms 1%
tested: 2026-12-15
seo_title: STM32 SysTick in depth: LOAD, VAL, CTRL, CALIB and a millis() time base
description: The Cortex-M3 SysTick timer on the STM32F103 at 72 MHz: the 24-bit down-counter, CTRL (ENABLE, TICKINT, CLKSOURCE, COUNTFLAG), LOAD and VAL, the CALIB value, SysTick_Config(), the interrupt's priority, and a millis() counter that survives its 49-day wrap.
---
# SysTick: a millisecond tick

## What you will build

A clock for your program: a counter that goes up by one every millisecond, from start-up, at 72 MHz. The program shows the seconds since start-up in binary on an 8-LED bar (PA0 to PA7) and blinks the board's LED once a second, both from the same counter and without a single delay loop.

You met SysTick in lesson 1.3, at 8 MHz. This lesson goes through all of it: every bit of its four registers, where the numbers come from, the CMSIS function that sets it up in one line, and the one piece of arithmetic that keeps a millisecond counter correct forever.

### What you will learn

- What SysTick is, and why every Cortex-M chip has one.
- The four registers: CTRL, LOAD, VAL and CALIB, bit by bit.
- How to choose LOAD for any clock, and the 24-bit limit.
- The two clock sources: HCLK and HCLK / 8.
- SysTick_Config(), and the priority it gives the interrupt.
- A `millis()` counter, and why `now - last >= n` survives the wrap after 49.7 days.

### Before you start

Lessons 1.3 (blink with SysTick) and 3.3 (72 MHz).

## In simple words

> SysTick is a small timer built into the CPU core itself. It counts down, and every time it reaches zero it can wake an interrupt. Set it to reach zero once a millisecond, add one to a variable each time, and you have a clock.

Picture a kitchen timer that restarts by itself. You wind it to 72 000 clicks; it ticks down at 72 million clicks a second; at zero it rings and starts again from 72 000. It rings exactly 1 000 times a second. Each ring, your interrupt handler adds 1 to `ms`. Everything else in the program reads `ms` to know the time.

Because SysTick belongs to the Cortex-M3 core (made by Arm), not to ST's peripherals, it works the same on every Cortex-M chip from every maker. That is also why its registers are at 0xE000 E010, in the core's own address range, and why it has no clock-enable bit in the RCC.

### Words to know

| Word | Meaning |
|---|---|
| SysTick | The 24-bit timer of the Cortex-M core |
| Reload | The value the counter restarts from (LOAD) |
| Tick | One SysTick interrupt: here, one millisecond |
| Time base | A counter the whole program uses to know the time |
| COUNTFLAG | A bit that says "reached zero since you last looked" |
| Wrap | A counter going past its largest value back to 0 |

## How it works

### The counter

```flow
@caption SysTick: a down-counter that reloads itself
clk{CLKSOURCE} -> cnt[VAL: counts down\n71 999 ... 1, 0]
hclk[HCLK 72 MHz] -> clk
h8[HCLK / 8 = 9 MHz] -> clk
cnt -> zero[reaches 0] -> rel[reloads from LOAD]
zero -> flag[COUNTFLAG = 1]
zero -> irq[exception 15:\nSysTick_Handler, if TICKINT]
```

VAL counts LOAD, LOAD − 1, ..., 1, 0, then reloads. That is **LOAD + 1** counts per round, which is why every SysTick setting has a "− 1":

```formula
@caption The reload for one interrupt every millisecond
LOAD = HCLK / 1 000 − 1 = 72 000 000 / 1 000 − 1 = 71 999
```

### The 24-bit limit

LOAD has 24 bits: at most 16 777 215. That limits the longest period:

| SysTick clock | Longest period | 1 ms needs LOAD = |
|---|---|---|
| HCLK 72 MHz | 233 ms | 71 999 |
| HCLK / 8 = 9 MHz | 1.86 s | 8 999 |
| HCLK 8 MHz (after reset) | 2.1 s | 7 999 |

A one-second tick at 72 MHz (72 000 000 counts) does not fit. You would not want one anyway: a fast tick and a counter in software give both short and long times.

### Interrupt or polling

SysTick can be used two ways:

| Way | Bits | How the program knows a tick happened |
|---|---|---|
| Interrupt | ENABLE + TICKINT | the CPU runs `SysTick_Handler()` by itself |
| Polling | ENABLE only | the program reads CTRL and checks COUNTFLAG |

Polling is useful for a short wait before interrupts are set up:

```c
SysTick->LOAD = 72000 - 1; SysTick->VAL = 0; SysTick->CTRL = 5;  /* HCLK, no interrupt */
for (int i = 0; i < 10; i++)
    while (!(SysTick->CTRL & SysTick_CTRL_COUNTFLAG_Msk)) { }      /* 10 ticks = 10 ms */
```

Reading CTRL clears COUNTFLAG, so each `while` waits for the next zero. The interrupt way is what the rest of the course uses: the counter keeps going whatever the main loop is doing.

### The time base

```c
static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }
```

Two details make this correct:

1. **`volatile`**: `ms` changes "behind the compiler's back", in the interrupt. Without `volatile`, the compiler may read it once, keep it in a register, and a loop waiting for it never ends.
2. **32 bits on a 32-bit CPU**: reading `ms` is one instruction (LDR), so the interrupt can never change it half-way through a read. A 64-bit counter would need two reads, and that can go wrong (lesson 5.5).

### The wrap, and why it does not matter

A 32-bit counter of milliseconds reaches its largest value, 4 294 967 295, after 49.7 days, and goes back to 0. Code written like this still works:

```c
if (now - last >= 500) { ... }
```

Unsigned subtraction wraps the same way the counter does. Say `last` is 4 294 967 000 and the counter has wrapped to `now` = 204. The real time passed is 500 ms, and `now - last` in 32-bit arithmetic is 204 − 4 294 967 000 + 2³² = **500**. Correct.

The other way of writing it, `if (now >= last + 500)`, breaks at the wrap: `last + 500` wraps to a small number and the test fires at once. Always subtract times; never add to them and compare.

### CALIB: the chip's own hint

CALIB is read-only. Its low 24 bits (TENMS) hold the count for one tick with the HCLK / 8 clock at the chip's top speed: on the STM32F103 that is 9 000, 1 ms at 9 MHz. Generic Cortex-M code can read it to set a tick without knowing the chip. On the Blue Pill you know the clock, so `system_hz / 1000 - 1` is simpler and works at any speed.

### SysTick_Config()

The CMSIS header has a function that does the whole set-up:

```c
SysTick_Config(72000000 / 1000);   /* the number of counts per tick: 72 000 */
```

It writes LOAD = ticks − 1, gives the SysTick interrupt the lowest priority (15), clears VAL, and writes CTRL = 7. It returns 1, and does nothing, if the value does not fit in 24 bits. Note: it takes the number of counts, not LOAD. Passing 71 999 would give a 0.999 986 ms tick, a small error that adds up to a second every 20 hours.

## The registers, explained

### SYST_CSR (CTRL), 0xE000 E010

```bits
SYST_CSR
16 COUNTFLAG = 1 reached 0 since the last read (read clears it)
2 CLKSOURCE = 1 HCLK (0: HCLK / 8)
1 TICKINT = 1 interrupt at 0
0 ENABLE = 1 count
```

### The other three

| Register | Address | Bits | What it holds |
|---|---|---|---|
| SYST_RVR (LOAD) | 0xE000 E014 | 23:0 | the reload value |
| SYST_CVR (VAL) | 0xE000 E018 | 23:0 | the current count; **any write sets it to 0** and clears COUNTFLAG |
| SYST_CALIB | 0xE000 E01C | 23:0 TENMS | 9 000 on the STM32F103 (read-only) |

| CTRL value | Meaning |
|---|---|
| 0 | stopped |
| 5 | count on HCLK, no interrupt (polling) |
| 7 | count on HCLK, interrupt: the usual |
| 3 | count on HCLK / 8, interrupt |

## The code

```c
#include <stdint.h>
#include "stm32f1.h"

static volatile uint32_t ms;                         /* milliseconds since start-up */
void SysTick_Handler(void) { ms++; }
static uint32_t millis(void) { return ms; }          /* one 32-bit read: always whole */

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
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_IOPCEN;
    GPIOA->CRL = 0x22222222;                         /* PA0-PA7: the LED bar */
    gpio_cfg(GPIOC, 13, GPIO_OUT_PP_2MHZ);

    if (SysTick_Config(72000000 / 1000))             /* 72 000 counts = 1 ms */
        for (;;) { }                                 /* 1: it did not fit in 24 bits */

    uint32_t last = 0;
    for (;;) {
        uint32_t now = millis();
        GPIOA->ODR = (now / 1000) & 0xFF;            /* whole seconds, in binary */
        if (now - last >= 500) {                     /* subtract, never add: safe at the wrap */
            last += 500;
            GPIOC->ODR ^= 1u << 13;
        }
    }
}
```

### Line by line

1. `ms` is `volatile` and 32 bits; the handler only adds one.
2. `millis()` gives the rest of the program a name for "the time now".
3. `SysTick_Config()` returns 0 when the set-up worked. The `if` makes a mistake visible: the program stops instead of running with a wrong tick.
4. The main loop reads the time once per pass into `now`, so the bar and the blink see the same moment.
5. `last += 500` instead of `last = now`: if the loop is ever late, the next blink is not pushed back, so the blink never drifts (lesson 4.2 is about this).

## Try it

[Open in simulator](/simulator/?lesson=stm32-blue-pill-4-1)

### Step by step

1. Build and Run. The bar counts seconds in binary: PA0 after 1 s, PA1 after 2 s, both after 3 s.
2. The board's LED changes every 500 ms.
3. CPU Registers: `SysTick on load 71999`.
4. Leave it running: at 256 s the bar wraps back to 0, a small taste of the 49.7-day wrap.

### Experiments

- **Too long a tick.** Write `SysTick_Config(72000000)` (one interrupt a second). The value needs 27 bits; the function returns 1 and the program stops: nothing blinks.
- **HCLK / 8.** Replace the `SysTick_Config` line with `SysTick->LOAD = 9000 - 1; SysTick->VAL = 0; SysTick->CTRL = 3;`. The same 1 ms tick, now from 9 MHz.
- **Forget `volatile`.** Remove it from `ms`. With the optimiser on, the compiler may keep `ms` in a register in the main loop: the bar and the LED freeze. If they do not freeze this time, that is luck, not correctness.
- **The off-by-one.** Use `SysTick_Config(72000000 / 1000 - 1)`. Can you see the difference? Over 20 hours it is one second.

## Mistakes the simulator catches

- **A reload that does not fit.** What you see: `SysTick_Config()` returns 1; a hand-written LOAD is cut to 24 bits and the tick is wrong. Fix: a faster tick, or HCLK / 8.
- **A wrong handler name.** What you see: the first tick jumps to the default handler, which loops forever (lesson 0.4). Fix: exactly `SysTick_Handler`.
- **LOAD for the wrong clock.** What you see: everything 9 times too fast (LOAD 7 999 at 72 MHz) or too slow. Fix: compute LOAD from the clock you really have (lab 3.6's `system_hz`).
- **`now >= last + n` at the wrap.** No warning, because the wrap takes 49.7 days. Fix: always `now - last >= n`.

## Check yourself

1. Why does SysTick have no clock-enable bit in the RCC?
2. What LOAD gives a 1 ms tick at 48 MHz on HCLK? And on HCLK / 8?
3. What is the longest SysTick period at 72 MHz on HCLK?
4. What does writing any value to VAL do?
5. `last` = 4 294 966 800 and `now` = 700 after the wrap. How much time has passed, and what does `now - last` give?
6. Why must `ms` be `volatile`?

### Answers

1. It is part of the Cortex-M3 core, not one of ST's peripherals; it is always clocked.
2. 47 999 on HCLK; 5 999 on HCLK / 8 (6 MHz).
3. 16 777 216 counts / 72 MHz = 233 ms.
4. It sets VAL to 0 (whatever was written) and clears COUNTFLAG; the counter reloads from LOAD at the next count.
5. 4 294 967 296 − 4 294 966 800 + 700 = 1 196 ms, and `now - last` gives exactly 1 196.
6. It changes in the interrupt, which the compiler cannot see from the main loop; `volatile` forces a fresh read every time.
