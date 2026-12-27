/* PinForge <-> real NUCLEO-F411RE validation firmware, part 3W (the wired version, for a later run with jumper wires): every peripheral the simulator says it models.
   Needs 6 jumper wires (male-male) on the Arduino headers:
     D13-D3 (PA5-PB3)   D11-D4 (PA7-PB5)   D12-D5 (PA6-PB4)   D6-D7 (PB10-PA8)   D14-D15 (PB9-PB8)   D8-D9 (PA9-PC7)
   Prints on USART2 (ST-LINK virtual COM port) at 115200 8N1 and ends with "END". Runs on the 16 MHz HSI the whole time.
   The chip resets itself on purpose five times (independent watchdog, window watchdog twice, software reset, Standby); it carries on
   through the RTC backup registers, so the output continues after each reset. Lines marked [note] differ from chip to chip.
   Run the SAME .bin in the simulator (run-sim-f411-3w.js, with the same six wires) and compare (compare-f411.js). */
#include "stm32f4xx.h"

#define GUARD 4000000u
#define MAGIC 0xC0DE0000u
static inline uint32_t cy(void) { return DWT->CYCCNT; }
static void dly(uint32_t n) { uint32_t t = cy(); while (cy() - t < n) { } }

/* ---------- USART2 on PA2 (AF7) ---------- */
static void putc_(char c) { while (!(USART2->SR & (1u << 7))); USART2->DR = (uint8_t)c; }
static void puts_(const char *s) { while (*s) putc_(*s++); }
static void flush(void) { uint32_t g = GUARD; while (!(USART2->SR & (1u << 6)) && --g) { } }
static void hex_(uint32_t v) { puts_("0x"); for (int i = 28; i >= 0; i -= 4) putc_("0123456789ABCDEF"[(v >> i) & 15]); }
static void dec_(uint32_t v) { char b[11]; int n = 0; do { b[n++] = '0' + v % 10; v /= 10; } while (v); while (n) putc_(b[--n]); }
static void lh(const char *id, const char *name, uint32_t v) { puts_(id); putc_(' '); puts_(name); puts_(" = "); hex_(v); puts_("\r\n"); }
static void ld(const char *id, const char *name, uint32_t v) { puts_(id); putc_(' '); puts_(name); puts_(" = "); dec_(v); puts_("\r\n"); }

/* ---------- GPIO ---------- */
enum { IN = 0, OUT = 1, AF = 2, AN = 3, NOP = 0, PU = 1, PD = 2 };
static void pm(GPIO_TypeDef *g, int i, int mode, int od, int pull, int af) {
  g->OTYPER = (g->OTYPER & ~(1u << i)) | ((uint32_t)od << i);
  g->PUPDR = (g->PUPDR & ~(3u << 2 * i)) | ((uint32_t)pull << 2 * i);
  g->OSPEEDR |= 2u << 2 * i;
  g->AFR[i >> 3] = (g->AFR[i >> 3] & ~(15u << 4 * (i & 7))) | ((uint32_t)af << 4 * (i & 7));
  g->MODER = (g->MODER & ~(3u << 2 * i)) | ((uint32_t)mode << 2 * i);
}
static void hi(GPIO_TypeDef *g, int i) { g->BSRR = 1u << i; }
static void lo(GPIO_TypeDef *g, int i) { g->BSRR = 1u << (i + 16); }
static int rd(GPIO_TypeDef *g, int i) { return (g->IDR >> i) & 1; }
/* all wired pins back to plain inputs (no two outputs ever fight on one wire) */
static void free_pins(void) {
  static const uint8_t A[] = { 5, 6, 7, 8, 9 }, B[] = { 3, 4, 5, 8, 9, 10 };
  for (unsigned i = 0; i < sizeof A; i++) pm(GPIOA, A[i], IN, 0, NOP, 0);
  for (unsigned i = 0; i < sizeof B; i++) pm(GPIOB, B[i], IN, 0, NOP, 0);
  pm(GPIOC, 7, IN, 0, NOP, 0);
}

/* ---------- fault handlers: record CFSR / MMFAR / BFAR / HFSR, then step over the faulting instruction (f_step bytes),
   or (f_step = 0xFFFF) return to the caller (PC = LR, Thumb bit set); an imprecise bus fault just returns ---------- */
volatile uint32_t f_cfsr, f_mmfar, f_bfar, f_hfsr, f_id, f_n, f_step;
__attribute__((naked)) void flt_common(void) {
  __asm volatile("tst lr, #4\n ite eq\n mrseq r0, msp\n mrsne r0, psp\n"
                 "ldr r1, =0xE000ED34\n ldr r2, [r1]\n ldr r3, =f_mmfar\n str r2, [r3]\n"
                 "ldr r1, =0xE000ED38\n ldr r2, [r1]\n ldr r3, =f_bfar\n str r2, [r3]\n"
                 "ldr r1, =0xE000ED2C\n ldr r2, [r1]\n str r2, [r1]\n ldr r3, =f_hfsr\n str r2, [r3]\n"
                 "ldr r3, =f_n\n ldr r2, [r3]\n adds r2, #1\n str r2, [r3]\n"
                 "ldr r1, =0xE000ED28\n ldr r2, [r1]\n str r2, [r1]\n ldr r3, =f_cfsr\n str r2, [r3]\n"
                 "cmp r2, #0x400\n beq 9f\n"
                 "ldr r3, =f_step\n ldr r3, [r3]\n cmp r3, #0\n beq 9f\n"
                 "movw r1, #0xFFFF\n cmp r3, r1\n beq 8f\n"
                 "ldr r2, [r0, #24]\n add r2, r3\n str r2, [r0, #24]\n b 9f\n"
                 "8: ldr r2, [r0, #20]\n bic r2, #1\n str r2, [r0, #24]\n ldr r2, [r0, #28]\n orr r2, #0x01000000\n str r2, [r0, #28]\n"
                 "9: bx lr\n .ltorg");
}
__attribute__((naked)) void HardFault_Handler(void) { __asm volatile("ldr r1, =f_id\n movs r2, #1\n str r2, [r1]\n b flt_common\n .ltorg"); }
__attribute__((naked)) void MemManage_Handler(void) { __asm volatile("ldr r1, =f_id\n movs r2, #2\n str r2, [r1]\n b flt_common\n .ltorg"); }
__attribute__((naked)) void BusFault_Handler(void) { __asm volatile("ldr r1, =f_id\n movs r2, #3\n str r2, [r1]\n b flt_common\n .ltorg"); }
__attribute__((naked)) void UsageFault_Handler(void) { __asm volatile("ldr r1, =f_id\n movs r2, #4\n str r2, [r1]\n b flt_common\n .ltorg"); }
static void f_clear(uint32_t step) { f_cfsr = f_mmfar = f_bfar = f_hfsr = f_id = f_n = 0; f_step = step; }
static volatile uint32_t svc_num;
__attribute__((naked)) void SVC_Handler(void) {
  __asm volatile("tst lr, #4\n ite eq\n mrseq r0, msp\n mrsne r0, psp\n ldr r1, [r0, #24]\n ldrb r1, [r1, #-2]\n ldr r2, =svc_num\n str r1, [r2]\n"
                 "movs r1, #0\n msr control, r1\n isb\n bx lr\n .ltorg");
}

/* ---------- interrupt handlers ---------- */
static volatile uint32_t ex_n, ex_cy, ex1_n, ord, ms, ewi_t0;
static volatile uint32_t wk_n, wk_cy[3], al_n, tim_cy, u_n, u_sum, dm_tc, dm_ht;
void EXTI4_IRQHandler(void) { ex_cy = cy(); EXTI->PR = 1u << 4; ex_n++; }
void EXTI1_IRQHandler(void) { EXTI->PR = 1u << 1; ex1_n++; }
static volatile uint32_t nest;
void SPI4_IRQHandler(void) { ord = (ord << 4) | 4; if (nest) { nest = 0; NVIC->ISPR[2] = 1u << 21; __asm volatile("dsb\n isb"); } ord = (ord << 4) | 0xC; }
void SPI5_IRQHandler(void) { ord = (ord << 4) | 5; ord = (ord << 4) | 0xD; }
void RTC_WKUP_IRQHandler(void) { if (wk_n < 3) wk_cy[wk_n] = cy(); wk_n++; RTC->ISR &= ~(1u << 10); EXTI->PR = 1u << 22; }
void RTC_Alarm_IRQHandler(void) { al_n++; RTC->ISR &= ~(1u << 8); EXTI->PR = 1u << 17; }
static volatile uint32_t g5;
void TIM5_IRQHandler(void) { TIM5->SR = 0; TIM5->CR1 = 0; g5 = 1; }
void TIM2_IRQHandler(void) { tim_cy = cy(); TIM2->SR = 0; TIM2->CR1 = 0; }
void USART6_IRQHandler(void) { if (USART6->SR & (1u << 5)) { u_sum += USART6->DR & 0xFF; u_n++; } }
void DMA2_Stream5_IRQHandler(void) { uint32_t h = DMA2->HISR; DMA2->HIFCR = h & (0x3Du << 6); if (h & (1u << 10)) dm_ht++; if (h & (1u << 11)) { if (++dm_tc == 10) TIM1->CR1 = 0; } }
void SysTick_Handler(void) { ms++; RTC->BKP2R = ms; }
void WWDG_IRQHandler(void) { RTC->BKP5R = cy() - ewi_t0; WWDG->SR = 0; NVIC->ICER[0] = 1u; }

/* ---------- timers ---------- */
static void rst_apb1(uint32_t bit) { RCC->APB1RSTR |= 1u << bit; RCC->APB1RSTR &= ~(1u << bit); }
static void rst_apb2(uint32_t bit) { RCC->APB2RSTR |= 1u << bit; RCC->APB2RSTR &= ~(1u << bit); }
static uint32_t timer8(TIM_TypeDef *t, uint32_t cr1, uint32_t arr, uint32_t rcr) {   /* 8 update periods in CPU cycles */
  t->CR1 = 0; t->PSC = 0; t->ARR = arr; t->RCR = rcr; t->EGR = 1; t->SR = 0; t->CR1 = cr1 | 1;
  uint32_t g = GUARD; while (!(t->SR & 1) && --g) { } t->SR = 0;
  uint32_t t0 = cy();
  for (int i = 0; i < 8 && g; i++) { g = GUARD; while (!(t->SR & 1) && --g) { } t->SR = 0; }
  t->CR1 = 0; return g ? cy() - t0 : 0;
}
static int waitf(volatile uint32_t *r, uint32_t bits) { uint32_t g = GUARD; while (!(*r & bits) && --g) { } return g != 0; }

/* ---------- SPI ---------- */
static void spi_pins(void) {
  free_pins();
  pm(GPIOA, 5, AF, 0, NOP, 5); pm(GPIOA, 6, AF, 0, NOP, 5); pm(GPIOA, 7, AF, 0, NOP, 5);
  pm(GPIOB, 3, AF, 0, NOP, 6); pm(GPIOB, 4, AF, 0, NOP, 6); pm(GPIOB, 5, AF, 0, NOP, 6);
}
static void spi_cfg(SPI_TypeDef *m, SPI_TypeDef *s, uint32_t mode, uint32_t br) {
  m->CR1 = 0; s->CR1 = 0; m->CR2 = 0; s->CR2 = 0;
  s->CR1 = mode | (1u << 9); s->CR1 |= 1u << 6;                           /* slave: SSM = 1, SSI = 0 (selected) */
  m->CR1 = mode | (br << 3) | (1u << 2) | (1u << 9) | (1u << 8); m->CR1 |= 1u << 6;
  while (s->SR & 1) (void)s->DR; while (m->SR & 1) (void)m->DR;
}
static int spi_x(SPI_TypeDef *m, SPI_TypeDef *s, uint32_t mt, uint32_t st, uint32_t *mr, uint32_t *sr, uint32_t *t) {
  s->DR = st; uint32_t t0 = cy(); m->DR = mt;
  uint32_t g = GUARD; while (!(m->SR & 1) && --g) { } uint32_t t1 = cy();
  uint32_t g2 = GUARD; while (!(s->SR & 1) && --g2) { }
  *mr = m->DR; *sr = s->DR; if (t) *t = t1 - t0; return g && g2;
}
static void spi_off(SPI_TypeDef *a, SPI_TypeDef *b) { uint32_t g = 100000; while (((a->SR | b->SR) & (1u << 7)) && --g) { } a->CR1 = 0; b->CR1 = 0; a->CR2 = 0; b->CR2 = 0; }
static void dma_off(DMA_Stream_TypeDef *s) { s->CR = 0; uint32_t g = 100000; while ((s->CR & 1) && --g) { } }

/* ---------- I2C: one master, one slave of the same chip, served by polling ---------- */
typedef struct { I2C_TypeDef *p; uint8_t rx[8]; uint32_t nrx; const uint8_t *tx; uint32_t itx; uint32_t tra, sr2, naddr, nstop, naf, hold; } SLV;
static SLV sl;
static void svc(void) {
  if (!sl.p) return;
  uint32_t s1 = sl.p->SR1;
  if (s1 & 2) { if (sl.hold) { dly(sl.hold); sl.hold = 0; } uint32_t s2 = sl.p->SR2; sl.sr2 = s2; sl.tra = (s2 >> 2) & 1; sl.naddr++; s1 = sl.p->SR1; }
  if (s1 & 0x40) { uint8_t b = (uint8_t)sl.p->DR; if (sl.nrx < 8) sl.rx[sl.nrx++] = b; }
  if (sl.tra && (s1 & 0x80)) sl.p->DR = sl.tx ? sl.tx[sl.itx++ & 7] : 0xFF;
  if (s1 & 0x400) { sl.p->SR1 = (uint16_t)~0x400u; sl.tra = 0; sl.naf++; }
  if (s1 & 0x10) { sl.p->CR1 = sl.p->CR1; sl.nstop++; }
}
static int mw(I2C_TypeDef *m, uint32_t bits) { uint32_t g = 400000; while (!(m->SR1 & bits) && --g) svc(); return g != 0; }
static void settle(I2C_TypeDef *m) { for (int k = 0; k < 3000; k++) svc(); uint32_t g = 200000; while ((m->SR2 & 2) && --g) svc(); for (int k = 0; k < 500; k++) svc(); }
static void i2c_init(I2C_TypeDef *p, uint32_t own, uint32_t ccr, uint32_t trise) {
  p->CR1 = 1u << 15; p->CR1 = 0; p->CR2 = 16; p->CCR = ccr; p->TRISE = trise; p->OAR1 = (1u << 14) | (own << 1); p->OAR2 = 0;
  p->CR1 = 1; p->CR1 |= 1u << 10;
}
static void slave(I2C_TypeDef *p, const uint8_t *tx) { sl.p = p; sl.nrx = 0; sl.tx = tx; sl.itx = 0; sl.tra = 0; sl.sr2 = 0; sl.naddr = 0; sl.nstop = 0; sl.naf = 0; sl.hold = 0; for (int i = 0; i < 8; i++) sl.rx[i] = 0; }
static int i2c_w(I2C_TypeDef *m, uint32_t a, const uint8_t *d, int n, uint32_t *tb, uint32_t *ta) {
  m->CR1 |= 1u << 8; if (!mw(m, 1)) return -1;
  uint32_t t0 = cy(); m->DR = a << 1; if (!mw(m, 2 | 0x400)) return -2; if (ta) *ta = cy() - t0;
  if (m->SR1 & 0x400) { m->SR1 = (uint16_t)~0x400u; m->CR1 |= 1u << 9; settle(m); return 0; }
  (void)m->SR2;
  for (int i = 0; i < n; i++) { if (!mw(m, 0x80)) return -3; uint32_t t1 = cy(); m->DR = d[i]; if (i == n - 1) { if (!mw(m, 4)) return -4; if (tb) *tb = cy() - t1; } }
  m->CR1 |= 1u << 9; settle(m); return n;
}
static int i2c_r3(I2C_TypeDef *m, uint32_t a, uint8_t *d) {
  m->CR1 |= 1u << 10; m->CR1 |= 1u << 8; if (!mw(m, 1)) return -1;
  m->DR = (a << 1) | 1; if (!mw(m, 2 | 0x400)) return -2;
  if (m->SR1 & 0x400) { m->SR1 = (uint16_t)~0x400u; m->CR1 |= 1u << 9; settle(m); return 0; }
  (void)m->SR2;
  if (!mw(m, 4)) return -3; m->CR1 &= ~(1u << 10); d[0] = (uint8_t)m->DR;
  if (!mw(m, 4)) return -4; m->CR1 |= 1u << 9; d[1] = (uint8_t)m->DR;
  if (!mw(m, 0x40)) return -5; d[2] = (uint8_t)m->DR;
  settle(m); m->CR1 |= 1u << 10; return 3;
}
static void i2c_pins(void) {
  free_pins();
  /* lines first released as open-drain outputs with pull-ups, then given to the I2C units (ST errata: no glitch, no stuck BUSY) */
  GPIO_TypeDef *const g[] = { GPIOB, GPIOB, GPIOA, GPIOB, GPIOB, GPIOB }; static const uint8_t p[] = { 10, 9, 8, 8, 6, 7 }, af[] = { 4, 9, 4, 9, 4, 4 };
  for (int i = 0; i < 6; i++) { hi(g[i], p[i]); pm(g[i], p[i], OUT, 1, PU, 0); }
  dly(200);
  for (int i = 0; i < 6; i++) pm(g[i], p[i], AF, 1, PU, af[i]);
}

/* ---------- USART1 (TX PA9) to USART6 (RX PC7) ---------- */
static void u_cfg(uint32_t brr, uint32_t cr1tx, uint32_t cr1rx, uint32_t cr2) {
  USART1->CR1 = 0; USART6->CR1 = 0; USART1->BRR = brr; USART6->BRR = brr; USART1->CR2 = cr2; USART6->CR2 = cr2; USART1->CR3 = 0; USART6->CR3 = 0;
  USART6->CR1 = cr1rx | (1u << 13) | (1u << 2); USART1->CR1 = cr1tx | (1u << 13) | (1u << 3);
  dly(40000);
  (void)USART6->SR; (void)USART6->DR; (void)USART6->SR; (void)USART6->DR;
}
static void u_put(uint32_t v) { uint32_t g = GUARD; while (!(USART1->SR & (1u << 7)) && --g) { } USART1->DR = v; }
static int u_get(uint32_t *v) { uint32_t g = GUARD; while (!(USART6->SR & (1u << 5)) && --g) { } *v = USART6->DR; return g != 0; }
static uint32_t u_tc(USART_TypeDef *u, int n) { uint32_t g = GUARD; while (!(u->SR & (1u << 6)) && --g) { } uint32_t t0 = cy(); for (int i = 0; i < n; i++) { g = GUARD; while (!(u->SR & (1u << 7)) && --g) { } u->DR = '0' + i; }
  g = GUARD; while (!(u->SR & (1u << 6)) && --g) { } return cy() - t0; }

/* ---------- ADC ---------- */
static uint32_t adc_one(uint32_t ch) {
  ADC1->SQR1 = 0; ADC1->SQR3 = ch; ADC1->SR = 0; ADC1->CR2 |= 1u << 30;
  uint32_t g = GUARD; while (!(ADC1->SR & 2) && --g) { } return g ? ADC1->DR : 0xFFFF;
}

/* ---------- small DSP / FPU helpers ---------- */
static uint32_t fpscr_get(void) { uint32_t v; __asm volatile("vmrs %0, fpscr" : "=r"(v)); return v; }
static void fpscr_set(uint32_t v) { __asm volatile("vmsr fpscr, %0" :: "r"(v)); }
static uint32_t fbits(float f) { union { float f; uint32_t u; } x; x.f = f; return x.u; }
static float ffrom(uint32_t u) { union { float f; uint32_t u; } x; x.u = u; return x.f; }

/* ---------- MPU (registers by address: the header has no MPU block) ---------- */
#define MPU_TYPE (*(volatile uint32_t *)0xE000ED90)
#define MPU_CTRL (*(volatile uint32_t *)0xE000ED94)
#define MPU_RNR  (*(volatile uint32_t *)0xE000ED98)
#define MPU_RBAR (*(volatile uint32_t *)0xE000ED9C)
#define MPU_RASR (*(volatile uint32_t *)0xE000EDA0)
static void region(uint32_t n, uint32_t base, uint32_t rasr) { MPU_RNR = n; MPU_RBAR = base; MPU_RASR = rasr; __asm volatile("dsb\n isb"); }
static uint32_t __attribute__((noinline)) ld16(uint32_t a) { uint32_t v; __asm volatile("ldr %0, [%1]" : "=l"(v) : "l"(a) : "memory"); return v; }
static void __attribute__((noinline)) st16(uint32_t a, uint32_t v) { __asm volatile("str %0, [%1]\n dsb\n nop\n nop\n nop\n nop" :: "l"(v), "l"(a) : "memory"); }
static void __attribute__((noinline)) bx_to(uint32_t a) { __asm volatile("blx %0" :: "r"(a) : "r0", "r1", "r2", "r3", "r12", "lr", "memory"); }
static void ret_fn(void) { }

/* ---------- flash ---------- */
static void fl_unlock(void) { FLASH->KEYR = 0x45670123u; FLASH->KEYR = 0xCDEF89ABu; }
static uint32_t fl_wait(void) { uint32_t t0 = cy(), g = 60000000u; while ((FLASH->SR & (1u << 16)) && --g) { } return cy() - t0; }

/* ---------- RTC ---------- */
static uint32_t bcd2(uint32_t b) { return (b >> 4) * 10 + (b & 15); }
static uint32_t tobcd(uint32_t v) { return ((v / 10) << 4) | (v % 10); }
static int rtc_init_mode(void) { RTC->ISR |= 1u << 7; uint32_t g = GUARD; while (!(RTC->ISR & (1u << 6)) && --g) { } return g != 0; }
static void rtc_run(void) { RTC->ISR &= ~(1u << 7); RTC->ISR &= ~(1u << 5); uint32_t g = GUARD * 4; while (!(RTC->ISR & (1u << 5)) && --g) { } }
static uint32_t rtc_tr(void) { RTC->ISR &= ~(1u << 5); uint32_t g = GUARD * 4; while (!(RTC->ISR & (1u << 5)) && --g) { } uint32_t t = RTC->TR; (void)RTC->DR; return t; }
static uint32_t wait_sec(void) {   /* waits for the next second of the calendar, returns the cycle count then */
  uint32_t s = RTC->TR & 0x7F; (void)RTC->DR; uint32_t g = 80000000u;
  while (--g) { uint32_t t = RTC->TR; (void)RTC->DR; if ((t & 0x7F) != s) break; }
  return cy();
}

static volatile uint32_t buf[64], buf2[64];
static volatile uint16_t hb[64];
static const uint8_t mtab[16] = { 0x10, 0x21, 0x32, 0x43, 0x54, 0x65, 0x76, 0x87, 0x98, 0xA9, 0xBA, 0xCB, 0xDC, 0xED, 0xFE, 0x0F };
static const uint8_t stab[16] = { 0xF0, 0xE1, 0xD2, 0xC3, 0xB4, 0xA5, 0x96, 0x87, 0x78, 0x69, 0x5A, 0x4B, 0x3C, 0x2D, 0x1E, 0x0F };
static volatile uint8_t mrx[16], srx[16];

static void boot(void) {
  CoreDebug->DEMCR |= 1u << 24; DWT->CYCCNT = 0; DWT->CTRL |= 1;
  RCC->AHB1ENR |= 1u | 2u | 4u | (1u << 21) | (1u << 22);                       /* GPIOA-C, DMA1, DMA2 */
  RCC->APB1ENR |= (1u << 17) | (1u << 28);                                        /* USART2, PWR */
  RCC->APB2ENR |= 1u << 14;                                                       /* SYSCFG */
  GPIOA->MODER = (GPIOA->MODER & ~(3u << 4)) | (2u << 4); GPIOA->AFR[0] = (GPIOA->AFR[0] & ~(15u << 8)) | (7u << 8);
  USART2->BRR = 139; USART2->CR1 = (1u << 13) | (1u << 3);
  PWR->CR |= 1u << 8;                                                              /* DBP: backup domain writable */
  RTC->WPR = 0xCA; RTC->WPR = 0x53;
  for (volatile int i = 0; i < 20000; i++) { }
}

static void stage(uint32_t n) { RTC->BKP1R = MAGIC | n; }

/* =============================== part A: everything that does not reset the chip =============================== */
static void part_a(void) {
  uint32_t v, t, a, b;
  puts_("\r\nPinForge NUCLEO-F411RE validation, part 3 (peripherals, 6 wires)\r\n");
  RCC->APB1ENR |= 0xFu | (1u << 14) | (1u << 15) | (7u << 21) | (1u << 11);     /* TIM2-5, SPI2, SPI3, I2C1-3, WWDG */
  RCC->APB2ENR |= 1u | (1u << 4) | (1u << 5) | (1u << 8) | (1u << 12) | (1u << 13) | (7u << 16) | (1u << 20);   /* TIM1, USART1, USART6, ADC1, SPI1, SPI4, TIM9-11, SPI5 */
  RCC->AHB1ENR |= 1u << 12;

#ifdef ONLY_A
  goto adc;
#endif
#ifndef QUICK   /* (QUICK: a shorter build for checking the firmware in the simulator without wires) */
  /* ---- G: the wires and GPIO ---- */
  static const struct { GPIO_TypeDef *a; uint8_t ai; GPIO_TypeDef *b; uint8_t bi; const char *id, *nm; } W[6] = {
    { GPIOA, 5, GPIOB, 3, "G1", "wire D13-D3 (15 = works both ways)" }, { GPIOA, 7, GPIOB, 5, "G2", "wire D11-D4 (15 = works both ways)" },
    { GPIOA, 6, GPIOB, 4, "G3", "wire D12-D5 (15 = works both ways)" }, { GPIOB, 10, GPIOA, 8, "G4", "wire D6-D7 (15 = works both ways)" },
    { GPIOB, 9, GPIOB, 8, "G5", "wire D14-D15 (15 = works both ways)" }, { GPIOA, 9, GPIOC, 7, "G6", "wire D8-D9 (15 = works both ways)" } };
  for (int w = 0; w < 6; w++) {
    uint32_t r = 0; free_pins();
    pm(W[w].b, W[w].bi, IN, 0, PD, 0); pm(W[w].a, W[w].ai, OUT, 0, NOP, 0); hi(W[w].a, W[w].ai); dly(50); r |= rd(W[w].b, W[w].bi);
    pm(W[w].b, W[w].bi, IN, 0, PU, 0); lo(W[w].a, W[w].ai); dly(50); r |= (!rd(W[w].b, W[w].bi)) << 1;
    free_pins();
    pm(W[w].a, W[w].ai, IN, 0, PD, 0); pm(W[w].b, W[w].bi, OUT, 0, NOP, 0); hi(W[w].b, W[w].bi); dly(50); r |= rd(W[w].a, W[w].ai) << 2;
    pm(W[w].a, W[w].ai, IN, 0, PU, 0); lo(W[w].b, W[w].bi); dly(50); r |= (!rd(W[w].a, W[w].ai)) << 3;
    ld(W[w].id, W[w].nm, r);
  }
  free_pins();
  pm(GPIOB, 4, IN, 0, NOP, 0); pm(GPIOA, 6, OUT, 1, PU, 0);                       /* PA6 open drain with its pull-up */
  hi(GPIOA, 6); dly(200); v = rd(GPIOB, 4); lo(GPIOA, 6); dly(50); v |= rd(GPIOB, 4) << 1;
  ld("G7", "open drain PA6 released / low, read on PB4 (1 = right)", v);
  pm(GPIOB, 4, AN, 0, NOP, 0); hi(GPIOA, 6); pm(GPIOA, 6, OUT, 0, NOP, 0); dly(50);
  ld("G8", "PB4 in analog mode reads (IDR)", rd(GPIOB, 4));
  pm(GPIOB, 4, IN, 0, NOP, 0); lo(GPIOA, 6); dly(50);
  { uint32_t r0, r1, r2, r3;
    __asm volatile("str %[s], [%[b]]\n ldr %0, [%[i]]\n ldr %1, [%[i]]\n ldr %2, [%[i]]\n ldr %3, [%[i]]"
                   : "=&r"(r0), "=&r"(r1), "=&r"(r2), "=&r"(r3) : [s] "r"(1u << 6), [b] "r"(&GPIOA->BSRR), [i] "r"(&GPIOB->IDR) : "memory");
    ld("G9", "PA6 set, then 4 reads of PB4 back to back (bit n = read n+1 saw it)", ((r0 >> 4) & 1) | ((r1 >> 4) & 1) << 1 | ((r2 >> 4) & 1) << 2 | ((r3 >> 4) & 1) << 3); }
  pm(GPIOC, 10, OUT, 0, NOP, 0); GPIOC->BSRR = (1u << 10) | (1u << 26);
  ld("G10", "BSRR set and reset of PC10 in one write: ODR bit", (GPIOC->ODR >> 10) & 1);
  GPIOC->LCKR = (1u << 16) | (1u << 10); GPIOC->LCKR = 1u << 10; GPIOC->LCKR = (1u << 16) | (1u << 10); (void)GPIOC->LCKR; v = GPIOC->LCKR;
  lh("G11", "GPIOC LCKR after the lock sequence on PC10", v);
  GPIOC->MODER &= ~(3u << 20);
  ld("G12", "PC10 MODER after a write while locked (1 = kept)", (GPIOC->MODER >> 20) & 3);
  free_pins();

  /* ---- E: external interrupts and the NVIC ---- */
  pm(GPIOB, 4, IN, 0, NOP, 0); pm(GPIOA, 6, OUT, 0, NOP, 0); lo(GPIOA, 6); dly(100);
  SYSCFG->EXTICR[1] = (SYSCFG->EXTICR[1] & ~15u) | 1u;                            /* EXTI4 <- PB4 */
  EXTI->PR = 0xFFFFFFFF; EXTI->RTSR = 1u << 4; EXTI->FTSR = 0; EXTI->IMR = 1u << 4; NVIC_EnableIRQ(EXTI4_IRQn);
  ex_n = 0; t = cy(); hi(GPIOA, 6); { uint32_t g = GUARD; while (!ex_n && --g) { } }
  ld("E1", "EXTI4 rising edge (PA6 -> PB4): BSRR write to handler [cycles]", ex_n ? ex_cy - t : 0);
  EXTI->RTSR = 0; EXTI->FTSR = 1u << 4; dly(100); ex_n = 0; t = cy(); lo(GPIOA, 6); { uint32_t g = GUARD; while (!ex_n && --g) { } }
  ld("E2", "EXTI4 falling edge: BSRR write to handler [cycles]", ex_n ? ex_cy - t : 0);
  EXTI->RTSR = 1u << 4; ex_n = 0; for (int i = 0; i < 10; i++) { hi(GPIOA, 6); dly(300); lo(GPIOA, 6); dly(300); }
  ld("E3", "EXTI4 both edges, 10 pulses: interrupts", ex_n);
  NVIC->ICER[0] = 1u << 10; EXTI->IMR = 0; EXTI->PR = 1u << 4; EXTI->FTSR = 0; hi(GPIOA, 6); dly(100);
  ld("E4", "EXTI4 rising edge with IMR = 0: PR bit 4", (EXTI->PR >> 4) & 1);
  EXTI->PR = 1u << 4; lo(GPIOA, 6); EXTI->RTSR = 0;
  EXTI->IMR = 1u << 1; NVIC_EnableIRQ(EXTI1_IRQn); ex1_n = 0; EXTI->SWIER = 1u << 1; dly(50);
  ld("E5", "EXTI1 software interrupt (SWIER): handler runs, then PR and SWIER bit 1", ex1_n | ((EXTI->PR >> 1) & 1) << 4 | ((EXTI->SWIER >> 1) & 1) << 8);
  EXTI->IMR = 0; NVIC->ICER[0] = 1u << 7;
  NVIC->IP[84] = 0x40; NVIC->IP[85] = 0x20; NVIC->ISER[2] = (1u << 20) | (1u << 21);
  __asm volatile("cpsid i"); ord = 0; NVIC->ISPR[2] = (1u << 20) | (1u << 21); __asm volatile("cpsie i\n dsb\n isb"); dly(10);
  lh("E6", "SPI4 (prio 0x40) and SPI5 (prio 0x20) pending together: order (5 = SPI5 in, D = out)", ord);
  NVIC->IP[85] = 0x40; __asm volatile("cpsid i"); ord = 0; NVIC->ISPR[2] = (1u << 20) | (1u << 21); __asm volatile("cpsie i\n dsb\n isb"); dly(10);
  lh("E7", "same priority: order (lower IRQ number first)", ord);
  NVIC->IP[85] = 0x20; ord = 0; nest = 1; NVIC->ISPR[2] = 1u << 20; __asm volatile("dsb\n isb"); dly(10);
  lh("E8", "SPI4 handler pends SPI5 (higher): nesting order", ord);
  __set_BASEPRI(0x30); ord = 0; NVIC->ISPR[2] = 1u << 20; __asm volatile("dsb\n isb"); dly(10); a = ord; NVIC->ISPR[2] = 1u << 21; __asm volatile("dsb\n isb"); dly(10);
  __set_BASEPRI(0); __asm volatile("dsb\n isb"); dly(10);
  lh("E9", "BASEPRI 0x30: SPI4 held (order so far), then SPI5 taken, then SPI4 when BASEPRI goes", (a << 16) | ord);
  NVIC->ICER[2] = (1u << 20) | (1u << 21); NVIC->IP[84] = 0xFF;
  lh("E10", "NVIC IP[84] after writing 0xFF", NVIC->IP[84]); NVIC->IP[84] = 0;
  lh("E11", "SysTick CALIB", SysTick->CALIB);
  SysTick->LOAD = 999; SysTick->VAL = 0; SysTick->CTRL = 1; (void)SysTick->CTRL;
  { uint32_t g = GUARD; while (!(SysTick->CTRL & (1u << 16)) && --g) { } t = cy(); for (int i = 0; i < 4; i++) { g = GUARD; while (!(SysTick->CTRL & (1u << 16)) && --g) { } } t = cy() - t; }
  SysTick->CTRL = 0;
  ld("E12", "SysTick on HCLK/8, LOAD 999: 4 periods [cycles]", t);
  free_pins();

  /* ---- S: SPI1 master to SPI3 slave and back, SPI2 / 4 / 5 alone ---- */
  rst_apb2(12); rst_apb1(15); spi_pins();
  static const uint8_t md[4] = { 0x5A, 0x11, 0x22, 0x33 }, sd[4] = { 0xC3, 0xE1, 0xD2, 0xC3 };
  for (int m = 0; m < 4; m++) {
    spi_cfg(SPI1, SPI3, (uint32_t)m, 2); v = spi_x(SPI1, SPI3, md[m], sd[m], &a, &b, 0);
    static const char *const id[4] = { "S1", "S2", "S3", "S4" }, *const nm[4] = { "SPI mode 0, /8: master got, slave got", "SPI mode 1: master got, slave got",
      "SPI mode 2: master got, slave got", "SPI mode 3: master got, slave got" };
    lh(id[m], nm[m], v ? (a << 8) | b : 0xDEAD); spi_off(SPI1, SPI3);
  }
  spi_cfg(SPI1, SPI3, 1u << 11, 2); v = spi_x(SPI1, SPI3, 0x1234, 0xABCD, &a, &b, 0);
  lh("S5", "SPI 16-bit frames: master got, slave got", v ? (a << 16) | b : 0xDEAD); spi_off(SPI1, SPI3);
  SPI3->CR1 = (1u << 9); SPI3->CR1 |= 1u << 6; SPI1->CR1 = (1u << 7) | (2u << 3) | (1u << 2) | (3u << 8); SPI1->CR1 |= 1u << 6;
  v = spi_x(SPI1, SPI3, 0x12, 0x01, &a, &b, 0);
  lh("S6", "master LSB first, slave MSB first: master got, slave got", v ? (a << 8) | b : 0xDEAD); spi_off(SPI1, SPI3);
  spi_cfg(SPI1, SPI3, 0, 0); spi_x(SPI1, SPI3, 0x55, 0xAA, &a, &b, &t); ld("S7", "SPI /2, one byte: DR write to RXNE [cycles]", t); spi_off(SPI1, SPI3);
  spi_cfg(SPI1, SPI3, 0, 7); spi_x(SPI1, SPI3, 0x55, 0xAA, &a, &b, &t); ld("S8", "SPI /256, one byte: DR write to RXNE [cycles]", t); spi_off(SPI1, SPI3);
  spi_cfg(SPI1, SPI3, 1u << 11, 2); spi_x(SPI1, SPI3, 0x5555, 0xAAAA, &a, &b, &t); ld("S9", "SPI /8, 16 bits: DR write to RXNE [cycles]", t); spi_off(SPI1, SPI3);
  /* CRC */
  SPI1->CRCPR = 7; SPI3->CRCPR = 7;
  SPI3->CR1 = (1u << 13) | (1u << 9); SPI3->CR1 |= 1u << 6; SPI1->CR1 = (1u << 13) | (2u << 3) | (1u << 2) | (3u << 8); SPI1->CR1 |= 1u << 6;
  for (int i = 0; i < 3; i++) {
    SPI3->DR = 0xA0 + i; SPI1->DR = 0x01 + i;
    if (i == 2) { SPI1->CR1 |= 1u << 12; SPI3->CR1 |= 1u << 12; }
    waitf((volatile uint32_t *)&SPI1->SR, 1); (void)SPI1->DR; waitf((volatile uint32_t *)&SPI3->SR, 1); (void)SPI3->DR;
  }
  waitf((volatile uint32_t *)&SPI1->SR, 1); a = SPI1->DR; waitf((volatile uint32_t *)&SPI3->SR, 1); b = SPI3->DR; dly(200);
  lh("S10", "CRC-7 over 3 bytes: master TXCRCR, RXCRCR", (SPI1->TXCRCR << 16) | SPI1->RXCRCR);
  lh("S11", "CRC frames received (master, slave) and CRCERR (master, slave)", (a << 24) | (b << 16) | ((SPI1->SR >> 4) & 1) << 4 | ((SPI3->SR >> 4) & 1));
  spi_off(SPI1, SPI3);
  /* overrun on the slave, mode fault on the master */
  spi_cfg(SPI1, SPI3, 0, 2);
  SPI1->DR = 0x61; waitf((volatile uint32_t *)&SPI1->SR, 1); (void)SPI1->DR; SPI1->DR = 0x62; waitf((volatile uint32_t *)&SPI1->SR, 1); (void)SPI1->DR; dly(100);
  v = SPI3->SR; a = SPI3->DR; b = SPI3->SR;
  lh("S12", "slave got 2 frames unread: SR, DR, SR after", (v << 16) | (a << 8) | (b & 0xFF)); spi_off(SPI1, SPI3);
  SPI1->CR1 = (1u << 2) | (1u << 9); SPI1->CR1 |= 1u << 6; dly(20); v = SPI1->SR; a = SPI1->CR1;
  lh("S13", "master with SSI = 0: SR (MODF), CR1 after", (v << 16) | (a & 0xFFFF)); SPI1->CR1 = 0;
  /* DMA both ways: SPI1 TX DMA2 S3 ch3, RX DMA2 S2 ch3; SPI3 RX DMA1 S0 ch0, TX DMA1 S5 ch0 */
  for (int i = 0; i < 16; i++) { mrx[i] = 0; srx[i] = 0; }
  spi_cfg(SPI1, SPI3, 0, 1);
  DMA2->LIFCR = 0x0F7D0F7D; DMA1->LIFCR = 0x0F7D0F7D; DMA1->HIFCR = 0x0F7D0F7D;
  DMA1_Stream0->PAR = (uint32_t)&SPI3->DR; DMA1_Stream0->M0AR = (uint32_t)srx; DMA1_Stream0->NDTR = 16; DMA1_Stream0->FCR = 0; DMA1_Stream0->CR = (1u << 10) | 1;
  DMA1_Stream5->PAR = (uint32_t)&SPI3->DR; DMA1_Stream5->M0AR = (uint32_t)stab; DMA1_Stream5->NDTR = 16; DMA1_Stream5->FCR = 0; DMA1_Stream5->CR = (1u << 10) | (1u << 6) | 1;
  SPI3->CR2 = 3;
  DMA2_Stream2->PAR = (uint32_t)&SPI1->DR; DMA2_Stream2->M0AR = (uint32_t)mrx; DMA2_Stream2->NDTR = 16; DMA2_Stream2->FCR = 0; DMA2_Stream2->CR = (3u << 25) | (1u << 10) | 1;
  DMA2_Stream3->PAR = (uint32_t)&SPI1->DR; DMA2_Stream3->M0AR = (uint32_t)mtab; DMA2_Stream3->NDTR = 16; DMA2_Stream3->FCR = 0; DMA2_Stream3->CR = (3u << 25) | (1u << 10) | (1u << 6) | 1;
  t = cy(); SPI1->CR2 = 3;
  { uint32_t g = GUARD; while (!((DMA2->LISR & (1u << 21)) && (DMA1->LISR & (1u << 5))) && --g) { } t = g ? cy() - t : 0; }
  v = 0; for (int i = 0; i < 16; i++) v += (mrx[i] == stab[i]) + (srx[i] == mtab[i]);
  ld("S14", "DMA 16 bytes each way: bytes right (of 32)", v); ld("S15", "DMA 16 bytes at /4: start to master RX done [cycles]", t);
  dma_off(DMA1_Stream0); dma_off(DMA1_Stream5); dma_off(DMA2_Stream2); dma_off(DMA2_Stream3); spi_off(SPI1, SPI3);
  spi_cfg(SPI3, SPI1, 0, 2); v = spi_x(SPI3, SPI1, 0x3C, 0x96, &a, &b, &t);
  lh("S16", "SPI3 master, SPI1 slave: master got, slave got", v ? (a << 8) | b : 0xDEAD); ld("S17", "SPI3 (APB1) /8 one byte [cycles]", t); spi_off(SPI1, SPI3);
  free_pins();
  pm(GPIOC, 2, AF, 0, PU, 5); pm(GPIOA, 11, AF, 0, PU, 6); pm(GPIOA, 12, AF, 0, PU, 6);
  { SPI_TypeDef *const s[3] = { SPI2, SPI4, SPI5 }; static const char *const id[6] = { "S18", "S19", "S20", "S21", "S22", "S23" }, *const nm[6] = {
      "SPI2 alone, MISO PC2 pulled up: byte read", "SPI2 /8 frame [cycles]", "SPI4 alone, MISO PA11 pulled up: byte read", "SPI4 /8 frame [cycles]",
      "SPI5 alone, MISO PA12 pulled up: byte read", "SPI5 /8 frame [cycles]" };
    for (int k = 0; k < 3; k++) {
      s[k]->CR1 = (2u << 3) | (1u << 2) | (3u << 8); s[k]->CR1 |= 1u << 6; while (s[k]->SR & 1) (void)s[k]->DR;
      t = cy(); s[k]->DR = 0x00; uint32_t g = GUARD; while (!(s[k]->SR & 1) && --g) { } t = cy() - t; v = s[k]->DR;
      lh(id[2 * k], nm[2 * k], v); ld(id[2 * k + 1], nm[2 * k + 1], t);
      s[k]->CR1 = 0;
    } }
  pm(GPIOC, 2, IN, 0, NOP, 0); pm(GPIOA, 11, IN, 0, NOP, 0); pm(GPIOA, 12, IN, 0, NOP, 0);

  /* ---- I: I2C2 <-> I2C3 on the internal pull-ups, I2C1 alone ---- */
  RCC->APB1RSTR |= 7u << 21; RCC->APB1RSTR &= ~(7u << 21);
  i2c_pins();
  i2c_init(I2C1, 0x11, 80, 17); i2c_init(I2C2, 0x2B, 80, 17); i2c_init(I2C3, 0x3A, 80, 17);
  sl.p = 0;
  t = cy(); I2C1->CR1 |= 1u << 8; waitf((volatile uint32_t *)&I2C1->SR1, 1); a = cy() - t; t = cy(); I2C1->DR = 0xA0; waitf((volatile uint32_t *)&I2C1->SR1, 0x402); b = cy() - t;
  v = I2C1->SR1; I2C1->SR1 = (uint16_t)~0x400u; I2C1->CR1 |= 1u << 9; settle(I2C1);
  lh("I1", "I2C1 to 0x50, nothing there: SR1 after the address (AF)", v & 0xFFFF);
  ld("I2", "I2C1 START to SB [cycles] [note]", a); ld("I3", "I2C1 address byte to AF [cycles] [note]", b);
  { static const uint8_t d3[3] = { 0x11, 0x22, 0x33 }, tx[8] = { 0xA1, 0xA2, 0xA3, 0xA4, 0xA5, 0xA6, 0xA7, 0xA8 }; uint8_t r[3] = { 0, 0, 0 };
    slave(I2C3, tx); v = (uint32_t)i2c_w(I2C2, 0x3A, d3, 3, &t, &a);
    lh("I4", "I2C2 writes 11 22 33 to I2C3 (0x3A): result, slave got", (v << 24) | (sl.rx[0] << 16) | (sl.rx[1] << 8) | sl.rx[2]);
    lh("I5", "slave: address matches, STOPF seen, bytes", (sl.naddr << 16) | (sl.nstop << 8) | sl.nrx);
    ld("I6", "100 kHz: last byte DR write to BTF [cycles] [note]", t); ld("I7", "100 kHz: address byte to ADDR [cycles] [note]", a);
    slave(I2C3, tx); v = (uint32_t)i2c_r3(I2C2, 0x3A, r);
    lh("I8", "I2C2 reads 3 bytes from I2C3: result, bytes", (v << 24) | (r[0] << 16) | (r[1] << 8) | r[2]);
    lh("I9", "slave transmitter: address matches, AF (NACK at the end) seen", (sl.naddr << 8) | sl.naf);
    slave(I2C2, tx); { static const uint8_t d2[2] = { 0x5A, 0xA5 }; v = (uint32_t)i2c_w(I2C3, 0x2B, d2, 2, 0, 0); }
    lh("I10", "I2C3 master writes 5A A5 to I2C2 (0x2B): result, slave got", (v << 24) | (sl.rx[0] << 8) | sl.rx[1]);
    slave(I2C3, tx); v = (uint32_t)i2c_w(I2C2, 0x3B, d3, 1, 0, 0);
    lh("I11", "I2C2 to 0x3B (no one): result, slave address matches", (v << 8) | sl.naddr);
    slave(I2C3, tx); i2c_w(I2C2, 0x3A, d3, 1, &a, 0); slave(I2C3, tx); sl.hold = 4000; i2c_w(I2C2, 0x3A, d3, 1, &b, 0);
    ld("I12", "slave holds SCL (ADDR left set 4000 cycles): extra time for the data byte [cycles] [note]", b - a);
    slave(I2C3, tx); I2C3->CR1 |= 1u << 6; v = (uint32_t)i2c_w(I2C2, 0x00, d3, 1, 0, 0);
    lh("I13", "general call (ENGC): result, slave SR2 GENCALL, byte", (v << 16) | (sl.sr2 & 0x10) << 8 | sl.rx[0]); I2C3->CR1 &= ~(1u << 6);
    slave(I2C3, tx); I2C3->OAR2 = (0x44u << 1) | 1; v = (uint32_t)i2c_w(I2C2, 0x44, d3 + 1, 1, 0, 0);
    lh("I14", "second address 0x44 (OAR2): result, slave SR2 DUALF, byte", (v << 16) | (sl.sr2 & 0x80) << 8 | sl.rx[0]); I2C3->OAR2 = 0;
    /* DMA: I2C2 TX on DMA1 stream 7 channel 7 */
    { static const uint8_t d4[4] = { 0xD1, 0xD2, 0xD3, 0xD4 }; slave(I2C3, tx);
      DMA1->HIFCR = 0x0F7D0F7D; DMA1_Stream7->PAR = (uint32_t)&I2C2->DR; DMA1_Stream7->M0AR = (uint32_t)d4; DMA1_Stream7->NDTR = 4; DMA1_Stream7->FCR = 0;
      DMA1_Stream7->CR = (7u << 25) | (1u << 10) | (1u << 6) | 1; I2C2->CR2 |= 1u << 11;
      I2C2->CR1 |= 1u << 8; mw(I2C2, 1); I2C2->DR = 0x3A << 1; mw(I2C2, 2 | 0x400); (void)I2C2->SR2;
      { uint32_t g = 400000; while (!(DMA1->HISR & (1u << 27)) && --g) svc(); } mw(I2C2, 4); I2C2->CR1 |= 1u << 9; settle(I2C2);
      I2C2->CR2 &= ~(1u << 11); dma_off(DMA1_Stream7);
      lh("I15", "I2C2 sends 4 bytes by DMA: slave got", (sl.rx[0] << 24) | (sl.rx[1] << 16) | (sl.rx[2] << 8) | sl.rx[3]); }
    /* fast mode, 381 kHz */
    i2c_init(I2C2, 0x2B, 0x8000 | 14, 6); i2c_init(I2C3, 0x3A, 0x8000 | 14, 6); slave(I2C3, tx); v = (uint32_t)i2c_w(I2C2, 0x3A, d3, 2, &t, 0);
    lh("I16", "fast mode (CCR 14): result, slave got [note]", (v << 16) | (sl.rx[0] << 8) | sl.rx[1]);
    ld("I17", "fast mode: last byte DR write to BTF [cycles] [note]", t); }
  sl.p = 0; I2C1->CR1 = 0; I2C2->CR1 = 0; I2C3->CR1 = 0; free_pins();
  pm(GPIOB, 6, IN, 0, NOP, 0); pm(GPIOB, 7, IN, 0, NOP, 0);

  /* ---- U: USART1 TX (PA9) -> USART6 RX (PC7) ---- */
  free_pins(); pm(GPIOA, 9, AF, 0, PU, 7); pm(GPIOC, 7, AF, 0, PU, 8); pm(GPIOC, 6, AF, 0, PU, 8);
  u_cfg(139, 0, 0, 0); u_put('H'); u_get(&a); u_put('i'); u_get(&b); u_put('5'); u_get(&v);
  lh("U1", "115200: USART6 got (H i 5)", (a << 16) | (b << 8) | v);
  u_cfg(16, 0, 0, 0); u_put(0x55); u_get(&a); u_put(0xAA); u_get(&b); lh("U2", "1 Mbaud: got 55 AA", (a << 8) | b);
  u_cfg(0x10, 1u << 15, 1u << 15, 0); u_put(0xC3); u_get(&a); u_put(0x3C); u_get(&b); lh("U3", "OVER8, 2 Mbaud: got C3 3C", (a << 8) | b);
  u_cfg(139, 1u << 12, 1u << 12, 0); u_put(0x1A5); u_get(&a); lh("U4", "9 data bits: got 0x1A5", a);
  u_cfg(139, (1u << 12) | (1u << 10), (1u << 12) | (1u << 10) | (1u << 9), 0); u_put(0x41); { uint32_t g = GUARD; while (!(USART6->SR & (1u << 5)) && --g) { } }
  v = USART6->SR; a = USART6->DR; lh("U5", "even parity sent, odd expected: SR (PE), data", ((v & 0x1F) << 16) | (a & 0x1FF));
  u_cfg(139, 0, 0, 1u << 14); USART1->CR1 |= 1u; dly(4000); v = USART6->SR; a = USART6->DR;
  lh("U6", "break sent (SBK), receiver in LIN mode: SR (LBD, RXNE, FE), DR", ((v & 0x1FF) << 16) | (a & 0xFF)); USART6->SR = 0;
  u_cfg(139, 0, 0, 0); u_put(0x31); u_put(0x32); u_put(0x33); dly(6000); v = USART6->SR; a = USART6->DR; b = USART6->SR;
  lh("U7", "3 bytes not read: SR (ORE), DR, SR after", ((v & 0xFF) << 16) | (a << 8) | (b & 0xFF));
  u_cfg(139, 0, 0, 0); u_put(0x7E); { uint32_t g = GUARD; while (!(USART6->SR & (1u << 5)) && --g) { } } t = cy(); (void)USART6->DR;
  { uint32_t g = GUARD; while (!(USART6->SR & (1u << 4)) && --g) { } } t = cy() - t; (void)USART6->DR;
  ld("U8", "115200: RXNE to IDLE [cycles]", t);
  u_cfg(16, 0, 1u << 5, 0); u_n = 0; u_sum = 0; NVIC_EnableIRQ(USART6_IRQn); for (int i = 1; i <= 5; i++) u_put(i * 3); dly(2000); NVIC->ICER[2] = 1u << 7;
  ld("U9", "RX interrupt, 5 bytes (3 6 9 12 15): count*1000 + sum", u_n * 1000 + u_sum);
  u_cfg(16, 0, 0, 0); for (int i = 0; i < 16; i++) mrx[i] = 0;
  DMA2->LIFCR = 0x0F7D0F7D; DMA2->HIFCR = 0x0F7D0F7D;
  DMA2_Stream1->PAR = (uint32_t)&USART6->DR; DMA2_Stream1->M0AR = (uint32_t)mrx; DMA2_Stream1->NDTR = 16; DMA2_Stream1->FCR = 0; DMA2_Stream1->CR = (5u << 25) | (1u << 10) | 1; USART6->CR3 = 1u << 6;
  DMA2_Stream7->PAR = (uint32_t)&USART1->DR; DMA2_Stream7->M0AR = (uint32_t)mtab; DMA2_Stream7->NDTR = 16; DMA2_Stream7->FCR = 0; DMA2_Stream7->CR = (4u << 25) | (1u << 10) | (1u << 6) | 1;
  t = cy(); USART1->SR &= ~(1u << 6); USART1->CR3 = 1u << 7;
  { uint32_t g = GUARD; while (!(DMA2->LISR & (1u << 11)) && --g) { } t = g ? cy() - t : 0; }
  v = 0; for (int i = 0; i < 16; i++) v += mrx[i] == mtab[i];
  ld("U10", "DMA 16 bytes USART1 -> USART6 at 1 Mbaud: bytes right", v); ld("U11", "DMA start to RX done [cycles]", t);
  dma_off(DMA2_Stream1); dma_off(DMA2_Stream7); USART1->CR3 = 0; USART6->CR3 = 0;
  u_cfg(16, 0, 0, 0); ld("U12", "USART1 1 Mbaud, 10 bytes to TC [cycles]", u_tc(USART1, 10));
  u_cfg(139, 0, 0, 2u << 12); ld("U13", "USART1 115200 2 stop bits, 1 byte to TC [cycles]", u_tc(USART1, 1));
  USART6->CR1 = 0; USART6->BRR = 16; USART6->CR2 = 0; USART6->CR1 = (1u << 13) | (1u << 3); dly(200);
  ld("U14", "USART6 TX (PC6) 1 Mbaud, 10 bytes to TC [cycles]", u_tc(USART6, 10));
  USART1->CR1 = 0; USART6->CR1 = 0; free_pins(); pm(GPIOC, 6, IN, 0, NOP, 0);

  /* ---- T: timers ---- */
  rst_apb1(0); free_pins(); pm(GPIOA, 5, AF, 0, NOP, 1); pm(GPIOB, 3, AF, 0, NOP, 1);
  TIM2->ARR = 999; TIM2->CCR1 = 250; TIM2->CCMR1 = (6u << 4) | (1u << 3) | (1u << 8); TIM2->CCER = 1u | (1u << 4); TIM2->EGR = 1; TIM2->SR = 0; TIM2->CR1 = 1;
  waitf(&TIM2->SR, 4); (void)TIM2->CCR2; waitf(&TIM2->SR, 4); a = TIM2->CCR2;
  TIM2->CCER = 1u | (1u << 4) | (1u << 5); (void)TIM2->CCR2; TIM2->SR = 0; waitf(&TIM2->SR, 4); (void)TIM2->CCR2; waitf(&TIM2->SR, 4); b = TIM2->CCR2;
  ld("T1", "TIM2 CH1 PWM (CCR1 250) captured on CH2: rising edge at count [cycles]", a);
  ld("T2", "falling edge at count [cycles]", b);
  (void)TIM2->CCR2; TIM2->SR = 0; dly(3500); lh("T3", "3 captures without reading CCR2: SR (CC2IF, CC2OF)", TIM2->SR & 0x404);
  TIM2->CR1 = 0;
  rst_apb2(0); rst_apb1(1); free_pins(); pm(GPIOA, 9, AF, 0, NOP, 1); pm(GPIOC, 7, AF, 0, NOP, 2);
  TIM1->ARR = 1999; TIM1->CCR2 = 500; TIM1->CCMR1 = (6u << 12) | (1u << 11); TIM1->CCER = 1u << 4; TIM1->BDTR = 1u << 15; TIM1->EGR = 1;
  TIM3->CCMR1 = 2u | (1u << 8); TIM3->CCER = 1u | 2u | (1u << 4); TIM3->SMCR = (6u << 4) | 4u; TIM3->CR1 = 1; TIM1->CR1 = 1;
  dly(9000);
  ld("T4", "PWM input on TIM3 (TIM1 CH2, period 2000): CCR2 period [cycles]", TIM3->CCR2); ld("T5", "CCR1 high time (500) [cycles]", TIM3->CCR1);
  TIM1->CR1 = 0; TIM3->CR1 = 0;
  rst_apb2(0); rst_apb1(0); rst_apb1(1); free_pins();
  pm(GPIOA, 8, AF, 0, NOP, 1); pm(GPIOA, 7, AF, 0, NOP, 1); pm(GPIOB, 10, AF, 0, NOP, 1); pm(GPIOB, 5, AF, 0, NOP, 2);
  TIM1->ARR = 999; TIM1->CCR1 = 500; TIM1->CCMR1 = (6u << 4) | (1u << 3); TIM1->CCER = 1u | 4u; TIM1->BDTR = (1u << 15) | 50; TIM1->CR2 = 1u << 4; TIM1->EGR = 1; TIM1->SR = 0;
  TIM2->ARR = 0xFFFFFFFF; TIM2->CCMR2 = 1; TIM2->CCER = 1u << 8; TIM2->SMCR = 6;
  TIM3->ARR = 0xFFFF; TIM3->CCMR1 = 1u << 8; TIM3->CCER = (1u << 4) | (1u << 5); TIM3->SMCR = 6;
  TIM1->CR1 = 1;
  { uint32_t g = GUARD; while (!(TIM1->CNT >= 650 && TIM1->CNT < 900) && --g) { } }
  (void)TIM2->CCR3; (void)TIM3->CCR2; TIM2->SR = 0; TIM3->SR = 0;
  waitf(&TIM2->SR, 8); a = TIM2->CCR3; waitf(&TIM3->SR, 4); b = TIM3->CCR2;
  ld("T6", "TIM1 CH1 (dead time 50) rising, seen by TIM2 CH3 (started by TIM1 TRGO) [cycles]", a);
  ld("T7", "TIM1 CH1N falling, seen by TIM3 CH2 (started by TIM1 TRGO) [cycles]", b);
  ld("T8", "CH1 rising minus CH1N falling (dead time) [cycles]", a - b);
  TIM1->CR1 = 0; TIM2->CR1 = 0; TIM3->CR1 = 0; TIM1->BDTR = 0;
  rst_apb2(0); rst_apb1(0); rst_apb1(1); free_pins();
  pm(GPIOB, 4, OUT, 0, NOP, 0); pm(GPIOB, 5, OUT, 0, NOP, 0); lo(GPIOB, 4); lo(GPIOB, 5); pm(GPIOA, 6, AF, 0, NOP, 2); pm(GPIOA, 7, AF, 0, NOP, 2);
  TIM3->ARR = 0xFFFF; TIM3->CCMR1 = 1u | (1u << 8); TIM3->SMCR = 3; TIM3->CNT = 0; TIM3->CR1 = 1; dly(100);
  { static const uint8_t fw[4] = { 1, 3, 2, 0 }, bw[4] = { 2, 3, 1, 0 };   /* bit 0 = A (PB4 -> PA6 CH1), bit 1 = B (PB5 -> PA7 CH2) */
    for (int i = 0; i < 12; i++) { uint32_t s = fw[i & 3]; GPIOB->BSRR = ((s & 1) ? 1u << 4 : 1u << 20) | ((s & 2) ? 1u << 5 : 1u << 21); dly(200); }
    a = TIM3->CNT;
    for (int i = 0; i < 5; i++) { uint32_t s = bw[i & 3]; GPIOB->BSRR = ((s & 1) ? 1u << 4 : 1u << 20) | ((s & 2) ? 1u << 5 : 1u << 21); dly(200); } }
  ld("T9", "encoder mode 3: 12 steps forward: CNT", a);
  lh("T10", "then 5 back: CNT, DIR", (TIM3->CNT << 4) | ((TIM3->CR1 >> 4) & 1));
  TIM3->CR1 = 0; rst_apb1(1); lo(GPIOB, 4); lo(GPIOB, 5); pm(GPIOA, 7, IN, 0, NOP, 0); pm(GPIOB, 5, IN, 0, NOP, 0);
  TIM3->ARR = 0xFFFF; TIM3->CCMR1 = 1; TIM3->SMCR = (5u << 4) | 5u; TIM3->CNT = 0; TIM3->CR1 = 1; dly(100);
  hi(GPIOB, 4); dly(1000); lo(GPIOB, 4); dly(100);
  ld("T11", "TIM3 gated by PA6 (high 1000 cycles): CNT [cycles]", TIM3->CNT);
  TIM3->CR1 = 0; rst_apb1(1);
  TIM3->ARR = 0xFFFF; TIM3->CCMR1 = 1u | (15u << 4); TIM3->CCER = 1; TIM3->CR1 = 1; dly(100); TIM3->SR = 0;
  hi(GPIOB, 4); dly(50); lo(GPIOB, 4); dly(2000); a = TIM3->SR & 2; hi(GPIOB, 4); dly(1000); lo(GPIOB, 4); dly(2000); b = TIM3->SR & 2;
  lh("T12", "input filter 1111 (256 cycles): 50-cycle pulse, then 1000-cycle pulse: CC1IF", (a << 4) | b);
  TIM3->CR1 = 0; rst_apb1(1); rst_apb1(0); free_pins();
  pm(GPIOA, 5, AF, 0, NOP, 1); pm(GPIOB, 3, AF, 0, NOP, 1);
  TIM2->ARR = 300; TIM2->CCR1 = 100; TIM2->CCMR1 = (7u << 4) | (1u << 8); TIM2->CCER = 1u | (1u << 4); TIM2->CR1 = 1u << 3; TIM2->EGR = 1; TIM2->SR = 0; (void)TIM2->CCR2;
  TIM2->CR1 |= 1; { uint32_t g = GUARD; while ((TIM2->CR1 & 1) && --g) { } }
  ld("T13", "one-pulse mode (delay 100, end 300): rising edge captured at [cycles]", TIM2->CCR2);
  lh("T14", "after the pulse: CR1, CNT", (TIM2->CR1 << 16) | TIM2->CNT);
  rst_apb1(0); free_pins(); pm(GPIOB, 3, OUT, 0, NOP, 0); lo(GPIOB, 3); pm(GPIOA, 5, AF, 0, NOP, 1);
  TIM2->ARR = 0xFFFFFFFF; TIM2->SMCR = 1u << 14; TIM2->CNT = 0; TIM2->CR1 = 1; dly(100);
  for (int i = 0; i < 25; i++) { hi(GPIOB, 3); dly(60); lo(GPIOB, 3); dly(60); }
  ld("T15", "TIM2 on its ETR pin (external clock mode 2), 25 pulses: CNT", TIM2->CNT);
  TIM2->CR1 = 0; rst_apb1(0); free_pins();
  DMA1->LIFCR = 0x0F7D0F7D; { static const uint32_t arrs[4] = { 199, 299, 399, 0xFFFFFFFF };
    DMA1_Stream1->PAR = (uint32_t)&TIM2->ARR; DMA1_Stream1->M0AR = (uint32_t)arrs; DMA1_Stream1->NDTR = 4; DMA1_Stream1->FCR = 0;
    DMA1_Stream1->CR = (3u << 25) | (2u << 13) | (2u << 11) | (1u << 10) | (1u << 6) | 1; }
  TIM2->ARR = 99; TIM2->DIER = 1u << 8; t = cy(); TIM2->CR1 = 1;
  { uint32_t g = GUARD; while (!(DMA1->LISR & (1u << 11)) && --g) { } t = g ? cy() - t : 0; }
  ld("T16", "TIM2 update DMA rewrites ARR 99, 199, 299, 399: start to 4th update [cycles]", t);
  TIM2->CR1 = 0; TIM2->DIER = 0; dma_off(DMA1_Stream1); rst_apb1(0);
  rst_apb2(0); ld("T17", "TIM1 ARR 99 RCR 3: 8 updates [cycles]", timer8(TIM1, 0, 99, 3));
  rst_apb1(2); ld("T18", "TIM4 center-aligned 1, ARR 100: 8 updates [cycles]", timer8(TIM4, 1u << 5, 100, 0));
  ld("T19", "TIM9 ARR 999: 8 updates [cycles]", timer8(TIM9, 0, 999, 0));
  ld("T20", "TIM10 ARR 999: 8 updates [cycles]", timer8(TIM10, 0, 999, 0));
  ld("T21", "TIM11 ARR 999: 8 updates [cycles]", timer8(TIM11, 0, 999, 0));
  rst_apb1(3); TIM5->ARR = 0xFFFFFFFF; TIM5->CNT = 0xFFFFFFF0; TIM5->SR = 0; t = cy(); TIM5->CR1 = 1; waitf(&TIM5->SR, 1); t = cy() - t; TIM5->CR1 = 0;
  ld("T22", "TIM5 32-bit from 0xFFFFFFF0 to the wrap [cycles]", t);
  rst_apb2(0); free_pins(); pm(GPIOB, 4, OUT, 0, NOP, 0); hi(GPIOB, 4); pm(GPIOA, 6, AF, 0, NOP, 1); dly(100);
  TIM1->BDTR = (1u << 12) | (1u << 15); TIM1->SR = 0; dly(100); a = (TIM1->BDTR >> 15) & 1;
  lo(GPIOB, 4); dly(100); b = (TIM1->BDTR >> 15) & 1; v = (TIM1->SR >> 7) & 1;
  hi(GPIOB, 4); dly(100); TIM1->SR = 0; TIM1->BDTR |= 1u << 15; dly(50);
  lh("T23", "TIM1 break on PA6 (BKIN, active low): MOE before, MOE after, BIF, MOE set again", (a << 12) | (b << 8) | (v << 4) | ((TIM1->BDTR >> 15) & 1));
  TIM1->BDTR = 0; rst_apb2(0); free_pins();

#ifdef ONLY_A
  adc:
#endif
  /* ---- A: ADC on pins driven through the wires ---- */
  rst_apb2(8); ADC->CCR = 1u << 23;                                               /* ADCCLK = PCLK2 / 2 = 8 MHz, TSVREFE */
  pm(GPIOB, 4, OUT, 0, NOP, 0); pm(GPIOB, 5, OUT, 0, NOP, 0); pm(GPIOA, 6, AN, 0, NOP, 0); pm(GPIOA, 7, AN, 0, NOP, 0);
  ADC1->SMPR2 = (7u << 18) | (7u << 21); ADC1->SMPR1 = 7u << 21; ADC1->CR2 = 1; dly(200);
  hi(GPIOB, 4); dly(100); a = adc_one(6); lo(GPIOB, 4); dly(100); b = adc_one(6);
  ld("A1", "IN6 (PA6) driven high by PB4: raw [note]", a); ld("A2", "IN6 driven low: raw [note]", b);
  ld("A3", "high reads above 4000, low below 100 (3 = both)", (a > 4000) | (b < 100) << 1);
  hi(GPIOB, 4); lo(GPIOB, 5); dly(100);
  DMA2->LIFCR = 0x3D; for (int i = 0; i < 4; i++) hb[i] = 0;
  DMA2_Stream0->PAR = (uint32_t)&ADC1->DR; DMA2_Stream0->M0AR = (uint32_t)hb; DMA2_Stream0->NDTR = 3; DMA2_Stream0->FCR = 0;
  DMA2_Stream0->CR = (1u << 10) | (1u << 11) | (1u << 13) | 1;                     /* 16-bit both sides */
  ADC1->SQR1 = 2u << 20; ADC1->SQR3 = 6u | (7u << 5) | (17u << 10); ADC1->CR1 = 1u << 8; ADC1->CR2 = 1u | (1u << 8); ADC1->SR = 0; ADC1->CR2 |= 1u << 30;
  waitf(&DMA2->LISR, 1u << 5); dly(100);
  ld("A4", "scan IN6 high, IN7 low, VREFINT by DMA: right (7 = all three)", (hb[0] > 4000) | (hb[1] < 100) << 1 | (hb[2] > 1350 && hb[2] < 1650) << 2);
  lh("A5", "ADC SR after the scan (EOC, STRT)", ADC1->SR & 0x3F);
ld("A11", "scan result 1 (IN6) [note]", hb[0]); ld("A12", "scan result 2 (IN7) [note]", hb[1]); ld("A13", "scan result 3 (VREFINT) [note]", hb[2]);
  dma_off(DMA2_Stream0); ADC1->CR1 = 0; ADC1->CR2 = 1; ADC1->SQR1 = 0;
  hi(GPIOB, 5); dly(100); ADC1->JSQR = 7u << 15; ADC1->SR = 0; ADC1->CR2 |= 1u << 22; waitf(&ADC1->SR, 4);
  ld("A6", "injected IN7 driven high (JSWSTART): JDR1 above 4000, JEOC (3 = both)", (ADC1->JDR1 > 4000) | ((ADC1->SR >> 2) & 1) << 1);
  ADC1->CR1 = (1u << 23) | (1u << 9) | 6u; ADC1->HTR = 2000; ADC1->LTR = 0; ADC1->SR = 0; hi(GPIOB, 4); dly(100); adc_one(6); a = ADC1->SR & 1;
  ADC1->SR = 0; lo(GPIOB, 4); ADC1->LTR = 1000; dly(100); adc_one(6); b = ADC1->SR & 1; ADC1->SR = 0; ADC1->LTR = 0; dly(10); adc_one(6); v = ADC1->SR & 1;
  lh("A7", "analog watchdog on IN6: above HTR, below LTR, inside (AWD flags)", (a << 8) | (b << 4) | v);
  ADC1->CR1 = 0; rst_apb1(0);
  DMA2->LIFCR = 0x3D; DMA2_Stream0->PAR = (uint32_t)&ADC1->DR; DMA2_Stream0->M0AR = (uint32_t)hb; DMA2_Stream0->NDTR = 64; DMA2_Stream0->FCR = 0;
  DMA2_Stream0->CR = (1u << 10) | (1u << 11) | (1u << 13) | 1;
  ADC1->SQR3 = 17; ADC1->SMPR1 = 0; ADC1->CR2 = 1u | (1u << 8) | (6u << 24) | (1u << 28);
  TIM2->ARR = 999; TIM2->CR2 = 2u << 4; TIM2->SR = 0; TIM2->CR1 = 1;
  for (int i = 0; i < 10; i++) { waitf(&TIM2->SR, 1); TIM2->SR = 0; }
  TIM2->CR1 = 0; dly(500);
  ld("A8", "TIM2 TRGO starts the ADC, 10 updates: conversions", 64 - DMA2_Stream0->NDTR);
  dma_off(DMA2_Stream0); ADC1->CR2 = 1; rst_apb1(0);
  ADC1->CR2 = 1u | (1u << 1) | (1u << 10); ADC1->SR = 0; ADC1->CR2 |= 1u << 30; dly(3000);
  lh("A9", "continuous, results not read: SR (OVR)", ADC1->SR & 0x3F);
  ADC1->CR2 = 0; ADC1->SR = 0; ADC1->CR2 = 1; ADC->CCR = 1u << 22; ADC1->SMPR1 = 7u << 24; dly(200); a = adc_one(18); ADC->CCR = 0;
  ld("A10", "VBAT channel (VBATE) raw [note]", a);
  ADC1->CR2 = 0; free_pins();

  /* ---- D: DMA ---- */
  pm(GPIOA, 6, OUT, 0, NOP, 0); lo(GPIOA, 6); pm(GPIOB, 4, IN, 0, NOP, 0); dly(100);
  EXTI->PR = 1u << 4; EXTI->RTSR = 1u << 4; EXTI->FTSR = 0; EXTI->IMR = 1u << 4; NVIC_EnableIRQ(EXTI4_IRQn); ex_n = 0;
  rst_apb2(0); { static const uint32_t tg[2] = { 1u << 6, 1u << 22 };
    DMA2->HIFCR = 0x0F7D0F7D; DMA2_Stream5->PAR = (uint32_t)&GPIOA->BSRR; DMA2_Stream5->M0AR = (uint32_t)tg; DMA2_Stream5->NDTR = 2; DMA2_Stream5->FCR = 0;
    DMA2_Stream5->CR = (6u << 25) | (2u << 13) | (2u << 11) | (1u << 10) | (1u << 8) | (1u << 6) | (1u << 4) | (1u << 3) | 1; }
  dm_tc = 0; dm_ht = 0; NVIC_EnableIRQ(DMA2_Stream5_IRQn);
  TIM1->ARR = 499; TIM1->DIER = 1u << 8; TIM1->CR1 = 1;
  { uint32_t g = GUARD; while (dm_tc < 10 && --g) { } } dly(2000);
  lh("D1", "TIM1 update DMA, circular, 2 words to GPIOA BSRR: TC, HT, EXTI4 edges on PB4", (dm_tc << 16) | (dm_ht << 8) | ex_n);
  NVIC->ICER[2] = 1u << (68 - 64); dma_off(DMA2_Stream5); TIM1->CR1 = 0; TIM1->DIER = 0; NVIC->ICER[0] = 1u << 10; EXTI->IMR = 0; free_pins();
  DMA2->LIFCR = 0x3D; { DMA_Stream_TypeDef *s = DMA2_Stream0; s->PAR = 0x60000000u; s->M0AR = (uint32_t)buf2; s->NDTR = 4; s->FCR = 0; s->CR = (2u << 6) | (1u << 9) | (1u << 10) | (2u << 11) | (2u << 13) | 1; }
  dly(500);
  lh("D2", "DMA2 memory-to-memory from 0x60000000 (nothing there): LISR, CR.EN", ((DMA2->LISR & 0x3D) << 8) | (DMA2_Stream0->CR & 1));
  dma_off(DMA2_Stream0); DMA2->LIFCR = 0x3D;

#endif
  /* ---- Z: DSP and floating-point flags ---- */
  { uint32_t r, q; __asm volatile("msr apsr_nzcvq, %2\n qadd %0, %3, %4\n mrs %1, apsr" : "=r"(r), "=r"(q) : "r"(0), "r"(0x7FFFFFF0u), "r"(0x100u));
    lh("Z1", "QADD 0x7FFFFFF0 + 0x100: result", r); ld("Z2", "Q flag after it", (q >> 27) & 1);
    __asm volatile("ssat %0, #8, %1" : "=r"(r) : "r"(300)); ld("Z3", "SSAT #8 of 300", r);
    __asm volatile("usat16 %0, #4, %1" : "=r"(r) : "r"(0x0020FFF0u)); lh("Z4", "USAT16 #4 of 0x0020FFF0", r);
    { uint32_t sv; __asm volatile("uadd8 %0, %3, %4\n mrs %1, apsr\n sel %2, %3, %5" : "=&r"(r), "=&r"(q), "=&r"(sv) : "r"(0x80FF0102u), "r"(0x80010203u), "r"(0x11220203u));
      lh("Z5", "UADD8 80FF0102 + 80010203", r); ld("Z6", "GE bits after it", (q >> 16) & 15); lh("Z7", "SEL 80FF0102 / 11220203 with those GE bits", sv); }
    __asm volatile("smlad %0, %1, %2, %3" : "=r"(r) : "r"(0x00030004u), "r"(0x00050006u), "r"(100)); ld("Z8", "SMLAD 3*5 + 4*6 + 100", r); }
  { float x; fpscr_set(0); x = ffrom(0xBF800000u); __asm volatile("vsqrt.f32 %0, %0" : "+t"(x));
    lh("Z9", "VSQRT(-1): result, FPSCR", fbits(x)); lh("Z10", "FPSCR after it", fpscr_get());
    fpscr_set(0); volatile float o = 1.0f, z = 0.0f; x = o / z; lh("Z11", "1/0: result", fbits(x)); lh("Z12", "FPSCR after it", fpscr_get());
    fpscr_set(1u << 24); volatile float d = ffrom(1); x = d * o; lh("Z13", "flush-to-zero: denormal * 1", fbits(x)); lh("Z14", "FPSCR after it", fpscr_get());
    volatile float th = 3.0f; fpscr_set(3u << 22); x = o / th; lh("Z15", "1/3 rounded toward zero", fbits(x)); fpscr_set(0); x = o / th; lh("Z16", "1/3 rounded to nearest", fbits(x));
    volatile float big = 3e9f; int32_t iv; __asm volatile("vcvt.s32.f32 s15, %1\n vmov %0, s15" : "=r"(iv) : "t"(big) : "s15");
    lh("Z17", "VCVT 3e9 to int", (uint32_t)iv); lh("Z18", "FPSCR after it", fpscr_get()); fpscr_set(0); }

  /* ---- M: memory protection and faults ---- */
  SCB->SHCSR |= (1u << 16) | (1u << 17) | (1u << 18);
  lh("M1", "MPU TYPE", MPU_TYPE);
  region(0, 0x20000000, (3u << 24) | (16u << 1) | 1);                             /* SRAM 128 KB, full access (for the unprivileged test) */
  region(1, 0x08000000, (3u << 24) | (18u << 1) | 1);                             /* flash 512 KB, full access */
  region(2, 0x20010000, (0u << 24) | (4u << 1) | 1);                              /* 32 bytes, no access */
  region(3, 0x20010100, (1u << 28) | (3u << 24) | (4u << 1) | 1);                /* 32 bytes, read / write, execute never */
  region(4, 0x20010200, (1u << 24) | (4u << 1) | 1);                              /* 32 bytes, privileged only */
  MPU_CTRL = 5; __asm volatile("dsb\n isb");
  f_clear(2); v = ld16(0x20010000);
  lh("M2", "load from a no-access region: CFSR", f_cfsr); lh("M3", "MMFAR", f_mmfar); ld("M4", "handler (2 = MemManage)", f_id);
  *(volatile uint16_t *)0x20010100 = 0x4770; __asm volatile("dsb\n isb");
  f_clear(0xFFFF); bx_to(0x20010101);
  lh("M5", "call into an execute-never region: CFSR", f_cfsr); ld("M6", "handler (2 = MemManage)", f_id);
  f_clear(2); __set_CONTROL(1); v = ld16(0x20010200); __asm volatile("svc #5");
  lh("M7", "unprivileged load from a privileged region: CFSR", f_cfsr); lh("M8", "MMFAR", f_mmfar);
  ld("M9", "SVC number seen by the handler", svc_num); { uint32_t c; __asm volatile("mrs %0, control" : "=r"(c)); ld("M10", "CONTROL after the SVC (privileged again)", c & 3); }
  MPU_CTRL = 0; __asm volatile("dsb\n isb");
  f_clear(0xFFFF); bx_to(0x40000001);
  lh("M11", "call to 0x40000000 (execute-never by the memory map): CFSR", f_cfsr); ld("M12", "handler", f_id);
  f_clear(2); v = ld16(0x60000000);
  lh("M13", "load from 0x60000000 (nothing there): CFSR", f_cfsr); lh("M14", "BFAR", f_bfar); ld("M15", "handler (3 = BusFault)", f_id);
  f_clear(2); st16(0x60000000, 1); dly(20);
  lh("M16", "store to 0x60000000: CFSR", f_cfsr); ld("M17", "handler", f_id);
  SCB->SHCSR &= ~(1u << 17); f_clear(2); v = ld16(0x60000000);
  lh("M18", "same load with BusFault off: HFSR", f_hfsr); lh("M19", "CFSR", f_cfsr); ld("M20", "handler (1 = HardFault)", f_id);
  SCB->SHCSR |= 1u << 17;
  f_clear(2); v = ld16(0x40007400);
  lh("M21", "load from reserved 0x40007400 (APB1): value", v); lh("M22", "CFSR", f_cfsr);
  f_clear(4); { uint32_t lo_, hi_; __asm volatile("ldrd %0, %1, [%2]" : "=&r"(lo_), "=&r"(hi_) : "r"((uint32_t)buf + 2) : "memory"); }
  lh("M23", "LDRD from an unaligned address: CFSR", f_cfsr);
  f_clear(2); __asm volatile("udf #0");
  lh("M24", "UDF: CFSR", f_cfsr);
  f_clear(0xFFFF); bx_to((uint32_t)ret_fn & ~1u);
  lh("M25", "BLX to an even address: CFSR", f_cfsr); ld("M26", "handler (4 = UsageFault)", f_id);
  f_clear(0);

  /* ---- F: flash erase / program (sector 7, 0x08060000) ---- */
  lh("F1", "FLASH OPTCR", FLASH->OPTCR);
  fl_unlock(); lh("F2", "FLASH CR after the keys", FLASH->CR);
  FLASH->SR = 0xF3; flush();
  FLASH->CR = (2u << 8) | (1u << 1) | (7u << 3); FLASH->CR |= 1u << 16; t = fl_wait(); FLASH->CR = 0;
  ld("F3", "erase sector 7 (128 KB) [ms] [note]", t / 16000); lh("F4", "SR after", FLASH->SR);
  v = 0; for (int i = 0; i < 64; i++) v += *(volatile uint32_t *)(0x08060000 + 4 * i) == 0xFFFFFFFF; ld("F5", "erased words read 0xFFFFFFFF (of 64)", v);
  FLASH->CR = (2u << 8) | 1u;
  t = cy(); *(volatile uint32_t *)0x08060000 = 0x11223344; fl_wait(); t = cy() - t;
  *(volatile uint32_t *)0x08060004 = 0x55667788; fl_wait(); *(volatile uint32_t *)0x08060010 = 0xFF00FF00; fl_wait();
  *(volatile uint32_t *)0x08060010 = 0x0F0F0F0F; fl_wait();
  ld("F6", "program 1 word [cycles] [note]", t);
  lh("F7", "words read back (first)", *(volatile uint32_t *)0x08060000); lh("F8", "second", *(volatile uint32_t *)0x08060004);
  lh("F9", "0x0F0F0F0F programmed over 0xFF00FF00 reads", *(volatile uint32_t *)0x08060010); lh("F10", "SR after", FLASH->SR);
  FLASH->SR = 0xF3; f_clear(2); *(volatile uint16_t *)0x08060020 = 0x1234; fl_wait();
  lh("F11", "halfword write with PSIZE x32: SR", FLASH->SR); lh("F12", "read back", *(volatile uint32_t *)0x08060020);
  FLASH->SR = 0xF3; FLASH->CR = 0; st16(0x08060030, 0x12345678); fl_wait();
  lh("F13", "write with PG = 0: SR", FLASH->SR); lh("F14", "CFSR", f_cfsr); lh("F15", "read back", *(volatile uint32_t *)0x08060030);
  FLASH->SR = 0xF3; FLASH->CR = 1u << 31; f_clear(2); st16((uint32_t)&FLASH->KEYR, 0x12345678); dly(20);
  st16((uint32_t)&FLASH->KEYR, 0x45670123u); st16((uint32_t)&FLASH->KEYR, 0xCDEF89ABu); dly(20);
  lh("F16", "wrong key, then the right keys: CR", FLASH->CR); lh("F17", "CFSR", f_cfsr); f_clear(0);
}

/* =============================== part R: RTC, low-power modes, then the resets =============================== */
static void part_r(void) {
  uint32_t t, v, a;
  RCC->BDCR = 1u << 16; RCC->BDCR = 0;                                            /* backup domain reset */
  t = cy(); RCC->BDCR = 1; { uint32_t g = 60000000u; while (!(RCC->BDCR & 2) && --g) { } }
  v = (RCC->BDCR >> 1) & 1; t = cy() - t;
  ld("R1", "LSE ready (1 = the 32.768 kHz crystal runs)", v); ld("R2", "LSE start-up [ms] [note]", t / 16000);
  if (!v) { RCC->CSR |= 1; { uint32_t g = GUARD; while (!(RCC->CSR & 2) && --g) { } } RCC->BDCR = (2u << 8) | (1u << 15); }
  else RCC->BDCR = 1u | (1u << 8) | (1u << 15);
  RTC->WPR = 0xCA; RTC->WPR = 0x53;
  t = cy(); rtc_init_mode(); t = cy() - t;
  ld("R3", "INIT to INITF [cycles] [note]", t);
  RTC->PRER = v ? 255 : 249; RTC->PRER |= 127u << 16; RTC->TR = 0x00123456; RTC->DR = 0x0026F227; rtc_run();
  a = RTC->TR; lh("R4", "TR after setting 12:34:56", a & ~0x7Fu); lh("R5", "DR (Sun 27 Dec 2026)", RTC->DR);
  t = wait_sec(); a = wait_sec(); ld("R6", "one RTC second [cycles] [note]", a - t);
  { uint32_t s0 = RTC->SSR; dly(16000); uint32_t s1 = RTC->SSR; ld("R7", "SSR counts down in 1 ms (16000 cycles) [note]", s0 - s1); }
  rtc_init_mode(); RTC->TR = 0x00235959; RTC->DR = 0x00282228; rtc_run(); wait_sec(); dly(2000);
  a = rtc_tr(); lh("R8", "Mon 28 Feb 2028 23:59:59 + 1 s: TR", a); lh("R9", "DR (Tue 29 Feb 2028)", RTC->DR);
  for (int i = 2; i < 20; i++) (&RTC->BKP0R)[i] = 0x01010101u * i;
  v = 0; for (int i = 2; i < 20; i++) v += (&RTC->BKP0R)[i] == 0x01010101u * i; ld("R10", "backup registers BKP2R-BKP19R read back (of 18)", v);
  /* wake-up timer every second, through EXTI line 22 */
  RTC->CR &= ~(1u << 10); { uint32_t g = GUARD; while (!(RTC->ISR & (1u << 2)) && --g) { } }
  RTC->WUTR = 0; RTC->CR = (RTC->CR & ~7u) | 4u; RTC->ISR &= ~(1u << 10);
  EXTI->PR = 1u << 22; EXTI->RTSR |= 1u << 22; EXTI->IMR |= 1u << 22; NVIC_EnableIRQ(RTC_WKUP_IRQn);
  wk_n = 0; RTC->CR |= (1u << 14) | (1u << 10);
  { uint32_t g = 80000000u; while (wk_n < 3 && --g) { } }
  ld("R11", "wake-up timer (1 s): interrupts", wk_n); ld("R12", "between two of them [cycles] [note]", wk_cy[2] - wk_cy[1]);
  RTC->CR &= ~((1u << 14) | (1u << 10));
  /* alarm A two seconds ahead, seconds only */
  a = rtc_tr(); { uint32_t s = (bcd2(a & 0x7F) + 2) % 60; RTC->CR &= ~(1u << 8); uint32_t g = GUARD; while (!(RTC->ISR & 1) && --g) { }
    RTC->ALRMAR = (1u << 31) | (1u << 23) | (1u << 15) | tobcd(s); }
  RTC->ISR &= ~(1u << 8); EXTI->PR = 1u << 17; EXTI->RTSR |= 1u << 17; EXTI->IMR |= 1u << 17; NVIC_EnableIRQ(RTC_Alarm_IRQn);
  al_n = 0; RTC->CR |= (1u << 12) | (1u << 8); t = cy();
  { uint32_t g = 80000000u; while (!al_n && --g) { } } t = cy() - t;
  ld("R13", "alarm A (seconds match, 2 s ahead): interrupts", al_n); ld("R14", "set to alarm [ms] [note]", t / 16000);
  RTC->CR &= ~((1u << 12) | (1u << 8));
  /* event mode: WFE woken by the wake-up timer on EXTI line 22 (EMR, no interrupt) */
  NVIC->ICER[0] = 1u << 3; EXTI->IMR &= ~(1u << 22); EXTI->EMR |= 1u << 22; RTC->ISR &= ~(1u << 10); EXTI->PR = 1u << 22;
  RCC->APB1ENR |= 1u << 3; rst_apb1(3); TIM5->ARR = 48000000; TIM5->DIER = 1; TIM5->SR = 0; g5 = 0; NVIC_EnableIRQ(TIM5_IRQn);   /* 3 s guard */
  RTC->CR |= (1u << 14) | (1u << 10); TIM5->CR1 = 1; __asm volatile("sev\n wfe"); a = rtc_tr(); __asm volatile("wfe"); v = rtc_tr();
  TIM5->CR1 = 0; NVIC->ICER[1] = 1u << (50 - 32);
  ld("R15", "WFE: woken by the RTC wake-up event on EXTI line 22 (1), or only by the 3 s guard timer (2)", g5 ? 2 : (v != a));
  RTC->CR &= ~(1u << 14);
  RTC->CR &= ~(1u << 10); EXTI->EMR = 0; RTC->ISR &= ~(1u << 10); EXTI->PR = 1u << 22;

  /* ---- P: Sleep and Stop ---- */
  RCC->APB1ENR |= 1u; rst_apb1(0); NVIC_EnableIRQ(TIM2_IRQn);
  TIM2->ARR = 9999; TIM2->DIER = 1; TIM2->SR = 0; tim_cy = 0; t = cy(); TIM2->CR1 = 1; { uint32_t g = GUARD; while (!tim_cy && --g) { } }
  ld("P1", "TIM2 update interrupt after 10000 counts, awake [cycles]", tim_cy - t);
  TIM2->SR = 0; TIM2->CNT = 0; tim_cy = 0; t = cy(); TIM2->CR1 = 1; __asm volatile("wfi"); a = cy();
  ld("P2", "the same while sleeping (WFI) [cycles]", tim_cy - t); ld("P3", "WFI to back in main [cycles]", a - t);
  NVIC->ICER[0] = 1u << 28; rst_apb1(0);
  RTC->CR &= ~(1u << 10); { uint32_t g = GUARD; while (!(RTC->ISR & (1u << 2)) && --g) { } }
  RTC->WUTR = 0; RTC->CR = (RTC->CR & ~7u) | 4u; RTC->ISR &= ~(1u << 10); EXTI->PR = 1u << 22; EXTI->IMR |= 1u << 22; NVIC_EnableIRQ(RTC_WKUP_IRQn);
  flush(); wk_n = 0; a = rtc_tr(); RTC->CR |= (1u << 14) | (1u << 10);
  PWR->CR &= ~3u; SCB->SCR |= 1u << 2; t = cy(); __asm volatile("wfi"); t = cy() - t; SCB->SCR &= ~(1u << 2);
  v = rtc_tr();
  ld("P4", "Stop mode, woken by the RTC wake-up timer: interrupt ran", wk_n); lh("P5", "RCC_CFGR after (SWS: HSI)", RCC->CFGR & 0xF);
  ld("P6", "calendar moved on during Stop", v != a); ld("P7", "cycles counted in Stop [note]", t);
  RTC->CR &= ~((1u << 14) | (1u << 10)); NVIC->ICER[0] = 1u << 3;
  EXTI->IMR = 0; EXTI->RTSR = 0;
}

int main(void) {
  RCC->APB1ENR |= 1u << 28;
  uint32_t csr = RCC->CSR, pcsr = PWR->CSR, bk = RTC->BKP1R;
  boot();
  uint32_t st = ((bk & 0xFFFF0000u) == MAGIC) ? (bk & 0xFFFF) : 0;
  int cont = st && ((csr & (7u << 28)) || (pcsr & 2));
  RCC->CSR |= 1u << 24; PWR->CR |= (1u << 2) | (1u << 3);
  if (!cont) {
    part_a();
    part_r();
    /* ---- W: independent watchdog (LSI): refreshed for 300 ms, then left to reset the chip ---- */
    stage(1); ms = 0; RTC->BKP2R = 0; SysTick->LOAD = 15999; SysTick->VAL = 0; SysTick->CTRL = 7;
    IWDG->KR = 0x5555; IWDG->PR = 1; IWDG->RLR = 399; uint32_t t = cy(); { uint32_t g = GUARD; while (IWDG->SR && --g) { } } t = cy() - t;
    ld("W1", "IWDG PR / RLR update (PVU, RVU) [cycles] [note]", t);
    IWDG->KR = 0xAAAA; IWDG->KR = 0xCCCC;
    for (int i = 0; i < 6; i++) { uint32_t m0 = ms; while (ms - m0 < 50) { } IWDG->KR = 0xAAAA; }
    ld("W2", "IWDG (100 ms) refreshed every 50 ms for 300 ms: still running", 1);
    flush(); RTC->BKP3R = ms;
    { uint32_t m0 = ms; while (ms - m0 < 3000) { } }
    puts_("W3 IWDG did not reset the chip\r\n");
    stage(2);
  }
  if (st == 1 && cont) {
    lh("W3", "RCC_CSR after the IWDG reset [note]", csr); ld("W4", "IWDGRSTF", (csr >> 29) & 1);
    ld("W5", "IWDG reset came after [ms] [note]", RTC->BKP2R - RTC->BKP3R);
    /* window watchdog: early-wakeup interrupt at 0x40, reset at 0x3F */
    stage(2); RCC->APB1ENR |= 1u << 11; RTC->BKP5R = 0; RTC->BKP6R = 0; flush();
    NVIC_EnableIRQ(WWDG_IRQn); WWDG->CFR = (1u << 9) | (3u << 7) | 0x7F; ewi_t0 = cy(); WWDG->CR = 0xFF;
    for (;;) RTC->BKP6R = cy() - ewi_t0;
  }
  if (st == 2 && cont) {
    ld("W6", "WWDGRSTF", (csr >> 30) & 1);
    ld("W7", "WWDG (WDGTB 3, from 0x7F) early-wakeup interrupt after [cycles]", RTC->BKP5R);
    ld("W8", "WWDG reset came after [cycles] [note]", RTC->BKP6R);
    stage(3); RCC->APB1ENR |= 1u << 11; flush();
    WWDG->CFR = 0x50; WWDG->CR = 0xFF; dly(100); WWDG->CR = 0x7F;                   /* refreshed above the window: reset at once */
    dly(200000); puts_("W9 WWDG did not reset the chip\r\n");
  }
  if (st == 3 && cont) {
    ld("W9", "WWDGRSTF after a refresh above the window", (csr >> 30) & 1);
    stage(4); flush(); NVIC_SystemReset();
  }
  if (st == 4 && cont) {
    ld("W10", "SFTRSTF after NVIC_SystemReset", (csr >> 28) & 1);
    /* Standby, woken by the RTC wake-up timer after 2 s */
    stage(5); RTC->WPR = 0xCA; RTC->WPR = 0x53;
    RTC->CR &= ~(1u << 10); { uint32_t g = GUARD; while (!(RTC->ISR & (1u << 2)) && --g) { } }
    RTC->WUTR = 1; RTC->CR = (RTC->CR & ~7u) | 4u | (1u << 14); RTC->ISR &= ~(1u << 10);
    RTC->BKP7R = rtc_tr(); flush();
    RTC->CR |= 1u << 10; PWR->CR |= (1u << 2) | (1u << 1); SCB->SCR |= 1u << 2; __asm volatile("dsb\n wfi");
    dly(1000000); puts_("P8 Standby was not entered\r\n");
  }
  if (st == 5 && cont) {
    lh("P8", "PWR_CSR after waking from Standby (SBF, WUF)", pcsr & 3); lh("P9", "RCC_CSR after Standby [note]", csr);
    uint32_t a = RTC->BKP7R, b = rtc_tr();
    ld("P10", "Standby lasted [s] [note]", (bcd2(b & 0x7F) + 60 - bcd2(a & 0x7F)) % 60);
    uint32_t v = 0; for (int i = 8; i < 20; i++) v += (&RTC->BKP0R)[i] == 0x01010101u * i; ld("P11", "backup registers kept through Standby (of 12)", v);
    RTC->WPR = 0xCA; RTC->WPR = 0x53; RTC->CR &= ~((1u << 10) | (1u << 14));
  }
  RTC->BKP1R = 0;
  puts_("END\r\n"); flush();
  for (;;) { }
}
