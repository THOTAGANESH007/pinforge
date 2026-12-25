---
title: RGB LED
doc: Product page | SparkFun RGB LED, common cathode (with its datasheet) | https://www.sparkfun.com/led-rgb-clear-common-cathode.html
---
## How it works
Three LEDs (red, green and blue) in one package with one common pin. Mixing them makes any colour: red plus green looks yellow, all three look white. Each colour needs its own resistor, and PWM on each one sets its brightness, so three PWM channels give any colour.

## Pins

| Pin | What it does |
| --- | --- |
| R | Red LED |
| G | Green LED |
| B | Blue LED |
| COM | Common pin: GND for common cathode, the supply for common anode |


## Using it in PinForge
- Choose common cathode or common anode in its settings. With common anode a colour is brightest when its PWM duty is lowest.
