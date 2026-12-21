#include <stdint.h>
#include "stm32f1.h"

/* Reference solution (practice): four LEDs on PB12-PB15, one at a time, 200 ms each. */
static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }
static inline void delay_ms(uint32_t n) { uint32_t s = ms; while (ms - s < n); }

int main(void) {
    SysTick->LOAD = 8000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;   /* 1 ms */
    RCC->APB2ENR |= RCC_APB2ENR_IOPBEN;
    for (int p = 12; p <= 15; p++) gpio_cfg(GPIOB, p, GPIO_OUT_PP_2MHZ);
    int i = 0;
    for (;;) {
        GPIOB->BSRR = (0xFu << (12 + 16)) | (1u << (12 + i));   /* reset all four, set one: set wins, in one write */
        delay_ms(200);
        i = (i + 1) & 3;
    }
}
