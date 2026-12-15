#include <stdint.h>
#include "stm32f1.h"

/* Reference solution (practice): echo every character, a-z in capitals. */
static void uart_init(void) {
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_USART1EN;
    gpio_cfg(GPIOA, 9, GPIO_AF_PP_2MHZ);         /* TX; RX (PA10) is a floating input after reset */
    USART1->BRR = 69;                            /* 8 MHz / 115200 */
    USART1->CR1 = (1u << 13) | (1u << 3) | (1u << 2);   /* UE, TE, RE */
}
static void uart_putc(char c) { while (!(USART1->SR & 0x80)); USART1->DR = c; }
static void uart_puts(const char *s) { while (*s) uart_putc(*s++); }
static void uart_num(uint32_t v) { char b[11]; int i = 0; do { b[i++] = '0' + v % 10; v /= 10; } while (v); while (i) uart_putc(b[--i]); }

int main(void) {
    uart_init();
    for (;;) {
        while (!(USART1->SR & (1u << 5)));       /* RXNE: a character is waiting */
        char c = USART1->DR;
        if (c >= 'a' && c <= 'z') c = c - 'a' + 'A';
        uart_putc(c);
    }
}
