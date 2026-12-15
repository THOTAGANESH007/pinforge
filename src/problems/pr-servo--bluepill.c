/* Reference solution (practice, Blue Pill): servo sweep. Servo signal on PA6 = TIM3_CH1. 50 Hz; the pulse goes from 1000 us to
   2000 us in steps of 20 us, one step every period (1 s), then back (1 s), for ever. 8 MHz HSI: PSC = 7 makes 1 tick = 1 us. */
#include <stdint.h>
#include "stm32f1.h"

int main(void) {
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN;
    RCC->APB1ENR |= RCC_APB1ENR_TIM3EN;
    gpio_cfg(GPIOA, 6, GPIO_AF_PP_2MHZ);
    TIM3->PSC = 8 - 1;                           /* 1 MHz */
    TIM3->ARR = 20000 - 1;                       /* period: 20 000 us */
    TIM3->CCR1 = 1000;                           /* first pulse: 1000 us */
    TIM3->CCMR1 = (6u << 4) | (1u << 3);         /* OC1M = PWM mode 1, OC1PE: CCR1 preloaded */
    TIM3->CCER = 1u << 0;                        /* CC1E */
    TIM3->EGR = 1u;                              /* load PSC, ARR and CCR1 now */
    TIM3->SR = 0;
    TIM3->CR1 = (1u << 7) | (1u << 0);           /* ARPE, CEN */

    int pulse = 1000, step = 20;
    for (;;) {
        while (!(TIM3->SR & 1u)) { }             /* the start of a period (update event) */
        TIM3->SR = ~1u;
        pulse += step;
        if (pulse >= 2000 || pulse <= 1000) step = -step;
        TIM3->CCR1 = pulse;                      /* used from the next period on (preload) */
    }
}
