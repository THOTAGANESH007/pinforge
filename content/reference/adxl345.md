---
title: ADXL345 accelerometer (GY-291, I²C / SPI)
doc: Datasheet | Analog Devices ADXL345 | https://www.analog.com/media/en/technical-documentation/data-sheets/ADXL345.pdf
---
## How it works
A 3-axis accelerometer with ranges of ±2 g to ±16 g and 10 to 13 bits. Its device ID (register 0x00) reads 0xE5. It starts in standby: set the Measure bit in POWER_CTL (0x2D = 0x08). The readings are six bytes from 0x32 (X, Y, Z, low byte first); in full-resolution mode each count is 3.9 mg. In I²C mode its address is 0x53 (SDO low) or 0x1D (SDO high); with CS low it talks SPI instead.

## Pins

| Pin | What it does |
| --- | --- |
| GND | Ground |
| VCC | Supply, 3.3 to 5 V (the board has a regulator) |
| CS | High = I²C, low = SPI chip select |
| INT1, INT2 | Interrupt outputs (data ready, tap, free fall) |
| SDO | I²C address select, or SPI data out |
| SDA | I²C data, or SPI data in |
| SCL | I²C clock, or SPI clock |


## Using it in PinForge
- Wire SCL and SDA to an I²C pair (PB6 / PB7 on the Blue Pill, P0.27 / P0.28 on the LPC1768, PB8 / PB9 on the NUCLEO), with pull-ups (the module has them). Set vibration and tilt in its settings.
