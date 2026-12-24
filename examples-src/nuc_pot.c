#include <stdint.h>
#include "stm32f4xx.h"

/* NUCLEO-F411RE: a potentiometer on A0 (PA0 = ADC1 channel 0). The wiper gives 0..3.3 V, the 12-bit ADC turns it into
   0..4095. Every 200 ms the program converts once and prints the reading and the voltage (VDDA = 3.3 V on the board),
   and LD2 lights above half way. Turn the knob in the simulator (click the potentiometer). */
static volatile uint32_t ms;
void SysTick_Handler(void) { ms++; }

static void putc_(char c) { while (!(USART2->SR & USART_SR_TXE)); USART2->DR = c; }
static void puts_(const char *s) { while (*s) putc_(*s++); }
static void putu(uint32_t v) { char b[11]; int n = 0; do { b[n++] = '0' + v % 10; v /= 10; } while (v); while (n) putc_(b[--n]); }

static uint32_t adc_read(void) {
    ADC1->CR2 |= ADC_CR2_SWSTART;
    while (!(ADC1->SR & ADC_SR_EOC));
    return ADC1->DR;                                    /* reading DR clears EOC */
}

int main(void) {
    RCC->AHB1ENR |= RCC_AHB1ENR_GPIOAEN;
    RCC->APB1ENR |= RCC_APB1ENR_USART2EN;
    RCC->APB2ENR |= RCC_APB2ENR_ADC1EN;
    gpio_mode(GPIOA, 0, GPIO_AN);                       /* A0 analog: the digital input is switched off */
    gpio_mode(GPIOA, 5, GPIO_OUT);                      /* LD2 */
    gpio_af(GPIOA, 2, 7);                               /* USART2 TX */
    USART2->BRR = 139;
    USART2->CR1 = USART_CR1_UE | USART_CR1_TE;

    ADC->CCR = ADC_CCR_ADCPRE_0;                        /* ADC clock = PCLK2 / 4 = 4 MHz (36 MHz at most) */
    ADC1->SMPR2 = 4u << ADC_SMPR2_SMP0_Pos;             /* channel 0: 84 cycles, plenty for a 10k potentiometer */
    ADC1->SQR3 = 0;                                     /* one conversion: channel 0 */
    ADC1->CR2 = ADC_CR2_ADON;
    for (volatile int i = 0; i < 100; i++);             /* tSTAB: a few us after ADON */

    SysTick->LOAD = 16000 - 1;
    SysTick->VAL = 0;
    SysTick->CTRL = 7;

    puts_("Potentiometer on A0 (PA0, ADC1 channel 0)\r\n");
    uint32_t next = 0;
    for (;;) {
        if (ms < next) continue;
        next += 200;
        uint32_t raw = adc_read();
        uint32_t mv = raw * 3300 / 4095;
        if (raw > 2048) GPIOA->BSRR = 1u << 5; else GPIOA->BSRR = 1u << (5 + 16);
        puts_("A0 = "); putu(raw); puts_("  ("); putu(mv / 1000); putc_('.');
        putc_('0' + mv / 100 % 10); putc_('0' + mv / 10 % 10); puts_(" V)\r\n");
    }
}
