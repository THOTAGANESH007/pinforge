---
title: LDR light sensor module (analog + digital)
doc: Datasheet | GL5528 photoresistor (SparkFun SEN-09088) | https://cdn.sparkfun.com/datasheets/Sensors/LightImaging/SEN-09088.pdf
doc: Datasheet | Texas Instruments LM393 comparator (the module's DO) | https://www.ti.com/lit/ds/symlink/lm393.pdf
---
## How it works
A light-dependent resistor's resistance falls as light rises (about 10k to 20k in daylight, around 1M in the dark). On the module it forms a voltage divider whose voltage is the analog output AO. An LM393 comparator compares it with the potentiometer's setting and gives a digital output DO.

## Pins

| Pin | What it does |
| --- | --- |
| VCC | Supply, 3.3 to 5 V |
| GND | Ground |
| DO | Digital output from the comparator |
| AO | Analog output: read it with the ADC |


## Using it in PinForge
- Read AO with the ADC for a light level, or DO as a plain input for dark / light. Power the module from 3.3 V when AO goes to an analog pin.
