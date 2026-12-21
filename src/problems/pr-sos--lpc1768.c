#include <stdint.h>
#include "lpc17xx.h"

/* Reference solution (practice): SOS in Morse code: dot 150 ms, dash 450 ms, gaps 150 / 450 / 1050 ms. */
static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }
static inline void delay_ms(uint32_t n) { uint32_t s = ms; while (ms - s < n); }

int main(void) {
    SysTick->LOAD = 4000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;   /* 1 ms */
    LPC_GPIO1->FIODIR |= 1u << 18;
    const char *sos = "...---...";
    for (;;) {
        for (int k = 0; k < 9; k++) {
            LPC_GPIO1->FIOSET = 1u << 18; delay_ms(sos[k] == '.' ? 150 : 450);
            LPC_GPIO1->FIOCLR = 1u << 18; delay_ms(k == 8 ? 1050 : (k == 2 || k == 5) ? 450 : 150);
        }
    }
}
