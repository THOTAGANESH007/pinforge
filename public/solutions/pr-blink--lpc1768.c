#include <stdint.h>
#include "lpc17xx.h"

/* Reference solution (practice): blink the LED on P1.18, 250 ms on, 250 ms off. CCLK = 4 MHz (IRC). */
static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }
static void delay_ms(uint32_t n) { uint32_t s = ms; while (ms - s < n); }

int main(void) {
    LPC_GPIO1->FIODIR |= 1u << 18;
    SysTick->LOAD = 4000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;   /* 1 ms */
    for (;;) {
        LPC_GPIO1->FIOSET = 1u << 18; delay_ms(250);
        LPC_GPIO1->FIOCLR = 1u << 18; delay_ms(250);
    }
}
