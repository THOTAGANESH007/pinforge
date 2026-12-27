/* The minimal Blue Pill Arduino core (see Arduino.h). */
#include "Arduino.h"
#include "SPI.h"

static volatile uint32_t ms_count;
extern "C" void SysTick_Handler(void) { ms_count++; }

static GPIO_TypeDef *port_of(uint8_t pin) { return pin < 16 ? GPIOA : pin < 32 ? GPIOB : GPIOC; }
static uint32_t bit_of(uint8_t pin) { return pin & 15; }

extern "C" void (*__init_array_start[])(void) __attribute__((weak));
extern "C" void (*__init_array_end[])(void) __attribute__((weak));

void arduino_init(void) {
  /* 72 MHz: HSE 8 MHz x 9, flash 2 wait states with the prefetch buffer, APB1 = 36 MHz (STM32duino's SystemClock_Config) */
  RCC->CR |= RCC_CR_HSEON; while (!(RCC->CR & RCC_CR_HSERDY)) { }
  FLASH->ACR = 0x10 | 2;
  RCC->CFGR = RCC_CFGR_PLLSRC | RCC_CFGR_PLLMULL9 | RCC_CFGR_PPRE1_DIV2;
  RCC->CR |= RCC_CR_PLLON; while (!(RCC->CR & RCC_CR_PLLRDY)) { }
  RCC->CFGR |= RCC_CFGR_SW_PLL; while ((RCC->CFGR & 0xC) != 0x8) { }
  RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_IOPBEN | RCC_APB2ENR_IOPCEN | RCC_APB2ENR_AFIOEN;
  CoreDebug->DEMCR |= CoreDebug_DEMCR_TRCENA_Msk; DWT->CYCCNT = 0; DWT->CTRL |= DWT_CTRL_CYCCNTENA_Msk;
  SysTick->LOAD = 72000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;
  for (void (**f)(void) = __init_array_start; f && f < __init_array_end; f++) (*f)();
}

void pinMode(uint8_t pin, uint8_t mode) {
  GPIO_TypeDef *g = port_of(pin); uint32_t b = bit_of(pin), cnf;
  switch (mode) { case OUTPUT: cnf = 0x3; break; case OUTPUT_OPEN_DRAIN: cnf = 0x7; break; case INPUT_PULLUP: case INPUT_PULLDOWN: cnf = 0x8; break; default: cnf = 0x4; }
  volatile uint32_t *cr = b < 8 ? &g->CRL : &g->CRH; uint32_t sh = (b & 7) * 4;
  *cr = (*cr & ~(0xFu << sh)) | (cnf << sh);
  if (mode == INPUT_PULLUP) g->BSRR = 1u << b; else if (mode == INPUT_PULLDOWN) g->BRR = 1u << b;
}
void digitalWrite(uint8_t pin, uint8_t val) { GPIO_TypeDef *g = port_of(pin); if (val) g->BSRR = 1u << bit_of(pin); else g->BRR = 1u << bit_of(pin); }
int digitalRead(uint8_t pin) { return (port_of(pin)->IDR >> bit_of(pin)) & 1; }
uint32_t millis(void) { return ms_count; }
uint32_t micros(void) {   /* as STM32duino: milliseconds and the SysTick count, a pending wrap taken into account */
  uint32_t m, v; do { m = ms_count; v = SysTick->VAL; } while (m != ms_count);
  if ((SCB->ICSR & (1u << 26)) && v > 36000) m++;
  return m * 1000 + (72000 - 1 - v) / 72;
}
// delay() sleeps (WFI) between SysTick interrupts while more than 1.1 ms is left: same timing, and the simulator runs it faster
void delay(uint32_t ms) { uint32_t t0 = micros(), n = ms * 1000, e; while ((e = micros() - t0) < n) { if (n - e > 1100) __asm volatile("wfi"); } }
void delayMicroseconds(uint32_t us) { uint32_t t0 = DWT->CYCCNT, n = us * 72; while (DWT->CYCCNT - t0 < n) { } }
/* pulseIn counts with the DWT cycle counter, so it also works with interrupts off (the HC-SR04 library calls it inside noInterrupts()) */
unsigned long pulseIn(uint8_t pin, uint8_t state, unsigned long timeout) {
  const uint32_t lim = timeout * 72u, t0 = DWT->CYCCNT;
  while (digitalRead(pin) == state) if (DWT->CYCCNT - t0 > lim) return 0;
  while (digitalRead(pin) != state) if (DWT->CYCCNT - t0 > lim) return 0;
  const uint32_t s = DWT->CYCCNT;
  while (digitalRead(pin) == state) if (DWT->CYCCNT - t0 > lim) return 0;
  return (DWT->CYCCNT - s) / 72u;
}
uint8_t shiftIn(uint8_t dataPin, uint8_t clockPin, uint8_t bitOrder) {
  uint8_t v = 0;
  for (int i = 0; i < 8; i++) { digitalWrite(clockPin, HIGH); if (bitOrder == LSBFIRST) v |= digitalRead(dataPin) << i; else v |= digitalRead(dataPin) << (7 - i); digitalWrite(clockPin, LOW); }
  return v;
}
void shiftOut(uint8_t dataPin, uint8_t clockPin, uint8_t bitOrder, uint8_t val) {
  for (int i = 0; i < 8; i++) { digitalWrite(dataPin, bitOrder == LSBFIRST ? (val >> i) & 1 : (val >> (7 - i)) & 1); digitalWrite(clockPin, HIGH); digitalWrite(clockPin, LOW); }
}
static uint32_t rnd = 12345;
long random(long howbig) { if (!howbig) return 0; rnd = rnd * 1103515245u + 12345u; return (long)((rnd >> 8) % (uint32_t)howbig); }
long random(long lo, long hi) { return hi <= lo ? lo : lo + random(hi - lo); }
long map(long x, long a, long b, long c, long d) { return (x - a) * (d - c) / (b - a) + c; }

/* ---- attachInterrupt: EXTI line = pin number within its port ---- */
static void (*isr[16])(void);
void attachInterrupt(uint8_t pin, void (*fn)(void), int mode) {
  uint32_t b = bit_of(pin), port = pin < 16 ? 0 : pin < 32 ? 1 : 2;
  isr[b] = fn;
  AFIO->EXTICR[b >> 2] = (AFIO->EXTICR[b >> 2] & ~(0xFu << ((b & 3) * 4))) | (port << ((b & 3) * 4));
  if (mode == RISING || mode == CHANGE) EXTI->RTSR |= 1u << b; else EXTI->RTSR &= ~(1u << b);
  if (mode == FALLING || mode == CHANGE) EXTI->FTSR |= 1u << b; else EXTI->FTSR &= ~(1u << b);
  EXTI->PR = 1u << b; EXTI->IMR |= 1u << b;
  int irq = b <= 4 ? 6 + b : b <= 9 ? 23 : 40;
  NVIC->ISER[irq >> 5] = 1u << (irq & 31);
}
void detachInterrupt(uint8_t pin) { EXTI->IMR &= ~(1u << bit_of(pin)); }
static void exti(uint32_t lo, uint32_t hi) { for (uint32_t b = lo; b <= hi; b++) if (EXTI->PR & (1u << b)) { EXTI->PR = 1u << b; if (isr[b]) isr[b](); } }
extern "C" void EXTI0_IRQHandler(void) { exti(0, 0); }
extern "C" void EXTI1_IRQHandler(void) { exti(1, 1); }
extern "C" void EXTI2_IRQHandler(void) { exti(2, 2); }
extern "C" void EXTI3_IRQHandler(void) { exti(3, 3); }
extern "C" void EXTI4_IRQHandler(void) { exti(4, 4); }
extern "C" void EXTI9_5_IRQHandler(void) { exti(5, 9); }
extern "C" void EXTI15_10_IRQHandler(void) { exti(10, 15); }

/* ---- Print / Serial (USART1, PA9, 115200) ---- */
size_t Print::print(unsigned long v, int base) {
  char b[33]; int n = 0; if (base < 2) base = 10;
  do { int d = v % base; b[n++] = d < 10 ? '0' + d : 'A' + d - 10; v /= base; } while (v);
  size_t k = n; while (n) write((uint8_t)b[--n]); return k;
}
size_t Print::print(double v, int digits) {
  size_t n = 0; if (isnan(v)) return print("nan"); if (v < 0) { n += write('-'); v = -v; }
  double r = 0.5; for (int i = 0; i < digits; i++) r /= 10.0; v += r;
  unsigned long ip = (unsigned long)v; n += print(ip); double rem = v - (double)ip;
  if (digits > 0) n += write('.');
  while (digits-- > 0) { rem *= 10.0; int d = (int)rem; n += write((uint8_t)('0' + d)); rem -= d; }
  return n;
}
HardwareSerial Serial;
void HardwareSerial::begin(unsigned long baud) {
  RCC->APB2ENR |= RCC_APB2ENR_USART1EN;
  GPIOA->CRH = (GPIOA->CRH & ~(0xFu << 4)) | (0xBu << 4);   /* PA9: alternate push-pull */
  USART1->BRR = (72000000 + baud / 2) / baud; USART1->CR1 = (1u << 13) | (1u << 3);
}
size_t HardwareSerial::write(uint8_t c) { if (!(USART1->CR1 & (1u << 13))) return 0; while (!(USART1->SR & (1u << 7))) { } USART1->DR = c; return 1; }

/* ---- SPI1 ---- */
SPIClass SPI;
void SPIClass::begin(void) {
  RCC->APB2ENR |= RCC_APB2ENR_SPI1EN;
  GPIOA->CRL = (GPIOA->CRL & ~(0xFFFu << 20)) | (0xBu << 20) | (0x4u << 24) | (0xBu << 28);   /* PA5 SCK, PA7 MOSI: AF push-pull; PA6 MISO: input */
  apply();
}
void SPIClass::end(void) { SPI1->CR1 &= ~(1u << 6); }
void SPIClass::apply(void) {
  uint32_t br = 0; while (br < 7 && (72000000u >> (br + 1)) > clk) br++;
  SPI1->CR1 = 0;
  SPI1->CR1 = (1u << 2) | (1u << 9) | (1u << 8) | (br << 3) | (mode & 3) | (order == LSBFIRST ? (1u << 7) : 0) | (1u << 6);
}
void SPIClass::beginTransaction(SPISettings s) { clk = s.clock; order = s.order; mode = s.mode; apply(); }
void SPIClass::setBitOrder(uint8_t o) { order = o; apply(); }
void SPIClass::setDataMode(uint8_t m) { mode = m; apply(); }
void SPIClass::setClockDivider(uint8_t d) { clk = 72000000u / (d ? d : 4); apply(); }
uint8_t SPIClass::transfer(uint8_t b) {
  while (!(SPI1->SR & 2)) { } SPI1->DR = b; while (!(SPI1->SR & 1)) { } return (uint8_t)SPI1->DR;
}

/* ---- C++ runtime bits for -nostdlib ---- */
static uint8_t heap[4096]; static size_t heap_used;
void *operator new(size_t n) { n = (n + 7) & ~7u; if (heap_used + n > sizeof heap) return 0; void *p = heap + heap_used; heap_used += n; return p; }
void *operator new[](size_t n) { return operator new(n); }
void operator delete(void *) noexcept {}
void operator delete(void *, size_t) noexcept {}
void operator delete[](void *) noexcept {}
extern "C" void __cxa_pure_virtual(void) { for (;;) { } }
extern "C" int __cxa_guard_acquire(int *g) { return !*(char *)g; }
extern "C" void __cxa_guard_release(int *g) { *(char *)g = 1; }
extern "C" int memcmp(const void *a, const void *b, size_t n) { const uint8_t *p = (const uint8_t *)a, *q = (const uint8_t *)b; for (; n; n--, p++, q++) if (*p != *q) return *p - *q; return 0; }
extern "C" size_t strlen(const char *s) { size_t n = 0; while (s[n]) n++; return n; }
/* global objects with destructors register them for program exit; a microcontroller program never exits */
extern "C" { void *__dso_handle = 0; int __aeabi_atexit(void *, void (*)(void *), void *) { return 0; } }
/* the maths library sets errno on a domain error (sqrtf of a negative number) */
extern "C" { static int errno_value; int *__errno(void) { return &errno_value; } }
