/* PinForge <-> real LPC1768 validation firmware, part 3 (27 Dec 2026): code timing, flash wait states and the chip at 100 MHz.
   Prints one line per measurement on UART0 (P0.2 TXD0) at 9600 8N1 and ends with "END". Nothing needs wiring.
   Starts on the internal 4 MHz RC oscillator, then runs PLL0 from it (M = 50, N = 1: Fcco 400 MHz, CCLKCFG = 3: CCLK 100 MHz).
   All counts are CPU cycles from SysTick, so they do not depend on the exact RC frequency. Lines N100-N802.
   Build and simulate: node tests/hw-validation/run-sim.js hw_validate3.c
   Compare: node tests/hw-validation/compare.js board_output.txt tests/hw-validation/expected_sim3.txt

   Code blocks (each timed by two SysTick reads; block 0 is the two reads alone):
     1 = 256 16-bit ALU instructions in a row, 2 = 128 32-bit ALU instructions, 3 = a 2-instruction loop run 100 times,
     4 = 64 word loads from a table in flash (in order), 5 = 32 loads from flash 16 bytes apart (a new flash line each),
     6 = 32 taken branches, each to the next 16-byte flash line.
   N1sb   code in flash, block b. s = 0..5: FLASHTIM = s at 4 MHz. s = 6, 7: FLASHTIM = 4, 5 at 100 MHz.
   N2xb   the same blocks 0-3 run from the local SRAM (0x10000000): x = 0 at 4 MHz, x = 1 at 100 MHz.
   N3xb   data accesses, code in flash: x = 0: 4 MHz FLASHTIM 0, x = 1: 4 MHz FLASHTIM 3 (the reset value), x = 2: 100 MHz FLASHTIM 4.
          b: 0 = the reads alone, 1 = 16 loads from SRAM, 2 = 16 stores, 3 = 8 load + store pairs, 4 = 16 loads where each needs the
          one before (pointer chase), 5 = 4 LDM of 4 words, 6 = 4 STM of 4 words, 7 = 16 loads from AHB SRAM (0x2007C000),
          8 = 16 loads of FIO0PIN (GPIO), 9 = 16 loads of Timer0 TC (APB, PCLK = CCLK / 4).
   N4xx   interrupt latency: cycles from the SysTick read just before the NVIC pending write to the first SysTick read in the handler.
   N5xx   at 100 MHz: 16 reads of Timer0 TC at PCLK = CCLK, CCLK/2, CCLK/4, CCLK/8 (part 2 measured these at 4 MHz).
   N6xx   GPDMA memory to memory, 64 words: cycles from the enable to the terminal count flag (single transfers, bursts of 4).
   N7xx   PLL0 with M = 50: when PLOCK first reads 1, and whether it reads 0 again within 3000 cycles (four starts).
   N80x   state after switching to 100 MHz. */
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
static void feed(void) { LPC_SC->PLL0FEED = 0xAA; LPC_SC->PLL0FEED = 0x55; }
static void wait(uint32_t n) { uint32_t t0 = cyc(); while (elapsed(t0) < n) { } }
static void uart0_idle(void) { uint32_t g = 4000000; while (!(LPC_UART0->LSR & LSR_TEMT_) && --g) { } }
static void ftim(uint32_t t) { LPC_SC->FLASHCFG = (t << 12) | 0x03A; }
#define GUARD 4000000u

/* UART0 at 9600: PCLK_UART0 = CCLK / 4 (reset value). 4 MHz: 1 MHz / (16 x 6 x 13/12) = 9615. 100 MHz: 25 MHz / (16 x 163) = 9586. */
static void uart0_init(uint32_t dll, uint32_t fdr) {
  LPC_PINCON->PINSEL0 = (LPC_PINCON->PINSEL0 & ~((3u << 4) | (3u << 6))) | (1u << 4) | (1u << 6);
  LPC_UART0->LCR = 0x80 | 3; LPC_UART0->DLL = dll; LPC_UART0->DLM = 0; LPC_UART0->FDR = fdr; LPC_UART0->LCR = 3; LPC_UART0->FCR = 7;
}

/* ---- timed code blocks: naked functions, so the compiler adds nothing between the two SysTick reads ---- */
const uint32_t ftab[256] __attribute__((aligned(16), used)) = { 1, 2, 3, 4 };
volatile uint32_t sram_buf[64] __attribute__((aligned(16)));
volatile uint32_t chase;   /* holds its own address */
volatile uint32_t isr_t;

#define TIMED(name, attr, pre, body) \
  __attribute__((naked, noinline, aligned(16) attr)) static uint32_t name(void) { __asm volatile( \
    "push {r4-r7, lr}\n ldr r0, =0xE000E018\n" pre "\n .balign 16\n ldr r1, [r0]\n" body "\n ldr r2, [r0]\n" \
    "subs r0, r1, r2\n lsls r0, r0, #8\n lsrs r0, r0, #8\n pop {r4-r7, pc}\n .ltorg\n"); }
#define B_EMPTY ""
#define B_ALU16 ".rept 256\n adds r3, #1\n .endr"
#define B_ALU32 ".rept 128\n add.w r3, r3, #1\n .endr"
#define B_LOOP  "1: subs r3, #1\n bne 1b"
#define P_LOOP  "movs r3, #100"
#define B_FSEQ  ".set _o, 0\n .rept 64\n ldr.w r3, [r4, #_o]\n .set _o, _o + 4\n .endr"
#define B_FSTR  ".set _o, 0\n .rept 32\n ldr.w r3, [r4, #_o]\n .set _o, _o + 16\n .endr"
#define P_FTAB  "ldr r4, =ftab"
#define B_BR    ".rept 32\n b 2f\n .balign 16\n 2:\n .endr"
#define NONE
#define RAM , section(".data.ramcode"), long_call

TIMED(fb0, NONE, "", B_EMPTY)
TIMED(fb1, NONE, "", B_ALU16)
TIMED(fb2, NONE, "", B_ALU32)
TIMED(fb3, NONE, P_LOOP, B_LOOP)
TIMED(fb4, NONE, P_FTAB, B_FSEQ)
TIMED(fb5, NONE, P_FTAB, B_FSTR)
TIMED(fb6, NONE, "", B_BR)
TIMED(rb0, RAM, "", B_EMPTY)
TIMED(rb1, RAM, "", B_ALU16)
TIMED(rb2, RAM, "", B_ALU32)
TIMED(rb3, RAM, P_LOOP, B_LOOP)

#define P_SRAM  "ldr r4, =sram_buf"
TIMED(db0, NONE, "", B_EMPTY)
TIMED(db1, NONE, P_SRAM, ".set _o, 0\n .rept 16\n ldr r3, [r4, #_o]\n .set _o, _o + 4\n .endr")
TIMED(db2, NONE, P_SRAM, ".set _o, 0\n .rept 16\n str r3, [r4, #_o]\n .set _o, _o + 4\n .endr")
TIMED(db3, NONE, P_SRAM, ".set _o, 0\n .rept 8\n ldr r3, [r4, #_o]\n str r3, [r4, #_o + 4]\n .set _o, _o + 8\n .endr")
TIMED(db4, NONE, "ldr r4, =chase", ".rept 16\n ldr r4, [r4]\n .endr")
TIMED(db5, NONE, P_SRAM, ".rept 4\n ldm.w r4, {r3, r5, r6, r7}\n .endr")
TIMED(db6, NONE, P_SRAM, ".rept 4\n stm.w r4, {r3, r5, r6, r7}\n .endr")
TIMED(db7, NONE, "ldr r4, =0x2007C000", ".rept 16\n ldr r3, [r4]\n .endr")
TIMED(db8, NONE, "ldr r4, =0x2009C014", ".rept 16\n ldr r3, [r4]\n .endr")
TIMED(db9, NONE, "ldr r4, =0x40004008", ".rept 16\n ldr r3, [r4]\n .endr")

/* interrupt latency: I2S interrupt (IRQ 27, nothing else uses it) set pending through NVIC ISPR0; the handler's first act is a SysTick read */
__attribute__((naked, noinline, aligned(16))) static uint32_t irq_t0(void) { __asm volatile(
  "push {r4-r7, lr}\n ldr r0, =0xE000E018\n ldr r4, =0xE000E200\n movs r5, #1\n lsls r5, r5, #27\n .balign 16\n"
  "ldr r1, [r0]\n str r5, [r4]\n .rept 24\n nop\n .endr\n mov r0, r1\n pop {r4-r7, pc}\n .ltorg\n"); }
__attribute__((naked)) void I2S_IRQHandler(void) { __asm volatile(
  "ldr r0, =0xE000E018\n ldr r1, [r0]\n ldr r0, =isr_t\n str r1, [r0]\n ldr r0, =0xE000E280\n movs r1, #1\n lsls r1, r1, #27\n str r1, [r0]\n bx lr\n .ltorg\n"); }
static uint32_t irq_latency(void) {
  NVIC->ICPR[0] = 1u << 27; NVIC->ISER[0] = 1u << 27; isr_t = 0;
  uint32_t t0 = irq_t0(); uint32_t t = (t0 - isr_t) & 0xFFFFFF;
  NVIC->ICER[0] = 1u << 27; return t;
}

typedef uint32_t (*blk_fn)(void);
static const blk_fn fbs[7] = { fb0, fb1, fb2, fb3, fb4, fb5, fb6 }, rbs[4] = { rb0, rb1, rb2, rb3 };
static const blk_fn dbs[10] = { db0, db1, db2, db3, db4, db5, db6, db7, db8, db9 };
static const char *fbn[7] = { "two SysTick reads alone", "256 16-bit ALU instructions", "128 32-bit ALU instructions", "a 2-instruction loop, 100 times",
  "64 word loads from flash, in order", "32 loads from flash 16 bytes apart", "32 taken branches to the next 16-byte line" };
static const char *dbn[10] = { "two SysTick reads alone", "16 loads from SRAM", "16 stores to SRAM", "8 load + store pairs, SRAM", "16 dependent loads (pointer chase)",
  "4 LDM of 4 words", "4 STM of 4 words", "16 loads from AHB SRAM 0x2007C000", "16 loads of FIO0PIN", "16 loads of Timer0 TC (PCLK = CCLK/4)" };

static void id3(char *b, uint32_t a, uint32_t x, uint32_t y) { b[0] = 'N'; b[1] = '0' + a; b[2] = '0' + x; b[3] = '0' + y; b[4] = 0; }
static void run_flash(uint32_t s) {   /* N1sb */
  char id[5]; for (uint32_t b = 0; b < 7; b++) { (void)fbs[b](); uint32_t v = fbs[b](); id3(id, 1, s, b); ld(id, fbn[b], v); }
}
static void run_ram(uint32_t x) {   /* N2xb */
  char id[5]; for (uint32_t b = 0; b < 4; b++) { (void)rbs[b](); uint32_t v = rbs[b](); id3(id, 2, x, b); ld(id, fbn[b], v); }
}
static void run_data(uint32_t x) {   /* N3xb */
  char id[5]; chase = (uint32_t)&chase; *(volatile uint32_t *)0x2007C000 = 0;
  for (uint32_t b = 0; b < 10; b++) { (void)dbs[b](); uint32_t v = dbs[b](); id3(id, 3, x, b); ld(id, dbn[b], v); }
}

/* ---- N5xx: 16 reads of Timer0 TC at four PCLK dividers (PCLKSEL0 bits 3:2: 1 = /1, 2 = /2, 0 = /4, 3 = /8) ---- */
static void run_apb(void) {
  static const uint32_t sel[4] = { 1, 2, 0, 3 };
  static const char *nm[4] = { "16 loads of Timer0 TC, PCLK = CCLK", "the same, PCLK = CCLK/2", "the same, PCLK = CCLK/4", "the same, PCLK = CCLK/8" };
  char id[5];
  for (uint32_t k = 0; k < 4; k++) {
    LPC_SC->PCLKSEL0 = (LPC_SC->PCLKSEL0 & ~(3u << 2)) | (sel[k] << 2); LPC_TIM0->TCR = 1;
    (void)db9(); uint32_t v = db9(); id3(id, 5, 0, k + 1); ld(id, nm[k], v);
  }
  LPC_TIM0->TCR = 0; LPC_SC->PCLKSEL0 &= ~(3u << 2);
}

/* ---- N6xx: GPDMA channel 0, 64 words SRAM to SRAM ---- */
static volatile uint32_t dsrc[64], ddst[64];
static uint32_t dma_run(uint32_t burst) {
  LPC_GPDMA->DMACIntTCClear = 1; LPC_GPDMA->DMACIntErrClr = 1;
  LPC_GPDMACH0->DMACCSrcAddr = (uint32_t)dsrc; LPC_GPDMACH0->DMACCDestAddr = (uint32_t)ddst; LPC_GPDMACH0->DMACCLLI = 0;
  LPC_GPDMACH0->DMACCControl = DMA_CTRL_SIZE(64) | DMA_CTRL_SBSIZE(burst) | DMA_CTRL_DBSIZE(burst) | DMA_CTRL_SWIDTH(2) | DMA_CTRL_DWIDTH(2) | DMA_CTRL_SI | DMA_CTRL_DI | DMA_CTRL_I;
  uint32_t t0 = cyc(); LPC_GPDMACH0->DMACCConfig = DMA_CFG_E | DMA_CFG_FLOW(DMA_FLOW_M2M);
  uint32_t g = GUARD; while (!(LPC_GPDMA->DMACRawIntTCStat & 1) && --g) { } uint32_t t = elapsed(t0);
  LPC_GPDMA->DMACIntTCClear = 1; return t;
}
static void run_dma(uint32_t x) {
  LPC_SC->PCONP |= 1u << 29; LPC_GPDMA->DMACConfig = 1;
  for (int i = 0; i < 64; i++) dsrc[i] = 0x1000 + i;
  char id[5];
  id3(id, 6, x, 0); ld(id, "GPDMA 64 words SRAM to SRAM, single transfers: cycles to the TC flag", dma_run(0));
  id3(id, 6, x, 1); ld(id, "  the same, bursts of 4", dma_run(1));
}

static void run_irq(uint32_t a, uint32_t b, const char *nm) { char id[5]; (void)irq_latency(); id3(id, 4, a, b); ld(id, nm, irq_latency()); }

/* ---- N7xx: PLL0 from the RC, M = 50, N = 1 (PLL0CFG = 49), not connected ---- */
static uint32_t pll_start(uint32_t *dip) {
  LPC_SC->PLL0CON = 0; feed(); wait(20000);
  LPC_SC->CLKSRCSEL = 0; LPC_SC->PLL0CFG = 49; feed(); LPC_SC->PLL0CON = 1; uint32_t t0 = cyc(); feed();
  uint32_t a = 0, b = 0, prev = 0;
  while (1) { uint32_t now = (LPC_SC->PLL0STAT >> 26) & 1, t = elapsed(t0); if (t > 3000) break;
    if (now && !prev && !a) a = t;
    if (!now && prev && !b) b = t;
    prev = now; }
  *dip = b; return a;
}

int main(void) {
  SysTick->LOAD = 0xFFFFFF; SysTick->CTRL = 5;
  uart0_init(6, (12u << 4) | 1);
  puts_("\r\nPINFORGE-LPC1768-VALIDATION 3\r\n");
  puts_("4 MHz (internal RC):\r\n");
  for (uint32_t s = 0; s < 6; s++) { ftim(s); run_flash(s); }
  ftim(3); run_ram(0);
  ftim(0); run_data(0);
  ftim(3); run_data(1);
  ftim(0); run_irq(0, 0, "interrupt latency, FLASHTIM 0 [cycles]");
  ftim(3); run_irq(0, 1, "interrupt latency, FLASHTIM 3 [cycles]");
  ftim(5); run_irq(0, 2, "interrupt latency, FLASHTIM 5 [cycles]");
  ftim(3); run_dma(0);

  static const char *pa[4] = { "N701", "N702", "N703", "N704" }, *pb[4] = { "N711", "N712", "N713", "N714" };
  uint32_t lk[4], dp[4];
  for (int k = 0; k < 4; k++) lk[k] = pll_start(&dp[k]);
  for (int k = 0; k < 4; k++) { ld(pa[k], "PLL0 M = 50 start: PLOCK first reads 1 [cycles after enable]", lk[k]); ld(pb[k], "  PLOCK reads 0 again [cycles, 0 = never in 3000]", dp[k]); }

  /* switch to 100 MHz: FLASHTIM 4 first, PLL0 off, source RC, M = 50, enable, wait for the lock, CCLKCFG = 3, connect */
  puts_("switching to 100 MHz\r\n"); uart0_idle();
  ftim(4);
  LPC_SC->PLL0CON = 0; feed(); LPC_SC->CLKSRCSEL = 0; LPC_SC->PLL0CFG = 49; feed(); LPC_SC->PLL0CON = 1; feed();
  uint32_t g = GUARD; while (!(LPC_SC->PLL0STAT & (1u << 26)) && --g) { }
  if (!g) { ld("N800", "PLL0 did not lock; PLL0STAT", LPC_SC->PLL0STAT); puts_("END\r\n"); uart0_idle(); for (;;) { } }
  wait(400);   /* past the PLOCK dip (part 2: 21-34 us after the lock) */
  LPC_SC->CCLKCFG = 3; LPC_SC->PLL0CON = 3; feed();
  g = GUARD; while ((LPC_SC->PLL0STAT & (3u << 24)) != (3u << 24) && --g) { }
  uart0_init(163, 0x10);
  wait(1000000);   /* 10 ms: the terminal sees a clean line start */
  puts_("\r\n100 MHz:\r\n");
  lh("N800", "PLL0STAT after the switch (0x07000031 = M 50, N 1, enabled, connected, locked)", LPC_SC->PLL0STAT);
  lh("N801", "CCLKCFG", LPC_SC->CCLKCFG);
  lh("N802", "FLASHCFG", LPC_SC->FLASHCFG);
  run_flash(6);
  ftim(5); run_flash(7);
  ftim(4); run_ram(1);
  run_data(2);
  run_irq(1, 0, "100 MHz: interrupt latency, FLASHTIM 4 [cycles]");
  ftim(5); run_irq(1, 1, "100 MHz: interrupt latency, FLASHTIM 5 [cycles]");
  ftim(4); run_apb();
  run_dma(1);
  puts_("END\r\n"); uart0_idle();
  for (;;) { }
}
