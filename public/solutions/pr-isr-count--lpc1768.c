#include <stdint.h>
#include "lpc17xx.h"

/* Reference solution (practice): count the presses on P2.11 in EINT1 and print the count every 500 ms. */
static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }
static inline void delay_ms(uint32_t n) { uint32_t s = ms; while (ms - s < n); }
static volatile uint32_t presses;
void EINT1_IRQHandler(void) { LPC_SC->EXTINT = 1u << 1; presses++; }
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
    LPC_PINCON->PINSEL4 = (LPC_PINCON->PINSEL4 & ~(3u << 22)) | (1u << 22);   /* P2.11 = EINT1; its pull-up is on after reset */
    LPC_SC->EXTMODE |= 1u << 1;                  /* edge */
    LPC_SC->EXTPOLAR &= ~(1u << 1);              /* falling */
    LPC_SC->EXTINT = 1u << 1;
    NVIC_EnableIRQ(EINT1_IRQn);
    uint32_t next = 500;
    for (;;) {
        if (ms >= next) { next += 500; uart_puts("presses = "); uart_num(presses); uart_puts("\r\n"); }
    }
}
