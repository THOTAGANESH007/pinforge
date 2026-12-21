#include <stdint.h>
#include "lpc17xx.h"

/* Reference solution (practice): each press on P2.11 gives one 2.000 ms pulse on P1.18 (EINT1 starts it, Timer 0 MR0 ends it). */
void EINT1_IRQHandler(void) {
    LPC_SC->EXTINT = 1u << 1;
    LPC_GPIO1->FIOSET = 1u << 18;                /* the pulse starts */
    LPC_TIM0->TCR = 2u;                          /* TC = 0 */
    LPC_TIM0->TCR = 1u;                          /* count */
}
void TIMER0_IRQHandler(void) {
    LPC_TIM0->IR = 1u;
    LPC_GPIO1->FIOCLR = 1u << 18;                /* the pulse ends */
}

int main(void) {
    LPC_GPIO1->FIODIR |= 1u << 18;
    LPC_TIM0->PR = 0;                            /* 1 MHz */
    LPC_TIM0->MR0 = 2000;
    LPC_TIM0->MCR = 7u;                          /* on MR0: interrupt, reset and stop */
    NVIC_EnableIRQ(TIMER0_IRQn);
    LPC_PINCON->PINSEL4 = (LPC_PINCON->PINSEL4 & ~(3u << 22)) | (1u << 22);   /* P2.11 = EINT1 */
    LPC_SC->EXTMODE |= 1u << 1;                  /* edge */
    LPC_SC->EXTPOLAR &= ~(1u << 1);              /* falling */
    LPC_SC->EXTINT = 1u << 1;
    NVIC_EnableIRQ(EINT1_IRQn);
    for (;;);
}
