#include "stm32f1.h"
/* TIM inputs and TIM1 (RM0008 chapters 14 and 15): input capture with prescaler / overcapture / filter, encoder mode, a master / slave pair,
   gated mode, TIM1 main output enable and complementary outputs with dead time. 8 MHz HSI everywhere. The test drives the input pins. */
volatile uint32_t res[40];
volatile uint32_t caps[16], ncap;
void TIM3_IRQHandler(void) { uint32_t sr = TIM3->SR; if (sr & TIM_SR_CC1IF) { uint32_t v = TIM3->CCR1; if (ncap < 16) caps[ncap] = v; ncap++; } }
static void delay(int n) { for (volatile int i = 0; i < n; i++); }
int main(void) {
  RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_IOPBEN | RCC_APB2ENR_AFIOEN | RCC_APB2ENR_TIM1EN;
  RCC->APB1ENR |= RCC_APB1ENR_TIM2EN | RCC_APB1ENR_TIM3EN | RCC_APB1ENR_TIM4EN;
  /* capture on TIM3 CH1 (PA6), rising edges, 1 MHz count */
  gpio_cfg(GPIOA, 6, GPIO_IN_FLOATING);
  TIM3->PSC = 7; TIM3->CCMR1 = TIM_CCMR1_CC1S_0; TIM3->CCER = TIM_CCER_CC1E; TIM3->EGR = TIM_EGR_UG; TIM3->SR = 0;
  TIM3->DIER = TIM_DIER_CC1IE; NVIC_EnableIRQ(TIM3_IRQn); TIM3->CR1 = TIM_CR1_CEN; res[31] = 1;
  while (ncap < 4); res[31] = 2;
  TIM3->DIER = 0; TIM3->SR = 0; res[31] = 3;                                   /* two edges come without a read: overcapture */
  while (!(TIM3->SR & TIM_SR_CC1OF)); res[0] = TIM3->SR & 0x1E5F; res[1] = TIM3->CCR1; res[2] = TIM3->SR & TIM_SR_CC1IF;
  TIM3->CCER = 0; TIM3->CCMR1 = TIM_CCMR1_CC1S_0 | (3u << TIM_CCMR1_IC1F_Pos); TIM3->CCER = TIM_CCER_CC1E | TIM_CCER_CC1P; TIM3->SR = 0;
  res[3] = TIM3->CNT; res[31] = 4;                                              /* filter fCK_INT, N = 8: a short glitch is ignored */
  while (!(TIM3->SR & TIM_SR_CC1IF)); res[4] = TIM3->CCR1; res[31] = 5;
  TIM3->CCER = 0; TIM3->CCMR1 = TIM_CCMR1_CC1S_0 | (1u << TIM_CCMR1_IC1PSC_Pos); TIM3->CCER = TIM_CCER_CC1E; TIM3->SR = 0;
  res[31] = 14; while (!(TIM3->SR & TIM_SR_CC1IF)); res[12] = TIM3->CCR1; res[31] = 15;   /* IC1PSC = 01: every second edge */
  /* encoder mode 3 on TIM4 (PB6 = TI1, PB7 = TI2) */
  gpio_cfg(GPIOB, 6, GPIO_IN_FLOATING); gpio_cfg(GPIOB, 7, GPIO_IN_FLOATING);
  TIM4->CCMR1 = TIM_CCMR1_CC1S_0 | TIM_CCMR1_CC2S_0; TIM4->SMCR = 3; TIM4->CR1 = TIM_CR1_CEN; res[31] = 6;
  while (TIM4->CNT < 8); res[5] = TIM4->CNT; res[6] = TIM4->CR1 & TIM_CR1_DIR; res[31] = 7;
  while (TIM4->CNT > 5); delay(50); res[7] = TIM4->CNT; res[8] = TIM4->CR1 & TIM_CR1_DIR; res[31] = 8;
  /* master / slave: TIM2 update -> TRGO, TIM3 counts it (external clock mode 1 from ITR1 = TIM2) */
  TIM3->CR1 = 0; TIM3->CCER = 0; TIM3->CCMR1 = 0; TIM3->PSC = 0; TIM3->EGR = TIM_EGR_UG; TIM3->CNT = 0;
  TIM3->SMCR = (1u << TIM_SMCR_TS_Pos) | 7u; TIM3->CR1 = TIM_CR1_CEN;
  TIM2->PSC = 0; TIM2->ARR = 99; TIM2->CR2 = 2u << TIM_CR2_MMS_Pos; TIM2->EGR = TIM_EGR_UG; res[9] = TIM3->CNT; res[31] = 9;
  TIM2->CR1 = TIM_CR1_CEN; delay(400); TIM2->CR1 = 0; res[10] = TIM3->CNT; res[11] = TIM2->CNT; res[31] = 10;
  /* gated mode: TIM3 counts its own clock only while TIM2 runs (MMS = enable) */
  TIM3->CR1 = 0; TIM3->SMCR = (1u << TIM_SMCR_TS_Pos) | 5u; TIM3->CNT = 0; TIM3->CR1 = TIM_CR1_CEN; TIM2->CR2 = 1u << TIM_CR2_MMS_Pos;
  delay(100); res[13] = TIM3->CNT; res[31] = 11; TIM2->CR1 = TIM_CR1_CEN; delay(100); TIM2->CR1 = 0; res[31] = 12; delay(100); res[14] = TIM3->CNT; res[15] = TIM3->SR & TIM_SR_TIF;
  /* TIM1: PWM on PA8 needs BDTR.MOE; CH1N on PB13 with 10 clocks of dead time */
  gpio_cfg(GPIOA, 8, GPIO_AF_PP_2MHZ); gpio_cfg(GPIOB, 13, GPIO_AF_PP_2MHZ);
  TIM1->ARR = 99; TIM1->CCR1 = 50; TIM1->CCMR1 = 6u << TIM_CCMR1_OC1M_Pos; TIM1->CCER = TIM_CCER_CC1E; TIM1->CR1 = TIM_CR1_CEN;
  res[31] = 20; delay(300); res[31] = 21; TIM1->BDTR = TIM_BDTR_MOE; delay(300); res[31] = 22;
  TIM1->CCER = TIM_CCER_CC1E | TIM_CCER_CC1NE; TIM1->BDTR = TIM_BDTR_MOE | 10; delay(300); res[31] = 23;
  TIM1->RCR = 2; TIM1->DIER = TIM_DIER_UIE; TIM1->EGR = TIM_EGR_UG; TIM1->SR = 0; res[31] = 24; delay(600); res[16] = TIM1->SR & TIM_SR_UIF; res[31] = 99;
  for (;;);
}
