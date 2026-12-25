---
title: SPS30 particulate matter sensor (UART)
doc: Datasheet | Sensirion SPS30 datasheet | https://sensirion.com/media/documents/8600FF88/64A3B8D6/Sensirion_PM_Sensors_Datasheet_SPS30.pdf
---
## How it works
A laser particle sensor with a fan and automatic cleaning that gives PM1.0, PM2.5, PM4 and PM10. With SEL open it talks UART at 115200 baud using SHDLC frames: 0x7E, address, command, length, data, checksum, 0x7E, where 0x7E, 0x7D, 0x11 and 0x13 inside a frame are escaped with 0x7D. Start measurement (command 0x00), then read values (0x03) every second; the numbers are IEEE floats.

## Pins

| Pin | What it does |
| --- | --- |
| VDD | Supply, 5 V |
| RX | The sensor's receive pin |
| TX | The sensor's transmit pin |
| SEL | Interface select: open = UART, GND = I²C |
| GND | Ground |


## Using it in PinForge
- Wire the module's TX to a UART's RX and its RX to the UART's TX (for example USART2, PA2 / PA3, on the Blue Pill), with a common ground.
