#include <stdint.h>
#include "lpc17xx.h"

/* Reference solution (practice): a time-triggered scheduler: a table of tasks with their periods. */
static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }
static inline void delay_ms(uint32_t n) { uint32_t s = ms; while (ms - s < n); }
static uint32_t up;
static inline void uart_puts(const char *s);
static inline void uart_num(uint32_t v);
static void t1(void) { LPC_GPIO1->FIOPIN ^= 1u << 18; }
static void t2(void) { LPC_GPIO1->FIOPIN ^= 1u << 20; }
static void t3(void) { LPC_GPIO1->FIOPIN ^= 1u << 21; }
static void t4(void) { up++; uart_puts("uptime "); uart_num(up); uart_puts(" s\r\n"); }
struct task { uint32_t period, last; void (*run)(void); };
static struct task tasks[4] = { {50, 0, t1}, {120, 0, t2}, {300, 0, t3}, {1000, 0, t4} };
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
    LPC_GPIO1->FIODIR |= (1u << 18) | (1u << 20) | (1u << 21);
    for (;;) {
        uint32_t now = ms;                       /* one time for the whole pass */
        for (int i = 0; i < 4; i++) {
            if (now - tasks[i].last >= tasks[i].period) { tasks[i].last += tasks[i].period; tasks[i].run(); }
        }
    }
}
