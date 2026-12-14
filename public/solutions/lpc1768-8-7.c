#include <stdint.h>
#include "lpc17xx.h"

/* Module test 8: a 100 Hz sine wave from the DAC on P0.26 (AOUT). Timer0 interrupts 2000 times a second and writes the
   next of 20 samples to DACR (value in bits 15:6). CCLK = 4 MHz, PCLK = 1 MHz. */
static const uint16_t SINE[20] = { 512, 636, 747, 836, 892, 912, 892, 836, 747, 636,
                                   512, 388, 277, 188, 132, 112, 132, 188, 277, 388 };
static volatile uint32_t k;

void TIMER0_IRQHandler(void) {
    LPC_TIM0->IR = 1;                           /* clear the MR0 flag */
    LPC_DAC->DACR = (uint32_t)SINE[k] << 6;     /* VALUE is bits 15:6 */
    k = (k + 1) % 20;
}

int main(void) {
    LPC_PINCON->PINSEL1 = (LPC_PINCON->PINSEL1 & ~(3u << 20)) | (2u << 20);   /* P0.26 = AOUT */
    LPC_PINCON->PINMODE1 = (LPC_PINCON->PINMODE1 & ~(3u << 20)) | (2u << 20); /* no pull resistor */
    LPC_TIM0->TCR = 2;
    LPC_TIM0->PR = 0;
    LPC_TIM0->MR0 = 500 - 1;                    /* 1 MHz / 500 = 2000 samples a second */
    LPC_TIM0->MCR = 3;                          /* MR0: interrupt and reset */
    NVIC_EnableIRQ(TIMER0_IRQn);
    LPC_TIM0->TCR = 1;
    for (;;) { }
}
