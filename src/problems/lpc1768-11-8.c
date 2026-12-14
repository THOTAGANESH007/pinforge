#include <stdint.h>
#include "lpc17xx.h"

/* Module test 11: colour bars on a 1.8" ST7735 TFT (128 x 160) over SSP0. SCK0 P0.15, MOSI0 P0.18, CS P0.16,
   DC P0.4 (0 = command), RST P0.5. Eight bars, 16 pixels wide and the full height: white, yellow, cyan, green,
   magenta, red, blue, black (RGB565). CCLK = 4 MHz; PCLK_SSP0 = CCLK, SCK = 2 MHz. */
#define DC  (1u << 4)
#define RST (1u << 5)
#define CS  (1u << 16)

static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }
static void wait(uint32_t t) { uint32_t e = ms + t; while (ms < e) { } }

static void flush(void) { while (LPC_SSP0->SR & SSP_SR_BSY) { } while (LPC_SSP0->SR & SSP_SR_RNE) (void)LPC_SSP0->DR; }
static void tx(uint8_t b) { while (!(LPC_SSP0->SR & SSP_SR_TNF)) { } LPC_SSP0->DR = b; while (LPC_SSP0->SR & SSP_SR_RNE) (void)LPC_SSP0->DR; }
static void cmd(uint8_t c) { flush(); LPC_GPIO0->FIOCLR = DC; tx(c); flush(); LPC_GPIO0->FIOSET = DC; }   /* DC may only change when the bus is idle */
static void tx16(uint16_t v) { tx(v >> 8); tx(v & 255); }
static void fill(int x, int y, int w, int h, uint16_t c) {
    cmd(0x2A); tx16(x); tx16(x + w - 1);        /* CASET: columns */
    cmd(0x2B); tx16(y); tx16(y + h - 1);        /* RASET: rows */
    cmd(0x2C);                                  /* RAMWR: the pixels follow */
    for (int n = w * h; n > 0; n--) tx16(c);
    flush();
}

int main(void) {
    SysTick->LOAD = 4000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;
    LPC_PINCON->PINSEL0 = (LPC_PINCON->PINSEL0 & ~(3u << 30)) | (2u << 30);   /* P0.15 = SCK0 */
    LPC_PINCON->PINSEL1 = (LPC_PINCON->PINSEL1 & ~(3u << 4)) | (2u << 4);     /* P0.18 = MOSI0 */
    LPC_GPIO0->FIOSET = DC | RST | CS; LPC_GPIO0->FIODIR |= DC | RST | CS;
    LPC_SC->PCONP |= PCONP_PCSSP0;
    LPC_SC->PCLKSEL1 = (LPC_SC->PCLKSEL1 & ~(3u << 10)) | (1u << 10);   /* PCLK_SSP0 = CCLK */
    LPC_SSP0->CR0 = 7;                          /* 8-bit frames, SPI mode 0 */
    LPC_SSP0->CPSR = 2;                         /* SCK = 4 MHz / 2 */
    LPC_SSP0->CR1 = SSP_CR1_SSE;

    LPC_GPIO0->FIOCLR = RST; wait(10); LPC_GPIO0->FIOSET = RST; wait(120);   /* hardware reset */
    LPC_GPIO0->FIOCLR = CS;                     /* the only device on the bus */
    cmd(0x11); wait(120);                       /* SLPOUT: the controller needs 120 ms to wake */
    cmd(0x3A); tx(0x05);                        /* COLMOD: 16 bits per pixel */
    cmd(0x36); tx(0x00);                        /* MADCTL: normal orientation */
    cmd(0x29);                                  /* DISPON */

    static const uint16_t bars[8] = { 0xFFFF, 0xFFE0, 0x07FF, 0x07E0, 0xF81F, 0xF800, 0x001F, 0x0000 };
    for (int i = 0; i < 8; i++) fill(i * 16, 0, 16, 160, bars[i]);
    for (;;) { }
}
