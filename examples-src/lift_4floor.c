/* 4-floor lift. A4988 + NEMA 17 winds the hoist rope: EN PB1, DIR PB0, STEP PA7 (1/16 microsteps).
   Floor switches (lever switches pressed by the car's cam; C to the pin, NO to GND): G PC14, 1 PA0, 2 PA3, 3 PA5.
   Call buttons (to GND): G PC15, 1 PA1, 2 PA4, 3 PA6. Car door servo: PA8 (TIM1 channel 1, 50 Hz), powered by its own 5 V supply.
   Status display: 16x2 LCD with an I2C backpack (address 27h) on I2C1, PB6 SCL / PB7 SDA. Messages on USART1 (PA9).
   A call sends the car to that floor: the door closes, the motor runs until that floor's switch closes, the door opens. */
#include <stdint.h>
#include "stm32f1.h"

static volatile uint32_t ms; void SysTick_Handler(void) { ms++; }
static void delay_ms(uint32_t d) { uint32_t t = ms + d; while ((int32_t)(ms - t) < 0) { } }
static void tx(char c) { while (!(USART1->SR & USART_SR_TXE)); USART1->DR = (uint32_t)c; }
static void say(const char *s) { while (*s) tx(*s++); }

/* ---- I2C1 master, write only (the LCD backpack); every wait has a timeout ---- */
#define TIMEOUT 30000
static int wait_flag(uint32_t f) { for (int n = TIMEOUT; n; n--) { uint32_t s = I2C1->SR1; if (s & f) return 0; if (s & I2C_SR1_AF) return 1; } return 2; }
static void pcf(uint8_t v) {
    I2C1->CR1 |= I2C_CR1_START;
    if (!wait_flag(I2C_SR1_SB)) { I2C1->DR = 0x27 << 1;
        if (!wait_flag(I2C_SR1_ADDR)) { (void)I2C1->SR2; if (!wait_flag(I2C_SR1_TXE)) { I2C1->DR = v; wait_flag(I2C_SR1_BTF); } } }
    I2C1->SR1 &= ~I2C_SR1_AF; I2C1->CR1 |= I2C_CR1_STOP; for (int n = TIMEOUT; n && (I2C1->CR1 & I2C_CR1_STOP); n--);
}
static void nib(uint8_t n, uint8_t rs) { uint8_t b = (uint8_t)((n << 4) | 0x08 | rs); pcf((uint8_t)(b | 4)); pcf(b); }
static void lcd_byte(uint8_t v, uint8_t rs) { nib(v >> 4, rs); nib(v & 15, rs); }
static void lcd_line(int row, const char *s) { lcd_byte((uint8_t)(0x80 | (row ? 0x40 : 0)), 0); for (int i = 0; i < 16; i++) lcd_byte((uint8_t)(*s ? *s++ : ' '), 1); }

/* ---- floors: 0 = G, 1, 2, 3 ---- */
typedef struct { GPIO_TypeDef *g; uint8_t n; } pin_t;
static const pin_t SW[4] = { { GPIOC, 14 }, { GPIOA, 0 }, { GPIOA, 3 }, { GPIOA, 5 } };   /* floor switches */
static const pin_t BT[4] = { { GPIOC, 15 }, { GPIOA, 1 }, { GPIOA, 4 }, { GPIOA, 6 } };   /* call buttons */
static const char NAME[4] = { 'G', '1', '2', '3' };
static int low(pin_t q) { return !((q.g->IDR >> q.n) & 1u); }
static void in_pullup(pin_t q) { gpio_cfg(q.g, q.n, GPIO_IN_PULL); q.g->BSRR = 1u << q.n; }

static void door(int open) { TIM1->CCR1 = open ? 2000 : 1000; }      /* 1.0 ms closed, 2.0 ms open */
static void show(int f, const char *a, const char *b) { char l[17] = "Floor x"; l[6] = NAME[f]; int i = 7; while (*a && i < 16) l[i++] = *a++; l[i] = 0; lcd_line(0, l); lcd_line(1, b); }
static void step(void) { GPIOA->BSRR = 1u << 7; uint16_t t = (uint16_t)TIM3->CNT; while ((uint16_t)(TIM3->CNT - t) < 3); GPIOA->BSRR = 1u << 23;
    t = (uint16_t)TIM3->CNT; while ((uint16_t)(TIM3->CNT - t) < 300); }

int main(void) {
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_IOPBEN | RCC_APB2ENR_IOPCEN | RCC_APB2ENR_AFIOEN | RCC_APB2ENR_USART1EN | RCC_APB2ENR_TIM1EN;
    RCC->APB1ENR |= RCC_APB1ENR_TIM3EN | RCC_APB1ENR_I2C1EN;
    SysTick->LOAD = 8000 - 1; SysTick->CTRL = 7;
    gpio_cfg(GPIOA, 9, GPIO_AF_PP_2MHZ); USART1->BRR = 69; USART1->CR1 = USART_CR1_UE | USART_CR1_TE;
    for (int f = 0; f < 4; f++) { in_pullup(SW[f]); in_pullup(BT[f]); }
    GPIOB->BSRR = 1u << 1; gpio_cfg(GPIOB, 1, GPIO_OUT_PP_2MHZ);          /* EN high: motor off until it moves */
    gpio_cfg(GPIOB, 0, GPIO_OUT_PP_2MHZ); GPIOA->BRR = 1u << 7; gpio_cfg(GPIOA, 7, GPIO_OUT_PP_2MHZ);
    TIM3->PSC = 7; TIM3->ARR = 0xFFFF; TIM3->EGR = TIM_EGR_UG; TIM3->CR1 = TIM_CR1_CEN;                 /* 1 MHz for the step timing */
    gpio_cfg(GPIOA, 8, GPIO_AF_PP_2MHZ);                                  /* the servo: 1 MHz, 20 ms period */
    TIM1->PSC = 7; TIM1->ARR = 19999; TIM1->CCR1 = 1000; TIM1->CCMR1 = (6u << 4) | (1u << 3); TIM1->CCER = 1u; TIM1->BDTR = 1u << 15; TIM1->CR1 = 1;  /* BDTR MOE: TIM1's outputs on */
    gpio_cfg(GPIOB, 6, GPIO_AF_OD_50MHZ); gpio_cfg(GPIOB, 7, GPIO_AF_OD_50MHZ);
    I2C1->CR2 = 8; I2C1->CCR = 40; I2C1->TRISE = 9; I2C1->CR1 = I2C_CR1_PE;                          /* 100 kHz */
    delay_ms(50); nib(3, 0); delay_ms(5); nib(3, 0); delay_ms(1); nib(3, 0); nib(2, 0);
    lcd_byte(0x28, 0); lcd_byte(0x0C, 0); lcd_byte(0x06, 0); lcd_byte(0x01, 0); delay_ms(3);

    int at = 0; for (int f = 0; f < 4; f++) if (low(SW[f])) at = f;
    say("Lift ready at floor "); tx(NAME[at]); say("\r\n");
    door(1); show(at, "", "Door open");
    for (;;) {
        int call = -1; for (int f = 0; f < 4; f++) if (f != at && low(BT[f])) call = f;
        if (call < 0) continue;
        int up = call > at;
        say("call at floor "); tx(NAME[call]); say("\r\n");
        door(0); show(at, up ? " ^" : " v", "Door closing"); delay_ms(400);
        if (up) GPIOB->BSRR = 1u; else GPIOB->BRR = 1u;                  /* DIR */
        GPIOB->BRR = 1u << 1;                                             /* EN low: motor on */
        say(up ? "going up\r\n" : "going down\r\n"); show(at, up ? " ^" : " v", up ? "Going up" : "Going down");
        int last = at;
        while (!low(SW[call])) {
            step();
            for (int f = 0; f < 4; f++) if (f != last && f != call && low(SW[f])) { last = f; say("passing floor "); tx(NAME[f]); say("\r\n"); show(f, up ? " ^" : " v", up ? "Going up" : "Going down"); }
        }
        at = call;                                                        /* the motor stays on: it holds the car */
        say("arrived at floor "); tx(NAME[at]); say(", door open\r\n");
        door(1); show(at, "", "Door open");
    }
}
