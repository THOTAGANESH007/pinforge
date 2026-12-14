#define RCC_APB2ENR (*(volatile unsigned *)0x40021018)
#define GPIOC_CRH   (*(volatile unsigned *)0x40011004)
#define GPIOC_ODR   (*(volatile unsigned *)0x4001100C)
#define STK_CTRL    (*(volatile unsigned *)0xE000E010)
#define STK_LOAD    (*(volatile unsigned *)0xE000E014)

static volatile unsigned ms;

void SysTick_Handler(void) { ms++; }       /* fires every millisecond */

static void delay_ms(unsigned t) { unsigned s = ms; while (ms - s < t); }

int main(void) {
    RCC_APB2ENR |= (1u << 4);
    GPIOC_CRH = (GPIOC_CRH & ~(0xFu << 20)) | (0x2u << 20);
    STK_LOAD = 8000 - 1;                    /* 8 MHz / 1 kHz */
    STK_CTRL = 7;                           /* enable, interrupt, HCLK */
    while (1) {
        GPIOC_ODR ^= (1u << 13);
        delay_ms(250);
    }
}
