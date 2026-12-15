---
id: stm32-blue-pill-10-1
course: stm32-blue-pill
status: published
writer: PinForge team
circuit: mpu PB7 PB6
test: run 5ms; run 20ms; expect serial "0x68: ACK, WHO_AM_I = 0x68\r\n0x50: NACK, nobody there"
tested: 2026-12-15
seo_title: How I2C works: SDA and SCL, open-drain and pull-up resistors, START and STOP, 7-bit addresses, ACK and NACK, register pointers, explained with an STM32 Blue Pill
description: The I2C bus from the wires up: two open-drain lines with pull-up resistors, why any device can pull them low and none can drive them high, START and STOP conditions, the address byte with its R/W bit, ACK and NACK in the ninth clock, the "write the register number, then read" convention, repeated START, clock stretching, speeds and address conflicts. With a first program that finds an MPU-6050 on the Blue Pill's I2C1 and reads its WHO_AM_I register.
---
# How I2C works

## What you will build

A first conversation on the I2C bus. The program calls two addresses: 0x68, where an MPU-6050 motion sensor is wired, and 0x50, where nothing is. The sensor answers and gives its identity; the empty address stays silent:

```text
0x68: ACK, WHO_AM_I = 0x68
0x50: NACK, nobody there
```

Two wires, PB6 and PB7, carry all of it. This lesson explains what happens on those wires; the next four take the STM32F103's I2C block apart register by register.

### What you will learn

- Why I2C needs only two wires for many devices, and why it needs pull-up resistors.
- START, STOP, the address byte with its read/write bit, ACK and NACK.
- How a master reads a register of a device: "write the register number, then read".
- Repeated START, clock stretching, speeds, and address conflicts.

### Before you start

Lesson 1.2 (GPIO modes, open-drain) and lesson 9.1 (how serial data travels).

## In simple words

> I2C is a party line. Every device hangs on the same two wires. One device, the master (here the Blue Pill), runs the clock and calls a number; the device with that number answers; everybody else keeps quiet.

The two wires are **SDA** (data) and **SCL** (clock). Neither is ever driven high by anyone: each has a resistor to 3.3 V that pulls it high, and every device can only **pull it low** or **let it go**. This "open-drain" trick means two devices can never fight (one pulling high, one low, a short circuit); the worst that can happen is that both pull low, and then the line is simply low.

The master sends a START, then a 7-bit address and one bit saying "I want to write" or "I want to read". The device that owns that address pulls SDA low for one clock to say "here" (ACK). If nobody pulls it low, the line stays high: NACK, nobody there.

### Words to know

| Word | Meaning |
|---|---|
| SDA / SCL | Serial Data / Serial Clock |
| Master / slave | The device that drives the clock and starts transfers / a device that answers |
| Open-drain | An output that can pull low or let go, never drive high |
| Pull-up | The resistor that makes a let-go line high (typically 4.7 kΩ) |
| START / STOP | SDA falling / rising **while SCL is high**: the frame markers |
| Address byte | 7-bit address + R/W bit (0 = write, 1 = read) |
| ACK / NACK | The 9th bit: receiver pulls SDA low (ACK) or lets it stay high (NACK) |
| Register pointer | The number of the device register the next read or write uses |

## How it works

### Open-drain and pull-ups

```flow
@caption Every device's pin can only connect the line to ground; the pull-up resistor makes it high when nobody does
vcc[3.3 V] -> r[pull-up\n4.7 kΩ] 
r -> sda[SDA line]
m[Blue Pill PB7\nopen-drain] -> sda
s1[MPU-6050 SDA\nopen-drain] -> sda
s2[any other device\nopen-drain] -> sda
```

The same holds for SCL. Consequences:

- The line is high only when **every** device lets go (a "wired-AND").
- The rising edge is slow: the resistor charges the wire's capacitance. Smaller resistors give faster edges but more current when the line is low. 4.7 kΩ at 100 kHz and 2.2 kΩ at 400 kHz are common choices; the specification limits the bus to 400 pF.
- **No pull-ups, no bus.** Without them both lines stay low after the first pull, or never rise at all. Most sensor modules carry their own pull-ups (often 10 kΩ or 4.7 kΩ); with several modules on one bus they add up in parallel.

### One byte on the wire

```wave
@caption START, address 0x68 with R/W = 0 (the byte 0xD0), ACK from the MPU-6050, STOP. SDA only changes while SCL is low, except at START and STOP
@ticks "START" 1, "bit 7" 2, "R/W = 0" 16, "ACK" 18, "STOP" 21
SCL: 11010101010101010101011
SDA: 10111100110000000000001
```

1. **START**: SDA falls while SCL is high. Every device wakes up and listens.
2. **8 bits**, most significant first: the 7-bit address 0x68 (110 1000) and R/W = 0. The master changes SDA while SCL is low; everyone reads it when SCL goes high.
3. **ACK**: in the 9th clock the master lets SDA go; the MPU-6050 pulls it low. A device that is not there, busy, or does not like the byte leaves it high: NACK.
4. More bytes follow the same way, 8 bits + ACK each.
5. **STOP**: SDA rises while SCL is high. The bus is free.

In the I2C rule book, SDA changing while SCL is high is **only** allowed for START and STOP. That is how every device can tell a frame marker from data.

### Reading a register

Sensors look like a small table of registers. To read register 0x75 of the device at 0x68:

```flow
@caption The usual register read: write the register number, then a repeated START and read
s1[START] -> a1[0x68 + W\nACK]
a1 -> r[0x75: the register number\nACK]
r -> s2[repeated START]
s2 -> a2[0x68 + R\nACK]
a2 -> d[device sends 0x68\nmaster: NACK]
d -> p[STOP]
```

- The first part **writes** one byte: the register number, which the device stores in its register pointer.
- The **repeated START** begins a new frame without a STOP, so no other master can grab the bus in between, and the direction turns to read.
- The device sends the register's contents. The master ACKs each byte it wants more of and NACKs the last one, then sends STOP.
- Most devices move the pointer on after each byte, so reading 6 bytes in one go gives registers 0x75, 0x76, ... (Lesson 10.4.)

### Speeds, stretching, addresses

| | Standard mode | Fast mode | Fast mode plus |
|---|---|---|---|
| SCL | up to 100 kHz | up to 400 kHz | up to 1 MHz |
| STM32F103 | yes | yes | no |

A slave that needs time can hold SCL low after a byte (**clock stretching**); the master waits until SCL really rises. The STM32's I2C block does this automatically.

Addresses are 7 bits: 0x08 to 0x77 are free for devices (the others are reserved). Each device type has a fixed address, sometimes with one or two address pins to choose between a few:

| Device | Address |
|---|---|
| MPU-6050 motion sensor | 0x68, or 0x69 with AD0 high |
| DS3231 / DS1307 real-time clock | 0x68 (conflicts with the MPU-6050!) |
| AT24C32 EEPROM (on DS3231 modules) | 0x50 to 0x57 (0x57 on most modules) |
| BMP280 / BME280 | 0x76 or 0x77 |
| SSD1306 OLED | 0x3C or 0x3D |
| PCF8574 LCD backpack | 0x27 or 0x3F |
| BH1750 light sensor | 0x23 or 0x5C |

Two devices with the same address on one bus cannot both work: move one with its address pin, or put it on the second I2C block (I2C2, PB10 and PB11).

### The Blue Pill's I2C pins

| Block | SCL | SDA | Bus |
|---|---|---|---|
| I2C1 | PB6 (PB8 remapped) | PB7 (PB9 remapped) | APB1 |
| I2C2 | PB10 | PB11 | APB1 |

All of these pins are 5 V tolerant.

## The registers, explained

Lesson 10.2 covers the set-up registers and 10.3 the status flags in detail. The ones this program touches:

| Register | Bits | Meaning |
|---|---|---|
| I2C_CR1 | PE (0), START (8), STOP (9), ACK (10) | on; make a START; make a STOP; ACK received bytes |
| I2C_SR1 | SB (0), ADDR (1), BTF (2), RXNE (6), AF (10) | START sent; address ACKed; byte transfer finished; byte received; NACK |
| I2C_SR2 | BUSY (1) | something is happening on the bus |
| I2C_DR | 8 bits | the byte to send / the byte received |

### The address byte

```bits
address byte for 0x68, write
7:1 address = 1101000 0x68
0 R/W = 0 0 = write, 1 = read
```

`(0x68 << 1) | 0` = 0xD0 to write, `(0x68 << 1) | 1` = 0xD1 to read.

## The code

```c
#include <stdint.h>
#include "stm32f1.h"

/* USART1 for the report (Module 9) */
static void uart_init(void) {
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_USART1EN;
    gpio_cfg(GPIOA, 9, GPIO_AF_PP_2MHZ);
    USART1->BRR = 69; USART1->CR1 = USART_CR1_UE | USART_CR1_TE;
}
static void uart_putc(char c) { while (!(USART1->SR & USART_SR_TXE)) { } USART1->DR = (uint8_t)c; }
static void uart_puts(const char *s) { while (*s) uart_putc(*s++); }
static void uart_hex8(uint32_t v) { uart_puts("0x"); uart_putc("0123456789ABCDEF"[(v >> 4) & 15]); uart_putc("0123456789ABCDEF"[v & 15]); }

/* I2C1 on PB6 (SCL) and PB7 (SDA), 100 kHz. Lesson 10.2 explains every line. */
static void i2c1_init(void) {
    RCC->APB2ENR |= RCC_APB2ENR_IOPBEN;
    RCC->APB1ENR |= RCC_APB1ENR_I2C1EN;
    gpio_cfg(GPIOB, 6, GPIO_AF_OD_2MHZ);             /* open-drain: the chip can only pull the line LOW */
    gpio_cfg(GPIOB, 7, GPIO_AF_OD_2MHZ);
    I2C1->CR2 = 8;                                   /* the APB1 clock in MHz */
    I2C1->CCR = 40;                                  /* 100 kHz */
    I2C1->TRISE = 9;
    I2C1->CR1 = I2C_CR1_PE;
}

/* START, the address byte, and the 9th bit: did anyone pull SDA low (ACK)? Then STOP. */
static int i2c_probe(uint8_t addr7) {
    I2C1->CR1 |= I2C_CR1_START;
    while (!(I2C1->SR1 & I2C_SR1_SB)) { }            /* the START is on the bus */
    I2C1->DR = (uint8_t)(addr7 << 1);                /* 7-bit address + R/W = 0 (write) */
    while (!(I2C1->SR1 & (I2C_SR1_ADDR | I2C_SR1_AF))) { }   /* ACK -> ADDR,  NACK -> AF */
    int ack = (I2C1->SR1 & I2C_SR1_ADDR) != 0;
    if (ack) (void)I2C1->SR2;                        /* reading SR1 then SR2 clears ADDR (lesson 10.3) */
    else I2C1->SR1 = ~I2C_SR1_AF;                    /* clear the NACK flag */
    I2C1->CR1 |= I2C_CR1_STOP;
    while (I2C1->SR2 & I2C_SR2_BUSY) { }             /* wait until the STOP has freed the bus */
    return ack;
}

/* write the register number, repeated START, read one byte (lessons 10.3 and 10.4 take this apart) */
static uint8_t i2c_read_reg(uint8_t addr7, uint8_t reg) {
    I2C1->CR1 |= I2C_CR1_START;
    while (!(I2C1->SR1 & I2C_SR1_SB)) { }
    I2C1->DR = (uint8_t)(addr7 << 1);                /* write: we are going to say which register */
    while (!(I2C1->SR1 & I2C_SR1_ADDR)) { }
    (void)I2C1->SR2;
    I2C1->DR = reg;                                  /* the register pointer */
    while (!(I2C1->SR1 & I2C_SR1_BTF)) { }
    I2C1->CR1 |= I2C_CR1_START;                      /* repeated START: keep the bus, change direction */
    while (!(I2C1->SR1 & I2C_SR1_SB)) { }
    I2C1->DR = (uint8_t)((addr7 << 1) | 1);          /* read */
    while (!(I2C1->SR1 & I2C_SR1_ADDR)) { }
    I2C1->CR1 &= ~I2C_CR1_ACK;                       /* the only byte gets a NACK: "that is enough" */
    (void)I2C1->SR2;
    I2C1->CR1 |= I2C_CR1_STOP;
    while (!(I2C1->SR1 & I2C_SR1_RXNE)) { }
    return (uint8_t)I2C1->DR;
}

int main(void) {
    uart_init();
    i2c1_init();
    static const uint8_t addrs[] = { 0x68, 0x50 };   /* the MPU-6050, and an address where nothing is wired */
    for (unsigned i = 0; i < sizeof addrs; i++) {
        uart_hex8(addrs[i]);
        if (i2c_probe(addrs[i])) {
            uart_puts(": ACK, WHO_AM_I = ");
            uart_hex8(i2c_read_reg(addrs[i], 0x75));   /* the MPU-6050 answers 0x68 from register 0x75 */
        } else uart_puts(": NACK, nobody there");
        uart_puts("\r\n");
    }
    for (;;) { }
}
```

### Line by line

1. `i2c1_init()` clocks port B and I2C1, makes PB6 and PB7 **alternate-function open-drain** pins, and sets 100 kHz (lesson 10.2 derives 8, 40 and 9).
2. `i2c_probe()` makes a START, waits for SB, sends the address byte and waits for either ADDR (someone ACKed) or AF (nobody did). Then STOP.
3. `i2c_read_reg()` is the register read of the diagram: address + W, the register number, repeated START, address + R, one byte with a NACK, STOP.
4. `main` probes 0x68 and 0x50 and reads WHO_AM_I (register 0x75) where there is an answer.

## Try it

[Open in simulator](/simulator/?lesson=stm32-blue-pill-10-1)

### Step by step

1. Build and Run with the Serial Monitor open: the two lines appear.
2. Open the Logic Analyzer: PB6 and PB7 show the transfers, decoded as I2C. Find the START, the 0xD0 byte, the ACK, and later 0xD1 and the 0x68 that comes back.
3. Select the MPU-6050 and set its on-board pull-ups to off, then run again. With no pull-up on the bus, SCL cannot rise: the simulator says so and the program waits for ever, as real hardware would.

### Experiments

- **Move the sensor.** Wire the MPU-6050's AD0 pin to 3.3 V: its address becomes 0x69 and 0x68 now gets a NACK. Add 0x69 to the list.
- **Read another register.** Register 0x6B (PWR_MGMT_1) reads 0x40 after power-up: the sensor is asleep (lesson 10.3 wakes it).
- **Write instead of read.** Probe with R/W = 1 (`(addr7 << 1) | 1`): the device still ACKs its address, but then it starts sending; why does the program need a NACK and a STOP after that? (Lesson 10.4.)

## Mistakes the simulator catches

- **No pull-up resistors.** What you see: a message that SCL cannot rise, and the program waits for ever. Real hardware does exactly the same.
- **PB6 / PB7 left as plain GPIO pins.** What you see: "arbitration lost (ARLO): SCL and SDA are not set to alternate-function open-drain outputs ...". The I2C block's signals never reach the pins. Use `GPIO_AF_OD_2MHZ` (open-drain, never push-pull: a push-pull pin driving high while a slave pulls low is a short circuit).
- **I2C1's clock not enabled.** I2C1 is on APB1 (bit 21 of APB1ENR). Without it, its registers ignore every write and read 0: the START never happens and the program waits for SB for ever.
- **Address not shifted.** Writing 0x68 instead of 0xD0 calls device 0x34: NACK.

## Check yourself

1. Why can two I2C devices never short-circuit each other on SDA?
2. What is the difference between a START and a data bit that goes from 1 to 0?
3. What byte does the master send to read from a BMP280 at 0x76?
4. Who sends the ACK after the address byte, and who after a byte the master reads?
5. Why is a repeated START used between the register number and the read, instead of STOP and START?
6. An MPU-6050 and a DS3231 module are on the same I2C1 bus. What goes wrong, and name two fixes.

### Answers

1. They can only pull low or let go; nobody drives high. Two devices pulling low at once is harmless.
2. A START is SDA falling while SCL is high; data changes only while SCL is low.
3. (0x76 << 1) | 1 = 0xED.
4. After the address: the addressed slave. After a byte the master reads: the master (ACK for "more", NACK for "last").
5. It keeps the bus, so no other master can start a transfer in between, and the device keeps its register pointer for the read.
6. Both answer at 0x68. Set the MPU-6050's AD0 high (0x69), or put one of them on I2C2.
