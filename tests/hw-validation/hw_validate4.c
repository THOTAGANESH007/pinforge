/* PinForge <-> real LPC1768 validation firmware, part 4 (27 Dec 2026): checks the core timing rules taken from part 3 and how close
   ordinary C code now runs. Prints one line per measurement on UART0 (P0.2 TXD0) at 9600 8N1 and ends with "END". Nothing needs wiring.
   Runs on the internal 4 MHz RC oscillator, then at 100 MHz (PLL0 from the RC, M = 50, CCLKCFG = 3) like part 3. Counts are CPU cycles (SysTick).
   It does not touch the watchdog (part 2 left WDTOF set, which blocks ISP entry until a power cycle: see BOARD_CHECKLIST.md).
   Build and simulate: node tests/hw-validation/run-sim.js hw_validate4.c     Compare: node tests/hw-validation/compare.js board.txt tests/hw-validation/expected_sim4.txt

   N90x-N92x  code in SRAM (no flash waits), 16 of each between two SysTick reads:
              01 nothing, 02 BL to a function that is only BX LR, 03 BL to PUSH {LR} / POP {PC}, 04 B to a 32-bit instruction in the middle of a word
              (+ that instruction + a NOP), 05 B to a word-aligned 32-bit instruction (+ that instruction), 06 LDR then ADDS, 07 STR then ADDS,
              08 LDRB in a row, 09 LDR [Rn, Rm] in a row, 10 STR [Rn, Rm] in a row, 11 LDR [Rn], #4 in a row, 12 8 UDIV 0xFFFFFFFF / 3,
              13 8 UDIV 7 / 3, 14 8 skipped IT instructions, 15 8 CBZ taken (to the next instruction)
   N93x       the same calls from flash at FLASHTIM 3 (the reset value): 1 BL + BX, 2 BL + PUSH / POP
   N94x       ordinary C code (gcc -Os) from flash: 1 an empty for loop of 200 turns with a volatile counter, 2 copying a 64-byte string from flash
              to RAM byte by byte, 3 a 32-bit checksum of 256 words in RAM; at 4 MHz FLASHTIM 3 (N941-N943) and 100 MHz FLASHTIM 4 (N946-N948)
   N95x       interrupt latency with the handler in SRAM: FLASHTIM 0 (N951) and FLASHTIM 5 (N952) */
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
static void uart0_init(uint32_t dll, uint32_t fdr) {
  LPC_PINCON->PINSEL0 = (LPC_PINCON->PINSEL0 & ~((3u << 4) | (3u << 6))) | (1u << 4) | (1u << 6);
  LPC_UART0->LCR = 0x80 | 3; LPC_UART0->DLL = dll; LPC_UART0->DLM = 0; LPC_UART0->FDR = fdr; LPC_UART0->LCR = 3; LPC_UART0->FCR = 7;
}

volatile uint32_t sram_buf[64] __attribute__((aligned(16)));
volatile uint32_t isr_t;

/* callees, in SRAM and in flash */
__attribute__((naked, noinline, used, section(".data.ramcode"))) void r_ret(void) { __asm volatile("bx lr"); }
__attribute__((naked, noinline, used, section(".data.ramcode"))) void r_pp(void) { __asm volatile("push {lr}\n pop {pc}"); }
__attribute__((naked, noinline, used, aligned(16))) void f_ret(void) { __asm volatile("bx lr"); }
__attribute__((naked, noinline, used, aligned(16))) void f_pp(void) { __asm volatile("push {lr}\n pop {pc}"); }

#define TIMED(name, attr, pre, body) \
  __attribute__((naked, noinline, aligned(16) attr)) static uint32_t name(void) { __asm volatile( \
    "push {r4-r7, lr}\n ldr r0, =0xE000E018\n" pre "\n .balign 16\n ldr r1, [r0]\n" body "\n ldr r2, [r0]\n" \
    "subs r0, r1, r2\n lsls r0, r0, #8\n lsrs r0, r0, #8\n pop {r4-r7, pc}\n .ltorg\n"); }
#define NONE
#define RAM , section(".data.ramcode"), long_call
#define P_BUF "ldr r4, =sram_buf\n movs r5, #4"
TIMED(c01, RAM, "", "")
TIMED(c02, RAM, "", ".rept 16\n bl r_ret\n .endr")
TIMED(c03, RAM, "", ".rept 16\n bl r_pp\n .endr")
TIMED(c04, RAM, "", ".rept 16\n .balign 4\n b 3f\n 3: add.w r3, r3, #1\n .endr")
TIMED(c05, RAM, "", ".rept 16\n .balign 4\n b 3f\n nop\n 3: add.w r3, r3, #1\n .endr")
TIMED(c06, RAM, P_BUF, ".rept 16\n ldr r3, [r4]\n adds r6, #1\n .endr")
TIMED(c07, RAM, P_BUF, ".rept 16\n str r3, [r4]\n adds r6, #1\n .endr")
TIMED(c08, RAM, P_BUF, ".set _o, 0\n .rept 16\n ldrb r3, [r4, #_o]\n .set _o, _o + 1\n .endr")
TIMED(c09, RAM, P_BUF, ".rept 16\n ldr r3, [r4, r5]\n .endr")
TIMED(c10, RAM, P_BUF, ".rept 16\n str r3, [r4, r5]\n .endr")
TIMED(c11, RAM, P_BUF, ".rept 16\n ldr r3, [r4], #4\n .endr")
TIMED(c12, RAM, "movs r5, #0\n subs r5, #1\n movs r6, #3", ".rept 8\n udiv r3, r5, r6\n .endr")
TIMED(c13, RAM, "movs r5, #7\n movs r6, #3", ".rept 8\n udiv r3, r5, r6\n .endr")
TIMED(c14, RAM, "movs r5, #1\n cmp r5, #0", ".rept 8\n it eq\n addeq r6, #1\n .endr")
TIMED(c15, RAM, "movs r5, #0", ".rept 8\n cbz r5, 4f\n nop\n 4:\n .endr")
TIMED(f01, NONE, "", ".rept 16\n bl f_ret\n .endr")
TIMED(f02, NONE, "", ".rept 16\n bl f_pp\n .endr")

typedef uint32_t (*blk_fn)(void);
static const blk_fn cbs[15] = { c01, c02, c03, c04, c05, c06, c07, c08, c09, c10, c11, c12, c13, c14, c15 };
static const char *cbn[15] = { "two SysTick reads alone", "16 BL + BX LR", "16 BL + PUSH {LR} / POP {PC}", "16 B to a 32-bit instruction mid-word (+ it + a NOP)",
  "16 B to a word-aligned 32-bit instruction (+ it)", "16 LDR then ADDS", "16 STR then ADDS", "16 LDRB in a row", "16 LDR [Rn, Rm] in a row",
  "16 STR [Rn, Rm] in a row", "16 LDR [Rn], #4 in a row", "8 UDIV 0xFFFFFFFF / 3", "8 UDIV 7 / 3", "8 skipped IT instructions (IT EQ; ADDEQ)",
  "8 CBZ taken (over a NOP)" };
static void id3(char *b, uint32_t a, uint32_t x, uint32_t y) { b[0] = 'N'; b[1] = '0' + a; b[2] = '0' + x; b[3] = '0' + y; b[4] = 0; }

/* ---- ordinary C (the compiler decides the code) ---- */
static const char fstr[64] __attribute__((aligned(16))) = "PinForge checks how long plain C code takes on a real LPC1768.";
static volatile char rbuf[64];
static uint32_t __attribute__((noinline)) c_loop(void) { uint32_t t0 = cyc(); for (volatile uint32_t i = 0; i < 200; i++) { } return elapsed(t0); }
static uint32_t __attribute__((noinline)) c_copy(void) { uint32_t t0 = cyc(); for (int i = 0; i < 64; i++) rbuf[i] = fstr[i]; return elapsed(t0); }
static uint32_t __attribute__((noinline)) c_sum(void) { uint32_t t0 = cyc(), s = 0; for (int i = 0; i < 64; i++) s += sram_buf[i] * (uint32_t)(i + 1); uint32_t t = elapsed(t0); sram_buf[0] = s; return t; }
static void run_c(uint32_t x) {
  char id[5]; uint32_t v;
  (void)c_loop(); v = c_loop(); id3(id, 9, 4, x + 1); ld(id, "C: empty for loop, 200 turns, volatile counter", v);
  (void)c_copy(); v = c_copy(); id3(id, 9, 4, x + 2); ld(id, "C: copy 64 bytes flash -> RAM, byte by byte", v);
  (void)c_sum(); v = c_sum(); id3(id, 9, 4, x + 3); ld(id, "C: weighted sum of 64 words in RAM", v);
}

/* ---- interrupt latency, handler in SRAM (the vector table stays in flash): I2S interrupt (IRQ 27) set pending through NVIC ISPR0 ---- */
__attribute__((naked, noinline, aligned(16))) static uint32_t irq_t0(void) { __asm volatile(
  "push {r4-r7, lr}\n ldr r0, =0xE000E018\n ldr r4, =0xE000E200\n movs r5, #1\n lsls r5, r5, #27\n .balign 16\n"
  "ldr r1, [r0]\n str r5, [r4]\n .rept 24\n nop\n .endr\n mov r0, r1\n pop {r4-r7, pc}\n .ltorg\n"); }
__attribute__((naked, section(".data.ramcode"))) void I2S_IRQHandler(void) { __asm volatile(
  "ldr r0, =0xE000E018\n ldr r1, [r0]\n ldr r0, =isr_t\n str r1, [r0]\n bx lr\n .ltorg\n"); }
static uint32_t irq_latency(void) {
  NVIC->ICPR[0] = 1u << 27; NVIC->ISER[0] = 1u << 27; isr_t = 0;
  uint32_t t0 = irq_t0(); uint32_t t = (t0 - isr_t) & 0xFFFFFF;
  NVIC->ICER[0] = 1u << 27; return t;
}

int main(void) {
  SysTick->LOAD = 0xFFFFFF; SysTick->CTRL = 5;
  uart0_init(6, (12u << 4) | 1);
  puts_("\r\nPINFORGE-LPC1768-VALIDATION 4\r\n");
  char id[5];
  for (int i = 0; i < 64; i++) sram_buf[i] = 0x01010101u * (uint32_t)i;
  for (uint32_t b = 0; b < 15; b++) { (void)cbs[b](); uint32_t v = cbs[b](); id3(id, 9, (b + 1) / 10, (b + 1) % 10); ld(id, cbn[b], v); }
  ftim(3); (void)f01(); ld("N931", "from flash, FLASHTIM 3: 16 BL + BX LR", f01()); (void)f02(); ld("N932", "from flash, FLASHTIM 3: 16 BL + PUSH {LR} / POP {PC}", f02());
  run_c(0);
  ftim(0); (void)irq_latency(); ld("N951", "interrupt latency, handler in SRAM, FLASHTIM 0 [cycles]", irq_latency());
  ftim(5); (void)irq_latency(); ld("N952", "interrupt latency, handler in SRAM, FLASHTIM 5 [cycles]", irq_latency());

  puts_("switching to 100 MHz\r\n"); uart0_idle();
  ftim(4);
  LPC_SC->PLL0CON = 0; feed(); LPC_SC->CLKSRCSEL = 0; LPC_SC->PLL0CFG = 49; feed(); LPC_SC->PLL0CON = 1; feed();
  uint32_t g = 4000000; while (!(LPC_SC->PLL0STAT & (1u << 26)) && --g) { }
  if (!g) { lh("N960", "PLL0 did not lock; PLL0STAT", LPC_SC->PLL0STAT); puts_("END\r\n"); uart0_idle(); for (;;) { } }
  wait(400);
  LPC_SC->CCLKCFG = 3; LPC_SC->PLL0CON = 3; feed();
  g = 4000000; while ((LPC_SC->PLL0STAT & (3u << 24)) != (3u << 24) && --g) { }
  uart0_init(163, 0x10);
  wait(1000000);
  puts_("\r\n100 MHz:\r\n");
  run_c(5);
  puts_("END\r\n"); uart0_idle();
  for (;;) { }
}
