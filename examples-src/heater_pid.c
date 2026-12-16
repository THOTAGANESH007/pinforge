/* Heater temperature control: a 12 V 40 W cartridge heater in an aluminium block, held at 60 °C by a PI controller.
   Temperature: a PT100 probe in the block, read by a MAX31865 board on SPI1 (PA5 SCK, PA6 MISO, PA7 MOSI, PA4 CS, PB0 RDY).
   Heater: switched by an IRLZ44N MOSFET from a 12 V supply; its gate on PA0 = TIM2 channel 1, PWM at 100 Hz (duty 0-100 %).
   A 10 k resistor from the gate to GND keeps the MOSFET off while the program starts.
   Safety: above 90 °C, or if the probe is faulty (open or shorted), the heater is switched off and stays off.
   The MAX31865 runs in automatic mode (a new result every 16.7 ms, RDY goes low); the 3-wire probe needs configuration bit D4.
   Messages on USART1 (PA9) at 115200 baud, twice a second: temperature, set point, heater duty. */
#include <stdint.h>
#include "stm32f1.h"

#define SETPOINT 60.0f      /* °C */
#define LIMIT    90.0f      /* °C: over-temperature cut-off */

static volatile uint32_t ms; void SysTick_Handler(void) { ms++; }
static void putc_(char c) { while (!(USART1->SR & USART_SR_TXE)); USART1->DR = (uint32_t)c; }
static void puts_(const char *s) { while (*s) putc_(*s++); }
static void put1(int32_t v) {                         /* v in tenths, printed as 12.3 */
    if (v < 0) { putc_('-'); v = -v; }
    char b[12]; int i = 0; int32_t w = v / 10; do { b[i++] = (char)('0' + w % 10); w /= 10; } while (w);
    while (i) putc_(b[--i]);
    putc_('.'); putc_((char)('0' + v % 10));
}

/* ---- MAX31865 on SPI1, mode 3 (CPOL = 1, CPHA = 1), 1 MHz ---- */
#define CS_LOW()  (GPIOA->BSRR = 1u << 20)
#define CS_HIGH() do { while (SPI1->SR & SPI_SR_BSY); GPIOA->BSRR = 1u << 4; } while (0)
static uint8_t spi(uint8_t b) { SPI1->DR = b; while (!(SPI1->SR & SPI_SR_RXNE)); return (uint8_t)SPI1->DR; }
static void rtd_write(uint8_t reg, uint8_t v) { CS_LOW(); spi(0x80 | reg); spi(v); CS_HIGH(); }
static uint8_t rtd_read8(uint8_t reg) { CS_LOW(); spi(reg); uint8_t v = spi(0); CS_HIGH(); return v; }
static uint16_t rtd_read16(uint8_t reg) { CS_LOW(); spi(reg); uint16_t v = (uint16_t)(spi(0) << 8); v |= spi(0); CS_HIGH(); return v; }

/* resistance -> temperature: Callendar-Van Dusen above 0 °C, R = R0 (1 + A T + B T²), solved with two Newton steps */
static float rtd_temp(float r) {
    const float A = 3.9083e-3f, B = -5.775e-7f, R0 = 100.0f;
    float t = (r / R0 - 1.0f) / A;
    for (int i = 0; i < 2; i++) t -= (R0 * (1.0f + A * t + B * t * t) - r) / (R0 * (A + 2.0f * B * t));
    return t;
}

static void heater(uint32_t pct) { TIM2->CCR1 = pct; }   /* ARR = 99: CCR1 is the duty in percent */

int main(void) {
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_IOPBEN | RCC_APB2ENR_SPI1EN | RCC_APB2ENR_USART1EN;
    RCC->APB1ENR |= RCC_APB1ENR_TIM2EN;
    gpio_cfg(GPIOA, 9, GPIO_AF_PP_2MHZ); USART1->BRR = 69; USART1->CR1 = USART_CR1_UE | USART_CR1_TE;   /* 115200 baud at 8 MHz */
    SysTick->LOAD = 8000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;                                         /* 1 ms tick */

    /* PWM for the MOSFET gate: 8 MHz / 800 = 10 kHz counter, 100 steps = 100 Hz */
    gpio_cfg(GPIOA, 0, GPIO_AF_PP_2MHZ);
    TIM2->PSC = 799; TIM2->ARR = 99; TIM2->CCR1 = 0;
    TIM2->CCMR1 = (6u << 4) | (1u << 3); TIM2->CCER = 1; TIM2->CR1 = 1;

    /* SPI1 master, mode 3, 8 MHz / 8 = 1 MHz; CS (PA4) idles high; RDY (PB0) is an input */
    gpio_cfg(GPIOA, 5, GPIO_AF_PP_50MHZ); gpio_cfg(GPIOA, 7, GPIO_AF_PP_50MHZ); gpio_cfg(GPIOA, 6, GPIO_IN_FLOATING);
    GPIOA->BSRR = 1u << 4; gpio_cfg(GPIOA, 4, GPIO_OUT_PP_2MHZ);
    gpio_cfg(GPIOB, 0, GPIO_IN_FLOATING);
    SPI1->CR1 = SPI_CR1_MSTR | SPI_CR1_SSM | SPI_CR1_SSI | (2u << SPI_CR1_BR_Pos) | SPI_CR1_CPOL | SPI_CR1_CPHA | SPI_CR1_SPE;

    /* VBIAS on, automatic conversions, 3-wire probe, clear any fault, 60 Hz filter */
    rtd_write(0x00, 0xD2);
    puts_("Heater control: set point "); put1((int32_t)(SETPOINT * 10)); puts_(" C, cut-off at "); put1((int32_t)(LIMIT * 10)); puts_(" C\r\n");

    float integ = 0.0f; uint32_t last = 0, shown = 0, duty = 0; int tripped = 0;
    for (;;) {
        if (GPIOB->IDR & 1u) continue;                     /* RDY high: no new result yet */
        uint16_t raw = rtd_read16(0x01);                   /* reading the result sets RDY high again */
        if (raw & 1u) {                                    /* the fault flag */
            uint8_t f = rtd_read8(0x07); heater(0); tripped = 1;
            puts_("PROBE FAULT (status 0x"); putc_("0123456789ABCDEF"[f >> 4]); putc_("0123456789ABCDEF"[f & 15]); puts_("): heater off\r\n");
            rtd_write(0x00, 0xD2);                         /* clear the fault and go on reading */
            continue;
        }
        float r = (float)(raw >> 1) * 430.0f / 32768.0f, t = rtd_temp(r);
        if (t > LIMIT && !tripped) { tripped = 1; puts_("OVER-TEMPERATURE: heater off\r\n"); }
        if (ms - last >= 100) {                            /* the controller runs ten times a second */
            float dt = (float)(ms - last) / 1000.0f; last = ms;
            float e = SETPOINT - t, u = 6.0f * e + integ;  /* PI: Kp = 6 %/K, Ki = 0.15 %/(K s) */
            if (u > 0.0f && u < 100.0f) integ += 0.15f * e * dt;          /* no wind-up while the output is at a limit */
            if (u < 0.0f) u = 0.0f;
            if (u > 100.0f) u = 100.0f;
            duty = tripped ? 0 : (uint32_t)(u + 0.5f); heater(duty);
        }
        if (ms - shown >= 500) {
            shown = ms; puts_("T = "); put1((int32_t)(t * 10.0f + (t >= 0 ? 0.5f : -0.5f))); puts_(" C  set "); put1((int32_t)(SETPOINT * 10));
            puts_(" C  heater "); put1((int32_t)duty * 10); puts_(tripped ? " %  (off: cut-off)\r\n" : " %\r\n");
        }
    }
}
