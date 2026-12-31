---
title: SHT31 temperature + humidity (I²C)
doc: Datasheet | Sensirion SHT3x-DIS | https://sensirion.com/media/documents/213E6A3B/63A5A569/Datasheet_SHT3x_DIS.pdf
---
## How it works
A digital temperature and humidity sensor at I²C address 0x44 (0x45 with ADR high). Send a 2-byte command, wait, then read 6 bytes: temperature (2 bytes) + CRC, humidity (2 bytes) + CRC. T = −45 + 175 × raw / 65535 °C, RH = 100 × raw / 65535 %. A high-repeatability measurement takes up to 15 ms: with command 0x2400 a read before then is not acknowledged; with 0x2C06 the sensor holds the clock until the data is ready. It also measures by itself up to 10 times a second (periodic mode, read with 0xE000).

## Pins

| Pin | What it does |
| --- | --- |
| VIN | Supply, 2.15 to 5.5 V |
| GND | Ground |
| SCL | I²C clock (10 kΩ pull-up on the board) |
| SDA | I²C data (10 kΩ pull-up on the board) |
| ADR | Address: low or open 0x44, high 0x45 |
| ALR | Alert output (high when a value is outside its limits, periodic mode) |


## Using it in PinForge
- SCL / SDA to an I²C pair, VIN to 3.3 V. Set the temperature and humidity in the inspector.
- Check both CRCs (polynomial 0x31, start value 0xFF) as the data sheet suggests.
