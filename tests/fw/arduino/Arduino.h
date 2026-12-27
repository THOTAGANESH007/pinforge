/* A minimal Arduino core for the STM32F103 Blue Pill, so that unmodified Arduino libraries (DHT, OneWire, HX711, MFRC522, Adafruit ...) can be
   built and run in the PinForge simulator: tests/sensor-libs. 72 MHz from the 8 MHz crystal (as STM32duino), pins numbered PA0 = 0 ... PA15 = 15,
   PB0 = 16 ... PB15 = 31, PC13 = 45. Serial is USART1 (PA9) at 115200. Only what the tested libraries use is here. */
#pragma once
#include <stdint.h>
#include <stddef.h>
#include <string.h>
#include <math.h>
extern "C" {
#include "stm32f1.h"
}
typedef bool boolean;
typedef uint8_t byte;
typedef uint16_t word;
#define HIGH 1
#define LOW 0
#define INPUT 0
#define OUTPUT 1
#define INPUT_PULLUP 2
#define INPUT_PULLDOWN 3
#define OUTPUT_OPEN_DRAIN 4
#define CHANGE 2
#define FALLING 3
#define RISING 4
#define LSBFIRST 0
#define MSBFIRST 1
#define DEC 10
#define HEX 16
#define BIN 2
#define OCT 8
#define NOT_AN_INTERRUPT (-1)
#define PI 3.1415926535897932384626433832795
#define F(s) (s)
#define PSTR(s) (s)
#define PROGMEM
#define pgm_read_byte(a) (*(const uint8_t *)(a))
#define pgm_read_word(a) (*(const uint16_t *)(a))
#define FPSTR(s) (s)
typedef char __FlashStringHelper;
#ifndef min
#define min(a, b) ((a) < (b) ? (a) : (b))
#endif
#ifndef max
#define max(a, b) ((a) > (b) ? (a) : (b))
#endif
#define constrain(x, lo, hi) ((x) < (lo) ? (lo) : ((x) > (hi) ? (hi) : (x)))
#define bitRead(v, b) (((v) >> (b)) & 1)
#define bitSet(v, b) ((v) |= (1UL << (b)))
#define bitClear(v, b) ((v) &= ~(1UL << (b)))
#define bitWrite(v, b, x) ((x) ? bitSet(v, b) : bitClear(v, b))
#define bit(b) (1UL << (b))
#define lowByte(w) ((uint8_t)((w) & 0xff))
#define highByte(w) ((uint8_t)((w) >> 8))
#define digitalPinToInterrupt(p) (p)
#define clockCyclesPerMicrosecond() 72
#define F_CPU 72000000UL
#define microsecondsToClockCycles(a) ((a) * 72UL)
#ifndef ARDUINO
#define ARDUINO 10813
#endif
/* direct port access, used by libraries that toggle pins fast (Adafruit BusIO): port 0..2 = GPIOA..C */
#define digitalPinToPort(p) ((uint8_t)((p) >> 4))
#define digitalPinToBitMask(p) ((uint32_t)1u << ((p) & 15))
#define portOutputRegister(port) ((volatile uint32_t *)(0x4001080Cu + 0x400u * (port)))
#define portInputRegister(port) ((volatile uint32_t *)(0x40010808u + 0x400u * (port)))
#define ARDUINO_ARCH_PINFORGE_BLUEPILL 1

enum { PA0, PA1, PA2, PA3, PA4, PA5, PA6, PA7, PA8, PA9, PA10, PA11, PA12, PA13, PA14, PA15,
       PB0, PB1, PB2, PB3, PB4, PB5, PB6, PB7, PB8, PB9, PB10, PB11, PB12, PB13, PB14, PB15,
       PC13 = 45, PC14, PC15 };
static const uint8_t SS = PA4, MOSI = PA7, MISO = PA6, SCK = PA5;


void pinMode(uint8_t pin, uint8_t mode);
void digitalWrite(uint8_t pin, uint8_t val);
int digitalRead(uint8_t pin);
void delay(uint32_t ms);
void delayMicroseconds(uint32_t us);
uint32_t millis(void);
uint32_t micros(void);
unsigned long pulseIn(uint8_t pin, uint8_t state, unsigned long timeout = 1000000UL);
void attachInterrupt(uint8_t pin, void (*fn)(void), int mode);
void detachInterrupt(uint8_t pin);
static inline void noInterrupts(void) { __asm volatile("cpsid i" ::: "memory"); }
static inline void interrupts(void) { __asm volatile("cpsie i" ::: "memory"); }
static inline void yield(void) {}
uint8_t shiftIn(uint8_t dataPin, uint8_t clockPin, uint8_t bitOrder);
void shiftOut(uint8_t dataPin, uint8_t clockPin, uint8_t bitOrder, uint8_t val);
void arduino_init(void);
long random(long howbig);
long random(long howsmall, long howbig);
long map(long x, long in_min, long in_max, long out_min, long out_max);

class Print {
 public:
  virtual size_t write(uint8_t c) = 0;
  size_t write(const char *s) { size_t n = 0; while (*s) n += write((uint8_t)*s++); return n; }
  size_t write(const uint8_t *b, size_t n) { for (size_t i = 0; i < n; i++) write(b[i]); return n; }
  size_t print(const char *s) { return write(s); }
  size_t print(char c) { return write((uint8_t)c); }
  size_t print(unsigned long v, int base = DEC);
  size_t print(long v, int base = DEC) { if (v < 0 && base == DEC) { write('-'); return 1 + print((unsigned long)(-v), base); } return print((unsigned long)v, base); }
  size_t print(unsigned int v, int base = DEC) { return print((unsigned long)v, base); }
  size_t print(int v, int base = DEC) { return print((long)v, base); }
  size_t print(unsigned char v, int base = DEC) { return print((unsigned long)v, base); }
  size_t print(double v, int digits = 2);
  size_t println(void) { return write("\r\n"); }
  template <typename T> size_t println(T v) { size_t n = print(v); return n + println(); }
  template <typename T> size_t println(T v, int b) { size_t n = print(v, b); return n + println(); }
};
class HardwareSerial : public Print {
 public:
  void begin(unsigned long baud);
  size_t write(uint8_t c) override;
  using Print::write;
  int available(void) { return 0; }
  int read(void) { return -1; }
  void flush(void) {}
  operator bool() { return true; }
};
extern HardwareSerial Serial;
