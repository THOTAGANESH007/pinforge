---
title: pH sensor kit (probe + signal board)
doc: Manual | DFRobot analog pH sensor (SEN0161-V2) | https://wiki.dfrobot.com/sen0161-v2
---
## How it works
A glass pH probe gives a tiny voltage (about 59 mV per pH step at 25 °C, 0 V at pH 7) with a very high impedance. The signal board buffers and shifts it into a voltage the ADC can read. The probe must be calibrated with buffer solutions (pH 7 and pH 4).

## Pins

| Pin | What it does |
| --- | --- |
| GND | Ground |
| VCC | Supply, 3.3 to 5.5 V |
| A | Analog output to the ADC |


## Using it in PinForge
- Read A with the ADC, average several readings, and use your two-point calibration to get pH.
