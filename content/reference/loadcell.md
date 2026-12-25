---
title: Load cell (strain-gauge bridge, 50 kg)
doc: Guide | SparkFun: getting started with load cells | https://learn.sparkfun.com/tutorials/getting-started-with-load-cells/all
---
## How it works
A load cell is a metal bar with strain gauges glued on it, wired as a Wheatstone bridge. Weight bends the bar a tiny amount and changes the gauges' resistance; the bridge turns that into a voltage of only a few millivolts (about 1 mV per volt of excitation at full load). That signal is too small for a microcontroller ADC, so it goes to an amplifier ADC such as the HX711.

## Pins

| Pin | What it does |
| --- | --- |
| E+, E- | Excitation: the bridge supply (red and black wires) |
| A-, A+ | The signal output (white and green wires) |


## Using it in PinForge
- Wire E+ / E- and A+ / A- to the same pins of an HX711. Set the weight in its settings.
