/* Positioning axis: a DC gear motor on a BTS7960 (IBT-2) board turns a lead screw (8 mm a turn) that moves a carriage. A 600 P/R encoder on the motor's
   shaft measures where it is; a lever limit switch at the home end gives the zero point.
     Motor driver: RPWM = PA6 (TIM3 channel 1), LPWM = PA7 (TIM3 channel 2), 1 kHz PWM; R_EN and L_EN both on PB0; VCC from 3.3 V (so a 3.3 V pin is a sure
       high for the board's 74HC244); B+ / B- from a 12 V supply. Current: R_IS on PA0 (ADC channel 0), L_IS on PA1 (channel 1), 1 k on the board:
       the motor current / 8.5 A gives volts, only while that side's PWM is high, so the average is divided by the duty.
     Encoder: red to 5V, black to GND, A (green) on PB6, B (white) on PB7 with the pins' pull-ups (open-collector outputs); TIM4 in encoder mode counts
       every edge of both: 600 x 4 = 2400 counts a turn = 300 counts a millimetre.
     Home switch: C to GND, NC on PB12 with its pull-up: LOW while the carriage is away, HIGH when it presses the lever (or when a wire breaks).
   Homing: backwards at 40 % until the switch operates (the first edge is enough: the contact bounces), stop; forwards at 20 % until it has released for
   20 ms; there the count is set to 0. Then the carriage goes to 40 mm, 100 mm and 20 mm and back to 5 mm, with the speed slowing down near each target.
   Jam: if the motor current stays above 1.2 A for 0.3 s the motor is stopped. Try it: raise the DC motor's "mechanical load" while it moves.
   Messages on USART1 (PA9) at 115200 baud. */
#include <stdint.h>
#include "stm32f1.h"

#define COUNTS_PER_MM 300
#define I_JAM 1.2f      /* A */

static volatile uint32_t ms; void SysTick_Handler(void) { ms++; }
static void delay_ms(uint32_t d) { uint32_t t = ms + d; while ((int32_t)(ms - t) < 0) { } }
static void putc_(char c) { while (!(USART1->SR & USART_SR_TXE)); USART1->DR = (uint32_t)c; }
static void puts_(const char *s) { while (*s) putc_(*s++); }
static void put2(int32_t v) {                           /* v in hundredths, printed as 1.23 */
    if (v < 0) { putc_('-'); v = -v; }
    char b[12]; int i = 0; int32_t w = v / 100; do { b[i++] = (char)('0' + w % 10); w /= 10; } while (w);
    while (i) putc_(b[--i]);
    putc_('.'); putc_((char)('0' + (v / 10) % 10)); putc_((char)('0' + v % 10));
}
static void putd(int32_t v) { if (v < 0) { putc_('-'); v = -v; } char b[11]; int i = 0; do { b[i++] = (char)('0' + v % 10); v /= 10; } while (v); while (i) putc_(b[--i]); }

static int home_pressed(void) { return (GPIOB->IDR >> 12) & 1u; }            /* NC contact to GND: HIGH = pressed */
static int32_t pos(void) { return (int16_t)TIM4->CNT; }                       /* counts from home (the axis is shorter than 109 mm each way of 0) */
static void motor(int dir, uint32_t pct) {                                  /* dir +1 forwards, -1 backwards, 0 brake (both low sides on) */
    uint32_t c = pct * 10;                                                    /* ARR = 999 */
    TIM3->CCR1 = dir > 0 ? c : 0; TIM3->CCR2 = dir < 0 ? c : 0;
}
static float adc_v(uint32_t ch) {
    ADC1->SQR3 = ch; ADC1->CR2 |= ADC_CR2_SWSTART; while (!(ADC1->SR & ADC_SR_EOC));
    return (float)ADC1->DR * 3.3f / 4095.0f;
}
static float amps(int dir, uint32_t pct) {                                  /* the driving side's IS, averaged over 32 samples, back to the motor current */
    if (!dir || pct < 10) return 0.0f;
    float s = 0.0f; for (int i = 0; i < 32; i++) { s += adc_v(dir > 0 ? 0 : 1); for (volatile int k = 0; k < 7; k++); }
    return s / 32.0f * 8.5f / ((float)pct / 100.0f);
}

static int jammed;
static int move_to(int32_t target) {                                         /* 0 = reached, 1 = jam */
    uint32_t t0 = ms, hi = 0, last = ms; int dir = 0; uint32_t pct = 0;
    for (;;) {
        if (ms == last) continue;
        last = ms;
        int32_t e = target - pos();
        if (e > -40 && e < 40) { motor(0, 0); break; }
        dir = e > 0 ? 1 : -1; int32_t a = e > 0 ? e : -e;
        pct = 15 + (uint32_t)(a / 30); if (pct > 80) pct = 80;                  /* slow down over the last 5 mm */
        motor(dir, pct);
        if (ms % 20 == 0) { float i = amps(dir, pct); if (i > I_JAM) { if (++hi >= 15) { motor(0, 0); jammed = 1; puts_("JAM: motor current "); put2((int32_t)(i * 100.0f)); puts_(" A for 0.3 s, motor stopped\r\n"); return 1; } } else hi = 0; }
        if (ms - t0 > 20000) { motor(0, 0); puts_("timeout\r\n"); return 1; }
    }
    delay_ms(150);                                                            /* the carriage stops */
    return 0;
}

int main(void) {
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_IOPBEN | RCC_APB2ENR_USART1EN | RCC_APB2ENR_AFIOEN | RCC_APB2ENR_ADC1EN;
    RCC->APB1ENR |= RCC_APB1ENR_TIM3EN | RCC_APB1ENR_TIM4EN;
    gpio_cfg(GPIOA, 9, GPIO_AF_PP_2MHZ); USART1->BRR = 69; USART1->CR1 = USART_CR1_UE | USART_CR1_TE;
    SysTick->LOAD = 8000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;

    /* the driver: enable on PB0 (low until everything is set up), PWM on PA6 / PA7: 8 MHz / 8 = 1 MHz, 1000 steps = 1 kHz */
    gpio_cfg(GPIOB, 0, GPIO_OUT_PP_2MHZ); GPIOB->BSRR = 1u << 16;
    gpio_cfg(GPIOA, 6, GPIO_AF_PP_2MHZ); gpio_cfg(GPIOA, 7, GPIO_AF_PP_2MHZ);
    TIM3->PSC = 7; TIM3->ARR = 999; TIM3->CCR1 = 0; TIM3->CCR2 = 0;
    TIM3->CCMR1 = (6u << 4) | (1u << 3) | (6u << 12) | (1u << 11); TIM3->CCER = 1u | (1u << 4); TIM3->CR1 = (1u << 7) | 1;

    /* the current sense pins: ADC1 channels 0 and 1, 28.5-cycle sampling, software start */
    gpio_cfg(GPIOA, 0, GPIO_ANALOG); gpio_cfg(GPIOA, 1, GPIO_ANALOG);
    ADC1->SMPR2 = (3u << 0) | (3u << 3); ADC1->CR2 = ADC_CR2_ADON; delay_ms(1);
    ADC1->CR2 |= ADC_CR2_CAL; while (ADC1->CR2 & ADC_CR2_CAL);
    ADC1->CR2 |= ADC_CR2_EXTTRIG | (7u << ADC_CR2_EXTSEL_Pos);

    /* the encoder: PB6 / PB7 inputs with pull-ups, TIM4 encoder mode 3 (both edges of both), a small input filter */
    gpio_cfg(GPIOB, 6, GPIO_IN_PULL); gpio_cfg(GPIOB, 7, GPIO_IN_PULL); GPIOB->ODR |= (1u << 6) | (1u << 7);
    TIM4->ARR = 0xFFFF; TIM4->CCMR1 = 1u | (1u << 8) | (2u << 4) | (2u << 12); TIM4->SMCR = 3; TIM4->CR1 = 1;
    /* the home switch: PB12 with its pull-up */
    gpio_cfg(GPIOB, 12, GPIO_IN_PULL); GPIOB->ODR |= 1u << 12;

    puts_("Positioning axis: BTS7960 + DC motor, 600 P/R encoder on TIM4, home switch on PB12\r\n");
    GPIOB->BSRR = 1u << 0;                                                     /* R_EN = L_EN = high */
    delay_ms(10);

    /* ---- homing ---- */
    uint32_t t0 = ms;
    if (home_pressed()) { puts_("On the switch already: moving off it\r\n"); motor(1, 20); while (home_pressed() && ms - t0 < 5000); motor(0, 0); delay_ms(100); }
    puts_("Homing: backwards at 40 %\r\n");
    motor(-1, 40); t0 = ms;
    while (!home_pressed() && ms - t0 < 15000) { }
    motor(0, 0);
    if (!home_pressed()) { puts_("Home switch not found (wiring?). Stopped.\r\n"); for (;;); }
    puts_("Home switch operated: stop, then forwards at 20 % until it releases\r\n");
    delay_ms(150);
    motor(1, 20); uint32_t free_ms = 0, last = ms; t0 = ms;
    while (free_ms < 20 && ms - t0 < 5000) { if (ms != last) { last = ms; free_ms = home_pressed() ? 0 : free_ms + 1; } }
    motor(0, 0); delay_ms(150);
    TIM4->CNT = 0;
    puts_("Homed: position 0.00 mm\r\n");

    static const int32_t targets[4] = { 40, 100, 20, 5 };                       /* mm */
    for (int k = 0; k < 4 && !jammed; k++) {
        puts_("Move to "); put2(targets[k] * 100); puts_(" mm\r\n");
        uint32_t ts = ms;
        if (move_to(targets[k] * COUNTS_PER_MM)) break;
        puts_("  at "); put2(pos() * 100 / COUNTS_PER_MM); puts_(" mm (count "); putd(pos()); puts_(") after "); put2((int32_t)((ms - ts) / 10)); puts_(" s\r\n");
        delay_ms(300);
    }
    if (!jammed) puts_("Done.\r\n");
    for (;;) { }
}
