/* LPC1768 I2C hub with an RS-232 log: two light sensors with the SAME address behind a TCA9548A mux, a 5 V LCD 20x4 behind a level shifter,
   and a log to a PC over RS-232 (MAX3232).
     I2C2 on P0.10 (SDA2) / P0.11 (SCL2), 100 kHz (the LCD's PCF8574 runs at most 100 kHz).
     TCA9548A at 70h (A0-A2 open), 3.3 V: channel 0 = light sensor A, channel 1 = light sensor B. Both BH1750 sit at 23h: only the mux lets
       the program talk to one at a time. A channel switches when the STOP after the control byte has been sent.
     LCD 20x4 with its I2C backpack at 27h needs 5 V (from the 5 V supply part: the board has no 5 V pin) and sees a 1 only above 3.5 V, so it
       sits on the HV side of a BSS138 level shifter (LV1 / LV2 = P0.11 / P0.10, HV1 / HV2 = the LCD's SCL / SDA).
     MAX3232 board at 3.3 V: its TXD to P0.16 (RXD1), its RXD to P0.15 (TXD1). The PC terminal is set to 9600 baud 8N1.
   Every second: both sensors are read, shown on the LCD and sent to the PC as "n,luxA,luxB". The PC can send "p" (pause the log) or "g" (go on).
   CCLK = 4 MHz (internal RC), PCLK = 1 MHz. */
#include <stdint.h>
#include "lpc17xx.h"

static volatile uint32_t ms; void SysTick_Handler(void) { ms++; }
static void delay_ms(uint32_t d) { uint32_t t = ms + d; while ((int32_t)(ms - t) < 0) { } }

/* ---- UART1 on P0.15 (TXD1) / P0.16 (RXD1), 9600 8N1 at PCLK 1 MHz; received characters come in under interrupt ---- */
static void putc_(char c) { while (!(LPC_UART1->LSR & LSR_THRE)); LPC_UART1->THR = (uint8_t)c; }
static void puts_(const char *s) { while (*s) putc_(*s++); }
static void putn(uint32_t v) { char b[10]; int i = 0; do { b[i++] = (char)('0' + v % 10); v /= 10; } while (v); while (i) putc_(b[--i]); }
static volatile char pc_cmd;
void UART1_IRQHandler(void) { while (LPC_UART1->LSR & LSR_RDR) { char c = (char)LPC_UART1->RBR; if (c == 'p' || c == 'g') pc_cmd = c; } }
static void uart1_init(void) {
    LPC_PINCON->PINSEL0 = (LPC_PINCON->PINSEL0 & ~(3u << 30)) | (1u << 30);       /* P0.15 = TXD1 */
    LPC_PINCON->PINSEL1 = (LPC_PINCON->PINSEL1 & ~3u) | 1u;                        /* P0.16 = RXD1 */
    LPC_UART1->LCR = LCR_DLAB | 3; LPC_UART1->DLL = 6; LPC_UART1->DLM = 0; LPC_UART1->FDR = (12u << 4) | 1; LPC_UART1->LCR = 3; LPC_UART1->FCR = 7;
    LPC_UART1->IER = 1; NVIC_EnableIRQ(UART1_IRQn);
}

/* ---- I2C2 master on P0.10 (SDA2) / P0.11 (SCL2), 100 kHz: 0 = ok, 1 = NACK, 2 = bus fault ---- */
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
static void i2c_init(void) {
    LPC_SC->PCONP |= PCONP_PCI2C2;
    LPC_PINCON->PINSEL0 = (LPC_PINCON->PINSEL0 & ~((3u << 20) | (3u << 22))) | (2u << 20) | (2u << 22);
    LPC_PINCON->PINMODE0 = (LPC_PINCON->PINMODE0 & ~((3u << 20) | (3u << 22))) | (2u << 20) | (2u << 22);   /* no pull resistors: the modules have them */
    I2C->I2SCLH = 5; I2C->I2SCLL = 5;
    I2C->I2CONCLR = I2C_AA | I2C_SI | I2C_STA | I2C_I2EN; I2C->I2CONSET = I2C_I2EN;
}
static int i2c_write(uint8_t a7, const uint8_t *d, int n) {
    I2C->I2CONSET = I2C_STA;
    int r = addr_phase((uint8_t)(a7 << 1), 0x18); if (r) return r;
    for (int i = 0; i < n; i++) { I2C->I2DAT = d[i]; uint32_t s = go(I2C_SI); if (s != 0x28) return fail(s); }
    stop(); return 0;
}
static int i2c_read2(uint8_t a7, uint8_t *d) {
    I2C->I2CONSET = I2C_STA;
    int r = addr_phase((uint8_t)((a7 << 1) | 1), 0x40); if (r) return r;
    I2C->I2CONSET = I2C_AA; uint32_t s = go(I2C_SI); if (s != 0x50) return fail(s); d[0] = (uint8_t)I2C->I2DAT;
    I2C->I2CONCLR = I2C_AA; s = go(I2C_SI); if (s != 0x58) return fail(s); d[1] = (uint8_t)I2C->I2DAT;
    stop(); return 0;
}
/* ---- TCA9548A mux and the two BH1750 ---- */
#define MUX 0x70
#define BH  0x23
static int mux(uint8_t ch_mask) { return i2c_write(MUX, &ch_mask, 1); }
static int bh_start(void) { uint8_t c = 0x01; if (i2c_write(BH, &c, 1)) return 1; c = 0x10; return i2c_write(BH, &c, 1); }   /* power on, continuous high-res */
static int bh_lux(uint32_t *lux) { uint8_t d[2] = { 0, 0 }; if (i2c_read2(BH, d)) return 1; *lux = (((uint32_t)d[0] << 8 | d[1]) * 10 + 6) / 12; return 0; }

/* ---- LCD 20x4 on its PCF8574 backpack: P0 RS, P1 RW, P2 E, P3 backlight, P4-P7 D4-D7 (each I2C byte takes 0.1 ms, longer than the LCD's 37 us) ---- */
#define LCD 0x27
static void pcf(uint8_t v) { i2c_write(LCD, &v, 1); }
static void nib(uint8_t n, uint8_t rs) { uint8_t b = (uint8_t)((n << 4) | 0x08 | rs); pcf((uint8_t)(b | 4)); pcf(b); }
static void lcd_byte(uint8_t v, uint8_t rs) { nib(v >> 4, rs); nib(v & 15, rs); }
static void lcd_init(void) {
    delay_ms(50); nib(3, 0); delay_ms(5); nib(3, 0); delay_ms(1); nib(3, 0); nib(2, 0);       /* HD44780: into 4-bit mode */
    lcd_byte(0x28, 0); lcd_byte(0x0C, 0); lcd_byte(0x06, 0); lcd_byte(0x01, 0); delay_ms(3);   /* 2 lines, display on, clear (1.52 ms) */
}
static const uint8_t row_addr[4] = { 0x00, 0x40, 0x14, 0x54 };       /* a 20x4 glass: rows 1-4 start at these DDRAM addresses */
static void lcd_at(int r, int c) { lcd_byte((uint8_t)(0x80 | (row_addr[r] + c)), 0); }
static void lcd_str(const char *s) { while (*s) lcd_byte((uint8_t)*s++, 1); }
static void lcd_num(uint32_t v, int w) { char b[8]; int i = 0; do { b[i++] = (char)('0' + v % 10); v /= 10; } while (v && i < 7); while (w-- > i) lcd_byte(' ', 1); while (i) lcd_byte((uint8_t)b[--i], 1); }

int main(void) {
    SysTick->LOAD = 4000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;                        /* 1 ms at 4 MHz */
    uart1_init(); i2c_init();

    lcd_init();
    lcd_at(0, 0); lcd_str("I2C hub + RS-232 log");
    int ok_a = !mux(1u << 0) && !bh_start(), ok_b = !mux(1u << 1) && !bh_start();
    mux(0);
    puts_("bus hub: mux 70h "); puts_(ok_a || ok_b ? "found" : "NOT found");
    puts_(", sensor A "); puts_(ok_a ? "ok" : "missing"); puts_(", sensor B "); puts_(ok_b ? "ok" : "missing"); puts_("\r\n");
    delay_ms(200);                                       /* the first high-res measurement takes 120 ms */

    uint32_t n = 0; int paused = 0;
    for (;;) {
        uint32_t a = 0, b = 0;
        int ea = mux(1u << 0) || bh_lux(&a);
        int eb = mux(1u << 1) || bh_lux(&b);
        mux(0);                                          /* both channels off again */
        if (pc_cmd) { paused = pc_cmd == 'p'; pc_cmd = 0; }
        lcd_at(1, 0); lcd_str("Light A "); if (ea) lcd_str("  --- "); else lcd_num(a, 6); lcd_str(" lx");
        lcd_at(2, 0); lcd_str("Light B "); if (eb) lcd_str("  --- "); else lcd_num(b, 6); lcd_str(" lx");
        lcd_at(3, 0);
        if (paused) lcd_str("PC log: paused      ");
        else { n++; lcd_str("PC log: line "); lcd_num(n, 6); putn(n); putc_(','); putn(a); putc_(','); putn(b); puts_("\r\n"); }
        delay_ms(1000);
    }
}
