/* Compatibility header: code written for ST's "stm32f4xx.h" builds unchanged (the same register names; this is the STM32F411xE part). */
#ifndef STM32F4XX_H
#define STM32F4XX_H
#include "stm32f4.h"
static inline void SystemInit(void) {}
#endif
