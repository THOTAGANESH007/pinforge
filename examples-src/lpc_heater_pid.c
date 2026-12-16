#include <stdint.h>
#include "lpc17xx.h"

/* Heater temperature control: a 12 V 40 W cartridge heater in an aluminium block, held at 60 °C by a PI controller.
   Temperature: a PT100 probe in the block, read by a MAX31865 board on SSP1 (P0.7 SCK1, P0.8 MISO1, P0.9 MOSI1, P0.10 CS, P0.11 RDY).
   Heater: switched by an IRLZ44N MOSFET from a 12 V supply; its gate on P2.0 = PWM1.1, 100 Hz (duty 0-100 %).
   A 10 k resistor from the gate to GND keeps the MOSFET off while the program starts.
   Safety: above 90 °C, or if the probe is faulty (open or shorted), the heater is switched off and stays off.
   The MAX31865 runs in automatic mode (a new result every 16.7 ms, RDY goes low); the 3-wire probe needs configuration bit D4.
   Messages on UART0 at 9600 baud, twice a second. CCLK = 4 MHz (internal RC), PCLK = 1 MHz. */

#define SETPOINT 60.0f      /* °C */
#define LIMIT    90.0f      /* °C: over-temperature cut-off */

static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }
static void putc_(char c) { while (!(LPC_UART0->LSR & LSR_THRE)); LPC_UART0->THR = c; }
static void puts_(const char *s) { while (*s) putc_(*s++); }
static void put1(int32_t v) {                          /* v in tenths, printed as 12.3 */
    if (v < 0) { putc_('-'); v = -v; }
    char b[12]; int i = 0; int32_t w = v / 10; do { b[i++] = (char)('0' + w % 10); w /= 10; } while (w);
    while (i) putc_(b[--i]);
    putc_('.'); putc_((char)('0' + v % 10));
}

/* ---- MAX31865 on SSP1, SPI mode 3 (CPOL = 1, CPHA = 1), 500 kHz ---- */
#define CS_LOW()  (LPC_GPIO0->FIOCLR = 1u << 10)
#define CS_HIGH() do { while (LPC_SSP1->SR & SSP_SR_BSY); LPC_GPIO0->FIOSET = 1u << 10; } while (0)
static uint8_t spi(uint8_t b) { LPC_SSP1->DR = b; while (!(LPC_SSP1->SR & SSP_SR_RNE)); return (uint8_t)LPC_SSP1->DR; }
static void rtd_write(uint8_t reg, uint8_t v) { CS_LOW(); spi(0x80 | reg); spi(v); CS_HIGH(); }
static uint8_t rtd_read8(uint8_t reg) { CS_LOW(); spi(reg); uint8_t v = spi(0); CS_HIGH(); return v; }
static uint16_t rtd_read16(uint8_t reg) { CS_LOW(); spi(reg); uint16_t v = (uint16_t)(spi(0) << 8); v |= spi(0); CS_HIGH(); return v; }

/* resistance -> temperature: Callendar-Van Dusen above 0 °C, R = R0 (1 + A T + B T²), solved with two Newton steps */
static float rtd_temp(float r) {
    const float A = 3.9083e-3f, B = -5.775e-7f, R0 = 100.0f;
    float t = (r / R0 - 1.0f) / A;
    for (int i = 0; i < 2; i++) t -= (R0 * (1.0f + A * t + B * t * t) - r) / (R0 * (A + 2.0f * B * t));
    return t;
}

static void heater(uint32_t pct) { LPC_PWM1->MR1 = pct; LPC_PWM1->LER = 2; }   /* MR0 = 100: MR1 is the duty in percent */

int main(void) {
    SysTick->LOAD = 4000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;                    /* 1 ms tick */
    LPC_PINCON->PINSEL0 |= (1u << 4) | (1u << 6);                                      /* P0.2 = TXD0, P0.3 = RXD0 */
    LPC_UART0->LCR = LCR_DLAB | 3; LPC_UART0->DLL = 6; LPC_UART0->DLM = 0; LPC_UART0->FDR = (12u << 4) | 1; LPC_UART0->LCR = 3; LPC_UART0->FCR = 7;

    /* PWM1.1 on P2.0 for the MOSFET gate: 1 MHz / 100 = 10 kHz counter, 100 steps = 100 Hz */
    LPC_PINCON->PINSEL4 = (LPC_PINCON->PINSEL4 & ~3u) | 1u;
    LPC_PWM1->PR = 99; LPC_PWM1->MR0 = 100; LPC_PWM1->MR1 = 0; LPC_PWM1->MCR = 2; LPC_PWM1->LER = 3;
    LPC_PWM1->PCR = 1u << 9; LPC_PWM1->TCR = 2; LPC_PWM1->TCR = 9;

    /* SSP1 master, 8-bit frames, mode 3, 1 MHz / 2 = 500 kHz; CS (P0.10) idles high; RDY (P0.11) is an input */
    LPC_SC->PCONP |= PCONP_PCSSP1;
    LPC_PINCON->PINSEL0 = (LPC_PINCON->PINSEL0 & ~((3u << 14) | (3u << 16) | (3u << 18))) | (2u << 14) | (2u << 16) | (2u << 18);
    LPC_GPIO0->FIOSET = 1u << 10; LPC_GPIO0->FIODIR |= 1u << 10;
    LPC_SSP1->CR0 = 7 | (1u << 6) | (1u << 7); LPC_SSP1->CPSR = 2; LPC_SSP1->CR1 = SSP_CR1_SSE;

    /* VBIAS on, automatic conversions, 3-wire probe, clear any fault, 60 Hz filter */
    rtd_write(0x00, 0xD2);
    puts_("Heater control: set point "); put1((int32_t)(SETPOINT * 10)); puts_(" C, cut-off at "); put1((int32_t)(LIMIT * 10)); puts_(" C\r\n");

    float integ = 0.0f; uint32_t last = 0, shown = 0, duty = 0; int tripped = 0;
    for (;;) {
        if (LPC_GPIO0->FIOPIN & (1u << 11)) continue;     /* RDY high: no new result yet */
        uint16_t raw = rtd_read16(0x01);                   /* reading the result sets RDY high again */
        if (raw & 1u) {                                    /* the fault flag */
            uint8_t f = rtd_read8(0x07); heater(0); tripped = 1;
            puts_("PROBE FAULT (status 0x"); putc_("0123456789ABCDEF"[f >> 4]); putc_("0123456789ABCDEF"[f & 15]); puts_("): heater off\r\n");
            rtd_write(0x00, 0xD2);                         /* clear the fault and go on reading */
            continue;
        }
        float r = (float)(raw >> 1) * 430.0f / 32768.0f, t = rtd_temp(r);
        if (t > LIMIT && !tripped) { tripped = 1; puts_("OVER-TEMPERATURE: heater off\r\n"); }
        if (ms - last >= 100) {                            /* the controller runs ten times a second */
            float dt = (float)(ms - last) / 1000.0f; last = ms;
            float e = SETPOINT - t, u = 6.0f * e + integ;  /* PI: Kp = 6 %/K, Ki = 0.15 %/(K s) */
            if (u > 0.0f && u < 100.0f) integ += 0.15f * e * dt;          /* no wind-up while the output is at a limit */
            if (u < 0.0f) u = 0.0f;
            if (u > 100.0f) u = 100.0f;
            duty = tripped ? 0 : (uint32_t)(u + 0.5f); heater(duty);
        }
        if (ms - shown >= 500) {
            shown = ms; puts_("T = "); put1((int32_t)(t * 10.0f + (t >= 0 ? 0.5f : -0.5f))); puts_(" C  set "); put1((int32_t)(SETPOINT * 10));
            puts_(" C  heater "); put1((int32_t)duty * 10); puts_(tripped ? " %  (off: cut-off)\r\n" : " %\r\n");
        }
    }
}
