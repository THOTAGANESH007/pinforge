---
title: NXP LPC1768
doc: Datasheet | LPC1769/68/67/66/65/64/63 datasheet | https://www.nxp.com/docs/en/data-sheet/LPC1769_68_67_66_65_64_63.pdf
doc: User manual | NXP LPC1768 page: UM10360 user manual and all documents | https://www.nxp.com/part/LPC1768FBD100
doc: Errata | LPC1768 errata sheet | https://www.nxp.com/docs/en/errata/ES_LPC176X.pdf
doc: Programming manual | Arm Cortex-M3 Devices Generic User Guide | https://support.arm.com/documentation/dui0552/a/
---
The LPC1768 is NXP's Cortex-M3 microcontroller with 512 KB of flash, 64 KB of RAM and a rich set of peripherals: Ethernet, USB, CAN, four UARTs, three I2C buses, two SSP ports, an 8-channel 12-bit ADC and a 10-bit DAC. PinForge simulates the chip itself, the way NXP's user manual UM10360 describes it.

## What is on the board

| Part | Details |
| --- | --- |
| Microcontroller | LPC1768FBD100, Cortex-M3, 512 KB flash at 0x00000000, 32 KB local RAM at 0x10000000 plus 32 KB AHB RAM |
| Clocks | 4 MHz internal RC after reset; a 12 MHz crystal and PLL0 give up to 100 MHz |
| Pins | P0.x to P4.x, every pin with up to four functions chosen in PINSEL |
| Serial Monitor | UART0 on P0.2 (TXD0) / P0.3 (RXD0) |

## How PinForge simulates it

System control and PLL0, the pin connect block, GPIO and GPIO interrupts, Timer0 to Timer3 (match, capture and counter mode), PWM1, UART0 to UART3, I2C0 to I2C2 (master and slave), SSP0 / SSP1, the ADC, the DAC, the GPDMA, the RTC, the watchdog and the Cortex-M3 MPU follow UM10360. Mistakes show up as they would on the chip: a peripheral that is powered off in PCONP (Timer2 and Timer3 are off after reset) does not count, and flash wait states too low for the clock are reported.

## Pins to know

- **P0.2 / P0.3**: UART0, the Serial Monitor.
- **P0.27 / P0.28**: I2C0 (true open-drain pins); **P0.0 / P0.1** and **P0.19 / P0.20**: I2C1; **P0.10 / P0.11**: I2C2.
- **P0.15 to P0.18**: SSP0 (SCK, SSEL, MISO, MOSI); **P0.6 to P0.9**: SSP1.
- **P0.23 to P0.26, P1.30, P1.31, P0.2, P0.3**: ADC inputs AD0.0 to AD0.7. **P0.26**: the DAC output.
- **P2.0 to P2.5**: PWM1 outputs 1 to 6 (they are also on P1.18, P1.20, P1.21, P1.23, P1.24 and P1.26).
- Pins are 5 V tolerant when used as digital inputs; analog inputs are not.

## A first program

```c
#include "lpc17xx.h"
int main(void) {
    LPC_GPIO1->FIODIR |= 1u << 18;               /* P1.18 as an output */
    for (;;) {
        LPC_GPIO1->FIOPIN ^= 1u << 18;           /* toggle it */
        for (volatile int i = 0; i < 200000; i++);
    }
}
```
