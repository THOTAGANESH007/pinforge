#include "stm32f1.h"
/* I2C1 master sequences (RM0008 26.3.3): the right ones first (no warning), then three mistakes the model must name.
   The harness answers as a slave at 0x50 that sends 0x41, 0x42, ... */
volatile uint32_t res[32];
static void w(uint32_t f) { while (!(I2C1->SR1 & f)); }
static void addr(uint8_t a) { I2C1->CR1 |= I2C_CR1_START; w(I2C_SR1_SB); I2C1->DR = a; w(I2C_SR1_ADDR); (void)I2C1->SR2; }
static uint32_t read3(int clear_ack) {                 /* N > 2 sequence: BTF, ACK = 0, DataN-2, STOP, DataN-1, RXNE, DataN */
    uint8_t d[3];
    I2C1->CR1 |= I2C_CR1_ACK; addr(0xA1);
    w(I2C_SR1_BTF); if (clear_ack) I2C1->CR1 &= ~I2C_CR1_ACK;
    d[0] = I2C1->DR; I2C1->CR1 |= I2C_CR1_STOP; d[1] = I2C1->DR; w(I2C_SR1_RXNE); d[2] = I2C1->DR;
    while (I2C1->CR1 & I2C_CR1_STOP);
    return d[0] | d[1] << 8 | d[2] << 16;
}
int main(void) {
    RCC->APB2ENR |= RCC_APB2ENR_IOPBEN; RCC->APB1ENR |= RCC_APB1ENR_I2C1EN;
    gpio_cfg(GPIOB, 6, GPIO_AF_OD_50MHZ); gpio_cfg(GPIOB, 7, GPIO_AF_OD_50MHZ);
    I2C1->CR2 = 8; I2C1->CCR = 40; I2C1->TRISE = 9; I2C1->CR1 = I2C_CR1_PE;
    /* 1: write 3 bytes, STOP at EV8_2 (BTF) */
    addr(0xA0); for (int i = 0; i < 3; i++) { w(I2C_SR1_TXE); I2C1->DR = 0x10 + i; }
    w(I2C_SR1_BTF); I2C1->CR1 |= I2C_CR1_STOP; while (I2C1->CR1 & I2C_CR1_STOP);
    /* 2: read 3 bytes the RM0008 way */
    res[0] = read3(1);
    res[31] = 1;
    /* 3: STOP set at once after the last DR write (that byte is still waiting in DR) */
    addr(0xA0); for (int i = 0; i < 3; i++) { w(I2C_SR1_TXE); I2C1->DR = 0x20 + i; }
    I2C1->CR1 |= I2C_CR1_STOP; while (I2C1->CR1 & I2C_CR1_STOP);
    res[31] = 2;
    /* 4: read 3 bytes without clearing ACK: the last byte is acknowledged */
    res[1] = read3(0);
    res[31] = 3;
    /* 5: START requested while the STOP is still pending (CR1 written with STOP set) */
    addr(0xA0); w(I2C_SR1_TXE); I2C1->DR = 0x30; w(I2C_SR1_BTF);
    I2C1->CR1 |= I2C_CR1_STOP; I2C1->CR1 |= I2C_CR1_START; w(I2C_SR1_SB);
    I2C1->DR = 0xA0; w(I2C_SR1_ADDR); (void)I2C1->SR2; w(I2C_SR1_TXE); I2C1->DR = 0x31; w(I2C_SR1_BTF);
    I2C1->CR1 |= I2C_CR1_STOP; while (I2C1->CR1 & I2C_CR1_STOP);
    res[31] = 4;
    /* 6: TRISE left at 2 (its reset value) on a bus whose SCL takes 1 us to rise: every clock gets longer */
    I2C1->CR1 = 0; I2C1->TRISE = 2; I2C1->CR1 = I2C_CR1_PE;
    addr(0xA0); w(I2C_SR1_TXE); I2C1->DR = 0x40; w(I2C_SR1_BTF); I2C1->CR1 |= I2C_CR1_STOP; while (I2C1->CR1 & I2C_CR1_STOP);
    res[31] = 5;
    for (;;);
}
