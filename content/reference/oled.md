---
title: OLED 128×64 (SSD1306, I²C)
doc: Datasheet | Solomon Systech SSD1306 controller | https://cdn-shop.adafruit.com/datasheets/SSD1306.pdf
doc: Guide | Adafruit: monochrome OLED breakouts | https://learn.adafruit.com/monochrome-oled-breakouts
---
## How it works
A 128×64 monochrome OLED screen with an SSD1306 controller on I²C (address 0x3C, or 0x3D on some boards). Every pixel is one bit in the controller's 1 KB of display memory, organised as 8 pages of 128 bytes; each byte is a vertical column of 8 pixels. A write starts with a control byte: 0x00 for commands, 0x40 for display data. The display stays dark until the init commands turn on the charge pump (0x8D, 0x14) and the display (0xAF).

## Pins

| Pin | What it does |
| --- | --- |
| GND | Ground |
| VCC | Supply, 3.3 to 5 V (the board has its own regulator) |
| SCL | I²C clock |
| SDA | I²C data |


## Using it in PinForge
- Use I2C1 (PB6 / PB7 on the Blue Pill, P0.27 / P0.28 on the LPC1768) at 100 or 400 kHz. The module has pull-ups on board (you can turn them off in its settings).
- The model follows the datasheet's addressing modes (page, horizontal, vertical), so a wrong mode puts the pixels in the wrong place, as on a real screen.
