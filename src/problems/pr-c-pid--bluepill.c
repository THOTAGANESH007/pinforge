#include <stdint.h>
#include "stm32f1.h"

/* One step of a PID controller in integers: gains in 1/256, the output limited to 0-1000, the integral limited (anti-windup).
   The judge sends one test per line on USART1 (PA9 TX, PA10 RX), 115200 baud; main() reads it, calls the code and sends the answer back.
   Reference solution (practice). */
static void uart_init(void) {
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_USART1EN;
    gpio_cfg(GPIOA, 9, GPIO_AF_PP_2MHZ);
    USART1->BRR = 69; USART1->CR1 = (1u << 13) | (1u << 3) | (1u << 2);
}
static void uart_putc(char c) { while (!(USART1->SR & 0x80)); USART1->DR = c; }
static char uart_getc(void) { while (!(USART1->SR & 0x20)); return (char)USART1->DR; }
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
struct pid { int32_t kp, ki, kd;                  /* gains x 256 */
             int32_t imax;                         /* the integral stays within -imax ... +imax */
             int32_t integ, prev_e; };

/* ======================= your code ======================= */
int32_t pid_step(struct pid *c, int32_t sp, int32_t pv) {
    int32_t e = sp - pv;
    c->integ += e;
    if (c->integ > c->imax) c->integ = c->imax;   /* anti-windup */
    if (c->integ < -c->imax) c->integ = -c->imax;
    int32_t d = e - c->prev_e; c->prev_e = e;
    int32_t u = (c->kp * e + c->ki * c->integ + c->kd * d) / 256;
    if (u < 0) u = 0;
    if (u > 1000) u = 1000;
    return u;
}
/* ========================================================== */

int main(void) {
    uart_init();
    char ln[96];
    for (;;) {
        read_line(ln, sizeof ln);
        const char *p = ln; (void)p;
        struct pid c; c.kp = (int32_t)num(&p); c.ki = (int32_t)num(&p); c.kd = (int32_t)num(&p); c.imax = (int32_t)num(&p); c.integ = 0; c.prev_e = 0;
        int32_t sp = (int32_t)num(&p); int first = 1;
        while (*p) { while (*p == ' ') p++; if (!*p) break; int32_t pv = (int32_t)num(&p); if (!first) uart_putc(' '); first = 0; put_i(pid_step(&c, sp, pv)); }
        put_s("\r\n");
    }
}
