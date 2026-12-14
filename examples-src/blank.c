#include <stdint.h>
#include "stm32f1.h"

int main(void) {
    RCC->APB2ENR |= RCC_APB2ENR_IOPCEN;
    gpio_cfg(GPIOC, 13, GPIO_OUT_PP_2MHZ);
    while (1) {
        GPIOC->ODR ^= 1u << 13;                     /* toggle the onboard LED */
        for (volatile int i = 0; i < 300000; i++);  /* crude delay            */
    }
}
