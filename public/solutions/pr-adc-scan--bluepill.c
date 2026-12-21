#include <stdint.h>
#include "stm32f1.h"

/* Reference solution (practice): read PA1, PA2, PA3 (ADC1 channels 1-3) every 250 ms. */
static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }
static inline void delay_ms(uint32_t n) { uint32_t s = ms; while (ms - s < n); }
static uint32_t adc_ch(uint32_t ch) { ADC1->SQR3 = ch; ADC1->CR2 |= 1u; while (!(ADC1->SR & (1u << 1))); return ADC1->DR & 0xFFF; }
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
    RCC->APB2ENR |= RCC_APB2ENR_ADC1EN;
    gpio_cfg(GPIOA, 1, GPIO_ANALOG); gpio_cfg(GPIOA, 2, GPIO_ANALOG); gpio_cfg(GPIOA, 3, GPIO_ANALOG);
    ADC1->CR2 = 1u;
    delay_ms(1);
    ADC1->CR2 |= 1u << 3; while (ADC1->CR2 & (1u << 3));
    ADC1->CR2 |= 1u << 2; while (ADC1->CR2 & (1u << 2));
    ADC1->SMPR2 = (7u << 3) | (7u << 6) | (7u << 9);   /* channels 1-3: 239.5 cycles */
    uint32_t next = 250;
    for (;;) {
        if (ms >= next) {
            next += 250;
            uart_puts("a = "); uart_num(adc_ch(1)); uart_puts(", b = "); uart_num(adc_ch(2)); uart_puts(", c = "); uart_num(adc_ch(3)); uart_puts("\r\n");
        }
    }
}
