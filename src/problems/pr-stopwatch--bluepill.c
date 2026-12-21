#include <stdint.h>
#include "stm32f1.h"

/* Reference solution (practice): a stopwatch: press to start, press to stop and send the time. */
static volatile uint32_t ms, press_at;
static volatile int pressed;
/* every 1 ms: a press is the first low reading after the button has been up for 20 ms (the bounces do not count) */
void SysTick_Handler(void) {
    static uint32_t up = 100;
    ms++;
    if ((GPIOA->IDR & 1u)) up++;
    else { if (up >= 20) { press_at = ms; pressed = 1; } up = 0; }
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
    SysTick->LOAD = 8000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;   /* 1 ms */
    uart_init();
    gpio_cfg(GPIOA, 0, GPIO_IN_PULL);
    GPIOA->BSRR = 1u << 0;                       /* pull-up */
    int running = 0;
    uint32_t start = 0;
    for (;;) {
        if (pressed) {
            pressed = 0;
            if (!running) { start = press_at; running = 1; }
            else { running = 0; uart_puts("time = "); uart_num(press_at - start); uart_puts(" ms\r\n"); }
        }
    }
}
