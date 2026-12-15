---
id: stm32-blue-pill-10-8
course: stm32-blue-pill
status: published
writer: PinForge team
circuit: rtc PB7 PB6; lux PB7 PB6
starter: yes
test: run 20ms; expect serial "weather station"
tested: 2026-12-15
seo_title: STM32 Blue Pill Module 10 test: an I2C weather station with a DS3231 temperature and a BH1750 light sensor that survives a sensor being unplugged
description: The Module 10 test. Two I2C modules share I2C1 on PB6/PB7: a DS3231 (temperature in registers 0x11 and 0x12, signed quarters of a degree) and a BH1750 light sensor. Run the bus at 100 kHz, print "temp T C, light L lx" every second, report a missing sensor without hanging, and set the light sensor up again when it comes back. Plan it, write it from the starter, pass the automatic checks.
---
# Module test: weather station

## What you will build

A small weather station on one I2C bus. Every second it prints the temperature from a DS3231 clock module and the light level from a BH1750 sensor:

```text
weather station
temp 21.25 C, light 340 lx
temp 21.25 C, light 340 lx
temp -5.75 C, light 12000 lx
temp -5.75 C, light sensor missing
temp -5.75 C, light sensor starting
temp -5.75 C, light 80 lx
```

The test is not only about reading two sensors. During the check the world changes: the temperature drops below zero, the light rises to 12 000 lx, and then the light sensor is **unplugged for a second** and plugged back in. Your station must report the missing sensor, keep running, and bring the sensor back into service. That is what Module 10 has been building up to: transfers that check every flag and never hang.

### What you will learn

- How to combine lessons 10.2 to 10.5 into one robust transfer function.
- Reading a signed, fractional temperature from the DS3231.
- Starting and reading the BH1750 light sensor.
- Keeping per-sensor state so a device that comes back is set up again.

### Before you start

All of Module 10, especially 10.4 (two-byte reads with POS) and 10.5 (NACKs and time-outs).

## In simple words

> Once a second: ask the clock module "what is your temperature?" and the light sensor "how bright is it?", and print both answers. If one of them does not answer, say so and ask again next second. If it answers again after a silence, it has been unplugged and forgotten what you told it: tell it again before you trust its numbers.

Both modules share the same two wires: the DS3231 answers at 0x68, the BH1750 at 0x23. Every reading is the same pattern: write a register number or command, then read two bytes. So the heart of the program is one function, `i2c_xfer()`, that writes some bytes, optionally reads two, and returns an error code instead of getting stuck.

### Words to know

| Word | Meaning |
|---|---|
| DS3231 | A real-time clock with a temperature sensor (for its own crystal compensation) |
| 0x11, 0x12 | The DS3231's temperature: whole degrees (signed) and quarters (bits 7:6) |
| BH1750 | A digital light sensor, result in lux |
| 0x10 | BH1750 command: continuous measurement, 1 lx resolution |
| lux | Unit of light falling on a surface: a room 300, daylight 10 000 and more |

## How it works

### The plan

```flow
@caption One transfer function for everything, and a little state per sensor
init[I2C1 at 100 kHz\nprint the banner] -> start[send 0x10 to the BH1750]
start -> wait[every second\n(first at 0.5 s)]
wait -> t[DS3231: write 0x11,\nread 2 bytes]
t -> l{light sensor\nneeds set-up?}
l -> setup[send 0x10:\nprint sensor starting]
l -> rd[read 2 bytes:\nlux = count x 10 / 12]
setup -> line[print the line]
rd -> line
line -> wait
```

### The transfer function

The starter asks for `i2c_xfer(addr, w, nw, r, nr)`: START, address + W, `nw` bytes, and then, if `nr` is 2, a repeated START, address + R, and two bytes read with the POS method (lesson 10.4). Every wait checks for AF (NACK) and a time limit (lesson 10.5). On any error: clear AF, STOP, return non-zero.

The BH1750 has no registers: it is read with **no** write part at all, only START, address + R and two bytes. With `nw = 0` the function must skip straight to the reading part (a START with R/W = 1 instead of the repeated START).

### The DS3231's temperature

```bits
DS3231 0x11 and 0x12 (−5.75 °C)
15:8 0x11 = 11111010 −6 as a signed byte (int8_t)
7:6 0x12 bits 7:6 = 01 +1 quarter
5:0 0x12 bits 5:0 = 000000 unused
```

The two registers together are a 10-bit two's complement number of quarter degrees: `(int8_t)r[0] * 4 + (r[1] >> 6)`. For −5.75 °C that is −6 × 4 + 1 = −23 quarters. Print it as degrees with two decimals: −23 / 4 = −5 remainder −3, so "-5.75". Handle the sign separately: print "-" and work with the positive value, otherwise the remainder's sign gets in the way. Reading 0x11 as unsigned turns −6 into 250 and −5.75 into 250.25 °C: the checker recognises that mistake.

### The BH1750

| Step | Bytes | Meaning |
|---|---|---|
| Start | write 0x10 | continuous high-resolution mode: a new result every 120 ms |
| Read | read 2 bytes | the count, high byte first |
| Convert | lux = count × 10 / 12 | the data sheet's count / 1.2 |

After it loses power, the BH1750 is back in its power-down state: it answers its address, but reads 0 until it is given 0x10 again. And its first result after the command takes up to 180 ms. That is why the station prints "sensor starting" for that second instead of a wrong 0.

### What the checks measure

| Time | The world | Expected line |
|---|---|---|
| 0.5 s, 1.5 s | 21.25 °C, 340 lx | temp 21.25 C, light 340 lx |
| 2.5 s | −5.75 °C, 12 000 lx | temp -5.75 C, light 12000 lx |
| 3.5 s | the light sensor is unplugged | temp -5.75 C, light sensor missing |
| 4.5 s | it is back (and has forgotten 0x10) | temp -5.75 C, light sensor starting |
| 5.5 s | 80 lx | temp -5.75 C, light 80 lx |

| Check | Passes when |
|---|---|
| I2C1 on PB6 and PB7, open-drain, enabled | both pins are 0xE (or 0xD/0xF) in GPIOB_CRL and PE = 1 |
| The bus runs at 100 kHz | FREQ = 8, standard mode, CCR giving 100 kHz ± 5 % |
| A line every second | 5 or 6 "temp" lines in 5.8 s |
| temp 21.25 C, light 340 lx | the first line is exactly that |
| Below zero and bright | "temp -5.75 C" and "light 12000 lx" appear |
| A missing sensor is reported, and the station goes on | "temp -5.75 C, light sensor missing", and lines continue |
| The sensor is set up again when it comes back | "light 80 lx" appears |

## The registers, explained

### I2C1 at 100 kHz (TODO 1)

| Register | Value | Meaning |
|---|---|---|
| RCC_APB1ENR bit 21 | 1 | I2C1's clock |
| GPIOB_CRL PB6, PB7 | 0xE | alternate-function open-drain |
| I2C1_CR2 | 8 | FREQ: PCLK1 = 8 MHz |
| I2C1_CCR | 40 | standard mode, 8 MHz / (2 × 40) = 100 kHz |
| I2C1_TRISE | 9 | 1 000 ns × 8 MHz + 1 |
| I2C1_CR1 | PE (then ACK, POS, START, STOP as needed) | on |

### The flags every wait must watch

| Flag | In | Meaning for this program |
|---|---|---|
| SB | SR1 bit 0 | START done: send the address |
| ADDR | SR1 bit 1 | the device answered: read SR2 |
| TXE / BTF | SR1 bits 7 / 2 | send the next byte / both bytes in, read them |
| AF | SR1 bit 10 | NACK: the sensor is missing; clear it, STOP, return an error |

## The code

This is the starter. Fill in the four TODOs.

```c
#include <stdint.h>
#include "stm32f1.h"

/* Weather station: I2C1 (SCL PB6, SDA PB7), DS3231 at 0x68 (temperature in 0x11 and 0x12), BH1750 at 0x23.
   USART1 (PA9) at 115200 baud. 8 MHz HSI, PCLK1 = 8 MHz. */
static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }
static void putc_(char c) { while (!(USART1->SR & 0x80)); USART1->DR = c; }
static void puts_(const char *s) { while (*s) putc_(*s++); }
static void put_uint(uint32_t v) { char b[10]; int n = 0; do { b[n++] = '0' + v % 10; v /= 10; } while (v); while (n) putc_(b[--n]); }

/* TODO 2: int i2c_xfer(uint8_t addr, const uint8_t *w, int nw, uint8_t *r, int nr): START, address + W, nw bytes,
           then (if nr is 2) repeated START, address + R, 2 bytes (the POS method), STOP; return 0 or an error, never hang */

int main(void) {
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_IOPBEN | RCC_APB2ENR_USART1EN;
    gpio_cfg(GPIOA, 9, GPIO_AF_PP_2MHZ); USART1->BRR = 69; USART1->CR1 = (1u << 13) | (1u << 3);
    SysTick->LOAD = 8000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;
    /* TODO 1: I2C1 clock, PB6 / PB7 alternate-function open-drain, FREQ, CCR and TRISE for 100 kHz, enable */
    puts_("weather station\r\n");

    /* TODO 3: start the BH1750 (0x10) */
    uint32_t next_at = 500;
    for (;;) {
        while (ms < next_at) { }
        next_at += 1000;
        /* TODO 4: read both sensors and print "temp T C, light L lx" (or "sensor missing" / "sensor starting") */
    }
}
```

### Line by line

1. The starter sets up USART1, SysTick (1 ms) and the printing helpers, and prints the banner.
2. TODO 1 is lesson 10.2's set-up for 100 kHz.
3. TODO 2 is the transfer function: lessons 10.3, 10.4 and 10.5 together.
4. TODO 3 starts the light sensor once; remember whether it worked.
5. TODO 4 runs once a second: temperature, then light (setting the sensor up again if it was missing), then the line.

## Try it

[Open in simulator](/simulator/?problem=bp-10-8)

### Step by step

1. Open the module test and read the task, the steps and the hints.
2. Write TODO 1 and a first `i2c_xfer()`, and print only the temperature. Build, run, check the first line.
3. Add the light sensor, then the error handling: try deleting the BH1750's SDA wire while stopped and running again: "sensor missing", and the station keeps running.
4. Press **Check my work** and read the first failing check's message.

### Extensions

- **Add the time.** The DS3231's registers 0x00 to 0x06 hold seconds to year in BCD: print "12:34:56" at the start of each line.
- **Log to the EEPROM.** Store the last 32 readings in the module's AT24C32 (lesson 10.7), and print them at start-up.
- **Min and max.** Keep the lowest and highest temperature since start.
- **Fast mode.** Both modules support 400 kHz: switch and compare the bus time on the Logic Analyzer.

## Mistakes the simulator catches

- **Pins not open-drain.** "PB6 is set to 0x... : I2C pins must be alternate-function open-drain (GPIO_AF_OD_2MHZ, 0xE)."
- **The wrong speed.** "CCR = 30 gives 133 kHz: in standard mode f = 8 MHz / (2 x CCR), so CCR = 40."
- **Unsigned temperature.** "-5.75 C comes out as 250.25 C: register 0x11 is signed, use (int8_t)."
- **Hanging on a NACK.** "After the light sensor was unplugged (3 to 4 s) the station printed nothing more: a NACK (AF in SR1) must end the transfer with STOP and return an error."
- **Not setting the sensor up again.** "After it came back the sensor reads 0: it forgot its settings while unplugged. Send 0x10 again, and skip its reading for that second (\"sensor starting\")."

## Check yourself

1. Why can one function serve both sensors?
2. How is −0.25 °C stored in 0x11 and 0x12, and how do you print it?
3. Why does the BH1750 read need no write part?
4. What must happen inside `i2c_xfer()` when AF is set?
5. Why print "sensor starting" instead of the reading, the first second after the sensor returns?
6. The station hangs as soon as the light sensor is unplugged. Which wait is most likely missing its AF check?

### Answers

1. Every reading is "write some bytes, read two"; only the address, the bytes written and the number written change.
2. −1 quarter: 0x11 = 0xFF (−1 as a signed byte) and 0x12 = 0xC0 (3 quarters), −4 + 3 = −1. Print "-" then 0.25: "-0.25".
3. It has no registers: in continuous mode, every read returns the latest result.
4. Clear AF (write 0), set STOP, and return an error code to the caller.
5. Its first result after the command takes over 120 ms and it read 0 until then; a 0 lx line would be wrong.
6. The wait for ADDR after the address byte: the missing sensor NACKs its address, so AF comes instead of ADDR.
