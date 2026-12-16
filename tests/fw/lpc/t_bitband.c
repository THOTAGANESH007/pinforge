#include "lpc17xx.h"
/* Cortex-M3 bit-banding on the LPC1768 (UM10360 table 3: AHB SRAM bit-band alias 0x22000000-0x23FFFFFF, APB peripherals 0x42000000-0x43FFFFFF).
   The main SRAM at 0x10000000 has no alias; the AHB SRAM (0x2007C000) and the GPIO block (0x2009C000) are in the bit-band region.
   res[0] AHB SRAM word after setting bit 7 through its alias (80h)     res[1] the alias read (1)
   res[2] FIO2PIN & 1 after setting P2.0 through the GPIO alias (1)      res[3] FIO2DIR & 1 set the same way (1)
   res[4] PCONP bit 22 (TIMER2) set through the peripheral alias (1)
   res[5] T0IR after "clearing" MR0 through its alias with MR0 and MR1 both set: IR is write-1-to-clear, so the read-modify-write writes back
          every 1 it read and clears MR1 too (0): the classic bit-band trap on write-1-to-clear registers     res[15] = 99 at the end */
#define BB_SRAM(a, b) (*(volatile uint32_t *)(0x22000000u + ((uint32_t)(a) - 0x20000000u) * 32u + (b) * 4u))
#define BB_PER(a, b) (*(volatile uint32_t *)(0x42000000u + ((uint32_t)(a) - 0x40000000u) * 32u + (b) * 4u))
volatile uint32_t res[16];
int main(void) {
  volatile uint32_t *w = (volatile uint32_t *)0x2007C010u;
  *w = 0; BB_SRAM(w, 7) = 1; res[0] = *w; res[1] = BB_SRAM(w, 7);
  BB_SRAM(&LPC_GPIO2->FIODIR, 0) = 1; BB_SRAM(&LPC_GPIO2->FIOPIN, 0) = 1;
  res[2] = LPC_GPIO2->FIOPIN & 1; res[3] = LPC_GPIO2->FIODIR & 1;
  BB_PER(&LPC_SC->PCONP, 22) = 1; res[4] = (LPC_SC->PCONP >> 22) & 1;
  LPC_TIM0->MR0 = 10; LPC_TIM0->MR1 = 20; LPC_TIM0->MCR = (1u << 0) | (1u << 3); LPC_TIM0->TCR = 2; LPC_TIM0->TCR = 1;
  while (LPC_TIM0->TC < 30) { }
  LPC_TIM0->TCR = 0;
  uint32_t before = LPC_TIM0->IR;
  BB_PER(&LPC_TIM0->IR, 0) = 1; res[5] = LPC_TIM0->IR | (before << 8);
  res[15] = 99;
  for (;;) { }
}
