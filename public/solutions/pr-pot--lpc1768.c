#include <stdint.h>
#include "lpc17xx.h"

/* Reference solution (practice): read the pot on P1.31 (AD0.5) every 200 ms and print "pot = n". */
static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }
static void delay_ms(uint32_t n) { uint32_t s = ms; while (ms - s < n); }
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
    SysTick->LOAD = 4000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;   /* 1 ms */
    uart_init();
    LPC_SC->PCONP |= 1u << 12;                                                  /* ADC power */
    LPC_PINCON->PINSEL3 |= 3u << 30;                                            /* P1.31 = AD0.5 */
    LPC_PINCON->PINMODE3 = (LPC_PINCON->PINMODE3 & ~(3u << 30)) | (2u << 30);   /* no pull resistor */
    LPC_ADC->ADCR = (1u << 5) | ADCR_PDN;                                       /* channel 5, CLKDIV 0: 1 MHz */
    uint32_t next = 200;
    for (;;) {
        if (ms >= next) {
            next += 200;
            LPC_ADC->ADCR |= ADCR_START_NOW;
            uint32_t g;
            while (!((g = LPC_ADC->ADGDR) & (1u << 31)));
            uart_puts("pot = "); uart_num((g >> 4) & 0xFFF); uart_puts("\r\n");
        }
    }
}
