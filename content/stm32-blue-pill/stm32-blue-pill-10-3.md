---
id: stm32-blue-pill-10-3
course: stm32-blue-pill
status: published
writer: PinForge team
circuit: mpu PB7 PB6
test: run 5ms; run 30ms; expect serial "before: PWR_MGMT_1 = 0x40  SMPLRT_DIV = 0x00  CONFIG = 0x00  ACCEL_CONFIG = 0x00"; expect serial "after:  PWR_MGMT_1 = 0x00  SMPLRT_DIV = 0x07  CONFIG = 0x03  ACCEL_CONFIG = 0x08"; expect serial "write to 0x50: NACK"
tested: 2026-12-15
seo_title: STM32F103 I2C master transmitter: the SB, ADDR, TXE and BTF events (EV5, EV6, EV8, EV8_2), clearing ADDR, writing device registers and when to send STOP
description: Writing to an I2C device with the STM32F103, event by event. What SB, ADDR, TXE and BTF mean, how each is cleared (read SR1 then write DR, read SR1 then SR2), the reference manual's EV5, EV6, EV8_1, EV8 and EV8_2, writing one register or several in a row, when STOP may be set, NACK handling, and clock stretching by a slow program. Wakes up an MPU-6050 and sets its sample rate and range.
---
# Writing: SB, ADDR, TXE and BTF

## What you will build

A general `i2c_write()` that writes one or more registers of an I2C device, used to configure an MPU-6050: wake it up, set its sample rate and filter in one transfer, and choose the ±4 g range. The program reads the registers before and after:

```text
before: PWR_MGMT_1 = 0x40  SMPLRT_DIV = 0x00  CONFIG = 0x00  ACCEL_CONFIG = 0x00
after:  PWR_MGMT_1 = 0x00  SMPLRT_DIV = 0x07  CONFIG = 0x03  ACCEL_CONFIG = 0x08
write to 0x50: NACK
```

The last line shows the function reporting a device that is not there, instead of hanging.

### What you will learn

- The four status flags of a write: SB, ADDR, TXE and BTF.
- The reference manual's event names EV5, EV6, EV8_1, EV8 and EV8_2, and what to do at each.
- The two odd clearing sequences: SB and ADDR.
- Writing several registers in one transfer.
- When STOP may be set, and what happens if the program is slow.

### Before you start

Lessons 10.1 and 10.2.

## In simple words

> The I2C block does the bit-by-bit work, and stops to wait for you at each step: "START is done, give me the address", "the device answered, go on", "I can take the next byte", "everything is out, what now?". Each of those moments is a flag in SR1.

Writing to a device is always the same shape: START, the device's address with "write", the register number, the data bytes, STOP. Most devices store the first data byte in that register and the next ones in the registers after it, so a single transfer can fill several registers in a row.

### Words to know

| Word | Meaning |
|---|---|
| SB | Start Bit (SR1 bit 0): the START condition has been made |
| ADDR | Address sent (SR1 bit 1): the device ACKed its address |
| TXE | Data register empty (SR1 bit 7): write the next byte |
| BTF | Byte Transfer Finished (SR1 bit 2): the shift register **and** DR are empty |
| AF | Acknowledge Failure (SR1 bit 10): a NACK |
| EVx | The reference manual's name for each moment the software must act |

## How it works

### The events of a write

```flow
@caption Master transmitter (RM0008 figure 273): the program acts at each event
s[START = 1] -> ev5[EV5: SB = 1\nwrite the address to DR]
ev5 -> ev6[EV6: ADDR = 1\nread SR1 then SR2]
ev6 -> ev81[EV8_1: TXE = 1\nwrite the register number]
ev81 -> ev8[EV8: TXE = 1\nwrite the next data byte]
ev8 -> ev8
ev8 -> ev82[EV8_2: TXE = 1 and BTF = 1\nset STOP]
```

| Event | Flags | What it means | The program |
|---|---|---|---|
| EV5 | SB = 1 | START is on the bus | write the address byte to DR (clears SB, after the SR1 read that saw it) |
| EV6 | ADDR = 1 | the device ACKed | read SR1, then SR2: ADDR is cleared |
| EV8_1 | TXE = 1, shift register empty | ready for the first byte | write DR |
| EV8 | TXE = 1 | DR is free, a byte is still going out | write the next byte |
| EV8_2 | TXE = 1, BTF = 1 | the last byte is out and ACKed | set STOP |

### The two odd clearing sequences

Most flags are cleared by writing 0. These two are not:

- **SB** is cleared by reading SR1 (which the `while` loop already did) and then **writing DR**. Writing the address does it.
- **ADDR** is cleared by reading SR1 and then **reading SR2**. The value of SR2 is not needed, hence `(void)I2C1->SR2;`. Until ADDR is cleared, the I2C block holds SCL low and nothing moves.

Both sequences are why the order of register accesses matters in I2C code, and why a debugger that reads SR1 and SR2 behind your back can change what the program sees.

### TXE and BTF on the wire

```timeline
@caption Writing the register number and two data bytes: TXE asks for the next byte while the current one is still going out; BTF only comes when nothing is left
@scale 0 300
@unit µs
@ticks 0, 90, 180, 270
bus: 0-90 "0x19 + ACK" a, 90-180 "0x07 + ACK" a, 180-270 "0x03 + ACK" a, 270-300 "STOP" w
TXE = 1 (write DR): 0-2 "" b, 90-92 "" b, 180-270 "nothing more to write" b
BTF = 1: 270-300 "EV8_2: set STOP" w
```

TXE behaves like the USART's (lesson 9.3): one byte can wait in DR while another is shifted out, so the bus never pauses between bytes. BTF means more: **both** the shift register and DR are empty, and the last byte has been acknowledged.

### When may STOP be set?

Only at EV8_2 (or at least when TXE = 1). If STOP is set while a byte is still waiting in DR, the STOP is sent after the byte being shifted now, and the waiting one may never go out. Waiting for BTF is the safe rule.

### A slow program is not a problem

If the program is late writing the next byte, the I2C block does not send garbage: once the shift register and DR are both empty (BTF = 1), it **holds SCL low** until DR is written. The devices just wait. That is clock stretching by the master, and it is why I2C code can be interrupted at almost any point without breaking the transfer. (The USART has no such brake: on its receive side, a late read loses data, lesson 9.3.)

### NACK

If nobody answers the address (or a device refuses a byte), AF (SR1 bit 10) is set instead of ADDR (or BTF). The program clears AF by writing 0, sets STOP, and reports the failure. Waiting for ADDR alone would hang for ever: always wait for "ADDR or AF".

## The registers, explained

### I2C_SR1 (the bits of a write)

```bits
I2C_SR1
10 AF = 0 NACK received
7 TXE = 1 data register empty
6 RXNE = 0 data register not empty (reads, lesson 10.4)
2 BTF = 0 byte transfer finished
1 ADDR = 0 address sent and ACKed
0 SB = 0 START generated
```

### I2C_SR2

| Bit | Name | Meaning |
|---|---|---|
| 2 | TRA | 1 = transmitter (after a write address), 0 = receiver |
| 1 | BUSY | a transfer is in progress on the bus |
| 0 | MSL | 1 = master mode (after START, until STOP) |

### The MPU-6050 registers written here

| Register | Address | Written | Meaning |
|---|---|---|---|
| PWR_MGMT_1 | 0x6B | 0x00 | SLEEP = 0: wake up (it starts asleep, 0x40) |
| SMPLRT_DIV | 0x19 | 0x07 | sample rate = gyro output rate / (1 + 7) = 1 kHz / 8 = 125 Hz |
| CONFIG | 0x1A | 0x03 | digital low-pass filter on (DLPF_CFG = 3): about 44 Hz bandwidth; the gyro output rate becomes 1 kHz |
| ACCEL_CONFIG | 0x1C | 0x08 | AFS_SEL = 1: ±4 g |

0x19 and 0x1A are next to each other, so one transfer writes both.

## The code

```c
#include <stdint.h>
#include "stm32f1.h"

static void uart_init(void) {
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_USART1EN;
    gpio_cfg(GPIOA, 9, GPIO_AF_PP_2MHZ);
    USART1->BRR = 69; USART1->CR1 = USART_CR1_UE | USART_CR1_TE;
}
static void uart_putc(char c) { while (!(USART1->SR & USART_SR_TXE)) { } USART1->DR = (uint8_t)c; }
static void uart_puts(const char *s) { while (*s) uart_putc(*s++); }
static void uart_hex8(uint32_t v) { uart_puts("0x"); uart_putc("0123456789ABCDEF"[(v >> 4) & 15]); uart_putc("0123456789ABCDEF"[v & 15]); }

static void i2c1_init(void) {                        /* lesson 10.2: 100 kHz with PCLK1 = 8 MHz */
    RCC->APB2ENR |= RCC_APB2ENR_IOPBEN;
    RCC->APB1ENR |= RCC_APB1ENR_I2C1EN;
    gpio_cfg(GPIOB, 6, GPIO_AF_OD_2MHZ);
    gpio_cfg(GPIOB, 7, GPIO_AF_OD_2MHZ);
    I2C1->CR2 = 8; I2C1->CCR = 40; I2C1->TRISE = 9;
    I2C1->CR1 = I2C_CR1_PE;
}

/* Master transmitter (RM0008 26.3.3, figure 273): write n bytes to the device's registers, starting at reg.
   Returns 0, or -1 if the device did not answer. */
static int i2c_write(uint8_t addr7, uint8_t reg, const uint8_t *data, int n) {
    I2C1->CR1 |= I2C_CR1_START;
    while (!(I2C1->SR1 & I2C_SR1_SB)) { }            /* EV5: START done. Reading SR1 here + writing DR clears SB */
    I2C1->DR = (uint8_t)(addr7 << 1);                /* the address, R/W = 0 */
    while (!(I2C1->SR1 & (I2C_SR1_ADDR | I2C_SR1_AF))) { }
    if (I2C1->SR1 & I2C_SR1_AF) {                    /* NACK: nobody at that address */
        I2C1->SR1 = ~I2C_SR1_AF;
        I2C1->CR1 |= I2C_CR1_STOP;
        return -1;
    }
    (void)I2C1->SR2;                                 /* EV6: SR1 was read just above, SR2 now: ADDR is cleared */
    I2C1->DR = reg;                                  /* EV8_1: DR and the shift register are empty: the register number */
    for (int i = 0; i < n; i++) {
        while (!(I2C1->SR1 & I2C_SR1_TXE)) { }       /* EV8: DR is free while the previous byte is still going out */
        I2C1->DR = data[i];
    }
    while (!(I2C1->SR1 & I2C_SR1_BTF)) { }           /* EV8_2: the last byte has gone out and was ACKed, nothing waits */
    I2C1->CR1 |= I2C_CR1_STOP;                       /* STOP: clears TXE and BTF */
    while (I2C1->SR2 & I2C_SR2_BUSY) { }
    return 0;
}

static uint8_t i2c_read_reg(uint8_t addr7, uint8_t reg) {   /* one-byte read: lesson 10.4 */
    I2C1->CR1 |= I2C_CR1_START;
    while (!(I2C1->SR1 & I2C_SR1_SB)) { }
    I2C1->DR = (uint8_t)(addr7 << 1);
    while (!(I2C1->SR1 & I2C_SR1_ADDR)) { }
    (void)I2C1->SR2;
    I2C1->DR = reg;
    while (!(I2C1->SR1 & I2C_SR1_BTF)) { }
    I2C1->CR1 |= I2C_CR1_START;
    while (!(I2C1->SR1 & I2C_SR1_SB)) { }
    I2C1->DR = (uint8_t)((addr7 << 1) | 1);
    while (!(I2C1->SR1 & I2C_SR1_ADDR)) { }
    I2C1->CR1 &= ~I2C_CR1_ACK;
    (void)I2C1->SR2;
    I2C1->CR1 |= I2C_CR1_STOP;
    while (!(I2C1->SR1 & I2C_SR1_RXNE)) { }
    uint8_t v = (uint8_t)I2C1->DR;
    while (I2C1->SR2 & I2C_SR2_BUSY) { }
    return v;
}

#define MPU 0x68
static void show(const char *name, uint8_t reg) {
    uart_puts(name); uart_puts(" = "); uart_hex8(i2c_read_reg(MPU, reg)); uart_puts("  ");
}

int main(void) {
    uart_init();
    i2c1_init();
    uart_puts("before: "); show("PWR_MGMT_1", 0x6B); show("SMPLRT_DIV", 0x19); show("CONFIG", 0x1A); show("ACCEL_CONFIG", 0x1C); uart_puts("\r\n");

    uint8_t wake = 0x00;                             /* SLEEP = 0: wake up, internal 8 MHz oscillator */
    i2c_write(MPU, 0x6B, &wake, 1);                  /* one register */
    static const uint8_t rate[] = { 0x07, 0x03 };    /* SMPLRT_DIV = 7, CONFIG = 3 (44 Hz filter): two registers in a row */
    i2c_write(MPU, 0x19, rate, 2);
    uint8_t range = 0x08;                            /* AFS_SEL = 1: +-4 g */
    i2c_write(MPU, 0x1C, &range, 1);

    uart_puts("after:  "); show("PWR_MGMT_1", 0x6B); show("SMPLRT_DIV", 0x19); show("CONFIG", 0x1A); show("ACCEL_CONFIG", 0x1C); uart_puts("\r\n");
    uart_puts(i2c_write(0x50, 0x00, &wake, 1) ? "write to 0x50: NACK\r\n" : "write to 0x50: ACK\r\n");
    for (;;) { }
}
```

### Line by line

1. `i2c_write()` makes a START and waits for SB (EV5), then writes the address with R/W = 0.
2. It waits for **ADDR or AF**. On AF it clears the flag, sends STOP and returns −1.
3. Reading SR2 clears ADDR (EV6). DR is now writable: the register number goes in (EV8_1).
4. Each data byte waits for TXE (EV8). For one data byte the loop runs once.
5. After the last byte, the function waits for BTF (EV8_2) and sets STOP, then waits until BUSY clears.
6. `i2c_read_reg()` reads one register (lesson 10.4 explains its reading half).
7. `main` prints four registers, writes them (one, then two in a row, then one), and prints them again. Finally it tries a write to 0x50, where nothing answers.

## Try it

[Open in simulator](/simulator/?lesson=stm32-blue-pill-10-3)

### Step by step

1. Build and Run: the "before" and "after" lines show the four registers changed.
2. In the Logic Analyzer, find the transfer that writes 0x19: START, 0xD0, 0x19, 0x07, 0x03, STOP, with no gap between the bytes.
3. Change the range to ±8 g (0x10) and check ACCEL_CONFIG.

### Experiments

- **Forget SR2.** Delete `(void)I2C1->SR2;` in `i2c_write()`: ADDR is never cleared, the I2C block keeps SCL low, and the program waits for TXE for ever after the "before" line.
- **STOP too early.** Replace the BTF wait and STOP with only `I2C1->CR1 |= I2C_CR1_STOP;` right after the loop: the simulator warns that STOP was set while a byte was still waiting in DR.
- **Slow down.** Put a 1 ms delay between the data bytes: the Logic Analyzer shows a pause between the bytes, and the write still works.
- **Write more.** Write the 6 registers 0x19 to 0x1E in one transfer; read them back.

## Mistakes the simulator catches

- **STOP set while a byte waits in DR.** What you see: "I2C1: STOP was set while a byte was still waiting in DR (TxE = 0). The stop comes after the byte being sent now (RM0008 26.6.1), so the waiting byte may never go out: set STOP only when TxE = 1 or BTF = 1 (EV8_2, RM0008 26.3.3)."
- **ADDR never cleared.** The program stops at the first write: the address byte was ACKed, but nothing follows it on the bus, and the program waits for TXE for ever.
- **Waiting only for ADDR.** With a missing device the program hangs instead of reporting it. Wait for ADDR or AF.
- **A device that is asleep.** The MPU-6050 accepts writes while asleep, but its sensor data stays 0 until PWR_MGMT_1 is written: the next lessons always wake it first.

## Check yourself

1. Which flag says "the device answered its address", and how is it cleared?
2. How is SB cleared, and why does writing the address do it?
3. What is the difference between TXE and BTF?
4. Why should STOP be set at BTF and not right after the last write to DR?
5. What does the I2C block do if the program takes 10 ms to provide the next byte?
6. How many bytes travel on the bus to write 0x07 and 0x03 into registers 0x19 and 0x1A in one transfer?

### Answers

1. ADDR; by reading SR1 and then SR2.
2. By reading SR1 (the wait loop did) and then writing DR; the address byte is that write.
3. TXE: DR can take a byte (one may still be shifting out). BTF: both DR and the shift register are empty and the last byte was ACKed.
4. A STOP set while a byte still waits in DR comes after the byte being sent now; the waiting byte may be lost.
5. It holds SCL low (stretching) until DR is written; the transfer pauses and then goes on.
6. Four: the address byte, the register number 0x19, 0x07 and 0x03 (plus START and STOP).
