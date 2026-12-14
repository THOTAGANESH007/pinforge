#include <stdint.h>
#include "stm32f1.h"
/* LED bar graph "Knight Rider": A1..A10 = PA0..PA7, PB0, PB1. One lit LED sweeps back and forth with a fading tail. */
static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }
static void show(uint32_t mask) { GPIOA->ODR = (GPIOA->ODR & ~0xFFu) | (mask & 0xFFu); GPIOB->ODR = (GPIOB->ODR & ~3u) | ((mask >> 8) & 3u); }
int main(void) {
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_IOPBEN;
    for (int i = 0; i < 8; i++) gpio_cfg(GPIOA, i, GPIO_OUT_PP_2MHZ);
    gpio_cfg(GPIOB, 0, GPIO_OUT_PP_2MHZ); gpio_cfg(GPIOB, 1, GPIO_OUT_PP_2MHZ);
    SysTick->LOAD = 8000 - 1; SysTick->CTRL = 7;
    int pos = 0, dir = 1; uint32_t last = 0;
    for (;;) {
        if (ms - last >= 80) { last = ms; show((1u << pos) | (1u << (pos - dir >= 0 && pos - dir < 10 ? pos - dir : pos)));
            pos += dir; if (pos >= 9 || pos <= 0) dir = -dir; }
    }
}
