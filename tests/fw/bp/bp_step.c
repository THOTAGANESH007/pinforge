#include "stm32f1.h"
/* A4988 STEP timing against the data sheet: STEP PA0, DIR PA1, EN PA2 (low). 72 MHz (so a few instructions are well under 200 ns); TIM2 counts
   microseconds. Each phase ends by setting a flag in res[] so the test can read the driver's step count after it:
   0  five good pulses at once after power-up: counted (+5; the data sheet asks for 1 ms only after leaving Sleep, and SLEEP is tied high)
   1  ten pulses high for only a few cycles (under the 1 us minimum): not counted
   2  ten good pulses (3 us high, 10 us low): +10
   3  ten pairs where STEP is low for only a few cycles between two pulses: the second rising edge is not seen, +10
   4  DIR low, ten good pulses: -10
   5  DIR set high in the same write as the STEP rising edge (setup under 200 ns): the step goes the old way, -1
   6  DIR changed a few cycles after the STEP rising edge (hold under 200 ns): a note; the step goes the way DIR was at the edge, +1 */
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
  TIM2->PSC = 71; TIM2->ARR = 0xFFFF; TIM2->EGR = TIM_EGR_UG; TIM2->CR1 = TIM_CR1_CEN;   /* 72 MHz / 72 = 1 MHz */
  GPIOA->BSRR = (7u << 16) | (1u << 1);                         /* STEP low, DIR high, EN low */
  gpio_cfg(GPIOA, 0, GPIO_OUT_PP_50MHZ); gpio_cfg(GPIOA, 1, GPIO_OUT_PP_50MHZ); gpio_cfg(GPIOA, 2, GPIO_OUT_PP_2MHZ);
  good(5); res[0] = 1; us(5000);
  for (int i = 0; i < 10; i++) { HI(); LO(); us(10); } res[1] = 1; us(5000);
  good(10); res[2] = 1; us(5000);
  for (int i = 0; i < 10; i++) { HI(); us(3); LO(); HI(); us(3); LO(); us(10); } res[3] = 1; us(5000);
  GPIOA->BRR = 1u << 1; us(5); good(10); res[4] = 1; us(5000);
  GPIOA->BSRR = (1u << 1) | (1u << 0); us(3); LO(); us(10); res[5] = 1; us(5000);
  HI(); GPIOA->BRR = 1u << 1; us(3); LO(); us(10); res[6] = 1;
  res[15] = 99;
  for (;;) { }
}
