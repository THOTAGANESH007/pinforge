---
title: 7-segment digit
doc: Datasheet | Kingbright SC56-11EWA (common cathode) | https://www.kingbrightusa.com/images/catalog/SPEC/SC56-11EWA.pdf
doc: Datasheet | Kingbright SA56-11EWA (common anode) | https://www.kingbrightusa.com/images/catalog/SPEC/SA56-11EWA.pdf
---
## How it works
A 7-segment digit is eight LEDs (segments A to G and the decimal point DP) that share one common pin. In a common-cathode digit the common pin goes to GND and a segment lights when its pin is high; in a common-anode digit the common pin goes to the supply and a segment lights when its pin is low. Each segment needs its own current-limiting resistor.

## Pins

| Pin | What it does |
| --- | --- |
| A to G | The seven segments (A on top, then clockwise, G in the middle) |
| DP | Decimal point |
| COM.1, COM.2 | The common pin (both are the same net) |


## Using it in PinForge
- Choose common cathode or common anode in the part's settings to match your wiring.
- To show a digit, write a pattern: for "0" segments A, B, C, D, E and F are on.
