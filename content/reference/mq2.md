---
title: MQ-2 smoke and gas sensor module
doc: Datasheet | Hanwei MQ-2 gas sensor | https://www.pololu.com/file/0J309/MQ2.pdf
---
## How it works
A tin-dioxide sensing layer is heated (5 V, about 150 mA); flammable gas and smoke lower its resistance. The module turns that into an analog voltage (AO) and, through an LM393 comparator, a digital alarm (DO) set by its potentiometer. It needs a warm-up of a few minutes (24 h for best accuracy) and calibration in clean air.

## Pins

| Pin | What it does |
| --- | --- |
| VCC | Heater and module supply, 5 V |
| GND | Ground |
| DO | Digital alarm output (low when the gas level is above the set point) |
| AO | Analog output |


## Using it in PinForge
- AO can reach 5 V: use a divider before an ADC pin.
