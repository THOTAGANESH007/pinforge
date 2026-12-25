---
title: Keypad 4×4 (matrix)
doc: Guide | Adafruit: membrane keypads and how a key matrix is scanned | https://learn.adafruit.com/matrix-keypad
---
## How it works
The 16 keys sit where 4 row lines cross 4 column lines; pressing a key joins its row to its column. To read the keypad the program drives one row low at a time and reads the four columns (with pull-ups): a column that reads 0 tells which key in that row is pressed. Eight pins read sixteen keys.

## Pins

| Pin | What it does |
| --- | --- |
| R1 to R4 | Row lines: outputs, driven low one at a time |
| C1 to C4 | Column lines: inputs with pull-ups |


## Using it in PinForge
- Click a key to press it. Scan the rows in a loop or from a timer, and debounce like a pushbutton.
- Driving a row high instead of leaving it high through a pull-up can short two outputs when two keys are pressed: drive the active row low and set the others as inputs, or use open-drain outputs.
