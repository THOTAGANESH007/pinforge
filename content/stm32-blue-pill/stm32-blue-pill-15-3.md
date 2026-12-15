---
id: stm32-blue-pill-15-3
course: stm32-blue-pill
status: published
writer: PinForge team
circuit: stepper PB12; btn PA0
test: run 300ms; expect serial "stepper positioning, 0 to 270 degrees\r\nhoming..."; press PA0; run 50ms; release PA0; run 100ms; expect serial "home found: position 0"; expect bits PB12 4 = 0x0; type "go 90\r"; run 1500ms; expect serial "at 90.0 degrees (1024 steps)"; expect bits PB12 4 = 0x0; type "go 45\r"; run 1000ms; expect serial "at 45.0 degrees (512 steps)"; type "go 300\r"; run 200ms; expect serial "out of range: 0 to 270 degrees"; type "go 270\r"; run 100ms; type "?\r"; run 100ms; expect serial "busy: wait until it stops"; run 3000ms; expect serial "at 270.0 degrees (3072 steps)"
tested: 2026-12-15
seo_title: STM32 Blue Pill project: 28BYJ-48 stepper positioning with homing, a trapezoid speed profile from TIM2 interrupts, atomic BSRR coil writes and soft limits
description: A complete STM32F103 positioning project with a 28BYJ-48 stepper and a ULN2003 board. Half steps written to four pins at once through BSRR, homing on a switch with a three-step check, moves in degrees with a speed profile timed by the TIM2 update interrupt (ARR preload and why it matters), soft limits, and the shared-variable race that open-loop control must avoid.
---
# Project: stepper positioning

## What you will build

A positioner: a small stepper motor that turns a pointer, a valve or a camera to an exact angle between 0 and 270 degrees, on command. At power-on it finds its zero by itself on a home switch, like a 3D printer does. Then you tell it where to go:

```text
stepper positioning, 0 to 270 degrees
homing...
home found: position 0
> go 90
at 90.0 degrees (1024 steps)
> go 45
at 45.0 degrees (512 steps)
> go 300
out of range: 0 to 270 degrees
```

The specification:

| Requirement | Value |
|---|---|
| Range | 0 to 270 degrees, as soft limits |
| Resolution | Half steps: 4096 per turn, 0.088 degrees |
| Zero | Found at start by homing on a switch; `home` to do it again |
| Speed | 500 steps/s at start and end, up to 1000 steps/s between |
| Timing | Each step from a timer interrupt, evenly spaced |
| At rest | Coils off |
| Commands | `go D`, `home`, `?`; refused while moving |

### What you will learn

- How a 28BYJ-48 stepper turns, in half steps.
- Writing four pins at once, safely, with BSRR.
- Why an open-loop system must home, and how to home reliably.
- A trapezoid speed profile, worked out step by step in an interrupt.
- Changing a timer's period on the fly: ARR preload.
- A race between an interrupt and the main loop, and its fix.

### Before you start

Module 6 (timers, especially the update interrupt), Module 5 (interrupts and priorities), lesson 2.2 (pull-ups through ODR) and Module 9 (the USART).

## In simple words

A stepper motor does not spin freely like a DC motor. It moves in small, exact steps, one each time the program switches its coils to the next pattern. Count the steps and you know the angle, without any sensor on the shaft. That is why steppers are everywhere things must go to an exact place.

The catch: the count is right only if the motor really made every step. If the program goes too fast, the rotor slips, misses steps, and the count is wrong for ever, without anyone noticing. So the program starts slowly, speeds up gently, slows down before it arrives, and after power-on it first finds a known place, the home switch.

### Words to know

| Word | Meaning |
|---|---|
| Half step | One change of the coil pattern; 4096 turn the shaft once |
| Open loop | Control without measuring the result: the position is counted, not measured |
| Homing | Moving to a switch to find a known zero |
| Speed profile | How the speed changes during a move: up, steady, down |
| Soft limit | A limit the program enforces: here 0 to 270 degrees |
| Missed step | A coil change the rotor did not follow |
| Race | A bug that depends on when an interrupt happens |

## How it works

### How the 28BYJ-48 turns

Inside are four coils, A to D, around a magnetised rotor. The ULN2003 board lets a pin switch each coil from the 5 V supply. Switching them in the order A, AB, B, BC, C, CD, D, DA pulls the rotor round one half step at a time; the reverse order turns it the other way.

| Step | Coils on | PB15 to PB12 |
|---|---|---|
| 0 | A | 0001 |
| 1 | A, B | 0011 |
| 2 | B | 0010 |
| 3 | B, C | 0110 |
| 4 | C | 0100 |
| 5 | C, D | 1100 |
| 6 | D | 1000 |
| 7 | D, A | 1001 |

The rotor needs 64 half steps per turn, and a 1:64 gearbox follows, so the output shaft needs 64 × 64 = 4096 half steps per turn.

### Four pins in one write: BSRR

`coils(b)` writes PB12 to PB15 with a single store to GPIOB->BSRR: the low 16 bits set pins, the high 16 bits reset pins, and both happen at the same moment.

| Pattern b | Set (bits 15:12) | Reset (bits 31:28) | BSRR |
|---|---|---|---|
| 0011 (AB) | 0011 | 1100 | 0xC000 3000 |
| 0110 (BC) | 0110 | 1001 | 0x9000 6000 |

Two advantages over reading ODR, changing 4 bits and writing it back. The four coils change together, never passing through an in-between pattern. And other PB pins are untouched even if the main loop is changing one of them at the same moment: there is no read-modify-write for an interrupt to spoil.

### Worked example: degrees to steps

One half step is 360 / 4096 = 0.088 degrees. For 90 degrees: 90 × 4096 / 360 = 1024 steps exactly. For 37 degrees: 420.98, so the program goes to the nearest step, 421, and reports 37.0 degrees. Adding 180 before dividing by 360 rounds instead of cutting off.

### Open loop, and homing

At power-on the shaft can be anywhere. So the program homes: it turns backwards slowly until the home switch on PA0 closes, and calls that position 0. From then on every step changes `pos` by one, and `pos` is the position, as long as no step is missed.

The switch must read LOW at three steps in a row, about 6 ms at 500 steps/s, before the program believes it: a bounce or a spike cannot fake a home. And if the motor turns more than a full turn without finding the switch, something is wrong (a broken switch, a cut wire), so it stops and says so instead of turning for ever.

### How fast can it go?

The rotor has inertia and the gearbox has friction. If the coils change faster than the rotor can follow, it misses steps. The 28BYJ-48's data sheet guarantees about 600 steps a second from standstill and 1000 once turning; the simulator lets a typical motor start at up to 1000 and run at up to 1500.

So the program starts at 500 steps/s, safely below the starting limit, speeds up to 1000 while running, and slows down again before the end.

### The speed profile

```levels
@caption Speed during a long move: up by 10 steps/s at each step, steady, then down
1000 | full speed, after 50 steps | b
500 | start and end | a
```

After each step, the interrupt decides:

- if the steps left are no more than the steps needed to slow down to 500, slow down by 10 steps/s;
- otherwise, if below 1000, speed up by 10 steps/s.

From 1000 to 500 in steps of 10 takes 50 steps, so `to_stop = (rate − 500) / 10` is exactly how many steps the slowdown needs. A short move never reaches 1000: it speeds up until the middle, then slows down, a triangle instead of a trapezoid.

### Worked example: how long does 90 degrees take?

1024 steps: 50 steps speeding up at an average of about 740 steps/s (68 ms), 924 steps at 1000 steps/s (924 ms), 50 steps slowing down (68 ms). About 1.06 s; the simulator shows the final line between 1.05 and 1.10 s after the command.

### Steps from TIM2

TIM2 counts at 1 MHz (PSC = 7 at 8 MHz), so ARR + 1 is the step interval in microseconds: 1999 for 500 steps/s, 999 for 1000. Each update event (the counter reaching ARR) raises an interrupt, which makes one step and writes the next interval into ARR.

| Rate (steps/s) | ARR |
|---|---|
| 500 | 1999 |
| 750 | 1332 |
| 1000 | 999 |

Because the steps come from an interrupt, they stay evenly spaced while the main loop prints or reads commands. A loop with delays would pause the motor at every message, and a sudden pause at full speed means a missed step. TIM2 gets the higher interrupt priority (0) so a serial interrupt never delays a step.

### Changing ARR on the fly: preload

With ARPE = 1, a write to ARR goes into a preload register and is copied into the real one only at the next update event. The interval written now takes effect one step later: harmless, the profile just lags one step.

Without preload, the new ARR takes effect at once, and that hides a trap. If the counter has already passed the new, smaller ARR (because the interrupt was delayed), it does not stop at ARR: it counts on to 65 535 and wraps, a 65 ms pause in the middle of a move, and the motor loses steps. ARPE = 1 makes that impossible. `timer_start()` uses EGR = UG to load the first ARR at once and restart the count.

The handler clears UIF as its **first** action. Clearing it as the last line of a short handler can let the interrupt fire twice, because the write may not have reached the timer before the handler returns.

### Coils off at rest

A stopped stepper with its coils on holds its position firmly but draws current all the time: about 0.2 A from 5 V here, which warms the motor and the driver. The 28BYJ-48's gearbox holds the shaft well by itself, so the program switches the coils off at the end of every move. A machine with a load pulling on the shaft (a vertical axis, a spring) must keep them on, perhaps at reduced current.

### A race between the interrupt and the loop

The interrupt sets `moving = 0` at the end of a move, and the main loop prints the position when `moving` changes from 1 to 0. A version that reads `moving` twice in each pass has a hole:

```text
if (was_moving && !moving) print the position;   (1st read: still 1)
   ... the interrupt ends the move here ...
was_moving = moving;                              (2nd read: now 0)
```

If the move ends between the two reads, `was_moving` becomes 0 and the message is never printed. The fix is to read a shared variable once per pass into a local copy (`now_moving`) and use only the copy. Whenever an interrupt changes a variable, ask: what if it changes between two lines of the main loop?

### Where you will see this

3D printers and CNC machines (they home every axis at power-on), camera sliders and telescope mounts, car dashboard pointers, air conditioning flaps, heating valves, the paper feed of printers. All are open loop, count steps, and must never lose one.

### On a real board

Power the ULN2003 board from its own 5 V supply, with its GND joined to the Blue Pill's GND, never from the 3.3 V pin. The ULN2003's inputs switch at 2.4 V at most, so 3.3 V outputs drive them fully. Home switches are often micro switches with a lever, or optical sensors that do not bounce. A stepper that is blocked or asked to accelerate too fast loses steps silently: machines that cannot afford that re-home regularly or add an encoder (closed loop).

## The registers, explained

| Register | Setting | Why |
|---|---|---|
| GPIOB CRH (PB12 to PB15) | output push-pull | The coils |
| GPIOB->BSRR | set and reset bits together | Four pins in one write |
| GPIOA CRL (PA0) + ODR bit 0 | input with pull-up | The home switch |
| TIM2->PSC | 7 | 1 MHz count |
| TIM2->ARR | 1 000 000 / rate − 1 | The step interval |
| TIM2->CR1 | ARPE, CEN | Preloaded ARR, count |
| TIM2->EGR | UG | Load ARR and restart now |
| TIM2->DIER | UIE | Interrupt at each update |
| TIM2->SR | UIF cleared first | One interrupt per step |
| NVIC priorities | TIM2 0, USART1 1 | Steps before serial |

## The code

```c
#include <stdint.h>
#include "stm32f1.h"

/* Project: stepper positioning. A 28BYJ-48 stepper on a ULN2003 board (IN1 to IN4 = PB12 to PB15) turns a pointer or a
   valve over 0 to 270 degrees. At start it homes: it turns backwards slowly until the home switch on PA0 closes (LOW),
   and calls that position 0. Then "go D" moves to D degrees with a speed profile (500 steps/s at the start and end, up to
   1000 steps/s in between), each step made by the TIM2 update interrupt. "home" homes again, "?" prints the position.
   Half steps: 4096 per turn. USART1 115200 baud, 8 MHz HSI. */

#define HOME_PIN 0                               /* PA0: LOW = at home (switch to GND, pull-up) */
#define STEPS_PER_TURN 4096
#define V_START 500                              /* steps per second from standstill */
#define V_MAX 1000                               /* steps per second at full speed */
#define V_STEP 10                                /* speed change per step: 50 steps to reach full speed */
#define MAX_STEPS (270 * STEPS_PER_TURN / 360)   /* the far end: 3072 steps */

static const uint8_t HALF[8] = { 1, 3, 2, 6, 4, 12, 8, 9 };   /* A, AB, B, BC, C, CD, D, DA */
static volatile int32_t pos;                     /* where the shaft is, in half steps from home */
static volatile int32_t target;
static volatile uint32_t rate, moving, homing, homed, home_hits, phase;

/* all four coil pins in ONE write: BSRR sets the 1s and resets the 0s at the same moment */
static void coils(uint32_t b) { GPIOB->BSRR = ((~b & 0xFu) << (12 + 16)) | (b << 12); }

static void timer_start(void) {
    rate = V_START;
    TIM2->ARR = 1000000 / rate - 1;              /* 1 MHz / rate */
    TIM2->EGR = TIM_EGR_UG;                      /* load ARR now and start the count from 0 */
    TIM2->SR = 0;
    TIM2->CR1 = TIM_CR1_ARPE | TIM_CR1_CEN;
}
static void stop(void) { TIM2->CR1 = 0; moving = 0; coils(0); }   /* coils off: no heat, no holding torque */

void TIM2_IRQHandler(void) {                     /* one half step each time */
    TIM2->SR = ~TIM_SR_UIF;                      /* clear the flag first */
    int32_t dir = homing ? -1 : (target > pos ? 1 : -1);
    phase = (phase + (uint32_t)dir) & 7;
    coils(HALF[phase]);
    pos += dir;
    if (homing) {                                /* the switch must read LOW at 3 steps in a row */
        home_hits = (GPIOA->IDR & (1u << HOME_PIN)) ? 0 : home_hits + 1;
        if (home_hits >= 3) { homing = 0; homed = 1; pos = 0; target = 0; stop(); }
        else if (pos < -STEPS_PER_TURN - 512) { homing = 0; stop(); }   /* more than a turn: no switch */
        return;
    }
    int32_t left = target > pos ? target - pos : pos - target;
    if (left == 0) { stop(); return; }
    uint32_t to_stop = (rate - V_START) / V_STEP;    /* steps needed to slow down to V_START */
    if ((uint32_t)left <= to_stop) rate -= V_STEP;
    else if (rate < V_MAX) rate += V_STEP;
    TIM2->ARR = 1000000 / rate - 1;              /* preloaded (ARPE): it takes effect at the next step */
}

/* ---------- serial ---------- */
static void putc_(char c) { while (!(USART1->SR & USART_SR_TXE)) { } USART1->DR = (uint8_t)c; }
static void puts_(const char *s) { while (*s) putc_(*s++); }
static void put_int(int32_t v) { char b[11]; int n = 0; uint32_t u = v < 0 ? (uint32_t)-v : (uint32_t)v; if (v < 0) putc_('-');
                                 do { b[n++] = '0' + u % 10; u /= 10; } while (u); while (n) putc_(b[--n]); }
static volatile char rx[32];
static volatile uint32_t rx_head, rx_tail;
void USART1_IRQHandler(void) { if (USART1->SR & USART_SR_RXNE) { rx[rx_head % 32u] = (char)USART1->DR; rx_head++; } }

static void print_pos(void) {
    int32_t d10 = pos * 3600 / STEPS_PER_TURN;   /* tenths of a degree */
    puts_("at "); put_int(d10 / 10); putc_('.'); putc_('0' + (d10 < 0 ? -d10 : d10) % 10);
    puts_(" degrees ("); put_int(pos); puts_(" steps)\r\n");
}
static void start_homing(void) { homed = 0; homing = 1; home_hits = 0; moving = 1; puts_("homing...\r\n"); timer_start(); }

int main(void) {
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_IOPBEN | RCC_APB2ENR_USART1EN;
    RCC->APB1ENR |= RCC_APB1ENR_TIM2EN;
    coils(0);                                    /* LOW first, then outputs */
    for (int p = 12; p <= 15; p++) gpio_cfg(GPIOB, p, GPIO_OUT_PP_2MHZ);
    gpio_cfg(GPIOA, HOME_PIN, GPIO_IN_PULL); GPIOA->BSRR = 1u << HOME_PIN;   /* pull-up */
    gpio_cfg(GPIOA, 9, GPIO_AF_PP_2MHZ);
    USART1->BRR = 69; USART1->CR1 = USART_CR1_UE | USART_CR1_TE | USART_CR1_RE | USART_CR1_RXNEIE;
    NVIC_EnableIRQ(USART1_IRQn);
    TIM2->PSC = 8 - 1;                           /* 8 MHz / 8 = 1 MHz: ARR counts microseconds */
    TIM2->DIER = TIM_DIER_UIE;
    NVIC_SetPriority(TIM2_IRQn, 0);              /* the steps come first: the serial interrupt may wait */
    NVIC_SetPriority(USART1_IRQn, 1);
    NVIC_EnableIRQ(TIM2_IRQn);
    puts_("stepper positioning, 0 to 270 degrees\r\n");
    start_homing();

    uint32_t was_moving = 1;
    char line[12]; int len = 0;
    for (;;) {
        uint32_t now_moving = moving;            /* read once: the interrupt may change it at any moment */
        if (was_moving && !now_moving) {         /* a move has just ended */
            if (homed && pos == 0 && target == 0) puts_("home found: position 0\r\n");
            else if (!homed) puts_("home switch not found: check it, then type home\r\n");
            else print_pos();
        }
        was_moving = now_moving;
        while (rx_tail != rx_head) {
            char c = rx[rx_tail % 32u]; rx_tail++;
            if (c != '\r' && c != '\n') { if (len < (int)sizeof line) line[len++] = c; continue; }
            if (!len) continue;
            int ok = len >= 4 && len <= 6 && line[0] == 'g' && line[1] == 'o' && line[2] == ' ', d = 0;
            for (int i = 3; ok && i < len; i++) { if (line[i] < '0' || line[i] > '9') ok = 0; d = d * 10 + line[i] - '0'; }
            if (moving) puts_("busy: wait until it stops\r\n");
            else if (len == 1 && line[0] == '?') { if (homed) print_pos(); else puts_("not homed\r\n"); }
            else if (len == 4 && line[0] == 'h' && line[1] == 'o' && line[2] == 'm' && line[3] == 'e') { start_homing(); was_moving = 1; }
            else if (ok && !homed) puts_("home first\r\n");
            else if (ok && d > 270) puts_("out of range: 0 to 270 degrees\r\n");
            else if (ok) {
                target = (d * STEPS_PER_TURN + 180) / 360;   /* the nearest half step */
                if (target != pos) { moving = 1; was_moving = 1; timer_start(); }
                else print_pos();
            } else puts_("commands: go D (0 to 270), home, ?\r\n");
            len = 0;
        }
    }
}
```

### Line by line

1. `HALF[]` is the half-step sequence. `pos` and `target` are in half steps; `phase` is the place in the sequence.
2. `coils()` writes all four pins in one BSRR store. `timer_start()` begins a move at 500 steps/s; `stop()` stops TIM2 and switches the coils off.
3. `TIM2_IRQHandler` clears UIF, makes one half step forward or back, and while homing checks the switch three steps in a row or gives up after more than a turn.
4. During a move it stops at the target, otherwise works out the steps needed to slow down, changes the rate and writes the next ARR.
5. `print_pos()` turns half steps into tenths of a degree.
6. `main()` makes the coil pins LOW outputs first, the switch an input with pull-up, sets up the USART, TIM2 and the priorities, and homes.
7. The loop reads `moving` once per pass, reports the end of a move or of homing, and handles the commands.

## Try it

[Open in simulator](/simulator/?lesson=stm32-blue-pill-15-3)

### Build it in steps

1. Turn a fixed 1024 steps at a constant 500 steps/s from TIM2, and watch the shaft turn exactly a quarter.
2. Add the speed profile, then the position in degrees and `go`.
3. Add homing with the switch, the limits and the checks.

### Check your result

1. Build and Run: `homing...`, and the shaft turns slowly backwards.
2. Press the button (the home switch): `home found: position 0`.
3. Type `go 90`: the shaft speeds up, turns a quarter, slows down, and `at 90.0 degrees (1024 steps)`.
4. Type `go 45`, then `go 300`: `out of range`.
5. Type `go 270` and, while it moves, `?`: `busy: wait until it stops`, then the final position.
6. Open the Logic Analyzer on PB12 to PB15 and watch the pattern speed up and slow down.

### Extensions

1. **No switch.** Run without pressing the button: after a little more than a turn, `home switch not found: check it, then type home`.
2. **Relative moves.** Add `jog N` that moves N degrees from where it is, inside the limits.
3. **Holding.** Keep the coils on for 0.5 s after each move, then switch them off.
4. **Homing like a printer.** Approach the switch fast, back off 100 steps, then approach again slowly for a more exact zero.
5. **Full steps.** Use only AB, BC, CD, DA: 2048 per turn, more torque, half the resolution.

## Mistakes the simulator catches

- **Starting too fast.** Set V_START to 1200. The motor warns that the coil pattern changes about 1200 times a second while a 28BYJ-48 starts at most about 1000 from standstill, so it misses steps and stalls. Yet the program still prints `at 90.0 degrees (1024 steps)`: it cannot know, that is open loop. Fix: start slowly and accelerate.
- **Jumping to the opposite coil.** Make the handler move `phase` by 4 instead of 1, so A is followed by C: the motor warns that the coil pattern jumped to the opposite coil and the rotor just shakes. (Moving by 2, A, B, C, D, is a valid full-step sequence.)
- **Reading `moving` twice.** Use `moving` in both the check and `was_moving = moving`. With the right timing, the final position line never comes. The fix: read the shared variable once per pass.

## Check yourself

1. How many half steps turn the shaft 45 degrees? And 10 degrees?
2. What does BSRR = 0x9000 6000 do to PB12 to PB15?
3. Why does a stepper system need homing?
4. The motor runs at 800 steps/s. How many steps does it need to slow down to 500?
5. Which ARR gives 750 steps/s, and why use ARPE when changing it?
6. Why are the steps made in an interrupt and not in the main loop?
7. What happens to the position count when the motor misses a step?

### Answers

1. 45 × 4096 / 360 = 512. 10 × 4096 / 360 = 113.8, so 114.
2. Sets PB13 and PB14 (pattern 0110, coils B and C) and resets PB12 and PB15, in one write.
3. The motor does not report its position; the program only knows it by counting from a known place.
4. (800 − 500) / 10 = 30 steps.
5. 1 000 000 / 750 − 1 = 1332. With ARPE the new value applies at the next update, so the counter can never already be past it and run on to 65 535.
6. So they stay evenly spaced whatever the main loop does; a pause at speed means a missed step.
7. It is wrong from then on, and nothing in the program notices: only homing again corrects it.
