#include <stdint.h>
#include "stm32f1.h"

/* Reference solution (practice): SOS in Morse code: dot 150 ms, dash 450 ms, gaps 150 / 450 / 1050 ms. */
static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }
static inline void delay_ms(uint32_t n) { uint32_t s = ms; while (ms - s < n); }

int main(void) {
    SysTick->LOAD = 8000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;   /* 1 ms */
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN;
    gpio_cfg(GPIOA, 5, GPIO_OUT_PP_2MHZ);
    const char *sos = "...---...";
    for (;;) {
        for (int k = 0; k < 9; k++) {
            GPIOA->BSRR = 1u << 5; delay_ms(sos[k] == '.' ? 150 : 450);
            GPIOA->BRR = 1u << 5; delay_ms(k == 8 ? 1050 : (k == 2 || k == 5) ? 450 : 150);
        }
    }
}
