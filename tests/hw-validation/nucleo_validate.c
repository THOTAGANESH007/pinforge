/* PinForge <-> real NUCLEO-F411RE validation firmware (one file, no wiring).
   Prints one line per measurement on USART2 (the ST-LINK virtual COM port) at 115200 8N1 and ends with "END".
   Run the SAME .bin on the board and in the simulator (run-sim-f411.js), then compare the two outputs (compare-f411.js).
   Timings are in CPU cycles from the DWT cycle counter. Lines marked [note] differ from chip to chip and are only reported.
   Part 1 runs on the 16 MHz HSI with 0 flash wait states; part 2 switches to 100 MHz (HSE bypass 8 MHz from the ST-LINK, or the HSI
   if that does not start) with 3 wait states and measures the flash accelerator (ART), the DMA and the USART again. */
#include "stm32f4xx.h"

#define GUARD 4000000u
static inline uint32_t cy(void) { return DWT->CYCCNT; }

/* ---------- USART2 on PA2 (AF7) ---------- */
static void putc_(char c) { while (!(USART2->SR & (1u << 7))); USART2->DR = (uint8_t)c; }
static void puts_(const char *s) { while (*s) putc_(*s++); }
static void flush(void) { uint32_t g = GUARD; while (!(USART2->SR & (1u << 6)) && --g) { } }
static void hex_(uint32_t v) { puts_("0x"); for (int i = 28; i >= 0; i -= 4) putc_("0123456789ABCDEF"[(v >> i) & 15]); }
static void dec_(uint32_t v) { char b[11]; int n = 0; do { b[n++] = '0' + v % 10; v /= 10; } while (v); while (n) putc_(b[--n]); }
static void lh(const char *id, const char *name, uint32_t v) { puts_(id); putc_(' '); puts_(name); puts_(" = "); hex_(v); puts_("\r\n"); }
static void ld(const char *id, const char *name, uint32_t v) { puts_(id); putc_(' '); puts_(name); puts_(" = "); dec_(v); puts_("\r\n"); }

/* ---------- core timing loops (inline assembly, so the instructions are known) ---------- */
static volatile uint32_t word = 0x12345678, chase;
static const uint32_t ftab[64] = { 1, 2, 3, 4, 5, 6, 7, 8 };
static uint32_t __attribute__((noinline)) t_nop(uint32_t n) { uint32_t t0 = cy(); __asm volatile("1: subs %0, #1\n bne 1b" : "+r"(n)); return cy() - t0; }
static uint32_t __attribute__((noinline)) t_ldr(uint32_t n, volatile uint32_t *p) { uint32_t t0 = cy(); __asm volatile("1: ldr r2, [%1]\n subs %0, #1\n bne 1b" : "+r"(n) : "r"(p) : "r2"); return cy() - t0; }
static uint32_t __attribute__((noinline)) t_str(uint32_t n, volatile uint32_t *p) { uint32_t t0 = cy(); __asm volatile("1: str %0, [%1]\n subs %0, #1\n bne 1b" : "+r"(n) : "r"(p) : "memory"); return cy() - t0; }
static uint32_t __attribute__((noinline)) t_chase(uint32_t n) { chase = (uint32_t)&chase; uint32_t p = (uint32_t)&chase, t0 = cy(); __asm volatile("1: ldr %1, [%1]\n subs %0, #1\n bne 1b" : "+r"(n), "+r"(p)); return cy() - t0; }
static uint32_t __attribute__((noinline)) t_mul(uint32_t n) { uint32_t a = 3, t0 = cy(); __asm volatile("1: mul %1, %1, %1\n subs %0, #1\n bne 1b" : "+r"(n), "+r"(a)); return cy() - t0; }
static uint32_t __attribute__((noinline)) t_mla(uint32_t n) { uint32_t a = 3, t0 = cy(); __asm volatile("1: mla %1, %1, %1, %0\n subs %0, #1\n bne 1b" : "+r"(n), "+r"(a)); return cy() - t0; }
static uint32_t __attribute__((noinline)) t_udiv(uint32_t n, uint32_t x, uint32_t d) { uint32_t t0 = cy(); __asm volatile("1: udiv r2, %1, %2\n subs %0, #1\n bne 1b" : "+r"(n) : "r"(x), "r"(d) : "r2"); return cy() - t0; }
static void __attribute__((noinline)) empty(void) { __asm volatile(""); }
static uint32_t __attribute__((noinline)) t_call(uint32_t n) { uint32_t t0 = cy(); while (n--) empty(); return cy() - t0; }
static uint32_t __attribute__((noinline)) t_vadd(uint32_t n) { uint32_t t0 = cy(); __asm volatile("vmov.f32 s0, #1.0\n vmov.f32 s1, #0.5\n1: vadd.f32 s0, s0, s1\n subs %0, #1\n bne 1b" : "+r"(n) :: "s0", "s1"); return cy() - t0; }
static uint32_t __attribute__((noinline)) t_vmul(uint32_t n) { uint32_t t0 = cy(); __asm volatile("vmov.f32 s0, #1.0\n vmov.f32 s1, #1.0\n1: vmul.f32 s0, s0, s1\n subs %0, #1\n bne 1b" : "+r"(n) :: "s0", "s1"); return cy() - t0; }
static uint32_t __attribute__((noinline)) t_vmla(uint32_t n) { uint32_t t0 = cy(); __asm volatile("vmov.f32 s0, #1.0\n vmov.f32 s1, #0.5\n1: vmla.f32 s0, s1, s1\n subs %0, #1\n bne 1b" : "+r"(n) :: "s0", "s1"); return cy() - t0; }
static uint32_t __attribute__((noinline)) t_vdiv(uint32_t n) { uint32_t t0 = cy(); __asm volatile("vmov.f32 s0, #2.0\n vmov.f32 s1, #1.0\n1: vdiv.f32 s2, s0, s1\n subs %0, #1\n bne 1b" : "+r"(n) :: "s0", "s1", "s2"); return cy() - t0; }
static uint32_t __attribute__((noinline)) t_vsqrt(uint32_t n) { uint32_t t0 = cy(); __asm volatile("vmov.f32 s0, #2.0\n1: vsqrt.f32 s2, s0\n subs %0, #1\n bne 1b" : "+r"(n) :: "s0", "s2"); return cy() - t0; }
static uint32_t __attribute__((noinline)) t_vldr(uint32_t n, const volatile uint32_t *p) { uint32_t t0 = cy(); __asm volatile("1: vldr s0, [%1]\n subs %0, #1\n bne 1b" : "+r"(n) : "r"(p) : "s0"); return cy() - t0; }
static uint32_t __attribute__((noinline)) t_line(void) { uint32_t t0 = cy(); __asm volatile(".rept 64\n nop\n .endr"); return cy() - t0; }   /* 64 NOPs, straight line */
/* a loop in RAM: subs r0, #1 / bne / bx lr (copied to SRAM by the start-up code as initialised data) */
static uint16_t ramloop[4] __attribute__((aligned(4))) = { 0x3801, 0xD1FD, 0x4770, 0xBF00 };
static uint32_t t_ram(uint32_t n) { void (*f)(uint32_t) = (void (*)(uint32_t))((uint32_t)ramloop | 1); __asm volatile("dsb\n isb"); uint32_t t0 = cy(); f(n); return cy() - t0; }
/* the same, run twice: the first run fills the ART cache, the second runs from it */
static void core_lines(const char *p, int big) {
  char id[6] = { p[0], 0, 0, 0, 0, 0 };
  static const char *const nm[] = { "subs/bne loop x1000 [cycles]", "ldr from SRAM x1000 [cycles]", "str to SRAM x1000 [cycles]", "dependent ldr x1000 [cycles]",
    "mul x1000 [cycles]", "mla x1000 [cycles]", "udiv FFFFFFFF/3 x100 [cycles]", "udiv 100/7 x100 [cycles]", "bl + bx x100 [cycles]", "vadd.f32 x1000 [cycles]",
    "vmul.f32 x1000 [cycles]", "vmla.f32 x1000 [cycles]", "vdiv.f32 x100 [cycles]", "vsqrt.f32 x100 [cycles]", "ldr from flash x1000 [cycles]", "vldr from SRAM x1000 [cycles]",
    "64 NOPs straight [cycles]", "loop in SRAM x1000 [cycles]" };
  uint32_t v[18];
  v[0] = t_nop(1000); v[1] = t_ldr(1000, &word); v[2] = t_str(1000, &word); v[3] = t_chase(1000); v[4] = t_mul(1000); v[5] = t_mla(1000);
  v[6] = t_udiv(100, 0xFFFFFFFFu, 3); v[7] = t_udiv(100, 100, 7); v[8] = t_call(100); v[9] = t_vadd(1000); v[10] = t_vmul(1000); v[11] = t_vmla(1000);
  v[12] = t_vdiv(100); v[13] = t_vsqrt(100); v[14] = t_ldr(1000, (volatile uint32_t *)ftab); v[15] = t_vldr(1000, &word); v[16] = t_line(); v[17] = t_ram(1000);
  (void)big;
  for (int i = 0; i < 18; i++) { int n = i + 1; if (n < 10) { id[1] = '0' + n; id[2] = 0; } else { id[1] = '0' + n / 10; id[2] = '0' + n % 10; id[3] = 0; } ld(id, nm[i], v[i]); }
}

/* ---------- exceptions ---------- */
static volatile uint32_t pend_at;
void PendSV_Handler(void) { pend_at = cy(); }
static void pendsv(const char *a, const char *b) {
  uint32_t t0 = cy(); SCB->ICSR = 1u << 28; __asm volatile("dsb\n isb"); uint32_t t1 = cy();
  ld(a, "PendSV: pend to handler [cycles]", pend_at - t0); ld(b, "PendSV: pend to back in thread [cycles]", t1 - t0);
}
static volatile uint32_t uf_cfsr, uf_step;
__attribute__((naked)) void UsageFault_Handler(void) {
  __asm volatile("tst lr, #4\n ite eq\n mrseq r0, msp\n mrsne r0, psp\n"
                 "ldr r1, =0xE000ED28\n ldr r2, [r1]\n str r2, [r1]\n ldr r3, =uf_cfsr\n str r2, [r3]\n"
                 "ldr r3, =uf_step\n ldr r3, [r3]\n ldr r2, [r0, #24]\n add r2, r3\n str r2, [r0, #24]\n bx lr\n .ltorg");
}

/* ---------- peripherals ---------- */
static uint32_t timer8(TIM_TypeDef *t, uint32_t psc, uint32_t arr) {   /* 8 update periods in CPU cycles */
  t->CR1 = 0; t->PSC = psc; t->ARR = arr; t->EGR = 1; t->SR = 0; t->CR1 = 1;
  uint32_t g = GUARD; while (!(t->SR & 1) && --g) { } t->SR = 0;
  uint32_t t0 = cy();
  for (int i = 0; i < 8 && g; i++) { g = GUARD; while (!(t->SR & 1) && --g) { } t->SR = 0; }
  t->CR1 = 0; return g ? cy() - t0 : 0;
}
static uint32_t uart10(void) {   /* 10 characters, from the first write until TC */
  flush(); uint32_t t0 = cy(); puts_("0123456789"); flush(); uint32_t t = cy() - t0; puts_("\r\n"); return t;
}
static uint32_t adc_once(uint32_t ch, uint32_t smp, uint32_t *raw) {
  ADC1->SMPR1 = smp << (3 * (ch - 10)); ADC1->SQR3 = ch; ADC1->SR = 0;
  uint32_t t0 = cy(); ADC1->CR2 |= 1u << 30; uint32_t g = GUARD; while (!(ADC1->SR & 2) && --g) { } uint32_t t = cy() - t0;
  *raw = ADC1->DR; return g ? t : 0;
}
static uint32_t dma_copy(const void *src, void *dst, uint32_t n) {   /* DMA2 stream 0, memory to memory, words */
  DMA_Stream_TypeDef *s = DMA2_Stream0; s->CR = 0; while (s->CR & 1) { }
  DMA2->LIFCR = 0x3D; s->PAR = (uint32_t)src; s->M0AR = (uint32_t)dst; s->NDTR = n; s->FCR = 0;
  s->CR = (2u << 6) | (1u << 9) | (1u << 10) | (2u << 11) | (2u << 13);   /* M2M, PINC, MINC, 32-bit both sides */
  uint32_t t0 = cy(); s->CR |= 1; uint32_t g = GUARD; while (!(DMA2->LISR & (1u << 5)) && --g) { } return g ? cy() - t0 : 0;
}
static void acr(uint32_t ws, uint32_t bits) { FLASH->ACR = ws; FLASH->ACR = ws | (3u << 11); FLASH->ACR = ws; FLASH->ACR = ws | bits; (void)FLASH->ACR; }   /* caches reset, then on */

static uint32_t src[256], dst[256];

int main(void) {
  /* reset state, read before anything is changed */
  uint32_t csr = RCC->CSR, rcr = RCC->CR, pll = RCC->PLLCFGR, facr = FLASH->ACR, cfgr = RCC->CFGR;
  CoreDebug->DEMCR |= 1u << 24; DWT->CYCCNT = 0; DWT->CTRL |= 1;
  RCC->AHB1ENR |= 1u | 4u | (1u << 12) | (1u << 22);   /* GPIOA, GPIOC, CRC, DMA2 */
  RCC->APB1ENR |= 1u | 2u | (1u << 17);                /* TIM2, TIM3, USART2 */
  RCC->APB2ENR |= 1u << 8;                             /* ADC1 */
  GPIOA->MODER = (GPIOA->MODER & ~(3u << 4)) | (2u << 4); GPIOA->AFR[0] = (GPIOA->AFR[0] & ~(15u << 8)) | (7u << 8);
  USART2->BRR = 139; USART2->CR1 = (1u << 13) | (1u << 3);   /* 16 MHz / 139 = 115108 baud */
  for (volatile int i = 0; i < 20000; i++) { }
  puts_("\r\nPinForge NUCLEO-F411RE validation, part 1 (16 MHz HSI)\r\n");

  /* F: identity and reset state */
  lh("F1", "CPUID", SCB->CPUID);
  lh("F2", "DBGMCU IDCODE [note]", DBGMCU->IDCODE);
  ld("F3", "flash size KB", *(volatile uint16_t *)0x1FFF7A22);
  lh("F4", "RCC_CSR reset flags [note]", csr);
  lh("F5", "RCC_CR low byte (HSION, HSIRDY, HSITRIM 16)", rcr & 0xFF);
  lh("F6", "RCC_CR HSICAL [note]", (rcr >> 8) & 0xFF);
  lh("F7", "RCC_PLLCFGR at reset", pll);
  lh("F8", "FLASH_ACR at reset", facr);
  lh("F9", "RCC_CFGR at reset", cfgr);
  ld("F10", "TS_CAL1 [note]", *(volatile uint16_t *)0x1FFF7A2C);
  ld("F11", "TS_CAL2 [note]", *(volatile uint16_t *)0x1FFF7A2E);
  ld("F12", "VREFINT_CAL [note]", *(volatile uint16_t *)0x1FFF7A2A);
  lh("F13", "unique ID word 0 [note]", *(volatile uint32_t *)0x1FFF7A10);
  lh("F14", "FPU CPACR (CP10, CP11 full access)", SCB->CPACR);
  lh("F15", "FPCCR (ASPEN, LSPEN)", FPU->FPCCR);

  /* C: core timing at 16 MHz, 0 wait states, ART off (reset state) */
  core_lines("C", 1);

  /* E: exception entry */
  pendsv("E1", "E2");
  { volatile float f = 1.5f; f = f * 2.0f; (void)f; }   /* the thread now has a floating-point context (lazy stacking: nothing saved yet) */
  pendsv("E3", "E4");
  FPU->FPCCR &= ~(1u << 30);                             /* LSPEN off: the FP registers are stacked at every entry */
  { volatile float f = 1.5f; f = f * 2.0f; (void)f; }
  pendsv("E5", "E6");
  FPU->FPCCR |= 1u << 30;

  /* X: usage faults (CCR traps) */
  { uint32_t r; volatile uint32_t z = 0;
    __asm volatile("udiv %0, %1, %2" : "=r"(r) : "r"(100), "r"(z)); ld("X1", "udiv by 0, no trap: result", r);
    SCB->SHCSR |= 1u << 18; SCB->CCR |= 1u << 4; uf_step = 4; uf_cfsr = 0;
    __asm volatile("udiv %0, %1, %2" : "=r"(r) : "r"(100), "r"(z)); lh("X2", "udiv by 0 with DIV_0_TRP: CFSR", uf_cfsr);
    SCB->CCR &= ~(1u << 4);
    static volatile uint8_t buf[8] __attribute__((aligned(4))) = { 0x11, 0x22, 0x33, 0x44, 0x55, 0x66, 0x77, 0x88 };
    uint32_t a = (uint32_t)buf + 1;
    __asm volatile("ldr %0, [%1, #0]" : "=l"(r) : "l"(a)); lh("X3", "unaligned ldr, no trap: value", r);
    SCB->CCR |= 1u << 3; uf_step = 2; uf_cfsr = 0;
    __asm volatile("ldr %0, [%1, #0]" : "=l"(r) : "l"(a) : "memory"); lh("X4", "unaligned ldr with UNALIGN_TRP: CFSR", uf_cfsr);
    SCB->CCR &= ~(1u << 3); }

  /* B: bit-banding */
  { static volatile uint32_t bb; bb = 0x100;
    *(volatile uint32_t *)(0x22000000u + ((uint32_t)&bb - 0x20000000u) * 32 + 5 * 4) = 1; lh("B1", "SRAM word after bit 5 set through the alias", bb);
    lh("B2", "bit 8 read through the alias", *(volatile uint32_t *)(0x22000000u + ((uint32_t)&bb - 0x20000000u) * 32 + 8 * 4)); }

  /* K: CRC unit */
  CRC->CR = 1; for (uint32_t i = 0; i < 16; i++) CRC->DR = i * 0x01010101u; lh("K1", "CRC of 16 words", CRC->DR);

  /* G: GPIO on PC10 (a free Morpho pin, CN7 pin 1) */
  GPIOC->MODER &= ~(3u << 20); GPIOC->PUPDR = (GPIOC->PUPDR & ~(3u << 20)) | (1u << 20); for (volatile int i = 0; i < 1000; i++) { }
  ld("G1", "PC10 input with pull-up", (GPIOC->IDR >> 10) & 1);
  GPIOC->PUPDR = (GPIOC->PUPDR & ~(3u << 20)) | (2u << 20); for (volatile int i = 0; i < 1000; i++) { }
  ld("G2", "PC10 input with pull-down", (GPIOC->IDR >> 10) & 1);
  GPIOC->PUPDR &= ~(3u << 20);
  GPIOA->MODER = (GPIOA->MODER & ~(3u << 10)) | (1u << 10);   /* LD2 */
  { uint32_t t0 = cy(); for (int i = 0; i < 50; i++) { GPIOA->BSRR = 1u << 5; GPIOA->BSRR = 1u << 21; } ld("G3", "100 BSRR writes (LD2) [cycles]", cy() - t0); }

  /* T: timers (APB1 = 16 MHz, timer clock 16 MHz) */
  ld("T1", "TIM2 PSC 0 ARR 999: 8 periods [cycles]", timer8(TIM2, 0, 999));
  ld("T2", "TIM3 PSC 15 ARR 99: 8 periods [cycles]", timer8(TIM3, 15, 99));
  TIM2->CR1 = 0; TIM2->PSC = 0; TIM2->ARR = 0; TIM2->CNT = 0; TIM2->SR = 0; TIM2->CR1 = 1; for (volatile int i = 0; i < 200; i++) { }
  ld("T3", "TIM2 ARR 0: CNT after 200 loops", TIM2->CNT); ld("T4", "TIM2 ARR 0: UIF", TIM2->SR & 1); TIM2->CR1 = 0; TIM2->ARR = 0xFFFFFFFF;

  /* A: ADC1, ADCCLK = 16 MHz / 2 = 8 MHz */
  ADC->CCR = 1u << 23; ADC1->CR2 = 1; for (volatile int i = 0; i < 2000; i++) { }   /* TSVREFE, ADON, stabilisation */
  { uint32_t raw;
    ld("A1", "VREFINT, 480-cycle sampling [cycles]", adc_once(17, 7, &raw)); ld("A2", "VREFINT raw [note]", raw);
    ld("A3", "VREFINT, 3-cycle sampling [cycles]", adc_once(17, 0, &raw));
    ld("A4", "temperature sensor raw, 480 cycles [note]", (adc_once(18, 7, &raw), raw)); }

  /* U: USART2 */
  ld("U1", "10 characters at 115200 (BRR 139) [cycles]", uart10());

  /* D: DMA2 memory to memory at 16 MHz */
  for (int i = 0; i < 256; i++) src[i] = i * 3u;
  ld("D1", "DMA2 256 words SRAM to SRAM [cycles]", dma_copy(src, dst, 256));
  { uint32_t s = 0; for (int i = 0; i < 256; i++) s += dst[i]; ld("D2", "sum of the copy", s); }

  /* P: 100 MHz */
  puts_("part 2 (100 MHz)\r\n"); flush();
  RCC->APB1ENR |= 1u << 28; PWR->CR |= 3u << 14;          /* regulator scale 1 */
  uint32_t t0 = cy(), g = GUARD, hse;
  RCC->CR |= (1u << 18) | (1u << 16);                      /* HSE bypass: the 8 MHz MCO of the ST-LINK */
  while (!(RCC->CR & (1u << 17)) && --g) { } hse = g != 0;
  uint32_t th = cy() - t0;
  if (!hse) RCC->CR &= ~((1u << 18) | (1u << 16));
  RCC->PLLCFGR = (hse ? 1u << 22 : 0) | (hse ? 8u : 16u) | (400u << 6) | (1u << 16) | (8u << 24);   /* 1 MHz x 400 / 4 = 100 MHz */
  t0 = cy(); RCC->CR |= 1u << 24; g = GUARD; while (!(RCC->CR & (1u << 25)) && --g) { }
  uint32_t tp = cy() - t0;
  acr(3, 0);
  RCC->CFGR = 4u << 10;                                    /* APB1 / 2 (50 MHz), APB2 / 1 */
  RCC->CFGR |= 2; g = GUARD; while (((RCC->CFGR >> 2) & 3) != 2 && --g) { }
  USART2->BRR = 434;                                       /* 50 MHz / 434 = 115207 baud */
  for (volatile int i = 0; i < 1000; i++) { }
  puts_("\r\n");
  ld("P1", "HSE bypass started (1 = yes)", hse);
  ld("P2", "HSE ready after [cycles] [note]", th);
  ld("P3", "PLL lock after [cycles] [note]", tp);
  lh("P4", "RCC_CFGR", RCC->CFGR & 0xFFFF);
  lh("P5", "PWR_CSR (VOSRDY)", PWR->CSR & (1u << 14));
  ld("P6", "TIM2 PSC 0 ARR 999: 8 periods (timer clock 100 MHz) [cycles]", timer8(TIM2, 0, 999));

  /* Q: flash at 100 MHz, 3 wait states, with the ART parts on and off */
  static const uint32_t A[5] = { 0, 1u << 8, 1u << 9, (1u << 9) | (1u << 10), (1u << 8) | (1u << 9) | (1u << 10) };
  static const char *const AN[5] = { "all off", "prefetch", "I-cache", "I + D cache", "all on" };
  char id[5] = { 'Q', '0', 0, 0, 0 };
  for (int k = 0; k < 5; k++) {
    acr(3, A[k]);
    uint32_t v1 = t_nop(1000), v2 = t_line(), v3 = t_line(), v4 = t_ldr(1000, (volatile uint32_t *)ftab), v5 = t_call(100);
    const char *nm[5] = { "subs/bne loop x1000", "64 NOPs first run", "64 NOPs second run", "ldr from flash x1000", "bl + bx x100" };
    uint32_t v[5] = { v1, v2, v3, v4, v5 };
    for (int j = 0; j < 5; j++) { id[1] = '1' + k; id[2] = '1' + j; puts_(id); putc_(' '); puts_(AN[k]); puts_(": "); puts_(nm[j]); puts_(" [cycles] = "); dec_(v[j]); puts_("\r\n"); }
  }
  acr(3, A[4]);
  ld("R1", "loop in SRAM x1000 at 100 MHz [cycles]", t_ram(1000));
  ld("R2", "ldr from SRAM x1000 at 100 MHz [cycles]", t_ldr(1000, &word));
  ld("R3", "vdiv.f32 x100 at 100 MHz [cycles]", t_vdiv(100));
  ld("R4", "DMA2 256 words SRAM to SRAM [cycles]", dma_copy(src, dst, 256));
  ld("R5", "DMA2 256 words flash to SRAM [cycles]", dma_copy(ftab, dst, 64) + dma_copy(ftab, dst + 64, 64) + dma_copy(ftab, dst + 128, 64) + dma_copy(ftab, dst + 192, 64));
  ld("R6", "10 characters at 115200 (BRR 434, APB1 50 MHz) [cycles]", uart10());
  ld("R7", "100 BSRR writes (LD2) at 100 MHz [cycles]", ({ uint32_t s0 = cy(); for (int i = 0; i < 50; i++) { GPIOA->BSRR = 1u << 5; GPIOA->BSRR = 1u << 21; } cy() - s0; }));
  { uint32_t raw; ADC->CCR = (1u << 23) | (1u << 16);   /* ADCCLK = 100 MHz / 4 = 25 MHz */
    ld("R8", "VREFINT, 480-cycle sampling, ADCCLK 25 MHz [cycles]", adc_once(17, 7, &raw)); }
  puts_("END\r\n");
  flush();
  for (;;) { GPIOA->BSRR = 1u << 5; for (volatile int i = 0; i < 2000000; i++) { } GPIOA->BSRR = 1u << 21; for (volatile int i = 0; i < 2000000; i++) { } }
}
