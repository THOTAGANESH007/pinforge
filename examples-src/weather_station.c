/* Weather and air station: wind, dust and carbon monoxide measured every second, and a LoRa packet to the gateway every 10 seconds.
     Cup anemometer (pulse output): V+ 5 V, GND, PULSE to PA0 with the pull-up on (an open-collector output). TIM2 channel 1 captures each falling
       edge (10 kHz count): the time between two edges is one period, and the wind is 0.667 m/s for each hertz. No edge for 3 s = calm.
     SPS30 (dust): VDD 5 V, GND, TX to PA3 (USART2 RX), RX to PA2 (USART2 TX), SEL open (UART), 115200 baud. SHDLC frames: start the measurement
       once (16-bit integers), then read the values every second: PM2.5 and PM10 in ug/m3.
     ZE07-CO: Vin 5 V, GND, TXD to PB11 (USART3 RX), 9600 baud. It sends FF 04 03 01 HH LL 13 88 CS every second by itself: the USART3 interrupt
       collects the frames and checks them; CO = (HH x 256 + LL) / 10 ppm. Its DAC pin (0.4-2.0 V for 0-500 ppm) goes to the ADS1115's A0.
       An electrochemical cell needs up to 3 minutes to warm up: its readings are marked until then.
     ADS1115: VDD 3.3 V, GND, SCL PB6, SDA PB7 (I2C1, 100 kHz), ADDR open (48h). A0 = the ZE07's DAC (a check of the UART value), A1 = the solar
       panel's voltage divider (a potentiometer here, 0-3.3 V; the panel is 6 x that). Single-shot, +-4.096 V: 1 count = 0.125 mV.
     Ra-02 (LoRa, SX1278): 3.3 V, GND, SCK PA5, MISO PA6, MOSI PA7 (SPI1, mode 0, 1 MHz), NSS PA4, RST PB0, DIO0 PB1. 433.0 MHz, SF7, 125 kHz,
       CR 4/5, CRC on, PA_BOOST. Every 10 s: "WX,<wind>,<pm2.5>,<pm10>,<co>,<solar>", then it listens for the gateway's answer (ACK n).
   Messages on USART1 (PA9) at 115200 baud. Try it: change the wind, the dust and the CO in the parts' settings, turn the potentiometer. */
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
static char *addn(char *p, int32_t v, int dec) {                   /* the same number into a text buffer */
    if (v < 0) { *p++ = '-'; v = -v; }
    char b[14]; int i = 0;
    for (int k = 0; k < dec; k++) { b[i++] = (char)('0' + v % 10); v /= 10; }
    if (dec) b[i++] = '.';
    do { b[i++] = (char)('0' + v % 10); v /= 10; } while (v);
    while (i) *p++ = b[--i];
    return p;
}

/* ---- the anemometer: period of the pulses from TIM2's input capture (0.1 ms counts) ---- */
static volatile uint16_t last_cap, period; static volatile uint32_t t_cap, n_cap;
void TIM2_IRQHandler(void) {
    if (TIM2->SR & TIM_SR_CC1IF) { uint16_t c = (uint16_t)TIM2->CCR1; period = (uint16_t)(c - last_cap); last_cap = c; t_cap = ms; n_cap++; }
}
static int32_t wind_x10(void) {                                    /* m/s x 10 */
    if (n_cap < 2 || ms - t_cap > 3000 || !period) return 0;
    return (int32_t)((66700u + period / 2) / period);              /* 0.667 x 10000 / period x 10, rounded */
}

/* ---- ZE07-CO frames on USART3 (interrupt) ---- */
static volatile uint8_t zb[9]; static volatile int zk; static volatile int32_t co_x10 = -1; static volatile uint32_t co_frames;
void USART3_IRQHandler(void) {
    uint8_t b = (uint8_t)USART3->DR;
    if (zk == 0 && b != 0xFF) return;
    zb[zk++] = b;
    if (zk == 9) {
        zk = 0; uint8_t s = 0; for (int i = 1; i < 8; i++) s = (uint8_t)(s + zb[i]);
        if ((uint8_t)(~s + 1) == zb[8] && zb[1] == 0x04) { co_x10 = zb[4] * 256 + zb[5]; co_frames++; }
    }
}

/* ---- SPS30 over USART2: SHDLC ---- */
static void u2_put(uint8_t b) { while (!(USART2->SR & USART_SR_TXE)); USART2->DR = b; }
static void u2_stuffed(uint8_t b) { if (b == 0x7E || b == 0x7D || b == 0x11 || b == 0x13) { u2_put(0x7D); u2_put(b ^ 0x20); } else u2_put(b); }
static uint8_t sps_rx[48];
static int sps_cmd(uint8_t cmd, const uint8_t *d, int n) {         /* the answer's data length, or -1 */
    uint8_t sum = (uint8_t)(cmd + n); for (int i = 0; i < n; i++) sum = (uint8_t)(sum + d[i]);
    (void)USART2->SR; (void)USART2->DR;
    u2_put(0x7E); u2_stuffed(0); u2_stuffed(cmd); u2_stuffed((uint8_t)n);
    for (int i = 0; i < n; i++) u2_stuffed(d[i]);
    u2_stuffed((uint8_t)~sum); u2_put(0x7E);
    uint8_t f[48]; int k = 0, esc = 0, started = 0; uint32_t t0 = ms;
    while (ms - t0 < 100) {
        if (!(USART2->SR & USART_SR_RXNE)) continue;
        uint8_t b = (uint8_t)USART2->DR;
        if (b == 0x7E) { if (started && k) break; started = 1; continue; }
        if (!started) continue;
        if (b == 0x7D) { esc = 1; continue; }
        if (k < (int)sizeof f) f[k++] = esc ? b ^ 0x20 : b; esc = 0;
    }
    if (k < 5 || f[1] != cmd || f[2] != 0 || f[3] != k - 5) return -1;   /* address, command, state, length, data, checksum */
    uint8_t s = 0; for (int i = 0; i < k - 1; i++) s = (uint8_t)(s + f[i]);
    if ((uint8_t)~s != f[k - 1]) return -1;
    for (int i = 0; i < f[3]; i++) sps_rx[i] = f[4 + i];
    return f[3];
}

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
static int i2c_read2(uint8_t a7, uint8_t *d) {                    /* two bytes: the POS / ACK sequence of RM0008 */
    int r; I2C1->CR1 |= I2C_CR1_ACK | I2C_CR1_POS; I2C1->CR1 |= I2C_CR1_START;
    if ((r = wait_flag(I2C_SR1_SB))) return fail(r);
    I2C1->DR = (uint8_t)((a7 << 1) | 1);
    if ((r = wait_flag(I2C_SR1_ADDR))) return fail(r);
    (void)I2C1->SR2; I2C1->CR1 &= ~I2C_CR1_ACK;
    if ((r = wait_flag(I2C_SR1_BTF))) return fail(r);
    I2C1->CR1 |= I2C_CR1_STOP; d[0] = (uint8_t)I2C1->DR; d[1] = (uint8_t)I2C1->DR;
    I2C1->CR1 &= ~I2C_CR1_POS;
    for (int k = TIMEOUT; k && (I2C1->CR1 & I2C_CR1_STOP); k--);
    return 0;
}
#define ADS 0x48
static int32_t ads_mv(int ch) {                                    /* single-ended input ch (0-3) in mV, or -1 */
    uint8_t c[3] = { 0x01, (uint8_t)(0xC3 | (ch << 4)), 0x83 };     /* OS = 1, MUX = 1xx, +-4.096 V, single-shot, 128 SPS, comparator off */
    if (i2c_write(ADS, c, 3)) return -1;
    uint8_t b[2] = { 0, 0 }; uint32_t t0 = ms;
    do { uint8_t p = 0x01; if (i2c_write(ADS, &p, 1) || i2c_read2(ADS, b)) return -1; } while (!(b[0] & 0x80) && ms - t0 < 50);
    uint8_t p = 0x00; if (i2c_write(ADS, &p, 1) || i2c_read2(ADS, b)) return -1;
    int16_t raw = (int16_t)(b[0] << 8 | b[1]);
    return (int32_t)raw / 8;                                        /* 4096 mV / 32768 counts */
}

/* ---- the Ra-02 (SX1278) on SPI1 ---- */
static uint8_t spi(uint8_t b) { SPI1->DR = b; while (!(SPI1->SR & SPI_SR_RXNE)) ; return (uint8_t)SPI1->DR; }
static void nss(int lv) { while (SPI1->SR & SPI_SR_BSY) ; GPIOA->BSRR = lv ? 1u << 4 : 1u << 20; }
static void lw(uint8_t a, uint8_t v) { nss(0); spi(a | 0x80); spi(v); nss(1); }
static uint8_t lr(uint8_t a) { nss(0); spi(a & 0x7F); uint8_t v = spi(0); nss(1); return v; }
static int lora_init(void) {
    GPIOB->BSRR = 1u << 16; delay_ms(1); GPIOB->BSRR = 1u; delay_ms(10);   /* RST low 1 ms, then 10 ms to start */
    if (lr(0x42) != 0x12) return 0;                                  /* RegVersion */
    lw(0x01, 0x80);                                                  /* LoRa + SLEEP */
    lw(0x06, 0x6C); lw(0x07, 0x40); lw(0x08, 0x00);                  /* 433.0 MHz = 0x6C4000 x 32 MHz / 2^19 */
    lw(0x09, 0x8F);                                                  /* PA_BOOST, 17 dBm */
    lw(0x0E, 0x80); lw(0x0F, 0x00);                                  /* FIFO: TX from 80h, RX from 00h */
    lw(0x1D, 0x72); lw(0x1E, 0x74); lw(0x26, 0x04);                  /* 125 kHz, CR 4/5, explicit header; SF7, CRC on; AGC */
    lw(0x01, 0x81);                                                  /* STDBY */
    return 1;
}
static int lora_send(const char *s) {                              /* 1 = TxDone */
    int n = 0; while (s[n]) n++;
    lw(0x01, 0x81); lw(0x0D, 0x80);
    nss(0); spi(0x80); for (int i = 0; i < n; i++) spi((uint8_t)s[i]); nss(1);   /* burst write into the FIFO */
    lw(0x22, (uint8_t)n); lw(0x40, 0x40);                           /* payload length; DIO0 = TxDone */
    lw(0x01, 0x83);                                                  /* TX */
    uint32_t t0 = ms; while (!(GPIOB->IDR & 2u) && ms - t0 < 500) { }
    int ok = (lr(0x12) & 0x08) != 0; lw(0x12, 0xFF);
    lw(0x40, 0x00); lw(0x01, 0x85);                                  /* DIO0 = RxDone, listen (RX continuous) */
    return ok;
}
static int lora_recv(char *out, int max, int *rssi) {             /* length of a received packet, 0 = none */
    if (!(GPIOB->IDR & 2u)) return 0;
    uint8_t f = lr(0x12); lw(0x12, 0xFF);
    if (!(f & 0x40) || (f & 0x20)) return 0;                         /* RxDone without a CRC error */
    int n = lr(0x13); if (n > max - 1) n = max - 1;
    lw(0x0D, lr(0x10));
    nss(0); spi(0x00); for (int i = 0; i < n; i++) out[i] = (char)spi(0); nss(1);
    out[n] = 0; *rssi = -164 + lr(0x1A);
    return n;
}

int main(void) {
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_IOPBEN | RCC_APB2ENR_AFIOEN | RCC_APB2ENR_USART1EN | RCC_APB2ENR_SPI1EN;
    RCC->APB1ENR |= RCC_APB1ENR_USART2EN | RCC_APB1ENR_USART3EN | RCC_APB1ENR_TIM2EN | RCC_APB1ENR_I2C1EN;
    gpio_cfg(GPIOA, 9, GPIO_AF_PP_2MHZ); USART1->BRR = 69; USART1->CR1 = USART_CR1_UE | USART_CR1_TE;
    SysTick->LOAD = 8000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;
    /* anemometer: PA0 input with pull-up, TIM2 CH1 capture on falling edges, 10 kHz count */
    gpio_cfg(GPIOA, 0, GPIO_IN_PULL); GPIOA->ODR |= 1u;
    TIM2->PSC = 799; TIM2->ARR = 0xFFFF; TIM2->CCMR1 = 1u; TIM2->CCER = TIM_CCER_CC1E | TIM_CCER_CC1P; TIM2->DIER = TIM_DIER_CC1IE; TIM2->CR1 = 1u;
    NVIC_EnableIRQ(TIM2_IRQn);
    /* USART2 (SPS30) 115200 8N1; USART3 (ZE07) 9600, receive interrupt */
    gpio_cfg(GPIOA, 2, GPIO_AF_PP_2MHZ); gpio_cfg(GPIOA, 3, GPIO_IN_PULL); GPIOA->ODR |= 1u << 3;
    USART2->BRR = 69; USART2->CR1 = USART_CR1_UE | USART_CR1_TE | USART_CR1_RE;
    gpio_cfg(GPIOB, 11, GPIO_IN_PULL); GPIOB->ODR |= 1u << 11;
    USART3->BRR = 833; USART3->CR1 = USART_CR1_UE | USART_CR1_RE | USART_CR1_RXNEIE; NVIC_EnableIRQ(USART3_IRQn);
    /* I2C1 on PB6 / PB7, 100 kHz */
    gpio_cfg(GPIOB, 6, GPIO_AF_OD_2MHZ); gpio_cfg(GPIOB, 7, GPIO_AF_OD_2MHZ);
    I2C1->CR2 = 8; I2C1->CCR = 40; I2C1->TRISE = 9; I2C1->CR1 = I2C_CR1_PE;
    /* SPI1: PA5 SCK, PA6 MISO, PA7 MOSI; PA4 NSS, PB0 RST, PB1 DIO0 */
    gpio_cfg(GPIOA, 5, GPIO_AF_PP_2MHZ); gpio_cfg(GPIOA, 6, GPIO_IN_FLOATING); gpio_cfg(GPIOA, 7, GPIO_AF_PP_2MHZ);
    gpio_cfg(GPIOA, 4, GPIO_OUT_PP_2MHZ); GPIOA->BSRR = 1u << 4;
    gpio_cfg(GPIOB, 0, GPIO_OUT_PP_2MHZ); gpio_cfg(GPIOB, 1, GPIO_IN_FLOATING);
    SPI1->CR1 = SPI_CR1_MSTR | SPI_CR1_SSM | SPI_CR1_SSI | (2u << SPI_CR1_BR_Pos) | SPI_CR1_SPE;

    puts_("Weather station: anemometer (PA0, TIM2 capture), SPS30 (USART2), ZE07-CO (USART3), ADS1115 (I2C1), Ra-02 LoRa (SPI1)\r\n");
    delay_ms(100);
    int lora = lora_init();
    puts_(lora ? "Ra-02: SX1278 found (RegVersion 12h), 433.0 MHz SF7 125 kHz\r\n" : "Ra-02: no answer (3.3 V? NSS PA4, RST PB0, SPI1 pins?)\r\n");
    int sps = sps_cmd(0x00, (const uint8_t[]){ 0x01, 0x05 }, 2) == 0;
    puts_(sps ? "SPS30: measuring (16-bit values)\r\n" : "SPS30: no answer (TX -> PA3, RX <- PA2, SEL open, 115200?)\r\n");

    int32_t pm25 = -1, pm10 = -1, sent = 0; uint32_t t_next = ms + 1000, t_lora = ms + 10000;
    for (;;) {
        char rxb[40]; int rssi;
        if (lora && lora_recv(rxb, sizeof rxb, &rssi)) { puts_("LoRa: the gateway says \""); puts_(rxb); puts_("\" ("); putn(rssi, 0); puts_(" dBm)\r\n"); }
        if ((int32_t)(ms - t_next) < 0) { __asm volatile ("wfi"); continue; }   /* sleep until the next interrupt (SysTick every 1 ms) */
        t_next += 1000;
        if (sps && sps_cmd(0x03, 0, 0) == 20) { pm25 = sps_rx[2] << 8 | sps_rx[3]; pm10 = sps_rx[6] << 8 | sps_rx[7]; }   /* PM2.5 and PM10 */
        int32_t w = wind_x10(), dac = ads_mv(0), sol = ads_mv(1), co = co_x10;
        puts_("wind "); putn(w, 1); puts_(" m/s  PM2.5 "); if (pm25 < 0) puts_("--"); else putn(pm25, 0);
        puts_("  PM10 "); if (pm10 < 0) puts_("--"); else putn(pm10, 0); puts_(" ug/m3  CO ");
        if (co < 0) puts_("--"); else putn(co, 1); puts_(ms < 180000 ? " ppm, warming up (DAC " : " ppm (DAC ");
        if (dac < 0) puts_("--"); else { putn(dac, 0); puts_(" mV = "); putn((dac - 400) * 5000 / 1600, 1); puts_(" ppm"); }
        puts_(")  solar "); if (sol < 0) puts_("--"); else putn(sol * 6 / 10, 2); puts_(" V\r\n");
        if (lora && (int32_t)(ms - t_lora) >= 0) {
            t_lora += 10000;
            char m[48], *p = m; const char *h = "WX,"; while (*h) *p++ = *h++;
            p = addn(p, w, 1); *p++ = ','; p = addn(p, pm25, 0); *p++ = ','; p = addn(p, pm10, 0); *p++ = ','; p = addn(p, co, 1); *p++ = ','; p = addn(p, sol < 0 ? 0 : sol * 6 / 10, 2); *p = 0;
            int ok = lora_send(m); sent++;
            puts_("LoRa: sent \""); puts_(m); puts_(ok ? "\" (TxDone)\r\n" : "\" (no TxDone)\r\n");
        }
    }
}
