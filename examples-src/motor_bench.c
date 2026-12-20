/* Motor test bench: a 12 V DC motor's speed measured two ways, its shaft angle, and its current, voltage and power.
     Motor: 12 V DC motor, low side IRLZ44N MOSFET with its gate on PA6 = TIM3 channel 1 PWM at 1 kHz (10 k gate to GND keeps it off at reset).
     INA226 (CJMCU-226): 3.3 V, I2C2 (PB10 SCL, PB11 SDA), address 40h. The 12 V supply goes into IN+, IN- to the motor; VBS to IN- (the motor's
       voltage). Calibration 512 for 0.1 mA a bit with its 0.1 ohm shunt; 4 samples averaged.
     AS5600 (magnet on the shaft): 3.3 V, the same I2C2 bus, address 36h, DIR to GND (the angle grows clockwise). ANGLE (0Eh-0Fh), STATUS (0Bh).
     A3144 hall switch (KY-003): 5 V, a magnet on the shaft's disc: S on PB6 (5 V tolerant), one LOW pulse a turn.
     Slotted optical sensor (LM393): 3.3 V, a 20-slot disc on the shaft: D0 on PA1, 20 pulses a turn.
   Speed: TIM2 counts 10 kHz (0.1 ms); a falling edge on PA1 (EXTI1) or PB6 (EXTI6) takes the time since the last one: r/min = 600000 / (pulses a turn
   x the period in 0.1 ms). No pulse for a second = stopped.
   The bench runs a cycle: 30 % for 3 s, 60 % for 3 s, 100 % for 4 s, off for 3 s. Above 700 mA (a jam: try the motor's mechanical load) the motor is
   stopped for good. Messages on USART1 (PA9) at 115200 baud, twice a second. */
#include <stdint.h>
#include "stm32f1.h"

static volatile uint32_t ms; void SysTick_Handler(void) { ms++; }
static void delay_ms(uint32_t d) { uint32_t t = ms + d; while ((int32_t)(ms - t) < 0) { } }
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

/* ---- speed from the pulse periods (TIM2 at 10 kHz) ---- */
static volatile uint16_t t_slot, t_hall, per_slot, per_hall; static volatile uint32_t ms_slot, ms_hall, n_slot, n_hall;
void EXTI1_IRQHandler(void) { EXTI->PR = 1u << 1; uint16_t t = (uint16_t)TIM2->CNT; if (n_slot) per_slot = (uint16_t)(t - t_slot); t_slot = t; ms_slot = ms; n_slot++; }
void EXTI9_5_IRQHandler(void) { EXTI->PR = 1u << 6; uint16_t t = (uint16_t)TIM2->CNT; if (n_hall) per_hall = (uint16_t)(t - t_hall); t_hall = t; ms_hall = ms; n_hall++; }
static uint32_t rpm_of(uint16_t per, uint32_t last, uint32_t n, uint32_t per_turn) {
    if (n < 2 || ms - last > 1000 || !per) return 0;
    return 600000u / (per_turn * per);
}

/* ---- I2C2 master, 100 kHz: 0 = ok, 1 = NACK, 2 = bus fault ---- */
#define TIMEOUT 30000
static int wait_flag(uint32_t f) {
    for (int n = TIMEOUT; n; n--) { uint32_t s = I2C2->SR1; if (s & f) return 0; if (s & I2C_SR1_AF) return 1; if (s & (1u << 9)) return 2; }
    return 2;
}
static void stop(void) { I2C2->CR1 |= I2C_CR1_STOP; for (int n = TIMEOUT; n && (I2C2->CR1 & I2C_CR1_STOP); n--); }
static int fail(int r) { if (r == 1) { I2C2->SR1 &= ~I2C_SR1_AF; stop(); } else { I2C2->CR1 &= ~I2C_CR1_PE; I2C2->CR1 |= I2C_CR1_PE; } return r; }
static int i2c_write(uint8_t a7, const uint8_t *d, int n, int with_stop) {
    int r; I2C2->CR1 |= I2C_CR1_START;
    if ((r = wait_flag(I2C_SR1_SB))) return fail(r);
    I2C2->DR = (uint8_t)(a7 << 1);
    if ((r = wait_flag(I2C_SR1_ADDR))) return fail(r);
    (void)I2C2->SR2;
    for (int i = 0; i < n; i++) { if ((r = wait_flag(I2C_SR1_TXE))) return fail(r); I2C2->DR = d[i]; }
    if (n && (r = wait_flag(I2C_SR1_BTF))) return fail(r);
    if (with_stop) stop();
    return 0;
}
static int i2c_read(uint8_t a7, uint8_t *d, int n) {      /* the three receive sequences of RM0008 (n = 1, 2, more) */
    int r; I2C2->CR1 |= I2C_CR1_ACK; if (n == 2) I2C2->CR1 |= I2C_CR1_POS;
    I2C2->CR1 |= I2C_CR1_START;
    if ((r = wait_flag(I2C_SR1_SB))) { I2C2->CR1 &= ~I2C_CR1_POS; return fail(r); }
    I2C2->DR = (uint8_t)((a7 << 1) | 1);
    if ((r = wait_flag(I2C_SR1_ADDR))) { I2C2->CR1 &= ~I2C_CR1_POS; return fail(r); }
    if (n == 1) { I2C2->CR1 &= ~I2C_CR1_ACK; (void)I2C2->SR2; I2C2->CR1 |= I2C_CR1_STOP; if ((r = wait_flag(I2C_SR1_RXNE))) return fail(r); d[0] = (uint8_t)I2C2->DR; }
    else if (n == 2) { (void)I2C2->SR2; I2C2->CR1 &= ~I2C_CR1_ACK; if ((r = wait_flag(I2C_SR1_BTF))) return fail(r); I2C2->CR1 |= I2C_CR1_STOP; d[0] = (uint8_t)I2C2->DR; d[1] = (uint8_t)I2C2->DR; }
    else {
        (void)I2C2->SR2;
        while (n > 3) { if ((r = wait_flag(I2C_SR1_BTF))) return fail(r); *d++ = (uint8_t)I2C2->DR; n--; }
        if ((r = wait_flag(I2C_SR1_BTF))) return fail(r);
        I2C2->CR1 &= ~I2C_CR1_ACK; *d++ = (uint8_t)I2C2->DR; I2C2->CR1 |= I2C_CR1_STOP; *d++ = (uint8_t)I2C2->DR;
        if ((r = wait_flag(I2C_SR1_RXNE))) return fail(r);
        *d++ = (uint8_t)I2C2->DR;
    }
    for (int k = TIMEOUT; k && (I2C2->CR1 & I2C_CR1_STOP); k--);
    I2C2->CR1 &= ~I2C_CR1_POS; return 0;
}
static int rd(uint8_t a7, uint8_t reg, uint8_t *d, int n) { int r = i2c_write(a7, &reg, 1, 0); return r ? r : i2c_read(a7, d, n); }
static int ina_wr(uint8_t reg, uint16_t v) { uint8_t b[3] = { reg, (uint8_t)(v >> 8), (uint8_t)v }; return i2c_write(0x40, b, 3, 1); }
static int ina_rd(uint8_t reg, int16_t *v) { uint8_t b[2]; int r = rd(0x40, reg, b, 2); if (!r) *v = (int16_t)((b[0] << 8) | b[1]); return r; }

static void duty(uint32_t pct) { TIM3->CCR1 = pct * 10; }   /* ARR = 999 */

int main(void) {
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_IOPBEN | RCC_APB2ENR_USART1EN | RCC_APB2ENR_AFIOEN;
    RCC->APB1ENR |= RCC_APB1ENR_TIM2EN | RCC_APB1ENR_TIM3EN | RCC_APB1ENR_I2C2EN;
    gpio_cfg(GPIOA, 9, GPIO_AF_PP_2MHZ); USART1->BRR = 69; USART1->CR1 = USART_CR1_UE | USART_CR1_TE;
    SysTick->LOAD = 8000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;

    /* motor PWM: TIM3 channel 1 on PA6, 8 MHz / 8 = 1 MHz, 1000 steps = 1 kHz */
    gpio_cfg(GPIOA, 6, GPIO_AF_PP_2MHZ);
    TIM3->PSC = 7; TIM3->ARR = 999; TIM3->CCR1 = 0; TIM3->CCMR1 = (6u << 4) | (1u << 3); TIM3->CCER = 1; TIM3->CR1 = (1u << 7) | 1;
    /* TIM2 free-running at 10 kHz for the pulse periods */
    TIM2->PSC = 799; TIM2->ARR = 0xFFFF; TIM2->EGR = 1; TIM2->CR1 = 1;
    /* the pulse inputs: PA1 (slotted sensor, its own pull-up) and PB6 (hall board, its own pull-up), falling edges */
    gpio_cfg(GPIOA, 1, GPIO_IN_FLOATING); gpio_cfg(GPIOB, 6, GPIO_IN_FLOATING);
    AFIO->EXTICR[0] = (AFIO->EXTICR[0] & ~(0xFu << 4)) | (0u << 4);      /* EXTI1 = PA1 */
    AFIO->EXTICR[1] = (AFIO->EXTICR[1] & ~(0xFu << 8)) | (1u << 8);      /* EXTI6 = PB6 */
    EXTI->FTSR |= (1u << 1) | (1u << 6); EXTI->IMR |= (1u << 1) | (1u << 6);
    NVIC_EnableIRQ(EXTI1_IRQn); NVIC_EnableIRQ(EXTI9_5_IRQn);
    /* I2C2 at 100 kHz for the INA226 and the AS5600 */
    gpio_cfg(GPIOB, 10, GPIO_AF_OD_50MHZ); gpio_cfg(GPIOB, 11, GPIO_AF_OD_50MHZ);
    I2C2->CR2 = 8; I2C2->CCR = 40; I2C2->TRISE = 9; I2C2->CR1 = I2C_CR1_PE;

    puts_("Motor bench: PWM on PA6, INA226 + AS5600 on I2C2, hall switch PB6 (1 a turn), slotted sensor PA1 (20 a turn)\r\n");
    delay_ms(20);
    int16_t id = 0;
    if (ina_rd(0xFE, &id) || (uint16_t)id != 0x5449) puts_("INA226 does not answer at 40h\r\n");
    ina_wr(0x00, 0x4327);                                     /* 4 samples averaged, 1.1 ms each, shunt and bus continuous */
    ina_wr(0x05, 512);                                        /* CAL = 0.00512 / (0.1 mA x 0.1 ohm) */
    { uint8_t s; if (rd(0x36, 0x0B, &s, 1)) puts_("AS5600 does not answer at 36h\r\n"); else if (!(s & 0x20)) puts_("AS5600: no magnet\r\n"); }

    static const uint8_t pct[4] = { 30, 60, 100, 0 }; static const uint16_t len[4] = { 3000, 3000, 4000, 3000 };
    int step = 0, jam = 0; uint32_t t_step = ms, t_print = ms;
    duty(pct[0]);
    for (;;) {
        if (!jam && ms - t_step >= len[step]) { t_step = ms; step = (step + 1) & 3; duty(pct[step]); }
        if (ms - t_print < 500) continue;
        t_print = ms;
        int16_t cur = 0, bus = 0, pw = 0; uint8_t a[2] = { 0, 0 };
        int e = ina_rd(0x04, &cur) | ina_rd(0x02, &bus) | ina_rd(0x03, &pw);
        int ea = rd(0x36, 0x0E, a, 2);
        uint32_t ang10 = (uint32_t)(((a[0] & 0x0F) << 8) | a[1]) * 3600u / 4096u;
        puts_("duty "); putn(jam ? 0 : pct[step], 0); puts_(" %  speed "); putn((int32_t)rpm_of(per_slot, ms_slot, n_slot, 20), 0); puts_(" r/min (slots), ");
        putn((int32_t)rpm_of(per_hall, ms_hall, n_hall, 1), 0); puts_(" r/min (hall)  angle ");
        if (ea) puts_("--"); else putn((int32_t)ang10, 1);
        if (e) puts_("  INA226 error"); else { puts_("  I "); putn(cur, 1); puts_(" mA  V "); putn((int32_t)bus * 125 / 100, 3); puts_(" V  P "); putn((int32_t)(uint16_t)pw * 25 / 10, 0); puts_(" mW"); }
        puts_("\r\n");
        if (!jam && !e && cur > 7000) { jam = 1; duty(0); puts_("JAM: motor current above 700 mA, motor stopped\r\n"); }
    }
}
