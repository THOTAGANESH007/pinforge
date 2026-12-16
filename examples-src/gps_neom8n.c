/* GPS: a NEO-M8N module sends NMEA sentences once a second at 9600 baud. USART2 (RX on PA3) takes each character in an interrupt and
   collects whole lines; the program checks each line's checksum (XOR of the characters between $ and *) and reads two sentences:
     $GNRMC  time, status (A = valid fix, V = no fix), latitude, longitude, speed in knots, course, date
     $GNGGA  time, latitude, longitude, fix quality (0 = none), satellites used, horizontal dilution, height above sea level
   It prints the position once a second on USART1 (PA9, 115200 baud). Latitude comes as ddmm.mmmmm and longitude as dddmm.mmmmm,
   degrees and minutes: degrees = dd + mm.mmmmm / 60 (worked out in whole numbers here, no floating point).
   After power-up the module needs a moment to find the satellites (1 s from a hot start, about 26 s cold): until then it sends empty sentences.
   Set the position, height, speed, satellites and start type in the module's inspector; indoors it never gets a fix.
   Wiring: GPS TX -> PA3 (USART2 RX), GPS RX -> PA2 (USART2 TX), VCC -> 5V, GND -> GND. */
#include <stdint.h>
#include "stm32f1.h"

static void tx(char c) { while (!(USART1->SR & USART_SR_TXE)); USART1->DR = c; }
static void say(const char *s) { while (*s) tx(*s++); }
static void num(uint32_t v, int w) { char b[11]; int i = 0; do { b[i++] = (char)('0' + v % 10); v /= 10; } while (v || i < w); while (i) tx(b[--i]); }

/* ---- receiving: the interrupt fills one line buffer, a finished line is handed over in 'ready' ---- */
static char buf[96], ready[96];
static volatile int len, have;
void USART2_IRQHandler(void) {
    char c = (char)USART2->DR;                        /* reading DR clears RXNE */
    if (c == '$') len = 0;
    if (len < (int)sizeof buf - 1) buf[len++] = c;
    if (c == '\n' && !have) { buf[len] = 0; for (int i = 0; i <= len; i++) ready[i] = buf[i]; have = 1; len = 0; }
}

/* ---- NMEA helpers ---- */
static int hexv(char c) { return c >= '0' && c <= '9' ? c - '0' : c >= 'A' && c <= 'F' ? c - 'A' + 10 : -1; }
static int checksum_ok(const char *s) {
    if (*s++ != '$') return 0;
    uint8_t x = 0; while (*s && *s != '*') x ^= (uint8_t)*s++;
    if (*s != '*' || hexv(s[1]) < 0 || hexv(s[2]) < 0) return 0;
    return x == (hexv(s[1]) << 4 | hexv(s[2]));
}
/* field n (0 = the sentence name) copied into out */
static void field(const char *s, int n, char *out, int max) {
    while (n && *s) { if (*s == ',') n--; s++; }
    int i = 0; while (*s && *s != ',' && *s != '*' && i < max - 1) out[i++] = *s++; out[i] = 0;
}
static int is(const char *s, const char *w) { while (*w) if (*s++ != *w++) return 0; return 1; }
static uint32_t digits(const char *s, int n) { uint32_t v = 0; while (n-- && *s >= '0' && *s <= '9') v = v * 10 + (uint32_t)(*s++ - '0'); return v; }
/* ddmm.mmmmm (or dddmm.mmmmm) -> degrees x 100000 */
static uint32_t degrees(const char *s) {
    int dot = 0; while (s[dot] && s[dot] != '.') dot++;
    if (dot < 4) return 0;
    uint32_t d = digits(s, dot - 2), m = digits(s + dot - 2, 2), f = digits(s + dot + 1, 5);
    int k = 0; while (s[dot + 1 + k] >= '0' && s[dot + 1 + k] <= '9') k++; for (; k < 5; k++) f *= 10;
    return d * 100000u + (m * 100000u + f) / 60u;
}
static void deg(uint32_t v) { num(v / 100000u, 1); tx('.'); num(v % 100000u, 5); }

static char fixok, kmh[12], date[8];
static void rmc(const char *s) {
    char f[16]; field(s, 2, f, sizeof f); fixok = f[0] == 'A';
    field(s, 7, f, sizeof f);                          /* knots, e.g. 0.004 */
    uint32_t k = 0, frac = 0, d = 0; const char *p = f; while (*p >= '0' && *p <= '9') k = k * 10 + (uint32_t)(*p++ - '0');
    if (*p == '.') { p++; while (*p >= '0' && *p <= '9' && d < 3) { frac = frac * 10 + (uint32_t)(*p++ - '0'); d++; } }
    while (d++ < 3) frac *= 10;
    uint32_t t = ((k * 1000u + frac) * 1852u + 50000u) / 100000u;   /* km/h x 10: knots x 1.852, rounded */
    int i = 0; char b[12]; uint32_t w = t / 10; do { b[i++] = (char)('0' + w % 10); w /= 10; } while (w);
    int j = 0; while (i) kmh[j++] = b[--i]; kmh[j++] = '.'; kmh[j++] = (char)('0' + t % 10); kmh[j] = 0;
    field(s, 9, date, sizeof date);
}
static void gga(const char *s) {
    char t[12], la[16], ns[2], lo[16], ew[2], q[3], sat[4], alt[10];
    field(s, 1, t, sizeof t); field(s, 2, la, sizeof la); field(s, 3, ns, sizeof ns); field(s, 4, lo, sizeof lo); field(s, 5, ew, sizeof ew);
    field(s, 6, q, sizeof q); field(s, 7, sat, sizeof sat); field(s, 9, alt, sizeof alt);
    if (q[0] == '0' || q[0] == 0 || !fixok) { say("no fix yet\r\n"); return; }
    tx(t[0]); tx(t[1]); tx(':'); tx(t[2]); tx(t[3]); tx(':'); tx(t[4]); tx(t[5]); say(" UTC ");
    tx(date[0]); tx(date[1]); tx('/'); tx(date[2]); tx(date[3]); tx('/'); tx(date[4]); tx(date[5]);
    say("  "); deg(degrees(la)); tx(' '); say(ns); say(", "); deg(degrees(lo)); tx(' '); say(ew);
    say("  height "); say(alt); say(" m  "); num(digits(sat, 2), 1); say(" satellites  "); say(kmh); say(" km/h\r\n");
}

int main(void) {
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_USART1EN;
    RCC->APB1ENR |= RCC_APB1ENR_USART2EN;
    gpio_cfg(GPIOA, 9, GPIO_AF_PP_2MHZ);                /* USART1 TX: messages */
    USART1->BRR = 69; USART1->CR1 = USART_CR1_UE | USART_CR1_TE;
    gpio_cfg(GPIOA, 2, GPIO_AF_PP_2MHZ);                /* USART2 TX -> GPS RX */
    gpio_cfg(GPIOA, 3, GPIO_IN_FLOATING);               /* USART2 RX <- GPS TX */
    USART2->BRR = 833;                                  /* 8 MHz / 9600 */
    USART2->CR1 = USART_CR1_UE | USART_CR1_RE | USART_CR1_TE | USART_CR1_RXNEIE;
    NVIC_EnableIRQ(USART2_IRQn);
    say("NEO-M8N GPS on USART2 (PA3), 9600 baud\r\n");
    uint32_t bad = 0;
    for (;;) {
        if (!have) continue;
        if (!checksum_ok(ready)) { bad++; say("checksum error ("); num(bad, 1); say(")\r\n"); }
        else if (is(ready + 3, "RMC,")) rmc(ready);
        else if (is(ready + 3, "GGA,")) gga(ready);
        have = 0;
    }
}
