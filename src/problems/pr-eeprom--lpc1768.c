#include <stdint.h>
#include "lpc17xx.h"

/* A 24C32 EEPROM (4 KB, 32-byte pages, I2C address 0x50) on I2C2: SDA P0.10, SCL P0.11, 100 kHz.
   UART0 (P0.2) at 9600 baud. CCLK = 4 MHz, PCLK = 1 MHz. The I2C functions below are done: the EEPROM part is yours. */
#define I2C LPC_I2C2
static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }
static void putc_(char c) { while (!(LPC_UART0->LSR & LSR_THRE)); LPC_UART0->THR = c; }
static void puts_(const char *s) { while (*s) putc_(*s++); }

static uint32_t wait_si(void) { uint32_t t = ms; while (!(I2C->I2CONSET & I2C_SI)) if (ms - t > 5) return 0xFFFF; return I2C->I2STAT; }
static uint32_t next(uint32_t clr) { I2C->I2CONCLR = clr; return wait_si(); }
static int end(int err) {                        /* STOP, then wait for the bus */
    I2C->I2CONCLR = I2C_STA; I2C->I2CONSET = I2C_STO; I2C->I2CONCLR = I2C_SI;
    uint32_t t = ms; while ((I2C->I2CONSET & I2C_STO) && ms - t < 2) { }
    return err;
}
/* START, address + W, n bytes (n may be 0), STOP.
   0 = done, 1 = the address got no ACK (the chip is busy or absent), 2 = a data byte got no ACK, -1 = time-out */
static int i2c_write(uint8_t addr, const uint8_t *w, int n) {
    I2C->I2CONSET = I2C_STA; if (wait_si() != 0x08) return end(-1);
    I2C->I2DAT = addr << 1; uint32_t s = next(I2C_STA | I2C_SI);
    if (s == 0x20) return end(1); if (s != 0x18) return end(-1);
    for (int i = 0; i < n; i++) { I2C->I2DAT = w[i]; s = next(I2C_SI); if (s == 0x30) return end(2); if (s != 0x28) return end(-1); }
    return end(0);
}
/* write nw bytes, repeated START, read nr bytes, STOP. Same results as i2c_write. */
static int i2c_write_read(uint8_t addr, const uint8_t *w, int nw, uint8_t *r, int nr) {
    I2C->I2CONSET = I2C_STA; if (wait_si() != 0x08) return end(-1);
    I2C->I2DAT = addr << 1; uint32_t s = next(I2C_STA | I2C_SI);
    if (s == 0x20) return end(1); if (s != 0x18) return end(-1);
    for (int i = 0; i < nw; i++) { I2C->I2DAT = w[i]; s = next(I2C_SI); if (s == 0x30) return end(2); if (s != 0x28) return end(-1); }
    I2C->I2CONSET = I2C_STA; I2C->I2CONCLR = I2C_SI; if (wait_si() != 0x10) return end(-1);
    I2C->I2DAT = (addr << 1) | 1; s = next(I2C_STA | I2C_SI);
    if (s == 0x48) return end(1); if (s != 0x40) return end(-1);
    for (int i = 0; i < nr; i++) {
        if (i < nr - 1) I2C->I2CONSET = I2C_AA; else I2C->I2CONCLR = I2C_AA;   /* ACK all but the last byte */
        if (next(I2C_SI) != (i < nr - 1 ? 0x50u : 0x58u)) return end(-1);
        r[i] = I2C->I2DAT;
    }
    return end(0);
}

#define EE 0x50
/* ACK polling: while the EEPROM writes a page (up to 5 ms) it does not answer its address. 0 = ready, -1 = gave up after 20 ms */
static int ee_ready(void) {
    uint32_t t = ms;
    for (;;) { int e = i2c_write(EE, 0, 0); if (e == 0) return 0; if (e != 1 || ms - t > 20) return -1; }
}
/* write n bytes from address mem: one page write per page touched (a page write wraps inside its 32-byte page) */
static int ee_write(uint16_t mem, const uint8_t *d, int n) {
    while (n > 0) {
        int room = 32 - (mem % 32), k = n < room ? n : room;
        uint8_t b[34];
        b[0] = mem >> 8; b[1] = mem & 0xFF;
        for (int i = 0; i < k; i++) b[2 + i] = d[i];
        if (ee_ready() || i2c_write(EE, b, 2 + k)) return -1;
        mem += k; d += k; n -= k;
    }
    return 0;
}
/* random read: the address as a write, then a repeated START and n bytes (sequential read) */
static int ee_read(uint16_t mem, uint8_t *d, int n) {
    uint8_t a[2] = { mem >> 8, mem & 0xFF };
    if (ee_ready()) return -1;
    return i2c_write_read(EE, a, 2, d, n);
}

static const char MSG[41] = "PinForge: this line lives in the EEPROM.";   /* 40 characters */

int main(void) {
    LPC_PINCON->PINSEL0 = (LPC_PINCON->PINSEL0 & ~(0xFu << 4)) | (1u << 4) | (1u << 6);   /* TXD0, RXD0 */
    LPC_UART0->LCR = LCR_DLAB | 3; LPC_UART0->DLL = 6; LPC_UART0->DLM = 0;
    LPC_UART0->FDR = (12u << 4) | 1; LPC_UART0->LCR = 3; LPC_UART0->FCR = 7;
    SysTick->LOAD = 4000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;
    LPC_SC->PCONP |= PCONP_PCI2C2;
    LPC_PINCON->PINSEL0 = (LPC_PINCON->PINSEL0 & ~(0xFu << 20)) | (2u << 20) | (2u << 22);   /* SDA2, SCL2 */
    LPC_PINCON->PINMODE0 = (LPC_PINCON->PINMODE0 & ~(0xFu << 20)) | (2u << 20) | (2u << 22); /* the module has pull-ups */
    I2C->I2SCLL = 5; I2C->I2SCLH = 5;           /* PCLK 1 MHz / (5 + 5) = 100 kHz */
    I2C->I2CONCLR = I2C_AA | I2C_SI | I2C_STA | I2C_I2EN; I2C->I2CONSET = I2C_I2EN;

    uint8_t back[40];
    if (ee_write(0x0010, (const uint8_t *)MSG, 40) || ee_read(0x0010, back, 40)) { puts_("eeprom error\r\n"); for (;;) { } }
    for (int i = 0; i < 40; i++) putc_(back[i]);
    puts_("\r\n");
    int same = 1;
    for (int i = 0; i < 40; i++) if (back[i] != (uint8_t)MSG[i]) same = 0;
    puts_(same ? "verify ok\r\n" : "verify failed\r\n");
    for (;;) { }
}
