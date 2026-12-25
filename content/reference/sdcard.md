---
title: SD card (SPI mode)
doc: Specification | SD Association Physical Layer Simplified Specification | https://www.sdcard.org/downloads/pls/
doc: Guide | Elm-ChaN: how to use MMC / SD cards with SPI | https://elm-chan.org/docs/mmc/mmc_e.html
---
## How it works
An SD card can talk SPI. After power-up send at least 74 clocks with CS high, then CMD0 (reset, the card answers 0x01), CMD8 (checks the voltage; SDHC cards answer), then ACMD41 (CMD55 + CMD41) until the card leaves idle, and CMD58 to read the OCR (SDHC cards are addressed in 512-byte blocks). CMD17 reads a block: wait for the 0xFE token, then 512 bytes and 2 CRC bytes. CMD24 writes one.

## Pins

| Pin | What it does |
| --- | --- |
| VCC | Supply, 3.3 V |
| GND | Ground |
| CLK | SPI clock |
| DI | Data in (MOSI) |
| DO | Data out (MISO) |
| CS | Chip select, active low |


## Using it in PinForge
- Use SPI1 (PA5 SCK, PA6 MISO, PA7 MOSI on the Blue Pill and the NUCLEO) or SSP0 / SSP1 on the LPC1768, with any GPIO pin as chip select. Start at 400 kHz or less, then speed up after initialisation.
- The card model holds a FAT file system you can read with a library such as FatFs.
