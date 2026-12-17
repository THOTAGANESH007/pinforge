#include <stdint.h>
#include "lpc17xx.h"

/* Tank filling on the LPC1768: a 12 V pump and a solenoid valve fill a tank between two float switches, while a pressure transmitter watches the
   pump's line.
     Pump:  12 V diaphragm pump through an IRLZ44N; its gate on P2.0 = PWM1.1 (1 kHz), so the pump starts softly (0 to 100 % in 1 s).
     Valve: 12 V solenoid valve (normally closed) through a second IRLZ44N, gate on P2.1. 10 k from each gate to GND keeps them off at reset.
     Level: two float switches, each between a pin and GND (the pins' own pull-ups, on after reset), closed while the water lifts the float:
              LOW switch (6 cm) on P2.2, HIGH switch (16 cm) on P2.3: LOW = the water is above it. A level must hold for 200 ms (the waves chatter).
     Pressure: a 0-10 bar 4-20 mA transmitter on a 24 V loop, read by a 4-20 mA receiver board (INA196 + ADS1115) on I2C2 (P0.10 SDA2, P0.11 SCL2),
            address 0x48, powered by the 5 V supply part (the board has no 5 V pin): about 1607.7 counts a mA, bar = (mA - 4) / 1.6.
   Control: the pump and the valve run until the HIGH switch says full and start again when the water falls below the LOW switch.
   Protection: the pump stops and stays off if the pressure stays above 2.0 bar for half a second (outlet blocked) or the loop current falls below
   3.8 mA (a broken transmitter wire). Messages on UART0 at 9600 baud, twice a second. CCLK = 4 MHz (internal RC), PCLK = 1 MHz. */

#define P_MAX  2.0f
#define MA_MIN 3.8f

enum tank_state { WAITING, FILLING, STOPPED };
static volatile uint32_t ms;
static volatile uint8_t low_wet, high_wet;
static uint8_t low_n, high_n;
void SysTick_Handler(void) {
    ms++;
    if (ms % 10 == 0) {                                  /* every 10 ms: a new level must be seen 20 times in a row (200 ms) */
        uint32_t p = LPC_GPIO2->FIOPIN; uint8_t l = !(p & (1u << 2)), h = !(p & (1u << 3));
        if (l != low_wet) { if (++low_n >= 20) { low_wet = l; low_n = 0; } } else low_n = 0;
        if (h != high_wet) { if (++high_n >= 20) { high_wet = h; high_n = 0; } } else high_n = 0;
    }
}
static void delay_ms(uint32_t d) { uint32_t t = ms + d; while ((int32_t)(ms - t) < 0) { } }
static void putc_(char c) { while (!(LPC_UART0->LSR & LSR_THRE)); LPC_UART0->THR = c; }
static void puts_(const char *s) { while (*s) putc_(*s++); }
static void put2(int32_t v) {
    if (v < 0) { putc_('-'); v = -v; }
    char b[12]; int i = 0; int32_t w = v / 100; do { b[i++] = (char)('0' + w % 10); w /= 10; } while (w);
    while (i) putc_(b[--i]);
    putc_('.'); putc_((char)('0' + (v / 10) % 10)); putc_((char)('0' + v % 10));
}
static void putu(uint32_t v) { char b[11]; int i = 0; do { b[i++] = (char)('0' + v % 10); v /= 10; } while (v); while (i) putc_(b[--i]); }

/* ---- I2C2 master, 100 kHz: 0 = ok, 1 = NACK, 2 = bus fault ---- */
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
#define ADS 0x48
static int ads_write3(uint8_t reg, uint8_t hi, uint8_t lo) {
    I2C->I2CONSET = I2C_STA;
    int r = addr_phase(ADS << 1, 0x18); if (r) return r;
    uint8_t b[3] = { reg, hi, lo };
    for (int i = 0; i < 3; i++) { I2C->I2DAT = b[i]; uint32_t s = go(I2C_SI); if (s != 0x28) return fail(s); }
    stop(); return 0;
}
static int ads_reg(uint8_t reg, uint16_t *v) {
    I2C->I2CONSET = I2C_STA;
    int r = addr_phase(ADS << 1, 0x18); if (r) return r;
    I2C->I2DAT = reg; uint32_t s = go(I2C_SI); if (s != 0x28) return fail(s);
    I2C->I2CONSET = I2C_STA; go(I2C_SI);                 /* repeated START */
    r = addr_phase((ADS << 1) | 1, 0x40); if (r) return r;
    I2C->I2CONSET = I2C_AA; s = go(I2C_SI); if (s != 0x50) return fail(s); uint8_t hi = (uint8_t)I2C->I2DAT;
    I2C->I2CONCLR = I2C_AA; s = go(I2C_SI); if (s != 0x58) return fail(s); uint8_t lo = (uint8_t)I2C->I2DAT;
    stop(); *v = (uint16_t)((hi << 8) | lo); return 0;
}
static int loop_ma(float *ma) {
    if (ads_write3(0x01, 0xC5, 0x83)) return 1;          /* start, AIN0 to GND, +-2.048 V, single-shot, 128 a second */
    uint16_t cfg = 0; uint32_t t0 = ms;
    do { if (ads_reg(0x01, &cfg)) return 1; } while (!(cfg & 0x8000) && ms - t0 < 30);
    uint16_t raw; if (ads_reg(0x00, &raw)) return 1;
    *ma = (float)(int16_t)raw / 1607.7f; return 0;
}

static void pump(uint32_t pct) { LPC_PWM1->MR1 = pct * 10; LPC_PWM1->LER = 2; }   /* MR0 = 1000 */
static void valve(int on) { if (on) LPC_GPIO2->FIOSET = 1u << 1; else LPC_GPIO2->FIOCLR = 1u << 1; }

int main(void) {
    SysTick->LOAD = 4000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;
    LPC_PINCON->PINSEL0 |= (1u << 4) | (1u << 6);
    LPC_UART0->LCR = LCR_DLAB | 3; LPC_UART0->DLL = 6; LPC_UART0->DLM = 0; LPC_UART0->FDR = (12u << 4) | 1; LPC_UART0->LCR = 3; LPC_UART0->FCR = 7;

    /* float switches on P2.2 / P2.3: inputs, pull-ups on (the reset state); valve on P2.1 */
    LPC_GPIO2->FIODIR = (LPC_GPIO2->FIODIR & ~((1u << 2) | (1u << 3))) | (1u << 1); valve(0);
    delay_ms(2); { uint32_t p = LPC_GPIO2->FIOPIN; low_wet = !(p & (1u << 2)); high_wet = !(p & (1u << 3)); }

    /* pump: PWM1.1 on P2.0, 1 MHz / 1000 = 1 kHz */
    LPC_PINCON->PINSEL4 = (LPC_PINCON->PINSEL4 & ~3u) | 1u;
    LPC_PWM1->PR = 0; LPC_PWM1->MR0 = 1000; LPC_PWM1->MR1 = 0; LPC_PWM1->MCR = 2; LPC_PWM1->LER = 3;
    LPC_PWM1->PCR = 1u << 9; LPC_PWM1->TCR = 2; LPC_PWM1->TCR = 9;

    /* I2C2 at 100 kHz for the receiver (it has its own pull-ups) */
    LPC_SC->PCONP |= PCONP_PCI2C2;
    LPC_PINCON->PINSEL0 = (LPC_PINCON->PINSEL0 & ~((3u << 20) | (3u << 22))) | (2u << 20) | (2u << 22);
    LPC_PINCON->PINMODE0 = (LPC_PINCON->PINMODE0 & ~((3u << 20) | (3u << 22))) | (2u << 20) | (2u << 22);
    I2C->I2SCLH = 5; I2C->I2SCLL = 5;
    I2C->I2CONCLR = I2C_AA | I2C_SI | I2C_STA | I2C_I2EN; I2C->I2CONSET = I2C_I2EN;

    puts_("Tank filling: pump + valve, float switches LOW (P2.2) and HIGH (P2.3), 4-20 mA pressure on I2C2\r\n");
    delay_ms(300);

    enum tank_state state = high_wet ? WAITING : FILLING;
    uint32_t duty = 0, t_ctl = ms, t_print = ms, high_p = 0;
    const char *why = "";
    float ma = 0.0f, bar = 0.0f;
    if (state == FILLING) { puts_("Not full at start: filling to the HIGH switch\r\n"); valve(1); }
    for (;;) {
        if (ms - t_ctl >= 50) {
            t_ctl = ms;
            int err = loop_ma(&ma); bar = (ma - 4.0f) / 1.6f;
            if (state == FILLING) {
                if (duty < 100) { duty += 5; pump(duty); }
                if (err || ma < MA_MIN) { why = err ? "the receiver does not answer on I2C" : "loop current below 3.8 mA: transmitter wire broken"; state = STOPPED; }
                else if (bar > P_MAX) { if (++high_p >= 10) { why = "pressure above 2.0 bar: outlet blocked (did the valve open?)"; state = STOPPED; } }
                else high_p = 0;
                if (state == STOPPED) { pump(0); duty = 0; valve(0); puts_("STOP: "); puts_(why); puts_(". Pump off until reset.\r\n"); }
                else if (high_wet) { pump(0); duty = 0; valve(0); state = WAITING; puts_("HIGH switch: tank full, pump off, valve closed\r\n"); }
            } else if (state == WAITING) {
                if (!low_wet) { valve(1); state = FILLING; high_p = 0; puts_("LOW switch: tank low, filling\r\n"); }
            }
        }
        if (ms - t_print >= 500) {
            t_print = ms;
            puts_("P = "); put2((int32_t)(bar * 100.0f)); puts_(" bar ("); put2((int32_t)(ma * 100.0f)); puts_(" mA)  pump ");
            putu(duty); puts_(" %  tank: "); puts_(high_wet ? "full" : low_wet ? "between the switches" : "below LOW");
            puts_(state == FILLING ? "  filling\r\n" : state == WAITING ? "  waiting\r\n" : "  STOPPED\r\n");
        }
    }
}
