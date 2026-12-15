#include <stdint.h>
#include "stm32f1.h"

/* Reference solution (practice): the LED on PA5 is lit while the button on PA0 (to GND) is held. */
int main(void) {
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN;
    gpio_cfg(GPIOA, 5, GPIO_OUT_PP_2MHZ);
    gpio_cfg(GPIOA, 0, GPIO_IN_PULL);
    GPIOA->BSRR = 1u << 0;                       /* ODR bit 0 = 1: pull-up */
    for (;;) {
        if (GPIOA->IDR & 1u) GPIOA->BRR = 1u << 5;   /* up: off */
        else GPIOA->BSRR = 1u << 5;                  /* held: on */
    }
}
