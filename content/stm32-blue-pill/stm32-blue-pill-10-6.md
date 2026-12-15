---
id: stm32-blue-pill-10-6
course: stm32-blue-pill
status: published
writer: PinForge team
circuit: mpu PB7 PB6 0x69; rtc PB7 PB6; lux PB7 PB6
test: run 5ms; run 200ms; expect serial "20: -- -- -- 23 --"; expect serial "50: -- -- -- -- -- -- -- 57 --"; expect serial "60: -- -- -- -- -- -- -- -- 68 69 --"; expect serial "0x57: 24Cxx EEPROM"; expect serial "4 devices (the scan took"
tested: 2026-12-15
seo_title: STM32 Blue Pill lab: an I2C bus scanner on I2C1 that finds every device, prints an i2cdetect-style table and guesses what each one is
description: Lab for Module 10. Probe every I2C address from 0x08 to 0x77 on the Blue Pill's I2C1 (PB6/PB7), print the answers as a table like Linux's i2cdetect, name the usual device at each address found, and survive a dead bus with time-outs. Finds an MPU-6050, a DS3231 with its EEPROM and a BH1750 at once.
---
# Lab: scan the bus

## What you will build

The first tool to reach for when an I2C device does not answer: a **bus scanner**. It calls every possible address and prints a map of the ones that answer, in the same layout as Linux's `i2cdetect`:

```text
     0  1  2  3  4  5  6  7  8  9  a  b  c  d  e  f
00:                         -- -- -- -- -- -- -- --
10: -- -- -- -- -- -- -- -- -- -- -- -- -- -- -- --
20: -- -- -- 23 -- -- -- -- -- -- -- -- -- -- -- --
30: -- -- -- -- -- -- -- -- -- -- -- -- -- -- -- --
40: -- -- -- -- -- -- -- -- -- -- -- -- -- -- -- --
50: -- -- -- -- -- -- -- 57 -- -- -- -- -- -- -- --
60: -- -- -- -- -- -- -- -- 68 69 -- -- -- -- -- --
70: -- -- -- -- -- -- -- --
0x23: BH1750 light sensor
0x57: 24Cxx EEPROM
0x68: DS3231 / DS1307 clock or MPU-6050
0x69: MPU-6050 with AD0 high
4 devices (the scan took 41 ms)
```

The bus here holds four devices: a BH1750 light sensor, a DS3231 clock module (which carries an AT24C32 EEPROM at 0x57), and an MPU-6050 moved to 0x69 so that it does not clash with the clock.

### What you will learn

- How to probe an address safely: START, address with write, look for ACK or NACK, STOP.
- Which addresses are reserved and must not be probed.
- How to keep a scan from hanging on a broken bus.
- How to read a scan's result when hunting a wiring fault.

### Before you start

Lessons 10.1 to 10.5. The probe is lesson 10.1's, with lesson 10.5's time limits.

## In simple words

> Walk down the street and knock on every door: 0x08, 0x09, ... 0x77. Where someone answers, write the number down.

Knocking is cheap: a START, one address byte, and a STOP, about 0.1 ms per address at 100 kHz. Using the **write** direction is important: an address with R/W = 1 would make the device start sending data, which the scanner would then have to read and NACK properly. With R/W = 0 the device only acknowledges its address and waits; the STOP that follows ends the transfer without changing anything.

### Words to know

| Word | Meaning |
|---|---|
| Probe | A transfer with only the address byte, to see if it is ACKed |
| Reserved address | 0x00 to 0x07 and 0x78 to 0x7F: general call, CBUS, 10-bit addressing, and others |
| i2cdetect | The Linux tool whose table layout this lab copies |

## How it works

### The probe

```flow
@caption One probe: every wait has a time limit, and both answers end with a STOP
busy{BUSY for more than 5 ms?} -> reset[reset the block\nreport ??]
busy -> s[START, wait SB]
s -> a[address + W\nwait ADDR or AF]
a -> ack[ADDR: ACK\nread SR2]
a -> nack[AF: NACK\nclear AF]
ack -> p[STOP\nwait until BUSY = 0]
nack -> p
```

- ADDR means a device acknowledged: write the address into the table.
- AF means nobody did: print `--`.
- A time-out means the bus itself is not working (held low, no pull-ups): print `??`, reset the I2C block, and go on. One bad address must not stop the scan.

### Reserved addresses

The 7-bit range has 128 values, but the I2C specification keeps 16 of them for special purposes: 0x00 is the "general call" that every device may listen to, 0x01 to 0x07 are for CBUS, Hs-mode and future use, and 0x78 to 0x7F introduce 10-bit addresses and device IDs. Probing them could confuse some devices, so the scanner leaves those cells blank, as `i2cdetect` does.

### Reading a scan

| What you see | Likely cause |
|---|---|
| The device's address | wiring and power are fine; if the program still fails, look at the code |
| Nothing at all, all `--` | SDA and SCL swapped, device unpowered, wrong pins in the program |
| `??` everywhere, or the scan hangs | no pull-ups, a line shorted to GND, I2C clock or pins not set up |
| A device at a different address | an address pin (AD0, A0-A2) is wired differently than you think |
| The same address twice on two buses | that is fine; on **one** bus two devices with one address both answer, and their replies collide |

The last case is worth remembering: a scan **cannot** show that two devices share an address, because both ACK at the same time and look like one. The MPU-6050 at 0x69 here exists precisely to avoid sharing 0x68 with the DS3231.

### How long does it take?

112 probes × about 0.12 ms is about 13 ms of bus time. The program reports 41 ms because it prints each row as it goes, and printing about 50 characters a row at 115 200 baud takes 4 ms per row (lesson 9.1).

## The registers, explained

The scan uses exactly the registers of lessons 10.1 to 10.5:

| Register | Use |
|---|---|
| I2C1_CR1 | PE, START, STOP; SWRST to reset the block after a time-out |
| I2C1_SR1 | SB, ADDR, AF |
| I2C1_SR2 | read to clear ADDR; BUSY |
| I2C1_DR | the address byte |
| I2C1_CR2, CCR, TRISE | 8, 40, 9: 100 kHz at PCLK1 = 8 MHz |
| GPIOB PB6 / PB7 | 0xE: alternate-function open-drain |

### The address byte of a probe

```bits
probe of 0x57
7:1 address = 1010111 0x57
0 R/W = 0 write: the device only ACKs and waits
```

## The code

```c
#include <stdint.h>
#include "stm32f1.h"

static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }

static void uart_putc(char c) { while (!(USART1->SR & USART_SR_TXE)) { } USART1->DR = (uint8_t)c; }
static void uart_puts(const char *s) { while (*s) uart_putc(*s++); }
static void uart_hex2(uint32_t v) { uart_putc("0123456789abcdef"[(v >> 4) & 15]); uart_putc("0123456789abcdef"[v & 15]); }
static void uart_uint(uint32_t v) { char b[11]; int i = 0; do { b[i++] = '0' + v % 10; v /= 10; } while (v); while (i) uart_putc(b[--i]); }

static void i2c1_init(void) {                        /* lesson 10.2: 100 kHz, PCLK1 = 8 MHz; lesson 10.5: SWRST first */
    gpio_cfg(GPIOB, 6, GPIO_AF_OD_2MHZ);
    gpio_cfg(GPIOB, 7, GPIO_AF_OD_2MHZ);
    I2C1->CR1 = I2C_CR1_SWRST;
    I2C1->CR1 = 0;
    I2C1->CR2 = 8; I2C1->CCR = 40; I2C1->TRISE = 9;
    I2C1->CR1 = I2C_CR1_PE;
}

/* 1 = ACK, 0 = NACK, -1 = the bus did not respond (time-out): then the I2C block is reset */
static int probe(uint8_t addr7) {
    uint32_t t0 = ms;
    while (I2C1->SR2 & I2C_SR2_BUSY) if (ms - t0 > 5) { i2c1_init(); return -1; }
    I2C1->CR1 |= I2C_CR1_START;
    while (!(I2C1->SR1 & I2C_SR1_SB)) if (ms - t0 > 5) { i2c1_init(); return -1; }
    I2C1->DR = (uint8_t)(addr7 << 1);                /* address + write: harmless for any device */
    uint32_t sr1;
    while (!((sr1 = I2C1->SR1) & (I2C_SR1_ADDR | I2C_SR1_AF))) if (ms - t0 > 5) { i2c1_init(); return -1; }
    int ack = (sr1 & I2C_SR1_ADDR) != 0;
    if (ack) (void)I2C1->SR2; else I2C1->SR1 = ~I2C_SR1_AF;
    I2C1->CR1 |= I2C_CR1_STOP;
    while (I2C1->SR2 & I2C_SR2_BUSY) if (ms - t0 > 5) { i2c1_init(); return -1; }
    return ack;
}

static const char *guess(uint8_t a) {                /* what usually lives at that address */
    switch (a) {
    case 0x23: case 0x5C: return "BH1750 light sensor";
    case 0x27: case 0x3F: return "PCF8574 LCD backpack";
    case 0x3C: case 0x3D: return "SSD1306 OLED";
    case 0x50: case 0x51: case 0x52: case 0x53: case 0x54: case 0x55: case 0x56: case 0x57: return "24Cxx EEPROM";
    case 0x68: return "DS3231 / DS1307 clock or MPU-6050";
    case 0x69: return "MPU-6050 with AD0 high";
    case 0x76: case 0x77: return "BMP280 / BME280";
    default: return "unknown";
    }
}

int main(void) {
    SysTick_Config(8000000 / 1000);
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_IOPBEN | RCC_APB2ENR_USART1EN;
    RCC->APB1ENR |= RCC_APB1ENR_I2C1EN;
    gpio_cfg(GPIOA, 9, GPIO_AF_PP_2MHZ);
    USART1->BRR = 69; USART1->CR1 = USART_CR1_UE | USART_CR1_TE;
    i2c1_init();

    uint8_t found[16]; int n = 0, dead = 0;
    uint32_t t0 = ms;
    uart_puts("     0  1  2  3  4  5  6  7  8  9  a  b  c  d  e  f\r\n");
    for (int row = 0; row < 0x80; row += 16) {
        uart_hex2((uint32_t)row); uart_putc(':');
        for (int col = 0; col < 16; col++) {
            int a = row + col;
            if (a < 0x08 || a > 0x77) { uart_puts("   "); continue; }   /* reserved addresses: not probed */
            int r = probe((uint8_t)a);
            if (r > 0) { uart_putc(' '); uart_hex2((uint32_t)a); if (n < 16) found[n++] = (uint8_t)a; }
            else if (r == 0) uart_puts(" --");
            else { uart_puts(" ??"); dead++; }
        }
        uart_puts("\r\n");
    }
    uint32_t took = ms - t0;
    for (int i = 0; i < n; i++) { uart_puts("0x"); uart_hex2(found[i]); uart_puts(": "); uart_puts(guess(found[i])); uart_puts("\r\n"); }
    uart_uint((uint32_t)n); uart_puts(" devices");
    if (dead) uart_puts(", and the bus stopped responding (??)");
    uart_puts(" (the scan took "); uart_uint(took); uart_puts(" ms)\r\n");
    for (;;) { }
}
```

### Line by line

1. `i2c1_init()` resets the block with SWRST and sets it up for 100 kHz; it is also the repair step after a time-out.
2. `probe()` starts a 5 ms clock, waits for a free bus, makes a START, sends the address with R/W = 0, and waits for ADDR or AF. Either way it sends STOP and waits until BUSY clears. Any wait that runs out resets the block and returns −1.
3. `guess()` names the usual device at an address; it is only a hint, since many devices share addresses.
4. `main` prints the header, then 8 rows of 16 cells, skipping the reserved addresses, then the list of devices found and how long the scan took.

## Try it

[Open in simulator](/simulator/?lesson=stm32-blue-pill-10-6)

### Step by step

1. Build and Run: the table and the list appear.
2. Stop, remove the wire from the MPU-6050's AD0 pin (so its address goes back to 0x68), and run again. The table still shows 0x68 once: the scan cannot see that two devices now answer there. Put the wire back.
3. Set every module's on-board pull-ups to off and run: the cells become `??`, and the program still finishes.

### Experiments

- **Both buses.** Add the same scan for I2C2 (PB10 / PB11, APB1ENR bit 22) and print two tables.
- **Scan at 400 kHz.** Use lesson 10.2's fast-mode values and compare the bus time.
- **Rescan on demand.** Scan again every time a button is pressed, so you can plug modules in and out (in the simulator: stop, change the circuit, run).
- **Read an identity.** For each device found, try reading register 0x75 (MPU-6050's WHO_AM_I) or 0x0F (the DS3231's status) and print what comes back.

## Mistakes the simulator catches

- **AF not cleared after a NACK.** What you see: every device appears one address too high (0x24, 0x58, 0x69 and 0x6a instead of 0x23, 0x57, 0x68 and 0x69). The old AF is still set when the next probe starts, so the next address is reported as a NACK at once, and the device's ACK is counted for the address after it.
- **No time-out.** With the pull-ups off, the first probe never ends: "SCL cannot rise: no pull-up resistor on SCL, so the peripheral waits forever (the firmware hangs, like real hardware)."
- **No STOP after a NACK.** The bus stays busy and the next START waits: every following address times out.
- **Waiting only for ADDR.** The first empty address hangs the scanner.

## Check yourself

1. Why does the scanner use R/W = 0?
2. Why are 0x00 to 0x07 and 0x78 to 0x7F not probed?
3. A scan shows nothing at all. Name three things to check.
4. Two MPU-6050s both at 0x68 are on the bus. What does the scan show?
5. How long does one probe take at 100 kHz, roughly?
6. Why must one failed probe not stop the whole scan?

### Answers

1. A device addressed for writing only ACKs and waits; a STOP then ends the transfer cleanly. For reading it would start sending data that must be handled.
2. They are reserved by the I2C specification (general call, CBUS, Hs-mode, 10-bit addressing, device ID); probing them could confuse some devices.
3. Power and ground of the devices; SDA and SCL not swapped and on the pins the program uses; pull-ups present; the I2C clock and pin modes set.
4. One "68": both ACK together and look like one device.
5. START + 9 bits + STOP: about 11 bit times, about 0.11 ms.
6. A broken bus or one confused device would otherwise hide every other device; the scan should report what it can.
