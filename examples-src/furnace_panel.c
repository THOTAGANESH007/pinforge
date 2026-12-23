/* Furnace control panel: a type K thermocouple on a MAX31856, an LCD 20x4, a 4-channel relay board and an 8-way DIP switch.
     MAX31856 board (VIN 3.3 V) on SPI1 in mode 1: SCK PA5, SDO -> PA6 (MISO), SDI <- PA7 (MOSI), CS PA4; DRDY on PB0 (low = a new result),
       FLT on PB1 (open drain, pull-up on: low = a fault). Set to type K, automatic conversions, 50 Hz filter, open-probe detection.
       The probe sits in the heater's aluminium block.
     LCD 20x4 in 4-bit mode: D4-D7 PA0-PA3, RS PB10, E PB11, R/W to GND, contrast pot on V0, backlight on 5 V.
     DIP switch: switches 1-3 on PB12-PB14 = the set point (40 + 20 x their binary value, 40-180 °C), switch 4 on PB15 = RUN.
       The other side of the switches is on GND and the pins have their pull-ups on, so an ON switch reads 0.
     Relay board (5 V, IN low = on): K1 (PB5) = the 12 V 40 W heater, K2 (PB6) = the cooling fan, K3 (PB7) = the alarm lamp, K4 (PB8) spare.
       The 12 V supply's minus is joined to the board's GND (one common ground for the panel).
   Control: on / off with 2 °C each side of the set point (a relay must not chatter), the fan cools when stopped and still above 45 °C,
   ALARM (heater off, lamp on) when the probe is open, a fault is flagged or the block is 15 °C above the set point.
   A line on USART1 (PA9, 115200 baud) every second. CPU at 8 MHz (internal RC). */
#include <stdint.h>
#include "stm32f1.h"

static volatile uint32_t ms; void SysTick_Handler(void) { ms++; }
static void delay_ms(uint32_t d) { uint32_t t = ms + d; while ((int32_t)(ms - t) < 0) { } }
static void delay_us(uint32_t us) { for (volatile uint32_t i = 0; i < us; i++) { } }   /* about 1.1 us a turn at 8 MHz */
static void putc_(char c) { while (!(USART1->SR & USART_SR_TXE)); USART1->DR = (uint8_t)c; }
static void puts_(const char *s) { while (*s) putc_(*s++); }

/* ---- numbers as text: v / 10 with one decimal, or a whole number, right aligned in w characters ---- */
static void fmt(char *o, int32_t v, int dec, int w) {
    char b[12]; int i = 0, neg = v < 0; if (neg) v = -v;
    if (dec) { b[i++] = (char)('0' + v % 10); v /= 10; b[i++] = '.'; }
    do { b[i++] = (char)('0' + v % 10); v /= 10; } while (v);
    if (neg) b[i++] = '-';
    int k = 0; while (w-- > i) o[k++] = ' '; while (i) o[k++] = b[--i]; o[k] = 0;
}

/* ---- LCD 20x4, 4-bit: D4-D7 = PA0-PA3, RS PB10, E PB11 ---- */
static void lcd_nib(uint8_t n) {
    GPIOA->BSRR = (uint32_t)(n & 15) | ((uint32_t)(~n & 15) << 16);
    GPIOB->BSRR = 1u << 11; __NOP(); __NOP(); __NOP(); __NOP(); GPIOB->BRR = 1u << 11;    /* E high for at least 230 ns */
}
static char *cat(char *o, const char *s) { while (*s) *o++ = *s++; *o = 0; return o; }
static void lcd_byte(uint8_t v, int rs) { if (rs) GPIOB->BSRR = 1u << 10; else GPIOB->BRR = 1u << 10; lcd_nib(v >> 4); lcd_nib(v & 15); delay_us(45); }
static void lcd_cmd(uint8_t c) { lcd_byte(c, 0); if (c < 4) delay_ms(3); }          /* clear and home take 1.52 ms */
static void lcd_init(void) {
    delay_ms(50); lcd_nib(3); delay_ms(5); lcd_nib(3); delay_us(150); lcd_nib(3); delay_us(50); lcd_nib(2); delay_us(50);   /* into 4-bit mode */
    lcd_cmd(0x28); lcd_cmd(0x0C); lcd_cmd(0x06); lcd_cmd(0x01);
}
static const uint8_t row_addr[4] = { 0x00, 0x40, 0x14, 0x54 };
static void lcd_row(int r, const char *s) {           /* a whole row, padded with spaces to 20 characters */
    lcd_cmd((uint8_t)(0x80 | row_addr[r])); int n = 0; while (*s && n < 20) { lcd_byte((uint8_t)*s++, 1); n++; } while (n++ < 20) lcd_byte(' ', 1);
}

/* ---- MAX31856 over SPI1 (mode 1, 1 MHz) ---- */
static uint8_t spi(uint8_t b) { while (!(SPI1->SR & SPI_SR_TXE)); SPI1->DR = b; while (!(SPI1->SR & SPI_SR_RXNE)); return (uint8_t)SPI1->DR; }
static void tc_wr(uint8_t reg, uint8_t v) { GPIOA->BRR = 1u << 4; spi((uint8_t)(0x80 | reg)); spi(v); while (SPI1->SR & SPI_SR_BSY); GPIOA->BSRR = 1u << 4; }
static void tc_rd(uint8_t reg, uint8_t *d, int n) { GPIOA->BRR = 1u << 4; spi(reg); for (int i = 0; i < n; i++) d[i] = spi(0); while (SPI1->SR & SPI_SR_BSY); GPIOA->BSRR = 1u << 4; }

static void relay(int k, int on) { if (on) GPIOB->BRR = 1u << (5 + k); else GPIOB->BSRR = 1u << (5 + k); }   /* IN low = relay on */

int main(void) {
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_IOPBEN | RCC_APB2ENR_AFIOEN | RCC_APB2ENR_USART1EN | RCC_APB2ENR_SPI1EN;
    SysTick->LOAD = 8000 - 1; SysTick->CTRL = 7;
    gpio_cfg(GPIOA, 9, GPIO_AF_PP_2MHZ); USART1->BRR = 69; USART1->CR1 = USART_CR1_UE | USART_CR1_TE;           /* 115200 baud */
    for (int p = 0; p < 4; p++) gpio_cfg(GPIOA, p, GPIO_OUT_PP_2MHZ);
    gpio_cfg(GPIOB, 10, GPIO_OUT_PP_2MHZ); gpio_cfg(GPIOB, 11, GPIO_OUT_PP_2MHZ);
    for (int p = 12; p < 16; p++) { gpio_cfg(GPIOB, p, GPIO_IN_PULL); GPIOB->BSRR = 1u << p; }                 /* DIP switch, pull-ups */
    for (int p = 5; p < 9; p++) { GPIOB->BSRR = 1u << p; gpio_cfg(GPIOB, p, GPIO_OUT_PP_2MHZ); }               /* relays off (IN high) */
    gpio_cfg(GPIOB, 0, GPIO_IN_FLOATING); gpio_cfg(GPIOB, 1, GPIO_IN_PULL); GPIOB->BSRR = 1u << 1;             /* DRDY, FLT (open drain) */
    GPIOA->BSRR = 1u << 4; gpio_cfg(GPIOA, 4, GPIO_OUT_PP_2MHZ);                                               /* CS high */
    gpio_cfg(GPIOA, 5, GPIO_AF_PP_50MHZ); gpio_cfg(GPIOA, 7, GPIO_AF_PP_50MHZ); gpio_cfg(GPIOA, 6, GPIO_IN_FLOATING);
    SPI1->CR1 = SPI_CR1_MSTR | SPI_CR1_CPHA | (2u << 3) | SPI_CR1_SSM | SPI_CR1_SSI; SPI1->CR1 |= SPI_CR1_SPE;   /* mode 1, 1 MHz */

    lcd_init();
    lcd_row(0, "Furnace panel");
    tc_wr(0x01, 0x03);                                   /* CR1: type K, 1 sample */
    tc_wr(0x02, 0xFC);                                   /* MASK: FLT for an open probe and over / under voltage */
    tc_wr(0x00, 0x80 | 0x10 | 0x01);                     /* CR0: automatic conversions, open-probe detection, 50 Hz filter */
    uint8_t cr1 = 0; tc_rd(0x01, &cr1, 1);
    puts_(cr1 == 0x03 ? "MAX31856 ready: type K, automatic, 50 Hz\r\n" : "MAX31856: no answer (check SPI mode 1, CS and VIN)\r\n");

    int32_t pv10 = 0, cj10 = 0; uint8_t fault = 0; int heat = 0, fan = 0, alarm = 0, have = 0;
    uint32_t shown = 0;
    for (;;) {
        if (!(GPIOB->IDR & (1u << 0))) {                 /* DRDY low: a new result (about every 0.1 s) */
            uint8_t d[6]; tc_rd(0x0A, d, 6);             /* 0Ah-0Bh cold junction, 0Ch-0Eh thermocouple, 0Fh faults */
            int32_t t = ((int32_t)d[2] << 24 | (int32_t)d[3] << 16 | (int32_t)d[4] << 8) >> 13;   /* 19 bits, signed, 1/128 °C */
            int32_t c = (int16_t)((d[0] << 8) | d[1]) >> 2;                                         /* 14 bits, signed, 1/64 °C */
            pv10 = t * 10 / 128; cj10 = c * 10 / 64; fault = d[5]; have = 1;
        }
        uint32_t dip = ~GPIOB->IDR >> 12;                /* ON = 1 */
        int sp = 40 + 20 * (int)(dip & 7), runsw = (dip >> 3) & 1, flt = !(GPIOB->IDR & (1u << 1));
        alarm = have && (fault != 0 || flt || pv10 > (sp + 15) * 10);
        if (!runsw || alarm || !have) heat = 0;
        else if (pv10 < (sp - 2) * 10) heat = 1;
        else if (pv10 > (sp + 2) * 10) heat = 0;
        fan = (!runsw || alarm) && pv10 > 450;
        relay(0, heat); relay(1, fan); relay(2, alarm);
        if ((int32_t)(ms - shown) >= 500) {
            shown = ms; char l[24], n[12], *q;
            fmt(n, sp, 0, 3); q = cat(l, "SP "); q = cat(q, n); cat(q, runsw ? " C   RUN" : " C   STOP"); lcd_row(0, l);
            q = cat(l, "PV"); fmt(n, pv10, 1, 7); q = cat(q, n); q = cat(q, " CJ"); fmt(n, cj10, 1, 6); cat(q, n); lcd_row(1, l);
            lcd_row(2, heat ? (fan ? "Heat ON   Fan ON" : "Heat ON   Fan off") : (fan ? "Heat off  Fan ON" : "Heat off  Fan off"));
            lcd_row(3, !alarm ? "Faults: none" : (fault & 0x01) ? "ALARM: probe open" : fault ? "ALARM: fault flag" : "ALARM: too hot");
            puts_("PV "); fmt(n, pv10, 1, 0); puts_(n); puts_(" C, SP "); fmt(n, sp, 0, 0); puts_(n);
            puts_(runsw ? " run" : " stop"); puts_(heat ? ", heater on" : ", heater off"); puts_(fan ? ", fan on" : ""); puts_(alarm ? ", ALARM" : ""); puts_("\r\n");
        }
    }
}
