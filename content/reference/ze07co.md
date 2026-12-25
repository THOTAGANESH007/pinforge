---
title: ZE07-CO carbon monoxide module (UART + DAC)
doc: Product page | Winsen ZE07-CO module (manual there) | https://www.winsen-sensor.com/product/ze07-co.html
---
## How it works
An electrochemical CO sensor (0 to 500 ppm) with its own processor. By default it sends a 9-byte frame every second at 9600 baud: 0xFF, 0x04, then the concentration and a checksum (the inverted sum of bytes 1 to 7, plus one). It also gives the level as a voltage on DAC (0.4 to 2 V).

## Pins

| Pin | What it does |
| --- | --- |
| GND | Ground |
| RXD | The module's receive pin |
| TXD | The module's transmit pin |
| DAC | Analog output, 0.4 to 2 V |
| Vin | Supply, 5 to 12 V |


## Using it in PinForge
- Wire the module's TX to a UART's RX and its RX to the UART's TX (for example USART2, PA2 / PA3, on the Blue Pill), with a common ground. Or read DAC with the ADC.
