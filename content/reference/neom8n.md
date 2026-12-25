---
title: NEO-M8N GPS module (u-blox)
doc: Datasheet | u-blox NEO-M8 data sheet | https://content.u-blox.com/sites/default/files/NEO-M8-FW3_DataSheet_UBX-15031086.pdf
doc: Protocol | u-blox 8 / M8 receiver description and protocol | https://content.u-blox.com/sites/default/files/products/documents/u-blox8-M8_ReceiverDescrProtSpec_UBX-13003221.pdf
---
## How it works
The GPS module works out its position and the time from satellites and sends them as text lines (NMEA sentences) on its UART at 9600 baud, once a second. $GPRMC (or $GNRMC) gives time, date, position and speed; $GPGGA gives the fix quality, the number of satellites and the height. Latitude comes as ddmm.mmmm: 1729.1234 means 17° 29.1234'. Each line ends with *hh, a checksum (XOR of the characters between $ and *).

## Pins

| Pin | What it does |
| --- | --- |
| VCC | Supply, 3.3 to 5 V |
| RX | The module's receive pin: wire to the board's TX |
| TX | The module's transmit pin: wire to the board's RX |
| GND | Ground |


## Using it in PinForge
- Wire TX to a UART's RX (for example USART2 RX, PA3, on the Blue Pill), read lines in the receive interrupt, check the checksum and split the fields at the commas.
