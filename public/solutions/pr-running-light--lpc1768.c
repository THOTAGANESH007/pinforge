#include <stdint.h>
#include "lpc17xx.h"

/* Reference solution (practice): four LEDs on P1.18, P1.20, P1.21, P1.23, one at a time, 200 ms each. */
static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }
static inline void delay_ms(uint32_t n) { uint32_t s = ms; while (ms - s < n); }

int main(void) {
    SysTick->LOAD = 4000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;   /* 1 ms */
    static const uint8_t pin[4] = {18, 20, 21, 23};
    const uint32_t all = (1u << 18) | (1u << 20) | (1u << 21) | (1u << 23);
    LPC_GPIO1->FIODIR |= all;
    int i = 0;
    for (;;) {
        LPC_GPIO1->FIOPIN = (LPC_GPIO1->FIOPIN & ~all) | (1u << pin[i]);
        delay_ms(200);
        i = (i + 1) & 3;
    }
}
