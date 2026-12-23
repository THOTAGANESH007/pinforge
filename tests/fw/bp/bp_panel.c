/* Parts group 8 test: LCD 20x4 in 4-bit mode (RS PA0, E PA1, D4-D7 PA2-PA5, R/W on PA7 or GND), an 8-way DIP switch (switches 1-4 on
   PB12-PB15, pull-ups), a 4-channel relay module (IN1-IN4 on PB5-PB8, low = on) and a TB6612FNG (STBY PB10, AI1 PB0, AI2 PB1, PWMA = TIM3_CH1
   on PA6 at 20 kHz). Variants: -DBF reads the busy flag (R/W on PA7) instead of waiting; -DNODELAY sends everything without waiting;
   -DSHORTE keeps E high for only one instruction; -DNOSTBY leaves STBY low. */
#include <stdint.h>
#include "stm32f1.h"
static volatile uint32_t ms; void SysTick_Handler(void) { ms++; }
static void delay_ms(uint32_t d) { uint32_t t = ms + d; while ((int32_t)(ms - t) < 0) { } }
static void delay_us(uint32_t us) { for (volatile uint32_t i = 0; i < us; i++) { } }   /* about 1.1 us a turn at 8 MHz */
volatile uint32_t res[8];

static void e_pulse(void) {
    GPIOA->BSRR = 1u << 1;
#ifndef SHORTE
    __asm volatile ("nop\n nop\n nop\n nop");
#endif
    GPIOA->BRR = 1u << 1;
}
static void lcd_nib(uint8_t n) { GPIOA->BSRR = ((uint32_t)(n & 15) << 2) | ((uint32_t)(~n & 15) << 18); e_pulse(); }
#ifdef BF
static uint8_t lcd_read(int rs) {                       /* D4-D7 as inputs, R/W high, two E pulses: high nibble, then low nibble */
    uint8_t v = 0;
    for (int p = 2; p < 6; p++) gpio_cfg(GPIOA, p, GPIO_IN_FLOATING);
    if (rs) GPIOA->BSRR = 1; else GPIOA->BRR = 1;
    GPIOA->BSRR = 1u << 7;
    for (int k = 0; k < 2; k++) { GPIOA->BSRR = 1u << 1; __asm volatile ("nop\n nop\n nop\n nop"); v = (uint8_t)((v << 4) | ((GPIOA->IDR >> 2) & 15)); GPIOA->BRR = 1u << 1; __asm volatile ("nop\n nop"); }
    GPIOA->BRR = 1u << 7;
    for (int p = 2; p < 6; p++) gpio_cfg(GPIOA, p, GPIO_OUT_PP_2MHZ);
    return v;
}
static void lcd_wait(void) { int n = 0; while (lcd_read(0) & 0x80) n++; res[5] += (uint32_t)n; }
#else
static void lcd_wait(void) { }
#endif
static void lcd_byte(uint8_t v, int rs) {
    lcd_wait();
    if (rs) GPIOA->BSRR = 1; else GPIOA->BRR = 1;
    lcd_nib(v >> 4); lcd_nib(v & 15);
#if !defined(BF) && !defined(NODELAY)
    delay_us(45);
#endif
}
static void lcd_cmd(uint8_t c) { lcd_byte(c, 0);
#if !defined(BF) && !defined(NODELAY)
    if (c < 4) delay_ms(3);          /* clear and home take 1.52 ms: delay_ms(2) can be as short as 1 ms */
#endif
}
static void lcd_init(void) {
    delay_ms(50); lcd_nib(3); delay_ms(5); lcd_nib(3); delay_us(150); lcd_nib(3); delay_us(50); lcd_nib(2); delay_us(50);   /* now in 4-bit mode */
    lcd_cmd(0x28); lcd_cmd(0x0C); lcd_cmd(0x06); lcd_cmd(0x01);
}
static const uint8_t row_addr[4] = { 0x00, 0x40, 0x14, 0x54 };
static void lcd_at(int r, int c) { lcd_cmd((uint8_t)(0x80 | (row_addr[r] + c))); }
static void lcd_str(const char *s) { while (*s) lcd_byte((uint8_t)*s++, 1); }

int main(void) {
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_IOPBEN | RCC_APB2ENR_AFIOEN; RCC->APB1ENR |= RCC_APB1ENR_TIM3EN;
    SysTick->LOAD = 8000 - 1; SysTick->CTRL = 7;
    for (int p = 0; p < 6; p++) gpio_cfg(GPIOA, p, GPIO_OUT_PP_2MHZ);
    GPIOA->BRR = 1u << 7; gpio_cfg(GPIOA, 7, GPIO_OUT_PP_2MHZ);
    for (int p = 12; p < 16; p++) { gpio_cfg(GPIOB, p, GPIO_IN_PULL); GPIOB->BSRR = 1u << p; }
    for (int p = 5; p < 9; p++) { GPIOB->BSRR = 1u << p; gpio_cfg(GPIOB, p, GPIO_OUT_PP_2MHZ); }      /* relays off: IN high */
    gpio_cfg(GPIOB, 0, GPIO_OUT_PP_2MHZ); gpio_cfg(GPIOB, 1, GPIO_OUT_PP_2MHZ); gpio_cfg(GPIOB, 10, GPIO_OUT_PP_2MHZ);
    gpio_cfg(GPIOA, 6, GPIO_AF_PP_2MHZ);
    TIM3->PSC = 0; TIM3->ARR = 399; TIM3->CCR1 = 240; TIM3->CCMR1 = (6u << 4) | (1u << 3); TIM3->CCER = 1; TIM3->EGR = 1; TIM3->CR1 = (1u << 7) | 1;   /* 20 kHz, 60 % */
    lcd_init();
    lcd_at(0, 0); lcd_str("PinForge LCD 20x4");
    lcd_at(1, 0); lcd_str("line 2 at 40h");
    lcd_at(2, 0); lcd_str("line 3 at 14h");
    lcd_at(3, 0); lcd_str("DIP:");
#ifndef NOSTBY
    GPIOB->BSRR = 1u << 10;
#endif
    GPIOB->BSRR = (1u << 0) | (1u << (1 + 16));              /* AI1 high, AI2 low: CW */
    res[0] = 1;
    for (;;) {
        uint32_t d = (~GPIOB->IDR >> 12) & 15;
        lcd_at(3, 5); for (int i = 3; i >= 0; i--) lcd_byte((d >> i) & 1 ? '1' : '0', 1);
        GPIOB->BSRR = ((d & 15) << (5 + 16)) | ((~d & 15) << 5);  /* switch k on -> IN k low -> relay k on */
        res[1] = d; res[2]++;
        delay_ms(20);
    }
}
