/* Air quality and fire alarm: CO2, dust, gas and flame in one room monitor.
     SCD41 (CO2, temperature, humidity): 3.3 V, I2C2 (PB10 SCL, PB11 SDA, its own 10 k pull-ups), address 62h. Started once (21B1h), then read every
       5 s: get_data_ready_status (E4B8h), read_measurement (EC05h) = three words, each followed by a CRC-8 that is checked.
     PMS5003 (dust): 5 V; its TX to PA3 (USART2 RX, 9600 baud, received under interrupt). It sends a 32-byte frame by itself every 0.8-2.3 s:
       42 4D, length, 13 words, sum.
     MQ-2 (smoke / LPG): 5 V (its heater); AO on PA0 (ADC channel 0), DO on PB12 (LOW = above its trimmer's level).
     Flame sensor (IR): 3.3 V; AO on PA1 (ADC channel 1), DO on PB13 (LOW = a flame is seen).
     Alarm LED on PB1 (through 220 ohm).
   Alarms: FIRE when the flame sensor's DO has been LOW for 0.5 s (a flame flickers, so one LOW moment is not enough); GAS when the MQ-2's DO has been LOW
   for 1 s, once its 20 s warm-up is over; the air: CO2 above 1000 ppm = "ventilate", PM2.5 above 35 µg/m³ = "dusty".
   Try it: set the MQ-2's gas to 3000 ppm, put a lighter 15 cm from the flame sensor, raise the CO2 or the dust.
   Messages on USART1 (PA9) at 115200 baud, once a second. */
#include <stdint.h>
#include "stm32f1.h"

static volatile uint32_t ms;
static volatile uint16_t fire_ms, gas_ms;                 /* how long each DO has been LOW without a break */
void SysTick_Handler(void) {
    ms++;
    if (!(GPIOB->IDR & (1u << 13))) { if (fire_ms < 60000) fire_ms++; } else fire_ms = 0;
    if (!(GPIOB->IDR & (1u << 12))) { if (gas_ms < 60000) gas_ms++; } else gas_ms = 0;
}
static void delay_ms(uint32_t d) { uint32_t t = ms + d; while ((int32_t)(ms - t) < 0) { } }
static void putc_(char c) { while (!(USART1->SR & USART_SR_TXE)); USART1->DR = (uint32_t)c; }
static void puts_(const char *s) { while (*s) putc_(*s++); }
static void putn(int32_t v, int dec) {                    /* v / 10^dec with dec decimals */
    if (v < 0) { putc_('-'); v = -v; }
    char b[14]; int i = 0;
    for (int k = 0; k < dec; k++) { b[i++] = (char)('0' + v % 10); v /= 10; }
    if (dec) b[i++] = '.';
    do { b[i++] = (char)('0' + v % 10); v /= 10; } while (v);
    while (i) putc_(b[--i]);
}

/* ---- I2C2 master, 100 kHz (the SCD41 allows no more): 0 = ok, 1 = NACK, 2 = bus fault ---- */
#define TIMEOUT 30000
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
    if (n && (r = wait_flag(I2C_SR1_BTF))) return fail(r);
    stop(); return 0;
}
static int i2c_read(uint8_t a7, uint8_t *d, int n) {      /* n >= 3: the receive sequence of RM0008 */
    int r; I2C2->CR1 |= I2C_CR1_ACK; I2C2->CR1 |= I2C_CR1_START;
    if ((r = wait_flag(I2C_SR1_SB))) return fail(r);
    I2C2->DR = (uint8_t)((a7 << 1) | 1);
    if ((r = wait_flag(I2C_SR1_ADDR))) return fail(r);
    (void)I2C2->SR2;
    while (n > 3) { if ((r = wait_flag(I2C_SR1_BTF))) return fail(r); *d++ = (uint8_t)I2C2->DR; n--; }
    if ((r = wait_flag(I2C_SR1_BTF))) return fail(r);
    I2C2->CR1 &= ~I2C_CR1_ACK; *d++ = (uint8_t)I2C2->DR; I2C2->CR1 |= I2C_CR1_STOP; *d++ = (uint8_t)I2C2->DR;
    if ((r = wait_flag(I2C_SR1_RXNE))) return fail(r);
    *d++ = (uint8_t)I2C2->DR;
    for (int k = TIMEOUT; k && (I2C2->CR1 & I2C_CR1_STOP); k--);
    return 0;
}

/* ---- SCD41: 16-bit commands; every data word comes with a CRC-8 (polynomial 31h, start FFh) ---- */
#define SCD 0x62
static uint8_t crc8(const uint8_t *b) { uint8_t c = 0xFF; for (int i = 0; i < 2; i++) { c ^= b[i]; for (int k = 0; k < 8; k++) c = (c & 0x80) ? (uint8_t)((c << 1) ^ 0x31) : (uint8_t)(c << 1); } return c; }
static int scd_cmd(uint16_t c) { uint8_t b[2] = { (uint8_t)(c >> 8), (uint8_t)c }; return i2c_write(SCD, b, 2); }
static int scd_words(uint16_t c, uint16_t *w, int n) {    /* a read command: the command, at least 1 ms, then n words (CRC checked) */
    uint8_t b[9]; if (scd_cmd(c)) return 1; delay_ms(2);   /* delay_ms(1) can end after a few microseconds (the next tick): 2 makes sure */ if (i2c_read(SCD, b, 3 * n)) return 1;
    for (int i = 0; i < n; i++) { if (crc8(b + 3 * i) != b[3 * i + 2]) return 3; w[i] = (uint16_t)((b[3 * i] << 8) | b[3 * i + 1]); }
    return 0;
}

/* ---- PMS5003 frames from USART2, gathered byte by byte under interrupt (a frame can come at any time, e.g. during a delay) ---- */
static volatile uint8_t pf[32]; static volatile int pn;
static volatile uint16_t pm1, pm25, pm10; static volatile uint32_t frames, bad_frames;
void USART2_IRQHandler(void) {
    (void)USART2->SR; uint8_t b = (uint8_t)USART2->DR;
    if ((pn == 0 && b != 0x42) || (pn == 1 && b != 0x4D)) { pn = 0; return; }
    pf[pn++] = b;
    if (pn == 32) {
        pn = 0; uint16_t s = 0; for (int i = 0; i < 30; i++) s = (uint16_t)(s + pf[i]);
        if (s != (uint16_t)((pf[30] << 8) | pf[31]) || pf[3] != 28) { bad_frames++; return; }
        pm1 = (uint16_t)((pf[10] << 8) | pf[11]); pm25 = (uint16_t)((pf[12] << 8) | pf[13]); pm10 = (uint16_t)((pf[14] << 8) | pf[15]);   /* "atmospheric" words 4-6 */
        frames++;
    }
}

static uint32_t adc_mv(int ch) {                          /* one conversion of channel ch, in millivolts (3.3 V = 4095) */
    ADC1->SQR3 = (uint32_t)ch; ADC1->CR2 |= ADC_CR2_SWSTART; while (!(ADC1->SR & ADC_SR_EOC));
    return (ADC1->DR & 0xFFF) * 3300u / 4095u;
}

int main(void) {
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_IOPBEN | RCC_APB2ENR_USART1EN | RCC_APB2ENR_ADC1EN | RCC_APB2ENR_AFIOEN;
    RCC->APB1ENR |= RCC_APB1ENR_USART2EN | RCC_APB1ENR_I2C2EN;
    gpio_cfg(GPIOA, 9, GPIO_AF_PP_2MHZ); USART1->BRR = 69; USART1->CR1 = USART_CR1_UE | USART_CR1_TE;
    gpio_cfg(GPIOA, 3, GPIO_IN_FLOATING); USART2->BRR = 833; USART2->CR1 = USART_CR1_UE | USART_CR1_RE | USART_CR1_RXNEIE;   /* 8 MHz / 9600 */
    NVIC_EnableIRQ(USART2_IRQn);
    gpio_cfg(GPIOB, 12, GPIO_IN_FLOATING); gpio_cfg(GPIOB, 13, GPIO_IN_FLOATING);   /* the modules' DO outputs have their own pull-ups */
    gpio_cfg(GPIOB, 1, GPIO_OUT_PP_2MHZ);
    gpio_cfg(GPIOA, 0, 0); gpio_cfg(GPIOA, 1, 0);                                    /* analog inputs */
    SysTick->LOAD = 8000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;

    ADC1->SMPR2 = (7u << 0) | (7u << 3);                     /* 239.5 cycles: the modules' outputs are a few k */
    ADC1->CR2 = ADC_CR2_ADON; delay_ms(1); ADC1->CR2 |= ADC_CR2_CAL; while (ADC1->CR2 & ADC_CR2_CAL);
    ADC1->CR2 |= ADC_CR2_EXTTRIG | (7u << 17);

    gpio_cfg(GPIOB, 10, GPIO_AF_OD_50MHZ); gpio_cfg(GPIOB, 11, GPIO_AF_OD_50MHZ);
    I2C2->CR2 = 8; I2C2->CCR = 40; I2C2->TRISE = 9; I2C2->CR1 = I2C_CR1_PE;

    puts_("Air quality and fire alarm: SCD41 (I2C2), PMS5003 (USART2), MQ-2 (PA0 / PB12), flame (PA1 / PB13)\r\n");
    delay_ms(1100);                                           /* the SCD41 needs 1 s after power-up */
    if (scd_cmd(0x21B1)) puts_("SCD41 does not answer at 62h\r\n"); else puts_("SCD41: periodic measurement started (a reading every 5 s)\r\n");

    uint16_t co2 = 0, tr = 0, hr = 0; int have_co2 = 0;
    uint32_t t_scd = ms, t_print = ms, t_start = ms;
    int fire = 0, gas = 0;
    for (;;) {
        if (ms - t_scd >= 1000) {                              /* ask once a second whether a new reading is ready */
            t_scd = ms; uint16_t st;
            if (!scd_words(0xE4B8, &st, 1) && (st & 0x7FF)) {
                uint16_t w[3]; int r = scd_words(0xEC05, w, 3);
                if (r == 3) puts_("SCD41: CRC error\r\n"); else if (!r) { co2 = w[0]; tr = w[1]; hr = w[2]; have_co2 = 1; }
            }
        }
        int f = fire_ms >= 500, g = gas_ms >= 1000 && ms - t_start > 20000;
        if (f && !fire) puts_("*** FIRE: a flame is seen ***\r\n");
        if (g && !gas) puts_("*** GAS: smoke or gas above the MQ-2's level ***\r\n");
        fire = f; gas = g;
        if (fire || gas) GPIOB->BSRR = 1u << 1; else GPIOB->BSRR = 1u << 17;
        if (ms - t_print >= 1000) {
            t_print = ms;
            uint32_t mq = adc_mv(0), fl = adc_mv(1);
            puts_("CO2 ");
            if (have_co2) { putn(co2, 0); puts_(" ppm "); putn((int32_t)((17500u * tr) >> 16) - 4500, 2); puts_(" C "); putn((int32_t)((1000u * hr) >> 16), 1); puts_(" %"); }
            else puts_("--");
            puts_("  PM2.5 "); if (frames) { putn(pm25, 0); puts_(" (PM1 "); putn(pm1, 0); puts_(", PM10 "); putn(pm10, 0); puts_(") ug/m3"); } else puts_("--");
            puts_("  MQ-2 "); putn((int32_t)mq, 3); puts_(" V  flame "); putn((int32_t)fl, 3); puts_(" V");
            if (have_co2 && co2 > 1000) puts_("  ventilate");
            if (frames && pm25 > 35) puts_("  dusty");
            if (ms - t_start <= 20000) puts_("  (MQ-2 warming up)");
            puts_(fire ? "  FIRE" : ""); puts_(gas ? "  GAS" : ""); puts_("\r\n");
        }
    }
}
