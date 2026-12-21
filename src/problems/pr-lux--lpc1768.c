#include <stdint.h>
#include "lpc17xx.h"

/* Reference solution (practice): a BH1750 (0x23) on I2C2 (SDA P0.10, SCL P0.11), one measurement every 500 ms. */
static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }
static inline void delay_ms(uint32_t n) { uint32_t s = ms; while (ms - s < n); }
#define I2C LPC_I2C2
static uint32_t wait_si(void) { uint32_t t = ms; while (!(I2C->I2CONSET & I2C_SI)) if (ms - t > 5) return 0xFFFF; return I2C->I2STAT; }
static uint32_t next_state(uint32_t clr) { I2C->I2CONCLR = clr; return wait_si(); }
static int end(int err) { I2C->I2CONCLR = I2C_STA; I2C->I2CONSET = I2C_STO; I2C->I2CONCLR = I2C_SI; uint32_t t = ms; while ((I2C->I2CONSET & I2C_STO) && ms - t < 2) { } return err; }
static int i2c_write1(uint8_t addr, uint8_t b) {      /* START, address + W, one byte, STOP */
    I2C->I2CONSET = I2C_STA; if (wait_si() != 0x08) return end(-1);
    I2C->I2DAT = addr << 1; if (next_state(I2C_STA | I2C_SI) != 0x18) return end(1);
    I2C->I2DAT = b;         if (next_state(I2C_SI) != 0x28) return end(2);
    return end(0);
}
static int i2c_read2(uint8_t addr, uint8_t *r) {      /* START, address + R, ACK the first byte, NACK the second, STOP */
    I2C->I2CONSET = I2C_STA; if (wait_si() != 0x08) return end(-1);
    I2C->I2DAT = (addr << 1) | 1; if (next_state(I2C_STA | I2C_SI) != 0x40) return end(1);
    I2C->I2CONSET = I2C_AA; if (next_state(I2C_SI) != 0x50) return end(-1); r[0] = I2C->I2DAT;
    I2C->I2CONCLR = I2C_AA; if (next_state(I2C_SI) != 0x58) return end(-1); r[1] = I2C->I2DAT;
    return end(0);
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

int main(void) {
    SysTick->LOAD = 4000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;   /* 1 ms */
    uart_init();
    LPC_SC->PCONP |= PCONP_PCI2C2;
    LPC_PINCON->PINSEL0 = (LPC_PINCON->PINSEL0 & ~(0xFu << 20)) | (2u << 20) | (2u << 22);   /* SDA2, SCL2 */
    LPC_PINCON->PINMODE0 = (LPC_PINCON->PINMODE0 & ~(0xFu << 20)) | (2u << 20) | (2u << 22); /* the module has the pull-ups */
    I2C->I2SCLL = 5; I2C->I2SCLH = 5;            /* PCLK 1 MHz / 10 = 100 kHz */
    I2C->I2CONCLR = I2C_AA | I2C_SI | I2C_STA | I2C_I2EN; I2C->I2CONSET = I2C_I2EN;
    uint32_t next = 0;
    for (;;) {
        if (ms >= next) {
            next += 500;
            uint8_t r[2] = {0, 0};
            i2c_write1(0x23, 0x01);              /* power on */
            i2c_write1(0x23, 0x20);              /* one high-resolution measurement (120 ms, 180 ms at most) */
            delay_ms(180);
            if (i2c_read2(0x23, r)) uart_puts("no sensor\r\n");
            else { uart_puts("lux = "); uart_num((((uint32_t)r[0] << 8) | r[1]) * 10u / 12u); uart_puts("\r\n"); }
        }
    }
}
