---
title: SCD41 CO₂ sensor (Sensirion, I²C)
doc: Datasheet | Sensirion SCD4x datasheet | https://sensirion.com/media/documents/48C4B7FB/64C134E7/Sensirion_SCD4x_Datasheet.pdf
---
## How it works
The SCD41 measures CO₂ (400 to 5000 ppm) by photoacoustic sensing, plus temperature and humidity. Its I²C address is 0x62 and it works by 16-bit commands: 0x21B1 starts periodic measurement (a new reading every 5 s), 0xEC05 reads it (9 bytes: CO₂, temperature, humidity, each 2 bytes and a CRC-8). Wait 1 ms between a command and the read.

## Pins

| Pin | What it does |
| --- | --- |
| GND | Ground |
| VCC | Supply, 2.4 to 5.5 V |
| SCL, SDA | I²C clock and data |


## Using it in PinForge
- Wire SCL and SDA to an I²C pair (PB6 / PB7 on the Blue Pill, P0.27 / P0.28 on the LPC1768, PB8 / PB9 on the NUCLEO), with pull-ups (the module has them). Standard mode (100 kHz). Check each CRC-8 (polynomial 0x31, start 0xFF).
