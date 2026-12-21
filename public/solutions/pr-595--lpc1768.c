#include <stdint.h>
#include "lpc17xx.h"

/* Reference solution (practice): a binary counter on a 74HC595: SSP1 (SCK1 P0.7, MOSI1 P0.9), RCLK on P0.6, +1 every 100 ms. */
static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }
static inline void delay_ms(uint32_t n) { uint32_t s = ms; while (ms - s < n); }

int main(void) {
    SysTick->LOAD = 4000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;   /* 1 ms */
    LPC_SC->PCONP |= PCONP_PCSSP1;
    LPC_PINCON->PINSEL0 = (LPC_PINCON->PINSEL0 & ~((3u << 14) | (3u << 18))) | (2u << 14) | (2u << 18);   /* SCK1, MOSI1 */
    LPC_GPIO0->FIODIR |= 1u << 6;                /* RCLK, low */
    LPC_SSP1->CR0 = 7;                           /* 8 bits, SPI, mode 0 */
    LPC_SSP1->CPSR = 2;                          /* 1 MHz / 2 = 500 kHz */
    LPC_SSP1->CR1 = SSP_CR1_SSE;
    uint8_t n = 0;
    uint32_t next = 0;
    for (;;) {
        if (ms >= next) {
            next += 100;
            LPC_SSP1->DR = n++;
            while (LPC_SSP1->SR & SSP_SR_BSY) { }   /* the last bit is out */
            while (LPC_SSP1->SR & SSP_SR_RNE) (void)LPC_SSP1->DR;
            LPC_GPIO0->FIOSET = 1u << 6; LPC_GPIO0->FIOCLR = 1u << 6;   /* RCLK pulse */
        }
    }
}
