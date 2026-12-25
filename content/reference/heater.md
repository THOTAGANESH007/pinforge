---
title: Cartridge heater 12 V 40 W
doc: Guide | Wikipedia: heating element | https://en.wikipedia.org/wiki/Heating_element
---
## How it works
A resistive heating element in a metal tube, as used in 3D printer hot ends: at 12 V it draws about 3.3 A (40 W). It heats a block whose temperature rises slowly and overshoots, which is why temperature control uses a PID loop. It needs a MOSFET or an SSR to switch it.

## Pins

| Pin | What it does |
| --- | --- |
| H1, H2 | The two heater wires (no polarity) |


## Using it in PinForge
- Switch it with an IRLZ44N from a PWM pin and measure the block with a MAX31865 (PT100) or a thermocouple board; the probe follows the heater in the simulator.
