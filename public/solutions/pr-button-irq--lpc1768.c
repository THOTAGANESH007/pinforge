#include <stdint.h>
#include "lpc17xx.h"

/* Reference solution (practice): each press of the button on P2.11 (EINT1) flips the LED on P1.18, in the interrupt.
   A falling edge counts only if the button had been up for 20 ms (the bounces of the press and of the release do not). */
static volatile uint32_t up_ms = 100;

void SysTick_Handler(void) {
    if (LPC_GPIO2->FIOPIN & (1u << 11)) up_ms++; else up_ms = 0;
}

void EINT1_IRQHandler(void) {
    LPC_SC->EXTINT = 1u << 1;                    /* clear the flag */
    if (up_ms >= 20) LPC_GPIO1->FIOPIN ^= 1u << 18;
    up_ms = 0;
}

int main(void) {
    SysTick->LOAD = 4000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;   /* 1 ms */
    LPC_GPIO1->FIODIR |= 1u << 18;
    LPC_PINCON->PINSEL4 = (LPC_PINCON->PINSEL4 & ~(3u << 22)) | (1u << 22);   /* P2.11 = EINT1 */
    LPC_SC->EXTMODE |= 1u << 1;                  /* edge */
    LPC_SC->EXTPOLAR &= ~(1u << 1);              /* falling */
    LPC_SC->EXTINT = 1u << 1;
    NVIC_EnableIRQ(EINT1_IRQn);
    for (;;);
}
