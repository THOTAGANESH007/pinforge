---
title: Cup anemometer (pulse output)
doc: Guide | Wikipedia: anemometer | https://en.wikipedia.org/wiki/Anemometer
---
## How it works
Three cups spin in the wind; a reed switch or Hall sensor gives pulses as they turn. This model gives 1 Hz per 0.667 m/s of wind (so 1.5 Hz is 1 m/s). The output is open collector: it needs a pull-up.

## Pins

| Pin | What it does |
| --- | --- |
| V+ | Supply, 5 to 24 V |
| GND | Ground |
| PULSE | Pulse output (open collector) |


## Using it in PinForge
- Count pulses for a fixed time (or measure the period with input capture) and multiply.
