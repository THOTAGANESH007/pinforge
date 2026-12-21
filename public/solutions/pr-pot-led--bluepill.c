#include <stdint.h>
#include "stm32f1.h"

/* Reference solution (practice): the pot on PA1 sets the duty of a 1 kHz PWM on PA6 (TIM3_CH1). */
static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }
static inline void delay_ms(uint32_t n) { uint32_t s = ms; while (ms - s < n); }
static uint32_t adc_read(void) { ADC1->CR2 |= 1u; while (!(ADC1->SR & (1u << 1))); return ADC1->DR & 0xFFF; }

int main(void) {
    SysTick->LOAD = 8000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;   /* 1 ms */
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN;
    RCC->APB2ENR |= RCC_APB2ENR_ADC1EN;
    gpio_cfg(GPIOA, 1, GPIO_ANALOG);
    ADC1->CR2 = 1u;                              /* ADON: wake up */
    delay_ms(1);
    ADC1->CR2 |= 1u << 3; while (ADC1->CR2 & (1u << 3));   /* reset the calibration */
    ADC1->CR2 |= 1u << 2; while (ADC1->CR2 & (1u << 2));   /* calibrate */
    ADC1->SMPR2 = 7u << 3;                       /* channel 1: 239.5 cycles */
    ADC1->SQR3 = 1;
    RCC->APB1ENR |= RCC_APB1ENR_TIM3EN;
    gpio_cfg(GPIOA, 6, GPIO_AF_PP_2MHZ);
    TIM3->PSC = 8 - 1; TIM3->ARR = 1000 - 1; TIM3->CCR1 = 0;
    TIM3->CCMR1 = (6u << 4) | (1u << 3); TIM3->CCER = 1u; TIM3->EGR = 1u; TIM3->CR1 = (1u << 7) | 1u;
    for (;;) {
        TIM3->CCR1 = adc_read() * 1000u / 4095u;
        delay_ms(2);
    }
}
