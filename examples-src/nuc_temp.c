#include <stdint.h>
#include "stm32f4xx.h"

/* NUCLEO-F411RE: the chip's own temperature sensor (ADC1 channel 18) and its internal reference VREFINT (channel 17).
   ST measured both on every chip in the factory and stored the readings in system memory: TS_CAL1 at 30 C, TS_CAL2 at
   110 C (with VDDA = 3.3 V) and VREFINT_CAL. The program scales the sensor reading between the two points, and from
   VREFINT works out the real VDDA. The sensor needs at least 10 us of sampling time.
   In the simulator, click the board to set the chip temperature with the slider. */
#define TS_CAL1     (*(const volatile uint16_t *)0x1FFF7A2C)
#define TS_CAL2     (*(const volatile uint16_t *)0x1FFF7A2E)
#define VREFINT_CAL (*(const volatile uint16_t *)0x1FFF7A2A)
static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }

static void putc_(char c) { while (!(USART2->SR & USART_SR_TXE)); USART2->DR = c; }
static void puts_(const char *s) { while (*s) putc_(*s++); }
static void putu(uint32_t v) { char b[11]; int n = 0; do { b[n++] = '0' + v % 10; v /= 10; } while (v); while (n) putc_(b[--n]); }
static void putf(float v, int dec) {                    /* a float with dec decimals, rounded */
    if (v < 0) { putc_('-'); v = -v; }
    uint32_t sc = 1; for (int i = 0; i < dec; i++) sc *= 10;
    uint32_t n = (uint32_t)(v * (float)sc + 0.5f);
    putu(n / sc);
    if (dec) { putc_('.'); uint32_t f = n % sc; for (uint32_t d = sc / 10; d; d /= 10) { putc_('0' + f / d); f %= d; } }
}
static uint32_t adc_read(uint32_t ch) {
    ADC1->SQR3 = ch;
    ADC1->CR2 |= ADC_CR2_SWSTART;
    while (!(ADC1->SR & ADC_SR_EOC));
    return ADC1->DR;
}

int main(void) {
    RCC->AHB1ENR |= RCC_AHB1ENR_GPIOAEN;
    RCC->APB1ENR |= RCC_APB1ENR_USART2EN;
    RCC->APB2ENR |= RCC_APB2ENR_ADC1EN;
    gpio_af(GPIOA, 2, 7);
    USART2->BRR = 139;
    USART2->CR1 = USART_CR1_UE | USART_CR1_TE;

    ADC->CCR = ADC_CCR_ADCPRE_0 | ADC_CCR_TSVREFE;      /* ADC clock 4 MHz; switch the sensor and VREFINT on */
    ADC1->SMPR1 = (7u << ADC_SMPR1_SMP18_Pos) | (7u << ADC_SMPR1_SMP17_Pos);   /* 480 cycles = 120 us */
    ADC1->CR2 = ADC_CR2_ADON;

    SysTick->LOAD = 16000 - 1;
    SysTick->VAL = 0;
    SysTick->CTRL = 7;
    while (ms < 2);                                     /* the sensor starts within 10 us of TSVREFE */

    puts_("Chip temperature (ADC1 channel 18), factory calibration: TS_CAL1 = "); putu(TS_CAL1);
    puts_(", TS_CAL2 = "); putu(TS_CAL2); puts_(", VREFINT_CAL = "); putu(VREFINT_CAL); puts_("\r\n");
    uint32_t next = 0;
    for (;;) {
        if (ms < next) continue;
        next += 1000;
        uint32_t vref = 0, ts = 0;
        for (int i = 0; i < 8; i++) { vref += adc_read(17); ts += adc_read(18); }   /* average 8 readings */
        float vdda = 3.3f * (float)VREFINT_CAL * 8.0f / (float)vref;
        float ts33 = (float)ts / 8.0f * vdda / 3.3f;    /* the reading as it would be at VDDA = 3.3 V, like the calibration */
        float t = 30.0f + (ts33 - (float)TS_CAL1) * 80.0f / (float)(TS_CAL2 - TS_CAL1);
        puts_("chip "); putf(t, 1); puts_(" C   VDDA "); putf(vdda, 2); puts_(" V\r\n");
    }
}
