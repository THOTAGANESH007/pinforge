#include "stm32f1.h"
/* TIM2-4 time base and outputs (RM0008 chapter 15), CPU at 8 MHz (HSI), PCLK1 = 8 MHz: CK_INT = 8 MHz.
   The update handler counts in upd and marks each update in res[31] (the test records the cycle of every change). */
volatile uint32_t res[32];
volatile uint32_t upd, phase;
void TIM2_IRQHandler(void) { if (TIM2->SR & TIM_SR_UIF) { TIM2->SR = ~TIM_SR_UIF; upd++; res[31] = phase * 100 + upd; } }
static void wait_upd(uint32_t n) { while (upd < n); }
int main(void) {
  RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_AFIOEN; RCC->APB1ENR |= RCC_APB1ENR_TIM2EN | RCC_APB1ENR_TIM3EN;
  NVIC_EnableIRQ(TIM2_IRQn);
  /* A: PSC is preloaded: the first period still runs with the old prescaler (0), then 1 MHz */
  phase = 1; TIM2->PSC = 7; TIM2->ARR = 999; TIM2->DIER = TIM_DIER_UIE; res[31] = 50; TIM2->CR1 = TIM_CR1_CEN; wait_upd(3);
  TIM2->CR1 = 0; TIM2->DIER = 0; upd = 0;
  /* B: URS = 1: UG reloads the prescaler without setting UIF */
  TIM2->CR1 = TIM_CR1_URS; TIM2->EGR = TIM_EGR_UG; res[0] = TIM2->SR & TIM_SR_UIF; res[1] = TIM2->CNT;
  TIM2->CR1 = 0; TIM2->EGR = TIM_EGR_UG; res[2] = TIM2->SR & TIM_SR_UIF; TIM2->SR = 0; NVIC_ClearPendingIRQ(TIM2_IRQn);
  /* C: ARR preload (ARPE): the new ARR applies at the next update */
  phase = 2; upd = 0; TIM2->DIER = TIM_DIER_UIE; TIM2->ARR = 999; TIM2->CR1 = TIM_CR1_ARPE | TIM_CR1_CEN; wait_upd(1); TIM2->ARR = 499; wait_upd(3); TIM2->CR1 = 0;
  /* D: down-counting: same period, CNT goes down */
  TIM2->DIER = 0; TIM2->ARR = 999; TIM2->CR1 = TIM_CR1_DIR; TIM2->EGR = TIM_EGR_UG; TIM2->SR = 0; NVIC_ClearPendingIRQ(TIM2_IRQn);
  phase = 3; upd = 0; TIM2->DIER = TIM_DIER_UIE; TIM2->CR1 = TIM_CR1_DIR | TIM_CR1_CEN;
  for (volatile int i = 0; i < 20; i++); res[3] = TIM2->CNT; for (volatile int i = 0; i < 20; i++); res[4] = TIM2->CNT; wait_upd(2); TIM2->CR1 = 0;
  /* E: one-pulse mode: the counter stops itself at the update */
  phase = 4; upd = 0; TIM2->CNT = 0; TIM2->CR1 = TIM_CR1_OPM | TIM_CR1_CEN; wait_upd(1); res[5] = TIM2->CR1 & TIM_CR1_CEN; res[6] = TIM2->CNT;
  /* F: PWM mode 1 on CH2 (PA1) and toggle on CH3 (PA2), CH2 inverted with CC2P on CH1 (PA0) PWM 2 */
  gpio_cfg(GPIOA, 0, GPIO_AF_PP_2MHZ); gpio_cfg(GPIOA, 1, GPIO_AF_PP_2MHZ); gpio_cfg(GPIOA, 2, GPIO_AF_PP_2MHZ);
  TIM2->DIER = 0; TIM2->PSC = 0; TIM2->ARR = 99; TIM2->CCR1 = 25; TIM2->CCR2 = 25; TIM2->CCR3 = 50;
  TIM2->CCMR1 = (6u << TIM_CCMR1_OC2M_Pos) | (7u << TIM_CCMR1_OC1M_Pos); TIM2->CCMR2 = (3u << TIM_CCMR2_OC3M_Pos);
  TIM2->CCER = TIM_CCER_CC1E | TIM_CCER_CC2E | TIM_CCER_CC3E | TIM_CCER_CC1P;
  TIM2->EGR = TIM_EGR_UG; TIM2->SR = 0; res[31] = 500; TIM2->CR1 = TIM_CR1_CEN;
  for (volatile int i = 0; i < 2000; i++); res[31] = 501;
  /* G: center-aligned mode 1 on CH2: period 2 x ARR counts, high while CNT < CCR */
  TIM2->CR1 = 0; TIM2->CNT = 0; TIM2->CCER = TIM_CCER_CC2E; TIM2->CR1 = TIM_CR1_CMS_0 | TIM_CR1_CEN; res[31] = 600;
  for (volatile int i = 0; i < 2000; i++); res[31] = 601; res[7] = TIM2->CR1 & TIM_CR1_DIR;
  /* H: the timer clock follows PCLK1: APB1 / 4 gives PCLK1 = 2 MHz and timers 2 x PCLK1 = 4 MHz */
  TIM2->CR1 = 0; TIM2->CCER = 0; RCC->CFGR |= RCC_CFGR_PPRE1_DIV4;
  phase = 7; upd = 0; TIM2->PSC = 0; TIM2->ARR = 999; TIM2->EGR = TIM_EGR_UG; TIM2->SR = 0; NVIC_ClearPendingIRQ(TIM2_IRQn); upd = 0;
  TIM2->DIER = TIM_DIER_UIE; TIM2->CR1 = TIM_CR1_CEN; wait_upd(2); TIM2->CR1 = 0;
  RCC->CFGR &= ~RCC_CFGR_PPRE1;
  /* I: CCxS can only change with the channel off; forced modes */
  TIM2->CCER = TIM_CCER_CC1E; TIM2->CCMR1 = (TIM2->CCMR1 & ~TIM_CCMR1_CC1S) | TIM_CCMR1_CC1S_0; res[8] = TIM2->CCMR1 & TIM_CCMR1_CC1S;
  TIM2->CCMR1 = (5u << TIM_CCMR1_OC1M_Pos); TIM2->CCER = TIM_CCER_CC1E; res[9] = (GPIOA->IDR >> 0) & 1;   /* forced active */
  TIM2->CCMR1 = (4u << TIM_CCMR1_OC1M_Pos); res[10] = (GPIOA->IDR >> 0) & 1;                              /* forced inactive */
  res[31] = 999;
  for (;;);
}
