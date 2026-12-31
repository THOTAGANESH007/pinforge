---
title: Keypad 4×3 (membrane, 12 keys)
doc: Product page | Adafruit membrane 3x4 matrix keypad | https://www.adafruit.com/product/419
doc: Guide | Adafruit matrix keypad pinouts | https://learn.adafruit.com/matrix-keypad
---
## How it works
Twelve keys in four rows and three columns, laid out like a phone: 1 2 3 / 4 5 6 / 7 8 9 / * 0 #. Each key joins one row wire to one column wire while it is pressed, so seven pins read twelve keys. To scan it, drive one row low at a time and read the three columns with pull-ups: a low column means the key where that row and column cross is pressed.

## Pins

| Pin | What it does |
| --- | --- |
| R1 to R4 | Row wires (top row R1) |
| C1 to C3 | Column wires (left column C1) |


## Using it in PinForge
- Click a key in the drawing (it stays pressed while the pointer is down), or type 0-9, * or # while the program runs.
- Rows to four output pins, columns to three input pins with pull-ups enabled. Makers order the seven pins differently; this part uses R1-R4 then C1-C3.
