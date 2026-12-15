/* Reference solution (practice, Blue Pill): HC-SR04 distance meter. TRIG on PB8, ECHO on PB6 = TIM4_CH1 (5 V tolerant).
   TIM4 counts microseconds; its channel 1 captures the rising, then the falling edge of ECHO. Results on USART1, 115200 baud. */
#include <stdint.h>
#include "stm32f1.h"

static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }

static void uart_init(void) {
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_USART1EN;
    gpio_cfg(GPIOA, 9, GPIO_AF_PP_2MHZ);
    USART1->BRR = 69;
    USART1->CR1 = (1u << 13) | (1u << 3) | (1u << 2);
}
static void uart_putc(char c) { while (!(USART1->SR & 0x80)); USART1->DR = c; }
static void uart_puts(const char *s) { while (*s) uart_putc(*s++); }
static void uart_num(uint32_t v) { char b[11]; int i = 0; do { b[i++] = '0' + v % 10; v /= 10; } while (v); while (i) uart_putc(b[--i]); }

static volatile uint16_t t_rise, width;
static volatile uint32_t done;
void TIM4_IRQHandler(void) {
    uint16_t c = TIM4->CCR1;                     /* reading CCR1 clears CC1IF */
    if (!(TIM4->CCER & (1u << 1))) { t_rise = c; TIM4->CCER |= 1u << 1; }          /* rising edge: falling next */
    else { width = (uint16_t)(c - t_rise); TIM4->CCER &= ~(1u << 1); done = 1; }    /* falling edge: the width */
}

int main(void) {
    SysTick->LOAD = 8000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;   /* 1 ms */
    uart_init();
    RCC->APB2ENR |= RCC_APB2ENR_IOPBEN;
    RCC->APB1ENR |= RCC_APB1ENR_TIM4EN;
    GPIOB->BRR = 1u << 8; gpio_cfg(GPIOB, 8, GPIO_OUT_PP_2MHZ);     /* TRIG low */
    TIM4->PSC = 8 - 1; TIM4->ARR = 0xFFFF; TIM4->EGR = 1u;           /* 1 count per microsecond */
    TIM4->CCMR1 = 1u;                            /* CC1S = 01: channel 1 is an input from TI1 (PB6) */
    TIM4->CCER = 1u << 0;                        /* CC1E, rising edge */
    TIM4->SR = 0;
    TIM4->DIER = 1u << 1;                        /* CC1IE */
    NVIC_EnableIRQ(TIM4_IRQn);
    TIM4->CR1 = 1u;
    uart_puts("distance meter\r\n");

    uint32_t next = 0;
    for (;;) {
        while ((int32_t)(ms - next) < 0) { }     /* the next 100 ms mark */
        next += 100;
        done = 0;
        TIM4->CCER &= ~(1u << 1);                /* rising edge first */
        GPIOB->BSRR = 1u << 8;
        uint16_t t = TIM4->CNT; while ((uint16_t)(TIM4->CNT - t) < 12) { }   /* 12 us */
        GPIOB->BRR = 1u << 8;
        uint32_t t0 = ms;
        while (!done && ms - t0 < 60) { }        /* the longest echo is about 38 ms */
        if (!done) uart_puts("no echo\r\n");
        else if (width > 400 * 58) uart_puts("out of range\r\n");
        else { uart_puts("distance "); uart_num((width + 29u) / 58u); uart_puts(" cm\r\n"); }
    }
}
