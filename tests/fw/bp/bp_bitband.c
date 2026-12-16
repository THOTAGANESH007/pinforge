#include "stm32f1.h"
/* Cortex-M3 bit-banding on the Blue Pill (PM0056 2.2.5): alias = 0x22000000 + (SRAM byte offset) x 32 + bit x 4, and 0x42000000 for peripherals.
   res[0] SRAM word after setting bit 5 through its alias (20h)        res[1] alias reads: bit 5 | bit 4 << 1 (1)
   res[2] word after a BYTE alias write to bit 3 (28h), res[3] the byte alias read (1)
   res[4] word after writing 0xFFFFFFFE to bit 5's alias: only bit 0 of the value counts, so bit 5 is cleared (08h)
   res[5] GPIOA->ODR after setting bit 5 through the peripheral alias (PA5 goes high)       res[6] RCC->CR HSIRDY read through its alias (1)
   res[7] TIM2->SR & 3 after clearing UIF through its alias with UIF and CC1IF both set: SR is rc_w0, so the read-modify-write writes 1 back to
          CC1IF (no effect) and 0 to UIF: CC1IF stays (2)        res[15] = 99 at the end */
#define BB_SRAM(a, b) (*(volatile uint32_t *)(0x22000000u + ((uint32_t)(a) - 0x20000000u) * 32u + (b) * 4u))
#define BB_SRAM8(a, b) (*(volatile uint8_t *)(0x22000000u + ((uint32_t)(a) - 0x20000000u) * 32u + (b) * 4u))
#define BB_PER(a, b) (*(volatile uint32_t *)(0x42000000u + ((uint32_t)(a) - 0x40000000u) * 32u + (b) * 4u))
volatile uint32_t res[16], w;
int main(void) {
  w = 0;
  BB_SRAM(&w, 5) = 1; res[0] = w;
  res[1] = BB_SRAM(&w, 5) | (BB_SRAM(&w, 4) << 1);
  BB_SRAM8(&w, 3) = 1; res[2] = w; res[3] = BB_SRAM8(&w, 3);
  BB_SRAM(&w, 5) = 0xFFFFFFFEu; res[4] = w;
  RCC->APB2ENR |= RCC_APB2ENR_IOPAEN; gpio_cfg(GPIOA, 5, GPIO_OUT_PP_2MHZ); GPIOA->ODR = 0;
  BB_PER(&GPIOA->ODR, 5) = 1; res[5] = GPIOA->ODR;
  res[6] = BB_PER(&RCC->CR, 1);
  RCC->APB1ENR |= RCC_APB1ENR_TIM2EN; TIM2->EGR = TIM_EGR_UG | TIM_EGR_CC1G;
  BB_PER(&TIM2->SR, 0) = 0; res[7] = TIM2->SR & 3;
  res[15] = 99;
  for (;;) { }
}
