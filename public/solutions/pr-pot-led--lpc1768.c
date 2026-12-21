#include <stdint.h>
#include "lpc17xx.h"

/* Reference solution (practice): the pot on P1.31 sets the duty of a 1 kHz PWM on P1.18 (PWM1.1). */
static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }
static inline void delay_ms(uint32_t n) { uint32_t s = ms; while (ms - s < n); }
static uint32_t adc_read(void) { LPC_ADC->ADCR |= ADCR_START_NOW; uint32_t g; while (!((g = LPC_ADC->ADGDR) & (1u << 31))); return (g >> 4) & 0xFFF; }

int main(void) {
    SysTick->LOAD = 4000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;   /* 1 ms */
    LPC_SC->PCONP |= PCONP_PCADC;
    LPC_PINCON->PINSEL3 |= 3u << 30;                                            /* P1.31 = AD0.5 */
    LPC_PINCON->PINMODE3 = (LPC_PINCON->PINMODE3 & ~(3u << 30)) | (2u << 30);   /* no pull resistor */
    LPC_ADC->ADCR = (1u << 5) | ADCR_PDN;
    LPC_PINCON->PINSEL3 = (LPC_PINCON->PINSEL3 & ~(3u << 4)) | (2u << 4);   /* P1.18 = PWM1.1 */
    LPC_PWM1->PR = 0; LPC_PWM1->MR0 = 1000 - 1; LPC_PWM1->MR1 = 0;
    LPC_PWM1->MCR = 1u << 1; LPC_PWM1->LER = 3; LPC_PWM1->PCR = 1u << 9; LPC_PWM1->TCR = (1u << 0) | (1u << 3);
    for (;;) {
        LPC_PWM1->MR1 = adc_read() * 1000u / 4095u;
        LPC_PWM1->LER = 2;                       /* take MR1 at the next period */
        delay_ms(2);
    }
}
