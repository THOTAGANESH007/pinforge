#include <stdint.h>
#include "lpc17xx.h"

/* Reference solution (practice): a heartbeat: on in 0-100 ms and 200-300 ms of every second. */
static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }
static inline void delay_ms(uint32_t n) { uint32_t s = ms; while (ms - s < n); }

int main(void) {
    SysTick->LOAD = 4000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;   /* 1 ms */
    LPC_GPIO1->FIODIR |= 1u << 18;
    for (;;) {
        uint32_t t = ms % 1000;
        if (t < 100 || (t >= 200 && t < 300)) LPC_GPIO1->FIOSET = 1u << 18; else LPC_GPIO1->FIOCLR = 1u << 18;
    }
}
