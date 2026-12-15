---
id: stm32-blue-pill-15-4
course: stm32-blue-pill
status: published
writer: PinForge team
circuit: motor PA8 PB0 PB1; pot PA1; btn PB13 green; btn PB14 yellow; btn PB12 red; led PB8 green; led PB9 yellow; led PB10 red
test: analog 1 2048; run 200ms; expect serial "motor panel ready"; press PB13; run 50ms; release PB13; run 1000ms; expect serial "start"; expect duty PA8 50 1; expect high PB0; expect low PB1; expect high PB8; analog 1 4095; run 700ms; expect duty PA8 100 1; press PB14; run 50ms; release PB14; run 400ms; expect serial "changing direction"; expect duty PA8 55 3; expect high PB0; expect high PB9; run 2000ms; expect serial "now reverse"; expect low PB0; expect high PB1; expect duty PA8 100 1; expect low PB9; press PB12; run 1ms; expect low PA8; expect low PB1; expect high PB10; release PB12; run 200ms; expect serial "EMERGENCY STOP: motor off"; press PB13; run 50ms; release PB13; run 100ms; expect serial "reset the emergency stop first"; type "reset\r"; run 200ms; expect serial "emergency stop reset: press START"; expect low PB10; press PB13; run 50ms; release PB13; run 1200ms; expect duty PA8 100 1; expect high PB1
tested: 2026-12-15
seo_title: STM32 Blue Pill project: DC motor control panel with an L298N, TIM1 PWM, acceleration ramps, safe reversing, and a hardware emergency stop on the TIM1 break input
description: A complete STM32F103 motor control panel. A four-state machine (stopped, running, changing direction, emergency stop), a speed knob read by the ADC, a 100 %-per-second ramp on TIM1 PWM, reversing only after the motor has stood still, and an emergency stop wired to TIM1's break input that switches the PWM off in hardware and stays latched until a deliberate reset.
---
# Project: motor control panel

## What you will build

The control panel of a machine driven by a DC motor: a mixer, a winch, a small conveyor. A knob sets the speed. START/STOP and DIRECTION buttons work the motor, and a red EMERGENCY STOP button stops it at once and keeps it stopped until someone deliberately resets it. Three lamps show what the machine is doing, and the Serial Monitor reports its state:

```text
motor panel ready: START, DIRECTION, EMERGENCY STOP
start
running, forward 50 % (set 50 %)
changing direction
now reverse
running, reverse 100 % (set 100 %)
EMERGENCY STOP: motor off. Type reset to clear
reset the emergency stop first
> reset
emergency stop reset: press START
```

The specification:

| Requirement | Value |
|---|---|
| Speed | 0 to 100 % from the knob, read 10 times a second |
| Acceleration | At most 100 % per second, up and down |
| START/STOP | Starts, or ramps down to a stop |
| DIRECTION | While running: ramp to 0, wait 300 ms standing still, turn the other way. While stopped: choose the direction |
| EMERGENCY STOP | PWM off in hardware at once; latched until `reset` is typed with the button released |
| Lamps | Green = running, yellow = changing direction, red = emergency stop |
| Commands | `reset`, `?` |
| Safety net | A 1 s watchdog, started first thing |

### What you will learn

- Building a controller as a state machine.
- An acceleration ramp, and why a motor needs one.
- Why a motor must stop before it reverses.
- TIM1's break input: an emergency stop that works without the CPU.
- Why an emergency stop latches, and why its reset must be deliberate.
- Two traps found while testing: an interrupt that can never be cleared, and a watchdog started too late.

### Before you start

Module 7 (PWM, and lesson 7.4 for TIM1, MOE and the break input), lesson 8.2 (one ADC conversion), Module 5 (interrupts), lesson 2.3 (debouncing) and lesson 13.3 (the independent watchdog).

## In simple words

A machine with a motor is dangerous when it does something unexpected: starts by itself, jerks into reverse, keeps running when someone hits the red button. So the controller is built around a few strict rules, and the most important one is enforced by the hardware itself: when the emergency stop is pressed, the motor's power signal goes off within nanoseconds, whatever the program is doing, even if it has crashed.

The rest is good manners towards the machine: speed changes gently, the motor comes to a complete stop before turning the other way, and after an emergency it stays stopped until a person decides it is safe.

### Words to know

| Word | Meaning |
|---|---|
| State machine | A program that is always in one of a few named states, with clear rules for moving between them |
| Ramp | Changing the speed gradually instead of at once |
| Duty cycle | The share of each PWM period the output is high: the motor's power |
| H-bridge | The driver (here the L298N) that can make the motor turn either way |
| Back-EMF | The voltage a spinning motor makes as a generator |
| Break input | A TIM1 pin that switches its outputs off in hardware |
| MOE | Main Output Enable: TIM1's master switch for its outputs |
| Latch | Staying in a state until deliberately released |

## How it works

### The parts

| Part | Pins | Job |
|---|---|---|
| L298N and DC motor | PA8 (TIM1_CH1 PWM to ENA), PB0 (IN1), PB1 (IN2) | The motor |
| Knob | PA1 (ADC1 channel 1) | The speed |
| START/STOP (green) | PB13 | LOW = pressed |
| DIRECTION (yellow) | PB14 | LOW = pressed |
| EMERGENCY STOP (red) | PB12 (TIM1_BKIN) | LOW = pressed |
| Lamps | PB8, PB9, PB10 | Green, yellow, red |

### The state machine

```flow
@dir down
@caption The panel's four states; EMERGENCY STOP can be entered from any of them
any(any state) -> estop[EMERGENCY STOP] : button pressed
estop -> stopped[STOPPED] : reset typed, button up
stopped -> running[RUNNING] : START
running -> changing[CHANGING DIRECTION] : DIRECTION
changing -> running : stood still 300 ms, turned the other way
running -> stopped : START (ramps to 0)
```

| State | Motor | START | DIRECTION |
|---|---|---|---|
| Stopped | Ramps to 0, then IN1 = IN2 = 0 | Run | Choose the direction |
| Running | Follows the knob through the ramp | Stop | Change direction |
| Changing direction | Ramps to 0, waits 300 ms, reverses | Stop | Ignored |
| Emergency stop | Off | Refused | Ignored |

Writing the states down first makes every question answerable: what does DIRECTION do while the motor is reversing? (Nothing.) What does START do after an emergency stop? (Nothing, until a reset.) Most bugs in machine control are a question nobody asked.

### The PWM

TIM1 counts at 1 MHz (PSC = 7) up to ARR = 999: a 1 kHz PWM with 1000 steps, so CCR1 is the duty in tenths of a percent. CCR1 is preloaded (OC1PE), so a new duty starts at the next period, never in the middle of one. TIM1 is an advanced timer: its outputs only work while BDTR.MOE = 1, which is what the emergency stop uses.

### The ramp

Every 10 ms the program moves `duty_now` towards its target by at most 10 counts, 1 % at a time: 100 % per second. In RUNNING the target is the knob; in every other state it is 0. The ramp also smooths a jittery knob, so no extra filter is needed.

### Worked example: a direction change at full speed

The motor runs forward at 100 % and DIRECTION is pressed:

1. 0 to 1.0 s: the ramp brings the duty from 100 % down to 0.
2. 1.0 to 1.3 s: the duty is 0 and the program waits 300 ms, so the motor really stands still.
3. 1.3 s: IN1 and IN2 swap. 1.3 to 2.3 s: the ramp brings the duty back up to 100 %, now in reverse.

So a full-speed reversal takes about 2.3 s. Just under half a second after the press the duty is about 55 % and still forward, which the test checks.

### Why not reverse at once?

At full speed the motor works as a generator: it makes a voltage (back-EMF) close to the supply voltage. Reverse the bridge at that moment, and the supply and the motor's own voltage add up across the winding: the current can reach about twice the current of a start from standstill. That stresses the driver, the supply and the gears, and the jolt can throw a load. Engineers call it plugging; a controller avoids it unless it is designed for it.

`set_bridge()` writes IN1 and IN2 with one BSRR store, so there is never a moment with both HIGH or both changing apart.

### The emergency stop, in hardware

The red button is on PB12, which is TIM1's **break input** (BKIN). With BDTR.BKE = 1 and BKP = 0 (active LOW), the moment PB12 goes LOW the timer itself:

1. clears MOE: the PWM output switches to its idle state at once, without waiting for the end of the period and without the CPU;
2. sets BIF in TIM1->SR and, with BIE, raises the TIM1_BRK interrupt.

OSSI = 1 makes the idle state a driven LOW (OIS1 = 0), so ENA is held low, not left floating. The interrupt then does what the timer cannot: IN1 = IN2 = 0, red lamp on, `estop = 1`. The main loop notices `estop` later, perhaps tens of milliseconds later if it was printing, and only then changes the state and prints the message. The motor does not wait for that: in the test, PA8 is already LOW 1 ms after the press.

### No race with the ramp

The ramp writes CCR1 every 10 ms. If the emergency stop came between the ramp computing a duty and writing it, a software-only stop could be undone by that write. Here it cannot: with MOE = 0 the output stays at its idle level whatever CCR1 holds. And MOE can be set again only by software, and not at all while BKIN is still LOW.

### An interrupt that cannot be cleared

While the break input is active, BIF **cannot be cleared**: the timer sets it again at once. A handler that just returns would be entered again immediately, for as long as the button is held, and the main loop would never run. So the handler switches its own interrupt off (BIE = 0); `reset` clears BIF and switches it on again, once the button is up.

### Latching, and a deliberate reset

After an emergency stop the program stays in that state. START is refused with a message. Only `reset` clears it, and only when the button is no longer pressed. Afterwards the machine is STOPPED: it needs START again. A machine that started by itself when someone released an emergency stop could hurt the person who just fixed it.

### The watchdog comes first

The watchdog is started on the first line of `main`, before any interrupt is enabled, and the program waits for PVU and RVU (lesson 13.3) before the first reload. Started later, after the interrupts, a fault that floods the CPU with interrupts at start-up would stop the program before it ever started the watchdog, and nothing would restart it. Testing found exactly that (see the mistakes below).

### Where you will see this

Drills and lathes, conveyor and lift controls, electric gates, washing machines (which also stop, wait and reverse the drum), winches. Industrial drives have the same ramps (acceleration and deceleration times), the same rules about stopping before reversing, and break inputs exactly like TIM1's, wired to their safety circuits.

### On a real board

A real emergency stop must not depend on electronics alone: the button opens contacts that cut the motor's power directly, and also tells the controller. The program's part is to make sure nothing restarts by itself. Use a latching mushroom button, which stays down until it is turned. Power the L298N from its own supply with its GND joined to the Blue Pill's, put a fuse in the motor circuit, and keep the motor's wires away from the knob's.

## The registers, explained

```bits
TIM1_BDTR
15 MOE = 1 outputs on (cleared by a break)
14 AOE = 0 MOE stays off until software sets it
13 BKP = 0 break when BKIN is LOW
12 BKE = 1 break input on
10 OSSI = 1 drive the idle level when MOE = 0
```

| Register | Setting | Why |
|---|---|---|
| TIM1->PSC, ARR | 7, 999 | 1 kHz PWM, 1000 steps |
| TIM1->CCMR1 | OC1M = 110, OC1PE | PWM mode 1, preloaded duty |
| TIM1->CCER | CC1E | CH1 on PA8 |
| TIM1->DIER | BIE | The break interrupt |
| TIM1->SR | BIF | Set by the break; cleared at reset |
| GPIOB CRH (PB12 to PB14) | inputs with pull-up | Buttons (PB12 also BKIN) |
| GPIOB->BSRR | IN1, IN2, lamps | One-write changes |
| ADC1 SMPR2, SQR3, CR2 | 239.5 cycles, channel 1, ADON, CAL | The knob |
| NVIC priorities | TIM1_BRK 0, SysTick 2, USART1 3 | The break first |

## The code

```c
#include <stdint.h>
#include "stm32f1.h"

/* Project: motor control panel. A DC motor on an L298N: ENA on PA8 (TIM1_CH1 PWM, 1 kHz), IN1 on PB0, IN2 on PB1.
   The knob on PA1 (ADC1 channel 1) sets the speed; START/STOP is on PB13, DIRECTION on PB14 (buttons to GND).
   The EMERGENCY STOP button is on PB12, TIM1's break input: it switches the PWM off in hardware, at once, and stays
   latched until "reset" is typed. The speed follows the knob through a ramp of 100 % per second; a direction change
   ramps down to 0, waits 300 ms, then turns the other way. Lamps: green PB8 = running, yellow PB9 = changing
   direction, red PB10 = emergency stop. USART1 115200 baud: "reset", "?". A 1 s watchdog. 8 MHz HSI. */

#define START_PIN 13
#define DIR_PIN   14
#define ESTOP_PIN 12                             /* TIM1_BKIN */
#define GREEN  (1u << 8)
#define YELLOW (1u << 9)
#define RED    (1u << 10)
#define IN1    (1u << 0)
#define IN2    (1u << 1)

/* ---------- buttons: 10 ms of the same level to change (sampled by SysTick) ---------- */
typedef struct { uint32_t pin, level, n, falls; } input_t;
static volatile input_t start_in = { START_PIN, 1, 10, 0 }, dir_in = { DIR_PIN, 1, 10, 0 };
static volatile uint32_t ms, estop;

static void filter(volatile input_t *in, uint32_t idr) {
    if (idr & (1u << in->pin)) { if (in->n < 10) in->n++; } else if (in->n > 0) in->n--;
    if (in->n == 0 && in->level) { in->level = 0; in->falls++; }   /* a press */
    else if (in->n == 10 && !in->level) in->level = 1;
}
void SysTick_Handler(void) {
    ms++;
    uint32_t idr = GPIOB->IDR;
    filter(&start_in, idr);
    filter(&dir_in, idr);
}

/* ---------- EMERGENCY STOP: the hardware has already cleared MOE; this reports it and lets go of the motor ---------- */
void TIM1_BRK_IRQHandler(void) {
    GPIOB->BRR = IN1 | IN2;                      /* the driver lets go of the motor too */
    GPIOB->BSRR = RED;
    estop = 1;
    TIM1->DIER &= ~TIM_DIER_BIE;                 /* BIF cannot be cleared while the button is held: no more interrupts */
}

/* ---------- serial ---------- */
static void putc_(char c) { while (!(USART1->SR & USART_SR_TXE)) { } USART1->DR = (uint8_t)c; }
static void puts_(const char *s) { while (*s) putc_(*s++); }
static void put_uint(uint32_t v) { char b[11]; int n = 0; do { b[n++] = '0' + v % 10; v /= 10; } while (v); while (n) putc_(b[--n]); }
static volatile char rx[32];
static volatile uint32_t rx_head, rx_tail;
void USART1_IRQHandler(void) { if (USART1->SR & USART_SR_RXNE) { rx[rx_head % 32u] = (char)USART1->DR; rx_head++; } }

static uint32_t adc_knob(void) {                 /* ADC1 channel 1, 0 to 4095 */
    ADC1->CR2 |= ADC_CR2_ADON;                   /* ADON again: one conversion */
    while (!(ADC1->SR & ADC_SR_EOC)) { }
    return ADC1->DR & 0xFFF;
}

enum { STOPPED, RUNNING, REVERSING, ESTOPPED };
static const char *const NAME[4] = { "stopped", "running", "changing direction", "EMERGENCY STOP" };
static uint32_t state = STOPPED, forward = 1, duty_now, duty_set;

static void set_bridge(void) { GPIOB->BSRR = forward ? (IN1 | (IN2 << 16)) : (IN2 | (IN1 << 16)); }   /* IN1 / IN2 in one write */
static void status(void) {
    puts_(NAME[state]); puts_(forward ? ", forward " : ", reverse "); put_uint(duty_now / 10);
    puts_(" % (set "); put_uint(duty_set / 10); puts_(" %)\r\n");
}

int main(void) {
    IWDG->KR = 0xCCCC; IWDG->KR = 0x5555; IWDG->PR = 3; IWDG->RLR = 1250 - 1;   /* a 1 s watchdog, first of all */
    while (IWDG->SR & (IWDG_SR_PVU | IWDG_SR_RVU)) { }   /* the values reach the LSI domain (lesson 13.3) */
    IWDG->KR = 0xAAAA;
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_IOPBEN | RCC_APB2ENR_USART1EN | RCC_APB2ENR_ADC1EN | RCC_APB2ENR_TIM1EN;
    GPIOB->BRR = IN1 | IN2 | GREEN | YELLOW | RED;  /* everything off before the pins drive */
    gpio_cfg(GPIOB, 0, GPIO_OUT_PP_2MHZ); gpio_cfg(GPIOB, 1, GPIO_OUT_PP_2MHZ);
    gpio_cfg(GPIOB, 8, GPIO_OUT_PP_2MHZ); gpio_cfg(GPIOB, 9, GPIO_OUT_PP_2MHZ); gpio_cfg(GPIOB, 10, GPIO_OUT_PP_2MHZ);
    gpio_cfg(GPIOB, START_PIN, GPIO_IN_PULL); gpio_cfg(GPIOB, DIR_PIN, GPIO_IN_PULL); gpio_cfg(GPIOB, ESTOP_PIN, GPIO_IN_PULL);
    GPIOB->BSRR = (1u << START_PIN) | (1u << DIR_PIN) | (1u << ESTOP_PIN);   /* pull-ups */
    gpio_cfg(GPIOA, 9, GPIO_AF_PP_2MHZ);
    USART1->BRR = 69; USART1->CR1 = USART_CR1_UE | USART_CR1_TE | USART_CR1_RE | USART_CR1_RXNEIE;

    gpio_cfg(GPIOA, 1, GPIO_ANALOG);             /* the knob */
    ADC1->SMPR2 = 7u << 3; ADC1->SQR3 = 1;
    ADC1->CR2 = ADC_CR2_ADON;
    for (volatile int d = 0; d < 20; d++) { }
    ADC1->CR2 |= ADC_CR2_CAL; while (ADC1->CR2 & ADC_CR2_CAL) { }

    /* TIM1: 1 MHz count, 1000 counts = 1 kHz PWM on CH1 (PA8); the break input PB12 is active LOW */
    gpio_cfg(GPIOA, 8, GPIO_AF_PP_2MHZ);
    TIM1->PSC = 8 - 1; TIM1->ARR = 1000 - 1; TIM1->CCR1 = 0;
    TIM1->CCMR1 = TIM_CCMR1_OC1M_2 | TIM_CCMR1_OC1M_1 | TIM_CCMR1_OC1PE;   /* PWM mode 1, preload */
    TIM1->CCER = TIM_CCER_CC1E;
    TIM1->BDTR = TIM_BDTR_BKE | TIM_BDTR_OSSI | TIM_BDTR_MOE;   /* BKP = 0: break when PB12 is LOW; OSSI: drive the idle level (LOW) */
    TIM1->EGR = TIM_EGR_UG;
    TIM1->SR = 0;
    TIM1->DIER = TIM_DIER_BIE;
    TIM1->CR1 = TIM_CR1_ARPE | TIM_CR1_CEN;

    NVIC_SetPriority(TIM1_BRK_IRQn, 0);          /* the most urgent interrupt in the program */
    NVIC_SetPriority(SysTick_IRQn, 2);
    NVIC_SetPriority(USART1_IRQn, 3);
    NVIC_EnableIRQ(TIM1_BRK_IRQn);
    NVIC_EnableIRQ(USART1_IRQn);
    SysTick_Config(8000000 / 1000);
    puts_((RCC->CSR & RCC_CSR_IWDGRSTF) ? "restarted by the watchdog\r\n" : "motor panel ready: START, DIRECTION, EMERGENCY STOP\r\n");
    RCC->CSR |= RCC_CSR_RMVF;

    uint32_t seen_start = 0, seen_dir = 0, next_step = 0, next_knob = 0, next_report = 0, zero_since = 0, reported_estop = 0;
    char line[12]; int len = 0;
    for (;;) {
        if (estop && !reported_estop) {          /* the hardware has already stopped the motor */
            reported_estop = 1; state = ESTOPPED; duty_now = 0; TIM1->CCR1 = 0;
            GPIOB->BRR = GREEN | YELLOW;
            puts_("EMERGENCY STOP: motor off. Type reset to clear\r\n");
        }
        if ((int32_t)(ms - next_knob) >= 0) {    /* the set point, 10 times a second */
            next_knob = ms + 100;
            duty_set = adc_knob() * 1000 / 4095;
        }
        if (start_in.falls != seen_start) {
            seen_start = start_in.falls;
            if (state == ESTOPPED) puts_("reset the emergency stop first\r\n");
            else if (state == STOPPED) { state = RUNNING; set_bridge(); GPIOB->BSRR = GREEN; next_report = ms + 1000; puts_("start\r\n"); }
            else { state = STOPPED; puts_("stop\r\n"); }
        }
        if (dir_in.falls != seen_dir) {
            seen_dir = dir_in.falls;
            if (state == RUNNING) { state = REVERSING; zero_since = 0; GPIOB->BSRR = YELLOW; puts_("changing direction\r\n"); }
            else if (state == STOPPED) { forward = !forward; puts_(forward ? "direction: forward\r\n" : "direction: reverse\r\n"); }
        }
        if (state != ESTOPPED && (int32_t)(ms - next_step) >= 0) {   /* the ramp: at most 10 counts (1 %) every 10 ms */
            next_step = ms + 10;
            uint32_t want = state == RUNNING ? duty_set : 0;
            if (duty_now + 10 < want) duty_now += 10; else if (duty_now > want + 10) duty_now -= 10; else duty_now = want;
            TIM1->CCR1 = duty_now;               /* after a break MOE = 0: this cannot restart the motor */
            if (state == STOPPED && duty_now == 0) GPIOB->BRR = IN1 | IN2 | GREEN;
            if (state == REVERSING && duty_now == 0) {
                if (!zero_since) zero_since = ms;
                else if (ms - zero_since >= 300) {   /* standing still for 300 ms: now turn the other way */
                    forward = !forward; set_bridge(); state = RUNNING; GPIOB->BRR = YELLOW;
                    next_report = ms + 1000; puts_(forward ? "now forward\r\n" : "now reverse\r\n");
                }
            }
        }
        if (state == RUNNING && (int32_t)(ms - next_report) >= 0) { next_report = ms + 1000; status(); }
        while (rx_tail != rx_head) {
            char c = rx[rx_tail % 32u]; rx_tail++;
            if (c != '\r' && c != '\n') { if (len < (int)sizeof line) line[len++] = c; continue; }
            if (len == 1 && line[0] == '?') status();
            else if (len == 5 && line[0] == 'r' && line[1] == 'e' && line[2] == 's' && line[3] == 'e' && line[4] == 't') {
                if (state != ESTOPPED) puts_("nothing to reset\r\n");
                else if (!(GPIOB->IDR & (1u << ESTOP_PIN))) puts_("release the emergency stop button first\r\n");
                else {
                    TIM1->SR = ~TIM_SR_BIF;      /* possible now that the break input is inactive */
                    TIM1->BDTR |= TIM_BDTR_MOE;  /* outputs on again (the duty is 0) */
                    TIM1->DIER |= TIM_DIER_BIE;
                    estop = 0; reported_estop = 0; state = STOPPED; GPIOB->BRR = RED;
                    puts_("emergency stop reset: press START\r\n");
                }
            } else if (len) puts_("commands: reset, ?\r\n");
            len = 0;
        }
        IWDG->KR = 0xAAAA;
    }
}
```

### Line by line

1. `filter()` debounces START and DIRECTION in SysTick: 10 ms of the same level to change, and each press counts once.
2. `TIM1_BRK_IRQHandler` lets go of the motor, lights the red lamp, sets `estop`, and switches its own interrupt off.
3. `adc_knob()` starts one conversion and waits for EOC.
4. `set_bridge()` sets IN1 and IN2 for the direction in one write; `status()` prints the state.
5. `main()` starts the watchdog first, makes every output LOW before it drives, sets up the buttons, the USART, the ADC and TIM1 with its break input, and the priorities.
6. The loop reports an emergency stop, reads the knob, handles START and DIRECTION by state, runs the ramp, reverses after 300 ms at a standstill, prints the status every second, and handles `reset` and `?`.

## Try it

[Open in simulator](/simulator/?lesson=stm32-blue-pill-15-4)

### Build it in steps

1. A fixed duty on TIM1 CH1 and the direction pins: the motor turns.
2. The knob, then the ramp.
3. START/STOP and DIRECTION with the state machine.
4. The break input and its interrupt, then `reset`, then the watchdog.

### Check your result

1. Build and Run, knob in the middle. Press START: the motor speeds up to 50 % over half a second, green lamp on.
2. Turn the knob up: 100 % one second later.
3. Press DIRECTION: yellow lamp, the motor slows to a stop, pauses, and speeds up the other way.
4. Press the red button: the motor stops at once, red lamp. START is refused.
5. Type `reset` while still holding the red button: refused. Release it, `reset` again, then START.

### Extensions

1. **Jog.** While stopped, holding DIRECTION for 1 s runs the motor slowly (20 %) until it is released.
2. **Soft start time.** Add a command `ramp N` that sets the full-scale ramp time from 0.2 to 5 s.
3. **Count the stops.** Keep the number of emergency stops in a backup register and print it at start.
4. **Use AOE.** Set AOE and see the outputs come back by themselves when the button is released: exactly what a latching emergency stop must not do.

## Mistakes the simulator catches

- **The break interrupt left on.** Remove the BIE line from the handler and hold the red button for a second and a half: no "EMERGENCY STOP" message ever appears, the handler runs over and over because BIF cannot be cleared, the main loop stops reloading the watchdog, and the chip restarts: "restarted by the watchdog". The motor stayed off throughout, because the hardware did that part.
- **The watchdog started after the interrupts.** Move the watchdog lines after `NVIC_EnableIRQ` and repeat: after the first restart, with the button still held, the flood of interrupts begins before the watchdog is started, and the program hangs for good. Start the watchdog first.
- **Forgetting MOE.** Leave MOE out of BDTR: TIM1's PWM never appears on PA8, though CCR1 and CC1E are set. Advanced timers need their master switch.

## Check yourself

1. What does DIRECTION do while the panel is in CHANGING DIRECTION, and why write that down?
2. How long does a reversal from 60 % take?
3. Why must the motor stand still before IN1 and IN2 swap?
4. What happens, in order, when PB12 goes LOW?
5. Why does the break handler clear BIE instead of BIF?
6. Why must `reset` refuse while the button is still pressed?

### Answers

1. Nothing; deciding it in advance for every state and event is what makes the controller predictable.
2. 0.6 s down, 0.3 s standing still, 0.6 s up (if the knob still says 60 %): 1.5 s.
3. A spinning motor makes a voltage; reversing then nearly doubles the current through the driver and jolts the load.
4. The timer clears MOE and the PWM output goes to its idle LOW at once; BIF is set and the break interrupt runs, letting go of IN1 and IN2 and lighting the red lamp; later the main loop reports it.
5. BIF cannot be cleared while the break input is active, so the interrupt would come back at once; clearing BIE stops that.
6. MOE cannot be set while the break input is active, and restarting a machine while its emergency stop is pressed defeats its purpose.
