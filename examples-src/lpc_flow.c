#include <stdint.h>
#include "lpc17xx.h"

/* Water flow meter: a YF-S201 flow sensor counted by Timer2 in counter mode (rising edges on CAP2.0 = P0.4), shown once a second.
   The usual figure is 7.5 pulses a second per L/min, i.e. 450 pulses a litre:
       flow (L/min) = pulses in one second / 7.5        volume (litres) = all pulses / 450
   The maker's own table agrees near 12 L/min (90.2 pulses a second) but gives about 8 % more at 2-10 L/min (49.3 at 6 L/min),
   so at low flow this reads a little high, as a real sensor does: for exact numbers, calibrate with a measured volume of water.
   Timer2 counts the pulses by itself, so the CPU only reads and clears the counter once a second (SysTick). Timer2 is powered
   off at reset (PCONP bit 22): switch it on first.
   The sensor needs 5 V (it does not work below about 4.5 V): this board has no 5 V pin, so a 5 V supply part powers it. Its OUT is
   then a 5 V signal, which the LPC1768's digital pins tolerate. Wiring: VCC to the supply's 5V, the supply's GND and the sensor's
   GND to the board's GND, OUT to P0.4. Set the flow in the sensor's inspector (below about 1 L/min the turbine does not turn).
   Serial console on UART0 at 9600 baud. CCLK = 4 MHz (internal RC). */
static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }

static void putc_(char c) { while (!(LPC_UART0->LSR & 0x20)) { } LPC_UART0->THR = c; }
static void puts_(const char *s) { while (*s) putc_(*s++); }
static void num(uint32_t v) { char b[11]; int i = 0; do { b[i++] = (char)('0' + v % 10); v /= 10; } while (v); while (i) putc_(b[--i]); }
static void fixed(uint32_t v, int d) { uint32_t p = 1; for (int i = 0; i < d; i++) p *= 10; num(v / p); putc_('.'); for (uint32_t q = p / 10; q; q /= 10) putc_((char)('0' + v / q % 10)); }

int main(void) {
    SysTick->LOAD = 4000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;   /* 1 ms tick */
    LPC_PINCON->PINSEL0 |= (1u << 4) | (1u << 6);                     /* P0.2 = TXD0, P0.3 = RXD0 */
    LPC_UART0->LCR = 0x83; LPC_UART0->DLL = 6; LPC_UART0->DLM = 0; LPC_UART0->FDR = (12u << 4) | 1; LPC_UART0->LCR = 3; LPC_UART0->FCR = 7;

    LPC_SC->PCONP |= 1u << 22;                                        /* power Timer2 */
    LPC_PINCON->PINSEL0 |= 3u << 8;                                   /* P0.4 = CAP2.0 */
    LPC_PINCON->PINMODE0 = (LPC_PINCON->PINMODE0 & ~(3u << 8)) | (2u << 8);   /* no pull resistor: the sensor has its own */
    LPC_TIM2->CTCR = 1;                                               /* counter mode: TC counts rising edges on CAP2.0 */
    LPC_TIM2->TCR = 2; LPC_TIM2->TCR = 1;                             /* reset, then run */

    puts_("YF-S201 flow meter on P0.4 (Timer2 counts the pulses)\r\n");
    uint32_t total = 0, next = 1000;
    for (;;) {
        if ((int32_t)(ms - next) >= 0) {
            next += 1000;
            uint32_t n = LPC_TIM2->TC; LPC_TIM2->TCR = 3; LPC_TIM2->TCR = 1;   /* pulses in the last second, then clear */
            total += n;
            puts_("flow "); fixed(n * 4 / 3, 1);                     /* n / 7.5 L/min, with one decimal */
            puts_(" L/min, total "); fixed(total * 20 / 9, 3);       /* total / 450 litres, in mL */
            puts_(" L\r\n");
        }
    }
}
