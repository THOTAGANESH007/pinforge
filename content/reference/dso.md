---
title: Digital oscilloscope (DSO, 4 channels)
doc: Guide | Wikipedia: oscilloscope | https://en.wikipedia.org/wiki/Oscilloscope
---
## How it works
A digital storage oscilloscope samples voltages over time and draws them, so you can see the real shape of a signal: a PWM's duty cycle, a sensor's analog output, the rise of a signal through a pull-up. It triggers on an edge to hold a repeating signal still.

## Pins

| Pin | What it does |
| --- | --- |
| CH1 to CH4 | The four inputs |
| GND | Ground reference |


## Using it in PinForge
- Wire a channel to a pin or a net, press Run, then open the Signals screen. It is a tool of the simulator, so it has no datasheet; the guide above explains real scopes.
