---
title: IR obstacle sensor (FC-51 type)
doc: Datasheet | Texas Instruments LM393 comparator | https://www.ti.com/lit/ds/symlink/lm393.pdf
---
## How it works
An infrared LED shines forward and a photodiode looks for its reflection. An LM393 comparator turns the reflection into a digital output: OUT goes low when an object is closer than the distance set by the potentiometer (about 2 to 30 cm, depending on the surface).

## Pins

| Pin | What it does |
| --- | --- |
| OUT | Digital output: low when an object is seen |
| GND | Ground |
| VCC | Supply, 3.3 to 5 V |


## Using it in PinForge
- Read OUT as an input or use it as a falling-edge interrupt. Set the object distance in its settings.
