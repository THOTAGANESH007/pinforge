---
title: Solid-state relay SSR-40DA (DC in, AC out)
doc: Guide | Wikipedia: solid-state relay | https://en.wikipedia.org/wiki/Solid-state_relay
---
## How it works
A solid-state relay switches an AC load with a triac, controlled by a small DC input through an optocoupler: 3 to 32 V on the input turns the output on. It has no moving contacts and switches at the zero crossing of the mains, so it is quiet and long-lasting. It cannot switch DC loads, and it leaks a little current when off.

## Pins

| Pin | What it does |
| --- | --- |
| L1, L2 | AC load side (in series with the load) |
| IN+, IN- | Control input, 3 to 32 V DC |


## Using it in PinForge
- A 3.3 V pin can drive IN+ directly (with IN- to GND).
