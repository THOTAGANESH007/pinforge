---
title: JGB37-520 gear motor with Hall encoder (12 V, 1:30)
doc: Guide | DC motor encoders and speed measurement (Pololu) | https://www.pololu.com/product/4751
---
## How it works
A 12 V DC motor with a 1:30 gearbox (about 200 rpm at no load) and a Hall encoder on the motor shaft. The encoder gives 11 pulses per motor turn on each of A and B, 90° apart, so 330 pulses per output turn per channel (1320 counts with all four edges). It is the usual motor for speed and position control with a PID loop.

## Pins

| Pin | What it does |
| --- | --- |
| M+, M- | Motor terminals (through an H-bridge) |
| GND | Encoder ground |
| VCC | Encoder supply, 3.3 to 5 V |
| A, B | Encoder outputs |


## Using it in PinForge
- Drive it with an H-bridge (TB6612FNG or L298N) and read A / B with a timer in encoder mode.
