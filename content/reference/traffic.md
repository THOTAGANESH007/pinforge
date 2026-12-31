---
title: Traffic light module (red, yellow, green)
doc: Datasheet | AZ-Delivery LED traffic light module | https://cdn.shopify.com/s/files/1/1509/1638/files/LED_Ampel_Modul_Datenblatt_AZ-Delivery_Vertriebs_GmbH.pdf
doc: Product page | ProtoSupplies traffic light LED module | https://protosupplies.com/product/traffic-light-led-module/
---
## How it works
Three 8 mm LEDs on a small black board, each with its own series resistor, all sharing GND. A high level on R, Y or G lights that lamp: about 4 mA from a 3.3 V pin and 9 mA from 5 V. PWM on a pin dims its lamp.

## Pins

| Pin | What it does |
| --- | --- |
| G | Green lamp, on when high |
| Y | Yellow lamp, on when high |
| R | Red lamp, on when high |
| GND | Ground, to the board's GND |


## Using it in PinForge
- Wire GND to the board's GND and G, Y, R to three output pins. No resistors are needed: they are on the board.
- The inspector shows the current in each lamp.
