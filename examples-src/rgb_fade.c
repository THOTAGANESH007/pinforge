#include <stdint.h>
#include "stm32f1.h"
/* RGB LED (common cathode): R=PA6, G=PA7, B=PB0 on TIM3 PWM channels 1..3. Walks around the colour wheel. */
static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }
static uint32_t level(uint32_t h) {                            /* 0..1000 triangle wave over a 6 x 100 hue cycle */
    h %= 600; if (h < 100) return h * 10; if (h < 300) return 1000; if (h < 400) return (400 - h) * 10; return 0;
}
int main(void) {
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_IOPBEN | RCC_APB2ENR_AFIOEN; RCC->APB1ENR |= RCC_APB1ENR_TIM3EN;
    gpio_cfg(GPIOA, 6, GPIO_AF_PP_2MHZ); gpio_cfg(GPIOA, 7, GPIO_AF_PP_2MHZ); gpio_cfg(GPIOB, 0, GPIO_AF_PP_2MHZ);
    TIM3->PSC = 7; TIM3->ARR = 999;                            /* 1 kHz PWM */
    TIM3->CCMR1 = (6u << 4) | (1u << 3) | (6u << 12) | (1u << 11); TIM3->CCMR2 = (6u << 4) | (1u << 3);
    TIM3->CCER = 1u | (1u << 4) | (1u << 8); TIM3->CR1 = 1;
    SysTick->LOAD = 8000 - 1; SysTick->CTRL = 7;
    uint32_t last = 0, h = 0;
    for (;;) {
        if (ms - last >= 10) { last = ms; h = (h + 3) % 600;
            TIM3->CCR1 = level(h + 200); TIM3->CCR2 = level(h); TIM3->CCR3 = level(h + 400); }
    }
}
