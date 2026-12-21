/* LPC1768 weather and air station: wind, dust and carbon monoxide every second, a LoRa packet to the gateway every 10 seconds.
   Clock: the 12 MHz main oscillator straight (no PLL): CCLK = 12 MHz, and every peripheral used at CCLK (PCLKSEL = 01), so 115200 baud works:
   12 MHz / (16 x 4 x (1 + 5/8)) = 115385 (+0.2 %).
     Cup anemometer (pulse output): V+ 5 V, GND, PULSE to P0.4 = CAP2.0 (its pull-up is on after reset: an open-collector output). TIMER2 counts at
       10 kHz and captures each falling edge (interrupt): the time between two edges is one period; wind = 0.667 m/s for each hertz.
     SPS30 (dust): VDD 5 V, GND, TX to P0.11 (RXD2), RX to P0.10 (TXD2), SEL open, 115200 baud. SHDLC frames: start once (16-bit values), then read
       every second: PM2.5 and PM10 in ug/m3.
     ZE07-CO: Vin 5 V, GND, TXD to P0.1 (RXD3), 9600 baud: a frame every second by itself (UART3 receive interrupt); CO = (HH x 256 + LL) / 10 ppm.
       Its DAC pin goes to the ADS1115's A0.
     ADS1115: VDD 3.3 V, GND, SDA P0.19 (SDA1), SCL P0.20 (SCL1), 100 kHz, ADDR open (48h). A0 = the ZE07's DAC, A1 = the solar panel's divider (a
       potentiometer here; the panel is 6 x that). Single-shot, +-4.096 V: 0.125 mV a count.
     Ra-02 (LoRa): 3.3 V, GND, SCK P0.7 (SCK1), MISO P0.8 (MISO1), MOSI P0.9 (MOSI1): SSP1, mode 0, 1 MHz; NSS P0.6 (GPIO), RST P2.0, DIO0 P2.1.
       433.0 MHz, SF7, 125 kHz, CR 4/5, CRC on, PA_BOOST. Every 10 s "WX,<wind>,<pm2.5>,<pm10>,<co>,<solar>", then it listens for the ACK.
   Messages on UART0 at 115200 baud. */
#include <stdint.h>
#include "lpc17xx.h"

static volatile uint32_t ms; void SysTick_Handler(void) { ms++; }
static void delay_ms(uint32_t d) { uint32_t t = ms + d; while ((int32_t)(ms - t) < 0) { } }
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
static void putn(int32_t v, int dec) { char b[16]; *addn(b, v, dec) = 0; puts_(b); }

/* ---- the anemometer: TIMER2 capture 0 (CAP2.0) ---- */
static volatile uint32_t last_cap, period, t_cap, n_cap;
void TIMER2_IRQHandler(void) { LPC_TIM2->IR = 1u << 4; uint32_t c = LPC_TIM2->CR0; period = c - last_cap; last_cap = c; t_cap = ms; n_cap++; }
static int32_t wind_x10(void) { if (n_cap < 2 || ms - t_cap > 3000 || !period) return 0; return (int32_t)((66700u + period / 2) / period); }

/* ---- ZE07-CO on UART3 (interrupt) ---- */
static volatile uint8_t zb[9]; static volatile int zk; static volatile int32_t co_x10 = -1;
void UART3_IRQHandler(void) {
    while (LPC_UART3->LSR & LSR_RDR) {
        uint8_t b = (uint8_t)LPC_UART3->RBR;
        if (zk == 0 && b != 0xFF) continue;
        zb[zk++] = b;
        if (zk == 9) { zk = 0; uint8_t s = 0; for (int i = 1; i < 8; i++) s = (uint8_t)(s + zb[i]); if ((uint8_t)(~s + 1) == zb[8] && zb[1] == 0x04) co_x10 = zb[4] * 256 + zb[5]; }
    }
}

/* ---- SPS30 on UART2: SHDLC ---- */
static void u2_put(uint8_t b) { while (!(LPC_UART2->LSR & LSR_THRE)); LPC_UART2->THR = b; }
static void u2_stuffed(uint8_t b) { if (b == 0x7E || b == 0x7D || b == 0x11 || b == 0x13) { u2_put(0x7D); u2_put(b ^ 0x20); } else u2_put(b); }
static uint8_t sps_rx[48];
static int sps_cmd(uint8_t cmd, const uint8_t *d, int n) {
    uint8_t sum = (uint8_t)(cmd + n); for (int i = 0; i < n; i++) sum = (uint8_t)(sum + d[i]);
    while (LPC_UART2->LSR & LSR_RDR) (void)LPC_UART2->RBR;
    u2_put(0x7E); u2_stuffed(0); u2_stuffed(cmd); u2_stuffed((uint8_t)n);
    for (int i = 0; i < n; i++) u2_stuffed(d[i]);
    u2_stuffed((uint8_t)~sum); u2_put(0x7E);
    uint8_t f[48]; int k = 0, esc = 0, started = 0; uint32_t t0 = ms;
    while (ms - t0 < 100) {
        if (!(LPC_UART2->LSR & LSR_RDR)) continue;
        uint8_t b = (uint8_t)LPC_UART2->RBR;
        if (b == 0x7E) { if (started && k) break; started = 1; continue; }
        if (!started) continue;
        if (b == 0x7D) { esc = 1; continue; }
        if (k < (int)sizeof f) f[k++] = esc ? b ^ 0x20 : b; esc = 0;
    }
    if (k < 5 || f[1] != cmd || f[2] != 0 || f[3] != k - 5) return -1;
    uint8_t s = 0; for (int i = 0; i < k - 1; i++) s = (uint8_t)(s + f[i]);
    if ((uint8_t)~s != f[k - 1]) return -1;
    for (int i = 0; i < f[3]; i++) sps_rx[i] = f[4 + i];
    return f[3];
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
static int i2c_wr(uint8_t a7, const uint8_t *d, int n) {
    I2C->I2CONSET = I2C_STA;
    int r = addr_phase((uint8_t)(a7 << 1), 0x18); if (r) return r;
    for (int i = 0; i < n; i++) { I2C->I2DAT = d[i]; uint32_t s = go(I2C_SI); if (s != 0x28) return fail(s); }
    stop(); return 0;
}
static int i2c_rd(uint8_t a7, uint8_t *d, int n) {
    I2C->I2CONSET = I2C_STA;
    int r = addr_phase((uint8_t)((a7 << 1) | 1), 0x40); if (r) return r;
    for (int i = 0; i < n; i++) {
        uint32_t s;
        if (i < n - 1) { I2C->I2CONSET = I2C_AA; s = go(I2C_SI); if (s != 0x50) return fail(s); }
        else { I2C->I2CONCLR = I2C_AA; s = go(I2C_SI); if (s != 0x58) return fail(s); }
        d[i] = (uint8_t)I2C->I2DAT;
    }
    stop(); return 0;
}
#define ADS 0x48
static int32_t ads_mv(int ch) {
    uint8_t c[3] = { 0x01, (uint8_t)(0xC3 | (ch << 4)), 0x83 };
    if (i2c_wr(ADS, c, 3)) return -1;
    uint8_t b[2] = { 0, 0 }; uint32_t t0 = ms;
    do { uint8_t p = 0x01; if (i2c_wr(ADS, &p, 1) || i2c_rd(ADS, b, 2)) return -1; } while (!(b[0] & 0x80) && ms - t0 < 50);
    uint8_t p = 0x00; if (i2c_wr(ADS, &p, 1) || i2c_rd(ADS, b, 2)) return -1;
    return (int32_t)(int16_t)(b[0] << 8 | b[1]) / 8;
}

/* ---- the Ra-02 on SSP1 ---- */
static uint8_t spi(uint8_t b) { LPC_SSP1->DR = b; while (LPC_SSP1->SR & SSP_SR_BSY) ; return (uint8_t)LPC_SSP1->DR; }
static void nss(int lv) { while (LPC_SSP1->SR & SSP_SR_BSY) ; if (lv) LPC_GPIO0->FIOSET = 1u << 6; else LPC_GPIO0->FIOCLR = 1u << 6; }
static void lw(uint8_t a, uint8_t v) { nss(0); spi(a | 0x80); spi(v); nss(1); }
static uint8_t lr(uint8_t a) { nss(0); spi(a & 0x7F); uint8_t v = spi(0); nss(1); return v; }
static int dio0(void) { return (LPC_GPIO2->FIOPIN >> 1) & 1; }
static int lora_init(void) {
    LPC_GPIO2->FIOCLR = 1u; delay_ms(1); LPC_GPIO2->FIOSET = 1u; delay_ms(10);
    if (lr(0x42) != 0x12) return 0;
    lw(0x01, 0x80); lw(0x06, 0x6C); lw(0x07, 0x40); lw(0x08, 0x00); lw(0x09, 0x8F);
    lw(0x0E, 0x80); lw(0x0F, 0x00); lw(0x1D, 0x72); lw(0x1E, 0x74); lw(0x26, 0x04); lw(0x01, 0x81);
    return 1;
}
static int lora_send(const char *s) {
    int n = 0; while (s[n]) n++;
    lw(0x01, 0x81); lw(0x0D, 0x80);
    nss(0); spi(0x80); for (int i = 0; i < n; i++) spi((uint8_t)s[i]); nss(1);
    lw(0x22, (uint8_t)n); lw(0x40, 0x40); lw(0x01, 0x83);
    uint32_t t0 = ms; while (!dio0() && ms - t0 < 500) { }
    int ok = (lr(0x12) & 0x08) != 0; lw(0x12, 0xFF);
    lw(0x40, 0x00); lw(0x01, 0x85);
    return ok;
}
static int lora_recv(char *out, int max, int *rssi) {
    if (!dio0()) return 0;
    uint8_t f = lr(0x12); lw(0x12, 0xFF);
    if (!(f & 0x40) || (f & 0x20)) return 0;
    int n = lr(0x13); if (n > max - 1) n = max - 1;
    lw(0x0D, lr(0x10));
    nss(0); spi(0x00); for (int i = 0; i < n; i++) out[i] = (char)spi(0); nss(1);
    out[n] = 0; *rssi = -164 + lr(0x1A);
    return n;
}

static void uart_115200(LPC_UART_TypeDef *u) { u->LCR = LCR_DLAB | 3; u->DLL = 4; u->DLM = 0; u->FDR = (8u << 4) | 5; u->LCR = 3; u->FCR = 7; }

int main(void) {
    LPC_SC->SCS = SCS_OSCEN; while (!(LPC_SC->SCS & SCS_OSCSTAT)) { }
    LPC_SC->CLKSRCSEL = 1; LPC_SC->CCLKCFG = 0;                      /* CCLK = the 12 MHz crystal */
    LPC_SC->PCONP |= PCONP_PCUART2 | PCONP_PCUART3 | PCONP_PCI2C1 | PCONP_PCSSP1 | PCONP_PCTIM2;
    LPC_SC->PCLKSEL0 = (LPC_SC->PCLKSEL0 & ~((3u << 6) | (3u << 20))) | (1u << 6) | (1u << 20);                         /* UART0, SSP1 */
    LPC_SC->PCLKSEL1 = (LPC_SC->PCLKSEL1 & ~((3u << 6) | (3u << 12) | (3u << 16) | (3u << 18))) | (1u << 6) | (1u << 12) | (1u << 16) | (1u << 18);   /* I2C1, TIMER2, UART2, UART3 */
    SysTick->LOAD = 12000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;
    /* pins: P0.1 RXD3, P0.2 TXD0, P0.3 RXD0, P0.4 CAP2.0, P0.7-P0.9 SSP1, P0.10 TXD2, P0.11 RXD2; P0.19 SDA1, P0.20 SCL1 */
    LPC_PINCON->PINSEL0 = (LPC_PINCON->PINSEL0 & ~((3u << 2) | (0xFu << 4) | (3u << 8) | (0x3Fu << 14) | (0xFu << 20))) | (2u << 2) | (1u << 4) | (1u << 6) | (3u << 8) | (2u << 14) | (2u << 16) | (2u << 18) | (1u << 20) | (1u << 22);
    LPC_PINCON->PINSEL1 = (LPC_PINCON->PINSEL1 & ~((3u << 6) | (3u << 8))) | (3u << 6) | (3u << 8);
    LPC_PINCON->PINMODE1 = (LPC_PINCON->PINMODE1 & ~((3u << 6) | (3u << 8))) | (2u << 6) | (2u << 8);    /* I2C pins: no pulls */
    uart_115200(LPC_UART0); uart_115200(LPC_UART2);
    LPC_UART3->LCR = LCR_DLAB | 3; LPC_UART3->DLL = 78; LPC_UART3->DLM = 0; LPC_UART3->LCR = 3; LPC_UART3->FCR = 7;   /* 9615 baud */
    LPC_UART3->IER = 1; NVIC_EnableIRQ(UART3_IRQn);
    /* TIMER2: 10 kHz, capture CAP2.0 on the falling edge with an interrupt */
    LPC_TIM2->PR = 1199; LPC_TIM2->CCR = (1u << 1) | (1u << 2); LPC_TIM2->TCR = 1; NVIC_EnableIRQ(TIMER2_IRQn);
    /* I2C1 100 kHz from 12 MHz */
    I2C->I2SCLH = 60; I2C->I2SCLL = 60; I2C->I2CONCLR = I2C_AA | I2C_SI | I2C_STA | I2C_I2EN; I2C->I2CONSET = I2C_I2EN;
    /* SSP1: 8 bits, mode 0, 12 MHz / (2 x 6) = 1 MHz; NSS P0.6, RST P2.0 (out), DIO0 P2.1 (in) */
    LPC_GPIO0->FIODIR |= 1u << 6; LPC_GPIO0->FIOSET = 1u << 6; LPC_GPIO2->FIODIR |= 1u;
    LPC_SSP1->CR0 = 7 | (5u << 8); LPC_SSP1->CPSR = 2; LPC_SSP1->CR1 = SSP_CR1_SSE;

    puts_("Weather station (LPC1768): anemometer (CAP2.0), SPS30 (UART2), ZE07-CO (UART3), ADS1115 (I2C1), Ra-02 LoRa (SSP1)\r\n");
    delay_ms(100);
    int lora = lora_init();
    puts_(lora ? "Ra-02: SX1278 found (RegVersion 12h), 433.0 MHz SF7 125 kHz\r\n" : "Ra-02: no answer (3.3 V? NSS P0.6, RST P2.0, SSP1 pins?)\r\n");
    int sps = sps_cmd(0x00, (const uint8_t[]){ 0x01, 0x05 }, 2) == 0;
    puts_(sps ? "SPS30: measuring (16-bit values)\r\n" : "SPS30: no answer (TX -> P0.11, RX <- P0.10, SEL open, 115200?)\r\n");

    int32_t pm25 = -1, pm10 = -1; uint32_t t_next = ms + 1000, t_lora = ms + 10000;
    for (;;) {
        char rxb[40]; int rssi;
        if (lora && lora_recv(rxb, sizeof rxb, &rssi)) { puts_("LoRa: the gateway says \""); puts_(rxb); puts_("\" ("); putn(rssi, 0); puts_(" dBm)\r\n"); }
        if ((int32_t)(ms - t_next) < 0) { __asm volatile ("wfi"); continue; }   /* sleep until the next interrupt (SysTick every 1 ms) */
        t_next += 1000;
        if (sps && sps_cmd(0x03, 0, 0) == 20) { pm25 = sps_rx[2] << 8 | sps_rx[3]; pm10 = sps_rx[6] << 8 | sps_rx[7]; }
        int32_t w = wind_x10(), dac = ads_mv(0), sol = ads_mv(1), co = co_x10;
        puts_("wind "); putn(w, 1); puts_(" m/s  PM2.5 "); if (pm25 < 0) puts_("--"); else putn(pm25, 0);
        puts_("  PM10 "); if (pm10 < 0) puts_("--"); else putn(pm10, 0); puts_(" ug/m3  CO ");
        if (co < 0) puts_("--"); else putn(co, 1); puts_(ms < 180000 ? " ppm, warming up (DAC " : " ppm (DAC ");
        if (dac < 0) puts_("--"); else { putn(dac, 0); puts_(" mV = "); putn((dac - 400) * 5000 / 1600, 1); puts_(" ppm"); }
        puts_(")  solar "); if (sol < 0) puts_("--"); else putn(sol * 6 / 10, 2); puts_(" V\r\n");
        if (lora && (int32_t)(ms - t_lora) >= 0) {
            t_lora += 10000;
            char m[48], *p = m; const char *h = "WX,"; while (*h) *p++ = *h++;
            p = addn(p, w, 1); *p++ = ','; p = addn(p, pm25, 0); *p++ = ','; p = addn(p, pm10, 0); *p++ = ','; p = addn(p, co, 1); *p++ = ','; p = addn(p, sol < 0 ? 0 : sol * 6 / 10, 2); *p = 0;
            int ok = lora_send(m);
            puts_("LoRa: sent \""); puts_(m); puts_(ok ? "\" (TxDone)\r\n" : "\" (no TxDone)\r\n");
        }
    }
}
