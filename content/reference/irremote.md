---
title: IR remote control (21 keys, NEC)
doc: Guide | SB-Projects: the NEC infrared protocol | https://www.sbprojects.net/knowledge/ir/nec.php
---
## How it works
The common 21-key "Car MP3" remote sends NEC codes on a 38 kHz infrared carrier: address 0x00 and a different command byte for each key. It needs no wiring: in PinForge it sends to every IR receiver in the circuit.

## Using it in PinForge
- Add an IR receiver module, then click the remote's keys while the program runs.
