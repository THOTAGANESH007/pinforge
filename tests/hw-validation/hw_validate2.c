/* PinForge <-> real LPC1768 validation firmware, part 2 (26 Dec 2026): follow-up questions from the first board run (board10.txt).
   Prints one line per measurement on UART0 (P0.2 TXD0) at 9600 8N1 and ends with "END". Nothing needs wiring.
   Runs from the internal 4 MHz RC oscillator; cycle counts come from SysTick (CPU clock), so they do not depend on the exact RC frequency.
   Lines M1-M99 (the first firmware uses other letters). Build and simulate: node tests/hw-validation/run-sim.js hw_validate2.c
   Compare: node tests/hw-validation/compare.js board_output.txt tests/hw-validation/expected_sim2.txt

   M1-M25   bus timing: are reads of SSP registers slower than reads of other APB registers (Timer0) and of GPIO, and does the extra time scale
            with the peripheral clock (PCLK = CCLK, CCLK/2, CCLK/4)? The model says: SSP reads cost 5 PCLK more, a DR write reaches the SSP 7 PCLK later.
   M31-M36  watchdog: the delay between a feed and the first count, at three watchdog clocks (the model: 6 counts).
   M39-M41  WDTOF after a software reset (NVIC_SystemReset), which lesson 13.4 relies on. Done last: the board restarts and prints M40, M41, END.
   M51-M80  PLL0 lock bit: ten starts, when PLOCK first reads 1, whether and when it reads 0 again, and for how long.
   M81-M88  UART2 TX DMA: how many bytes go into a UART whose FIFO does not drain, with and without FCR bit 3, for three transfer sizes.
   M90-M93  UART2: LSR right after one THR write and the cycles until THRE, FIFOs on and off.
   M95-M97  DAC time-out counter: the first request after enabling it, and the period.
   M98-M99  RIT period over 10 periods, two compare values. */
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
static void wfeed(void) { LPC_WDT->WDFEED = 0xAA; LPC_WDT->WDFEED = 0x55; }
static void wait(uint32_t n) { uint32_t t0 = cyc(); while (elapsed(t0) < n) { } }
static void uart0_idle(void) { uint32_t g = 4000000; while (!(LPC_UART0->LSR & LSR_TEMT_) && --g) { } }
#define GUARD 4000000u
#define MARK ((volatile uint32_t *)0x20083F10u)   /* AHB SRAM bank 1: kept through a system reset (first run, B34) */
#define MARK_SYS 0x5EED0002u
void *memset(void *d, int c, unsigned n);
static void after_sys_reset(uint32_t rsid);
static void bus_tests(void);
static void wdt_tests(void);
static void pll_tests(void);
static void uart_dma_tests(void);
static void uart_thre_tests(void);
static void dac_tests(void);
static void rit_tests(void);
static void wdt_sysreset_test(void);

static void uart0_init(void) {
  LPC_PINCON->PINSEL0 = (LPC_PINCON->PINSEL0 & ~((3u << 4) | (3u << 6))) | (1u << 4) | (1u << 6);
  LPC_UART0->LCR = 0x80 | 3; LPC_UART0->DLL = 6; LPC_UART0->DLM = 0; LPC_UART0->FDR = (12u << 4) | 1; LPC_UART0->LCR = 3; LPC_UART0->FCR = 7;
}

int main(void) {
  uint32_t rsid = LPC_SC->RSID;
  SysTick->LOAD = 0xFFFFFF; SysTick->CTRL = 5;
  uart0_init();
  if (*MARK == MARK_SYS) after_sys_reset(rsid);   /* the second start, after M39: never returns */
  puts_("\r\nPINFORGE-LPC1768-VALIDATION 2\r\n");
  bus_tests();
  wdt_tests();
  pll_tests();
  uart_dma_tests();
  uart_thre_tests();
  dac_tests();
  rit_tests();
  wdt_sysreset_test();   /* restarts the chip */
  for (;;) { }
}

/* ---- M1-M25: 16 reads in a row, unrolled, so the loop does not count; then one SSP frame. PCLK of SSP0 and Timer0 = CCLK / div ---- */
#define R4(x) (void)(x); (void)(x); (void)(x); (void)(x)
#define R16(x) R4(x); R4(x); R4(x); R4(x)
static volatile uint32_t ram_word;
static void __attribute__((noinline)) bus_case(const char *ids[5], uint32_t sel) {
  LPC_SC->PCLKSEL1 = (LPC_SC->PCLKSEL1 & ~(3u << 10)) | (sel << 10);   /* SSP0 */
  LPC_SC->PCLKSEL0 = (LPC_SC->PCLKSEL0 & ~(3u << 2)) | (sel << 2);     /* TIMER0 */
  LPC_SSP0->CR1 = 0; LPC_SSP0->CR0 = 7; LPC_SSP0->CPSR = 2; LPC_SSP0->CR1 = 1 | 2;   /* loopback, 8 bit, SCK = PCLK / 2 */
  LPC_TIM0->TCR = 1;
  uint32_t t0, a, b, c, d, e;
  t0 = cyc(); R16(ram_word); d = elapsed(t0);
  t0 = cyc(); R16(LPC_SSP0->SR); a = elapsed(t0);
  t0 = cyc(); R16(LPC_TIM0->TC); b = elapsed(t0);
  t0 = cyc(); R16(LPC_GPIO0->FIOPIN); c = elapsed(t0);
  ld(ids[0], "16 reads of SSP0 SR in a row [cycles]", a);
  ld(ids[1], "16 reads of Timer0 TC in a row (another APB register) [cycles]", b);
  ld(ids[2], "16 reads of FIO0PIN in a row (GPIO, AHB) [cycles]", c);
  ld(ids[3], "16 reads of a RAM word in a row (baseline) [cycles]", d);
  { uint32_t g = 64; while ((LPC_SSP0->SR & 4) && --g) (void)LPC_SSP0->DR; }
  t0 = cyc(); LPC_SSP0->DR = 0x5A; { uint32_t g = GUARD; while (!(LPC_SSP0->SR & 4) && --g) { } } e = elapsed(t0);
  ld(ids[4], "from the DR write until RNE reads 1, one 8-bit frame at SCK = PCLK / 2 (loopback) [cycles]", e);
  (void)LPC_SSP0->DR; LPC_SSP0->CR1 = 0; LPC_TIM0->TCR = 0;
}
static void __attribute__((noinline)) bus_tests(void) {
  static const char *a[5] = { "M1", "M2", "M3", "M4", "M5" }, *b[5] = { "M11", "M12", "M13", "M14", "M15" }, *c[5] = { "M21", "M22", "M23", "M24", "M25" };
  LPC_SC->PCONP |= (1u << 21) | (1u << 1);   /* SSP0, TIMER0 */
  puts_("PCLK = CCLK:\r\n");   bus_case(a, 1);
  puts_("PCLK = CCLK/2:\r\n"); bus_case(b, 2);
  puts_("PCLK = CCLK/4:\r\n"); bus_case(c, 0);
}

/* ---- M31-M36: watchdog on its PCLK (WDCLKSEL = 1); WDTC = 1000; interrupt mode, not enabled in the NVIC ---- */
static uint32_t wdt_run(uint32_t sel) {
  LPC_SC->PCLKSEL0 = (LPC_SC->PCLKSEL0 & ~3u) | sel;
  LPC_WDT->WDCLKSEL = 1; LPC_WDT->WDTC = 1000; LPC_WDT->WDMOD = 1;   /* WDEN; writing 0 to WDTOF clears it */
  uint32_t t0 = cyc(); wfeed(); uint32_t g = GUARD; while (!(LPC_WDT->WDMOD & 4) && --g) { } uint32_t t = elapsed(t0);
  return t;
}
static void __attribute__((noinline)) wdt_tests(void) {
  ld("M31", "watchdog, WDCLK = CCLK: cycles from the feed to WDTOF (WDTC = 1000; model (1001 + 6) x 4 x 1 = 4028)", wdt_run(1));
  ld("M32", "watchdog, WDCLK = CCLK/2: the same (model (1001 + 6) x 4 x 2 = 8056)", wdt_run(2));
  ld("M33", "watchdog, WDCLK = CCLK/4: the same (model 16112)", wdt_run(0));
  /* WDTV right after the feed and a little later (WDCLK = CCLK/4: one count = 16 cycles) */
  LPC_SC->PCLKSEL0 &= ~3u; LPC_WDT->WDTC = 1000; LPC_WDT->WDMOD = 1; wfeed();
  uint32_t v0 = LPC_WDT->WDTV; wait(100); uint32_t v1 = LPC_WDT->WDTV; wait(200); uint32_t v2 = LPC_WDT->WDTV; wait(2000); uint32_t v3 = LPC_WDT->WDTV;
  ld("M34", "WDTV right after the feed", v0); ld("M35", "WDTV about 100 cycles later", v1); ld("M36", "WDTV about 300 cycles after the feed, then M36 + 2000 later (packed: first * 10000 + second)", v2 * 10000 + v3);
  { uint32_t g = GUARD; while (!(LPC_WDT->WDMOD & 4) && --g) { } }
}

/* ---- M51-M80: PLL0 from the internal RC (M = 35, Fcco 280 MHz), never connected (CCLKCFG = 0: the CPU stays at 4 MHz) ---- */
static void __attribute__((noinline)) pll_tests(void) {
  uint32_t lk[10], f1[10], r2[10];
  for (int k = 0; k < 10; k++) {
    LPC_SC->PLL0CON = 0; feed(); wait(k & 1 ? 2000 : 20000);
    LPC_SC->CLKSRCSEL = 0; LPC_SC->PLL0CFG = 34; feed(); LPC_SC->PLL0CON = 1; uint32_t t0 = cyc(); feed();
    uint32_t a = 0, b = 0, c = 0, prev = 0;
    while (1) { uint32_t now = (LPC_SC->PLL0STAT >> 26) & 1, t = elapsed(t0); if (t > 3000) break;
      if (now && !prev) { if (!a) a = t; else if (!c && b) c = t; } if (!now && prev && !b) b = t; prev = now; }
    lk[k] = a; f1[k] = b; r2[k] = c;
  }
  LPC_SC->PLL0CON = 0; feed();
  static const char *ia[10] = { "M51", "M52", "M53", "M54", "M55", "M56", "M57", "M58", "M59", "M60" };
  static const char *ib[10] = { "M61", "M62", "M63", "M64", "M65", "M66", "M67", "M68", "M69", "M70" };
  static const char *ic[10] = { "M71", "M72", "M73", "M74", "M75", "M76", "M77", "M78", "M79", "M80" };
  for (int k = 0; k < 10; k++) { ld(ia[k], "PLL start: PLOCK first reads 1 [cycles after enable]", lk[k]); ld(ib[k], "  PLOCK reads 0 again [cycles, 0 = never in 3000]", f1[k]); ld(ic[k], "  PLOCK 1 again [cycles, 0 = not seen]", r2[k]); }
}

/* ---- M81-M88: UART2 TX DMA, UART2 so slow (DLL = 255) that its FIFO does not drain while the DMA runs ---- */
static volatile uint8_t usrc[128];
static void __attribute__((noinline)) uart_dma_tests(void) {
  LPC_SC->PCONP |= (1u << 24) | (1u << 29); LPC_UART2->LCR = 0x83; LPC_UART2->DLL = 255; LPC_UART2->DLM = 0; LPC_UART2->LCR = 3;
  LPC_GPDMA->DMACConfig = 1; LPC_SC->DMAREQSEL = 0;
  for (int i = 0; i < 128; i++) usrc[i] = 0x30 + (i & 63);
  static const uint32_t n[4] = { 20, 40, 64, 40 }, f[4] = { 0x09, 0x09, 0x09, 0x01 };
  static const char *ida[4] = { "M81", "M83", "M85", "M87" }, *idb[4] = { "M82", "M84", "M86", "M88" };
  static const char *na[4] = { "UART2 TX DMA, FCR = 0x09 (DMA mode), 20 bytes asked: bytes the channel moved (TransferSize counted down)",
                               "the same, 40 bytes asked", "the same, 64 bytes asked", "FCR = 0x01 (no DMA mode bit), 40 bytes asked" };
  for (int k = 0; k < 4; k++) {
    LPC_UART2->FCR = 0x06; LPC_UART2->FCR = f[k]; wait(200);
    LPC_GPDMACH0->DMACCSrcAddr = (uint32_t)usrc; LPC_GPDMACH0->DMACCDestAddr = (uint32_t)&LPC_UART2->THR; LPC_GPDMACH0->DMACCLLI = 0;
    LPC_GPDMACH0->DMACCControl = DMA_CTRL_SIZE(n[k]) | DMA_CTRL_SI;
    LPC_GPDMACH0->DMACCConfig = DMA_CFG_E | DMA_CFG_DESTPER(DMA_REQ_UART2_TX) | DMA_CFG_FLOW(DMA_FLOW_M2P);
    wait(3000);
    uint32_t left = LPC_GPDMACH0->DMACCControl & 0xFFF, src = LPC_GPDMACH0->DMACCSrcAddr - (uint32_t)usrc, lvl = *(volatile uint32_t *)0x40098058;
    LPC_GPDMACH0->DMACCConfig = 0;
    ld(ida[k], na[k], n[k] - left);
    lh(idb[k], "  SrcAddr minus the start (low 16 bits) | UART2 FIFOLVL << 16", (src & 0xFFFF) | (lvl << 16));
  }
  LPC_UART2->FCR = 0x06; LPC_SC->PCONP &= ~(1u << 24);
}

/* ---- M90-M93: UART2 at DLL = 6 (about 9600 baud at PCLK = 1 MHz): LSR right after one write, and the cycles until THRE ---- */
static void __attribute__((noinline)) uart_thre_tests(void) {
  LPC_SC->PCONP |= (1u << 24); LPC_UART2->LCR = 0x83; LPC_UART2->DLL = 6; LPC_UART2->DLM = 0; LPC_UART2->LCR = 3;
  for (int k = 0; k < 2; k++) {
    LPC_UART2->FCR = k ? 0x00 : 0x07; { uint32_t g = GUARD; while (!(LPC_UART2->LSR & LSR_TEMT_) && --g) { } }
    uint32_t t0 = cyc(); LPC_UART2->THR = 0x55; uint32_t l = LPC_UART2->LSR; uint32_t g = GUARD; while (!(LPC_UART2->LSR & LSR_THRE) && --g) { } uint32_t t = elapsed(t0);
    lh(k ? "M92" : "M90", k ? "UART2, FIFOs off: LSR right after one THR write" : "UART2, FIFOs on: LSR right after one THR write", l);
    ld(k ? "M93" : "M91", "  cycles from the write until THRE reads 1", t);
    { uint32_t g2 = GUARD; while (!(LPC_UART2->LSR & LSR_TEMT_) && --g2) { } }
  }
  LPC_UART2->FCR = 0x06; LPC_SC->PCONP &= ~(1u << 24);
}

/* ---- M95-M97: DAC time-out counter (PCLK_DAC = CCLK/4): P0.26 must be AOUT first ---- */
static void __attribute__((noinline)) dac_tests(void) {
  LPC_PINCON->PINSEL1 = (LPC_PINCON->PINSEL1 & ~(3u << 20)) | (2u << 20); LPC_PINCON->PINMODE1 = (LPC_PINCON->PINMODE1 & ~(3u << 20)) | (2u << 20);
  LPC_DAC->DACCTRL = 0; LPC_DAC->DACR = 0; wait(5000);
  LPC_DAC->DACCNTVAL = 99; uint32_t t0 = cyc(); LPC_DAC->DACCTRL = 4; uint32_t g = GUARD; while (!(LPC_DAC->DACCTRL & 1) && --g) { } uint32_t a = elapsed(t0);
  LPC_DAC->DACR = 0; t0 = cyc(); g = GUARD; while (!(LPC_DAC->DACCTRL & 1) && --g) { } uint32_t b = elapsed(t0);
  LPC_DAC->DACCTRL = 0; wait(5000);
  t0 = cyc(); LPC_DAC->DACCTRL = 4; LPC_DAC->DACCNTVAL = 99; g = GUARD; while (!(LPC_DAC->DACCTRL & 1) && --g) { } uint32_t c = elapsed(t0);
  LPC_DAC->DACCTRL = 0;
  ld("M95", "DAC: DACCNTVAL = 99 written, then CNT_ENA: cycles to the first INT_DMA_REQ (model 396)", a);
  ld("M96", "  from clearing it by a DACR write to the next request (one period)", b);
  ld("M97", "DAC: CNT_ENA first, then DACCNTVAL = 99: cycles to the first request", c);
  LPC_PINCON->PINSEL1 &= ~(3u << 20);
}

/* ---- M98-M99: RIT, 10 periods with RITENCLR (PCLK_RIT = CCLK/4) ---- */
#define RICOMPVAL (*(volatile uint32_t *)0x400B0000)
#define RIMASK    (*(volatile uint32_t *)0x400B0004)
#define RICTRL    (*(volatile uint32_t *)0x400B0008)
#define RICOUNTER (*(volatile uint32_t *)0x400B000C)
static uint32_t rit10(uint32_t cmp) {
  RICTRL = 0; RICOUNTER = 0; RICOMPVAL = cmp; RIMASK = 0; RICTRL = 0xB;
  uint32_t g = GUARD; while (!(RICTRL & 1) && --g) { } RICTRL = 0xB;
  uint32_t t0 = cyc(); for (int k = 0; k < 10; k++) { g = GUARD; while (!(RICTRL & 1) && --g) { } RICTRL = 0xB; } uint32_t t = elapsed(t0);
  RICTRL = 0; return t;
}
static void __attribute__((noinline)) rit_tests(void) {
  LPC_SC->PCONP |= 1u << 16;
  ld("M98", "RIT, RICOMPVAL = 999: CPU cycles for 10 periods (model 10 x 1000 x 4 = 40000)", rit10(999));
  ld("M99", "RIT, RICOMPVAL = 99: CPU cycles for 10 periods (model 4000)", rit10(99));
}

/* ---- M39-M41: WDTOF set by an interrupt-mode time-out, then NVIC_SystemReset: is WDTOF still set after the restart? ---- */
static void __attribute__((noinline)) wdt_sysreset_test(void) {
  LPC_SC->PCLKSEL0 &= ~3u; LPC_WDT->WDCLKSEL = 0; LPC_WDT->WDTC = 0xFF; LPC_WDT->WDMOD = 1; wfeed();
  { uint32_t g = GUARD; while (!(LPC_WDT->WDMOD & 4) && --g) { } }
  lh("M39", "WDMOD after an interrupt-mode time-out, before the system reset (board run 1: 0x0C)", LPC_WDT->WDMOD);
  puts_("(system reset now; the board starts again and prints the last lines)\r\n"); uart0_idle();
  LPC_SC->RSID = 0x1F; *MARK = MARK_SYS; NVIC_SystemReset();
}
static void __attribute__((noinline)) after_sys_reset(uint32_t rsid) {
  *MARK = 0;
  puts_("\r\n");
  lh("M40", "WDMOD after NVIC_SystemReset (4 = WDTOF kept, as lesson 13.4 says; 0 = cleared)", LPC_WDT->WDMOD);
  lh("M41", "RSID after it (16 = SYSRESET, board run 1: B33)", rsid);
  puts_("END\r\n"); uart0_idle();
  LPC_WDT->WDMOD = 0;   /* clear WDTOF: while it is set, the boot ROM ignores P2.10 and the board cannot enter ISP (Flash Magic fails to autobaud) */
  for (;;) { }
}
