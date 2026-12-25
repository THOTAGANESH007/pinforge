---
title: 5 V supply
doc: Guide | Wikipedia: power supply | https://en.wikipedia.org/wiki/Power_supply
---
## How it works
A fixed 5 V source for parts that need 5 V (servos, relays, LCDs, sensors with 5 V regulators). Real projects use a USB supply or a regulator such as an LM7805 or a buck converter.

## Pins

| Pin | What it does |
| --- | --- |
| 5V | The +5 V output |
| GND | Ground: join it to the board's GND |


## Using it in PinForge
- Always join its GND to the board's GND: signals need a common ground.
- It is a source of the simulator, so it has no datasheet of its own; the guide above explains supplies.
