/* Dosing and motion cell: a lid opens on a linear actuator, a valve servo opens, a peristaltic pump doses 20 ml, a brushless mixer stirs, the lid
   closes and a lamp heater warms up on an AC dimmer. Then it starts again.
     PCA9685 (16-channel PWM): VCC 3.3 V, GND, SCL PB6, SDA PB7 (I2C1, 100 kHz), address 40h; V+ (the green terminal) from the 5 V supply for the
       servo. 50 Hz: PRE_SCALE = 121. Channel 0 = the ESC's throttle (1.0-2.0 ms), channel 1 = the valve servo (1.0 ms shut, 2.0 ms open).
     HW 30A ESC: BAT+ / BAT- from the 11.1 V battery (3 cells); its servo lead: SIG to the PCA9685's PWM0, GND to G0 (its red 5V wire stays free);
       A, B, C to the A2212 motor. It arms when it sees 1.0 ms pulses at power-up (the tune, 3 beeps for 3 cells, a long beep).
     G928 peristaltic pump: + from the 12 V supply, - to the IRLZ44N's drain; source to GND; gate from PA8 = TIM1 channel 1 (10 k from gate to
       source keeps it off while the pin is not yet an output; 1 kHz PWM, 100 % =
       500 ml/min = 8.33 ml a second: 20 ml = 2.4 s).
     Linear actuator: on a BTS7960 (B+ / B- from the 12 V supply, VCC 3.3 V, GND): R_EN and L_EN on PB12, RPWM PB13 (out), LPWM PB14 (in). About
       10 mm a second: 4 s = 40 mm, enough to open the lid; it stops by itself at its ends.
     Sunrom 1289 AC dimmer: +5V, GND, RX-I from PA2 (USART2 TX, 9600 baud): one byte per level, 0 = off, 255 = full (D0-D7 left open).
   Messages on USART1 (PA9) at 115200 baud. Try it: change the actuator's load, the pump's bottle, the propeller; watch the parts move. */
#include <stdint.h>
#include "stm32f1.h"

static volatile uint32_t ms; void SysTick_Handler(void) { ms++; }
static void delay_ms(uint32_t d) { uint32_t t = ms + d; while ((int32_t)(ms - t) < 0) __asm volatile ("wfi"); }   /* sleep between SysTicks */
static void putc_(char c) { while (!(USART1->SR & USART_SR_TXE)); USART1->DR = (uint32_t)c; }
static void puts_(const char *s) { while (*s) putc_(*s++); }
static void putn(int32_t v, int dec) {
    if (v < 0) { putc_('-'); v = -v; }
    char b[14]; int i = 0;
    for (int k = 0; k < dec; k++) { b[i++] = (char)('0' + v % 10); v /= 10; }
    if (dec) b[i++] = '.';
    do { b[i++] = (char)('0' + v % 10); v /= 10; } while (v);
    while (i) putc_(b[--i]);
}
static void step(const char *s) { putc_('['); putn((int32_t)ms / 100, 1); puts_(" s] "); puts_(s); puts_("\r\n"); }

/* ---- I2C1 master (100 kHz): 0 = ok ---- */
#define TIMEOUT 20000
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
static int i2c_read1(uint8_t a7, uint8_t *d) {                    /* one byte: ACK off before ADDR is cleared, STOP right after */
    int r; I2C1->CR1 &= ~I2C_CR1_ACK; I2C1->CR1 |= I2C_CR1_START;
    if ((r = wait_flag(I2C_SR1_SB))) return fail(r);
    I2C1->DR = (uint8_t)((a7 << 1) | 1);
    if ((r = wait_flag(I2C_SR1_ADDR))) return fail(r);
    (void)I2C1->SR2; I2C1->CR1 |= I2C_CR1_STOP;
    if ((r = wait_flag(I2C_SR1_RXNE))) return fail(r);
    *d = (uint8_t)I2C1->DR;
    for (int k = TIMEOUT; k && (I2C1->CR1 & I2C_CR1_STOP); k--);
    return 0;
}

/* ---- PCA9685 at 40h ---- */
#define PCA 0x40
static int pca_reg(uint8_t r, uint8_t v) { uint8_t b[2] = { r, v }; return i2c_write(PCA, b, 2); }
static int pca_us(int ch, uint32_t us) {                           /* a pulse of us microseconds every 20 ms: OFF = us x 4096 / 20000 */
    uint32_t off = (us * 4096u + 10000u) / 20000u;
    uint8_t b[5] = { (uint8_t)(0x06 + 4 * ch), 0, 0, (uint8_t)off, (uint8_t)(off >> 8) };   /* ON = 0, OFF = off (auto-increment) */
    return i2c_write(PCA, b, 5);
}
static int pca_init(void) {
    if (pca_reg(0x00, 0x10)) return 0;                              /* sleep (the oscillator off) to set the rate */
    pca_reg(0xFE, 121);                                             /* 25 MHz / (4096 x 122) = 50.0 Hz */
    pca_reg(0x00, 0x20); delay_ms(1);                               /* wake up, auto-increment; 500 us for the oscillator */
    pca_reg(0x00, 0xA0);                                            /* RESTART */
    uint8_t m = 0, r = 0x00; i2c_write(PCA, &r, 1); i2c_read1(PCA, &m);
    return (m & 0x7F) == 0x20;
}

/* ---- the actuator (BTS7960) and the pump (TIM1 CH1 on the MOSFET) ---- */
static void lid(int dir) {                                         /* 1 = open (extend), -1 = close, 0 = stop */
    GPIOB->BSRR = dir > 0 ? (1u << 13 | 1u << 30) : dir < 0 ? (1u << 14 | 1u << 29) : (1u << 29 | 1u << 30);
}
static void pump(int pct) { TIM1->CCR1 = (uint32_t)pct * 10; }
static void dimmer(uint8_t lv) { while (!(USART2->SR & USART_SR_TXE)); USART2->DR = lv; }

int main(void) {
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_IOPBEN | RCC_APB2ENR_AFIOEN | RCC_APB2ENR_USART1EN | RCC_APB2ENR_TIM1EN;
    RCC->APB1ENR |= RCC_APB1ENR_USART2EN | RCC_APB1ENR_I2C1EN;
    gpio_cfg(GPIOA, 9, GPIO_AF_PP_2MHZ); USART1->BRR = 69; USART1->CR1 = USART_CR1_UE | USART_CR1_TE;
    SysTick->LOAD = 8000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;
    gpio_cfg(GPIOA, 2, GPIO_AF_PP_2MHZ); USART2->BRR = 833; USART2->CR1 = USART_CR1_UE | USART_CR1_TE;   /* the dimmer: 9600 */
    gpio_cfg(GPIOB, 6, GPIO_AF_OD_2MHZ); gpio_cfg(GPIOB, 7, GPIO_AF_OD_2MHZ);
    I2C1->CR2 = 8; I2C1->CCR = 40; I2C1->TRISE = 9; I2C1->CR1 = I2C_CR1_PE;
    gpio_cfg(GPIOB, 12, GPIO_OUT_PP_2MHZ); gpio_cfg(GPIOB, 13, GPIO_OUT_PP_2MHZ); gpio_cfg(GPIOB, 14, GPIO_OUT_PP_2MHZ);
    lid(0); GPIOB->BSRR = 1u << 12;                                  /* both half-bridges enabled */
    gpio_cfg(GPIOA, 8, GPIO_AF_PP_2MHZ);                            /* TIM1 CH1: 1 kHz PWM (1 MHz count, 1000 a period) */
    TIM1->PSC = 7; TIM1->ARR = 999; TIM1->CCR1 = 0; TIM1->CCMR1 = 6u << 4 | 1u << 3; TIM1->CCER = 1u; TIM1->BDTR = 1u << 15; TIM1->CR1 = 1u;

    puts_("Dosing cell: PCA9685 (I2C1) -> ESC + A2212 mixer (ch 0) and valve servo (ch 1), G928 pump (PA8), lid actuator (BTS7960), AC dimmer (USART2)\r\n");
    dimmer(0);
    int ok = pca_init();
    puts_(ok ? "PCA9685: 50 Hz, MODE1 = 20h (awake, auto-increment)\r\n" : "PCA9685: no answer (SCL PB6, SDA PB7, VCC, address 40h?)\r\n");
    pca_us(0, 1000); pca_us(1, 1000);                               /* throttle at the bottom: the ESC arms; the valve shut */
    step("ESC: 1.0 ms pulses, waiting for it to arm");
    delay_ms(2500);
    for (int cycle = 1;; cycle++) {
        puts_("--- cycle "); putn(cycle, 0); puts_(" ---\r\n");
        step("lid: opening (actuator out for 4 s)"); lid(1); delay_ms(4000); lid(0);
        step("valve: open (servo 2.0 ms)"); pca_us(1, 2000); delay_ms(500);
        step("pump: dosing 20 ml (100 % for 2.4 s)"); pump(100); delay_ms(2400); pump(0);
        step("valve: shut"); pca_us(1, 1000); delay_ms(300);
        step("mixer: 50 % for 3 s (1.5 ms)"); pca_us(0, 1500); delay_ms(3000); pca_us(0, 1000);
        step("lid: closing (actuator in for 4.5 s)"); lid(-1); delay_ms(4500); lid(0);
        step("heater lamp: up to full in 2 s, then off");
        for (int lv = 0; lv <= 255; lv += 15) { dimmer((uint8_t)lv); delay_ms(120); }
        dimmer(255); delay_ms(1000); dimmer(0);
        step("done");
        delay_ms(1000);
    }
}
