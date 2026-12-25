---
title: 4-digit 7-segment display
doc: Datasheet | Kingbright CC56-12EWA (4 digits, common cathode) | https://www.kingbrightusa.com/images/catalog/SPEC/CC56-12EWA.pdf
---
## How it works
Four digits share the eight segment lines; each digit has its own common pin (DIG1 to DIG4). The program shows one digit at a time: it sets the segment lines for that digit, turns its common pin on, waits a few milliseconds, then moves to the next. Done more than about 50 times a second, all four digits seem lit at once. This is called multiplexing.

## Pins

| Pin | What it does |
| --- | --- |
| A to G, DP | Segment lines, shared by all four digits |
| DIG1 to DIG4 | The common pin of each digit |


## Using it in PinForge
- Drive the digits from a timer interrupt (SysTick works well) so the display does not flicker while the main loop is busy.
- A display that is refreshed too slowly flickers in the simulator too.
