#include "stm32f1.h"
/* Avia's HX711 reference driver (tests/fw/maker/avia_hx711.c) on the Blue Pill. PD_SCK on PB0, DOUT on PB8.
   ADSK is the whole GPIOB output register: PB0 is the only output on port B, so "ADSK=1" / "ADSK=0" set and clear SCK as on the 8051. */
#define ADDO ((GPIOB->IDR >> 8) & 1u)
#define ADSK (GPIOB->ODR)
#include "../maker/avia_hx711.c"
volatile uint32_t res[16], n;
int main(void) {
  RCC->APB2ENR |= RCC_APB2ENR_IOPBEN;
  GPIOB->ODR = 0; gpio_cfg(GPIOB, 0, GPIO_OUT_PP_50MHZ); gpio_cfg(GPIOB, 8, GPIO_IN_FLOATING);
  for (n = 0; n < 16; n++) res[n] = ReadCount();
  for (;;) { }
}
