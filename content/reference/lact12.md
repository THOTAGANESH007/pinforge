---
title: Linear actuator 12 V, 100 mm, 1500 N
doc: Guide | Wikipedia: linear actuator | https://en.wikipedia.org/wiki/Linear_actuator
---
## How it works
A DC motor turns a screw that pushes a rod out or pulls it in (100 mm of travel, up to 1500 N). Reversing the polarity reverses the direction; built-in limit switches stop it at each end. It needs an H-bridge or two relays.

## Pins

| Pin | What it does |
| --- | --- |
| +, - | Motor terminals: swap them to reverse |


## Using it in PinForge
- Drive it with a BTS7960 or a relay pair; time the travel to know the position (about 5 to 10 mm/s at full load).
