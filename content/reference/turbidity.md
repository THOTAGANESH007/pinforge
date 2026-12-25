---
title: Turbidity sensor
doc: Manual | DFRobot turbidity sensor (SEN0189) | https://wiki.dfrobot.com/sen0189
---
## How it works
An infrared LED shines through the water to a light sensor; cloudy water (suspended particles) lets less light through. The module gives an analog voltage that falls as turbidity rises, and a digital output set by its potentiometer.

## Pins

| Pin | What it does |
| --- | --- |
| VCC | Supply, 5 V |
| GND | Ground |
| AO | Analog output (up to 4.5 V: divide it for a 3.3 V ADC) |
| DO | Digital output (threshold) |


## Using it in PinForge
- Divide AO before the ADC pin, or use DO as a simple clean / cloudy input.
