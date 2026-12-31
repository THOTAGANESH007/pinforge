#include "stm32f1.h"
/* Parts group 9, SPI parts on the Blue Pill (8 MHz HSI).
   APA102 strip 1 on SPI1 (PA5 SCK -> CI, PA7 MOSI -> DI), mode 0, 4 MHz; strip 2 bit-banged on PB0 (CI) and PB1 (DI).
   Both get: start frame, LED 0 red (brightness 31), LED 1 blue (brightness 16), LED 2 green (brightness 1), end frame 4 x FFh
   (-DNOEND: no end frame, so the last LEDs miss the clock edges they need).
   ST7789 on SPI2 (PB13 SCK, PB15 MOSI), CS PB12, DC PA8, RES PA9, BLK PA10: the usual start-up (RES, SWRESET + 150 ms, SLPOUT + 10 ms, COLMOD 55h,
   MADCTL 00h, INVON, DISPON), then a 10 x 10 red square at column 10, row 20. -DNOINV: no INVON; -DMY: MADCTL 80h (rows bottom to top) and the
   square at rows 0-9 of the window. res[0..2] = done flags, res[3] = SysTick ms at the end. */
volatile uint32_t res[8];
static volatile uint32_t ms; void SysTick_Handler(void) { ms++; }
static void delay(uint32_t n) { uint32_t t = ms; while (ms - t < n) { } }
static uint8_t x1(SPI_TypeDef *s, uint8_t b) { while (!(s->SR & SPI_SR_TXE)) { } s->DR = b; while (!(s->SR & SPI_SR_RXNE)) { } return (uint8_t)s->DR; }
static const uint8_t APA[] = {0, 0, 0, 0, 0xFF, 0x00, 0x00, 0xFF, 0xF0, 0xFF, 0x00, 0x00, 0xE1, 0x00, 0xFF, 0x00
#ifndef NOEND
  , 0xFF, 0xFF, 0xFF, 0xFF
#endif
};
static void bb(uint8_t b) { for (int i = 7; i >= 0; i--) { if (b >> i & 1) GPIOB->BSRR = 2; else GPIOB->BRR = 2; GPIOB->BSRR = 1; GPIOB->BRR = 1; } }
#define CS_L() (GPIOB->BRR = 1u << 12)
#define CS_H() (GPIOB->BSRR = 1u << 12)
static void cmd(uint8_t c) { while (SPI2->SR & SPI_SR_BSY) { } GPIOA->BRR = 1u << 8; CS_L(); x1(SPI2, c); while (SPI2->SR & SPI_SR_BSY) { } GPIOA->BSRR = 1u << 8; }
static void dat(uint8_t d) { x1(SPI2, d); }
static void win(int x0, int x1_, int y0, int y1) { cmd(0x2A); dat(0); dat(x0); dat(0); dat(x1_); cmd(0x2B); dat(0); dat(y0); dat(0); dat(y1); }
int main(void) {
  SysTick->LOAD = 8000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;
  RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_IOPBEN | RCC_APB2ENR_SPI1EN; RCC->APB1ENR |= RCC_APB1ENR_SPI2EN;
  gpio_cfg(GPIOA, 5, GPIO_AF_PP_50MHZ); gpio_cfg(GPIOA, 7, GPIO_AF_PP_50MHZ);
  GPIOB->BRR = 3; gpio_cfg(GPIOB, 0, GPIO_OUT_PP_50MHZ); gpio_cfg(GPIOB, 1, GPIO_OUT_PP_50MHZ);
  gpio_cfg(GPIOB, 13, GPIO_AF_PP_50MHZ); gpio_cfg(GPIOB, 15, GPIO_AF_PP_50MHZ);
  GPIOB->BSRR = 1u << 12; gpio_cfg(GPIOB, 12, GPIO_OUT_PP_50MHZ);
  GPIOA->BSRR = (1u << 9) | (1u << 10); for (int i = 8; i <= 10; i++) gpio_cfg(GPIOA, i, GPIO_OUT_PP_50MHZ);
  SPI1->CR1 = SPI_CR1_MSTR | SPI_CR1_SSM | SPI_CR1_SSI | SPI_CR1_SPE;                      /* f_PCLK / 2 = 4 MHz, mode 0 */
  SPI2->CR1 = SPI_CR1_MSTR | SPI_CR1_SSM | SPI_CR1_SSI | SPI_CR1_SPE;
  delay(2);
  for (unsigned i = 0; i < sizeof APA; i++) x1(SPI1, APA[i]); while (SPI1->SR & SPI_SR_BSY) { } res[0] = 1;
  for (unsigned i = 0; i < sizeof APA; i++) bb(APA[i]); res[1] = 1;
  /* ST7789 */
  GPIOA->BRR = 1u << 9; delay(1); GPIOA->BSRR = 1u << 9; delay(150);
  cmd(0x01); delay(150); cmd(0x11); delay(10);
  cmd(0x3A); dat(0x55);
#ifdef MY
  cmd(0x36); dat(0x80);
#else
  cmd(0x36); dat(0x00);
#endif
#ifndef NOINV
  cmd(0x21);
#endif
  cmd(0x13); cmd(0x29);
#ifdef MY
  win(10, 19, 0, 9);
#else
  win(10, 19, 20, 29);
#endif
  cmd(0x2C); for (int i = 0; i < 100; i++) { dat(0xF8); dat(0x00); }
  while (SPI2->SR & SPI_SR_BSY) { } CS_H();
  res[2] = 1; res[3] = ms;
  for (;;) { }
}
