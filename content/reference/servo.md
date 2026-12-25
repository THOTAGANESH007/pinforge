---
title: Servo motor (SG90 type)
doc: Guide | How hobby servos are controlled (Pololu) | https://www.pololu.com/blog/17/servo-control-interface-in-detail
---
## How it works
A hobby servo turns its arm to an angle set by the width of a pulse repeated every 20 ms (50 Hz). About 1.0 ms means one end, 1.5 ms the middle and 2.0 ms the other end (many servos accept 0.5 to 2.5 ms for a full 180°). Inside, a small motor, a gearbox and a potentiometer on the output shaft form a control loop that holds the angle.

## Pins

| Pin | What it does |
| --- | --- |
| GND | Ground (brown or black wire) |
| V+ | Supply, 4.8 to 6 V (red wire): from a 5 V supply, not from a 3.3 V pin |
| PWM | Control pulse (orange or yellow wire): 3.3 V logic is enough |


## Using it in PinForge
- Make the pulse with a timer in PWM mode: a 1 MHz timer clock, a period of 20000 counts and a compare value of 1000 to 2000.
- Feed V+ from the 5 V supply part and join its GND to the board's GND, or the servo will not move.
