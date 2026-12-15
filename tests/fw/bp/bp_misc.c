#include "stm32f1.h"
/* CRC unit, DBGMCU, a timer DMA burst through DMAR (TIM2 update writes CCR1 and CCR2), an unmodelled block (CAN), the DWT cycle counter, a compare-match interrupt's timing, TIM1's break input pin. */
volatile uint32_t res[16];
volatile uint32_t burst[2] = {111, 222};
volatile uint32_t cc_at;
void TIM4_IRQHandler(void) { if (TIM4->SR & TIM_SR_CC1IF) { cc_at = TIM4->CNT; TIM4->SR = ~TIM_SR_CC1IF; TIM4->DIER = 0; } }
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
  DWT->CYCCNT = 5; res[8] = DWT->CYCCNT;                             /* TRCENA = 0: the DWT is off (reads 0, writes ignored) */
  CoreDebug->DEMCR |= CoreDebug_DEMCR_TRCENA_Msk; DWT->CYCCNT = 0; DWT->CTRL = DWT_CTRL_CYCCNTENA_Msk;
  uint32_t c0 = DWT->CYCCNT; for (volatile int i = 0; i < 50; i++) { } res[9] = DWT->CYCCNT - c0;
  DWT->CTRL = 0; c0 = DWT->CYCCNT; for (volatile int i = 0; i < 50; i++) { } res[10] = DWT->CYCCNT - c0; res[11] = DWT->CTRL;
  RCC->APB1ENR |= RCC_APB1ENR_TIM4EN; TIM4->ARR = 0xFFFF; TIM4->CCR1 = 3000; TIM4->DIER = TIM_DIER_CC1IE; NVIC_EnableIRQ(TIM4_IRQn);
  TIM4->CR1 = TIM_CR1_CEN; while (!cc_at) { } res[12] = cc_at; TIM4->CR1 = 0;        /* a compare interrupt comes at the match, not at the next update */
  RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_IOPBEN | RCC_APB2ENR_TIM1EN;     /* TIM1 PWM with the break input on PB12 (active low) */
  gpio_cfg(GPIOA, 8, GPIO_AF_PP_2MHZ); gpio_cfg(GPIOB, 12, GPIO_IN_PULL); GPIOB->BSRR = 1u << 12;
  TIM1->ARR = 99; TIM1->CCR1 = 50; TIM1->CCMR1 = 6u << TIM_CCMR1_OC1M_Pos; TIM1->CCER = TIM_CCER_CC1E;
  TIM1->BDTR = TIM_BDTR_BKE | TIM_BDTR_OSSI | TIM_BDTR_MOE; TIM1->CR1 = TIM_CR1_CEN;
  res[15] = 99; for (;;);
}
