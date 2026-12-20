/* LPC1768 motion line: a conveyor (a 12 V gear motor with an encoder) runs at a set speed under a PI loop, an indexing table (a NEMA 17 stepper
   on a TMC2209) turns one revolution every 3 s, the mains is watched by a zero-cross board and stops the line when it goes, and a DAC gives the
   conveyor's speed as 0-3.3 V for a panel meter or a PLC.
     TMC2209 (Adafruit board): VDD 3.3 V; motor supply + / - from the 12 V supply; 1A / 1B to the motor's A+ / A-, 2A / 2B to B+ / B-. STEP from P1.28
       = MAT0.0: TIMER0 toggles it at each match (two toggles a step) and its interrupt counts them; DIR from P2.6, EN from P2.7 (low = on).
       UART (one wire): P0.0 (TXD3) through 1 k to its UART pin, P0.1 (RXD3) straight to it, 57600 baud (the driver takes any rate from 9600 to
       500 k from the sync byte; 115200 would need DLL = 2, below the 3 the fractional divider allows at PCLK 4 MHz): UART3 is clocked at CCLK:
       4 MHz / (16 x 4 x (1 + 1/12)) = 57692. The program hears its own bytes back (the echo) and skips them. At the start: GCONF = C0h, CHOPCONF
       MRES = 5 (1/8 step), IHOLD_IRUN; then IFCNT must have gone up by 3. MS1 / MS2 to GND: address 0.
     JGB37-520 (1:30, 200 rpm at 12 V): M+ / M- on the L298N's OUT1 / OUT2; its encoder (VCC 3.3 V) A on P2.11, B on P2.12: GPIO interrupts on both
       edges of both, decoded with a table: 11 pulses a motor turn x 4 x 30 = 1320 counts a turn of the output shaft. (The LPC1768's QEI is not
       simulated yet.) L298N: 12V from the supply, ENA (jumper off) from P2.0 = PWM1.1 (1 kHz), IN1 P2.4, IN2 P2.5. Every 50 ms a PI loop sets the PWM
       for 120 rpm.
     Zero-cross board: mains in; SIGNAL to P2.13 (open drain: the pin's pull-up; GPIO interrupts on both edges = 100 a second at 50 Hz); DC V OUT to
       P0.23 (AD0.0: about 1/101 of the mains peak). No edge for 60 ms = the mains is gone: the motor and the stepper are switched off until it is back.
     MCP4725 DAC (address 60h: A0 to GND): 3.3 V, SDA P0.10 (SDA2), SCL P0.11 (SCL2), 100 kHz; it has pull-ups. 0-200 rpm = 0-3.3 V (fast write).
   Messages on UART0 at 9600 baud, once a second. CCLK = 4 MHz (internal RC), PCLK = 1 MHz except UART3. */
#include <stdint.h>
#include "lpc17xx.h"

static volatile uint32_t ms; void SysTick_Handler(void) { ms++; }
static void delay_ms(uint32_t d) { uint32_t t = ms + d; while ((int32_t)(ms - t) < 0) { } }
static void putc_(char c) { while (!(LPC_UART0->LSR & LSR_THRE)); LPC_UART0->THR = c; }
static void puts_(const char *s) { while (*s) putc_(*s++); }
static void putn(int32_t v, int dec) {
    if (v < 0) { putc_('-'); v = -v; }
    char b[14]; int i = 0;
    for (int k = 0; k < dec; k++) { b[i++] = (char)('0' + v % 10); v /= 10; }
    if (dec) b[i++] = '.';
    do { b[i++] = (char)('0' + v % 10); v /= 10; } while (v);
    while (i) putc_(b[--i]);
}

/* ---- TMC2209 over its one-wire UART (UART3) ---- */
static uint8_t crc8(const uint8_t *b, int n) {                     /* polynomial 07h, each byte taken LSB first */
    uint8_t c = 0;
    for (int i = 0; i < n; i++) { uint8_t v = b[i]; for (int k = 0; k < 8; k++) { c = ((c >> 7) ^ (v & 1)) ? (uint8_t)((c << 1) ^ 0x07) : (uint8_t)(c << 1); v >>= 1; } }
    return c;
}
static int rx3(uint32_t t) { uint32_t t0 = ms; while (ms - t0 < t) if (LPC_UART3->LSR & LSR_RDR) return (int)(LPC_UART3->RBR & 255); return -1; }
static void send3(const uint8_t *b, int n) {                       /* each byte, then its echo */
    while (LPC_UART3->LSR & LSR_RDR) (void)LPC_UART3->RBR;
    for (int i = 0; i < n; i++) { while (!(LPC_UART3->LSR & LSR_THRE)); LPC_UART3->THR = b[i]; rx3(5); }
}
static void tmc_write(uint8_t reg, uint32_t v) {
    uint8_t b[8] = { 0x05, 0, (uint8_t)(reg | 0x80), (uint8_t)(v >> 24), (uint8_t)(v >> 16), (uint8_t)(v >> 8), (uint8_t)v };
    b[7] = crc8(b, 7); send3(b, 8);
}
static int tmc_read(uint8_t reg, uint32_t *v) {                    /* 0 = ok */
    uint8_t q[4] = { 0x05, 0, reg }; q[3] = crc8(q, 3); send3(q, 4);
    uint8_t a[8]; for (int i = 0; i < 8; i++) { int c = rx3(10); if (c < 0) return 1; a[i] = (uint8_t)c; }
    if (a[0] != 0x05 || a[1] != 0xFF || a[2] != reg || crc8(a, 7) != a[7]) return 2;
    *v = (uint32_t)a[3] << 24 | (uint32_t)a[4] << 16 | (uint32_t)a[5] << 8 | a[6];
    return 0;
}

/* ---- the stepper: TIMER0 toggles MAT0.0 (STEP) at each match; two toggles = one step ---- */
static volatile int32_t toggles_left; static volatile uint32_t moves;
void TIMER0_IRQHandler(void) {
    LPC_TIM0->IR = 1;
    if (--toggles_left <= 0) { LPC_TIM0->TCR = 0; moves++; }         /* an even number of toggles: STEP ends low */
}
static void index_move(int32_t n, uint32_t rate) {                 /* n microsteps at rate a second */
    LPC_TIM0->TCR = 2; LPC_TIM0->MR0 = 1000000 / (2 * rate); toggles_left = 2 * n; LPC_TIM0->TCR = 1;
}

/* ---- the encoder (P2.11 A, P2.12 B) and the zero-cross signal (P2.13): GPIO interrupts ---- */
static volatile int32_t count; static uint32_t last_ab;
static volatile uint32_t zc_n, zc_last;
static const int8_t table[16] = { 0, -1, 1, 0,  1, 0, 0, -1,  -1, 0, 0, 1,  0, 1, -1, 0 };   /* [old AB, new AB]: A changing before B counts up */
static uint32_t ab(void) { uint32_t p = LPC_GPIO2->FIOPIN; return (((p >> 11) & 1u) << 1) | ((p >> 12) & 1u); }
void EINT3_IRQHandler(void) {
    uint32_t f = LPC_GPIOINT->IO2IntStatR | LPC_GPIOINT->IO2IntStatF; LPC_GPIOINT->IO2IntClr = f;
    if (f & (3u << 11)) { uint32_t now = ab(); count += table[(last_ab << 2) | now]; last_ab = now; }
    if (f & (1u << 13)) { zc_n++; zc_last = ms; }
}
static uint32_t adc_read(int ch) {
    LPC_ADC->ADCR = (1u << ch) | (3u << 8) | ADCR_PDN | ADCR_START_NOW; uint32_t v;
    do { v = LPC_ADC->ADGDR; } while (!(v & ADGDR_DONE));
    return (v >> 4) & 0xFFF;
}

/* ---- I2C2 master on P0.10 (SDA2) / P0.11 (SCL2), 100 kHz (writes only) ---- */
#define I2C LPC_I2C2
#define TIMEOUT 30000
static uint32_t wait_si(void) { for (int n = TIMEOUT; n; n--) if (I2C->I2CONSET & I2C_SI) return I2C->I2STAT; return 0xFFFF; }
static uint32_t go(uint32_t clr) { I2C->I2CONCLR = clr; return wait_si(); }
static void stop(void) { I2C->I2CONSET = I2C_STO; I2C->I2CONCLR = I2C_SI; for (int n = TIMEOUT; n && (I2C->I2CONSET & I2C_STO); n--); }
static int fail(uint32_t s) { if (s == 0xFFFF) { I2C->I2CONCLR = I2C_I2EN; I2C->I2CONSET = I2C_I2EN; return 2; } stop(); return 1; }
static int i2c_wr(uint8_t a7, const uint8_t *d, int n) {
    I2C->I2CONSET = I2C_STA;
    uint32_t s = wait_si(); if (s != 0x08 && s != 0x10) return fail(s);
    I2C->I2DAT = (uint8_t)(a7 << 1); s = go(I2C_STA | I2C_SI); if (s != 0x18) return fail(s);
    for (int i = 0; i < n; i++) { I2C->I2DAT = d[i]; s = go(I2C_SI); if (s != 0x28) return fail(s); }
    stop(); return 0;
}
static int dac_set(uint16_t v) { uint8_t b[2] = { (uint8_t)((v >> 8) & 0x0F), (uint8_t)v }; return i2c_wr(0x60, b, 2); }

/* ---- the conveyor: L298N IN1 (P2.4), IN2 (P2.5), ENA = PWM1.1 ---- */
static void conveyor(int on) { LPC_GPIO2->FIOCLR = 3u << 4; if (on) LPC_GPIO2->FIOSET = 1u << 4; }
static void ena(uint32_t d) { LPC_PWM1->MR1 = d; LPC_PWM1->LER = 2; }

int main(void) {
    SysTick->LOAD = 4000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;
    LPC_SC->PCONP |= PCONP_PCUART3 | PCONP_PCI2C2 | PCONP_PCADC;
    LPC_SC->PCLKSEL1 = (LPC_SC->PCLKSEL1 & ~(3u << 18)) | (1u << 18); /* UART3 at CCLK (4 MHz) */
    /* UART0 (P0.2 / P0.3) 9600; UART3 (P0.0 / P0.1) 57600; I2C2 (P0.10 / P0.11, no pulls: the DAC board has them) */
    LPC_PINCON->PINSEL0 = (LPC_PINCON->PINSEL0 & ~0x00F000FFu) | (1u << 4) | (1u << 6) | (2u << 0) | (2u << 2) | (2u << 20) | (2u << 22);
    LPC_PINCON->PINMODE0 = (LPC_PINCON->PINMODE0 & ~((3u << 20) | (3u << 22))) | (2u << 20) | (2u << 22);
    LPC_UART0->LCR = LCR_DLAB | 3; LPC_UART0->DLL = 6; LPC_UART0->DLM = 0; LPC_UART0->FDR = (12u << 4) | 1; LPC_UART0->LCR = 3; LPC_UART0->FCR = 7;
    LPC_UART3->LCR = LCR_DLAB | 3; LPC_UART3->DLL = 4; LPC_UART3->DLM = 0; LPC_UART3->FDR = (12u << 4) | 1; LPC_UART3->LCR = 3; LPC_UART3->FCR = 7;
    I2C->I2SCLH = 5; I2C->I2SCLL = 5; I2C->I2CONCLR = I2C_AA | I2C_SI | I2C_STA | I2C_I2EN; I2C->I2CONSET = I2C_I2EN;
    /* STEP = MAT0.0 on P1.28 (function 3): TIMER0 at 1 MHz, match 0 toggles the pin, resets the count and interrupts; DIR P2.6, EN P2.7 (off) */
    LPC_PINCON->PINSEL3 |= 3u << 24;
    LPC_TIM0->PR = 0; LPC_TIM0->MCR = 3; LPC_TIM0->EMR = 3u << 4; NVIC_EnableIRQ(TIMER0_IRQn);
    LPC_GPIO2->FIODIR |= (1u << 6) | (1u << 7) | (3u << 4); LPC_GPIO2->FIOCLR = 1u << 6; LPC_GPIO2->FIOSET = 1u << 7; conveyor(0);
    /* ENA: PWM1.1 on P2.0, 1 MHz / 1000 = 1 kHz */
    LPC_PINCON->PINSEL4 = (LPC_PINCON->PINSEL4 & ~3u) | 1u;
    LPC_PWM1->PR = 0; LPC_PWM1->MR0 = 1000; LPC_PWM1->MR1 = 0; LPC_PWM1->MCR = 2; LPC_PWM1->LER = 3;
    LPC_PWM1->PCR = 1u << 9; LPC_PWM1->TCR = 2; LPC_PWM1->TCR = 9;
    /* the encoder (P2.11, P2.12) and SIGNAL (P2.13): both edges; DC V OUT on P0.23 = AD0.0 (no pulls) */
    last_ab = ab();
    LPC_GPIOINT->IO2IntEnR |= 7u << 11; LPC_GPIOINT->IO2IntEnF |= 7u << 11; NVIC_EnableIRQ(EINT3_IRQn);
    LPC_PINCON->PINSEL1 = (LPC_PINCON->PINSEL1 & ~(3u << 14)) | (1u << 14);
    LPC_PINCON->PINMODE1 = (LPC_PINCON->PINMODE1 & ~(3u << 14)) | (2u << 14);
    LPC_ADC->ADCR = (3u << 8) | ADCR_PDN;

    puts_("Motion line (LPC1768): TMC2209 + NEMA 17 (STEP P1.28, UART3), JGB37 on an L298N (PWM P2.0, encoder P2.11 / P2.12), zero-cross (P2.13, P0.23), MCP4725 (I2C2)\r\n");
    delay_ms(100);
    uint32_t n0 = 0, n1 = 0, io = 0;
    int ok = !tmc_read(0x02, &n0);
    tmc_write(0x00, 0x000000C0);                                    /* GCONF: pdn_disable, mstep_reg_select */
    tmc_write(0x6C, 0x15000053);                                    /* CHOPCONF: MRES = 5 (8 microsteps) */
    tmc_write(0x10, 0x00061008);                                    /* IHOLD_IRUN: hold 8, run 16 (of 31), hold delay 6 */
    ok = ok && !tmc_read(0x02, &n1) && !tmc_read(0x06, &io);
    if (ok && ((n1 - n0) & 255) == 3) { puts_("TMC2209: version "); putn((int32_t)(io >> 24), 0); puts_(", 3 writes taken, 1/8 step\r\n"); LPC_GPIO2->FIOCLR = 1u << 7; }
    else puts_(ok ? "TMC2209: the writes were not taken (CRC? address?)\r\n" : "TMC2209: no answer (the UART pin to P0.1, and to P0.0 through 1 k?)\r\n");
    puts_(dac_set(0) ? "MCP4725: no answer at 60h\r\n" : "MCP4725: ready\r\n");

    int32_t duty = 0, integ = 0, rpm = 0, c0 = 0;
    uint32_t t_loop = ms + 50, t_print = ms + 1000, t_index = ms + 1000, zc0 = zc_n; int mains = 0;
    for (;;) {
        int up = (ms - zc_last) < 60 && zc_n > 4;
        if (up != mains) {
            mains = up;
            if (mains) { puts_("MAINS OK: line running\r\n"); conveyor(1); LPC_GPIO2->FIOCLR = 1u << 7; integ = 0; }
            else { puts_("MAINS LOST: conveyor and indexer stopped\r\n"); conveyor(0); ena(0); duty = 0; LPC_GPIO2->FIOSET = 1u << 7; LPC_TIM0->TCR = 0; toggles_left = 0; }
        }
        if ((int32_t)(ms - t_loop) >= 0) {                          /* 20 times a second: the speed and the PI loop */
            t_loop += 50;
            __disable_irq(); int32_t c = count; __enable_irq();
            rpm = (c - c0) * 60 * 20 / 1320; c0 = c;                /* counts in 50 ms -> output-shaft rpm */
            if (mains) {
                int32_t err = 120 - rpm; integ += err; if (integ > 2000) integ = 2000; if (integ < -2000) integ = -2000;
                duty = err * 6 + integ / 2; if (duty < 0) duty = 0; if (duty > 999) duty = 999;
                ena((uint32_t)duty);
            }
            dac_set((uint16_t)(rpm <= 0 ? 0 : rpm >= 200 ? 4095 : rpm * 4095 / 200));
        }
        if (mains && (int32_t)(ms - t_index) >= 0) {                /* every 3 s: one turn (1600 microsteps) at 1600 a second */
            t_index += 3000;
            if (toggles_left <= 0) index_move(1600, 1600);
        }
        if ((int32_t)(ms - t_print) >= 0) {
            t_print += 1000;
            uint32_t z = zc_n, hz10 = (z - zc0) * 10 / 2; zc0 = z;  /* 2 edges a cycle */
            int32_t mv = (int32_t)(adc_read(0) * 3300 / 4095), vrms = mv * 101 / 1414;
            uint32_t ms_cnt = 0; tmc_read(0x6A, &ms_cnt);
            puts_("mains "); putn(mains ? vrms : 0, 0); puts_(" V "); putn((int32_t)hz10, 1); puts_(" Hz | conveyor "); putn(rpm, 0);
            puts_(" rpm (PWM "); putn(duty / 10, 0); puts_(" %) | indexer "); putn((int32_t)moves, 0); puts_(" turns, MSCNT "); putn((int32_t)ms_cnt, 0);
            puts_(" | speed out "); putn((rpm <= 0 ? 0 : rpm >= 200 ? 3300 : rpm * 3300 / 200) / 10, 2); puts_(" V\r\n");
        }
    }
}
