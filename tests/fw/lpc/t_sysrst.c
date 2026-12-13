#include <stdint.h>
#include "lpc17xx.h"
/* NVIC_SystemReset and lockup. GPREG0 (RTC, battery domain) counts the boots; a RAM word shows whether RAM survived.
   -DLOCKUP: the second boot starts the watchdog (reset mode, IRC) and faults inside HardFault: the core locks up, the watchdog resets it. */
volatile uint32_t res[16];
static volatile uint32_t keep __attribute__((section(".noinit")));
#ifdef LOCKUP
void HardFault_Handler(void) { res[5] = 1; (void)*(volatile uint32_t *)0x60000000; for (;;) { } }   /* a fault inside HardFault: lockup */
#endif
int main(void) {
  if (LPC_RTC->RTC_AUX & 0x10) { LPC_RTC->GPREG0 = 0; LPC_RTC->RTC_AUX = 0x10; }
  uint32_t boot = ++LPC_RTC->GPREG0;
  res[0] = boot; res[1] = LPC_SC->RSID; res[2] = keep == 0xA5A5F00Du; res[3] = SCB->VTOR; res[4] = SCB->SHCSR;
  if (boot == 1) { keep = 0xA5A5F00Du; LPC_SC->RSID = 0xF; SCB->VTOR = 0x10000000; NVIC_SystemReset(); }
#ifdef LOCKUP
  if (boot == 2) { LPC_WDT->WDTC = 0x2000; LPC_WDT->WDMOD = 3; LPC_WDT->WDFEED = 0xAA; LPC_WDT->WDFEED = 0x55; (void)*(volatile uint32_t *)0x60000000; }
#endif
  res[15] = 0xC0DE; for (;;) { }
}
