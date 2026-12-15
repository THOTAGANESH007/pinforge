---
id: stm32-blue-pill-7-6
course: stm32-blue-pill
status: published
writer: PinForge team
circuit: motor PA6 PB12 PB13; btn PA0; btn PA1; btn PA2
test: run 5ms; press PA0; run 30ms; release PA0; run 30ms; press PA0; run 30ms; release PA0; run 30ms; press PA0; run 30ms; release PA0; run 30ms; run 400ms; expect duty PA6 30 1; expect high PB12; expect low PB13; press PA2; run 30ms; release PA2; run 200ms; expect duty PA6 10 3; expect high PB12; run 800ms; expect duty PA6 30 1; expect low PB12; expect high PB13
tested: 2026-12-15
seo_title: STM32 Blue Pill lab: DC motor speed and direction with an L298N, 20 kHz PWM, soft start and safe reversing
description: Lab for Module 7. Drive a DC motor through an L298N H-bridge from the Blue Pill: speed by 20 kHz PWM on ENA (TIM3_CH1, PA6), direction by IN1 and IN2 (PB12, PB13), three buttons for faster, slower and reverse, a gentle ramp so the motor never jumps, and reversing only after the motor has slowed to a stop.
---
# Lab: DC motor speed and direction

## What you will build

A small motor controller. A DC motor is connected through an **L298N** driver module, and three buttons control it:

| Button | Pin | Does |
|---|---|---|
| Faster | PA0 | +10 % speed (up to 100 %) |
| Slower | PA1 | −10 % speed (down to 0) |
| Reverse | PA2 | change direction |

| L298N input | Pin | Signal |
|---|---|---|
| ENA (speed) | PA6 = TIM3_CH1 | 20 kHz PWM, 0 to 100 % |
| IN1, IN2 (direction) | PB12, PB13 | 1-0 forward, 0-1 backward |

The motor never jumps: the speed follows the target by 1 % every 10 ms, a soft start and a soft stop. And when you press Reverse, the program first slows the motor down to 0, then changes direction, then speeds up again. In the simulator the motor shows its speed in rpm and its direction, and the L298N warns if it is overloaded.

### What you will learn

- How an H-bridge controls a motor's direction, and what the L298N's inputs mean.
- Why the speed PWM runs at 20 kHz.
- How to ramp the speed instead of switching it.
- Why a motor must stop before it is reversed.
- How to read three buttons reliably from a 10 ms tick.
- What the L298N costs you: its voltage drop and its heat.

### Before you start

Lessons 7.1 and 7.2 (PWM). Lesson 7.4 explains the half-bridge that the L298N contains twice.

## In simple words

> Two half-bridges make a full bridge, an "H". Turn on the upper left and lower right switches and current flows one way through the motor; turn on the other two and it flows the other way.

The L298N module contains two such H-bridges (A and B) and does the dead-time and switch-pairing for you. You give it three logic signals per motor: IN1 and IN2 choose which diagonal is on (the direction), and ENA switches the whole bridge on and off. PWM on ENA switches it on and off 20 000 times a second, so the motor sees the supply voltage for a share of the time: the duty cycle sets its speed.

### Words to know

| Word | Meaning |
|---|---|
| H-bridge | Four switches around a motor: either direction, from one supply |
| ENA | Enable A: the L298N's speed input for motor A |
| IN1, IN2 | Direction inputs for motor A |
| Ramp | Changing the speed in small steps over time |
| Back-EMF | The voltage a spinning motor makes, like a generator |
| Coast / brake | Motor free-running (ENA low) / motor shorted to stop fast (IN1 = IN2) |

## How it works

### The L298N's truth table

| ENA | IN1 | IN2 | Motor |
|---|---|---|---|
| 0 | x | x | coasts (free-running) |
| 1 | 1 | 0 | forward |
| 1 | 0 | 1 | backward |
| 1 | 0 | 0 | brakes (both lower switches on) |
| 1 | 1 | 1 | brakes (both upper switches on) |
| PWM | 1 | 0 | forward at the duty's speed |

### The circuit

```schematic
@caption The motor on the L298N's OUT1 and OUT2; the module has its own supply, its GND joined to the Blue Pill's
box 0 1 4 5 "Blue Pill"
box 8 1 4 5 "L298N"
box 15 2 3 3 "motor"
wire 4 2 8 2
wire 4 3.5 8 3.5
wire 4 5 8 5
wire 12 3 15 3
wire 12 4 15 4
label 4.3 1.7 "PA6 -> ENA" s
label 4.3 3.2 "PB12 -> IN1" s
label 4.3 4.7 "PB13 -> IN2" s
label 8 7 "7.4 V supply, GND shared" s
```

The motor runs from its own supply (7.4 V here), through the L298N. The Blue Pill only sends 3.3 V logic signals, which the L298N accepts as high. The two GNDs must be joined, or the logic signals have no common reference; the simulator warns if they are not.

### Why 20 kHz

The motor's coils are pushed by every PWM pulse. At 1 kHz that push is audible as a whine. Above about 18 kHz people cannot hear it. 20 kHz at 72 MHz with PSC = 0 gives ARR + 1 = 3 600, 3 600 duty steps: plenty. Much faster is not better: the L298N's transistors are slow, and each switching edge costs power, which becomes heat.

### Ramping

```timeline
@caption Three "faster" presses, then "reverse": the duty ramps 1 % per 10 ms, and the direction changes only at 0
@scale 0 1500
@unit ms
@ticks 0, 300, 600, 900, 1200
target: 0-60 "0" a, 60-120 "10" a, 120-180 "20" a, 180-1500 "30 %" b
duty: 0-310 "ramps up to 30" w, 310-560 "30 %" b, 560-860 "ramps down to 0" w, 860-1160 "ramps up, backward" w, 1160-1500 "30 %" b
IN1/IN2: 0-860 "1 0 forward" b, 860-1500 "0 1 backward" a
^ 560 "reverse"
```

A DC motor at rest draws a large current when full voltage hits it: only its winding's resistance limits it. A ramp keeps that starting current low, protects gears and belts from a jolt, and keeps a robot from tipping over.

### Why stop before reversing

A spinning motor is a generator: it makes a voltage (back-EMF) proportional to its speed. Reverse the bridge at full speed and the supply voltage and the back-EMF **add up** across the winding: twice the starting current, the worst case for the driver. The program makes reversing safe by setting the duty's goal to 0 while the direction is wrong, and swapping IN1/IN2 only when the duty has reached 0.

### Reading the buttons every 10 ms

SysTick runs every millisecond; the button and ramp code runs every tenth tick. Sampling a button every 10 ms is a simple debounce (lesson 2.3): bounces last a few milliseconds, so two samples 10 ms apart rarely see more than one change. A press is a change from 1 (up) to 0 (pressed) between two samples: `was & ~now`.

### What the L298N costs

The L298N uses bipolar transistors: about 2 V is lost across it at 1 A (more at higher current). From 7.4 V the motor gets about 5.4 V at 100 %. The lost power heats the chip: the simulator tracks its temperature and warns when its thermal protection would cut in. Modern MOSFET drivers (DRV8871, TB6612FNG) lose far less, with the same three-signal interface.

## The registers, explained

| Register | Value | Meaning |
|---|---|---|
| TIM3_PSC / ARR | 0 / 3 599 | 20 kHz, 3 600 steps |
| TIM3_CCR1 | duty × 36 | 0 to 3 600: 0 to 100 % |
| TIM3_CCMR1 | 0x0068 | PWM mode 1, preload |
| TIM3_CCER | CC1E | ENA driven by the timer |
| GPIOB_BSRR | IN1/IN2 in one write | both direction pins change at once |
| GPIOA_CRL | PA0-PA2 0x8, PA6 0xB | buttons with pull-up; ENA alternate function |

```bits
GPIOB_BSRR (forward)
29 BR13 = 1 IN2 low
12 BS12 = 1 IN1 high
```

## The code

```c
#include <stdint.h>
#include "stm32f1.h"

/* L298N: ENA (speed, PWM) on PA6 = TIM3_CH1, IN1 on PB12, IN2 on PB13.
   Buttons to GND: PA0 faster, PA1 slower, PA2 reverse. */
static volatile uint32_t ms;
static uint32_t target = 0;                          /* the speed asked for, 0 to 100 % */
static uint32_t duty = 0;                            /* the speed now: follows target slowly */
static uint32_t forward = 1, want_forward = 1;

static void set_direction(uint32_t fwd) {            /* IN1/IN2: 10 forward, 01 backward */
    if (fwd) { GPIOB->BSRR = (1u << 12) | (1u << (13 + 16)); }
    else     { GPIOB->BSRR = (1u << 13) | (1u << (12 + 16)); }
}

void SysTick_Handler(void) {                         /* every 1 ms */
    ms++;
    if (ms % 10) return;                             /* the rest runs every 10 ms */

    static uint32_t was = 0x7;                       /* the three buttons' last readings (1 = up) */
    uint32_t now = GPIOA->IDR & 0x7, pressed = was & ~now;   /* a 1 -> 0 change: a press */
    was = now;
    if ((pressed & 1) && target < 100) target += 10;
    if ((pressed & 2) && target > 0)   target -= 10;
    if (pressed & 4) want_forward = !want_forward;

    uint32_t goal = (want_forward == forward) ? target : 0;   /* reversing: slow down to 0 first */
    if (duty < goal) duty++;                         /* 1 % per 10 ms: a gentle ramp */
    else if (duty > goal) duty--;
    if (duty == 0 && want_forward != forward) {      /* stopped: now it is safe to change direction */
        forward = want_forward;
        set_direction(forward);
    }
    TIM3->CCR1 = duty * 36;                          /* 0 to 100 % of ARR + 1 = 3 600 */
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
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_IOPBEN;
    RCC->APB1ENR |= RCC_APB1ENR_TIM3EN;
    for (int p = 0; p <= 2; p++) gpio_cfg(GPIOA, p, GPIO_IN_PULL);
    GPIOA->BSRR = 0x7;                               /* pull-ups on PA0-PA2 */
    gpio_cfg(GPIOA, 6, GPIO_AF_PP_50MHZ);            /* ENA: TIM3_CH1 */
    gpio_cfg(GPIOB, 12, GPIO_OUT_PP_2MHZ);           /* IN1 */
    gpio_cfg(GPIOB, 13, GPIO_OUT_PP_2MHZ);           /* IN2 */
    set_direction(1);

    TIM3->PSC = 0;                                   /* 72 MHz */
    TIM3->ARR = 3600 - 1;                            /* 20 kHz: above hearing, no motor whine */
    TIM3->CCR1 = 0;
    TIM3->CCMR1 = (6u << TIM_CCMR1_OC1M_Pos) | TIM_CCMR1_OC1PE;   /* PWM mode 1, preload */
    TIM3->CCER = TIM_CCER_CC1E;
    TIM3->CR1 = TIM_CR1_ARPE;
    TIM3->EGR = TIM_EGR_UG;
    TIM3->CR1 |= TIM_CR1_CEN;
    SysTick_Config(72000000 / 1000);

    for (;;) { __WFI(); }
}
```

### Line by line

1. `set_direction()` writes both IN pins in one BSRR write: there is never a moment with an unintended combination.
2. SysTick counts milliseconds and, every 10 ms, reads the buttons, updates the target, and steps the duty one percent towards its goal.
3. The goal is the target only when the direction is right; otherwise it is 0. When the duty reaches 0 with a direction change pending, the direction is swapped.
4. CCR1 = duty × 36 maps 0 to 100 % onto 0 to 3 600.
5. `main()` sets up the pins, the 20 kHz PWM with preload, and SysTick, then sleeps.

## Try it

[Open in simulator](/simulator/?lesson=stm32-blue-pill-7-6)

### Step by step

1. Build and Run. The motor is stopped.
2. Press Faster three times: the motor speeds up smoothly to about a third of its top speed; the rpm readout climbs.
3. Press Reverse: it slows to a stop, then turns the other way and speeds up again.
4. Press Faster seven more times: 100 %. The L298N part warns if its current or its chip temperature gets too high.
5. Logic Analyzer on PA6, PB12, PB13: the PWM's duty changes in small steps; IN1 and IN2 swap only while PA6 is low all the time.

### Experiments

- **No ramp.** Set `duty = goal;` directly. The motor jumps to its new speed; at high targets the L298N may warn about the starting current.
- **Reverse at speed.** Remove the "goal = 0 while reversing" logic and swap IN1/IN2 at once, at full speed. The motor reverses abruptly; this is the moment a real driver sees its largest current.
- **Brake against coast.** Add a fourth button that sets IN1 = IN2 = 0 with ENA at 100 % (brake), and compare the stopping time with setting the duty to 0 (coast).
- **Audible PWM.** PSC = 9 and ARR = 7 199 give 1 kHz (then CCR1 = duty × 72). On a real motor you would now hear a whine.

## Mistakes the simulator catches

- **GND not shared.** What you see: the L298N's warning that its GND is not joined to the board GND; the motor does not respond. Fix: wire both GNDs together.
- **The ENA jumper left on.** What you see: a warning that ENA is tied to 5 V by its jumper, so PA6 cannot change the speed. Fix: set ENA to "pin" on the module.
- **No motor supply.** What you see: a warning that VS is too low; the outputs stay off. Fix: a supply on the 12V terminal.
- **Overload.** What you see: a warning when the motor's starting current passes 3 A, or the chip's temperature reaches its shutdown. Fix: ramp, a lower supply, or a bigger driver.

## Check yourself

1. Which IN1/IN2 combination makes the motor brake, and which makes it coast?
2. Why does the PWM run at 20 kHz and not 1 kHz?
3. Why does the program slow the motor to 0 before reversing?
4. With CCR1 = duty × 36, what CCR1 gives 75 %?
5. Why are IN1 and IN2 written in one BSRR write?
6. Roughly what voltage does the motor get at 100 % from a 7.4 V supply through an L298N?

### Answers

1. Brake: ENA high with IN1 = IN2. Coast: ENA low.
2. 1 kHz is audible as a whine in the motor; above about 18 kHz it is not.
3. A spinning motor's back-EMF adds to the supply when the bridge is reversed, doubling the current; at rest there is no back-EMF.
4. 75 × 36 = 2 700 (of 3 600).
5. So both direction pins change at the same instant; two writes would pass through an intermediate state (both high or both low) for a moment.
6. About 5.4 V: the L298N drops about 2 V.
