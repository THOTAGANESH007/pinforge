---
id: stm32-blue-pill-10-4
course: stm32-blue-pill
status: published
writer: PinForge team
circuit: mpu PB7 PB6
test: mpu ax 0.5; mpu az 1; run 5ms; run 120ms; expect serial "1 byte, WHO_AM_I: 0x68"; expect serial "2 bytes, temperature: 25.0 C"; expect serial "6 bytes, acceleration: x 0.50 y 0.00 z 1.00 g"
tested: 2026-12-15
seo_title: STM32F103 I2C master receiver: reading one byte, two bytes (POS) and N bytes, ACK and NACK timing, RXNE and BTF, and the STOP at the right moment
description: Reading from an I2C device with the STM32F103 is the hard part of its I2C block. Why the NACK must be decided before the last byte arrives, the three cases the reference manual describes (one byte; two bytes with POS; three or more with BTF), why STOP is set before the last bytes are read, and a general i2c_read() that reads an MPU-6050's identity, temperature and acceleration.
---
# Reading one, two or more bytes

## What you will build

One function, `i2c_read()`, that reads any number of bytes from a device's registers, used three ways on an MPU-6050:

```text
1 byte, WHO_AM_I: 0x68
2 bytes, temperature: 25.0 C
6 bytes, acceleration: x 0.50 y 0.00 z 1.00 g
```

The three lengths are not chosen at random: the STM32F103's I2C block needs a different ending for one byte, two bytes, and three or more. This lesson explains why, and gets all three right.

### What you will learn

- Why the master's last ACK/NACK decision must be made early.
- The ACK and POS bits, and RXNE and BTF during a read.
- The three endings the reference manual describes, step by step.
- Why STOP is set **before** the last bytes are read.
- How to turn the MPU-6050's raw bytes into degrees and g.

### Before you start

Lesson 10.3 (the write events). This is the most detailed lesson of the module: take it slowly.

## In simple words

> When the master reads, the device keeps sending as long as the master says "yes, more" (ACK) after each byte. To stop it, the master must answer the last byte with "no, enough" (NACK) and then make a STOP. The trouble is timing: the I2C block decides ACK or NACK while the byte is still arriving, so the program must have changed its mind **before** that byte comes in.

The STM32F103 makes this tight because it receives eagerly: as soon as you take a byte out of DR, it starts receiving the next one into its shift register, and as soon as you clear ADDR, the first byte starts. So "the last byte" may already be on its way when you think you are reading the one before. The three cases below are the reference manual's recipes for setting ACK and STOP at exactly the right moments.

### Words to know

| Word | Meaning |
|---|---|
| ACK (CR1 bit 10) | 1: the master ACKs received bytes; 0: it NACKs the next one |
| POS (CR1 bit 11) | 1: ACK = 0 applies to the byte **after** the one being received |
| RXNE (SR1 bit 6) | a received byte waits in DR |
| BTF (SR1 bit 2) | DR is full **and** another byte is complete in the shift register; SCL held low |
| EV7 | RXNE = 1: read DR |
| EV7_1 | the moment to clear ACK and set STOP, so the last byte gets a NACK |

## How it works

### The common part

Every read in this course begins the same way: write the register number (lesson 10.3), then a repeated START with the address and R/W = 1, then wait for ADDR. ADDR = 1 means the device is ready to send. The I2C block holds SCL low until ADDR is cleared, so up to that point nothing is received. What happens next depends on how many bytes are wanted.

### One byte

```flow
@caption One byte: the NACK and the STOP are decided before the byte even starts
a[ADDR = 1] -> b[ACK = 0]
b -> c[clear ADDR\n(read SR2): the byte starts]
c -> d[STOP = 1]
d -> e[wait RXNE, read DR]
```

The only byte must get a NACK, so ACK is cleared **before** ADDR. STOP is set right after clearing ADDR; the I2C block sends it after the byte. The application note AN2824 recommends disabling interrupts between clearing ADDR and setting STOP: an interrupt there could delay the STOP until the device has already started a second byte.

### Two bytes: POS

```flow
@caption Two bytes: POS moves the NACK to the second byte; BTF says both have arrived
a[ADDR = 1] -> b[ACK = 0, POS = 1]
b -> c[clear ADDR]
c -> d[wait BTF:\nbyte 1 in DR, byte 2 in the shift register]
d -> e[STOP = 1]
e -> f[read DR twice]
```

With two bytes there is no moment to clear ACK between them: by the time byte 1 is in DR, byte 2 is already arriving. POS solves it: with POS = 1, ACK = 0 means "NACK the **next** byte", so byte 1 gets its ACK and byte 2 the NACK. BTF tells the program that both have arrived; SCL is now held low, so STOP can be set calmly, then DR is read twice.

### Three or more bytes

```timeline
@caption A 6-byte read: read normally until 3 are left, then wait for BTF twice. At each BTF the bus pauses (SCL held low) until the program reads DR
@scale 0 560
@unit µs
@ticks 0, 90, 180, 270, 360, 450, 540
bus: 0-90 "byte 1, ACK" a, 90-180 "byte 2, ACK" a, 180-270 "byte 3, ACK" a, 270-360 "byte 4, ACK" a, 360-450 "byte 5, ACK" a, 452-542 "byte 6, NACK" b, 542-560 "STOP" w
program: 90-92 "read 1" w, 180-182 "read 2" w, 270-272 "read 3" w, 450-452 "BTF: ACK = 0, read 4" b, 542-546 "BTF: STOP, read 5, read 6" b
```

1. ACK = 1, clear ADDR: the bytes start arriving, each one ACKed.
2. While more than 3 remain: wait for RXNE, read DR (EV7).
3. With 3 left: wait for **BTF** (byte N−2 in DR, N−1 in the shift register, SCL held low). Clear ACK: byte N has not started yet, so it will get the NACK. Read N−2: that frees the shift register and byte N starts.
4. Wait for **BTF** again (N−1 in DR, N in the shift register). Set STOP, read N−1 and N.

Waiting for BTF instead of RXNE at the end is what makes this robust: while BTF = 1 the bus is frozen, so the program can take its time to set ACK and STOP.

### What goes wrong otherwise

If the master ACKs the last byte, the device assumes another byte is wanted and starts sending it. If its first bit is 0, the device is holding SDA low when the master tries to make the STOP, which needs SDA to rise: the STOP fails, and the bus can stay stuck (lesson 10.5 shows how to free it). The simulator warns as soon as a last byte is ACKed.

### The MPU-6050's numbers

The MPU-6050 sends each 16-bit value high byte first, as a signed number:

| Value | Registers | Conversion |
|---|---|---|
| Temperature | 0x41, 0x42 | °C = raw / 340 + 36.53 |
| Acceleration X, Y, Z | 0x3B to 0x40 | g = raw / 16 384 at ±2 g (the range after reset) |

The program works in tenths of a degree and hundredths of a g with integers, as in lesson 8.7.

## The registers, explained

### I2C_CR1 (the read bits)

```bits
I2C_CR1
11 POS = 0 or 1 ACK = 0 applies to the next byte (2-byte reads)
10 ACK = 0 or 1 acknowledge received bytes
9 STOP = 0 make a STOP after the current byte
8 START = 0 make a (repeated) START
0 PE = 1 peripheral enabled
```

### I2C_SR1 during a read

| Bit | Name | Set when | Cleared by |
|---|---|---|---|
| 6 | RXNE | a byte is in DR | reading DR |
| 2 | BTF | DR full and another byte in the shift register | reading SR1, then reading DR (or a START / STOP) |
| 1 | ADDR | the address was ACKed | reading SR1 then SR2 |

## The code

```c
#include <stdint.h>
#include "stm32f1.h"

static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }
static void delay_ms(uint32_t n) { uint32_t t = ms; while (ms - t < n) { } }

static void uart_init(void) {
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_USART1EN;
    gpio_cfg(GPIOA, 9, GPIO_AF_PP_2MHZ);
    USART1->BRR = 69; USART1->CR1 = USART_CR1_UE | USART_CR1_TE;
}
static void uart_putc(char c) { while (!(USART1->SR & USART_SR_TXE)) { } USART1->DR = (uint8_t)c; }
static void uart_puts(const char *s) { while (*s) uart_putc(*s++); }
static void uart_hex8(uint32_t v) { uart_puts("0x"); uart_putc("0123456789ABCDEF"[(v >> 4) & 15]); uart_putc("0123456789ABCDEF"[v & 15]); }
static void uart_fix(int32_t v, int dec) {           /* v / 10^dec with dec decimals: uart_fix(-47, 1) -> "-4.7" */
    if (v < 0) { uart_putc('-'); v = -v; }
    int32_t p = dec == 1 ? 10 : 100;
    char b[11]; int i = 0; uint32_t w = (uint32_t)(v / p); do { b[i++] = '0' + w % 10; w /= 10; } while (w); while (i) uart_putc(b[--i]);
    uart_putc('.'); if (dec == 2) uart_putc((char)('0' + v / 10 % 10)); uart_putc((char)('0' + v % 10));
}

static void i2c1_init(void) {                        /* lesson 10.2: 100 kHz, PCLK1 = 8 MHz */
    RCC->APB2ENR |= RCC_APB2ENR_IOPBEN;
    RCC->APB1ENR |= RCC_APB1ENR_I2C1EN;
    gpio_cfg(GPIOB, 6, GPIO_AF_OD_2MHZ);
    gpio_cfg(GPIOB, 7, GPIO_AF_OD_2MHZ);
    I2C1->CR2 = 8; I2C1->CCR = 40; I2C1->TRISE = 9;
    I2C1->CR1 = I2C_CR1_PE;
}

static void i2c_write1(uint8_t addr7, uint8_t reg, uint8_t v) {   /* lesson 10.3, one register */
    I2C1->CR1 |= I2C_CR1_START;
    while (!(I2C1->SR1 & I2C_SR1_SB)) { }
    I2C1->DR = (uint8_t)(addr7 << 1);
    while (!(I2C1->SR1 & I2C_SR1_ADDR)) { }
    (void)I2C1->SR2;
    I2C1->DR = reg;
    while (!(I2C1->SR1 & I2C_SR1_TXE)) { }
    I2C1->DR = v;
    while (!(I2C1->SR1 & I2C_SR1_BTF)) { }
    I2C1->CR1 |= I2C_CR1_STOP;
    while (I2C1->SR2 & I2C_SR2_BUSY) { }
}

/* Master receiver (RM0008 26.3.3): read n bytes starting at register reg. The end of the transfer depends on n. */
static void i2c_read(uint8_t addr7, uint8_t reg, uint8_t *buf, int n) {
    /* part 1: write the register number */
    I2C1->CR1 |= I2C_CR1_START;
    while (!(I2C1->SR1 & I2C_SR1_SB)) { }
    I2C1->DR = (uint8_t)(addr7 << 1);
    while (!(I2C1->SR1 & I2C_SR1_ADDR)) { }
    (void)I2C1->SR2;
    I2C1->DR = reg;
    while (!(I2C1->SR1 & I2C_SR1_BTF)) { }
    /* part 2: repeated START, address with R/W = 1 */
    I2C1->CR1 |= I2C_CR1_START;
    while (!(I2C1->SR1 & I2C_SR1_SB)) { }
    I2C1->DR = (uint8_t)((addr7 << 1) | 1);
    while (!(I2C1->SR1 & I2C_SR1_ADDR)) { }

    if (n == 1) {                                    /* one byte: NACK it, STOP right after ADDR */
        I2C1->CR1 &= ~I2C_CR1_ACK;                   /* before ADDR is cleared: the byte that comes gets a NACK */
        __disable_irq();                             /* nothing may delay the STOP (AN2824) */
        (void)I2C1->SR2;                             /* clear ADDR: the byte starts arriving */
        I2C1->CR1 |= I2C_CR1_STOP;
        __enable_irq();
        while (!(I2C1->SR1 & I2C_SR1_RXNE)) { }
        buf[0] = (uint8_t)I2C1->DR;
    } else if (n == 2) {                             /* two bytes: POS = 1, the NACK goes to the second one */
        I2C1->CR1 = (I2C1->CR1 & ~I2C_CR1_ACK) | I2C_CR1_POS;
        (void)I2C1->SR2;                             /* clear ADDR */
        while (!(I2C1->SR1 & I2C_SR1_BTF)) { }       /* byte 1 in DR, byte 2 in the shift register, SCL held low */
        I2C1->CR1 |= I2C_CR1_STOP;
        buf[0] = (uint8_t)I2C1->DR;
        buf[1] = (uint8_t)I2C1->DR;
        I2C1->CR1 &= ~I2C_CR1_POS;
    } else {                                         /* three or more: ACK all but the last */
        I2C1->CR1 |= I2C_CR1_ACK;
        (void)I2C1->SR2;                             /* clear ADDR */
        int i = 0;
        while (n - i > 3) {                          /* the easy part: wait for each byte, take it */
            while (!(I2C1->SR1 & I2C_SR1_RXNE)) { }
            buf[i++] = (uint8_t)I2C1->DR;
        }
        while (!(I2C1->SR1 & I2C_SR1_BTF)) { }       /* byte N-2 in DR, N-1 in the shift register */
        I2C1->CR1 &= ~I2C_CR1_ACK;                   /* byte N (not yet started) will get the NACK */
        buf[i++] = (uint8_t)I2C1->DR;                /* N-2: frees the shift register, byte N starts */
        while (!(I2C1->SR1 & I2C_SR1_BTF)) { }       /* N-1 in DR, N in the shift register */
        I2C1->CR1 |= I2C_CR1_STOP;
        buf[i++] = (uint8_t)I2C1->DR;                /* N-1 */
        buf[i++] = (uint8_t)I2C1->DR;                /* N */
    }
    while (I2C1->SR2 & I2C_SR2_BUSY) { }             /* the STOP is out */
    I2C1->CR1 |= I2C_CR1_ACK;                        /* back to the default for the next read */
}

#define MPU 0x68
static int16_t be16(const uint8_t *p) { return (int16_t)((p[0] << 8) | p[1]); }   /* the MPU-6050 sends the high byte first */

int main(void) {
    SysTick_Config(8000000 / 1000);
    uart_init();
    i2c1_init();
    i2c_write1(MPU, 0x6B, 0x00);                     /* wake up (lesson 10.3) */
    delay_ms(50);                                    /* the accelerometer needs about 20 ms to give data */

    uint8_t b[6];
    i2c_read(MPU, 0x75, b, 1);                       /* 1 byte: WHO_AM_I */
    uart_puts("1 byte, WHO_AM_I: "); uart_hex8(b[0]); uart_puts("\r\n");

    i2c_read(MPU, 0x41, b, 2);                       /* 2 bytes: TEMP_OUT_H, TEMP_OUT_L */
    int32_t raw = be16(b);                           /* data sheet: T = raw / 340 + 36.53 C */
    int32_t t10 = (raw * 10 + (raw < 0 ? -170 : 170)) / 340 + 365;   /* tenths of a degree, rounded */
    uart_puts("2 bytes, temperature: "); uart_fix(t10, 1); uart_puts(" C\r\n");

    i2c_read(MPU, 0x3B, b, 6);                       /* 6 bytes: ACCEL_XOUT_H ... ACCEL_ZOUT_L */
    uart_puts("6 bytes, acceleration:");
    for (int k = 0; k < 3; k++) {
        int32_t g100 = (int32_t)be16(b + 2 * k) * 100 / 16384;   /* +-2 g range: 16 384 per g */
        uart_puts(k == 0 ? " x " : k == 1 ? " y " : " z "); uart_fix(g100, 2);
    }
    uart_puts(" g\r\n");
    for (;;) { }
}
```

### Line by line

1. `i2c_read()` part 1 writes the register number; part 2 makes a repeated START and sends the address with R/W = 1, then waits for ADDR.
2. **n = 1**: clear ACK, then with interrupts off clear ADDR and set STOP; then wait for RXNE and read.
3. **n = 2**: ACK = 0 and POS = 1 in one write, clear ADDR, wait for BTF, STOP, read DR twice, clear POS.
4. **n ≥ 3**: ACK = 1, clear ADDR, read bytes on RXNE until 3 remain; then BTF, ACK = 0, read; BTF, STOP, read, read.
5. Every case waits for BUSY to clear, then sets ACK again for the next transfer.
6. `be16()` joins a high and a low byte into a signed 16-bit value.
7. `main` wakes the sensor, waits 50 ms, and reads 1, 2 and 6 bytes.

## Try it

[Open in simulator](/simulator/?lesson=stm32-blue-pill-10-4)

### Step by step

1. Build and Run: the three lines appear.
2. Select the MPU-6050 and change its accelerations and temperature; press Run again to read the new values.
3. In the Logic Analyzer, look at the end of the 6-byte read: the last byte has a NACK (SDA high in the 9th clock), then STOP.

### Experiments

- **Two bytes without POS.** Replace the n = 2 set-up with only `I2C1->CR1 &= ~I2C_CR1_ACK;`. Byte 1 gets the NACK, the device stops sending, and BTF never comes: the program hangs after the first line.
- **The naive loop.** Replace the n ≥ 3 case with a loop that reads every byte on RXNE and sets STOP after the last one. The values look right, but the simulator warns that the last byte was ACKed: on a real bus this is how stuck buses are made.
- **Forget the ACK clear for one byte.** Start with ACK = 1 (`I2C1->CR1 = I2C_CR1_PE | I2C_CR1_ACK;` in the set-up) and delete the `ACK` line of the n = 1 case: the same warning.
- **Read all 14 bytes** from 0x3B (acceleration, temperature, gyro) in one transfer and print them all.

## Mistakes the simulator catches

- **The last byte ACKed.** What you see: "I2C1: the last byte before the STOP was acknowledged (ACK = 1). A master receiver must answer the last byte with a NACK: clear ACK before that byte arrives (RM0008 26.3.3, EV7_1) ..."
- **A 2-byte read without POS.** The program waits for BTF for ever.
- **Reading data before waking the sensor.** All accelerations read 0: PWR_MGMT_1 must be written first, and the sensor needs a few tens of milliseconds before its data is valid.
- **Bytes put together the wrong way round.** The MPU-6050 sends the high byte first: `b[0] << 8 | b[1]`, not the other way.

## Check yourself

1. Why must ACK be cleared before ADDR is cleared when reading one byte?
2. What does POS change, and why is it needed for exactly two bytes?
3. In the N-byte case, why wait for BTF instead of RXNE when three bytes remain?
4. Why is STOP set before the last two bytes are read from DR?
5. Raw temperature bytes 0xF0 0xB0. What temperature is that?
6. What happens on the bus if the master ACKs the last byte?

### Answers

1. Clearing ADDR starts the byte; the ACK/NACK for it is decided while it arrives, so ACK must already be 0.
2. With POS = 1, ACK = 0 applies to the next byte instead of the current one. With two bytes, the second is already arriving when the first is complete, so there is no time to clear ACK between them; POS lets the program decide in advance.
3. With BTF the bus is frozen (SCL held low): the program can clear ACK and set STOP without a race with the incoming bytes.
4. When BTF is set, two bytes are already received (one in DR, one in the shift register); setting STOP then, and reading afterwards, ensures nothing more is clocked in.
5. 0xF0B0 = −3 920: −3 920 / 340 + 36.53 = 25.0 °C.
6. The device starts sending another byte; if it holds SDA low, the STOP cannot be made and the bus may stay stuck.
