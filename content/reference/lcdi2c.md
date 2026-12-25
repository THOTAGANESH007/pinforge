---
title: LCD 16×2 with I²C backpack (PCF8574)
doc: Datasheet | Texas Instruments PCF8574 I/O expander | https://www.ti.com/lit/ds/symlink/pcf8574.pdf
doc: Datasheet | Hitachi HD44780U LCD controller | https://cdn.sparkfun.com/assets/9/5/f/7/b/HD44780.pdf
---
## How it works
The backpack is a PCF8574 I/O expander (I²C address 0x27, or 0x3F on PCF8574A boards) whose 8 outputs drive the LCD: P0 = RS, P1 = RW, P2 = E, P3 = backlight, P4 to P7 = D4 to D7. So the LCD runs in 4-bit mode and each half byte takes I²C writes that raise and lower E. Everything else is the HD44780: the same commands and waits as the parallel LCD.

## Pins

| Pin | What it does |
| --- | --- |
| GND | Ground |
| VCC | Supply, 5 V |
| SDA, SCL | I²C data and clock |


## Using it in PinForge
- Wire SCL and SDA to an I²C pair (PB6 / PB7 on the Blue Pill, P0.27 / P0.28 on the LPC1768, PB8 / PB9 on the NUCLEO). The module has pull-ups; they can be turned off in its settings.
- Keep P3 high in every byte you write, or the backlight goes off.
