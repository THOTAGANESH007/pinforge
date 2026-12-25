/* Links inside one STM32F411 (25 Dec 2026, tests/e2e_onchip.js): I2C1 on PB6 / PB7 master to I2C2 on PB10 / PB3 slave (address 0x3A),
   then SPI1 (PA5 / PA6 / PA7) master to SPI2 (PB13 / PB14 / PB15) slave, full duplex. HSI 16 MHz. res[31] = step, res[30] = waits that
   gave up. */
#include "stm32f4xx.h"
volatile uint32_t res[32];
volatile uint8_t srx[4];
volatile uint32_t sn, sstop, stx_i, saf;
static const uint8_t stx[2] = {0xD1, 0xD2};

void I2C2_EV_IRQHandler(void) {
  uint32_t s1 = I2C2->SR1;
  if (s1 & I2C_SR1_ADDR) (void)I2C2->SR2;
  else if (s1 & I2C_SR1_RXNE) { uint8_t d = I2C2->DR; if (sn < 4) srx[sn] = d; sn++; }
  else if (s1 & I2C_SR1_TXE) { I2C2->DR = stx[stx_i & 1]; stx_i++; }
  else if (s1 & I2C_SR1_STOPF) { I2C2->CR1 |= I2C_CR1_PE; sstop++; }
}
void I2C2_ER_IRQHandler(void) { if (I2C2->SR1 & I2C_SR1_AF) { I2C2->SR1 &= ~I2C_SR1_AF; saf++; } }

static int w(volatile uint32_t *r, uint32_t f, uint32_t bit) { for (uint32_t n = 0; n < 100000; n++) if (*r & f) return 1; res[30] |= bit; return 0; }
static void af(GPIO_TypeDef *g, int pin, int fn, int od) {
  g->MODER = (g->MODER & ~(3u << (2 * pin))) | (2u << (2 * pin));
  if (od) g->OTYPER |= 1u << pin;
  g->AFR[pin >> 3] = (g->AFR[pin >> 3] & ~(15u << (4 * (pin & 7)))) | ((uint32_t)fn << (4 * (pin & 7)));
}
static void i2c_addr(uint8_t a) { I2C1->CR1 |= I2C_CR1_START; w(&I2C1->SR1, I2C_SR1_SB, 8); I2C1->DR = a; w(&I2C1->SR1, I2C_SR1_ADDR, 16); (void)I2C1->SR2; }
static uint32_t xfer(SPI_TypeDef *s, uint8_t b) { w(&s->SR, SPI_SR_TXE, 1); s->DR = b; w(&s->SR, SPI_SR_RXNE, 2); return s->DR; }
static uint32_t slv(void) { return w(&SPI2->SR, SPI_SR_RXNE, 4) ? SPI2->DR : 0x100; }

int main(void) {
  RCC->AHB1ENR |= RCC_AHB1ENR_GPIOAEN | RCC_AHB1ENR_GPIOBEN;
  RCC->APB1ENR |= RCC_APB1ENR_I2C1EN | RCC_APB1ENR_I2C2EN | RCC_APB1ENR_SPI2EN; RCC->APB2ENR |= RCC_APB2ENR_SPI1EN;
  (void)RCC->APB2ENR;
  /* I2C: PB6 SCL1 / PB7 SDA1 (AF4), PB10 SCL2 (AF4), PB3 SDA2 (AF9), open drain */
  af(GPIOB, 6, 4, 1); af(GPIOB, 7, 4, 1); af(GPIOB, 10, 4, 1); af(GPIOB, 3, 9, 1);
  I2C2->CR2 = 16 | I2C_CR2_ITEVTEN | I2C_CR2_ITBUFEN | I2C_CR2_ITERREN; I2C2->OAR1 = (1u << 14) | (0x3A << 1); I2C2->CR1 = I2C_CR1_PE; I2C2->CR1 |= I2C_CR1_ACK;
  NVIC->ISER[1] = (1u << (I2C2_EV_IRQn - 32)) | (1u << (I2C2_ER_IRQn - 32));
  I2C1->CR2 = 16; I2C1->CCR = 80; I2C1->TRISE = 17; I2C1->CR1 = I2C_CR1_PE;
  res[31] = 1;
  i2c_addr(0x74); w(&I2C1->SR1, I2C_SR1_TXE, 32); I2C1->DR = 0x6B; w(&I2C1->SR1, I2C_SR1_TXE, 32); I2C1->DR = 0xB6;
  w(&I2C1->SR1, I2C_SR1_BTF, 64); I2C1->CR1 |= I2C_CR1_STOP; while (I2C1->CR1 & I2C_CR1_STOP);
  { uint8_t d[3];
    I2C1->CR1 |= I2C_CR1_ACK; i2c_addr(0x75);
    w(&I2C1->SR1, I2C_SR1_BTF, 128); I2C1->CR1 &= ~I2C_CR1_ACK;
    d[0] = I2C1->DR; I2C1->CR1 |= I2C_CR1_STOP; d[1] = I2C1->DR; w(&I2C1->SR1, I2C_SR1_RXNE, 256); d[2] = I2C1->DR;
    while (I2C1->CR1 & I2C_CR1_STOP);
    res[2] = d[0] | d[1] << 8 | d[2] << 16; }
  for (volatile int i = 0; i < 200; i++);
  res[0] = sn; res[1] = srx[0] | srx[1] << 8; res[3] = sstop; res[4] = saf;
  res[31] = 2;
  /* SPI: SPI1 master PA5 / PA6 / PA7 (AF5), SPI2 slave PB13 / PB14 / PB15 (AF5), software NSS */
  af(GPIOA, 5, 5, 0); af(GPIOA, 6, 5, 0); af(GPIOA, 7, 5, 0); af(GPIOB, 13, 5, 0); af(GPIOB, 14, 5, 0); af(GPIOB, 15, 5, 0);
  SPI2->CR1 = SPI_CR1_SSM | SPI_CR1_SPE; SPI2->DR = 0xE1;
  SPI1->CR1 = SPI_CR1_MSTR | SPI_CR1_BR_1 | SPI_CR1_BR_0 | SPI_CR1_SSM | SPI_CR1_SSI | SPI_CR1_SPE;
  res[5] = xfer(SPI1, 0x71); res[6] = slv();
  res[31] = 99;
  for (;;);
}
