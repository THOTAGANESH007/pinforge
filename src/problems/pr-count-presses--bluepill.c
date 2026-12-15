#include <stdint.h>
#include "stm32f1.h"

/* Reference solution (practice): count button presses (debounced) and print "presses = n". */
static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }
static void delay_ms(uint32_t n) { uint32_t s = ms; while (ms - s < n); }
static uint32_t presses;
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
    SysTick->LOAD = 8000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;   /* 1 ms */
    uart_init();
    gpio_cfg(GPIOA, 0, GPIO_IN_PULL);
    GPIOA->BSRR = 1u << 0;                       /* pull-up */
    for (;;) {
        if (!(GPIOA->IDR & 1u)) {
            delay_ms(20);
            if (!(GPIOA->IDR & 1u)) {
                presses++;
                uart_puts("presses = "); uart_num(presses); uart_puts("\r\n");
                while (!(GPIOA->IDR & 1u));            /* wait for the release */
                delay_ms(20);
            }
        }
    }
}
