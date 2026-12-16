/* Bluetooth LED: an HC-05 module on USART2 lets a phone switch the Blue Pill's LED (PC13).
   The phone (the panel next to the module: a Bluetooth terminal app) connects to the module; from then on the module passes
   characters both ways at 9600 baud: what the phone sends comes out of the module's TXD into USART2 RX (PA3), and what the
   program sends on USART2 TX (PA2) appears on the phone. "1" switches the LED on, "0" off; the program answers on the phone.
   The module's STATE pin is high while a phone is connected: the program watches it on PA1 and greets the phone.
   Messages for the Serial Monitor on USART1 (PA9) at 115200 baud.
   Wiring: HC-05 VCC -> 5V (the module needs 3.6-6 V), GND -> GND, TXD -> PA3, RXD -> PA2, STATE -> PA1 (EN not connected: data mode). */
#include <stdint.h>
#include "stm32f1.h"

static void tx1(char c) { while (!(USART1->SR & USART_SR_TXE)); USART1->DR = c; }
static void say(const char *s) { while (*s) tx1(*s++); }                 /* Serial Monitor */
static void tx2(char c) { while (!(USART2->SR & USART_SR_TXE)); USART2->DR = c; }
static void bt(const char *s) { while (*s) tx2(*s++); }                  /* to the phone */
#define LED_ON()  (GPIOC->BRR = 1u << 13)                                /* PC13 LED lights when the pin is low */
#define LED_OFF() (GPIOC->BSRR = 1u << 13)

int main(void) {
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_IOPBEN | RCC_APB2ENR_IOPCEN | RCC_APB2ENR_USART1EN;
    RCC->APB1ENR |= RCC_APB1ENR_USART2EN;
    gpio_cfg(GPIOA, 9, GPIO_AF_PP_2MHZ);                  /* USART1 TX */
    USART1->BRR = 69; USART1->CR1 = USART_CR1_UE | USART_CR1_TE;
    gpio_cfg(GPIOA, 2, GPIO_AF_PP_2MHZ);                  /* USART2 TX -> module RXD */
    gpio_cfg(GPIOA, 3, GPIO_IN_FLOATING);                 /* USART2 RX <- module TXD */
    USART2->BRR = 833;                                    /* 8 MHz / 9600 */
    USART2->CR1 = USART_CR1_UE | USART_CR1_RE | USART_CR1_TE;
    gpio_cfg(GPIOA, 1, GPIO_IN_FLOATING);                 /* STATE (driven by the module) */
    LED_OFF(); gpio_cfg(GPIOC, 13, GPIO_OUT_PP_2MHZ);
    say("HC-05 Bluetooth LED: connect the phone, then send 1 (LED on) or 0 (LED off)\r\n");
    int was = 0;
    for (;;) {
        int now = (GPIOA->IDR >> 1) & 1;
        if (now != was) {
            was = now;
            say(now ? "phone connected\r\n" : "phone disconnected\r\n");
            if (now) bt("Hello from the Blue Pill. Send 1 or 0.\r\n");
        }
        if (USART2->SR & USART_SR_RXNE) {
            char c = (char)USART2->DR;
            if (c == '1') { LED_ON(); bt("LED on\r\n"); say("phone sent 1: LED on\r\n"); }
            else if (c == '0') { LED_OFF(); bt("LED off\r\n"); say("phone sent 0: LED off\r\n"); }
            else if (c != '\r' && c != '\n') bt("send 1 or 0\r\n");
        }
    }
}
