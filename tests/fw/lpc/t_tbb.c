#include "lpc17xx.h"
/* Table branches: GCC compiles dense switch statements to TBB [PC, Rm] (byte offsets) and, when the cases are far apart, TBH [PC, Rm, LSL #1].
   res[0] = 1 when done, res[1] = sum of f(0..11) (TBB), res[2] = sum of g(0..11) (TBH). */
volatile uint32_t res[8];
__attribute__((noinline)) static uint32_t f(uint32_t x, uint32_t y) {   /* a different operation per case: a branch table, not a value table */
  switch (x) { case 0: return y + 3; case 1: return y * 5; case 2: return y ^ 0x55; case 3: return y << 2; case 4: return y - 9; case 5: return y >> 1;
               case 6: return y * y; case 7: return y | 0x100; case 8: return y & 0xF0; case 9: return ~y; case 10: return y % 7; default: return 1000; }
}
#define BIG(n) { volatile uint32_t a = n; for (int i = 0; i < 6; i++) a = a * 2654435761u + i; return a ^ (a >> 7) ^ (a >> 13) ^ (a >> 21); }
__attribute__((noinline)) static uint32_t g(uint32_t x) {   /* long case bodies: offsets too large for a byte table */
  switch (x) { case 0: BIG(1) case 1: BIG(2) case 2: BIG(3) case 3: BIG(4) case 4: BIG(5) case 5: BIG(6) case 6: BIG(7) case 7: BIG(8)
               case 8: BIG(9) case 9: BIG(10) case 10: BIG(11) case 11: BIG(12) case 12: BIG(13) case 13: BIG(14) case 14: BIG(15) case 15: BIG(16)
               case 16: BIG(17) case 17: BIG(18) case 18: BIG(19) case 19: BIG(20) case 20: BIG(21) case 21: BIG(22) case 22: BIG(23) case 23: BIG(24)
               default: return 7; }
}
int main(void) {
  uint32_t s = 0, t = 0;
  for (uint32_t i = 0; i < 12; i++) s += f(i, 100 + i);
  for (uint32_t i = 0; i < 26; i++) t = t * 31 + g(i);
  res[1] = s; res[2] = t; res[0] = 1;
  for (;;) { }
}
