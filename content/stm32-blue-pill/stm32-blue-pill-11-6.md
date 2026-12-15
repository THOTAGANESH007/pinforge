---
id: stm32-blue-pill-11-6
course: stm32-blue-pill
status: published
writer: PinForge team
circuit: mcp3008 PA5 PA7 PA6 PB0
test: mcp 0 1.65; mcp 1 0.5; mcp 2 3.3; mcp 7 1.0; run 5ms; run 100ms; expect serial "CH0   512  1652 mV\r\nCH1   155   500 mV\r\nCH2  1023  3300 mV\r\nCH3     0     0 mV"; expect serial "CH7   310  1000 mV"; expect serial "CH0 - CH1 (differential):  356  1148 mV"; expect serial "readings a second, average 512"
tested: 2026-12-15
seo_title: STM32 Blue Pill lab: read all eight channels of an MCP3008 10-bit SPI ADC, single-ended and differential, and measure its sample rate
description: Lab for Module 11. Read an MCP3008 ADC on SPI1 with a software chip select: the start bit, the SGL/DIFF and channel bits, the null bit and the 10-bit result packed into a 3-byte exchange; all 8 channels in millivolts, the CH0 − CH1 differential pair, and the sample rate measured with the DWT cycle counter. When an external ADC is worth it next to the STM32's own.
---
# Lab: read an MCP3008

## What you will build

An 8-channel voltmeter: the program reads every input of an MCP3008, a 10-bit ADC on SPI, prints raw codes and millivolts, measures one input against another, and times itself:

```text
MCP3008 on SPI1 at 1 MHz, VREF 3.3 V
CH0   512  1652 mV
CH1   155   500 mV
CH2  1023  3300 mV
CH3     0     0 mV
...
CH7   310  1000 mV
CH0 - CH1 (differential):  356  1148 mV
100 readings of CH0 in 3963 us: about 25233 readings a second, average 512
```

### What you will learn

- The MCP3008's serial protocol, bit by bit, and how it fits into three SPI bytes.
- Single-ended and differential (pseudo-differential) inputs.
- Why /CS must go high between conversions.
- How fast the conversion is, and what limits it in this program.
- When an external ADC makes sense next to the STM32's own.

### Before you start

Lessons 11.2 (modes, and the 3-byte read in brief) and 11.4.

## In simple words

> The MCP3008 is a voltmeter on a chip with 8 inputs. You select it, tell it which input to measure, and it sends back the result, one bit per clock, while you keep clocking.

All of this happens inside one SPI exchange of 24 clocks. The first bits the master sends say "start, single-ended, channel 3"; the chip then samples that input, converts it, and puts the 10 result bits out on DOUT, most significant first. By sending 7 zeros before the start bit, the program makes the result fall exactly into the last 10 bits of the three bytes.

### Words to know

| Word | Meaning |
|---|---|
| Start bit | The first 1 the MCP3008 sees after /CS goes low |
| SGL/DIFF | 1: single-ended (input against ground); 0: differential (a pair) |
| D2, D1, D0 | The channel number (or the pair) |
| Null bit | One 0 the chip sends just before the result |
| B9..B0 | The 10-bit result, most significant bit first |
| VREF | The voltage that reads 1 023: 3.3 V here |

## How it works

### Three bytes, 24 clocks

| Clocks | MOSI (to the chip) | MISO (from the chip) |
|---|---|---|
| 1 to 7 | 0 (leading zeros, ignored) | high impedance |
| 8 | 1: start bit | high impedance |
| 9 | SGL/DIFF | high impedance |
| 10 to 12 | D2, D1, D0 | high impedance |
| 13 | don't care: the chip samples the input | high impedance |
| 14 | don't care | null bit (0) |
| 15 to 24 | don't care | B9 to B0 |

```bits
the three bytes for channel 0, single-ended
23:16 byte 1 sent = 00000001 7 zeros + start bit
15:12 byte 2 sent, high nibble = 1000 SGL = 1, D2..D0 = 000
11:0 rest = 0 don't care
```

So the result is ((byte 2 & 3) << 8) | byte 3. The chip goes on sending the result again, least significant bit first, if the clocks continue; the program simply stops after 24.

### Single-ended and differential

| SGL/DIFF | D2 D1 D0 | Measures |
|---|---|---|
| 1 | 000 to 111 | CH0 to CH7, each against ground |
| 0 | 000 | CH0 (+) against CH1 (−) |
| 0 | 001 | CH1 (+) against CH0 (−) |
| 0 | 010 to 111 | the pairs CH2/CH3, CH4/CH5, CH6/CH7 |

The "differential" mode is pseudo-differential: the result is (IN+ − IN−) / VREF × 1 023, and a negative difference reads 0, not a negative number. It removes a common offset, such as the voltage of a sensor's reference output: 1.65 V − 0.5 V = 1.15 V reads 356.

### /CS frames each conversion

The MCP3008 starts every conversion fresh when /CS falls, and finishes it when /CS rises. If /CS stays low, the next byte is taken as part of the old conversion. So `mcp3008()` drives /CS low before the first byte and high after the end-of-transfer check (TXE, then BSY): one conversion per /CS pulse.

### How fast?

```formula
@caption The MCP3008 needs 18 clocks per conversion at the least (data sheet), so its sample rate is the clock / 18 at best
f_sample ≤ f_CLK / 18:       1 MHz / 18 = 55 600 per second (at 5 V the chip allows 3.6 MHz: 200 000 per second)
```

The program measures 25 000 per second: each reading is 24 clocks (not 18) plus the byte-by-byte loop and the /CS handling, about 40 µs in all. The data sheet's clock limit depends on the supply: 3.6 MHz at 5 V, 1.35 MHz at 2.7 V. At 3.3 V, 1 MHz is a safe choice.

### Driving the inputs

The MCP3008 samples onto a small capacitor (about 20 pF) during 1.5 clocks. A source with a high resistance cannot charge it in time: the reading comes out low, as with the STM32's own ADC (lesson 8.4). Keep the source resistance low (the data sheet asks for under 1 kΩ at full speed) or add a capacitor of 100 nF or so on the input.

### Why an external ADC?

The STM32F103 already has two 12-bit ADCs. An MCP3008 adds 8 more inputs, a separate reference (VREF can be any voltage up to VDD, for example a precise 2.5 V reference), inputs far from the microcontroller (the SPI wires carry digital data, which is less sensitive to noise than a long analog wire), and the same parts on any microcontroller, even one without an ADC.

## The registers, explained

| Register | Value | Meaning |
|---|---|---|
| SPI1_CR1 | MSTR, BR = 010, SSM, SSI, SPE | master, 1 MHz, mode 0 (the MCP3008 also takes mode 3) |
| GPIOA PA5, PA7 | 0xB | SCK, MOSI |
| GPIOA PA6 | 0x4 | MISO, floating input |
| GPIOB PB0 | 0x2, high | /CS |
| DWT->CYCCNT | | the timing of 100 readings |

### The second byte, differential CH0 − CH1

```bits
byte 2 for a differential CH0 - CH1 reading
7 SGL/DIFF = 0 differential
6:4 D2..D0 = 000 pair CH0 (+), CH1 (-)
3:0 rest = 0000 don't care
```

## The code

```c
#include <stdint.h>
#include "stm32f1.h"

static void uart_putc(char c) { while (!(USART1->SR & USART_SR_TXE)) { } USART1->DR = (uint8_t)c; }
static void uart_puts(const char *s) { while (*s) uart_putc(*s++); }
static void uart_uint(uint32_t v, int width) {       /* right-aligned in width characters */
    char b[11]; int i = 0; do { b[i++] = '0' + v % 10; v /= 10; } while (v);
    for (int k = i; k < width; k++) uart_putc(' ');
    while (i) uart_putc(b[--i]);
}

#define CS (1u << 0)                                 /* PB0 -> MCP3008 /CS */
#define VREF_MV 3300u                                /* VREF is wired to 3.3 V */

static uint8_t spi_xfer(uint8_t out) {
    while (!(SPI1->SR & SPI_SR_TXE)) { }
    SPI1->DR = out;
    while (!(SPI1->SR & SPI_SR_RXNE)) { }
    return (uint8_t)SPI1->DR;
}

/* one conversion. single = 1: channel ch against ground; single = 0: a pair, ch = 0 means CH0 (+) against CH1 (-) */
static uint32_t mcp3008(uint32_t single, uint32_t ch) {
    GPIOB->BRR = CS;                                 /* /CS low: the MCP3008 starts listening (and samples later) */
    spi_xfer(0x01);                                  /* 7 leading zeros, then the start bit */
    uint8_t hi = spi_xfer((uint8_t)((single << 7) | (ch << 4)));   /* SGL/DIFF, D2, D1, D0; back: null bit, B9, B8 */
    uint8_t lo = spi_xfer(0x00);                     /* back: B7..B0 */
    while (!(SPI1->SR & SPI_SR_TXE)) { }
    while (SPI1->SR & SPI_SR_BSY) { }
    GPIOB->BSRR = CS;                                /* /CS high: the conversion is over, the next one starts fresh */
    return ((uint32_t)(hi & 3) << 8) | lo;
}

int main(void) {
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_IOPBEN | RCC_APB2ENR_USART1EN | RCC_APB2ENR_SPI1EN;
    gpio_cfg(GPIOA, 9, GPIO_AF_PP_2MHZ);
    USART1->BRR = 69; USART1->CR1 = USART_CR1_UE | USART_CR1_TE;
    CoreDebug->DEMCR |= CoreDebug_DEMCR_TRCENA_Msk;
    DWT->CTRL |= DWT_CTRL_CYCCNTENA_Msk;

    gpio_cfg(GPIOA, 5, GPIO_AF_PP_50MHZ);            /* SCK  -> CLK */
    gpio_cfg(GPIOA, 7, GPIO_AF_PP_50MHZ);            /* MOSI -> DIN */
    gpio_cfg(GPIOA, 6, GPIO_IN_FLOATING);            /* MISO <- DOUT */
    GPIOB->BSRR = CS;
    gpio_cfg(GPIOB, 0, GPIO_OUT_PP_2MHZ);            /* /CS, idle high */
    SPI1->CR1 = SPI_CR1_MSTR | (2u << SPI_CR1_BR_Pos) | SPI_CR1_SSM | SPI_CR1_SSI | SPI_CR1_SPE;   /* 1 MHz, mode 0 */

    uart_puts("MCP3008 on SPI1 at 1 MHz, VREF 3.3 V\r\n");
    for (uint32_t ch = 0; ch < 8; ch++) {
        uint32_t code = mcp3008(1, ch);
        uart_puts("CH"); uart_uint(ch, 1); uart_uint(code, 6); uart_uint((code * VREF_MV + 511) / 1023, 6); uart_puts(" mV\r\n");
    }
    uint32_t d = mcp3008(0, 0);
    uart_puts("CH0 - CH1 (differential):"); uart_uint(d, 5); uart_uint((d * VREF_MV + 511) / 1023, 6); uart_puts(" mV\r\n");

    uint32_t t0 = DWT->CYCCNT, sum = 0;
    for (int i = 0; i < 100; i++) sum += mcp3008(1, 0);
    uint32_t us = (DWT->CYCCNT - t0) / 8u;
    uart_puts("100 readings of CH0 in "); uart_uint(us, 1); uart_puts(" us: about "); uart_uint(100000000u / us, 1);
    uart_puts(" readings a second, average "); uart_uint(sum / 100, 1); uart_puts("\r\n");
    for (;;) { }
}
```

### Line by line

1. `uart_uint()` prints a number right-aligned, so the table's columns line up.
2. `mcp3008()` takes the mode (single or differential) and the channel, pulls /CS low, exchanges the three bytes, ends the transfer, raises /CS, and builds the 10-bit result.
3. `main` sets up SPI1 at 1 MHz with a software chip select on PB0.
4. It prints all 8 channels as code and millivolts: mV = code × 3 300 / 1 023, rounded.
5. It reads CH0 against CH1 in differential mode.
6. It times 100 readings with the DWT counter and prints the rate and the average.

## Try it

[Open in simulator](/simulator/?lesson=stm32-blue-pill-11-6)

### Step by step

1. Build and Run: the table appears; channel 0 follows the potentiometer.
2. Turn the potentiometer and run again: CH0 and the differential reading change.
3. In the Logic Analyzer, find one reading: /CS low on PB0, 24 clocks on PA5, the start bit on PA7, the result on PA6 in the last 10 clocks.

### Experiments

- **Faster.** Set BR = 001 (2 MHz): within the chip's limits at 3.3 V? Check the data sheet; measure the new rate.
- **Average 16 readings** per channel and compare the noise on a real board.
- **Swap the pair.** Differential with D2..D0 = 001 (CH1 − CH0): 0 here, since the difference is negative.
- **Keep /CS low.** Remove the /CS toggling between readings: the second reading is wrong, because the chip is still in the first conversion.

## Mistakes the simulator catches

- **/CS never goes low.** The MCP3008 never listens: every reading is 0.
- **Only two bytes.** The 10 bits do not fit: the low byte never arrives.
- **The wrong SPI mode.** Modes 1 and 2 give 0 here (lesson 11.2).
- **No SSI.** "SPI1: mode fault (MODF) ..." and SPI1 stops.

## Check yourself

1. Why does the first byte sent hold 7 zeros before the start bit?
2. Write the second byte for a single-ended reading of channel 5.
3. CH4 = 2.0 V and CH5 = 2.4 V. What does the differential pair CH4 (+) / CH5 (−) read?
4. Why must /CS rise between two conversions?
5. At most how many conversions per second can an MCP3008 do with a 2 MHz clock?
6. A sensor with a 47 kΩ output reads 10 % low on the MCP3008. Why, and what helps?

### Answers

1. So that the 10 result bits land exactly in the last 10 clocks of the 3 bytes: bits 1:0 of byte 2 and all of byte 3.
2. SGL = 1, D2..D0 = 101: 1101 0000 = 0xD0.
3. 0: the difference is negative, and the pseudo-differential input reads 0 for that.
4. The chip starts a conversion on /CS falling and ends it on /CS rising; without the rise it never starts a new one.
5. 2 MHz / 18 = about 111 000 (fewer with 24 clocks and the loop around them).
6. The sample capacitor cannot charge through 47 kΩ in 1.5 clocks: use a slower clock, a buffer (op-amp), or a capacitor on the input.
