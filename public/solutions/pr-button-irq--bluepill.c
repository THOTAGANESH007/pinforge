#include <stdint.h>
#include "stm32f1.h"

/* Reference solution (practice): each press of the button on PA0 (EXTI0) flips the LED on PA5, in the interrupt.
   A falling edge counts only if the button had been up for 20 ms (the bounces of the press and of the release do not). */
static volatile uint32_t up_ms = 100;

void SysTick_Handler(void) {
    if (GPIOA->IDR & 1u) up_ms++; else up_ms = 0;
}

void EXTI0_IRQHandler(void) {
    EXTI->PR = 1u << 0;                          /* clear the flag (write 1) */
    if (up_ms >= 20) GPIOA->ODR ^= 1u << 5;
    up_ms = 0;
}

int main(void) {
    SysTick->LOAD = 8000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;   /* 1 ms */
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_AFIOEN;
    gpio_cfg(GPIOA, 5, GPIO_OUT_PP_2MHZ);
    gpio_cfg(GPIOA, 0, GPIO_IN_PULL);
    GPIOA->BSRR = 1u << 0;                       /* pull-up */
    AFIO->EXTICR[0] &= ~0xFu;                    /* line 0 from port A */
    EXTI->FTSR |= 1u << 0;                       /* falling edge */
    EXTI->IMR |= 1u << 0;                        /* unmasked */
    NVIC_EnableIRQ(EXTI0_IRQn);
    for (;;);
}
