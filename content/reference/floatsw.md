---
title: Float level switch
doc: Guide | Wikipedia: float switch | https://en.wikipedia.org/wiki/Float_switch
---
## How it works
A float with a magnet slides up and down a stem with a reed switch inside. When the liquid lifts the float past the switch, the contact closes (or opens, if the float is turned over). It tells whether a tank is full or empty.

## Pins

| Pin | What it does |
| --- | --- |
| W1, W2 | The two wires of the reed contact (no polarity) |


## Using it in PinForge
- Wire one wire to GND and the other to an input with a pull-up. The contact is rated for small currents only (0.5 A, 10 W): do not switch a pump with it directly.
