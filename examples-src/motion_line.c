/* Motion line: a conveyor (a 12 V gear motor with an encoder) runs at a set speed under a PI loop, an indexing table (a NEMA 17 stepper on a
   TMC2209) turns one revolution every 3 s, the mains is watched by a zero-cross board and stops the line when it goes, and a DAC gives the
   conveyor's speed as 0-3.3 V for a panel meter or a PLC.
     TMC2209 (Adafruit board): VDD 3.3 V; motor supply + / - from the 12 V supply; 1A / 1B to the motor's A+ / A-, 2A / 2B to B+ / B-. STEP from PA8
       (TIM1 channel 1: one pulse a microstep, counted by the update interrupt), DIR from PB12, EN from PB13 (low = on). UART (one wire): PA2
       (USART2 TX) through 1 k to its UART pin, PA3 (USART2 RX) straight to it, 115200 baud. The program hears its own bytes back (the echo) and
       skips them. At the start: GCONF = C0h (UART pin only for the UART, microsteps from MRES), CHOPCONF MRES = 5 (1/8 step), IHOLD_IRUN; then
       IFCNT must have gone up by 3. MS1 / MS2 to GND: address 0.
     JGB37-520 (1:30, 200 rpm at 12 V): M+ / M- on the L298N's OUT1 / OUT2; its encoder (VCC 3.3 V) A to PB6, B to PB7 = TIM4 in encoder mode:
       11 pulses a motor turn x 4 edges x 30 = 1320 counts a turn of the output shaft. L298N: 12V from the supply, ENA (jumper off) from PA6 = TIM3
       channel 1 (1 kHz PWM), IN1 PB14, IN2 PB15. Every 50 ms a PI loop sets the PWM for 120 rpm.
     Zero-cross board: mains in; SIGNAL to PB0 (open drain: the pin's pull-up on; EXTI0 on both edges = 100 edges a second at 50 Hz); DC V OUT
       to PA1 (ADC channel 1: about 1/101 of the mains peak, so V rms = ADC volts x 101 / 1.414). No edge for 60 ms = the mains is gone: the motor
       and the stepper are switched off until it comes back.
     MCP4725 DAC (address 60h: A0 to GND): 3.3 V, SCL PB10, SDA PB11 (I2C2, 100 kHz). 0-200 rpm = 0-3.3 V (fast-mode write, 2 bytes).
   Messages on USART1 (PA9) at 115200 baud, once a second. Try it: the gear motor's load, the mains switch on the zero-cross board. */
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

/* ---- TMC2209 over its one-wire UART ---- */
static uint8_t crc8(const uint8_t *b, int n) {                     /* polynomial 07h, each byte taken LSB first */
    uint8_t c = 0;
    for (int i = 0; i < n; i++) { uint8_t v = b[i]; for (int k = 0; k < 8; k++) { c = ((c >> 7) ^ (v & 1)) ? (uint8_t)((c << 1) ^ 0x07) : (uint8_t)(c << 1); v >>= 1; } }
    return c;
}
static int rx2(uint32_t t) { uint32_t t0 = ms; while (ms - t0 < t) if (USART2->SR & USART_SR_RXNE) return (int)(USART2->DR & 255); return -1; }
static void send2(const uint8_t *b, int n) {                       /* each byte, then its echo (our own byte, heard back on the one wire) */
    (void)USART2->SR; (void)USART2->DR;
    for (int i = 0; i < n; i++) { while (!(USART2->SR & USART_SR_TXE)); USART2->DR = b[i]; rx2(5); }
}
static void tmc_write(uint8_t reg, uint32_t v) {
    uint8_t b[8] = { 0x05, 0, (uint8_t)(reg | 0x80), (uint8_t)(v >> 24), (uint8_t)(v >> 16), (uint8_t)(v >> 8), (uint8_t)v };
    b[7] = crc8(b, 7); send2(b, 8);
}
static int tmc_read(uint8_t reg, uint32_t *v) {                    /* 0 = ok */
    uint8_t q[4] = { 0x05, 0, reg }; q[3] = crc8(q, 3); send2(q, 4);
    uint8_t a[8]; for (int i = 0; i < 8; i++) { int c = rx2(10); if (c < 0) return 1; a[i] = (uint8_t)c; }
    if (a[0] != 0x05 || a[1] != 0xFF || a[2] != reg || crc8(a, 7) != a[7]) return 2;
    *v = (uint32_t)a[3] << 24 | (uint32_t)a[4] << 16 | (uint32_t)a[5] << 8 | a[6];
    return 0;
}

/* ---- the stepper: TIM1 makes the STEP pulses, its update interrupt counts them ---- */
static volatile int32_t steps_left; static volatile uint32_t moves;
void TIM1_UP_IRQHandler(void) {                                    /* the end of a period: the next pulse starts now */
    TIM1->SR = ~TIM_SR_UIF;
    int32_t n = --steps_left;
    if (n == 1) TIM1->CCR1 = 0;                                     /* preloaded: the period after the last one has no pulse */
    else if (n <= 0) { TIM1->CR1 &= ~TIM_CR1_CEN; TIM1->CCER = 0; moves++; }
}
static void index_move(int32_t n, uint32_t rate) {                 /* n microsteps at rate a second */
    TIM1->ARR = 1000000 / rate - 1; TIM1->CCR1 = (TIM1->ARR + 1) / 2;
    TIM1->EGR = TIM_EGR_UG;                                         /* load ARR, CCR1 (and PSC) now, CNT = 0; URS: no interrupt for it */
    steps_left = n; TIM1->CCER = TIM_CCER_CC1E; TIM1->CR1 |= TIM_CR1_CEN;
}

/* ---- the zero-cross signal ---- */
static volatile uint32_t zc_n, zc_last;
void EXTI0_IRQHandler(void) { EXTI->PR = 1u; zc_n++; zc_last = ms; }
static uint32_t adc_read(int ch) {
    ADC1->SQR3 = (uint32_t)ch; ADC1->CR2 |= ADC_CR2_ADON;            /* ADON again starts a conversion */
    while (!(ADC1->SR & ADC_SR_EOC)) { }
    return ADC1->DR;
}

/* ---- I2C2 master, 100 kHz (writes only) ---- */
#define TIMEOUT 20000
static int wait_flag(uint32_t f) {
    for (int n = TIMEOUT; n; n--) { uint32_t s = I2C2->SR1; if (s & f) return 0; if (s & I2C_SR1_AF) return 1; if (s & (1u << 9)) return 2; }
    return 2;
}
static void stop(void) { I2C2->CR1 |= I2C_CR1_STOP; for (int n = TIMEOUT; n && (I2C2->CR1 & I2C_CR1_STOP); n--); }
static int fail(int r) { if (r == 1) { I2C2->SR1 &= ~I2C_SR1_AF; stop(); } else { I2C2->CR1 &= ~I2C_CR1_PE; I2C2->CR1 |= I2C_CR1_PE; } return r; }
static int i2c_write(uint8_t a7, const uint8_t *d, int n) {
    int r; I2C2->CR1 |= I2C_CR1_START;
    if ((r = wait_flag(I2C_SR1_SB))) return fail(r);
    I2C2->DR = (uint8_t)(a7 << 1);
    if ((r = wait_flag(I2C_SR1_ADDR))) return fail(r);
    (void)I2C2->SR2;
    for (int i = 0; i < n; i++) { if ((r = wait_flag(I2C_SR1_TXE))) return fail(r); I2C2->DR = d[i]; }
    if ((r = wait_flag(I2C_SR1_BTF))) return fail(r);
    stop(); return 0;
}
static int dac_set(uint16_t v) { uint8_t b[2] = { (uint8_t)((v >> 8) & 0x0F), (uint8_t)v }; return i2c_write(0x60, b, 2); }   /* fast mode: C2 C1 = 00 */

/* ---- the conveyor: L298N direction pins and ENA PWM ---- */
static void conveyor(int on) { GPIOB->BSRR = on ? (1u << 14 | 1u << 31) : (1u << 30 | 1u << 31); }   /* IN1 = 1, IN2 = 0 (forward) or both 0 */

int main(void) {
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_IOPBEN | RCC_APB2ENR_AFIOEN | RCC_APB2ENR_USART1EN | RCC_APB2ENR_TIM1EN | RCC_APB2ENR_ADC1EN;
    RCC->APB1ENR |= RCC_APB1ENR_USART2EN | RCC_APB1ENR_TIM3EN | RCC_APB1ENR_TIM4EN | RCC_APB1ENR_I2C2EN;
    SysTick->LOAD = 8000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;
    gpio_cfg(GPIOA, 9, GPIO_AF_PP_2MHZ); USART1->BRR = 69; USART1->CR1 = USART_CR1_UE | USART_CR1_TE;
    /* USART2 = the TMC2209's UART, 115200 */
    gpio_cfg(GPIOA, 2, GPIO_AF_PP_2MHZ); gpio_cfg(GPIOA, 3, GPIO_IN_PULL); GPIOA->ODR |= 1u << 3;
    USART2->BRR = 69; USART2->CR1 = USART_CR1_UE | USART_CR1_TE | USART_CR1_RE;
    /* STEP = PA8 (TIM1 CH1, 1 MHz count), DIR = PB12, EN = PB13 (high = off until set up) */
    gpio_cfg(GPIOA, 8, GPIO_AF_PP_2MHZ); gpio_cfg(GPIOB, 12, GPIO_OUT_PP_2MHZ); gpio_cfg(GPIOB, 13, GPIO_OUT_PP_2MHZ); GPIOB->BSRR = 1u << 13 | 1u << 28;
    TIM1->PSC = 7; TIM1->ARR = 999; TIM1->CCR1 = 500; TIM1->CCMR1 = 6u << 4 | TIM_CCMR1_OC1PE; TIM1->BDTR = TIM_BDTR_MOE; TIM1->CR1 = TIM_CR1_URS; TIM1->EGR = TIM_EGR_UG; TIM1->DIER = TIM_DIER_UIE;
    NVIC_EnableIRQ(TIM1_UP_IRQn);                                   /* PSC is preloaded too: without UG the first period would run at 8 MHz */
    /* the conveyor: ENA = PA6 (TIM3 CH1, 1 kHz), IN1 = PB14, IN2 = PB15; the encoder on PB6 / PB7 = TIM4 encoder mode 3 (both edges of both) */
    gpio_cfg(GPIOA, 6, GPIO_AF_PP_2MHZ); gpio_cfg(GPIOB, 14, GPIO_OUT_PP_2MHZ); gpio_cfg(GPIOB, 15, GPIO_OUT_PP_2MHZ); conveyor(0);
    TIM3->PSC = 7; TIM3->ARR = 999; TIM3->CCR1 = 0; TIM3->CCMR1 = 6u << 4 | TIM_CCMR1_OC1PE; TIM3->CCER = TIM_CCER_CC1E; TIM3->EGR = TIM_EGR_UG; TIM3->CR1 = TIM_CR1_CEN;
    gpio_cfg(GPIOB, 6, GPIO_IN_FLOATING); gpio_cfg(GPIOB, 7, GPIO_IN_FLOATING);
    TIM4->ARR = 0xFFFF; TIM4->CCMR1 = 1u | 1u << 8; TIM4->SMCR = 3u; TIM4->CR1 = TIM_CR1_CEN;
    /* the zero-cross SIGNAL on PB0 (pull-up, EXTI0 both edges); DC V OUT on PA1 (ADC1 channel 1, 239.5 cycles a sample) */
    gpio_cfg(GPIOB, 0, GPIO_IN_PULL); GPIOB->ODR |= 1u;
    AFIO->EXTICR[0] = (AFIO->EXTICR[0] & ~0xFu) | 1u;
    EXTI->RTSR |= 1u; EXTI->FTSR |= 1u; EXTI->IMR |= 1u; NVIC_EnableIRQ(EXTI0_IRQn);
    gpio_cfg(GPIOA, 1, GPIO_ANALOG);
    ADC1->SMPR2 = 7u << 3; ADC1->CR2 = ADC_CR2_ADON; delay_ms(1); ADC1->CR2 |= ADC_CR2_CAL; while (ADC1->CR2 & ADC_CR2_CAL) { }
    /* I2C2 on PB10 / PB11, 100 kHz from 8 MHz */
    gpio_cfg(GPIOB, 10, GPIO_AF_OD_2MHZ); gpio_cfg(GPIOB, 11, GPIO_AF_OD_2MHZ);
    I2C2->CR2 = 8; I2C2->CCR = 40; I2C2->TRISE = 9; I2C2->CR1 = I2C_CR1_PE;

    puts_("Motion line: TMC2209 + NEMA 17 (STEP PA8, UART USART2), JGB37 on an L298N (PWM PA6, encoder TIM4), zero-cross (PB0, PA1), MCP4725 (I2C2)\r\n");
    delay_ms(100);
    uint32_t n0 = 0, n1 = 0, io = 0;
    int ok = !tmc_read(0x02, &n0);
    tmc_write(0x00, 0x000000C0);                                    /* GCONF: pdn_disable, mstep_reg_select */
    tmc_write(0x6C, 0x15000053);                                    /* CHOPCONF: MRES = 5 (8 microsteps), the rest as at reset */
    tmc_write(0x10, 0x00061008);                                    /* IHOLD_IRUN: hold 8, run 16 (of 31), hold delay 6 */
    ok = ok && !tmc_read(0x02, &n1) && !tmc_read(0x06, &io);
    if (ok && ((n1 - n0) & 255) == 3) { puts_("TMC2209: version "); putn((int32_t)(io >> 24), 0); puts_(", 3 writes taken, 1/8 step\r\n"); GPIOB->BSRR = 1u << 29; }   /* EN low: on */
    else puts_(ok ? "TMC2209: the writes were not taken (CRC? address?)\r\n" : "TMC2209: no answer (the UART pin to PA3, and to PA2 through 1 k?)\r\n");
    puts_(dac_set(0) ? "MCP4725: no answer at 60h\r\n" : "MCP4725: ready\r\n");

    int32_t duty = 0, integ = 0, rpm = 0; uint16_t enc0 = (uint16_t)TIM4->CNT;
    uint32_t t_loop = ms + 50, t_print = ms + 1000, t_index = ms + 1000, zc0 = zc_n; int mains = 0;
    for (;;) {
        int up = (ms - zc_last) < 60 && zc_n > 4;
        if (up != mains) {
            mains = up;
            if (mains) { puts_("MAINS OK: line running\r\n"); conveyor(1); GPIOB->BSRR = 1u << 29; integ = 0; }
            else { puts_("MAINS LOST: conveyor and indexer stopped\r\n"); conveyor(0); TIM3->CCR1 = 0; duty = 0; GPIOB->BSRR = 1u << 13; TIM1->CR1 &= ~TIM_CR1_CEN; TIM1->CCER = 0; steps_left = 0; }
        }
        if ((int32_t)(ms - t_loop) >= 0) {                          /* 20 times a second: the speed and the PI loop */
            t_loop += 50;
            uint16_t e = (uint16_t)TIM4->CNT; int16_t d = (int16_t)(e - enc0); enc0 = e;
            rpm = d * 60 * 20 / 1320;                               /* counts in 50 ms -> output-shaft rpm */
            if (mains) {
                int32_t err = 120 - rpm; integ += err; if (integ > 2000) integ = 2000; if (integ < -2000) integ = -2000;
                duty = err * 6 + integ / 2; if (duty < 0) duty = 0; if (duty > 999) duty = 999;
                TIM3->CCR1 = (uint32_t)duty;
            }
            dac_set((uint16_t)(rpm <= 0 ? 0 : rpm >= 200 ? 4095 : rpm * 4095 / 200));
        }
        if (mains && (int32_t)(ms - t_index) >= 0) {                /* every 3 s: one turn (1600 microsteps) at 1600 a second */
            t_index += 3000;
            if (steps_left <= 0) index_move(1600, 1600);
        }
        if ((int32_t)(ms - t_print) >= 0) {
            t_print += 1000;
            uint32_t z = zc_n, hz10 = (z - zc0) * 10 / 2; zc0 = z;  /* 2 edges a cycle */
            int32_t mv = (int32_t)(adc_read(1) * 3300 / 4095), vrms = mv * 101 / 1414;
            uint32_t ms_cnt = 0; tmc_read(0x6A, &ms_cnt);
            puts_("mains "); putn(mains ? vrms : 0, 0); puts_(" V "); putn((int32_t)hz10, 1); puts_(" Hz | conveyor "); putn(rpm, 0);
            puts_(" rpm (PWM "); putn(duty / 10, 0); puts_(" %) | indexer "); putn((int32_t)moves, 0); puts_(" turns, MSCNT "); putn((int32_t)ms_cnt, 0);
            puts_(" | speed out "); putn((rpm <= 0 ? 0 : rpm >= 200 ? 3300 : rpm * 3300 / 200) / 10, 2); puts_(" V\r\n");
        }
    }
}
