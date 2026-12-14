#include <stdint.h>
#include "stm32f1.h"
/* Servo on TIM3 channel 1 (PA6): 50 Hz, pulse 1.0 ms = 0 deg ... 2.0 ms = 180 deg. Sweeps back and forth. */
static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }
int main(void) {
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_AFIOEN; RCC->APB1ENR |= RCC_APB1ENR_TIM3EN; gpio_cfg(GPIOA, 6, GPIO_AF_PP_2MHZ);
    TIM3->PSC = 7; TIM3->ARR = 19999; TIM3->CCR1 = 1500;       /* 1 MHz clock, 20 ms period */
    TIM3->CCMR1 = (6u << 4) | (1u << 3); TIM3->CCER = 1; TIM3->CR1 = 1;
    SysTick->LOAD = 8000 - 1; SysTick->CTRL = 7;
    int pulse = 1000, step = 10; uint32_t last = 0;
    for (;;) {
        if (ms - last >= 20) { last = ms; pulse += step; if (pulse >= 2000 || pulse <= 1000) step = -step; TIM3->CCR1 = (uint32_t)pulse; }
    }
}
