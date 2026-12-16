#include "stm32f1.h"
/* DS18B20 on PB11 (open drain, 4.7 k pull-up in the test circuit), against the data sheet: reset length, presence, power supply bit, the
   power-on scratchpad (+85 C), resolution and conversion time, write slots held too long, COPY / RECALL, SEARCH ROM, the alarm flag (ALARM SEARCH).
   -DPARASITE: VDD on GND; a conversion and a COPY SCRATCHPAD with and without the strong pull-up; a reset held low over 960 us. TIM2 counts microseconds. */
volatile uint32_t res[32];
#define DQ_LOW()  (GPIOB->BRR = 1u << 11)
#define DQ_FREE() (GPIOB->BSRR = 1u << 11)
#define DQ_IN()   ((GPIOB->IDR >> 11) & 1u)
static void us(uint32_t n) { TIM2->CNT = 0; while (TIM2->CNT < n) { } }
static int reset_us(uint32_t lo) { DQ_LOW(); us(lo); DQ_FREE(); us(70); int p = !DQ_IN(); us(430); return p; }
static int ow_reset(void) { return reset_us(500); }
static void ow_bit_t(int b, uint32_t lo1) { DQ_LOW(); if (b) { us(lo1); DQ_FREE(); us(65 - lo1); } else { us(65); DQ_FREE(); us(3); } }
static void ow_bit(int b) { ow_bit_t(b, 3); }
static int ow_rbit(void) { DQ_LOW(); us(2); DQ_FREE(); us(8); int b = DQ_IN(); us(55); return b; }
static void ow_write_t(uint8_t v, uint32_t lo1) { for (int i = 0; i < 8; i++) { ow_bit_t(v & 1, lo1); v >>= 1; } }
static void ow_write(uint8_t v) { ow_write_t(v, 3); }
static uint8_t ow_read(void) { uint8_t v = 0; for (int i = 0; i < 8; i++) { v >>= 1; if (ow_rbit()) v |= 0x80; } return v; }
static __attribute__((unused)) uint8_t crc8(const volatile uint8_t *d, int n) { uint8_t c = 0; while (n--) { uint8_t b = *d++; for (int i = 0; i < 8; i++) { uint8_t m = (c ^ b) & 1; c >>= 1; if (m) c ^= 0x8C; b >>= 1; } } return c; }
static volatile uint8_t pad[9], rom[8], found[4][8];
static void read_pad(void) { ow_reset(); ow_write(0xCC); ow_write(0xBE); for (int i = 0; i < 9; i++) pad[i] = ow_read(); }
static uint32_t convert(int strong) {   /* ms until the probe says done (read slot = 1) */
  ow_reset(); ow_write(0xCC); ow_write(0x44);
  if (strong) { DQ_FREE(); gpio_cfg(GPIOB, 11, GPIO_OUT_PP_2MHZ); us(50000); for (int i = 0; i < 15; i++) us(50000); gpio_cfg(GPIOB, 11, GPIO_OUT_OD_2MHZ); return 800; }
  uint32_t ms = 0; while (!ow_rbit() && ms < 2000) { us(1000); ms++; } return ms; }
/* SEARCH ROM (Maxim application note 187): every probe answers each bit and its complement, wired-AND; the master picks a direction */
static __attribute__((unused)) int search_all(uint8_t cmd) {
  int n = 0, last = -1;
  uint8_t id[8] = {0};
  for (;;) {
    if (!ow_reset()) return n;
    ow_write(cmd); int fork = -1;
    for (int i = 0; i < 64; i++) {
      int b = ow_rbit(), c = ow_rbit(), dir;
      if (b && c) return n;                                  /* nobody answered */
      if (b != c) dir = b;
      else { if (i < last) dir = (id[i >> 3] >> (i & 7)) & 1; else dir = (i == last); if (!dir) fork = i; }
      if (dir) id[i >> 3] |= 1u << (i & 7); else id[i >> 3] &= ~(1u << (i & 7));
      ow_bit(dir);
    }
    for (int k = 0; k < 8; k++) found[n][k] = id[k];
    n++; last = fork; if (last < 0 || n >= 4) return n;
  }
}
int main(void) {
  RCC->APB2ENR |= RCC_APB2ENR_IOPBEN; RCC->APB1ENR |= RCC_APB1ENR_TIM2EN;
  DQ_FREE(); gpio_cfg(GPIOB, 11, GPIO_OUT_OD_2MHZ);
  TIM2->PSC = 7; TIM2->ARR = 0xFFFF; TIM2->EGR = TIM_EGR_UG; TIM2->CR1 = TIM_CR1_CEN;
  us(2000);
  res[0] = reset_us(300);                                    /* too short for a reset: no presence */
  res[1] = ow_reset();
  ow_write(0xCC); ow_write(0xB4); res[2] = ow_rbit();       /* READ POWER SUPPLY: 1 = VDD, 0 = parasite */
#ifndef PARASITE
  read_pad(); res[3] = pad[0] | (pad[1] << 8); res[4] = pad[4]; res[5] = crc8(pad, 8) == pad[8];   /* before any conversion: +85 C, 12 bits */
  ow_reset(); ow_write(0xCC); ow_write(0x4E); ow_write(0x20); ow_write(0x10); ow_write(0x1F);   /* TH, TL, 9 bits */
  read_pad(); res[6] = pad[4];
  res[7] = convert(0); read_pad(); res[8] = pad[0] | (pad[1] << 8);
  ow_reset(); ow_write(0xCC); ow_write(0x4E); ow_write(0x20); ow_write(0x10); ow_write(0x7F);   /* back to 12 bits */
  res[9] = convert(0); read_pad(); res[10] = pad[0] | (pad[1] << 8);
  ow_reset(); ow_write_t(0xCC, 40); ow_write(0xBE); res[11] = ow_read();   /* the 1s of SKIP ROM held 40 us low: read as 0s, the command is lost */
  ow_reset(); ow_write(0xCC); ow_write(0x48); us(12000);   /* COPY SCRATCHPAD (TH 20h) to the EEPROM: 10 ms */
  ow_reset(); ow_write(0xCC); ow_write(0x4E); ow_write(0x33); ow_write(0x10); ow_write(0x7F);
  read_pad(); res[12] = pad[2];
  ow_reset(); ow_write(0xCC); ow_write(0xB8); us(1000); read_pad(); res[13] = pad[2];   /* RECALL E2: TH back from the EEPROM */
  res[14] = search_all(0xF0); res[16] = crc8(found[0], 7) == found[0][7]; res[17] = res[14] > 1 ? crc8(found[1], 7) == found[1][7] : 0;
  ow_reset(); ow_write(0x33); for (int i = 0; i < 8; i++) rom[i] = ow_read();
  int same = 1; for (int i = 0; i < 8; i++) if (rom[i] != found[0][i]) same = 0; res[18] = same;
  ow_reset(); ow_write(0x55); for (int i = 0; i < 8; i++) ow_write(found[0][i]); ow_write(0xBE); res[19] = ow_read() | (ow_read() << 8);   /* MATCH ROM */
  /* the alarm flag: only bits 11-4 (whole degrees) are compared, T <= TL or T >= TH. 22.5625 C converts to 22.5 at 9 bits: whole part 22 */
  ow_reset(); ow_write(0xCC); ow_write(0x4E); ow_write(22); ow_write(10); ow_write(0x1F); convert(0); res[22] = search_all(0xEC);   /* TH = 22: alarm */
  ow_reset(); ow_write(0xCC); ow_write(0x4E); ow_write(23); ow_write(10); ow_write(0x1F); convert(0); res[23] = search_all(0xEC);   /* TH = 23: none */
  ow_reset(); ow_write(0xCC); ow_write(0x4E); ow_write(40); ow_write(22); ow_write(0x1F); convert(0); res[24] = search_all(0xEC);   /* TL = 22: alarm */
#else
  convert(0); read_pad(); res[20] = pad[0] | (pad[1] << 8);   /* parasite power, only the resistor during the conversion: garbage (85 C here) */
  convert(1); read_pad(); res[21] = pad[0] | (pad[1] << 8);   /* with the strong pull-up: right */
  /* COPY SCRATCHPAD needs the strong pull-up too (10 ms): without it the EEPROM keeps its old TH (4Bh) */
  ow_reset(); ow_write(0xCC); ow_write(0x4E); ow_write(0x55); ow_write(0x10); ow_write(0x7F);
  ow_reset(); ow_write(0xCC); ow_write(0x48); us(12000);
  ow_reset(); ow_write(0xCC); ow_write(0x4E); ow_write(0x11); ow_write(0x10); ow_write(0x7F);
  ow_reset(); ow_write(0xCC); ow_write(0xB8); us(1000); read_pad(); res[25] = pad[2];
  ow_reset(); ow_write(0xCC); ow_write(0x4E); ow_write(0x66); ow_write(0x10); ow_write(0x7F);
  ow_reset(); ow_write(0xCC); ow_write(0x48); DQ_FREE(); gpio_cfg(GPIOB, 11, GPIO_OUT_PP_2MHZ); us(12000); gpio_cfg(GPIOB, 11, GPIO_OUT_OD_2MHZ);
  ow_reset(); ow_write(0xCC); ow_write(0x4E); ow_write(0x11); ow_write(0x10); ow_write(0x7F);
  ow_reset(); ow_write(0xCC); ow_write(0xB8); us(1000); read_pad(); res[26] = pad[2];
  /* note 13: a 500 us reset keeps the scratchpad; one held 1000 us can restart a parasite-powered probe (TH back from the EEPROM, 85 C) */
  ow_reset(); ow_write(0xCC); ow_write(0x4E); ow_write(0x77); ow_write(0x10); ow_write(0x7F);
  read_pad(); res[29] = pad[2];
  reset_us(1000); read_pad(); res[27] = pad[2]; res[28] = pad[0] | (pad[1] << 8);
#endif
  res[15] = 99; for (;;) { }
}
