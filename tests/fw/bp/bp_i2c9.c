#include "stm32f1.h"
/* Parts group 9, I2C parts on I2C1 (PB6 SCL, PB7 SDA) at 100 kHz (the PCF8574's limit), 8 MHz HSI, SysTick 1 ms. RM0008 read sequences.
   res[0]  SHT31: read header 1 ms after 2400h (no clock stretching): 1 = not acknowledged (still measuring)
   res[1]  SHT31: raw T, res[2] raw RH, res[3] = 1 when both CRCs are right (read 16 ms after 2400h)
   res[4]  SHT31: ms from 2C06h (clock stretching) to the end of the 6-byte read; res[5] raw T of that read
   res[6]  SHT31: status register (F32Dh), res[7] its CRC right
   res[8]  SHT31 periodic 10 a second: first fetch ok (1), res[9] a second fetch at once: 1 = not acknowledged (no new data)
   res[10] PCF8574: the port read after writing F0h (P4 has a button to GND), res[11] INT (PB0) level, read in the loop
   res[12] MPR121: AFE 2 (5Dh) after a soft reset (24h expected), res[13] touch status (loop), res[14] filtered data of pad 0, res[15] baseline 0
   res[16..18] QMC5883L X, Y, Z (loop), res[19] status after the read
   res[20] SH1106 init done; res[31] loop count */
volatile uint32_t res[32];
static volatile uint32_t ms; void SysTick_Handler(void) { ms++; }
static void delay(uint32_t n) { uint32_t t = ms; while (ms - t < n) { } }
static void stop(void) { I2C1->CR1 |= I2C_CR1_STOP; while (I2C1->CR1 & I2C_CR1_STOP) { } }
/* START + address; 1 = acknowledged (ADDR set, not cleared yet), 0 = not (STOP sent) */
static int start(uint8_t a) {
  I2C1->CR1 |= I2C_CR1_START; while (!(I2C1->SR1 & I2C_SR1_SB)) { } I2C1->DR = a;
  while (!(I2C1->SR1 & (I2C_SR1_ADDR | I2C_SR1_AF))) { }
  if (I2C1->SR1 & I2C_SR1_AF) { I2C1->SR1 &= ~I2C_SR1_AF; stop(); return 0; }
  return 1;
}
static int wr(uint8_t a, const uint8_t *d, int n) {
  if (!start(a << 1)) return 0; (void)I2C1->SR2;
  for (int i = 0; i < n; i++) { while (!(I2C1->SR1 & I2C_SR1_TXE)) { } I2C1->DR = d[i]; }
  while (!(I2C1->SR1 & I2C_SR1_BTF)) { } stop(); return 1;
}
static int rd(uint8_t a, uint8_t *d, int n) {
  if (n == 1) { I2C1->CR1 &= ~I2C_CR1_ACK; if (!start((a << 1) | 1)) return 0; (void)I2C1->SR2; I2C1->CR1 |= I2C_CR1_STOP; while (!(I2C1->SR1 & I2C_SR1_RXNE)) { } d[0] = I2C1->DR; while (I2C1->CR1 & I2C_CR1_STOP) { } return 1; }
  if (n == 2) { I2C1->CR1 |= I2C_CR1_POS | I2C_CR1_ACK; if (!start((a << 1) | 1)) { I2C1->CR1 &= ~I2C_CR1_POS; return 0; } (void)I2C1->SR2; I2C1->CR1 &= ~I2C_CR1_ACK;
    while (!(I2C1->SR1 & I2C_SR1_BTF)) { } I2C1->CR1 |= I2C_CR1_STOP; d[0] = I2C1->DR; d[1] = I2C1->DR; while (I2C1->CR1 & I2C_CR1_STOP) { } I2C1->CR1 &= ~I2C_CR1_POS; return 1; }
  I2C1->CR1 |= I2C_CR1_ACK; if (!start((a << 1) | 1)) return 0; (void)I2C1->SR2;
  for (int i = 0; i < n - 3; i++) { while (!(I2C1->SR1 & I2C_SR1_RXNE)) { } d[i] = I2C1->DR; }
  while (!(I2C1->SR1 & I2C_SR1_BTF)) { } I2C1->CR1 &= ~I2C_CR1_ACK; d[n - 3] = I2C1->DR; I2C1->CR1 |= I2C_CR1_STOP; d[n - 2] = I2C1->DR;
  while (!(I2C1->SR1 & I2C_SR1_RXNE)) { } d[n - 1] = I2C1->DR; while (I2C1->CR1 & I2C_CR1_STOP) { } return 1;
}
static void reg(uint8_t a, uint8_t r, uint8_t v) { uint8_t b[2] = {r, v}; wr(a, b, 2); }
static int rregs(uint8_t a, uint8_t r, uint8_t *d, int n) { return wr(a, &r, 1) && rd(a, d, n); }
static uint8_t crc8(const uint8_t *d) { uint8_t c = 0xFF; for (int i = 0; i < 2; i++) { c ^= d[i]; for (int b = 0; b < 8; b++) c = (c & 0x80) ? (uint8_t)((c << 1) ^ 0x31) : (uint8_t)(c << 1); } return c; }
static void sht_cmd(uint16_t c) { uint8_t b[2] = {(uint8_t)(c >> 8), (uint8_t)c}; wr(0x44, b, 2); }
static void oled_cmds(const uint8_t *c, int n) { uint8_t b[24]; b[0] = 0x00; for (int i = 0; i < n; i++) b[1 + i] = c[i]; wr(0x3C, b, n + 1); }
int main(void) {
  SysTick->LOAD = 8000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;
  RCC->APB2ENR |= RCC_APB2ENR_IOPBEN; RCC->APB1ENR |= RCC_APB1ENR_I2C1EN;
  gpio_cfg(GPIOB, 6, GPIO_AF_OD_50MHZ); gpio_cfg(GPIOB, 7, GPIO_AF_OD_50MHZ);
  GPIOB->BSRR = 1u; gpio_cfg(GPIOB, 0, GPIO_IN_PULL);
  I2C1->CR2 = 8; I2C1->CCR = 40; I2C1->TRISE = 9; I2C1->CR1 = I2C_CR1_PE;
  delay(5);
  uint8_t d[8];
  /* ---- SHT31 */
  sht_cmd(0x2400); delay(1); res[0] = !rd(0x44, d, 6);
  delay(16); if (rd(0x44, d, 6)) { res[1] = (d[0] << 8) | d[1]; res[2] = (d[3] << 8) | d[4]; res[3] = crc8(d) == d[2] && crc8(d + 3) == d[5]; }
  { uint32_t t0 = ms; sht_cmd(0x2C06); if (rd(0x44, d, 6)) { res[4] = ms - t0; res[5] = (d[0] << 8) | d[1]; } }
  sht_cmd(0xF32D); if (rd(0x44, d, 3)) { res[6] = (d[0] << 8) | d[1]; res[7] = crc8(d) == d[2]; }
  sht_cmd(0x2737); delay(120); sht_cmd(0xE000); res[8] = rd(0x44, d, 6); sht_cmd(0xE000); res[9] = !rd(0x44, d, 6); sht_cmd(0x3093);
  /* ---- PCF8574: P0-P3 low, P4-P7 inputs (high) */
  { uint8_t b = 0xF0; wr(0x20, &b, 1); }
  /* ---- MPR121 (as the Adafruit library sets it up, with auto-configuration) */
  reg(0x5A, 0x80, 0x63); delay(1); reg(0x5A, 0x5E, 0x00);
  rregs(0x5A, 0x5D, d, 1); res[12] = d[0];
  for (int i = 0; i < 12; i++) { reg(0x5A, 0x41 + 2 * i, 12); reg(0x5A, 0x42 + 2 * i, 6); }
  reg(0x5A, 0x2B, 1); reg(0x5A, 0x2C, 1); reg(0x5A, 0x2D, 0x0E); reg(0x5A, 0x2E, 0); reg(0x5A, 0x2F, 1); reg(0x5A, 0x30, 5); reg(0x5A, 0x31, 1); reg(0x5A, 0x32, 0);
  reg(0x5A, 0x5B, 0); reg(0x5A, 0x5C, 0x10); reg(0x5A, 0x5D, 0x20);
  reg(0x5A, 0x7D, 200); reg(0x5A, 0x7F, 180); reg(0x5A, 0x7E, 130); reg(0x5A, 0x7B, 0x0B);
  reg(0x5A, 0x5E, 0x8F);
  /* ---- QMC5883L: SET / RESET period, continuous, 200 Hz, 2 G, OSR 512 */
  reg(0x0D, 0x0B, 0x01); reg(0x0D, 0x09, 0x0D);
  /* ---- SH1106 1.3": the usual set-up, clear the 132 x 8 memory, a bar on page 0 from column 2 */
  { static const uint8_t init[] = {0xAE, 0xD5, 0x80, 0xA8, 0x3F, 0xD3, 0x00, 0x40, 0xAD, 0x8B, 0xA1, 0xC8, 0xDA, 0x12, 0x81, 0x80, 0xD9, 0x22, 0xDB, 0x35, 0xA4, 0xA6};
    oled_cmds(init, sizeof init);
    uint8_t row[33]; row[0] = 0x40;
    for (int pg = 0; pg < 8; pg++) { uint8_t c[3] = {(uint8_t)(0xB0 + pg), 0x00, 0x10}; oled_cmds(c, 3); for (int i = 1; i <= 32; i++) row[i] = 0; for (int k = 0; k < 4; k++) wr(0x3C, row, 33); wr(0x3C, row, 5); }   /* 4 x 32 + 4 = 132 columns */
    uint8_t c[3] = {0xB0, 0x02, 0x10}; oled_cmds(c, 3); for (int i = 1; i <= 32; i++) row[i] = 0xFF; for (int k = 0; k < 4; k++) wr(0x3C, row, 33);
    uint8_t on = 0xAF; oled_cmds(&on, 1); res[20] = 1; }
  for (;;) {
    if (rd(0x20, d, 1)) res[10] = d[0];
    res[11] = GPIOB->IDR & 1;
    if (rregs(0x5A, 0x00, d, 2)) res[13] = d[0] | (d[1] << 8);
    if (rregs(0x5A, 0x04, d, 2)) res[14] = d[0] | (d[1] << 8);
    if (rregs(0x5A, 0x1E, d, 1)) res[15] = d[0];
    if (rregs(0x0D, 0x06, d, 1) && (d[0] & 1)) { if (rregs(0x0D, 0x00, d, 6)) { res[16] = (uint16_t)(d[0] | (d[1] << 8)); res[17] = (uint16_t)(d[2] | (d[3] << 8)); res[18] = (uint16_t)(d[4] | (d[5] << 8)); } rregs(0x0D, 0x06, d, 1); res[19] = d[0]; }
    res[31]++;
    delay(5);
  }
}
