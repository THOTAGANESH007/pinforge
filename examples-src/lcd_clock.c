#include <stdint.h>
#include "stm32f1.h"
/* LCD1602 (4-bit): RS=PA0  E=PA1  D4..D7=PA2..PA5  — shows a title and an uptime counter. */
static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }
static void delay_us(uint32_t us) { for (volatile uint32_t i = 0; i < us; i++); }
static void pulse(void) { GPIOA->BSRR = 2u; delay_us(2); GPIOA->BSRR = 2u << 16; delay_us(2); }
static void put4(uint8_t v) { GPIOA->ODR = (GPIOA->ODR & ~(0xFu << 2)) | ((uint32_t)(v & 15) << 2); pulse(); }
static void send(uint8_t v, int rs) { if (rs) GPIOA->BSRR = 1u; else GPIOA->BSRR = 1u << 16; put4(v >> 4); put4(v & 15); delay_us(8); }
static void cmd(uint8_t c) { send(c, 0); }
static void put(char c) { send((uint8_t)c, 1); }
static void text(const char *s) { while (*s) put(*s++); }
static void goto_xy(int col, int row) { cmd(0x80 | ((row ? 0x40 : 0) + col)); }
static void lcd_init(void) {
    delay_us(2000); GPIOA->BSRR = 1u << 16;
    put4(3); delay_us(200); put4(3); delay_us(50); put4(3); delay_us(50); put4(2);   /* enter 4-bit mode */
    cmd(0x28); cmd(0x0C); cmd(0x06); cmd(0x01); delay_us(300);
}
int main(void) {
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN;
    for (int i = 0; i < 6; i++) gpio_cfg(GPIOA, i, GPIO_OUT_PP_2MHZ);
    SysTick->LOAD = 8000 - 1; SysTick->CTRL = 7;                       /* 1 ms tick */
    lcd_init();
    static const uint8_t heart[8] = {0, 10, 31, 31, 14, 4, 0, 0};
    cmd(0x40); for (int i = 0; i < 8; i++) put((char)heart[i]);           /* custom character 0 */
    goto_xy(0, 0); text("Hello, PinForge!");
    uint32_t shown = 99999;
    for (;;) {
        uint32_t s = ms / 1000;
        if (s != shown) {
            shown = s; goto_xy(0, 1); text("Uptime: ");
            char b[6]; int n = 0; uint32_t v = s; do { b[n++] = (char)('0' + v % 10); v /= 10; } while (v);
            while (n) put(b[--n]);
            text(" s  "); put(0);
        }
    }
}
