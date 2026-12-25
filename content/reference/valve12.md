---
title: 12 V solenoid valve (normally closed)
doc: Guide | How solenoid valves work (Tameson) | https://tameson.com/pages/solenoid-valve-types
---
## How it works
A coil pulls a plunger that opens the water path; with no current, a spring keeps it closed (normally closed). It is an inductive load: it needs a flyback diode across the coil and a MOSFET, transistor or relay to switch it.

## Pins

| Pin | What it does |
| --- | --- |
| T1, T2 | The coil terminals (no polarity) |


## Using it in PinForge
- Switch it from a 12 V supply through an IRLZ44N or a relay; on means open.
