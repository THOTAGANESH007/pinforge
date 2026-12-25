---
title: 4-wire PWM fan 80 mm (12 V)
doc: Specification | Noctua: PWM fan specification white paper (Intel 4-wire standard) | https://cdn.noctua.at/preview/media/Noctua_PWM_specifications_white_paper.pdf
---
## How it works
A 12 V fan with a PWM speed input (25 kHz, an open-collector input with a pull-up inside the fan) and a tachometer output that gives 2 pulses per turn (open collector: needs a pull-up). 0 % duty runs it at its minimum speed or stops it, depending on the fan.

## Pins

| Pin | What it does |
| --- | --- |
| GND | Ground (black) |
| 12V | Supply, 12 V (yellow) |
| TACH | Speed output, 2 pulses a turn (green) |
| PWM | Speed input, 25 kHz (blue) |


## Using it in PinForge
- Make 25 kHz PWM with a timer; measure TACH with input capture: rpm = frequency × 30.
