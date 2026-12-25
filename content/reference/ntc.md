---
title: NTC temperature sensor module (analog)
doc: Datasheet | Vishay NTCLE100E3 NTC thermistor | https://www.vishay.com/docs/29049/ntcle100.pdf
---
## How it works
An NTC thermistor's resistance falls as it gets warmer (10k at 25 °C here). In a voltage divider with a fixed 10k resistor it gives a voltage that changes with temperature. The Beta equation turns the resistance into a temperature: 1/T = 1/T0 + ln(R/R0)/B, with T in kelvin, T0 = 298.15 K, R0 = 10k and B about 3950.

## Pins

| Pin | What it does |
| --- | --- |
| GND | Ground |
| VCC | Supply, 3.3 to 5 V |
| OUT | The divider voltage: read it with the ADC |


## Using it in PinForge
- Feed the module from 3.3 V so the output never exceeds the ADC input range. Set the temperature in the part's settings.
