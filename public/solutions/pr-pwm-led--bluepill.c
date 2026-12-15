#include <stdint.h>
#include "stm32f1.h"

/* Reference solution (practice): 1 kHz PWM, 25 % HIGH, on PA6 = TIM3_CH1. 8 MHz. */
int main(void) {
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN;
    RCC->APB1ENR |= RCC_APB1ENR_TIM3EN;
    gpio_cfg(GPIOA, 6, GPIO_AF_PP_2MHZ);
    TIM3->PSC = 8 - 1;                           /* 1 MHz count */
    TIM3->ARR = 1000 - 1;                        /* 1 ms period */
    TIM3->CCR1 = 250;                            /* HIGH for 250 counts */
    TIM3->CCMR1 = (6u << 4) | (1u << 3);         /* OC1M = PWM mode 1, preload */
    TIM3->CCER = 1u << 0;                        /* CC1E: the pin is driven */
    TIM3->EGR = 1u;                              /* load PSC and the preloads now */
    TIM3->CR1 = (1u << 7) | (1u << 0);           /* ARPE, counter on */
    for (;;);
}
