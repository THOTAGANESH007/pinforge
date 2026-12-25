---
title: PIR motion sensor (HC-SR501)
doc: Guide | Adafruit: PIR motion sensors | https://learn.adafruit.com/pir-passive-infrared-proximity-motion-sensor
---
## How it works
A passive infrared sensor notices the change in heat when a person moves in front of it. Its output goes high (3.3 V) when it sees movement and stays high for a time set on the board (about 3 s to 5 min), then needs about 2.5 s before it can trigger again. After power-up it needs up to a minute to settle.

## Pins

| Pin | What it does |
| --- | --- |
| VCC | Supply, 5 V (4.5 to 20 V) |
| OUT | Output: 3.3 V high on motion |
| GND | Ground |


## Using it in PinForge
- Read OUT as a digital input, or use it as an interrupt (rising edge) to wake the program.
- Click the sensor to make a person walk past.
