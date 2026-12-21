#include <stdint.h>
#include "lpc17xx.h"

/* Reference solution (practice): a thermostat: heater on below 1500, off above 2500, unchanged in between. */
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
    LPC_GPIO1->FIODIR |= 1u << 18;
    uint32_t next = 10;
    for (;;) {
        if (ms >= next) {
            next += 10;
            uint32_t v = adc_read();
            if (v < 1500) LPC_GPIO1->FIOSET = 1u << 18;
            else if (v > 2500) LPC_GPIO1->FIOCLR = 1u << 18;
        }
    }
}
