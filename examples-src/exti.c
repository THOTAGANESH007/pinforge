#define RCC_APB2ENR (*(volatile unsigned *)0x40021018)
#define AFIO_EXTICR1 (*(volatile unsigned *)0x40010008)
#define EXTI_IMR    (*(volatile unsigned *)0x40010400)
#define EXTI_FTSR   (*(volatile unsigned *)0x4001040C)
#define EXTI_PR     (*(volatile unsigned *)0x40010414)
#define NVIC_ISER0  (*(volatile unsigned *)0xE000E100)
#define GPIOA_CRL   (*(volatile unsigned *)0x40010800)
#define GPIOA_IDR   (*(volatile unsigned *)0x40010808)
#define GPIOA_ODR   (*(volatile unsigned *)0x4001080C)
#define STK_CTRL    (*(volatile unsigned *)0xE000E010)
#define STK_LOAD    (*(volatile unsigned *)0xE000E014)

/* A real button bounces: one press gives several falling edges, and toggling on each would leave the LED in a random state. So the interrupt only
   starts a check: it masks itself, and 20 ms later SysTick toggles the LED if the button is still down; the line is unmasked again once the
   button has been released for 20 ms. */
static volatile unsigned ms, check_at, released_ms, wait_release;

void EXTI0_IRQHandler(void) {
    EXTI_PR = 1u;                       /* clear the pending flag    */
    EXTI_IMR &= ~1u;                    /* ignore the bounce         */
    check_at = ms + 20;                 /* look again in 20 ms       */
}

void SysTick_Handler(void) {            /* every 1 ms */
    ms++;
    unsigned down = !(GPIOA_IDR & 1u);
    if (check_at && ms == check_at) {
        check_at = 0;
        if (down) { GPIOA_ODR ^= (1u << 5); wait_release = 1; released_ms = 0; }   /* toggle the LED on PA5 */
        else { EXTI_PR = 1u; EXTI_IMR |= 1u; }
    }
    if (wait_release) {
        if (down) released_ms = 0;
        else if (++released_ms >= 20) { wait_release = 0; EXTI_PR = 1u; EXTI_IMR |= 1u; }
    }
}

int main(void) {
    RCC_APB2ENR |= (1u << 0) | (1u << 2);                 /* AFIO + GPIOA */
    GPIOA_CRL = (GPIOA_CRL & ~0x00F0000Fu) | 0x8u | (0x2u << 20);
    GPIOA_ODR |= 1u;                                      /* PA0 pull-up  */
    AFIO_EXTICR1 = 0;                                     /* EXTI0 <- PA0 */
    EXTI_FTSR |= 1u;                                      /* falling edge */
    EXTI_IMR  |= 1u;
    NVIC_ISER0 = 1u << 6;                                 /* enable EXTI0 IRQ */
    STK_LOAD = 8000 - 1;  STK_CTRL = 7;                   /* 1 ms SysTick (8 MHz) */
    for (;;) __asm volatile ("wfi");
}
