---
title: FSR 402 force-sensing resistor
doc: Datasheet | Interlink FSR 400 series | https://www.interlinkelectronics.com/fsr-402
doc: Guide | Adafruit force sensitive resistor | https://learn.adafruit.com/force-sensitive-resistor-fsr
---
## How it works
A thin round pad whose resistance falls as it is pressed: over 10 MΩ with nothing on it, about 30 kΩ at 20 g, 6 kΩ at 100 g, 1 kΩ at 1 kg and 250 Ω at 10 kg. It is a resistor, not a module: wire it in a divider with a fixed resistor and read the voltage.

## Pins

| Pin | What it does |
| --- | --- |
| 1 | One lead |
| 2 | The other lead (either way round) |


## Using it in PinForge
- One lead to 3.3 V, the other to an ADC pin with a 10 kΩ resistor to GND: V = 3.3 × 10k / (10k + R_FSR).
- Set the force in the inspector, or hold the pointer on the pad to press it with the "pressing" force.
