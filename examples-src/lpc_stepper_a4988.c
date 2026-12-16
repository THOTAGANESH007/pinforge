#include <stdint.h>
#include "lpc17xx.h"

/* Stepper motor on the LPC1768: a NEMA 17 driven by an A4988 driver board, with a speed ramp.
   The A4988 moves the motor one microstep for each rising edge on STEP, in the direction set by DIR; EN low switches its outputs on.
   The board's DIP switch is set to 1/16 microsteps (all three on), so one turn is 200 full steps x 16 = 3200 microsteps.
   A stepper cannot start at full speed: from standstill this motor follows about 1000 full steps a second. The program starts at
   300, speeds up steadily (constant acceleration) to 1200 full steps a second (6 turns a second), and slows down the same way
   before it stops: 5 turns one way, a pause, 5 turns back.
   Timer0 counts microseconds (PCLK = 1 MHz); each step is timed from the one before, and the STEP pulse is 2 us high (the A4988
   needs 1 us). Wiring: STEP P2.11, DIR P2.12, EN P2.13, VDD to 3V3 and GND to GND (the logic side), VMOT and GND to a 12 V
   supply (the motor side), the supply's - to the board's GND. Motor: black 2B, green 2A (coil A), red 1A, blue 1B (coil B).
   The current limit is set with Vref on the driver (0.6 V = 0.75 A a coil).
   Serial console on UART0 at 9600 baud. CCLK = 4 MHz (internal RC). */
#define STEP  (1u << 11)
#define DIR   (1u << 12)
#define EN    (1u << 13)
#define V0    4800u     /* start speed: 300 full steps a second, in microsteps a second (x 16) */
#define VMAX  19200u    /* top speed: 1200 full steps a second */
#define ACC   32000u    /* acceleration: 2000 full steps a second, every second */

static void putc_(char c) { while (!(LPC_UART0->LSR & 0x20)) { } LPC_UART0->THR = c; }
static void puts_(const char *s) { while (*s) putc_(*s++); }
static void num(int32_t v) { char b[11]; int i = 0; if (v < 0) { putc_('-'); v = -v; } do { b[i++] = (char)('0' + v % 10); v /= 10; } while (v); while (i) putc_(b[--i]); }
static void wait_us(uint32_t n) { uint32_t t = LPC_TIM0->TC; while (LPC_TIM0->TC - t < n) { } }

static int32_t pos;   /* where the program thinks the motor is, in microsteps */

static void move(int32_t steps) {
    if (steps > 0) LPC_GPIO2->FIOSET = DIR; else LPC_GPIO2->FIOCLR = DIR;   /* DIR: high = one way, low = the other */
    wait_us(5);                                          /* DIR set well before the first STEP (the A4988 needs 200 ns) */
    uint32_t n = steps > 0 ? (uint32_t)steps : (uint32_t)-steps, v = V0;
    uint32_t t = LPC_TIM0->TC;
    for (uint32_t i = 0; i < n; i++) {
        uint32_t gap = 1000000u / v;                     /* microseconds until this step */
        while (LPC_TIM0->TC - t < gap) { }
        t += gap;
        LPC_GPIO2->FIOSET = STEP;                        /* STEP high ... */
        wait_us(2);
        LPC_GPIO2->FIOCLR = STEP;                        /* ... and low: one microstep */
        uint32_t left = n - i - 1, stop = (v * v - V0 * V0) / (2 * ACC);   /* microsteps needed to slow down to V0 */
        if (left <= stop) { uint32_t dv = ACC * gap / 1000000u; v = v > V0 + dv ? v - dv : V0; }
        else if (v < VMAX) { v += ACC * gap / 1000000u; if (v > VMAX) v = VMAX; }
    }
    pos += steps;
}

int main(void) {
    LPC_PINCON->PINSEL0 |= (1u << 4) | (1u << 6);                     /* P0.2 = TXD0, P0.3 = RXD0 */
    LPC_UART0->LCR = 0x83; LPC_UART0->DLL = 6; LPC_UART0->DLM = 0; LPC_UART0->FDR = (12u << 4) | 1; LPC_UART0->LCR = 3; LPC_UART0->FCR = 7;
    LPC_TIM0->TCR = 2; LPC_TIM0->PR = 0; LPC_TIM0->TCR = 1;          /* Timer0 at 1 MHz */
    LPC_GPIO2->FIOCLR = STEP | DIR | EN;                              /* all low (EN low = outputs on) */
    LPC_GPIO2->FIODIR |= STEP | DIR | EN;
    wait_us(10000);                                      /* the A4988 needs 1 ms after power-up before the first step */
    puts_("A4988 + NEMA 17, 1/16 microsteps (3200 a turn)\r\n");
    for (;;) {
        puts_("5 turns forward, up to 1200 full steps a second\r\n");
        move(5 * 3200);
        puts_("position "); num(pos); puts_(" microsteps\r\n");
        wait_us(500000);
        puts_("5 turns back\r\n");
        move(-5 * 3200);
        puts_("position "); num(pos); puts_(" microsteps\r\n");
        wait_us(500000);
    }
}
