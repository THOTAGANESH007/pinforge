#include <stdint.h>
#include "stm32f1.h"

/* SPI1 drives a MAX7219 8-digit 7-segment module: a counter in tenths of a second (1234.5 style).
   Wiring: PA5 SPI1_SCK -> CLK, PA7 SPI1_MOSI -> DIN, PA4 (plain GPIO) -> CS (= LOAD). VCC on the board's 5V pin, GND.
   One word = 16 bits (DFF = 1): register address, then data. The chip only uses the word when CS goes high again.
   After power-up it is in SHUTDOWN (register 0x0C = 0). */
static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }

static void mx(uint8_t reg, uint8_t val) {
    GPIOA->BRR = 1u << 4;                       /* CS low: start of a word */
    SPI1->DR = ((uint32_t)reg << 8) | val;
    while (!(SPI1->SR & SPI_SR_RXNE)) ;         /* all 16 bits are out */
    (void)SPI1->DR;
    while (SPI1->SR & SPI_SR_BSY) ;
    GPIOA->BSRR = 1u << 4;                      /* CS high: the chip latches the word now */
}
static void wait(uint32_t t) { uint32_t e = ms + t; while (ms < e) ; }

int main(void) {
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_SPI1EN;
    gpio_cfg(GPIOA, 5, GPIO_AF_PP_50MHZ);       /* SCK  */
    gpio_cfg(GPIOA, 7, GPIO_AF_PP_50MHZ);       /* MOSI */
    GPIOA->BSRR = 1u << 4; gpio_cfg(GPIOA, 4, GPIO_OUT_PP_2MHZ);   /* CS idles high */
    /* master, software NSS, 16-bit frames, SCK = PCLK2 / 8 = 1 MHz, mode 0 */
    SPI1->CR1 = SPI_CR1_MSTR | SPI_CR1_SSM | SPI_CR1_SSI | SPI_CR1_DFF | (2u << SPI_CR1_BR_Pos) | SPI_CR1_SPE;
    SysTick->LOAD = 8000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;

    mx(0x0F, 1); wait(400); mx(0x0F, 0);        /* display test: every segment on for 0.4 s */
    mx(0x09, 0xFF);                             /* decode mode: BCD code B on all 8 digits */
    mx(0x0B, 7);                                /* scan limit: show all 8 digits */
    mx(0x0A, 8);                                /* intensity 8 of 15 */
    mx(0x0C, 1);                                /* leave shutdown */

    uint32_t n = 0, next = 100;
    for (;;) {
        if (ms >= next) {
            next += 100;
            n++;
            uint32_t v = n, p = 1;              /* p = 10^d */
            for (int d = 0; d < 8; d++) {
                uint8_t digit = (uint8_t)(v % 10);
                v /= 10;
                if (d >= 2 && n < p) digit = 0x0F;   /* blank leading zeros (code B 0xF), keep "0.n" */
                p *= 10;
                if (d == 1) digit |= 0x80;      /* decimal point after the units digit */
                mx(1 + d, digit);
            }
        }
    }
}
