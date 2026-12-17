#include <stdint.h>
#include "lpc17xx.h"

/* Positioning axis on the LPC1768: a DC gear motor on a BTS7960 (IBT-2) board turns a lead screw (8 mm a turn) that moves a carriage. A 600 P/R
   encoder on the motor's shaft measures where it is; a lever limit switch at the home end gives the zero point.
     Motor driver: RPWM = P2.0 (PWM1.1), LPWM = P2.1 (PWM1.2), 1 kHz; R_EN and L_EN both on P0.0; VCC from 3.3 V; B+ / B- from a 12 V supply.
       Current: R_IS on P0.23 (AD0.0), L_IS on P0.24 (AD0.1), 1 k on the board: the motor current / 8.5 A in volts, only while that side's PWM is high,
       so the average is divided by the duty.
     Encoder: red to 5 V (the 5 V supply part), black to GND, A (green) on P2.12, B (white) on P2.13, with the pins' pull-ups (on after reset): the
       outputs are open collector. GPIO interrupts on both edges of both feed a table that turns every step of the quadrature cycle into +1 or -1:
       2400 counts a turn = 300 counts a millimetre. (The LPC1768's quadrature encoder interface, QEI, is not simulated yet.)
     Home switch: C to GND, NC on P2.11 (pull-up): LOW while the carriage is away, HIGH when it presses the lever (or when a wire breaks).
   Homing: backwards at 40 % until the switch operates (the first edge is enough), stop; forwards at 20 % until it has released for 20 ms; there the
   count is set to 0. Then the carriage goes to 40 mm, 100 mm, 20 mm and 5 mm, slowing down near each target.
   Jam: if the motor current stays above 1.2 A for 0.3 s the motor is stopped. Try it: raise the DC motor's "mechanical load" while it moves.
   Messages on UART0 at 9600 baud. CCLK = 4 MHz (internal RC), PCLK = 1 MHz. */

#define COUNTS_PER_MM 300
#define I_JAM 1.2f

static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }
static void delay_ms(uint32_t d) { uint32_t t = ms + d; while ((int32_t)(ms - t) < 0) { } }
static void putc_(char c) { while (!(LPC_UART0->LSR & LSR_THRE)); LPC_UART0->THR = c; }
static void puts_(const char *s) { while (*s) putc_(*s++); }
static void put2(int32_t v) {
    if (v < 0) { putc_('-'); v = -v; }
    char b[12]; int i = 0; int32_t w = v / 100; do { b[i++] = (char)('0' + w % 10); w /= 10; } while (w);
    while (i) putc_(b[--i]);
    putc_('.'); putc_((char)('0' + (v / 10) % 10)); putc_((char)('0' + v % 10));
}
static void putd(int32_t v) { if (v < 0) { putc_('-'); v = -v; } char b[11]; int i = 0; do { b[i++] = (char)('0' + v % 10); v /= 10; } while (v); while (i) putc_(b[--i]); }

/* ---- the encoder: both edges of A (P2.12) and B (P2.13) ---- */
static volatile int32_t count;
static uint32_t last_ab;
static const int8_t table[16] = { 0, -1, 1, 0,  1, 0, 0, -1,  -1, 0, 0, 1,  0, 1, -1, 0 };   /* [old AB, new AB]: A changing before B counts up */
static uint32_t ab(void) { uint32_t p = LPC_GPIO2->FIOPIN; return (((p >> 12) & 1u) << 1) | ((p >> 13) & 1u); }
void EINT3_IRQHandler(void) {                            /* GPIO interrupts share the EINT3 vector */
    LPC_GPIOINT->IO2IntClr = (1u << 12) | (1u << 13);
    uint32_t now = ab();
    count += table[(last_ab << 2) | now];
    last_ab = now;
}
static int32_t pos(void) { __disable_irq(); int32_t c = count; __enable_irq(); return c; }

static int home_pressed(void) { return (LPC_GPIO2->FIOPIN >> 11) & 1u; }
static void motor(int dir, uint32_t pct) {               /* +1 forwards, -1 backwards, 0 brake (both low sides on) */
    uint32_t c = pct * 10;
    LPC_PWM1->MR1 = dir > 0 ? c : 0; LPC_PWM1->MR2 = dir < 0 ? c : 0; LPC_PWM1->LER = 6;
}
static float adc_v(uint32_t ch) {
    LPC_ADC->ADCR = (1u << ch) | (3u << 8) | ADCR_PDN | ADCR_START_NOW; uint32_t v;
    do { v = LPC_ADC->ADGDR; } while (!(v & ADGDR_DONE));
    return (float)((v >> 4) & 0xFFF) * 3.3f / 4095.0f;
}
static float amps(int dir, uint32_t pct) {
    if (!dir || pct < 10) return 0.0f;
    float s = 0.0f; for (int i = 0; i < 16; i++) s += adc_v(dir > 0 ? 0 : 1);
    return s / 16.0f * 8.5f / ((float)pct / 100.0f);
}

static int jammed;
static int move_to(int32_t target) {
    uint32_t t0 = ms, hi = 0, last = ms;
    for (;;) {
        if (ms == last) continue;
        last = ms;
        int32_t e = target - pos();
        if (e > -40 && e < 40) { motor(0, 0); break; }
        int dir = e > 0 ? 1 : -1; int32_t a = e > 0 ? e : -e;
        uint32_t pct = 15 + (uint32_t)(a / 30); if (pct > 80) pct = 80;
        motor(dir, pct);
        if (ms % 20 == 0) { float i = amps(dir, pct); if (i > I_JAM) { if (++hi >= 15) { motor(0, 0); jammed = 1; puts_("JAM: motor current "); put2((int32_t)(i * 100.0f)); puts_(" A for 0.3 s, motor stopped\r\n"); return 1; } } else hi = 0; }
        if (ms - t0 > 20000) { motor(0, 0); puts_("timeout\r\n"); return 1; }
    }
    delay_ms(150);
    return 0;
}

int main(void) {
    SysTick->LOAD = 4000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;
    LPC_PINCON->PINSEL0 |= (1u << 4) | (1u << 6);
    LPC_UART0->LCR = LCR_DLAB | 3; LPC_UART0->DLL = 6; LPC_UART0->DLM = 0; LPC_UART0->FDR = (12u << 4) | 1; LPC_UART0->LCR = 3; LPC_UART0->FCR = 7;

    /* the driver: enable on P0.0 (low until everything is set up); PWM1.1 / PWM1.2 on P2.0 / P2.1, 1 MHz / 1000 = 1 kHz */
    LPC_GPIO0->FIODIR |= 1u; LPC_GPIO0->FIOCLR = 1u;
    LPC_PINCON->PINSEL4 = (LPC_PINCON->PINSEL4 & ~0xFu) | 0x5u;
    LPC_PWM1->PR = 0; LPC_PWM1->MR0 = 1000; LPC_PWM1->MR1 = 0; LPC_PWM1->MR2 = 0; LPC_PWM1->MCR = 2; LPC_PWM1->LER = 7;
    LPC_PWM1->PCR = (1u << 9) | (1u << 10); LPC_PWM1->TCR = 2; LPC_PWM1->TCR = 9;

    /* ADC: AD0.0 on P0.23, AD0.1 on P0.24, no pull resistors on them, CLKDIV 3 (250 kHz) */
    LPC_SC->PCONP |= PCONP_PCADC;
    LPC_PINCON->PINSEL1 = (LPC_PINCON->PINSEL1 & ~((3u << 14) | (3u << 16))) | (1u << 14) | (1u << 16);
    LPC_PINCON->PINMODE1 = (LPC_PINCON->PINMODE1 & ~((3u << 14) | (3u << 16))) | (2u << 14) | (2u << 16);
    LPC_ADC->ADCR = (3u << 8) | ADCR_PDN;

    /* the encoder (P2.12, P2.13) and the home switch (P2.11): inputs with their pull-ups, as after reset */
    last_ab = ab();
    LPC_GPIOINT->IO2IntEnR |= (1u << 12) | (1u << 13); LPC_GPIOINT->IO2IntEnF |= (1u << 12) | (1u << 13);
    NVIC_EnableIRQ(EINT3_IRQn);

    puts_("Positioning axis: BTS7960 + DC motor, 600 P/R encoder on P2.12 / P2.13, home switch on P2.11\r\n");
    LPC_GPIO0->FIOSET = 1u;
    delay_ms(10);

    uint32_t t0 = ms;
    if (home_pressed()) { puts_("On the switch already: moving off it\r\n"); motor(1, 20); while (home_pressed() && ms - t0 < 5000); motor(0, 0); delay_ms(100); }
    puts_("Homing: backwards at 40 %\r\n");
    motor(-1, 40); t0 = ms;
    while (!home_pressed() && ms - t0 < 15000) { }
    motor(0, 0);
    if (!home_pressed()) { puts_("Home switch not found (wiring?). Stopped.\r\n"); for (;;); }
    puts_("Home switch operated: stop, then forwards at 20 % until it releases\r\n");
    delay_ms(150);
    motor(1, 20); uint32_t free_ms = 0, last = ms; t0 = ms;
    while (free_ms < 20 && ms - t0 < 5000) { if (ms != last) { last = ms; free_ms = home_pressed() ? 0 : free_ms + 1; } }
    motor(0, 0); delay_ms(150);
    __disable_irq(); count = 0; __enable_irq();
    puts_("Homed: position 0.00 mm\r\n");

    static const int32_t targets[4] = { 40, 100, 20, 5 };
    for (int k = 0; k < 4 && !jammed; k++) {
        puts_("Move to "); put2(targets[k] * 100); puts_(" mm\r\n");
        uint32_t ts = ms;
        if (move_to(targets[k] * COUNTS_PER_MM)) break;
        puts_("  at "); put2(pos() * 100 / COUNTS_PER_MM); puts_(" mm (count "); putd(pos()); puts_(") after "); put2((int32_t)((ms - ts) / 10)); puts_(" s\r\n");
        delay_ms(300);
    }
    if (!jammed) puts_("Done.\r\n");
    for (;;) { }
}
