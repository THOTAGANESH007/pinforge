#include <stdint.h>
#include "lpc17xx.h"
/* UART0 at 9615 baud in frame format LCRV (default 0x1B = 8 data bits, even parity, 1 stop: 8E1). Prints a line, then keeps every received
   character with the LSR seen before reading it (PE bit 2, FE bit 3): res[0] = count, res[1..] = byte | LSR << 8. Test: tests/e2e_terminal.js */
#ifndef LCRV
#define LCRV 0x1B
#endif
volatile uint32_t res[40];
static void put(char c) { while (!(LPC_UART0->LSR & 0x20)) { } LPC_UART0->THR = c; }
int main(void) {
  LPC_PINCON->PINSEL0 |= (1u << 4) | (1u << 6);                 /* P0.2 = TXD0, P0.3 = RXD0 */
  LPC_UART0->LCR = 0x80 | LCRV; LPC_UART0->DLL = 6; LPC_UART0->DLM = 0; LPC_UART0->FDR = 0xC1; LPC_UART0->LCR = LCRV;
  LPC_UART0->FCR = 7;
  for (const char *s = "Hello FMT\r\n"; *s; s++) put(*s);
  for (;;) { uint32_t l = LPC_UART0->LSR; if (l & 1) { uint32_t c = LPC_UART0->RBR; if (res[0] < 39) res[1 + res[0]++] = c | (l & 0x0C) << 8; } }
}
