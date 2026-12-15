---
id: stm32-blue-pill-11-7
course: stm32-blue-pill
status: published
writer: PinForge team
starter: yes
test: run 20ms; expect input PA5
tested: 2026-12-15
seo_title: STM32 Blue Pill Module 11 test: eight colour bars on an ST7735 TFT over SPI1, with DC, CS and RST, COLMOD, CASET, RASET and RAMWR in RGB565
description: The Module 11 test. Start a 1.8 inch ST7735 colour display on SPI1 (SCK PA5, MOSI PA7, CS PA4, DC PA3, RST PA2): hardware reset, SLPOUT and its 120 ms wait, COLMOD for 16-bit pixels, DISPON; then fill the screen with eight vertical colour bars using CASET, RASET and RAMWR, pixels in RGB565 sent high byte first. Plan it, write it from the starter, pass the automatic checks.
---
# Module test: TFT colour bars

## What you will build

A 1.8" colour display, 128 × 160 pixels, showing the classic test pattern: eight vertical bars, 16 pixels wide, from left to right white, yellow, cyan, green, magenta, red, blue and black.

The display is an ST7735 module on SPI1. It is the most demanding SPI device in this module: it needs extra control lines (data/command, reset), a start-up sequence with timing, and 40 960 bytes of pixel data for one screen. Get one detail wrong (a mode, a wait, a byte order, the moment DC changes) and the screen stays white, or shows the wrong colours.

### What you will learn

- How a display controller is driven: commands, parameters and pixel data.
- The DC (data/command) line, and why it must only change when SPI is idle.
- The ST7735 start-up sequence: reset, SLPOUT, COLMOD, DISPON.
- Drawing a rectangle: CASET, RASET, RAMWR.
- The RGB565 colour format.

### Before you start

All of Module 11, especially lesson 11.4 (the end-of-transfer rule).

## In simple words

> The display has its own memory: one 16-bit cell per pixel. You first say "the following goes into columns 16 to 31, rows 0 to 159", then send the colours, and the display fills that rectangle cell by cell, row after row.

Everything you send is either a **command** (a byte saying what to do) or **data** (the command's parameters, or pixels). The display tells them apart with one extra wire, **DC**: low for a command byte, high for data. Since SPI sends a byte in the background, the program must wait until a byte has completely left before it changes DC for the next one, otherwise the display reads the end of a command as data, or the reverse.

### Words to know

| Word | Meaning |
|---|---|
| ST7735 | The controller chip on most 1.8" 128 × 160 TFT modules |
| DC (or A0, RS) | Data/command: low = command byte, high = data byte |
| RST | Hardware reset, active low |
| SLPOUT (0x11) | Wake the display from its power-up sleep; wait 120 ms |
| COLMOD (0x3A) | Pixel format: 0x05 = 16 bits per pixel |
| CASET / RASET (0x2A / 0x2B) | The column / row range of the next writes |
| RAMWR (0x2C) | "Pixel data follows" |
| DISPON (0x29) | Switch the picture on |
| RGB565 | 16-bit colour: 5 bits red, 6 green, 5 blue |

## How it works

### The plan

```flow
@caption The four TODOs: set up, the helpers, the start-up sequence, the bars
t1[TODO 1: CS, DC, RST high;\nSPI1 master, mode 0, 4 MHz] -> t2[TODO 2: tx, cmd, tx16, fill]
t2 -> t3[TODO 3: RST low 10 ms, high, 120 ms;\nCS low; SLPOUT, 120 ms;\nCOLMOD 0x05; DISPON]
t3 -> t4[TODO 4: for each bar:\nfill(16 x k, 0, 16, 160, colour)]
```

### Commands and data

| Step | DC | Bytes |
|---|---|---|
| Wake up | 0 | 0x11 (then wait 120 ms) |
| 16-bit pixels | 0, then 1 | 0x3A, then 0x05 |
| Picture on | 0 | 0x29 |
| Columns 16 to 31 | 0, then 1 | 0x2A, then 0x00 0x10 0x00 0x1F |
| Rows 0 to 159 | 0, then 1 | 0x2B, then 0x00 0x00 0x00 0x9F |
| Pixels | 0, then 1 | 0x2C, then 16 × 160 colours, 2 bytes each |

CASET and RASET take a start and an end (both included), each as 2 bytes, high byte first. After RAMWR, every pixel written goes to the next cell of the rectangle, left to right, then down: the program does not send coordinates for each pixel.

### Changing DC safely

```timeline
@caption cmd(0x2A) followed by its data: DC may only rise once the command byte has completely left the shift register (TXE, then BSY = 0)
@scale 0 8
@unit µs
@ticks 0, 2, 4, 6, 8
SCK bytes: 0-2 "0x2A (command)" a, 2.6-4.6 "0x00 (data)" a, 4.8-6.8 "0x10 (data)" a
DC: 0-2.3 "low" w, 2.3-8 "high" b
```

`cmd()`: wait for the end of any byte still going out (TXE, then BSY = 0), DC low, send the command, wait again for TXE and BSY = 0, DC high. Data bytes can then follow back to back without waiting. Forgetting the second wait is the classic bug: DC goes high while the command's last bits are still going out, and the display never sees SLPOUT as a command. The checker says exactly that.

### RGB565

```bits
RGB565, yellow = 0xFFE0
15:11 red = 11111 full red
10:5 green = 111111 full green
4:0 blue = 00000 no blue
```

The display expects the high byte first. The bars:

| Bar | Colour | RGB565 |
|---|---|---|
| 1 | white | 0xFFFF |
| 2 | yellow | 0xFFE0 |
| 3 | cyan | 0x07FF |
| 4 | green | 0x07E0 |
| 5 | magenta | 0xF81F |
| 6 | red | 0xF800 |
| 7 | blue | 0x001F |
| 8 | black | 0x0000 |

Green has 6 bits because the eye is most sensitive to green. After power-up the ST7735 uses 18-bit pixels (3 bytes each): without COLMOD = 0x05, every 2-byte colour is read wrongly.

### How long does a screen take?

One screen is 128 × 160 × 2 = 40 960 bytes. At SCK = 4 MHz the bits alone take 82 ms; with a byte-by-byte loop at 8 MHz CPU clock about twice that. At 72 MHz with SCK = 18 MHz and DMA (Module 12), about 18 ms: fast enough for simple animation.

### What the checks measure

| Check | Passes when |
|---|---|
| SPI1 on PA5 and PA7, master, enabled | both pins alternate-function push-pull, MSTR and SPE set |
| The display is reset and woken up | RST pulsed; SLPOUT received as a command; DISPON at least 120 ms after SLPOUT |
| 16-bit pixels | COLMOD is 0x05 |
| The whole screen is drawn | every one of the 20 480 pixels was written |
| Eight bars in the right colours | pixels in each bar (top, middle, bottom) have the right colour |

## The registers, explained

### SPI1 for the display (TODO 1)

| Register | Value | Meaning |
|---|---|---|
| GPIOA PA5, PA7 | 0xA or 0xB | SCK and MOSI: alternate-function push-pull |
| GPIOA PA2, PA3, PA4 | 0x2, ODR high | RST, DC, CS: outputs, high |
| SPI1_CR1 | MSTR, SSM, SSI, SPE (BR = 000) | master, SCK = 8 MHz / 2 = 4 MHz, mode 0, 8-bit |

### The two waits

| Wait | Why |
|---|---|
| TXE before each DR write | do not overwrite a waiting byte |
| TXE then BSY = 0 before DC (or CS) changes | the previous byte must have completely left |

## The code

This is the starter. Fill in the four TODOs.

```c
#include <stdint.h>
#include "stm32f1.h"

/* ST7735 TFT (128 x 160) on SPI1: SCK PA5, MOSI PA7, CS PA4, DC PA3 (0 = command), RST PA2. 8 MHz HSI. */
#define RST (1u << 2)
#define DC  (1u << 3)
#define CS  (1u << 4)

static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }
static void wait(uint32_t t) { uint32_t e = ms + t; while (ms < e) { } }

/* TODO 2: tx(byte) sends one byte; cmd(c) sends a command byte with DC LOW (only change DC when SPI1 is not busy);
           tx16(v) sends v high byte first; fill(x, y, w, h, colour) draws a rectangle */

int main(void) {
    SysTick->LOAD = 8000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_SPI1EN;
    /* TODO 1: CS, DC, RST outputs HIGH; PA5 and PA7 alternate function; SPI1 master, mode 0, 8 bit, enabled */

    /* TODO 3: hardware reset, CS LOW, SLPOUT + 120 ms, COLMOD 0x05, DISPON */

    static const uint16_t bars[8] = { 0xFFFF, 0xFFE0, 0x07FF, 0x07E0, 0xF81F, 0xF800, 0x001F, 0x0000 };
    /* TODO 4: the eight bars */
    (void)bars;
    for (;;) { }
}
```

### Line by line

1. RST, DC and CS are named bit masks for PA2, PA3 and PA4.
2. SysTick gives `ms` and `wait()` for the 10 ms and 120 ms delays.
3. TODO 1 sets the pins and SPI1; TODO 2 writes the four helpers; TODO 3 is the start-up sequence; TODO 4 draws the eight bars.
4. `bars[]` already holds the eight colours in RGB565.

## Try it

[Open in simulator](/simulator/?problem=bp-11-7)

### Step by step

1. Open the module test and read the task, steps and hints.
2. Write TODO 1 and 2, then TODO 3. Nothing is drawn yet, but **Check my work** can already pass the first three checks: SPI set up, display woken, 16-bit pixels.
3. Write TODO 4 with one bar first, then all eight.
4. Press **Check my work**.

### Extensions

- **A border.** Draw a 1-pixel white frame around the screen with four thin `fill()` calls.
- **Horizontal bars.** Change `fill()`'s arguments: 8 bars of 20 rows each.
- **A colour gradient.** Fill each row with a different shade: red = row × 31 / 159.
- **Text.** Draw characters from a small 5 × 7 font, one `fill()` per lit pixel, or better, one rectangle of pixels per character.

## Mistakes the simulator catches

- **DC changed while a byte is still going out.** "SLPOUT (0x11) never reached the display as a command: DC must be LOW (and CS LOW) while its last bit is sent. Wait until SPI1 is idle (SR bit 7, BSY = 0) before you change DC."
- **No COLMOD.** "COLMOD is 0x06 (the power-up value, 18 bit): send 0x3A with 0x05 for 16-bit pixels."
- **DISPON too soon.** "DISPON came only ... ms after SLPOUT: wait 120 ms after SLPOUT."
- **Bytes swapped.** "At x 16, y 0 the colour is ...; bar 2 should be yellow (0xFFE0): send the high byte first."
- **SCK not alternate-function.** "PA5 is set to 0x2: SPI1 needs it as an alternate-function push-pull output (GPIO_AF_PP_2MHZ, 0xA)."

## Check yourself

1. What is the DC line for, and when may it change?
2. Which bytes set the column range to 32..47?
3. Why must the program wait 120 ms after SLPOUT?
4. What is orange (full red, half green, no blue) in RGB565?
5. How many bytes does one bar take, and how long at 4 MHz?
6. The screen stays white after the program runs. Name three possible causes.

### Answers

1. It tells the display whether the byte is a command (low) or data (high); it may only change when SPI1 is idle (TXE, then BSY = 0).
2. CASET (0x2A, DC low), then 0x00 0x20 0x00 0x2F (DC high).
3. The ST7735 needs that time to leave sleep mode; commands sent earlier may be ignored.
4. Red 31, green 32 (half of 63), blue 0: (31 << 11) | (32 << 5) = 0xFC00.
5. 16 × 160 × 2 = 5 120 bytes: 10.2 ms for the bits alone.
6. No reset or SLPOUT (DC wrong while it was sent), no DISPON, or SPI not reaching the pins (SCK/MOSI mode, clock off, MODF).
