/* Reference solution (practice, Blue Pill): weather station. I2C1 (SCL PB6, SDA PB7) at 100 kHz: a DS3231 at 0x68 (temperature in
   0x11 and 0x12) and a BH1750 at 0x23. Every transfer checks each flag and gives up on a NACK (AF) or after 5 ms, so an unplugged
   sensor is reported and the station goes on. USART1 (PA9) at 115200 baud. 8 MHz HSI, PCLK1 = 8 MHz. */
#include <stdint.h>
#include "stm32f1.h"

static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }
static void putc_(char c) { while (!(USART1->SR & 0x80)); USART1->DR = c; }
static void puts_(const char *s) { while (*s) putc_(*s++); }
static void put_uint(uint32_t v) { char b[10]; int n = 0; do { b[n++] = '0' + v % 10; v /= 10; } while (v); while (n) putc_(b[--n]); }

/* wait for one of the flags in SR1: 0 when it came, 1 on a NACK, 2 after 5 ms */
static int wait_sr1(uint32_t flag) {
    uint32_t t = ms;
    for (;;) { uint32_t s = I2C1->SR1; if (s & flag) return 0; if (s & I2C_SR1_AF) return 1; if (ms - t > 5) return 2; }
}
static int end(int err) {                       /* STOP; after an error clear AF too */
    I2C1->SR1 &= ~I2C_SR1_AF;
    I2C1->CR1 |= I2C_CR1_STOP;
    uint32_t t = ms; while ((I2C1->CR1 & I2C_CR1_STOP) && ms - t < 5) { }
    I2C1->CR1 &= ~(I2C_CR1_POS | I2C_CR1_ACK);
    return err;
}
/* write nw bytes, then read nr bytes (0 or 2): 0 when it worked */
static int i2c_xfer(uint8_t addr, const uint8_t *w, int nw, uint8_t *r, int nr) {
    if (nw) {
        I2C1->CR1 |= I2C_CR1_START; if (wait_sr1(I2C_SR1_SB)) return end(1);
        I2C1->DR = addr << 1;       if (wait_sr1(I2C_SR1_ADDR)) return end(2);
        (void)I2C1->SR2;                         /* SR1 then SR2 clears ADDR */
        for (int i = 0; i < nw; i++) { if (wait_sr1(I2C_SR1_TXE)) return end(3); I2C1->DR = w[i]; }
        if (wait_sr1(I2C_SR1_BTF)) return end(4);
    }
    if (nr == 2) {                               /* two bytes: the POS method (RM0008, I2C chapter, master receiver) */
        I2C1->CR1 |= I2C_CR1_ACK | I2C_CR1_POS;
        I2C1->CR1 |= I2C_CR1_START; if (wait_sr1(I2C_SR1_SB)) return end(5);
        I2C1->DR = (addr << 1) | 1; if (wait_sr1(I2C_SR1_ADDR)) return end(6);
        (void)I2C1->SR2;
        I2C1->CR1 &= ~I2C_CR1_ACK;               /* NACK the second byte */
        if (wait_sr1(I2C_SR1_BTF)) return end(7);
        I2C1->CR1 |= I2C_CR1_STOP;
        r[0] = I2C1->DR; r[1] = I2C1->DR;
        uint32_t t = ms; while ((I2C1->CR1 & I2C_CR1_STOP) && ms - t < 5) { }
        I2C1->CR1 &= ~I2C_CR1_POS;
        return 0;
    }
    return end(0);
}

int main(void) {
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_IOPBEN | RCC_APB2ENR_USART1EN;
    gpio_cfg(GPIOA, 9, GPIO_AF_PP_2MHZ); USART1->BRR = 69; USART1->CR1 = (1u << 13) | (1u << 3);
    SysTick->LOAD = 8000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;
    RCC->APB1ENR |= RCC_APB1ENR_I2C1EN;
    gpio_cfg(GPIOB, 6, GPIO_AF_OD_2MHZ); gpio_cfg(GPIOB, 7, GPIO_AF_OD_2MHZ);   /* the modules have the pull-ups */
    I2C1->CR1 = 0;
    I2C1->CR2 = 8;                               /* FREQ: PCLK1 = 8 MHz */
    I2C1->CCR = 40;                              /* standard mode: 8 MHz / (2 x 40) = 100 kHz */
    I2C1->TRISE = 9;                             /* 1000 ns / 125 ns + 1 */
    I2C1->CR1 = I2C_CR1_PE;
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
        if (!lux_ok) {                           /* it was missing: set it up again if it is back */
            lux_ok = !i2c_xfer(0x23, &cont_h, 1, 0, 0);
            puts_(lux_ok ? "sensor starting" : "sensor missing");
        } else if (i2c_xfer(0x23, 0, 0, r, 2)) { lux_ok = 0; puts_("sensor missing"); }
        else { put_uint(((r[0] << 8) | r[1]) * 10 / 12); puts_(" lx"); }
        puts_("\r\n");
    }
}
