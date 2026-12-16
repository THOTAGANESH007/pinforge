/* Conveyor sorting station: parts ride a belt past two sensors; the metal ones are pushed into their own bin.
     Entry: an E18-D80NK photoelectric switch counts every part (PA0, EXTI0 on the falling edge). Its output is open collector: the pin's pull-up is on.
     Metal: an LJ12A3-4-Z/BX inductive sensor on the 24 V supply sees metal parts. Its NPN output reaches the board through channel 1 of a PC817 board:
       IN1 to +24 V, G (input) to the sensor's black wire, jumper 1 removed; V1 to PA1 (pull-up on, EXTI1 on the falling edge), G (output) to GND.
       24 V never reaches the pin.
     Diverter: a servo on PA6 (TIM3 channel 1) swings to 90° for 0.8 s when a metal part passes, then back to 0°.
     Status: a 24 V tower light, its common (brown) wire on +24 V; green (running) and red (stopped) pulled to the 24 V − by two IRLZ44N MOSFETs,
       gates on PB0 and PB1. The 24 V − is joined to the board's GND so the gates have a reference.
     Emergency stop: its NC contact 11-12 between PA2 (pull-up on) and GND. Pressed, or a broken wire: PA2 goes HIGH and everything stops
       (diverter home, red light). Twisting it free does not restart the station (EN ISO 13850): the operator sends 's' on the serial monitor.
   Try it: click "Pass an object" on the E18 and "Pass a metal part" on the LJ12A3, then press the mushroom and release it.
   Serial monitor: USART1 (PA9 TX, PA10 RX) at 115200 baud. */
#include <stdint.h>
#include "stm32f1.h"

static volatile uint32_t ms; void SysTick_Handler(void) { ms++; }
static void putc_(char c) { while (!(USART1->SR & USART_SR_TXE)); USART1->DR = (uint32_t)c; }
static void puts_(const char *s) { while (*s) putc_(*s++); }
static void putu(uint32_t v) { char b[11]; int i = 0; do { b[i++] = (char)('0' + v % 10); v /= 10; } while (v); while (i) putc_(b[--i]); }

static volatile int running;
static volatile uint32_t parts, metal, divert_until;
#define SERVO_HOME 1000u   /* pulse in us: 1.0 ms = 0° */
#define SERVO_PUSH 1500u   /* 1.5 ms = 90° */

void EXTI0_IRQHandler(void) { EXTI->PR = 1u << 0; if (running) parts++; }                       /* a part at the entry */
void EXTI1_IRQHandler(void) {                                                                     /* metal under the inductive sensor */
    EXTI->PR = 1u << 1;
    if (running) { metal++; TIM3->CCR1 = SERVO_PUSH; divert_until = ms + 800; }
}
static void lights(int green, int red) { GPIOB->BSRR = (green ? 1u << 0 : 1u << 16) | (red ? 1u << 1 : 1u << 17); }
static int estop_pressed(void) { return (GPIOA->IDR >> 2) & 1u; }

int main(void) {
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_IOPBEN | RCC_APB2ENR_AFIOEN | RCC_APB2ENR_USART1EN;
    RCC->APB1ENR |= RCC_APB1ENR_TIM3EN;
    gpio_cfg(GPIOA, 9, GPIO_AF_PP_2MHZ); gpio_cfg(GPIOA, 10, GPIO_IN_FLOATING);
    USART1->BRR = 69; USART1->CR1 = USART_CR1_UE | USART_CR1_TE | USART_CR1_RE;                     /* 115200 baud at 8 MHz */
    SysTick->LOAD = 8000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;

    gpio_cfg(GPIOB, 0, GPIO_OUT_PP_2MHZ); gpio_cfg(GPIOB, 1, GPIO_OUT_PP_2MHZ); lights(0, 1);
    GPIOA->BSRR = 7u;                                                                                /* pull-ups on PA0, PA1, PA2 */
    gpio_cfg(GPIOA, 0, GPIO_IN_PULL); gpio_cfg(GPIOA, 1, GPIO_IN_PULL); gpio_cfg(GPIOA, 2, GPIO_IN_PULL);

    /* servo: TIM3 channel 1 on PA6, 1 MHz count, 20 ms period */
    gpio_cfg(GPIOA, 6, GPIO_AF_PP_2MHZ);
    TIM3->PSC = 7; TIM3->ARR = 19999; TIM3->CCR1 = SERVO_HOME;
    TIM3->CCMR1 = (6u << 4) | (1u << 3); TIM3->CCER = 1; TIM3->CR1 = 1;

    /* EXTI0 = PA0, EXTI1 = PA1 (AFIO_EXTICR1 = 0 selects port A), falling edges */
    AFIO->EXTICR[0] &= ~0xFFu;
    EXTI->FTSR |= 3u; EXTI->PR = 3u; EXTI->IMR |= 3u;
    NVIC_EnableIRQ(EXTI0_IRQn); NVIC_EnableIRQ(EXTI1_IRQn);

    puts_("Conveyor sorting station. 's' = start after an emergency stop\r\n");
    uint32_t shown_parts = 0, shown_metal = 0, high_ms = 0, low_ms = 0, last = ms;
    int pressed = estop_pressed();
    if (!pressed) { running = 1; lights(1, 0); puts_("RUNNING\r\n"); } else puts_("STOPPED: the emergency stop is pressed\r\n");
    for (;;) {
        if (ms != last) {                                       /* once a millisecond: filter the emergency stop contact (it bounces for ~2 ms) */
            last = ms;
            if (estop_pressed()) { low_ms = 0; if (++high_ms >= 5 && !pressed) pressed = 1; }
            else { high_ms = 0; if (++low_ms >= 20 && pressed) { pressed = 0; if (!running) puts_("emergency stop released: send 's' to start\r\n"); } }
            if (pressed && running) {
                running = 0; TIM3->CCR1 = SERVO_HOME; divert_until = 0; lights(0, 1);
                puts_("EMERGENCY STOP: station stopped\r\n");
            }
            if (divert_until && (int32_t)(ms - divert_until) >= 0) { divert_until = 0; TIM3->CCR1 = SERVO_HOME; }
        }
        if (USART1->SR & USART_SR_RXNE) {
            char c = (char)USART1->DR;
            if (c == 's' || c == 'S') {
                if (pressed) puts_("release the emergency stop first (twist it)\r\n");
                else if (!running) { running = 1; lights(1, 0); puts_("RUNNING\r\n"); }
            }
        }
        if (parts != shown_parts || metal != shown_metal) {
            shown_parts = parts; shown_metal = metal;
            puts_("parts "); putu(shown_parts); puts_("   metal (diverted) "); putu(shown_metal); puts_("\r\n");
        }
    }
}
