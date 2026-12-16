#include "lpc17xx.h"
/* Dallas Semiconductor's 1-Wire code (tests/fw/maker/dallas1w) reading DS18B20 probes on the LPC1768. DQ on P2.0, open drain (PINMODE_OD2),
   4.7 k pull-up. 100 MHz (12 MHz crystal, PLL0), so the code's delays are what Dallas meant; Timer0 counts microseconds (PCLK 25 MHz / 25).
   OW_PORT is FIO2PIN with FIO2MASK letting only P2.0 through: writing it drives or releases DQ, reading it gives the level on DQ (the other
   bits read 0), just like the 8051's P3.4 the code was written for. So the Dallas file is used exactly as it is. */
#define OW_PORT (LPC_GPIO2->FIOPIN)
#define OW_LINK_FILE "maker/dallas1w/ds520lnk.c"
void usDelay(unsigned int us) { uint32_t t0 = LPC_TIM0->TC; while (LPC_TIM0->TC - t0 < us) { } }
#include "../ds18b20_dallas_app.c"
int main(void) {
  LPC_SC->FLASHCFG = (4u << 12) | 0x3A;
  LPC_SC->SCS = 1u << 5; while (!(LPC_SC->SCS & (1u << 6))) { }
  LPC_SC->CLKSRCSEL = 1;
  LPC_SC->PLL0CFG = 49u | (2u << 16);                 /* M = 50, N = 3: 400 MHz */
  LPC_SC->PLL0FEED = 0xAA; LPC_SC->PLL0FEED = 0x55;
  LPC_SC->PLL0CON = 1; LPC_SC->PLL0FEED = 0xAA; LPC_SC->PLL0FEED = 0x55;
  LPC_SC->CCLKCFG = 3;                                 /* 100 MHz */
  while (!(LPC_SC->PLL0STAT & (1u << 26))) { }
  LPC_SC->PLL0CON = 3; LPC_SC->PLL0FEED = 0xAA; LPC_SC->PLL0FEED = 0x55;
  LPC_TIM0->PR = 24; LPC_TIM0->TCR = 2; LPC_TIM0->TCR = 1;   /* PCLK = CCLK / 4 = 25 MHz: 1 us ticks */
  LPC_GPIO2->FIOMASK = ~1u; LPC_GPIO2->FIOPIN = 1; LPC_PINCON->PINMODE_OD2 |= 1u; LPC_GPIO2->FIODIR |= 1u;
  usDelay(2000);
  run_test();
  for (;;) { }
}
