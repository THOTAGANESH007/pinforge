#include <stdint.h>
#include "lpc17xx.h"

/* Conveyor sorting station: parts ride a belt past two sensors; the metal ones are pushed into their own bin.
     Entry: an E18-D80NK photoelectric switch (5 V, from the 5 V supply part) counts every part: P0.4, falling-edge GPIO interrupt. Its output is
       open collector: the pin's own pull-up (on at reset) gives the high level.
     Metal: an LJ12A3-4-Z/BX inductive sensor on the 24 V supply sees metal parts. Its NPN output reaches the board through channel 1 of a PC817 board:
       IN1 to +24 V, G (input) to the sensor's black wire, jumper 1 removed; V1 to P0.15 (pull-up, falling-edge interrupt), G (output) to GND.
       24 V never reaches the pin.
     Diverter: a servo on P2.0 (PWM1.1) swings to 90° for 0.8 s when a metal part passes, then back to 0°.
     Status: a 24 V tower light, its common (brown) wire on +24 V; green (running) and red (stopped) pulled to the 24 V − by two IRLZ44N MOSFETs,
       gates on P0.16 and P0.17. The 24 V − is joined to the board's GND so the gates have a reference.
     Emergency stop: its NC contact 11-12 between P0.9 (pull-up) and GND. Pressed, or a broken wire: P0.9 goes HIGH and everything stops
       (diverter home, red light). Twisting it free does not restart the station (EN ISO 13850): the operator sends 's' on the serial monitor.
   Try it: click "Pass an object" on the E18 and "Pass a metal part" on the LJ12A3, then press the mushroom and release it.
   Serial monitor: UART0 at 9600 baud. CCLK = 4 MHz (internal RC), PCLK = 1 MHz: one PWM tick is 1 us. */

static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }
static void putc_(char c) { while (!(LPC_UART0->LSR & LSR_THRE)); LPC_UART0->THR = c; }
static void puts_(const char *s) { while (*s) putc_(*s++); }
static void putu(uint32_t v) { char b[11]; int i = 0; do { b[i++] = (char)('0' + v % 10); v /= 10; } while (v); while (i) putc_(b[--i]); }

static volatile int running;
static volatile uint32_t parts, metal, divert_until;
#define SERVO_HOME 1000u   /* pulse in us: 1.0 ms = 0° */
#define SERVO_PUSH 1500u   /* 1.5 ms = 90° */
static void servo(uint32_t us) { LPC_PWM1->MR1 = us; LPC_PWM1->LER = 2; }

void EINT3_IRQHandler(void) {                       /* the GPIO interrupts share the EINT3 vector */
    uint32_t f = LPC_GPIOINT->IO0IntStatF;
    LPC_GPIOINT->IO0IntClr = f;
    if (!running) return;
    if (f & (1u << 4)) parts++;                     /* a part at the entry */
    if (f & (1u << 15)) { metal++; servo(SERVO_PUSH); divert_until = ms + 800; }   /* metal under the inductive sensor */
}
static void lights(int green, int red) {
    if (green) LPC_GPIO0->FIOSET = 1u << 16; else LPC_GPIO0->FIOCLR = 1u << 16;
    if (red) LPC_GPIO0->FIOSET = 1u << 17; else LPC_GPIO0->FIOCLR = 1u << 17;
}
static int estop_pressed(void) { return (LPC_GPIO0->FIOPIN >> 9) & 1u; }

int main(void) {
    SysTick->LOAD = 4000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;                    /* 1 ms tick */
    LPC_PINCON->PINSEL0 |= (1u << 4) | (1u << 6);                                      /* P0.2 = TXD0, P0.3 = RXD0 */
    LPC_UART0->LCR = LCR_DLAB | 3; LPC_UART0->DLL = 6; LPC_UART0->DLM = 0; LPC_UART0->FDR = (12u << 4) | 1; LPC_UART0->LCR = 3; LPC_UART0->FCR = 7;

    LPC_GPIO0->FIODIR |= (1u << 16) | (1u << 17); lights(0, 1);                        /* MOSFET gates */
    /* P0.4, P0.9, P0.15 are GPIO inputs with their pull-ups (the reset state of PINSEL0 / PINMODE0) */

    /* servo: PWM1.1 on P2.0, 20 ms period */
    LPC_PINCON->PINSEL4 = (LPC_PINCON->PINSEL4 & ~3u) | 1u;
    LPC_PWM1->PR = 0; LPC_PWM1->MR0 = 19999; LPC_PWM1->MR1 = SERVO_HOME; LPC_PWM1->MCR = 2; LPC_PWM1->LER = 3;
    LPC_PWM1->PCR = 1u << 9; LPC_PWM1->TCR = 2; LPC_PWM1->TCR = 9;

    LPC_GPIOINT->IO0IntClr = (1u << 4) | (1u << 15);
    LPC_GPIOINT->IO0IntEnF |= (1u << 4) | (1u << 15);
    NVIC_EnableIRQ(EINT3_IRQn);

    puts_("Conveyor sorting station. 's' = start after an emergency stop\r\n");
    uint32_t shown_parts = 0, shown_metal = 0, high_ms = 0, low_ms = 0, last = ms;
    int pressed = estop_pressed();
    if (!pressed) { running = 1; lights(1, 0); puts_("RUNNING\r\n"); } else puts_("STOPPED: the emergency stop is pressed\r\n");
    for (;;) {
        if (ms != last) {                                       /* once a millisecond: filter the emergency stop contact (it bounces for ~2 ms) */
            last = ms;
            if (estop_pressed()) { low_ms = 0; if (++high_ms >= 5 && !pressed) pressed = 1; }
            else { high_ms = 0; if (++low_ms >= 20 && pressed) { pressed = 0; if (!running) puts_("emergency stop released: send 's' to start\r\n"); } }
            if (pressed && running) {
                running = 0; servo(SERVO_HOME); divert_until = 0; lights(0, 1);
                puts_("EMERGENCY STOP: station stopped\r\n");
            }
            if (divert_until && (int32_t)(ms - divert_until) >= 0) { divert_until = 0; servo(SERVO_HOME); }
        }
        if (LPC_UART0->LSR & LSR_RDR) {
            char c = (char)LPC_UART0->RBR;
            if (c == 's' || c == 'S') {
                if (pressed) puts_("release the emergency stop first (twist it)\r\n");
                else if (!running) { running = 1; lights(1, 0); puts_("RUNNING\r\n"); }
            }
        }
        if (parts != shown_parts || metal != shown_metal) {
            shown_parts = parts; shown_metal = metal;
            puts_("parts "); putu(shown_parts); puts_("   metal (diverted) "); putu(shown_metal); puts_("\r\n");
        }
    }
}
