#include <stdint.h>
#include "lpc17xx.h"

/* Reference solution (practice): read P1.31 (AD0.5), P0.23 (AD0.0), P0.24 (AD0.1) every 250 ms. */
static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }
static inline void delay_ms(uint32_t n) { uint32_t s = ms; while (ms - s < n); }
static uint32_t adc_ch(uint32_t ch) { LPC_ADC->ADCR = (1u << ch) | ADCR_PDN | ADCR_START_NOW; uint32_t g; while (!((g = LPC_ADC->ADGDR) & (1u << 31))); return (g >> 4) & 0xFFF; }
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
    LPC_SC->PCONP |= PCONP_PCADC;
    LPC_PINCON->PINSEL3 |= 3u << 30;                                                 /* P1.31 = AD0.5 */
    LPC_PINCON->PINSEL1 = (LPC_PINCON->PINSEL1 & ~(0xFu << 14)) | (1u << 14) | (1u << 16);   /* P0.23 = AD0.0, P0.24 = AD0.1 */
    LPC_ADC->ADCR = ADCR_PDN;
    uint32_t next = 250;
    for (;;) {
        if (ms >= next) {
            next += 250;
            uart_puts("a = "); uart_num(adc_ch(5)); uart_puts(", b = "); uart_num(adc_ch(0)); uart_puts(", c = "); uart_num(adc_ch(1)); uart_puts("\r\n");
        }
    }
}
