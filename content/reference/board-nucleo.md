---
title: NUCLEO-F411RE (STM32F411RE)
doc: Datasheet | STM32F411xC / xE datasheet (DS10314) | https://www.st.com/resource/en/datasheet/stm32f411re.pdf
doc: Reference manual | RM0383: STM32F411xC/E reference manual | https://www.st.com/resource/en/reference_manual/rm0383-stm32f411xce-advanced-armbased-32bit-mcus-stmicroelectronics.pdf
doc: User manual | UM1724: STM32 Nucleo-64 boards (MB1136) | https://www.st.com/resource/en/user_manual/um1724-stm32-nucleo64-boards-mb1136-stmicroelectronics.pdf
doc: Programming manual | PM0214: Cortex-M4 programming manual | https://www.st.com/resource/en/programming_manual/pm0214-stm32-cortexm4-mcus-and-mpus-programming-manual-stmicroelectronics.pdf
---
The NUCLEO-F411RE is ST's Nucleo-64 board with the STM32F411RE: an Arm Cortex-M4 with a floating-point unit at up to 100 MHz, 512 KB of flash and 128 KB of RAM. The board has an ST-LINK debugger on board, Arduino-style headers and the ST morpho headers.

## What is on the board

| Part | Details |
| --- | --- |
| Microcontroller | STM32F411RET6, Cortex-M4F, 512 KB flash at 0x08000000, 128 KB RAM at 0x20000000 |
| Clocks | 16 MHz internal HSI after reset; the ST-LINK's 8 MHz clock (HSE bypass) and the PLL give up to 100 MHz |
| LED | LD2 on PA5 (lights when the pin is **high**) |
| Buttons | B1 (USER) on PC13, low when pressed; B2 is RESET |
| Serial Monitor | USART2 on PA2 / PA3, through the ST-LINK's virtual COM port |

## How PinForge simulates it

The Cortex-M4F core runs the DSP and single-precision floating-point instructions with IEEE rounding. The chip follows RM0383: RCC and PWR (with the voltage scale), GPIO with alternate functions, EXTI, TIM1 to TIM5 and TIM9 to TIM11, USART1 / 2 / 6, I2C1 to I2C3, SPI1 to SPI5, ADC1, DMA1 and DMA2, the RTC and the MPU.

## Pins to know

- **PA5**: LD2, and also SPI1 SCK and the Arduino D13 pin.
- **PC13**: the blue user button B1.
- **PA2 / PA3**: USART2, wired to the ST-LINK (not to D1 / D0 unless solder bridges are changed).
- **PB8 / PB9** (D15 / D14): I2C1 on the Arduino header; PB6 / PB7 are I2C1 too.
- Running above 84 MHz needs voltage scale 1 (PWR_CR.VOS) and enough flash wait states.

## A first program

```c
#include "stm32f4xx.h"
int main(void) {
    RCC->AHB1ENR |= RCC_AHB1ENR_GPIOAEN;         /* clock for port A */
    GPIOA->MODER |= 1u << (5 * 2);               /* PA5 as an output */
    for (;;) {
        GPIOA->ODR ^= 1u << 5;                   /* toggle LD2 */
        for (volatile int i = 0; i < 400000; i++);
    }
}
```
