---
id: stm32-blue-pill-6-7
course: stm32-blue-pill
status: published
writer: PinForge team
circuit: bar PA0 8; btn PB6; btn PB7
test: run 5ms; set PB6 0; run 2ms; set PB7 0; run 2ms; set PB6 1; run 2ms; set PB7 1; run 2ms; set PB6 0; run 2ms; set PB7 0; run 2ms; set PB6 1; run 2ms; set PB7 1; run 2ms; set PB6 0; run 2ms; set PB7 0; run 2ms; set PB6 1; run 2ms; set PB7 1; run 2ms; run 1ms; expect bits PA0 8 = 0x03; expect high PC13; set PB7 0; run 2ms; set PB6 0; run 2ms; set PB7 1; run 2ms; set PB6 1; run 2ms; run 1ms; expect bits PA0 8 = 0x02; expect low PC13; set PB7 0; run 2ms; set PB6 0; run 2ms; set PB7 1; run 2ms; set PB6 1; run 2ms; set PB7 0; run 2ms; set PB6 0; run 2ms; set PB7 1; run 2ms; set PB6 1; run 2ms; set PB7 0; run 2ms; set PB6 0; run 2ms; set PB7 1; run 2ms; set PB6 1; run 2ms; run 1ms; expect bits PA0 8 = 0xFF
tested: 2026-12-15
seo_title: STM32 timer encoder mode: reading a quadrature rotary encoder with TIM4 (SMS = 011), position, direction and filters
description: Read a quadrature (incremental) encoder on the STM32F103 with no CPU work: TIM4 in encoder mode counts up or down on the edges of signals A and B on PB6 and PB7. Quadrature explained, encoder modes 1, 2 and 3, the input filters for mechanical encoders, DIR, signed positions and speed from the count.
---
# Encoder mode

## What you will build

A position counter for a rotary encoder, kept entirely by TIM4. The encoder's two signals, **A** on PB6 and **B** on PB7, go straight into the timer's channels 1 and 2. TIM4 counts **up** when A changes before B and **down** when B changes before A, on every edge, with no interrupt and no code. The main loop only reads the count:

- the position (one step per click of the knob) is shown in binary on an 8-LED bar on PA0 to PA7; turning backwards past 0 shows −1 as 1111 1111;
- the board's LED on PC13 lights while the last movement was backwards.

Rotary encoders are everywhere: the volume knob of a car radio, a 3D printer's menu knob, the wheel of a mouse, and on motors to measure position and speed.

### What you will learn

- What a quadrature signal is, and how direction is hidden in it.
- Encoder modes 1, 2 and 3: how many counts per step.
- Why the timer's input filters matter for a mechanical encoder.
- How to read a position as a signed number, and the direction from DIR.
- How to get speed from the count.
- Why the hardware beats a software decoder.

### Before you start

Lessons 6.1 (counting) and 6.5 (input channels).

## In simple words

> An encoder gives two square waves, A and B, a quarter of a cycle apart. Which one changes first tells you the direction; how many changes there were tells you how far.

Picture two people walking side by side, one always a half step ahead. If you only see their feet, you can still tell which way they walk: the one ahead is the one whose foot lands first. A rotary encoder has two contacts placed so that one always switches a little before the other. Turn one way and A leads; turn the other way and B leads.

The timer has a mode made exactly for this. At each edge of A or B it looks at the level of the other signal, decides the direction, and counts up or down. CNT **is** the position. The CPU can be asleep: no turn of the knob is missed, however fast.

### Words to know

| Word | Meaning |
|---|---|
| Quadrature | Two signals 90° apart: A and B |
| Detent | A click of a mechanical knob: usually one full cycle, 4 edges |
| Counts per step | How many edges the timer counts per detent (1, 2 or 4 by mode) |
| Encoder mode | SMS = 001, 010 or 011 in SMCR |
| DIR | CR1 bit 4: in encoder mode it shows the last counting direction |
| Incremental encoder | One that reports movement, not absolute position |

## How it works

### The signals

```wave
@caption One detent forward (A leads) and one backward (B leads), with pull-ups: the contacts pull to GND
@ticks "forward" 0, "backward" 6
A: 10011111001
B: 11001110011
```

| Edge | Level of the other signal | Direction (mode 3) |
|---|---|---|
| A falls | B high | up |
| B falls | A low | up |
| A rises | B low | up |
| B rises | A high | up |
| any edge in the opposite order | | down |

Four edges per cycle, each one counted: that is **×4 decoding**, the finest resolution an encoder can give.

### The three encoder modes

| SMS | Mode | Counts on | Counts per cycle |
|---|---|---|---|
| 001 | encoder mode 1 | TI2 edges, direction from TI1's level | 2 |
| 010 | encoder mode 2 | TI1 edges, direction from TI2's level | 2 |
| 011 | encoder mode 3 | both | 4 |

Mode 3 is the usual choice. A typical knob has 20 or 24 detents per turn and one full cycle per detent, so 80 or 96 counts per turn: dividing CNT by 4 gives the detents.

### The counter as a position

ARR sets the range. With ARR = 0xFFFF the counter runs 0 to 65 535 and wraps both ways: one step back from 0 gives 65 535. Read as a **signed** 16-bit number, that is −1, so positions on both sides of 0 come out naturally:

```c
int16_t pos = (int16_t)TIM4->CNT / 4;     /* counts to detents, signed */
```

C's division rounds toward zero, so −1, −2 and −3 counts all give 0 detents. For a knob that rests on a detent (a multiple of 4) it does not matter; for exact behaviour around 0, use `>> 2`, which rounds down with GCC.

A smaller ARR makes a counter that wraps by itself: ARR = 95 on a 24-detent knob gives an angle that comes back to 0 after one full turn.

### Filters for mechanical encoders

A knob's contacts bounce, just like a button's. The timer's input filter (IC1F, IC2F, lesson 6.5) helps against short spikes: with 15, each edge must be stable for 256 timer clocks (3.6 µs). Bounce longer than that can still cause an extra count up and down, which cancel out: the quadrature decoder is naturally forgiving, because a bounce always reverses itself. Optical and magnetic encoders on motors do not bounce, and there the filter only protects against electrical noise.

### Speed

The count's change over a fixed time is the speed:

```c
int16_t now = (int16_t)TIM4->CNT;
int16_t moved = (int16_t)(now - before);   /* counts in the last 10 ms, signed, wrap-safe */
before = now;
```

Read it from a timer interrupt every 10 ms (lesson 6.3), and `moved × 100 / counts_per_turn` is turns per second.

### Hardware against software

| | Encoder mode | Software (EXTI on A and B) |
|---|---|---|
| CPU work per edge | none | an interrupt |
| Highest speed | millions of edges per second | limited by interrupt time |
| Missed edges | never (the filter aside) | when interrupts are blocked |
| Pins | channel 1 and 2 of one timer | any two |

## The registers, explained

### TIMx_SMCR in encoder mode

```bits
TIMx_SMCR
2:0 SMS = 011 encoder mode 3: count on TI1 and TI2 edges
```

### This program's values

| Register | Value | Meaning |
|---|---|---|
| CCMR1 | 0xF1F1 | CC1S = CC2S = 01 (inputs), IC1F = IC2F = 15 |
| CCER | 0 | CC1P = CC2P = 0: A and B not inverted |
| SMCR | 0x0003 | encoder mode 3 |
| ARR | 0xFFFF | full 16-bit range |
| CNT | the position in counts | |
| CR1 | CEN; DIR shows the last direction | |

Leave PSC at 0 in encoder mode: the edges of A and B clock the counter, and each should count once.

## The code

```c
#include <stdint.h>
#include "stm32f1.h"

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
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_IOPBEN | RCC_APB2ENR_IOPCEN;
    RCC->APB1ENR |= RCC_APB1ENR_TIM4EN;
    GPIOA->CRL = 0x22222222;                         /* PA0-PA7: the position, in binary */
    gpio_cfg(GPIOC, 13, GPIO_OUT_PP_2MHZ);           /* the board's LED: the direction */
    gpio_cfg(GPIOB, 6, GPIO_IN_PULL);                /* PB6 = TIM4_CH1 = encoder A */
    gpio_cfg(GPIOB, 7, GPIO_IN_PULL);                /* PB7 = TIM4_CH2 = encoder B */
    GPIOB->BSRR = (1u << 6) | (1u << 7);             /* pull-ups: the encoder's contacts switch to GND */

    TIM4->ARR = 0xFFFF;                              /* the whole 16 bits of position */
    TIM4->CCMR1 = TIM_CCMR1_CC1S_0 | TIM_CCMR1_CC2S_0        /* CC1S = 01, CC2S = 01: TI1 and TI2 as inputs */
                | (15u << TIM_CCMR1_IC1F_Pos) | (15u << TIM_CCMR1_IC2F_Pos);   /* the strongest filter on both */
    TIM4->CCER = 0;                                  /* CC1P = CC2P = 0: no inversion */
    TIM4->SMCR = 3u << TIM_SMCR_SMS_Pos;             /* SMS = 011: encoder mode 3, count on every edge of A and B */
    TIM4->CNT = 0;
    TIM4->CR1 = TIM_CR1_CEN;

    for (;;) {
        int16_t pos = (int16_t)TIM4->CNT / 4;        /* 4 edges per step of a typical encoder; signed: -1 is below 0 */
        GPIOA->ODR = (uint8_t)pos;                   /* -1 shows as 1111 1111 */
        if (TIM4->CR1 & TIM_CR1_DIR) GPIOC->BRR = 1u << 13;   /* last turn was "down": LED on */
        else                         GPIOC->BSRR = 1u << 13;  /* "up": LED off */
    }
}
```

### Line by line

1. PB6 and PB7 are inputs with pull-ups: a mechanical encoder's common pin goes to GND, and its A and B contacts pull the lines low.
2. CCMR1 makes both channels inputs from their own pins, with the strongest filter.
3. SMCR = 3 selects encoder mode 3; from now on, A and B clock the counter.
4. CNT = 0 sets the starting position; CEN starts the decoder.
5. The main loop turns the count into detents, signed, and shows them; DIR drives the LED.

## Try it

[Open in simulator](/simulator/?lesson=stm32-blue-pill-6-7)

### Step by step

1. Build and Run. The bar shows 0.
2. Use the two buttons as the encoder's contacts. Press A, press B, release A, release B: one step forward, the bar shows 1. Do it again: 2.
3. Now in the other order: press B, press A, release B, release A: one step back, and the board's LED lights (DIR = 1).
4. Go back past 0: the bar shows 1111 1111, which is −1.
5. CPU Registers: the TIM4 line shows CNT changing by one at every press and release.

### Experiments

- **Mode 1.** SMS = 001 and divide by 2: only B's edges count. Watch CNT step half as often.
- **Invert one input.** Set CC1P = 1: forward and backward swap. That is the fix for an encoder wired the other way round.
- **A wrapping angle.** ARR = 95 and no division: the count stays within 0 to 95, like an angle in steps of 3.75° on a 24-detent knob.
- **Speed.** Add a TIM3 interrupt every 100 ms that computes `moved` and shows it on the bar instead of the position. Press the button sequence quickly and slowly.

## Mistakes the simulator catches

- **Pins on the wrong timer.** Encoder mode needs channel 1 and 2 of the same timer (PB6/PB7 for TIM4, PA0/PA1 for TIM2, PA6/PA7 for TIM3, PA8/PA9 for TIM1). Other pins: nothing counts.
- **CC1S or CC2S left at 00.** The channels are outputs and the decoder sees no inputs: CNT never moves. Fix: 01 for both.
- **Unsigned position.** Going back past 0 shows 16 383 (65 535 / 4) instead of −1. Fix: cast CNT to `int16_t`.
- **A floating input.** Without the pull-ups, the open contacts leave PB6 and PB7 floating. In the simulator a floating pin reads 0, so the first press does nothing; on a board the count wanders with noise. Fix: pull-ups (or the encoder module's own resistors).

## Check yourself

1. How does the timer know the direction from A and B?
2. How many counts per cycle in modes 1, 2 and 3?
3. A 20-detent knob in mode 3 is turned one full turn. How much does CNT change?
4. CNT reads 65 532. What position in detents is that, and how do you get it in C?
5. Why do bounces on a mechanical encoder mostly cancel out?
6. How would you measure speed in turns per second?

### Answers

1. At each edge of one signal it looks at the level of the other: the combination says whether A or B leads.
2. 2, 2 and 4.
3. 20 × 4 = 80 counts.
4. As a signed 16-bit number it is −4 counts, −1 detent: `(int16_t)TIM4->CNT / 4`.
5. A bounce is an edge followed by its reverse: the counter goes one up and one down, and ends where it was.
6. Read CNT at fixed intervals (say every 100 ms), take the signed difference, divide by the counts per turn and by the interval.
