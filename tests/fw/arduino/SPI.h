/* SPI for the minimal Blue Pill Arduino core: SPI1 on PA5 (SCK), PA6 (MISO), PA7 (MOSI), APB2 = 72 MHz. */
#pragma once
#include "Arduino.h"
#define SPI_MODE0 0x00
#define SPI_MODE1 0x01
#define SPI_MODE2 0x02
#define SPI_MODE3 0x03
#define SPI_CLOCK_DIV2 2
#define SPI_CLOCK_DIV4 4
#define SPI_CLOCK_DIV8 8
#define SPI_CLOCK_DIV16 16
#define SPI_CLOCK_DIV32 32
#define SPI_CLOCK_DIV64 64
#define SPI_CLOCK_DIV128 128
typedef uint8_t BitOrder;
class SPISettings {
 public:
  SPISettings(uint32_t clock = 4000000, uint8_t bitOrder = MSBFIRST, uint8_t dataMode = SPI_MODE0) : clock(clock), order(bitOrder), mode(dataMode) {}
  uint32_t clock; uint8_t order, mode;
};
class SPIClass {
 public:
  void begin(void);
  void end(void);
  void beginTransaction(SPISettings s);
  void endTransaction(void) {}
  uint8_t transfer(uint8_t b);
  uint16_t transfer16(uint16_t w) { uint8_t h = transfer(w >> 8); return (uint16_t)(h << 8) | transfer(w & 0xFF); }
  void transfer(void *buf, size_t n) { uint8_t *p = (uint8_t *)buf; for (size_t i = 0; i < n; i++) p[i] = transfer(p[i]); }
  void setBitOrder(uint8_t o);
  void setDataMode(uint8_t m);
  void setClockDivider(uint8_t d);
  void usingInterrupt(int) {}
 private:
  void apply(void);
  uint32_t clk = 4000000; uint8_t order = MSBFIRST, mode = SPI_MODE0;
};
extern SPIClass SPI;
