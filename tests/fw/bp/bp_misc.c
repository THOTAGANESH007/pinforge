#include "stm32f1.h"
/* CRC unit, DBGMCU, a timer DMA burst through DMAR (TIM2 update writes CCR1 and CCR2), an unmodelled block (CAN). */
volatile uint32_t res[16];
volatile uint32_t burst[2] = {111, 222};
int main(void) {
  CRC->DR = 0x12345678; res[0] = CRC->DR;                           /* clock off: nothing */
  RCC->AHBENR |= RCC_AHBENR_CRCEN | RCC_AHBENR_DMA1EN; CRC->CR = CRC_CR_RESET; CRC->DR = 0x12345678; res[1] = CRC->DR;
  CRC->IDR = 0xA5; res[2] = CRC->IDR; CRC->CR = CRC_CR_RESET; res[3] = CRC->DR;
  res[4] = DBGMCU->IDCODE;
  RCC->APB1ENR |= RCC_APB1ENR_TIM2EN;
  TIM2->DCR = (1u << TIM_DCR_DBL_Pos) | (0x34 / 4);
  DMA1_Channel2->CPAR = (uint32_t)&TIM2->DMAR; DMA1_Channel2->CMAR = (uint32_t)burst; DMA1_Channel2->CNDTR = 2;
  DMA1_Channel2->CCR = DMA_CCR_DIR | DMA_CCR_MINC | DMA_CCR_PSIZE_1 | DMA_CCR_MSIZE_1 | DMA_CCR_EN;
  TIM2->ARR = 99; TIM2->DIER = TIM_DIER_UDE; TIM2->CR1 = TIM_CR1_CEN; while (!(DMA1->ISR & DMA_ISR_TCIF2)); TIM2->CR1 = 0;
  res[5] = TIM2->CCR1; res[6] = TIM2->CCR2;
  RCC->APB1ENR |= RCC_APB1ENR_CAN1EN; res[7] = *(volatile uint32_t *)0x40006400;
  res[15] = 99; for (;;);
}
