---
title: LED (light-emitting diode)
doc: Datasheet | Kingbright WP7113ID 5 mm red LED | https://www.kingbrightusa.com/images/catalog/SPEC/WP7113ID.pdf
---
## How it works
An LED lets current flow only from its anode (A, the longer leg) to its cathode (C) and gives light while it does. Once it conducts, its voltage stays near its forward voltage (about 2 V for red, about 3 V for blue and white), so a resistor in series must set the current: R = (3.3 V - Vf) / I. With 3.3 V, a red LED and 10 mA that is about 130 ohm; 220 to 330 ohm is the usual safe choice.

## Pins

| Pin | What it does |
| --- | --- |
| A | Anode: the + side, towards the supply or the pin that drives it high |
| C | Cathode: the - side, towards GND or the pin that pulls it low |


## Using it in PinForge
- Wire pin to resistor to A, and C to GND: the LED lights when the pin is high. Wire it the other way (3V3 to A, C to the pin) and it lights when the pin is low, like the Blue Pill's PC13 LED.
- A PWM signal makes it dim: the simulator averages the light over time like your eye does.
- An LED with no resistor across a supply draws too much current: PinForge marks it as damaged, as a real LED would burn.
