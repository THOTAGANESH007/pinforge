---
title: Pushbutton
doc: Datasheet | Omron B3F tactile switch | https://omronfs.omron.com/en_US/ecb/products/pdf/en-b3f.pdf
---
## How it works
A tactile pushbutton closes a contact only while it is pressed. Its four legs are two pairs: the two legs on each side (1.l / 1.r and 2.l / 2.r) are always joined, and pressing the button joins pair 1 to pair 2. A real contact bounces: for a few milliseconds it opens and closes many times before it settles, so a program that counts edges sees several presses unless it debounces.

## Pins

| Pin | What it does |
| --- | --- |
| 1.l, 1.r | The first side; these two are always connected |
| 2.l, 2.r | The second side; connected to side 1 while the button is pressed |


## Using it in PinForge
- Typical wiring: one side to the input pin, the other to GND, and the pin's internal pull-up on (or a 10k resistor to 3V3). The pin reads 0 while the button is pressed.
- The part simulates bounce by default (set it to none in its settings to test without it). Debounce in software: read the pin again after 10 to 20 ms.
- Click the button to press it; hold it to keep it pressed.
