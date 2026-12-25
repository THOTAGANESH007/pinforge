---
title: AC zero-cross detector (BM1Z102FJ)
doc: Product page | ROHM BM1Z102FJ zero-cross detection IC (datasheet there) | https://www.rohm.com/products/power-management/ac-voltage-zero-cross-detection-ics/bm1z102fj-product
---
## How it works
The board watches the mains and gives a pulse at each zero crossing of the AC wave (100 times a second at 50 Hz), isolated from the mains. Phase control (dimmers, soft starters) times its triac firing from these pulses; they also measure the mains frequency.

## Pins

| Pin | What it does |
| --- | --- |
| ZC | Zero-cross output |
| GND | Ground |
| 12V, 5V | The board's own isolated supplies |
| DO | Digital output |


## Using it in PinForge
- Wire ZC to an EXTI pin and start a timer at each edge.
