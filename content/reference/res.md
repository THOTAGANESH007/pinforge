---
title: Resistor
doc: Datasheet | Stackpole CF / CFM carbon film resistors | https://www.seielect.com/catalog/sei-cf_cfm.pdf
---
## How it works
A resistor turns voltage into a current set by Ohm's law: I = V / R. In microcontroller circuits it has three everyday jobs: limiting the current of an LED, pulling an input up to 3.3 V or down to GND so it never floats, and dividing a voltage (two resistors in series give a fraction of the supply at their middle point). The colour bands give the value: for 4 bands, two digits, a multiplier and the tolerance.

## Pins

| Pin | What it does |
| --- | --- |
| 1 | One end (a resistor has no direction) |
| 2 | The other end |


## Using it in PinForge
- Set its value in the part's settings (for example 220, 4.7k, 10k).
- A resistor from a pin to 3V3 is a pull-up; to GND, a pull-down. The simulator treats it as a weak pull: anything that drives the pin wins, as on a real board.
- I2C buses need pull-ups on SDA and SCL (4.7k is typical); without them the bus stays low.
