---
title: MAX7219 8-digit 7-segment display (SPI)
doc: Datasheet | Analog Devices (Maxim) MAX7219 / MAX7221 | https://www.analog.com/media/en/technical-documentation/data-sheets/MAX7219-MAX7221.pdf
---
## How it works
The MAX7219 drives eight 7-segment digits and refreshes them by itself. The microcontroller sends 16-bit frames: the high byte is the register (1 to 8 = digit or row data, 0x09 decode mode, 0x0A intensity, 0x0B scan limit, 0x0C shutdown, 0x0F display test) and the low byte the value. Data is shifted in on DIN with CLK and taken when CS (LOAD) goes high. After power-up the chip is in shutdown: write 1 to register 0x0C and set the scan limit to 7.

## Pins

| Pin | What it does |
| --- | --- |
| VCC | Supply, 5 V |
| GND | Ground |
| DIN | Serial data in (MOSI) |
| CS | LOAD: data is latched on its rising edge |
| CLK | Serial clock |


## Using it in PinForge
- Use SPI1 (PA5 SCK, PA6 MISO, PA7 MOSI on the Blue Pill and the NUCLEO) or SSP0 / SSP1 on the LPC1768, with any GPIO pin as chip select. Send 16-bit frames (or two bytes) with CS low, MSB first.
- 3.3 V logic usually works with this 5 V chip, but its datasheet asks for 3.5 V for a high level: a level shifter is the safe choice on a real board.
