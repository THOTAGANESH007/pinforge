#include <stdint.h>
#include "lpc17xx.h"

/* Reference solution (practice): a stopwatch: press to start, press to stop and send the time. */
static volatile uint32_t ms, press_at;
static volatile int pressed;
/* every 1 ms: a press is the first low reading after the button has been up for 20 ms (the bounces do not count) */
void SysTick_Handler(void) {
    static uint32_t up = 100;
    ms++;
    if ((LPC_GPIO2->FIOPIN & (1u << 11))) up++;
    else { if (up >= 20) { press_at = ms; pressed = 1; } up = 0; }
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
    /* P2.11: a GPIO input with its pull-up after reset */
    int running = 0;
    uint32_t start = 0;
    for (;;) {
        if (pressed) {
            pressed = 0;
            if (!running) { start = press_at; running = 1; }
            else { running = 0; uart_puts("time = "); uart_num(press_at - start); uart_puts(" ms\r\n"); }
        }
    }
}
