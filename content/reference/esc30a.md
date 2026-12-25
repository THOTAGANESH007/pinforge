---
title: 30 A brushless ESC (2-3S)
doc: Manual | Hobbywing brushless ESC user manual | https://www.hobbywing.com/en/products/skywalker-30a.html
---
## How it works
An electronic speed controller drives a brushless motor from a battery. It reads a servo-style pulse (1 ms = stop, 2 ms = full throttle, every 20 ms) and switches the three motor phases. At power-up it needs the throttle at the minimum to arm (it beeps); its BEC gives 5 V for a receiver or a board.

## Pins

| Pin | What it does |
| --- | --- |
| BAT+, BAT- | Battery, 2 to 3 LiPo cells (7 to 12 V) |
| SIG | Throttle pulse input |
| 5V, GND | BEC output, 5 V |
| A, B, C | Motor phases |


## Using it in PinForge
- Make 50 Hz PWM with a timer, start at 1 ms until it arms, then raise the pulse slowly.
