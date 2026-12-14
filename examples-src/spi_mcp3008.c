#include <stdint.h>
#include "stm32f1.h"

/* SPI1 reads a MCP3008 10-bit ADC: a potentiometer on CH0 and an LDR module on CH1, results on USART1 (115200 baud).
   Wiring: PA5 SPI1_SCK -> CLK, PA7 SPI1_MOSI -> DIN, PA6 SPI1_MISO <- DOUT, PA4 (GPIO) -> CS. VDD and VREF on 3.3 V, AGND and DGND on GND.
   One conversion = CS low, three bytes {0x01, (8 | channel) << 4, 0x00}, CS high; the result is ((rx[1] & 3) << 8) | rx[2]: the mask matters,
   DOUT is not driven before the null bit and the MISO pull-up makes those bits 1. */
static void putc_(char c) { while (!(USART1->SR & USART_SR_TXE)); USART1->DR = c; }
static void puts_(const char *s) { while (*s) putc_(*s++); }
static void putu(uint32_t v) { char b[11]; int n = 0; do { b[n++] = '0' + v % 10; v /= 10; } while (v); while (n) putc_(b[--n]); }
static void delay(volatile uint32_t n) { while (n--); }

static uint8_t xfer(uint8_t b) {
    SPI1->DR = b;
    while (!(SPI1->SR & SPI_SR_RXNE)) ;
    return (uint8_t)SPI1->DR;
}
static uint16_t mcp_read(uint8_t cfg) {         /* cfg = 8 | channel (single-ended) */
    GPIOA->BRR = 1u << 4;
    xfer(0x01);                                 /* start bit */
    uint8_t hi = xfer(cfg << 4);                /* SGL/DIFF, D2..D0; the answer starts at bit 1 (after the null bit) */
    uint8_t lo = xfer(0x00);
    while (SPI1->SR & SPI_SR_BSY) ;
    GPIOA->BSRR = 1u << 4;
    return ((uint16_t)(hi & 3) << 8) | lo;
}
static void show(const char *name, uint32_t code) {
    puts_(name); putu(code); puts_(" ("); putu(code * 3300 / 1024); puts_(" mV)   ");
}

int main(void) {
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_SPI1EN | RCC_APB2ENR_USART1EN;
    gpio_cfg(GPIOA, 9, GPIO_AF_PP_2MHZ);        /* USART1 TX */
    USART1->BRR = 69; USART1->CR1 = USART_CR1_UE | USART_CR1_TE;   /* 8 MHz / 115200 */
    gpio_cfg(GPIOA, 5, GPIO_AF_PP_50MHZ);       /* SCK  */
    gpio_cfg(GPIOA, 7, GPIO_AF_PP_50MHZ);       /* MOSI */
    GPIOA->BSRR = 1u << 6; gpio_cfg(GPIOA, 6, GPIO_IN_PULL);       /* MISO, pulled up */
    GPIOA->BSRR = 1u << 4; gpio_cfg(GPIOA, 4, GPIO_OUT_PP_2MHZ);   /* CS idles high */
    /* master, software NSS, SCK = PCLK2 / 16 = 500 kHz (the part allows 1.35 MHz at 2.7 V), mode 0 */
    SPI1->CR1 = SPI_CR1_MSTR | SPI_CR1_SSM | SPI_CR1_SSI | (3u << SPI_CR1_BR_Pos) | SPI_CR1_SPE;
    puts_("MCP3008 on SPI1: pot on CH0, LDR on CH1\r\n");
    for (;;) {
        show("CH0 = ", mcp_read(8 | 0));
        show("CH1 = ", mcp_read(8 | 1));
        puts_("\r\n");
        delay(300000);
    }
}
