---
id: stm32-blue-pill-10-5
course: stm32-blue-pill
status: published
writer: PinForge team
circuit: mpu PB7 PB6
test: run 5ms; run 300ms; expect serial "0x69: NACK\r\n0x68: ok, 0x68"; set PB7 0; mark; run 600ms; expect serial "0x68: bus busy -> recovery: SDA still low after 9 clocks"; set PB7 1; mark; run 600ms; expect serial "0x68: ok, 0x68"
tested: 2026-12-15
seo_title: STM32F103 I2C error handling: NACK (AF), time-outs on every wait, a stuck BUSY flag, the nine-clock bus recovery, a manual STOP and SWRST
description: Making STM32F103 I2C code that never hangs. Handling a NACK through the AF flag, putting a time limit on every flag wait, what a stuck bus is and how it happens (a slave holding SDA low after a reset), the bus-clear procedure from the I2C specification (up to nine SCL pulses and a STOP made by hand with GPIO), and resetting the I2C block with SWRST. Tested with SDA held low and released.
---
# NACKs, time-outs and a stuck bus

## What you will build

An I2C reader that survives anything the bus can do to it. It reports a device that is not there, puts a time limit on every wait, notices when the bus is stuck, and tries to free it:

```text
0x69: NACK
0x68: ok, 0x68
0x68: bus busy -> recovery: SDA still low after 9 clocks
0x68: ok, 0x68
```

The third line appears while something holds SDA low; when it lets go, the program carries on as if nothing happened. Code like this is the difference between a product that recovers by itself and one that needs its power switched off and on.

### What you will learn

- The three things that go wrong on an I2C bus: no answer, no progress, and a bus held low.
- AF: how a NACK shows up and how to clean up after it.
- Time limits on every flag wait.
- How a bus gets stuck, and the I2C specification's "bus clear" procedure.
- Making a STOP by hand with GPIO, and resetting the I2C block with SWRST.

### Before you start

Lessons 10.3 and 10.4, and lesson 1.2 for open-drain GPIO outputs.

## In simple words

> Every `while (!(flag))` in I2C code is a promise that the flag will come. On a real bus that promise can be broken: a sensor is unplugged, a wire breaks, a pull-up is missing, a device gets confused. A program that only waits will wait for ever. A good one waits for a limited time, says what went wrong, and repairs what it can.

The nastiest case is a **stuck bus**. Imagine the Blue Pill is reset (a watchdog, a button) in the middle of reading a byte from a sensor. The sensor was sending a 0 bit, so it holds SDA low and waits for the next clock pulse. That pulse never comes: the Blue Pill has restarted and knows nothing about the old transfer. Now SDA is low for ever, and every START fails, because a START needs SDA high. The cure is simple once you know it: give the sensor the clock pulses it is waiting for, by hand, until it finishes its byte and lets go of SDA.

### Words to know

| Word | Meaning |
|---|---|
| AF | Acknowledge failure (SR1 bit 10): a NACK |
| Time-out | A limit on how long a wait may last |
| BUSY | SR2 bit 1: the I2C block sees the bus in use (or a line held low) |
| Stuck bus | SDA (or SCL) held low by a device that is waiting for clocks |
| Bus clear | Up to nine SCL pulses, then a STOP (I2C specification UM10204, 3.1.16) |
| SWRST | CR1 bit 15: software reset of the I2C block |

## How it works

### Three kinds of failure

| Failure | Typical cause | How it shows | What to do |
|---|---|---|---|
| No answer | wrong address, device missing or unpowered, EEPROM busy writing | AF = 1 after the address or a byte | clear AF, STOP, report |
| No progress | no pull-ups, wrong pins, clock off, a device stretching SCL for ever | a flag never comes | time-out, reset the block, report |
| Bus held low | a slave stuck in the middle of a byte, a short to ground | BUSY = 1 before any START | bus clear, SWRST, retry |

### NACK: AF

When the address (or a data byte) is not acknowledged, the I2C block sets AF instead of ADDR (or BTF). The transfer is over from the device's point of view. The program must clear AF (write 0), set STOP to free the bus, and stop waiting for ADDR. `wait_sr1()` treats AF as an answer: it cleans up and returns `I2C_NACK`.

### Time limits on every wait

`wait_sr1()` gives each wait 5 ms. A byte at 100 kHz takes 90 µs, so 5 ms is far beyond any legitimate wait, even with clock stretching, yet short enough that a failure is noticed quickly. Keep the limit generous: a device that stretches SCL while it converts (some sensors take milliseconds) must not be mistaken for a fault.

The SysTick counter `ms` provides the time. A plain loop counter would also do, but it changes with the clock speed and the compiler's optimisation; a time base does not.

### How a bus gets stuck, and how to clear it

```wave
@caption The Blue Pill is reset while a sensor is sending 0x3F (0011 1111), during bit 7: the sensor holds SDA low and waits for SCL. Two recovery clocks move it on to bit 5, a 1, so SDA is free; then a STOP made by hand
@ticks "reset" 1, "clock 1" 4, "clock 2" 6, "STOP" 11
SCL: 011101010011
SDA: 000000111001
```

The procedure in `i2c_recover()`:

1. Switch the I2C block off (PE = 0) and turn PB6 (SCL) and PB7 (SDA) into plain **open-drain GPIO outputs**, both released.
2. While SDA reads low, pulse SCL: low, wait, high, wait. At most 9 times: 8 bits and an ACK slot are the most a slave can still owe.
3. Make a STOP by hand: SCL low, SDA low, SCL high, then SDA high while SCL is high. Every device on the bus now considers the bus free.
4. Give the pins back to the I2C block and reset the block with **SWRST**, then set it up again.

SWRST matters because the STM32F103's I2C block can itself be left in a confused state by a glitch on the lines: BUSY stuck at 1 even though the bus is free, which makes every START wait for ever. ST's errata sheet for the F1 lists such cases. Setting and clearing SWRST puts every flag and state back to the reset values; the registers must then be written again (`i2c1_init()` does both).

### Why this works on real slaves

An I2C slave is a simple state machine driven only by SCL edges and START/STOP conditions. A stuck slave is waiting for SCL edges, so giving them is exactly what it needs. When it reaches the ACK slot, it releases SDA (it is the master's turn), and the master's STOP then resets it. A short to ground, on the other hand, cannot be clocked away: the program says "SDA still low after 9 clocks" and tries again later.

In the simulator, holding SDA low (with a button from PB7 to GND, or the test's `set PB7 0`) behaves like the short, not like a stuck slave: the clocks cannot free it, and the bus recovers as soon as SDA is released.

## The registers, explained

### I2C_CR1 and SR2 (the error-handling bits)

```bits
I2C_CR1
15 SWRST = 0 1: reset the I2C block (all registers back to reset)
9 STOP = 0 make a STOP
0 PE = 1 0: the block lets go of the pins
```

| Register | Bit | Name | Meaning |
|---|---|---|---|
| I2C_SR1 | 10 | AF | NACK received; cleared by writing 0 |
| I2C_SR1 | 9 | ARLO | arbitration lost (another master, or SDA could not go high) |
| I2C_SR1 | 8 | BERR | bus error: a START or STOP in the wrong place |
| I2C_SR1 | 14 | TIMEOUT | SMBus time-out (SMBus mode only) |
| I2C_SR2 | 1 | BUSY | the bus is in use, or a line is held low |

### The pins during recovery

| Pin | Normal | During recovery |
|---|---|---|
| PB6 (SCL) | 0xE: AF open-drain | 0x6: GPIO open-drain output, pulsed |
| PB7 (SDA) | 0xE: AF open-drain | 0x6: GPIO open-drain output, released; read in IDR |

## The code

```c
#include <stdint.h>
#include "stm32f1.h"

static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }

static void uart_putc(char c) { while (!(USART1->SR & USART_SR_TXE)) { } USART1->DR = (uint8_t)c; }
static void uart_puts(const char *s) { while (*s) uart_putc(*s++); }
static void uart_hex8(uint32_t v) { uart_puts("0x"); uart_putc("0123456789ABCDEF"[(v >> 4) & 15]); uart_putc("0123456789ABCDEF"[v & 15]); }

#define SCL (1u << 6)                                /* PB6 */
#define SDA (1u << 7)                                /* PB7 */

static void i2c1_init(void) {                        /* lesson 10.2: 100 kHz with PCLK1 = 8 MHz */
    gpio_cfg(GPIOB, 6, GPIO_AF_OD_2MHZ);
    gpio_cfg(GPIOB, 7, GPIO_AF_OD_2MHZ);
    I2C1->CR1 = I2C_CR1_SWRST;                       /* a clean start: every flag and state back to reset */
    I2C1->CR1 = 0;
    I2C1->CR2 = 8; I2C1->CCR = 40; I2C1->TRISE = 9;
    I2C1->CR1 = I2C_CR1_PE;
}

/* ---- every wait has a time limit ---- */
enum { I2C_OK, I2C_NACK, I2C_TIMEOUT, I2C_BUSY };
static const char *const why[] = { "ok", "NACK", "time-out", "bus busy" };

static int wait_sr1(uint32_t bits) {                 /* wait until one of bits is set in SR1; AF counts as an answer too */
    uint32_t t0 = ms;
    for (;;) {
        uint32_t sr1 = I2C1->SR1;
        if (sr1 & I2C_SR1_AF) { I2C1->SR1 = ~I2C_SR1_AF; I2C1->CR1 |= I2C_CR1_STOP; return I2C_NACK; }
        if (sr1 & bits) return I2C_OK;
        if (ms - t0 > 5) return I2C_TIMEOUT;         /* a 100 kHz byte takes 0.09 ms: 5 ms means something is wrong */
    }
}

static int i2c_start(uint8_t addr_byte) {            /* START + address; leaves ADDR set on success */
    uint32_t t0 = ms;
    while (I2C1->SR2 & I2C_SR2_BUSY)                 /* someone holds SCL or SDA low, or a transfer never ended */
        if (ms - t0 > 5) return I2C_BUSY;
    I2C1->CR1 |= I2C_CR1_START;
    int r = wait_sr1(I2C_SR1_SB);
    if (r) return r;
    I2C1->DR = addr_byte;
    return wait_sr1(I2C_SR1_ADDR);
}

static int i2c_read_reg(uint8_t addr7, uint8_t reg, uint8_t *val) {
    int r = i2c_start((uint8_t)(addr7 << 1));
    if (r) return r;
    (void)I2C1->SR2;
    I2C1->DR = reg;
    if ((r = wait_sr1(I2C_SR1_BTF)) != I2C_OK) return r;
    I2C1->CR1 |= I2C_CR1_START;                      /* repeated START: the bus is ours, BUSY is expected */
    if ((r = wait_sr1(I2C_SR1_SB)) != I2C_OK) return r;
    I2C1->DR = (uint8_t)((addr7 << 1) | 1);
    if ((r = wait_sr1(I2C_SR1_ADDR)) != I2C_OK) return r;
    I2C1->CR1 &= ~I2C_CR1_ACK;                       /* one byte (lesson 10.4) */
    __disable_irq(); (void)I2C1->SR2; I2C1->CR1 |= I2C_CR1_STOP; __enable_irq();
    if ((r = wait_sr1(I2C_SR1_RXNE)) != I2C_OK) return r;
    *val = (uint8_t)I2C1->DR;
    return I2C_OK;
}

/* ---- bus recovery: clock a stuck slave out of its byte, then make a STOP by hand ---- */
static void half_bit(void) { uint32_t t = DWT->CYCCNT; while (DWT->CYCCNT - t < 40) { } }   /* 5 us at 8 MHz */

static int i2c_recover(void) {                       /* returns how many clocks it took to free SDA, or -1 */
    I2C1->CR1 = 0;                                   /* PE = 0: the pins are ours */
    GPIOB->BSRR = SCL | SDA;                         /* both released (high through the pull-ups) */
    gpio_cfg(GPIOB, 6, GPIO_OUT_OD_2MHZ);            /* SCL: a plain open-drain output */
    gpio_cfg(GPIOB, 7, GPIO_OUT_OD_2MHZ);            /* SDA: released, but we can read it in IDR */
    int n = 0;
    while (!(GPIOB->IDR & SDA) && n < 9) {           /* a slave in the middle of a byte lets go after at most 9 clocks */
        GPIOB->BRR = SCL; half_bit();
        GPIOB->BSRR = SCL; half_bit();
        n++;
    }
    int freed = (GPIOB->IDR & SDA) != 0;
    GPIOB->BRR = SCL; half_bit();                    /* a STOP: SDA low while SCL is low... */
    GPIOB->BRR = SDA; half_bit();
    GPIOB->BSRR = SCL; half_bit();                   /* ...SCL high... */
    GPIOB->BSRR = SDA; half_bit();                   /* ...then SDA rises while SCL is high */
    i2c1_init();                                     /* pins back to the I2C block, SWRST, set-up */
    return freed ? n : -1;
}

int main(void) {
    SysTick_Config(8000000 / 1000);
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_IOPBEN | RCC_APB2ENR_USART1EN;
    RCC->APB1ENR |= RCC_APB1ENR_I2C1EN;
    gpio_cfg(GPIOA, 9, GPIO_AF_PP_2MHZ);
    USART1->BRR = 69; USART1->CR1 = USART_CR1_UE | USART_CR1_TE;
    CoreDebug->DEMCR |= CoreDebug_DEMCR_TRCENA_Msk;
    DWT->CTRL |= DWT_CTRL_CYCCNTENA_Msk;
    i2c1_init();

    uint8_t v;
    int r = i2c_read_reg(0x69, 0x75, &v);            /* nothing at 0x69 */
    uart_puts("0x69: "); uart_puts(why[r]); uart_puts("\r\n");

    for (;;) {                                       /* every 250 ms: read WHO_AM_I, and repair the bus if needed */
        r = i2c_read_reg(0x68, 0x75, &v);
        if (r == I2C_OK) { uart_puts("0x68: ok, "); uart_hex8(v); uart_puts("\r\n"); }
        else {
            uart_puts("0x68: "); uart_puts(why[r]); uart_puts(" -> recovery: ");
            int n = i2c_recover();
            if (n < 0) uart_puts("SDA still low after 9 clocks\r\n");
            else { uart_puts("SDA free after "); uart_putc((char)('0' + n)); uart_puts(" clocks\r\n"); }
        }
        uint32_t t = ms; while (ms - t < 250) { }
    }
}
```

### Line by line

1. `i2c1_init()` sets the pins, resets the block with SWRST, writes FREQ, CCR and TRISE, and enables it. It is called at start-up and after every recovery.
2. `wait_sr1()` returns `I2C_OK` when a wanted flag appears, `I2C_NACK` (after cleaning up) when AF appears, and `I2C_TIMEOUT` after 5 ms.
3. `i2c_start()` first waits up to 5 ms for BUSY to clear: if it does not, the bus is held, and it returns `I2C_BUSY` without even trying a START.
4. `i2c_read_reg()` is lesson 10.4's one-byte read, with every wait going through `wait_sr1()`.
5. `i2c_recover()` does the four steps above; `half_bit()` uses the DWT counter for 5 µs, half a 100 kHz clock.
6. `main` first asks 0x69 (nobody there), then reads 0x68 every 250 ms, and recovers whenever a read fails.

## Try it

[Open in simulator](/simulator/?lesson=stm32-blue-pill-10-5)

### Step by step

1. Add a pushbutton between PB7 and GND. Build and Run: "0x69: NACK", then "0x68: ok, 0x68" four times a second.
2. Hold the button down: "bus busy -> recovery: SDA still low after 9 clocks". In the Logic Analyzer, PB6 shows the nine recovery pulses.
3. Let go: the next read works again.
4. Stop, delete the wire to the MPU-6050's SCL pin, and run again: the reads end in a time-out (the simulator explains that SCL cannot rise), and the program carries on instead of hanging.

### Experiments

- **Without time-outs.** Replace `wait_sr1()` by plain `while` loops and hold the button: the program stops for good.
- **Without SWRST.** Remove the two SWRST lines from `i2c1_init()`. Here the bus recovers anyway, but on a real STM32F103 a glitch can leave BUSY stuck at 1, and only SWRST (or a power cycle) clears it.
- **Retry a NACK.** An EEPROM that is busy writing NACKs its address for a few milliseconds (lesson 10.7). Make the read retry up to 5 times, 1 ms apart, before reporting a NACK.
- **Count errors.** Keep counters for each error kind and print them every 10 seconds: a growing NACK count on a long cable is an early warning.

## Mistakes the simulator catches

- **A START with the bus held low.** What you see: "START waits: the bus is busy because SCL or SDA is held low (shorted to GND, or driven low by another pin)", and without a time-out the program hangs.
- **No pull-ups.** "SCL cannot rise: no pull-up resistor on SCL, so the peripheral waits forever (the firmware hangs, like real hardware)": exactly what the time-outs are for.
- **Waiting for ADDR only.** A missing device makes AF appear instead, and a program that waits only for ADDR never returns.
- **Pins not given back after the recovery.** If PB6 and PB7 stay GPIO outputs, the next START loses arbitration: "arbitration lost (ARLO): SCL and SDA are not set to alternate-function open-drain outputs ...". `i2c1_init()` sets them back.

## Check yourself

1. What happens in the I2C block when a device does not acknowledge its address, and what must the program do?
2. Why is 5 ms a sensible time limit at 100 kHz?
3. Describe how a reset can leave a slave holding SDA low.
4. Why at most nine clock pulses?
5. How is a STOP made with two GPIO pins?
6. Why reset the I2C block with SWRST after a recovery?

### Answers

1. AF (SR1 bit 10) is set instead of ADDR. The program clears AF, sets STOP, and reports the failure instead of waiting for ADDR.
2. One byte takes 0.09 ms; 5 ms is over 50 bytes long, so no correct transfer waits that long for one flag, but a failure is still noticed quickly.
3. The master is reset while the slave is sending a 0 bit (or its ACK): the slave keeps SDA low and waits for the next SCL edge, which never comes.
4. A slave can owe at most the rest of a byte (8 bits) and the ACK slot; after that it releases SDA.
5. With SCL low, pull SDA low; release SCL (high); then release SDA: SDA rises while SCL is high.
6. A glitch on the lines can leave the block's own state (BUSY, its master state) wrong; SWRST puts it back to the reset state.
