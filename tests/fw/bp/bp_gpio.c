#include "stm32f1.h"
/* GPIO / AFIO / EXTI per RM0008 chapters 9 and 10. The test holds PA0 = 1, PA1 = 1, PA2 = 0 (an outside driver pulls it low). */
volatile uint32_t res[32];
volatile uint32_t ext;
void EXTI0_IRQHandler(void) { EXTI->PR = 1; ext += 1; }
volatile uint32_t ent2;
void EXTI2_IRQHandler(void) { EXTI->IMR &= ~4u; if (++ent2 >= 3) EXTI->PR = 4; }   /* masks the line but leaves PR set (twice) */
void EXTI9_5_IRQHandler(void) { uint32_t p = EXTI->PR; EXTI->PR = p; res[20] = p; ext += 100; }
int main(void) {
  AFIO->EXTICR[1] = 0x0010;                                   /* without the AFIO clock: lost */
  res[0] = AFIO->EXTICR[1];
  RCC->APB2ENR |= RCC_APB2ENR_AFIOEN | RCC_APB2ENR_IOPAEN | RCC_APB2ENR_IOPBEN | RCC_APB2ENR_IOPCEN;
  res[1] = AFIO->EXTICR[1];
  GPIOA->CRL = (GPIOA->CRL & 0xFFFF0000u) | 0x0u | (0x4u << 4) | (0x6u << 8) | (0x2u << 12);   /* PA0 analog, PA1 floating, PA2 open-drain, PA3 push-pull */
  GPIOA->ODR = (1u << 2) | (1u << 3);
  res[2] = GPIOA->IDR & 0xF;                                  /* 0b1010: analog 0, PA1 pin 1, PA2 bus 0, PA3 own 1 */
  GPIOA->ODR = (1u << 3); GPIOA->BSRR = 1u << (16 + 3);
  res[3] = GPIOA->IDR & 0xC;                                  /* PA2 pulls low, PA3 low: 0 */
  GPIOA->BSRR = (1u << 3) | (1u << (16 + 3)); res[18] = (GPIOA->ODR >> 3) & 1;   /* set and reset of the same pin in one write: set wins */
  gpio_cfg(GPIOC, 13, GPIO_OUT_PP_2MHZ);
  GPIOC->LCKR = GPIO_LCKR_LCKK | GPIO_LCKR_LCK13; GPIOC->LCKR = GPIO_LCKR_LCK13; GPIOC->LCKR = GPIO_LCKR_LCKK | GPIO_LCKR_LCK13;
  (void)GPIOC->LCKR; res[4] = GPIOC->LCKR;                     /* LCKK reads 1: locked */
  gpio_cfg(GPIOC, 13, GPIO_IN_FLOATING); res[5] = (GPIOC->CRH >> 20) & 0xF;   /* still 2 */
  gpio_cfg(GPIOC, 14, GPIO_OUT_PP_2MHZ); res[6] = (GPIOC->CRH >> 24) & 0xF;   /* PC14 is not locked: 2 */
  gpio_cfg(GPIOB, 3, GPIO_OUT_PP_2MHZ); GPIOB->BSRR = 1u << 3; res[31] = 1;   /* PB3 still belongs to JTAG */
  AFIO->MAPR = AFIO_MAPR_SWJ_CFG_JTAGDISABLE; res[7] = AFIO->MAPR; res[31] = 2; /* now PB3 is a GPIO; SWJ_CFG reads back 010 */
  AFIO->EXTICR[1] = AFIO_EXTICR2_EXTI5_PB; res[8] = AFIO->EXTICR[1];
  gpio_cfg(GPIOB, 5, GPIO_OUT_PP_2MHZ);
  EXTI->RTSR = 1u << 5; EXTI->IMR = 1u << 5; NVIC_EnableIRQ(EXTI9_5_IRQn);
  GPIOB->BSRR = 1u << 5;                                      /* a rising edge on an output pin fires the line */
  res[9] = ext;
  __disable_irq(); EXTI->IMR |= 1; NVIC_EnableIRQ(EXTI0_IRQn);
  EXTI->SWIER = 1; res[10] = EXTI->SWIER; res[11] = EXTI->PR & 1;
  EXTI->PR = 1; res[12] = EXTI->SWIER; NVIC_ClearPendingIRQ(EXTI0_IRQn); __enable_irq();
  EXTI->SWIER = 2; res[13] = EXTI->PR;                        /* line 1 masked in IMR: PR stays 0 */
  EXTI->PR = 2;
  EXTI->IMR |= 4; NVIC_EnableIRQ(EXTI2_IRQn); EXTI->SWIER = 4;   /* the request to the NVIC is PR itself: masking IMR does not remove it */
  res[16] = ent2; res[17] = EXTI->PR & 4;
  EXTI->EMR = 1u << 1; EXTI->FTSR = 1u << 1; AFIO->EXTICR[0] = AFIO_EXTICR1_EXTI1_PA;
  res[31] = 3; __SEV(); __WFE(); __WFE();                     /* sleeps until the falling edge on PA1 (event mode) */
  res[14] = EXTI->PR; res[15] = ext; res[31] = 4;
  for (;;);
}
