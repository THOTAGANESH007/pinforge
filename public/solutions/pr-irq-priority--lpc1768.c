#include <stdint.h>
#include "lpc17xx.h"

/* Reference solution (practice): SysTick (priority 0) keeps the LED rhythm while the button's handler (priority 2) runs a 50 ms job. */
static volatile uint32_t ms, jobs;
void SysTick_Handler(void) { ms++; if (ms % 100 == 0) LPC_GPIO1->FIOPIN ^= 1u << 18; }
static void work_50ms(void) { for (volatile uint32_t i = 0; i < 22000; i++) { } }   /* about 50 ms; it does not use ms */
void EINT1_IRQHandler(void) {
    LPC_SC->EXTINT = 1u << 1;
    work_50ms();
    jobs++;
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
    LPC_PINCON->PINSEL4 = (LPC_PINCON->PINSEL4 & ~(3u << 22)) | (1u << 22);   /* P2.11 = EINT1 */
    LPC_SC->EXTMODE |= 1u << 1;                  /* edge */
    LPC_SC->EXTPOLAR &= ~(1u << 1);              /* falling */
    LPC_SC->EXTINT = 1u << 1;
    NVIC_EnableIRQ(EINT1_IRQn);
    NVIC_SetPriority(SysTick_IRQn, 0);           /* most urgent */
    NVIC_SetPriority(EINT1_IRQn, 2);
    int sent = 0;
    for (;;) {
        if (!sent && ms >= 1000) { sent = 1; uart_puts("jobs = "); uart_num(jobs); uart_puts("\r\n"); }
    }
}
