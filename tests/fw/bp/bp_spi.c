#include "stm32f1.h"
/* SPI1 / SPI2 (RM0008 chapter 25) at 8 MHz. The test plays the SPI bus: it answers each frame and records what was sent. */
volatile uint32_t res[40];
volatile uint8_t txbuf[4] = {0x11, 0x22, 0x33, 0x44};
static uint8_t xfer(SPI_TypeDef *s, uint8_t b) { while (!(s->SR & SPI_SR_TXE)); s->DR = b; while (!(s->SR & SPI_SR_RXNE)); return (uint8_t)s->DR; }
int main(void) {
  RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_IOPBEN | RCC_APB2ENR_AFIOEN | RCC_APB2ENR_SPI1EN; RCC->APB1ENR |= RCC_APB1ENR_SPI2EN; RCC->AHBENR |= RCC_AHBENR_DMA1EN;
  gpio_cfg(GPIOA, 4, GPIO_IN_FLOATING);                              /* NSS input, held low by the test */
  SPI1->CR1 = SPI_CR1_MSTR | SPI_CR1_BR_1 | SPI_CR1_SPE; res[0] = SPI1->SR; res[1] = SPI1->CR1 & (SPI_CR1_SPE | SPI_CR1_MSTR);   /* MODF */
  (void)SPI1->SR; SPI1->CR1 = 0;
  SPI1->CR1 = SPI_CR1_MSTR | SPI_CR1_BR_1 | SPI_CR1_SSM | SPI_CR1_SSI | SPI_CR1_SPE;
  res[2] = xfer(SPI1, 0x55);                                           /* the pins are not set yet: nothing on the bus */
  gpio_cfg(GPIOA, 5, GPIO_AF_PP_50MHZ); gpio_cfg(GPIOA, 7, GPIO_AF_PP_50MHZ); gpio_cfg(GPIOA, 6, GPIO_IN_FLOATING);
  res[31] = 1; res[3] = xfer(SPI1, 0xA5); res[31] = 2;
  SPI1->DR = 0x01; SPI1->DR; while (SPI1->SR & SPI_SR_BSY); while (!(SPI1->SR & SPI_SR_TXE)); SPI1->DR = 0x02; while (SPI1->SR & SPI_SR_BSY);
  res[4] = SPI1->SR & SPI_SR_OVR; (void)SPI1->DR; (void)SPI1->SR; res[5] = SPI1->SR & SPI_SR_OVR;
  SPI1->CR1 |= SPI_CR1_LSBFIRST; res[6] = xfer(SPI1, 0x01); SPI1->CR1 &= ~SPI_CR1_LSBFIRST;
  SPI1->CR1 &= ~SPI_CR1_SPE; SPI1->CR1 |= SPI_CR1_DFF; SPI1->CR1 |= SPI_CR1_SPE; while (!(SPI1->SR & SPI_SR_TXE)); SPI1->DR = 0x1234; while (!(SPI1->SR & SPI_SR_RXNE)); res[7] = SPI1->DR;
  SPI1->CR1 &= ~(SPI_CR1_SPE | SPI_CR1_DFF);
  SPI1->CRCPR = 7; SPI1->CR1 |= SPI_CR1_CRCEN; SPI1->CR1 |= SPI_CR1_SPE; SPI1->DR = 0xAA; SPI1->CR1 |= SPI_CR1_CRCNEXT;
  while (SPI1->SR & SPI_SR_BSY); res[8] = SPI1->TXCRCR; res[9] = SPI1->SR & SPI_SR_CRCERR; (void)SPI1->DR;
  SPI1->CR1 &= ~(SPI_CR1_SPE | SPI_CR1_CRCEN);
  /* SPI2 on PB13 / PB14 / PB15, clocked from PCLK1 (/4: 2 MHz) */
  gpio_cfg(GPIOB, 13, GPIO_AF_PP_50MHZ); gpio_cfg(GPIOB, 15, GPIO_AF_PP_50MHZ); gpio_cfg(GPIOB, 14, GPIO_IN_FLOATING);
  SPI2->CR1 = SPI_CR1_MSTR | SPI_CR1_BR_0 | SPI_CR1_SSM | SPI_CR1_SSI | SPI_CR1_CPOL | SPI_CR1_CPHA | SPI_CR1_SPE; res[31] = 3; res[10] = xfer(SPI2, 0x5A); res[31] = 4;
  /* DMA: SPI1 TX on DMA1 channel 3, four bytes */
  SPI1->CR1 = SPI_CR1_MSTR | SPI_CR1_BR_1 | SPI_CR1_SSM | SPI_CR1_SSI | SPI_CR1_SPE;
  DMA1_Channel3->CPAR = (uint32_t)&SPI1->DR; DMA1_Channel3->CMAR = (uint32_t)txbuf; DMA1_Channel3->CNDTR = 4;
  DMA1_Channel3->CCR = DMA_CCR_DIR | DMA_CCR_MINC | DMA_CCR_EN; res[31] = 5; SPI1->CR2 = SPI_CR2_TXDMAEN;
  while (!(DMA1->ISR & DMA_ISR_TCIF3)); while (SPI1->SR & SPI_SR_BSY); res[11] = DMA1_Channel3->CNDTR;
  /* BR changed while a frame is on its way (RM0008 25.5.1 says not to): a note */
  res[31] = 6; SPI1->CR2 = 0; (void)SPI1->DR; (void)SPI1->SR; SPI1->DR = 0x66; SPI1->CR1 |= SPI_CR1_BR_0; while (SPI1->SR & SPI_SR_BSY); res[31] = 99;
  for (;;);
}
