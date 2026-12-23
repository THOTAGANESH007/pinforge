/* LPC1768 radio-controlled cart: an nRF24L01+ receives a remote control's packets, a TB6612FNG drives the two wheel motors.
     nRF24L01+ (3.3 V only) on SSP0: SCK0 P0.15, MISO0 P0.17, MOSI0 P0.18, CSN P0.16 (GPIO, low while talking), CE P0.19, IRQ P0.20 (low = a packet
       is waiting). Set up like the RF24 library does: channel 76, 1 Mbps, 2-byte CRC, 5-byte address "1Node" on pipe 1, 4-byte payload, auto-ACK.
       The remote (the far node in the radio's inspector) sends 'J', speed, turn, horn every 100 ms: set speed and turn there.
     TB6612FNG: VM from the 7.4 V battery, VCC 3.3 V (its inputs need 0.7 x VCC), STBY P2.6; motor A (left): AI1 P2.2, AI2 P2.3, PWMA = PWM1.1 on
       P2.0; motor B (right, mounted the other way round, so wired the other way round): BI1 P2.4, BI2 P2.5, PWMB = PWM1.2 on P2.1. 20 kHz PWM.
     Horn: a buzzer on P2.7 (a 500 Hz square wave from SysTick while the remote's horn is on).
   No packet for 0.5 s: both motors brake. Status on UART0 (P0.2) at 9600 baud. CCLK = 4 MHz (internal RC), PCLK = 1 MHz. */
#include <stdint.h>
#include "lpc17xx.h"

static volatile uint32_t ms; static volatile int horn;
void SysTick_Handler(void) { ms++; if (horn) { if (LPC_GPIO2->FIOPIN & (1u << 7)) LPC_GPIO2->FIOCLR = 1u << 7; else LPC_GPIO2->FIOSET = 1u << 7; } else LPC_GPIO2->FIOCLR = 1u << 7; }
static void delay_ms(uint32_t d) { uint32_t t = ms + d; while ((int32_t)(ms - t) < 0) { } }
static void putc_(char c) { while (!(LPC_UART0->LSR & LSR_THRE)); LPC_UART0->THR = (uint8_t)c; }
static void puts_(const char *s) { while (*s) putc_(*s++); }
static void putd(int32_t v) { if (v < 0) { putc_('-'); v = -v; } char b[10]; int i = 0; do { b[i++] = (char)('0' + v % 10); v /= 10; } while (v); while (i) putc_(b[--i]); }

/* ---- nRF24L01+ over SSP0 (mode 0, 500 kHz) ---- */
#define CSN_LO() (LPC_GPIO0->FIOCLR = 1u << 16)
#define CSN_HI() (LPC_GPIO0->FIOSET = 1u << 16)
#define CE_LO()  (LPC_GPIO0->FIOCLR = 1u << 19)
#define CE_HI()  (LPC_GPIO0->FIOSET = 1u << 19)
static uint8_t spi(uint8_t b) { LPC_SSP0->DR = b; while (!(LPC_SSP0->SR & SSP_SR_RNE)); return (uint8_t)LPC_SSP0->DR; }
static uint8_t nrf_cmd(uint8_t c, const uint8_t *w, uint8_t *r, int n) {   /* a command with n data bytes; returns STATUS */
    CSN_LO(); uint8_t s = spi(c); for (int i = 0; i < n; i++) { uint8_t v = spi(w ? w[i] : 0xFF); if (r) r[i] = v; } CSN_HI(); return s;
}
static void nrf_w(uint8_t reg, uint8_t v) { nrf_cmd((uint8_t)(0x20 | reg), &v, 0, 1); }
static uint8_t nrf_r(uint8_t reg) { uint8_t v = 0; nrf_cmd(reg, 0, &v, 1); return v; }
enum { CONFIG = 0x00, EN_AA = 0x01, EN_RXADDR = 0x02, SETUP_AW = 0x03, RF_CH = 0x05, RF_SETUP = 0x06, STATUS = 0x07, RX_ADDR_P1 = 0x0B, RX_PW_P1 = 0x12, DYNPD = 0x1C, FEATURE = 0x1D };

/* ---- TB6612FNG: PWM1 at 20 kHz (PCLK 1 MHz / MR0 = 50) ---- */
static void motor(int ch, int v) {                       /* v = -100..100; 0 = short brake */
    uint32_t in1 = ch ? 4 : 2, in2 = ch ? 5 : 3, duty = (uint32_t)(v < 0 ? -v : v) * 50 / 100;
    if (v > 0) { LPC_GPIO2->FIOSET = 1u << in1; LPC_GPIO2->FIOCLR = 1u << in2; }
    else if (v < 0) { LPC_GPIO2->FIOCLR = 1u << in1; LPC_GPIO2->FIOSET = 1u << in2; }
    else { LPC_GPIO2->FIOSET = (1u << in1) | (1u << in2); duty = 50; }   /* both inputs high: brake (PWM high so the brake holds) */
    if (ch) LPC_PWM1->MR2 = duty; else LPC_PWM1->MR1 = duty;
    LPC_PWM1->LER = ch ? (1u << 2) : (1u << 1);           /* a new duty only counts after LER, at the end of the period */
}
static int clamp100(int v) { return v > 100 ? 100 : v < -100 ? -100 : v; }

int main(void) {
    SysTick->LOAD = 4000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;                                 /* 1 ms at 4 MHz */
    LPC_PINCON->PINSEL0 |= (1u << 4) | (1u << 6);                                                   /* UART0 TXD0 / RXD0, 9600 8N1 */
    LPC_UART0->LCR = LCR_DLAB | 3; LPC_UART0->DLL = 6; LPC_UART0->DLM = 0; LPC_UART0->FDR = (12u << 4) | 1; LPC_UART0->LCR = 3; LPC_UART0->FCR = 7;
    /* SSP0: P0.15 SCK0, P0.17 MISO0, P0.18 MOSI0; CSN P0.16, CE P0.19 outputs; IRQ P0.20 input (its pull-up is on after reset) */
    LPC_PINCON->PINSEL0 |= 2u << 30; LPC_PINCON->PINSEL1 |= (2u << 2) | (2u << 4);
    CSN_HI(); CE_LO(); LPC_GPIO0->FIODIR |= (1u << 16) | (1u << 19);
    LPC_SC->PCONP |= PCONP_PCSSP0; LPC_SSP0->CR0 = 7; LPC_SSP0->CPSR = 2; LPC_SSP0->CR1 = SSP_CR1_SSE;   /* 8-bit frames, mode 0, 500 kHz */
    /* TB6612FNG: P2.0 / P2.1 = PWM1.1 / PWM1.2, P2.2-P2.5 directions, P2.6 STBY, P2.7 horn */
    LPC_PINCON->PINSEL4 = (LPC_PINCON->PINSEL4 & ~0xFu) | 0x5u;
    LPC_GPIO2->FIODIR |= 0xFCu;
    LPC_PWM1->PR = 0; LPC_PWM1->MR0 = 50; LPC_PWM1->MCR = 2; LPC_PWM1->PCR = (1u << 9) | (1u << 10); LPC_PWM1->LER = 1; LPC_PWM1->TCR = 1 | (1u << 3);
    motor(0, 0); motor(1, 0); LPC_GPIO2->FIOSET = 1u << 6;                                          /* STBY high: the driver is on */

    delay_ms(100);                                        /* the radio's power-on reset */
    static const uint8_t addr[5] = { '1', 'N', 'o', 'd', 'e' };                                      /* sent least significant byte first */
    nrf_w(CONFIG, 0x0C);                                  /* CRC on, 2 bytes, powered down while setting up */
    nrf_w(RF_CH, 76); nrf_w(RF_SETUP, 0x06);              /* 2476 MHz, 1 Mbps, 0 dBm */
    nrf_w(SETUP_AW, 0x03); nrf_cmd(0x20 | RX_ADDR_P1, addr, 0, 5); nrf_w(RX_PW_P1, 4);
    nrf_w(EN_RXADDR, 0x02); nrf_w(EN_AA, 0x3F); nrf_w(DYNPD, 0); nrf_w(FEATURE, 0);
    nrf_cmd(0xE2, 0, 0, 0); nrf_cmd(0xE1, 0, 0, 0); nrf_w(STATUS, 0x70);    /* FLUSH_RX, FLUSH_TX, clear the flags */
    nrf_w(CONFIG, 0x0F);                                  /* PWR_UP, PRIM_RX */
    delay_ms(2);                                          /* 1.5 ms to wake up */
    CE_HI();                                              /* listen */
    if (nrf_r(RF_CH) == 76) puts_("nRF24L01 found: channel 76, 1 Mbps, pipe 1 = 1Node, listening\r\n");
    else puts_("nRF24L01: no answer (check VCC 3.3 V, SPI and CSN)\r\n");

    uint32_t last = 0, shown = 0, pk = 0; int speed = 0, turn = 0;
    for (;;) {
        if (!(LPC_GPIO0->FIOPIN & (1u << 20))) {          /* IRQ low: read every waiting payload */
            uint8_t s = nrf_r(STATUS);
            while (((s >> 1) & 7) != 7) {                 /* RX_P_NO = 7: RX FIFO empty */
                uint8_t d[4]; nrf_cmd(0x61, 0, d, 4);
                if (d[0] == 'J') { speed = clamp100((int8_t)d[1]); turn = clamp100((int8_t)d[2]); horn = d[3]; last = ms; pk++; }
                nrf_w(STATUS, 0x40); s = nrf_r(STATUS);
            }
        }
        int lost = (int32_t)(ms - last) > 500;
        int l = lost ? 0 : clamp100(speed + turn), r = lost ? 0 : clamp100(speed - turn);
        motor(0, l); motor(1, r); if (lost) horn = 0;
        if ((int32_t)(ms - shown) >= 500) { shown = ms;
            if (lost) puts_("no remote: stopped\r\n");
            else { puts_("speed "); putd(speed); puts_(" turn "); putd(turn); puts_(" -> left "); putd(l); puts_(" right "); putd(r); puts_(horn ? " HORN" : ""); puts_(" ("); putd((int32_t)pk); puts_(" packets)\r\n"); }
        }
    }
}
