#include <stdint.h>
#include "stm32f1.h"

/* Reference solution (practice): a heartbeat: on in 0-100 ms and 200-300 ms of every second. */
static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }
static inline void delay_ms(uint32_t n) { uint32_t s = ms; while (ms - s < n); }

int main(void) {
    SysTick->LOAD = 8000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;   /* 1 ms */
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN;
    gpio_cfg(GPIOA, 5, GPIO_OUT_PP_2MHZ);
    for (;;) {
        uint32_t t = ms % 1000;
        if (t < 100 || (t >= 200 && t < 300)) GPIOA->BSRR = 1u << 5; else GPIOA->BRR = 1u << 5;
    }
}
