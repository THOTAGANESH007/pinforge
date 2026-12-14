#include <stdint.h>
#include "stm32f1.h"
/* Plays a C-major scale on a buzzer. TIM3 channel 1 (PA6) makes a square wave at the note frequency. */
static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }
static void wait(uint32_t t) { uint32_t s = ms; while (ms - s < t); }
static void tone(uint32_t hz) {
    if (!hz) { TIM3->CCER = 0; return; }
    TIM3->ARR = 1000000 / hz - 1; TIM3->CCR1 = (1000000 / hz) / 2; TIM3->CCER = 1; TIM3->EGR = 1;
}
int main(void) {
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_AFIOEN; RCC->APB1ENR |= RCC_APB1ENR_TIM3EN;
    gpio_cfg(GPIOA, 6, GPIO_AF_PP_2MHZ);
    TIM3->PSC = 7;                                             /* 8 MHz / 8 = 1 MHz timer clock */
    TIM3->CCMR1 = (6u << 4) | (1u << 3); TIM3->CR1 = 1;       /* PWM mode 1 on channel 1 */
    SysTick->LOAD = 8000 - 1; SysTick->CTRL = 7;
    static const uint16_t notes[8] = {262, 294, 330, 349, 392, 440, 494, 523};
    for (;;) for (int i = 0; i < 8; i++) { tone(notes[i]); wait(300); tone(0); wait(60); }
}
