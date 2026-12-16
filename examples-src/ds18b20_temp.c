/* DS18B20 waterproof temperature probe on PB11, 1-Wire done in software ("bit-banged"), a reading every second.
   1-Wire is one data line (DQ) that the master and the probe only ever pull LOW; a 4.7 k resistor from DQ to 3.3 V makes the highs.
   So PB11 is an open-drain output: writing 0 pulls DQ low, writing 1 lets go and the resistor pulls it up. All timing comes from the
   master's falling edges (DS18B20 data sheet):
     reset          DQ low for at least 480 us; the probe answers with a presence pulse (low) 15-60 us after DQ is released
     write a 1      low for 1-15 us, then let go;      write a 0: low for 60-120 us
     read a bit     low for at least 1 us, let go, sample within 15 us: the probe holds DQ low for a 0
   TIM2 counts microseconds (8 MHz / 8). A reading: reset, SKIP ROM (CCh), CONVERT T (44h), wait (up to 750 ms at 12 bits; the probe
   answers read slots with 0 until it is done), reset, SKIP ROM, READ SCRATCHPAD (BEh): 9 bytes with a CRC. Until the first conversion the
   probe holds +85 C: a program that reads too early sees 85.
   Wiring: red to 3V3, black to GND, yellow (DQ) to PB11 and through 4.7 k to 3V3. Change the temperature in the probe's inspector.
   Messages on USART1 (PA9) at 115200 baud. */
#include <stdint.h>
#include "stm32f1.h"

#define DQ_LOW()  (GPIOB->BRR = 1u << 11)
#define DQ_FREE() (GPIOB->BSRR = 1u << 11)
#define DQ_IN()   ((GPIOB->IDR >> 11) & 1u)

static void us(uint32_t n) { TIM2->CNT = 0; while (TIM2->CNT < n) { } }

static int ow_reset(void) {                 /* 1 = a probe answered */
    DQ_LOW(); us(500); DQ_FREE(); us(70);
    int present = !DQ_IN();
    us(430);
    return present;
}
static void ow_bit(int b) {
    __disable_irq();
    DQ_LOW();
    if (b) { us(3); DQ_FREE(); us(62); } else { us(65); DQ_FREE(); us(3); }
    __enable_irq();
}
static int ow_rbit(void) {
    __disable_irq();
    DQ_LOW(); us(2); DQ_FREE(); us(8);
    int b = DQ_IN();                        /* about 11 us after the falling edge */
    __enable_irq();
    us(55);
    return b;
}
static void ow_write(uint8_t v) { for (int i = 0; i < 8; i++) { ow_bit(v & 1); v >>= 1; } }   /* least significant bit first */
static uint8_t ow_read(void) { uint8_t v = 0; for (int i = 0; i < 8; i++) { v >>= 1; if (ow_rbit()) v |= 0x80; } return v; }
static uint8_t crc8(const uint8_t *d, int n) {   /* Dallas / Maxim CRC: x^8 + x^5 + x^4 + 1 */
    uint8_t c = 0;
    while (n--) { uint8_t b = *d++; for (int i = 0; i < 8; i++) { uint8_t mix = (c ^ b) & 1; c >>= 1; if (mix) c ^= 0x8C; b >>= 1; } }
    return c;
}

static void tx(char c) { while (!(USART1->SR & USART_SR_TXE)); USART1->DR = c; }
static void say(const char *s) { while (*s) tx(*s++); }
static void hex(uint8_t v) { const char *h = "0123456789ABCDEF"; tx(h[v >> 4]); tx(h[v & 15]); }
static void num(uint32_t v) { char b[11]; int i = 0; do { b[i++] = (char)('0' + v % 10); v /= 10; } while (v); while (i) tx(b[--i]); }

int main(void) {
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_IOPBEN | RCC_APB2ENR_USART1EN;
    RCC->APB1ENR |= RCC_APB1ENR_TIM2EN;
    gpio_cfg(GPIOA, 9, GPIO_AF_PP_2MHZ);   /* USART1 TX */
    USART1->BRR = 69; USART1->CR1 = USART_CR1_UE | USART_CR1_TE;
    DQ_FREE(); gpio_cfg(GPIOB, 11, GPIO_OUT_OD_2MHZ);   /* DQ: open drain, let go */
    TIM2->PSC = 7; TIM2->ARR = 0xFFFF; TIM2->EGR = TIM_EGR_UG; TIM2->CR1 = TIM_CR1_CEN;   /* 1 MHz; UG loads the prescaler */

    say("DS18B20 on PB11 (1-Wire)\r\n");
    if (!ow_reset()) say("no presence pulse: check the wiring and the 4.7 k pull-up\r\n");
    ow_write(0x33);                         /* READ ROM: the probe's 64-bit code (one probe on the bus) */
    uint8_t rom[8]; for (int i = 0; i < 8; i++) rom[i] = ow_read();
    say("ROM "); for (int i = 0; i < 8; i++) hex(rom[i]); say(crc8(rom, 7) == rom[7] ? " (CRC ok)\r\n" : " (CRC wrong)\r\n");

    for (;;) {
        if (!ow_reset()) { say("no probe\r\n"); us(50000); continue; }
        ow_write(0xCC); ow_write(0x44);    /* SKIP ROM, CONVERT T */
        for (int i = 0; i < 1000 && !ow_rbit(); i++) us(1000);   /* read slots answer 0 until the conversion is done */
        ow_reset(); ow_write(0xCC); ow_write(0xBE);   /* SKIP ROM, READ SCRATCHPAD */
        uint8_t s[9]; for (int i = 0; i < 9; i++) s[i] = ow_read();
        if (crc8(s, 8) != s[8]) { say("CRC error\r\n"); continue; }
        int16_t t = (int16_t)(s[0] | (s[1] << 8));        /* in 1/16 C */
        uint32_t a = t < 0 ? -t : t;
        say("temperature "); if (t < 0) tx('-'); num(a >> 4); tx('.');
        uint32_t f = (a & 15) * 625; tx((char)('0' + f / 1000)); tx((char)('0' + f / 100 % 10)); tx((char)('0' + f / 10 % 10)); tx((char)('0' + f % 10));
        say(" C\r\n");
        for (int i = 0; i < 20; i++) us(50000);           /* about a second between readings */
    }
}
