#include <stdint.h>
#include "stm32f1.h"

/* Reference solution (practice): the frequency on PA0 from TIM2 input capture (CH1), every 250 ms. */
static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }
static inline void delay_ms(uint32_t n) { uint32_t s = ms; while (ms - s < n); }
static volatile uint32_t period;
void TIM2_IRQHandler(void) {
    static uint16_t last;
    if (TIM2->SR & (1u << 1)) {
        uint16_t c = TIM2->CCR1;                 /* reading CCR1 clears CC1IF */
        period = (uint16_t)(c - last);           /* 16-bit difference: right across the wrap */
        last = c;
    }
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
    RCC->APB1ENR |= RCC_APB1ENR_TIM2EN;          /* PA0 stays a floating input: TIM2_CH1 */
    TIM2->PSC = 8 - 1;                           /* 1 MHz */
    TIM2->ARR = 0xFFFF;
    TIM2->CCMR1 = 1u;                            /* CC1S = 01: CH1 captures TI1 */
    TIM2->CCER = 1u;                             /* CC1E, rising edge */
    TIM2->DIER = 1u << 1;                        /* CC1IE */
    TIM2->EGR = 1u; TIM2->SR = 0;
    TIM2->CR1 = 1u;
    NVIC_EnableIRQ(TIM2_IRQn);
    uint32_t next = 250;
    for (;;) {
        if (ms >= next) {
            next += 250;
            uint32_t p = period;
            uart_puts("f = "); uart_num(p ? (1000000u + p / 2) / p : 0); uart_puts(" Hz\r\n");
        }
    }
}
