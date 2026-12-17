/* Energy monitor: a PZEM-004T v3.0 measures a 1000 W heater on the mains, and an SSR-40DA switches that heater from a pin.
     PZEM-004T: its TTL side's 5V and GND from the board, its TX to PA3 (USART2 RX), its RX to PA2 (USART2 TX). Modbus RTU, 9600 baud 8N1, address 01h.
       Once a second the program reads the ten input registers (function 04h from 0000h): voltage (0.1 V), current (0.001 A, two registers, low word
       first), power (0.1 W, two), energy (1 Wh, two), frequency (0.1 Hz), power factor (0.01) and the alarm flag.
       At the start it sets the power alarm to 1500 W (function 06h, holding register 0001h) and the energy counter to zero (function 42h).
     SSR-40DA: input 3 (+) on PB0, 4 (-) to GND; its load side is in series with the heater (the load set in the PZEM's inspector).
   The heater runs 6 s on, 4 s off. When the meter's alarm says the power is above 1500 W (a bigger load than planned) the SSR is switched off for good.
   A request with no answer within 100 ms (no mains on the meter, a wire wrong) or a wrong CRC is reported.
   Try it: set the PZEM's load to 2000 W while it runs. Messages on USART1 (PA9) at 115200 baud. */
#include <stdint.h>
#include "stm32f1.h"

static volatile uint32_t ms; void SysTick_Handler(void) { ms++; }
static void delay_ms(uint32_t d) { uint32_t t = ms + d; while ((int32_t)(ms - t) < 0) { } }
static void putc_(char c) { while (!(USART1->SR & USART_SR_TXE)); USART1->DR = (uint32_t)c; }
static void puts_(const char *s) { while (*s) putc_(*s++); }
static void putn(uint32_t v, int dec) {                 /* v / 10^dec with dec decimals: putn(2301, 1) prints 230.1 */
    char b[14]; int i = 0;
    for (int k = 0; k < dec; k++) { b[i++] = (char)('0' + v % 10); v /= 10; }
    if (dec) b[i++] = '.';
    do { b[i++] = (char)('0' + v % 10); v /= 10; } while (v);
    while (i) putc_(b[--i]);
}

/* ---- Modbus RTU master on USART2 ---- */
static uint16_t crc16(const uint8_t *b, int n) {
    uint16_t c = 0xFFFF;
    for (int i = 0; i < n; i++) { c ^= b[i]; for (int k = 0; k < 8; k++) c = (c & 1) ? (uint16_t)((c >> 1) ^ 0xA001) : (uint16_t)(c >> 1); }
    return c;
}
static uint8_t rx[40];
static int mb_xfer(const uint8_t *req, int n, int want) {          /* sends req + its CRC, returns the length of a good answer, 0 = none, -1 = bad CRC */
    uint8_t f[12]; for (int i = 0; i < n; i++) f[i] = req[i];
    uint16_t c = crc16(f, n); f[n] = (uint8_t)c; f[n + 1] = (uint8_t)(c >> 8);
    (void)USART2->SR; (void)USART2->DR;                             /* drop anything left over */
    for (int i = 0; i < n + 2; i++) { while (!(USART2->SR & USART_SR_TXE)); USART2->DR = f[i]; }
    uint32_t t0 = ms, last = ms; int k = 0;
    while (ms - t0 < 100) {
        if (USART2->SR & USART_SR_RXNE) { uint8_t b = (uint8_t)USART2->DR; if (k < (int)sizeof rx) rx[k++] = b; last = ms; if (k >= want) break; }
        else if (k && ms - last > 5) break;                         /* 5 ms of silence: the frame has ended */
    }
    if (!k) return 0;
    if (k < 4 || crc16(rx, k - 2) != (uint16_t)(rx[k - 2] | (rx[k - 1] << 8))) return -1;
    return k;
}
static uint16_t reg(int i) { return (uint16_t)((rx[3 + 2 * i] << 8) | rx[4 + 2 * i]); }

static void ssr(int on) { GPIOB->BSRR = on ? 1u : 1u << 16; }

int main(void) {
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_IOPBEN | RCC_APB2ENR_USART1EN | RCC_APB2ENR_AFIOEN;
    RCC->APB1ENR |= RCC_APB1ENR_USART2EN;
    gpio_cfg(GPIOA, 9, GPIO_AF_PP_2MHZ); USART1->BRR = 69; USART1->CR1 = USART_CR1_UE | USART_CR1_TE;
    SysTick->LOAD = 8000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;
    gpio_cfg(GPIOB, 0, GPIO_OUT_PP_2MHZ); ssr(0);
    /* USART2: PA2 TX to the meter's RX, PA3 RX from the meter's TX, 8 MHz / 9600 = 833 */
    gpio_cfg(GPIOA, 2, GPIO_AF_PP_2MHZ); gpio_cfg(GPIOA, 3, GPIO_IN_PULL); GPIOA->ODR |= 1u << 3;
    USART2->BRR = 833; USART2->CR1 = USART_CR1_UE | USART_CR1_TE | USART_CR1_RE;

    puts_("Energy monitor: PZEM-004T on USART2 (Modbus RTU 9600), SSR-40DA on PB0\r\n");
    delay_ms(200);
    static const uint8_t set_alarm[6] = { 0x01, 0x06, 0x00, 0x01, 0x05, 0xDC };   /* holding register 0001h = 1500 W */
    static const uint8_t reset_e[2] = { 0x01, 0x42 };
    if (mb_xfer(set_alarm, 6, 8) == 8) puts_("Power alarm set to 1500 W\r\n"); else puts_("No answer from the meter (mains on its voltage terminals? TX / RX crossed?)\r\n");
    if (mb_xfer(reset_e, 2, 4) == 4) puts_("Energy counter reset\r\n");

    static const uint8_t read_all[6] = { 0x01, 0x04, 0x00, 0x00, 0x00, 0x0A };   /* 10 input registers from 0000h */
    int tripped = 0; uint32_t t_read = ms, t_cycle = ms;
    ssr(1); puts_("Heater on\r\n");
    for (;;) {
        uint32_t c = (ms - t_cycle) % 10000;                         /* 6 s on, 4 s off */
        if (!tripped) { static int was = 1; int on = c < 6000; if (on != was) { was = on; ssr(on); puts_(on ? "Heater on\r\n" : "Heater off\r\n"); } }
        if (ms - t_read < 1000) continue;
        t_read = ms;
        int n = mb_xfer(read_all, 6, 25);
        if (n == 0) { puts_("no answer\r\n"); continue; }
        if (n < 0) { puts_("bad CRC\r\n"); continue; }
        if (rx[1] & 0x80) { puts_("exception "); putn(rx[2], 0); puts_("\r\n"); continue; }
        uint32_t amps = reg(1) | ((uint32_t)reg(2) << 16), watts = reg(3) | ((uint32_t)reg(4) << 16), wh = reg(5) | ((uint32_t)reg(6) << 16);
        putn(reg(0), 1); puts_(" V  "); putn(amps, 3); puts_(" A  "); putn(watts, 1); puts_(" W  "); putn(wh, 3); puts_(" kWh  ");
        putn(reg(7), 1); puts_(" Hz  PF "); putn(reg(8), 2);
        if (reg(9) == 0xFFFF && !tripped) { tripped = 1; ssr(0); puts_("  ALARM: above 1500 W, heater switched off for good"); }
        puts_("\r\n");
    }
}
