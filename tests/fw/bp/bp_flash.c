#include "stm32f1.h"
/* Flash interface (PM0075): unlock, program, erase, errors; system memory; FLASH_ACR wait states. Page 63 (0x0800FC00) is the test page. */
volatile uint32_t res[32];
#define PAGE ((volatile uint16_t *)0x0800FC00)
static void wait(void) { while (FLASH->SR & FLASH_SR_BSY); }
int main(void) {
  res[0] = FLASH->ACR; res[1] = FLASH->CR & FLASH_CR_LOCK;
  FLASH->CR = FLASH_CR_PG; res[2] = FLASH->CR;                         /* locked: ignored */
  FLASH->KEYR = 0x45670123; FLASH->KEYR = 0xCDEF89AB; res[3] = FLASH->CR & FLASH_CR_LOCK;
  FLASH->CR = FLASH_CR_PER; FLASH->AR = 0x0800FC00; res[31] = 1; FLASH->CR |= FLASH_CR_STRT; wait(); res[31] = 2;
  res[4] = FLASH->SR; FLASH->SR = FLASH_SR_EOP; res[5] = PAGE[0];
  FLASH->CR = FLASH_CR_PG; res[31] = 3; PAGE[0] = 0x1234; wait(); res[31] = 4; res[6] = PAGE[0];
  PAGE[0] = 0x5678; wait(); res[7] = FLASH->SR & FLASH_SR_PGERR; res[8] = PAGE[0];  /* not erased: PGERR, unchanged */
  FLASH->SR = FLASH_SR_PGERR; *(volatile uint32_t *)0x0800FC04 = 0xAABBCCDD; res[9] = *(volatile uint32_t *)0x0800FC04;   /* 32-bit write: ignored */
  FLASH->CR = FLASH_CR_LOCK; res[10] = FLASH->CR & FLASH_CR_LOCK;
  res[11] = *(volatile uint16_t *)0x1FFFF7E0; res[12] = *(volatile uint32_t *)0x1FFFF800;   /* F_SIZE, option bytes RDP */
  /* 72 MHz without wait states: reported */
  RCC->CR |= RCC_CR_HSEON; while (!(RCC->CR & RCC_CR_HSERDY));
  RCC->CFGR = RCC_CFGR_PLLSRC | RCC_CFGR_PLLMULL9 | RCC_CFGR_PPRE1_DIV2; RCC->CR |= RCC_CR_PLLON; while (!(RCC->CR & RCC_CR_PLLRDY));
  RCC->CFGR |= RCC_CFGR_SW_PLL; while ((RCC->CFGR & RCC_CFGR_SWS) != RCC_CFGR_SWS_PLL);
  res[31] = 99; for (;;);
}
