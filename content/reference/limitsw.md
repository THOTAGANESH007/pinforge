---
title: Limit switch (lever micro switch)
doc: Datasheet | Omron D2F / SS micro switches | https://omronfs.omron.com/en_US/ecb/products/pdf/en-ss.pdf
---
## How it works
A snap-action switch with a lever: a moving part of a machine presses it at the end of its travel. It has a common contact (C) that joins NO when pressed and NC when released.

## Pins

| Pin | What it does |
| --- | --- |
| C | Common |
| NO | Normally open: joined to C while pressed |
| NC | Normally closed: joined to C while released |


## Using it in PinForge
- Wire C to GND and NO (or NC) to an input with a pull-up. Use it to stop a motor or to find the home position.
- In its settings it can also be pressed by a lift car at a floor (the Lift machine block): the car presses it while it is within 1.5 mm of that floor.
