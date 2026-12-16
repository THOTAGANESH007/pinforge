/* IR remote control: a VS1838B receiver module (KY-022) on PB0 decodes the 21-key NEC remote. Click the remote's keys while it runs.
   The receiver's S pin is high at rest and low while 38 kHz light arrives. NEC: 9 ms burst + 4.5 ms space, then 32 bits (address,
   inverted address, command, inverted command), least significant bit first. Every bit starts with a 562.5 us burst; the space
   after it is 562.5 us for a 0 and 1687.5 us for a 1. Receivers stretch the bursts a little, so this program times each falling
   edge from the one before (burst + space together): 1.125 ms = 0, 2.25 ms = 1, 13.5 ms = a new frame, 11.25 ms = repeat (key held).
   EXTI0 on the falling edge of PB0; TIM2 counts microseconds from the last edge and is cleared at each one. TIM2 is only 16 bits
   (65.5 ms): its overflow flag (UIF) marks a longer pause, which is then not mistaken for a short one (a key pressed after a pause
   could otherwise look like a "held" repeat code). Wiring: S to PB0, + to 3V3, - to GND.
   Messages on USART1 (PA9) at 115200 baud. */
#include <stdint.h>
#include "stm32f1.h"

static volatile int bits = -1;          /* -1: waiting for a frame */
static volatile uint32_t frame;
static volatile int got, repeat;

void EXTI0_IRQHandler(void) {
    EXTI->PR = 1u;
    uint16_t dt = (uint16_t)TIM2->CNT;
    TIM2->CNT = 0;
    if (TIM2->SR & TIM_SR_UIF) { TIM2->SR = ~TIM_SR_UIF; dt = 0xFFFF; }   /* over 65.5 ms since the last edge: a pause */
    if (dt > 12500 && dt < 14500) { bits = 0; frame = 0; return; }   /* 9 + 4.5 ms: start of a frame */
    if (dt > 10500 && dt < 12000 && bits < 0) { repeat = 1; return; } /* 9 + 2.25 ms: the key is still held */
    if (bits < 0) return;
    if (dt > 900 && dt < 1400) bits++;                                  /* 0 */
    else if (dt > 1900 && dt < 2600) { frame |= 1u << bits; bits++; }   /* 1 */
    else { bits = -1; return; }                                         /* not NEC: start again */
    if (bits == 32) { got = 1; bits = -1; }
}

static void tx(char c) { while (!(USART1->SR & USART_SR_TXE)); USART1->DR = c; }
static void say(const char *s) { while (*s) tx(*s++); }
static void hex(uint8_t v) { const char *h = "0123456789ABCDEF"; tx(h[v >> 4]); tx(h[v & 15]); }

static const char *name(uint8_t c) {
    static const uint8_t code[21] = { 0x45, 0x46, 0x47, 0x44, 0x40, 0x43, 0x07, 0x15, 0x09, 0x16, 0x19, 0x0D, 0x0C, 0x18, 0x5E, 0x08, 0x1C, 0x5A, 0x42, 0x52, 0x4A };
    static const char *const nm[21] = { "CH-", "CH", "CH+", "PREV", "NEXT", "PLAY/PAUSE", "-", "+", "EQ", "0", "100+", "200+", "1", "2", "3", "4", "5", "6", "7", "8", "9" };
    for (int i = 0; i < 21; i++) if (code[i] == c) return nm[i];
    return "?";
}

int main(void) {
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_IOPBEN | RCC_APB2ENR_AFIOEN | RCC_APB2ENR_USART1EN;
    RCC->APB1ENR |= RCC_APB1ENR_TIM2EN;
    gpio_cfg(GPIOA, 9, GPIO_AF_PP_2MHZ);                 /* USART1 TX */
    USART1->BRR = 69; USART1->CR1 = USART_CR1_UE | USART_CR1_TE;
    gpio_cfg(GPIOB, 0, GPIO_IN_FLOATING);                /* S: the receiver has its own pull-up */
    TIM2->PSC = 7; TIM2->ARR = 0xFFFF; TIM2->EGR = TIM_EGR_UG; TIM2->CR1 = TIM_CR1_CEN;   /* 1 MHz */
    AFIO->EXTICR[0] = 1u;                                /* EXTI0 <- PB0 */
    EXTI->FTSR |= 1u; EXTI->IMR |= 1u;
    NVIC_EnableIRQ(EXTI0_IRQn);

    say("IR receiver on PB0: press a key on the remote\r\n");
    for (;;) {
        if (got) {
            got = 0;
            uint8_t a = frame, na = frame >> 8, c = frame >> 16, nc = frame >> 24;
            if ((uint8_t)(c ^ nc) != 0xFF || (uint8_t)(a ^ na) != 0xFF) { say("bad frame\r\n"); continue; }
            say("key "); say(name(c)); say(" (code "); hex(c); say("h, address "); hex(a); say("h)\r\n");
        }
        if (repeat) { repeat = 0; say("  (held)\r\n"); }
    }
}
