#include "stm32f1.h"
/* Dallas Semiconductor's 1-Wire code (tests/fw/maker/dallas1w) reading DS18B20 probes on the Blue Pill. DQ on PB0, open drain, 4.7 k pull-up.
   72 MHz (8 MHz crystal x 9), so the code's delays are what Dallas meant (their usDelay ran on a 33 MHz DS87C520); TIM2 counts microseconds.
   OW_PORT is PB0's output: ODR, where PB0 is bit 0, so "OW_PORT = 0" / "OW_PORT = 1" drive and release DQ as on the 8051's P3.4. The 8051 also
   READS the pin through that same name; the STM32 reads pins from another register (IDR). So for this board the build makes out/ds520lnk_bp.c from
   the Dallas file with its only two reads ("!OW_PORT" and "= OW_PORT;") changed to OW_PIN, and nothing else (see run-all.sh). */
#define OW_PORT (GPIOB->ODR)
#define OW_PIN  (GPIOB->IDR & 1u)
#define OW_LINK_FILE "out/ds520lnk_bp.c"
void usDelay(unsigned int us) { TIM2->CNT = 0; while (TIM2->CNT < us) { } }
#include "../ds18b20_dallas_app.c"
int main(void) {
  RCC->CR |= RCC_CR_HSEON; while (!(RCC->CR & RCC_CR_HSERDY)) { }
  FLASH->ACR = 2 | FLASH_ACR_PRFTBE;
  RCC->CFGR = RCC_CFGR_PLLSRC | RCC_CFGR_PLLMULL9 | RCC_CFGR_PPRE1_DIV2;
  RCC->CR |= RCC_CR_PLLON; while (!(RCC->CR & RCC_CR_PLLRDY)) { }
  RCC->CFGR |= RCC_CFGR_SW_PLL; while ((RCC->CFGR & RCC_CFGR_SWS) != RCC_CFGR_SWS_PLL) { }
  RCC->APB2ENR |= RCC_APB2ENR_IOPBEN; RCC->APB1ENR |= RCC_APB1ENR_TIM2EN;
  TIM2->PSC = 71; TIM2->ARR = 0xFFFF; TIM2->EGR = TIM_EGR_UG; TIM2->CR1 = TIM_CR1_CEN;   /* 72 MHz timer clock (APB1 / 2, doubled) / 72 */
  GPIOB->ODR = 1; gpio_cfg(GPIOB, 0, GPIO_OUT_OD_2MHZ);
  usDelay(2000);
  run_test();
  for (;;) { }
}
