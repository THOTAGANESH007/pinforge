---
title: VFD frequency drive (1-phase in, 3-phase out, Modbus RTU and 0 to 10 V)
doc: Guide | ABB: what is a variable speed drive | https://www.abb.com/global/en/areas/motion/drives/expertise-technology/what-is-a-variable-speed-drive
---
## How it works
A variable frequency drive runs a 3-phase induction motor at any speed by changing the frequency (and voltage) of its output: the motor speed follows n = 120 f / poles. This drive can be controlled three ways: the FWD / REV terminals with the speed from a 0 to 10 V signal on AI, or Modbus RTU over RS-485 (write 2000H: 1 = forward run, 6 = stop; write 1000H: speed as -10000 to 10000 = -100 to 100 %; read 1001H: running frequency in 0.01 Hz).

## Pins

| Pin | What it does |
| --- | --- |
| COM | Common of the digital inputs |
| X1, X2, X3 | Multi-function inputs |
| REV, FWD | Reverse / forward run (join to COM) |
| +10V | 10 V reference for a speed potentiometer |
| AI | Analog speed input, 0 to 10 V |
| 485+, 485- | RS-485 (to A and B of a MAX485) |
| U, V, W | 3-phase motor output |


## Using it in PinForge
- Talk Modbus to it through a MAX485 module, or give FWD and a 0 to 10 V speed with the PWM to 0-10 V converter. Its parameters decide which control source it listens to, as on a real drive.
