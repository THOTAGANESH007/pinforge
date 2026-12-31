#include "stm32f1.h"
/* DRV8825 against its data sheet: STEP PA0, DIR PA1, SLP and RST PA2, M0 PA3, M1 PA4, M2 PA5, EN PA6. 72 MHz, TIM2 counts microseconds.
   Each phase ends with res[n] = 1 so the test can read the step table position (e, in 1/16 full steps) after it:
   0  SLP / RST low: five good pulses, ignored (the chip sleeps)
   1  SLP / RST high, five pulses at once: lost (1.7 ms wake-up)
   2  2 ms later, ten good pulses at full step (M2-M0 = 000): +10 full steps
   3  M2-M0 = 101 (1/32): 32 pulses = +1 full step
   4  ten pulses high for only 1 us (the data sheet asks 1.9 us): not seen
   5  EN high: ten pulses, ignored (outputs off)
   6  EN low, DIR low, 1/32: sixteen pulses = -1/2 full step
   7  DIR changed 200 ns before the STEP edge (650 ns needed): a note */
volatile uint32_t res[16];
static void us(uint32_t n) { uint16_t t = (uint16_t)TIM2->CNT; while ((uint16_t)((uint16_t)TIM2->CNT - t) < n) { } }
#define HI() (GPIOA->BSRR = 1u << 0)
#define LO() (GPIOA->BRR = 1u << 0)
static void good(int n) { for (int i = 0; i < n; i++) { HI(); us(3); LO(); us(10); } }
int main(void) {
  RCC->CR |= RCC_CR_HSEON; while (!(RCC->CR & RCC_CR_HSERDY)) { }
  FLASH->ACR = 2 | FLASH_ACR_PRFTBE;
  RCC->CFGR = RCC_CFGR_PLLSRC | RCC_CFGR_PLLMULL9 | RCC_CFGR_PPRE1_DIV2;
  RCC->CR |= RCC_CR_PLLON; while (!(RCC->CR & RCC_CR_PLLRDY)) { }
  RCC->CFGR |= RCC_CFGR_SW_PLL; while ((RCC->CFGR & RCC_CFGR_SWS) != RCC_CFGR_SWS_PLL) { }
  RCC->APB2ENR |= RCC_APB2ENR_IOPAEN; RCC->APB1ENR |= RCC_APB1ENR_TIM2EN;
  TIM2->PSC = 71; TIM2->ARR = 0xFFFF; TIM2->EGR = TIM_EGR_UG; TIM2->CR1 = TIM_CR1_CEN;
  GPIOA->BSRR = (0x7Fu << 16) | (1u << 1);                       /* all low, DIR high */
  for (int i = 0; i <= 6; i++) gpio_cfg(GPIOA, i, GPIO_OUT_PP_50MHZ);
  us(1000);
  good(5); res[0] = 1; us(3000);
  GPIOA->BSRR = 1u << 2; good(5); res[1] = 1;
  us(2000); good(10); res[2] = 1; us(3000);
  GPIOA->BSRR = (1u << 3) | (1u << 5); us(5); good(32); res[3] = 1; us(3000);
  for (int i = 0; i < 10; i++) { HI(); us(1); LO(); us(10); } res[4] = 1; us(3000);
  GPIOA->BSRR = 1u << 6; us(5); good(10); res[5] = 1; us(3000);
  GPIOA->BRR = (1u << 6) | (1u << 1); us(5); good(16); res[6] = 1; us(3000);
  GPIOA->BSRR = 1u << 1; for (volatile int i = 0; i < 1; i++) { } HI(); us(3); LO(); us(10); res[7] = 1;
  res[15] = 99;
  for (;;) { }
}
