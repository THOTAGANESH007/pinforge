#include "stm32f1.h"
/* Links inside one chip (25 Dec 2026, tests/e2e_onchip.js), the way ST's "OneBoard" examples test a board on its own:
   SPI1 master to SPI2 slave (full duplex, then half duplex on one data wire), I2C1 master to I2C2 slave (the slave answers in its
   interrupt handlers), and PA0 / PA1 read through pull resistors. The test changes the wiring between runs; res[31] = step, res[30] = waits
   that gave up. HSI 8 MHz: PCLK1 = PCLK2 = 8 MHz. */
volatile uint32_t res[32];
volatile uint8_t srx[4];
volatile uint32_t sn, sstop, stx_i, saf;
static const uint8_t stx[2] = {0xC1, 0xC2};

void I2C2_EV_IRQHandler(void) {
  uint32_t s1 = I2C2->SR1;
  if (s1 & I2C_SR1_ADDR) (void)I2C2->SR2;                                  /* SR1 then SR2 clears ADDR */
  else if (s1 & I2C_SR1_RXNE) { uint8_t d = I2C2->DR; if (sn < 4) srx[sn] = d; sn++; }
  else if (s1 & I2C_SR1_TXE) { I2C2->DR = stx[stx_i & 1]; stx_i++; }
  else if (s1 & I2C_SR1_STOPF) { I2C2->CR1 |= I2C_CR1_PE; sstop++; }       /* SR1 read, then a CR1 write clears STOPF */
}
void I2C2_ER_IRQHandler(void) { if (I2C2->SR1 & I2C_SR1_AF) { I2C2->SR1 &= ~I2C_SR1_AF; saf++; } }

static int w(volatile uint32_t *r, uint32_t f, uint32_t bit) {          /* wait for a flag, give up after a while */
  for (uint32_t n = 0; n < 100000; n++) if (*r & f) return 1;
  res[30] |= bit; return 0;
}
static uint32_t xfer(SPI_TypeDef *s, uint8_t b) { w(&s->SR, SPI_SR_TXE, 1); s->DR = b; w(&s->SR, SPI_SR_RXNE, 2); return s->DR; }
static uint32_t slv(void) { return w(&SPI2->SR, SPI_SR_RXNE, 4) ? SPI2->DR : 0x100; }   /* 0x100: the slave got nothing */
static void i2c_addr(uint8_t a) { I2C1->CR1 |= I2C_CR1_START; w(&I2C1->SR1, I2C_SR1_SB, 8); I2C1->DR = a; w(&I2C1->SR1, I2C_SR1_ADDR, 16); (void)I2C1->SR2; }

int main(void) {
  RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_IOPBEN | RCC_APB2ENR_AFIOEN | RCC_APB2ENR_SPI1EN;
  RCC->APB1ENR |= RCC_APB1ENR_SPI2EN | RCC_APB1ENR_I2C1EN | RCC_APB1ENR_I2C2EN;
  gpio_cfg(GPIOA, 0, GPIO_IN_FLOATING); gpio_cfg(GPIOA, 1, GPIO_IN_FLOATING);

  /* 1: SPI, full duplex. Slave SPI2: software NSS with SSI = 0 (selected), SCK / MOSI inputs, MISO alternate function.
        Master SPI1: PCLK2 / 16 = 500 kHz (a slave follows up to PCLK1 / 2 = 4 MHz). */
  gpio_cfg(GPIOB, 13, GPIO_IN_FLOATING); gpio_cfg(GPIOB, 15, GPIO_IN_FLOATING); gpio_cfg(GPIOB, 14, GPIO_AF_PP_50MHZ);
  gpio_cfg(GPIOA, 5, GPIO_AF_PP_50MHZ); gpio_cfg(GPIOA, 7, GPIO_AF_PP_50MHZ); gpio_cfg(GPIOA, 6, GPIO_IN_FLOATING);
  SPI2->CR1 = SPI_CR1_SSM | SPI_CR1_SPE; SPI2->DR = 0xA1;
  SPI1->CR1 = SPI_CR1_MSTR | SPI_CR1_BR_1 | SPI_CR1_BR_0 | SPI_CR1_SSM | SPI_CR1_SSI | SPI_CR1_SPE;
  res[31] = 1;
  res[0] = xfer(SPI1, 0x31); res[1] = slv();
  SPI2->DR = 0xA2; res[2] = xfer(SPI1, 0x32); res[3] = slv();
  res[4] = xfer(SPI1, 0x33); res[5] = slv();                              /* nothing written to the slave: it sends its last frame again */
  xfer(SPI1, 0x34); xfer(SPI1, 0x35); res[6] = SPI2->SR & SPI_SR_OVR;     /* two frames, the slave read neither: overrun */
  res[7] = SPI2->DR; (void)SPI2->SR; res[8] = SPI2->SR & SPI_SR_OVR;      /* the first frame stays; DR then SR clears OVR */
  SPI2->CR1 = 0; SPI2->CR1 = SPI_CR1_SSM | SPI_CR1_CPHA | SPI_CR1_SPE;    /* slave in mode 1, master in mode 0 */
  xfer(SPI1, 0x36); res[9] = slv();
  res[31] = 2;

  /* 2: SPI, half duplex on one wire (RM0008 25.3.4): master BIDIMODE + BIDIOE sends on MOSI, slave BIDIMODE receives on MISO */
  SPI1->CR1 = 0; SPI2->CR1 = 0; (void)SPI1->DR; (void)SPI1->SR;
  SPI2->CR1 = SPI_CR1_BIDIMODE | SPI_CR1_SSM | SPI_CR1_SPE;
  SPI1->CR1 = SPI_CR1_BIDIMODE | SPI_CR1_BIDIOE | SPI_CR1_MSTR | SPI_CR1_BR_1 | SPI_CR1_BR_0 | SPI_CR1_SSM | SPI_CR1_SSI | SPI_CR1_SPE;
  SPI1->DR = 0x51; res[10] = slv(); w(&SPI1->SR, SPI_SR_TXE, 1); SPI1->DR = 0x52; res[11] = slv();
  while (SPI1->SR & SPI_SR_BSY); res[12] = SPI1->SR & (SPI_SR_RXNE | SPI_SR_OVR);   /* a sending-only master receives nothing */
  SPI1->CR1 = 0; SPI2->CR1 = 0;
  res[31] = 3;

  /* 3: I2C1 (PB6 / PB7) master to I2C2 (PB10 / PB11) slave at address 0x3A, 100 kHz */
  gpio_cfg(GPIOB, 6, GPIO_AF_OD_50MHZ); gpio_cfg(GPIOB, 7, GPIO_AF_OD_50MHZ); gpio_cfg(GPIOB, 10, GPIO_AF_OD_50MHZ); gpio_cfg(GPIOB, 11, GPIO_AF_OD_50MHZ);
  I2C2->CR2 = 8 | I2C_CR2_ITEVTEN | I2C_CR2_ITBUFEN | I2C_CR2_ITERREN; I2C2->OAR1 = (1u << 14) | (0x3A << 1); I2C2->CR1 = I2C_CR1_PE; I2C2->CR1 |= I2C_CR1_ACK;
  NVIC->ISER[1] = (1u << (I2C2_EV_IRQn - 32)) | (1u << (I2C2_ER_IRQn - 32));
  I2C1->CR2 = 8; I2C1->CCR = 40; I2C1->TRISE = 9; I2C1->CR1 = I2C_CR1_PE;
  i2c_addr(0x74); w(&I2C1->SR1, I2C_SR1_TXE, 32); I2C1->DR = 0x5A; w(&I2C1->SR1, I2C_SR1_TXE, 32); I2C1->DR = 0xA5;
  w(&I2C1->SR1, I2C_SR1_BTF, 64); I2C1->CR1 |= I2C_CR1_STOP; while (I2C1->CR1 & I2C_CR1_STOP);
  res[31] = 4;
  { uint8_t d[3];                                                         /* read 3 bytes, the RM0008 N > 2 sequence */
    I2C1->CR1 |= I2C_CR1_ACK; i2c_addr(0x75);
    w(&I2C1->SR1, I2C_SR1_BTF, 128); I2C1->CR1 &= ~I2C_CR1_ACK;
    d[0] = I2C1->DR; I2C1->CR1 |= I2C_CR1_STOP; d[1] = I2C1->DR; w(&I2C1->SR1, I2C_SR1_RXNE, 256); d[2] = I2C1->DR;
    while (I2C1->CR1 & I2C_CR1_STOP);
    res[15] = d[0] | d[1] << 8 | d[2] << 16; }
  for (volatile int i = 0; i < 200; i++);
  res[13] = sn; res[14] = srx[0] | srx[1] << 8; res[16] = sstop; res[17] = saf;
  res[31] = 99;

  /* 4: PA0 / PA1 as the circuit holds them (pull resistors and buttons) */
  for (;;) res[20] = GPIOA->IDR & 3;
}
