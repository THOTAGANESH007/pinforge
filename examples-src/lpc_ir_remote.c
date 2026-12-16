#include <stdint.h>
#include "lpc17xx.h"

/* IR remote control on the LPC1768: a VS1838B receiver module (KY-022) on P2.11 decodes the 21-key NEC remote. Click the remote's keys.
   NEC: 9 ms burst + 4.5 ms space, then 32 bits LSB first (address, inverted address, command, inverted command); each bit is a
   562.5 us burst and 562.5 us (0) or 1687.5 us (1) of space. The receiver stretches its bursts a little, so the program times each
   falling edge of S from the one before: 1.125 ms = 0, 2.25 ms = 1, 13.5 ms = a new frame, 11.25 ms = repeat (key held).
   A GPIO interrupt on the falling edge of P2.11 (EINT3 vector); Timer0 counts microseconds (PCLK = 1 MHz).
   Wiring: S to P2.11, + to 3V3, - to GND. Serial console on UART0 at 9600 baud. CCLK = 4 MHz (internal RC). */
static volatile uint32_t last;
static volatile int bits = -1;
static volatile uint32_t frame;
static volatile int got, repeat;

void EINT3_IRQHandler(void) {
    LPC_GPIOINT->IO2IntClr = 1u << 11;
    uint32_t now = LPC_TIM0->TC, dt = now - last;
    last = now;
    if (dt > 12500 && dt < 14500) { bits = 0; frame = 0; return; }
    if (dt > 10500 && dt < 12000 && bits < 0) { repeat = 1; return; }
    if (bits < 0) return;
    if (dt > 900 && dt < 1400) bits++;
    else if (dt > 1900 && dt < 2600) { frame |= 1u << bits; bits++; }
    else { bits = -1; return; }
    if (bits == 32) { got = 1; bits = -1; }
}

static void putc_(char c) { while (!(LPC_UART0->LSR & 0x20)) { } LPC_UART0->THR = c; }
static void puts_(const char *s) { while (*s) putc_(*s++); }
static void hex(uint8_t v) { const char *h = "0123456789ABCDEF"; putc_(h[v >> 4]); putc_(h[v & 15]); }
static const char *name(uint8_t c) {
    static const uint8_t code[21] = { 0x45, 0x46, 0x47, 0x44, 0x40, 0x43, 0x07, 0x15, 0x09, 0x16, 0x19, 0x0D, 0x0C, 0x18, 0x5E, 0x08, 0x1C, 0x5A, 0x42, 0x52, 0x4A };
    static const char *const nm[21] = { "CH-", "CH", "CH+", "PREV", "NEXT", "PLAY/PAUSE", "-", "+", "EQ", "0", "100+", "200+", "1", "2", "3", "4", "5", "6", "7", "8", "9" };
    for (int i = 0; i < 21; i++) if (code[i] == c) return nm[i];
    return "?";
}

int main(void) {
    LPC_PINCON->PINSEL0 |= (1u << 4) | (1u << 6);                     /* P0.2 = TXD0, P0.3 = RXD0 */
    LPC_UART0->LCR = 0x83; LPC_UART0->DLL = 6; LPC_UART0->DLM = 0; LPC_UART0->FDR = (12u << 4) | 1; LPC_UART0->LCR = 3; LPC_UART0->FCR = 7;
    LPC_TIM0->TCR = 2; LPC_TIM0->PR = 0; LPC_TIM0->TCR = 1;          /* Timer0 at 1 MHz */
    LPC_PINCON->PINMODE4 = (LPC_PINCON->PINMODE4 & ~(3u << 22)) | (2u << 22);   /* P2.11: no pull (the receiver has its own) */
    LPC_GPIOINT->IO2IntEnF |= 1u << 11;
    NVIC_EnableIRQ(EINT3_IRQn);

    puts_("IR receiver on P2.11: press a key on the remote\r\n");
    for (;;) {
        if (got) {
            got = 0;
            uint8_t a = frame, na = frame >> 8, c = frame >> 16, nc = frame >> 24;
            if ((uint8_t)(c ^ nc) != 0xFF || (uint8_t)(a ^ na) != 0xFF) { puts_("bad frame\r\n"); continue; }
            puts_("key "); puts_(name(c)); puts_(" (code "); hex(c); puts_("h, address "); hex(a); puts_("h)\r\n");
        }
        if (repeat) { repeat = 0; puts_("  (held)\r\n"); }
    }
}
