#include <stdint.h>
#include "lpc17xx.h"

/* IR obstacle sensor (FC-51 type) on P2.11 counts the objects that pass in front of it, like a counter on a conveyor belt.
   OUT is HIGH with nothing in front and goes LOW while an object is closer than the range set by the module's blue trimmer.
   A GPIO interrupt on the falling edge of P2.11 counts each object arriving (GPIO interrupts share the EINT3 vector).
   P2.11 and not P2.10: P2.10 held low at reset starts the LPC1768's serial bootloader instead of the program, and this sensor's
   OUT is low whenever something is in front of it.
   Wiring: VCC to 3V3, GND to GND, OUT to P2.11. Press "Pass an object" in the sensor's inspector.
   Serial console on UART0 at 9600 baud. CCLK = 4 MHz (internal RC). */
static volatile uint32_t count;

void EINT3_IRQHandler(void) {
    if (LPC_GPIOINT->IO2IntStatF & (1u << 11)) {
        LPC_GPIOINT->IO2IntClr = 1u << 11;   /* clear the flag, or the handler runs again at once */
        count++;
    }
}

static void putc_(char c) { while (!(LPC_UART0->LSR & 0x20)) { } LPC_UART0->THR = c; }
static void puts_(const char *s) { while (*s) putc_(*s++); }
static void num(uint32_t v) { char b[11]; int i = 0; do { b[i++] = (char)('0' + v % 10); v /= 10; } while (v); while (i) putc_(b[--i]); }

int main(void) {
    LPC_PINCON->PINSEL0 |= (1u << 4) | (1u << 6);                     /* P0.2 = TXD0, P0.3 = RXD0 */
    LPC_UART0->LCR = 0x83; LPC_UART0->DLL = 6; LPC_UART0->DLM = 0; LPC_UART0->FDR = (12u << 4) | 1; LPC_UART0->LCR = 3; LPC_UART0->FCR = 7;
    LPC_PINCON->PINMODE4 = (LPC_PINCON->PINMODE4 & ~(3u << 22)) | (2u << 22);   /* P2.11: no pull resistor (the module has a 10 k pull-up) */
    LPC_GPIOINT->IO2IntEnF |= 1u << 11;                               /* interrupt on the falling edge */
    NVIC_EnableIRQ(EINT3_IRQn);

    puts_("IR obstacle counter on P2.11: press 'Pass an object'\r\n");
    uint32_t shown = 0, was = 1;
    for (;;) {
        uint32_t now = (LPC_GPIO2->FIOPIN >> 11) & 1u;
        if (now != was) { was = now; puts_(now ? "clear\r\n" : "object in front\r\n"); }
        if (count != shown) { shown = count; puts_("objects: "); num(shown); puts_("\r\n"); }
    }
}
