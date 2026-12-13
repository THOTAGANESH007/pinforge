#include <stdint.h>
#include "lpc17xx.h"
/* The lpc_spi_595 circuit driven by the legacy SPI (SPI0) instead of SSP0: P0.15 SCK, P0.18 MOSI (PINSEL function 3), P0.16 RCLK (GPIO).
   Latches 0xA5, then 0x3C, then keeps sending 0x81. */
#define S0SPCR  (*(volatile uint32_t *)0x40020000)
#define S0SPSR  (*(volatile uint32_t *)0x40020004)
#define S0SPDR  (*(volatile uint32_t *)0x40020008)
#define S0SPCCR (*(volatile uint32_t *)0x4002000C)
static void send(uint8_t b) { S0SPDR = b; while (!(S0SPSR & 0x80)) { } (void)S0SPDR; LPC_GPIO0->FIOSET = 1u << 16; LPC_GPIO0->FIOCLR = 1u << 16; }
static void wait(int n) { for (volatile int i = 0; i < n; i++) { } }
int main(void) {
  LPC_PINCON->PINSEL0 |= 3u << 30; LPC_PINCON->PINSEL1 |= 3u << 4; LPC_GPIO0->FIODIR |= 1u << 16;
  S0SPCCR = 8; S0SPCR = 0x20;
  send(0xA5); wait(40000); send(0x3C); wait(40000);
  for (;;) { send(0x81); wait(40000); }
}
