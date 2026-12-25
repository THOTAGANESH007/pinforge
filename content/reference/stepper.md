---
title: 28BYJ-48 stepper motor with ULN2003 board
doc: Datasheet | 28BYJ-48 5 V stepper motor | https://www.mouser.com/datasheet/2/758/stepd-01-data-sheet-1143075.pdf
doc: Datasheet | Texas Instruments ULN2003A driver | https://www.ti.com/lit/ds/symlink/uln2003a.pdf
---
## How it works
A unipolar stepper motor turns a fixed angle each time the current moves to the next coil. The ULN2003 board switches the four coils from IN1 to IN4. In full-step mode the program energises the coils in the order 1, 2, 3, 4; in half-step mode it alternates one and two coils (8 steps a cycle). With its 1:64 gearbox the output shaft needs about 2048 full steps (4096 half steps) for one turn. Too fast a sequence (more than about 500 steps a second) and the motor misses steps.

## Pins

| Pin | What it does |
| --- | --- |
| IN1 to IN4 | Coil inputs from GPIO pins |
| GND | Ground |
| VCC | Motor supply, 5 V |


## Using it in PinForge
- Step from a timer interrupt for an even speed. Feed VCC from the 5 V supply.
