---
title: Buzzer (passive, piezo)
doc: Datasheet | TDK PS series piezoelectric buzzers | https://product.tdk.com/system/files/dam/doc/product/sw_piezo/sw_piezo/piezo-buzzer/catalog/piezoelectronic_buzzer_ps_en.pdf
---
## How it works
A passive buzzer makes a sound only while its pins see a changing voltage: the pitch is the frequency of the signal. A 50 % square wave of 1 kHz gives a 1 kHz tone. (An active buzzer has its own oscillator and beeps on a steady DC level; this part is the passive kind.)

## Pins

| Pin | What it does |
| --- | --- |
| 1 | Drive with the signal (a pin or a PWM output) |
| 2 | Ground |


## Using it in PinForge
- Make a tone with a timer's PWM output, or by toggling a pin at twice the frequency you want. The simulator measures the frequency from the edges and shows the sound waves.
- A steady high level gives no sound.
