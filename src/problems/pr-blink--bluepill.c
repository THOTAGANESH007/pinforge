#include <stdint.h>
#include "stm32f1.h"

/* Reference solution (practice): blink the LED on PA5, 250 ms on, 250 ms off. 8 MHz HSI. */
static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }
static void delay_ms(uint32_t n) { uint32_t s = ms; while (ms - s < n); }

int main(void) {
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN;
    gpio_cfg(GPIOA, 5, GPIO_OUT_PP_2MHZ);
    SysTick->LOAD = 8000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;   /* 1 ms */
    for (;;) {
        GPIOA->BSRR = 1u << 5; delay_ms(250);
        GPIOA->BRR = 1u << 5; delay_ms(250);
    }
}
