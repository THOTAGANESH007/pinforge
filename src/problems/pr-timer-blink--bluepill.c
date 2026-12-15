#include <stdint.h>
#include "stm32f1.h"

/* Reference solution (practice): the LED on PA5 changes every 500 ms from the TIM2 interrupt. 8 MHz. */
void TIM2_IRQHandler(void) {
    TIM2->SR = ~1u;                              /* clear UIF */
    GPIOA->ODR ^= 1u << 5;
}

int main(void) {
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN;
    RCC->APB1ENR |= RCC_APB1ENR_TIM2EN;
    gpio_cfg(GPIOA, 5, GPIO_OUT_PP_2MHZ);
    TIM2->PSC = 8000 - 1;                        /* count milliseconds */
    TIM2->ARR = 500 - 1;                         /* update every 500 counts */
    TIM2->EGR = 1u;                              /* load PSC now */
    TIM2->SR = 0;                                /* that set UIF: clear it */
    TIM2->DIER = 1u;                             /* update interrupt */
    NVIC_EnableIRQ(TIM2_IRQn);
    TIM2->CR1 = 1u;                              /* run */
    for (;;);
}
