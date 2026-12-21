#include <stdint.h>
#include "lpc17xx.h"

/* Reference solution (practice): a hex dump of the first 16 bytes of the flash (0x00000000).
   The address is 0: GCC treats a pointer that is 0 as NULL, so it is kept in a volatile pointer that is read at run time.  */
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

static void hex2(uint8_t v) { uart_putc("0123456789ABCDEF"[v >> 4]); uart_putc("0123456789ABCDEF"[v & 15]); }

int main(void) {
    uart_init();
    static const uint8_t *volatile flash = (const uint8_t *)0;
    const uint8_t *p = flash;
    uint32_t a = (uint32_t)p;
    for (int i = 7; i >= 0; i--) uart_putc("0123456789ABCDEF"[(a >> (4 * i)) & 15]);
    uart_putc(':');
    for (int i = 0; i < 16; i++) { uart_putc(' '); hex2(p[i]); }
    uart_puts("\r\n");
    for (;;);
}
