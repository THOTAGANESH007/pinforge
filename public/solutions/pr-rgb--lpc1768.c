#include <stdint.h>
#include "lpc17xx.h"

/* Reference solution (practice): PWM1.1-1.3 (P2.0-P2.2) at 1 kHz: red 80 %, green 40 %, blue 10 %. */

int main(void) {
    LPC_PINCON->PINSEL4 = (LPC_PINCON->PINSEL4 & ~0x3Fu) | 0x15u;   /* P2.0, P2.1, P2.2 = PWM1.1, 1.2, 1.3 */
    LPC_PWM1->PR = 0;                            /* PCLK 1 MHz */
    LPC_PWM1->MR0 = 1000 - 1;                    /* 1 ms */
    LPC_PWM1->MR1 = 800; LPC_PWM1->MR2 = 400; LPC_PWM1->MR3 = 100;
    LPC_PWM1->MCR = 1u << 1;                     /* reset on MR0 */
    LPC_PWM1->LER = 0xF;
    LPC_PWM1->PCR = (1u << 9) | (1u << 10) | (1u << 11);
    LPC_PWM1->TCR = (1u << 0) | (1u << 3);
    for (;;);
}
