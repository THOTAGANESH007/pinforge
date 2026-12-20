/* LPC1768 gate monitor: a TF-Luna LiDAR sees a vehicle at the gate, a reed switch says whether the gate is shut, and a ZMPT101B watches the mains.
     TF-Luna: 5 V from the 5 V supply part; I2C mode (its pin 5 "CFG" to GND), on I2C2 (P0.10 SDA2, P0.11 SCL2), address 10h. Its pin 6 goes HIGH
       when a new reading is ready (P2.4): then the program reads 6 bytes from register 00h (distance in cm, amplitude, temperature in 0.01 °C).
       It has no pull-ups of its own: 4.7 k from SDA and SCL to 3.3 V. (On this board the UART cannot reach its 115200 baud from PCLK 1 MHz, so
       the I2C side is used.)
     Reed switch module (the magnet on the gate): 3.3 V, DO on P2.2: LOW = gate shut, counted when it holds for 20 ms (the reed bounces).
     ZMPT101B: 5 V, OUT on P0.23 (AD0.0). SysTick samples it 1000 times a second; every 100 ms (5 mains cycles) the program takes the RMS of the
       swing around the average: volts = RMS x 230 / 0.495 (its trimmer set for 0.7 V peak at 230 V).
   Messages on UART0 at 9600 baud: an event when something changes, and the readings twice a second. CCLK = 4 MHz (internal RC), PCLK = 1 MHz. */
#include <stdint.h>
#include "lpc17xx.h"

static volatile uint32_t ms;
static void delay_ms(uint32_t d) { uint32_t t = ms + d; while ((int32_t)(ms - t) < 0) { } }
static void putc_(char c) { while (!(LPC_UART0->LSR & LSR_THRE)); LPC_UART0->THR = c; }
static void puts_(const char *s) { while (*s) putc_(*s++); }
static void putn(int32_t v, int dec) {                    /* v / 10^dec with dec decimals */
    if (v < 0) { putc_('-'); v = -v; }
    char b[14]; int i = 0;
    for (int k = 0; k < dec; k++) { b[i++] = (char)('0' + v % 10); v /= 10; }
    if (dec) b[i++] = '.';
    do { b[i++] = (char)('0' + v % 10); v /= 10; } while (v);
    while (i) putc_(b[--i]);
}
static void uart0_init(void) {                            /* UART0 on P0.2 / P0.3, 9600 8N1 at PCLK 1 MHz */
    LPC_PINCON->PINSEL0 |= (1u << 4) | (1u << 6);
    LPC_UART0->LCR = LCR_DLAB | 3; LPC_UART0->DLL = 6; LPC_UART0->DLM = 0; LPC_UART0->FDR = (12u << 4) | 1; LPC_UART0->LCR = 3; LPC_UART0->FCR = 7;
}
static volatile uint8_t shut, shut_n;
static volatile uint32_t acc_n, acc_s; static volatile uint64_t acc_q;
static volatile uint32_t win_n, win_s; static volatile uint64_t win_q; static volatile uint8_t win_new;
void SysTick_Handler(void) {
    ms++;
    uint32_t g = LPC_ADC->ADGDR;
    if (g & ADGDR_DONE) { uint32_t v = (g >> 4) & 0xFFF; acc_s += v; acc_q += (uint64_t)v * v; acc_n++; }
    LPC_ADC->ADCR = 1u | (3u << 8) | ADCR_PDN | ADCR_START_NOW;      /* the next sample of AD0.0, read 1 ms later */
    if (acc_n >= 100) { win_n = acc_n; win_s = acc_s; win_q = acc_q; win_new = 1; acc_n = 0; acc_s = 0; acc_q = 0; }
    uint8_t s = !(LPC_GPIO2->FIOPIN & (1u << 2));
    if (s != shut) { if (++shut_n >= 20) { shut = s; shut_n = 0; } } else shut_n = 0;
}
/* ---- I2C2 master on P0.10 (SDA2) / P0.11 (SCL2), 100 kHz: 0 = ok, 1 = NACK, 2 = bus fault ---- */
#define I2C LPC_I2C2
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
static void i2c_init(void) {
    LPC_SC->PCONP |= PCONP_PCI2C2;
    LPC_PINCON->PINSEL0 = (LPC_PINCON->PINSEL0 & ~((3u << 20) | (3u << 22))) | (2u << 20) | (2u << 22);
    LPC_PINCON->PINMODE0 = (LPC_PINCON->PINMODE0 & ~((3u << 20) | (3u << 22))) | (2u << 20) | (2u << 22);   /* no pull resistors: the modules have them */
    I2C->I2SCLH = 5; I2C->I2SCLL = 5;
    I2C->I2CONCLR = I2C_AA | I2C_SI | I2C_STA | I2C_I2EN; I2C->I2CONSET = I2C_I2EN;
}
static int i2c_wr(uint8_t a7, const uint8_t *d, int n, int with_stop) {   /* START, address + W, n bytes, STOP (or leave the bus for a repeated START) */
    I2C->I2CONSET = I2C_STA;
    int r = addr_phase((uint8_t)(a7 << 1), 0x18); if (r) return r;
    for (int i = 0; i < n; i++) { I2C->I2DAT = d[i]; uint32_t s = go(I2C_SI); if (s != 0x28) return fail(s); }
    if (with_stop) stop();
    return 0;
}
static int i2c_rd(uint8_t a7, uint8_t *d, int n, int repeated) {        /* (repeated) START, address + R, n bytes (NACK on the last), STOP */
    I2C->I2CONSET = I2C_STA; if (repeated) go(I2C_SI);
    int r = addr_phase((uint8_t)((a7 << 1) | 1), 0x40); if (r) return r;
    for (int i = 0; i < n; i++) {
        uint32_t s;
        if (i < n - 1) { I2C->I2CONSET = I2C_AA; s = go(I2C_SI); if (s != 0x50) return fail(s); }
        else { I2C->I2CONCLR = I2C_AA; s = go(I2C_SI); if (s != 0x58) return fail(s); }
        d[i] = (uint8_t)I2C->I2DAT;
    }
    stop(); return 0;
}
static int rd(uint8_t a7, uint8_t reg, uint8_t *d, int n) { int r = i2c_wr(a7, &reg, 1, 0); return r ? r : i2c_rd(a7, d, n, 1); }
static uint32_t isqrt(uint64_t x) { uint64_t r = 0, b = 1ull << 62; while (b > x) b >>= 2; while (b) { if (x >= r + b) { x -= r + b; r = (r >> 1) + b; } else r >>= 1; b >>= 2; } return (uint32_t)r; }

int main(void) {
    SysTick->LOAD = 4000 - 1; SysTick->VAL = 0;
    uart0_init();
    LPC_SC->PCONP |= PCONP_PCADC;
    LPC_PINCON->PINSEL1 = (LPC_PINCON->PINSEL1 & ~(3u << 14)) | (1u << 14);
    LPC_PINCON->PINMODE1 = (LPC_PINCON->PINMODE1 & ~(3u << 14)) | (2u << 14);
    LPC_ADC->ADCR = (3u << 8) | ADCR_PDN;
    i2c_init();
    SysTick->CTRL = 7;

    puts_("Gate monitor: TF-Luna (I2C2, data ready on P2.4), reed switch (P2.2), ZMPT101B mains (P0.23)\r\n");
    delay_ms(200);
    uint8_t ver[3];
    if (rd(0x10, 0x0A, ver, 3)) puts_("TF-Luna does not answer at 10h (is its CFG pin on GND?)\r\n");
    else { puts_("TF-Luna firmware "); putn(ver[2], 0); putc_('.'); putn(ver[1], 0); putc_('.'); putn(ver[0], 0); puts_("\r\n"); }

    int car = 0, was_shut = -1, mains = -1; uint32_t volts = 0, t_print = ms, readings = 0; uint16_t dist = 0, amp = 0;
    for (;;) {
        if (LPC_GPIO2->FIOPIN & (1u << 4)) {                  /* pin 6 of the LiDAR: a new reading is ready */
            uint8_t b[6];
            if (!rd(0x10, 0x00, b, 6)) { dist = (uint16_t)(b[0] | (b[1] << 8)); amp = (uint16_t)(b[2] | (b[3] << 8)); readings++; }
        }
        if (win_new) {
            win_new = 0; uint32_t n = win_n; uint64_t mean = win_s / n, var = win_q / n - mean * mean;
            volts = isqrt(var) * 3300u / 4095u * 230u / 495u;
            int m = volts > 180;
            if (m != mains) { puts_(m ? "Mains present\r\n" : "*** MAINS FAIL: gate motor on battery ***\r\n"); mains = m; }
        }
        if (shut != was_shut) { puts_(shut ? "Gate shut\r\n" : "Gate open\r\n"); was_shut = shut; }
        int c = readings && dist > 0 && dist < 150;
        if (c != car) { car = c; if (c) { puts_("Vehicle at the gate ("); putn(dist, 0); puts_(" cm)\r\n"); } else puts_("Gate clear\r\n"); }
        if (ms - t_print >= 500) {
            t_print = ms;
            puts_("distance "); if (!readings) puts_("--"); else if (!dist) puts_("no target"); else { putn(dist, 0); puts_(" cm"); }
            puts_(" (amp "); putn(amp, 0); puts_(")  gate "); puts_(shut ? "shut" : "open"); puts_("  mains "); putn((int32_t)volts, 0); puts_(" V\r\n");
        }
    }
}
