---
title: TF-Luna LiDAR distance sensor (UART or I²C)
doc: Manual | Benewake TF-Luna product manual | https://files.seeedstudio.com/wiki/Grove-TF_Mini_LiDAR/res/SJ-PM-TF-Luna-A03-Product-Manual.pdf
---
## How it works
A laser time-of-flight sensor that measures 0.2 to 8 m. In UART mode (CFG open) it sends 9-byte frames at 115200 baud, 100 times a second: 0x59 0x59, distance (cm, low byte first), signal strength, temperature and a checksum (the low byte of the sum of the first 8 bytes). With CFG on GND it becomes an I²C device at address 0x10.

## Pins

| Pin | What it does |
| --- | --- |
| VCC | Supply, 5 V |
| SDA | UART RX, or I²C data |
| SCL | UART TX, or I²C clock |
| GND | Ground |
| CFG | Mode: open = UART, GND = I²C |
| MUX | Data ready in I²C mode |


## Using it in PinForge
- Wire the module's TX to a UART's RX and its RX to the UART's TX (for example USART2, PA2 / PA3, on the Blue Pill), with a common ground. Find the 0x59 0x59 header and check the sum.
