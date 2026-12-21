/* Plant inputs and remote alarms: eight switches through a 74HC165, four analog values through a 16-channel multiplexer, the tank level sent to a
   PLC as 4-20 mA (and read back on a 4-20 mA receiver to check the loop), and SMS alarms and status replies through a 4G modem.
     74HC165 (8 inputs): VCC 3.3 V, GND; SER_OUT to PB14 (SPI2 MISO), CLK to PB13 (SPI2 SCK), SH/LD from PB12, CE to GND. A = door (1 = open),
       B = tank high-level float (1 = high), C = pump fault (1 = fault); D-H tied to GND. Read: SH/LD low then high (load), then one SPI byte
       (mode 0, 1 MHz): bit 7 = H ... bit 0 = A.
     CD74HC4067 (analog mux): VCC 3.3 V, GND, EN to GND, S0-S3 from PA4-PA7, SIG to PA0 (ADC1 channel 0). C0 = tank level, C1 = line pressure,
       C2 = temperature, C3 = the alarm level setting (potentiometers here, 0-3.3 V = 0-100 %).
     4-20 mA transmitter (MCP4725 + XTR115, I2C 60h) and receiver (ADS1115 + INA196, I2C 48h): +5V, GND, SCL PB6, SDA PB7 (I2C1, 100 kHz). The loop:
       the 24 V supply's + to LOOP+, LOOP- to the receiver's IN, the receiver's GND terminal to the supply's - and the board's GND. Tank level
       0-100 % = 4-20 mA = DAC code 670-3460; the receiver reads it back (1608 counts a mA at +-2.048 V).
     A7670C 4G modem: VIN 5 V, GND, TXD to PA3 (USART2 RX), RXD from PA2 (USART2 TX), 115200 baud. Wait for *ATREADY: 1, then ATE0, AT+CMGF=1 and
       AT+CREG? until it says 0,1 (home) or 0,5 (roaming). An alarm (door open, high level, pump fault, or the tank above the alarm level) sends one
       SMS when it starts. An SMS "STATUS" from the phone (+CMTI: "SM",n then AT+CMGR=n) gets an SMS with the values back.
   Messages on USART1 (PA9) at 115200 baud. Try it: flip the switches, turn the potentiometers, send STATUS from the modem's settings. */
#include <stdint.h>
#include "stm32f1.h"

static volatile uint32_t ms; void SysTick_Handler(void) { ms++; }
static void delay_ms(uint32_t d) { uint32_t t = ms + d; while ((int32_t)(ms - t) < 0) __asm volatile ("wfi"); }   /* sleep between SysTicks */
static void putc_(char c) { while (!(USART1->SR & USART_SR_TXE)); USART1->DR = (uint32_t)c; }
static void puts_(const char *s) { while (*s) putc_(*s++); }
static char *addn(char *p, int32_t v, int dec) {
    if (v < 0) { *p++ = '-'; v = -v; }
    char b[14]; int i = 0;
    for (int k = 0; k < dec; k++) { b[i++] = (char)('0' + v % 10); v /= 10; }
    if (dec) b[i++] = '.';
    do { b[i++] = (char)('0' + v % 10); v /= 10; } while (v);
    while (i) *p++ = b[--i];
    return p;
}
static char *adds(char *p, const char *s) { while (*s) *p++ = *s++; return p; }
static void putn(int32_t v, int dec) { char b[16]; *addn(b, v, dec) = 0; puts_(b); }

/* ---- 74HC165 on SPI2 ---- */
static uint8_t inputs(void) {
    GPIOB->BSRR = 1u << 28; for (volatile int i = 0; i < 4; i++) { } GPIOB->BSRR = 1u << 12;   /* SH/LD pulse: load A-H */
    SPI2->DR = 0; while (!(SPI2->SR & SPI_SR_RXNE)) { } return (uint8_t)SPI2->DR;
}
/* ---- the multiplexer and the ADC ---- */
static int32_t analog_pct(int ch) {                                /* % x 10 */
    GPIOA->BSRR = (0xFu << 20) | ((uint32_t)ch << 4);               /* S0-S3 on PA4-PA7 */
    for (volatile int i = 0; i < 20; i++) { }                       /* a few microseconds for the switch */
    ADC1->CR2 |= ADC_CR2_ADON; while (!(ADC1->SR & ADC_SR_EOC)) { }
    return (int32_t)(ADC1->DR & 0xFFF) * 1000 / 4095;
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
static int i2c_read2(uint8_t a7, uint8_t *d) {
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
static int loop_set(int32_t pct10) {                               /* 0-1000 (% x 10) -> 4-20 mA: DAC code 670-3460 (fast-mode write) */
    uint32_t code = 670u + (uint32_t)pct10 * 2790u / 1000u;
    uint8_t b[2] = { (uint8_t)(code >> 8), (uint8_t)code }; return i2c_write(0x60, b, 2);
}
static int32_t loop_read(void) {                                   /* mA x 100 from the receiver, or -1 */
    uint8_t c[3] = { 0x01, 0xC5, 0x83 };                            /* start, AIN0 to GND, +-2.048 V, single-shot, 128 SPS */
    if (i2c_write(0x48, c, 3)) return -1;
    uint8_t b[2] = { 0, 0 }; uint32_t t0 = ms;
    do { uint8_t p = 1; if (i2c_write(0x48, &p, 1) || i2c_read2(0x48, b)) return -1; } while (!(b[0] & 0x80) && ms - t0 < 50);
    uint8_t p = 0; if (i2c_write(0x48, &p, 1) || i2c_read2(0x48, b)) return -1;
    int32_t raw = (int16_t)(b[0] << 8 | b[1]);
    return (raw * 100 + 804) / 1608;
}

/* ---- the modem on USART2: lines collected by the receive interrupt ---- */
static volatile char rxl[8][64]; static volatile int rx_w, rx_r, rx_k; static volatile char prompt;
void USART2_IRQHandler(void) {
    char c = (char)USART2->DR;
    if (c == '>') prompt = 1;
    if (c == '\r') return;
    if (c == '\n') { if (rx_k) { rxl[rx_w][rx_k] = 0; rx_w = (rx_w + 1) & 7; rx_k = 0; } return; }
    if (rx_k < 63) rxl[rx_w][rx_k++] = c;
}
static int line(char *out, uint32_t wait) {                        /* the next line from the modem within wait ms, 0 = none */
    uint32_t t0 = ms;
    while (rx_r == rx_w) { if (ms - t0 >= wait) return 0; __asm volatile ("wfi"); }   /* a character or the next SysTick wakes it */
    int i = 0; while ((out[i] = rxl[rx_r][i])) i++;
    rx_r = (rx_r + 1) & 7; return 1;
}
static void at_send(const char *s) { while (*s) { while (!(USART2->SR & USART_SR_TXE)); USART2->DR = (uint8_t)*s++; } }
static int starts(const char *s, const char *p) { while (*p) if (*s++ != *p++) return 0; return 1; }
static int has(const char *s, const char *p) { for (; *s; s++) if (starts(s, p)) return 1; return 0; }
static char urc_sms = 0; static int urc_idx;                       /* a +CMTI ("SMS received") can come at any time, also while waiting */
static int urc(const char *l) {                                    /* 1 = it was a +CMTI: note its index */
    if (!starts(l, "+CMTI:")) return 0;
    int n = 0; for (const char *p = l; *p; p++) if (*p >= '0' && *p <= '9') n = n * 10 + (*p - '0');
    urc_sms = 1; urc_idx = n; return 1;
}
static int at(const char *cmd, const char *want, char *got, uint32_t wait) {   /* 1 = OK (and the line starting with want copied) */
    char l[64]; at_send(cmd); at_send("\r");
    uint32_t t0 = ms;
    while (ms - t0 < wait) {
        if (!line(l, 10) || urc(l)) continue;
        if (want && got && starts(l, want)) { int i = 0; while ((got[i] = l[i])) i++; }
        if (starts(l, "OK")) return 1;
        if (has(l, "ERROR")) return 0;
    }
    return 0;
}
static int sms(const char *text) {
    char l[64]; prompt = 0; at_send("AT+CMGS=\"+919876543210\"\r");
    uint32_t t0 = ms; while (!prompt && ms - t0 < 2000) { }
    if (!prompt) return 0;
    at_send(text); at_send("\x1A");
    t0 = ms; while (ms - t0 < 10000) { if (!line(l, 10) || urc(l)) continue; if (starts(l, "+CMGS:")) { line(l, 200); return 1; } if (has(l, "ERROR")) return 0; }
    return 0;
}

int main(void) {
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_IOPBEN | RCC_APB2ENR_AFIOEN | RCC_APB2ENR_USART1EN | RCC_APB2ENR_ADC1EN;
    RCC->APB1ENR |= RCC_APB1ENR_USART2EN | RCC_APB1ENR_I2C1EN | RCC_APB1ENR_SPI2EN;
    gpio_cfg(GPIOA, 9, GPIO_AF_PP_2MHZ); USART1->BRR = 69; USART1->CR1 = USART_CR1_UE | USART_CR1_TE;
    SysTick->LOAD = 8000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;
    /* SPI2: PB13 SCK, PB14 MISO (PB15 MOSI unused but set up, as SPI2 needs); PB12 SH/LD */
    gpio_cfg(GPIOB, 13, GPIO_AF_PP_2MHZ); gpio_cfg(GPIOB, 15, GPIO_AF_PP_2MHZ); gpio_cfg(GPIOB, 14, GPIO_IN_FLOATING); gpio_cfg(GPIOB, 12, GPIO_OUT_PP_2MHZ); GPIOB->BSRR = 1u << 12;
    SPI2->CR1 = SPI_CR1_MSTR | SPI_CR1_SSM | SPI_CR1_SSI | (2u << SPI_CR1_BR_Pos) | SPI_CR1_SPE;   /* 8 MHz / 8 = 1 MHz, mode 0 */
    /* the mux: S0-S3 on PA4-PA7, SIG on PA0 (analog) */
    for (int i = 4; i <= 7; i++) gpio_cfg(GPIOA, i, GPIO_OUT_PP_2MHZ);
    gpio_cfg(GPIOA, 0, 0x0u);                                       /* analog input */
    ADC1->SQR3 = 0; ADC1->SMPR2 = 7u; ADC1->CR2 = ADC_CR2_ADON; delay_ms(1);
    ADC1->CR2 |= ADC_CR2_CAL; while (ADC1->CR2 & ADC_CR2_CAL) { }
    /* I2C1 */
    gpio_cfg(GPIOB, 6, GPIO_AF_OD_2MHZ); gpio_cfg(GPIOB, 7, GPIO_AF_OD_2MHZ);
    I2C1->CR2 = 8; I2C1->CCR = 40; I2C1->TRISE = 9; I2C1->CR1 = I2C_CR1_PE;
    /* USART2: the modem, 115200, receive interrupt */
    gpio_cfg(GPIOA, 2, GPIO_AF_PP_2MHZ); gpio_cfg(GPIOA, 3, GPIO_IN_PULL); GPIOA->ODR |= 1u << 3;
    USART2->BRR = 69; USART2->CR1 = USART_CR1_UE | USART_CR1_TE | USART_CR1_RE | USART_CR1_RXNEIE; NVIC_EnableIRQ(USART2_IRQn);

    puts_("Plant alarms: 74HC165 (SPI2), CD74HC4067 + ADC (PA0), 4-20 mA out and back (I2C1), A7670C modem (USART2)\r\n");
    loop_set(0);                                                    /* 4 mA at once: the PLC must not see a broken loop while the modem starts */
    char l[64]; int ready = 0, reg = 0;
    uint32_t t0 = ms; while (ms - t0 < 15000 && !ready) if (line(l, 10) && starts(l, "*ATREADY")) ready = 1;
    if (ready) { at("ATE0", 0, 0, 500); at("AT+CMGF=1", 0, 0, 500); puts_("Modem: ready, text mode\r\n"); } else puts_("Modem: not ready (VIN 5 V? TXD -> PA3, RXD <- PA2?)\r\n");

    uint8_t was = 0; int hi_was = 0; uint32_t t_next = ms, t_reg = ms;
    for (;;) {
        if (ready && !reg && (int32_t)(ms - t_reg) >= 0) {           /* registration: once a second until registered */
            t_reg = ms + 1000; char r[64]; r[0] = 0;
            if (at("AT+CREG?", "+CREG:", r, 500) && (has(r, ",1") || has(r, ",5"))) { reg = 1; puts_("Modem: registered on the network\r\n"); }
        }
        if (line(l, 0)) urc(l);
        if ((int32_t)(ms - t_next) < 0) { __asm volatile ("wfi"); continue; }
        t_next += 500;
        uint8_t in = inputs();
        int32_t lvl = analog_pct(0), prs = analog_pct(1), tmp = analog_pct(2), set = analog_pct(3);
        loop_set(lvl); delay_ms(10); int32_t ma = loop_read();
        puts_("in "); for (int b = 0; b < 3; b++) putc_((in >> b) & 1 ? '1' : '0');
        puts_("  level "); putn(lvl, 1); puts_(" %  pressure "); putn(prs, 1); puts_(" %  temp "); putn(tmp, 1); puts_(" %  alarm at "); putn(set, 1);
        puts_(" %  loop "); if (ma < 0) puts_("--"); else putn(ma, 2); puts_(" mA\r\n");
        /* alarms: when one starts, one SMS */
        int hi = lvl > set; uint8_t rise = (uint8_t)(in & ~was & 7);
        if (reg && (rise || (hi && !hi_was))) {
            char m[96], *p = adds(m, "ALARM:");
            if (rise & 1) p = adds(p, " door open");
            if (rise & 2) p = adds(p, " high level float");
            if (rise & 4) p = adds(p, " pump fault");
            if (hi && !hi_was) { p = adds(p, " tank "); p = addn(p, lvl, 1); p = adds(p, " % above "); p = addn(p, set, 1); p = adds(p, " %"); }
            *p = 0; puts_("SMS: "); puts_(m); puts_(sms(m) ? " (sent)\r\n" : " (not sent)\r\n");
        }
        was = in; hi_was = hi;
        /* an SMS came in: read it, answer STATUS */
        if (urc_sms) {
            urc_sms = 0; char cmd[24], *q = addn(adds(cmd, "AT+CMGR="), urc_idx, 0); *q = 0;
            at_send(cmd); at_send("\r");
            char body[64]; body[0] = 0; int got = 0; uint32_t t1 = ms;
            while (ms - t1 < 1000) { if (!line(l, 10) || urc(l)) continue; if (starts(l, "+CMGR:")) { got = 1; continue; } if (got == 1) { int i = 0; while ((body[i] = l[i])) i++; got = 2; } if (starts(l, "OK")) break; }
            puts_("SMS in: \""); puts_(body); puts_("\"\r\n");
            if (has(body, "STATUS")) {
                char m[96], *p = adds(m, "STATUS level "); p = addn(p, lvl, 1); p = adds(p, "% pressure "); p = addn(p, prs, 1); p = adds(p, "% temp ");
                p = addn(p, tmp, 1); p = adds(p, "% loop "); p = addn(p, ma, 2); p = adds(p, "mA door "); p = adds(p, in & 1 ? "open" : "shut"); *p = 0;
                puts_("SMS: "); puts_(m); puts_(sms(m) ? " (sent)\r\n" : " (not sent)\r\n");
            }
            char del[24], *d = addn(adds(del, "AT+CMGD="), urc_idx, 0); *d = 0; at(del, 0, 0, 500);
        }
    }
}
