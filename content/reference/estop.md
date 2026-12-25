---
title: Emergency stop button (latching, 1 NO + 1 NC)
doc: Guide | Wikipedia: emergency stop (kill switch) | https://en.wikipedia.org/wiki/Kill_switch
---
## How it works
A red mushroom button that latches when pressed and is released by twisting it. It has a normally-closed contact (11-12) that opens when pressed and a normally-open contact (23-24) that closes. Safety circuits use the NC contact: a broken wire then looks like a stop, so the machine stops safely.

## Pins

| Pin | What it does |
| --- | --- |
| 11, 12 | Normally closed contact: opens when the button is pressed |
| 23, 24 | Normally open contact: closes when the button is pressed |


## Using it in PinForge
- Wire 11 to an input with a pull-up and 12 to GND: the input reads 0 normally and 1 when the stop is pressed (or the wire breaks). Click the button to press it; click again to twist it free.
