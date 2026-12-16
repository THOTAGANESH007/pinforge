#include "stm32f1.h"
/* ADXL345 (GY-291 board) on 4-wire SPI against its data sheet: SPI1 mode 3 (CPOL = 1, CPHA = 1), 1 MHz.
   CS PA4 -> CS, SCK PA5 -> SCL, MOSI PA7 -> SDA, MISO PA6 <- SDO. TIM2 counts microseconds. Results in res[]. */
volatile uint32_t res[16];
static void us(uint32_t n) { while (n > 30000) { uint16_t t = (uint16_t)TIM2->CNT; while ((uint16_t)((uint16_t)TIM2->CNT - t) < 30000) { } n -= 30000; }
  uint16_t t = (uint16_t)TIM2->CNT; while ((uint16_t)((uint16_t)TIM2->CNT - t) < n) { } }
#define CS_LOW()  (GPIOA->BRR = 1u << 4)
#define CS_HIGH() do { while (SPI1->SR & SPI_SR_BSY) ; GPIOA->BSRR = 1u << 4; } while (0)
static uint8_t spi(uint8_t b) { SPI1->DR = b; while (!(SPI1->SR & SPI_SR_RXNE)) ; return (uint8_t)SPI1->DR; }
static void wr(uint8_t r, uint8_t v) { CS_LOW(); spi(r & 0x3F); spi(v); CS_HIGH(); }
static uint8_t rd(uint8_t r) { CS_LOW(); spi(0x80 | (r & 0x3F)); uint8_t v = spi(0); CS_HIGH(); return v; }
int main(void) {
  RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_SPI1EN; RCC->APB1ENR |= RCC_APB1ENR_TIM2EN;
  TIM2->PSC = 7; TIM2->ARR = 0xFFFF; TIM2->EGR = TIM_EGR_UG; TIM2->CR1 = TIM_CR1_CEN;
  gpio_cfg(GPIOA, 5, GPIO_AF_PP_50MHZ); gpio_cfg(GPIOA, 7, GPIO_AF_PP_50MHZ); gpio_cfg(GPIOA, 6, GPIO_IN_FLOATING);
  GPIOA->BSRR = 1u << 4; gpio_cfg(GPIOA, 4, GPIO_OUT_PP_2MHZ);
  SPI1->CR1 = SPI_CR1_MSTR | SPI_CR1_SSM | SPI_CR1_SSI | (2u << SPI_CR1_BR_Pos) | SPI_CR1_CPOL | SPI_CR1_CPHA | SPI_CR1_SPE;
  us(2000);
  res[0] = rd(0x00);                                   /* DEVID: E5h */
  res[1] = rd(0x2C);                                   /* BW_RATE after reset: 0Ah (100 Hz) */
  wr(0x31, 0x08); wr(0x2C, 0x0A); wr(0x2D, 0x08);      /* full resolution +-2 g, 100 Hz, measure */
  res[2] = rd(0x2D);                                   /* 08h */
  us(25000);                                           /* a few samples */
  res[3] = rd(0x30);                                   /* INT_SOURCE: DATA_READY (80h) set */
  CS_LOW(); spi(0x80 | 0x40 | 0x32);                   /* multi-byte read of DATAX0..DATAZ1 */
  for (int i = 0; i < 6; i++) res[4 + i] = spi(0);
  CS_HIGH();
  res[10] = rd(0x30);                                  /* DATA_READY cleared by the read: 02h (watermark only) */
  CS_LOW(); spi(0x80 | 0x36); res[11] = spi(0); res[12] = spi(0); CS_HIGH();   /* without MB the address does not advance: 36h twice */
  res[15] = 0xAA;
  for (;;) { }
}
