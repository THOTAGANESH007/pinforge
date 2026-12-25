---
title: Vibration motor module
doc: Guide | Precision Microdrives: how vibration motors work | https://www.precisionmicrodrives.com/eccentric-rotating-mass-vibration-motors-erms
---
## How it works
A small motor with an off-centre weight that shakes as it turns. The module has a transistor so a pin can switch it, and PWM on IN sets the strength.

## Pins

| Pin | What it does |
| --- | --- |
| IN | Control input (high = on); PWM for strength |
| VCC | Supply, 3.3 to 5 V |
| GND | Ground |


## Using it in PinForge
- Drive IN from a GPIO or PWM pin.
