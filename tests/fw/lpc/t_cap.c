#include "lpc17xx.h"
/* Capture test: CR0 is loaded on both edges of the capture pin and the interrupt handler stores each value.
   Default: Timer1, P1.18 = CAP1.0 (PINSEL3 bits 5:4 = 3). -DPWM: PWM1, P1.28 = PCAP1.0 (PINSEL3 bits 25:24 = 2).
   CCLK = 4 MHz (IRC), PCLK = 1 MHz, PR = 0: the counter counts microseconds.
   res[0] = 1 when ready, res[1] = number of captures, res[2..9] = captured values, res[10] = last IR seen in the handler. */
volatile uint32_t res[16];
#ifdef PWM
#define TMR LPC_PWM1
#define IRQN PWM1_IRQn
void PWM1_IRQHandler(void)
#else
#define TMR LPC_TIM1
#define IRQN TIMER1_IRQn
void TIMER1_IRQHandler(void)
#endif
{
  uint32_t ir = TMR->IR;
  if (ir & 0x10) { uint32_t n = res[1]; if (n < 8) res[2 + n] = TMR->CR0; res[1] = n + 1; }
  res[10] = ir;
  TMR->IR = ir;
}
int main(void){
#ifdef PWM
  LPC_PINCON->PINSEL3 |= 2u << 24;
#else
  LPC_PINCON->PINSEL3 |= 3u << 4;
#endif
  TMR->PR = 0;
  TMR->CCR = 7;                 /* CAP.0: rising and falling edges, interrupt */
  NVIC_EnableIRQ(IRQN);
  TMR->TCR = 2; TMR->TCR = 1;
  res[0] = 1;
  for (;;) ;
}
