#include "stm32f1.h"
/* The shared Cortex-M3 core on the Blue Pill: 4 priority bits, BASEPRI, priority grouping, WFI sleep, SysTick on HCLK / 8, a UsageFault. */
volatile uint32_t res[32];
volatile uint32_t order[8], n, ticks;
void EXTI0_IRQHandler(void) { EXTI->PR = 1; order[n++] = 0; }
void EXTI1_IRQHandler(void) { EXTI->PR = 2; order[n++] = 1; EXTI->SWIER = 1; order[n++] = 10; }   /* EXTI0 has a higher group priority: it preempts */
void SysTick_Handler(void) { ticks++; }
void UsageFault_Handler(void) { res[20] = SCB->CFSR; res[21] = 0xF00D; SCB->CFSR = SCB->CFSR; for (;;); }
static void delay(int k) { for (volatile int i = 0; i < k; i++); }
int main(void) {
  RCC->APB2ENR |= RCC_APB2ENR_AFIOEN;
  NVIC_SetPriority(EXTI0_IRQn, 2); NVIC_SetPriority(EXTI1_IRQn, 5); res[0] = NVIC->IP[EXTI0_IRQn];   /* 4 bits: 2 << 4 = 0x20 */
  NVIC->IP[EXTI1_IRQn] = 0xFF; res[1] = NVIC->IP[EXTI1_IRQn];                                       /* low nibble reads 0: 0xF0 */
  NVIC_SetPriority(EXTI1_IRQn, 5);
  EXTI->IMR = 3; NVIC_EnableIRQ(EXTI0_IRQn); NVIC_EnableIRQ(EXTI1_IRQn);
  __set_BASEPRI(4u << 4); EXTI->SWIER = 2; delay(10); res[2] = n;                                   /* priority 5 is masked by BASEPRI 4 */
  __set_BASEPRI(0); delay(10); res[3] = n; res[4] = order[0]; res[5] = order[1]; res[6] = order[2];  /* 1, then 0 preempts it, then back to 10 */
  /* PRIGROUP 7: no preemption at all (all bits are subpriority): EXTI0 must wait for EXTI1 to finish */
  n = 0; NVIC_SetPriorityGrouping(7); res[7] = NVIC_GetPriorityGrouping(); EXTI->SWIER = 2; delay(10); res[8] = order[0]; res[9] = order[1]; res[10] = order[2];
  NVIC_SetPriorityGrouping(0);
  /* SysTick from HCLK / 8 (CLKSOURCE = 0): 1000 ticks of 8 MHz / 8 = 1 ms per tick */
  SysTick->LOAD = 999; SysTick->VAL = 0; SysTick->CTRL = SysTick_CTRL_TICKINT_Msk | SysTick_CTRL_ENABLE_Msk; res[31] = 1;
  while (ticks < 5) __WFI();                                                                        /* sleeps between ticks */
  res[31] = 2; SysTick->CTRL = 0; res[12] = SysTick->CALIB;
  /* UsageFault: divide by zero with DIV_0_TRP */
  SCB->SHCSR |= SCB_SHCSR_USGFAULTENA; SCB->CCR |= SCB_CCR_DIV_0_TRP;
  volatile uint32_t z = 0; res[11] = 100 / z;
  for (;;);
}
