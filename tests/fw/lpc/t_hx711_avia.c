#include "lpc17xx.h"
/* Avia's HX711 reference driver (tests/fw/maker/avia_hx711.c) on the LPC1768. PD_SCK on P2.0, DOUT on P0.23.
   ADSK is FIO2PIN with FIO2MASK letting only P2.0 through, so "ADSK=1" / "ADSK=0" set and clear SCK as on the 8051. */
#define ADDO ((LPC_GPIO0->FIOPIN >> 23) & 1u)
#define ADSK (LPC_GPIO2->FIOPIN)
#include "../maker/avia_hx711.c"
volatile uint32_t res[16], n;
int main(void) {
  LPC_GPIO2->FIOMASK = ~1u; LPC_GPIO2->FIOPIN = 0; LPC_GPIO2->FIODIR |= 1u;
  for (n = 0; n < 16; n++) res[n] = ReadCount();
  for (;;) { }
}
