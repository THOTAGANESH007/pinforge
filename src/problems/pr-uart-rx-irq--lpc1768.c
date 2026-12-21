#include <stdint.h>
#include "lpc17xx.h"

/* Reference solution (practice): receive in the UART0 interrupt into a ring buffer; answer each line with its length. */
static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }
static inline void delay_ms(uint32_t n) { uint32_t s = ms; while (ms - s < n); }
static void work(void) { delay_ms(20); }    /* the other work of the main loop */
static volatile uint8_t buf[64];
static volatile uint32_t head, tail;              /* head: written by the interrupt only, tail: by the main loop only */
static void put_rx(uint8_t c) { uint32_t n = (head + 1) & 63; if (n != tail) { buf[head] = c; head = n; } }   /* full: drop it */
void UART0_IRQHandler(void) { while (LPC_UART0->LSR & 1u) put_rx(LPC_UART0->RBR); }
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
    LPC_UART0->IER = 1u;                         /* receive data available */
    NVIC_EnableIRQ(UART0_IRQn);
    uint32_t len = 0;
    for (;;) {
        if (tail == head) continue;
        uint8_t c = buf[tail]; tail = (tail + 1) & 63;
        if (c == '\r' || c == '\n') { if (len) { uart_puts("len "); uart_num(len); uart_puts("\r\n"); len = 0; work(); } }
        else len++;
    }
}
