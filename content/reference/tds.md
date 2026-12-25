---
title: TDS meter (water quality)
doc: Manual | DFRobot analog TDS sensor (SEN0244) | https://wiki.dfrobot.com/sen0244
---
## How it works
TDS (total dissolved solids, in ppm) is worked out from the water's electrical conductivity. The board drives the probe with AC (so it does not corrode) and gives a voltage of 0 to 2.3 V. The maker's formula turns voltage into ppm, corrected for temperature.

## Pins

| Pin | What it does |
| --- | --- |
| GND | Ground |
| VCC | Supply, 3.3 to 5.5 V |
| A | Analog output to the ADC |


## Using it in PinForge
- Read A with the ADC and apply the maker's formula; correct for temperature with a DS18B20 in the same water.
