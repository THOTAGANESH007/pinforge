#include <stdint.h>
#include "lpc17xx.h"

/* Energy monitor on the LPC1768: a PZEM-004T v3.0 measures a 1000 W heater on the mains, and an SSR-40DA switches that heater from a pin.
     PZEM-004T: its TTL side's 5V from the 5 V supply part (the board has no 5 V pin) and GND, its TX to P0.16 (RXD1), its RX to P0.15 (TXD1).
       Modbus RTU, 9600 baud 8N1, address 01h. Once a second the program reads the ten input registers (function 04h from 0000h): voltage (0.1 V),
       current (0.001 A, two registers, low word first), power (0.1 W, two), energy (1 Wh, two), frequency (0.1 Hz), power factor (0.01), alarm.
       At the start it sets the power alarm to 1500 W (function 06h, holding register 0001h) and the energy counter to zero (function 42h).
     SSR-40DA: input 3 (+) on P2.5, 4 (-) to GND; its load side is in series with the heater (the load set in the PZEM's inspector).
   The heater runs 6 s on, 4 s off. When the meter's alarm says the power is above 1500 W the SSR is switched off for good.
   Try it: set the PZEM's load to 2000 W while it runs. Messages on UART0 at 9600 baud. CCLK = 4 MHz (internal RC), PCLK = 1 MHz. */

static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }
static void delay_ms(uint32_t d) { uint32_t t = ms + d; while ((int32_t)(ms - t) < 0) { } }
static void putc_(char c) { while (!(LPC_UART0->LSR & LSR_THRE)); LPC_UART0->THR = c; }
static void puts_(const char *s) { while (*s) putc_(*s++); }
static void putn(uint32_t v, int dec) {                 /* v / 10^dec with dec decimals: putn(2301, 1) prints 230.1 */
    char b[14]; int i = 0;
    for (int k = 0; k < dec; k++) { b[i++] = (char)('0' + v % 10); v /= 10; }
    if (dec) b[i++] = '.';
    do { b[i++] = (char)('0' + v % 10); v /= 10; } while (v);
    while (i) putc_(b[--i]);
}

/* ---- Modbus RTU master on UART1 ---- */
static uint16_t crc16(const uint8_t *b, int n) {
    uint16_t c = 0xFFFF;
    for (int i = 0; i < n; i++) { c ^= b[i]; for (int k = 0; k < 8; k++) c = (c & 1) ? (uint16_t)((c >> 1) ^ 0xA001) : (uint16_t)(c >> 1); }
    return c;
}
static uint8_t rx[40];
static int mb_xfer(const uint8_t *req, int n, int want) {          /* sends req + its CRC, returns the length of a good answer, 0 = none, -1 = bad CRC */
    uint8_t f[12]; for (int i = 0; i < n; i++) f[i] = req[i];
    uint16_t c = crc16(f, n); f[n] = (uint8_t)c; f[n + 1] = (uint8_t)(c >> 8);
    while (LPC_UART1->LSR & LSR_RDR) (void)LPC_UART1->RBR;          /* drop anything left over */
    for (int i = 0; i < n + 2; i++) { while (!(LPC_UART1->LSR & LSR_THRE)); LPC_UART1->THR = f[i]; }
    uint32_t t0 = ms, last = ms; int k = 0;
    while (ms - t0 < 100) {
        if (LPC_UART1->LSR & LSR_RDR) { uint8_t b = (uint8_t)LPC_UART1->RBR; if (k < (int)sizeof rx) rx[k++] = b; last = ms; if (k >= want) break; }
        else if (k && ms - last > 5) break;
    }
    if (!k) return 0;
    if (k < 4 || crc16(rx, k - 2) != (uint16_t)(rx[k - 2] | (rx[k - 1] << 8))) return -1;
    return k;
}
static uint16_t reg(int i) { return (uint16_t)((rx[3 + 2 * i] << 8) | rx[4 + 2 * i]); }

static void ssr(int on) { if (on) LPC_GPIO2->FIOSET = 1u << 5; else LPC_GPIO2->FIOCLR = 1u << 5; }

int main(void) {
    SysTick->LOAD = 4000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;
    LPC_PINCON->PINSEL0 |= (1u << 4) | (1u << 6);
    LPC_UART0->LCR = LCR_DLAB | 3; LPC_UART0->DLL = 6; LPC_UART0->DLM = 0; LPC_UART0->FDR = (12u << 4) | 1; LPC_UART0->LCR = 3; LPC_UART0->FCR = 7;
    /* UART1: P0.15 = TXD1 (to the meter's RX), P0.16 = RXD1 (from the meter's TX), 9600 8N1 at PCLK 1 MHz */
    LPC_PINCON->PINSEL0 = (LPC_PINCON->PINSEL0 & ~(3u << 30)) | (1u << 30);
    LPC_PINCON->PINSEL1 = (LPC_PINCON->PINSEL1 & ~3u) | 1u;
    LPC_UART1->LCR = LCR_DLAB | 3; LPC_UART1->DLL = 6; LPC_UART1->DLM = 0; LPC_UART1->FDR = (12u << 4) | 1; LPC_UART1->LCR = 3; LPC_UART1->FCR = 7;
    LPC_GPIO2->FIODIR |= 1u << 5; ssr(0);

    puts_("Energy monitor: PZEM-004T on UART1 (Modbus RTU 9600), SSR-40DA on P2.5\r\n");
    delay_ms(200);
    static const uint8_t set_alarm[6] = { 0x01, 0x06, 0x00, 0x01, 0x05, 0xDC };   /* holding register 0001h = 1500 W */
    static const uint8_t reset_e[2] = { 0x01, 0x42 };
    if (mb_xfer(set_alarm, 6, 8) == 8) puts_("Power alarm set to 1500 W\r\n"); else puts_("No answer from the meter (mains on its voltage terminals? TX / RX crossed?)\r\n");
    if (mb_xfer(reset_e, 2, 4) == 4) puts_("Energy counter reset\r\n");

    static const uint8_t read_all[6] = { 0x01, 0x04, 0x00, 0x00, 0x00, 0x0A };
    int tripped = 0, was = 1; uint32_t t_read = ms, t_cycle = ms;
    ssr(1); puts_("Heater on\r\n");
    for (;;) {
        uint32_t c = (ms - t_cycle) % 10000;
        if (!tripped) { int on = c < 6000; if (on != was) { was = on; ssr(on); puts_(on ? "Heater on\r\n" : "Heater off\r\n"); } }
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
