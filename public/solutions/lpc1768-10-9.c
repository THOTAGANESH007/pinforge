#include <stdint.h>
#include "lpc17xx.h"

/* Module test 10: weather station. I2C2 (SDA P0.10, SCL P0.11) at 100 kHz with a DS3231 module (0x68: temperature in
   registers 0x11 and 0x12) and a BH1750 light sensor (0x23). Every second: "temp T C, light L lx". A sensor that does
   not answer is reported and the station goes on; when the light sensor comes back it is set up again. CCLK = 4 MHz. */
#define I2C LPC_I2C2
static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }
static void putc_(char c) { while (!(LPC_UART0->LSR & LSR_THRE)); LPC_UART0->THR = c; }
static void puts_(const char *s) { while (*s) putc_(*s++); }
static void put_uint(uint32_t v) { char b[10]; int n = 0; do { b[n++] = '0' + v % 10; v /= 10; } while (v); while (n) putc_(b[--n]); }

static uint32_t wait_si(void) { uint32_t t = ms; while (!(I2C->I2CONSET & I2C_SI)) if (ms - t > 5) return 0xFFFF; return I2C->I2STAT; }
static uint32_t next(uint32_t clr) { I2C->I2CONCLR = clr; return wait_si(); }
static int end(int err) {
    I2C->I2CONCLR = I2C_STA; I2C->I2CONSET = I2C_STO; I2C->I2CONCLR = I2C_SI;
    uint32_t t = ms; while ((I2C->I2CONSET & I2C_STO) && ms - t < 2) { }
    return err;
}
/* write nw bytes, then read nr bytes (a repeated START between); 0 = done, else where it failed */
static int i2c_xfer(uint8_t addr, const uint8_t *w, int nw, uint8_t *r, int nr) {
    I2C->I2CONSET = I2C_STA;
    if (wait_si() != 0x08) return end(1);
    if (nw) {
        I2C->I2DAT = addr << 1; if (next(I2C_STA | I2C_SI) != 0x18) return end(2);   /* no ACK: not there */
        for (int i = 0; i < nw; i++) { I2C->I2DAT = w[i]; if (next(I2C_SI) != 0x28) return end(3); }
        if (nr) { I2C->I2CONSET = I2C_STA; I2C->I2CONCLR = I2C_SI; if (wait_si() != 0x10) return end(4); }
    }
    if (nr) {
        I2C->I2DAT = (addr << 1) | 1; if (next(I2C_STA | I2C_SI) != 0x40) return end(5);
        for (int i = 0; i < nr; i++) {
            if (i < nr - 1) I2C->I2CONSET = I2C_AA; else I2C->I2CONCLR = I2C_AA;
            if (next(I2C_SI) != (i < nr - 1 ? 0x50u : 0x58u)) return end(6);
            r[i] = I2C->I2DAT;
        }
    }
    return end(0);
}

int main(void) {
    LPC_PINCON->PINSEL0 = (LPC_PINCON->PINSEL0 & ~(0xFu << 4)) | (1u << 4) | (1u << 6);
    LPC_UART0->LCR = LCR_DLAB | 3; LPC_UART0->DLL = 6; LPC_UART0->DLM = 0;
    LPC_UART0->FDR = (12u << 4) | 1; LPC_UART0->LCR = 3; LPC_UART0->FCR = 7;
    SysTick->LOAD = 4000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;
    LPC_SC->PCONP |= PCONP_PCI2C2;
    LPC_PINCON->PINSEL0 = (LPC_PINCON->PINSEL0 & ~(0xFu << 20)) | (2u << 20) | (2u << 22);   /* SDA2, SCL2 */
    LPC_PINCON->PINMODE0 = (LPC_PINCON->PINMODE0 & ~(0xFu << 20)) | (2u << 20) | (2u << 22); /* the modules have pull-ups */
    I2C->I2SCLL = 5; I2C->I2SCLH = 5;           /* PCLK 1 MHz / (5 + 5) = 100 kHz */
    I2C->I2CONCLR = I2C_AA | I2C_SI | I2C_STA | I2C_I2EN; I2C->I2CONSET = I2C_I2EN;
    puts_("weather station\r\n");

    const uint8_t cont_h = 0x10, temp_reg = 0x11;
    int lux_ok = !i2c_xfer(0x23, &cont_h, 1, 0, 0);   /* BH1750: measure continuously, 1 lx */
    uint32_t next_at = 500;
    for (;;) {
        while (ms < next_at) { }
        next_at += 1000;
        uint8_t r[2];
        puts_("temp ");
        if (i2c_xfer(0x68, &temp_reg, 1, r, 2)) puts_("sensor missing");
        else {
            int32_t q = (int32_t)(int8_t)r[0] * 4 + (r[1] >> 6);   /* quarters of a degree, signed */
            if (q < 0) { putc_('-'); q = -q; }
            put_uint(q / 4); putc_('.'); put_uint((q % 4) * 25 / 10); put_uint((q % 4) * 25 % 10); puts_(" C");
        }
        puts_(", light ");
        if (!lux_ok) {                          /* it was missing: set it up again if it is back */
            lux_ok = !i2c_xfer(0x23, &cont_h, 1, 0, 0);
            puts_(lux_ok ? "sensor starting" : "sensor missing");
        } else if (i2c_xfer(0x23, 0, 0, r, 2)) { lux_ok = 0; puts_("sensor missing"); }
        else { put_uint(((r[0] << 8) | r[1]) * 10 / 12); puts_(" lx"); }
        puts_("\r\n");
    }
}
