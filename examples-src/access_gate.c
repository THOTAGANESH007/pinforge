/* Access gate: a door opens for a known fingerprint or a known QR code. A button on the I/O expander enrolls a new finger; an LED strip
   shows the state (blue = waiting, green = open, red = refused, yellow = enrolling).
     Clock: the 8 MHz internal oscillator. The strip's 0.375 / 0.75 us pulses come from a timer, not from the program: TIM3 channel 2 (PA7) makes a
       PWM of 1.25 us periods (ARR 9), and DMA1 channel 3 (TIM3_UP request) writes the next pulse width into CCR2 at every period (3 = a 0, 6 = a 1).
     R307 fingerprint module: 5V and 3.3V (its touch sensor) from the board; its TXD to PA3 (USART2 RX), its RXD from PA2 (USART2 TX), 57600 baud;
       TOUCH to PA1 (low while a finger is on the glass). At the start: VfyPwd (password 0) and TempleteNum. While TOUCH is low: GenImg, Img2Tz into
       CharBuffer 1, Search pages 0-999. Packets: EF 01, address FF FF FF FF, PID 01, length, instruction, data, sum of PID .. data.
     GM65 QR / barcode reader: 5 V; its TX to PB11 (USART3 RX), its RX from PB10 (USART3 TX), 9600 baud. At the start the program writes zone
       0000h = D6h (continuous reading, sound and lights on) and zone 0060h = 01h (a CR after each code): 7E 00 08 01 addr(2) data CRC(2), answered
       02 00 00 01 00 33 31. The codes PF-1024 and PF-2048 open the door.
     MCP23017 (Waveshare board, address 27h, its own pull-ups): 3.3 V, SCL to PB6, SDA to PB7 (I2C1, 100 kHz). GPA0 = the enroll button (to GND,
       the chip's pull-up on, interrupt on change); INTA (active low) to PB1 (EXTI1, falling edge). GPB0 = green LED (door open), GPB1 = red LED
       (refused), each through 220 ohm to GND.
     WS2812B strip, 8 LEDs: DIN from PA7 (TIM3 CH2). Its 5V from a 4.5 V supply (a 3.3 V high must be 0.7 x VDD or more: 3.15 V), GND joined to the board's.
   Messages on USART1 (PA9) at 115200 baud. Try it: press the enroll button, put "finger 2" on the R307, lift it, put it on again; then try finger 2
   and finger 3; show the GM65 the code PF-1024, then another code. */
#include <stdint.h>
#include "stm32f1.h"

static volatile uint32_t ms; void SysTick_Handler(void) { ms++; }
static void delay_ms(uint32_t d) { uint32_t t = ms + d; while ((int32_t)(ms - t) < 0) { } }
static void putc_(char c) { while (!(USART1->SR & USART_SR_TXE)); USART1->DR = (uint32_t)c; }
static void puts_(const char *s) { while (*s) putc_(*s++); }
static void putn(uint32_t v) { char b[11]; int i = 0; do { b[i++] = (char)('0' + v % 10); v /= 10; } while (v); while (i) putc_(b[--i]); }

/* ---- received bytes of USART2 (R307) and USART3 (GM65), taken under interrupt ---- */
typedef struct { volatile uint8_t b[128]; volatile uint8_t w, r; } ring_t;
static ring_t r2, r3;
static void put_r(ring_t *q, uint8_t v) { uint8_t n = (uint8_t)((q->w + 1) & 127); if (n != q->r) { q->b[q->w] = v; q->w = n; } }
static int get_r(ring_t *q) { if (q->r == q->w) return -1; uint8_t v = q->b[q->r]; q->r = (uint8_t)((q->r + 1) & 127); return v; }
void USART2_IRQHandler(void) { if (USART2->SR & USART_SR_RXNE) put_r(&r2, (uint8_t)USART2->DR); }
void USART3_IRQHandler(void) { if (USART3->SR & USART_SR_RXNE) put_r(&r3, (uint8_t)USART3->DR); }
static void tx2(uint8_t v) { while (!(USART2->SR & USART_SR_TXE)); USART2->DR = v; }
static void tx3(uint8_t v) { while (!(USART3->SR & USART_SR_TXE)); USART3->DR = v; }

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
#define TOUCHED() (!(GPIOA->IDR & (1u << 1)))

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

/* ---- I2C1 master, 100 kHz: 0 = ok, 1 = NACK, 2 = bus fault ---- */
#define TIMEOUT 20000
static int wait_flag(uint32_t f) {
    for (int n = TIMEOUT; n; n--) { uint32_t s = I2C1->SR1; if (s & f) return 0; if (s & I2C_SR1_AF) return 1; if (s & (1u << 9)) return 2; }
    return 2;
}
static void stop(void) { I2C1->CR1 |= I2C_CR1_STOP; for (int n = TIMEOUT; n && (I2C1->CR1 & I2C_CR1_STOP); n--); }
static int fail(int r) { if (r == 1) { I2C1->SR1 &= ~I2C_SR1_AF; stop(); } else { I2C1->CR1 &= ~I2C_CR1_PE; I2C1->CR1 |= I2C_CR1_PE; } return r; }
static int i2c_write(uint8_t a7, const uint8_t *d, int n) {
    int r; I2C1->CR1 |= I2C_CR1_START;
    if ((r = wait_flag(I2C_SR1_SB))) return fail(r);
    I2C1->DR = (uint8_t)(a7 << 1);
    if ((r = wait_flag(I2C_SR1_ADDR))) return fail(r);
    (void)I2C1->SR2;
    for (int i = 0; i < n; i++) { if ((r = wait_flag(I2C_SR1_TXE))) return fail(r); I2C1->DR = d[i]; }
    if (n && (r = wait_flag(I2C_SR1_BTF))) return fail(r);
    stop(); return 0;
}
static int i2c_read(uint8_t a7, uint8_t *d, int n) {      /* n >= 3: the receive sequence of RM0008 */
    int r; I2C1->CR1 |= I2C_CR1_ACK; I2C1->CR1 |= I2C_CR1_START;
    if ((r = wait_flag(I2C_SR1_SB))) return fail(r);
    I2C1->DR = (uint8_t)((a7 << 1) | 1);
    if ((r = wait_flag(I2C_SR1_ADDR))) return fail(r);
    (void)I2C1->SR2;
    while (n > 3) { if ((r = wait_flag(I2C_SR1_BTF))) return fail(r); *d++ = (uint8_t)I2C1->DR; n--; }
    if ((r = wait_flag(I2C_SR1_BTF))) return fail(r);
    I2C1->CR1 &= ~I2C_CR1_ACK; *d++ = (uint8_t)I2C1->DR; I2C1->CR1 |= I2C_CR1_STOP; *d++ = (uint8_t)I2C1->DR;
    if ((r = wait_flag(I2C_SR1_RXNE))) return fail(r);
    *d++ = (uint8_t)I2C1->DR;
    for (int k = TIMEOUT; k && (I2C1->CR1 & I2C_CR1_STOP); k--);
    return 0;
}
#define MCP 0x27
static int mcp_set(uint8_t reg, uint8_t v) { uint8_t b[2] = { reg, v }; return i2c_write(MCP, b, 2); }
static volatile uint8_t int_a;                                      /* INTA went low */
void EXTI1_IRQHandler(void) { EXTI->PR = 1u << 1; int_a = 1; }

/* ---- WS2812B: 24 bits a LED (green, red, blue, MSB first), one timer period (1.25 us) a bit: high 3 counts (0.375 us) = 0, 6 counts (0.75 us)
   = 1; then 48 periods low (60 us, more than 50 us): the strip latches the colours. DMA writes one width a period; the CPU only waits. ---- */
static uint16_t wsb[8 * 24 + 48];
static void strip(uint8_t r, uint8_t g, uint8_t b, int n) {
    uint8_t c[3] = { g, r, b }; int k = 0;
    for (int led = 0; led < 8; led++)
        for (int i = 0; i < 3; i++) { uint8_t v = led < n ? c[i] : 0; for (int j = 0; j < 8; j++, v = (uint8_t)(v << 1)) wsb[k++] = (v & 0x80) ? 6 : 3; }
    while (k < (int)(sizeof wsb / 2)) wsb[k++] = 0;
    TIM3->CR1 = TIM_CR1_ARPE; TIM3->CCR2 = 0; TIM3->CNT = 0;
    DMA1_Channel3->CCR = 0; DMA1->IFCR = 0xFu << 8;                 /* channel 3's flags */
    DMA1_Channel3->CPAR = (uint32_t)&TIM3->CCR2; DMA1_Channel3->CMAR = (uint32_t)wsb; DMA1_Channel3->CNDTR = sizeof wsb / 2;
    DMA1_Channel3->CCR = DMA_CCR_DIR | DMA_CCR_MINC | DMA_CCR_PSIZE_0 | DMA_CCR_MSIZE_0 | DMA_CCR_EN;   /* memory -> CCR2, 16 bits */
    TIM3->DIER = TIM_DIER_UDE; TIM3->CR1 = TIM_CR1_ARPE | TIM_CR1_CEN;
    while (!(DMA1->ISR & DMA_ISR_TCIF3)) { }
    while (TIM3->CCR2) { }                                          /* the last widths (0) reach the output ... */
    for (volatile int i = 0; i < 20; i++) { }
    TIM3->DIER = 0; TIM3->CR1 = TIM_CR1_ARPE;                       /* ... then the timer stops with PA7 low, and asks the DMA for nothing more */
}
static void idle(void) { mcp_set(0x15, 0x00); strip(0, 0, 24, 8); }   /* OLATB: both LEDs off; the strip dim blue */
static uint32_t open_until;
static void grant(void) { mcp_set(0x15, 0x01); strip(0, 80, 0, 8); open_until = ms + 3000; }
static void refuse(void) { mcp_set(0x15, 0x02); strip(80, 0, 0, 8); open_until = ms + 1000; }

static int wait_touch(int down, uint32_t t) { uint32_t t0 = ms; while (ms - t0 < t) if ((TOUCHED() != 0) == down) return 1; return 0; }
static int capture(uint8_t buf) {                                   /* GenImg, then Img2Tz into CharBuffer buf: 0 = ok */
    int r = fp_cmd(0x01, 0, 0, 1000); if (r) return r;
    uint8_t b = buf; return fp_cmd(0x02, &b, 1, 1000);
}
static void enroll(void) {
    puts_("ENROLL: put the new finger on the glass\r\n"); strip(60, 45, 0, 8);
    if (!wait_touch(1, 15000)) { puts_("ENROLL: no finger, given up\r\n"); return; }
    if (capture(1)) { puts_("ENROLL: the image was not good, try again\r\n"); return; }
    puts_("ENROLL: lift the finger\r\n"); strip(60, 45, 0, 4);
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
    RCC->AHBENR |= RCC_AHBENR_DMA1EN;
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_IOPBEN | RCC_APB2ENR_AFIOEN | RCC_APB2ENR_USART1EN;
    RCC->APB1ENR |= RCC_APB1ENR_USART2EN | RCC_APB1ENR_USART3EN | RCC_APB1ENR_I2C1EN | RCC_APB1ENR_TIM3EN;
    SysTick->LOAD = 8000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;
    gpio_cfg(GPIOA, 9, GPIO_AF_PP_2MHZ); USART1->BRR = 69; USART1->CR1 = USART_CR1_UE | USART_CR1_TE;           /* 8 MHz / 115200 */
    /* USART2 = R307, 57600 (8 MHz / 139); USART3 = GM65, 9600 (8 MHz / 833); both received under interrupt */
    gpio_cfg(GPIOA, 2, GPIO_AF_PP_2MHZ); gpio_cfg(GPIOA, 3, GPIO_IN_PULL); GPIOA->ODR |= 1u << 3;
    USART2->BRR = 139; USART2->CR1 = USART_CR1_UE | USART_CR1_TE | USART_CR1_RE | USART_CR1_RXNEIE;
    gpio_cfg(GPIOB, 10, GPIO_AF_PP_2MHZ); gpio_cfg(GPIOB, 11, GPIO_IN_PULL); GPIOB->ODR |= 1u << 11;
    USART3->BRR = 833; USART3->CR1 = USART_CR1_UE | USART_CR1_TE | USART_CR1_RE | USART_CR1_RXNEIE;
    NVIC_EnableIRQ(USART2_IRQn); NVIC_EnableIRQ(USART3_IRQn);
    gpio_cfg(GPIOA, 1, GPIO_IN_FLOATING);                              /* R307 TOUCH */
    /* the strip: TIM3 channel 2 on PA7, PWM mode 1 with CCR2 preload, 10 counts a period, a DMA request at each update */
    gpio_cfg(GPIOA, 7, GPIO_AF_PP_50MHZ);
    TIM3->PSC = 0; TIM3->ARR = 9; TIM3->CCR2 = 0; TIM3->CCMR1 = 6u << 12 | TIM_CCMR1_OC2PE; TIM3->CCER = TIM_CCER_CC2E;
    /* I2C1 on PB6 / PB7 (open drain), 100 kHz from 8 MHz */
    gpio_cfg(GPIOB, 6, GPIO_AF_OD_2MHZ); gpio_cfg(GPIOB, 7, GPIO_AF_OD_2MHZ);
    I2C1->CR2 = 8; I2C1->CCR = 40; I2C1->TRISE = 9; I2C1->CR1 = I2C_CR1_PE;
    /* INTA on PB1: pull-up, falling edge */
    gpio_cfg(GPIOB, 1, GPIO_IN_PULL); GPIOB->ODR |= 1u << 1;
    AFIO->EXTICR[0] = (AFIO->EXTICR[0] & ~(0xFu << 4)) | 1u << 4;   /* line 1 = port B */
    EXTI->FTSR |= 1u << 1; EXTI->IMR |= 1u << 1; NVIC_EnableIRQ(EXTI1_IRQn);

    puts_("Access gate: R307 (USART2), GM65 (USART3), MCP23017 (I2C1, 27h), WS2812B x 8 (PA7)\r\n");
    delay_ms(300);                                                  /* the R307 takes 200 ms to start */
    uint8_t pwd[4] = { 0, 0, 0, 0 };
    int r = fp_cmd(0x13, pwd, 4, 500);
    if (r == 0 && fp_cmd(0x1D, 0, 0, 500) == 0) { puts_("R307: ready, "); putn((uint32_t)(fp_ans[0] << 8 | fp_ans[1])); puts_(" fingers stored\r\n"); }
    else puts_(r < 0 ? "R307: no answer (TXD / RXD crossed? 57600 baud?)\r\n" : "R307: wrong password\r\n");
    puts_(gm_zone(0x0000, 0xD6) && gm_zone(0x0060, 0x01) ? "GM65: continuous reading, CR after each code\r\n" : "GM65: no answer\r\n");
    int m = mcp_set(0x00, 0x7F) | mcp_set(0x01, 0x00) | mcp_set(0x0C, 0x01) | mcp_set(0x08, 0x00) | mcp_set(0x04, 0x01);   /* IODIRA, IODIRB, GPPUA, INTCONA, GPINTENA */
    uint8_t cap[3]; if (!m) { uint8_t a = 0x0E; i2c_write(MCP, &a, 1); i2c_read(MCP, cap, 3); }   /* INTFA, INTFB, INTCAPA: clears INTA */
    puts_(m ? "MCP23017: no answer at 27h\r\n" : "MCP23017: GPA0 = enroll button, GPB0 / GPB1 = LEDs\r\n");
    idle(); int_a = 0;

    char code[24]; int n = 0;
    for (;;) {
        if (open_until && (int32_t)(ms - open_until) >= 0) { open_until = 0; idle(); }
        if (int_a) {                                                /* the expander saw GPA0 change: read INTF / INTCAP (clears INTA) */
            int_a = 0; uint8_t a = 0x0E;
            if (!i2c_write(MCP, &a, 1) && !i2c_read(MCP, cap, 3) && (cap[0] & 1) && !(cap[2] & 1)) { enroll(); idle(); int_a = 0; }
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
