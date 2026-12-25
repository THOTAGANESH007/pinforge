---
title: DC gear motor (TT motor)
doc: Product page | Adafruit: DC gearbox motor "TT motor" 200 rpm | https://www.adafruit.com/product/3777
---
## How it works
A small brushed DC motor with a gearbox: its speed follows the voltage, its direction the polarity. It draws far more current than a pin can give (around 100 to 250 mA, more when it starts or stalls), so it always needs a driver: a transistor or MOSFET for one direction, an H-bridge for both.

## Pins

| Pin | What it does |
| --- | --- |
| M1, M2 | The two motor terminals: swap them to reverse |


## Using it in PinForge
- Wire it to an L298N or TB6612FNG output and drive the speed with PWM.
