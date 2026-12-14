#include <stdint.h>
#include "stm32f1.h"
/* Slide switch on PA0 (pin 1 = 3V3, pin 3 = GND) controls the LED on PA5 and reports on USART1. Click the switch while running! */
static void tx(char c) { while (!(USART1->SR & 0x80)); USART1->DR = c; }
static void say(const char *s) { while (*s) tx(*s++); }
int main(void) {
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_USART1EN;
    gpio_cfg(GPIOA, 5, GPIO_OUT_PP_2MHZ); gpio_cfg(GPIOA, 0, GPIO_IN_FLOATING); gpio_cfg(GPIOA, 9, GPIO_AF_PP_2MHZ);
    USART1->BRR = 69; USART1->CR1 = (1u << 13) | (1u << 3);
    int last = -1;
    for (;;) {
        int on = (GPIOA->IDR & 1u) ? 1 : 0;
        if (on != last) { last = on; GPIOA->BSRR = on ? (1u << 5) : (1u << 21); say(on ? "switch ON\r\n" : "switch OFF\r\n"); }
        for (volatile uint32_t i = 0; i < 300; i++);
    }
}
