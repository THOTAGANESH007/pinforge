#include <stdint.h>
#include "lpc17xx.h"
/* Step 3 leftovers: CANSLEEPCLR / CANWAKEFLAGS, IRCTRIM, USBIntSt, CLKOUTCFG with CLKOUT on P1.27, I2CPADCFG (Fast-mode Plus on I2C0),
   I2DATA_BUFFER. The test (tests/t_scx.js) answers on the I2C bus and looks at P1.27. CCLK = 4 MHz (IRC). At each wait(n) the program stops until go = n. */
volatile uint32_t res[48], phase, go;
static void wait(uint32_t p) { phase = p; while (go != p) { } }
static uint32_t i2c_step(LPC_I2C_TypeDef *i, uint32_t set, uint32_t clr) {   /* set / clear control bits, clear SI, wait for the next status */
  if (set) i->I2CONSET = set;
  i->I2CONCLR = clr | 8; while (!(i->I2CONSET & 8)) { } return i->I2STAT; }
static uint32_t i2c_start(LPC_I2C_TypeDef *i) {   /* from idle (SI = 0): set STA only. Clearing SI afterwards with STA still set would send a second (repeated) START */
  i->I2CONSET = 0x20; while (!(i->I2CONSET & 8)) { } return i->I2STAT; }
int main(void) {
  res[1] = LPC_SC->CANSLEEPCLR; res[2] = LPC_SC->CANWAKEFLAGS; res[3] = LPC_SC->IRCTRIM; res[4] = LPC_SC->USBIntSt; res[5] = LPC_SC->CLKOUTCFG; res[6] = LPC_PINCON->I2CPADCFG;
  LPC_SC->USBIntSt = 0; res[7] = LPC_SC->USBIntSt; LPC_SC->USBIntSt = 0xFFFFFFFF; res[8] = LPC_SC->USBIntSt;
  LPC_SC->CANSLEEPCLR = 6; LPC_SC->CANWAKEFLAGS = 6; res[9] = LPC_SC->CANSLEEPCLR | LPC_SC->CANWAKEFLAGS << 8;
  LPC_SC->IRCTRIM = 0x55; res[10] = LPC_SC->IRCTRIM;
  /* CLKOUT: P1.27 function 1 */
  LPC_PINCON->PINSEL3 = (LPC_PINCON->PINSEL3 & ~(3u << 22)) | 1u << 22;
  LPC_SC->CLKOUTCFG = 0x132; res[11] = LPC_SC->CLKOUTCFG; wait(1);     /* IRC / 4, enabled: CLKOUT_ACT reads 1 */
  LPC_SC->CLKOUTCFG = 0x032; res[12] = LPC_SC->CLKOUTCFG; wait(2);     /* disabled */
  LPC_SC->CLKOUTCFG = 0x105; wait(3);                                   /* reserved source */
  LPC_SC->CLKOUTCFG = 0x101; wait(4);                                   /* main oscillator, not running */
  LPC_SC->CLKOUTCFG = 0;
  /* I2CPADCFG */
  LPC_PINCON->I2CPADCFG = 0xF; res[13] = LPC_PINCON->I2CPADCFG; LPC_PINCON->I2CPADCFG = 0;
  /* I2C0 on P0.27 / P0.28 at 500 kHz (above Fast mode): PCLK = CCLK = 4 MHz, SCLH = SCLL = 4 (the manual's minimum for each).
     First without, then with the Fast-mode Plus pad bits. */
  LPC_SC->PCLKSEL0 = (LPC_SC->PCLKSEL0 & ~(3u << 14)) | 1u << 14;
  LPC_PINCON->PINSEL1 = (LPC_PINCON->PINSEL1 & ~(0xFu << 22)) | 0x5u << 22;
  LPC_I2C_TypeDef *i = LPC_I2C0; i->I2SCLH = 4; i->I2SCLL = 4; i->I2CONCLR = 0x6C; i->I2CONSET = 0x40;
  res[14] = i->I2DATA_BUFFER;
  res[15] = i2c_start(i);                                       /* START: 0x08 */
  i->I2DAT = 0xA0; res[16] = i2c_step(i, 0, 0x20); res[17] = i->I2DATA_BUFFER;   /* SLA+W acked 0x18, buffer 0xA0 */
  i->I2DAT = 0x5A; res[18] = i2c_step(i, 0, 0); res[19] = i->I2DATA_BUFFER;      /* data acked 0x28, buffer 0x5A */
  res[20] = i2c_step(i, 0x20, 0);                                        /* repeated START 0x10 */
  i->I2DAT = 0xA1; res[21] = i2c_step(i, 0, 0x20);                       /* SLA+R acked 0x40 */
  res[22] = i2c_step(i, 0, 4); res[23] = i->I2DAT; res[24] = i->I2DATA_BUFFER;   /* one byte, NACK: 0x58, 0xC3, buffer 0xC3 */
  i->I2CONSET = 0x10; i->I2CONCLR = 8; while (i->I2CONSET & 0x10) { }
  wait(5);                                                               /* the test checks the 500 kHz report */
  LPC_PINCON->I2CPADCFG = 5; res[25] = i2c_start(i); i->I2DAT = 0xA0; res[26] = i2c_step(i, 0, 0x20);
  i->I2CONSET = 0x10; i->I2CONCLR = 8; while (i->I2CONSET & 0x10) { }
  wait(6);
  LPC_PINCON->I2CPADCFG = 0xF; res[27] = i2c_start(i); i->I2CONSET = 0x10; i->I2CONCLR = 8; while (i->I2CONSET & 0x10) { }
  LPC_PINCON->I2CPADCFG = 0;
  res[0] = 0xC0DE; for (;;) { }
}
