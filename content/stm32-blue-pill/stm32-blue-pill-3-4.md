---
id: stm32-blue-pill-3-4
course: stm32-blue-pill
status: published
writer: PinForge team
circuit: btn PA0
test: run 10ms; expect cclk 72MHz; expect reg 0x40022000 & 0x7 = 0x2; press PA0; run 40ms; release PA0; run 40ms; expect cclk 24MHz; expect reg 0x40022000 & 0x7 = 0x0; press PA0; run 40ms; release PA0; run 40ms; expect cclk 48MHz; expect reg 0x40022000 & 0x7 = 0x1; mark; run 3200ms; expect period PC13 1000ms 3%
tested: 2026-12-15
seo_title: STM32F103 flash wait states: FLASH_ACR LATENCY, prefetch and the safe order
description: Why the STM32F103's flash needs wait states above 24 MHz, the LATENCY table (0, 1, 2), the prefetch buffer and half-cycle access, the FLASH_ACR_LATENCY_2 trap, and the safe order when the clock goes up or down. Build a button that changes the clock between 24, 48 and 72 MHz.
---
# Flash wait states: FLASH_ACR

## What you will build

A "gear lever" for the chip. A button on PA0 changes the system clock in turn: 72 MHz, then 24 MHz, then 48 MHz, then 72 MHz again. At every speed the flash gets exactly the wait states it needs, set in the right order, and SysTick is adjusted so the LED keeps blinking once a second whatever the speed.

In lesson 3.3 you set FLASH_ACR with one line and a promise to explain it later. This is the explanation: why the flash needs to be told the clock speed, which number goes with which speed, and why the order of the steps changes when you slow down.

### What you will learn

- Why the flash memory needs wait states, and where the 24 / 48 / 72 MHz limits come from.
- The FLASH_ACR register: LATENCY, the prefetch buffer, half-cycle access.
- The safe order: wait states first when speeding up, last when slowing down.
- Why `FLASH_ACR_LATENCY_2` does not mean "2 wait states".
- How to change the PLL's multiplier while the program is running.

### Before you start

Lesson 3.3 (the PLL to 72 MHz). Lesson 2.3 (debouncing) helps for the button.

## In simple words

> The flash is slower than the CPU at full speed. Wait states tell the CPU how many extra clock cycles to give the flash for each read.

Imagine a fast cook (the CPU) and a slow assistant who fetches ingredients from the cellar (the flash). If the cook asks for the next ingredient and grabs whatever is in the assistant's hands a moment later, sometimes the hands are still empty, or holding the wrong thing. So the cook agrees to count "one, two" before grabbing. Those counts are **wait states**.

At 8 MHz each clock cycle lasts 125 ns, plenty of time for the flash. At 72 MHz a cycle lasts only 13.9 ns, and the flash needs about three of them. If you forget to tell the CPU, it reads the flash before the answer is ready. The chip does not stop with an error: it reads a wrong instruction now and then, and crashes in a way that looks random. That is why this one register matters so much.

### Words to know

| Word | Meaning |
|---|---|
| Wait state | One extra clock cycle the CPU waits for the flash |
| Access time | How long the flash needs to answer a read |
| LATENCY | The number of wait states, in FLASH_ACR |
| Prefetch buffer | Reads the next block of code ahead of time |
| HLFCYA | Half-cycle access: a low-power mode for slow clocks |
| AHB | The bus between the CPU, the flash and the memory |

## How it works

### Where the numbers come from

| SYSCLK | One cycle | LATENCY | Time the CPU gives the flash |
|---|---|---|---|
| up to 24 MHz | 41.7 ns or more | 0 | 1 cycle: 41.7 ns or more |
| 24 to 48 MHz | 20.8 to 41.7 ns | 1 | 2 cycles: 41.7 ns or more |
| 48 to 72 MHz | 13.9 to 20.8 ns | 2 | 3 cycles: 41.7 ns or more |

Read the last column: every row gives the flash at least about 42 ns. That is the whole rule. The flash needs a fixed time; the faster the clock, the more cycles that time is.

```timeline
@caption One flash read at 72 MHz: the data is ready after about 42 ns
@scale 0 50
@unit ns
@ticks 0, 13.9, 27.8, 41.7
Flash: 0-41.7 "reading" w, 41.7-50 "data ready" b
LATENCY 0: 0-13.9 "takes it: too early" a
LATENCY 1: 0-27.8 "takes it: still too early" a
LATENCY 2: 0-41.7 "takes it at 41.7 ns: in time" b
```

### More wait states are always safe

Setting more wait states than needed never breaks anything; it only costs speed. Setting fewer is the dangerous direction. So when the clock changes, the flash setting must suit **both** the old and the new clock during the change:

| Change | Order |
|---|---|
| Speeding up (8 → 72 MHz) | 1. raise LATENCY, 2. raise the clock |
| Slowing down (72 → 24 MHz) | 1. lower the clock, 2. lower LATENCY |

```flow
@caption The rule as a picture: the wait states must always be enough for the clock in use
up[speeding up] -> l1[LATENCY up first] -> c1[then the clock]
down[slowing down] -> c2[the clock first] -> l2[then LATENCY down]
```

### The prefetch buffer

The flash is 64 bits wide: one read brings 8 bytes, which is two to four Thumb instructions. The **prefetch buffer** holds two such blocks and reads the next one while the CPU is still busy with the current one. On straight-line code the wait states are mostly hidden. After a jump (a branch, a function call, an interrupt) the CPU asks for an address that is not in the buffer and must wait the full time.

| PRFTBE | Effect |
|---|---|
| 1 (the reset value) | the next block is fetched early: fast on straight code |
| 0 | every new block waits: slower above 24 MHz |

Two rules from the reference manual: switch the prefetch buffer on or off only while SYSCLK is 24 MHz or less and the AHB prescaler is 1; and keep it on whenever the AHB prescaler divides. In practice: leave it on, as the chip starts.

### Half-cycle access

HLFCYA makes each flash access use half a cycle, to save power. It is meant only for clocks of 8 MHz or less, from the HSI or the HSE, never the PLL. Most programs never touch it.

### A note on the simulator

The simulator checks FLASH_ACR and warns about every wrong setting, and it also slows the CPU for the wait states, as the chip does: code at 72 MHz with 2 wait states runs a little slower than "9 times 8 MHz", most of all in code full of jumps (the prefetch buffer keeps straight code fed, but a jump to another 8-byte block waits for the flash). Timing done with SysTick or timers is not affected; only busy-wait loops that count instructions are.

### Changing the PLL while running

PLLMUL can only change while the PLL is off, and the PLL cannot be turned off while it is the system clock. So a running program must step aside:

1. Switch SYSCLK to the HSE (8 MHz from the crystal), wait for SWS.
2. PLLON = 0, wait until PLLRDY is 0.
3. Write the new PLLMUL.
4. PLLON = 1, wait for PLLRDY.
5. Switch SYSCLK back to the PLL, wait for SWS.

During steps 1 to 5 the chip runs at 8 MHz, for about 200 µs (the PLL lock). The flash wait states can stay high during this time: more is always safe.

## The registers, explained

### FLASH_ACR

```bits
FLASH_ACR
5 PRFTBS = 1 the prefetch buffer is on (read-only status)
4 PRFTBE = 1 prefetch buffer enable (reset value 1)
3 HLFCYA = 0 half-cycle access off
2:0 LATENCY = 010 two wait states
```

| Address | Reset value | At 72 MHz |
|---|---|---|
| 0x4002 2000 | 0x0000 0030 | 0x0000 0032 |

| LATENCY | Wait states | For SYSCLK |
|---|---|---|
| 000 | 0 | up to 24 MHz |
| 001 | 1 | 24 to 48 MHz |
| 010 | 2 | 48 to 72 MHz |
| 011 to 111 | reserved | never |

### The FLASH_ACR_LATENCY_2 trap

The header names the LATENCY **bits**, not the number of wait states:

| Name in the header | Value | Means |
|---|---|---|
| `FLASH_ACR_LATENCY_0` | 0x1 | bit 0 of the field: **1** wait state |
| `FLASH_ACR_LATENCY_1` | 0x2 | bit 1 of the field: **2** wait states |
| `FLASH_ACR_LATENCY_2` | 0x4 | bit 2 of the field: **4**, a reserved value |

So `FLASH->ACR |= FLASH_ACR_LATENCY_2;` looks like "two wait states" but writes 4. Many programs found online contain exactly this line. Write the number instead: `FLASH_ACR_PRFTBE | 2`. The simulator warns about reserved values.

## The code

```c
#include <stdint.h>
#include "stm32f1.h"

static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }

static uint32_t latency_for(uint32_t hz) {             /* the table: 0, 1 or 2 wait states */
    return hz > 48000000 ? 2 : hz > 24000000 ? 1 : 0;
}

static void wait_sws(uint32_t sws) { while ((RCC->CFGR & RCC_CFGR_SWS_Msk) != sws) { } }

static void set_sysclk(uint32_t mul) {                 /* SYSCLK = 8 MHz x mul, from the crystal through the PLL */
    uint32_t hz = 8000000u * mul, lat = latency_for(hz);
    uint32_t now = FLASH->ACR & FLASH_ACR_LATENCY_Msk;
    if (lat > now) FLASH->ACR = FLASH_ACR_PRFTBE | lat;     /* speeding up: wait states first */

    RCC->CFGR = (RCC->CFGR & ~RCC_CFGR_SW_Msk) | RCC_CFGR_SW_HSE;   /* step aside: 8 MHz from the crystal */
    wait_sws(RCC_CFGR_SWS_HSE);
    RCC->CR &= ~RCC_CR_PLLON;                               /* the PLL may change only while off */
    while (RCC->CR & RCC_CR_PLLRDY) { }
    RCC->CFGR = (RCC->CFGR & ~RCC_CFGR_PLLMULL_Msk) | ((mul - 2) << RCC_CFGR_PLLMULL_Pos);
    RCC->CR |= RCC_CR_PLLON;
    while (!(RCC->CR & RCC_CR_PLLRDY)) { }
    RCC->CFGR = (RCC->CFGR & ~RCC_CFGR_SW_Msk) | RCC_CFGR_SW_PLL;   /* back to the PLL, now at the new speed */
    wait_sws(RCC_CFGR_SWS_PLL);

    if (lat < now) FLASH->ACR = FLASH_ACR_PRFTBE | lat;     /* slowing down: wait states last */
    SysTick->LOAD = hz / 1000 - 1;                          /* 1 ms at the new speed */
    SysTick->VAL = 0;
}

int main(void) {
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_IOPCEN;
    gpio_cfg(GPIOC, 13, GPIO_OUT_PP_2MHZ);
    gpio_cfg(GPIOA, 0, GPIO_IN_PULL);
    GPIOA->BSRR = 1u << 0;                                  /* the button to GND, with the pull-up */
    GPIOC->BRR = 1u << 13;                                  /* LED on */

    RCC->CR |= RCC_CR_HSEON;
    for (uint32_t n = 0; !(RCC->CR & RCC_CR_HSERDY); n++)
        if (n > 100000) for (;;) { }                        /* no crystal: the LED stays on */
    RCC->CFGR = RCC_CFGR_PPRE1_DIV2 | RCC_CFGR_ADCPRE_DIV6 | RCC_CFGR_PLLSRC;   /* right for all three speeds */

    static const uint8_t gears[] = { 9, 3, 6 };             /* 72, 24, 48 MHz */
    uint32_t g = 0;
    set_sysclk(gears[g]);
    SysTick->CTRL = 7;

    uint32_t blink = 0, look = 0, was_up = 1;
    for (;;) {
        if (ms - blink >= 500) { blink += 500; GPIOC->ODR ^= 1u << 13; }
        if (ms - look >= 10) {                              /* read the button every 10 ms: no bounce */
            look = ms;
            uint32_t up = GPIOA->IDR & 1u;
            if (was_up && !up) { g = (g + 1) % 3; set_sysclk(gears[g]); }
            was_up = up;
        }
    }
}
```

### Line by line

1. `latency_for()` is the table from this lesson, as code.
2. `set_sysclk()` compares the wait states needed with the ones set now. Only when more are needed does it raise them before anything else.
3. It then steps aside to the HSE, changes the PLL, and comes back, as in the five-step list above.
4. Only after the clock has come down does it lower the wait states.
5. SysTick's reload follows the clock: 72 000, 24 000 or 48 000 cycles per millisecond. The LED's blink stays at 1 Hz.
6. The button is read every 10 ms, so a bouncing contact cannot change gear twice (lesson 2.3).

## Try it

[Open in simulator](/simulator/?lesson=stm32-blue-pill-3-4)

### Step by step

1. Build and Run. The status bar says 72 MHz; the LED blinks once a second.
2. Press the button: 24 MHz. Open CPU Registers: FLASH_ACR reads 0x30, no wait states.
3. Press again: 48 MHz, FLASH_ACR 0x31. Again: 72 MHz, 0x32. The LED keeps its pace the whole time.

### Experiments

- **Wrong order going up.** Move the first `FLASH->ACR` line after the switch back to the PLL. The simulator warns at once: the very first `set_sysclk(9)` ran at 72 MHz with 0 wait states for a few instructions. Few instructions are enough for one wrong read.
- **Wrong order going down.** Move the last `FLASH->ACR` line before the step aside. Start-up is fine, but press the button for 72 → 24 MHz: for a few instructions the chip ran at 72 MHz with 0 wait states, and the simulator warns.
- **The trap.** Replace `FLASH_ACR_PRFTBE | lat` with `FLASH_ACR_PRFTBE | FLASH_ACR_LATENCY_2`. The simulator reports a reserved value.
- **Prefetch off at speed.** Add `FLASH->ACR &= ~FLASH_ACR_PRFTBE;` after the first `set_sysclk()`. The simulator warns: the prefetch buffer may only change at 24 MHz or less.

## Mistakes the simulator catches

- **Too few wait states for the clock.** What you see: a warning naming the clock and the wait states it needs. On a real board: random crashes, more often when warm. Fix: LATENCY from the table, set in the right order.
- **A reserved LATENCY.** What you see: a warning; usually `FLASH_ACR_LATENCY_2` used as "2 wait states". Fix: write the number 2.
- **Prefetch changed above 24 MHz.** What you see: a warning. Fix: leave PRFTBE at its reset value, 1.
- **HLFCYA at a high clock.** What you see: a warning when the clock goes above 8 MHz with half-cycle access on. Fix: clear HLFCYA first.

## Check yourself

1. Why does the flash need wait states at 72 MHz but not at 8 MHz?
2. How many wait states for 36 MHz? For 56 MHz?
3. You slow from 72 MHz to 8 MHz. Which comes first, the clock or LATENCY?
4. What does `FLASH->ACR = FLASH_ACR_LATENCY_2;` really write, and what else does it change?
5. Why can PLLMUL not be changed while the program runs from the PLL, and how does the code above get around it?
6. Why does SysTick's LOAD change in `set_sysclk()`?

### Answers

1. The flash needs about 42 ns per read. At 8 MHz one cycle is 125 ns, enough. At 72 MHz a cycle is 13.9 ns, so it needs three cycles: one plus two waits.
2. 36 MHz: 1 wait state. 56 MHz: 2.
3. The clock first, then LATENCY. Until the clock is down, the old, higher wait states are still needed.
4. LATENCY = 4, a reserved value. And because it uses `=`, it also clears PRFTBE, switching the prefetch buffer off.
5. The PLL settings are locked while it is on, and it cannot be switched off while it is the system clock. The code switches to the HSE, changes the PLL, and switches back.
6. SysTick counts HCLK cycles. 1 ms is 72 000 cycles at 72 MHz but 24 000 at 24 MHz, so the reload must follow the clock.
