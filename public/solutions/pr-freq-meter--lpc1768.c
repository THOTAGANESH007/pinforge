#include <stdint.h>
#include "lpc17xx.h"

/* Reference solution (practice): the frequency on P1.26 from Timer 0 capture (CAP0.0), every 250 ms. */
static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }
static inline void delay_ms(uint32_t n) { uint32_t s = ms; while (ms - s < n); }
static volatile uint32_t period;
void TIMER0_IRQHandler(void) {
    static uint32_t last;
    if (LPC_TIM0->IR & 0x10u) {
        LPC_TIM0->IR = 0x10u;
        uint32_t c = LPC_TIM0->CR0;
        period = c - last;
        last = c;
    }
}
static void uart_init(void) {
    LPC_PINCON->PINSEL0 = (LPC_PINCON->PINSEL0 & ~(0xFu << 4)) | (1u << 4) | (1u << 6);   /* P0.2 TXD0, P0.3 RXD0 */
    LPC_UART0->LCR = 0x83;                       /* 8N1, divisor latch open */
    LPC_UART0->DLL = 6; LPC_UART0->DLM = 0;
    LPC_UART0->FDR = (12u << 4) | 1u;            /* 1 MHz / (16 x 6 x 13/12) = 9615 baud */
    LPC_UART0->LCR = 0x03;                       /* close the latch */
    LPC_UART0->FCR = 7;                          /* FIFOs on */
}
static void uart_putc(char c) { while (!(LPC_UART0->LSR & 0x20)); LPC_UART0->THR = c; }
static inline void uart_puts(const char *s) { while (*s) uart_putc(*s++); }
static inline void uart_num(uint32_t v) { char b[11]; int i = 0; do { b[i++] = '0' + v % 10; v /= 10; } while (v); while (i) uart_putc(b[--i]); }

int main(void) {
    SysTick->LOAD = 4000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;   /* 1 ms */
    uart_init();
    LPC_PINCON->PINSEL3 |= 3u << 20;             /* P1.26 = CAP0.0 */
    LPC_TIM0->PR = 0;                            /* TC counts PCLK: 1 MHz */
    LPC_TIM0->CCR = 5u;                          /* capture on rising edges into CR0, with an interrupt */
    LPC_TIM0->TCR = 1u;
    NVIC_EnableIRQ(TIMER0_IRQn);
    uint32_t next = 250;
    for (;;) {
        if (ms >= next) {
            next += 250;
            uint32_t p = period;
            uart_puts("f = "); uart_num(p ? (1000000u + p / 2) / p : 0); uart_puts(" Hz\r\n");
        }
    }
}
