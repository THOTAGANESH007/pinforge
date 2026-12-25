---
title: Capacitive soil moisture sensor v1.2
doc: Manual | DFRobot capacitive soil moisture sensor (SEN0193) | https://wiki.dfrobot.com/sen0193
---
## How it works
The probe is a capacitor whose value changes with the water around it; a 555 timer circuit turns it into an analog voltage: higher in dry soil, lower in wet soil. Unlike resistive probes it has no bare metal in the soil, so it does not corrode. Calibrate it: read it in air and in water and map between the two.

## Pins

| Pin | What it does |
| --- | --- |
| GND | Ground |
| VCC | Supply, 3.3 to 5.5 V |
| AOUT | Analog output, 0 to 3.0 V |


## Using it in PinForge
- Read AOUT with the ADC and map it between your dry and wet readings.
