---
title: HC-SR04 ultrasonic distance sensor
doc: Datasheet | HC-SR04 ultrasonic ranging module | https://cdn.sparkfun.com/datasheets/Sensors/Proximity/HCSR04.pdf
---
## How it works
A 10 µs high pulse on TRIG makes the module send eight 40 kHz sound pulses. It then raises ECHO and holds it high until the echo comes back. The width of the ECHO pulse is the time of flight: distance in cm = width in µs / 58. It measures from 2 to 400 cm; wait at least 60 ms between measurements so old echoes die out.

## Pins

| Pin | What it does |
| --- | --- |
| VCC | Supply, 5 V |
| TRIG | Trigger input: a 10 µs high pulse starts a measurement |
| ECHO | Echo output: high for the time of flight (5 V level) |
| GND | Ground |


## Using it in PinForge
- Measure ECHO with a timer's input capture (or by timing the pin). On the Blue Pill use a 5 V tolerant pin for ECHO (for example PB6); the LPC1768's pins are 5 V tolerant as inputs.
- Set the distance in the part's settings while the program runs.
