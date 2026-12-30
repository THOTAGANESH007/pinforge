---
title: Lift (elevator) machine block
doc: Introduction to elevators | Massachusetts Office of Public Safety, Elevator 101 | https://www.mass.gov/files/documents/2016/07/qw/elevator-101.pdf
---
## How it works
A drum lift: the car hangs on a rope that winds onto a drum in the machine room above the shaft. A motor turns the drum, so the car goes up and down by the drum's turns times its circumference. A counterweight on the other side of the shaft balances the car. Guide rails keep the car and the counterweight straight, buffers in the pit stop the car if it runs too low, and a switch at each floor tells the controller where the car is. The car door must be shut while the car moves.

## Pins
The block has no pins. Real parts work it: the hoist motor, the floor switches, the call buttons and the door servo are all normal parts with their own pins.

## Using it in PinForge
- Place the block, then choose 2 to 8 floors in its settings. It draws the building: the landings, the shaft, the car, the counterweight and the machine room with the drum.
- Hoist motor: a NEMA 17 on an A4988, a 28BYJ-48 on its ULN2003, the JGB37-520 gear motor or a DC motor on a driver. The block uses the first one in the circuit, or the one you pick. Set the drum diameter and the floor height; car travel = turns x drum diameter x pi.
- Floor switches: add a lever limit switch, set it to "pressed by a lift car at a floor" and choose the lift and the floor. It is pressed while the car is within 1.5 mm of that floor. Wire C to an input with a pull-up and NO to GND.
- Call buttons: put a pushbutton on each landing, one side to an input with a pull-up and the other to GND.
- Door: a servo in the circuit opens the car door (its angle between "door closed" and "door open"). Close the door before the motor starts.
- Warnings: the car running onto the pit buffer, up to the overhead stop, or moving with its door open.
- The car starts at the ground floor. Open the "4-floor lift" example to see all of it working together.
