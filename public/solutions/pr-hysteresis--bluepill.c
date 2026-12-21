#include <stdint.h>
#include "stm32f1.h"

/* Reference solution (practice): a thermostat: heater on below 1500, off above 2500, unchanged in between. */
static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }
static inline void delay_ms(uint32_t n) { uint32_t s = ms; while (ms - s < n); }
static uint32_t adc_read(void) { ADC1->CR2 |= 1u; while (!(ADC1->SR & (1u << 1))); return ADC1->DR & 0xFFF; }

int main(void) {
    SysTick->LOAD = 8000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;   /* 1 ms */
    RCC->APB2ENR |= RCC_APB2ENR_ADC1EN;
    gpio_cfg(GPIOA, 1, GPIO_ANALOG);
    ADC1->CR2 = 1u;                              /* ADON: wake up */
    delay_ms(1);
    ADC1->CR2 |= 1u << 3; while (ADC1->CR2 & (1u << 3));   /* reset the calibration */
    ADC1->CR2 |= 1u << 2; while (ADC1->CR2 & (1u << 2));   /* calibrate */
    ADC1->SMPR2 = 7u << 3;                       /* channel 1: 239.5 cycles */
    ADC1->SQR3 = 1;
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_AFIOEN;
    gpio_cfg(GPIOA, 5, GPIO_OUT_PP_2MHZ);
    uint32_t next = 10;
    for (;;) {
        if (ms >= next) {
            next += 10;
            uint32_t v = adc_read();
            if (v < 1500) GPIOA->BSRR = 1u << 5;
            else if (v > 2500) GPIOA->BRR = 1u << 5;
        }
    }
}
