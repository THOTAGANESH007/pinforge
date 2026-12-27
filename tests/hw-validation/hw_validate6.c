/* PinForge <-> real LPC1768 validation firmware, part 6 (27 Dec 2026): what the earlier five runs did not reach, with NO wires.
   Signals come from the chip itself: a pin's own pull-up / pull-down switched by the program (PINMODE), SSP1 in its internal loop-back mode.
   Prints on UART0 (P0.2 TXD0) at 9600 8N1 and ends with "END". Runs on the internal 4 MHz RC (CCLK 4 MHz); counts are CPU cycles (SysTick).
   Pins used (all left free on the board in the earlier runs): P0.15-P0.18, P2.11-P2.13, P0.19 / P0.20 (I2C1), P0.7-P0.9 (SSP1), P4.28 / P4.29 (UART3).
   Build and simulate: node tests/hw-validation/run-sim.js hw_validate6.c     Compare: node tests/hw-validation/compare.js board6_1.txt tests/hw-validation/expected_sim6.txt

   G   GPIO: pull-up / pull-down / repeater mode / open drain read back on a free pin
   E   GPIO interrupts on ports 0 and 2 (rising, falling, pin as output), EINT1-3 (edge and level modes) moved by the pins' own pulls
   S   SSP1: loop-back (LBM) 8 and 16 bits, the 8-frame FIFO, overrun, receive time-out, frame times; MISO1 read through its pull resistor
   I   I2C1 on P0.19 / P0.20 with the internal pull-ups, nobody addressed: START, address, NACK, STOP
   U   UART3 on P4.28 / P4.29: frame times; the receive pin held low by its pull-down (break), and a start bit made by the pull-down
   M   MPU (Cortex-M3): region access, execute-never, unprivileged access, SVC; the default memory map's execute-never areas */
#include "lpc17xx.h"

#define LSR_TEMT_ (1u << 6)
static void putc_(char c) { while (!(LPC_UART0->LSR & LSR_THRE)); LPC_UART0->THR = c; }
static void puts_(const char *s) { while (*s) putc_(*s++); }
static void hex_(uint32_t v) { puts_("0x"); for (int i = 28; i >= 0; i -= 4) putc_("0123456789ABCDEF"[(v >> i) & 15]); }
static void dec_(uint32_t v) { char b[11]; int n = 0; do { b[n++] = '0' + v % 10; v /= 10; } while (v); while (n) putc_(b[--n]); }
static void lh(const char *id, const char *name, uint32_t v) { puts_(id); putc_(' '); puts_(name); puts_(" = "); hex_(v); puts_("\r\n"); }
static void ld(const char *id, const char *name, uint32_t v) { puts_(id); putc_(' '); puts_(name); puts_(" = "); dec_(v); puts_("\r\n"); }
static inline uint32_t cyc(void) { return SysTick->VAL; }
static inline uint32_t elapsed(uint32_t t0) { return (t0 - SysTick->VAL) & 0xFFFFFF; }
static void wait(uint32_t n) { uint32_t t0 = cyc(); while (elapsed(t0) < n) { } }
static void uart0_idle(void) { uint32_t g = 4000000; while (!(LPC_UART0->LSR & LSR_TEMT_) && --g) { } }
static void uart0_init(uint32_t dll, uint32_t fdr) {
  LPC_PINCON->PINSEL0 = (LPC_PINCON->PINSEL0 & ~((3u << 4) | (3u << 6))) | (1u << 4) | (1u << 6);
  LPC_UART0->LCR = 0x80 | 3; LPC_UART0->DLL = dll; LPC_UART0->DLM = 0; LPC_UART0->FDR = fdr; LPC_UART0->LCR = 3; LPC_UART0->FCR = 7;
}
#define GUARD 400000u
static int waitb(volatile uint32_t *r, uint32_t bits) { uint32_t g = GUARD; while (!(*r & bits) && --g) { } return g != 0; }

/* ---- pins ---- */
static LPC_GPIO_TypeDef *const GP[5] = { LPC_GPIO0, LPC_GPIO1, LPC_GPIO2, LPC_GPIO3, LPC_GPIO4 };
enum { PUP = 0, REP = 1, NONE = 2, PDN = 3 };
static void fn(int p, int i, int f) { volatile uint32_t *r = &LPC_PINCON->PINSEL0 + p * 2 + (i >> 4); *r = (*r & ~(3u << 2 * (i & 15))) | ((uint32_t)f << 2 * (i & 15)); }
static void md(int p, int i, int m) { volatile uint32_t *r = &LPC_PINCON->PINMODE0 + p * 2 + (i >> 4); *r = (*r & ~(3u << 2 * (i & 15))) | ((uint32_t)m << 2 * (i & 15)); }
static void od(int p, int i, int o) { volatile uint32_t *r = &LPC_PINCON->PINMODE_OD0 + p; *r = (*r & ~(1u << i)) | ((uint32_t)o << i); }
static void dir(int p, int i, int out) { if (out) GP[p]->FIODIR |= 1u << i; else GP[p]->FIODIR &= ~(1u << i); }
static void set(int p, int i, int v) { if (v) GP[p]->FIOSET = 1u << i; else GP[p]->FIOCLR = 1u << i; }
static int rd(int p, int i) { return (GP[p]->FIOPIN >> i) & 1; }

/* ---- fault handlers (as in the F411 part 3): record CFSR / MMFAR, step over (f_step bytes) or return to the caller (0xFFFF) ---- */
volatile uint32_t f_cfsr, f_mmfar, f_id, f_step;
__attribute__((naked)) void flt_common(void) {
  __asm volatile("tst lr, #4\n ite eq\n mrseq r0, msp\n mrsne r0, psp\n"
                 "ldr r1, =0xE000ED34\n ldr r2, [r1]\n ldr r3, =f_mmfar\n str r2, [r3]\n"
                 "ldr r1, =0xE000ED28\n ldr r2, [r1]\n str r2, [r1]\n ldr r3, =f_cfsr\n str r2, [r3]\n"
                 "ldr r1, =0xE000ED2C\n ldr r2, [r1]\n str r2, [r1]\n"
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
static void f_clear(uint32_t step) { f_cfsr = f_mmfar = f_id = 0; f_step = step; }
static volatile uint32_t svc_num;
__attribute__((naked)) void SVC_Handler(void) {
  __asm volatile("tst lr, #4\n ite eq\n mrseq r0, msp\n mrsne r0, psp\n ldr r1, [r0, #24]\n ldrb r1, [r1, #-2]\n ldr r2, =svc_num\n str r1, [r2]\n"
                 "movs r1, #0\n msr control, r1\n isb\n bx lr\n .ltorg");
}
#define MPU_TYPE (*(volatile uint32_t *)0xE000ED90)
#define MPU_CTRL (*(volatile uint32_t *)0xE000ED94)
#define MPU_RNR  (*(volatile uint32_t *)0xE000ED98)
#define MPU_RBAR (*(volatile uint32_t *)0xE000ED9C)
#define MPU_RASR (*(volatile uint32_t *)0xE000EDA0)
static void region(uint32_t n, uint32_t base, uint32_t rasr) { MPU_RNR = n; MPU_RBAR = base; MPU_RASR = rasr; __asm volatile("dsb\n isb"); }
static uint32_t __attribute__((noinline)) ld16(uint32_t a) { uint32_t v; __asm volatile("ldr %0, [%1]" : "=l"(v) : "l"(a) : "memory"); return v; }
static void __attribute__((noinline)) bx_to(uint32_t a) { __asm volatile("blx %0" :: "r"(a) : "r0", "r1", "r2", "r3", "r12", "lr", "memory"); }

/* ---- interrupts ---- */
static volatile uint32_t g_n, g_t, e1_n, e1_t, e2_n, e3_n, ssp_n;
void EINT3_IRQHandler(void) {   /* GPIO interrupts of ports 0 and 2 share this one with EINT3 */
  if (LPC_GPIOINT->IntStatus & 5) { g_t = cyc(); g_n++; LPC_GPIOINT->IO0IntClr = 0xFFFFFFFF; LPC_GPIOINT->IO2IntClr = 0xFFFFFFFF; }
  if (LPC_SC->EXTINT & 8) { e3_n++; LPC_SC->EXTINT = 8; if (e3_n >= 50) NVIC->ICER[0] = 1u << EINT3_IRQn; }
}
void EINT1_IRQHandler(void) { e1_t = cyc(); e1_n++; LPC_SC->EXTINT = 2; }
void EINT2_IRQHandler(void) { e2_n++; LPC_SC->EXTINT = 4; }
void SSP1_IRQHandler(void) { ssp_n++; LPC_SSP1->ICR = 3; while (LPC_SSP1->SR & 4) (void)LPC_SSP1->DR; }

int main(void) {
  uint32_t v, t, a, b;
  SysTick->LOAD = 0xFFFFFF; SysTick->CTRL = 5;
  uart0_init(6, (12u << 4) | 1);
  puts_("\r\nPINFORGE-LPC1768-VALIDATION 6 (no wires)\r\n");
  LPC_SC->PCONP |= (1u << 10) | (1u << 19) | (1u << 25) | (1u << 15);   /* SSP1, I2C1, UART3, GPIO */
  LPC_SC->PCLKSEL0 = (LPC_SC->PCLKSEL0 & ~(3u << 20)) | (1u << 20);      /* SSP1: PCLK = CCLK = 4 MHz */
  LPC_SC->PCLKSEL1 = (LPC_SC->PCLKSEL1 & ~((3u << 6) | (3u << 18))) | (1u << 6) | (1u << 18);   /* I2C1, UART3: PCLK = CCLK */

  /* ---- G: GPIO on P0.16 ---- */
  fn(0, 16, 0); dir(0, 16, 0); md(0, 16, PUP); wait(200); v = rd(0, 16); md(0, 16, PDN); wait(200); v |= rd(0, 16) << 1;
  ld("G1", "P0.16 input: pull-up reads 1, pull-down 0 (1 = right)", v);
  md(0, 16, REP); set(0, 16, 1); dir(0, 16, 1); wait(200); dir(0, 16, 0); wait(500); a = rd(0, 16);
  set(0, 16, 0); dir(0, 16, 1); wait(200); dir(0, 16, 0); wait(500); b = rd(0, 16);
  ld("G2", "repeater mode: last driven 1 then released reads, last driven 0 then released reads (1 = kept both)", (a == 1 && b == 0));
  lh("G3", "repeater mode: the two reads", (a << 4) | b);
  md(0, 16, PUP); od(0, 16, 1); set(0, 16, 1); dir(0, 16, 1); wait(200); a = rd(0, 16); set(0, 16, 0); wait(50); b = rd(0, 16);
  ld("G4", "open drain (PINMODE_OD) with the pull-up: released reads 1, low reads 0 (1 = right)", a == 1 && b == 0);
  dir(0, 16, 0); od(0, 16, 0); md(0, 16, NONE);

  /* ---- E: GPIO interrupts and EINT1-3 ---- */
  NVIC_EnableIRQ(EINT3_IRQn);
  md(0, 15, PDN); dir(0, 15, 0); wait(300);
  LPC_GPIOINT->IO0IntClr = 0xFFFFFFFF; LPC_GPIOINT->IO0IntEnR = 1u << 15; g_n = 0;
  t = cyc(); md(0, 15, PUP); { uint32_t g = GUARD; while (!g_n && --g) { } } a = (t - g_t) & 0xFFFFFF;
  ld("E1", "P0.15 rising (pull-down to pull-up), IO0IntEnR: interrupts", g_n); ld("E2", "PINMODE write to the handler [cycles] [note]", a);
  LPC_GPIOINT->IO0IntEnR = 0; LPC_GPIOINT->IO0IntEnF = 1u << 15; g_n = 0; md(0, 15, PDN); wait(300);
  ld("E3", "falling (IO0IntEnF): interrupts", g_n);
  LPC_GPIOINT->IO0IntEnR = 1u << 15; g_n = 0; for (int i = 0; i < 10; i++) { md(0, 15, PUP); wait(300); md(0, 15, PDN); wait(300); }
  ld("E4", "both edges, 10 pulses: interrupts", g_n);
  NVIC->ICER[0] = 1u << EINT3_IRQn; LPC_GPIOINT->IO0IntEnR = 1u << 15; LPC_GPIOINT->IO0IntEnF = 0; md(0, 15, PUP); wait(300);
  lh("E5", "rising with the interrupt off in the NVIC: IO0IntStatR, IntStatus", (LPC_GPIOINT->IO0IntStatR & (1u << 15)) | LPC_GPIOINT->IntStatus);
  LPC_GPIOINT->IO0IntClr = 1u << 15;
  lh("E6", "after IO0IntClr: IO0IntStatR, IntStatus", (LPC_GPIOINT->IO0IntStatR & (1u << 15)) | LPC_GPIOINT->IntStatus);
  LPC_GPIOINT->IO0IntEnR = 0; md(0, 15, PDN); wait(300);
  LPC_GPIOINT->IO0IntEnR = 1u << 15; md(0, 15, PUP); wait(300);
  lh("E7", "enabled, edge while enabled: IO0IntStatR (bit 15)", LPC_GPIOINT->IO0IntStatR & (1u << 15)); LPC_GPIOINT->IO0IntClr = 1u << 15;
  LPC_GPIOINT->IO0IntEnR = 0; md(0, 15, PDN); wait(300); LPC_GPIOINT->IO0IntEnR = 1u << 15; wait(50);
  lh("E8", "edge that came while disabled, then enabled: IO0IntStatR (bit 15)", LPC_GPIOINT->IO0IntStatR & (1u << 15));
  LPC_GPIOINT->IO0IntEnR = 0; LPC_GPIOINT->IO0IntClr = 0xFFFFFFFF;
  set(0, 17, 0); dir(0, 17, 1); LPC_GPIOINT->IO0IntEnR = 1u << 17; wait(100); set(0, 17, 1); wait(100);
  lh("E9", "P0.17 as an output set high, IO0IntEnR: IO0IntStatR (bit 17)", LPC_GPIOINT->IO0IntStatR & (1u << 17));
  LPC_GPIOINT->IO0IntEnR = 0; LPC_GPIOINT->IO0IntClr = 0xFFFFFFFF; set(0, 17, 0); dir(0, 17, 0); md(0, 17, NONE);
  NVIC_EnableIRQ(EINT3_IRQn);
  fn(2, 12, 0); md(2, 12, PUP); dir(2, 12, 0); wait(300); LPC_GPIOINT->IO2IntClr = 0xFFFFFFFF; LPC_GPIOINT->IO2IntEnF = 1u << 12; g_n = 0;
  md(2, 12, PDN); wait(300); md(2, 12, PUP); wait(300); md(2, 12, PDN); wait(300);
  ld("E10", "P2.12 falling (port 2, IO2IntEnF), 2 falls: interrupts", g_n);
  LPC_GPIOINT->IO2IntEnF = 0; md(2, 12, NONE); NVIC->ICER[0] = 1u << EINT3_IRQn;
  /* EINT1 (P2.11), EINT2 (P2.12), EINT3 (P2.13), function 1 */
  md(2, 11, PDN); md(2, 12, PUP); md(2, 13, PUP); fn(2, 11, 1); fn(2, 12, 1); fn(2, 13, 1); wait(300);
  LPC_SC->EXTMODE = 2 | 4; LPC_SC->EXTPOLAR = 2; LPC_SC->EXTINT = 0xF; NVIC_EnableIRQ(EINT1_IRQn); NVIC_EnableIRQ(EINT2_IRQn); e1_n = e2_n = 0;
  t = cyc(); md(2, 11, PUP); { uint32_t g = GUARD; while (!e1_n && --g) { } } a = (t - e1_t) & 0xFFFFFF; wait(300);
  ld("E11", "EINT1 rising edge (P2.11 pull-down to pull-up): interrupts", e1_n); ld("E12", "PINMODE write to the handler [cycles] [note]", a);
  md(2, 12, PDN); wait(300); md(2, 12, PUP); wait(300);
  ld("E13", "EINT2 falling edge (EXTPOLAR 0): interrupts for one pulse", e2_n);
  NVIC->ICER[0] = (1u << EINT1_IRQn) | (1u << EINT2_IRQn);
  md(2, 11, PDN); wait(300); LPC_SC->EXTINT = 2; wait(50); a = LPC_SC->EXTINT & 2; md(2, 11, PUP); wait(300); b = LPC_SC->EXTINT & 2;
  lh("E14", "EINT1 edge mode, NVIC off: EXTINT bit 1 after a clear, after a rising edge", (a << 4) | b); LPC_SC->EXTINT = 2;
  LPC_SC->EXTMODE = 6; LPC_SC->EXTPOLAR = 2; LPC_SC->EXTINT = 0xF; e3_n = 0; md(2, 13, PDN); wait(100); NVIC_EnableIRQ(EINT3_IRQn);
  wait(20000); NVIC->ICER[0] = 1u << EINT3_IRQn;
  ld("E15", "EINT3 level mode, active low, pin held low: handler runs again and again (stops at 50)", e3_n);
  LPC_SC->EXTINT = 8; lh("E16", "EXTINT bit 3 right after a clear, the pin still low", LPC_SC->EXTINT & 8);
  md(2, 13, PUP); wait(300); LPC_SC->EXTINT = 8; lh("E17", "pin high, clear: EXTINT bit 3", LPC_SC->EXTINT & 8);
  LPC_SC->EXTMODE = 0; LPC_SC->EXTPOLAR = 0; LPC_SC->EXTINT = 0xF; fn(2, 11, 0); fn(2, 12, 0); fn(2, 13, 0); md(2, 11, NONE); md(2, 12, NONE); md(2, 13, NONE);

  /* ---- S: SSP1 ---- */
  { LPC_SSP_TypeDef *s = LPC_SSP1;
    s->CR1 = 0; s->CPSR = 2; s->CR0 = 7; s->CR1 = 1 | 2; while (s->SR & 4) (void)s->DR;   /* loop-back, 8 bits, 2 MHz */
    s->DR = 0xA5; waitb(&s->SR, 4); a = s->DR; s->DR = 0x3C; waitb(&s->SR, 4); b = s->DR;
    lh("S1", "SSP1 loop-back (LBM) 8 bits: A5, 3C read back", (a << 8) | b);
    t = cyc(); s->DR = 0x55; waitb(&s->SR, 4); t = elapsed(t); (void)s->DR; ld("S2", "one frame at CPSR 2: DR write to RNE [cycles]", t);
    s->CR1 = 0; s->CPSR = 8; s->CR0 = 7 | (3u << 8); s->CR1 = 3; while (s->SR & 4) (void)s->DR;
    t = cyc(); s->DR = 0x55; waitb(&s->SR, 4); t = elapsed(t); (void)s->DR; ld("S3", "one frame at CPSR 8, SCR 3 (125 kHz) [cycles]", t);
    s->CR1 = 0; s->CPSR = 2; s->CR0 = 15 | (3u << 6); s->CR1 = 3; while (s->SR & 4) (void)s->DR;
    s->DR = 0xBEEF; waitb(&s->SR, 4); lh("S4", "16 bits, CPOL 1 CPHA 1: read back", s->DR);
    s->CR1 = 0; s->CR0 = 7; s->CR1 = 3; while (s->SR & 4) (void)s->DR;
    for (int i = 0; i < 8; i++) s->DR = 0x10 + i;
    lh("S5", "8 frames written at once: SR right after (TFE, TNF, RNE, RFF, BSY)", s->SR);
    t = cyc(); { uint32_t g = GUARD; while ((s->SR & 0x10) && --g) { } } t = elapsed(t); wait(50);
    v = 0; for (int i = 0; i < 8; i++) v += (s->DR & 0xFF) == (uint32_t)(0x10 + i);
    lh("S6", "SR when done", s->SR); ld("S7", "frames read back in order (of 8)", v); ld("S8", "8 frames: until not BSY [cycles]", t);
    for (int i = 0; i < 10; i++) { s->DR = 0x20 + i; uint32_t g = GUARD; while ((s->SR & 0x10) && --g) { } }
    lh("S9", "10 frames, none read: RIS (RORRIS, RTRIS, RXRIS, TXRIS)", s->RIS & 0xF);
    v = 0; while ((s->SR & 4) && v < 20) { a = s->DR; v++; } lh("S10", "frames kept in the FIFO, the last one", (v << 8) | (a & 0xFF));
    s->ICR = 1; lh("S11", "RIS after ICR = 1 (RORIC)", s->RIS & 0xF);
    s->DR = 0x77; waitb(&s->SR, 4); wait(2000); lh("S12", "one frame left unread for 2000 cycles: RIS (RTRIS = time-out)", s->RIS & 0xF);
    (void)s->DR; s->ICR = 3;
    ssp_n = 0; s->IMSC = 2 | 4; NVIC_EnableIRQ(SSP1_IRQn); s->DR = 0x12; s->DR = 0x34; wait(3000); NVIC->ICER[0] = 1u << SSP1_IRQn; s->IMSC = 0;
    ld("S13", "2 frames with the RX / time-out interrupt on: handler runs", ssp_n);
    s->CR1 = 0; s->CR0 = 7; s->CPSR = 8;
    fn(0, 7, 2); fn(0, 8, 2); fn(0, 9, 2); md(0, 8, PUP); s->CR1 = 2; while (s->SR & 4) (void)s->DR;
    s->DR = 0x00; waitb(&s->SR, 4); a = s->DR; md(0, 8, PDN); wait(300); s->DR = 0x00; waitb(&s->SR, 4); b = s->DR;
    lh("S14", "SSP1 master (no loop-back), MISO1 P0.8 pulled up then down: bytes read", (a << 8) | b);
    s->CR1 = 0; fn(0, 7, 0); fn(0, 8, 0); fn(0, 9, 0); md(0, 8, NONE); }

  /* ---- I: I2C1 on P0.19 / P0.20 (function 3), internal pull-ups, open drain, nobody at 0x50 ---- */
  { LPC_I2C_TypeDef *m = LPC_I2C1;
    md(0, 19, PUP); md(0, 20, PUP); od(0, 19, 1); od(0, 20, 1); fn(0, 19, 3); fn(0, 20, 3); wait(200);
    m->I2CONCLR = 0x6C; m->I2SCLH = 20; m->I2SCLL = 20; m->I2CONSET = 0x40;   /* 100 kHz at PCLK 4 MHz */
    t = cyc(); m->I2CONSET = 0x20; waitb(&m->I2CONSET, 8); a = elapsed(t); v = m->I2STAT;
    lh("I1", "I2C1 START: status", v); ld("I2", "START to SI [cycles] [note]", a);
    m->I2DAT = 0xA0; t = cyc(); m->I2CONCLR = 0x28; waitb(&m->I2CONSET, 8); a = elapsed(t); v = m->I2STAT;
    lh("I3", "address 0x50 write, nobody there: status (0x20 = NACK)", v); ld("I4", "address byte to SI [cycles] [note]", a);
    m->I2CONSET = 0x10; m->I2CONCLR = 8; t = cyc(); { uint32_t g = GUARD; while ((m->I2CONSET & 0x10) && --g) { } } a = elapsed(t);
    lh("I5", "after STOP: I2CONSET, status", (m->I2CONSET << 8) | m->I2STAT); ld("I6", "STOP done after [cycles] [note]", a);
    m->I2CONCLR = 0x6C; fn(0, 19, 0); fn(0, 20, 0); od(0, 19, 0); od(0, 20, 0); md(0, 19, NONE); md(0, 20, NONE); }

  /* ---- U: UART3 on P4.28 (TXD3) / P4.29 (RXD3), function 3 ---- */
  { LPC_UART_TypeDef *u = (LPC_UART_TypeDef *)LPC_UART3;
    md(4, 29, PUP); fn(4, 28, 3); fn(4, 29, 3); wait(200);
    u->LCR = 0x83; u->DLL = 26; u->DLM = 0; u->FDR = 0x10; u->LCR = 3; u->FCR = 7; wait(5000); while (u->LSR & 1) (void)u->RBR;
    { uint32_t g = GUARD; while (!(u->LSR & LSR_TEMT_) && --g) { } } t = cyc(); u->THR = 0x55; { uint32_t g = GUARD; while (!(u->LSR & LSR_TEMT_) && --g) { } } t = elapsed(t);
    ld("U1", "UART3 9600 (DLL 26): one byte, THR write to TEMT [cycles]", t);
    t = cyc(); for (int i = 0; i < 4; i++) u->THR = 0x30 + i; { uint32_t g = GUARD; while (!(u->LSR & LSR_TEMT_) && --g) { } } t = elapsed(t);
    ld("U2", "4 bytes into the FIFO at once, to TEMT [cycles]", t);
    lh("U3", "LSR with RXD3 idle (pulled up)", u->LSR);
    md(4, 29, PDN); wait(10000); v = u->LSR; a = u->RBR; b = u->LSR;
    lh("U4", "RXD3 pulled down for 2.5 frames (break): LSR, RBR, LSR after", (v << 16) | (a << 8) | b);
    md(4, 29, PUP); wait(5000); while (u->LSR & 1) (void)u->RBR; (void)u->LSR;
    /* a start bit and 8 zero bits made by the pull-down (9 bit times = 3750 cycles), then the pull-up gives the stop bit */
    md(4, 29, PDN); wait(3750); md(4, 29, PUP); wait(3000); v = u->LSR; a = u->RBR;
    lh("U5", "RXD3 low for 9 bit times then high: LSR, RBR (0x00 with no error = a byte)", (v << 8) | a);
    u->LCR = 0; fn(4, 28, 0); fn(4, 29, 0); md(4, 29, NONE); }

  /* ---- M: MPU (Cortex-M3) ---- */
  SCB->SHCSR |= (1u << 16) | (1u << 17) | (1u << 18);
  lh("M1", "MPU TYPE", MPU_TYPE);
  region(0, 0x10000000, (3u << 24) | (14u << 1) | 1);                             /* local SRAM 32 KB, full access */
  region(1, 0x00000000, (3u << 24) | (18u << 1) | 1);                             /* flash 512 KB, full access */
  region(2, 0x2007C000, (0u << 24) | (4u << 1) | 1);                              /* 32 bytes of AHB SRAM: no access */
  region(3, 0x2007C100, (1u << 28) | (3u << 24) | (4u << 1) | 1);                /* 32 bytes: read / write, execute never */
  region(4, 0x2007C200, (1u << 24) | (4u << 1) | 1);                              /* 32 bytes: privileged only */
  region(5, 0x40000000, (3u << 24) | (28u << 1) | 1);                             /* peripherals 512 MB, full access (UART0 for unprivileged code) */
  MPU_CTRL = 5; __asm volatile("dsb\n isb");
  f_clear(2); v = ld16(0x2007C000);
  lh("M2", "load from a no-access region: CFSR", f_cfsr); lh("M3", "MMFAR", f_mmfar); ld("M4", "handler (2 = MemManage)", f_id);
  *(volatile uint16_t *)0x2007C100 = 0x4770; __asm volatile("dsb\n isb");
  f_clear(0xFFFF); bx_to(0x2007C101);
  lh("M5", "call into an execute-never region: CFSR", f_cfsr);
  f_clear(2); __asm volatile("movs r0, #1\n msr control, r0\n isb" ::: "r0"); v = ld16(0x2007C200); __asm volatile("svc #7");
  lh("M6", "unprivileged load from a privileged region: CFSR", f_cfsr); lh("M7", "MMFAR", f_mmfar);
  ld("M8", "SVC number seen by the handler", svc_num); { uint32_t c; __asm volatile("mrs %0, control" : "=r"(c)); ld("M9", "CONTROL after the SVC", c & 3); }
  MPU_CTRL = 0; __asm volatile("dsb\n isb");
  f_clear(0xFFFF); bx_to(0x40000001);
  lh("M10", "call to 0x40000000 (execute-never by the memory map): CFSR", f_cfsr); ld("M11", "handler", f_id);
  f_clear(0xFFFF); bx_to(0x2007C101);
  lh("M12", "call into AHB SRAM 0x2007C100, MPU off: CFSR (0 = it ran)", f_cfsr);
  f_clear(0); (void)v;

  puts_("END\r\n"); uart0_idle();
  for (;;) { }
}
