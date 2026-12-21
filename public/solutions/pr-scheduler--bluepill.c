#include <stdint.h>
#include "stm32f1.h"

/* Reference solution (practice): a time-triggered scheduler: a table of tasks with their periods. */
static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }
static inline void delay_ms(uint32_t n) { uint32_t s = ms; while (ms - s < n); }
static uint32_t up;
static inline void uart_puts(const char *s);
static inline void uart_num(uint32_t v);
static void t1(void) { GPIOB->ODR ^= 1u << 12; }
static void t2(void) { GPIOB->ODR ^= 1u << 13; }
static void t3(void) { GPIOB->ODR ^= 1u << 14; }
static void t4(void) { up++; uart_puts("uptime "); uart_num(up); uart_puts(" s\r\n"); }
struct task { uint32_t period, last; void (*run)(void); };
static struct task tasks[4] = { {50, 0, t1}, {120, 0, t2}, {300, 0, t3}, {1000, 0, t4} };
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
    RCC->APB2ENR |= RCC_APB2ENR_IOPBEN;
    for (int p = 12; p <= 14; p++) gpio_cfg(GPIOB, p, GPIO_OUT_PP_2MHZ);
    for (;;) {
        uint32_t now = ms;                       /* one time for the whole pass */
        for (int i = 0; i < 4; i++) {
            if (now - tasks[i].last >= tasks[i].period) { tasks[i].last += tasks[i].period; tasks[i].run(); }
        }
    }
}
