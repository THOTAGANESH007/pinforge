---
title: Potentiometer
doc: Datasheet | Bourns PTV09 rotary potentiometer | https://www.bourns.com/docs/Product-Datasheets/PTV09.pdf
---
## How it works
A potentiometer is a resistor with a sliding contact (the wiper). With its ends on VCC and GND, the wiper gives any voltage between them as the knob turns. Read it with the ADC: a 12-bit ADC gives 0 at GND and 4095 at the reference voltage.

## Pins

| Pin | What it does |
| --- | --- |
| VCC | One end of the track: the supply (3.3 V for the ADC) |
| SIG | The wiper: the voltage you read |
| GND | The other end of the track |


## Using it in PinForge
- Wire VCC to 3V3, GND to GND and SIG to an analog pin (PA0 on the Blue Pill, P0.23 on the LPC1768, PA0 / A0 on the NUCLEO).
- Turn the knob with the mouse while the program runs. Do not feed 5 V to an analog pin: the ADC inputs of these chips are not 5 V tolerant.
