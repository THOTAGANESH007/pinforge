---
id: stm32-blue-pill-9-3
course: stm32-blue-pill
status: published
writer: PinForge team
test: run 5ms; expect serial "type something and press Enter"; type "hello\r"; run 20ms; expect serial "HELLO\r\nyou typed 5 characters, 0 overruns"; type "Blue Pill 42!\r"; run 20ms; expect serial "BLUE PILL 42!\r\nyou typed 13 characters, 0 overruns"
tested: 2026-12-15
seo_title: STM32F103 USART polling: TXE, TC and RXNE, sending and receiving without interrupts, overrun (ORE) and the SR-then-DR clearing sequence
description: Send and receive bytes on the STM32F103 USART by polling its status register. What TXE, TC and RXNE really mean, why TXE lets you queue one byte while another is on the wire, when you need TC, how a slow program loses characters (ORE), the read-SR-then-DR sequence that clears the error flags, and a working echo program.
---
# Send and receive by polling

## What you will build

An echo program: everything you type in the Serial Monitor comes back in capital letters, and every Enter gives a short report:

```text
type something and press Enter
HELLO
you typed 5 characters, 0 overruns
```

It uses **polling**: the program asks the USART "has a byte arrived? can I send?" by reading its status register. It is the simplest way to use a serial port, and the best way to learn exactly what each status flag means.

### What you will learn

- The status register: TXE, TC, RXNE, and the error flags ORE, FE, NE, PE.
- Sending: why TXE is the flag to wait on, and when TC matters instead.
- Receiving: RXNE, and why a byte must be read before the next one arrives.
- What an overrun is, why it happens, and how to detect it.
- The "read SR, then read DR" sequence that clears the error flags.

### Before you start

Lessons 9.1 (the frame) and 9.2 (BRR).

## In simple words

> The USART has a mailbox for each direction. To send, you put a byte in the outgoing mailbox when it is empty. To receive, you take the byte out of the incoming mailbox when the flag says one is there. Polling means walking to the mailbox again and again to look.

On the sending side there are really two places: the mailbox (the data register) and the wire itself (the shift register that puts the bits out). As soon as a byte moves from the mailbox to the wire, the mailbox is free again, so you can drop in the next byte while the first is still going out. That keeps the line busy without gaps.

On the receiving side there is only **one** place. If a second byte finishes arriving before the program has taken the first, the second one has nowhere to go and is lost. The USART sets the ORE (overrun) flag to tell you.

### Words to know

| Word | Meaning |
|---|---|
| TXE | Transmit data register Empty: you may write DR |
| TC | Transmission Complete: nothing waiting, nothing on the wire |
| RXNE | Receive data register Not Empty: a byte is waiting in DR |
| ORE | Overrun: a byte arrived while RXNE was still set; it was lost |
| FE | Framing error: the stop bit was LOW (wrong baud rate, noise, a break) |
| NE | Noise: the three samples of a bit disagreed |
| PE | Parity error (only with parity on) |
| Polling | Reading a flag in a loop until it says what you wait for |

## How it works

### Sending: TXE and TC

```timeline
@caption Two bytes written back to back at 115 200 baud: TXE allows the second write almost at once, TC waits for the wire to go quiet
@scale 0 200
@unit µs
@ticks 0, 87, 174
TX line: 0-87 "'A' on the wire" a, 87-174 "'B' on the wire" a, 174-200 "idle" w
'B' waits in DR (TXE = 0): 1-87 "TXE = 0" b
TC = 0: 0-174 "still sending" w
```

1. The program writes 'A' to DR. It moves at once into the shift register and starts going out. TXE is 1 again almost immediately.
2. The program writes 'B'. It has to wait in DR until 'A' is finished: TXE stays 0 for 87 µs.
3. When 'A' is done, 'B' moves into the shift register; TXE becomes 1, the program could write 'C'.
4. When 'B' is done and nothing is waiting, TC becomes 1: the line is quiet.

So `uart_putc()` waits for **TXE** before writing: that keeps the line 100 % busy. Waiting for TC instead would add a small gap after every character.

You need **TC** when you must know that the last bit has really left: before switching off the USART or its clock, before entering a low-power mode, or before releasing an RS-485 transmitter (lesson 9.7). TC is cleared by reading SR and then writing DR, or by writing 0 to it.

### Receiving: RXNE

When a complete frame has arrived, the USART puts the byte in DR and sets RXNE. Reading DR gives the byte and clears RXNE. That is all `uart_getc()` does, but it must happen in time:

| Baud rate | Time between two bytes sent back to back |
|---|---|
| 9 600 | 1.04 ms |
| 115 200 | 87 µs |
| 921 600 | 11 µs |

At 115 200 baud the program must look at the USART at least every 87 µs while a line is arriving. The echo loop here easily does (it spends most of its time on the echo, which itself takes 87 µs per character). A program that does anything slow between looks, such as a 2 ms calculation or a display update, will lose characters.

### Overrun and the clearing sequence

```flow
@caption Byte 2 completes while byte 1 is still in DR: byte 2 is lost and ORE is set
b1[byte 1 arrives\nRXNE = 1] -> busy[program busy\ndoes not read DR]
busy -> b2[byte 2 completes\nno room: lost, ORE = 1]
b2 -> rd[program reads SR, then DR:\ngets byte 1, ORE and RXNE cleared]
```

ORE, FE, NE and PE are not cleared by writing to SR. They are cleared by a **sequence**: read SR, then read DR. That is exactly what a normal receive does, so the natural code `sr = SR; if (RXNE) c = DR;` clears them, and it can look at the error bits in `sr` on the way. Note that RXNE and ORE both stay set during an overrun: DR still holds the **old** byte, which is why the program counts the overrun and keeps the character.

### Errors that point at a cause

| Flag | Usual cause |
|---|---|
| ORE | the program reads too slowly (use interrupts, lesson 9.4, or DMA) |
| FE | wrong baud rate or frame format, a break, or a disconnected line |
| NE | noise on the line, long or unshielded cables |
| PE | wrong parity setting, or noise (only with PCE = 1) |

## The registers, explained

### USART_SR

```bits
USART_SR
7 TXE = 1 DR empty: you may write
6 TC = 1 transmission complete
5 RXNE = 0 or 1 a byte is waiting in DR
4 IDLE = 0 a whole idle frame after data (lesson 9.4)
3 ORE = 0 overrun
2 NE = 0 noise
1 FE = 0 framing error
0 PE = 0 parity error
```

### USART_DR

| Access | What it does |
|---|---|
| write | puts a byte in the transmit data register (clears TXE) |
| read | takes the received byte (clears RXNE; clears ORE, NE, FE, PE if SR was read just before) |

DR is 9 bits wide (for 9-bit frames); mask with 0xFF for 8-bit data.

## The code

```c
#include <stdint.h>
#include "stm32f1.h"

static void uart_init(void) {
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_USART1EN;
    gpio_cfg(GPIOA, 9, GPIO_AF_PP_2MHZ);             /* TX */
    gpio_cfg(GPIOA, 10, GPIO_IN_PULL);               /* RX, pull-up */
    GPIOA->BSRR = 1u << 10;
    USART1->BRR = 69;                                /* 115 200 baud at 8 MHz */
    USART1->CR1 = USART_CR1_UE | USART_CR1_TE | USART_CR1_RE;
}

static void uart_putc(char c) {                      /* send: wait for TXE, then write DR */
    while (!(USART1->SR & USART_SR_TXE)) { }
    USART1->DR = (uint8_t)c;
}
static void uart_puts(const char *s) { while (*s) uart_putc(*s++); }
static void uart_uint(uint32_t v) { char b[11]; int i = 0; do { b[i++] = '0' + v % 10; v /= 10; } while (v); while (i) uart_putc(b[--i]); }

static uint32_t overruns;                            /* times a character was lost (ORE) */

static int uart_getc(void) {                         /* receive: -1 if nothing has arrived */
    uint32_t sr = USART1->SR;                        /* reading SR first is step 1 of clearing ORE, FE, NE, PE */
    if (!(sr & USART_SR_RXNE)) return -1;
    if (sr & USART_SR_ORE) overruns++;               /* a byte arrived while the last one was still in DR: it is gone */
    return (int)(USART1->DR & 0xFF);                 /* step 2: reading DR clears RXNE (and ORE, FE, NE, PE) */
}

int main(void) {
    uart_init();
    uart_puts("type something and press Enter\r\n");
    uint32_t count = 0;
    for (;;) {
        int c = uart_getc();
        if (c < 0) continue;                         /* nothing yet: the loop is free to do other work here */
        if (c == '\r') {                             /* Enter */
            uart_puts("\r\nyou typed "); uart_uint(count); uart_puts(" characters, "); uart_uint(overruns); uart_puts(" overruns\r\n");
            count = 0; overruns = 0;
        } else if (c != '\n') {
            if (c >= 'a' && c <= 'z') c -= 'a' - 'A';    /* echo it back in capitals */
            uart_putc((char)c);
            count++;
        }
    }
}
```

### Line by line

1. `uart_init()` is lesson 9.1's, with the receiver on (RE) and PA10 as an input with pull-up.
2. `uart_putc()` waits for TXE and writes DR.
3. `uart_getc()` reads SR **once** into `sr`. If RXNE is not set it returns −1 at once: the loop never blocks waiting for input.
4. If ORE is set too, a character was lost: count it. Then read DR: that returns the byte and, because SR was just read, clears ORE as well.
5. The main loop echoes each character in capitals (`c -= 'a' - 'A'`), counts it, and on Enter (`\r`) prints the report and starts again. A `\n` is ignored, so terminals that send `\r\n` work too.

## Try it

[Open in simulator](/simulator/?lesson=stm32-blue-pill-9-3)

### Step by step

1. Build and Run. In the Serial Monitor type `hello` and press Send (it sends the text and an Enter).
2. "HELLO" comes back, then "you typed 5 characters, 0 overruns".
3. Send a long line: all of it comes back, because the echo keeps up with 115 200 baud.

### Experiments

- **Make it slow.** After `uart_putc((char)c);` add `for (volatile int d = 0; d < 2000; d++) { }` (about 2 ms of "work"). Send "hello": only a few letters come back (for example "HEBL"), the Enter is lost too, so no report appears, and the simulator explains the overrun.
- **Wrong baud rate.** Set the Serial Monitor to 57 600 and type: the program receives wrong characters and the simulator notes that USART1 listens at another rate than the monitor sends.
- **Watch the flags.** Open the CPU Registers tab while the program runs: USART1's SR reads 0xC0 (TXE and TC) when nothing is happening. Now replace the loop's `uart_getc()` call with `int c = -1;` so nobody reads DR, and send one character: SR becomes 0xF0. RXNE (0x20) is set and stays, and IDLE (0x10) says the line went quiet after the character (lesson 9.4). Send another: 0xF8, ORE (0x08) has joined them.
- **Wait for TC.** Change `uart_putc()` to wait for TC instead of TXE and send a long line: each character now waits until the previous one has completely left, plus the time for the loop to notice. The gap is only a microsecond or two at 8 MHz, but the USART is no longer kept busy all the time.

## Mistakes the simulator catches

- **Reading too slowly.** What you see: lost characters and "USART1 overrun: a character arrived before the previous one was read from DR (SR.ORE is set): it is lost, as on the chip. Read DR as soon as RXNE is set, or use the RXNE interrupt."
- **RE not set.** What you see: "USART1 received a character but its receiver is off (CR1: UE bit 13 and RE bit 2): the character is lost."
- **Writing DR without waiting for TXE.** The waiting byte is replaced by the new one and lost: on the Serial Monitor, letters go missing from your messages.
- **Baud rates that disagree.** "USART1 listens at ... baud but the Serial Monitor sends at ... baud, so the program receives wrong characters."

## Check yourself

1. What is the difference between TXE and TC?
2. Why does waiting for TXE (not TC) give the fastest sending?
3. At 57 600 baud, how often at least must a polling program look at RXNE while a line arrives?
4. ORE is set. Which byte is in DR: the first one or the one that caused the overrun?
5. How are ORE and FE cleared?
6. A program prints "Received!" after each character and loses characters at 115 200 baud. Why?

### Answers

1. TXE: the data register can take a new byte (the previous one may still be going out). TC: everything has been sent, the wire is idle.
2. Because the next byte can be written while the current one is still on the wire, so there is no gap between characters.
3. Every 10 / 57 600 s = 174 µs.
4. The first one: the byte that arrived during the overrun is the one that was lost.
5. By reading SR and then reading DR.
6. "Received!\r\n" takes 11 characters × 87 µs = 0.95 ms to send; during that time the next characters arrive and overrun.
