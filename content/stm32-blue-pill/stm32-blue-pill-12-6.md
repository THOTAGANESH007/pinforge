---
id: stm32-blue-pill-12-6
course: stm32-blue-pill
status: published
writer: PinForge team
test: run 5ms; run 200ms; expect serial "t = 10 ms, task late by up to "; expect serial "t = 100 ms, task late by up to "; expect period PB12 2ms 2
tested: 2026-12-15
seo_title: STM32 Blue Pill lab: a non-blocking USART logger with a ring buffer and DMA, so a 1 kHz task is never late
description: Lab for Module 12. Write log text into a ring buffer and let DMA1 channel 4 send it over USART1 in the background, starting the next piece from its transfer-complete interrupt. A 1 kHz task toggles PB12 and measures its own lateness with the DWT counter: 4 µs with the DMA logger, almost a millisecond (and lost ticks) when the same log is printed by polling.
---
# Lab: USART output by DMA

## What you will build

A logger that never makes the program wait. A task runs every millisecond (it toggles PB12) and must never be late. Every 10 ms the program also prints a 40-character log line, which takes 3.5 ms to send at 115 200 baud. With the DMA logger:

```text
t = 10 ms, task late by up to 4 us
t = 20 ms, task late by up to 4 us
t = 30 ms, task late by up to 4 us
```

With the same lines printed by polling (`#define USE_DMA 0`):

```text
t = 10 ms, task late by up to 4 us
t = 21 ms, task late by up to 953 us
t = 33 ms, task late by up to 953 us
```

The polling version blocks for 3.5 ms in every log line: the task is almost a millisecond late, ticks are lost (the times jump by 11 and 12), and the square wave on PB12 slows down. The DMA version just copies the text into a buffer and returns.

### What you will learn

- A ring buffer for text, filled by the program and emptied by DMA.
- Chaining DMA transfers from the transfer-complete interrupt.
- Handling the wrap-around at the end of the ring.
- A race between the main loop and an interrupt, and how a short critical section prevents it.
- Measuring the lateness of a periodic task.

### Before you start

Lessons 9.4 (ring buffers), 9.6 (sending with DMA) and 12.2.

## In simple words

> Instead of standing at the post box until every letter is gone, you drop your letters into a tray and walk away. A helper takes them from the tray in batches and posts them, and when a batch is done, takes the next one.

The tray is `logbuf[]`, a ring of 512 bytes. `log_str()` copies text into it at `head` and, if DMA is idle, starts a transfer. DMA sends the bytes from `tail`. When its transfer completes, the interrupt moves `tail` past the bytes just sent and starts the next piece, if more text has arrived meanwhile. The program never waits for the USART.

### Words to know

| Word | Meaning |
|---|---|
| Non-blocking | A call that returns at once instead of waiting for slow hardware |
| Contiguous piece | Bytes next to each other in memory: what one DMA transfer can send |
| Chaining | Starting the next DMA transfer from the previous one's TC interrupt |
| Critical section | A few instructions run with interrupts off, so they cannot be split |
| Lateness | The time between when a task should run and when it does |

## How it works

### The logger

```flow
@caption The program writes at head; DMA sends from tail; the TC interrupt chains the pieces
w[log_str(): copy text\nto logbuf at head] -> idle{DMA idle?}
idle -> start[dma_next(): send\nfrom tail, one piece]
idle -> ret[return at once]
start -> ret
tc[TC interrupt: tail += sent] -> next[dma_next(): the next piece, if any]
```

### Pieces and the wrap-around

DMA copies from consecutive addresses, but the text in a ring can wrap: the end of the array, then its beginning. `dma_next()` sends only up to the end of the array; the interrupt then calls it again and it sends the rest from the beginning. Each piece is one transfer.

| head − tail | start | Piece sent |
|---|---|---|
| 40 | 100 | bytes 100 to 139 |
| 40 | 490 | bytes 490 to 511 (22 bytes); next time 0 to 17 |

As in lesson 9.4, `head` and `tail` only count up; the array index is the count `& (LOGSZ − 1)`, and `head − tail` is the number of bytes waiting.

### The race, and the critical section

`log_str()` must decide "is DMA idle? then start it". The interrupt also starts DMA. Without care, this can happen: the main loop reads `sending = 0`, an interrupt comes, finishes and starts the next piece, and then the main loop starts another transfer on top of it. Turning interrupts off for those few instructions (`__disable_irq()` ... `__enable_irq()`) makes the check and the start one indivisible step. It costs a microsecond and delays the 1 kHz tick by at most that.

### Measuring the task

SysTick's handler stores `DWT->CYCCNT` when the tick happens; the main loop subtracts it when it gets round to the task. The worst value so far is printed. With DMA, the main loop is always asleep or idle when a tick comes: 4 µs is the wake-up and loop overhead. With polling, a tick that arrives while `log_str()` waits for the USART has to wait until the whole line is out.

### Sizing the ring

The ring must hold everything written while DMA is still busy. Here: 40 bytes every 10 ms are sent in 3.5 ms, so the ring never holds more than one line. A burst of 600 bytes written at once would need a bigger ring, or `log_str()` would wait when the ring is full; that wait is the only place the logger can block. Average output must stay below what the USART can carry: 11 520 bytes a second at 115 200 baud.

## The registers, explained

| Register | Value | Meaning |
|---|---|---|
| USART1_CR3 | DMAT | TXE requests DMA |
| DMA1_CPAR4 | &USART1->DR | set once |
| DMA1_CMAR4 | &logbuf[start] | per piece |
| DMA1_CNDTR4 | piece length | per piece |
| DMA1_CCR4 | MINC, DIR, TCIE, EN | 8-bit, memory to USART, interrupt at the end |
| SysTick | 1 kHz | the task's clock |
| DWT->CYCCNT | | lateness measurement |

### DMA_CCR4 for one piece

```bits
DMA_CCR4
7 MINC = 1 next byte of the piece
5 CIRC = 0 one piece per transfer
4 DIR = 1 memory to peripheral
1 TCIE = 1 chain the next piece
0 EN = 1 go
```

## The code

```c
#include <stdint.h>
#include "stm32f1.h"

#define USE_DMA 1                                    /* 0: the same log written by polling, for comparison */

/* ---- a byte ring for the log; DMA1 channel 4 (USART1_TX) empties it in the background ---- */
#define LOGSZ 512u                                   /* a power of two */
static char logbuf[LOGSZ];
static volatile uint32_t head, tail, sending;        /* head: next free byte (main); tail: next to send; sending: bytes in flight */

static void dma_next(void) {                         /* start the next contiguous piece, if any (DMA idle) */
    uint32_t h = head, t = tail;
    if (h == t) { sending = 0; return; }
    uint32_t start = t & (LOGSZ - 1);
    uint32_t n = h - t;
    if (start + n > LOGSZ) n = LOGSZ - start;        /* stop at the end of the array; the rest goes next time */
    sending = n;
    DMA1_Channel4->CCR = 0;
    DMA1_Channel4->CMAR = (uint32_t)&logbuf[start];
    DMA1_Channel4->CNDTR = n;
    DMA1_Channel4->CCR = DMA_CCR_MINC | DMA_CCR_DIR | DMA_CCR_TCIE | DMA_CCR_EN;
}

void DMA1_Channel4_IRQHandler(void) {
    if (DMA1->ISR & DMA_ISR_TCIF4) {
        DMA1->IFCR = DMA_IFCR_CTCIF4;
        tail += sending;                             /* those bytes are now in the USART: free them */
        dma_next();
    }
}

static void log_str(const char *s) {
#if USE_DMA
    while (*s) {
        while (head - tail >= LOGSZ) { }             /* ring full: wait (should not happen with a big enough ring) */
        logbuf[head & (LOGSZ - 1)] = *s++;
        head++;
    }
    __disable_irq();                                 /* "is DMA idle?" and starting it must not be split by its interrupt */
    if (!sending) dma_next();
    __enable_irq();
#else
    while (*s) { while (!(USART1->SR & USART_SR_TXE)) { } USART1->DR = (uint8_t)*s++; }
#endif
}
static void log_uint(uint32_t v) { char b[11]; int i = 0; char o[12]; int k = 0; do { b[i++] = '0' + v % 10; v /= 10; } while (v); while (i) o[k++] = b[--i]; o[k] = 0; log_str(o); }

/* ---- a 1 kHz task that must never be late ---- */
static volatile uint32_t ms, tick_cyc;
static volatile int tick;
void SysTick_Handler(void) { ms++; tick_cyc = DWT->CYCCNT; tick = 1; }

int main(void) {
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_IOPBEN | RCC_APB2ENR_USART1EN;
    RCC->AHBENR |= RCC_AHBENR_DMA1EN;
    gpio_cfg(GPIOA, 9, GPIO_AF_PP_2MHZ);
    USART1->BRR = 69; USART1->CR1 = USART_CR1_UE | USART_CR1_TE;
    USART1->CR3 = USART_CR3_DMAT;
    DMA1_Channel4->CPAR = (uint32_t)&USART1->DR;
    NVIC_EnableIRQ(DMA1_Channel4_IRQn);
    gpio_cfg(GPIOB, 12, GPIO_OUT_PP_2MHZ);           /* the 1 kHz task's output */
    CoreDebug->DEMCR |= CoreDebug_DEMCR_TRCENA_Msk;
    DWT->CTRL |= DWT_CTRL_CYCCNTENA_Msk;
    SysTick_Config(8000000 / 1000);

    uint32_t worst = 0, n = 0;
    for (;;) {
        while (!tick) __WFI();
        tick = 0;
        uint32_t late = DWT->CYCCNT - tick_cyc;      /* cycles between the tick and the task running */
        GPIOB->ODR ^= 1u << 12;                      /* the task itself: a 500 Hz square wave on PB12 */
        if (late > worst) worst = late;
        if (++n % 10 == 0) {                         /* every 10 ms: one log line (about 40 characters, 3.5 ms at 115200) */
            log_str("t = "); log_uint(ms); log_str(" ms, task late by up to "); log_uint(worst / 8); log_str(" us\r\n");
        }
    }
}
```

### Line by line

1. `dma_next()` computes the next contiguous piece (stopping at the end of the array), remembers its size in `sending`, and starts channel 4. With nothing to send, it marks DMA idle.
2. The TC interrupt moves `tail` past the piece just sent and calls `dma_next()` for the rest.
3. `log_str()` copies text into the ring (waiting only if the ring is full) and starts DMA if it is idle, with interrupts off around the check. With `USE_DMA 0` it prints by polling instead.
4. SysTick stores the cycle count of each tick; the main loop measures the delay, toggles PB12, keeps the worst value, and logs a line every 10 ticks.

## Try it

[Open in simulator](/simulator/?lesson=stm32-blue-pill-12-6)

### Step by step

1. Build and Run: "late by up to 4 us" on every line; PB12 is an exact 500 Hz square wave in the Logic Analyzer.
2. Set `USE_DMA` to 0, build and run: the lateness jumps to almost a millisecond, and the times in the log jump by 11 and 12 ms because ticks are lost.
3. Set it back to 1.

### Experiments

- **A burst.** Log 20 lines at once at start-up: the ring fills, and `log_str()` waits for the first time. How big must LOGSZ be to absorb it?
- **Remove the critical section.** It may run for a long time before the race hits; races are rare, which is what makes them dangerous.
- **Faster baud.** At 921 600 baud (BRR = 9 at 8 MHz is too coarse; try at 72 MHz with BRR = 78) the polling version is less late, but still late.
- **Count dropped text.** Instead of waiting when the ring is full, drop the text and count it, so the task is never delayed at all.

## Mistakes the simulator catches

- **Forgetting DMAT.** Nothing is sent and `sending` never returns to 0: the ring fills up and `log_str()` then waits for ever.
- **CNDTR written while the channel runs.** "DMA1 channel 4: CNDTR / CPAR / CMAR were written while the channel is on (EN = 1): the write is ignored ..."
- **Not chaining from the interrupt.** Without `dma_next()` in the handler, only the first piece is ever sent.
- **TCIF4 not cleared.** The interrupt fires again at once, `tail` moves too far, and garbage is sent.

## Check yourself

1. Why does `log_str()` return at once in the DMA version?
2. Why can one DMA transfer not always send everything waiting in the ring?
3. What does the TC interrupt do?
4. Describe the race that the critical section prevents.
5. Why are ticks lost in the polling version?
6. 50-character lines are logged every 2 ms at 115 200 baud. Does this logger cope?

### Answers

1. It only copies the text into RAM and, if needed, writes a few DMA registers; the sending happens in the background.
2. A DMA transfer covers consecutive addresses; text that wraps round the end of the ring needs a second transfer.
3. It frees the bytes just sent (moves `tail`) and starts the next piece, if there is one.
4. The main loop sees DMA idle, then an interrupt starts a transfer, then the main loop starts another one over it; with interrupts off, the check and the start cannot be split.
5. While the program waits 3.5 ms for the USART, the 1 ms task cannot run; ticks that come meanwhile set the same flag again and only one is seen.
6. No: 50 characters every 2 ms is 25 000 a second, more than the 11 520 the USART can carry; the ring fills up and `log_str()` starts waiting.
