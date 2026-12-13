#include <stdint.h>
#include "lpc17xx.h"
/* ADC and the pin's pull resistor. Pot on P1.31 (AD0.5); nothing on P1.30 (AD0.4). Converts both with pull-up (the reset value), no pull, pull-down.
   res[0] pot / pull-up  res[1] open / pull-up  res[2] pot / no pull  res[3], res[4] open / no pull (two reads)  res[5] pot / pull-down
   res[6] open / pull-down  res[7] rounds done. CCLK 4 MHz, PCLK 1 MHz, ADC clock 200 kHz. */
volatile uint32_t res[16];
static uint32_t conv(int ch) {
  LPC_ADC->ADCR = (1u << ch) | (4u << 8) | (1u << 21) | (1u << 24);
  uint32_t g; while (!((g = LPC_ADC->ADGDR) & (1u << 31))); return (g >> 4) & 0xFFF;
}
int main(void) {
  LPC_SC->PCONP |= 1u << 12;
  LPC_PINCON->PINSEL3 |= (3u << 28) | (3u << 30);       /* P1.30 = AD0.4, P1.31 = AD0.5 */
  for (;;) {
    LPC_PINCON->PINMODE3 = 0;                            /* pull-ups */
    res[0] = conv(5); res[1] = conv(4);
    LPC_PINCON->PINMODE3 = (2u << 28) | (2u << 30);      /* no pull */
    res[2] = conv(5); res[3] = conv(4); res[4] = conv(4);
    LPC_PINCON->PINMODE3 = (3u << 28) | (3u << 30);      /* pull-downs */
    res[5] = conv(5); res[6] = conv(4);
    res[7]++;
  }
}
