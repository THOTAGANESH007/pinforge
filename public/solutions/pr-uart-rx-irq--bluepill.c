#include <stdint.h>
#include "stm32f1.h"

/* Reference solution (practice): receive in the USART1 interrupt into a ring buffer; answer each line with its length. */
static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }
static inline void delay_ms(uint32_t n) { uint32_t s = ms; while (ms - s < n); }
static void work(void) { delay_ms(20); }    /* the other work of the main loop */
static volatile uint8_t buf[64];
static volatile uint32_t head, tail;              /* head: written by the interrupt only, tail: by the main loop only */
static void put_rx(uint8_t c) { uint32_t n = (head + 1) & 63; if (n != tail) { buf[head] = c; head = n; } }   /* full: drop it */
void USART1_IRQHandler(void) { if (USART1->SR & (1u << 5)) put_rx((uint8_t)USART1->DR); }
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
    USART1->CR1 |= 1u << 5;                      /* RXNEIE */
    NVIC_EnableIRQ(USART1_IRQn);
    uint32_t len = 0;
    for (;;) {
        if (tail == head) continue;
        uint8_t c = buf[tail]; tail = (tail + 1) & 63;
        if (c == '\r' || c == '\n') { if (len) { uart_puts("len "); uart_num(len); uart_puts("\r\n"); len = 0; work(); } }
        else len++;
    }
}
