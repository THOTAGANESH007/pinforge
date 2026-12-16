#include <stdint.h>
#include "lpc17xx.h"

/* Motor health monitoring (predictive maintenance): a DC motor on an L298N runs while the program watches its current and its vibration,
   and stops it before a fault becomes a breakdown.
     Current: an ACS712 (5 A) in series with the motor (L298N OUT1 -> IP+, IP- -> motor), powered by the 5 V supply part (the board has no 5 V pin). OUT -> P1.31 (AD0.5).
       2.5 V = 0 A, 185 mV per A. The zero point is measured first with the motor off (every ACS712 is a little off 2.5 V).
     Vibration: an ADXL345 on the motor mount, I2C2 (P0.10 SDA2, P0.11 SCL2), address 0x53 (CS and SDO open on the GY-291 board, which
       has its own pull-ups). 400 samples a second; the program works out the RMS vibration on Z (gravity taken away) every half second.
     Motor: L298N IN1 = P0.0, IN2 = P0.1 (ENA jumper on), 8 V supply on 12V / GND.
   Trip limits: current above 0.60 A (a jammed or overloaded motor) or vibration above 0.25 g RMS (a worn bearing, a loose mount).
   Try it: raise the motor's "mechanical load" or the ADXL345's "vibration" while it runs.
   Messages on UART0 at 9600 baud. CCLK = 4 MHz (internal RC), PCLK = 1 MHz. */

#define I_TRIP   0.60f   /* A */
#define VIB_TRIP 0.25f   /* g RMS */

static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }
static void delay_ms(uint32_t d) { uint32_t t = ms + d; while ((int32_t)(ms - t) < 0) { } }
static void putc_(char c) { while (!(LPC_UART0->LSR & LSR_THRE)); LPC_UART0->THR = c; }
static void puts_(const char *s) { while (*s) putc_(*s++); }
static void put2(int32_t v) {                          /* v in hundredths, printed as 1.23 */
    if (v < 0) { putc_('-'); v = -v; }
    char b[12]; int i = 0; int32_t w = v / 100; do { b[i++] = (char)('0' + w % 10); w /= 10; } while (w);
    while (i) putc_(b[--i]);
    putc_('.'); putc_((char)('0' + (v / 10) % 10)); putc_((char)('0' + v % 10));
}

/* ---- I2C2 master, 100 kHz (the same driver as the EEPROM example): 0 = ok, 1 = NACK, 2 = bus fault ---- */
#define I2C LPC_I2C2
#define TIMEOUT 30000
static uint32_t wait_si(void) { for (int n = TIMEOUT; n; n--) if (I2C->I2CONSET & I2C_SI) return I2C->I2STAT; return 0xFFFF; }
static uint32_t go(uint32_t clr) { I2C->I2CONCLR = clr; return wait_si(); }
static void stop(void) { I2C->I2CONSET = I2C_STO; I2C->I2CONCLR = I2C_SI; for (int n = TIMEOUT; n && (I2C->I2CONSET & I2C_STO); n--); }
static int fail(uint32_t s) { if (s == 0xFFFF) { I2C->I2CONCLR = I2C_I2EN; I2C->I2CONSET = I2C_I2EN; return 2; } stop(); return 1; }
static int addr_phase(uint8_t sla, uint32_t ok) {
    uint32_t s = wait_si();
    if (s != 0x08 && s != 0x10) return fail(s);
    I2C->I2DAT = sla; s = go(I2C_STA | I2C_SI);
    return s == ok ? 0 : fail(s);
}
#define ADXL 0x53
static int adxl_write(uint8_t reg, uint8_t v) {
    I2C->I2CONSET = I2C_STA;
    int r = addr_phase(ADXL << 1, 0x18); if (r) return r;
    I2C->I2DAT = reg; uint32_t s = go(I2C_SI); if (s != 0x28) return fail(s);
    I2C->I2DAT = v;   s = go(I2C_SI);          if (s != 0x28) return fail(s);
    stop(); return 0;
}
static int adxl_read(uint8_t reg, uint8_t *d, int n) {
    I2C->I2CONSET = I2C_STA;
    int r = addr_phase(ADXL << 1, 0x18); if (r) return r;
    I2C->I2DAT = reg; uint32_t s = go(I2C_SI); if (s != 0x28) return fail(s);
    I2C->I2CONSET = I2C_STA; go(I2C_SI);                    /* repeated START */
    r = addr_phase((ADXL << 1) | 1, 0x40); if (r) return r;
    for (int i = 0; i < n; i++) {
        if (i < n - 1) I2C->I2CONSET = I2C_AA; else I2C->I2CONCLR = I2C_AA;   /* ACK every byte but the last */
        s = go(I2C_SI);
        if (s != (i < n - 1 ? 0x50u : 0x58u)) return fail(s);
        d[i] = (uint8_t)I2C->I2DAT;
    }
    stop(); return 0;
}

/* ---- ACS712 on AD0.5: the average of 16 conversions, in volts ---- */
static float acs_volts(void) {
    uint32_t s = 0;
    for (int i = 0; i < 16; i++) {
        LPC_ADC->ADCR |= ADCR_START_NOW; uint32_t v;
        do { v = LPC_ADC->ADGDR; } while (!(v & ADGDR_DONE));
        LPC_ADC->ADCR &= ~(7u << 24); s += (v >> 4) & 0xFFF;
    }
    return (float)s / 16.0f * 3.3f / 4095.0f;
}

static void motor(int on) { if (on) { LPC_GPIO0->FIOSET = 1u << 0; LPC_GPIO0->FIOCLR = 1u << 1; } else LPC_GPIO0->FIOCLR = 3u; }   /* forward / off */

int main(void) {
    SysTick->LOAD = 4000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;
    LPC_PINCON->PINSEL0 |= (1u << 4) | (1u << 6);
    LPC_UART0->LCR = LCR_DLAB | 3; LPC_UART0->DLL = 6; LPC_UART0->DLM = 0; LPC_UART0->FDR = (12u << 4) | 1; LPC_UART0->LCR = 3; LPC_UART0->FCR = 7;
    LPC_GPIO0->FIODIR |= 3u; motor(0);

    /* ADC: AD0.5 on P1.31, CLKDIV 3 (250 kHz) */
    LPC_SC->PCONP |= PCONP_PCADC;
    LPC_PINCON->PINSEL3 |= 3u << 30;
    LPC_PINCON->PINMODE3 = (LPC_PINCON->PINMODE3 & ~(3u << 30)) | (2u << 30);   /* no pull resistor on an analogue input */
    LPC_ADC->ADCR = (1u << 5) | (3u << 8) | ADCR_PDN;

    /* I2C2 at 100 kHz, then the ADXL345: 400 samples a second, ±4 g at full resolution (256 counts per g), measure mode */
    LPC_SC->PCONP |= PCONP_PCI2C2;
    LPC_PINCON->PINSEL0 = (LPC_PINCON->PINSEL0 & ~((3u << 20) | (3u << 22))) | (2u << 20) | (2u << 22);
    LPC_PINCON->PINMODE0 = (LPC_PINCON->PINMODE0 & ~((3u << 20) | (3u << 22))) | (2u << 20) | (2u << 22);
    I2C->I2SCLH = 5; I2C->I2SCLL = 5;
    I2C->I2CONCLR = I2C_AA | I2C_SI | I2C_STA | I2C_I2EN; I2C->I2CONSET = I2C_I2EN;
    uint8_t id = 0;
    if (adxl_read(0x00, &id, 1) || id != 0xE5) puts_("ADXL345 not found (check SDA, SCL, power)\r\n");
    adxl_write(0x2C, 0x0C); adxl_write(0x31, 0x09); adxl_write(0x2D, 0x08);

    delay_ms(200);
    float zero = acs_volts();
    puts_("ACS712 zero point "); put2((int32_t)(zero * 100.0f + 0.5f)); puts_(" V. Motor on.\r\n");
    motor(1); delay_ms(400);                               /* let the start-up current pass */

    float sum = 0.0f, sum2 = 0.0f; int n = 0, tripped = 0; uint32_t win = ms, last = 0;
    for (;;) {
        if (tripped) { delay_ms(250); continue; }
        if (ms - last >= 3) {                              /* ~330 samples a second, close to the sensor's own rate */
            last = ms; uint8_t d[2] = { 0, 0 };
            if (adxl_read(0x36, d, 2) == 0) { float z = (float)(int16_t)(d[0] | (d[1] << 8)) / 256.0f; sum += z; sum2 += z * z; n++; }
        }
        if (ms - win >= 500 && n > 10) {
            win = ms;
            float mean = sum / n, vib2 = sum2 / n - mean * mean, vib = 0.0f;
            if (vib2 > 0.0f) { vib = vib2; for (int i = 0; i < 8; i++) vib = 0.5f * (vib + vib2 / vib); }   /* square root by Newton's method */
            float amps = (acs_volts() - zero) / 0.185f;
            puts_("I = "); put2((int32_t)(amps * 100.0f)); puts_(" A  vibration = "); put2((int32_t)(vib * 100.0f)); puts_(" g RMS");
            if (amps > I_TRIP || amps < -I_TRIP) { motor(0); tripped = 1; puts_("  TRIP: current too high (overload or jam), motor stopped\r\n"); }
            else if (vib > VIB_TRIP) { motor(0); tripped = 1; puts_("  TRIP: vibration too high (bearing or mount), motor stopped\r\n"); }
            else puts_("  OK\r\n");
            sum = sum2 = 0.0f; n = 0;
        }
    }
}
