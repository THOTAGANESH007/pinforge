#include "lpc17xx.h"
/* Watchdog test. CCLK = 4 MHz (IRC), WDT clock = PCLK = 1 MHz (WDCLKSEL = 1): one WDT count = 4 PCLK = 16 CPU cycles.
   Default (reset mode): boot 1 feeds the watchdog 20 times every ~2000 cycles (well inside the (255 + 1) x 16 = 4096-cycle time-out), sets res[1] = 1 and
   then stops feeding; the watchdog resets the chip. Boot 2 (RTC GPREG0 = 1, the RTC keeps it through the reset) stores RSID, WDMOD, GPREG0 and the RAM
   marker, then res[0] = 2.
   -DIRQ (interrupt mode): WDRESET stays 0; the handler counts and, as the manual says, disables the WDT interrupt in the NVIC because WDINT cannot be
   cleared; res[0] = 1 when ready, res[2] = handler runs, res[3] = WDMOD seen in the handler. -DIRQ -DSTORM: the handler does not disable it.
   res[] is in .bss, so it is cleared by the start-up code on every boot; marker is placed in a section the start-up code does not touch. */
volatile uint32_t res[16];
#ifndef IRQ
static volatile uint32_t *const marker = (volatile uint32_t *)0x2007C000;   /* AHB SRAM bank 0: the linker puts nothing there */
static void wait(uint32_t n) { for (volatile uint32_t i = 0; i < n; i++) { } }
#endif
static void feed(void) { __asm volatile ("cpsid i"); LPC_WDT->WDFEED = 0xAA; LPC_WDT->WDFEED = 0x55; __asm volatile ("cpsie i"); }
#ifdef IRQ
void WDT_IRQHandler(void) {
  res[2]++; res[3] = LPC_WDT->WDMOD;
#ifndef STORM
  NVIC_DisableIRQ(WDT_IRQn);
#endif
}
#endif
int main(void) {
  LPC_WDT->WDCLKSEL = 1;
  LPC_WDT->WDTC = 0xFF;
#ifdef IRQ
  NVIC_EnableIRQ(WDT_IRQn);
  LPC_WDT->WDMOD = 1;                       /* WDEN only: a time-out interrupts */
  feed();
  res[0] = 1;
  for (;;) { }
#else
  if (LPC_RTC->GPREG0 == 1) {               /* second boot: after the watchdog reset */
    res[4] = LPC_SC->RSID; res[5] = LPC_WDT->WDMOD; res[6] = LPC_RTC->GPREG0; res[7] = *marker; res[8] = LPC_WDT->WDTC;
    LPC_RTC->GPREG0 = 2; res[0] = 2;
    for (;;) { }
  }
  LPC_RTC->GPREG0 = 1; *marker = 0x5A5A1234;
  LPC_WDT->WDMOD = 3;                       /* WDEN + WDRESET */
  for (int k = 0; k < 20; k++) { feed(); wait(200); }   /* ~2000 cycles between feeds */
  res[1] = 1;
  for (;;) { }
#endif
}
