#include "stm32f1.h"
/* MFRC522 (RC522 module) against its data sheet and the MIFARE Classic / ISO 14443-3 rules, with the white card held over the reader.
   SPI1: SDA PA4, SCK PA5, MISO PA6, MOSI PA7; RST PB0; IRQ on PB1 (input with pull-up). TIM2 counts microseconds. Results in res[]. */
volatile uint32_t res[32];
static void us(uint32_t n) { while (n > 30000) { uint16_t t = (uint16_t)TIM2->CNT; while ((uint16_t)((uint16_t)TIM2->CNT - t) < 30000) { } n -= 30000; }
  uint16_t t = (uint16_t)TIM2->CNT; while ((uint16_t)((uint16_t)TIM2->CNT - t) < n) { } }
#define CS_LOW()  (GPIOA->BRR = 1u << 4)
#define CS_HIGH() do { while (SPI1->SR & SPI_SR_BSY) ; GPIOA->BSRR = 1u << 4; } while (0)
static uint8_t spi(uint8_t b) { SPI1->DR = b; while (!(SPI1->SR & SPI_SR_RXNE)) ; return (uint8_t)SPI1->DR; }
static void wr(uint8_t r, uint8_t v) { CS_LOW(); spi((uint8_t)(r << 1)); spi(v); CS_HIGH(); }
static uint8_t rd(uint8_t r) { CS_LOW(); spi((uint8_t)(0x80 | (r << 1))); uint8_t v = spi(0); CS_HIGH(); return v; }
static int crc(const uint8_t *d, int n, uint8_t *out) {
  wr(0x01, 0); wr(0x05, 0x04); wr(0x0A, 0x80); for (int i = 0; i < n; i++) wr(0x09, d[i]); wr(0x01, 0x03);
  for (int k = 0; k < 1000 && !(rd(0x05) & 0x04); k++) { } wr(0x01, 0); out[0] = rd(0x22); out[1] = rd(0x21); return 1; }
static uint8_t irq, lb;
/* returns bytes received, 0 = timeout */
static int xfer(uint8_t cmd, const uint8_t *d, int n, uint8_t bits, uint8_t *back, int max) {
  uint8_t wait = cmd == 0x0E ? 0x10 : 0x30;
  wr(0x01, 0); wr(0x04, 0x7F); wr(0x0A, 0x80); for (int i = 0; i < n; i++) wr(0x09, d[i]);
  wr(0x0D, bits); wr(0x01, cmd); if (cmd == 0x0C) wr(0x0D, bits | 0x80);
  for (int k = 0; k < 40000; k++) { irq = rd(0x04); if (irq & (wait | 1)) break; }
  wr(0x0D, bits);
  if (!(irq & wait)) return 0;
  int k = rd(0x0A); if (k > max) k = max; for (int i = 0; i < k; i++) back[i] = rd(0x09); lb = rd(0x0C) & 7; return k; }
static int wcrc(uint8_t *f, int n) { crc(f, n, f + n); return n + 2; }
static uint8_t b[20], f[20], uid[5];
static int sel(void) {   /* REQA (or WUPA), anticollision, SELECT */
  f[0] = 0x52; if (xfer(0x0C, f, 1, 7, b, 2) != 2) return 0;
  f[0] = 0x93; f[1] = 0x20; if (xfer(0x0C, f, 2, 0, b, 5) != 5) return 0; for (int i = 0; i < 5; i++) uid[i] = b[i];
  f[0] = 0x93; f[1] = 0x70; for (int i = 0; i < 5; i++) f[2 + i] = uid[i]; return xfer(0x0C, f, wcrc(f, 7), 0, b, 3) == 3 && b[0] == 0x08; }
static int auth(uint8_t cmd, uint8_t blk, uint8_t kb) {
  f[0] = cmd; f[1] = blk; for (int i = 0; i < 6; i++) f[2 + i] = kb; for (int i = 0; i < 4; i++) f[8 + i] = uid[i];
  xfer(0x0E, f, 12, 0, b, 0); return rd(0x08) & 0x08; }
static uint32_t nak(void) { int n = xfer(0x0C, f, wcrc(f, 2), 0, b, 18); return ((uint32_t)n << 8) | ((uint32_t)lb << 4) | (b[0] & 15); }
static void off(void) { wr(0x08, 0); }
int main(void) {
  RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_IOPBEN | RCC_APB2ENR_SPI1EN; RCC->APB1ENR |= RCC_APB1ENR_TIM2EN;
  TIM2->PSC = 7; TIM2->ARR = 0xFFFF; TIM2->EGR = TIM_EGR_UG; TIM2->CR1 = TIM_CR1_CEN;
  gpio_cfg(GPIOA, 5, GPIO_AF_PP_50MHZ); gpio_cfg(GPIOA, 7, GPIO_AF_PP_50MHZ); gpio_cfg(GPIOA, 6, GPIO_IN_FLOATING);
  GPIOA->BSRR = 1u << 4; gpio_cfg(GPIOA, 4, GPIO_OUT_PP_2MHZ);
  GPIOB->BRR = 1u << 0; gpio_cfg(GPIOB, 0, GPIO_OUT_PP_2MHZ); GPIOB->BSRR = 1u << 1; gpio_cfg(GPIOB, 1, GPIO_IN_PULL);
  SPI1->CR1 = SPI_CR1_MSTR | SPI_CR1_SSM | SPI_CR1_SSI | (2u << SPI_CR1_BR_Pos) | SPI_CR1_SPE;
  us(1000); GPIOB->BSRR = 1u << 0; us(5000);
  wr(0x01, 0x0F); us(1000);
  res[0] = rd(0x37); res[1] = rd(0x11); res[2] = rd(0x14); res[3] = rd(0x04); res[4] = rd(0x01);
  res[30] = rd(0x07);                                                                         /* Status1Reg after the reset: 21h (CRCReady, LoAlert) */
  f[0] = 0x50; f[1] = 0x00; uint8_t c[2]; crc(f, 2, c); res[6] = c[0] | (c[1] << 8);           /* ModeReg 3Fh: preset FFFFh */
  wr(0x11, 0x3D); crc(f, 2, c); res[5] = c[0] | (c[1] << 8);                                 /* preset 6363h: 57 CD */
  f[2] = c[0]; f[3] = c[1]; crc(f, 4, c); res[30] |= (uint32_t)rd(0x07) << 8;                 /* CRC over the frame and its CRC: 0, so CRCOk: 61h */
  wr(0x0A, 0x80); for (int i = 0; i < 70; i++) wr(0x09, (uint8_t)i); res[7] = rd(0x0A); res[8] = rd(0x06) & 0x10; wr(0x0A, 0x80);
  wr(0x2A, 0x80); wr(0x2B, 0xA9); wr(0x2C, 0x03); wr(0x2D, 0xE8); wr(0x15, 0x40);           /* timer 25 ms after each frame */
  f[0] = 0x26; xfer(0x0C, f, 1, 7, b, 2); res[28] = irq & 0x21;                             /* antenna still off (TxControlReg 80h): timeout */
  wr(0x14, 0x83);                                                                           /* antenna on */
  f[0] = 0x26; xfer(0x0C, f, 1, 0, b, 2); res[9] = irq & 0x21;                              /* REQA as 8 bits: ignored, timeout */
  f[0] = 0x26; res[10] = xfer(0x0C, f, 1, 7, b, 2); res[11] = b[0] | (b[1] << 8);           /* REQA, 7 bits: ATQA 04 00 */
  f[0] = 0x93; f[1] = 0x20; xfer(0x0C, f, 2, 0, b, 5); for (int i = 0; i < 5; i++) uid[i] = b[i];
  res[12] = uid[0] | (uid[1] << 8) | (uid[2] << 16) | ((uint32_t)uid[3] << 24); res[29] = uid[4];
  f[0] = 0x93; f[1] = 0x70; for (int i = 0; i < 5; i++) f[2 + i] = uid[i]; xfer(0x0C, f, 7, 0, b, 3); res[13] = irq & 0x21;   /* SELECT without CRC: ignored */
  f[0] = 0x93; f[1] = 0x70; for (int i = 0; i < 5; i++) f[2 + i] = uid[i]; res[14] = (xfer(0x0C, f, wcrc(f, 7), 0, b, 3) << 8) | b[0];
  f[0] = 0x30; f[1] = 4; res[15] = nak();                                                   /* READ before authentication: NAK 4h (4 bits) */
  sel(); res[16] = auth(0x60, 4, 0xFF);                                                     /* key A FF..FF: ok */
  f[0] = 0x30; f[1] = 4; res[17] = xfer(0x0C, f, wcrc(f, 2), 0, b, 18);
  f[0] = 0x30; f[1] = 7; xfer(0x0C, f, wcrc(f, 2), 0, b, 18); res[19] = b[0] | (b[6] << 8) | ((uint32_t)b[10] << 16);   /* trailer: key A reads 00 */
  f[0] = 0x30; f[1] = 8; res[20] = nak();                                                   /* block 8 is in sector 2: NAK */
  off(); sel(); auth(0x60, 0, 0xFF); f[0] = 0xA0; f[1] = 0; res[18] = nak();                 /* block 0 is read-only: NAK */
  off(); sel(); res[21] = auth(0x61, 4, 0xFF);                                              /* key B: accepted ... */
  f[0] = 0x30; f[1] = 4; res[22] = nak();                                                   /* ... but it is readable, so no access: NAK */
  off(); sel(); res[23] = auth(0x60, 4, 0x00) | (irq & 1);                                  /* wrong key: no Crypto1, TimerIRq */
  off(); f[0] = 0x93; f[1] = 0x20; res[24] = xfer(0x0C, f, 2, 0, b, 5);                     /* the tag went back to IDLE: no answer */
  sel(); f[0] = 0x50; f[1] = 0x00; xfer(0x0C, f, wcrc(f, 2), 0, b, 1);                      /* HLTA */
  f[0] = 0x26; int r1 = xfer(0x0C, f, 1, 7, b, 2); f[0] = 0x52; int r2 = xfer(0x0C, f, 1, 7, b, 2); res[25] = (r1 << 4) | r2;   /* REQA: none, WUPA: ATQA */
  wr(0x04, 0x7F); wr(0x0C, 0x40); us(100); uint32_t s1 = (rd(0x07) >> 3) & 1, tv = (rd(0x2E) << 8) | rd(0x2F);
  us(30000); res[26] = s1 | (((rd(0x07) >> 3) & 1) << 1) | ((rd(0x04) & 1) << 4) | ((tv < 1000 && tv > 900) << 5);   /* TRunning (Status1Reg bit 3), then TimerIRq after 25 ms */
  wr(0x02, 0x81); us(10); uint32_t p1 = (GPIOB->IDR >> 1) & 1; wr(0x04, 0x01); us(10); uint32_t p2 = (GPIOB->IDR >> 1) & 1;
  res[27] = p1 | (p2 << 1);                                                                 /* IRQ: low while TimerIRq is set (inverted, open drain), released after */
  res[31] = 99;
  for (;;) { }
}
