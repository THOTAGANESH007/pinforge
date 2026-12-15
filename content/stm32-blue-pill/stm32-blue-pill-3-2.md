---
id: stm32-blue-pill-3-2
course: stm32-blue-pill
status: published
writer: PinForge team
test: run 30ms; expect reg 0x40021004 & 0xF = 0x5; expect reg 0x40021000 & 0x30000 = 0x30000; mark; run 2600ms; expect period PC13 1000ms 3%
tested: 2026-12-15
seo_title: STM32F103 HSI and HSE: starting the crystal and switching the system clock
description: The internal RC oscillator against the external crystal on the Blue Pill. Start the HSE with HSEON, wait for HSERDY with a time-out, switch SYSCLK with SW and confirm with SWS, fall back safely, and what HSEBYP, HSITRIM and the clock security system do.
---
# HSI and HSE: starting an oscillator

## What you will build

A program that switches the chip from its internal RC oscillator to the Blue Pill's 8 MHz crystal, safely. It turns the crystal oscillator on, waits for it to be stable (with a time limit, in case the crystal is broken), switches the system clock to it, and checks that the switch really happened. Then it blinks the LED once a second. If anything goes wrong, it stays on the internal oscillator and blinks fast, as an alarm.

Both oscillators run at 8 MHz, so the blink looks the same. What changes is the accuracy: from about 1 % to about 0.005 %. Lesson 3.3 then multiplies the crystal's clock to 72 MHz.

### What you will learn

- Why an RC oscillator drifts and a crystal does not.
- How to start the HSE: HSEON, then wait for HSERDY.
- Why every wait for hardware needs a time-out.
- How to switch SYSCLK (SW) and confirm it (SWS).
- What HSEBYP, HSITRIM and the clock security system (CSS) are for.
- Why the oscillator in use can never be switched off.

### Before you start

Lesson 3.1 (the clock tree).

## In simple words

> The HSI is a small clock built from a resistor and a capacitor: quick to start, a bit imprecise. The HSE uses a quartz crystal: slow to start, very precise.

An **RC oscillator** charges a capacitor through a resistor, again and again. Its speed depends on the exact resistance and capacitance, which change a little from chip to chip and with temperature. The STM32's HSI is adjusted at the factory to 8 MHz, but it can be 1 % off at room temperature and a few percent off when very hot or cold.

A **quartz crystal** is a tiny slice of quartz that vibrates at one exact frequency, set by its size and cut. An oscillator built around it is accurate to a few parts per hundred thousand. The price: a crystal takes a moment to start vibrating, about 2 ms, and the program must wait for it.

Switching from one to the other is like changing engines while driving: start the new engine, wait until it runs smoothly, then move the load over, and only then switch off the old one if you want.

### Words to know

| Word | Meaning |
|---|---|
| RC oscillator | A clock made by charging a capacitor through a resistor |
| Crystal oscillator | A clock made by a vibrating quartz crystal |
| HSEON / HSERDY | Turn the HSE on / the HSE is stable and ready |
| SW / SWS | The system clock switch: your request / the source really in use |
| Time-out | A limit on how long a program waits for something |
| Fallback | What a program does when the normal path fails |
| ppm | Parts per million: 50 ppm = 0.005 % |

## How it works

### RC against crystal

| | HSI (RC) | HSE (crystal) |
|---|---|---|
| Frequency | 8 MHz | 8 MHz on the Blue Pill |
| Accuracy at 25 °C | about ±1 % | about ±0.005 % (±50 ppm) |
| Over −40 to 85 °C | a few percent | about ±0.01 % at worst |
| Start-up | about 2 µs | about 2 ms |
| Extra parts | none | the crystal and two small capacitors (on the board) |
| A day's drift as a clock | up to about 15 minutes | a few seconds |

### Starting the HSE

1. Set **HSEON** (bit 16 of RCC_CR).
2. Wait until **HSERDY** (bit 17) is 1. The hardware sets it after counting a number of good cycles of the crystal: the oscillator has started and is steady.
3. Never wait forever: if the crystal is missing, broken, or its solder joint cracked, HSERDY never comes. Count, and give up after a limit.

```c
RCC->CR |= RCC_CR_HSEON;
uint32_t n = 0;
while (!(RCC->CR & RCC_CR_HSERDY) && ++n < 100000) { }   /* about 2 ms needed; give up after much more */
if (!(RCC->CR & RCC_CR_HSERDY)) { /* no crystal: fall back */ }
```

100 000 rounds of this loop at 8 MHz take well over 2 ms (several cycles each), and far less than a second: a generous limit. ST's own start-up code uses the same idea with its `HSE_STARTUP_TIMEOUT`.

### Switching SYSCLK

```c
RCC->CFGR = (RCC->CFGR & ~RCC_CFGR_SW_Msk) | RCC_CFGR_SW_HSE;          /* request: HSE */
while ((RCC->CFGR & RCC_CFGR_SWS_Msk) != RCC_CFGR_SWS_HSE) { }         /* wait until it is in use */
```

The switch itself takes a few clock cycles; the hardware makes it glitch-free (no half-length clock pulse in between). SWS turns to 01 when it is done. The chip will not switch to a source that is not ready: if HSERDY were 0, SWS would stay at HSI.

### Timeline of the start

```timeline
@caption From power-on to running from the crystal (not to scale)
@scale 0 10
@unit ms
@ticks 0, 2, 4
HSI: 0-10 "8 MHz RC: running from reset" a
HSE: 0.2-2.2 "crystal starting" w, 2.2-10 "stable: HSERDY = 1" b
SYSCLK: 0-2.3 "HSI" a, 2.3-10 "HSE" b
^ 0.2 "HSEON"
^ 2.3 "SW = HSE, SWS = HSE"
```

### What a careful program does when the crystal fails

| Situation | Sensible reaction |
|---|---|
| HSERDY never comes | stay on the HSI; switch HSEON off again; report it (here: a fast blink) |
| the crystal stops later, while in use | the clock security system can catch it (below) |

The program in this lesson keeps running in both cases. That is the point of a fallback: a device that cannot start its crystal should still answer, even if its timing is less precise.

### The other knobs

| Bit or field | Register | What it does |
|---|---|---|
| HSEBYP | RCC_CR bit 18 | Bypass: take a ready-made clock signal on OSC_IN instead of driving a crystal. For boards with an oscillator module. Set it only while HSEON is 0. The Blue Pill has a crystal, so never set it here. |
| HSITRIM | RCC_CR bits 7:3 | Fine-tunes the HSI, about 40 kHz per step around the factory value (16). Used to calibrate the HSI against a known reference. |
| HSICAL | RCC_CR bits 15:8 | The factory calibration value: read-only. |
| CSSON | RCC_CR bit 19 | Clock security system: if the HSE fails while in use, the hardware switches SYSCLK back to the HSI and raises an NMI, so the program can react instead of stopping. |

### Switching an oscillator off

An oscillator that runs SYSCLK (directly or through the PLL) cannot be switched off: the hardware ignores the request. Once running from the HSE, a program may switch the HSI off to save a little current, but most programs keep it: the flash programming interface and the CSS fallback need it.

## The registers, explained

### RCC_CR

```bits
RCC_CR
17 HSERDY = 1 the HSE is stable (read-only)
16 HSEON = 1 start the HSE
1 HSIRDY = 1 the HSI is stable (read-only)
0 HSION = 1 the HSI is on (reset value)
```

| Address | Reset | We write | Then wait for |
|---|---|---|---|
| 0x4002 1000 | 0x0000 XX83 (HSI on and ready, HSITRIM 16) | HSEON | HSERDY |

### RCC_CFGR: SW and SWS

```bits
RCC_CFGR
3:2 SWS = 01 the HSE is in use (read-only)
1:0 SW = 01 choose the HSE
```

| SW / SWS | Source |
|---|---|
| 00 | HSI |
| 01 | HSE |
| 10 | PLL |
| 11 | not allowed |

## The code

```c
#include <stdint.h>
#include "stm32f1.h"

static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }
static void delay_ms(uint32_t n) { uint32_t t = ms; while (ms - t < n); }

static int use_hse(void) {                       /* 1: running from the crystal, 0: still on the HSI */
    RCC->CR |= RCC_CR_HSEON;                     /* start the crystal oscillator */
    for (uint32_t n = 0; !(RCC->CR & RCC_CR_HSERDY); n++)
        if (n > 100000) { RCC->CR &= ~RCC_CR_HSEON; return 0; }   /* no crystal: give up, stay on the HSI */
    RCC->CFGR = (RCC->CFGR & ~RCC_CFGR_SW_Msk) | RCC_CFGR_SW_HSE;   /* switch SYSCLK to the HSE... */
    while ((RCC->CFGR & RCC_CFGR_SWS_Msk) != RCC_CFGR_SWS_HSE) { } /* ...and wait until it is in use */
    return 1;
}

int main(void) {
    int ok = use_hse();
    RCC->APB2ENR |= RCC_APB2ENR_IOPCEN;
    gpio_cfg(GPIOC, 13, GPIO_OUT_PP_2MHZ);
    SysTick->LOAD = 8000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;   /* 8 MHz either way: 1 ms */

    uint32_t half = ok ? 500 : 100;              /* 1 Hz when all is well, 5 Hz as an alarm */
    for (;;) {
        GPIOC->BRR = 1u << 13; delay_ms(half);
        GPIOC->BSRR = 1u << 13; delay_ms(half);
    }
}
```

### Line by line

1. `use_hse()` holds the whole procedure and says whether it worked.
2. The `for` loop waits for HSERDY and counts; past the limit it switches the HSE off again and returns 0.
3. The CFGR line changes only the SW field; the `while` waits for SWS to confirm.
4. SysTick's LOAD stays 8000 − 1: the HSE is 8 MHz, like the HSI.
5. The blink speed tells you, without a debugger, which path the program took.

## Try it

[Open in simulator](/simulator/?lesson=stm32-blue-pill-3-2)

### Step by step

1. Build and Run. The LED blinks once a second: the crystal started.
2. CPU Registers: `clock 8 MHz` still, but RCC_CFGR's low bits read 0x5 (SW = 01, SWS = 01).
3. Measure the start: the simulator models the crystal's 2 ms start-up, so the switch happens at about 2 ms of simulated time.

### Experiments

- **Break the crystal.** Set HSEBYP before HSEON: `RCC->CR |= RCC_CR_HSEBYP;`. With a crystal (not an oscillator module) on the board, a bypassed HSE never gets a clock, HSERDY never comes, and the program falls back: 5 Hz.
- **No wait.** Remove the `for` loop. The SW request is made too early; the hardware refuses to switch to a source that is not ready, and SWS stays at HSI until the crystal is up. The simulator adds a note saying so. The `while` on SWS saves the program here; without it the code would wrongly believe it was on the crystal.
- **Watch it on MCO.** Add lesson 3.1's MCO lines with `RCC_CFGR_MCO_HSE`: PA8 shows 8 MHz once the crystal runs.

## Mistakes the simulator catches

- **Waiting forever for HSERDY.** What you see: on a board with a bad crystal, a program that never gets to `main()`'s first LED line. Fix: a time-out and a fallback.
- **Assuming the switch happened.** What you see: timing calculated for the wrong clock. Fix: wait for SWS.
- **HSEBYP with a crystal.** What you see: HSERDY never comes. Why: bypass expects a clock signal, not a crystal. Fix: leave HSEBYP at 0 on the Blue Pill.
- **Switching off the source in use.** What you see: nothing (the request is ignored), and code that thought it saved power did not. Fix: switch SYSCLK first, then the old oscillator off.

## Check yourself

1. Why does the HSI drift more than the HSE?
2. Which bit starts the HSE, and which one says it is ready?
3. Why does the wait for HSERDY need a limit?
4. After writing SW = 01, what tells you the chip is running from the HSE?
5. What is HSEBYP for, and why is it wrong on a Blue Pill?
6. What does the clock security system do when the crystal fails?

### Answers

1. It is an RC oscillator: its frequency depends on a resistor and a capacitor that vary with the chip and with temperature; the crystal's frequency is set by the quartz itself.
2. HSEON (RCC_CR bit 16) starts it; HSERDY (bit 17) says it is ready.
3. A missing or broken crystal never becomes ready, and the program would hang before doing anything.
4. SWS (RCC_CFGR bits 3:2) reads 01.
5. It takes a ready clock signal from an external oscillator module on OSC_IN; the Blue Pill has a bare crystal, which needs the oscillator's driver, so bypassed it never starts.
6. It switches SYSCLK back to the HSI and raises an NMI, so the program keeps running and can react.
