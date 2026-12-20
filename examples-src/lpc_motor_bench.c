/* LPC1768 motor test bench: a 12 V DC motor's speed measured two ways, its shaft angle, and its current, voltage and power.
     Motor: 12 V DC motor, low side IRLZ44N MOSFET with its gate on P2.0 = PWM1.1 at 1 kHz (10 k gate to GND keeps it off at reset).
     INA226 (CJMCU-226): 3.3 V, I2C2 (P0.10 SDA2, P0.11 SCL2), address 40h. The 12 V supply into IN+, IN- to the motor; VBS to IN-. CAL = 512 (0.1 mA a bit).
     AS5600 (magnet on the shaft): 3.3 V, the same I2C2 bus, address 36h, DIR to GND. ANGLE (0Eh-0Fh), STATUS (0Bh).
     A3144 hall switch (KY-003): 5 V from the 5 V supply part, S on P2.12 (5 V tolerant), one LOW pulse a turn.
     Slotted optical sensor (LM393): 3.3 V, a 20-slot disc on the shaft, D0 on P2.13, 20 pulses a turn.
   Speed: TIMER0 counts 10 kHz (0.1 ms); a falling edge on P2.12 or P2.13 (GPIO interrupt, EINT3) takes the time since the last one:
   r/min = 600000 / (pulses a turn x the period in 0.1 ms). No pulse for a second = stopped.
   The bench runs a cycle: 30 % for 3 s, 60 % for 3 s, 100 % for 4 s, off for 3 s. Above 700 mA (a jam) the motor is stopped for good.
   Messages on UART0 at 9600 baud, twice a second. CCLK = 4 MHz (internal RC), PCLK = 1 MHz. */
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
void SysTick_Handler(void) { ms++; }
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
static volatile uint32_t t_slot, t_hall, per_slot, per_hall, ms_slot, ms_hall, n_slot, n_hall;
void EINT3_IRQHandler(void) {                            /* GPIO interrupts share the EINT3 vector */
    uint32_t f = LPC_GPIOINT->IO2IntStatF, t = LPC_TIM0->TC;
    LPC_GPIOINT->IO2IntClr = f;
    if (f & (1u << 13)) { if (n_slot) per_slot = t - t_slot; t_slot = t; ms_slot = ms; n_slot++; }
    if (f & (1u << 12)) { if (n_hall) per_hall = t - t_hall; t_hall = t; ms_hall = ms; n_hall++; }
}
static uint32_t rpm_of(uint32_t per, uint32_t last, uint32_t n, uint32_t per_turn) {
    if (n < 2 || ms - last > 1000 || !per) return 0;
    return 600000u / (per_turn * per);
}
static int ina_wr(uint8_t reg, uint16_t v) { uint8_t b[3] = { reg, (uint8_t)(v >> 8), (uint8_t)v }; return i2c_wr(0x40, b, 3, 1); }
static int ina_rd(uint8_t reg, int16_t *v) { uint8_t b[2]; int r = rd(0x40, reg, b, 2); if (!r) *v = (int16_t)((b[0] << 8) | b[1]); return r; }
static void duty(uint32_t pct) { LPC_PWM1->MR1 = pct * 10; LPC_PWM1->LER = 2; }   /* MR0 = 1000 */

int main(void) {
    SysTick->LOAD = 4000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;
    uart0_init();
    /* motor: PWM1.1 on P2.0, 1 MHz / 1000 = 1 kHz */
    LPC_PINCON->PINSEL4 = (LPC_PINCON->PINSEL4 & ~3u) | 1u;
    LPC_PWM1->PR = 0; LPC_PWM1->MR0 = 1000; LPC_PWM1->MR1 = 0; LPC_PWM1->MCR = 2; LPC_PWM1->LER = 3;
    LPC_PWM1->PCR = 1u << 9; LPC_PWM1->TCR = 2; LPC_PWM1->TCR = 9;
    /* TIMER0 free-running at 10 kHz: 1 MHz / 100 */
    LPC_SC->PCONP |= PCONP_PCTIM0; LPC_TIM0->PR = 99; LPC_TIM0->TCR = 2; LPC_TIM0->TCR = 1;
    /* the pulse inputs P2.12 (hall board) and P2.13 (slotted sensor): their modules pull them up; falling edges */
    LPC_GPIOINT->IO2IntEnF |= (1u << 12) | (1u << 13); NVIC_EnableIRQ(EINT3_IRQn);
    i2c_init();

    puts_("Motor bench: PWM1.1 on P2.0, INA226 + AS5600 on I2C2, hall switch P2.12 (1 a turn), slotted sensor P2.13 (20 a turn)\r\n");
    delay_ms(20);
    int16_t id = 0;
    if (ina_rd(0xFE, &id) || (uint16_t)id != 0x5449) puts_("INA226 does not answer at 40h\r\n");
    ina_wr(0x00, 0x4327); ina_wr(0x05, 512);
    { uint8_t s; if (rd(0x36, 0x0B, &s, 1)) puts_("AS5600 does not answer at 36h\r\n"); else if (!(s & 0x20)) puts_("AS5600: no magnet\r\n"); }

    static const uint8_t pct[4] = { 30, 60, 100, 0 }; static const uint16_t len[4] = { 3000, 3000, 4000, 3000 };
    int step = 0, jam = 0; uint32_t t_step = ms, t_print = ms;
    duty(pct[0]);
    for (;;) {
        if (!jam && ms - t_step >= len[step]) { t_step = ms; step = (step + 1) & 3; duty(pct[step]); }
        if (ms - t_print < 500) continue;
        t_print = ms;
        int16_t cur = 0, bus = 0, pw = 0; uint8_t a[2] = { 0, 0 };
        int e = ina_rd(0x04, &cur) | ina_rd(0x02, &bus) | ina_rd(0x03, &pw);
        int ea = rd(0x36, 0x0E, a, 2);
        uint32_t ang10 = (uint32_t)(((a[0] & 0x0F) << 8) | a[1]) * 3600u / 4096u;
        puts_("duty "); putn(jam ? 0 : pct[step], 0); puts_(" %  speed "); putn((int32_t)rpm_of(per_slot, ms_slot, n_slot, 20), 0); puts_(" r/min (slots), ");
        putn((int32_t)rpm_of(per_hall, ms_hall, n_hall, 1), 0); puts_(" r/min (hall)  angle ");
        if (ea) puts_("--"); else putn((int32_t)ang10, 1);
        if (e) puts_("  INA226 error"); else { puts_("  I "); putn(cur, 1); puts_(" mA  V "); putn((int32_t)bus * 125 / 100, 3); puts_(" V  P "); putn((int32_t)(uint16_t)pw * 25 / 10, 0); puts_(" mW"); }
        puts_("\r\n");
        if (!jam && !e && cur > 7000) { jam = 1; duty(0); puts_("JAM: motor current above 700 mA, motor stopped\r\n"); }
    }
}
