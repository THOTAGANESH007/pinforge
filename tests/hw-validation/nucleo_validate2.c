/* PinForge <-> real NUCLEO-F411RE validation firmware, part 2 (no wiring). USART2 (ST-LINK virtual COM port) 115200 8N1, ends with "END".
   Questions left by part 1 (board_f411_1.txt):
   L  where a loop sits in flash (offset in the 16-byte line) and how the time grows with the wait states (16 MHz 0 WS, then 100 MHz with
      LATENCY 3 / 5 / 7 and the prefetch buffer / I-cache off and on)
   M  single instructions and pairs at 16 MHz, 0 WS: multiply, divide, loads after loads and stores, FPU divide overlap, FPU loads, calls
   S  loops running from SRAM       X  exception entry / return, lazy FP stacking, tail-chaining
   K  CRC unit: a data word written right after the reset bit      D  DMA2 sizes, counts, FIFO bursts, flash source
   A  ADC: sampling time, prescaler and resolution                 G  GPIO register accesses back to back
   Every timed loop is an assembly function aligned on a 16-byte flash line, so its place in flash is known. */
#include "stm32f4xx.h"

#define GUARD 4000000u
static inline uint32_t cy(void) { return DWT->CYCCNT; }
static void putc_(char c) { while (!(USART2->SR & (1u << 7))); USART2->DR = (uint8_t)c; }
static void puts_(const char *s) { while (*s) putc_(*s++); }
static void flush(void) { uint32_t g = GUARD; while (!(USART2->SR & (1u << 6)) && --g) { } }
static void hex_(uint32_t v) { puts_("0x"); for (int i = 28; i >= 0; i -= 4) putc_("0123456789ABCDEF"[(v >> i) & 15]); }
static void dec_(uint32_t v) { char b[11]; int n = 0; do { b[n++] = '0' + v % 10; v /= 10; } while (v); while (n) putc_(b[--n]); }
static void idn(char c, int a, int b) { putc_(c); if (a >= 10) putc_('0' + a / 10); putc_('0' + a % 10); if (b >= 0) putc_('0' + b); putc_(' '); }
static void lh(char c, int n, const char *name, uint32_t v) { idn(c, n, -1); puts_(name); puts_(" = "); hex_(v); puts_("\r\n"); }
static void ld(char c, int n, const char *name, uint32_t v) { idn(c, n, -1); puts_(name); puts_(" = "); dec_(v); puts_("\r\n"); }

/* ---------- timed loops in assembly: fn(n, ptr) returns the cycles of n passes ----------
   layout: push, setup, branch over the padding, then at a 16-byte line + 2*PAD: read DWT (4 bytes), the loop, read DWT */
#define TLOOP(name, pad, setup, body) __asm__(".text\n .syntax unified\n .thumb\n .balign 16\n .global " #name "\n .type " #name ", %function\n .thumb_func\n" #name ":\n" \
  " push {r4-r7, lr}\n" setup " ldr r12, =0xE0001004\n b " #name "_go\n .balign 16\n .rept " #pad "\n nop\n .endr\n" #name "_go:\n ldr r3, [r12]\n" #name "_lp:\n" body \
  " subs r0, #1\n bne " #name "_lp\n ldr r0, [r12]\n subs r0, r0, r3\n pop {r4-r7, pc}\n .ltorg\n")
#define FPSET " vmov.f32 s0, #2.0\n vmov.f32 s1, #1.0\n vmov.f32 s6, #1.0\n vmov.f32 s7, #1.0\n vmov.f32 s8, #1.0\n"
/* loop offset in its line = 2*PAD + 4: PAD 6 -> 0, PAD 2 -> 8, PAD 4 -> 12, PAD 5 -> 14 */
TLOOP(l1, 6, "", "");                                   /* empty loop at offset 0 */
TLOOP(l2, 4, "", "");                                   /* at offset 12 (subs, bne in the same line) */
TLOOP(l3, 5, "", "");                                   /* at offset 14 (bne in the next line) */
TLOOP(l4, 6, "", " .rept 6\n nop\n .endr\n");           /* 16 bytes, one whole line */
TLOOP(l5, 2, "", " .rept 6\n nop\n .endr\n");           /* 16 bytes across two lines */
TLOOP(l6, 6, "", " .rept 30\n nop\n .endr\n");          /* 64 bytes, four lines */
TLOOP(l7, 6, "", " add.w r2, r2, #1\n add.w r4, r4, #1\n add.w r5, r5, #1\n");   /* 32-bit instructions */
TLOOP(l8, 6, "", " b 2f\n nop\n2:\n");                  /* forward branch inside the line */
TLOOP(l9, 6, "", " b 2f\n .rept 7\n nop\n .endr\n2:\n"); /* forward branch to the next line */
typedef uint32_t (*tfn)(uint32_t, volatile void *);
uint32_t l1(uint32_t, volatile void *), l2(uint32_t, volatile void *), l3(uint32_t, volatile void *), l4(uint32_t, volatile void *), l5(uint32_t, volatile void *),
         l6(uint32_t, volatile void *), l7(uint32_t, volatile void *), l8(uint32_t, volatile void *), l9(uint32_t, volatile void *);
static const tfn LF[9] = { l1, l2, l3, l4, l5, l6, l7, l8, l9 };

__asm__(".text\n .balign 16\n .thumb_func\n lf_ret:\n bx lr\n .balign 16\n .thumb_func\n lf_pp:\n push {r4, lr}\n pop {r4, pc}\n");
TLOOP(m1, 6, "", " mul r2, r2, r2\n");
TLOOP(m2, 6, "", " muls r2, r2, r2\n");
TLOOP(m3, 6, "", " mul r2, r4, r5\n");
TLOOP(m4, 6, "", " mul r2, r2, r2\n adds r4, #1\n");
TLOOP(m5, 6, "", " mla r2, r4, r5, r2\n");
TLOOP(m6, 6, "", " umull r2, r4, r5, r6\n");
TLOOP(m7, 6, "", " adds r2, #1\n");
TLOOP(m8, 6, "", " ldr r2, [r1]\n adds r2, #1\n");
TLOOP(m9, 6, "", " ldr r2, [r1]\n ldr r4, [r1, #4]\n");
TLOOP(m10, 6, "", " str r2, [r1]\n ldr r4, [r1, #4]\n");
TLOOP(m11, 6, FPSET, " vdiv.f32 s2, s0, s1\n .rept 12\n adds r2, #1\n .endr\n");
TLOOP(m12, 6, FPSET, " vdiv.f32 s2, s0, s1\n vadd.f32 s3, s2, s2\n");
TLOOP(m13, 6, FPSET, " vldr s4, [r1]\n vadd.f32 s5, s4, s4\n");
TLOOP(m14, 6, FPSET, " vldr s4, [r1]\n vldr s5, [r1, #4]\n");
TLOOP(m15, 6, FPSET, " vmla.f32 s6, s1, s1\n");
TLOOP(m16, 6, FPSET, " vmla.f32 s7, s1, s1\n vmla.f32 s8, s1, s1\n");
TLOOP(m17, 6, FPSET, " vadd.f32 s9, s1, s1\n vmov r2, s9\n");
TLOOP(m18, 6, "", " bl lf_ret\n");
TLOOP(m19, 6, "", " bl lf_pp\n");
TLOOP(m20, 6, " mov r4, #-1\n movs r5, #1\n", " udiv r2, r4, r5\n");
TLOOP(m21, 6, " movs r4, #100\n movs r5, #7\n", " udiv r2, r4, r5\n");
TLOOP(m22, 6, " ldr r4, =1000000\n movs r5, #3\n", " udiv r2, r4, r5\n");
TLOOP(m23, 6, " movs r4, #7\n movs r5, #100\n", " udiv r2, r4, r5\n");
TLOOP(m24, 6, " movs r4, #100\n movs r5, #0\n", " udiv r2, r4, r5\n");
TLOOP(m25, 6, " ldr r4, =-1000000\n movs r5, #3\n", " sdiv r2, r4, r5\n");
TLOOP(m26, 6, "", " ldm r1, {r2, r4, r5, r6}\n");
TLOOP(m27, 6, "", " stm r1, {r2, r4, r5, r6}\n");
TLOOP(m28, 6, "", " ldrd r2, r4, [r1]\n");
TLOOP(m29, 6, "", " smlal r2, r4, r5, r6\n");
TLOOP(m30, 6, "", " clz r2, r4\n rbit r5, r4\n uxtb r6, r4\n");
TLOOP(m31, 6, "", " ldr r2, [r1]\n str r2, [r1, #8]\n");
TLOOP(m32, 6, "", " str r2, [r1]\n str r4, [r1, #4]\n");
uint32_t m1(uint32_t, volatile void *), m2(uint32_t, volatile void *), m3(uint32_t, volatile void *), m4(uint32_t, volatile void *), m5(uint32_t, volatile void *),
  m6(uint32_t, volatile void *), m7(uint32_t, volatile void *), m8(uint32_t, volatile void *), m9(uint32_t, volatile void *), m10(uint32_t, volatile void *),
  m11(uint32_t, volatile void *), m12(uint32_t, volatile void *), m13(uint32_t, volatile void *), m14(uint32_t, volatile void *), m15(uint32_t, volatile void *),
  m16(uint32_t, volatile void *), m17(uint32_t, volatile void *), m18(uint32_t, volatile void *), m19(uint32_t, volatile void *), m20(uint32_t, volatile void *),
  m21(uint32_t, volatile void *), m22(uint32_t, volatile void *), m23(uint32_t, volatile void *), m24(uint32_t, volatile void *), m25(uint32_t, volatile void *),
  m26(uint32_t, volatile void *), m27(uint32_t, volatile void *), m28(uint32_t, volatile void *), m29(uint32_t, volatile void *), m30(uint32_t, volatile void *),
  m31(uint32_t, volatile void *), m32(uint32_t, volatile void *);
static const tfn MF[32] = { m1, m2, m3, m4, m5, m6, m7, m8, m9, m10, m11, m12, m13, m14, m15, m16, m17, m18, m19, m20, m21, m22, m23, m24, m25, m26, m27, m28, m29, m30, m31, m32 };
static const char *const MN[32] = { "mul.w dependent", "muls (16-bit) dependent", "mul.w independent", "mul.w + adds", "mla accumulate dependent", "umull",
  "adds (loop baseline)", "ldr + dependent adds", "ldr + ldr", "str + ldr", "vdiv.f32 + 12 adds", "vdiv.f32 + dependent vadd", "vldr + dependent vadd",
  "vldr + vldr", "vmla.f32 accumulate dependent", "vmla.f32 x2 independent", "vadd.f32 + vmov to core", "bl to bx lr", "bl to push / pop pc",
  "udiv FFFFFFFF/1", "udiv 100/7", "udiv 1000000/3", "udiv 7/100", "udiv 100/0", "sdiv -1000000/3", "ldm 4 registers", "stm 4 registers", "ldrd",
  "smlal", "clz + rbit + uxtb", "ldr + str", "str + str" };

static volatile uint32_t buf[16] = { 0x10, 0x20, 0x30, 0x40 };
static const uint32_t ftab[256] = { 1, 2, 3 };

/* ---------- loops in SRAM (copied there by the start-up code as initialised data), called with (n, ptr) ---------- */
static uint16_t rs1[4] __attribute__((aligned(16))) = { 0x3801, 0xD1FD, 0x4770, 0xBF00 };                       /* subs, bne */
static uint16_t rs2[8] __attribute__((aligned(16))) = { 0xBF00, 0xBF00, 0x3801, 0xD1FB, 0x4770, 0xBF00 };       /* nop, nop, subs, bne */
static uint16_t rs3[8] __attribute__((aligned(16))) = { 0xF102, 0x0201, 0x3801, 0xD1FB, 0x4770, 0xBF00 };       /* add.w r2, r2, #1, subs, bne */
static uint16_t rs4[8] __attribute__((aligned(16))) = { 0x680A, 0x3801, 0xD1FC, 0x4770 };                       /* ldr r2, [r1], subs, bne */
static uint32_t t_ram(void *code, uint32_t n) { void (*f)(uint32_t, volatile void *) = (void (*)(uint32_t, volatile void *))((uint32_t)code | 1); __asm volatile("dsb\n isb"); uint32_t t0 = cy(); f(n, buf); return cy() - t0; }

/* ---------- exceptions ---------- */
static volatile uint32_t pmode, p_in, p_out, s_in;
void PendSV_Handler(void) { p_in = cy(); if (pmode) __asm volatile("vadd.f32 s0, s0, s0" ::: "s0"); p_out = cy(); }
void SysTick_Handler(void) { s_in = cy(); }
static void fpca_off(void) { __asm volatile("mrs r0, control\n bic r0, r0, #4\n msr control, r0\n isb" ::: "r0"); }
static void fpca_on(void) { __asm volatile("vmov.f32 s3, #1.0" ::: "s3"); }
static void pend(int n, const char *what, uint32_t bits) {
  uint32_t t0 = cy(); SCB->ICSR = bits; __asm volatile("dsb\n isb"); uint32_t t1 = cy();
  idn('X', n, -1); puts_(what); puts_(": entry / handler / back [cycles] = "); dec_(p_in - t0); puts_("\r\n");
  idn('X', n + 1, -1); puts_(what); puts_(": handler body [cycles] = "); dec_(p_out - p_in); puts_("\r\n");
  idn('X', n + 2, -1); puts_(what); puts_(": back in thread [cycles] = "); dec_(t1 - t0); puts_("\r\n");
}

/* ---------- peripherals ---------- */
static uint32_t dma(const volatile void *src, volatile void *dst, uint32_t n, uint32_t size, uint32_t fifo) {
  DMA_Stream_TypeDef *s = DMA2_Stream0; s->CR = 0; while (s->CR & 1) { }
  DMA2->LIFCR = 0x3D; s->PAR = (uint32_t)src; s->M0AR = (uint32_t)dst; s->NDTR = n; s->FCR = fifo ? 0x07 : 0;   /* FIFO: DMDIS, full threshold */
  s->CR = (2u << 6) | (1u << 9) | (1u << 10) | (size << 11) | (size << 13) | (fifo ? (1u << 23) | (1u << 21) : 0);   /* bursts of 4 with the FIFO */
  uint32_t t0 = cy(); s->CR |= 1; uint32_t g = GUARD; while (!(DMA2->LISR & (1u << 5)) && --g) { } return g ? cy() - t0 : 0;
}
static uint32_t adc(uint32_t smp, uint32_t pre, uint32_t res) {
  ADC1->CR2 = 0; ADC->CCR = (1u << 23) | (pre << 16); ADC1->CR1 = res << 24; ADC1->CR2 = 1; for (volatile int i = 0; i < 300; i++) { }
  ADC1->SMPR1 = smp << 21; ADC1->SQR3 = 17; ADC1->SR = 0;
  uint32_t t0 = cy(); ADC1->CR2 |= 1u << 30; uint32_t g = GUARD; while (!(ADC1->SR & 2) && --g) { } uint32_t t = cy() - t0; (void)ADC1->DR; return g ? t : 0;
}
static void acr(uint32_t ws, uint32_t bits) { FLASH->ACR = ws; FLASH->ACR = ws | (3u << 11); FLASH->ACR = ws; FLASH->ACR = ws | bits; (void)FLASH->ACR; }
static void l_lines(int set, const char *what) {
  static const char *const nm[9] = { "empty loop at line offset 0", "empty loop at offset 12", "empty loop at offset 14", "6 nops, one line",
    "6 nops across two lines", "30 nops, four lines", "3 x add.w", "forward branch in the line", "forward branch to the next line" };
  for (int k = 0; k < 9; k++) { uint32_t v = LF[k](1000, buf); idn('L', set, k + 1); puts_(what); puts_(": "); puts_(nm[k]); puts_(" x1000 [cycles] = "); dec_(v); puts_("\r\n"); }
}
static uint32_t dst[1024];

int main(void) {
  CoreDebug->DEMCR |= 1u << 24; DWT->CYCCNT = 0; DWT->CTRL |= 1;
  RCC->AHB1ENR |= 1u | 4u | (1u << 12) | (1u << 22); RCC->APB1ENR |= (1u << 17) | (1u << 28); RCC->APB2ENR |= 1u << 8;
  GPIOA->MODER = (GPIOA->MODER & ~(3u << 4)) | (2u << 4); GPIOA->AFR[0] = (GPIOA->AFR[0] & ~(15u << 8)) | (7u << 8);
  USART2->BRR = 139; USART2->CR1 = (1u << 13) | (1u << 3);
  for (volatile int i = 0; i < 20000; i++) { }
  puts_("\r\nPinForge NUCLEO-F411RE validation, part 2 (16 MHz HSI)\r\n");

  /* M: instructions at 16 MHz, 0 WS */
  for (int k = 0; k < 32; k++) { uint32_t v = MF[k](100, buf); idn('M', k + 1, -1); puts_(MN[k]); puts_(" x100 [cycles] = "); dec_(v); puts_("\r\n"); }
  /* L at 16 MHz, 0 WS */
  l_lines(1, "16 MHz 0 WS");
  /* S: SRAM code */
  ld('S', 1, "SRAM loop subs/bne x1000 [cycles]", t_ram(rs1, 1000));
  ld('S', 2, "SRAM loop nop nop subs bne x1000 [cycles]", t_ram(rs2, 1000));
  ld('S', 3, "SRAM loop add.w subs bne x1000 [cycles]", t_ram(rs3, 1000));
  ld('S', 4, "SRAM loop ldr subs bne x1000 [cycles]", t_ram(rs4, 1000));

  /* X: exceptions */
  pmode = 0; fpca_off(); pend(1, "PendSV, no FP context", 1u << 28);
  pmode = 1; fpca_off(); pend(4, "PendSV using FP, no FP context", 1u << 28);
  pmode = 1; fpca_on(); pend(7, "PendSV using FP, lazy FP context", 1u << 28);
  FPU->FPCCR &= ~(1u << 30);
  pmode = 0; fpca_on(); pend(10, "PendSV, FP context stacked (LSPEN 0)", 1u << 28);
  FPU->FPCCR |= 1u << 30;
  pmode = 0; fpca_off(); s_in = 0; pend(13, "PendSV + SysTick pended together", (1u << 28) | (1u << 26));
  ld('X', 16, "tail-chain: PendSV end to SysTick start [cycles]", s_in - p_out);

  /* K: CRC */
  { uint32_t r;
    __asm volatile("str %1, [%2, #8]\n str %3, [%2]\n ldr %0, [%2]" : "=r"(r) : "r"(1), "r"(CRC), "r"(0) : "memory"); lh('K', 1, "reset, then 0 at once", r);
    __asm volatile("str %1, [%2, #8]\n nop\n nop\n nop\n nop\n str %3, [%2]\n ldr %0, [%2]" : "=r"(r) : "r"(1), "r"(CRC), "r"(0) : "memory"); lh('K', 2, "reset, 4 nops, then 0", r);
    __asm volatile("str %1, [%2, #8]\n ldr %0, [%2]" : "=r"(r) : "r"(1), "r"(CRC) : "memory"); lh('K', 3, "reset, read at once", r);
    __asm volatile("str %1, [%2, #8]\n ldr %0, [%2, #8]" : "=r"(r) : "r"(1), "r"(CRC) : "memory"); lh('K', 4, "reset, CR read at once", r);
    __asm volatile("str %1, [%2, #8]\n str %3, [%2]\n ldr %0, [%2]" : "=r"(r) : "r"(1), "r"(CRC), "r"(0x12345678) : "memory"); lh('K', 5, "reset, then 12345678 at once", r);
    CRC->CR = 1; for (volatile int i = 0; i < 10; i++) { } for (uint32_t i = 0; i < 16; i++) CRC->DR = i * 0x01010101u; lh('K', 6, "reset, wait, 16 words", CRC->DR);
    CRC->IDR = 0xAB; CRC->CR = 1; lh('K', 7, "IDR after a reset", CRC->IDR); }

  /* D: DMA2 at 16 MHz */
  ld('D', 1, "256 words SRAM to SRAM [cycles]", dma(dst + 512, dst, 256, 2, 0));
  ld('D', 2, "64 words SRAM to SRAM [cycles]", dma(dst + 512, dst, 64, 2, 0));
  ld('D', 3, "512 words SRAM to SRAM [cycles]", dma(dst + 512, dst, 512, 2, 0));
  ld('D', 4, "256 halfwords SRAM to SRAM [cycles]", dma(dst + 512, dst, 256, 1, 0));
  ld('D', 5, "256 bytes SRAM to SRAM [cycles]", dma(dst + 512, dst, 256, 0, 0));
  ld('D', 6, "256 words, FIFO, bursts of 4 [cycles]", dma(dst + 512, dst, 256, 2, 1));
  ld('D', 7, "256 words flash to SRAM [cycles]", dma(ftab, dst, 256, 2, 0));

  /* A: ADC (VREFINT) */
  ld('A', 1, "3-cycle sampling, /2, 12 bits [cycles]", adc(0, 0, 0));
  ld('A', 2, "15-cycle sampling, /2, 12 bits [cycles]", adc(1, 0, 0));
  ld('A', 3, "56-cycle sampling, /2, 12 bits [cycles]", adc(3, 0, 0));
  ld('A', 4, "3-cycle sampling, /4, 12 bits [cycles]", adc(0, 1, 0));
  ld('A', 5, "3-cycle sampling, /8, 12 bits [cycles]", adc(0, 3, 0));
  ld('A', 6, "3-cycle sampling, /2, 10 bits [cycles]", adc(0, 0, 1));
  ld('A', 7, "3-cycle sampling, /2, 6 bits [cycles]", adc(0, 0, 3));

  /* G: GPIO back to back (LD2 on PA5) */
  GPIOA->MODER = (GPIOA->MODER & ~(3u << 10)) | (1u << 10);
  { uint32_t t0, r = 1u << 5, a = (uint32_t)GPIOA;
    t0 = cy(); __asm volatile(".rept 16\n str %0, [%1, #0x18]\n .endr" :: "r"(r), "r"(a) : "memory"); ld('G', 1, "16 BSRR stores [cycles]", cy() - t0);
    t0 = cy(); __asm volatile(".rept 16\n ldr r2, [%0, #0x10]\n .endr" :: "r"(a) : "r2", "memory"); ld('G', 2, "16 IDR loads [cycles]", cy() - t0);
    t0 = cy(); __asm volatile(".rept 8\n str %0, [%1, #0x18]\n ldr r2, [%1, #0x10]\n .endr" :: "r"(r), "r"(a) : "r2", "memory"); ld('G', 3, "8 x (BSRR store + IDR load) [cycles]", cy() - t0);
    t0 = cy(); __asm volatile(".rept 8\n ldr r2, [%0, #0x14]\n eor r2, r2, #32\n str r2, [%0, #0x14]\n .endr" :: "r"(a) : "r2", "memory"); ld('G', 4, "8 x ODR toggle (ldr, eor, str) [cycles]", cy() - t0); }

  /* to 100 MHz (as in part 1) */
  puts_("part 2b (100 MHz)\r\n"); flush();
  PWR->CR |= 3u << 14;
  uint32_t g = GUARD, hse; RCC->CR |= (1u << 18) | (1u << 16); while (!(RCC->CR & (1u << 17)) && --g) { } hse = g != 0;
  if (!hse) RCC->CR &= ~((1u << 18) | (1u << 16));
  RCC->PLLCFGR = (hse ? 1u << 22 : 0) | (hse ? 8u : 16u) | (400u << 6) | (1u << 16) | (8u << 24);
  RCC->CR |= 1u << 24; g = GUARD; while (!(RCC->CR & (1u << 25)) && --g) { }
  acr(3, 0); RCC->CFGR = 4u << 10; RCC->CFGR |= 2; g = GUARD; while (((RCC->CFGR >> 2) & 3) != 2 && --g) { }
  USART2->BRR = 434; for (volatile int i = 0; i < 1000; i++) { }
  puts_("\r\n"); ld('P', 1, "HSE bypass started (1 = yes)", hse);

  acr(3, 0); l_lines(2, "LAT 3 all off");
  acr(3, 1u << 8); l_lines(3, "LAT 3 prefetch");
  acr(3, 1u << 9); l_lines(4, "LAT 3 I-cache");
  acr(5, 0); l_lines(5, "LAT 5 all off");
  acr(5, 1u << 8); l_lines(6, "LAT 5 prefetch");
  acr(7, 0); l_lines(7, "LAT 7 all off");
  acr(7, 0); ld('R', 1, "LAT 7 all off: ldr from flash, same word x100 [cycles]", ({ uint32_t t0 = cy(); for (int i = 0; i < 100; i++) (void)*(volatile const uint32_t *)&ftab[0]; cy() - t0; }));
  acr(7, 0); ld('R', 2, "LAT 7 all off: ldr from flash, new line each x64 [cycles]", ({ uint32_t t0 = cy(); for (int i = 0; i < 64; i++) (void)*(volatile const uint32_t *)&ftab[i * 4]; cy() - t0; }));
  acr(7, 1u << 10); ld('R', 3, "LAT 7 D-cache: ldr from flash, new line each x64 [cycles]", ({ uint32_t t0 = cy(); for (int i = 0; i < 64; i++) (void)*(volatile const uint32_t *)&ftab[i * 4]; cy() - t0; }));
  acr(3, 0); ld('R', 4, "LAT 3 all off: DMA 256 words flash to SRAM [cycles]", dma(ftab, dst, 256, 2, 0));
  acr(7, 0); ld('R', 5, "LAT 7 all off: DMA 256 words flash to SRAM [cycles]", dma(ftab, dst, 256, 2, 0));
  acr(3, 0); ld('R', 6, "100 MHz: DMA 256 words SRAM to SRAM [cycles]", dma(dst + 512, dst, 256, 2, 0));
  acr(3, 0); ld('R', 7, "100 MHz: SRAM loop subs/bne x1000 [cycles]", t_ram(rs1, 1000));
  acr(3, 0); { uint32_t t0 = cy(), a = (uint32_t)GPIOA, r = 1u << 5; __asm volatile(".rept 16\n str %0, [%1, #0x18]\n .endr" :: "r"(r), "r"(a) : "memory"); ld('R', 8, "100 MHz: 16 BSRR stores [cycles]", cy() - t0); }
  acr(3, (1u << 8) | (1u << 9) | (1u << 10));
  puts_("END\r\n"); flush();
  for (;;) { GPIOA->BSRR = 1u << 5; for (volatile int i = 0; i < 2000000; i++) { } GPIOA->BSRR = 1u << 21; for (volatile int i = 0; i < 2000000; i++) { } }
}
