#include <stdint.h>
#include "lpc17xx.h"

/* DC motor on an L298N driver, speed set by PWM on ENA.
     P2.0 = PWM1.1 -> ENA (ENA jumper taken off), P0.0 -> IN1, P0.1 -> IN2.
     Motor supply: 7.4 V (two Li-ion cells) on 12V and GND; the module's regulator makes its own 5 V. GND also goes to the board GND.
   L298 truth table: IN1 = 1, IN2 = 0 forward; IN1 = 0, IN2 = 1 reverse; IN1 = IN2 brake (fast stop); ENA = 0 coast (free-running stop).
   The bridge drops about 2 V, so the 6 V motor gets about 5.4 V at full speed.
   The program ramps the speed up and down forward, brakes, then the same in reverse and lets it coast. Serial console on UART0 at 9600 baud.
   PWM: PCLK = CCLK / 4 = 1 MHz, MR0 = 1000 -> 1 kHz; MR1 = duty in tenths of a percent. */
static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }
static void delay_ms(uint32_t n) { uint32_t t = ms; while (ms - t < n) { } }
static void puts_(const char *s) { for (; *s; s++) { while (!(LPC_UART0->LSR & 0x20)) { } LPC_UART0->THR = *s; } }
static void putn(unsigned v) { char b[6]; int i = 5; b[i] = 0; do { b[--i] = '0' + v % 10; v /= 10; } while (v && i); puts_(b + i); }
static void speed(unsigned pct) { LPC_PWM1->MR1 = pct * 10; LPC_PWM1->LER = 2; }   /* taken over at the end of the PWM period */
static void ramp(const char *dir) {
    for (unsigned p = 0; p <= 100; p += 20) { speed(p); puts_(dir); puts_(" "); putn(p); puts_(" %\r\n"); delay_ms(500); }
    for (int p = 80; p >= 0; p -= 20) { speed(p); delay_ms(300); }
}

int main(void) {
    SysTick->LOAD = 4000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;
    LPC_PINCON->PINSEL0 |= (1u << 4) | (1u << 6);
    LPC_UART0->LCR = 0x83; LPC_UART0->DLL = 6; LPC_UART0->DLM = 0; LPC_UART0->FDR = (12u << 4) | 1; LPC_UART0->LCR = 3; LPC_UART0->FCR = 7;
    LPC_GPIO0->FIODIR |= 3u;                                   /* IN1, IN2 */
    LPC_PINCON->PINSEL4 = (LPC_PINCON->PINSEL4 & ~3u) | 1u;    /* P2.0 = PWM1.1 */
    LPC_PWM1->PR = 0; LPC_PWM1->MR0 = 1000; LPC_PWM1->MR1 = 0; LPC_PWM1->MCR = 2; LPC_PWM1->LER = 3;
    LPC_PWM1->PCR = 1u << 9; LPC_PWM1->TCR = 2; LPC_PWM1->TCR = 9;
    for (;;) {
        LPC_GPIO0->FIOSET = 1u << 0; LPC_GPIO0->FIOCLR = 1u << 1; ramp("forward");
        speed(100); LPC_GPIO0->FIOSET = 3u; puts_("brake\r\n"); delay_ms(700);           /* IN1 = IN2 = 1 with ENA high: fast stop */
        LPC_GPIO0->FIOCLR = 1u << 0; LPC_GPIO0->FIOSET = 1u << 1; ramp("reverse");
        speed(100); delay_ms(500); speed(0); puts_("coast\r\n"); delay_ms(1200);        /* ENA low: it runs down on its own */
    }
}
