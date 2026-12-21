#include <stdint.h>
#include "lpc17xx.h"

/* Reference solution (practice): 1 kHz on P1.18 (PWM1.1) for 300 ms, then the pin stays low. */
static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }
static inline void delay_ms(uint32_t n) { uint32_t s = ms; while (ms - s < n); }

int main(void) {
    SysTick->LOAD = 4000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;   /* 1 ms */
    LPC_PINCON->PINSEL3 = (LPC_PINCON->PINSEL3 & ~(3u << 4)) | (2u << 4);   /* P1.18 = PWM1.1 */
    LPC_PWM1->PR = 0; LPC_PWM1->MR0 = 1000 - 1; LPC_PWM1->MR1 = 500;
    LPC_PWM1->MCR = 1u << 1; LPC_PWM1->LER = 3;
    LPC_PWM1->PCR = 1u << 9;
    LPC_PWM1->TCR = (1u << 0) | (1u << 3);
    delay_ms(300);
    LPC_PWM1->MR1 = 0; LPC_PWM1->LER = 2;        /* match value 0: the output stays low */
    for (;;);
}
