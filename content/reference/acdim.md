---
title: AC dimmer module, 256 steps (Sunrom 1289)
doc: Guide | Wikipedia: phase-angle control of AC loads | https://en.wikipedia.org/wiki/Phase-fired_controller
---
## How it works
The module dims a mains lamp with a triac and phase-angle control: it waits after each zero crossing of the mains, then fires the triac, so only part of each half wave reaches the lamp. It does the timing itself; the board sends the level, 0 (off) to 255 (full), either as one byte over a UART at 9600 baud or on 8 parallel pins (D0 to D7).

## Pins

| Pin | What it does |
| --- | --- |
| D0 to D7 | Parallel level input |
| RXI | Serial input (9600 baud) |
| GND | Ground |
| 5V | Supply, 5 V |


## Using it in PinForge
- Send a level byte on a UART TX, or set D0 to D7 from GPIO pins. Mains is dangerous: on a real build keep the low-voltage side apart.
