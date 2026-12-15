/* Reference solution (practice, Blue Pill): colour bars on a 1.8" ST7735 TFT (128 x 160) over SPI1. SCK PA5, MOSI PA7, CS PA4,
   DC PA3 (0 = command), RST PA2. Eight bars, 16 pixels wide and the full height: white, yellow, cyan, green, magenta, red, blue,
   black (RGB565). 8 MHz HSI; SPI1 runs at PCLK2 / 2 = 4 MHz. */
#include <stdint.h>
#include "stm32f1.h"

#define RST (1u << 2)
#define DC  (1u << 3)
#define CS  (1u << 4)

static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }
static void wait(uint32_t t) { uint32_t e = ms + t; while (ms < e) { } }

static void flush(void) { while (!(SPI1->SR & SPI_SR_TXE)) { } while (SPI1->SR & SPI_SR_BSY) { } (void)SPI1->DR; (void)SPI1->SR; }   /* the last bit is out */
static void tx(uint8_t b) { while (!(SPI1->SR & SPI_SR_TXE)) { } SPI1->DR = b; }
static void cmd(uint8_t c) { flush(); GPIOA->BRR = DC; tx(c); flush(); GPIOA->BSRR = DC; }   /* DC may only change when the bus is idle */
static void tx16(uint16_t v) { tx(v >> 8); tx(v & 255); }
static void fill(int x, int y, int w, int h, uint16_t c) {
    cmd(0x2A); tx16(x); tx16(x + w - 1);        /* CASET: columns */
    cmd(0x2B); tx16(y); tx16(y + h - 1);        /* RASET: rows */
    cmd(0x2C);                                  /* RAMWR: the pixels follow */
    for (int n = w * h; n > 0; n--) tx16(c);
    flush();
}

int main(void) {
    SysTick->LOAD = 8000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_SPI1EN;
    GPIOA->BSRR = RST | DC | CS;
    gpio_cfg(GPIOA, 2, GPIO_OUT_PP_2MHZ); gpio_cfg(GPIOA, 3, GPIO_OUT_PP_2MHZ); gpio_cfg(GPIOA, 4, GPIO_OUT_PP_2MHZ);
    gpio_cfg(GPIOA, 5, GPIO_AF_PP_50MHZ); gpio_cfg(GPIOA, 7, GPIO_AF_PP_50MHZ);   /* SCK, MOSI */
    SPI1->CR1 = SPI_CR1_MSTR | SPI_CR1_SSM | SPI_CR1_SSI;   /* master, mode 0, 8 bit, PCLK2 / 2 */
    SPI1->CR1 |= SPI_CR1_SPE;

    GPIOA->BRR = RST; wait(10); GPIOA->BSRR = RST; wait(120);   /* hardware reset */
    GPIOA->BRR = CS;                            /* the only device on the bus */
    cmd(0x11); wait(120);                       /* SLPOUT: the controller needs 120 ms to wake */
    cmd(0x3A); tx(0x05);                        /* COLMOD: 16 bits per pixel */
    cmd(0x36); tx(0x00);                        /* MADCTL: normal orientation */
    cmd(0x29);                                  /* DISPON */

    static const uint16_t bars[8] = { 0xFFFF, 0xFFE0, 0x07FF, 0x07E0, 0xF81F, 0xF800, 0x001F, 0x0000 };
    for (int i = 0; i < 8; i++) fill(i * 16, 0, 16, 160, bars[i]);
    for (;;) { }
}
