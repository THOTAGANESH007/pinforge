#include <stdint.h>
#include "stm32f1.h"

/* Reference solution (practice): a short press toggles the LED at the release; a press held 1 s sends "long press" at once. */
static volatile uint32_t ms;
static volatile int long_flag;
/* every 1 ms: debounce (a new level counts after 20 ms), then UP / DOWN / LONG */
void SysTick_Handler(void) {
    static int stable = 1, cnt = 0, is_long = 0;
    static uint32_t held = 0;
    ms++;
    int raw = (GPIOA->IDR & 1u) ? 1 : 0;
    if (raw != stable) {
        if (++cnt >= 20) {
            stable = raw; cnt = 0;
            if (!stable) { held = 20; is_long = 0; }          /* pressed (20 ms ago) */
            else if (!is_long) GPIOA->ODR ^= 1u << 5;                          /* released after a short press */
        }
    } else cnt = 0;
    if (!stable && !is_long && ++held >= 1000) { is_long = 1; long_flag = 1; }
}
static void uart_init(void) {
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_USART1EN;
    gpio_cfg(GPIOA, 9, GPIO_AF_PP_2MHZ);         /* TX; RX (PA10) is a floating input after reset */
    USART1->BRR = 69;                            /* 8 MHz / 115200 */
    USART1->CR1 = (1u << 13) | (1u << 3) | (1u << 2);   /* UE, TE, RE */
}
static void uart_putc(char c) { while (!(USART1->SR & 0x80)); USART1->DR = c; }
static inline void uart_puts(const char *s) { while (*s) uart_putc(*s++); }
static inline void uart_num(uint32_t v) { char b[11]; int i = 0; do { b[i++] = '0' + v % 10; v /= 10; } while (v); while (i) uart_putc(b[--i]); }

int main(void) {
    uart_init();
    SysTick->LOAD = 8000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;   /* 1 ms */
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_AFIOEN;
    gpio_cfg(GPIOA, 5, GPIO_OUT_PP_2MHZ);
    gpio_cfg(GPIOA, 0, GPIO_IN_PULL);
    GPIOA->BSRR = 1u << 0;                       /* pull-up */
    for (;;) {
        if (long_flag) { long_flag = 0; uart_puts("long press\r\n"); }
    }
}
