#include <stdint.h>
#include "stm32f1.h"

/* SPI1 drives a 1.8" ST7735 TFT (128 x 160, RGB565): reset and start-up sequence, colour bars, a gradient, text, a frame and a bouncing square (drawn without flicker).
   Wiring: PA5 SPI1_SCK -> SCK, PA7 SPI1_MOSI -> MOSI, PA4 (GPIO) -> CS, PB0 -> DC (A0), PB1 -> RST, LED (backlight) and VCC on 3.3 V, GND. USART1 prints progress (115200 baud).
   DC low = command byte, DC high = parameter / pixel bytes: wait until the last byte is out (TXE = 1, then BSY = 0) before changing DC. Pixels are 2 bytes, high byte first.
   The display only receives: the frames the SPI receives at the same time are not read, so OVR gets set; flush() clears it (read DR, then SR).
   After reset the controller sleeps: SLPOUT (0x11), wait 120 ms, COLMOD 0x05 (16 bit), MADCTL, DISPON (0x29). Then CASET (0x2A), RASET (0x2B), RAMWR (0x2C) and the pixels. */
static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }
static void wait(uint32_t t) { uint32_t e = ms + t; while (ms < e) ; }
static void putc_(char c) { while (!(USART1->SR & USART_SR_TXE)); USART1->DR = c; }
static void puts_(const char *s) { while (*s) putc_(*s++); }
#define DC  (1u << 0)                           /* PB0 */
#define RST (1u << 1)                           /* PB1 */
#define CS  (1u << 4)                           /* PA4 */

static void flush(void) { while (!(SPI1->SR & SPI_SR_TXE)) ; while (SPI1->SR & SPI_SR_BSY) ; (void)SPI1->DR; (void)SPI1->SR; }
static void tx(uint8_t b) { while (!(SPI1->SR & SPI_SR_TXE)) ; SPI1->DR = b; }
static void cmd(uint8_t c) { flush(); GPIOB->BRR = DC; tx(c); flush(); GPIOB->BSRR = DC; }
static void tx16(uint16_t v) { tx(v >> 8); tx(v & 255); }
static void window(int x0, int y0, int x1, int y1) {
    cmd(0x2A); tx16(x0); tx16(x1);
    cmd(0x2B); tx16(y0); tx16(y1);
    cmd(0x2C);
}
static void fill(int x, int y, int w, int h, uint16_t c) {
    window(x, y, x + w - 1, y + h - 1);
    for (int n = w * h; n > 0; n--) tx16(c);
}
static const uint8_t font[8][5] = {             /* P I N F O R G E, columns, bit 0 = top row */
    {0x7F, 0x09, 0x09, 0x09, 0x06}, {0x00, 0x41, 0x7F, 0x41, 0x00}, {0x7F, 0x04, 0x08, 0x10, 0x7F}, {0x7F, 0x09, 0x09, 0x09, 0x01},
    {0x3E, 0x41, 0x41, 0x41, 0x3E}, {0x7F, 0x09, 0x19, 0x29, 0x46}, {0x3E, 0x41, 0x49, 0x49, 0x7A}, {0x7F, 0x49, 0x49, 0x49, 0x41}};
static void glyph(int x, int y, int g, uint16_t fg, uint16_t bg) {     /* 5 x 7 scaled by 2 */
    window(x, y, x + 9, y + 13);
    for (int row = 0; row < 14; row++)
        for (int col = 0; col < 10; col++) tx16(((font[g][col / 2] >> (row / 2)) & 1) ? fg : bg);
}

int main(void) {
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_IOPBEN | RCC_APB2ENR_SPI1EN | RCC_APB2ENR_USART1EN;
    gpio_cfg(GPIOA, 9, GPIO_AF_PP_2MHZ);        /* USART1 TX */
    USART1->BRR = 69; USART1->CR1 = USART_CR1_UE | USART_CR1_TE;
    gpio_cfg(GPIOA, 5, GPIO_AF_PP_50MHZ);       /* SCK  */
    gpio_cfg(GPIOA, 7, GPIO_AF_PP_50MHZ);       /* MOSI */
    GPIOA->BSRR = CS; gpio_cfg(GPIOA, 4, GPIO_OUT_PP_50MHZ);
    GPIOB->BSRR = DC | RST; gpio_cfg(GPIOB, 0, GPIO_OUT_PP_50MHZ); gpio_cfg(GPIOB, 1, GPIO_OUT_PP_2MHZ);
    /* master, software NSS, SCK = PCLK2 / 2 = 4 MHz (the ST7735 takes up to 15 MHz), mode 0, 8-bit frames */
    SPI1->CR1 = SPI_CR1_MSTR | SPI_CR1_SSM | SPI_CR1_SSI | (0u << SPI_CR1_BR_Pos) | SPI_CR1_SPE;
    SysTick->LOAD = 8000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;

    GPIOB->BRR = RST; wait(20); GPIOB->BSRR = RST; wait(150);   /* hardware reset */
    GPIOA->BRR = CS;                            /* the display is the only device: CS low for good */
    cmd(0x01); wait(150);                       /* software reset */
    cmd(0x11); wait(150);                       /* sleep out: the controller needs about 120 ms */
    cmd(0x3A); tx(0x05);                        /* 16 bit pixels */
    cmd(0x36); tx(0x00);                        /* MADCTL: normal orientation, RGB order */
    cmd(0x29); wait(100);                       /* display on */
    puts_("ST7735 on: drawing\r\n");

    fill(0, 0, 128, 160, 0x0000);
    static const uint16_t bars[8] = {0xF800, 0x07E0, 0x001F, 0xFFE0, 0x07FF, 0xF81F, 0xFFFF, 0x8410};
    for (int i = 0; i < 8; i++) fill(i * 16, 4, 16, 40, bars[i]);
    window(0, 48, 127, 63);                     /* blue -> red gradient */
    for (int y = 0; y < 16; y++) for (int x = 0; x < 128; x++) { uint16_t r = x * 31 / 127, b = 31 - r; tx16((r << 11) | b); }
    for (int g = 0; g < 8; g++) glyph(16 + g * 12, 72, g, 0xFFFF, 0x0000);
    fill(0, 0, 128, 1, 0x07E0); fill(0, 159, 128, 1, 0x07E0); fill(0, 0, 1, 160, 0x07E0); fill(127, 0, 1, 160, 0x07E0);
    flush();
    puts_("done, animating\r\n");

    int x = 20, y = 110, dx = 3, dy = 2;
    for (;;) {
        int nx = x + dx, ny = y + dy;
        if (nx < 3 || nx > 116) { dx = -dx; nx = x + dx; }
        if (ny < 100 || ny > 148) { dy = -dy; ny = y + dy; }
        /* one window that covers the old and the new square, streamed once: the square is never erased on the screen before it is drawn again (no flicker) */
        int x0 = x < nx ? x : nx, y0 = y < ny ? y : ny, x1 = (x > nx ? x : nx) + 7, y1 = (y > ny ? y : ny) + 7;
        window(x0, y0, x1, y1);
        for (int py = y0; py <= y1; py++)
            for (int px = x0; px <= x1; px++)
                tx16((px >= nx && px < nx + 8 && py >= ny && py < ny + 8) ? 0xFFE0 : 0x0000);
        x = nx; y = ny;
        wait(20);
    }
}
