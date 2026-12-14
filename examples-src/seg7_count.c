#include <stdint.h>
#include "stm32f1.h"
/* One 7-segment digit (common cathode): A..G = PA0..PA6, DP = PA7. Counts 0-9 twice a second. */
static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }
static const uint8_t digit[10] = {0x3F, 0x06, 0x5B, 0x4F, 0x66, 0x6D, 0x7D, 0x07, 0x7F, 0x6F};   /* bit0 = A ... bit6 = G */
int main(void) {
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN;
    for (int i = 0; i < 8; i++) gpio_cfg(GPIOA, i, GPIO_OUT_PP_2MHZ);
    SysTick->LOAD = 8000 - 1; SysTick->CTRL = 7;
    uint32_t n = 0, last = 0;
    for (;;) {
        if (ms - last >= 500) { last = ms; n = (n + 1) % 10; }
        GPIOA->ODR = (GPIOA->ODR & ~0xFFu) | digit[n] | ((n & 1) ? 0x80u : 0);      /* DP lights on odd digits */
    }
}
