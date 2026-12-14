#include <stdint.h>
#include "stm32f1.h"

static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }

static void uart_putc(char c) { while (!(USART1->SR & 0x80)); USART1->DR = c; }
static void uart_puts(const char *s) { while (*s) uart_putc(*s++); }

int main(void) {
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_IOPCEN | RCC_APB2ENR_USART1EN;
    gpio_cfg(GPIOC, 13, GPIO_OUT_PP_2MHZ);          /* onboard LED          */
    gpio_cfg(GPIOA, 5,  GPIO_OUT_PP_2MHZ);          /* external LED         */
    gpio_cfg(GPIOA, 0,  GPIO_IN_PULL);              /* button, pulled up    */
    GPIOA->ODR |= 1u;
    gpio_cfg(GPIOA, 9,  GPIO_AF_PP_2MHZ);           /* USART1 TX            */
    USART1->BRR = 69;                               /* 8 MHz / 115200       */
    USART1->CR1 = (1u << 13) | (1u << 3);           /* UE | TE              */
    SysTick->LOAD = 8000 - 1;                       /* 1 ms tick            */
    SysTick->CTRL = 7;

    uart_puts("Hello from main.c!\r\n");
    uint32_t last = 0;
    while (1) {
        if (ms - last >= 500) { last = ms; GPIOC->ODR ^= 1u << 13; }
        if (GPIOA->IDR & 1u) GPIOA->BSRR = 1u << 21;    /* released: LED off */
        else                 GPIOA->BSRR = 1u << 5;     /* pressed:  LED on  */
    }
}
