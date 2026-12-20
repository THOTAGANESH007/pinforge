/* LPC1768 access gate: a door opens for a known fingerprint or a known QR code. A button on the I/O expander enrolls a new finger; two LEDs on the
   expander show the result (green = open for 3 s, red = refused for 1 s, both = enrolling).
     R307 fingerprint module: 5V from the 5 V supply part, 3.3V (its touch sensor) from the board; its TXD to P0.16 (RXD1), its RXD from P0.15 (TXD1),
       57600 baud: UART1 is clocked at CCLK (4 MHz): 4 MHz / (16 x 4 x (1 + 1/12)) = 57692 (0.16 % off). TOUCH to P2.2 (low while a finger is on the
       glass). At the start: VfyPwd (password 0) and TempleteNum. While TOUCH is low: GenImg, Img2Tz into CharBuffer 1, Search pages 0-999.
       Packets: EF 01, address FF FF FF FF, PID 01, length, instruction, data, sum of PID .. data.
     GM65 QR / barcode reader: 5 V; its TX to P0.11 (RXD2), its RX from P0.10 (TXD2), 9600 baud. At the start the program writes zone 0000h = D6h
       (continuous reading) and zone 0060h = 01h (a CR after each code): 7E 00 08 01 addr(2) data CRC(2), answered 02 00 00 01 00 33 31. The codes
       PF-1024 and PF-2048 open the door. Both UARTs are received under interrupt into ring buffers.
     MCP23017 (Waveshare board, address 27h, its own pull-ups): 3.3 V, SDA to P0.19 (SDA1), SCL to P0.20 (SCL1), 100 kHz. GPA0 = the enroll button
       (to GND, the chip's pull-up on, interrupt on change); INTA (active low) to P2.3 (falling-edge GPIO interrupt). GPB0 = green LED, GPB1 = red
       LED, each through 220 ohm to GND.
     (The Blue Pill version also drives a WS2812B strip from a timer and DMA; the LPC1768's PWM cannot be fed by its DMA, and at 4 MHz the program
     cannot time 0.35 us pulses itself, so this version leaves the strip out.)
   Messages on UART0 at 9600 baud. CCLK = 4 MHz (internal RC), PCLK = 1 MHz except UART1. Try it: press the enroll button, put "finger 2" on the
   R307, lift it, put it on again; then try finger 2 and finger 3; show the GM65 the code PF-1024, then another code. */
#include <stdint.h>
#include "lpc17xx.h"

static volatile uint32_t ms; void SysTick_Handler(void) { ms++; }
static void delay_ms(uint32_t d) { uint32_t t = ms + d; while ((int32_t)(ms - t) < 0) { } }
static void putc_(char c) { while (!(LPC_UART0->LSR & LSR_THRE)); LPC_UART0->THR = c; }
static void puts_(const char *s) { while (*s) putc_(*s++); }
static void putn(uint32_t v) { char b[11]; int i = 0; do { b[i++] = (char)('0' + v % 10); v /= 10; } while (v); while (i) putc_(b[--i]); }

/* ---- received bytes of UART1 (R307) and UART2 (GM65), taken under interrupt ---- */
typedef struct { volatile uint8_t b[128]; volatile uint8_t w, r; } ring_t;
static ring_t r2, r3;
static void put_r(ring_t *q, uint8_t v) { uint8_t n = (uint8_t)((q->w + 1) & 127); if (n != q->r) { q->b[q->w] = v; q->w = n; } }
static int get_r(ring_t *q) { if (q->r == q->w) return -1; uint8_t v = q->b[q->r]; q->r = (uint8_t)((q->r + 1) & 127); return v; }
void UART1_IRQHandler(void) { while (LPC_UART1->LSR & LSR_RDR) put_r(&r2, (uint8_t)LPC_UART1->RBR); }
void UART2_IRQHandler(void) { while (LPC_UART2->LSR & LSR_RDR) put_r(&r3, (uint8_t)LPC_UART2->RBR); }
static void tx2(uint8_t v) { while (!(LPC_UART1->LSR & LSR_THRE)); LPC_UART1->THR = v; }
static void tx3(uint8_t v) { while (!(LPC_UART2->LSR & LSR_THRE)); LPC_UART2->THR = v; }

/* ---- R307: one command, its answer. Returns the confirmation code (0 = ok), or -1 when nothing came back in time ---- */
static uint8_t fp_ans[24];
static int fp_cmd(uint8_t ins, const uint8_t *d, int n, uint32_t wait) {
    uint16_t len = (uint16_t)(n + 3), sum = (uint16_t)(1 + (len >> 8) + (len & 255) + ins);
    const uint8_t h[10] = { 0xEF, 0x01, 0xFF, 0xFF, 0xFF, 0xFF, 0x01, (uint8_t)(len >> 8), (uint8_t)len, ins };
    r2.r = r2.w;
    for (int i = 0; i < 10; i++) tx2(h[i]);
    for (int i = 0; i < n; i++) { tx2(d[i]); sum = (uint16_t)(sum + d[i]); }
    tx2((uint8_t)(sum >> 8)); tx2((uint8_t)sum);
    uint8_t a[34]; int k = 0, need = 9; uint32_t t0 = ms;
    while (ms - t0 < wait) {
        int v = get_r(&r2); if (v < 0) continue;
        if (k == 0 && v != 0xEF) continue;
        a[k++] = (uint8_t)v;
        if (k == 9) need = 9 + (a[7] << 8 | a[8]);
        if (k >= need || k >= (int)sizeof a) break;
    }
    if (k < 12 || k < need || a[6] != 0x07) return -1;
    uint16_t s = 0; for (int i = 6; i < k - 2; i++) s = (uint16_t)(s + a[i]);
    if (s != (uint16_t)(a[k - 2] << 8 | a[k - 1])) return -1;
    for (int i = 0; i < k - 12 && i < (int)sizeof fp_ans; i++) fp_ans[i] = a[10 + i];   /* the data after the confirmation code */
    return a[9];
}
#define TOUCHED() (!(LPC_GPIO2->FIOPIN & (1u << 2)))

/* ---- GM65: write one zone byte (CRC-CCITT over the bytes after 7E 00) ---- */
static uint16_t crc_ccitt(const uint8_t *b, int n) {
    uint16_t c = 0; for (int i = 0; i < n; i++) { c ^= (uint16_t)(b[i] << 8); for (int k = 0; k < 8; k++) c = (c & 0x8000) ? (uint16_t)((c << 1) ^ 0x1021) : (uint16_t)(c << 1); }
    return c;
}
static int gm_zone(uint16_t addr, uint8_t v) {
    uint8_t f[9] = { 0x7E, 0x00, 0x08, 0x01, (uint8_t)(addr >> 8), (uint8_t)addr, v };
    uint16_t c = crc_ccitt(f + 2, 5); f[7] = (uint8_t)(c >> 8); f[8] = (uint8_t)c;
    r3.r = r3.w;
    for (int i = 0; i < 9; i++) tx3(f[i]);
    uint8_t a[7]; int k = 0; uint32_t t0 = ms;
    while (k < 7 && ms - t0 < 100) { int b = get_r(&r3); if (b < 0) continue; if (k || b == 0x02) a[k++] = (uint8_t)b; }
    return k == 7 && a[1] == 0 && a[2] == 0 && a[3] == 1 && a[4] == 0;
}

/* ---- I2C1 master on P0.19 (SDA1) / P0.20 (SCL1), 100 kHz: 0 = ok, 1 = NACK, 2 = bus fault ---- */
#define I2C LPC_I2C1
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
static int i2c_wr(uint8_t a7, const uint8_t *d, int n, int with_stop) {
    I2C->I2CONSET = I2C_STA;
    int r = addr_phase((uint8_t)(a7 << 1), 0x18); if (r) return r;
    for (int i = 0; i < n; i++) { I2C->I2DAT = d[i]; uint32_t s = go(I2C_SI); if (s != 0x28) return fail(s); }
    if (with_stop) stop();
    return 0;
}
static int i2c_rd(uint8_t a7, uint8_t *d, int n, int repeated) {
    I2C->I2CONSET = I2C_STA; if (repeated) go(I2C_SI);
    int r = addr_phase((uint8_t)((a7 << 1) | 1), 0x40); if (r) return r;
    for (int i = 0; i < n; i++) {
        uint32_t s;
        if (i < n - 1) { I2C->I2CONSET = I2C_AA; s = go(I2C_SI); if (s != 0x50) return fail(s); }
        else { I2C->I2CONCLR = I2C_AA; s = go(I2C_SI); if (s != 0x58) return fail(s); }
        d[i] = (uint8_t)I2C->I2DAT;
    }
    stop(); return 0;
}
#define MCP 0x27
static int mcp_set(uint8_t reg, uint8_t v) { uint8_t b[2] = { reg, v }; return i2c_wr(MCP, b, 2, 1); }
static int mcp_get(uint8_t reg, uint8_t *d, int n) { int r = i2c_wr(MCP, &reg, 1, 0); return r ? r : i2c_rd(MCP, d, n, 1); }
static volatile uint8_t int_a;                                      /* INTA went low (P2.3) */
void EINT3_IRQHandler(void) { uint32_t f = LPC_GPIOINT->IO2IntStatF; LPC_GPIOINT->IO2IntClr = f; if (f & (1u << 3)) int_a = 1; }

static void idle(void) { mcp_set(0x15, 0x00); }                    /* OLATB: both LEDs off */
static uint32_t open_until;
static void grant(void) { mcp_set(0x15, 0x01); open_until = ms + 3000; }
static void refuse(void) { mcp_set(0x15, 0x02); open_until = ms + 1000; }

static int wait_touch(int down, uint32_t t) { uint32_t t0 = ms; while (ms - t0 < t) if ((TOUCHED() != 0) == down) return 1; return 0; }
static int capture(uint8_t buf) {                                   /* GenImg, then Img2Tz into CharBuffer buf: 0 = ok */
    int r = fp_cmd(0x01, 0, 0, 1000); if (r) return r;
    uint8_t b = buf; return fp_cmd(0x02, &b, 1, 1000);
}
static void enroll(void) {
    puts_("ENROLL: put the new finger on the glass\r\n"); mcp_set(0x15, 0x03);
    if (!wait_touch(1, 15000)) { puts_("ENROLL: no finger, given up\r\n"); return; }
    if (capture(1)) { puts_("ENROLL: the image was not good, try again\r\n"); return; }
    puts_("ENROLL: lift the finger\r\n");
    if (!wait_touch(0, 15000)) { puts_("ENROLL: the finger was not lifted, given up\r\n"); return; }
    puts_("ENROLL: put the same finger on again\r\n");
    if (!wait_touch(1, 15000)) { puts_("ENROLL: no finger, given up\r\n"); return; }
    if (capture(2)) { puts_("ENROLL: the image was not good, try again\r\n"); return; }
    if (fp_cmd(0x05, 0, 0, 1000)) { puts_("ENROLL: the two presses do not match, try again\r\n"); return; }
    if (fp_cmd(0x1D, 0, 0, 500)) { puts_("ENROLL: no answer\r\n"); return; }
    uint16_t page = (uint16_t)(fp_ans[0] << 8 | fp_ans[1]);
    uint8_t s[3] = { 1, (uint8_t)(page >> 8), (uint8_t)page };
    if (fp_cmd(0x06, s, 3, 1000)) { puts_("ENROLL: could not store it\r\n"); return; }
    puts_("ENROLL: stored as finger #"); putn(page); puts_("\r\n");
    while (TOUCHED()) { }
}

int main(void) {
    SysTick->LOAD = 4000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;
    LPC_SC->PCONP |= PCONP_PCUART1 | PCONP_PCUART2 | PCONP_PCI2C1;
    LPC_SC->PCLKSEL0 = (LPC_SC->PCLKSEL0 & ~(3u << 8)) | (1u << 8);  /* UART1 at CCLK (4 MHz) */
    /* UART0 (P0.2 / P0.3) and UART2 (P0.10 / P0.11) 9600; UART1 (P0.15 / P0.16) 57600 */
    LPC_PINCON->PINSEL0 = (LPC_PINCON->PINSEL0 & ~(0x00F000F0u | (3u << 30))) | (1u << 4) | (1u << 6) | (1u << 20) | (1u << 22) | (1u << 30);
    LPC_PINCON->PINSEL1 = (LPC_PINCON->PINSEL1 & ~(3u | (3u << 6) | (3u << 8))) | 1u | (3u << 6) | (3u << 8);   /* RXD1, SDA1, SCL1 */
    LPC_PINCON->PINMODE1 = (LPC_PINCON->PINMODE1 & ~((3u << 6) | (3u << 8))) | (2u << 6) | (2u << 8);           /* I2C pins: no pulls */
    LPC_UART0->LCR = LCR_DLAB | 3; LPC_UART0->DLL = 6; LPC_UART0->DLM = 0; LPC_UART0->FDR = (12u << 4) | 1; LPC_UART0->LCR = 3; LPC_UART0->FCR = 7;
    LPC_UART2->LCR = LCR_DLAB | 3; LPC_UART2->DLL = 6; LPC_UART2->DLM = 0; LPC_UART2->FDR = (12u << 4) | 1; LPC_UART2->LCR = 3; LPC_UART2->FCR = 7;
    LPC_UART1->LCR = LCR_DLAB | 3; LPC_UART1->DLL = 4; LPC_UART1->DLM = 0; LPC_UART1->FDR = (12u << 4) | 1; LPC_UART1->LCR = 3; LPC_UART1->FCR = 7;
    LPC_UART1->IER = 1; LPC_UART2->IER = 1; NVIC_EnableIRQ(UART1_IRQn); NVIC_EnableIRQ(UART2_IRQn);
    /* TOUCH on P2.2 and INTA on P2.3: inputs with their pull-ups (after reset); INTA falling edge */
    LPC_GPIOINT->IO2IntEnF |= 1u << 3; NVIC_EnableIRQ(EINT3_IRQn);
    I2C->I2SCLH = 5; I2C->I2SCLL = 5; I2C->I2CONCLR = I2C_AA | I2C_SI | I2C_STA | I2C_I2EN; I2C->I2CONSET = I2C_I2EN;

    puts_("Access gate (LPC1768): R307 (UART1), GM65 (UART2), MCP23017 (I2C1, 27h)\r\n");
    delay_ms(300);                                                  /* the R307 takes 200 ms to start */
    uint8_t pwd[4] = { 0, 0, 0, 0 };
    int r = fp_cmd(0x13, pwd, 4, 500);
    if (r == 0 && fp_cmd(0x1D, 0, 0, 500) == 0) { puts_("R307: ready, "); putn((uint32_t)(fp_ans[0] << 8 | fp_ans[1])); puts_(" fingers stored\r\n"); }
    else puts_(r < 0 ? "R307: no answer (TXD / RXD crossed? 57600 baud?)\r\n" : "R307: wrong password\r\n");
    puts_(gm_zone(0x0000, 0xD6) && gm_zone(0x0060, 0x01) ? "GM65: continuous reading, CR after each code\r\n" : "GM65: no answer\r\n");
    int m = mcp_set(0x00, 0x7F) | mcp_set(0x01, 0x00) | mcp_set(0x0C, 0x01) | mcp_set(0x08, 0x00) | mcp_set(0x04, 0x01);   /* IODIRA, IODIRB, GPPUA, INTCONA, GPINTENA */
    uint8_t cap[3]; if (!m) mcp_get(0x0E, cap, 3);                  /* INTFA, INTFB, INTCAPA: clears INTA */
    puts_(m ? "MCP23017: no answer at 27h\r\n" : "MCP23017: GPA0 = enroll button, GPB0 / GPB1 = LEDs\r\n");
    idle(); int_a = 0;

    char code[24]; int n = 0;
    for (;;) {
        if (open_until && (int32_t)(ms - open_until) >= 0) { open_until = 0; idle(); }
        if (int_a) {                                                /* the expander saw GPA0 change: read INTF / INTCAP (clears INTA) */
            int_a = 0;
            if (!mcp_get(0x0E, cap, 3) && (cap[0] & 1) && !(cap[2] & 1)) { enroll(); idle(); int_a = 0; }
        }
        if (TOUCHED() && !open_until) {
            int c = capture(1);
            if (c == 0) {
                uint8_t s[5] = { 1, 0, 0, 0x03, 0xE8 };             /* CharBuffer 1, pages 0 .. 999 */
                c = fp_cmd(0x04, s, 5, 1000);
                if (c == 0) { puts_("finger #"); putn((uint32_t)(fp_ans[0] << 8 | fp_ans[1])); puts_(" (score "); putn((uint32_t)(fp_ans[2] << 8 | fp_ans[3])); puts_(") -> OPEN\r\n"); grant(); }
                else if (c == 9) { puts_("unknown finger -> REFUSED\r\n"); refuse(); }
                else { puts_("R307 error "); putn((uint32_t)c); puts_("\r\n"); }
            } else if (c == 6 || c == 7) puts_("the image is smudged: press again\r\n");
            wait_touch(0, 3000);
        }
        int b;
        while ((b = get_r(&r3)) >= 0) {
            if (b == '\r' || b == '\n') {
                if (n) {
                    code[n] = 0; puts_("code \""); puts_(code);
                    int ok = 0; const char *k[2] = { "PF-1024", "PF-2048" };
                    for (int j = 0; j < 2 && !ok; j++) { const char *p = k[j], *q = code; while (*p && *p == *q) { p++; q++; } ok = !*p && !*q; }
                    if (ok) { puts_("\" -> OPEN\r\n"); grant(); } else { puts_("\" -> REFUSED\r\n"); refuse(); }
                }
                n = 0;
            } else if (b >= 32 && b < 127 && n < (int)sizeof code - 1) code[n++] = (char)b;
        }
    }
}
