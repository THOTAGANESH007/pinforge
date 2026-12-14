#include <stdint.h>
#include "stm32f1.h"
/* 4x4 keypad + LCD1602. Keys you press are shown on line 2; * = backspace, # = clear.
   LCD: RS=PA0 E=PA1 D4..D7=PA2..PA5   Keypad: columns C1..C4 = PA6,PA7,PB0,PB1 (outputs), rows R1..R4 = PB12..PB15 (pull-up inputs) */
static void us(uint32_t n) { for (volatile uint32_t i = 0; i < n; i++); }
static void pulse(void) { GPIOA->BSRR = 2u; us(2); GPIOA->BSRR = 2u << 16; us(2); }
static void put4(uint8_t v) { GPIOA->ODR = (GPIOA->ODR & ~(0xFu << 2)) | ((uint32_t)(v & 15) << 2); pulse(); }
static void send(uint8_t v, int rs) { if (rs) GPIOA->BSRR = 1u; else GPIOA->BSRR = 1u << 16; put4(v >> 4); put4(v & 15); us(8); }
static void cmd(uint8_t c) { send(c, 0); }
static void put(char c) { send((uint8_t)c, 1); }
static void text(const char *s) { while (*s) put(*s++); }
static void at(int col, int row) { cmd(0x80 | ((row ? 0x40 : 0) + col)); }
static void col_low(int c) {                                   /* drive one column low, the others high */
    GPIOA->ODR |= 3u << 6; GPIOB->ODR |= 3u;
    if (c < 2) GPIOA->ODR &= ~(1u << (6 + c)); else GPIOB->ODR &= ~(1u << (c - 2));
}
static int scan(void) {
    static const char K[16] = {'1','2','3','A','4','5','6','B','7','8','9','C','*','0','#','D'};
    int found = -1;
    for (int c = 0; c < 4 && found < 0; c++) {
        col_low(c); us(10); uint32_t r = (GPIOB->IDR >> 12) & 15u;
        for (int rr = 0; rr < 4; rr++) if (!(r & (1u << rr))) { found = K[rr * 4 + c]; break; }
    }
    GPIOA->ODR |= 3u << 6; GPIOB->ODR |= 3u; return found;
}
int main(void) {
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_IOPBEN;
    for (int i = 0; i < 8; i++) gpio_cfg(GPIOA, i, GPIO_OUT_PP_2MHZ);
    gpio_cfg(GPIOB, 0, GPIO_OUT_PP_2MHZ); gpio_cfg(GPIOB, 1, GPIO_OUT_PP_2MHZ);
    for (int i = 12; i < 16; i++) gpio_cfg(GPIOB, i, GPIO_IN_PULL);
    GPIOB->ODR |= 0xF003u;
    us(2000); GPIOA->BSRR = 1u << 16; put4(3); us(200); put4(3); us(50); put4(3); us(50); put4(2);
    cmd(0x28); cmd(0x0C); cmd(0x06); cmd(0x01); us(300);
    at(0, 0); text("Keypad + LCD"); at(0, 1); text("> ");
    char buf[15]; int len = 0, last = -1;
    for (;;) {
        int k = scan();
        if (k != last && k > 0) {
            if (k == '#') len = 0; else if (k == '*') { if (len) len--; } else if (len < 14) buf[len++] = (char)k;
            at(2, 1); for (int i = 0; i < 14; i++) put(i < len ? buf[i] : ' ');
        }
        last = k; us(300);
    }
}
