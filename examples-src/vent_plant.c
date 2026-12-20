/* Ventilation plant: the CO2 in a room sets how fast the supply fan runs. The fan is a 3-phase motor on a frequency drive (VFD); the board
   gives the drive its speed as a 0-10 V signal and runs, stops and reads it over RS-485 (Modbus RTU). A 4-wire fan cools the drive's cabinet,
   and a DIN-rail energy meter counts the energy with its S0 pulses.
     MH-Z19C (CO2): Vin 5 V, its Tx to PA3 (USART2 RX), its Rx to PA2 (USART2 TX), 9600 baud. Read once a second with FF 01 86 00 00 00 00 00 79,
       but only after its 1-minute preheat (the fan runs at its minimum until then).
     MAX485: VCC 5 V; DI from PB10 (USART3 TX), RO to PB11 (USART3 RX: RO swings to 5 V, so it must be a 5 V-tolerant pin), DE and RE together on
       PB0 (high = send). A / B to the drive's 485+ / 485-. The drive talks 9600 baud, 8 data bits, no parity, 2 stop bits, address 1: so USART3
       sends 2 stop bits too.
     VFD: at the start the program writes 0002H = 2 (commands from Modbus) and 0003H = 2 (speed from AI), then 2000H = 1 (run forward); once a
       second it reads 1001H-1004H (frequency, bus voltage, output voltage, current) and 3000H (1 forward, 3 stopped). COM to the board's GND.
     Speed signal: PA8 = TIM1 channel 1, 1 kHz PWM -> PC817 channel 1 (IN1, its G to GND; jumper 1 removed) whose transistor switches the 12 V
       supply (V1) onto the PWM to 0-10 V converter's input (jumper on "24V": 12-24 V peaks); the converter's VOUT goes to the drive's AI.
       So 0-100 % duty = 0-10 V = 0-50 Hz. CO2 up to 600 ppm: 30 %; from 1400 ppm: 100 %; in between in proportion.
     Cabinet fan (4-wire, 12 V): PWM from PA6 = TIM3 channel 1 at 25 kHz, 40 % while the drive is below 30 Hz, 100 % above; its tach (2 pulses a
       turn, open collector) on PB5 with the pull-up on (EXTI5). Under 500 rpm while it should run = "CABINET FAN FAIL".
     Energy meter: S0+ on PB12 with the pull-up on (EXTI12, falling edge), S0- to GND: 1 pulse = 1 Wh.
   Messages on USART1 (PA9) at 115200 baud. Try it: set the MH-Z19C's CO2 to 1000 ppm or more, the motor's load, the meter's load. */
#include <stdint.h>
#include "stm32f1.h"

static volatile uint32_t ms; void SysTick_Handler(void) { ms++; }
static void delay_ms(uint32_t d) { uint32_t t = ms + d; while ((int32_t)(ms - t) < 0) { } }
static void putc_(char c) { while (!(USART1->SR & USART_SR_TXE)); USART1->DR = (uint32_t)c; }
static void puts_(const char *s) { while (*s) putc_(*s++); }
static void putn(int32_t v, int dec) {
    if (v < 0) { putc_('-'); v = -v; }
    char b[14]; int i = 0;
    for (int k = 0; k < dec; k++) { b[i++] = (char)('0' + v % 10); v /= 10; }
    if (dec) b[i++] = '.';
    do { b[i++] = (char)('0' + v % 10); v /= 10; } while (v);
    while (i) putc_(b[--i]);
}

/* ---- pulses: the cabinet fan's tach (PB5) and the meter's S0 (PB12) ---- */
static volatile uint32_t tach_n, s0_n;
void EXTI9_5_IRQHandler(void) { EXTI->PR = 1u << 5; tach_n++; }
void EXTI15_10_IRQHandler(void) { EXTI->PR = 1u << 12; s0_n++; }

/* ---- Modbus RTU master on USART3 through the MAX485 ---- */
static uint16_t crc16(const uint8_t *b, int n) {
    uint16_t c = 0xFFFF;
    for (int i = 0; i < n; i++) { c ^= b[i]; for (int k = 0; k < 8; k++) c = (c & 1) ? (uint16_t)((c >> 1) ^ 0xA001) : (uint16_t)(c >> 1); }
    return c;
}
static uint8_t rx[40];
static int mb_xfer(const uint8_t *req, int n, int want) {          /* the length of a good answer, 0 = none, -1 = bad CRC */
    uint8_t f[12]; for (int i = 0; i < n; i++) f[i] = req[i];
    uint16_t c = crc16(f, n); f[n] = (uint8_t)c; f[n + 1] = (uint8_t)(c >> 8);
    GPIOB->BSRR = 1u;                                               /* DE / RE high: send */
    for (int i = 0; i < n + 2; i++) { while (!(USART3->SR & USART_SR_TXE)); USART3->DR = f[i]; }
    while (!(USART3->SR & USART_SR_TC)) { }                         /* the last stop bit has gone out ... */
    GPIOB->BSRR = 1u << 16;                                         /* ... only now back to receive */
    (void)USART3->SR; (void)USART3->DR;
    uint32_t t0 = ms, last = ms; int k = 0;
    while (ms - t0 < 100) {
        if (USART3->SR & USART_SR_RXNE) { uint8_t b = (uint8_t)USART3->DR; if (k < (int)sizeof rx) rx[k++] = b; last = ms; if (k >= want) break; }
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

/* ---- MH-Z19C on USART2 ---- */
static int co2_read(void) {                                       /* ppm, or -1 */
    static const uint8_t q[9] = { 0xFF, 0x01, 0x86, 0, 0, 0, 0, 0, 0x79 };
    (void)USART2->SR; (void)USART2->DR;
    for (int i = 0; i < 9; i++) { while (!(USART2->SR & USART_SR_TXE)); USART2->DR = q[i]; }
    uint8_t a[9]; int k = 0; uint32_t t0 = ms;
    while (k < 9 && ms - t0 < 100) if (USART2->SR & USART_SR_RXNE) { uint8_t b = (uint8_t)USART2->DR; if (k || b == 0xFF) a[k++] = b; }
    if (k < 9 || a[1] != 0x86) return -1;
    uint8_t s = 0; for (int i = 1; i < 8; i++) s = (uint8_t)(s + a[i]);
    if ((uint8_t)(0xFF - s + 1) != a[8]) return -1;
    return a[2] * 256 + a[3];
}

int main(void) {
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_IOPBEN | RCC_APB2ENR_AFIOEN | RCC_APB2ENR_USART1EN | RCC_APB2ENR_TIM1EN;
    RCC->APB1ENR |= RCC_APB1ENR_USART2EN | RCC_APB1ENR_USART3EN | RCC_APB1ENR_TIM3EN;
    gpio_cfg(GPIOA, 9, GPIO_AF_PP_2MHZ); USART1->BRR = 69; USART1->CR1 = USART_CR1_UE | USART_CR1_TE;
    SysTick->LOAD = 8000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;
    /* USART3 (RS-485): 9600 baud, 2 stop bits; PB0 = DE / RE */
    gpio_cfg(GPIOB, 10, GPIO_AF_PP_2MHZ); gpio_cfg(GPIOB, 11, GPIO_IN_PULL); GPIOB->ODR |= 1u << 11;
    USART3->BRR = 833; USART3->CR2 = 2u << 12; USART3->CR1 = USART_CR1_UE | USART_CR1_TE | USART_CR1_RE;
    gpio_cfg(GPIOB, 0, GPIO_OUT_PP_2MHZ); GPIOB->BSRR = 1u << 16;
    /* USART2 (MH-Z19C): 9600 8N1 */
    gpio_cfg(GPIOA, 2, GPIO_AF_PP_2MHZ); gpio_cfg(GPIOA, 3, GPIO_IN_PULL); GPIOA->ODR |= 1u << 3;
    USART2->BRR = 833; USART2->CR1 = USART_CR1_UE | USART_CR1_TE | USART_CR1_RE;
    /* TIM1 channel 1 on PA8: 1 kHz PWM for the speed signal (1 MHz count, 1000 a period) */
    gpio_cfg(GPIOA, 8, GPIO_AF_PP_2MHZ);
    TIM1->PSC = 7; TIM1->ARR = 999; TIM1->CCR1 = 300; TIM1->CCMR1 = 6u << 4 | 1u << 3; TIM1->CCER = 1u; TIM1->BDTR = 1u << 15; TIM1->CR1 = 1u;
    /* TIM3 channel 1 on PA6: 25 kHz PWM for the cabinet fan (8 MHz / 320) */
    gpio_cfg(GPIOA, 6, GPIO_AF_PP_2MHZ);
    TIM3->PSC = 0; TIM3->ARR = 319; TIM3->CCR1 = 128; TIM3->CCMR1 = 6u << 4 | 1u << 3; TIM3->CCER = 1u; TIM3->CR1 = 1u;
    /* the tach on PB5 and S0 on PB12: inputs with pull-ups, falling-edge interrupts */
    gpio_cfg(GPIOB, 5, GPIO_IN_PULL); gpio_cfg(GPIOB, 12, GPIO_IN_PULL); GPIOB->ODR |= 1u << 5 | 1u << 12;
    AFIO->EXTICR[1] = (AFIO->EXTICR[1] & ~(0xFu << 4)) | 1u << 4;    /* line 5 = port B */
    AFIO->EXTICR[3] = (AFIO->EXTICR[3] & ~0xFu) | 1u;              /* line 12 = port B */
    EXTI->FTSR |= 1u << 5 | 1u << 12; EXTI->IMR |= 1u << 5 | 1u << 12;
    NVIC_EnableIRQ(EXTI9_5_IRQn); NVIC_EnableIRQ(EXTI15_10_IRQn);

    puts_("Ventilation plant: MH-Z19C (USART2), VFD over RS-485 (USART3 + MAX485) and 0-10 V (PA8 -> PC817 -> converter), cabinet fan (PA6, tach PB5), S0 (PB12)\r\n");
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
        TIM1->CCR1 = (uint32_t)pct * 10;
        int n = mb_xfer((const uint8_t[]){ 1, 3, 0x10, 0x01, 0, 4 }, 6, 13);
        uint32_t hz = n == 13 ? reg(0) : 0, amps = n == 13 ? reg(3) : 0;
        int run = mb_xfer((const uint8_t[]){ 1, 3, 0x30, 0x00, 0, 1 }, 6, 7) == 7 ? reg(0) : 0;
        int fan = hz >= 3000 ? 100 : 40;
        TIM3->CCR1 = (uint32_t)fan * 320 / 100;
        if (co2 < 0) puts_("CO2 (preheating)"); else { puts_("CO2 "); putn(co2, 0); puts_(" ppm"); }
        puts_(" -> speed "); putn(pct, 0); puts_(" %  VFD ");
        if (n == 13) { putn(hz, 2); puts_(" Hz "); putn(amps, 2); puts_(" A "); puts_(run == 1 ? "FWD" : run == 2 ? "REV" : "STOP"); } else puts_("no answer");
        puts_("  cabinet fan "); putn(fan, 0); puts_(" % "); putn(rpm, 0); puts_(" rpm  energy "); putn(s0_n, 0); puts_(" Wh");
        if (ms > 5000 && rpm < 500) { if (!fail) puts_("  *** CABINET FAN FAIL ***"); fail = 1; } else fail = 0;
        puts_("\r\n");
    }
}
