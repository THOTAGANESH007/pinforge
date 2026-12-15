#include <stdint.h>
#include "lpc17xx.h"

/* Reference solution (practice): a millisecond clock with SysTick; LED every 500 ms, "ms = n" every second. */
static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }
static void uart_init(void) {
    LPC_PINCON->PINSEL0 = (LPC_PINCON->PINSEL0 & ~(0xFu << 4)) | (1u << 4) | (1u << 6);   /* P0.2 TXD0, P0.3 RXD0 */
    LPC_UART0->LCR = 0x83;                       /* 8N1, divisor latch open */
    LPC_UART0->DLL = 6; LPC_UART0->DLM = 0;
    LPC_UART0->FDR = (12u << 4) | 1u;            /* 1 MHz / (16 x 6 x 13/12) = 9615 baud */
    LPC_UART0->LCR = 0x03;                       /* close the latch */
    LPC_UART0->FCR = 7;                          /* FIFOs on */
}
static void uart_putc(char c) { while (!(LPC_UART0->LSR & 0x20)); LPC_UART0->THR = c; }
static void uart_puts(const char *s) { while (*s) uart_putc(*s++); }
static void uart_num(uint32_t v) { char b[11]; int i = 0; do { b[i++] = '0' + v % 10; v /= 10; } while (v); while (i) uart_putc(b[--i]); }

int main(void) {
    uart_init();
    SysTick->LOAD = 4000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;   /* processor clock, interrupt, enable */
    LPC_GPIO1->FIODIR |= 1u << 18;
    uint32_t led_at = 500, print_at = 1000;
    for (;;) {
        uint32_t now = ms;                       /* read the clock once per pass */
        if (now >= led_at) { led_at += 500; LPC_GPIO1->FIOPIN ^= 1u << 18; }
        if (now >= print_at) { uart_puts("ms = "); uart_num(print_at); uart_puts("\r\n"); print_at += 1000; }
    }
}
