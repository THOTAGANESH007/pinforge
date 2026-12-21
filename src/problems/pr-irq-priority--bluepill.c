#include <stdint.h>
#include "stm32f1.h"

/* Reference solution (practice): SysTick (priority 0) keeps the LED rhythm while the button's handler (priority 2) runs a 50 ms job. */
static volatile uint32_t ms, jobs;
void SysTick_Handler(void) { ms++; if (ms % 100 == 0) GPIOA->ODR ^= 1u << 5; }
static void work_50ms(void) { for (volatile uint32_t i = 0; i < 40000; i++) { } }   /* about 50 ms; it does not use ms */
void EXTI0_IRQHandler(void) {
    EXTI->PR = 1u << 0;
    work_50ms();
    jobs++;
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
    AFIO->EXTICR[0] &= ~0xFu;                    /* EXTI line 0 from port A */
    EXTI->FTSR |= 1u << 0;                       /* falling edge */
    EXTI->IMR |= 1u << 0;
    NVIC_EnableIRQ(EXTI0_IRQn);
    NVIC_SetPriority(SysTick_IRQn, 0);           /* most urgent */
    NVIC_SetPriority(EXTI0_IRQn, 2);
    int sent = 0;
    for (;;) {
        if (!sent && ms >= 1000) { sent = 1; uart_puts("jobs = "); uart_num(jobs); uart_puts("\r\n"); }
    }
}
