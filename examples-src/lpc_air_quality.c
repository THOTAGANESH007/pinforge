/* LPC1768 air quality and fire alarm: CO2, dust, gas and flame in one room monitor.
     SCD41 (CO2, temperature, humidity): 3.3 V, I2C2 (P0.10 SDA2, P0.11 SCL2, its own 10 k pull-ups), address 62h. Started once (21B1h), then
       read every 5 s: get_data_ready_status (E4B8h), read_measurement (EC05h) = three words, each followed by a CRC-8 that is checked.
     PMS5003 (dust): 5 V from the 5 V supply part (the board has no 5 V pin); its TX to P0.16 (RXD1, 9600 baud, received under interrupt).
     MQ-2 (smoke / LPG): 5 V (its heater) from the same supply; AO on P0.23 (AD0.0), DO on P2.2 (LOW = above its trimmer's level).
     Flame sensor (IR): 3.3 V; AO on P0.24 (AD0.1), DO on P2.3 (LOW = a flame is seen).
     Alarm LED on P2.5 (through 220 ohm).
   Alarms: FIRE when the flame sensor's DO has been LOW for 0.5 s; GAS when the MQ-2's DO has been LOW for 1 s, once its 20 s warm-up is over; the air:
   CO2 above 1000 ppm = "ventilate", PM2.5 above 35 µg/m³ = "dusty".
   Messages on UART0 at 9600 baud, once a second. CCLK = 4 MHz (internal RC), PCLK = 1 MHz. */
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
static volatile uint16_t fire_ms, gas_ms;
void SysTick_Handler(void) {
    ms++; uint32_t p = LPC_GPIO2->FIOPIN;
    if (!(p & (1u << 3))) { if (fire_ms < 60000) fire_ms++; } else fire_ms = 0;
    if (!(p & (1u << 2))) { if (gas_ms < 60000) gas_ms++; } else gas_ms = 0;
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
static uint32_t adc_raw(int ch) {                         /* one conversion of AD0.ch, 12 bits */
    LPC_ADC->ADCR = (1u << ch) | (3u << 8) | ADCR_PDN | ADCR_START_NOW; uint32_t v;
    do { v = LPC_ADC->ADGDR; } while (!(v & ADGDR_DONE));
    return (v >> 4) & 0xFFF;
}
/* ---- SCD41: 16-bit commands; every data word comes with a CRC-8 (polynomial 31h, start FFh) ---- */
#define SCD 0x62
static uint8_t crc8(const uint8_t *b) { uint8_t c = 0xFF; for (int i = 0; i < 2; i++) { c ^= b[i]; for (int k = 0; k < 8; k++) c = (c & 0x80) ? (uint8_t)((c << 1) ^ 0x31) : (uint8_t)(c << 1); } return c; }
static int scd_cmd(uint16_t c) { uint8_t b[2] = { (uint8_t)(c >> 8), (uint8_t)c }; return i2c_wr(SCD, b, 2, 1); }
static int scd_words(uint16_t c, uint16_t *w, int n) {    /* a read command: the command, at least 1 ms, then n words (CRC checked) */
    uint8_t b[9]; if (scd_cmd(c)) return 1; delay_ms(2); if (i2c_rd(SCD, b, 3 * n, 0)) return 1;
    for (int i = 0; i < n; i++) { if (crc8(b + 3 * i) != b[3 * i + 2]) return 3; w[i] = (uint16_t)((b[3 * i] << 8) | b[3 * i + 1]); }
    return 0;
}

/* ---- PMS5003 frames from UART1, under interrupt ---- */
static volatile uint8_t pf[32]; static volatile int pn;
static volatile uint16_t pm1, pm25, pm10; static volatile uint32_t frames, bad_frames;
void UART1_IRQHandler(void) {
    while (LPC_UART1->LSR & LSR_RDR) {
        uint8_t b = (uint8_t)LPC_UART1->RBR;
        if ((pn == 0 && b != 0x42) || (pn == 1 && b != 0x4D)) { pn = 0; continue; }
        pf[pn++] = b;
        if (pn == 32) {
            pn = 0; uint16_t s = 0; for (int i = 0; i < 30; i++) s = (uint16_t)(s + pf[i]);
            if (s != (uint16_t)((pf[30] << 8) | pf[31]) || pf[3] != 28) { bad_frames++; continue; }
            pm1 = (uint16_t)((pf[10] << 8) | pf[11]); pm25 = (uint16_t)((pf[12] << 8) | pf[13]); pm10 = (uint16_t)((pf[14] << 8) | pf[15]);
            frames++;
        }
    }
}

int main(void) {
    SysTick->LOAD = 4000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;
    uart0_init();
    /* UART1: P0.16 = RXD1, 9600 8N1 at PCLK 1 MHz, receive interrupt */
    LPC_PINCON->PINSEL1 = (LPC_PINCON->PINSEL1 & ~3u) | 1u;
    LPC_UART1->LCR = LCR_DLAB | 3; LPC_UART1->DLL = 6; LPC_UART1->DLM = 0; LPC_UART1->FDR = (12u << 4) | 1; LPC_UART1->LCR = 3; LPC_UART1->FCR = 7;
    LPC_UART1->IER = 1; NVIC_EnableIRQ(UART1_IRQn);
    /* the modules' DO outputs (P2.2, P2.3) have their own pull-ups; the alarm LED on P2.5 */
    LPC_GPIO2->FIODIR |= 1u << 5; LPC_GPIO2->FIOCLR = 1u << 5;
    /* ADC: AD0.0 on P0.23, AD0.1 on P0.24, no pull resistors on them */
    LPC_SC->PCONP |= PCONP_PCADC;
    LPC_PINCON->PINSEL1 = (LPC_PINCON->PINSEL1 & ~((3u << 14) | (3u << 16))) | (1u << 14) | (1u << 16);
    LPC_PINCON->PINMODE1 = (LPC_PINCON->PINMODE1 & ~((3u << 14) | (3u << 16))) | (2u << 14) | (2u << 16);
    LPC_ADC->ADCR = (3u << 8) | ADCR_PDN;
    i2c_init();

    puts_("Air quality and fire alarm: SCD41 (I2C2), PMS5003 (UART1), MQ-2 (P0.23 / P2.2), flame (P0.24 / P2.3)\r\n");
    delay_ms(1100);                                           /* the SCD41 needs 1 s after power-up */
    if (scd_cmd(0x21B1)) puts_("SCD41 does not answer at 62h\r\n"); else puts_("SCD41: periodic measurement started (a reading every 5 s)\r\n");

    uint16_t co2 = 0, tr = 0, hr = 0; int have_co2 = 0;
    uint32_t t_scd = ms, t_print = ms, t_start = ms;
    int fire = 0, gas = 0;
    for (;;) {
        if (ms - t_scd >= 1000) {
            t_scd = ms; uint16_t st;
            if (!scd_words(0xE4B8, &st, 1) && (st & 0x7FF)) {
                uint16_t w[3]; int r = scd_words(0xEC05, w, 3);
                if (r == 3) puts_("SCD41: CRC error\r\n"); else if (!r) { co2 = w[0]; tr = w[1]; hr = w[2]; have_co2 = 1; }
            }
        }
        int f = fire_ms >= 500, g = gas_ms >= 1000 && ms - t_start > 20000;
        if (f && !fire) puts_("*** FIRE: a flame is seen ***\r\n");
        if (g && !gas) puts_("*** GAS: smoke or gas above the MQ-2's level ***\r\n");
        fire = f; gas = g;
        if (fire || gas) LPC_GPIO2->FIOSET = 1u << 5; else LPC_GPIO2->FIOCLR = 1u << 5;
        if (ms - t_print >= 1000) {
            t_print = ms;
            uint32_t mq = adc_raw(0) * 3300u / 4095u, fl = adc_raw(1) * 3300u / 4095u;
            puts_("CO2 ");
            if (have_co2) { putn(co2, 0); puts_(" ppm "); putn((int32_t)((17500u * tr) >> 16) - 4500, 2); puts_(" C "); putn((int32_t)((1000u * hr) >> 16), 1); puts_(" %"); }
            else puts_("--");
            puts_("  PM2.5 "); if (frames) { putn(pm25, 0); puts_(" (PM1 "); putn(pm1, 0); puts_(", PM10 "); putn(pm10, 0); puts_(") ug/m3"); } else puts_("--");
            puts_("  MQ-2 "); putn((int32_t)mq, 3); puts_(" V  flame "); putn((int32_t)fl, 3); puts_(" V");
            if (have_co2 && co2 > 1000) puts_("  ventilate");
            if (frames && pm25 > 35) puts_("  dusty");
            if (ms - t_start <= 20000) puts_("  (MQ-2 warming up)");
            puts_(fire ? "  FIRE" : ""); puts_(gas ? "  GAS" : ""); puts_("\r\n");
        }
    }
}
