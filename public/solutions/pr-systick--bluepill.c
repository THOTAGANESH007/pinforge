#include <stdint.h>
#include "stm32f1.h"

/* Reference solution (practice): a millisecond clock with SysTick; LED every 500 ms, "ms = n" every second. */
static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }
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
    SysTick->LOAD = 8000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;   /* processor clock, interrupt, enable */
    gpio_cfg(GPIOA, 5, GPIO_OUT_PP_2MHZ);
    uint32_t led_at = 500, print_at = 1000;
    for (;;) {
        uint32_t now = ms;                       /* read the clock once per pass */
        if (now >= led_at) { led_at += 500; GPIOA->ODR ^= 1u << 5; }
        if (now >= print_at) { uart_puts("ms = "); uart_num(print_at); uart_puts("\r\n"); print_at += 1000; }
    }
}
