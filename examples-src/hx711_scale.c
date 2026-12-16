/* Weighing scale: a 50 kg load cell on an HX711 module. SCK on PB9, DT (DOUT) on PB8, readings on USART1.
   The HX711 makes 10 readings a second. DT goes low when one is ready; the program then sends 25 short pulses on SCK and
   reads DT after each rising edge: 24 bits, most significant first, two's complement; the 25th pulse chooses channel A with
   gain 128 for the next reading. Each pulse must stay under 50 us (a high longer than 60 us powers the chip down), so the
   interrupts are off while reading.
   The load cell gives 1.0 mV per volt of excitation at its rated 50 kg. The HX711 measures against the same excitation,
   so 1 kg = (1.0 mV/V / 50 kg) x 128 (gain) x 2^24 = 42950 counts, whatever the supply voltage. A real cell is 1.0 +- 0.1 mV/V:
   calibrate with a known weight (counts for that weight / grams). With nothing on it a cell does not read 0, so the program
   tares first: the average of 8 readings becomes the zero.
   Wiring: HX711 VCC to 3V3 (the same supply as the board, as the data sheet asks for DVDD), GND to GND, SCK to PB9,
   DT to PB8; load cell red to E+, black to E-, white to A-, green to A+. Put a weight on the load cell in its inspector.
   Messages on USART1 (PA9) at 115200 baud. */
#include <stdint.h>
#include "stm32f1.h"

#define SCK_HI() (GPIOB->BSRR = 1u << 9)
#define SCK_LO() (GPIOB->BRR = 1u << 9)
#define DT()     ((GPIOB->IDR >> 8) & 1u)

static void us(uint32_t n) { TIM2->CNT = 0; while (TIM2->CNT < n) { } }

static int32_t hx_read(void) {
    while (DT()) { }                       /* wait for a new reading (DT low) */
    uint32_t v = 0;
    __disable_irq();
    for (int i = 0; i < 24; i++) { SCK_HI(); us(1); v = (v << 1) | DT(); SCK_LO(); us(1); }
    SCK_HI(); us(1); SCK_LO();              /* 25th pulse: next reading channel A, gain 128 */
    __enable_irq();
    if (v & 0x800000u) v |= 0xFF000000u;    /* sign-extend the 24-bit two's complement value */
    return (int32_t)v;
}

static void tx(char c) { while (!(USART1->SR & USART_SR_TXE)); USART1->DR = c; }
static void say(const char *s) { while (*s) tx(*s++); }
static void num(uint32_t v) { char b[11]; int i = 0; do { b[i++] = (char)('0' + v % 10); v /= 10; } while (v); while (i) tx(b[--i]); }

int main(void) {
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_IOPBEN | RCC_APB2ENR_USART1EN;
    RCC->APB1ENR |= RCC_APB1ENR_TIM2EN;
    gpio_cfg(GPIOA, 9, GPIO_AF_PP_2MHZ);  /* USART1 TX */
    USART1->BRR = 69; USART1->CR1 = USART_CR1_UE | USART_CR1_TE;
    SCK_LO(); gpio_cfg(GPIOB, 9, GPIO_OUT_PP_2MHZ);    /* SCK low: the HX711 stays powered */
    gpio_cfg(GPIOB, 8, GPIO_IN_FLOATING);            /* DT is a push-pull output of the HX711 */
    TIM2->PSC = 7; TIM2->ARR = 0xFFFF; TIM2->EGR = TIM_EGR_UG; TIM2->CR1 = TIM_CR1_CEN;   /* 1 MHz */

    say("HX711 scale: taring...\r\n");
    int32_t tare = 0; for (int i = 0; i < 8; i++) tare += hx_read() / 8;
    say("ready\r\n");
    for (;;) {
        int32_t d = hx_read() - tare;
        int32_t g = d * 100 / 4295;           /* 42950 counts a kg = 42.95 a gram */
        say("weight "); if (g < 0) { tx('-'); g = -g; }
        num((uint32_t)g / 1000); tx('.'); uint32_t r = (uint32_t)g % 1000; tx((char)('0' + r / 100)); tx((char)('0' + r / 10 % 10)); tx((char)('0' + r % 10));
        say(" kg\r\n");
    }
}
