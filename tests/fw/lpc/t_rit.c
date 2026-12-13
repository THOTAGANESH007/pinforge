#include <stdint.h>
#include "lpc17xx.h"
/* Repetitive Interrupt Timer, through NXP's LPC_RIT struct (RICTRL is a byte register there). P2.0 toggles in the interrupt (the test measures the period from the pin edges). PCLK_RIT = CCLK / 4 = 1 MHz. */
#define RICOMPVAL LPC_RIT->RICOMPVAL
#define RIMASK    LPC_RIT->RIMASK
#define RICTRL    LPC_RIT->RICTRL
#define RICOUNTER LPC_RIT->RICOUNTER
volatile uint32_t res[16], n;
void RIT_IRQHandler(void) { RICTRL |= 1; n++; LPC_GPIO2->FIOPIN ^= 1; }
int main(void) {
  res[1] = RICTRL;                                                                     /* power off: reads 0 */
  LPC_SC->PCONP |= 1u << 16;
  res[2] = RICOMPVAL; res[3] = RIMASK; res[4] = RICTRL; res[5] = RICOUNTER;              /* 0xFFFFFFFF, 0, 0xC, counting from 0 */
  LPC_GPIO2->FIODIR |= 1;
  RICTRL = 0; RICOUNTER = 0; RICOMPVAL = 999; RICTRL = 0xA | 1;                           /* RITEN | RITENCLR, clear RITINT: every 1000 clocks = 1 ms */
  NVIC_EnableIRQ(RIT_IRQn);
  while (n < 5) { }
  NVIC_DisableIRQ(RIT_IRQn);
  /* without RITENCLR the counter runs on past the match; the flag is set once */
  RICTRL = 0; RICOUNTER = 0; RICOMPVAL = 100; RICTRL = 0x8 | 1; for (volatile int i = 0; i < 200; i++) { } res[6] = RICTRL & 1; res[7] = RICOUNTER > 100;
  /* RIMASK: the low 8 bits are left out of the compare: 0x1234 matches from 0x1200 on */
  RICTRL = 0; RICOUNTER = 0x11F0; RICOMPVAL = 0x1234; RIMASK = 0xFF; RICTRL = 0x8 | 1; while (!(RICTRL & 1)) { } res[8] = RICOUNTER; RIMASK = 0;
  /* RITEN = 0 stops it */
  RICTRL = 0; uint32_t c = RICOUNTER; for (volatile int i = 0; i < 100; i++) { } res[9] = RICOUNTER == c;
  res[0] = 0xC0DE; for (;;) { }
}
