#include <stdint.h>
#include "lpc17xx.h"

/* Reference solution (practice): send MSG by GPDMA (channel 0, UART0 TX = peripheral 8) while the LED toggles every 1 ms. */
static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }
static inline void delay_ms(uint32_t n) { uint32_t s = ms; while (ms - s < n); }
static const char MSG[] = "DMA moves these bytes to the UART while the CPU blinks the LED.\r\n";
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
    LPC_GPIO1->FIODIR |= 1u << 18;
    LPC_UART0->FCR = 0x0F;                       /* FIFOs on, DMA mode */
    LPC_SC->PCONP |= PCONP_PCGPDMA;
    LPC_GPDMA->DMACConfig = 1u;
    LPC_GPDMA->DMACIntTCClear = 1u; LPC_GPDMA->DMACIntErrClr = 1u;
    LPC_GPDMACH0->DMACCSrcAddr = (uint32_t)MSG;
    LPC_GPDMACH0->DMACCDestAddr = (uint32_t)&LPC_UART0->THR;
    LPC_GPDMACH0->DMACCLLI = 0;
    LPC_GPDMACH0->DMACCControl = (sizeof MSG - 1) | (1u << 26) | (1u << 31);   /* bytes, bursts of 1, source increment, terminal count flag */
    LPC_GPDMACH0->DMACCConfig = 1u | (8u << 6) | (1u << 11);       /* enable, to UART0 TX, memory to peripheral */
    uint32_t until = ms + 100, last = ms;
    while (ms < until) { if (ms != last) { last = ms; LPC_GPIO1->FIOPIN ^= 1u << 18; } }   /* the CPU is free: blink every 1 ms */
    while (!(LPC_GPDMA->DMACRawIntTCStat & 1u)) { }
    uart_puts("done\r\n");
    for (;;);
}
