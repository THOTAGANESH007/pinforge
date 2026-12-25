---
title: Slotted optical speed sensor (LM393)
doc: Datasheet | Texas Instruments LM393 comparator | https://www.ti.com/lit/ds/symlink/lm393.pdf
---
## How it works
An infrared LED and a phototransistor face each other across a 5 mm slot. A disc with slots spins through the gap: each slot lets the light through and makes a pulse. An LM393 squares the signal for D0; A0 gives the raw level.

## Pins

| Pin | What it does |
| --- | --- |
| VCC | Supply, 3.3 to 5 V |
| GND | Ground |
| D0 | Digital output: high when the beam is blocked |
| A0 | Analog output |


## Using it in PinForge
- Count edges of D0 over a fixed time (or time between edges) for the speed: rpm = pulses a second × 60 / slots.
