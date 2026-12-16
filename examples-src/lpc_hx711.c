#include <stdint.h>
#include "lpc17xx.h"

/* Weighing scale: a 50 kg load cell on an HX711 module. SCK on P2.13, DT (DOUT) on P2.12, readings on UART0.
   The HX711 makes 10 readings a second. DT goes low when one is ready; the program then sends 25 short pulses on SCK and
   reads DT after each rising edge: 24 bits, most significant first, two's complement; the 25th pulse chooses channel A with
   gain 128 for the next reading. Each pulse must stay under 50 us (a high longer than 60 us powers the chip down), so the
   interrupts are off while reading.
   1 kg = (1.0 mV/V / 50 kg) x 128 x 2^24 = 42950 counts (the load cell and the HX711 share the excitation, so the supply voltage
   drops out). A real cell is 1.0 +- 0.1 mV/V: calibrate with a known weight. The program tares first (average of 8 readings).
   Wiring: HX711 VCC to 3V3, GND to GND, SCK to P2.13, DT to P2.12; load cell red to E+, black to E-, white to A-, green to A+.
   Put a weight on the load cell in its inspector. Serial console on UART0 at 9600 baud. CCLK = 4 MHz (internal RC). */
#define SCK_HI() (LPC_GPIO2->FIOSET = 1u << 13)
#define SCK_LO() (LPC_GPIO2->FIOCLR = 1u << 13)
#define DT()     ((LPC_GPIO2->FIOPIN >> 12) & 1u)

static int32_t hx_read(void) {
    while (DT()) { }
    uint32_t v = 0;
    __disable_irq();
    for (int i = 0; i < 24; i++) { SCK_HI(); v = (v << 1) | DT(); SCK_LO(); }   /* at 4 MHz each step already takes a few microseconds */
    SCK_HI(); SCK_LO();                         /* 25th pulse: channel A, gain 128 */
    __enable_irq();
    if (v & 0x800000u) v |= 0xFF000000u;
    return (int32_t)v;
}

static void putc_(char c) { while (!(LPC_UART0->LSR & 0x20)) { } LPC_UART0->THR = c; }
static void puts_(const char *s) { while (*s) putc_(*s++); }
static void num(uint32_t v) { char b[11]; int i = 0; do { b[i++] = (char)('0' + v % 10); v /= 10; } while (v); while (i) putc_(b[--i]); }

int main(void) {
    LPC_PINCON->PINSEL0 |= (1u << 4) | (1u << 6);                     /* P0.2 = TXD0, P0.3 = RXD0 */
    LPC_UART0->LCR = 0x83; LPC_UART0->DLL = 6; LPC_UART0->DLM = 0; LPC_UART0->FDR = (12u << 4) | 1; LPC_UART0->LCR = 3; LPC_UART0->FCR = 7;
    SCK_LO(); LPC_GPIO2->FIODIR |= 1u << 13;                          /* SCK: output, low */
    LPC_PINCON->PINMODE4 = (LPC_PINCON->PINMODE4 & ~(3u << 24)) | (2u << 24);   /* P2.12 (DT): no pull resistor, the HX711 drives it */

    puts_("HX711 scale: taring...\r\n");
    int32_t tare = 0; for (int i = 0; i < 8; i++) tare += hx_read() / 8;
    puts_("ready\r\n");
    for (;;) {
        int32_t d = hx_read() - tare;
        int32_t g = d * 100 / 4295;
        puts_("weight "); if (g < 0) { putc_('-'); g = -g; }
        num((uint32_t)g / 1000); putc_('.'); uint32_t r = (uint32_t)g % 1000; putc_((char)('0' + r / 100)); putc_((char)('0' + r / 10 % 10)); putc_((char)('0' + r % 10));
        puts_(" kg\r\n");
    }
}
