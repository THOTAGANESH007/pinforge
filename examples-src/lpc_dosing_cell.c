/* LPC1768 dosing and motion cell: a lid opens on a linear actuator, a valve servo opens, a peristaltic pump doses 20 ml, a brushless mixer stirs,
   the lid closes and a lamp heater warms up on an AC dimmer. Then it starts again.
   Clock: the 12 MHz main oscillator (CCLK = PCLK = 12 MHz) for 115200 baud on UART0.
     PCA9685: VCC 3.3 V, GND, SDA P0.19 (SDA1), SCL P0.20 (SCL1), 100 kHz, address 40h; V+ (the terminal) from the 5 V supply. 50 Hz (PRE_SCALE =
       121). Channel 0 = the ESC's throttle (1.0-2.0 ms), channel 1 = the valve servo (1.0 ms shut, 2.0 ms open).
     HW 30A ESC: BAT+ / BAT- from the 11.1 V battery; SIG to the PCA9685's PWM0, GND to G0; A, B, C to the A2212. It arms on 1.0 ms pulses.
     G928 pump: + from the 12 V supply, - to the IRLZ44N's drain, source to GND, gate from P2.0 = PWM1.1 (1 kHz; 10 k from gate to source).
       100 % = 500 ml/min: 20 ml = 2.4 s.
     Linear actuator on a BTS7960 (B+ / B- from 12 V, VCC 3.3 V): R_EN and L_EN on P2.2, RPWM P2.3 (out), LPWM P2.4 (in); about 10 mm a second.
     Sunrom 1289 AC dimmer: +5V, GND, RX-I from P0.10 (TXD2, 9600 baud): one byte per level, 0 = off, 255 = full.
   Messages on UART0 at 115200 baud. */
#include <stdint.h>
#include "lpc17xx.h"

static volatile uint32_t ms; void SysTick_Handler(void) { ms++; }
static void delay_ms(uint32_t d) { uint32_t t = ms + d; while ((int32_t)(ms - t) < 0) __asm volatile ("wfi"); }   /* sleep between SysTicks */
static void putc_(char c) { while (!(LPC_UART0->LSR & LSR_THRE)); LPC_UART0->THR = c; }
static void puts_(const char *s) { while (*s) putc_(*s++); }
static void putn(int32_t v, int dec) {
    if (v < 0) { putc_('-'); v = -v; }
    char b[14]; int i = 0;
    for (int k = 0; k < dec; k++) { b[i++] = (char)('0' + v % 10); v /= 10; }
    if (dec) b[i++] = '.';
    do { b[i++] = (char)('0' + v % 10); v /= 10; } while (v);
    while (i) putc_(b[--i]);
}
static void step(const char *s) { putc_('['); putn((int32_t)ms / 100, 1); puts_(" s] "); puts_(s); puts_("\r\n"); }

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
static int i2c_read1(uint8_t a7, uint8_t *d) {
    I2C->I2CONSET = I2C_STA;
    int r = addr_phase((uint8_t)((a7 << 1) | 1), 0x40); if (r) return r;
    I2C->I2CONCLR = I2C_AA; uint32_t s = go(I2C_SI); if (s != 0x58) return fail(s);
    *d = (uint8_t)I2C->I2DAT; stop(); return 0;
}

/* ---- PCA9685 at 40h ---- */
#define PCA 0x40
static int pca_reg(uint8_t r, uint8_t v) { uint8_t b[2] = { r, v }; return i2c_write(PCA, b, 2); }
static int pca_us(int ch, uint32_t us) {                           /* a pulse of us microseconds every 20 ms: OFF = us x 4096 / 20000 */
    uint32_t off = (us * 4096u + 10000u) / 20000u;
    uint8_t b[5] = { (uint8_t)(0x06 + 4 * ch), 0, 0, (uint8_t)off, (uint8_t)(off >> 8) };   /* ON = 0, OFF = off (auto-increment) */
    return i2c_write(PCA, b, 5);
}
static int pca_init(void) {
    if (pca_reg(0x00, 0x10)) return 0;                              /* sleep (the oscillator off) to set the rate */
    pca_reg(0xFE, 121);                                             /* 25 MHz / (4096 x 122) = 50.0 Hz */
    pca_reg(0x00, 0x20); delay_ms(1);                               /* wake up, auto-increment; 500 us for the oscillator */
    pca_reg(0x00, 0xA0);                                            /* RESTART */
    uint8_t m = 0, r = 0x00; i2c_write(PCA, &r, 1); i2c_read1(PCA, &m);
    return (m & 0x7F) == 0x20;
}

/* ---- the actuator (BTS7960 on P2.2-P2.4), the pump (PWM1.1), the dimmer (UART2) ---- */
static void lid(int dir) {                                         /* 1 = open (extend), -1 = close, 0 = stop */
    LPC_GPIO2->FIOCLR = (1u << 3) | (1u << 4); if (dir > 0) LPC_GPIO2->FIOSET = 1u << 3; else if (dir < 0) LPC_GPIO2->FIOSET = 1u << 4;
}
static void pump(int pct) { LPC_PWM1->MR1 = (uint32_t)pct * 120; LPC_PWM1->LER = 2; }
static void dimmer(uint8_t lv) { while (!(LPC_UART2->LSR & LSR_THRE)); LPC_UART2->THR = lv; }

int main(void) {
    LPC_SC->SCS = SCS_OSCEN; while (!(LPC_SC->SCS & SCS_OSCSTAT)) { }
    LPC_SC->CLKSRCSEL = 1; LPC_SC->CCLKCFG = 0;                      /* CCLK = the 12 MHz crystal */
    LPC_SC->PCONP |= PCONP_PCUART2 | PCONP_PCI2C1 | (1u << 6);       /* UART2, I2C1, PWM1 */
    LPC_SC->PCLKSEL0 = (LPC_SC->PCLKSEL0 & ~((3u << 6) | (3u << 12))) | (1u << 6) | (1u << 12);   /* UART0, PWM1 at CCLK */
    LPC_SC->PCLKSEL1 = (LPC_SC->PCLKSEL1 & ~((3u << 6) | (3u << 16))) | (1u << 6) | (1u << 16);   /* I2C1, UART2 at CCLK */
    SysTick->LOAD = 12000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;
    LPC_PINCON->PINSEL0 = (LPC_PINCON->PINSEL0 & ~((0xFu << 4) | (3u << 20))) | (1u << 4) | (1u << 6) | (1u << 20);   /* TXD0, RXD0, TXD2 */
    LPC_PINCON->PINSEL1 = (LPC_PINCON->PINSEL1 & ~((3u << 6) | (3u << 8))) | (3u << 6) | (3u << 8);                     /* SDA1, SCL1 */
    LPC_PINCON->PINMODE1 = (LPC_PINCON->PINMODE1 & ~((3u << 6) | (3u << 8))) | (2u << 6) | (2u << 8);
    LPC_PINCON->PINSEL4 = (LPC_PINCON->PINSEL4 & ~3u) | 1u;          /* P2.0 = PWM1.1 */
    LPC_UART0->LCR = LCR_DLAB | 3; LPC_UART0->DLL = 4; LPC_UART0->DLM = 0; LPC_UART0->FDR = (8u << 4) | 5; LPC_UART0->LCR = 3; LPC_UART0->FCR = 7;   /* 115385 */
    LPC_UART2->LCR = LCR_DLAB | 3; LPC_UART2->DLL = 78; LPC_UART2->DLM = 0; LPC_UART2->LCR = 3; LPC_UART2->FCR = 7;                                 /* 9615 */
    I2C->I2SCLH = 60; I2C->I2SCLL = 60; I2C->I2CONCLR = I2C_AA | I2C_SI | I2C_STA | I2C_I2EN; I2C->I2CONSET = I2C_I2EN;
    LPC_GPIO2->FIODIR |= (1u << 2) | (1u << 3) | (1u << 4); lid(0); LPC_GPIO2->FIOSET = 1u << 2;   /* both half-bridges enabled */
    /* PWM1: 1 kHz (12 MHz / 12000), channel 1 single edge on P2.0 */
    LPC_PWM1->PR = 0; LPC_PWM1->MR0 = 12000; LPC_PWM1->MR1 = 0; LPC_PWM1->MCR = 2; LPC_PWM1->LER = 3;
    LPC_PWM1->PCR = 1u << 9; LPC_PWM1->TCR = 2; LPC_PWM1->TCR = 9;

    puts_("Dosing cell (LPC1768): PCA9685 (I2C1) -> ESC + A2212 mixer (ch 0) and valve servo (ch 1), G928 pump (PWM1.1), lid actuator (BTS7960), AC dimmer (UART2)\r\n");
    dimmer(0);
    int ok = pca_init();
    puts_(ok ? "PCA9685: 50 Hz, MODE1 = 20h (awake, auto-increment)\r\n" : "PCA9685: no answer (SDA P0.19, SCL P0.20, VCC, address 40h?)\r\n");
    pca_us(0, 1000); pca_us(1, 1000);                               /* throttle at the bottom: the ESC arms; the valve shut */
    step("ESC: 1.0 ms pulses, waiting for it to arm");
    delay_ms(2500);
    for (int cycle = 1;; cycle++) {
        puts_("--- cycle "); putn(cycle, 0); puts_(" ---\r\n");
        step("lid: opening (actuator out for 4 s)"); lid(1); delay_ms(4000); lid(0);
        step("valve: open (servo 2.0 ms)"); pca_us(1, 2000); delay_ms(500);
        step("pump: dosing 20 ml (100 % for 2.4 s)"); pump(100); delay_ms(2400); pump(0);
        step("valve: shut"); pca_us(1, 1000); delay_ms(300);
        step("mixer: 50 % for 3 s (1.5 ms)"); pca_us(0, 1500); delay_ms(3000); pca_us(0, 1000);
        step("lid: closing (actuator in for 4.5 s)"); lid(-1); delay_ms(4500); lid(0);
        step("heater lamp: up to full in 2 s, then off");
        for (int lv = 0; lv <= 255; lv += 15) { dimmer((uint8_t)lv); delay_ms(120); }
        dimmer(255); delay_ms(1000); dimmer(0);
        step("done");
        delay_ms(1000);
    }
}
