---
title: NEMA 17 stepper motor (1.8°, 1.7 A)
doc: Product page | Pololu NEMA 17 stepper, 200 steps, 1.7 A (with its specifications) | https://www.pololu.com/product/1200
---
## How it works
A two-phase bipolar stepper motor with 200 full steps a turn (1.8° each). Its two coils (A and B) are energised in turn by an H-bridge driver; reversing the current in a coil is what moves it, so it needs a bipolar driver such as the A4988 or TMC2209. Its torque drops at high speed.

## Pins

| Pin | What it does |
| --- | --- |
| A+, A- | Coil A |
| B+, B- | Coil B |


## Using it in PinForge
- Wire A to 1A / 1B and B to 2A / 2B of the driver. Swapping the two wires of one coil reverses the direction.
