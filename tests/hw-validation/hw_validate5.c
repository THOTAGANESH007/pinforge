/* PinForge <-> real LPC1768 validation firmware, part 5 (27 Dec 2026): the last LPC1768 board run.
   Prints one line per measurement on UART0 (P0.2 TXD0) at 9600 8N1 and ends with "END". No watchdog.
   One optional jumper wire: P0.26 (DAC output, AOUT) to P0.23 (AD0.0). Without it every line still runs; the N2020-N2024 lines then read
   whatever the open pin picks up (N2019 says whether the wire is there).
   Build and simulate: node tests/hw-validation/run-sim.js hw_validate5.c     Compare: node tests/hw-validation/compare.js board.txt tests/hw-validation/expected_sim5.txt

   N2001-N2011  ADC at CCLK 4 MHz (internal RC), PCLK_ADC = 1 MHz: software start, CLKDIV, burst, overrun, hardware start from MAT0.1 (rising and
                falling edge), MAT0.3, MAT1.0, MAT1.1, and a MAT0.1 that never changes. Counts are CPU cycles (SysTick).
   N2019-N2024  the wire: DAC 0, 256, 512, 768, 1023 read back by AD0.0 (12-bit; about 4 x the DAC value if the wire is there).
   N2201-N2204  I2C2 on P0.10 (SDA2) / P0.11 (SCL2) with the internal pull-ups, nothing addressed (address 0x2A): START, address, STOP.
   N2101-N2104  at CCLK 100 MHz: Timer0 with PCLK = CCLK and MR0 = 0 or 1 (reset on MR0, toggle MAT0.0 in EMR): does EM0 toggle, does TC move,
                does the match flag set. EMR is sampled 200 times at irregular moments: a count near 100 means it toggles, 0 or 200 that it does not. */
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
static void uart0_init(uint32_t dll, uint32_t fdr) {
  LPC_PINCON->PINSEL0 = (LPC_PINCON->PINSEL0 & ~((3u << 4) | (3u << 6))) | (1u << 4) | (1u << 6);
  LPC_UART0->LCR = 0x80 | 3; LPC_UART0->DLL = dll; LPC_UART0->DLM = 0; LPC_UART0->FDR = fdr; LPC_UART0->LCR = 3; LPC_UART0->FCR = 7;
}
#define GUARD 400000u
#define ADSTAT_DONE0 1u
#define CR_PDN (1u << 21)
#define CR_BURST (1u << 16)
#define CR_EDGE (1u << 27)
#define CR_START(n) ((uint32_t)(n) << 24)

/* ---- ADC ---- */
static uint32_t adc_wait_done(uint32_t t0) { uint32_t g = GUARD; while (!(LPC_ADC->ADSTAT & ADSTAT_DONE0) && --g) { } return g ? elapsed(t0) : 0; }
static void adc_off(void) { LPC_ADC->ADCR = CR_PDN; (void)LPC_ADC->ADDR0; (void)LPC_ADC->ADGDR; LPC_ADC->ADCR = 0; }
static uint32_t adc_sw(uint32_t clkdiv) {   /* software start: cycles from the AD0CR write to DONE */
  LPC_ADC->ADCR = CR_PDN | 1 | (clkdiv << 8); (void)LPC_ADC->ADDR0; wait(500);
  uint32_t t0 = cyc(); LPC_ADC->ADCR = CR_PDN | 1 | (clkdiv << 8) | CR_START(1); return adc_wait_done(t0);
}
/* hardware start from timer k's match n: the timer counts from 0 with PCLK = CCLK, match n at 999 toggles the match output (EMR) */
static LPC_TIM_TypeDef *const TIM[2] = { LPC_TIM0, LPC_TIM1 };
static uint32_t adc_hw(uint32_t src, uint32_t k, uint32_t n, uint32_t edge, uint32_t emc) {
  LPC_TIM_TypeDef *t = TIM[k];
  t->TCR = 2; t->PR = 0; t->MCR = 0; t->EMR = 0; t->MR0 = t->MR1 = t->MR2 = t->MR3 = 0xFFFFFFFF;
  (&t->MR0)[n] = 999;
  t->EMR = emc << (4 + 2 * n);
  LPC_ADC->ADCR = CR_PDN | 1 | (edge ? CR_EDGE : 0) | CR_START(src); (void)LPC_ADC->ADDR0; (void)LPC_ADC->ADGDR;
  uint32_t t0 = cyc(); t->TCR = 1;
  uint32_t r = adc_wait_done(t0);
  t->TCR = 2; t->EMR = 0; adc_off(); return r;
}
/* falling edge: the match at 999 sets the output (rising, ignored), then a second match at 1999 clears it */
static uint32_t adc_hw_fall(void) {
  LPC_TIM0->TCR = 2; LPC_TIM0->PR = 0; LPC_TIM0->MCR = 0; LPC_TIM0->EMR = 0; LPC_TIM0->MR1 = 999; LPC_TIM0->MR2 = 0xFFFFFFFF; LPC_TIM0->MR3 = 0xFFFFFFFF;
  LPC_TIM0->EMR = 3u << 6;   /* toggle MAT0.1 on MR1 */
  LPC_TIM0->MCR = 0;
  LPC_ADC->ADCR = CR_PDN | 1 | CR_EDGE | CR_START(4); (void)LPC_ADC->ADDR0; (void)LPC_ADC->ADGDR;
  uint32_t t0 = cyc(); LPC_TIM0->TCR = 1;
  /* after the first toggle (rising) move MR1 to 1999 so the second toggle (falling) comes 1000 counts later */
  { uint32_t g = GUARD; while (!(LPC_TIM0->EMR & 2) && --g) { } } LPC_TIM0->MR1 = 1999;
  uint32_t r = adc_wait_done(t0);
  LPC_TIM0->TCR = 2; LPC_TIM0->EMR = 0; adc_off(); return r;
}
static void adc_tests(void) {
  LPC_SC->PCONP |= (1u << 12) | (1u << 1) | (1u << 2);     /* ADC, Timer0, Timer1 */
  LPC_SC->PCLKSEL0 &= ~((3u << 24) | (3u << 2) | (3u << 4));   /* PCLK_ADC = CCLK/4 = 1 MHz */
  LPC_SC->PCLKSEL0 |= (1u << 2) | (1u << 4);                   /* Timer0, Timer1: PCLK = CCLK */
  LPC_PINCON->PINSEL1 = (LPC_PINCON->PINSEL1 & ~(3u << 14)) | (1u << 14);          /* P0.23 = AD0.0 */
  LPC_PINCON->PINMODE1 = (LPC_PINCON->PINMODE1 & ~(3u << 14)) | (2u << 14);        /* no pull */
  ld("N2001", "ADC software start, CLKDIV 0 (ADC clock 1 MHz): cycles from the AD0CR write to DONE (65 ADC clocks = 260)", adc_sw(0)); adc_off();
  ld("N2002", "the same, CLKDIV 1 (500 kHz): cycles (model 520)", adc_sw(1)); adc_off();
  /* burst on AD0.0: time for 10 results (reading AD0DR0 clears DONE0) */
  { LPC_ADC->ADCR = CR_PDN | 1; wait(500); uint32_t t0 = cyc(); LPC_ADC->ADCR = CR_PDN | 1 | CR_BURST; uint32_t n = 0, g = GUARD;
    while (n < 10 && --g) { if (LPC_ADC->ADSTAT & ADSTAT_DONE0) { (void)LPC_ADC->ADDR0; n++; } } uint32_t t = elapsed(t0); adc_off();
    ld("N2003", "burst, AD0.0 only: cycles for 10 results", g ? t : 0); }
  { LPC_PINCON->PINSEL1 = (LPC_PINCON->PINSEL1 & ~(3u << 16)) | (1u << 16);      /* P0.24 = AD0.1 */
    LPC_PINCON->PINMODE1 = (LPC_PINCON->PINMODE1 & ~(3u << 16)) | (2u << 16);
    LPC_ADC->ADCR = CR_PDN | 3; wait(500); uint32_t t0 = cyc(); LPC_ADC->ADCR = CR_PDN | 3 | CR_BURST; uint32_t n = 0, g = GUARD;
    while (n < 10 && --g) { if (LPC_ADC->ADSTAT & ADSTAT_DONE0) { (void)LPC_ADC->ADDR0; n++; } } uint32_t t = elapsed(t0); adc_off();
    ld("N2004", "burst, AD0.0 and AD0.1: cycles for 10 results of AD0.0", g ? t : 0);
    LPC_PINCON->PINSEL1 &= ~(3u << 16); }
  { LPC_ADC->ADCR = CR_PDN | 1 | CR_BURST; wait(2000); uint32_t d = LPC_ADC->ADDR0; adc_off();
    lh("N2005", "burst left running for 7 conversions without reading: AD0DR0 bits 31:30 (DONE, OVERRUN; model 0xC0000000)", d & 0xC0000000u); }
  ld("N2006", "hardware start on MAT0.1, rising edge (match at 1000 counts, PCLK = CCLK): cycles from the timer start to DONE (model 1000 + 260)", adc_hw(4, 0, 1, 0, 3));
  ld("N2007", "MAT0.1, falling edge (rising at 1000 ignored, falling at 2000): cycles to DONE (model 2000 + 260)", adc_hw_fall());
  ld("N2008", "MAT0.3, rising: cycles to DONE (model 1260)", adc_hw(5, 0, 3, 0, 3));
  ld("N2009", "MAT1.0, rising: cycles to DONE (model 1260)", adc_hw(6, 1, 0, 0, 3));
  ld("N2010", "MAT1.1, rising: cycles to DONE (model 1260)", adc_hw(7, 1, 1, 0, 3));
  ld("N2011", "MAT0.1 with EMR doing nothing on the match (EMC = 00): cycles to DONE (0 = never started)", adc_hw(4, 0, 1, 0, 0));
}

/* ---- the wire: DAC P0.26 -> AD0.0 P0.23 ---- */
static uint32_t adc_read0(void) { LPC_ADC->ADCR = CR_PDN | 1; (void)LPC_ADC->ADDR0; wait(200); uint32_t t0 = cyc(); LPC_ADC->ADCR = CR_PDN | 1 | CR_START(1);
  if (!adc_wait_done(t0)) return 0xFFFF;
  uint32_t v = (LPC_ADC->ADDR0 >> 4) & 0xFFF; adc_off(); return v; }
static void wire_tests(void) {
  LPC_PINCON->PINSEL1 = (LPC_PINCON->PINSEL1 & ~(3u << 20)) | (2u << 20);           /* P0.26 = AOUT */
  LPC_PINCON->PINMODE1 = (LPC_PINCON->PINMODE1 & ~(3u << 20)) | (2u << 20);
  static const uint32_t dv[5] = { 0, 256, 512, 768, 1023 };
  static const char *id[5] = { "N2020", "N2021", "N2022", "N2023", "N2024" };
  uint32_t r[5];
  for (int k = 0; k < 5; k++) { LPC_DAC->DACR = dv[k] << 6; wait(4000); r[k] = adc_read0(); }
  ld("N2019", "wire P0.26 -> P0.23 seen (1 = the readings follow the DAC)", r[4] > 3500 && r[0] < 300 && r[2] > 1500 && r[2] < 2600);
  for (int k = 0; k < 5; k++) ld(id[k], k == 0 ? "DAC value 0 read by AD0.0 (12-bit)" : "  the next DAC value (256, 512, 768, 1023) read by AD0.0", r[k]);
  LPC_DAC->DACR = 0; LPC_PINCON->PINSEL1 &= ~(3u << 20);
}

/* ---- I2C2 on P0.10 / P0.11, internal pull-ups, open drain, 100 kHz at PCLK 1 MHz ---- */
static void i2c_tests(void) {
  LPC_SC->PCONP |= 1u << 26;
  LPC_SC->PCLKSEL1 &= ~(3u << 20);   /* PCLK_I2C2 = CCLK/4 */
  LPC_PINCON->PINSEL0 = (LPC_PINCON->PINSEL0 & ~(0xFu << 20)) | (0xAu << 20);       /* P0.10 SDA2, P0.11 SCL2 (function 2) */
  LPC_PINCON->PINMODE0 &= ~(0xFu << 20);                                             /* pull-ups */
  LPC_PINCON->PINMODE_OD0 |= (1u << 10) | (1u << 11);                                /* open drain */
  LPC_I2C2->I2CONCLR = 0x6C; LPC_I2C2->I2SCLH = 5; LPC_I2C2->I2SCLL = 5; LPC_I2C2->I2CONSET = 0x40;   /* I2EN */
  wait(2000);
  uint32_t t0 = cyc(); LPC_I2C2->I2CONSET = 0x20; uint32_t g = GUARD; while (!(LPC_I2C2->I2CONSET & 8) && --g) { } uint32_t a = g ? elapsed(t0) : 0, s1 = LPC_I2C2->I2STAT;
  ld("N2201", "I2C2 START: cycles until SI", a); lh("N2202", "  I2STAT (0x08 = START sent)", s1);
  uint32_t b = 0, s2 = 0;
  if (s1 == 0x08) { LPC_I2C2->I2DAT = 0x2A << 1; t0 = cyc(); LPC_I2C2->I2CONCLR = 0x28; g = GUARD; while (!(LPC_I2C2->I2CONSET & 8) && --g) { } b = g ? elapsed(t0) : 0; s2 = LPC_I2C2->I2STAT; }
  ld("N2203", "  address 0x2A + W: cycles until SI (9 bits at 100 kHz = 360)", b); lh("N2204", "  I2STAT (0x20 = no ACK, 0x18 = a device answered)", s2);
  t0 = cyc(); LPC_I2C2->I2CONSET = 0x10; LPC_I2C2->I2CONCLR = 0x08; g = GUARD; while ((LPC_I2C2->I2CONSET & 0x10) && --g) { } uint32_t c = g ? elapsed(t0) : 0;
  ld("N2205", "  STOP: cycles until STO clears", c); lh("N2206", "  I2STAT after the STOP (0xF8 = idle)", LPC_I2C2->I2STAT);
  LPC_I2C2->I2CONCLR = 0x6C; LPC_PINCON->PINSEL0 &= ~(0xFu << 20); LPC_PINCON->PINMODE_OD0 &= ~((1u << 10) | (1u << 11));
}

/* ---- Timer0 at PCLK = CCLK = 100 MHz, MR0 = 0 or 1 ---- */
static void tmr_fast(uint32_t mr0, const char *ia, const char *ib, const char *ic) {
  LPC_TIM0->TCR = 2; LPC_TIM0->PR = 0; LPC_TIM0->MR0 = mr0; LPC_TIM0->MCR = 3; LPC_TIM0->EMR = 3u << 4; LPC_TIM0->IR = 0x3F; LPC_TIM0->TCR = 1;
  uint32_t ones = 0, tcmax = 0, x = 12345;
  for (int k = 0; k < 200; k++) { x = x * 1103515245u + 12345u; for (volatile uint32_t d = (x >> 16) & 7; d; d--) { } if (x & 0x40000000u) __asm volatile ("nop"); if (x & 0x20000000u) __asm volatile ("nop\n nop\n nop"); ones += LPC_TIM0->EMR & 1; uint32_t tc = LPC_TIM0->TC; if (tc > tcmax) tcmax = tc; }
  uint32_t ir = LPC_TIM0->IR & 1; LPC_TIM0->TCR = 2; LPC_TIM0->EMR = 0; LPC_TIM0->MCR = 0;
  ld(ia, mr0 ? "MR0 = 1: EMR bit 0 read as 1, of 200 reads at irregular moments (about 100 = it toggles)" : "MR0 = 0: EMR bit 0 read as 1, of 200 reads (about 100 = it toggles every count, 0 or 200 = it does not)", ones);
  ld(ib, "  the largest TC seen", tcmax); ld(ic, "  IR bit 0 (MR0 match flag) after the reads", ir);
}

int main(void) {
  SysTick->LOAD = 0xFFFFFF; SysTick->CTRL = 5;
  uart0_init(6, (12u << 4) | 1);
  puts_("\r\nPINFORGE-LPC1768-VALIDATION 5\r\n");
  adc_tests();
  wire_tests();
  i2c_tests();
  puts_("switching to 100 MHz\r\n"); uart0_idle();
  LPC_SC->FLASHCFG = (4u << 12) | 0x03A;
  LPC_SC->PLL0CON = 0; feed(); LPC_SC->CLKSRCSEL = 0; LPC_SC->PLL0CFG = 49; feed(); LPC_SC->PLL0CON = 1; feed();
  uint32_t g = 4000000; while (!(LPC_SC->PLL0STAT & (1u << 26)) && --g) { }
  if (!g) { lh("N2100", "PLL0 did not lock; PLL0STAT", LPC_SC->PLL0STAT); puts_("END\r\n"); uart0_idle(); for (;;) { } }
  wait(400); LPC_SC->CCLKCFG = 3; LPC_SC->PLL0CON = 3; feed();
  g = 4000000; while ((LPC_SC->PLL0STAT & (3u << 24)) != (3u << 24) && --g) { }
  uart0_init(163, 0x10); wait(1000000);
  puts_("\r\n100 MHz:\r\n");
  LPC_SC->PCLKSEL0 = (LPC_SC->PCLKSEL0 & ~(3u << 2)) | (1u << 2);   /* Timer0 PCLK = CCLK = 100 MHz */
  tmr_fast(0, "N2101", "N2102", "N2103");
  tmr_fast(1, "N2104", "N2105", "N2106");
  puts_("END\r\n"); uart0_idle();
  for (;;) { }
}
