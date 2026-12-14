#define RCC_APB2ENR (*(volatile unsigned *)0x40021018)
#define GPIOC_CRH   (*(volatile unsigned *)0x40011004)
#define GPIOC_ODR   (*(volatile unsigned *)0x4001100C)

int main(void) {
    RCC_APB2ENR |= (1u << 4);            /* enable GPIOC clock   */
    GPIOC_CRH &= ~(0xFu << 20);          /* PC13: clear CNF/MODE */
    GPIOC_CRH |=  (0x2u << 20);          /* output, 2 MHz        */
    while (1) {
        GPIOC_ODR ^= (1u << 13);         /* toggle the LED       */
        for (volatile int i = 0; i < 333000; i++);
    }
}
