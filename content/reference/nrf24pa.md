---
title: nRF24L01+ 2.4 GHz radio with PA + LNA (SMA antenna)
doc: Datasheet | Nordic nRF24L01+ product specification | https://cdn.sparkfun.com/assets/3/d/8/5/1/nRF24L01P_Product_Specification_1_0.pdf
---
## How it works
A 2.4 GHz radio for short packets (up to 32 bytes) at 250 kbit/s to 2 Mbit/s, with automatic acknowledgements and retries (Enhanced ShockBurst). It is set up over SPI: commands R_REGISTER (0x00 + register) and W_REGISTER (0x20 + register), then W_TX_PAYLOAD (0xA0). Both ends must match on channel (RF_CH), data rate and addresses. CE high starts sending (a pulse of at least 10 µs) or keeps it listening; IRQ goes low on TX_DS (sent), RX_DR (received) or MAX_RT (no ACK after all retries). This version adds a power amplifier and a low-noise amplifier for about 1 km in the open; it needs a clean 3.3 V supply with a capacitor.

## Pins

| Pin | What it does |
| --- | --- |
| VCC | Supply, 3.3 V only (1.9 to 3.6 V) |
| CSN | SPI chip select |
| MOSI, MISO, SCK | SPI |
| IRQ | Interrupt, active low |
| GND | Ground |
| CE | Chip enable: send / listen |


## Using it in PinForge
- Use SPI1 (PA5 SCK, PA6 MISO, PA7 MOSI on the Blue Pill and the NUCLEO) or SSP0 / SSP1 on the LPC1768, with any GPIO pin as chip select. SPI mode 0, at most 10 MHz. Two radios with the same settings talk to each other.
