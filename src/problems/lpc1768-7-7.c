#include <stdint.h>
#include "lpc17xx.h"

/* Module test 7: servo sweep. Servo signal on P1.20 = PWM1.2. 50 Hz; the pulse goes from 1000 us to 2000 us in
   steps of 20 us, one step every period (1 s), then back (1 s), for ever. CCLK = 4 MHz, PCLK = 1 MHz: 1 tick = 1 us. */
int main(void) {
    LPC_PINCON->PINSEL3 = (LPC_PINCON->PINSEL3 & ~(3u << 8)) | (2u << 8);   /* P1.20 = PWM1.2 */
    LPC_PWM1->TCR = 2;                          /* hold the counter in reset while setting up */
    LPC_PWM1->PR = 0;
    LPC_PWM1->MR0 = 20000 - 1;                  /* period: 20 000 us */
    LPC_PWM1->MR2 = 1000;                       /* first pulse: 1000 us */
    LPC_PWM1->MCR = 3;                          /* MR0: flag and reset */
    LPC_PWM1->LER = (1u << 0) | (1u << 2);
    LPC_PWM1->PCR = 1u << 10;                   /* PWMENA2: the PWM1.2 output on */
    LPC_PWM1->TCR = (1u << 0) | (1u << 3);      /* count, PWM mode */

    int pulse = 1000, step = 20;
    for (;;) {
        while (!(LPC_PWM1->IR & 1)) { }         /* the start of a period (MR0) */
        LPC_PWM1->IR = 1;
        pulse += step;
        if (pulse >= 2000 || pulse <= 1000) step = -step;
        LPC_PWM1->MR2 = pulse;
        LPC_PWM1->LER = 1u << 2;                /* the new width is used from the next period on */
    }
}
