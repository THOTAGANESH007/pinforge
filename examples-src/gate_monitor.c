/* Gate monitor: a TF-Luna LiDAR sees a vehicle at the gate, a reed switch says whether the gate is shut, and a ZMPT101B watches the mains (the gate's
   motor runs from it: on a power cut the gate must go to battery).
     TF-Luna: 5 V; UART mode (pin 5 "CFG" left open); its TXD to PA3 (USART2 RX), its RXD to PA2 (USART2 TX), 115200 baud. At the start the program
       sets 20 frames a second (5A 06 03 14 00 77); then each 9-byte frame (59 59 distance amplitude temperature sum) is checked and kept. USART2
       receives under interrupt (a 9-byte frame every 50 ms must not be missed while the program samples the mains).
     Reed switch module (the magnet on the gate): 3.3 V, DO on PB12: LOW = gate shut. Counted only when it holds for 20 ms (the reed bounces).
     ZMPT101B: 5 V, OUT on PA0 (ADC channel 0). SysTick samples it 1000 times a second; every 100 ms (5 mains cycles) the program takes the RMS of the
       swing around the average: volts = RMS x 230 / 0.495 (its trimmer set for 0.7 V peak at 230 V).
   Messages on USART1 (PA9) at 115200 baud: an event when something changes, and the readings twice a second. */
#include <stdint.h>
#include "stm32f1.h"

static volatile uint32_t ms;
static volatile uint8_t shut, shut_n;
static volatile uint32_t acc_n, acc_s; static volatile uint64_t acc_q;   /* the mains samples of the 100 ms window */
static volatile uint32_t win_n, win_s; static volatile uint64_t win_q; static volatile uint8_t win_new;
void SysTick_Handler(void) {
    ms++;
    if (ADC1->SR & ADC_SR_EOC) { uint32_t v = ADC1->DR & 0xFFF; acc_s += v; acc_q += (uint64_t)v * v; acc_n++; }
    ADC1->CR2 |= ADC_CR2_SWSTART;                                     /* the next sample, read 1 ms later */
    if (acc_n >= 100) { win_n = acc_n; win_s = acc_s; win_q = acc_q; win_new = 1; acc_n = 0; acc_s = 0; acc_q = 0; }
    uint8_t s = !(GPIOB->IDR & (1u << 12));
    if (s != shut) { if (++shut_n >= 20) { shut = s; shut_n = 0; } } else shut_n = 0;
}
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

/* ---- TF-Luna frames from USART2, under interrupt ---- */
static volatile uint8_t lf[9]; static volatile int ln;
static volatile uint16_t dist, amp; static volatile uint32_t lframes, lbad;
void USART2_IRQHandler(void) {
    uint32_t sr = USART2->SR; uint8_t b = (uint8_t)USART2->DR; (void)sr;
    if ((ln < 2 && b != 0x59)) { ln = 0; return; }
    lf[ln++] = b;
    if (ln == 9) {
        ln = 0; uint8_t s = 0; for (int i = 0; i < 8; i++) s = (uint8_t)(s + lf[i]);
        if (s != lf[8]) { lbad++; return; }
        dist = (uint16_t)(lf[2] | (lf[3] << 8)); amp = (uint16_t)(lf[4] | (lf[5] << 8)); lframes++;
    }
}
static void luna_send(const uint8_t *b, int n) { for (int i = 0; i < n; i++) { while (!(USART2->SR & USART_SR_TXE)); USART2->DR = b[i]; } }

/* integer square root (for the RMS) */
static uint32_t isqrt(uint64_t x) { uint64_t r = 0, b = 1ull << 62; while (b > x) b >>= 2; while (b) { if (x >= r + b) { x -= r + b; r = (r >> 1) + b; } else r >>= 1; b >>= 2; } return (uint32_t)r; }

int main(void) {
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_IOPBEN | RCC_APB2ENR_USART1EN | RCC_APB2ENR_ADC1EN;
    RCC->APB1ENR |= RCC_APB1ENR_USART2EN;
    gpio_cfg(GPIOA, 9, GPIO_AF_PP_2MHZ); USART1->BRR = 69; USART1->CR1 = USART_CR1_UE | USART_CR1_TE;
    gpio_cfg(GPIOA, 2, GPIO_AF_PP_2MHZ); gpio_cfg(GPIOA, 3, GPIO_IN_FLOATING);
    USART2->BRR = 69; USART2->CR1 = USART_CR1_UE | USART_CR1_TE | USART_CR1_RE | USART_CR1_RXNEIE; NVIC_EnableIRQ(USART2_IRQn);
    gpio_cfg(GPIOB, 12, GPIO_IN_FLOATING);
    gpio_cfg(GPIOA, 0, 0);
    ADC1->SMPR2 = 7u; ADC1->SQR3 = 0;                                 /* channel 0, 239.5 cycles */
    ADC1->CR2 = ADC_CR2_ADON; for (volatile int i = 0; i < 200; i++); ADC1->CR2 |= ADC_CR2_CAL; while (ADC1->CR2 & ADC_CR2_CAL);
    ADC1->CR2 |= ADC_CR2_EXTTRIG | (7u << 17);
    SysTick->LOAD = 8000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;

    puts_("Gate monitor: TF-Luna (USART2), reed switch (PB12), ZMPT101B mains (PA0)\r\n");
    delay_ms(200);                                                    /* the LiDAR starts sending about 0.1 s after power-up */
    static const uint8_t rate20[6] = { 0x5A, 0x06, 0x03, 0x14, 0x00, 0x77 };
    luna_send(rate20, 6); puts_("TF-Luna: 20 frames a second\r\n");

    int car = 0, was_shut = -1, mains = -1; uint32_t volts = 0, t_print = ms;
    for (;;) {
        if (win_new) {
            win_new = 0; uint32_t n = win_n; uint64_t mean = win_s / n, var = win_q / n - mean * mean;
            volts = isqrt(var) * 3300u / 4095u * 230u / 495u;     /* RMS in mV of OUT -> mains volts */
            int m = volts > 180;
            if (m != mains) { puts_(m ? "Mains present\r\n" : "*** MAINS FAIL: gate motor on battery ***\r\n"); mains = m; }
        }
        if (shut != was_shut) { puts_(shut ? "Gate shut\r\n" : "Gate open\r\n"); was_shut = shut; }
        int c = lframes && dist > 0 && dist < 150;
        if (c != car) { car = c; if (c) { puts_("Vehicle at the gate ("); putn(dist, 0); puts_(" cm)\r\n"); } else puts_("Gate clear\r\n"); }
        if (ms - t_print >= 500) {
            t_print = ms;
            puts_("distance "); if (!lframes) puts_("--"); else if (!dist) puts_("no target"); else { putn(dist, 0); puts_(" cm"); }
            puts_(" (amp "); putn(amp, 0); puts_(")  gate "); puts_(shut ? "shut" : "open"); puts_("  mains "); putn((int32_t)volts, 0); puts_(" V\r\n");
        }
    }
}
