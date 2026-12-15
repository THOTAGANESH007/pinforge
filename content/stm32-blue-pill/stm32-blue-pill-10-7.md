---
id: stm32-blue-pill-10-7
course: stm32-blue-pill
status: published
writer: PinForge team
circuit: rtc PB7 PB6
test: run 5ms; run 50ms; expect serial "no valid record (a new EEPROM reads 0xFF): starting from 0\r\nboot 1 (saved in"; reset; mark; run 50ms; expect serial "boot 2 (saved in"; reset; mark; run 50ms; expect serial "boot 3 (saved in"
tested: 2026-12-15
seo_title: STM32 Blue Pill lab: an I2C EEPROM boot counter with the AT24C32 on a DS3231 module: 2-byte addresses, page writes, ACK polling and a checked record
description: Lab for Module 10. Count how many times the Blue Pill has started, in the AT24C32 EEPROM of a DS3231 clock module at 0x57: read an 8-byte record with a 2-byte memory address, check it against its inverse, increment, write it back in one page write, and wait for the EEPROM's internal write cycle with ACK polling. The count survives resets and power cycles.
---
# Lab: EEPROM boot counter

## What you will build

A program that remembers how many times it has been started, even with the power off. Each start it reads a counter from an I2C EEPROM, adds one, and writes it back:

```text
no valid record (a new EEPROM reads 0xFF): starting from 0
boot 1 (saved in 6 ms, 45 address polls)
boot 2 (saved in 6 ms, 45 address polls)
boot 3 (saved in 6 ms, 45 address polls)
```

The EEPROM is the AT24C32 that sits on most DS3231 clock modules, at address 0x57. Products use exactly this to keep settings, calibration values, serial numbers and error logs.

### What you will learn

- How an I2C EEPROM is addressed: device address, then a 2-byte memory address.
- Page writes, and why a write must not cross a 32-byte page boundary.
- The internal write cycle, and ACK polling to know when it is over.
- How to store a value so that an empty or damaged record is recognised.
- How many times an EEPROM can be written, and what that means for a counter.

### Before you start

Lessons 10.3 (writing), 10.4 (reading N bytes) and 10.5 (time-outs).

## In simple words

> An EEPROM is a small notebook that keeps its pages without power. To write in it you say which page and line, then dictate the words; then the notebook needs a few milliseconds of quiet to burn them in, during which it does not answer. To read, you say where to start and then listen.

The AT24C32 holds 4 096 bytes. Unlike the sensors so far, its "register number" is a 12-bit memory address, sent as two bytes. After a write, the chip copies the bytes into its non-volatile cells; while it does that (up to 10 ms by its data sheet), it ignores its own address. The program uses that: it keeps calling the address, and the first ACK says the write is finished. That is ACK polling.

### Words to know

| Word | Meaning |
|---|---|
| EEPROM | Electrically Erasable Programmable Read-Only Memory: keeps data without power |
| Memory address | Which byte inside the EEPROM: 0x000 to 0xFFF for 4 KB |
| Page | A block of 32 bytes (on the AT24C32) that one write can fill |
| Write cycle (tWR) | The time the chip needs after a STOP to store the bytes |
| ACK polling | Sending the address until the chip ACKs again |
| Endurance | How many times a byte can be written: about a million for the AT24C32 |

## How it works

### Writing: one page at a time

```flow
@caption A page write of 8 bytes at memory address 0x000, then ACK polling
s[START, 0x57 + W] -> ah[address high: 0x00]
ah -> al[address low: 0x00]
al -> d[8 data bytes]
d -> p[STOP: the write cycle starts]
p -> poll{START, 0x57 + W:\nACK?}
poll -> p2[NACK: STOP, try again]
p2 -> poll
poll -> done[ACK: STOP, written]
```

The bytes go into a 32-byte page buffer inside the chip; the STOP starts the write cycle. A write that runs past the end of a page **wraps around** to the start of the same page and overwrites it: writing 8 bytes at 0x01C (28) would put the last 4 at 0x000 to 0x003. Keep each write inside one page, or split it. This record starts at 0x000 and is 8 bytes long: inside page 0.

### ACK polling

```timeline
@caption After the STOP, the EEPROM ignores its address for its write cycle (5 ms in the simulator, up to 10 ms by the data sheet); each poll takes about 0.11 ms
@scale 0 7
@unit ms
@ticks 0, 1, 2, 3, 4, 5, 6
bus: 0-1 "page write: 11 bytes" a, 1-6 "polls: NACK, NACK, NACK ..." w, 6-6.2 "ACK" b
EEPROM: 1-6 "write cycle: deaf" w, 6-7 "ready" b
```

Waiting a fixed 10 ms after every write would also work, but polling finishes as soon as the chip is ready, and it proves the chip is there. The program limits the polling to 20 ms, so a missing or broken chip is reported instead of hanging.

### Reading: the address, then as many bytes as you like

A read writes the two address bytes (without data and without STOP), then makes a repeated START and reads. The internal pointer moves on after each byte, so one transfer can read the whole chip. The 8-byte read uses lesson 10.4's N-byte ending.

### A record you can trust

A new EEPROM reads 0xFF everywhere, and a write interrupted by a power cut can leave half a record. So the program stores the counter **and its bitwise inverse**:

| Bytes | Content | For count = 3 |
|---|---|---|
| 0 to 3 | count, low byte first | 03 00 00 00 |
| 4 to 7 | ~count | FC FF FF FF |

On reading, `count == ~check` must hold. A blank chip (all 0xFF) fails the test, and so does most damage. Bigger systems use a CRC (lesson 14.4) and two copies written alternately, so that one good copy always survives a power cut.

### How long will it last?

The AT24C32 is specified for about a million write cycles per byte. A boot counter that is written once per start will outlive the product. A value written every second would wear the same bytes out in about 12 days. For frequently changing data, spread the writes over many addresses (wear levelling), or write only when the value has really changed.

## The registers, explained

The I2C registers are those of lessons 10.3 to 10.5. The new part is the EEPROM's own protocol:

### The AT24C32's address bytes

```bits
memory address (2 bytes, high first)
15:12 unused = 0000 ignored by a 4 KB chip
11:5 page = 0000000 page 0 of 128
4:0 byte in page = 00000 byte 0 of 32
```

| Transfer | Bytes on the bus |
|---|---|
| Write 8 bytes at 0x000 | S, AE (0x57 + W), 00, 00, 8 data bytes, P |
| Read 8 bytes at 0x000 | S, AE, 00, 00, Sr, AF (0x57 + R), 8 data bytes (the last NACKed), P |
| Poll | S, AE, then ACK (ready) or NACK (busy), P |

## The code

```c
#include <stdint.h>
#include "stm32f1.h"

static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }

static void uart_putc(char c) { while (!(USART1->SR & USART_SR_TXE)) { } USART1->DR = (uint8_t)c; }
static void uart_puts(const char *s) { while (*s) uart_putc(*s++); }
static void uart_uint(uint32_t v) { char b[11]; int i = 0; do { b[i++] = '0' + v % 10; v /= 10; } while (v); while (i) uart_putc(b[--i]); }

static void i2c1_init(void) {                        /* lessons 10.2 and 10.5: 100 kHz at PCLK1 = 8 MHz */
    gpio_cfg(GPIOB, 6, GPIO_AF_OD_2MHZ);
    gpio_cfg(GPIOB, 7, GPIO_AF_OD_2MHZ);
    I2C1->CR1 = I2C_CR1_SWRST; I2C1->CR1 = 0;
    I2C1->CR2 = 8; I2C1->CCR = 40; I2C1->TRISE = 9;
    I2C1->CR1 = I2C_CR1_PE;
}

static int wait_sr1(uint32_t bits) {                 /* lesson 10.5: 0 = flag seen, -1 = NACK (cleaned up), -2 = time-out */
    uint32_t t0 = ms;
    for (;;) {
        uint32_t sr1 = I2C1->SR1;
        if (sr1 & I2C_SR1_AF) { I2C1->SR1 = ~I2C_SR1_AF; I2C1->CR1 |= I2C_CR1_STOP; return -1; }
        if (sr1 & bits) return 0;
        if (ms - t0 > 20) return -2;
    }
}
static void wait_idle(void) { uint32_t t0 = ms; while ((I2C1->SR2 & I2C_SR2_BUSY) && ms - t0 < 20) { } }

/* ---- the AT24C32: 4 KB, 2-byte memory addresses, 32-byte pages, a write cycle of up to 10 ms ---- */
#define EE 0x57                                      /* the EEPROM on DS3231 modules (A0-A2 pulled high) */

static int ee_start(uint16_t mem) {                  /* START, device + W, the two address bytes */
    I2C1->CR1 |= I2C_CR1_START;
    if (wait_sr1(I2C_SR1_SB)) return -2;
    I2C1->DR = EE << 1;
    int r = wait_sr1(I2C_SR1_ADDR); if (r) return r;
    (void)I2C1->SR2;
    I2C1->DR = (uint8_t)(mem >> 8);                  /* high byte first: 0x000 to 0xFFF */
    if ((r = wait_sr1(I2C_SR1_TXE))) return r;
    I2C1->DR = (uint8_t)mem;
    return wait_sr1(I2C_SR1_TXE);
}

static int ee_write(uint16_t mem, const uint8_t *d, int n) {   /* n bytes inside ONE 32-byte page */
    int r = ee_start(mem); if (r) return r;
    for (int i = 0; i < n; i++) {
        if ((r = wait_sr1(I2C_SR1_TXE))) return r;
        I2C1->DR = d[i];
    }
    if ((r = wait_sr1(I2C_SR1_BTF))) return r;
    I2C1->CR1 |= I2C_CR1_STOP;                       /* the STOP starts the EEPROM's internal write cycle */
    wait_idle();
    return 0;
}

static int ee_ready(uint32_t *polls) {               /* ACK polling: the EEPROM NACKs its address until the write is done */
    uint32_t t0 = ms;
    for (*polls = 1; ms - t0 < 20; (*polls)++) {
        I2C1->CR1 |= I2C_CR1_START;
        if (wait_sr1(I2C_SR1_SB)) return -2;
        I2C1->DR = EE << 1;
        int r = wait_sr1(I2C_SR1_ADDR);
        if (r == 0) { (void)I2C1->SR2; I2C1->CR1 |= I2C_CR1_STOP; wait_idle(); return 0; }   /* ACK: ready */
        wait_idle();                                 /* NACK (STOP already sent by wait_sr1): try again */
    }
    return -2;
}

static int ee_read(uint16_t mem, uint8_t *d, int n) {   /* n >= 3: lesson 10.4's N-byte ending */
    int r = ee_start(mem); if (r) return r;
    if ((r = wait_sr1(I2C_SR1_BTF))) return r;
    I2C1->CR1 |= I2C_CR1_START;                      /* repeated START, then read */
    if (wait_sr1(I2C_SR1_SB)) return -2;
    I2C1->DR = (EE << 1) | 1;
    if ((r = wait_sr1(I2C_SR1_ADDR))) return r;
    I2C1->CR1 |= I2C_CR1_ACK;
    (void)I2C1->SR2;
    int i = 0;
    while (n - i > 3) { if (wait_sr1(I2C_SR1_RXNE)) return -2; d[i++] = (uint8_t)I2C1->DR; }
    if (wait_sr1(I2C_SR1_BTF)) return -2;
    I2C1->CR1 &= ~I2C_CR1_ACK;
    d[i++] = (uint8_t)I2C1->DR;
    if (wait_sr1(I2C_SR1_BTF)) return -2;
    I2C1->CR1 |= I2C_CR1_STOP;
    d[i++] = (uint8_t)I2C1->DR;
    d[i++] = (uint8_t)I2C1->DR;
    wait_idle();
    return 0;
}

int main(void) {
    SysTick_Config(8000000 / 1000);
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_IOPBEN | RCC_APB2ENR_USART1EN;
    RCC->APB1ENR |= RCC_APB1ENR_I2C1EN;
    gpio_cfg(GPIOA, 9, GPIO_AF_PP_2MHZ);
    USART1->BRR = 69; USART1->CR1 = USART_CR1_UE | USART_CR1_TE;
    i2c1_init();

    /* the record at EEPROM address 0: the count (4 bytes) and its bitwise inverse (4 bytes), to spot an empty or damaged record */
    uint8_t rec[8];
    if (ee_read(0x000, rec, 8)) { uart_puts("EEPROM not answering\r\n"); for (;;) { } }
    uint32_t count = rec[0] | rec[1] << 8 | rec[2] << 16 | (uint32_t)rec[3] << 24;
    uint32_t check = rec[4] | rec[5] << 8 | rec[6] << 16 | (uint32_t)rec[7] << 24;
    if (count != ~check) { uart_puts("no valid record (a new EEPROM reads 0xFF): starting from 0\r\n"); count = 0; }

    count++;
    for (int i = 0; i < 4; i++) { rec[i] = (uint8_t)(count >> (8 * i)); rec[4 + i] = (uint8_t)(~count >> (8 * i)); }
    uint32_t t0 = ms, polls;
    if (ee_write(0x000, rec, 8) || ee_ready(&polls)) { uart_puts("write failed\r\n"); for (;;) { } }
    uint32_t took = ms - t0;

    uart_puts("boot "); uart_uint(count);
    uart_puts(" (saved in "); uart_uint(took); uart_puts(" ms, "); uart_uint(polls); uart_puts(" address polls)\r\n");
    for (;;) { }
}
```

### Line by line

1. `wait_sr1()` is lesson 10.5's wait with a 20 ms limit; on AF it clears the flag and sends STOP itself.
2. `ee_start()` makes a START, sends 0x57 + W, and the two memory address bytes.
3. `ee_write()` adds the data bytes, waits for BTF and sends the STOP that starts the write cycle.
4. `ee_ready()` polls: START and the address, until ADDR (ACK) instead of AF (NACK); it counts the polls.
5. `ee_read()` sends the address with `ee_start()`, makes a repeated START, and reads n bytes with lesson 10.4's ending.
6. `main` reads the 8-byte record, checks count against its inverse, increments, writes, polls, and prints the count, the time and the number of polls.

## Try it

[Open in simulator](/simulator/?lesson=stm32-blue-pill-10-7)

### Step by step

1. Build and Run: "boot 1".
2. Stop and Run again: "boot 2". The DS3231 module keeps its EEPROM contents between runs, as the real chip keeps them without power.
3. Run a few more times and watch the count grow.

### Experiments

- **Cross a page.** Store the record at 0x01C instead of 0x000 and read back all 32 bytes of page 0: the last 4 bytes of the record have landed at 0x000 to 0x003.
- **No polling.** Remove `ee_ready()` and write a second record right after the first: the second write gets a NACK on its address, because the chip is still busy.
- **A fixed delay instead.** Replace the polling with a 10 ms wait and compare the times.
- **Damage the record.** Write a wrong `~count` once: the next start reports no valid record and starts from 0 again.
- **Spread the wear.** Keep 32 records in a row and each time write the next one, with a sequence number; at start-up, take the record with the highest valid number.

## Mistakes the simulator catches

- **A missing write cycle wait.** The next transfer's address gets a NACK: with `wait_sr1()` that is reported, without it the program waits for ADDR for ever.
- **One address byte instead of two.** The chip takes the first data byte as the low address byte: the data lands at the wrong place and is one byte short.
- **The last byte of a read ACKed.** The simulator warns that the last byte before the STOP was acknowledged (lesson 10.4).
- **The wrong device address.** 0x50 instead of 0x57: "EEPROM not answering". Scan the bus (lesson 10.6) to see where the chip really is.

## Check yourself

1. How many address bytes does the AT24C32 need, and why?
2. What happens if 10 bytes are written starting at memory address 0x01A?
3. How does ACK polling know that the write cycle is over?
4. Why store the inverse of the counter?
5. Is it safe to save a sensor reading into the same EEPROM bytes every second for years?
6. The program prints "boot 1" every time. Name two possible reasons.

### Answers

1. Two: 4 096 bytes need 12 address bits, more than one byte holds.
2. 0x01A to 0x01F take the first 6 bytes; the write wraps within the page, so the last 4 go to 0x000 to 0x003.
3. The chip does not acknowledge its address during the write cycle; the first ACK means it is finished.
4. So that a blank (all 0xFF) or damaged record is recognised instead of being taken as a huge count.
5. No: about a million writes is about 12 days at one per second. Spread the writes, or write less often.
6. The write fails or never reaches the chip (wrong address, no STOP); or the record check fails every time (for example, the inverse is computed or stored wrongly), so the program starts from 0.
