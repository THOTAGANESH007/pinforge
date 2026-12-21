#include <stdint.h>
#include "stm32f1.h"

/* Reference solution (practice): TIM3 CH1-CH3 (PA6, PA7, PB0) at 1 kHz: red 80 %, green 40 %, blue 10 %. */

int main(void) {
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_IOPBEN;
    RCC->APB1ENR |= RCC_APB1ENR_TIM3EN;
    gpio_cfg(GPIOA, 6, GPIO_AF_PP_2MHZ); gpio_cfg(GPIOA, 7, GPIO_AF_PP_2MHZ); gpio_cfg(GPIOB, 0, GPIO_AF_PP_2MHZ);
    TIM3->PSC = 8 - 1;                           /* 1 MHz count */
    TIM3->ARR = 1000 - 1;                        /* 1 ms */
    TIM3->CCR1 = 800; TIM3->CCR2 = 400; TIM3->CCR3 = 100;
    TIM3->CCMR1 = (6u << 4) | (1u << 3) | (6u << 12) | (1u << 11);   /* CH1, CH2: PWM mode 1, preload */
    TIM3->CCMR2 = (6u << 4) | (1u << 3);                             /* CH3 */
    TIM3->CCER = (1u << 0) | (1u << 4) | (1u << 8);
    TIM3->EGR = 1u;
    TIM3->CR1 = (1u << 7) | (1u << 0);
    for (;;);
}
