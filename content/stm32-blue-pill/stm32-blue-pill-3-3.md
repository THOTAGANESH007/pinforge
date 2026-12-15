---
id: stm32-blue-pill-3-3
course: stm32-blue-pill
status: published
writer: PinForge team
circuit: dso PA8
test: run 5ms; expect cclk 72MHz; expect reg 0x40021004 & 0x3F000F = 0x1D000A; expect reg 0x40022000 & 0x7 = 0x2; mark; run 2600ms; expect period PC13 1000ms 3%
tested: 2026-12-15
seo_title: STM32F103 PLL to 72 MHz: PLLSRC, PLLMUL, the right order of steps
description: How the STM32F103's PLL multiplies the Blue Pill's 8 MHz crystal to 72 MHz. PLLSRC, PLLXTPRE and PLLMUL, the 16 to 72 MHz limits, the order of the steps (crystal, flash wait states, bus prescalers, PLL, switch), and what changes in your code at 72 MHz.
---
# The PLL to 72 MHz

## What you will build

A program that takes the chip from 8 MHz to its full speed, 72 MHz. It starts the crystal (lesson 3.2), sets the flash and the buses up for the higher speed, multiplies the crystal's 8 MHz by 9 with the PLL, and switches the system clock to it. Then it blinks the LED once a second, with SysTick counting 72 000 cycles per millisecond instead of 8 000.

This is the code nearly every STM32F103 program runs first. ST's CubeMX writes it for you in a function called `SystemClock_Config()`; here you write it yourself, so you know what every line does.

### What you will learn

- What a PLL is and how it multiplies a frequency.
- The three PLL settings: PLLSRC, PLLXTPRE and PLLMUL.
- The PLL's limits: 16 to 72 MHz out, settings locked while it runs.
- The right order of the steps, and why the order matters.
- What else in your program must change when the clock does.

### Before you start

Lessons 3.1 (the clock tree) and 3.2 (starting the HSE).

## In simple words

> A PLL is a fast oscillator that keeps checking itself against a slow, precise one, and corrects itself until it runs exactly N times faster.

Think of two runners on a round track. The slow one is the crystal: steady, never changes pace. The fast one is told: "every time the slow runner finishes one lap, you must have finished exactly 9". If the fast runner is behind, it speeds up; if ahead, it slows down. After a short while it runs exactly 9 times faster, and it stays that way, as steady as the slow runner.

That is all a PLL (phase-locked loop) is. The "fast runner" is a VCO, an oscillator whose speed is set by a voltage. A divider counts its cycles and divides them by 9. A phase detector compares the result with the crystal and nudges the voltage up or down. When the two match, the PLL is **locked**: the hardware sets PLLRDY.

### Words to know

| Word | Meaning |
|---|---|
| PLL | Phase-locked loop: multiplies a clock by a whole number |
| VCO | Voltage-controlled oscillator: the PLL's fast oscillator |
| Lock | The moment the PLL's output matches input × N |
| PLLSRC | Which clock feeds the PLL: HSI / 2, or the HSE |
| PLLXTPRE | Divides the HSE by 2 before the PLL (or not) |
| PLLMUL | The multiplier: 2 to 16 |
| PLLRDY | The PLL is locked and can be used |

## How it works

### Inside a PLL

```flow
@caption A phase-locked loop: it corrects the VCO until VCO / N matches the input
in[input clock\n8 MHz] -> pd{phase detector:\nwho is ahead?}
pd -> vco[VCO\nfaster or slower]
vco -> out[PLLCLK\n72 MHz]
vco -> div[divide by N = 9]
div -> pd
```

### The PLL's settings

```flow
@caption The PLL's input and multiplier on the STM32F103
hsi[HSI 8 MHz] -> h2[/2 = 4 MHz] -> src{PLLSRC}
hse[HSE 8 MHz crystal] -> xt{PLLXTPRE:\n/1 or /2} -> src
src -> mul[PLLMUL\nx2 ... x16] -> pll[PLLCLK]
pll -> sw{SW} -> sys[SYSCLK]
```

| PLLSRC | PLLXTPRE | Input | × 9 gives |
|---|---|---|---|
| 0 | (ignored) | HSI / 2 = 4 MHz | 36 MHz |
| 1 | 0 | HSE = 8 MHz | **72 MHz** |
| 1 | 1 | HSE / 2 = 4 MHz | 36 MHz |

Note the HSI always reaches the PLL divided by 2. So without a crystal the fastest the chip can go is 4 MHz × 16 = **64 MHz**, and with the HSI's 1 % error.

### The limits

| Limit | Value | Where from |
|---|---|---|
| PLL input | 1 to 25 MHz | STM32F103 data sheet |
| PLL output | 16 to 72 MHz | data sheet |
| Lock time | at most 200 µs | data sheet |
| PLLSRC, PLLXTPRE, PLLMUL | can be changed only while the PLL is off | RM0008, RCC_CFGR |

72 MHz is the chip's top speed. People do run Blue Pills at 128 MHz (8 × 16) and they may even work on the desk, but outside the data sheet nothing is promised: some boards crash when warm, and nothing tells you which ones. The simulator warns when the PLL goes above 72 MHz or below 16 MHz.

### Useful combinations

| Goal | Setting | SYSCLK |
|---|---|---|
| Full speed | HSE × 9 | 72 MHz |
| USB at the lowest clock | HSE × 6 | 48 MHz (USB takes it /1) |
| Low power but crystal-accurate | HSE × 3 | 24 MHz (no flash wait state) |
| No crystal, as fast as possible | HSI / 2 × 16 | 64 MHz |

USB needs exactly 48 MHz. With 72 MHz the USB prescaler divides by 1.5 (USBPRE = 0); with 48 MHz it divides by 1. USB also needs the crystal's accuracy, so USB boards run the PLL from the HSE.

### The order of the steps

| Step | What | Why here |
|---|---|---|
| 1 | Start the HSE and wait for HSERDY | the PLL needs a running input |
| 2 | Set FLASH_ACR to 2 wait states | the flash is too slow for 72 MHz without them (lesson 3.4); do it **before** speeding up |
| 3 | Set the prescalers: APB1 / 2, ADC / 6 | APB1 must stay at 36 MHz or less, the ADC at 14 MHz or less (lesson 3.5); also **before** |
| 4 | PLLSRC = HSE, PLLMUL = × 9 | only allowed while the PLL is off |
| 5 | PLLON, wait for PLLRDY | wait for the lock (up to 200 µs) |
| 6 | SW = PLL, wait for SWS = PLL | the moment the chip speeds up |
| 7 | Fix everything that counts cycles | SysTick, UART baud rates, timer prescalers |

Steps 2 and 3 are the ones beginners forget. Everything still works at the moment you write them, because the chip is still at 8 MHz; the trouble only starts at step 6, which is why the order is so easy to get wrong.

### Timeline

```timeline
@caption From reset to 72 MHz (not to scale)
@scale 0 3
@unit ms
@ticks 0, 1, 2, 3
HSE: 0-2 "crystal starting" w, 2-3 "8 MHz, ready" b
PLL: 0-2.05 "off" a, 2.05-2.25 "locking" w, 2.25-3 "72 MHz, locked" b
SYSCLK: 0-2.27 "HSI 8 MHz" a, 2.27-3 "PLL 72 MHz" b
^ 2.02 "flash, prescalers, PLLMUL"
^ 2.27 "SW = PLL"
```

## The registers, explained

### RCC_CFGR: the PLL fields

```bits
RCC_CFGR
21:18 PLLMUL = 0111 multiply by 9
17 PLLXTPRE = 0 the HSE is not divided
16 PLLSRC = 1 the PLL takes the HSE
3:2 SWS = 10 the PLL is in use (read-only)
1:0 SW = 10 choose the PLL
```

| PLLMUL | × | PLLMUL | × |
|---|---|---|---|
| 0000 | 2 | 1000 | 10 |
| 0001 | 3 | 1001 | 11 |
| 0010 | 4 | 1010 | 12 |
| 0011 | 5 | 1011 | 13 |
| 0100 | 6 | 1100 | 14 |
| 0101 | 7 | 1101 | 15 |
| 0110 | 8 | 1110 | 16 |
| 0111 | **9** | 1111 | 16 |

The pattern: multiplier = PLLMUL + 2. The header has a name for each: `RCC_CFGR_PLLMULL9` (note the two Ls, a spelling ST kept from its first headers).

### RCC_CR: the PLL bits

```bits
RCC_CR
25 PLLRDY = 1 the PLL is locked (read-only)
24 PLLON = 1 start the PLL
```

### The whole CFGR value

| Field | Value | Bits |
|---|---|---|
| PLLMUL × 9 | 0111 | 0x001C 0000 |
| PLLSRC HSE | 1 | 0x0001 0000 |
| ADCPRE / 6 | 10 | 0x0000 8000 |
| PPRE1 / 2 | 100 | 0x0000 0400 |
| SW = PLL, SWS = PLL | 10, 10 | 0x0000 000A |
| **Total, once running** | | **0x001D 840A** |

## The code

```c
#include <stdint.h>
#include "stm32f1.h"

static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }
static void delay_ms(uint32_t n) { uint32_t t = ms; while (ms - t < n); }

static int clock_72mhz(void) {                       /* 1: 72 MHz from the crystal, 0: still 8 MHz on the HSI */
    RCC->CR |= RCC_CR_HSEON;                         /* 1. the crystal */
    for (uint32_t n = 0; !(RCC->CR & RCC_CR_HSERDY); n++)
        if (n > 100000) return 0;                    /*    no crystal: stay on the HSI */
    FLASH->ACR = FLASH_ACR_PRFTBE | 2;               /* 2. prefetch on, two wait states (lesson 3.4) */
    RCC->CFGR = RCC_CFGR_PPRE1_DIV2                  /* 3. APB1 = 72 / 2 = 36 MHz, its maximum */
              | RCC_CFGR_ADCPRE_DIV6                 /*    ADC clock = 72 / 6 = 12 MHz */
              | RCC_CFGR_PLLSRC                      /* 4. the PLL takes the HSE... */
              | RCC_CFGR_PLLMULL9;                   /*    ...times 9 = 72 MHz */
    RCC->CR |= RCC_CR_PLLON;                         /* 5. start the PLL */
    while (!(RCC->CR & RCC_CR_PLLRDY)) { }           /*    locked within 200 us */
    RCC->CFGR |= RCC_CFGR_SW_PLL;                    /* 6. SYSCLK = PLL */
    while ((RCC->CFGR & RCC_CFGR_SWS_Msk) != RCC_CFGR_SWS_PLL) { }
    return 1;
}

int main(void) {
    int ok = clock_72mhz();
    RCC->APB2ENR |= RCC_APB2ENR_IOPCEN | RCC_APB2ENR_IOPAEN;
    gpio_cfg(GPIOC, 13, GPIO_OUT_PP_2MHZ);
    gpio_cfg(GPIOA, 8, GPIO_AF_PP_50MHZ);            /* MCO on PA8, to see the clock */
    RCC->CFGR |= RCC_CFGR_MCO_PLLCLK_DIV2;           /* PLL / 2 = 36 MHz on PA8 */

    SysTick->LOAD = (ok ? 72000 : 8000) - 1;         /* 7. 1 ms at whichever clock we got */
    SysTick->VAL = 0; SysTick->CTRL = 7;
    uint32_t half = ok ? 500 : 100;                  /* 1 Hz when all is well, 5 Hz as an alarm */
    for (;;) {
        GPIOC->BRR = 1u << 13; delay_ms(half);
        GPIOC->BSRR = 1u << 13; delay_ms(half);
    }
}
```

### Line by line

1. The crystal starts as in lesson 3.2. If it never gets ready, the function gives up and the chip stays at 8 MHz.
2. `FLASH->ACR = FLASH_ACR_PRFTBE | 2;` keeps the prefetch buffer on and sets LATENCY to 2. The number 2 is written as a number on purpose: lesson 3.4 shows why the header's `FLASH_ACR_LATENCY_2` is a trap.
3. One write sets the prescalers and the PLL fields together. SW is 00 in this value, which is what it already was (the HSI): nothing switches yet.
4. `PLLON`, then a wait for the lock.
5. `|= RCC_CFGR_SW_PLL` changes only the SW bits, and the `while` waits for SWS to confirm. From the next instruction on, the CPU runs 9 times faster.
6. MCO shows the PLL divided by 2 on PA8. MCO offers PLL / 2 but not the full PLL clock, and RM0008 asks that MCO stay at or below 50 MHz, the pins' top speed: at 72 MHz, PLL / 2 is the way to look at the clock.
7. SysTick's reload depends on the clock, so it is set after the switch.

## Try it

[Open in simulator](/simulator/?lesson=stm32-blue-pill-3-3)

### Step by step

1. Build and Run. The status bar shows **72 MHz**. The LED blinks once a second.
2. The oscilloscope on PA8 shows a 36 MHz square wave: the PLL's 72 MHz, halved by MCO.
3. CPU Registers: RCC_CFGR reads 0x071D840A once the switch is done: the 0x001D840A of the table above plus the MCO field (0x07000000). FLASH_ACR reads 0x32 (prefetch on and active, 2 wait states).

### Experiments

- **Forget the flash.** Delete the FLASH_ACR line. The program still blinks in the simulator, but a warning says the flash needs 2 wait states at 72 MHz. On a real board it may run for minutes and then crash on a wrongly fetched instruction.
- **Go too fast.** Change `RCC_CFGR_PLLMULL9` to `RCC_CFGR_PLLMULL16`: 128 MHz. The simulator warns that the PLL is above 72 MHz, and that APB1, at 128 / 2 = 64 MHz, is above its 36 MHz too. The LED now blinks 128 / 72 times faster, because SysTick still counts 72 000 cycles.
- **No crystal.** Change `RCC_CFGR_PLLSRC` to 0 and `RCC_CFGR_PLLMULL9` to `RCC_CFGR_PLLMULL16`: 4 MHz × 16 = 64 MHz from the HSI. Set SysTick's LOAD to `64000 - 1` to keep 1 ms.
- **Forget SysTick.** Leave LOAD at `8000 - 1` at 72 MHz: the LED blinks 9 times too fast.
- **Change PLLMUL while the PLL runs.** After the switch, write a new PLLMUL. Nothing changes, and the simulator says why: those fields are locked while PLLON is 1.

## Mistakes the simulator catches

- **Too few flash wait states.** What you see: a warning naming the clock and the wait states needed. Why: the flash cannot answer within one 14 ns cycle. Fix: FLASH_ACR before the switch (lesson 3.4).
- **APB1 above 36 MHz.** What you see: a warning that PCLK1 is 72 MHz. Why: PPRE1 left at / 1. Fix: `RCC_CFGR_PPRE1_DIV2`.
- **PLL out of range.** What you see: a warning above 72 MHz or below 16 MHz. Fix: pick a PLLMUL that gives 16 to 72 MHz.
- **PLL settings written while it runs.** What you see: a warning; the write is ignored. Fix: switch SYSCLK to the HSI, PLLON = 0, change, PLLON = 1, switch back.
- **Switching before the lock.** What you see: a note that SW asks for the PLL before it is ready; the chip keeps the old clock until it is. Fix: wait for PLLRDY, and wait for SWS.

## Check yourself

1. In one sentence, what does a PLL do?
2. Which three settings choose the PLL's output, and when may you change them?
3. Why can a Blue Pill without its crystal not reach 72 MHz?
4. Why must FLASH_ACR and the APB1 prescaler be set before the switch, not after?
5. After the switch, SysTick's LOAD is still 8000 − 1. What happens?
6. What does RCC_CFGR read once the program above is running at 72 MHz?

### Answers

1. It locks a fast oscillator to exactly N times a slower, steady clock.
2. PLLSRC, PLLXTPRE and PLLMUL; only while the PLL is off (PLLON = 0).
3. The HSI reaches the PLL divided by 2: 4 MHz × 16 (the largest multiplier) is 64 MHz.
4. From the instant SWS turns to PLL, the CPU and the buses run at 72 MHz; the flash and APB1 must already be ready for it. Afterwards is too late, even by one instruction.
5. SysTick interrupts every 8 000 cycles, which is every 111 µs at 72 MHz: every delay is 9 times too short.
6. 0x001D840A (plus the MCO bits if MCO is on).
