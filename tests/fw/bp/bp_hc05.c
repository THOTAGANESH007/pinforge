#include "stm32f1.h"
/* HC-05 in AT mode (EN high at power-up: 38400 baud) on USART2 (TX PA2 -> RXD, RX PA3 <- TXD). Every answer is collected in rx[];
   done = 99 at the end. TIM2 counts microseconds. */
volatile char rx[600];
volatile uint32_t n, mark, done;
static void us(uint32_t k) { while (k > 30000) { uint16_t t = (uint16_t)TIM2->CNT; while ((uint16_t)((uint16_t)TIM2->CNT - t) < 30000) { } k -= 30000; }
  uint16_t t = (uint16_t)TIM2->CNT; while ((uint16_t)((uint16_t)TIM2->CNT - t) < k) { } }
static void poll(uint32_t ms) { for (uint32_t i = 0; i < ms * 20; i++) { if (USART2->SR & USART_SR_RXNE) { char c = (char)USART2->DR; if (n < sizeof rx - 1) rx[n++] = c; } us(50); } }
static void cmd(const char *s) { while (*s) { while (!(USART2->SR & USART_SR_TXE)) { } USART2->DR = *s++; } poll(40); }
int main(void) {
  RCC->APB2ENR |= RCC_APB2ENR_IOPAEN; RCC->APB1ENR |= RCC_APB1ENR_USART2EN | RCC_APB1ENR_TIM2EN;
  TIM2->PSC = 7; TIM2->ARR = 0xFFFF; TIM2->EGR = TIM_EGR_UG; TIM2->CR1 = TIM_CR1_CEN;
  gpio_cfg(GPIOA, 2, GPIO_AF_PP_2MHZ); gpio_cfg(GPIOA, 3, GPIO_IN_FLOATING);
  USART2->BRR = 208; USART2->CR1 = USART_CR1_UE | USART_CR1_RE | USART_CR1_TE;   /* 8 MHz / 38400 */
  poll(100);
  cmd("AT\r\n"); cmd("AT+VERSION?\r\n"); cmd("AT+NAME=ROBOT\r\n"); cmd("AT+NAME?\r\n"); cmd("AT+PSWD?\r\n");
  cmd("AT+UART=115200,0,0\r\n"); cmd("AT+UART?\r\n"); cmd("AT+UART=12345,0,0\r\n"); cmd("AT+FOO\r\n"); cmd("AT\n"); cmd("AT+ROLE?\r\n");
  /* the AT command set's error codes and its own examples (from rx[mark]) */
  mark = n;
  cmd("AT+UART=9600,2,0\r\n"); cmd("AT+UART=9600,0,3\r\n"); cmd("AT+PSWD=\r\n"); cmd("AT+PSWD=12345678901234567\r\n");
  cmd("AT+NAME=\r\n"); cmd("AT+NAME=ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456\r\n"); cmd("AT+ROLE=5\r\n");
  cmd("AT+UART=115200,1,2,\r\n"); cmd("AT+UART?\r\n"); cmd("at+name= \"Beijin\"\r\n"); cmd("AT+NAME?\r\n");
  cmd("AT+UART=115200,0,0\r\n"); cmd("AT+NAME=ROBOT\r\n");
  done = 99;
  for (;;) { }
}
