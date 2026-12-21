#include <stdint.h>
#include "lpc17xx.h"

/* Reference solution (practice): a Modbus RTU slave at 0x11: function 03 on four holding registers; a frame ends after 5 ms of silence. */
static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }
static inline void delay_ms(uint32_t n) { uint32_t s = ms; while (ms - s < n); }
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
static int uart_getc(void) { return (LPC_UART0->LSR & 1u) ? (int)LPC_UART0->RBR : -1; }
static const uint16_t regs[4] = {1234, 2018, 560, 7};
static uint16_t crc16(const uint8_t *p, int n) {
    uint16_t c = 0xFFFF;
    while (n--) { c ^= *p++; for (int i = 0; i < 8; i++) c = (c & 1) ? (c >> 1) ^ 0xA001 : c >> 1; }
    return c;
}
static void send_frame(uint8_t *f, int n) {      /* adds the CRC, low byte first */
    uint16_t c = crc16(f, n); f[n] = c & 0xFF; f[n + 1] = c >> 8;
    for (int i = 0; i < n + 2; i++) uart_putc((char)f[i]);
}
static void frame(const uint8_t *q, int n) {
    if (n < 4 || crc16(q, n - 2) != (uint16_t)(q[n - 2] | (q[n - 1] << 8))) return;   /* broken: stay silent */
    if (q[0] != 0x11) return;                                                         /* not for us */
    uint8_t r[16];
    if (q[1] != 3 || n != 8) { r[0] = 0x11; r[1] = q[1] | 0x80; r[2] = 1; send_frame(r, 3); return; }   /* 01: function not supported */
    uint16_t start = (q[2] << 8) | q[3], count = (q[4] << 8) | q[5];
    if (count == 0 || count > 4 || start + count > 4) { r[0] = 0x11; r[1] = 0x83; r[2] = 2; send_frame(r, 3); return; }   /* 02: bad address */
    r[0] = 0x11; r[1] = 3; r[2] = count * 2;
    for (int i = 0; i < count; i++) { r[3 + 2 * i] = regs[start + i] >> 8; r[4 + 2 * i] = regs[start + i] & 0xFF; }
    send_frame(r, 3 + 2 * count);
}

int main(void) {
    SysTick->LOAD = 4000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;   /* 1 ms */
    uart_init();
    uint8_t q[32];
    int n = 0;
    uint32_t last = 0;
    for (;;) {
        int c = uart_getc();
        if (c >= 0) { if (n < 32) q[n++] = (uint8_t)c; last = ms; }
        else if (n && ms - last >= 5) { frame(q, n); n = 0; }
    }
}
