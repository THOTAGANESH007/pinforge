---
title: MH-Z19C CO₂ sensor (NDIR, UART + PWM)
doc: Product page | Winsen MH-Z19C (manual there) | https://www.winsen-sensor.com/product/mh-z19c.html
---
## How it works
An infrared (NDIR) CO₂ sensor, 400 to 5000 ppm. Over the UART (9600 baud) send the 9-byte command FF 01 86 00 00 00 00 00 79; the answer is FF 86, then the concentration (high, low byte) and a checksum. It also gives the level as a PWM signal: ppm = 5000 × (high time - 2 ms) / (cycle - 4 ms). It needs about 3 minutes to warm up.

## Pins

| Pin | What it does |
| --- | --- |
| Vin | Supply, 5 V |
| GND | Ground |
| PWM | PWM output |
| Hd | Zero calibration (low for 7 s in fresh air) |
| Tx | Sensor transmit (3.3 V logic) |
| Rx | Sensor receive (3.3 V logic) |


## Using it in PinForge
- Wire the module's TX to a UART's RX and its RX to the UART's TX (for example USART2, PA2 / PA3, on the Blue Pill), with a common ground.
