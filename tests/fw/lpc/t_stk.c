#include <stdint.h>
#include "lpc17xx.h"
/* 8-byte frame alignment (CCR.STKALIGN), exclusive monitor across an exception, and last a stacking error (a stack overflow): the fault handler
   records it and ends the test, as a real program would log it and reset. */
volatile uint32_t res[16], pend_xpsr, pend_sp, pend_n;
__attribute__((used)) void pend_c(uint32_t *fr) { pend_n++; pend_xpsr = fr[7]; pend_sp = (uint32_t)fr; }
__attribute__((naked)) void PendSV_Handler(void) { __asm volatile("mrs r0, msp\n push {r4, lr}\n bl pend_c\n pop {r4, pc}"); }
void BusFault_Handler(void) { res[0]++; res[1] = SCB->CFSR; res[2] = __get_IPSR(); res[15] = 0xC0DE; for (;;) { } }
void SVC_Handler(void) { res[3]++; }
volatile uint32_t word;
int main(void) {
  /* frame alignment: SP = 8n + 4 when PendSV comes: the frame is padded (xPSR bit 9 = 1) and starts 8-byte aligned */
  { uint32_t sp; __asm volatile("mov %0, sp" : "=r"(sp));
    if (sp & 4) { SCB->ICSR = SCB_ICSR_PENDSVSET; __DSB(); __ISB(); }
    else { __asm volatile("sub sp, #4\n str %0, [%1, #4]\n dsb\n isb\n add sp, #4" :: "r"(SCB_ICSR_PENDSVSET), "r"(SCB) : "memory"); } }
  res[4] = pend_n; res[5] = (pend_xpsr >> 9) & 1; res[6] = pend_sp & 7;
  /* exclusives: LDREX + STREX succeeds; an exception between them clears the monitor, the STREX fails */
  uint32_t v = __LDREXW(&word); res[7] = __STREXW(v + 1, &word); res[8] = word;
  v = __LDREXW(&word); SCB->ICSR = SCB_ICSR_PENDSVSET; __DSB(); __ISB(); res[9] = __STREXW(v + 1, &word); res[10] = word;
  /* stacking error: thread on a PSP that points where there is no memory; BusFault (priority 0) pre-empts the SVC (priority 4) at once */
  SCB->SHCSR = SCB_SHCSR_BUSFAULTENA; NVIC_SetPriority(SVCall_IRQn, 4);
  __set_PSP(0x0F000000); __set_CONTROL(2); __asm volatile("svc #0");
  for (;;) { }
}
