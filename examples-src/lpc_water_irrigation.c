/* LPC1768 water quality and irrigation: a tank's water is checked (pH, dissolved solids, cloudiness) and a pump waters a plant pot from it.
     pH sensor kit: 3.3 V, A on P0.23 (AD0.0). pH = 7 - (V - 1.5) / 0.1775 at 25 °C.
     TDS meter: 3.3 V, A on P0.24 (AD0.1). V25 = V / (1 + 0.02 (T - 25)); TDS = (133.42 V25³ - 255.86 V25² + 857.39 V25) x 0.5 ppm.
     Turbidity sensor: 3.3 V, AO on P0.25 (AD0.2), DO on P2.2 (HIGH while the water is clearer than its trimmer's level).
       NTU = -1120.4 V5² + 5742.3 V5 - 4352.9, where V5 = AO x 5 / 3.3 (the maker's curve is for a 5 V supply).
     Capacitive soil moisture v1.2: 3.3 V, AOUT on P0.26 (AD0.3). Calibrated: 2.46 V in dry air, 1.23 V in water on 3.3 V.
     Pump: a 12 V diaphragm pump switched by an IRLZ44N MOSFET, gate on P2.1 (10 k to GND keeps it off at reset).
   The water temperature is taken as 25 °C. The pump runs while the soil is below 35 % and stops at 60 %; not while the water is unfit (pH outside
   6.0-8.5, more than 1000 ppm, or cloudy), never for more than 30 s at a time. Each reading is the average of 16 conversions.
   Messages on UART0 at 9600 baud, once a second. CCLK = 4 MHz (internal RC), PCLK = 1 MHz. */
#include <stdint.h>
#include "lpc17xx.h"

static volatile uint32_t ms;
static void putc_(char c) { while (!(LPC_UART0->LSR & LSR_THRE)); LPC_UART0->THR = c; }
static void puts_(const char *s) { while (*s) putc_(*s++); }
static void uart0_init(void) {                            /* UART0 on P0.2 / P0.3, 9600 8N1 at PCLK 1 MHz */
    LPC_PINCON->PINSEL0 |= (1u << 4) | (1u << 6);
    LPC_UART0->LCR = LCR_DLAB | 3; LPC_UART0->DLL = 6; LPC_UART0->DLM = 0; LPC_UART0->FDR = (12u << 4) | 1; LPC_UART0->LCR = 3; LPC_UART0->FCR = 7;
}
void SysTick_Handler(void) { ms++; }
static uint32_t adc_raw(int ch) {                         /* one conversion of AD0.ch, 12 bits */
    LPC_ADC->ADCR = (1u << ch) | (3u << 8) | ADCR_PDN | ADCR_START_NOW; uint32_t v;
    do { v = LPC_ADC->ADGDR; } while (!(v & ADGDR_DONE));
    return (v >> 4) & 0xFFF;
}
static void putf(float x, int dec) {
    if (x < 0) { putc_('-'); x = -x; }
    int32_t m = 1; for (int k = 0; k < dec; k++) m *= 10;
    int32_t v = (int32_t)(x * (float)m + 0.5f), w = v / m;
    char b[12]; int i = 0; do { b[i++] = (char)('0' + w % 10); w /= 10; } while (w); while (i) putc_(b[--i]);
    if (dec) { putc_('.'); int32_t f = v % m; for (int k = dec - 1; k >= 0; k--) { int32_t d = 1; for (int j = 0; j < k; j++) d *= 10; putc_((char)('0' + (f / d) % 10)); } }
}
static float adc_v(int ch) { uint32_t s = 0; for (int i = 0; i < 16; i++) s += adc_raw(ch); return (float)s / 16.0f * 3.3f / 4095.0f; }
static void pump(int on) { if (on) LPC_GPIO2->FIOSET = 1u << 1; else LPC_GPIO2->FIOCLR = 1u << 1; }

#define T_WATER 25.0f
#define V_DRY 2.46f
#define V_WET 1.23f

int main(void) {
    SysTick->LOAD = 4000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;
    uart0_init();
    LPC_GPIO2->FIODIR |= 1u << 1; pump(0);
    /* ADC: AD0.0-AD0.3 on P0.23-P0.26, no pull resistors on them */
    LPC_SC->PCONP |= PCONP_PCADC;
    LPC_PINCON->PINSEL1 = (LPC_PINCON->PINSEL1 & ~(0xFFu << 14)) | (0x55u << 14);
    LPC_PINCON->PINMODE1 = (LPC_PINCON->PINMODE1 & ~(0xFFu << 14)) | (0xAAu << 14);
    LPC_ADC->ADCR = (3u << 8) | ADCR_PDN;

    puts_("Water quality and irrigation: pH (P0.23), TDS (P0.24), turbidity (P0.25 / P2.2), soil moisture (P0.26), pump on P2.1\r\n");
    int pumping = 0; uint32_t t_pump = 0, t_print = ms;
    for (;;) {
        if (ms - t_print < 1000) continue;
        t_print = ms;
        float vph = adc_v(0), vtds = adc_v(1), vtb = adc_v(2), vsoil = adc_v(3);
        float ph = 7.0f - (vph - 1.5f) / 0.1775f;
        float v25 = vtds / (1.0f + 0.02f * (T_WATER - 25.0f)), tds = (133.42f * v25 * v25 * v25 - 255.86f * v25 * v25 + 857.39f * v25) * 0.5f;
        float v5 = vtb * 5.0f / 3.3f, ntu = v5 >= 4.2f ? 0.0f : -1120.4f * v5 * v5 + 5742.3f * v5 - 4352.9f;
        float soil = (V_DRY - vsoil) / (V_DRY - V_WET) * 100.0f;
        if (soil < 0) soil = 0;
        if (soil > 100) soil = 100;
        int cloudy = !(LPC_GPIO2->FIOPIN & (1u << 2));
        int fit = ph >= 6.0f && ph <= 8.5f && tds <= 1000.0f && !cloudy;
        if (!pumping && soil < 35.0f && fit) { pumping = 1; t_pump = ms; pump(1); puts_("Soil dry: pump on\r\n"); }
        else if (pumping && (soil >= 60.0f || !fit || ms - t_pump > 30000)) {
            pumping = 0; pump(0);
            puts_(soil >= 60.0f ? "Soil wet enough: pump off\r\n" : !fit ? "Water unfit: pump off\r\n" : "Pump ran 30 s: stopped (is the hose loose?)\r\n");
        }
        puts_("pH "); putf(ph, 2); puts_("  TDS "); putf(tds, 0); puts_(" ppm  turbidity "); putf(ntu < 0 ? 0 : ntu, 0); puts_(" NTU");
        puts_(cloudy ? " (cloudy)" : ""); puts_("  soil "); putf(soil, 0); puts_(" %  pump "); puts_(pumping ? "on" : "off");
        if (!fit) puts_("  WATER UNFIT");
        puts_("\r\n");
    }
}
