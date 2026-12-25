---
title: PWM to 0 to 10 V converter
doc: Guide | Wikipedia: 0-10 V control | https://en.wikipedia.org/wiki/0-10_V_lighting_control
---
## How it works
Industrial equipment (VFDs, valves, dimmers) often takes a 0 to 10 V analog speed or position signal. This module filters a PWM signal (1 to 3 kHz) and amplifies it: the output is the duty cycle times 10 V. It needs a 12 to 30 V supply.

## Pins

| Pin | What it does |
| --- | --- |
| VCC | Supply, 12 to 30 V |
| GND | Supply ground |
| PWM | PWM input from the board |
| GND.2 | PWM ground |
| VOUT | 0 to 10 V output |
| GND.3 | Output ground |


## Using it in PinForge
- Make a 1 kHz PWM with a timer; 50 % duty gives 5 V. Calibrate the end points with the module's potentiometer setting.
