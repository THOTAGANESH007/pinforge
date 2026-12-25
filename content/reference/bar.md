---
title: LED bar graph (10 segments)
doc: Datasheet | Kingbright DC10EWA 10-segment bar graph | https://www.kingbrightusa.com/images/catalog/SPEC/DC10EWA.pdf
---
## How it works
Ten separate LEDs in one package, each with its own anode (A1 to A10) and cathode (C1 to C10). It is used for level meters and light chasers. Each LED needs a resistor.

## Pins

| Pin | What it does |
| --- | --- |
| A1 to A10 | Anode of each LED (+) |
| C1 to C10 | Cathode of each LED (-) |


## Using it in PinForge
- Wire each anode through a resistor to a pin and the cathodes to GND; a pin set high lights its LED.
