/* Radio-controlled cart: an nRF24L01+ receives a remote control's packets, a TB6612FNG drives the two wheel motors.
     nRF24L01+ (3.3 V only) on SPI1: SCK PA5, MISO PA6, MOSI PA7, CSN PA4 (GPIO, low while talking), CE PB0, IRQ PB1 (low = a packet is waiting).
       Set up like the RF24 library does: channel 76, 1 Mbps, 2-byte CRC, 5-byte address "1Node" on pipe 1, 4-byte payload, auto-ACK.
       The remote (the far node in the radio's inspector) sends 'J', speed, turn, horn every 100 ms: set speed and turn there.
     TB6612FNG: VM from the 7.4 V battery, VCC 3.3 V (its inputs need 0.7 x VCC), STBY PB10; motor A (left): AI1 PB12, AI2 PB13, PWMA = TIM2_CH1
       on PA0; motor B (right, mounted the other way round, so wired the other way round): BI1 PB14, BI2 PB15,
       PWMB = TIM2_CH2 on PA1. 20 kHz PWM (above hearing).
     Horn: a buzzer on PB9 (a 500 Hz square wave from SysTick while the remote's horn is on).
   No packet for 0.5 s: both motors brake (a cart that has lost its remote must stop). Status on USART1 (PA9) at 115200 baud.
   CPU at 8 MHz (internal RC). */
#include <stdint.h>
#include "stm32f1.h"

static volatile uint32_t ms; static volatile int horn;
void SysTick_Handler(void) { ms++; if (horn) GPIOB->ODR ^= 1u << 9; else GPIOB->BRR = 1u << 9; }
static void delay_ms(uint32_t d) { uint32_t t = ms + d; while ((int32_t)(ms - t) < 0) { } }
static void putc_(char c) { while (!(USART1->SR & USART_SR_TXE)); USART1->DR = (uint8_t)c; }
static void puts_(const char *s) { while (*s) putc_(*s++); }
static void putd(int32_t v) { if (v < 0) { putc_('-'); v = -v; } char b[10]; int i = 0; do { b[i++] = (char)('0' + v % 10); v /= 10; } while (v); while (i) putc_(b[--i]); }

/* ---- nRF24L01+ over SPI1 (mode 0, 1 MHz) ---- */
#define CSN_LO() (GPIOA->BRR = 1u << 4)
#define CSN_HI() (GPIOA->BSRR = 1u << 4)
#define CE_LO()  (GPIOB->BRR = 1u << 0)
#define CE_HI()  (GPIOB->BSRR = 1u << 0)
static uint8_t spi(uint8_t b) { while (!(SPI1->SR & SPI_SR_TXE)); SPI1->DR = b; while (!(SPI1->SR & SPI_SR_RXNE)); return (uint8_t)SPI1->DR; }
static uint8_t nrf_cmd(uint8_t c, const uint8_t *w, uint8_t *r, int n) {   /* a command with n data bytes; returns STATUS */
    CSN_LO(); uint8_t s = spi(c); for (int i = 0; i < n; i++) { uint8_t v = spi(w ? w[i] : 0xFF); if (r) r[i] = v; } CSN_HI(); return s;
}
static void nrf_w(uint8_t reg, uint8_t v) { nrf_cmd((uint8_t)(0x20 | reg), &v, 0, 1); }
static uint8_t nrf_r(uint8_t reg) { uint8_t v = 0; nrf_cmd(reg, 0, &v, 1); return v; }
enum { CONFIG = 0x00, EN_AA = 0x01, EN_RXADDR = 0x02, SETUP_AW = 0x03, RF_CH = 0x05, RF_SETUP = 0x06, STATUS = 0x07, RX_ADDR_P1 = 0x0B, RX_PW_P1 = 0x12, DYNPD = 0x1C, FEATURE = 0x1D };

/* ---- TB6612FNG ---- */
static void motor(int ch, int v) {                       /* v = -100..100; 0 = short brake */
    uint32_t in1 = ch ? 14 : 12, in2 = ch ? 15 : 13, duty = (uint32_t)(v < 0 ? -v : v) * 400 / 100;
    if (v > 0) GPIOB->BSRR = (1u << in1) | (1u << (in2 + 16));
    else if (v < 0) GPIOB->BSRR = (1u << (in1 + 16)) | (1u << in2);
    else { GPIOB->BSRR = (1u << in1) | (1u << in2); duty = 400; }   /* both inputs high: brake (PWM high so the brake holds) */
    if (ch) TIM2->CCR2 = duty; else TIM2->CCR1 = duty;
}
static int clamp100(int v) { return v > 100 ? 100 : v < -100 ? -100 : v; }

int main(void) {
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_IOPBEN | RCC_APB2ENR_AFIOEN | RCC_APB2ENR_USART1EN | RCC_APB2ENR_SPI1EN; RCC->APB1ENR |= RCC_APB1ENR_TIM2EN;
    SysTick->LOAD = 8000 - 1; SysTick->CTRL = 7;
    gpio_cfg(GPIOA, 9, GPIO_AF_PP_2MHZ); USART1->BRR = 69; USART1->CR1 = USART_CR1_UE | USART_CR1_TE;     /* 8 MHz / 115200 */
    /* SPI1 master, mode 0, 8 MHz / 8 = 1 MHz, software NSS; CSN and CE are GPIO */
    gpio_cfg(GPIOA, 5, GPIO_AF_PP_50MHZ); gpio_cfg(GPIOA, 7, GPIO_AF_PP_50MHZ); gpio_cfg(GPIOA, 6, GPIO_IN_FLOATING);
    CSN_HI(); gpio_cfg(GPIOA, 4, GPIO_OUT_PP_2MHZ); CE_LO(); gpio_cfg(GPIOB, 0, GPIO_OUT_PP_2MHZ);
    gpio_cfg(GPIOB, 1, GPIO_IN_PULL); GPIOB->BSRR = 1u << 1;                                         /* IRQ: input with pull-up */
    SPI1->CR1 = SPI_CR1_MSTR | (2u << 3) | SPI_CR1_SSM | SPI_CR1_SSI; SPI1->CR1 |= SPI_CR1_SPE;
    /* TB6612FNG: STBY, the four direction pins, TIM2 CH1 / CH2 at 20 kHz */
    for (int p = 12; p < 16; p++) gpio_cfg(GPIOB, p, GPIO_OUT_PP_2MHZ);
    gpio_cfg(GPIOB, 10, GPIO_OUT_PP_2MHZ); gpio_cfg(GPIOB, 9, GPIO_OUT_PP_2MHZ);
    gpio_cfg(GPIOA, 0, GPIO_AF_PP_2MHZ); gpio_cfg(GPIOA, 1, GPIO_AF_PP_2MHZ);
    TIM2->PSC = 0; TIM2->ARR = 399; TIM2->CCMR1 = (6u << 4) | (1u << 3) | (6u << 12) | (1u << 11); TIM2->CCER = 1 | (1u << 4); TIM2->EGR = 1; TIM2->CR1 = (1u << 7) | 1;
    motor(0, 0); motor(1, 0); GPIOB->BSRR = 1u << 10;                                                /* STBY high: the driver is on */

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
        if (!(GPIOB->IDR & (1u << 1))) {                  /* IRQ low: read every waiting payload */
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
