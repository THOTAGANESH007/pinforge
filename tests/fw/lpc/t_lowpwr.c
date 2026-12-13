#include <stdint.h>
#include "lpc17xx.h"
/* Reduced power modes. A button on P2.10 (EINT0, falling edge) wakes the chip. Timer0 interrupts every 1 ms.
   default : Sleep (SLEEPDEEP = 0): Timer0 wakes it. res: wakes by timer, SMFLAG
   -DDEEP  : Deep-sleep: Timer0 stands still and cannot wake it; EINT0 does; the PLL is disconnected afterwards; DSFLAG
   -DPD    : Power-down: the RTC counter-increment interrupt (every second) wakes it; PDFLAG
   -DDPD   : Deep power-down: the RTC alarm 2 s later restarts the chip; DPDFLAG; RAM lost, GPREG kept */
volatile uint32_t res[16];
volatile uint32_t t0n, e0n, rtcn;
static volatile uint32_t keep __attribute__((section(".noinit")));
void TIMER0_IRQHandler(void) { LPC_TIM0->IR = 1; t0n++; }
void EINT0_IRQHandler(void) { LPC_SC->EXTINT = 1; e0n++; }
void RTC_IRQHandler(void) { LPC_RTC->ILR = 3; rtcn++; }
int main(void) {
  if (LPC_RTC->RTC_AUX & 0x10) { LPC_RTC->GPREG0 = 0; LPC_RTC->RTC_AUX = 0x10; }
  res[8] = LPC_SC->PCON; res[9] = LPC_RTC->GPREG0; res[10] = keep == 0x600DF00Du;
  if (LPC_SC->PCON & (1u << 11)) { LPC_SC->PCON = 1u << 11; res[11] = LPC_SC->PCON; res[15] = 0xC0DE; for (;;) { } }   /* back from Deep power-down */
  LPC_TIM0->MR0 = 1000 - 1; LPC_TIM0->MCR = 3; LPC_TIM0->TCR = 1; NVIC_EnableIRQ(TIMER0_IRQn);       /* PCLK 1 MHz: 1 ms */
  LPC_PINCON->PINSEL4 = (LPC_PINCON->PINSEL4 & ~(3u << 20)) | (1u << 20); LPC_SC->EXTMODE = 1; LPC_SC->EXTPOLAR = 0; LPC_SC->EXTINT = 1; NVIC_EnableIRQ(EINT0_IRQn);
#if defined(DEEP)
  SCB->SCR |= SCB_SCR_SLEEPDEEP; LPC_SC->PCON = 0;
#elif defined(PD)
  LPC_RTC->CCR = 1; LPC_RTC->CIIR = 1; LPC_RTC->ILR = 3; NVIC_EnableIRQ(RTC_IRQn); NVIC_DisableIRQ(TIMER0_IRQn); NVIC_DisableIRQ(EINT0_IRQn);
  SCB->SCR |= SCB_SCR_SLEEPDEEP; LPC_SC->PCON = 1;
#elif defined(DPD)
  LPC_RTC->CCR = 2; LPC_RTC->SEC = 0; LPC_RTC->MIN = 0; LPC_RTC->HOUR = 0; LPC_RTC->ALSEC = 2; LPC_RTC->ALMIN = 0; LPC_RTC->ALHOUR = 0;
  LPC_RTC->AMR = 0xF8; LPC_RTC->ILR = 3; LPC_RTC->CCR = 1; LPC_RTC->GPREG0 = 0x1234; keep = 0x600DF00Du;
  SCB->SCR |= SCB_SCR_SLEEPDEEP; LPC_SC->PCON = 3;
#endif
  uint32_t t = t0n; __WFI();
  res[0] = t0n - t; res[1] = e0n; res[2] = rtcn; res[3] = LPC_SC->PCON; res[4] = (LPC_SC->PLL0STAT >> 24) & 3; res[5] = LPC_TIM0->TC;
  res[15] = 0xC0DE; for (;;) { }
}
