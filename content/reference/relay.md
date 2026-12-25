---
title: Relay module, 1 channel (SRD-05VDC)
doc: Datasheet | Songle SRD relay (SRD-05VDC-SL-C) | https://www.circuitbasics.com/wp-content/uploads/2015/11/SRD-05VDC-SL-C-Datasheet.pdf
---
## How it works
A relay is a switch moved by an electromagnet, so a small signal can switch a separate circuit (up to 10 A on this relay). The module has a transistor to drive the coil and a diode across it. When the coil is on, COM connects to NO (normally open); when it is off, COM connects to NC (normally closed). Most modules switch on when IN is low.

## Pins

| Pin | What it does |
| --- | --- |
| IN | Control input (on most modules, low = relay on) |
| GND | Ground |
| VCC | Coil supply, 5 V |
| NO | Normally open contact |
| COM | Common contact |
| NC | Normally closed contact |


## Using it in PinForge
- Feed VCC from the 5 V supply; the 3.3 V pin cannot drive the coil. Check in the part's settings whether IN is active low.
- The contacts take a moment to move and bounce, as on the real relay.
