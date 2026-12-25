---
title: PZEM-004T v3.0 energy meter (Modbus RTU)
doc: Manual | Peacefair PZEM-004T V3.0 user manual | https://innovatorsguru.com/wp-content/uploads/2019/06/PZEM-004T-V3.0-Datasheet-User-Manual.pdf
---
## How it works
The module measures mains voltage (80 to 260 V), current (0 to 100 A with its current transformer), power, energy, frequency and power factor, and gives them over a TTL serial port at 9600 baud using Modbus RTU. Read them with function 0x04 from address 0x0000 (10 registers); each request and answer ends with a CRC-16.

## Pins

| Pin | What it does |
| --- | --- |
| VCC | Supply of the serial side, 5 V |
| RX | The module's receive pin |
| TX | The module's transmit pin |
| GND | Ground |


## Using it in PinForge
- Wire the module's TX to a UART's RX and its RX to the UART's TX (for example USART2, PA2 / PA3, on the Blue Pill), with a common ground. Send a request every second and check the answer's CRC.
