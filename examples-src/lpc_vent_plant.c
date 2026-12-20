/* LPC1768 ventilation plant: the CO2 in a room sets how fast the supply fan runs. The fan is a 3-phase motor on a frequency drive (VFD); the
   board gives the drive its speed as a 0-10 V signal and runs, stops and reads it over RS-485 (Modbus RTU). A 4-wire fan cools the drive's
   cabinet, and a DIN-rail energy meter counts the energy with its S0 pulses.
     MH-Z19C (CO2): Vin from the 5 V supply part (the board has no 5 V pin); its Tx to P0.11 (RXD2), its Rx to P0.10 (TXD2), 9600 baud. Read once a
       second with FF 01 86 00 00 00 00 00 79, but only after its 1-minute preheat (the fan runs at its minimum until then).
     MAX485: VCC 5 V; DI from P0.0 (TXD3), RO to P0.1 (RXD3: the LPC1768's digital pins take 5 V), DE and RE together on P0.4 (high = send). A / B
       to the drive's 485+ / 485-. 9600 baud, 8 data bits, no parity, 2 stop bits, address 1.
     VFD: at the start the program writes 0002H = 2 (commands from Modbus) and 0003H = 2 (speed from AI), then 2000H = 1 (run forward); once a
       second it reads 1001H-1004H (frequency, bus voltage, output voltage, current) and 3000H (1 forward, 3 stopped). COM to the board's GND.
     Speed signal: 1 kHz on P0.6 = MAT2.0. TIMER2 toggles the pin at each match and restarts; its interrupt loads the length of the next half (the
       high time, then the low time), so the duty can be anything (the PWM1 block runs at the fan's 25 kHz). P0.6 -> PC817 channel 1 (IN1, its G to
       GND; jumper 1 removed), whose transistor switches the 12 V supply (V1) onto the PWM to 0-10 V converter's input (jumper on "24V"); its VOUT to
       the drive's AI. 0-100 % = 0-10 V = 0-50 Hz. CO2 up to 600 ppm: 30 %; from 1400 ppm: 100 %; in between in proportion.
     Cabinet fan (4-wire, 12 V): PWM on P2.1 = PWM1.2 at 25 kHz (PWM1 clocked at CCLK, 160 counts), 40 % while the drive is below 30 Hz, 100 % above;
       its tach (2 pulses a turn, open collector) on P2.12 with the pin's pull-up (falling-edge GPIO interrupt).
     Energy meter: S0+ on P2.13 (pull-up, falling edge), S0- to GND: 1 pulse = 1 Wh.
   Messages on UART0 at 9600 baud. CCLK = 4 MHz (internal RC); PCLK = 1 MHz, except PWM1 (4 MHz). */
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
static void uart_9600(LPC_UART_TypeDef *u, uint32_t lcr) {         /* 9600 at PCLK 1 MHz: 1 MHz / (16 x 6 x (1 + 1/12)) = 9615 */
    u->LCR = LCR_DLAB | lcr; u->DLL = 6; u->DLM = 0; u->FDR = (12u << 4) | 1; u->LCR = lcr; u->FCR = 7;
}

/* ---- pulses: the cabinet fan's tach (P2.12) and the meter's S0 (P2.13) ---- */
static volatile uint32_t tach_n, s0_n;
void EINT3_IRQHandler(void) {
    uint32_t f = LPC_GPIOINT->IO2IntStatF; LPC_GPIOINT->IO2IntClr = f;
    if (f & (1u << 12)) tach_n++;
    if (f & (1u << 13)) s0_n++;
}

/* ---- the speed signal: TIMER2 toggles MAT2.0 at each match; the interrupt sets the next half's length ---- */
static volatile uint32_t hi_us = 300;
void TIMER2_IRQHandler(void) {
    LPC_TIM2->IR = 1;
    LPC_TIM2->MR0 = (LPC_TIM2->EMR & 1) ? hi_us : 1000 - hi_us;      /* the pin has just gone high: stay high hi_us; low: the rest */
}
static void speed_pct(int pct) {
    if (pct >= 100) { LPC_TIM2->TCR = 0; LPC_TIM2->EMR = (LPC_TIM2->EMR & ~1u) | 1u; }   /* stopped with MAT2.0 high: 100 % */
    else { hi_us = (uint32_t)pct * 10; if (!(LPC_TIM2->TCR & 1)) LPC_TIM2->TCR = 1; }
}

/* ---- Modbus RTU master on UART3 through the MAX485 ---- */
static uint16_t crc16(const uint8_t *b, int n) {
    uint16_t c = 0xFFFF;
    for (int i = 0; i < n; i++) { c ^= b[i]; for (int k = 0; k < 8; k++) c = (c & 1) ? (uint16_t)((c >> 1) ^ 0xA001) : (uint16_t)(c >> 1); }
    return c;
}
static uint8_t rx[40];
static int mb_xfer(const uint8_t *req, int n, int want) {          /* the length of a good answer, 0 = none, -1 = bad CRC */
    uint8_t f[12]; for (int i = 0; i < n; i++) f[i] = req[i];
    uint16_t c = crc16(f, n); f[n] = (uint8_t)c; f[n + 1] = (uint8_t)(c >> 8);
    while (LPC_UART3->LSR & LSR_RDR) (void)LPC_UART3->RBR;
    LPC_GPIO0->FIOSET = 1u << 4;                                    /* DE / RE high: send */
    for (int i = 0; i < n + 2; i++) { while (!(LPC_UART3->LSR & LSR_THRE)); LPC_UART3->THR = f[i]; }
    while (!(LPC_UART3->LSR & LSR_TEMT)) { }                        /* the last stop bit has gone out ... */
    LPC_GPIO0->FIOCLR = 1u << 4;                                    /* ... only now back to receive */
    uint32_t t0 = ms, last = ms; int k = 0;
    while (ms - t0 < 100) {
        if (LPC_UART3->LSR & LSR_RDR) { uint8_t b = (uint8_t)LPC_UART3->RBR; if (k < (int)sizeof rx) rx[k++] = b; last = ms; if (k >= want) break; }
        else if (k && ms - last > 5) break;
    }
    if (!k) return 0;
    if (k < 4 || crc16(rx, k - 2) != (uint16_t)(rx[k - 2] | (rx[k - 1] << 8))) return -1;
    return k;
}
static int mb_write(uint16_t reg, uint16_t v) {
    uint8_t q[6] = { 1, 6, (uint8_t)(reg >> 8), (uint8_t)reg, (uint8_t)(v >> 8), (uint8_t)v };
    return mb_xfer(q, 6, 8) == 8 && !(rx[1] & 0x80);
}
static uint16_t reg(int i) { return (uint16_t)((rx[3 + 2 * i] << 8) | rx[4 + 2 * i]); }

/* ---- MH-Z19C on UART2 ---- */
static int co2_read(void) {                                       /* ppm, or -1 */
    static const uint8_t q[9] = { 0xFF, 0x01, 0x86, 0, 0, 0, 0, 0, 0x79 };
    while (LPC_UART2->LSR & LSR_RDR) (void)LPC_UART2->RBR;
    for (int i = 0; i < 9; i++) { while (!(LPC_UART2->LSR & LSR_THRE)); LPC_UART2->THR = q[i]; }
    uint8_t a[9]; int k = 0; uint32_t t0 = ms;
    while (k < 9 && ms - t0 < 100) if (LPC_UART2->LSR & LSR_RDR) { uint8_t b = (uint8_t)LPC_UART2->RBR; if (k || b == 0xFF) a[k++] = b; }
    if (k < 9 || a[1] != 0x86) return -1;
    uint8_t s = 0; for (int i = 1; i < 8; i++) s = (uint8_t)(s + a[i]);
    if ((uint8_t)(0xFF - s + 1) != a[8]) return -1;
    return a[2] * 256 + a[3];
}

int main(void) {
    SysTick->LOAD = 4000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;
    LPC_SC->PCONP |= PCONP_PCUART2 | PCONP_PCUART3 | PCONP_PCTIM2;
    LPC_SC->PCLKSEL0 = (LPC_SC->PCLKSEL0 & ~(3u << 12)) | (1u << 12); /* PWM1 at CCLK (4 MHz) */
    /* UART0 console (P0.2 / P0.3), UART2 = MH-Z19C (P0.10 / P0.11), UART3 = MAX485 (P0.0 / P0.1, 2 stop bits) */
    LPC_PINCON->PINSEL0 = (LPC_PINCON->PINSEL0 & ~0x00F000FFu) | (1u << 4) | (1u << 6) | (1u << 20) | (1u << 22) | (2u << 0) | (2u << 2);
    uart_9600(LPC_UART0, 3); uart_9600(LPC_UART2, 3); uart_9600(LPC_UART3, 3 | 4);
    LPC_GPIO0->FIODIR |= 1u << 4; LPC_GPIO0->FIOCLR = 1u << 4;      /* DE / RE: receive */
    /* the speed signal: MAT2.0 on P0.6 (function 3), TIMER2 at 1 MHz: match 0 toggles the pin, resets the count and interrupts */
    LPC_PINCON->PINSEL0 |= 3u << 12;
    LPC_TIM2->PR = 0; LPC_TIM2->MR0 = 700; LPC_TIM2->MCR = 3; LPC_TIM2->EMR = 3u << 4; LPC_TIM2->TCR = 2; LPC_TIM2->TCR = 1;
    NVIC_EnableIRQ(TIMER2_IRQn);
    /* the fan: PWM1.2 on P2.1, 4 MHz / 160 = 25 kHz */
    LPC_PINCON->PINSEL4 = (LPC_PINCON->PINSEL4 & ~(3u << 2)) | (1u << 2);
    LPC_PWM1->PR = 0; LPC_PWM1->MR0 = 160; LPC_PWM1->MR2 = 64; LPC_PWM1->MCR = 2; LPC_PWM1->LER = 5;
    LPC_PWM1->PCR = 1u << 10; LPC_PWM1->TCR = 2; LPC_PWM1->TCR = 9;
    /* the tach (P2.12) and S0 (P2.13): pull-ups on after reset, falling-edge interrupts */
    LPC_GPIOINT->IO2IntEnF |= (1u << 12) | (1u << 13); NVIC_EnableIRQ(EINT3_IRQn);

    puts_("Ventilation plant (LPC1768): MH-Z19C (UART2), VFD over RS-485 (UART3 + MAX485) and 0-10 V (P0.6 -> PC817 -> converter), cabinet fan (P2.1, tach P2.12), S0 (P2.13)\r\n");
    delay_ms(300);
    int ok = mb_write(0x0002, 2) && mb_write(0x0003, 2) && mb_write(0x2000, 1);
    puts_(ok ? "VFD: commands from Modbus, speed from AI, running forward\r\n" : "VFD: no answer (485+ / 485- the right way round? DE / RE? the drive's address 1?)\r\n");

    int co2 = -1, pct = 30, fail = 0; uint32_t t_next = ms + 1000, tach0 = 0;
    for (;;) {
        if ((int32_t)(ms - t_next) < 0) continue;
        t_next += 1000;
        uint32_t tn = tach_n, rpm = (tn - tach0) * 30; tach0 = tn;      /* 2 pulses a turn: pulses a second x 30 */
        if (ms >= 61000) { int c = co2_read(); if (c >= 0) co2 = c; }
        pct = co2 < 0 || co2 <= 600 ? 30 : co2 >= 1400 ? 100 : 30 + (co2 - 600) * 70 / 800;
        speed_pct(pct);
        int n = mb_xfer((const uint8_t[]){ 1, 3, 0x10, 0x01, 0, 4 }, 6, 13);
        uint32_t hz = n == 13 ? reg(0) : 0, amps = n == 13 ? reg(3) : 0;
        int run = mb_xfer((const uint8_t[]){ 1, 3, 0x30, 0x00, 0, 1 }, 6, 7) == 7 ? reg(0) : 0;
        int fan = hz >= 3000 ? 100 : 40;
        LPC_PWM1->MR2 = (uint32_t)fan * 160 / 100; LPC_PWM1->LER = 4;
        if (co2 < 0) puts_("CO2 (preheating)"); else { puts_("CO2 "); putn(co2, 0); puts_(" ppm"); }
        puts_(" -> speed "); putn(pct, 0); puts_(" %  VFD ");
        if (n == 13) { putn(hz, 2); puts_(" Hz "); putn(amps, 2); puts_(" A "); puts_(run == 1 ? "FWD" : run == 2 ? "REV" : "STOP"); } else puts_("no answer");
        puts_("  cabinet fan "); putn(fan, 0); puts_(" % "); putn(rpm, 0); puts_(" rpm  energy "); putn(s0_n, 0); puts_(" Wh");
        if (ms > 5000 && rpm < 500) { if (!fail) puts_("  *** CABINET FAN FAIL ***"); fail = 1; } else fail = 0;
        puts_("\r\n");
    }
}
