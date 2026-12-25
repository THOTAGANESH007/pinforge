---
title: ZMPT101B mains voltage sensor
doc: Guide | Wikipedia: instrument (voltage) transformers | https://en.wikipedia.org/wiki/Instrument_transformer
---
## How it works
A small current transformer that isolates the mains: the module's op-amp gives an AC voltage centred on VCC / 2 whose size follows the mains voltage. To measure, sample it quickly (for example 1000 times over 20 ms), remove the middle, take the RMS and scale it with a calibration factor.

## Pins

| Pin | What it does |
| --- | --- |
| VCC | Supply, 5 V |
| OUT | Analog output (AC around 2.5 V) |
| GND, GND2 | Ground |


## Using it in PinForge
- Divide OUT for a 3.3 V ADC, sample with a timer-triggered ADC (or DMA) and compute the RMS. Real mains is dangerous: on a real board only use the module's isolated side.
