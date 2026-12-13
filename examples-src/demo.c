#define RCC_APB2ENR (*(volatile unsigned *)0x40021018)
#define GPIOA_CRL   (*(volatile unsigned *)0x40010800)
#define GPIOA_CRH   (*(volatile unsigned *)0x40010804)
#define GPIOA_IDR   (*(volatile unsigned *)0x40010808)
#define GPIOA_ODR   (*(volatile unsigned *)0x4001080C)
#define GPIOA_BSRR  (*(volatile unsigned *)0x40010810)
#define GPIOC_CRH   (*(volatile unsigned *)0x40011004)
#define GPIOC_ODR   (*(volatile unsigned *)0x4001100C)
#define USART1_SR   (*(volatile unsigned *)0x40013800)
#define USART1_DR   (*(volatile unsigned *)0x40013804)
#define USART1_BRR  (*(volatile unsigned *)0x40013808)
#define USART1_CR1  (*(volatile unsigned *)0x4001380C)
#define STK_CTRL    (*(volatile unsigned *)0xE000E010)
#define STK_LOAD    (*(volatile unsigned *)0xE000E014)

static volatile unsigned ms;
void SysTick_Handler(void) { ms++; }

static void tx(char c) { while (!(USART1_SR & 0x80)); USART1_DR = c; }
static void say(const char *s) { while (*s) tx(*s++); }

int main(void) {
    RCC_APB2ENR |= (1u << 2) | (1u << 4) | (1u << 14);   /* GPIOA, GPIOC, USART1 */
    GPIOA_CRL = (GPIOA_CRL & ~0x00F0000Fu) | 0x8u | (0x2u << 20); /* PA0 in (pull), PA5 out */
    GPIOA_CRH = (GPIOA_CRH & ~(0xFu << 4)) | (0xAu << 4);        /* PA9 = USART1 TX       */
    GPIOA_ODR |= 1u;                                             /* PA0 pull-up           */
    GPIOC_CRH = (GPIOC_CRH & ~(0xFu << 20)) | (0x2u << 20);      /* PC13 out              */
    USART1_BRR = 69;                                             /* 8 MHz / 115200        */
    USART1_CR1 = (1u << 13) | (1u << 3);                         /* UE | TE               */
    STK_LOAD = 8000 - 1;  STK_CTRL = 7;                          /* 1 ms SysTick          */

    say("PinForge STM32F103 demo\r\n");
    unsigned last = 0, stable = 1, changed = 0;                  /* stable: the debounced button level */
    while (1) {
        if (ms - last >= 500) { last = ms; GPIOC_ODR ^= 1u << 13; }   /* blink PC13 */
        unsigned b = GPIOA_IDR & 1u;
        /* a real button bounces for a few ms: accept a new level only after it has held for 20 ms */
        if (b == stable) changed = ms;
        else if (ms - changed >= 20) { stable = b; say(b ? "button released\r\n" : "button pressed\r\n"); }
        GPIOA_BSRR = stable ? (1u << 21) : (1u << 5);                  /* button -> LED PA5 */
    }
}
