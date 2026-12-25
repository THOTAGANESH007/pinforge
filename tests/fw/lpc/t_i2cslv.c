#include <stdint.h>
#include "lpc17xx.h"
/* LPC1768: I2C2 (P0.10 SDA2 / P0.11 SCL2) master to I2C0 (P0.27 SDA0 / P0.28 SCL0) slave at 0x3A on the same chip, the way NXP's
   I2C Master_Slave_Interrupt example does it (25 Dec 2026, tests/e2e_onchip.js). The slave works in its interrupt handler with the
   UM10360 slave states (tables 400 / 401); the master polls SI. Reset clocks: PCLK = 1 MHz, so SCLH = SCLL = 5 gives 100 kHz. */
volatile uint32_t res[32];
volatile uint8_t srx[4];
volatile uint32_t sn, sstop, stx_i, snack, sst[16], nst;
static const uint8_t stx[2] = {0xE1, 0xE2};
#define AA 0x04u
#define SI 0x08u
#define STO 0x10u
#define STA 0x20u
#define EN 0x40u
void I2C0_IRQHandler(void) {
  uint32_t st = LPC_I2C0->I2STAT;
  if (nst < 16) sst[nst++] = st;
  switch (st) {
    case 0x80: { uint8_t d = LPC_I2C0->I2DAT; if (sn < 4) srx[sn] = d; sn++; break; }   /* data received, ACK sent */
    case 0xA0: sstop++; break;                                                         /* STOP or repeated START */
    case 0xA8: LPC_I2C0->I2DAT = stx[0]; stx_i = 1; break;                            /* own SLA+R: first byte */
    case 0xB8: LPC_I2C0->I2DAT = stx[stx_i & 1]; stx_i++; break;                      /* byte sent, ACK: next one */
    case 0xC0: snack++; break;                                                         /* byte sent, NACK: done */
    default: break;                                                                    /* 0x60: own SLA+W, 0xC8 */
  }
  LPC_I2C0->I2CONSET = AA; LPC_I2C0->I2CONCLR = SI;
}
static int wsi(void) { for (uint32_t n = 0; n < 100000; n++) if (LPC_I2C2->I2CONSET & SI) return LPC_I2C2->I2STAT; res[30]++; return -1; }
int main(void) {
  LPC_SC->PCONP |= (1u << 7) | (1u << 26);                                  /* I2C0, I2C2 */
  LPC_PINCON->PINSEL1 = (LPC_PINCON->PINSEL1 & ~(0xFu << 22)) | (0x5u << 22); /* P0.27 SDA0, P0.28 SCL0 (function 1) */
  LPC_PINCON->PINSEL0 = (LPC_PINCON->PINSEL0 & ~(0xFu << 20)) | (0xAu << 20); /* P0.10 SDA2, P0.11 SCL2 (function 2) */
  LPC_PINCON->PINMODE0 = (LPC_PINCON->PINMODE0 & ~(0xFu << 20)) | (0xAu << 20); /* no pull resistors: the circuit has them */
  LPC_PINCON->PINMODE_OD0 |= (1u << 10) | (1u << 11);                        /* open drain (UM10360 8.5.2) */
  LPC_I2C0->I2SCLH = 5; LPC_I2C0->I2SCLL = 5; LPC_I2C0->I2ADR0 = 0x3A << 1; LPC_I2C0->I2CONCLR = 0x6C; LPC_I2C0->I2CONSET = EN | AA;
  NVIC->ISER[0] = 1u << 10;                                                  /* I2C0_IRQn */
  LPC_I2C2->I2SCLH = 5; LPC_I2C2->I2SCLL = 5; LPC_I2C2->I2CONCLR = 0x6C; LPC_I2C2->I2CONSET = EN;
  res[31] = 1;
  /* write 0x7C, 0xC7 */
  LPC_I2C2->I2CONSET = STA; res[0] = wsi();                                  /* 0x08 START sent */
  LPC_I2C2->I2DAT = 0x74; LPC_I2C2->I2CONCLR = STA | SI; res[1] = wsi();     /* 0x18 SLA+W, ACK */
  LPC_I2C2->I2DAT = 0x7C; LPC_I2C2->I2CONCLR = SI; res[2] = wsi();          /* 0x28 data, ACK */
  LPC_I2C2->I2DAT = 0xC7; LPC_I2C2->I2CONCLR = SI; res[3] = wsi();
  LPC_I2C2->I2CONSET = STO; LPC_I2C2->I2CONCLR = SI; while (LPC_I2C2->I2CONSET & STO);
  res[31] = 2;
  /* read two bytes: ACK the first, NACK the last */
  LPC_I2C2->I2CONSET = STA; res[4] = wsi();
  LPC_I2C2->I2DAT = 0x75; LPC_I2C2->I2CONCLR = STA | SI; res[5] = wsi();     /* 0x40 SLA+R, ACK */
  LPC_I2C2->I2CONSET = AA; LPC_I2C2->I2CONCLR = SI; res[6] = wsi();          /* 0x50 data, ACK returned */
  res[8] = LPC_I2C2->I2DAT; LPC_I2C2->I2CONCLR = AA | SI; res[7] = wsi();   /* 0x58 data, NACK returned */
  res[8] |= LPC_I2C2->I2DAT << 8;
  LPC_I2C2->I2CONSET = STO; LPC_I2C2->I2CONCLR = SI; while (LPC_I2C2->I2CONSET & STO);
  for (volatile int i = 0; i < 200; i++);
  res[9] = sn; res[10] = srx[0] | srx[1] << 8; res[11] = sstop; res[12] = snack;
  for (uint32_t i = 0; i < nst && i < 12; i++) res[13 + i] = sst[i];
  res[31] = 99;
  for (;;);
}
