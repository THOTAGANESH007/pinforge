---
title: Logic analyzer (8 channels)
doc: Guide | Wikipedia: logic analyzer | https://en.wikipedia.org/wiki/Logic_analyzer
---
## How it works
A logic analyzer records digital signals over time: on each channel it stores when the level changed. It is the tool for checking timing (a PWM duty cycle, a pulse width) and for reading protocols: PinForge decodes UART, I2C and SPI from the recorded edges.

## Pins

| Pin | What it does |
| --- | --- |
| D0 to D7 | The eight inputs: wire each to a pin or a net you want to watch |
| GND | Ground reference (joined to the board ground) |


## Using it in PinForge
- Wire D0 to D7 to the signals, press Run, then open the Signals screen to see the waveforms, measure times and decode a bus.
- It is a tool of the simulator, so it has no datasheet; the guide above explains real logic analyzers.
