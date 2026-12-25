---
title: Flame sensor module (IR)
doc: Datasheet | Texas Instruments LM393 comparator | https://www.ti.com/lit/ds/symlink/lm393.pdf
---
## How it works
An infrared photodiode that is most sensitive to 760 to 1100 nm, the light of a flame. The module gives the light level on AO and, through an LM393 comparator, a digital output DO that goes low when a flame is seen.

## Pins

| Pin | What it does |
| --- | --- |
| AO | Analog output |
| DO | Digital output, low on flame |
| GND | Ground |
| VCC | Supply, 3.3 to 5 V |


## Using it in PinForge
- Read DO as an interrupt for an alarm, AO with the ADC for the strength.
