# Check against NXP's own example code

NXP's **LPC17xx CMSIS driver library** comes with an example program for every peripheral, each with an `abstract.txt` that says what the
board does (NXP tested them on the Keil MCB1700 and IAR KickStart boards). This tool builds those examples **unchanged** and runs them in
the PinForge LPC1768 model, playing the board's part (keys typed on the serial port, pin edges, a wire from MOSI to MISO, a wire from a
timer output to a capture pin, ADC voltages), and compares the result with NXP's description.

It is a second opinion for the parts not yet checked on our own board. It catches wrong logic in normal use; it cannot settle exact timings
or behaviour the examples do not exercise. That still needs `tests/hw-validation`.

```sh
git clone --depth 1 https://github.com/scottellis/lpc17xx.cmsis.driver.library /tmp/nxp-lib
node tools/nxp-check/check.js /tmp/nxp-lib            # about 8 minutes; add a name to run one, e.g. RTC/Calibration
```

The library is not copied into this repository: only `build.sh` (compiles the example's C files with NXP's drivers and headers at -O0,
as NXP's makefiles do; nothing from the library is run on the machine), `startup.c` / `nxp.ld` (PinForge's start-up plus the CMSIS
`SystemInit()` call, with a heap and AHB RAM) and `check.js` (the cases and what NXP says should happen).

Verdicts: **PASS** behaves as NXP describes; **OPEN** differs and only a board can say which is right (each names its hardware-validation
line); **GAP** a feature that is not modelled; **FAIL** a disagreement to fix.

## Result (12 Dec 2026): 16 PASS, 1 OPEN, 1 GAP (18 examples)

RTC calibration, watchdog interrupt (5.00 s) and reset (cause reported), timer capture on both edges, frequency
measurement through a wired match output (250, 37, 999 Hz), timer match every 1.0001 s, GPDMA memory-to-memory, flash-to-RAM and linked
list, ADC polling / interrupt / burst / DMA, SSP with DMA through a MOSI-MISO wire, DAC 60 Hz triangle by DMA, DAC by byte-wide DMA.

- OPEN: RTC alarm example (board line A19): its seconds interrupt works, but it clears the seconds flag with `ILR |= 1`, which also clears an alarm flag set at the same instant.
- GAP: ADC conversions started by EINT0 or a timer match.

## What it found and fixed in the model

- **TBB / TBH with the PC as base** (`tbb [pc, r0]`, how GCC compiles a `switch` into a jump table) halted the simulator: the decoder only
  accepted r0 as the base register. Any program with such a switch stopped with "Unimplemented instruction", on both boards.
- **PLL1** (the USB PLL) was missing: the standard CMSIS `SystemInit()` (Keil's default project too) waits for its lock bit and hung.
- **RTC calibration** adjusted every CALVAL seconds; NXP's driver writes CALVAL = period - 1, so it is every CALVAL + 1 seconds.
- **Byte writes to the DAC register** now reach the value field (copied into every byte lane), as NXP's byte-wide DAC DMA needs (board line D90).
- The ADC / DAC pull-resistor warnings became notes (NXP's examples leave the pull-up on and work).

It also showed three mistakes in that 2011 release of NXP's code, which the model reports or reproduces faithfully: FLASHTIM = 3 at
100 MHz (NXP's own comment says 80 MHz at most), an ADC clock of 25 MHz (13 MHz at most) from an integer division, and UART divisors for
1.5625 Mbaud instead of 115200 (the same numbers come out when the function is compiled for a PC).
