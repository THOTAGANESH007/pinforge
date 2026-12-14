#include "stm32f1.h"
/* Backup domain, RTC, low-power modes and the watchdogs (RM0008 chapters 5, 6, 18, 19, 20). The program goes through several resets; BKP->DR2
   holds the phase (the backup domain survives every reset but power-on), res[] is in .noinit (RAM survives the watchdog resets, not Standby). */
volatile uint32_t res[40] __attribute__((section(".noinit")));
volatile uint32_t secs, alarms;
void RTC_IRQHandler(void) { if (RTC->CRL & RTC_CRL_SECF) { RTC->CRL &= ~RTC_CRL_SECF; secs++; } }
void RTC_Alarm_IRQHandler(void) { EXTI->PR = 1u << 17; RTC->CRL &= ~RTC_CRL_ALRF; alarms++; }
static void rtc_wait(void) { while (!(RTC->CRL & RTC_CRL_RTOFF)); }
static uint32_t rtc_cnt(void) { return ((uint32_t)RTC->CNTH << 16) | RTC->CNTL; }
static void rtc_set_alarm(uint32_t a) { rtc_wait(); RTC->CRL |= RTC_CRL_CNF; RTC->ALRH = a >> 16; RTC->ALRL = a & 0xFFFF; RTC->CRL &= ~RTC_CRL_CNF; rtc_wait(); }
static void sync(void) { RTC->CRL &= ~RTC_CRL_RSF; while (!(RTC->CRL & RTC_CRL_RSF)); }
int main(void) {
  RCC->APB1ENR |= RCC_APB1ENR_PWREN | RCC_APB1ENR_BKPEN;
  uint32_t ph = BKP->DR2;
  if (ph == 0) {
    res[31] = 1; BKP->DR1 = 0xBEEF; res[0] = BKP->DR1;                    /* DBP = 0: ignored */
    PWR->CR |= PWR_CR_DBP; BKP->DR1 = 0xBEEF; res[1] = BKP->DR1;
    RCC->BDCR |= RCC_BDCR_LSEON; res[31] = 2; while (!(RCC->BDCR & RCC_BDCR_LSERDY)); res[31] = 3;
    RCC->BDCR |= RCC_BDCR_RTCSEL_LSE | RCC_BDCR_RTCEN;
    rtc_wait(); RTC->CNTL = 7; res[2] = rtc_cnt();                       /* outside configuration mode: ignored */
    RTC->CRL |= RTC_CRL_CNF; RTC->PRLH = 0; RTC->PRLL = 32767; RTC->CNTH = 0; RTC->CNTL = 100; res[3] = rtc_cnt();   /* still old until CNF = 0 */
    RTC->CRL &= ~RTC_CRL_CNF; res[4] = RTC->CRL & RTC_CRL_RTOFF; rtc_wait(); sync(); res[5] = rtc_cnt();
    RTC->CRH = RTC_CRH_SECIE; NVIC_EnableIRQ(RTC_IRQn); res[31] = 4; while (secs < 2); res[31] = 5; res[6] = rtc_cnt();
    EXTI->IMR |= 1u << 17; EXTI->RTSR |= 1u << 17; NVIC_EnableIRQ(RTC_Alarm_IRQn); rtc_set_alarm(rtc_cnt() + 1); RTC->CRH = 0;
    while (!alarms); res[7] = rtc_cnt(); res[31] = 6;
    /* Stop mode at 72 MHz: the alarm wakes it, and it runs from the HSI after */
    RCC->CR |= RCC_CR_HSEON; while (!(RCC->CR & RCC_CR_HSERDY)); FLASH->ACR = 2 | FLASH_ACR_PRFTBE;
    RCC->CFGR = RCC_CFGR_PLLSRC | RCC_CFGR_PLLMULL9 | RCC_CFGR_PPRE1_DIV2; RCC->CR |= RCC_CR_PLLON; while (!(RCC->CR & RCC_CR_PLLRDY));
    RCC->CFGR |= RCC_CFGR_SW_PLL; while ((RCC->CFGR & RCC_CFGR_SWS) != RCC_CFGR_SWS_PLL);
    rtc_set_alarm(rtc_cnt() + 2); SCB->SCR |= SCB_SCR_SLEEPDEEP; PWR->CR &= ~PWR_CR_PDDS; res[31] = 7; __WFI(); res[31] = 8;
    res[8] = RCC->CFGR & RCC_CFGR_SWS; res[9] = RCC->CR & RCC_CR_PLLON; SCB->SCR &= ~SCB_SCR_SLEEPDEEP;
    /* IWDG: about 10 ms, reloaded 3 times, then left alone */
    BKP->DR2 = 1; IWDG->KR = 0x5555; IWDG->PR = 0; IWDG->RLR = 100; IWDG->KR = 0xCCCC; res[10] = RCC->CSR & (RCC_CSR_LSION | RCC_CSR_LSIRDY);
    for (int i = 0; i < 3; i++) { for (volatile int k = 0; k < 4000; k++); IWDG->KR = 0xAAAA; }   /* about 4 ms apart */
    res[31] = 9; for (;;);
  }
  if (ph == 1) {                                                          /* after the IWDG reset */
    res[31] = 10; res[11] = RCC->CSR; res[12] = BKP->DR1; sync(); res[13] = rtc_cnt(); RCC->CSR |= RCC_CSR_RMVF;
    PWR->CR |= PWR_CR_DBP; BKP->DR2 = 2;
    rtc_set_alarm(rtc_cnt() + 2); PWR->CR |= PWR_CR_CWUF | PWR_CR_PDDS; SCB->SCR |= SCB_SCR_SLEEPDEEP; res[31] = 11; __WFI();
    res[31] = 12; for (;;);                                                 /* never: Standby restarts the chip */
  }
  if (ph == 2) {                                                          /* after Standby */
    res[14] = PWR->CSR; res[15] = RCC->CSR; PWR->CR |= PWR_CR_DBP | PWR_CR_CSBF; res[16] = PWR->CSR; BKP->DR2 = 3; res[31] = 13;
    RCC->APB1ENR |= RCC_APB1ENR_WWDGEN; WWDG->CFR = 0x50; WWDG->CR = WWDG_CR_WDGA | 0x7F; WWDG->CR = WWDG_CR_WDGA | 0x7F;   /* 0x7F > window 0x50: reset */
    res[31] = 14; for (;;);
  }
  res[17] = RCC->CSR; res[31] = 15; for (;;);                             /* after the WWDG reset */
}
