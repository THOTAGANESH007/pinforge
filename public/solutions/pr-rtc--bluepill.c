#include <stdint.h>
#include "stm32f1.h"

/* Reference solution (practice): set a DS3231 to 23:59:58 (BCD) and send the time every second from 500 ms on. */
static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }
static inline void delay_ms(uint32_t n) { uint32_t s = ms; while (ms - s < n); }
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
static int i2c_write(uint8_t addr, const uint8_t *w, int n) {
    int e = i2c_addr(addr << 1); if (e) return i2c_end(e);
    for (int i = 0; i < n; i++) { if ((e = i2c_wait(I2C_SR1_TXE))) return i2c_end(e > 0 ? 2 : -1); I2C1->DR = w[i]; }
    if (n && (e = i2c_wait(I2C_SR1_BTF))) return i2c_end(e > 0 ? 2 : -1);
    return i2c_end(0);
}
static inline int i2c_write_read(uint8_t addr, const uint8_t *w, int nw, uint8_t *r, int nr) {   /* nr = 1 or 3 and more */
    int e = i2c_addr(addr << 1); if (e) return i2c_end(e);
    for (int i = 0; i < nw; i++) { if ((e = i2c_wait(I2C_SR1_TXE))) return i2c_end(e > 0 ? 2 : -1); I2C1->DR = w[i]; }
    if ((e = i2c_wait(I2C_SR1_BTF))) return i2c_end(e > 0 ? 2 : -1);
    I2C1->CR1 |= I2C_CR1_ACK;
    if ((e = i2c_addr((addr << 1) | 1))) return i2c_end(e);
    if (nr == 1) { I2C1->CR1 &= ~I2C_CR1_ACK; I2C1->CR1 |= I2C_CR1_STOP; if (i2c_wait(I2C_SR1_RXNE)) return -1; r[0] = I2C1->DR; return 0; }
    for (int i = 0; i < nr - 3; i++) { if (i2c_wait(I2C_SR1_RXNE)) return i2c_end(-1); r[i] = I2C1->DR; }
    if (i2c_wait(I2C_SR1_BTF)) return i2c_end(-1);          /* the last three (RM0008, master receiver, N > 2) */
    I2C1->CR1 &= ~I2C_CR1_ACK; r[nr - 3] = I2C1->DR;
    if (i2c_wait(I2C_SR1_BTF)) return i2c_end(-1);
    I2C1->CR1 |= I2C_CR1_STOP; r[nr - 2] = I2C1->DR;
    if (i2c_wait(I2C_SR1_RXNE)) return -1;
    r[nr - 1] = I2C1->DR;
    uint32_t t = ms; while ((I2C1->CR1 & I2C_CR1_STOP) && ms - t < 2) { }
    return 0;
}
static void uart_init(void) {
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_USART1EN;
    gpio_cfg(GPIOA, 9, GPIO_AF_PP_2MHZ);         /* TX; RX (PA10) is a floating input after reset */
    USART1->BRR = 69;                            /* 8 MHz / 115200 */
    USART1->CR1 = (1u << 13) | (1u << 3) | (1u << 2);   /* UE, TE, RE */
}
static void uart_putc(char c) { while (!(USART1->SR & 0x80)); USART1->DR = c; }
static inline void uart_puts(const char *s) { while (*s) uart_putc(*s++); }
static inline void uart_num(uint32_t v) { char b[11]; int i = 0; do { b[i++] = '0' + v % 10; v /= 10; } while (v); while (i) uart_putc(b[--i]); }
static void bcd2(uint8_t v) { uart_putc('0' + (v >> 4)); uart_putc('0' + (v & 15)); }   /* a BCD byte is two digits */

int main(void) {
    SysTick->LOAD = 8000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;   /* 1 ms */
    uart_init();
    RCC->APB2ENR |= RCC_APB2ENR_IOPBEN;
    RCC->APB1ENR |= RCC_APB1ENR_I2C1EN;
    gpio_cfg(GPIOB, 6, GPIO_AF_OD_2MHZ); gpio_cfg(GPIOB, 7, GPIO_AF_OD_2MHZ);   /* the modules have the pull-ups */
    I2C1->CR2 = 8; I2C1->CCR = 40; I2C1->TRISE = 9;   /* 100 kHz from PCLK1 = 8 MHz */
    I2C1->CR1 = I2C_CR1_PE;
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
