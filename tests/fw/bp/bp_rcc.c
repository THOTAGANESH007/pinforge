#include "stm32f1.h"
/* RCC: reset values, oscillator start-up times, clock switch only once the source is ready, PLL settings locked while it runs, ready
   interrupt, reset flags, peripheral reset and clock gating. res[31] = stage (the test records the cycle of every stage change). */
volatile uint32_t res[32] __attribute__((section(".noinit")));   /* kept across the system reset */
volatile uint32_t irqs, irqcir;
void RCC_IRQHandler(void) { irqcir = RCC->CIR; irqs++; RCC->CIR |= RCC_CIR_HSERDYC | RCC_CIR_PLLRDYC; }
int main(void) {
  if (RCC->CSR & RCC_CSR_SFTRSTF) {                    /* second start, after NVIC_SystemReset */
    res[20] = RCC->CSR; res[21] = res[19];             /* RAM survived the reset */
    RCC->CSR |= RCC_CSR_RMVF; res[22] = RCC->CSR; res[31] = 99; for (;;);
  }
  res[0] = RCC->CR; res[1] = RCC->CFGR; res[2] = RCC->CSR; res[3] = RCC->AHBENR;
  RCC->CIR = RCC_CIR_HSERDYIE | RCC_CIR_PLLRDYIE; NVIC_EnableIRQ(RCC_IRQn);
  res[31] = 1; RCC->CR |= RCC_CR_HSEON; res[4] = RCC->CR & RCC_CR_HSERDY;
  while (!(RCC->CR & RCC_CR_HSERDY)); res[31] = 2;
  RCC->CFGR = RCC_CFGR_PLLSRC | RCC_CFGR_PLLMULL9 | RCC_CFGR_PPRE1_DIV2;
  RCC->CR |= RCC_CR_PLLON; res[31] = 3;
  RCC->CFGR |= RCC_CFGR_SW_PLL; res[5] = RCC->CFGR & RCC_CFGR_SWS;         /* not ready yet: still the HSI */
  while (!(RCC->CR & RCC_CR_PLLRDY)); res[31] = 4;
  while ((RCC->CFGR & RCC_CFGR_SWS) != RCC_CFGR_SWS_PLL); res[6] = RCC->CFGR & RCC_CFGR_SWS; res[31] = 5;
  RCC->CFGR = (RCC->CFGR & ~RCC_CFGR_PLLMULL) | RCC_CFGR_PLLMULL4;         /* ignored: the PLL is on */
  res[7] = (RCC->CFGR & RCC_CFGR_PLLMULL) >> RCC_CFGR_PLLMULL_Pos;
  RCC->CR &= ~RCC_CR_HSEON; res[8] = RCC->CR & (RCC_CR_HSEON | RCC_CR_HSERDY); /* ignored: the HSE feeds the PLL in use */
  RCC->CR &= ~RCC_CR_HSION; res[9] = RCC->CR & RCC_CR_HSIRDY;              /* allowed now */
  res[10] = irqs; res[11] = irqcir;
  /* clock gating and peripheral reset: TIM2 */
  TIM2->ARR = 1234; res[12] = TIM2->ARR;                                   /* clock off: reads 0 */
  RCC->APB1ENR |= RCC_APB1ENR_TIM2EN; TIM2->ARR = 1234; res[13] = TIM2->ARR;
  RCC->APB1RSTR |= RCC_APB1RSTR_TIM2RST; RCC->APB1RSTR &= ~RCC_APB1RSTR_TIM2RST; res[14] = TIM2->ARR;   /* back to 0xFFFF */
  RCC->AHBENR = 0xFFFFFFFF; res[15] = RCC->AHBENR;                         /* reserved bits stay 0 */
  res[19] = 0xC0FFEE; res[31] = 6;
  NVIC_SystemReset();
}
