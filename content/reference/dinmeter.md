---
title: DIN-rail energy meter with S0 output
doc: Guide | Wikipedia: electricity meter (pulse outputs) | https://en.wikipedia.org/wiki/Electricity_meter
---
## How it works
A mains energy meter that gives 1000 pulses per kWh on its S0 output, a passive transistor output (at most 27 V, 27 mA). Counting the pulses gives the energy; the time between pulses gives the power: P = 3600 / (1000 × t) kW, with t in seconds.

## Pins

| Pin | What it does |
| --- | --- |
| S0+, S0- | Pulse output: S0+ to a pull-up (3.3 V through a resistor) and the pin, S0- to GND |


## Using it in PinForge
- Count pulses with an EXTI interrupt and timestamp them with a timer.
