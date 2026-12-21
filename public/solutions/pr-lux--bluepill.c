#include <stdint.h>
#include "stm32f1.h"

/* Reference solution (practice): a BH1750 (0x23) on I2C1 (SCL PB6, SDA PB7), one measurement every 500 ms. */
static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }
static inline void delay_ms(uint32_t n) { uint32_t s = ms; while (ms - s < n); }
/* wait for one of the flags in SR1: 0 when it came, 1 on a NACK, 2 after 5 ms */
static int wait_sr1(uint32_t flag) {
    uint32_t t = ms;
    for (;;) { uint32_t s = I2C1->SR1; if (s & flag) return 0; if (s & I2C_SR1_AF) return 1; if (ms - t > 5) return 2; }
}
static int end(int err) { I2C1->SR1 &= ~I2C_SR1_AF; I2C1->CR1 |= I2C_CR1_STOP; uint32_t t = ms; while ((I2C1->CR1 & I2C_CR1_STOP) && ms - t < 5) { } return err; }
static int i2c_write1(uint8_t addr, uint8_t b) {      /* START, address + W, one byte, STOP */
    I2C1->CR1 |= I2C_CR1_START; if (wait_sr1(I2C_SR1_SB)) return end(1);
    I2C1->DR = addr << 1;       if (wait_sr1(I2C_SR1_ADDR)) return end(2);
    (void)I2C1->SR2;
    I2C1->DR = b;               if (wait_sr1(I2C_SR1_BTF)) return end(3);
    return end(0);
}
static int i2c_read2(uint8_t addr, uint8_t *r) {      /* two bytes: the POS method (RM0008, master receiver) */
    I2C1->CR1 |= I2C_CR1_ACK | I2C_CR1_POS;
    I2C1->CR1 |= I2C_CR1_START; if (wait_sr1(I2C_SR1_SB)) return end(1);
    I2C1->DR = (addr << 1) | 1; if (wait_sr1(I2C_SR1_ADDR)) return end(2);
    (void)I2C1->SR2;
    I2C1->CR1 &= ~I2C_CR1_ACK;
    if (wait_sr1(I2C_SR1_BTF)) return end(3);
    I2C1->CR1 |= I2C_CR1_STOP;
    r[0] = I2C1->DR; r[1] = I2C1->DR;
    uint32_t t = ms; while ((I2C1->CR1 & I2C_CR1_STOP) && ms - t < 5) { }
    I2C1->CR1 &= ~I2C_CR1_POS;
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

int main(void) {
    SysTick->LOAD = 8000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;   /* 1 ms */
    uart_init();
    RCC->APB2ENR |= RCC_APB2ENR_IOPBEN;
    RCC->APB1ENR |= RCC_APB1ENR_I2C1EN;
    gpio_cfg(GPIOB, 6, GPIO_AF_OD_2MHZ); gpio_cfg(GPIOB, 7, GPIO_AF_OD_2MHZ);   /* the module has the pull-ups */
    I2C1->CR2 = 8; I2C1->CCR = 40; I2C1->TRISE = 9;   /* 100 kHz from PCLK1 = 8 MHz */
    I2C1->CR1 = I2C_CR1_PE;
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
