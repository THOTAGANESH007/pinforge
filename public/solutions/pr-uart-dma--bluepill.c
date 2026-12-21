#include <stdint.h>
#include "stm32f1.h"

/* Reference solution (practice): send MSG by DMA (DMA1 channel 4 = USART1_TX) while the LED toggles every 1 ms. */
static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }
static inline void delay_ms(uint32_t n) { uint32_t s = ms; while (ms - s < n); }
static const char MSG[] = "DMA moves these bytes to the UART while the CPU blinks the LED.\r\n";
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
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_AFIOEN;
    gpio_cfg(GPIOA, 5, GPIO_OUT_PP_2MHZ);
    RCC->AHBENR |= RCC_AHBENR_DMA1EN;
    USART1->CR3 |= 1u << 7;                      /* DMAT: the USART asks the DMA for bytes */
    DMA1_Channel4->CPAR = (uint32_t)&USART1->DR;
    DMA1_Channel4->CMAR = (uint32_t)MSG;
    DMA1_Channel4->CNDTR = sizeof MSG - 1;
    DMA1_Channel4->CCR = (1u << 7) | (1u << 4) | 1u;   /* MINC, memory to peripheral, enable */
    uint32_t until = ms + 100, last = ms;
    while (ms < until) { if (ms != last) { last = ms; GPIOA->ODR ^= 1u << 5; } }   /* the CPU is free: blink every 1 ms */
    while (!(DMA1->ISR & (1u << 13))) { }       /* TCIF4 */
    uart_puts("done\r\n");
    for (;;);
}
