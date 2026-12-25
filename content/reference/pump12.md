---
title: 12 V diaphragm pump
doc: Guide | Wikipedia: diaphragm pump | https://en.wikipedia.org/wiki/Diaphragm_pump
---
## How it works
A small DC motor moves a rubber diaphragm back and forth; two valves make the liquid flow one way. It runs on 12 V and draws about 0.5 to 1 A, more when it starts. PWM through a MOSFET sets the flow.

## Pins

| Pin | What it does |
| --- | --- |
| + | Motor + (red wire) |
| - | Motor - (black wire) |


## Using it in PinForge
- Switch it with an IRLZ44N (with a diode across the pump) or a relay, from a 12 V supply.
