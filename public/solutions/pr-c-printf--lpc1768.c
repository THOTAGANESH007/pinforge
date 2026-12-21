#include <stdint.h>
#include "lpc17xx.h"

/* A small sprintf: %d %u %x %X %c %% and a zero-padded width, without the C library.
   The judge sends one test per line on UART0 (P0.2 TX, P0.3 RX), 9600 baud; main() reads it, calls the code and sends the answer back.
   Reference solution (practice). */
static void uart_init(void) {
    LPC_PINCON->PINSEL0 = (LPC_PINCON->PINSEL0 & ~(0xFu << 4)) | (1u << 4) | (1u << 6);   /* P0.2 TXD0, P0.3 RXD0 */
    LPC_UART0->LCR = 0x83; LPC_UART0->DLL = 6; LPC_UART0->DLM = 0; LPC_UART0->FDR = (12u << 4) | 1u; LPC_UART0->LCR = 0x03; LPC_UART0->FCR = 7;
}
static void uart_putc(char c) { while (!(LPC_UART0->LSR & 0x20)); LPC_UART0->THR = c; }
static char uart_getc(void) { while (!(LPC_UART0->LSR & 0x01)); return (char)LPC_UART0->RBR; }
static inline void put_s(const char *s) { while (*s) uart_putc(*s++); }
static inline void put_u(uint32_t v) { char b[11]; int i = 0; do { b[i++] = (char)('0' + v % 10); v /= 10; } while (v); while (i) uart_putc(b[--i]); }
static inline void put_i(int32_t v) { if (v < 0) { uart_putc('-'); put_u(0u - (uint32_t)v); } else put_u((uint32_t)v); }
static inline void put_x(uint32_t v, int digits) { put_s("0x"); for (int i = digits - 1; i >= 0; i--) uart_putc("0123456789ABCDEF"[(v >> (4 * i)) & 15]); }
static inline void read_line(char *s, int max) {         /* one line, without its \r / \n; empty lines are skipped */
    int n = 0;
    for (;;) { char c = uart_getc(); if (c == '\r' || c == '\n') { if (n) break; continue; } if (n < max - 1) s[n++] = c; }
    s[n] = 0;
}
static inline uint32_t num(const char **p) {             /* the next number on the line: decimal, -decimal or 0x hex */
    const char *s = *p; while (*s == ' ') s++;
    int neg = 0; if (*s == '-') { neg = 1; s++; }
    uint32_t v = 0;
    if (s[0] == '0' && (s[1] == 'x' || s[1] == 'X')) { s += 2; for (;;) { char c = *s; int d = c >= '0' && c <= '9' ? c - '0' : c >= 'a' && c <= 'f' ? c - 'a' + 10 : c >= 'A' && c <= 'F' ? c - 'A' + 10 : -1; if (d < 0) break; v = v * 16 + (uint32_t)d; s++; } }
    else while (*s >= '0' && *s <= '9') v = v * 10 + (uint32_t)(*s++ - '0');
    *p = s; return neg ? 0u - v : v;
}

/* ======================= your code ======================= */
int mini_sprintf(char *out, const char *fmt, int32_t a, int32_t b) {
    int32_t args[2] = { a, b }; int ai = 0, n = 0;
    while (*fmt) {
        if (*fmt != '%') { out[n++] = *fmt++; continue; }
        fmt++;
        if (*fmt == '%') { out[n++] = '%'; fmt++; continue; }
        char pad = ' '; int w = 0;
        if (*fmt == '0') { pad = '0'; fmt++; }
        while (*fmt >= '0' && *fmt <= '9') w = w * 10 + (*fmt++ - '0');
        char c = *fmt++; int32_t v = ai < 2 ? args[ai++] : 0;
        if (c == 'c') { out[n++] = (char)v; continue; }
        char d[12]; int k = 0, neg = 0; uint32_t u = (uint32_t)v;
        if (c == 'd' && v < 0) { neg = 1; u = 0u - u; }
        uint32_t base = (c == 'x' || c == 'X') ? 16 : 10;
        const char *dig = c == 'X' ? "0123456789ABCDEF" : "0123456789abcdef";
        do { d[k++] = dig[u % base]; u /= base; } while (u);
        int len = k + neg;
        if (neg && pad == '0') out[n++] = '-';
        for (; len < w; len++) out[n++] = pad;
        if (neg && pad != '0') out[n++] = '-';
        while (k) out[n++] = d[--k];
    }
    out[n] = 0;
    return n;
}
/* ========================================================== */

int main(void) {
    uart_init();
    char ln[96];
    for (;;) {
        read_line(ln, sizeof ln);
        const char *p = ln; (void)p;
        char f[48]; int k = 0; while (*p && *p != '|' && k < 47) f[k++] = *p++; f[k] = 0;
        if (*p == '|') p++;
        int32_t a = (int32_t)num(&p);
        if (*p == '|') p++;
        int32_t b = (int32_t)num(&p);
        char o[80]; mini_sprintf(o, f, a, b); put_s(o);
        put_s("\r\n");
    }
}
