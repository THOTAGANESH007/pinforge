/* LPC1768 plant inputs and remote alarms: eight switches through a 74HC165, four analog values through a 16-channel multiplexer, the tank level
   sent to a PLC as 4-20 mA (and read back on a 4-20 mA receiver), and SMS alarms and status replies through a 4G modem.
   Clock: the 12 MHz main oscillator (CCLK = PCLK = 12 MHz) for 115200 baud.
     74HC165: VCC 3.3 V, GND; SER_OUT to P0.8 (MISO1), CLK to P0.7 (SCK1): SSP1, mode 0, 1 MHz; SH/LD from P0.6; CE, SER_IN and D-H to GND.
       A = door (1 = open), B = tank high-level float, C = pump fault.
     CD74HC4067: VCC 3.3 V, GND, EN to GND, S0-S3 from P2.2-P2.5, SIG to P0.23 (AD0.0). C0 = tank level, C1 = pressure, C2 = temperature, C3 = the
       alarm level (potentiometers here).
     4-20 mA transmitter (I2C 60h) and receiver (I2C 48h): +5V, GND, SDA P0.19 (SDA1), SCL P0.20 (SCL1), 100 kHz; the loop from the 24 V supply
       through LOOP+ / LOOP- to the receiver's IN, its GND terminal to the supply's -.
     A7670C: VIN 5 V, GND, TXD to P0.11 (RXD2), RXD from P0.10 (TXD2), 115200 baud (UART2 receive interrupt collects the lines).
   Messages on UART0 at 115200 baud. */
#include <stdint.h>
#include "lpc17xx.h"

static volatile uint32_t ms; void SysTick_Handler(void) { ms++; }
static void delay_ms(uint32_t d) { uint32_t t = ms + d; while ((int32_t)(ms - t) < 0) __asm volatile ("wfi"); }   /* sleep between SysTicks */
static void putc_(char c) { while (!(LPC_UART0->LSR & LSR_THRE)); LPC_UART0->THR = c; }
static void puts_(const char *s) { while (*s) putc_(*s++); }
static char *addn(char *p, int32_t v, int dec) {
    if (v < 0) { *p++ = '-'; v = -v; }
    char b[14]; int i = 0;
    for (int k = 0; k < dec; k++) { b[i++] = (char)('0' + v % 10); v /= 10; }
    if (dec) b[i++] = '.';
    do { b[i++] = (char)('0' + v % 10); v /= 10; } while (v);
    while (i) *p++ = b[--i];
    return p;
}
static char *adds(char *p, const char *s) { while (*s) *p++ = *s++; return p; }
static void putn(int32_t v, int dec) { char b[16]; *addn(b, v, dec) = 0; puts_(b); }

/* ---- 74HC165 on SSP1 ---- */
static uint8_t inputs(void) {
    LPC_GPIO0->FIOCLR = 1u << 6; for (volatile int i = 0; i < 4; i++) { } LPC_GPIO0->FIOSET = 1u << 6;   /* SH/LD pulse: load A-H */
    LPC_SSP1->DR = 0; while (LPC_SSP1->SR & SSP_SR_BSY) { } return (uint8_t)LPC_SSP1->DR;
}
/* ---- the multiplexer and the ADC ---- */
static int32_t analog_pct(int ch) {                                /* % x 10 */
    LPC_GPIO2->FIOCLR = 0xFu << 2; LPC_GPIO2->FIOSET = (uint32_t)ch << 2;   /* S0-S3 on P2.2-P2.5 */
    for (volatile int i = 0; i < 20; i++) { }
    LPC_ADC->ADCR = 1u | ADCR_PDN | ADCR_START_NOW; uint32_t v;      /* AD0.0, CLKDIV 0 (12 MHz) */
    do { v = LPC_ADC->ADGDR; } while (!(v & ADGDR_DONE));
    LPC_ADC->ADCR &= ~(7u << 24);
    return (int32_t)((v >> 4) & 0xFFF) * 1000 / 4095;
}

/* ---- I2C1 master on P0.19 / P0.20, 100 kHz: 0 = ok ---- */
#define I2C LPC_I2C1
#define TIMEOUT 30000
static uint32_t wait_si(void) { for (int n = TIMEOUT; n; n--) if (I2C->I2CONSET & I2C_SI) return I2C->I2STAT; return 0xFFFF; }
static uint32_t go(uint32_t clr) { I2C->I2CONCLR = clr; return wait_si(); }
static void stop(void) { I2C->I2CONSET = I2C_STO; I2C->I2CONCLR = I2C_SI; for (int n = TIMEOUT; n && (I2C->I2CONSET & I2C_STO); n--); }
static int fail(uint32_t s) { if (s == 0xFFFF) { I2C->I2CONCLR = I2C_I2EN; I2C->I2CONSET = I2C_I2EN; return 2; } stop(); return 1; }
static int addr_phase(uint8_t sla, uint32_t ok) {
    uint32_t s = wait_si();
    if (s != 0x08 && s != 0x10) return fail(s);
    I2C->I2DAT = sla; s = go(I2C_STA | I2C_SI);
    return s == ok ? 0 : fail(s);
}
static int i2c_write(uint8_t a7, const uint8_t *d, int n) {
    I2C->I2CONSET = I2C_STA;
    int r = addr_phase((uint8_t)(a7 << 1), 0x18); if (r) return r;
    for (int i = 0; i < n; i++) { I2C->I2DAT = d[i]; uint32_t s = go(I2C_SI); if (s != 0x28) return fail(s); }
    stop(); return 0;
}
static int i2c_read2(uint8_t a7, uint8_t *d) {
    I2C->I2CONSET = I2C_STA;
    int r = addr_phase((uint8_t)((a7 << 1) | 1), 0x40); if (r) return r;
    I2C->I2CONSET = I2C_AA; uint32_t s = go(I2C_SI); if (s != 0x50) return fail(s); d[0] = (uint8_t)I2C->I2DAT;
    I2C->I2CONCLR = I2C_AA; s = go(I2C_SI); if (s != 0x58) return fail(s); d[1] = (uint8_t)I2C->I2DAT;
    stop(); return 0;
}
static int loop_set(int32_t pct10) {                               /* 0-1000 (% x 10) -> 4-20 mA: DAC code 670-3460 (fast-mode write) */
    uint32_t code = 670u + (uint32_t)pct10 * 2790u / 1000u;
    uint8_t b[2] = { (uint8_t)(code >> 8), (uint8_t)code }; return i2c_write(0x60, b, 2);
}
static int32_t loop_read(void) {                                   /* mA x 100 from the receiver, or -1 */
    uint8_t c[3] = { 0x01, 0xC5, 0x83 };                            /* start, AIN0 to GND, +-2.048 V, single-shot, 128 SPS */
    if (i2c_write(0x48, c, 3)) return -1;
    uint8_t b[2] = { 0, 0 }; uint32_t t0 = ms;
    do { uint8_t p = 1; if (i2c_write(0x48, &p, 1) || i2c_read2(0x48, b)) return -1; } while (!(b[0] & 0x80) && ms - t0 < 50);
    uint8_t p = 0; if (i2c_write(0x48, &p, 1) || i2c_read2(0x48, b)) return -1;
    int32_t raw = (int16_t)(b[0] << 8 | b[1]);
    return (raw * 100 + 804) / 1608;
}

/* ---- the modem on UART2: lines collected by the receive interrupt ---- */
static volatile char rxl[8][64]; static volatile int rx_w, rx_r, rx_k; static volatile char prompt;
void UART2_IRQHandler(void) {
  while (LPC_UART2->LSR & LSR_RDR) {
    char c = (char)LPC_UART2->RBR;
    if (c == '>') prompt = 1;
    if (c == '\r') continue;
    if (c == '\n') { if (rx_k) { rxl[rx_w][rx_k] = 0; rx_w = (rx_w + 1) & 7; rx_k = 0; } continue; }
    if (rx_k < 63) rxl[rx_w][rx_k++] = c;
  }
}
static int line(char *out, uint32_t wait) {                        /* the next line from the modem within wait ms, 0 = none */
    uint32_t t0 = ms;
    while (rx_r == rx_w) { if (ms - t0 >= wait) return 0; __asm volatile ("wfi"); }   /* a character or the next SysTick wakes it */
    int i = 0; while ((out[i] = rxl[rx_r][i])) i++;
    rx_r = (rx_r + 1) & 7; return 1;
}
static void at_send(const char *s) { while (*s) { while (!(LPC_UART2->LSR & LSR_THRE)); LPC_UART2->THR = (uint8_t)*s++; } }
static int starts(const char *s, const char *p) { while (*p) if (*s++ != *p++) return 0; return 1; }
static int has(const char *s, const char *p) { for (; *s; s++) if (starts(s, p)) return 1; return 0; }
static char urc_sms = 0; static int urc_idx;                       /* a +CMTI ("SMS received") can come at any time, also while waiting */
static int urc(const char *l) {                                    /* 1 = it was a +CMTI: note its index */
    if (!starts(l, "+CMTI:")) return 0;
    int n = 0; for (const char *p = l; *p; p++) if (*p >= '0' && *p <= '9') n = n * 10 + (*p - '0');
    urc_sms = 1; urc_idx = n; return 1;
}
static int at(const char *cmd, const char *want, char *got, uint32_t wait) {   /* 1 = OK (and the line starting with want copied) */
    char l[64]; at_send(cmd); at_send("\r");
    uint32_t t0 = ms;
    while (ms - t0 < wait) {
        if (!line(l, 10) || urc(l)) continue;
        if (want && got && starts(l, want)) { int i = 0; while ((got[i] = l[i])) i++; }
        if (starts(l, "OK")) return 1;
        if (has(l, "ERROR")) return 0;
    }
    return 0;
}
static int sms(const char *text) {
    char l[64]; prompt = 0; at_send("AT+CMGS=\"+919876543210\"\r");
    uint32_t t0 = ms; while (!prompt && ms - t0 < 2000) { }
    if (!prompt) return 0;
    at_send(text); at_send("\x1A");
    t0 = ms; while (ms - t0 < 10000) { if (!line(l, 10) || urc(l)) continue; if (starts(l, "+CMGS:")) { line(l, 200); return 1; } if (has(l, "ERROR")) return 0; }
    return 0;
}

int main(void) {
    LPC_SC->SCS = SCS_OSCEN; while (!(LPC_SC->SCS & SCS_OSCSTAT)) { }
    LPC_SC->CLKSRCSEL = 1; LPC_SC->CCLKCFG = 0;                      /* CCLK = the 12 MHz crystal */
    LPC_SC->PCONP |= PCONP_PCUART2 | PCONP_PCI2C1 | PCONP_PCSSP1 | PCONP_PCADC;
    LPC_SC->PCLKSEL0 = (LPC_SC->PCLKSEL0 & ~((3u << 6) | (3u << 20) | (3u << 24))) | (1u << 6) | (1u << 20) | (1u << 24);   /* UART0, SSP1, ADC */
    LPC_SC->PCLKSEL1 = (LPC_SC->PCLKSEL1 & ~((3u << 6) | (3u << 16))) | (1u << 6) | (1u << 16);                           /* I2C1, UART2 */
    SysTick->LOAD = 12000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;
    /* P0.2 TXD0, P0.3 RXD0, P0.7-P0.9 SSP1, P0.10 TXD2, P0.11 RXD2; P0.19 SDA1, P0.20 SCL1, P0.23 AD0.0 */
    LPC_PINCON->PINSEL0 = (LPC_PINCON->PINSEL0 & ~((0xFu << 4) | (0x3Fu << 14) | (0xFu << 20))) | (1u << 4) | (1u << 6) | (2u << 14) | (2u << 16) | (2u << 18) | (1u << 20) | (1u << 22);
    LPC_PINCON->PINSEL1 = (LPC_PINCON->PINSEL1 & ~((3u << 6) | (3u << 8) | (3u << 14))) | (3u << 6) | (3u << 8) | (1u << 14);
    LPC_PINCON->PINMODE1 = (LPC_PINCON->PINMODE1 & ~((3u << 6) | (3u << 8) | (3u << 14))) | (2u << 6) | (2u << 8) | (2u << 14);   /* no pulls on I2C and the ADC pin */
    LPC_UART0->LCR = LCR_DLAB | 3; LPC_UART0->DLL = 4; LPC_UART0->DLM = 0; LPC_UART0->FDR = (8u << 4) | 5; LPC_UART0->LCR = 3; LPC_UART0->FCR = 7;
    LPC_UART2->LCR = LCR_DLAB | 3; LPC_UART2->DLL = 4; LPC_UART2->DLM = 0; LPC_UART2->FDR = (8u << 4) | 5; LPC_UART2->LCR = 3; LPC_UART2->FCR = 7;
    LPC_UART2->IER = 1; NVIC_EnableIRQ(UART2_IRQn);
    I2C->I2SCLH = 60; I2C->I2SCLL = 60; I2C->I2CONCLR = I2C_AA | I2C_SI | I2C_STA | I2C_I2EN; I2C->I2CONSET = I2C_I2EN;
    /* SSP1: 8 bits, mode 0, 1 MHz; SH/LD on P0.6 (high); the mux select lines P2.2-P2.5 */
    LPC_GPIO0->FIODIR |= 1u << 6; LPC_GPIO0->FIOSET = 1u << 6; LPC_GPIO2->FIODIR |= 0xFu << 2;
    LPC_SSP1->CR0 = 7 | (5u << 8); LPC_SSP1->CPSR = 2; LPC_SSP1->CR1 = SSP_CR1_SSE;

    puts_("Plant alarms (LPC1768): 74HC165 (SSP1), CD74HC4067 + ADC (AD0.0), 4-20 mA out and back (I2C1), A7670C modem (UART2)\r\n");
    loop_set(0);                                                    /* 4 mA at once: the PLC must not see a broken loop while the modem starts */
    char l[64]; int ready = 0, reg = 0;
    uint32_t t0 = ms; while (ms - t0 < 15000 && !ready) if (line(l, 10) && starts(l, "*ATREADY")) ready = 1;
    if (ready) { at("ATE0", 0, 0, 500); at("AT+CMGF=1", 0, 0, 500); puts_("Modem: ready, text mode\r\n"); } else puts_("Modem: not ready (VIN 5 V? TXD -> P0.11, RXD <- P0.10?)\r\n");

    uint8_t was = 0; int hi_was = 0; uint32_t t_next = ms, t_reg = ms;
    for (;;) {
        if (ready && !reg && (int32_t)(ms - t_reg) >= 0) {           /* registration: once a second until registered */
            t_reg = ms + 1000; char r[64]; r[0] = 0;
            if (at("AT+CREG?", "+CREG:", r, 500) && (has(r, ",1") || has(r, ",5"))) { reg = 1; puts_("Modem: registered on the network\r\n"); }
        }
        if (line(l, 0)) urc(l);
        if ((int32_t)(ms - t_next) < 0) { __asm volatile ("wfi"); continue; }
        t_next += 500;
        uint8_t in = inputs();
        int32_t lvl = analog_pct(0), prs = analog_pct(1), tmp = analog_pct(2), set = analog_pct(3);
        loop_set(lvl); delay_ms(10); int32_t ma = loop_read();
        puts_("in "); for (int b = 0; b < 3; b++) putc_((in >> b) & 1 ? '1' : '0');
        puts_("  level "); putn(lvl, 1); puts_(" %  pressure "); putn(prs, 1); puts_(" %  temp "); putn(tmp, 1); puts_(" %  alarm at "); putn(set, 1);
        puts_(" %  loop "); if (ma < 0) puts_("--"); else putn(ma, 2); puts_(" mA\r\n");
        /* alarms: when one starts, one SMS */
        int hi = lvl > set; uint8_t rise = (uint8_t)(in & ~was & 7);
        if (reg && (rise || (hi && !hi_was))) {
            char m[96], *p = adds(m, "ALARM:");
            if (rise & 1) p = adds(p, " door open");
            if (rise & 2) p = adds(p, " high level float");
            if (rise & 4) p = adds(p, " pump fault");
            if (hi && !hi_was) { p = adds(p, " tank "); p = addn(p, lvl, 1); p = adds(p, " % above "); p = addn(p, set, 1); p = adds(p, " %"); }
            *p = 0; puts_("SMS: "); puts_(m); puts_(sms(m) ? " (sent)\r\n" : " (not sent)\r\n");
        }
        was = in; hi_was = hi;
        /* an SMS came in: read it, answer STATUS */
        if (urc_sms) {
            urc_sms = 0; char cmd[24], *q = addn(adds(cmd, "AT+CMGR="), urc_idx, 0); *q = 0;
            at_send(cmd); at_send("\r");
            char body[64]; body[0] = 0; int got = 0; uint32_t t1 = ms;
            while (ms - t1 < 1000) { if (!line(l, 10) || urc(l)) continue; if (starts(l, "+CMGR:")) { got = 1; continue; } if (got == 1) { int i = 0; while ((body[i] = l[i])) i++; got = 2; } if (starts(l, "OK")) break; }
            puts_("SMS in: \""); puts_(body); puts_("\"\r\n");
            if (has(body, "STATUS")) {
                char m[96], *p = adds(m, "STATUS level "); p = addn(p, lvl, 1); p = adds(p, "% pressure "); p = addn(p, prs, 1); p = adds(p, "% temp ");
                p = addn(p, tmp, 1); p = adds(p, "% loop "); p = addn(p, ma, 2); p = adds(p, "mA door "); p = adds(p, in & 1 ? "open" : "shut"); *p = 0;
                puts_("SMS: "); puts_(m); puts_(sms(m) ? " (sent)\r\n" : " (not sent)\r\n");
            }
            char del[24], *d = addn(adds(del, "AT+CMGD="), urc_idx, 0); *d = 0; at(del, 0, 0, 500);
        }
    }
}
