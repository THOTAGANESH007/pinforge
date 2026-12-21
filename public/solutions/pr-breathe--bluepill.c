#include <stdint.h>
#include "stm32f1.h"

/* Reference solution (practice): a breathing LED: 1 kHz PWM, the duty up from 0 to 100 % in 1 s and back, a step every 10 ms. */
static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }
static inline void delay_ms(uint32_t n) { uint32_t s = ms; while (ms - s < n); }

int main(void) {
    SysTick->LOAD = 8000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;   /* 1 ms */
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN;
    RCC->APB1ENR |= RCC_APB1ENR_TIM3EN;
    gpio_cfg(GPIOA, 6, GPIO_AF_PP_2MHZ);
    TIM3->PSC = 8 - 1; TIM3->ARR = 1000 - 1; TIM3->CCR1 = 0;
    TIM3->CCMR1 = (6u << 4) | (1u << 3); TIM3->CCER = 1u; TIM3->EGR = 1u; TIM3->CR1 = (1u << 7) | 1u;
    int duty = 0, step = 10;
    uint32_t next = 10;
    for (;;) {
        if (ms >= next) {
            next += 10;
            duty += step;
            if (duty >= 1000) { duty = 1000; step = -10; }
            else if (duty <= 0) { duty = 0; step = 10; }
            TIM3->CCR1 = duty;
        }
    }
}
