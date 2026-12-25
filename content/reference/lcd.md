---
title: LCD 16×2 (HD44780)
doc: Datasheet | Hitachi HD44780U LCD controller | https://cdn.sparkfun.com/assets/9/5/f/7/b/HD44780.pdf
---
## How it works
The 16×2 text LCD is driven by an HD44780 controller (or a compatible one). The microcontroller writes commands (clear, cursor position, display on) when RS is 0 and characters when RS is 1, on 8 data lines or, more often, on 4 (D4 to D7) in two halves. Each byte is latched on the falling edge of E. Commands take time: most need 37 µs and Clear needs about 1.5 ms, so the program must wait (or read the busy flag with RW = 1). After power-up the controller needs more than 40 ms before the first command and the special 0x3, 0x3, 0x3, 0x2 sequence to enter 4-bit mode.

## Pins

| Pin | What it does |
| --- | --- |
| VSS | Ground |
| VDD | 5 V supply |
| V0 | Contrast: a voltage between 0 and 5 V, usually from a 10k potentiometer |
| RS | Register select: 0 = command, 1 = character |
| RW | 0 = write, 1 = read (tie to GND if you never read) |
| E | Enable: data is taken on its falling edge |
| D0 to D7 | Data lines (in 4-bit mode only D4 to D7 are used) |
| A, K | Backlight LED anode (+) and cathode (-) |


## Using it in PinForge
- The model checks the timing of the datasheet: an E pulse that is too short, a command sent while the controller is busy, or no wait after power-up gives garbage, as on a real display.
- The LCD is a 5 V part; its inputs accept the 3.3 V logic of the boards.
