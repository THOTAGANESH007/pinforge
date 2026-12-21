#include <stdint.h>
#include "lpc17xx.h"

/* Reference solution (practice): set a DS3231 to 23:59:58 (BCD) and send the time every second from 500 ms on. */
static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }
static inline void delay_ms(uint32_t n) { uint32_t s = ms; while (ms - s < n); }
#define I2C LPC_I2C2
static uint32_t wait_si(void) { uint32_t t = ms; while (!(I2C->I2CONSET & I2C_SI)) if (ms - t > 5) return 0xFFFF; return I2C->I2STAT; }
static uint32_t next_state(uint32_t clr) { I2C->I2CONCLR = clr; return wait_si(); }
static int i2c_end(int err) {                    /* STOP, then wait for the bus */
    I2C->I2CONCLR = I2C_STA; I2C->I2CONSET = I2C_STO; I2C->I2CONCLR = I2C_SI;
    uint32_t t = ms; while ((I2C->I2CONSET & I2C_STO) && ms - t < 2) { }
    return err;
}
static int i2c_write(uint8_t addr, const uint8_t *w, int n) {   /* 0 = done, 1 = no ACK for the address, 2 = no ACK for data, -1 = time-out */
    I2C->I2CONSET = I2C_STA; if (wait_si() != 0x08) return i2c_end(-1);
    I2C->I2DAT = addr << 1; uint32_t s = next_state(I2C_STA | I2C_SI);
    if (s == 0x20) return i2c_end(1);
    if (s != 0x18) return i2c_end(-1);
    for (int i = 0; i < n; i++) { I2C->I2DAT = w[i]; s = next_state(I2C_SI); if (s == 0x30) return i2c_end(2);
        if (s != 0x28) return i2c_end(-1); }
    return i2c_end(0);
}
static inline int i2c_write_read(uint8_t addr, const uint8_t *w, int nw, uint8_t *r, int nr) {
    I2C->I2CONSET = I2C_STA; if (wait_si() != 0x08) return i2c_end(-1);
    I2C->I2DAT = addr << 1; uint32_t s = next_state(I2C_STA | I2C_SI);
    if (s == 0x20) return i2c_end(1);
    if (s != 0x18) return i2c_end(-1);
    for (int i = 0; i < nw; i++) { I2C->I2DAT = w[i]; s = next_state(I2C_SI); if (s == 0x30) return i2c_end(2);
        if (s != 0x28) return i2c_end(-1); }
    I2C->I2CONSET = I2C_STA; I2C->I2CONCLR = I2C_SI; if (wait_si() != 0x10) return i2c_end(-1);
    I2C->I2DAT = (addr << 1) | 1; s = next_state(I2C_STA | I2C_SI);
    if (s == 0x48) return i2c_end(1);
    if (s != 0x40) return i2c_end(-1);
    for (int i = 0; i < nr; i++) {
        if (i < nr - 1) I2C->I2CONSET = I2C_AA; else I2C->I2CONCLR = I2C_AA;   /* ACK all but the last byte */
        if (next_state(I2C_SI) != (i < nr - 1 ? 0x50u : 0x58u)) return i2c_end(-1);
        r[i] = I2C->I2DAT;
    }
    return i2c_end(0);
}
static void uart_init(void) {
    LPC_PINCON->PINSEL0 = (LPC_PINCON->PINSEL0 & ~(0xFu << 4)) | (1u << 4) | (1u << 6);   /* P0.2 TXD0, P0.3 RXD0 */
    LPC_UART0->LCR = 0x83;                       /* 8N1, divisor latch open */
    LPC_UART0->DLL = 6; LPC_UART0->DLM = 0;
    LPC_UART0->FDR = (12u << 4) | 1u;            /* 1 MHz / (16 x 6 x 13/12) = 9615 baud */
    LPC_UART0->LCR = 0x03;                       /* close the latch */
    LPC_UART0->FCR = 7;                          /* FIFOs on */
}
static void uart_putc(char c) { while (!(LPC_UART0->LSR & 0x20)); LPC_UART0->THR = c; }
static inline void uart_puts(const char *s) { while (*s) uart_putc(*s++); }
static inline void uart_num(uint32_t v) { char b[11]; int i = 0; do { b[i++] = '0' + v % 10; v /= 10; } while (v); while (i) uart_putc(b[--i]); }
static void bcd2(uint8_t v) { uart_putc('0' + (v >> 4)); uart_putc('0' + (v & 15)); }   /* a BCD byte is two digits */

int main(void) {
    SysTick->LOAD = 4000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;   /* 1 ms */
    uart_init();
    LPC_SC->PCONP |= PCONP_PCI2C2;
    LPC_PINCON->PINSEL0 = (LPC_PINCON->PINSEL0 & ~(0xFu << 20)) | (2u << 20) | (2u << 22);   /* SDA2, SCL2 */
    LPC_PINCON->PINMODE0 = (LPC_PINCON->PINMODE0 & ~(0xFu << 20)) | (2u << 20) | (2u << 22); /* the modules have the pull-ups */
    I2C->I2SCLL = 5; I2C->I2SCLH = 5;            /* PCLK 1 MHz / 10 = 100 kHz */
    I2C->I2CONCLR = I2C_AA | I2C_SI | I2C_STA | I2C_I2EN; I2C->I2CONSET = I2C_I2EN;
    const uint8_t set[4] = {0x00, 0x58, 0x59, 0x23};  /* register 0, then seconds, minutes, hours (24-hour) */
    i2c_write(0x68, set, 4);
    uint32_t next = 500;
    for (;;) {
        if (ms >= next) {
            next += 1000;
            const uint8_t reg = 0x00;
            uint8_t t[3] = {0, 0, 0};
            if (i2c_write_read(0x68, &reg, 1, t, 3)) { uart_puts("no clock\r\n"); continue; }
            bcd2(t[2] & 0x3F); uart_putc(':'); bcd2(t[1] & 0x7F); uart_putc(':'); bcd2(t[0] & 0x7F); uart_puts("\r\n");
        }
    }
}
