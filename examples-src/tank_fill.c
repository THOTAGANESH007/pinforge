/* Tank filling: a 12 V pump and a solenoid valve fill a tank between two float switches, while a pressure transmitter watches the pump's line.
     Pump:  12 V diaphragm pump, switched by an IRLZ44N MOSFET; its gate on PA0 = TIM2 channel 1 PWM (1 kHz), so the pump starts softly (0 to 100 % in 1 s).
     Valve: 12 V solenoid valve (normally closed), through a second IRLZ44N, gate on PA1. 10 k from each gate to GND keeps them off at reset.
     Level: two float switches in the tank, each between a pin (pull-up on) and GND, closed while the water lifts the float:
              LOW switch  (6 cm)  on PB12: LOW = the water is above it
              HIGH switch (16 cm) on PB13: LOW = the water is above it (the tank is full)
            A level must hold for 200 ms before it counts: the waves on the surface make the contacts chatter.
     Pressure: a 0-10 bar, 4-20 mA transmitter on a 24 V loop, read through a 4-20 mA receiver board (INA196 + ADS1115) on I2C2 (PB10 SCL, PB11 SDA),
            address 0x48: about 1607.7 counts a milliampere at +-2.048 V, and bar = (mA - 4) / 1.6.
   Control: the pump and the valve run until the HIGH switch says full, and start again only when the water has fallen below the LOW switch (two levels,
   so the pump does not switch on and off every few seconds). The valve opens once the pump has built up 0.2 bar: it is a pilot-operated valve.
   Protection: the pump stops and stays off if the line pressure stays above 2.0 bar for half a second (the outlet is blocked: the valve did not open)
   or the loop current falls below 3.8 mA (a broken transmitter wire).
   Try it: open the tap (the LOW float switch's "tap") to use water; unplug the valve's MOSFET gate wire to see the blocked-outlet trip.
   Messages on USART1 (PA9) at 115200 baud, twice a second. */
#include <stdint.h>
#include "stm32f1.h"

#define P_MAX  2.0f    /* bar: above this the outlet is blocked */
#define MA_MIN 3.8f    /* mA: below this the transmitter loop is broken */

enum tank_state { WAITING, FILLING, STOPPED };
static volatile uint32_t ms;
static volatile uint8_t low_wet, high_wet;              /* debounced float switches: 1 = the water is above the switch */
static uint8_t low_n, high_n;
void SysTick_Handler(void) {
    ms++;
    if (ms % 10 == 0) {                                  /* every 10 ms: a new level must be seen 20 times in a row (200 ms) */
        uint8_t l = !(GPIOB->IDR & (1u << 12)), h = !(GPIOB->IDR & (1u << 13));
        if (l != low_wet) { if (++low_n >= 20) { low_wet = l; low_n = 0; } } else low_n = 0;
        if (h != high_wet) { if (++high_n >= 20) { high_wet = h; high_n = 0; } } else high_n = 0;
    }
}
static void delay_ms(uint32_t d) { uint32_t t = ms + d; while ((int32_t)(ms - t) < 0) { } }
static void putc_(char c) { while (!(USART1->SR & USART_SR_TXE)); USART1->DR = (uint32_t)c; }
static void puts_(const char *s) { while (*s) putc_(*s++); }
static void put2(int32_t v) {                           /* v in hundredths, printed as 1.23 */
    if (v < 0) { putc_('-'); v = -v; }
    char b[12]; int i = 0; int32_t w = v / 100; do { b[i++] = (char)('0' + w % 10); w /= 10; } while (w);
    while (i) putc_(b[--i]);
    putc_('.'); putc_((char)('0' + (v / 10) % 10)); putc_((char)('0' + v % 10));
}
static void putu(uint32_t v) { char b[11]; int i = 0; do { b[i++] = (char)('0' + v % 10); v /= 10; } while (v); while (i) putc_(b[--i]); }

/* ---- I2C2 master, 100 kHz: 0 = ok, 1 = NACK, 2 = bus fault ---- */
#define TIMEOUT 30000
static int wait_flag(uint32_t f) {
    for (int n = TIMEOUT; n; n--) { uint32_t s = I2C2->SR1; if (s & f) return 0; if (s & I2C_SR1_AF) return 1; if (s & (1u << 9)) return 2; }
    return 2;
}
static void stop(void) { I2C2->CR1 |= I2C_CR1_STOP; for (int n = TIMEOUT; n && (I2C2->CR1 & I2C_CR1_STOP); n--); }
static int fail(int r) { if (r == 1) { I2C2->SR1 &= ~I2C_SR1_AF; stop(); } else { I2C2->CR1 &= ~I2C_CR1_PE; I2C2->CR1 |= I2C_CR1_PE; } return r; }
static int i2c_write(uint8_t a7, const uint8_t *d, int n, int with_stop) {
    int r; I2C2->CR1 |= I2C_CR1_START;
    if ((r = wait_flag(I2C_SR1_SB))) return fail(r);
    I2C2->DR = (uint8_t)(a7 << 1);
    if ((r = wait_flag(I2C_SR1_ADDR))) return fail(r);
    (void)I2C2->SR2;
    for (int i = 0; i < n; i++) { if ((r = wait_flag(I2C_SR1_TXE))) return fail(r); I2C2->DR = d[i]; }
    if (n && (r = wait_flag(I2C_SR1_BTF))) return fail(r);
    if (with_stop) stop();
    return 0;
}
static int i2c_read2(uint8_t a7, uint8_t *d) {           /* two bytes: the POS / NACK sequence of RM0008 */
    int r; I2C2->CR1 |= I2C_CR1_ACK | I2C_CR1_POS; I2C2->CR1 |= I2C_CR1_START;
    if ((r = wait_flag(I2C_SR1_SB))) { I2C2->CR1 &= ~I2C_CR1_POS; return fail(r); }
    I2C2->DR = (uint8_t)((a7 << 1) | 1);
    if ((r = wait_flag(I2C_SR1_ADDR))) { I2C2->CR1 &= ~I2C_CR1_POS; return fail(r); }
    (void)I2C2->SR2; I2C2->CR1 &= ~I2C_CR1_ACK;
    if ((r = wait_flag(I2C_SR1_BTF))) { I2C2->CR1 &= ~I2C_CR1_POS; return fail(r); }
    I2C2->CR1 |= I2C_CR1_STOP; d[0] = (uint8_t)I2C2->DR; d[1] = (uint8_t)I2C2->DR;
    for (int k = TIMEOUT; k && (I2C2->CR1 & I2C_CR1_STOP); k--);
    I2C2->CR1 &= ~I2C_CR1_POS; return 0;
}

/* ---- ADS1115 on the receiver board: one single-shot conversion of AIN0 (to GND), +-2.048 V, 128 a second ---- */
#define ADS 0x48
static int ads_reg(uint8_t reg, uint16_t *v) {
    uint8_t d[2] = { 0, 0 }; int r = i2c_write(ADS, &reg, 1, 0); if (!r) r = i2c_read2(ADS, d);
    if (!r) *v = (uint16_t)((d[0] << 8) | d[1]); return r;
}
static int loop_ma(float *ma) {
    static const uint8_t start[3] = { 0x01, 0xC5, 0x83 };   /* config: OS = start, MUX = AIN0/GND, PGA = +-2.048 V, single-shot, 128 SPS */
    if (i2c_write(ADS, start, 3, 1)) return 1;
    uint16_t cfg = 0; uint32_t t0 = ms;
    do { if (ads_reg(0x01, &cfg)) return 1; } while (!(cfg & 0x8000) && ms - t0 < 30);   /* OS reads 1 when the conversion is done (about 8 ms) */
    uint16_t raw; if (ads_reg(0x00, &raw)) return 1;
    *ma = (float)(int16_t)raw / 1607.7f; return 0;
}

static void pump(uint32_t pct) { TIM2->CCR1 = pct * 10; }   /* ARR = 999: 10 counts a percent */
static void valve(int on) { GPIOA->BSRR = on ? 1u << 1 : 1u << 17; }

int main(void) {
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_IOPBEN | RCC_APB2ENR_USART1EN | RCC_APB2ENR_AFIOEN;
    RCC->APB1ENR |= RCC_APB1ENR_TIM2EN | RCC_APB1ENR_I2C2EN;
    gpio_cfg(GPIOA, 9, GPIO_AF_PP_2MHZ); USART1->BRR = 69; USART1->CR1 = USART_CR1_UE | USART_CR1_TE;
    SysTick->LOAD = 8000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;

    /* the float switches: inputs with pull-ups; their level at reset is the starting level */
    gpio_cfg(GPIOB, 12, GPIO_IN_PULL); gpio_cfg(GPIOB, 13, GPIO_IN_PULL); GPIOB->ODR |= (1u << 12) | (1u << 13);
    delay_ms(2); low_wet = !(GPIOB->IDR & (1u << 12)); high_wet = !(GPIOB->IDR & (1u << 13));

    /* pump: TIM2 channel 1 on PA0, 8 MHz / 8 = 1 MHz, 1000 steps = 1 kHz, PWM mode 1; valve on PA1 */
    gpio_cfg(GPIOA, 0, GPIO_AF_PP_2MHZ); gpio_cfg(GPIOA, 1, GPIO_OUT_PP_2MHZ); valve(0);
    TIM2->PSC = 7; TIM2->ARR = 999; TIM2->CCR1 = 0; TIM2->CCMR1 = (6u << 4) | (1u << 3); TIM2->CCER = 1; TIM2->CR1 = (1u << 7) | 1;

    /* I2C2 at 100 kHz for the 4-20 mA receiver */
    gpio_cfg(GPIOB, 10, GPIO_AF_OD_50MHZ); gpio_cfg(GPIOB, 11, GPIO_AF_OD_50MHZ);
    I2C2->CR2 = 8; I2C2->CCR = 40; I2C2->TRISE = 9; I2C2->CR1 = I2C_CR1_PE;

    puts_("Tank filling: pump + valve, float switches LOW (PB12) and HIGH (PB13), 4-20 mA pressure on I2C2\r\n");
    delay_ms(300);                                       /* the transmitter settles after power-up */

    enum tank_state state = high_wet ? WAITING : FILLING;
    uint32_t duty = 0, t_ctl = ms, t_print = ms, high_p = 0;
    const char *why = "";
    float ma = 0.0f, bar = 0.0f;
    if (state == FILLING) { puts_("Not full at start: filling to the HIGH switch\r\n"); valve(1); }
    for (;;) {
        if (ms - t_ctl >= 50) {                          /* the control loop, 20 times a second */
            t_ctl = ms;
            int err = loop_ma(&ma); bar = (ma - 4.0f) / 1.6f;
            if (state == FILLING) {
                if (duty < 100) { duty += 5; pump(duty); }          /* soft start: 0 to 100 % in 1 s */
                if (err || ma < MA_MIN) { why = err ? "the receiver does not answer on I2C" : "loop current below 3.8 mA: transmitter wire broken"; state = STOPPED; }
                else if (bar > P_MAX) { if (++high_p >= 10) { why = "pressure above 2.0 bar: outlet blocked (did the valve open?)"; state = STOPPED; } }
                else high_p = 0;
                if (state == STOPPED) { pump(0); duty = 0; valve(0); puts_("STOP: "); puts_(why); puts_(". Pump off until reset.\r\n"); }
                else if (high_wet) { pump(0); duty = 0; valve(0); state = WAITING; puts_("HIGH switch: tank full, pump off, valve closed\r\n"); }
            } else if (state == WAITING) {
                if (!low_wet) { valve(1); state = FILLING; high_p = 0; puts_("LOW switch: tank low, filling\r\n"); }
            }
        }
        if (ms - t_print >= 500) {
            t_print = ms;
            puts_("P = "); put2((int32_t)(bar * 100.0f)); puts_(" bar ("); put2((int32_t)(ma * 100.0f)); puts_(" mA)  pump ");
            putu(duty); puts_(" %  tank: "); puts_(high_wet ? "full" : low_wet ? "between the switches" : "below LOW");
            puts_(state == FILLING ? "  filling\r\n" : state == WAITING ? "  waiting\r\n" : "  STOPPED\r\n");
        }
    }
}
