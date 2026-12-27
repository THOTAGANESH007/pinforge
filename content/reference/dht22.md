---
title: DHT22 (AM2302) temperature and humidity sensor
doc: Datasheet | DHT22 (AM2302) datasheet | https://cdn-shop.adafruit.com/datasheets/Digital+humidity+and+temperature+sensor+AM2302.pdf
---
## How it works
The sensor talks on one data wire with its own timing. The microcontroller pulls the line low for at least 1 ms, then releases it; the sensor answers with an 80 µs low and an 80 µs high, then sends 40 bits. Each bit starts with a 50 µs low; the following high lasts about 26 µs for a 0 and 70 µs for a 1. The 5 bytes are humidity, temperature and a checksum (the sum of the first four). Range: -40 to 80 °C (±0.5 °C) and 0 to 100 % humidity, in tenths. Wait 2 s after power-up before the first read, and read it at most every 2 s. Each read gives the measurement the sensor took after the read before it, so a change shows up one read later (read twice for a fresh value after a long pause).

## Pins

| Pin | What it does |
| --- | --- |
| VCC | Supply, 3.3 to 5 V |
| SDA | The data line (needs a pull-up, 4.7k to 10k; the module boards have one) |
| NC | Not connected |
| GND | Ground |


## Using it in PinForge
- Use an open-drain output (or switch the pin between output and input) so the sensor can drive the line.
- Time the bits with a timer or a cycle counter; a delay loop that is too slow misreads bits and the checksum fails.
