/* Reference solution (practice, Blue Pill): a watchdog-protected tank level controller. Level sensor: the potentiometer on PA1
   (ADC1 channel 1), 0 to 100 %. Pump: relay on PB0 (HIGH = on). Alarm LED on PA5. Status on USART1 every 0.5 s. Typing "hang"
   makes the program hang (a test of the watchdog); the IWDG restarts it after 0.5 s. 8 MHz HSI. */
#include <stdint.h>
#include "stm32f1.h"

#define PUMP  (1u << 0)
#define ALARM (1u << 5)

static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }

static void putc_(char c) { while (!(USART1->SR & 0x80)); USART1->DR = c; }
static void puts_(const char *s) { while (*s) putc_(*s++); }
static void put_uint(uint32_t v) { char b[10]; int k = 0; do { b[k++] = '0' + v % 10; v /= 10; } while (v); while (k) putc_(b[--k]); }
static volatile uint32_t hang_req;          /* "hang" typed: the receive interrupt catches it (no FIFO here) */
void USART1_IRQHandler(void) {
    static uint32_t match;
    char ch = USART1->DR;
    match = ch == "hang"[match] ? match + 1 : ch == 'h';
    if (match == 4) hang_req = 1;
}
static uint32_t adc_level(void) {               /* ADC1 channel 1: 0 to 4095 */
    ADC1->CR2 |= ADC_CR2_ADON;
    while (!(ADC1->SR & ADC_SR_EOC)) { }
    return ADC1->DR & 0xFFF;
}

int main(void) {
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_IOPBEN | RCC_APB2ENR_USART1EN | RCC_APB2ENR_ADC1EN;
    GPIOB->BRR = PUMP; gpio_cfg(GPIOB, 0, GPIO_OUT_PP_2MHZ);       /* the pump is off before the pin drives */
    GPIOA->BRR = ALARM; gpio_cfg(GPIOA, 5, GPIO_OUT_PP_2MHZ);
    gpio_cfg(GPIOA, 9, GPIO_AF_PP_2MHZ); USART1->BRR = 69; USART1->CR1 = (1u << 13) | (1u << 5) | (1u << 3) | (1u << 2); NVIC_EnableIRQ(USART1_IRQn);
    gpio_cfg(GPIOA, 1, GPIO_ANALOG);
    ADC1->SMPR2 = 7u << 3; ADC1->SQR3 = 1;
    ADC1->CR2 = ADC_CR2_ADON;
    SysTick->LOAD = 8000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;

    uint32_t cause = RCC->CSR; RCC->CSR |= RCC_CSR_RMVF;
    puts_(cause & RCC_CSR_IWDGRSTF ? "restarted by the watchdog\r\n" : "level controller\r\n");
    IWDG->KR = 0xCCCC; IWDG->KR = 0x5555; IWDG->PR = 3; IWDG->RLR = 625 - 1; IWDG->KR = 0xAAAA;   /* 0.5 s */

    uint32_t next = 0, pump = 0;
    for (;;) {
        uint32_t c = adc_level(), level = c * 100 / 4095;
        int fault = c < 40 || c > 4055;         /* a broken wire reads 0 or 4095 */
        int high = !fault && level > 90;
        if (fault || high) pump = 0;
        else if (level < 40) pump = 1;          /* the band: on below 40 %, off above 60 % */
        else if (level > 60) pump = 0;
        if (pump) GPIOB->BSRR = PUMP; else GPIOB->BRR = PUMP;
        if (fault || high) GPIOA->BSRR = ALARM; else GPIOA->BRR = ALARM;
        if (ms >= next) {
            next = ms + 500;
            puts_("level "); if (fault) puts_("--"); else { put_uint(level); puts_(" %"); }
            puts_(", pump "); puts_(pump ? "ON" : "off");
            if (fault) puts_(", SENSOR FAULT"); else if (high) puts_(", HIGH LEVEL");
            puts_("\r\n");
        }
        if (hang_req) { puts_("hanging\r\n"); for (;;) { } }   /* "hang" makes the program hang: a test of the watchdog */
        IWDG->KR = 0xAAAA;                      /* reload: the main loop went round */
    }
}
