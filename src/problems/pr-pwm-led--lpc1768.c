#include <stdint.h>
#include "lpc17xx.h"

/* Reference solution (practice): 1 kHz PWM, 25 % HIGH, on P1.18 = PWM1.1. PCLK = 1 MHz. */
int main(void) {
    LPC_PINCON->PINSEL3 = (LPC_PINCON->PINSEL3 & ~(3u << 4)) | (2u << 4);   /* P1.18 = PWM1.1 */
    LPC_PWM1->PR = 0;
    LPC_PWM1->MR0 = 1000 - 1;                    /* period: 1000 counts = 1 ms */
    LPC_PWM1->MR1 = 250;                         /* LOW from count 250: 25 % */
    LPC_PWM1->MCR = 1u << 1;                     /* reset on MR0 */
    LPC_PWM1->LER = 3;                           /* latch MR0 and MR1 */
    LPC_PWM1->PCR = 1u << 9;                     /* PWM1.1 output on */
    LPC_PWM1->TCR = (1u << 0) | (1u << 3);       /* counter on, PWM mode */
    for (;;);
}
