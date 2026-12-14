#define RCC_APB2ENR (*(volatile unsigned *)0x40021018)
#define GPIOA_CRL   (*(volatile unsigned *)0x40010800)
#define GPIOA_IDR   (*(volatile unsigned *)0x40010808)
#define GPIOA_ODR   (*(volatile unsigned *)0x4001080C)
#define GPIOA_BSRR  (*(volatile unsigned *)0x40010810)

int main(void) {
    RCC_APB2ENR |= (1u << 2);                  /* GPIOA clock          */
    GPIOA_CRL = (GPIOA_CRL & ~0x00F0000Fu)
              | (0x8u << 0)                    /* PA0: input pull      */
              | (0x2u << 20);                  /* PA5: output 2 MHz    */
    GPIOA_ODR |= 1u;                           /* PA0 pull-up          */
    while (1) {
        if (GPIOA_IDR & 1u) GPIOA_BSRR = 1u << (5 + 16);   /* released: LED off */
        else                GPIOA_BSRR = 1u << 5;          /* pressed: LED on   */
    }
}
