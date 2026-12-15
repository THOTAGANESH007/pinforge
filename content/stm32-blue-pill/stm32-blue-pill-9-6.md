---
id: stm32-blue-pill-9-6
course: stm32-blue-pill
status: published
writer: PinForge team
test: run 5ms; run 150ms; expect serial "line 0:ABCDEFGHIJKLMNOPQRSTUVWXYZABCDE"; expect serial "line 9:JKLMNOPQRSTUVWXYZABCDEFGHIJKLMN\r\nline 0:"; expect serial "polling: the CPU was busy 34."; expect serial "DMA: set-up took"; expect serial "during which the CPU counted to"
tested: 2026-12-15
seo_title: STM32F103 USART with DMA: sending a buffer on DMA1 channel 4 with DMAT, CPAR, CMAR, CNDTR and CCR, the transfer-complete interrupt, and the CPU time it saves
description: Send a whole buffer over USART1 with no CPU work per byte. Which DMA1 channel serves USART1_TX, how CR3.DMAT turns TXE into DMA requests, setting CPAR, CMAR, CNDTR and CCR (MINC, DIR, TCIE, EN), the DMA transfer-complete interrupt against the USART's TC, why CNDTR can only be written with the channel off, and a measurement: 34 ms of CPU time by polling against 29 cycles with DMA.
---
# Sending with DMA

## What you will build

The same 400-byte report is sent twice: once by polling, once by DMA. The program measures the CPU's time both ways with the cycle counter and prints:

```text
polling: the CPU was busy 34.38 ms for 400 bytes
DMA: set-up took 29 cycles; the transfer took 34.38 ms, during which the CPU counted to 30547
```

The transfer takes the same time either way (the baud rate decides that), but with DMA the CPU spends **29 cycles** on it instead of 34 milliseconds, and is free to do other work, here counting to 30 547, while the bytes go out.

### What you will learn

- What DMA does for a USART, and which DMA1 channel belongs to USART1_TX.
- The four channel registers: CPAR, CMAR, CNDTR, CCR.
- How the USART asks for bytes: CR3.DMAT.
- The DMA transfer-complete interrupt, and why it is not the same as "the last bit has left".
- The rule that a channel can only be set up while it is off.

### Before you start

Lessons 9.3 (TXE and TC) and 9.4 (interrupts). Module 12 covers DMA in depth; this lesson uses only what sending needs.

## In simple words

> Instead of carrying each letter to the mailbox yourself, you give a helper the whole pile and say "every time the mailbox is empty, put the next letter in". You are told when the pile is gone.

The helper is the DMA controller: a small engine inside the chip that copies data between memory and peripherals without the CPU. Its channels are wired to fixed peripherals. Channel 4 of DMA1 is connected, among others, to USART1's transmitter. When USART1's data register becomes empty (TXE), the USART raises a request on that line; the DMA channel answers by copying the next byte from your buffer into USART1->DR and counting down.

### Words to know

| Word | Meaning |
|---|---|
| DMA | Direct Memory Access: copies data without the CPU |
| Channel | One of DMA1's 7 copy engines, each wired to certain peripherals |
| Request | The signal a peripheral raises when it wants a transfer |
| CPAR / CMAR | The peripheral address / the memory address |
| CNDTR | Number of data items still to transfer; counts down to 0 |
| TCIF | Transfer Complete flag of a channel (CNDTR reached 0) |
| DMAT | USART CR3 bit 7: "ask DMA for data when TXE = 1" |

## How it works

### Who copies what

```flow
@caption Each time USART1's DR is empty, it requests a byte; DMA1 channel 4 copies the next byte of the buffer into DR
usart[USART1\nTXE = 1 and DMAT = 1] -> req[request on\nDMA1 channel 4]
req -> dma[channel 4 copies\nreport[i] -> USART1->DR\nCMAR + 1, CNDTR - 1]
dma -> usart
dma -> done[CNDTR = 0:\nTCIF4, interrupt]
```

The CPU writes five registers and returns. From then on, every 87 µs, one request, one copy of a few bus cycles. When CNDTR reaches 0, the channel sets TCIF4 and (with TCIE) interrupts.

### Which channel?

The requests are hard-wired (RM0008, table 78). The USART ones:

| Channel | Requests (USART only) |
|---|---|
| 2 | USART3_TX |
| 3 | USART3_RX |
| 4 | USART1_TX |
| 5 | USART1_RX |
| 6 | USART2_RX |
| 7 | USART2_TX |

Each channel is shared with other peripherals (channel 4 also serves SPI2_RX, I2C2_TX and TIM1 and TIM4 events). Only one of them should have its DMA request enabled at a time.

### Setting up a channel

```bits
DMA_CCRx (this program)
14 MEM2MEM = 0 a peripheral gives the pace
13:12 PL = 00 priority low
11:10 MSIZE = 00 memory side: 8 bits
9:8 PSIZE = 00 peripheral side: 8 bits
7 MINC = 1 memory address + 1 after each byte
6 PINC = 0 always the same DR address
5 CIRC = 0 stop at the end
4 DIR = 1 memory -> peripheral
1 TCIE = 1 interrupt when CNDTR reaches 0
0 EN = 1 channel on
```

The order matters: CPAR, CMAR and CNDTR first, then CCR with EN. While EN = 1, writes to CPAR, CMAR and CNDTR are **ignored**, so the channel must be switched off before it is set up for the next transfer. That is why the interrupt handler clears EN.

### Two different "done"s

```timeline
@caption The last three bytes of the report: DMA's TCIF comes when the last byte is copied into DR, the USART's TC when it has left the pin
@scale 0 280
@unit µs
@ticks 0, 87, 174, 261
TX line: 0-87 "byte 398" a, 87-174 "byte 399" a, 174-261 "byte 400" a
DMA: 87-88 "copies byte 400 into DR" b, 88-280 "TCIF4: CNDTR = 0" w
USART TC: 261-280 "TC = 1" b
```

When TCIF4 is set, the last byte has only just been put into DR: two bytes are still to go out (one on the wire, one waiting). That is enough to know the **buffer** can be reused. To know the **line** is quiet (before switching the USART off, going to sleep, or turning an RS-485 driver around), wait for the USART's TC. The reference manual's DMA recipe clears TC before starting, so that it then means "this transfer has left".

### What it saves

| | Polling | DMA |
|---|---|---|
| Time to send 400 bytes at 115 200 baud | 34.4 ms | 34.4 ms |
| CPU time spent on it | 34.4 ms (100 %) | 29 cycles + one short interrupt |
| CPU free meanwhile | no | yes |

With interrupts (lesson 9.4) the CPU would take one interrupt per byte, 400 of them. DMA takes one in total.

## The registers, explained

### This program's values

| Register | Value | Meaning |
|---|---|---|
| RCC_AHBENR bit 0 | DMA1EN = 1 | DMA1's clock (it is on the AHB bus) |
| USART1_CR3 bit 7 | DMAT = 1 | TXE makes DMA requests |
| DMA1_CPAR4 | 0x4001 3804 | USART1->DR |
| DMA1_CMAR4 | address of `report` | in SRAM, 0x2000 xxxx |
| DMA1_CNDTR4 | 400 | bytes to send |
| DMA1_CCR4 | 0x0093 | MINC, DIR, TCIE, EN |
| DMA1_ISR bit 13 | TCIF4 | channel 4 finished |
| DMA1_IFCR bit 13 | CTCIF4 = 1 | write 1 to clear TCIF4 |
| NVIC | DMA1_Channel4_IRQn = 14 | the channel's interrupt |

DMA1_ISR has four bits per channel (GIF, TCIF, HTIF, TEIF); channel 4's are bits 12 to 15.

## The code

```c
#include <stdint.h>
#include "stm32f1.h"

static void uart_init(void) {
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_USART1EN;
    gpio_cfg(GPIOA, 9, GPIO_AF_PP_2MHZ);
    USART1->BRR = 69;                                /* 115 200 baud at 8 MHz */
    USART1->CR1 = USART_CR1_UE | USART_CR1_TE;
}
static void uart_putc(char c) { while (!(USART1->SR & USART_SR_TXE)) { } USART1->DR = (uint8_t)c; }
static void uart_puts(const char *s) { while (*s) uart_putc(*s++); }
static void uart_uint(uint32_t v) { char b[11]; int i = 0; do { b[i++] = '0' + v % 10; v /= 10; } while (v); while (i) uart_putc(b[--i]); }
static void uart_ms(uint32_t cycles) {               /* CPU cycles at 8 MHz, printed as milliseconds with 2 decimals */
    uint32_t t = (cycles + 40) / 80;                 /* hundredths of a ms */
    uart_uint(t / 100); uart_putc('.'); uart_putc((char)('0' + t / 10 % 10)); uart_putc((char)('0' + t % 10)); uart_puts(" ms");
}

/* ---- a 400-byte report to send ---- */
static char report[400];
static uint32_t make_report(void) {
    uint32_t n = 0;
    for (int line = 0; line < 10; line++) {          /* 10 lines of 40 characters */
        const char *head = "line ";
        while (*head) report[n++] = *head++;
        report[n++] = (char)('0' + line);
        report[n++] = ':';
        for (int i = 0; i < 31; i++) report[n++] = (char)('A' + (line + i) % 26);
        report[n++] = '\r'; report[n++] = '\n';
    }
    return n;
}

/* ---- DMA1 channel 4 = USART1_TX (RM0008 table 78) ---- */
static volatile int dma_busy;
void DMA1_Channel4_IRQHandler(void) {
    if (DMA1->ISR & DMA_ISR_TCIF4) {                 /* all bytes have been handed to the USART */
        DMA1->IFCR = DMA_IFCR_CTCIF4;                /* clear the flag (write 1) */
        DMA1_Channel4->CCR &= ~DMA_CCR_EN;           /* channel off: ready to be set up again */
        dma_busy = 0;
    }
}
static void uart_send_dma(const char *buf, uint32_t len) {
    while (dma_busy) { }                             /* the previous transfer must be finished */
    dma_busy = 1;
    DMA1_Channel4->CPAR = (uint32_t)&USART1->DR;     /* to: the USART's data register (fixed) */
    DMA1_Channel4->CMAR = (uint32_t)buf;             /* from: the buffer (MINC steps through it) */
    DMA1_Channel4->CNDTR = len;                      /* how many bytes */
    USART1->SR = ~USART_SR_TC;                       /* clear TC (write 0), so it means "this transfer has left" (RM0008 27.3.13) */
    DMA1_Channel4->CCR = DMA_CCR_MINC                /* memory address +1 after each byte; 8-bit sizes (00) */
                       | DMA_CCR_DIR                 /* memory -> peripheral */
                       | DMA_CCR_TCIE                /* interrupt when CNDTR reaches 0 */
                       | DMA_CCR_EN;                 /* go: the USART's TXE request starts the first transfer */
}

int main(void) {
    uart_init();
    RCC->AHBENR |= RCC_AHBENR_DMA1EN;                /* DMA1 is on the AHB bus */
    USART1->CR3 = USART_CR3_DMAT;                    /* the USART asks DMA for a byte whenever TXE = 1 */
    NVIC_EnableIRQ(DMA1_Channel4_IRQn);
    CoreDebug->DEMCR |= CoreDebug_DEMCR_TRCENA_Msk;  /* the cycle counter, lesson 4.3 */
    DWT->CTRL |= DWT_CTRL_CYCCNTENA_Msk;
    uint32_t len = make_report();

    /* 1. by polling: the CPU feeds every byte itself */
    uint32_t t0 = DWT->CYCCNT;
    for (uint32_t i = 0; i < len; i++) uart_putc(report[i]);
    uint32_t polled = DWT->CYCCNT - t0;
    while (!(USART1->SR & USART_SR_TC)) { }          /* let the last byte leave before the next test */

    /* 2. by DMA: the CPU only sets it up, then is free */
    t0 = DWT->CYCCNT;
    uart_send_dma(report, len);
    uint32_t start = DWT->CYCCNT - t0;
    uint32_t work = 0;
    while (dma_busy) work++;                         /* "other work" while the bytes go out */
    uint32_t total = DWT->CYCCNT - t0;
    while (!(USART1->SR & USART_SR_TC)) { }          /* DMA done = last byte in DR; TC = it has left the pin */

    uart_puts("polling: the CPU was busy "); uart_ms(polled); uart_puts(" for "); uart_uint(len); uart_puts(" bytes\r\n");
    uart_puts("DMA: set-up took "); uart_uint(start); uart_puts(" cycles; the transfer took "); uart_ms(total);
    uart_puts(", during which the CPU counted to "); uart_uint(work); uart_puts("\r\n");
    for (;;) { }
}
```

### Line by line

1. `make_report()` fills a 400-byte buffer with 10 lines of 40 characters.
2. `DMA1_Channel4_IRQHandler` checks TCIF4, clears it by writing CTCIF4 to IFCR, switches the channel off and sets `dma_busy = 0`.
3. `uart_send_dma()` waits for any previous transfer, clears the USART's TC, and writes CPAR, CMAR, CNDTR and finally CCR with EN.
4. `main` switches on DMA1's clock, sets DMAT in USART1's CR3, and enables the channel's interrupt.
5. Test 1 sends the report with `uart_putc()` and times it: 34 ms of waiting for TXE.
6. Test 2 starts the DMA transfer (29 cycles), then counts in a loop until the interrupt says it is done.
7. Both times, the program waits for TC so the next test starts on a quiet line.

## Try it

[Open in simulator](/simulator/?lesson=stm32-blue-pill-9-6)

### Step by step

1. Build and Run, open the Serial Monitor: the report appears twice, then the two result lines.
2. Open the Logic Analyzer and compare PA9 during the two copies: both are a solid stream of characters with no gaps. DMA keeps the USART exactly as busy as the polling loop did, without the CPU.
3. Change the report's length (more lines) and compare: the polling time grows, the DMA set-up stays at 29 cycles.

### Experiments

- **Forget DMAT.** Comment out `USART1->CR3 = USART_CR3_DMAT;`. The first copy (polling) appears, then nothing: the USART never asks, the channel never copies, and the program waits in `while (dma_busy)` for ever.
- **Forget MINC.** Use CCR without MINC: the channel copies the same first byte 400 times, "llllll...".
- **Do not switch the channel off.** Delete the `&= ~DMA_CCR_EN` line in the handler and start a second transfer: the simulator reports "DMA1 channel 4: CNDTR / CPAR / CMAR were written while the channel is on (EN = 1): the write is ignored (RM0008 13.4). Clear EN first." and the second transfer never runs.
- **Reuse the buffer too early.** Start the transfer and immediately overwrite `report`: the text that goes out is a mix of old and new. Only change the buffer after TCIF.
- **Receive with DMA.** Channel 5 with DIR = 0 (peripheral to memory), CIRC = 1 and DMAR in CR3 fills a buffer by itself; Module 12 builds this with the half-transfer interrupt.

## Mistakes the simulator catches

- **Setting up the channel while it is on.** What you see: "DMA1 channel 4: CNDTR / CPAR / CMAR were written while the channel is on (EN = 1): the write is ignored (RM0008 13.4). Clear EN first."
- **DMA1's clock off.** What you see: "DMA1 was written while its clock is off: set RCC->AHBENR bit 0 (DMA1EN) first." Nothing is copied.
- **The wrong channel.** Channel 5 is USART1_**RX**: set up for sending, it never gets a TX request and the program hangs waiting.
- **A peripheral address that answers nothing.** A typo in CPAR (an address in reserved space) sets TEIF4 and switches the channel off, as on the chip.

## Check yourself

1. Which DMA1 channel sends for USART2, and which receives for USART1?
2. In which order must CPAR, CMAR, CNDTR and CCR be written, and why?
3. What is the difference between DMA's TCIF4 and the USART's TC?
4. CNDTR is 400 and the sizes are 8 bits. What happens with MSIZE = PSIZE = 16 bits instead?
5. Why does the DMA version spend so little CPU time even though the transfer lasts 34 ms?
6. A program sends a message by DMA and immediately puts the chip to sleep with the USART clock off. The last two characters never arrive. Why, and how do you fix it?

### Answers

1. Channel 7 (USART2_TX); channel 5 (USART1_RX).
2. CPAR, CMAR and CNDTR first, CCR with EN last: the address and count registers can only be written while the channel is off, and EN starts it.
3. TCIF4: the last byte has been copied into DR (the buffer is free). TC: the last bit has left the pin (the line is quiet).
4. Each transfer would read 16 bits from memory (CMAR steps by 2) and only the low byte reaches the 8-bit frame. So every second character is skipped, and because 400 transfers read 800 bytes, the second half of what is sent comes from whatever lies in memory after the buffer.
5. The CPU only writes five registers and takes one interrupt; the DMA controller does the 400 copies, each when the USART asks.
6. DMA's TC came when the last byte entered DR, with two bytes still to send. Wait for the USART's TC before stopping its clock.
