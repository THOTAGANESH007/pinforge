---
id: stm32-blue-pill-5-2
course: stm32-blue-pill
status: published
writer: PinForge team
circuit: btn PA0; led PB12 green; led PB13 red; led PB14 yellow
test: run 5ms; run 105ms; press PA0; run 2ms; expect high PB12; expect high PB13; expect high PB14; release PA0; run 50ms; expect low PB13; expect high PB14; expect low PB12
tested: 2026-12-15
seo_title: The STM32 NVIC explained: ISER, ICER, pending bits, priority levels, preemption and PRIGROUP
description: The Nested Vectored Interrupt Controller of the STM32F103 (Cortex-M3): enabling and disabling IRQs with ISER and ICER, pending and active bits, 16 priority levels in the top 4 bits of IPR, preemption and nesting, priority grouping with PRIGROUP, and the priorities of SysTick and the faults.
---
# The NVIC: enable, pending and priority

## What you will build

Two interrupts that compete. TIM2 interrupts every 100 ms and its handler does 20 ms of slow work (the green LED on PB12 is lit while it runs). A button on PA0 has its own interrupt, which lights the red LED on PB13 while the button is held. The button's interrupt is given a **higher priority**: when you press during the slow handler, the CPU leaves TIM2's handler half-way, answers the button at once, then goes back. The yellow LED on PB14 lights when that happens: an interrupt has interrupted an interrupt.

Then you swap the priorities and watch the button wait up to 20 ms for its turn.

### What you will learn

- What the NVIC does, and the five things it keeps for every IRQ: enable, pending, active, priority, and its vector.
- ISER and ICER: why "enable" and "disable" are two registers.
- Pending: a request is remembered until it is served or cleared.
- Priority: 16 levels on the STM32F1, smaller number = more urgent.
- Preemption and nesting, and what "the same priority" means.
- Priority grouping (PRIGROUP): preemption priority and subpriority.
- The priorities of SysTick and the system exceptions.

### Before you start

Lesson 5.1 (what an interrupt is).

## In simple words

> The NVIC is the CPU's receptionist. It knows every interrupt by number, lets in only those you enabled, remembers who is waiting, and when several want in, sends the most urgent first, even if that means interrupting someone already inside.

Each of the 43 interrupt lines of the STM32F103 has a few bits in the NVIC: is it enabled? is it waiting (pending)? is it being served (active)? how urgent is it (priority)? When a request comes, the NVIC compares its priority with whatever the CPU is doing right now. More urgent: the CPU is interrupted, even inside another handler. Not more urgent: it waits, pending, until the CPU is free.

**Nested** in the name means exactly this: handlers can run inside handlers. **Vectored** means each IRQ has its own entry in the vector table, so the CPU jumps straight to the right handler without asking around.

### Words to know

| Word | Meaning |
|---|---|
| IRQ number | The interrupt's number in the NVIC: 0 to 42 on this chip (EXTI0 = 6, TIM2 = 28) |
| Enabled | The NVIC may pass this IRQ to the CPU |
| Pending | The request has come and is waiting to be served |
| Active | Its handler has started and not yet returned |
| Priority | Its urgency: 0 (most urgent) to 15 |
| Preemption | A more urgent interrupt interrupting a running handler |
| Nesting | Handlers running inside handlers |

## How it works

### The life of a request

```flow
@caption The states of one IRQ in the NVIC
idle[inactive] -> pend[pending:\nthe request came]
pend -> act[active:\nits handler runs]
act -> idle
act -> ap[active and pending:\na new request during the handler]
ap -> act
```

| Event | What the NVIC does |
|---|---|
| The peripheral raises its request | sets the pending bit |
| The IRQ is enabled and its priority beats the CPU's current level | the CPU takes it: pending → active |
| The handler returns | active cleared; if the request is still there, it is pending again |
| The IRQ is disabled while pending | the pending bit stays; enabling it later runs the handler at once |

That last row surprises people: a request that came while the IRQ was disabled is not forgotten. If you do not want it, clear it with `NVIC_ClearPendingIRQ()` (and the peripheral's own flag) before enabling.

### Enable and disable: ISER and ICER

```c
NVIC->ISER[0] = 1u << 6;    /* enable IRQ 6 (EXTI0): writing 1 sets the bit */
NVIC->ICER[0] = 1u << 6;    /* disable IRQ 6: writing 1 to ICER clears it */
```

Writing 0 to either register changes nothing. So `NVIC->ISER[0] = 1u << 6` touches only IRQ 6, with no read-modify-write and no risk of an interrupt changing another bit in between. ISER0 covers IRQs 0 to 31, ISER1 IRQs 32 to 42. The CMSIS functions do the arithmetic for you:

| Function | Register |
|---|---|
| `NVIC_EnableIRQ(n)` | ISER[n / 32] = 1 << (n % 32) |
| `NVIC_DisableIRQ(n)` | ICER[n / 32] |
| `NVIC_SetPendingIRQ(n)` | ISPR: make it pending by software (useful for tests) |
| `NVIC_ClearPendingIRQ(n)` | ICPR |
| `NVIC_GetActive(n)` | IABR: 1 while its handler runs |
| `NVIC_SetPriority(n, p)` | IP[n] = p << 4 |

### Priority: 16 levels in 8 bits

Each IRQ has an 8-bit priority field, but the STM32F1 implements only its **top 4 bits**. The bottom 4 read as 0 and ignore writes.

```bits
NVIC_IPR byte for one IRQ
7:4 PRI = 0001 priority 1 (implemented)
3:0 - = 0000 not implemented: always 0
```

| You want | Byte to write | `NVIC_SetPriority()` |
|---|---|---|
| priority 0, most urgent | 0x00 | `NVIC_SetPriority(n, 0)` |
| priority 1 | 0x10 | `NVIC_SetPriority(n, 1)` |
| priority 15, least urgent | 0xF0 | `NVIC_SetPriority(n, 15)` |

`NVIC_SetPriority()` shifts the number left by 4 for you. Writing `NVIC->IP[n] = 1` by hand would write to the missing bits: priority 0, not 1.

After reset every IRQ has priority 0. All equal: nothing can preempt anything, and handlers run one after another.

### Preemption and the rules for ties

| Situation | Result |
|---|---|
| New request more urgent (smaller number) than the running handler | preempts: the running handler is stacked and paused |
| Same priority as the running handler | waits until it returns |
| Less urgent | waits |
| Several waiting with the same priority | the lowest IRQ number goes first |

```timeline
@caption Button pressed during TIM2's slow handler: priority 1 preempts priority 3
@scale 100 125
@unit ms
@ticks 102, 107, 122
TIM2 (3): 102-107 "slow work" a, 107-107.6 "paused" w, 107.6-122 "slow work" a
EXTI0 (1): 107-107.6 "answer" b
^ 107 "press"
```

With the priorities swapped (TIM2 = 0, EXTI0 = 1), the press waits until 122 ms, when TIM2's handler returns, and the yellow LED never lights.

### Grouping: preemption priority and subpriority

The 4 priority bits can be split in two with the PRIGROUP field of SCB->AIRCR:

- the **preemption priority** (group) decides who may interrupt whom;
- the **subpriority** only decides the order among requests that are waiting.

| `NVIC_SetPriorityGrouping()` | Preemption bits | Subpriority bits | ST's old name |
|---|---|---|---|
| 0 to 3 (3 is ST's usual) | 4: 16 levels | 0 | NVIC_PriorityGroup_4 |
| 4 | 3: 8 levels | 1 | NVIC_PriorityGroup_3 |
| 5 | 2: 4 levels | 2 | NVIC_PriorityGroup_2 |
| 6 | 1: 2 levels | 3 | NVIC_PriorityGroup_1 |
| 7 | 0: no preemption at all | 4 | NVIC_PriorityGroup_0 |

After reset PRIGROUP is 0: all 4 bits are preemption priority. This course never changes it. If code you reuse sets another grouping, priorities stop meaning what they seem. With grouping 5 (ST's group 2), the raw priorities 1 (0001) and 3 (0011) share the same top two bits, 00: the same preemption level, so neither can interrupt the other.

### The system exceptions

| Exception | Priority |
|---|---|
| Reset | −3, fixed (always wins) |
| NMI | −2, fixed |
| HardFault | −1, fixed |
| MemManage, BusFault, UsageFault, SVCall, PendSV, SysTick | set in SCB->SHP[] (SHPR1-3), like the IRQs |

`SysTick_Config()` gives SysTick priority 15, the least urgent. That is deliberate: a millisecond counter can wait a few microseconds. The other side of it: while any other handler runs, SysTick waits. A tick that waits is not lost, but the ones after it are: the pending bit can only say "at least one". A handler that runs for 20 ms, like TIM2's here, would cost `ms` 19 ticks. One more reason to keep handlers short.

## The registers, explained

| Register | Address | Use |
|---|---|---|
| NVIC_ISER0 / 1 | 0xE000 E100 / E104 | write 1: enable |
| NVIC_ICER0 / 1 | 0xE000 E180 / E184 | write 1: disable |
| NVIC_ISPR0 / 1 | 0xE000 E200 / E204 | write 1: set pending |
| NVIC_ICPR0 / 1 | 0xE000 E280 / E284 | write 1: clear pending |
| NVIC_IABR0 / 1 | 0xE000 E300 / E304 | read: active |
| NVIC_IPR0 to 10 | 0xE000 E400 | one byte per IRQ, top 4 bits used |
| SCB_AIRCR | 0xE000 ED0C | PRIGROUP in bits 10:8 (key 0x05FA to write) |
| SCB_SHPR3 | 0xE000 ED20 | SysTick priority in bits 31:24 |

```bits
NVIC_ISER0
28 SETENA28 = 1 TIM2 enabled
6 SETENA6 = 1 EXTI0 enabled
```

| IRQ | Number | IP byte in this program |
|---|---|---|
| EXTI0 | 6 | 0x10 (priority 1) |
| TIM2 | 28 | 0x30 (priority 3) |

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

void TIM2_IRQHandler(void) {                         /* every 100 ms, low priority: a slow job */
    TIM2->SR = ~TIM_SR_UIF;                          /* clear the update flag */
    GPIOB->BSRR = 1u << 12;                          /* green on while this handler runs */
    while (TIM2->CNT < 200) { }                      /* 20 ms of "work" (TIM2 counts 0.1 ms steps) */
    GPIOB->BRR = 1u << 12;
}

void EXTI0_IRQHandler(void) {                        /* the button, high priority: on every press and release */
    EXTI->PR = EXTI_PR_PR0;
    if (GPIOA->IDR & 1u) {                           /* released */
        GPIOB->BRR = 1u << 13;                       /* red off */
    } else {                                         /* pressed */
        GPIOB->BSRR = 1u << 13;                      /* red on: the press is answered */
        if (NVIC_GetActive(TIM2_IRQn))               /* was the slow handler running underneath? */
            GPIOB->BSRR = 1u << 14;                  /* yellow on: an interrupt interrupted an interrupt */
    }
}

int main(void) {
    clock_72mhz();
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_IOPBEN | RCC_APB2ENR_AFIOEN;
    RCC->APB1ENR |= RCC_APB1ENR_TIM2EN;
    gpio_cfg(GPIOA, 0, GPIO_IN_PULL);
    GPIOA->BSRR = 1u << 0;                           /* the button to GND, pull-up */
    for (int p = 12; p <= 14; p++) gpio_cfg(GPIOB, p, GPIO_OUT_PP_2MHZ);

    TIM2->PSC = 7200 - 1;                            /* 10 kHz: one count per 0.1 ms */
    TIM2->ARR = 1000 - 1;                            /* an update every 100 ms */
    TIM2->EGR = TIM_EGR_UG;
    TIM2->SR = 0;
    TIM2->DIER = TIM_DIER_UIE;                       /* the update raises TIM2's interrupt */
    TIM2->CR1 = TIM_CR1_CEN;

    EXTI->FTSR |= EXTI_FTSR_TR0;                     /* PA0 falling: pressed (AFIO_EXTICR1 = 0: port A) */
    EXTI->RTSR |= EXTI_RTSR_TR0;                     /* PA0 rising: released */
    EXTI->IMR |= EXTI_IMR_MR0;

    NVIC_SetPriority(TIM2_IRQn, 3);                  /* less urgent */
    NVIC_SetPriority(EXTI0_IRQn, 1);                 /* more urgent: a smaller number */
    NVIC_EnableIRQ(TIM2_IRQn);
    NVIC_EnableIRQ(EXTI0_IRQn);

    for (;;) { }                                     /* everything happens in the two handlers */
}
```

### Line by line

1. `TIM2_IRQHandler` clears its flag, lights green, and busy-waits until TIM2 has counted 20 ms. **Never do this in real code**: a handler should be short. Here the long wait makes the overlap easy to see.
2. `EXTI0_IRQHandler` runs on both edges (FTSR and RTSR). It reads the pin to know which edge it was, and lights red while the button is held.
3. `NVIC_GetActive(TIM2_IRQn)` reads IABR: if TIM2's handler is active while the button's handler runs, the button preempted it. Yellow says so.
4. TIM2 is set to 10 kHz and 100 ms, with its update interrupt on (DIER.UIE). Module 6 explains it.
5. The two `NVIC_SetPriority()` lines decide the whole behaviour: 1 is more urgent than 3.
6. The main loop is empty: two handlers do all the work.

## Try it

[Open in simulator](/simulator/?lesson=stm32-blue-pill-5-2)

### Step by step

1. Build and Run. Green flashes briefly (20 ms) every 100 ms.
2. Press and hold the button. Red lights at once. Press a few times: when a press lands while green is lit, yellow lights.
3. Logic Analyzer on PA0, PB12, PB13: zoom on a press during green. PB13 rises within microseconds of PA0 falling; PB12 stays high: TIM2's handler was only paused.

### Experiments

- **Swap the priorities.** Make TIM2 priority 0. Now a press during green lights red only when green goes out, up to 20 ms late, and yellow never lights.
- **Equal priorities.** Make both 2. Same as the swap: equal priority never preempts.
- **Group them away.** Keep 3 and 1, but add `NVIC_SetPriorityGrouping(7);` first. All 4 bits become subpriority: no preemption, yellow never lights.
- **Write the byte by hand.** Replace `NVIC_SetPriority(EXTI0_IRQn, 1)` with `NVIC->IP[EXTI0_IRQn] = 1;`. The low 4 bits are not implemented: the priority stays 0, which is still more urgent than 3. Now try `NVIC->IP[TIM2_IRQn] = 3;` too and explain what happens.

## Mistakes the simulator catches

- **An IRQ never enabled.** What you see: no handler; for EXTI, a note that the edge was caught but its IRQ is not enabled. Fix: `NVIC_EnableIRQ()`.
- **A priority written into the missing bits.** What you see: no warning (the write is legal), but `NVIC_GetPriority()` reads 0. Fix: `NVIC_SetPriority()`, or shift by 4.
- **A long handler at a high urgency.** What you see: SysTick or other interrupts late (Logic Analyzer), `ms` falling behind. Fix: keep handlers short; move work to the main loop (lesson 5.4).
- **A stale pending request.** What you see: the handler runs the moment you enable the IRQ, for an event that happened long before. Fix: clear the peripheral's flag and `NVIC_ClearPendingIRQ()` before enabling.

## Check yourself

1. TIM2 is IRQ 28. Which register and bit enable it?
2. Why are there separate ISER and ICER registers instead of one enable register?
3. What priority does `NVIC->IP[n] = 0x05;` give on the STM32F1?
4. Handler A (priority 2) runs. Requests come for B (priority 2) and C (priority 1). In what order do things happen?
5. An IRQ is disabled; its peripheral raises its request; you enable the IRQ a second later. What happens?
6. With grouping 5 (2 preemption bits), can priority 4 preempt priority 7?

### Answers

1. NVIC_ISER0, bit 28: `NVIC->ISER[0] = 1u << 28`, or `NVIC_EnableIRQ(TIM2_IRQn)`.
2. Writing 1 changes only that IRQ and writing 0 changes nothing, so no read-modify-write is needed and nothing can go wrong if an interrupt comes in the middle.
3. 0: the low 4 bits are not implemented, so 0x05 becomes 0x00, the most urgent level.
4. C preempts A at once (1 beats 2). When C returns, A continues. When A returns, B runs (equal priority waits).
5. The request was latched as pending; the handler runs as soon as the IRQ is enabled.
6. No. 4 is 0100 and 7 is 0111: the two preemption bits are 01 for both. Same group: no preemption (4 only goes first if both are waiting).
