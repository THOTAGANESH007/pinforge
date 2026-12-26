#include <stdint.h>
#include "lpc17xx.h"
/* Legacy SPI (SPI0) in master mode. The test's host answers each frame with the bitwise complement of what it received. */
#define S0SPCR   LPC_SPI->SPCR
#define S0SPSR   LPC_SPI->SPSR
#define S0SPDR   LPC_SPI->SPDR
#define S0SPCCR  LPC_SPI->SPCCR
#define S0SPINT  LPC_SPI->SPINT
volatile uint32_t res[32], irq_n;
void SPI_IRQHandler(void) { irq_n++; (void)S0SPSR; (void)S0SPDR; S0SPINT = 1; }
static uint32_t xfer(uint32_t v) { S0SPDR = v; while (!(S0SPSR & 0x80)) { } return S0SPDR; }
int main(void) {
  res[1] = S0SPCR | S0SPSR << 8 | S0SPCCR << 16;                                   /* reset values: all 0 */
  LPC_PINCON->PINSEL0 |= 3u << 30;                                                  /* P0.15 SCK */
  LPC_PINCON->PINSEL1 = (LPC_PINCON->PINSEL1 & ~0x3Fu) | (3u << 2) | (3u << 4);      /* P0.17 MISO, P0.18 MOSI (P0.16 stays GPIO) */
  S0SPCCR = 8; S0SPCR = 0x20;                                                       /* master, 8 bit, mode 0: SCK = PCLK / 8 */
  SysTick->LOAD = 0xFFFFFF; SysTick->VAL = 0; SysTick->CTRL = 5;
  uint32_t t0 = SysTick->VAL; S0SPDR = 0xA5; while (!(S0SPSR & 0x80)) { } uint32_t t1 = SysTick->VAL;
  res[2] = t0 - t1; res[3] = S0SPDR;                                                 /* cycles to SPIF; the answer 0x5A */
  res[4] = S0SPSR;                                                                   /* SPIF cleared by SR read + DR access: 0 */
  /* write collision: a second write while the first transfer runs */
  S0SPDR = 0x11; S0SPDR = 0x22; while (!(S0SPSR & 0x80)) { } res[5] = S0SPSR; res[6] = S0SPDR; res[7] = S0SPSR;   /* SR = SPIF | WCOL read before DR */
  /* a second write while SPIF is still set (S0SPSR not read since): a write collision on the chip (board J14), not a read overrun */
  S0SPDR = 0x33; for (volatile int i = 0; i < 200; i++) { } S0SPDR = 0x44; for (volatile int i = 0; i < 200; i++) { } res[8] = S0SPSR; (void)S0SPDR;
  /* 16 bits (BitEnable, BITS = 0), LSB first, CPOL = 1 CPHA = 1 */
  S0SPCR = 0x20 | 4; res[9] = xfer(0x1234);
  S0SPCR = 0x20 | 0x40; res[10] = xfer(0x01);
  S0SPCR = 0x20 | 0x18; res[11] = xfer(0xC3);
  /* interrupt: SPIE */
  S0SPCR = 0x20 | 0x80; NVIC_EnableIRQ(SPI_IRQn); S0SPDR = 0x55; for (volatile int i = 0; i < 400; i++) { } res[12] = irq_n; res[13] = S0SPINT;
  NVIC_DisableIRQ(SPI_IRQn); S0SPCR = 0x20;
  /* mode fault: P0.16 switched to SSEL and held low by the test's host */
  LPC_PINCON->PINSEL1 |= 3u;                                                          /* P0.16 SSEL */
  S0SPDR = 0x66; res[14] = S0SPSR; res[15] = S0SPCR; LPC_PINCON->PINSEL1 &= ~3u; S0SPCR = 0x20; res[16] = S0SPSR;  /* MODF, MSTR cleared; P0.16 back to GPIO, then SR read + CR write clears MODF */
  res[17] = S0SPINT;   /* SPIE = 0 now: the mode fault did not set S0SPINT */
  res[0] = 0xC0DE; for (;;) { }
}
