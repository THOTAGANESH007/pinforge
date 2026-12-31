---
title: Joystick (2-axis, KY-023)
doc: Manual | Joy-IT KY-023 joystick module | https://joy-it.net/files/files/Produkte/COM-KY023JM/COM-KY023JM_Anleitung_2024-05-07.pdf
---
## How it works
Two 10 kΩ potentiometers, one for each direction, and a push switch under the stick. VRx and VRy give a voltage from 0 V to the supply, half of it when the stick rests in the middle. Pressing the stick down joins SW to GND.

## Pins

| Pin | What it does |
| --- | --- |
| GND | Ground |
| +5V | Supply for the potentiometers, 3.3 to 5 V |
| VRx | X position, analog |
| VRy | Y position, analog |
| SW | Push switch to GND (needs a pull-up) |


## Using it in PinForge
- Power it from 3.3 V so the outputs fit a 3.3 V ADC (from 5 V the ADC reads full scale from about two thirds of the travel).
- Move the stick with the X and Y sliders in the inspector; hold the pointer on the cap (or use the button) to press it. Use the input pin's pull-up for SW.
