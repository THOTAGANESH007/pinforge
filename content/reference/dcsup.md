---
title: DC power supply / battery (1 to 30 V)
doc: Guide | Wikipedia: power supply | https://en.wikipedia.org/wiki/Power_supply
---
## How it works
An adjustable DC source for motors, heaters, pumps and 12 V or 24 V industrial parts. Set the voltage in its settings, the way you would turn the knob of a bench supply or pick a battery.

## Pins

| Pin | What it does |
| --- | --- |
| + | Positive output |
| - | Negative output: join it to the board's GND when signals go between them |


## Using it in PinForge
- Never wire a supply above 5 V to a board pin: PinForge marks the pin as damaged, as on a real chip.
- It is a source of the simulator, so it has no datasheet of its own; the guide above explains supplies.
