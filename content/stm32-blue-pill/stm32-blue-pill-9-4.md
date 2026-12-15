---
id: stm32-blue-pill-9-4
course: stm32-blue-pill
status: published
writer: PinForge team
test: run 5ms; run 30ms; expect serial "ready: type a line"; type "hello\r"; run 60ms; expect serial "got: hello (5 chars, 0 dropped)"; type "the quick brown fox jumps over the lazy dog\r"; run 100ms; expect serial "got: the quick brown fox jumps over the lazy dog (43 chars, 0 dropped)"; expect toggles PC13 >= 1
tested: 2026-12-15
seo_title: STM32F103 USART interrupts with ring buffers: RXNEIE, TXEIE, a lock-free circular buffer, and never losing a character
description: Receive and send on the STM32F103 USART in the background with interrupts and two ring buffers. How RXNEIE and TXEIE work, why the TXE interrupt must be switched off when there is nothing to send, how a single-producer single-consumer ring buffer works without disabling interrupts, why its size should be a power of two, and how a program busy for 20 ms at a time still receives every character at 115 200 baud.
---
# Interrupts and a ring buffer

## What you will build

A program that is **busy most of the time** (a slow job of 20 ms in every loop, standing in for a display update or a calculation) and still receives every character you type, at full speed, and answers each line:

```text
ready: type a line
got: hello (5 chars, 0 dropped)
got: the quick brown fox jumps over the lazy dog (43 chars, 0 dropped)
```

With lesson 9.3's polling, this program would lose almost everything: at 115 200 baud a character arrives every 87 µs, and the loop looks only every 20 ms. Here the USART interrupt takes each byte the moment it arrives and puts it in a **ring buffer**; the main loop collects them when it has time. Sending works the same way in the other direction.

### What you will learn

- The USART interrupts: RXNEIE, TXEIE (and TCIE, IDLEIE).
- The ring buffer (circular buffer): head, tail, full, empty.
- Why this buffer needs no disabling of interrupts.
- The TXE interrupt pattern: switch it on when there is data, off when there is none.
- How big the buffers must be.

### Before you start

Lessons 9.3 (polling and the flags), 5.4 (interrupt handlers) and 5.5 (sharing data with interrupts).

## In simple words

> The interrupt is a helper who stands by the mailbox. Every time a letter arrives, the helper puts it on a shelf with 64 places, in order. Whenever you have time, you take letters from the other end of the shelf. As long as you come back before the shelf is full, you never miss a letter.

The shelf is the ring buffer: an array plus two counters. **head** says where the next byte will be written; **tail** says where the next byte will be read. The interrupt writes at head and moves head on; the main loop reads at tail and moves tail on. When either gets to the end of the array, it goes round to the start, hence "ring".

For sending, the roles swap: the main loop puts bytes on a second shelf and returns at once; the interrupt takes one byte off each time the USART's data register becomes free.

### Words to know

| Word | Meaning |
|---|---|
| RXNEIE | CR1 bit 5: interrupt when RXNE (a byte arrived) or ORE |
| TXEIE | CR1 bit 7: interrupt when TXE (DR can take a byte) |
| TCIE | CR1 bit 6: interrupt when TC (everything sent) |
| IDLEIE | CR1 bit 4: interrupt when the line goes quiet after data |
| Ring buffer | An array used in a circle, with a write index and a read index |
| Producer / consumer | The side that adds bytes / the side that removes them |

## How it works

### Receiving in the background

```timeline
@caption During one 20 ms slow job, a 43-character line arrives at 115 200 baud: the interrupt stores each byte in a few microseconds, the main loop takes them all afterwards
@scale 0 24
@unit ms
@ticks 0, 4, 20
main loop: 0-20 "slow_job(): not looking at the USART" a, 20-21 "rx_get() x 44" b, 21-24 "reply" w
bytes arriving: 0-3.8 "44 bytes, one every 87 µs" b
USART1 interrupt: 0-3.8 "44 short visits: DR -> rx_buf" w
```

Each byte costs the CPU one short interrupt: about 50 cycles with the entry and exit, 6 µs at 8 MHz. The 20 ms job loses 44 × 6 µs, about a quarter of a millisecond, and hardly notices. When it ends, the 44 bytes (43 letters and the Enter) are waiting in `rx_buf`.

### The ring buffer

```flow
@caption Each index has only one writer: the interrupt owns rx_head, the main loop owns rx_tail
isr[USART1_IRQHandler\nwrites rx_buf at rx_head\nthen rx_head++] -> buf[rx_buf: 64 bytes\nhead - tail = bytes inside]
buf -> main[rx_get() in main\nreads rx_buf at rx_tail\nthen rx_tail++]
```

The program uses a neat form of it:

- `rx_head` and `rx_tail` are 32-bit counters that **only count up**. They are never reset to 0 at the end of the array; the array position is `index & (SIZE - 1)`.
- The number of bytes inside is simply `head - tail`, even after the counters wrap round past 4 294 967 295, because unsigned subtraction wraps the same way.
- Empty: `head == tail`. Full: `head - tail == SIZE`. All 64 places can be used.
- `& (SIZE - 1)` works only if SIZE is a power of two (64 = 0b1000000, 63 = 0b0111111). It is a single fast AND instead of a division.

### Why no interrupts need to be disabled

Lesson 5.5 showed that data shared with an interrupt can be torn or read half-updated. This buffer is safe without disabling interrupts because of three rules:

1. **One writer per index.** Only the interrupt changes `rx_head`; only the main loop changes `rx_tail`. Nobody does read-modify-write on a variable the other side also writes.
2. **Data first, index second.** The interrupt stores the byte, *then* moves head. The main loop can never see the new head before the byte is there. Because both the array and the index are `volatile`, the compiler keeps the two stores in that order, and the Cortex-M3 performs them in program order. (On bigger, out-of-order processors you would add a memory barrier.)
3. **Aligned 32-bit indices.** A 32-bit load or store is one instruction on the Cortex-M3, so the other side never sees half an update.

And `volatile` on all of it, so the compiler really reads memory each time instead of keeping a copy in a register.

### Sending: the TXE interrupt pattern

TXE is 1 whenever DR is free, which is almost always when nothing is being sent. If TXEIE stayed on with nothing to send, the interrupt would fire again the moment it returns, for ever, and the main loop would never run again. So:

1. `tx_put()` stores the byte in `tx_buf`, moves `tx_head`, and sets TXEIE.
2. Because DR is free, the interrupt fires straight away and sends the first byte.
3. Each time the USART takes a byte, TXE comes back and the interrupt sends the next one.
4. When `tx_buf` is empty, the interrupt **clears TXEIE** itself.

If `tx_buf` is full, `tx_put()` waits: printing faster than 115 200 baud can carry is impossible, so the program must slow down somewhere. A bigger buffer only absorbs bursts.

### How big?

The receive buffer must hold everything that can arrive while the main loop is away:

```formula
@caption Bytes that can arrive during the longest time the main loop does not call rx_get()
bytes = time away × baud / 10 = 20 ms × 115 200 / 10 = 230
```

64 bytes are enough for typed lines (a person types far slower, and a 43-character line arrives in under 4 ms), but a PC sending a continuous stream at full speed for 20 ms would need 256. Size the buffer from your worst case, not your usual one.

### Other USART interrupts

| Enable | Fires when | Typical use |
|---|---|---|
| RXNEIE | RXNE or ORE | every received byte |
| TXEIE | TXE | feed the next byte |
| TCIE | TC | the last bit has left: release an RS-485 driver (lesson 9.7), go to sleep |
| IDLEIE | IDLE: one idle frame after data | "the message has ended": packets without an end character |
| PEIE | PE | parity errors |

All of them share **one** vector, USART1_IRQHandler, so the handler checks SR to see why it was called.

## The registers, explained

### USART_CR1 (interrupt enables)

```bits
USART_CR1
13 UE = 1 USART on
7 TXEIE = 0 or 1 on only while tx_buf has data
6 TCIE = 0 transmission complete interrupt
5 RXNEIE = 1 a byte arrived (or an overrun)
4 IDLEIE = 0 idle line interrupt
3 TE = 1 transmitter on
2 RE = 1 receiver on
```

### This program's values

| Register | Value | Meaning |
|---|---|---|
| USART1_CR1 | 0x202C, + 0x80 while sending | UE, RXNEIE, TE, RE (+ TXEIE) |
| NVIC ISER1 bit 5 | 1 | USART1_IRQn = 37 enabled |
| rx_buf / tx_buf | 64 / 128 bytes | powers of two |

## The code

```c
#include <stdint.h>
#include "stm32f1.h"

static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }

/* ---- two ring buffers: the interrupt fills rx and empties tx; main does the opposite.
   head and tail only ever count up (they wrap round at 2^32); head - tail = how many bytes are inside. */
#define RX_SIZE 64u                                  /* powers of two: "% SIZE" becomes "& (SIZE - 1)" */
#define TX_SIZE 128u
static volatile uint8_t rx_buf[RX_SIZE], tx_buf[TX_SIZE];
static volatile uint32_t rx_head, rx_tail, tx_head, tx_tail;
static volatile uint32_t rx_dropped;                 /* bytes that found the rx buffer full, or overruns */

void USART1_IRQHandler(void) {
    uint32_t sr = USART1->SR;
    if (sr & (USART_SR_RXNE | USART_SR_ORE)) {       /* a byte has arrived (reading DR also clears ORE) */
        uint8_t c = (uint8_t)USART1->DR;
        if (sr & USART_SR_ORE) rx_dropped++;
        if (rx_head - rx_tail < RX_SIZE) rx_buf[rx_head++ & (RX_SIZE - 1)] = c;   /* only the ISR moves rx_head */
        else rx_dropped++;
    }
    if ((sr & USART_SR_TXE) && (USART1->CR1 & USART_CR1_TXEIE)) {   /* DR is free and we asked to be told */
        if (tx_head != tx_tail) USART1->DR = tx_buf[tx_tail++ & (TX_SIZE - 1)];   /* only the ISR moves tx_tail */
        else USART1->CR1 &= ~USART_CR1_TXEIE;        /* nothing left: stop the TXE interrupt, or it fires for ever */
    }
}

static int rx_get(void) {                            /* -1 if empty; never waits */
    if (rx_head == rx_tail) return -1;
    return rx_buf[rx_tail++ & (RX_SIZE - 1)];        /* only main moves rx_tail */
}
static void tx_put(char c) {                         /* waits only if the tx buffer is full */
    while (tx_head - tx_tail >= TX_SIZE) { }
    tx_buf[tx_head & (TX_SIZE - 1)] = (uint8_t)c;
    tx_head++;                                       /* only main moves tx_head: publish the byte, then... */
    USART1->CR1 |= USART_CR1_TXEIE;                  /* ...ask for the TXE interrupt (it fires at once if DR is free) */
}
static void tx_puts(const char *s) { while (*s) tx_put(*s++); }
static void tx_uint(uint32_t v) { char b[11]; int i = 0; do { b[i++] = '0' + v % 10; v /= 10; } while (v); while (i) tx_put(b[--i]); }

static void uart_init(void) {
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_USART1EN;
    gpio_cfg(GPIOA, 9, GPIO_AF_PP_2MHZ);
    gpio_cfg(GPIOA, 10, GPIO_IN_PULL);
    GPIOA->BSRR = 1u << 10;
    USART1->BRR = 69;                                /* 115 200 baud at 8 MHz */
    USART1->CR1 = USART_CR1_UE | USART_CR1_TE | USART_CR1_RE | USART_CR1_RXNEIE;   /* interrupt for every received byte */
    NVIC_EnableIRQ(USART1_IRQn);
}

static void slow_job(void) {                         /* pretend work: 20 ms in which the program does not look at the USART */
    uint32_t t = ms; while (ms - t < 20) { }
}

int main(void) {
    SysTick_Config(8000000 / 1000);
    RCC->APB2ENR |= RCC_APB2ENR_IOPCEN;
    gpio_cfg(GPIOC, 13, GPIO_OUT_PP_2MHZ);
    uart_init();
    tx_puts("ready: type a line\r\n");

    char line[80]; uint32_t n = 0, blink = 0;
    for (;;) {
        slow_job();                                  /* the USART keeps receiving during this */
        int c;
        while ((c = rx_get()) >= 0) {                /* everything that arrived meanwhile */
            if (c == '\r') {
                line[n] = 0;
                tx_puts("got: "); tx_puts(line); tx_puts(" ("); tx_uint(n); tx_puts(" chars, ");
                tx_uint(rx_dropped); tx_puts(" dropped)\r\n");
                n = 0;
            } else if (c != '\n' && n < sizeof line - 1) line[n++] = (char)c;
        }
        if (ms - blink >= 250) { blink = ms; GPIOC->ODR ^= 1u << 13; }
    }
}
```

### Line by line

1. `USART1_IRQHandler` reads SR once. If RXNE (or ORE) is set it reads DR, which takes the byte and clears both flags. It stores the byte if there is room, else counts it as dropped.
2. The TXE part only acts if TXEIE is on (TXE alone is set nearly all the time). It sends the next byte, or switches TXEIE off when there is nothing left.
3. `rx_get()` returns −1 when empty, so the main loop never waits for input.
4. `tx_put()` waits only while `tx_buf` is full, stores the byte, publishes it by moving `tx_head`, and sets TXEIE.
5. `uart_init()` sets RXNEIE in CR1 and enables USART1_IRQn in the NVIC.
6. The main loop runs the 20 ms job, then empties `rx_buf`, builds a line, and answers it on Enter. The LED on PC13 blinks to show the loop is alive.

## Try it

[Open in simulator](/simulator/?lesson=stm32-blue-pill-9-4)

### Step by step

1. Build and Run, open the Serial Monitor, type a line and Send.
2. The answer comes within one loop, about 20 ms, with "0 dropped".
3. Send long lines quickly one after the other: nothing is lost, and the LED keeps blinking.

### Experiments

- **Forget to switch TXEIE off.** Delete the `else USART1->CR1 &= ~USART_CR1_TXEIE;` line. The program prints "r" (the first letter of "ready") and freezes: the TXE interrupt fires without end, the main loop never runs again, and the LED stops.
- **Too small a buffer.** Set RX_SIZE to 8 and send "the quick brown fox jumps over the lazy dog". Nothing comes back, because the Enter itself found the buffer full. Send "x": you get "got: the quickx (10 chars, 35 dropped)", a mangled line and the true count.
- **Back to polling.** Remove RXNEIE and read the USART directly in `rx_get()` as in lesson 9.3: with the 20 ms job, almost every character is lost and the simulator reports the overruns.
- **Packets without an Enter.** Enable IDLEIE and, in the handler, mark "message complete" when IDLE is set (clear it by reading SR then DR). Now a line ends when the sender stops, with no `\r` needed.

## Mistakes the simulator catches

- **TXEIE left on with nothing to send.** What you see: the program freezes after its first character; the CPU Registers tab shows USART1's CR1 with bit 7 set and the core's IPSR stuck at 53 (USART1's exception number, 16 + 37).
- **The NVIC line not enabled.** RXNEIE is set but `USART1_IRQHandler` never runs: nothing is received, and when the second character arrives the overrun is reported.
- **The handler does not read DR.** RXNE stays set and the interrupt fires again and again: the main loop stops.
- **A buffer size that is not a power of two** with the `&` trick: bytes land in the wrong places. Use `%`, or a power of two.

## Check yourself

1. Why must the handler check SR instead of assuming why it was called?
2. Why is TXEIE switched off in the handler, and switched on again in `tx_put()`?
3. With head = 4 294 967 294 and tail = 4 294 967 290, how many bytes are in the buffer? And after head has wrapped to 2?
4. Why can the main loop read `rx_head` without disabling interrupts?
5. The main loop can be away for 50 ms at a time and a PC sends continuously at 115 200 baud. How big must the receive buffer be?
6. What would you use to know that the last byte of a reply has completely left the TX pin?

### Answers

1. One vector serves RXNE, TXE, TC, IDLE and the errors; only SR says which happened.
2. TXE is set whenever DR is free; with nothing to send, the interrupt would repeat for ever. `tx_put()` switches it on because now there is something to send.
3. 4 bytes; after the wrap, 2 − 4 294 967 290 = 8 in unsigned 32-bit arithmetic: 8 bytes.
4. It only reads it, a single aligned 32-bit load, and the handler writes the byte before it moves the index, so the bytes up to `rx_head` are always valid.
5. 50 ms × 11 520 bytes/s = 576 bytes: round up to 1 024 (a power of two).
6. TC (or TCIE): it is set only when the shift register has finished and nothing waits in DR.
