---
title: Tower light 24 V (red / amber / green + buzzer)
doc: Guide | Adafruit: tri-color tower light with buzzer | https://www.adafruit.com/product/2993
---
## How it works
A stack light shows a machine's state: green running, amber warning, red fault, plus a buzzer. The common wire is +24 V; each colour lights when its wire is pulled to ground, so a microcontroller switches each one through a transistor, a MOSFET or a relay.

## Pins

| Pin | What it does |
| --- | --- |
| COM | Common +24 V (brown wire) |
| RED | Red lamp (pull to ground to light) |
| AMB | Amber lamp |
| GRN | Green lamp |
| BUZ | Buzzer |


## Using it in PinForge
- Feed COM from a 24 V supply and switch each colour with an NPN transistor, a MOSFET or a relay channel. Never wire 24 V to a board pin.
