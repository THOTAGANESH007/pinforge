#include <stdint.h>
#include "lpc17xx.h"
/* Power-on RAM: a global without a value (.bss) starts at 0 and one with a value (.data) has it, because the startup code sets them; a local
   that is read before it is written holds whatever was in RAM. res[0] = 1 when done, res[1] = sum of a zeroed global array, res[2] = the .data
   value, res[3] = sum of a local array the code never filled (the bug), res[4] = the same with the local filled first (the fix). */
#pragma GCC diagnostic ignored "-Wuninitialized"   /* sum_unfilled reads an unset local on purpose */
volatile uint32_t res[8];
static uint32_t zeroed[16];
static uint32_t preset = 1234;

__attribute__((noinline)) static uint32_t sum_unfilled(void) { volatile uint32_t a[16]; uint32_t s = 0; for (int i = 0; i < 16; i++) s += a[i]; return s; }
__attribute__((noinline)) static uint32_t sum_filled(void) { volatile uint32_t a[16]; for (int i = 0; i < 16; i++) a[i] = 0; uint32_t s = 0; for (int i = 0; i < 16; i++) s += a[i]; return s; }

int main(void) {
  uint32_t s = 0;
  for (int i = 0; i < 16; i++) s += zeroed[i];
  res[1] = s; res[2] = preset;
  res[3] = sum_unfilled();
  res[4] = sum_filled();
  res[0] = 1;
  for (;;) { }
}
