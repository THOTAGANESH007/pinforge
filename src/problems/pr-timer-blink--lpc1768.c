#include <stdint.h>
#include "lpc17xx.h"

/* Reference solution (practice): the LED on P1.18 changes every 500 ms from the Timer0 interrupt. PCLK = 1 MHz. */
void TIMER0_IRQHandler(void) {
    LPC_TIM0->IR = 1u << 0;                      /* clear the MR0 flag */
    LPC_GPIO1->FIOPIN ^= 1u << 18;
}

int main(void) {
    LPC_GPIO1->FIODIR |= 1u << 18;
    LPC_TIM0->TCR = 2;                           /* hold in reset */
    LPC_TIM0->PR = 1000 - 1;                     /* TC counts milliseconds */
    LPC_TIM0->MR0 = 500 - 1;                     /* 500 counts */
    LPC_TIM0->MCR = 3;                           /* interrupt and reset on MR0 */
    NVIC_EnableIRQ(TIMER0_IRQn);
    LPC_TIM0->TCR = 1;                           /* run */
    for (;;);
}
