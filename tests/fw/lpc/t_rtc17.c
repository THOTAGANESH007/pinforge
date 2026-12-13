#include "lpc17xx.h"
/* RTC test with the CMSIS byte / halfword registers: sets 2024-02-28 23:59:58 (DOW 3, DOY 59), interrupts every second (CIIR = IMSEC) and once on an
   alarm 3 s later (AMR compares SEC only). The handler stores CTIME0 / CTIME1 / CTIME2 at each second and clears the ILR flags it saw.
   res[0] = 1 when ready, res[1] = seconds seen, res[2] = alarms seen, res[3..5] = CTIME0..2 at the second tick, res[6] = SEC at the alarm,
   res[7] = ILR seen with the alarm. */
volatile uint32_t res[16];
void RTC_IRQHandler(void) {
  uint32_t ilr = LPC_RTC->ILR;
  if (ilr & 1) { res[1]++; if (res[1] == 2) { res[3] = LPC_RTC->CTIME0; res[4] = LPC_RTC->CTIME1; res[5] = LPC_RTC->CTIME2; } }
  if (ilr & 2) { res[2]++; res[6] = LPC_RTC->SEC; res[7] = ilr; }
  LPC_RTC->ILR = ilr;                       /* write 1 to clear */
}
int main(void) {
  LPC_RTC->CCR = 2;                         /* stopped, divider held in reset while the time is set */
  LPC_RTC->RTC_AUX = 0x10;                  /* clear the oscillator-fail flag */
  LPC_RTC->YEAR = 2024; LPC_RTC->MONTH = 2; LPC_RTC->DOM = 28; LPC_RTC->DOW = 3; LPC_RTC->DOY = 59;
  LPC_RTC->HOUR = 23; LPC_RTC->MIN = 59; LPC_RTC->SEC = 58;
  LPC_RTC->ALSEC = 1; LPC_RTC->AMR = 0xFE;  /* alarm when SEC = 1, the other fields not compared */
  LPC_RTC->CIIR = 1;                        /* interrupt on every SEC increment */
  LPC_RTC->ILR = 3;
  NVIC_EnableIRQ(RTC_IRQn);
  LPC_RTC->CCR = 1;                         /* run (calibration enabled with CALVAL = 0, i.e. no calibration) */
  res[0] = 1;
  for (;;) { }
}
