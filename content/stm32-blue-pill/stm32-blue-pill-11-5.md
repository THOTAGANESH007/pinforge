---
id: stm32-blue-pill-11-5
course: stm32-blue-pill
status: published
writer: PinForge team
circuit: hc595 PA5 PA7 PA4; pot PA0; btn PA1
test: analog 0 2048; run 5ms; run 100ms; expect hc595 = 0x0F; analog 0 4095; run 50ms; expect hc595 = 0xFF; analog 0 0; run 50ms; expect hc595 = 0x00; press PA1; run 50ms; release PA1; run 30ms; expect serial "mode: scanner"; run 85ms; expect hc595 = 0x02; press PA1; run 50ms; release PA1; analog 0 1000; run 50ms; expect serial "mode: bar graph"; expect hc595 = 0x03
tested: 2026-12-15
seo_title: STM32 Blue Pill lab: 8 LEDs on a 74HC595 over SPI1, a potentiometer bar graph and a running-light scanner
description: Lab for Module 11. Drive 8 LEDs from three pins with a 74HC595 shift register on SPI1: send a byte, wait for the transfer to end, pulse the latch. Turn a potentiometer (ADC1) into a 0-to-8-LED bar graph, switch to a back-and-forth scanner with a debounced button, and see why the latch keeps the LEDs steady.
---
# Lab: 8 LEDs on a 74HC595

## What you will build

A small light show on 8 LEDs, using only three pins of the Blue Pill:

- **Bar graph mode**: turn the potentiometer and 0 to 8 LEDs light, like a volume meter.
- **Scanner mode**: one LED runs back and forth, 80 ms per step.
- A button switches between the two and the Serial Monitor says which mode is on.

```text
mode: bar graph
mode: scanner
mode: bar graph
```

The LEDs hang on a 74HC595 shift register. This lab is the everyday use of the 595: more outputs than the chip has pins to spare, for LEDs, relays, 7-segment digits or the rows of an LED matrix.

### What you will learn

- The complete, safe "write a byte to a 595" routine.
- How to turn an ADC reading into a bar graph.
- A non-blocking step timer for an animation.
- Button handling by sampling every 10 ms.
- How to chain 595s for 16, 24 or more outputs.

### Before you start

Lessons 11.1 and 11.4; lesson 8.2 for the ADC.

## In simple words

> The 595 is a row of 8 switches that the Blue Pill sets with a serial message: 8 bits on two wires, then a "now!" pulse on a third.

Every 10 ms the program decides what the 8 LEDs should show, sends that byte over SPI, waits until it is completely in the 595, and pulses the latch. The LEDs then switch all at once to the new pattern and stay there until the next pulse, no matter what goes on the SPI wires meanwhile.

### Words to know

| Word | Meaning |
|---|---|
| SER, SRCLK, RCLK | The 595's data in (MOSI), shift clock (SCK) and latch clock (here PA4) |
| QA to QH | The 8 outputs (Q0 to Q7) |
| QH' | Serial out: the bit pushed out of the far end, to the next 595 |
| /OE | Output enable: low turns the outputs on (tied to GND on most boards) |
| /SRCLR | Clears the shift register: tied high |
| Bar graph | n LEDs on for a value between 0 and the maximum |

## How it works

### Writing a byte to the 595

```flow
@caption The four steps of leds(): the outputs only change at the last one
w[wait TXE, write DR] -> r[wait RXNE, read DR\n(keeps the flags clean)]
r -> d[wait TXE, then BSY = 0:\nall 8 bits are in the 595]
d -> l[latch pulse on PA4:\nQ0..Q7 = the new byte]
```

Reading DR after each byte, even though the answer is not needed, keeps RXNE and OVR from piling up (lesson 11.4). Waiting for TXE and then BSY before the latch is the end-of-transfer rule: latch too early, and the 595 copies a pattern whose last bits have not arrived.

### Bar graph from the potentiometer

```formula
@caption The 12-bit reading split into 9 bands: 0 to 8 LEDs
n = reading × 9 / 4096       pattern = 2^n − 1       2048 → n = 4 → 0000 1111 = 0x0F
```

| Reading | n | Pattern | LEDs |
|---|---|---|---|
| 0 to 455 | 0 | 0x00 | none |
| 2048 | 4 | 0x0F | Q0 to Q3 |
| 3641 to 4095 | 8 | 0xFF | all |

`(1u << n) - 1` gives n ones: for n = 8 it is 256 − 1 = 0xFF, so the full scale works without a special case.

### The scanner

The position goes 0, 1, ..., 7, 6, ..., 0, 1, ... and the pattern is `1 << pos`. A step happens when `ms` reaches `next_step`; the comparison `(int32_t)(ms - next_step) >= 0` stays correct even when `ms` wraps round after 49 days (lesson 4.2). The loop never waits for the animation, so the button stays responsive.

### The button

The loop runs every 10 ms and reads PA1 once per pass. A real button bounces for a few milliseconds (lesson 2.4); sampling every 10 ms sees it at most once in the bouncy state, so each press is counted once. A press is "down now and up last time".

### More outputs: chaining

```flow
@caption Two 595s in a chain: 16 outputs on the same three pins. Send the far one's byte first, then latch once
mosi[MOSI] -> a[595 #1: SER]
a -> b[595 #1 QH' -> 595 #2 SER]
sck[SCK] -> a
sck -> b
rclk[latch] -> a
rclk -> b
```

Each extra 595 adds 8 outputs and one byte per update: send the last chip's byte first (it travels through the first), then one latch pulse for all. Or set DFF = 1 and send 16 bits in one frame.

### Current and brightness

A 74HC595 is a logic chip, not an LED driver. Its data sheet allows about 6 mA per output for clean logic levels and 70 mA in total through its supply pins. With 8 LEDs lit at once, that is under 9 mA each: 330 Ω resistors at 3.3 V give about 3 to 4 mA per LED, well inside. For brighter LEDs or relays, put a transistor (or a ULN2803 driver) after each output, or use a TPIC6B595, a 595 with strong open-drain outputs.

The /OE pin turns all outputs off when it is high. Driving it with a PWM signal (lesson 7.1) dims all 8 LEDs at once, without touching the data.

## The registers, explained

| Register | Value | Meaning |
|---|---|---|
| SPI1_CR1 | MSTR, BR = 010, SSM, SSI, SPE | master, 1 MHz, mode 0, software NSS |
| GPIOA PA5, PA7 | 0xB | SCK and MOSI: alternate-function push-pull |
| GPIOA PA4 | 0x2 | latch: ordinary output |
| GPIOA PA1 | 0x8, ODR bit 1 = 1 | button input with pull-up |
| GPIOA PA0 | 0x0 | analog input |
| ADC1_SMPR2 | SMP0 = 111 | 239.5 cycles |

### The pattern for a bar of 5

```bits
pattern for n = 5
7:5 Q7..Q5 = 000 off
4:0 Q4..Q0 = 11111 on
```

## The code

```c
#include <stdint.h>
#include "stm32f1.h"

static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }

static void uart_putc(char c) { while (!(USART1->SR & USART_SR_TXE)) { } USART1->DR = (uint8_t)c; }
static void uart_puts(const char *s) { while (*s) uart_putc(*s++); }

#define LATCH (1u << 4)                              /* PA4 -> 74HC595 RCLK */
#define BTN   (1u << 1)                              /* PA1, to GND when pressed */

/* ---- the 74HC595: one byte out, then a latch pulse (lessons 11.1 and 11.4) ---- */
static void leds(uint8_t pattern) {
    while (!(SPI1->SR & SPI_SR_TXE)) { }
    SPI1->DR = pattern;
    while (!(SPI1->SR & SPI_SR_RXNE)) { }
    (void)SPI1->DR;                                  /* read what came back, so RXNE and OVR stay clear */
    while (!(SPI1->SR & SPI_SR_TXE)) { }
    while (SPI1->SR & SPI_SR_BSY) { }                /* the byte is completely in the 595 */
    GPIOA->BSRR = LATCH;                             /* RCLK rising edge: Q0..Q7 take it */
    GPIOA->BRR = LATCH;
}

/* ---- the potentiometer on PA0: one ADC1 conversion (lesson 8.2) ---- */
static uint32_t pot(void) {
    ADC1->CR2 |= ADC_CR2_ADON;                       /* ADON again: convert */
    while (!(ADC1->SR & ADC_SR_EOC)) { }
    return ADC1->DR;
}

int main(void) {
    SysTick_Config(8000000 / 1000);
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_USART1EN | RCC_APB2ENR_SPI1EN | RCC_APB2ENR_ADC1EN;
    gpio_cfg(GPIOA, 9, GPIO_AF_PP_2MHZ);
    USART1->BRR = 69; USART1->CR1 = USART_CR1_UE | USART_CR1_TE;

    gpio_cfg(GPIOA, 5, GPIO_AF_PP_50MHZ);            /* SCK -> SRCLK */
    gpio_cfg(GPIOA, 7, GPIO_AF_PP_50MHZ);            /* MOSI -> SER */
    gpio_cfg(GPIOA, 4, GPIO_OUT_PP_2MHZ);            /* latch -> RCLK */
    SPI1->CR1 = SPI_CR1_MSTR | (2u << SPI_CR1_BR_Pos) | SPI_CR1_SSM | SPI_CR1_SSI | SPI_CR1_SPE;   /* 1 MHz, mode 0 */

    gpio_cfg(GPIOA, 0, GPIO_ANALOG);                 /* the pot */
    ADC1->CR2 = ADC_CR2_ADON;
    uint32_t t = ms; while (ms - t < 2) { }
    ADC1->CR2 |= ADC_CR2_CAL; while (ADC1->CR2 & ADC_CR2_CAL) { }
    ADC1->SMPR2 = 7u << ADC_SMPR2_SMP0_Pos;          /* 239.5 cycles: plenty for a pot */

    GPIOA->BSRR = BTN;
    gpio_cfg(GPIOA, 1, GPIO_IN_PULL);                /* the button, with its pull-up */

    int scanner = 0, pos = 0, dir = 1, was_down = 0;
    uint32_t next_step = 0;
    uart_puts("mode: bar graph\r\n");
    for (;;) {
        t = ms; while (ms - t < 10) { }              /* every 10 ms: also debounces the button */
        int down = !(GPIOA->IDR & BTN);
        if (down && !was_down) {                     /* a new press */
            scanner = !scanner;
            uart_puts(scanner ? "mode: scanner\r\n" : "mode: bar graph\r\n");
        }
        was_down = down;

        if (!scanner) {                              /* 0 to 8 LEDs, following the knob */
            uint32_t n = pot() * 9 / 4096;           /* 0 .. 8 */
            leds((uint8_t)((1u << n) - 1));          /* n = 8 gives 0xFF */
        } else if ((int32_t)(ms - next_step) >= 0) { /* one LED running back and forth, 80 ms per step */
            next_step = ms + 80;
            leds((uint8_t)(1u << pos));
            if (pos + dir < 0 || pos + dir > 7) dir = -dir;
            pos += dir;
        }
    }
}
```

### Line by line

1. `leds()` sends one byte, reads the reply, waits for the end of the transfer and pulses the latch.
2. `pot()` starts one ADC conversion with a second ADON write and returns the result.
3. `main` sets up the USART, SPI1 at 1 MHz, the latch pin, the ADC with calibration, and the button with its pull-up.
4. The loop runs every 10 ms. A new press toggles the mode and prints it.
5. Bar graph: reading × 9 / 4096 gives 0 to 8, and `(1u << n) - 1` that many ones.
6. Scanner: every 80 ms, show `1 << pos` and move `pos`, turning round at 0 and 7.

## Try it

[Open in simulator](/simulator/?lesson=stm32-blue-pill-11-5)

### Step by step

1. Build and Run. Turn the potentiometer: the bar follows.
2. Press the button: the scanner runs. Press again: back to the bar.
3. In the Logic Analyzer, look at one update: 8 clocks on PA5, data on PA7, then the short pulse on PA4.

### Experiments

- **Latch once a second.** Keep sending the byte every 10 ms but pulse the latch only once a second: the bar now jumps once a second, although new bytes reach the 595 a hundred times as often.
- **A dot instead of a bar.** Show only the top LED of the bar: `1 << (n - 1)` (and nothing for n = 0).
- **Speed from the knob.** In scanner mode, let the potentiometer set the step time from 20 to 200 ms.
- **Mirror it.** Set LSBFIRST: the bar grows from the other end.

## Mistakes the simulator catches

- **SCK or MOSI not alternate-function.** The simulator says SPI1's frames do not reach its pins, and the LEDs stay dark.
- **SPI mode 1 or 2.** The 595 shifts on rising edges: with CPHA set and CPOL clear (mode 1) the simulator reports that the 595 cannot follow that mode, and the outputs freeze.
- **No SSI.** "SPI1: mode fault (MODF) ..." and nothing more is sent.
- **ADC1's clock off.** "ADC1 was written while its clock is off: set RCC->APB2ENR bit 9 (ADC1EN) first." The bar never moves.

## Check yourself

1. Why do the LEDs not flicker while a new byte is being shifted in?
2. Which value of n gives 0xFF, and how does `(1u << n) - 1` produce it?
3. Why is the button read only every 10 ms?
4. Why does `leds()` read DR even though it does not use the answer?
5. How many pins and how many bytes per update are needed for 24 LEDs with 595s?
6. What would happen if the latch pulse came before BSY = 0?

### Answers

1. The outputs only change on the latch's rising edge, after all 8 bits are in.
2. n = 8: 1 << 8 = 256, and 256 − 1 = 255 = 0xFF.
3. Sampling every 10 ms sees a bouncing contact at most once in its bouncy state, so one press counts once, and it costs nothing.
4. So the RX buffer is emptied each time: no RXNE left over, no OVR.
5. Still three pins (SER, SRCLK, RCLK) for three chained 595s; three bytes per update.
6. The 595 would copy a pattern whose last bits had not been shifted in yet.
