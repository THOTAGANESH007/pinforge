---
title: STM32 Blue Pill (STM32F103C8)
doc: Datasheet | STM32F103x8 / xB datasheet (DS5319) | https://www.st.com/resource/en/datasheet/stm32f103c8.pdf
doc: Reference manual | RM0008: STM32F101/102/103/105/107 reference manual | https://www.st.com/resource/en/reference_manual/rm0008-stm32f101xx-stm32f102xx-stm32f103xx-stm32f105xx-and-stm32f107xx-advanced-armbased-32bit-mcus-stmicroelectronics.pdf
doc: Programming manual | PM0056: STM32F10xxx Cortex-M3 programming manual | https://www.st.com/resource/en/programming_manual/pm0056-stm32f10xxx20xxx21xxxl1xxxx-cortexm3-programming-manual-stmicroelectronics.pdf
doc: Errata | ES096: STM32F101x8/B, F102x8/B and F103x8/B device limitations | https://www.st.com/resource/en/errata_sheet/es096-stm32f101x8b-stm32f102x8b-and-stm32f103x8b-medium-density-device-limitations-stmicroelectronics.pdf
---
The Blue Pill is a small, low-cost board built around ST's STM32F103C8: an Arm Cortex-M3 at up to 72 MHz with 64 KB of flash and 20 KB of RAM. It is the board many university labs use, and PinForge runs the same binary you would flash onto it.

## What is on the board

| Part | Details |
| --- | --- |
| Microcontroller | STM32F103C8T6, Cortex-M3, 64 KB flash at 0x08000000, 20 KB RAM at 0x20000000 |
| Clocks | 8 MHz internal HSI after reset; an 8 MHz crystal (HSE) and the PLL give up to 72 MHz |
| LED | PC13, lights when the pin is **low** |
| Buttons | RESET only |
| Power | USB 5 V or the 5V pin; a 3.3 V regulator feeds the chip |
| Debug | SWD on the 4-pin header (SWDIO PA13, SWCLK PA14) |

## How PinForge simulates it

The chip model follows RM0008 register by register: GPIO (with the AFIO remaps), EXTI and the NVIC, TIM1 to TIM4, USART1 to USART3, I2C1 and I2C2 (master and slave), SPI1 and SPI2 (master and slave), ADC1, DMA1, the RTC, the watchdogs and the flash interface. Wrong code fails the way it does on the board: a peripheral whose clock is off does not answer, a pin left as input does not drive, and a clock above the limits is reported.

## Pins to know

- **PC13** is the on-board LED. PC13 to PC15 can sink only 3 mA and switch at 2 MHz at most: use them for the LED, not for loads.
- **PA9 / PA10** are USART1 TX / RX: the Serial Monitor in PinForge listens on USART1.
- **PB6 / PB7** are I2C1, **PB10 / PB11** are I2C2. **PA5 / PA6 / PA7** are SPI1, **PB13 / PB14 / PB15** are SPI2.
- **PA13 / PA14** are the debug pins. **PA15, PB3 and PB4** are JTAG pins after reset: free them with AFIO_MAPR.SWJ_CFG before using them as GPIO.
- Most pins are 5 V tolerant (marked FT in the datasheet); the analog pins (PA0 to PA7, PB0, PB1) are not.

## A first program

```c
#include "stm32f1.h"
int main(void) {
    RCC->APB2ENR |= RCC_APB2ENR_IOPCEN;          /* clock for port C */
    gpio_cfg(GPIOC, 13, GPIO_OUT_PP_2MHZ);       /* PC13 as an output */
    for (;;) {
        GPIOC->ODR ^= 1u << 13;                  /* toggle the LED */
        for (volatile int i = 0; i < 300000; i++);
    }
}
```
