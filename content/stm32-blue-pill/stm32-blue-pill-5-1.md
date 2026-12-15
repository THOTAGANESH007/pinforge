---
id: stm32-blue-pill-5-1
course: stm32-blue-pill
status: published
writer: PinForge team
circuit: btn PA0; led PB12 green; led PB13 red
test: run 5ms; run 300ms; expect low PB12; expect low PB13; press PA0; run 1ms; expect high PB12; expect low PB13; run 300ms; expect high PB13; release PA0; run 450ms; expect low PB12; expect low PB13
tested: 2026-12-15
seo_title: What an interrupt is on the STM32 (Cortex-M3): polling against interrupts, the vector table and exception entry
description: Interrupts on the STM32F103 explained from the ground up. Polling against interrupts, what the Cortex-M3 does when a request arrives (stacking, the vector table, EXC_RETURN), the exception numbers, latency and tail-chaining, and a button answered in under a microsecond while the main loop is busy.
---
# What an interrupt is

## What you will build

A program that is busy, and still answers a button at once. The main loop runs a "slow job" that takes about 0.2 seconds each time. A button on PA0 is watched two ways:

- The **red** LED on PB13 is lit by **polling**: the main loop looks at the button between jobs. It reacts up to 0.2 s late.
- The **green** LED on PB12 is lit by an **interrupt**: the press itself makes the CPU drop what it is doing and run a small function. It reacts in well under a microsecond.

Same button, same chip, a response 200 000 times faster. This lesson explains what happens inside the chip in that microsecond. Lessons 5.2 to 5.5 then go through each piece in detail.

### What you will learn

- The difference between polling and interrupts, and when each is right.
- The path of a request: pin, EXTI, NVIC, CPU.
- What the Cortex-M3 does on its own when an interrupt comes: stacking, the vector table, EXC_RETURN.
- Why an interrupt handler can be an ordinary C function.
- The exception numbers, and where the handlers' names come from.
- How long it takes: latency, tail-chaining.

### Before you start

Lessons 2.1 (reading a pin) and 4.1 (SysTick, your first interrupt).

## In simple words

> Polling is checking the front door every few minutes to see if someone is there. An interrupt is a doorbell.

With polling, the program asks again and again: "is the button pressed?". If it is busy with something else, it cannot ask, and the visitor waits. The more work the program does, the slower it answers.

With an interrupt, the hardware watches the pin. When the button is pressed, it rings: the CPU finishes the instruction it is on, puts its work aside, runs a short function you wrote (the **interrupt handler**), and then picks its work up exactly where it left it. The main loop never even notices, except that it ran a microsecond later than it would have.

You have used an interrupt since lesson 1.3: `SysTick_Handler()` is one. Nothing in your code calls it; the hardware does, every millisecond.

### Words to know

| Word | Meaning |
|---|---|
| Polling | The program checks a condition over and over |
| Interrupt request (IRQ) | A peripheral's signal that something happened |
| Exception | Any event that makes the CPU run a handler: interrupts, faults, SysTick, reset |
| Handler | The function the CPU runs for an exception (an ISR, interrupt service routine) |
| Vector table | The list of handler addresses at the start of flash |
| Stacking | The CPU saving 8 registers on the stack before the handler |
| Latency | The time from the request to the handler's first instruction |

## How it works

### Polling against interrupts

| | Polling | Interrupt |
|---|---|---|
| Who watches | the program, in its loop | the hardware |
| Response time | up to one loop pass (here 0.2 s) | about 12 CPU cycles (0.17 µs at 72 MHz) |
| CPU time spent watching | every pass, even when nothing happens | none until something happens |
| Code | simple, all in one place | a separate function, with rules (lesson 5.4) |
| Good for | slow things checked on a timetable | events that must not wait or must not be missed |

Polling is not wrong. A temperature read every second, a button in a loop that runs every 10 ms: polling is the simplest and safest choice. Interrupts are for when the loop cannot be fast enough: a short pulse that would be missed, a byte arriving on a serial line, a deadline measured in microseconds.

### The path of a request

```flow
@caption From a pin to your function: three gates, each must be open
pin[PA0 falls] -> exti[EXTI line 0:\nedge detected, PR0 = 1]
exti -> nvic[NVIC: IRQ 6 pending,\nenabled? priority?]
nvic -> cpu[CPU: stack 8 registers,\nread the vector, run the handler]
cpu -> h[EXTI0_IRQHandler()]
```

| Gate | What opens it | Lesson |
|---|---|---|
| EXTI | a falling edge selected (FTSR) and the line unmasked (IMR) | 5.3 |
| NVIC | the IRQ enabled (ISER), and its priority high enough | 5.2 |
| CPU | interrupts not masked (PRIMASK, BASEPRI) | 5.5 |

If any gate is closed, nothing happens, and on a real board nothing tells you why. That is the most common interrupt bug. The simulator adds a note when EXTI has caught an edge but the NVIC gate is closed.

### What the CPU does by itself

When the request reaches the CPU, the Cortex-M3 hardware does all of this before your first line runs:

1. Finishes (or, for a long instruction, abandons and later restarts) the current instruction.
2. **Stacks** 8 registers onto the stack: R0, R1, R2, R3, R12, LR, PC and xPSR. These are exactly the registers a C function is allowed to change, so the interrupted code finds everything as it was.
3. Reads the handler's address from the **vector table**: entry 16 + IRQ number. EXTI0 is IRQ 6, so entry 22, at address 0x0800 0058.
4. Puts a special value, **EXC_RETURN** (0xFFFF FFF9), in LR, and jumps to the handler.

When the handler ends with an ordinary `return`, the CPU sees EXC_RETURN in the program counter, recognises "end of exception", unstacks the 8 registers, and continues the interrupted code. Because the hardware saves and restores those registers, a handler is a plain C function: no special keyword, no assembly.

```bits
Stack frame (8 words, from the new SP upward)
7 xPSR = flags of the interrupted code
6 PC = where to continue
5 LR = the interrupted code's LR
4 R12 = scratch register
3 R3 = argument / scratch
2 R2 = argument / scratch
1 R1 = argument / scratch
0 R0 = argument / scratch
```

### The vector table

The table at the start of flash (0x0800 0000) holds the initial stack pointer and then one address per exception:

| Number | Exception | Handler name |
|---|---|---|
| 1 | Reset | `Reset_Handler` |
| 2 | NMI | `NMI_Handler` |
| 3 | HardFault | `HardFault_Handler` |
| 4, 5, 6 | MemManage, BusFault, UsageFault | `..._Handler` |
| 11 | SVCall | `SVC_Handler` |
| 14 | PendSV | `PendSV_Handler` |
| 15 | SysTick | `SysTick_Handler` |
| 16 + n | IRQ n: 6 = EXTI0, 28 = TIM2, 37 = USART1, ... | `EXTI0_IRQHandler`, `TIM2_IRQHandler`, ... |

PinForge's start-up file fills every entry with a **weak** name pointing to `Default_Handler`, an endless loop. When you write a function with exactly the same name, yours replaces it. Misspell it, and the default one stays: the first interrupt lands in the endless loop (lesson 0.4 showed this with SysTick).

### How fast

| Step | Cycles on the Cortex-M3 |
|---|---|
| Request to first handler instruction | 12 (with code in zero-wait memory) |
| Return to the interrupted code | about 12 |
| A second interrupt waiting when the first ends (tail-chaining) | 6, no unstacking and stacking in between |

At 72 MHz, 12 cycles are 0.17 µs. On a real board the flash wait states add a few cycles. Compared with a 0.2 s loop, it is instant.

### Interrupting the slow job

```timeline
@caption The press arrives during the slow job: the handler runs at once, the job resumes; polling sees it only at the next check
@scale 0 600
@unit ms
@ticks 0, 196, 300, 390, 584
main: 2-196 "slow job" a, 196-390 "slow job" a, 390-584 "slow job" a
EXTI0: 300-304 "handler" b
green: 300-600 "on" b
red: 390-600 "on" w
^ 300 "press"
^ 390 "polled"
```

## The registers, explained

This program opens the three gates for line 0. Lessons 5.2 and 5.3 explain every register; here is what each line does:

| Line in the code | Register | Gate |
|---|---|---|
| `AFIO->EXTICR[0] = 0` | AFIO_EXTICR1 bits 3:0 = 0000: line 0 listens to PA0 | which pin |
| `EXTI->FTSR \|= EXTI_FTSR_TR0` | EXTI_FTSR bit 0: falling edge | EXTI |
| `EXTI->IMR \|= EXTI_IMR_MR0` | EXTI_IMR bit 0: line 0 may interrupt | EXTI |
| `NVIC_EnableIRQ(EXTI0_IRQn)` | NVIC_ISER0 bit 6 | NVIC |
| (nothing: PRIMASK is 0 after reset) | | CPU |
| `EXTI->PR = EXTI_PR_PR0` in the handler | EXTI_PR bit 0, written 1 to clear | ends the request |

```bits
EXTI_PR
0 PR0 = 1 a falling edge was seen on line 0 (write 1 to clear)
```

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

void EXTI0_IRQHandler(void) {                        /* runs the moment PA0 falls, whatever main() is doing */
    EXTI->PR = EXTI_PR_PR0;                          /* clear the request first (lesson 5.4) */
    GPIOB->BSRR = 1u << 12;                          /* green on: answered at once */
}

static void slow_job(void) {                         /* the main loop's work: about 0.2 s of computing */
    for (volatile uint32_t i = 0; i < 1000000; i++) { }
}

int main(void) {
    clock_72mhz();
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_IOPBEN | RCC_APB2ENR_AFIOEN;
    gpio_cfg(GPIOA, 0, GPIO_IN_PULL);
    GPIOA->BSRR = 1u << 0;                           /* PA0: the button to GND, pull-up */
    gpio_cfg(GPIOB, 12, GPIO_OUT_PP_2MHZ);           /* green: lit by the interrupt */
    gpio_cfg(GPIOB, 13, GPIO_OUT_PP_2MHZ);           /* red: lit by polling */

    AFIO->EXTICR[0] = 0;                             /* EXTI line 0 listens to port A (lesson 5.3) */
    EXTI->FTSR |= EXTI_FTSR_TR0;                     /* on a falling edge: the press */
    EXTI->IMR |= EXTI_IMR_MR0;                       /* let line 0 request an interrupt */
    NVIC_EnableIRQ(EXTI0_IRQn);                      /* and let the CPU take it */

    for (;;) {
        slow_job();
        if (!(GPIOA->IDR & 1u)) GPIOB->BSRR = 1u << 13;   /* polling: only noticed between jobs */
        else { GPIOB->BRR = 1u << 13; GPIOB->BRR = 1u << 12; }   /* released: both off */
    }
}
```

### Line by line

1. `EXTI0_IRQHandler` has exactly the name in the vector table; nothing calls it but the hardware.
2. The handler first clears the request in EXTI_PR, then does its one job. Two lines: handlers are short.
3. `slow_job()` stands for real work. The `volatile` counter stops the compiler from deleting the empty loop.
4. AFIOEN is needed to write EXTICR. Writing 0 is the reset value, but saying it makes the choice of port visible.
5. The three lines before the loop open EXTI and the NVIC for line 0.
6. The loop polls once per job, and turns both LEDs off once the button is up.

## Try it

[Open in simulator](/simulator/?lesson=stm32-blue-pill-5-1)

### Step by step

1. Build and Run. Nothing is lit.
2. Press and hold the button. Green lights at once; red follows a moment later, at the next check.
3. Release: both go out at the next check.
4. Open the Logic Analyzer on PA0, PB12 and PB13 and press again. Zoom on the press: PB12 rises within a microsecond of PA0 falling. PB13 rises up to 0.2 s later.
5. Pause while holding the button and look at CPU Registers: most of the time IPSR is 0 (the main loop, "thread mode").

### Experiments

- **Close a gate.** Delete `NVIC_EnableIRQ(...)`. The green LED never lights by itself: EXTI sees the edge (PR0 becomes 1) but the NVIC does not pass it on, and the simulator's note says so. Put it back and delete the IMR line instead: now EXTI ignores the edge altogether.
- **Misspell the handler.** Rename it `EXTI0_IRQhandler` (small h). The first press sends the CPU into `Default_Handler` for good: everything stops, and the CPU Registers tab shows IPSR = 22.
- **Forget to clear.** Delete the `EXTI->PR` line. The request stays pending, so the handler runs again and again and the main loop never gets another instruction: the red LED never lights.
- **Make the job longer.** Use 5 000 000 rounds (about 1 s). Polling gets worse; the interrupt does not change.

## Mistakes the simulator catches

- **A gate left closed.** What you see: no handler runs. With the NVIC closed, a note says the edge was caught (PR = 1) but its IRQ is not enabled. Fix: IMR for the line, and `NVIC_EnableIRQ()` for its IRQ.
- **A misspelled handler name.** What you see: the program freezes at the first interrupt, IPSR shows the exception number. Fix: copy the name from the start-up file's list.
- **The pending bit never cleared.** What you see: the main loop stops making progress; the handler runs back to back. Fix: write 1 to the line's bit in EXTI_PR.
- **EXTICR written with AFIO's clock off.** What you see: a warning; the line stays on port A whatever you wrote. Fix: `RCC_APB2ENR_AFIOEN` first.

## Check yourself

1. Why does the red LED light so much later than the green one?
2. Name the three gates a request from PA0 passes before the handler runs.
3. Which 8 registers does the CPU save, and why exactly those?
4. EXTI0 is IRQ 6. Which vector table entry holds its handler's address, and at what address?
5. What is in LR when the handler starts, and what is it for?
6. When is polling the better choice?

### Answers

1. The main loop only looks at the button between two 0.2 s jobs; the interrupt is taken within cycles of the edge.
2. EXTI (edge selected, line unmasked), the NVIC (IRQ enabled, priority), the CPU (interrupts not masked).
3. R0-R3, R12, LR, PC and xPSR: the registers a C function may change, so the handler can be plain C and the interrupted code gets them back.
4. Entry 16 + 6 = 22, at 0x0800 0000 + 22 × 4 = 0x0800 0058.
5. EXC_RETURN (0xFFFF FFF9). Returning to it tells the CPU to unstack the frame and resume the interrupted code.
6. When the thing being watched is slow and a loop already runs often enough, like a button read every 10 ms or a sensor read every second.
