---
title: IR receiver module (VS1838B)
doc: Datasheet | Vishay TSOP382 IR receiver (the same kind of 38 kHz receiver) | https://www.vishay.com/docs/82491/tsop382.pdf
doc: Guide | SB-Projects: the NEC infrared protocol | https://www.sbprojects.net/knowledge/ir/nec.php
---
## How it works
The receiver listens for infrared light flashing at 38 kHz and outputs the envelope: its output is low while the 38 kHz burst is on. Remote controls use this to send codes. In the NEC protocol a frame is a 9 ms burst, a 4.5 ms space, then 32 bits (address, inverted address, command, inverted command); each bit is a 562 µs burst followed by a 562 µs space (0) or a 1687 µs space (1). Holding a key sends a repeat code every 108 ms.

## Pins

| Pin | What it does |
| --- | --- |
| S | Signal output (low during a burst) |
| VCC | Supply, 2.7 to 5.5 V |
| GND | Ground |


## Using it in PinForge
- Capture the edges with a timer's input capture or EXTI plus a microsecond timer, then decode the gaps.
- Use the IR remote part to press keys.
