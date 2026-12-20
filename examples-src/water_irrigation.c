/* Water quality and irrigation: a tank's water is checked (pH, dissolved solids, cloudiness) and a pump waters a plant pot from it.
     pH sensor kit (probe + signal board): 3.3 V, A on PA0 (ADC channel 0). pH = 7 - (V - 1.5) / 0.1775 at 25 °C.
     TDS meter: 3.3 V, A on PA1 (channel 1). V25 = V / (1 + 0.02 (T - 25)); TDS = (133.42 V25³ - 255.86 V25² + 857.39 V25) x 0.5 ppm.
     Turbidity sensor: 3.3 V, AO on PA4 (channel 4), DO on PB12 (HIGH while the water is clearer than its trimmer's level).
       NTU = -1120.4 V5² + 5742.3 V5 - 4352.9, where V5 = AO x 5 / 3.3 (the maker's curve is for a 5 V supply).
     Capacitive soil moisture v1.2: 3.3 V, AOUT on PA5 (channel 5). Calibrated once, as the maker says: 2.46 V in dry air and 1.23 V in water with
       this sensor on 3.3 V (the maker's 2.54 / 1.27 V are for 5 V: its regulator gives a little less on a 3.3 V supply).
     Pump: a 12 V diaphragm pump switched by an IRLZ44N MOSFET, gate on PB0 (10 k to GND keeps it off at reset).
   The water temperature is taken as 25 °C (add a DS18B20 to correct pH and TDS for it).
   Irrigation: the pump runs while the soil is below 35 % and stops at 60 % (two levels, so it does not switch on and off every second); it is not run
   at all while the water is unfit (pH outside 6.0-8.5, more than 1000 ppm, or cloudy), and never for more than 30 s at a time.
   Each reading is the average of 16 conversions. Try it: let the soil dry (or set it to 20 %), make the water acid (pH 4) or cloudy.
   Messages on USART1 (PA9) at 115200 baud, once a second. */
#include <stdint.h>
#include "stm32f1.h"

static volatile uint32_t ms; void SysTick_Handler(void) { ms++; }
static void delay_ms(uint32_t d) { uint32_t t = ms + d; while ((int32_t)(ms - t) < 0) { } }
static void putc_(char c) { while (!(USART1->SR & USART_SR_TXE)); USART1->DR = (uint32_t)c; }
static void puts_(const char *s) { while (*s) putc_(*s++); }
static void putf(float x, int dec) {                      /* x with dec decimals */
    if (x < 0) { putc_('-'); x = -x; }
    int32_t m = 1; for (int k = 0; k < dec; k++) m *= 10;
    int32_t v = (int32_t)(x * (float)m + 0.5f), w = v / m;
    char b[12]; int i = 0; do { b[i++] = (char)('0' + w % 10); w /= 10; } while (w); while (i) putc_(b[--i]);
    if (dec) { putc_('.'); int32_t f = v % m; for (int k = dec - 1; k >= 0; k--) { int32_t d = 1; for (int j = 0; j < k; j++) d *= 10; putc_((char)('0' + (f / d) % 10)); } }
}
static float adc_v(int ch) {                              /* the average of 16 conversions of channel ch, in volts */
    uint32_t s = 0; ADC1->SQR3 = (uint32_t)ch;
    for (int i = 0; i < 16; i++) { ADC1->CR2 |= ADC_CR2_SWSTART; while (!(ADC1->SR & ADC_SR_EOC)); s += ADC1->DR & 0xFFF; }
    return (float)s / 16.0f * 3.3f / 4095.0f;
}
static void pump(int on) { GPIOB->BSRR = on ? 1u : 1u << 16; }

#define T_WATER 25.0f
#define V_DRY 2.46f                                       /* soil sensor in dry air (on 3.3 V) */
#define V_WET 1.23f                                       /* soil sensor in water (on 3.3 V) */

int main(void) {
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_IOPBEN | RCC_APB2ENR_USART1EN | RCC_APB2ENR_ADC1EN;
    gpio_cfg(GPIOA, 9, GPIO_AF_PP_2MHZ); USART1->BRR = 69; USART1->CR1 = USART_CR1_UE | USART_CR1_TE;
    gpio_cfg(GPIOB, 0, GPIO_OUT_PP_2MHZ); pump(0);
    gpio_cfg(GPIOB, 12, GPIO_IN_FLOATING);
    gpio_cfg(GPIOA, 0, 0); gpio_cfg(GPIOA, 1, 0); gpio_cfg(GPIOA, 4, 0); gpio_cfg(GPIOA, 5, 0);   /* analog inputs */
    SysTick->LOAD = 8000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;
    ADC1->SMPR2 = (7u << 0) | (7u << 3) | (7u << 12) | (7u << 15);   /* 239.5 cycles: the boards' outputs are 1-10 k */
    ADC1->CR2 = ADC_CR2_ADON; delay_ms(1); ADC1->CR2 |= ADC_CR2_CAL; while (ADC1->CR2 & ADC_CR2_CAL);
    ADC1->CR2 |= ADC_CR2_EXTTRIG | (7u << 17);

    puts_("Water quality and irrigation: pH (PA0), TDS (PA1), turbidity (PA4 / PB12), soil moisture (PA5), pump on PB0\r\n");
    int pumping = 0; uint32_t t_pump = 0, t_print = ms;
    for (;;) {
        if (ms - t_print < 1000) continue;
        t_print = ms;
        float vph = adc_v(0), vtds = adc_v(1), vtb = adc_v(4), vsoil = adc_v(5);
        float ph = 7.0f - (vph - 1.5f) / 0.1775f;
        float v25 = vtds / (1.0f + 0.02f * (T_WATER - 25.0f)), tds = (133.42f * v25 * v25 * v25 - 255.86f * v25 * v25 + 857.39f * v25) * 0.5f;
        float v5 = vtb * 5.0f / 3.3f, ntu = v5 >= 4.2f ? 0.0f : -1120.4f * v5 * v5 + 5742.3f * v5 - 4352.9f;
        float soil = (V_DRY - vsoil) / (V_DRY - V_WET) * 100.0f;
        if (soil < 0) soil = 0;
        if (soil > 100) soil = 100;
        int cloudy = !(GPIOB->IDR & (1u << 12));
        int fit = ph >= 6.0f && ph <= 8.5f && tds <= 1000.0f && !cloudy;

        if (!pumping && soil < 35.0f && fit) { pumping = 1; t_pump = ms; pump(1); puts_("Soil dry: pump on\r\n"); }
        else if (pumping && (soil >= 60.0f || !fit || ms - t_pump > 30000)) {
            pumping = 0; pump(0);
            puts_(soil >= 60.0f ? "Soil wet enough: pump off\r\n" : !fit ? "Water unfit: pump off\r\n" : "Pump ran 30 s: stopped (is the hose loose?)\r\n");
        }
        puts_("pH "); putf(ph, 2); puts_("  TDS "); putf(tds, 0); puts_(" ppm  turbidity "); putf(ntu < 0 ? 0 : ntu, 0); puts_(" NTU");
        puts_(cloudy ? " (cloudy)" : ""); puts_("  soil "); putf(soil, 0); puts_(" %  pump "); puts_(pumping ? "on" : "off");
        if (!fit) puts_("  WATER UNFIT"); puts_("\r\n");
    }
}
