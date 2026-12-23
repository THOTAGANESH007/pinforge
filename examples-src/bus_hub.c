/* I2C hub with an RS-232 log: two light sensors with the SAME address behind a TCA9548A mux, a 5 V LCD 20x4 behind a level shifter,
   and a log to a PC over RS-232 (MAX3232).
     I2C1 on PB6 (SCL) / PB7 (SDA), 100 kHz (the LCD's PCF8574 runs at most 100 kHz).
     TCA9548A at 70h (A0-A2 open), 3.3 V: channel 0 = light sensor A, channel 1 = light sensor B. Both BH1750 sit at 23h: only the mux lets
       the program talk to one at a time. A channel switches when the STOP after the control byte has been sent.
     LCD 20x4 with its I2C backpack at 27h needs 5 V and sees a 1 only above 0.7 x 5 V = 3.5 V, so it sits on the HV side of a BSS138 level
       shifter (LV1 / LV2 = PB6 / PB7, HV1 / HV2 = the LCD's SCL / SDA).
     MAX3232 board at 3.3 V: its TXD to PA10 (USART1 RX), its RXD to PA9 (USART1 TX). The PC terminal is set to 9600 baud 8N1.
   Every second: both sensors are read, shown on the LCD and sent to the PC as "n,luxA,luxB". The PC can send "p" (pause the log) or "g" (go on).
   CPU at 8 MHz (internal RC). */
#include <stdint.h>
#include "stm32f1.h"

static volatile uint32_t ms; void SysTick_Handler(void) { ms++; }
static void delay_ms(uint32_t d) { uint32_t t = ms + d; while ((int32_t)(ms - t) < 0) { } }

/* ---- USART1, 9600 8N1; received characters come in under interrupt ---- */
static void putc_(char c) { while (!(USART1->SR & USART_SR_TXE)); USART1->DR = (uint8_t)c; }
static void puts_(const char *s) { while (*s) putc_(*s++); }
static void putn(uint32_t v) { char b[10]; int i = 0; do { b[i++] = (char)('0' + v % 10); v /= 10; } while (v); while (i) putc_(b[--i]); }
static volatile char pc_cmd;
void USART1_IRQHandler(void) { if (USART1->SR & USART_SR_RXNE) { char c = (char)USART1->DR; if (c == 'p' || c == 'g') pc_cmd = c; } }

/* ---- I2C1 master (PB6 SCL, PB7 SDA): 0 = ok, 1 = NACK, 2 = bus fault ---- */
#define TIMEOUT 30000
static int wait_flag(uint32_t f) {
    for (int n = TIMEOUT; n; n--) { uint32_t s = I2C1->SR1; if (s & f) return 0; if (s & I2C_SR1_AF) return 1; if (s & (1u << 9)) return 2; }
    return 2;
}
static void stop(void) { I2C1->CR1 |= I2C_CR1_STOP; for (int n = TIMEOUT; n && (I2C1->CR1 & I2C_CR1_STOP); n--); }
static int fail(int r) { if (r == 1) { I2C1->SR1 &= ~I2C_SR1_AF; stop(); } else { I2C1->CR1 &= ~I2C_CR1_PE; I2C1->CR1 |= I2C_CR1_PE; } return r; }
static int i2c_write(uint8_t a7, const uint8_t *d, int n) {
    int r; I2C1->CR1 |= I2C_CR1_START;
    if ((r = wait_flag(I2C_SR1_SB))) return fail(r);
    I2C1->DR = (uint8_t)(a7 << 1);
    if ((r = wait_flag(I2C_SR1_ADDR))) return fail(r);
    (void)I2C1->SR2;
    for (int i = 0; i < n; i++) { if ((r = wait_flag(I2C_SR1_TXE))) return fail(r); I2C1->DR = d[i]; }
    if ((r = wait_flag(I2C_SR1_BTF))) return fail(r);
    stop(); return 0;
}
static int i2c_read2(uint8_t a7, uint8_t *d) {                 /* two bytes: the POS / ACK sequence of RM0008 */
    int r; I2C1->CR1 |= I2C_CR1_ACK | I2C_CR1_POS; I2C1->CR1 |= I2C_CR1_START;
    if ((r = wait_flag(I2C_SR1_SB))) { I2C1->CR1 &= ~I2C_CR1_POS; return fail(r); }
    I2C1->DR = (uint8_t)((a7 << 1) | 1);
    if ((r = wait_flag(I2C_SR1_ADDR))) { I2C1->CR1 &= ~I2C_CR1_POS; return fail(r); }
    (void)I2C1->SR2; I2C1->CR1 &= ~I2C_CR1_ACK;
    if ((r = wait_flag(I2C_SR1_BTF))) { I2C1->CR1 &= ~I2C_CR1_POS; return fail(r); }
    I2C1->CR1 |= I2C_CR1_STOP; d[0] = (uint8_t)I2C1->DR; d[1] = (uint8_t)I2C1->DR;
    for (int k = TIMEOUT; k && (I2C1->CR1 & I2C_CR1_STOP); k--);
    I2C1->CR1 &= ~I2C_CR1_POS; return 0;
}

/* ---- TCA9548A mux and the two BH1750 ---- */
#define MUX 0x70
#define BH  0x23
static int mux(uint8_t ch_mask) { return i2c_write(MUX, &ch_mask, 1); }
static int bh_start(void) { uint8_t c = 0x01; if (i2c_write(BH, &c, 1)) return 1; c = 0x10; return i2c_write(BH, &c, 1); }   /* power on, continuous high-res */
static int bh_lux(uint32_t *lux) { uint8_t d[2] = { 0, 0 }; if (i2c_read2(BH, d)) return 1; *lux = (((uint32_t)d[0] << 8 | d[1]) * 10 + 6) / 12; return 0; }

/* ---- LCD 20x4 on its PCF8574 backpack: P0 RS, P1 RW, P2 E, P3 backlight, P4-P7 D4-D7 (each I2C byte takes 0.1 ms, longer than the LCD's 37 us) ---- */
#define LCD 0x27
static void pcf(uint8_t v) { i2c_write(LCD, &v, 1); }
static void nib(uint8_t n, uint8_t rs) { uint8_t b = (uint8_t)((n << 4) | 0x08 | rs); pcf((uint8_t)(b | 4)); pcf(b); }
static void lcd_byte(uint8_t v, uint8_t rs) { nib(v >> 4, rs); nib(v & 15, rs); }
static void lcd_init(void) {
    delay_ms(50); nib(3, 0); delay_ms(5); nib(3, 0); delay_ms(1); nib(3, 0); nib(2, 0);       /* HD44780: into 4-bit mode */
    lcd_byte(0x28, 0); lcd_byte(0x0C, 0); lcd_byte(0x06, 0); lcd_byte(0x01, 0); delay_ms(3);   /* 2 lines, display on, clear (1.52 ms) */
}
static const uint8_t row_addr[4] = { 0x00, 0x40, 0x14, 0x54 };       /* a 20x4 glass: rows 1-4 start at these DDRAM addresses */
static void lcd_at(int r, int c) { lcd_byte((uint8_t)(0x80 | (row_addr[r] + c)), 0); }
static void lcd_str(const char *s) { while (*s) lcd_byte((uint8_t)*s++, 1); }
static void lcd_num(uint32_t v, int w) { char b[8]; int i = 0; do { b[i++] = (char)('0' + v % 10); v /= 10; } while (v && i < 7); while (w-- > i) lcd_byte(' ', 1); while (i) lcd_byte((uint8_t)b[--i], 1); }

int main(void) {
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_IOPBEN | RCC_APB2ENR_AFIOEN | RCC_APB2ENR_USART1EN; RCC->APB1ENR |= RCC_APB1ENR_I2C1EN;
    SysTick->LOAD = 8000 - 1; SysTick->CTRL = 7;
    gpio_cfg(GPIOA, 9, GPIO_AF_PP_2MHZ); gpio_cfg(GPIOA, 10, GPIO_IN_FLOATING);
    USART1->BRR = 833; USART1->CR1 = USART_CR1_UE | USART_CR1_TE | USART_CR1_RE | USART_CR1_RXNEIE; NVIC_EnableIRQ(USART1_IRQn);   /* 8 MHz / 9600 */
    gpio_cfg(GPIOB, 6, GPIO_AF_OD_2MHZ); gpio_cfg(GPIOB, 7, GPIO_AF_OD_2MHZ);
    I2C1->CR2 = 8; I2C1->CCR = 40; I2C1->TRISE = 9; I2C1->CR1 = I2C_CR1_PE;                  /* 100 kHz at 8 MHz */

    lcd_init();
    lcd_at(0, 0); lcd_str("I2C hub + RS-232 log");
    int ok_a = !mux(1u << 0) && !bh_start(), ok_b = !mux(1u << 1) && !bh_start();
    mux(0);
    puts_("bus hub: mux 70h "); puts_(ok_a || ok_b ? "found" : "NOT found");
    puts_(", sensor A "); puts_(ok_a ? "ok" : "missing"); puts_(", sensor B "); puts_(ok_b ? "ok" : "missing"); puts_("\r\n");
    delay_ms(200);                                       /* the first high-res measurement takes 120 ms */

    uint32_t n = 0; int paused = 0;
    for (;;) {
        uint32_t a = 0, b = 0;
        int ea = mux(1u << 0) || bh_lux(&a);
        int eb = mux(1u << 1) || bh_lux(&b);
        mux(0);                                          /* both channels off again */
        if (pc_cmd) { paused = pc_cmd == 'p'; pc_cmd = 0; }
        lcd_at(1, 0); lcd_str("Light A "); if (ea) lcd_str("  --- "); else lcd_num(a, 6); lcd_str(" lx");
        lcd_at(2, 0); lcd_str("Light B "); if (eb) lcd_str("  --- "); else lcd_num(b, 6); lcd_str(" lx");
        lcd_at(3, 0);
        if (paused) lcd_str("PC log: paused      ");
        else { n++; lcd_str("PC log: line "); lcd_num(n, 6); putn(n); putc_(','); putn(a); putc_(','); putn(b); puts_("\r\n"); }
        delay_ms(1000);
    }
}
