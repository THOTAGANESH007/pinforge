---
title: Reed switch module (door sensor)
doc: Datasheet | Texas Instruments LM393 comparator | https://www.ti.com/lit/ds/symlink/lm393.pdf
---
## How it works
A reed switch is two thin contacts in a glass tube that close when a magnet comes near. On a door, the magnet on the door keeps the switch closed while the door is shut. The module adds an LM393 so DO gives a clean level.

## Pins

| Pin | What it does |
| --- | --- |
| VCC | Supply, 3.3 to 5 V |
| GND | Ground |
| DO | Digital output: low when a magnet is near |


## Using it in PinForge
- Read DO as an input or an interrupt. The contacts bounce when they close.
