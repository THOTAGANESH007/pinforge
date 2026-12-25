---
title: IRLZ44N logic-level MOSFET
doc: Datasheet | Infineon IRLZ44N | https://www.infineon.com/assets/row/public/documents/24/49/infineon-irlz44n-datasheet-en.pdf
---
## How it works
An N-channel MOSFET is a switch for loads that need more current than a pin can give: heaters, lamps, solenoids, motors (one direction). The gate (G) is driven by the pin; when it is high the drain (D) conducts to the source (S). The IRLZ44N is a logic-level part: it is well on at a 4 to 5 V gate (and usefully on at 3.3 V for moderate currents). The load goes between the supply and the drain, the source to ground. An inductive load (motor, solenoid) needs a diode across it.

## Pins

| Pin | What it does |
| --- | --- |
| G | Gate: from the pin (a 100 ohm series resistor and a 10k pull-down to S are good practice) |
| D | Drain: to the load's minus side |
| S | Source: to ground |


## Using it in PinForge
- PWM on the gate sets the power of a heater or the speed of a motor. Join the load supply's ground to the board's ground.
