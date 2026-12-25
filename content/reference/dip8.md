---
title: 8-way DIP switch
doc: Guide | Wikipedia: DIP switch | https://en.wikipedia.org/wiki/DIP_switch
---
## How it works
Eight small on / off switches in one package, used for settings such as an address or a mode that are read at start-up. Each switch joins pin n to pin 17 - n (1 to 16, 2 to 15, ...).

## Pins

| Pin | What it does |
| --- | --- |
| 1 to 8 | One side of switches 1 to 8 |
| 9 to 16 | The other side (switch 8 to switch 1) |


## Using it in PinForge
- Wire one side to GND and the other to inputs with pull-ups: an ON switch reads 0. Click a switch to flip it.
