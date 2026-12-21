#include <stdint.h>
#include "stm32f1.h"

/* Reference solution (practice): each press on PA0 gives one 2.000 ms pulse on PA5 (EXTI0 starts it, TIM2 in one-pulse mode ends it). */
void EXTI0_IRQHandler(void) {
    EXTI->PR = 1u << 0;
    GPIOA->BSRR = 1u << 5;                       /* the pulse starts */
    TIM2->CNT = 0;
    TIM2->CR1 = (1u << 3) | 1u;                  /* OPM, CEN: it stops by itself at the update */
}
void TIM2_IRQHandler(void) {
    TIM2->SR = 0;
    GPIOA->BRR = 1u << 5;                        /* the pulse ends */
}

int main(void) {
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_AFIOEN;
    gpio_cfg(GPIOA, 5, GPIO_OUT_PP_2MHZ);
    gpio_cfg(GPIOA, 0, GPIO_IN_PULL);
    GPIOA->BSRR = 1u << 0;                       /* pull-up */
    RCC->APB1ENR |= RCC_APB1ENR_TIM2EN;
    TIM2->PSC = 8 - 1;                           /* 1 MHz */
    TIM2->ARR = 2000 - 1;                        /* the update comes 2000 us after CNT = 0 */
    TIM2->EGR = 1u; TIM2->SR = 0;                /* load PSC now; drop the flag that sets */
    TIM2->DIER = 1u;                             /* UIE */
    NVIC_EnableIRQ(TIM2_IRQn);
    AFIO->EXTICR[0] &= ~0xFu;                    /* EXTI line 0 from port A */
    EXTI->FTSR |= 1u << 0;                       /* falling edge */
    EXTI->IMR |= 1u << 0;
    NVIC_EnableIRQ(EXTI0_IRQn);
    for (;;);
}
