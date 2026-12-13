#include <stdint.h>
#include "lpc17xx.h"
/* 32-bit misc-control and hint instructions: each step writes its number to res[0]; res[1] = 0xC0DE at the end. */
volatile uint32_t res[8];
int main(void) {
  res[0] = 1; __asm volatile ("dsb" ::: "memory");
  res[0] = 2; __asm volatile ("isb" ::: "memory");
  res[0] = 3; __asm volatile ("dmb" ::: "memory");
  res[0] = 4; __asm volatile ("nop.w");
  res[0] = 5; { uint32_t p = 1; __asm volatile ("msr primask, %0" :: "r"(p)); }
  res[0] = 6; { uint32_t p; __asm volatile ("mrs %0, primask" : "=r"(p)); res[2] = p; }
  res[0] = 7; { uint32_t p = 0; __asm volatile ("msr primask, %0" :: "r"(p)); }
  res[0] = 8; { uint32_t b = 0x40; __asm volatile ("msr basepri, %0" :: "r"(b)); uint32_t r; __asm volatile ("mrs %0, basepri" : "=r"(r)); res[3] = r; }
  res[0] = 9; res[1] = 0xC0DE;
  for (;;) { }
}
