#include <stdint.h>
#include "stm32f1.h"

/* Reference solution (practice): a hex dump of the first 16 bytes of the flash (0x08000000). */
static void uart_init(void) {
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_USART1EN;
    gpio_cfg(GPIOA, 9, GPIO_AF_PP_2MHZ);         /* TX; RX (PA10) is a floating input after reset */
    USART1->BRR = 69;                            /* 8 MHz / 115200 */
    USART1->CR1 = (1u << 13) | (1u << 3) | (1u << 2);   /* UE, TE, RE */
}
static void uart_putc(char c) { while (!(USART1->SR & 0x80)); USART1->DR = c; }
static inline void uart_puts(const char *s) { while (*s) uart_putc(*s++); }
static inline void uart_num(uint32_t v) { char b[11]; int i = 0; do { b[i++] = '0' + v % 10; v /= 10; } while (v); while (i) uart_putc(b[--i]); }

static void hex2(uint8_t v) { uart_putc("0123456789ABCDEF"[v >> 4]); uart_putc("0123456789ABCDEF"[v & 15]); }

int main(void) {
    uart_init();
    const uint8_t *p = (const uint8_t *)0x08000000u;
    uint32_t a = (uint32_t)p;
    for (int i = 7; i >= 0; i--) uart_putc("0123456789ABCDEF"[(a >> (4 * i)) & 15]);
    uart_putc(':');
    for (int i = 0; i < 16; i++) { uart_putc(' '); hex2(p[i]); }
    uart_puts("\r\n");
    for (;;);
}
