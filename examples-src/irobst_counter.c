/* IR obstacle sensor (FC-51 type) on PA0 counts the objects that pass in front of it, like a counter on a conveyor belt.
   OUT is HIGH with nothing in front and goes LOW while an object is closer than the range set by the module's blue trimmer.
   EXTI0 catches each falling edge (an object arriving); the on-board LED (PC13, active low) is on while something is in front.
   Wiring: VCC to 3V3 (OUT is pulled up to VCC on the module, and PA0 is not 5 V tolerant), GND to GND, OUT to PA0.
   Press "Pass an object" in the sensor's inspector, or set the object, its distance and its colour there.
   Messages on USART1 (PA9) at 115200 baud. */
#include <stdint.h>
#include "stm32f1.h"

static volatile uint32_t count;

void EXTI0_IRQHandler(void) {
    EXTI->PR = 1u;                          /* clear the pending bit, or the handler runs again at once */
    count++;
}

static void tx(char c) { while (!(USART1->SR & USART_SR_TXE)); USART1->DR = c; }
static void say(const char *s) { while (*s) tx(*s++); }
static void num(uint32_t v) { char b[11]; int i = 0; do { b[i++] = (char)('0' + v % 10); v /= 10; } while (v); while (i) tx(b[--i]); }

int main(void) {
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_IOPCEN | RCC_APB2ENR_AFIOEN | RCC_APB2ENR_USART1EN;
    gpio_cfg(GPIOA, 9, GPIO_AF_PP_2MHZ);   /* USART1 TX */
    USART1->BRR = 69;                       /* 8 MHz / 115200 */
    USART1->CR1 = USART_CR1_UE | USART_CR1_TE;
    gpio_cfg(GPIOA, 0, GPIO_IN_FLOATING);  /* the module has its own 10 k pull-up on OUT */
    gpio_cfg(GPIOC, 13, GPIO_OUT_PP_2MHZ);
    GPIOC->BSRR = 1u << 13;                 /* LED off */

    AFIO->EXTICR[0] = 0;                    /* EXTI0 listens to PA0 */
    EXTI->FTSR |= 1u;                       /* falling edge: an object arrives */
    EXTI->IMR |= 1u;
    NVIC_EnableIRQ(EXTI0_IRQn);

    say("IR obstacle counter on PA0: press 'Pass an object'\r\n");
    uint32_t shown = 0;
    for (;;) {
        if (GPIOA->IDR & 1u) GPIOC->BSRR = 1u << 13;   /* nothing in front: LED off */
        else GPIOC->BSRR = 1u << 29;                    /* something in front: LED on */
        if (count != shown) { shown = count; say("objects: "); num(shown); say("\r\n"); }
    }
}
