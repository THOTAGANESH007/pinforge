/* Motor health monitoring (predictive maintenance): a DC motor on an L298N runs while the program watches its current and its vibration,
   and stops it before a fault becomes a breakdown.
     Current: an ACS712 (5 A) in series with the motor (L298N OUT1 -> IP+, IP- -> motor). OUT -> PA1 (ADC1 channel 1). 2.5 V = 0 A, 185 mV per A.
       The zero point is measured first with the motor off (every ACS712 is a little off 2.5 V).
     Vibration: an ADXL345 on the motor mount, I2C2 (PB10 SCL, PB11 SDA), address 0x53 (CS and SDO open on the GY-291 board).
       400 samples a second; the program works out the RMS vibration on Z (the 1 g of gravity taken away) every half second.
     Motor: L298N IN1 = PB0, IN2 = PB1 (ENA jumper on), 8 V supply on 12V / GND. The ACS712 is powered from the board's 5V pin.
   Trip limits: current above 0.60 A (a jammed or overloaded motor) or vibration above 0.25 g RMS (a worn bearing, a loose mount).
   Try it: raise the motor's "mechanical load" or the ADXL345's "vibration" while it runs.
   Messages on USART1 (PA9) at 115200 baud; the on-board LED (PC13) blinks after a trip. */
#include <stdint.h>
#include "stm32f1.h"

#define I_TRIP   0.60f   /* A */
#define VIB_TRIP 0.25f   /* g RMS */

static volatile uint32_t ms; void SysTick_Handler(void) { ms++; }
static void delay_ms(uint32_t d) { uint32_t t = ms + d; while ((int32_t)(ms - t) < 0) { } }
static void putc_(char c) { while (!(USART1->SR & USART_SR_TXE)); USART1->DR = (uint32_t)c; }
static void puts_(const char *s) { while (*s) putc_(*s++); }
static void put2(int32_t v) {                         /* v in hundredths, printed as 1.23 */
    if (v < 0) { putc_('-'); v = -v; }
    char b[12]; int i = 0; int32_t w = v / 100; do { b[i++] = (char)('0' + w % 10); w /= 10; } while (w);
    while (i) putc_(b[--i]);
    putc_('.'); putc_((char)('0' + (v / 10) % 10)); putc_((char)('0' + v % 10));
}

/* ---- I2C2 master, 100 kHz (the same driver as the MPU-6050 example): 0 = ok, 1 = NACK, 2 = bus fault ---- */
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
static int i2c_read2(uint8_t a7, uint8_t *d) {            /* two bytes: the POS / NACK sequence of RM0008 */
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
static int i2c_read1(uint8_t a7, uint8_t *d) {
    int r; I2C2->CR1 |= I2C_CR1_START;
    if ((r = wait_flag(I2C_SR1_SB))) return fail(r);
    I2C2->DR = (uint8_t)((a7 << 1) | 1);
    if ((r = wait_flag(I2C_SR1_ADDR))) return fail(r);
    I2C2->CR1 &= ~I2C_CR1_ACK; (void)I2C2->SR2; I2C2->CR1 |= I2C_CR1_STOP;
    if ((r = wait_flag(I2C_SR1_RXNE))) return fail(r);
    d[0] = (uint8_t)I2C2->DR; for (int k = TIMEOUT; k && (I2C2->CR1 & I2C_CR1_STOP); k--); return 0;
}
#define ADXL 0x53
static int adxl_write(uint8_t reg, uint8_t v) { uint8_t b[2] = { reg, v }; return i2c_write(ADXL, b, 2, 1); }
static int adxl_read(uint8_t reg, uint8_t *d, int n) { int r = i2c_write(ADXL, &reg, 1, 0); if (r) return r; return n == 2 ? i2c_read2(ADXL, d) : i2c_read1(ADXL, d); }

/* ---- ACS712 on PA1: the average of 16 conversions, in volts ---- */
static float acs_volts(void) {
    uint32_t s = 0;
    for (int i = 0; i < 16; i++) { ADC1->CR2 |= ADC_CR2_SWSTART; while (!(ADC1->SR & ADC_SR_EOC)); s += ADC1->DR; }
    return (float)s / 16.0f * 3.3f / 4095.0f;
}

static void motor(int on) { GPIOB->BSRR = on ? (1u << 0) | (1u << 17) : (1u << 16) | (1u << 17); }   /* IN1 = PB0, IN2 = PB1: forward / off */

int main(void) {
    RCC->APB2ENR |= RCC_APB2ENR_IOPAEN | RCC_APB2ENR_IOPBEN | RCC_APB2ENR_IOPCEN | RCC_APB2ENR_ADC1EN | RCC_APB2ENR_USART1EN | RCC_APB2ENR_AFIOEN;
    RCC->APB1ENR |= RCC_APB1ENR_I2C2EN;
    gpio_cfg(GPIOA, 9, GPIO_AF_PP_2MHZ); USART1->BRR = 69; USART1->CR1 = USART_CR1_UE | USART_CR1_TE;
    SysTick->LOAD = 8000 - 1; SysTick->VAL = 0; SysTick->CTRL = 7;
    gpio_cfg(GPIOB, 0, GPIO_OUT_PP_2MHZ); gpio_cfg(GPIOB, 1, GPIO_OUT_PP_2MHZ); motor(0);
    gpio_cfg(GPIOC, 13, GPIO_OUT_PP_2MHZ); GPIOC->BSRR = 1u << 13;

    /* ADC1 channel 1 (PA1), 239.5-cycle sampling, software start */
    gpio_cfg(GPIOA, 1, GPIO_ANALOG);
    ADC1->SMPR2 = 7u << 3; ADC1->SQR3 = 1; ADC1->CR2 = ADC_CR2_ADON; delay_ms(1);
    ADC1->CR2 |= ADC_CR2_CAL; while (ADC1->CR2 & ADC_CR2_CAL);
    ADC1->CR2 |= ADC_CR2_EXTTRIG | (7u << ADC_CR2_EXTSEL_Pos);

    /* I2C2 at 100 kHz, then the ADXL345: 400 samples a second, ±4 g at full resolution (256 counts per g), measure mode */
    gpio_cfg(GPIOB, 10, GPIO_AF_OD_50MHZ); gpio_cfg(GPIOB, 11, GPIO_AF_OD_50MHZ);
    I2C2->CR2 = 8; I2C2->CCR = 40; I2C2->TRISE = 9; I2C2->CR1 = I2C_CR1_PE;
    uint8_t id = 0;
    if (adxl_read(0x00, &id, 1) || id != 0xE5) { puts_("ADXL345 not found (check SDA, SCL, power)\r\n"); }
    adxl_write(0x2C, 0x0C); adxl_write(0x31, 0x09); adxl_write(0x2D, 0x08);

    delay_ms(200);
    float zero = acs_volts();
    puts_("ACS712 zero point "); put2((int32_t)(zero * 100.0f + 0.5f)); puts_(" V. Motor on.\r\n");
    motor(1); delay_ms(400);                               /* let the start-up current pass */

    float sum = 0.0f, sum2 = 0.0f; int n = 0, tripped = 0; uint32_t win = ms, last = 0;
    for (;;) {
        if (tripped) { GPIOC->ODR ^= 1u << 13; delay_ms(250); continue; }
        if (ms - last >= 3) {                              /* ~400 samples a second, the sensor's own rate */
            last = ms; uint8_t d[2] = { 0, 0 };
            if (adxl_read(0x36, d, 2) == 0) { float z = (float)(int16_t)(d[0] | (d[1] << 8)) / 256.0f; sum += z; sum2 += z * z; n++; }
        }
        if (ms - win >= 500 && n > 10) {
            win = ms;
            float mean = sum / n, vib2 = sum2 / n - mean * mean, vib = 0.0f;
            if (vib2 > 0.0f) { vib = vib2; for (int i = 0; i < 8; i++) vib = 0.5f * (vib + vib2 / vib); }   /* square root by Newton's method */
            float amps = (acs_volts() - zero) / 0.185f;
            puts_("I = "); put2((int32_t)(amps * 100.0f)); puts_(" A  vibration = "); put2((int32_t)(vib * 100.0f)); puts_(" g RMS");
            if (amps > I_TRIP || amps < -I_TRIP) { motor(0); tripped = 1; puts_("  TRIP: current too high (overload or jam), motor stopped\r\n"); }
            else if (vib > VIB_TRIP) { motor(0); tripped = 1; puts_("  TRIP: vibration too high (bearing or mount), motor stopped\r\n"); }
            else puts_("  OK\r\n");
            sum = sum2 = 0.0f; n = 0;
        }
    }
}
