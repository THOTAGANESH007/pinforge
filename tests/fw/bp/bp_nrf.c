/* Parts group 8 test: two nRF24L01+ on SPI1 (SCK PA5, MISO PA6, MOSI PA7). Radio A: CSN PA4, CE PB0. Radio B: CSN PA3, CE PB10.
   1) A sends "HELLO" to B (channel 40, 1 Mbps, address PFtst, static 5 bytes, auto-ACK): res[0] = A's STATUS after, res[1] = B's STATUS,
      res[2..3] = the bytes B got, res[4] = time to TX_DS in us.
   2) A sends to the far receiver (channel 76, address 2Node): res[5] = STATUS (TX_DS expected).
   3) A sends on channel 77 (nobody there), 3 retries: res[6] = STATUS (MAX_RT expected), res[7] = OBSERVE_TX.
   4) a CE pulse of only a few us: res[8] = STATUS (nothing sent). */
#include <stdint.h>
#include "stm32f1.h"
volatile uint32_t res[10];
static volatile uint32_t ms; void SysTick_Handler(void) { ms++; }
static void delay_ms(uint32_t d) { uint32_t t = ms + d; while ((int32_t)(ms - t) < 0) { } }
static uint8_t spi(uint8_t b) { while (!(SPI1->SR & SPI_SR_TXE)); SPI1->DR = b; while (!(SPI1->SR & SPI_SR_RXNE)); return (uint8_t)SPI1->DR; }
static uint8_t cmd(int r, uint8_t c, const uint8_t *w, uint8_t *rd, int n) {
    uint32_t cs = r ? 3 : 4; GPIOA->BRR = 1u << cs; uint8_t s = spi(c); for (int i = 0; i < n; i++) { uint8_t v = spi(w ? w[i] : 0xFF); if (rd) rd[i] = v; } while (SPI1->SR & SPI_SR_BSY); GPIOA->BSRR = 1u << cs; return s;
}
static void wr(int r, uint8_t reg, uint8_t v) { cmd(r, (uint8_t)(0x20 | reg), &v, 0, 1); }
static uint8_t rd(int r, uint8_t reg) { uint8_t v = 0; cmd(r, reg, 0, &v, 1); return v; }
static void ce(int r, int on) { uint32_t b = r ? 10 : 0; if (on) GPIOB->BSRR = 1u << b; else GPIOB->BRR = 1u << b; }
static void setup(int r, uint8_t ch, const uint8_t *addr) {
    wr(r, 0x00, 0x0C); wr(r, 0x05, ch); wr(r, 0x06, 0x06); wr(r, 0x03, 0x03); wr(r, 0x04, 0x13);
    cmd(r, 0x20 | 0x0A, addr, 0, 5); cmd(r, 0x20 | 0x10, addr, 0, 5); wr(r, 0x11, 5); wr(r, 0x02, 0x01); wr(r, 0x01, 0x3F);
    cmd(r, 0xE1, 0, 0, 0); cmd(r, 0xE2, 0, 0, 0); wr(r, 0x07, 0x70);
}
static uint8_t send(const uint8_t *d, int pulse_us) {                 /* A sends 5 bytes; returns STATUS when TX_DS or MAX_RT (or after 30 ms) */
    cmd(0, 0xA0, d, 0, 5); uint32_t c0 = SysTick->VAL, m0 = ms;
    ce(0, 1); for (volatile int i = 0; i < pulse_us; i++) { } ce(0, 0);
    uint8_t s = 0; uint32_t t0 = ms; while ((int32_t)(ms - t0) < 30) { s = rd(0, 0x07); if (s & 0x30) break; }
    res[4] = (ms - m0) * 1000 + (c0 > SysTick->VAL ? (c0 - SysTick->VAL) / 8 : 0);
    return s;
}
int main(void) {
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_IOPBEN | RCC_APB2ENR_SPI1EN; SysTick->LOAD = 8000 - 1; SysTick->CTRL = 7;
    gpio_cfg(GPIOA, 5, GPIO_AF_PP_50MHZ); gpio_cfg(GPIOA, 7, GPIO_AF_PP_50MHZ); gpio_cfg(GPIOA, 6, GPIO_IN_FLOATING);
    GPIOA->BSRR = (1u << 3) | (1u << 4); gpio_cfg(GPIOA, 3, GPIO_OUT_PP_2MHZ); gpio_cfg(GPIOA, 4, GPIO_OUT_PP_2MHZ);
    gpio_cfg(GPIOB, 0, GPIO_OUT_PP_2MHZ); gpio_cfg(GPIOB, 10, GPIO_OUT_PP_2MHZ);
    SPI1->CR1 = SPI_CR1_MSTR | (2u << 3) | SPI_CR1_SSM | SPI_CR1_SSI; SPI1->CR1 |= SPI_CR1_SPE;
    delay_ms(20);
    static const uint8_t a1[5] = { 'P', 'F', 't', 's', 't' }, a2[5] = { '2', 'N', 'o', 'd', 'e' }, msg[5] = { 'H', 'E', 'L', 'L', 'O' };
    setup(0, 40, a1); setup(1, 40, a1);
    wr(1, 0x00, 0x0F); wr(0, 0x00, 0x0E); delay_ms(2); ce(1, 1); delay_ms(1);               /* B listens, A powered up (PRIM_RX = 0) */
    res[0] = send(msg, 20);
    delay_ms(2); res[1] = rd(1, 0x07); { uint8_t d[5]; cmd(1, 0x61, 0, d, 5); res[2] = (uint32_t)d[0] | (uint32_t)d[1] << 8 | (uint32_t)d[2] << 16 | (uint32_t)d[3] << 24; res[3] = d[4]; }
    wr(0, 0x07, 0x70);
    wr(0, 0x05, 76); cmd(0, 0x20 | 0x0A, a2, 0, 5); cmd(0, 0x20 | 0x10, a2, 0, 5);
    res[5] = send(msg, 20); wr(0, 0x07, 0x70);
    wr(0, 0x05, 77); res[6] = send(msg, 20); res[7] = rd(0, 0x08); cmd(0, 0xE1, 0, 0, 0); wr(0, 0x07, 0x70);
    wr(0, 0x05, 76); res[8] = send(msg, 1); res[9] = 1;
    for (;;) { }
}
