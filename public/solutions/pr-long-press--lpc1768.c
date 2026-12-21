#include <stdint.h>
#include "lpc17xx.h"

/* Reference solution (practice): a short press toggles the LED at the release; a press held 1 s sends "long press" at once. */
static volatile uint32_t ms;
static volatile int long_flag;
/* every 1 ms: debounce (a new level counts after 20 ms), then UP / DOWN / LONG */
void SysTick_Handler(void) {
    static int stable = 1, cnt = 0, is_long = 0;
    static uint32_t held = 0;
    ms++;
    int raw = (LPC_GPIO2->FIOPIN & (1u << 11)) ? 1 : 0;
    if (raw != stable) {
        if (++cnt >= 20) {
            stable = raw; cnt = 0;
            if (!stable) { held = 20; is_long = 0; }          /* pressed (20 ms ago) */
            else if (!is_long) LPC_GPIO1->FIOPIN ^= 1u << 18;                          /* released after a short press */
        }
    } else cnt = 0;
    if (!stable && !is_long && ++held >= 1000) { is_long = 1; long_flag = 1; }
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
    uart_init();
    SysTick->LOAD = 4000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;   /* 1 ms */
    LPC_GPIO1->FIODIR |= 1u << 18;
    /* P2.11: a GPIO input with its pull-up after reset */
    for (;;) {
        if (long_flag) { long_flag = 0; uart_puts("long press\r\n"); }
    }
}
