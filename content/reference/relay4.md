---
title: 4-channel relay module (SRD-05VDC)
doc: Datasheet | Songle SRD relay (SRD-05VDC-SL-C) | https://www.circuitbasics.com/wp-content/uploads/2015/11/SRD-05VDC-SL-C-Datasheet.pdf
---
## How it works
Four relays with optocoupled inputs (active low). With the JD-VCC jumper removed, the coils take their own 5 V supply on JD-VCC while VCC (3.3 or 5 V) only feeds the optocouplers' LEDs: the board side and the coil side are then isolated.

## Pins

| Pin | What it does |
| --- | --- |
| IN1 to IN4 | Control inputs, low = relay on |
| VCC | Input-side supply |
| GND | Ground |
| JD-VCC | Coil supply, 5 V |
| VCC2, GND2 | The jumper header: VCC2 is the same as VCC (the yellow jumper joins it to JD-VCC), GND2 is the coil ground (the same as GND) |
| NOx, COMx, NCx | The contacts of relay x |


## Using it in PinForge
- Drive IN1 to IN4 from GPIO pins (set them high at start so the relays stay off).
