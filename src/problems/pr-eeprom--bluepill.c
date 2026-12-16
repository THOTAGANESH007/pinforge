#include <stdint.h>
#include "stm32f1.h"

/* A 24C32 EEPROM (4 KB, 32-byte pages, I2C address 0x50) on I2C1: SCL PB6, SDA PB7, 100 kHz.
   USART1 (PA9) at 115200 baud. 8 MHz HSI. The I2C functions below are done: the EEPROM part is yours. */
static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }
static void putc_(char c) { while (!(USART1->SR & 0x80)); USART1->DR = c; }
static void puts_(const char *s) { while (*s) putc_(*s++); }

static int i2c_wait(uint32_t flag) {             /* 0 = the flag came, 1 = NACK (AF), -1 = time-out */
    uint32_t t = ms;
    while (!(I2C1->SR1 & flag)) { if (I2C1->SR1 & I2C_SR1_AF) return 1; if (ms - t > 5) return -1; }
    return 0;
}
static int i2c_end(int err) {                    /* STOP (and clear AF after a NACK), then wait for the bus */
    I2C1->SR1 &= ~I2C_SR1_AF; I2C1->CR1 |= I2C_CR1_STOP;
    uint32_t t = ms; while ((I2C1->CR1 & I2C_CR1_STOP) && ms - t < 2) { }
    return err;
}
static int i2c_addr(uint8_t a) {                 /* START and an address byte: 0, 1 (no ACK) or -1 */
    I2C1->CR1 |= I2C_CR1_START; if (i2c_wait(I2C_SR1_SB)) return -1;
    I2C1->DR = a; int e = i2c_wait(I2C_SR1_ADDR); if (e) return e;
    (void)I2C1->SR2; return 0;                   /* SR1 then SR2 clears ADDR */
}
/* START, address + W, n bytes (n may be 0), STOP.
   0 = done, 1 = the address got no ACK (the chip is busy or absent), 2 = a data byte got no ACK, -1 = time-out */
static int i2c_write(uint8_t addr, const uint8_t *w, int n) {
    int e = i2c_addr(addr << 1); if (e) return i2c_end(e);
    for (int i = 0; i < n; i++) { if ((e = i2c_wait(I2C_SR1_TXE))) return i2c_end(e > 0 ? 2 : -1); I2C1->DR = w[i]; }
    if (n && (e = i2c_wait(I2C_SR1_BTF))) return i2c_end(e > 0 ? 2 : -1);
    return i2c_end(0);
}
/* write nw bytes, repeated START, read nr bytes (nr = 1 or 3 and more), STOP. Same results as i2c_write. */
static int i2c_write_read(uint8_t addr, const uint8_t *w, int nw, uint8_t *r, int nr) {
    int e = i2c_addr(addr << 1); if (e) return i2c_end(e);
    for (int i = 0; i < nw; i++) { if ((e = i2c_wait(I2C_SR1_TXE))) return i2c_end(e > 0 ? 2 : -1); I2C1->DR = w[i]; }
    if ((e = i2c_wait(I2C_SR1_BTF))) return i2c_end(e > 0 ? 2 : -1);
    I2C1->CR1 |= I2C_CR1_ACK;
    if ((e = i2c_addr((addr << 1) | 1))) return i2c_end(e);
    if (nr == 1) {                               /* one byte: NACK it and ask for STOP before it comes */
        I2C1->CR1 &= ~I2C_CR1_ACK; I2C1->CR1 |= I2C_CR1_STOP;
        if (i2c_wait(I2C_SR1_RXNE)) return -1; r[0] = I2C1->DR; return 0;
    }
    for (int i = 0; i < nr - 3; i++) { if (i2c_wait(I2C_SR1_RXNE)) return i2c_end(-1); r[i] = I2C1->DR; }
    if (i2c_wait(I2C_SR1_BTF)) return i2c_end(-1);          /* the last three (RM0008, master receiver, N > 2) */
    I2C1->CR1 &= ~I2C_CR1_ACK; r[nr - 3] = I2C1->DR;
    if (i2c_wait(I2C_SR1_BTF)) return i2c_end(-1);
    I2C1->CR1 |= I2C_CR1_STOP; r[nr - 2] = I2C1->DR;
    if (i2c_wait(I2C_SR1_RXNE)) return -1; r[nr - 1] = I2C1->DR;
    uint32_t t = ms; while ((I2C1->CR1 & I2C_CR1_STOP) && ms - t < 2) { }
    return 0;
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
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_IOPBEN | RCC_APB2ENR_USART1EN;
    RCC->APB1ENR |= RCC_APB1ENR_I2C1EN;
    gpio_cfg(GPIOA, 9, GPIO_AF_PP_2MHZ); USART1->BRR = 69; USART1->CR1 = (1u << 13) | (1u << 3);
    SysTick->LOAD = 8000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;
    gpio_cfg(GPIOB, 6, GPIO_AF_OD_2MHZ); gpio_cfg(GPIOB, 7, GPIO_AF_OD_2MHZ);
    I2C1->CR2 = 8; I2C1->CCR = 40; I2C1->TRISE = 9; I2C1->CR1 = I2C_CR1_PE;   /* 100 kHz from PCLK1 = 8 MHz */

    uint8_t back[40];
    if (ee_write(0x0010, (const uint8_t *)MSG, 40) || ee_read(0x0010, back, 40)) { puts_("eeprom error\r\n"); for (;;) { } }
    for (int i = 0; i < 40; i++) putc_(back[i]);
    puts_("\r\n");
    int same = 1;
    for (int i = 0; i < 40; i++) if (back[i] != (uint8_t)MSG[i]) same = 0;
    puts_(same ? "verify ok\r\n" : "verify failed\r\n");
    for (;;) { }
}
