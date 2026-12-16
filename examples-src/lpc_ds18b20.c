#include <stdint.h>
#include "lpc17xx.h"

/* DS18B20 waterproof temperature probe on P0.9, 1-Wire done in software ("bit-banged"), a reading every second.
   1-Wire is one data line (DQ) that the master and the probe only ever pull LOW; a 4.7 k resistor from DQ to 3.3 V makes the highs.
   P0.9 keeps its output latch at 0: making it an output (FIODIR) pulls DQ low, making it an input lets go. All timing comes from
   the master's falling edges (DS18B20 data sheet):
     reset          DQ low for at least 480 us; the probe answers with a presence pulse (low) 15-60 us after DQ is released
     write a 1      low for 1-15 us, then let go;      write a 0: low for 60-120 us
     read a bit     low for at least 1 us, let go, sample within 15 us: the probe holds DQ low for a 0
   Timer0 counts microseconds (PCLK = 4 MHz / 4 = 1 MHz). A reading: reset, SKIP ROM (CCh), CONVERT T (44h), wait until a read slot
   gives 1 (up to 750 ms at 12 bits), reset, SKIP ROM, READ SCRATCHPAD (BEh): 9 bytes with a CRC.
   Wiring: red to 3V3, black to GND, yellow (DQ) to P0.9 and through 4.7 k to 3V3. Change the temperature in the probe's inspector.
   Serial console on UART0 at 9600 baud. CCLK = 4 MHz (internal RC). */
#define DQ_LOW()  (LPC_GPIO0->FIODIR |= 1u << 9)
#define DQ_FREE() (LPC_GPIO0->FIODIR &= ~(1u << 9))
#define DQ_IN()   ((LPC_GPIO0->FIOPIN >> 9) & 1u)

static void us(uint32_t n) { uint32_t t0 = LPC_TIM0->TC; while (LPC_TIM0->TC - t0 < n) { } }

static int ow_reset(void) { DQ_LOW(); us(500); DQ_FREE(); us(70); int present = !DQ_IN(); us(430); return present; }
static void ow_bit(int b) {
    __disable_irq();
    DQ_LOW();
    if (b) { us(1); DQ_FREE(); us(62); } else { us(65); DQ_FREE(); us(3); }
    __enable_irq();
}
static int ow_rbit(void) {
    __disable_irq();
    DQ_LOW(); DQ_FREE(); us(6);            /* the shortest low the CPU makes at 4 MHz, then sample well inside 15 us */
    int b = DQ_IN();
    __enable_irq();
    us(58);
    return b;
}
static void ow_write(uint8_t v) { for (int i = 0; i < 8; i++) { ow_bit(v & 1); v >>= 1; } }
static uint8_t ow_read(void) { uint8_t v = 0; for (int i = 0; i < 8; i++) { v >>= 1; if (ow_rbit()) v |= 0x80; } return v; }
static uint8_t crc8(const uint8_t *d, int n) {
    uint8_t c = 0;
    while (n--) { uint8_t b = *d++; for (int i = 0; i < 8; i++) { uint8_t mix = (c ^ b) & 1; c >>= 1; if (mix) c ^= 0x8C; b >>= 1; } }
    return c;
}

static void putc_(char c) { while (!(LPC_UART0->LSR & 0x20)) { } LPC_UART0->THR = c; }
static void puts_(const char *s) { while (*s) putc_(*s++); }
static void hex(uint8_t v) { const char *h = "0123456789ABCDEF"; putc_(h[v >> 4]); putc_(h[v & 15]); }
static void num(uint32_t v) { char b[11]; int i = 0; do { b[i++] = (char)('0' + v % 10); v /= 10; } while (v); while (i) putc_(b[--i]); }

int main(void) {
    LPC_PINCON->PINSEL0 |= (1u << 4) | (1u << 6);                     /* P0.2 = TXD0, P0.3 = RXD0 */
    LPC_UART0->LCR = 0x83; LPC_UART0->DLL = 6; LPC_UART0->DLM = 0; LPC_UART0->FDR = (12u << 4) | 1; LPC_UART0->LCR = 3; LPC_UART0->FCR = 7;
    LPC_PINCON->PINMODE0 = (LPC_PINCON->PINMODE0 & ~(3u << 18)) | (2u << 18);   /* P0.9: no pull resistor (the 4.7 k does it) */
    LPC_GPIO0->FIOCLR = 1u << 9;                                      /* output latch 0: as an output the pin pulls DQ low */
    DQ_FREE();
    LPC_TIM0->TCR = 2; LPC_TIM0->PR = 0; LPC_TIM0->TCR = 1;          /* Timer0 at PCLK = 1 MHz */

    puts_("DS18B20 on P0.9 (1-Wire)\r\n");
    if (!ow_reset()) puts_("no presence pulse: check the wiring and the 4.7 k pull-up\r\n");
    ow_write(0x33);
    uint8_t rom[8]; for (int i = 0; i < 8; i++) rom[i] = ow_read();
    puts_("ROM "); for (int i = 0; i < 8; i++) hex(rom[i]); puts_(crc8(rom, 7) == rom[7] ? " (CRC ok)\r\n" : " (CRC wrong)\r\n");

    for (;;) {
        if (!ow_reset()) { puts_("no probe\r\n"); us(50000); continue; }
        ow_write(0xCC); ow_write(0x44);
        for (int i = 0; i < 1000 && !ow_rbit(); i++) us(1000);
        ow_reset(); ow_write(0xCC); ow_write(0xBE);
        uint8_t s[9]; for (int i = 0; i < 9; i++) s[i] = ow_read();
        if (crc8(s, 8) != s[8]) { puts_("CRC error\r\n"); continue; }
        int16_t t = (int16_t)(s[0] | (s[1] << 8));
        uint32_t a = t < 0 ? -t : t;
        puts_("temperature "); if (t < 0) putc_('-'); num(a >> 4); putc_('.');
        uint32_t f = (a & 15) * 625; putc_((char)('0' + f / 1000)); putc_((char)('0' + f / 100 % 10)); putc_((char)('0' + f / 10 % 10)); putc_((char)('0' + f % 10));
        puts_(" C\r\n");
        for (int i = 0; i < 20; i++) us(50000);
    }
}
