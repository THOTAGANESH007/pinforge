/* Start-up code for the STM32F411RE (NUCLEO-F411RE): copies .data, clears .bss, turns the FPU on (CPACR CP10 / CP11 full access, what
   CMSIS SystemInit() does when __FPU_PRESENT and __FPU_USED are 1: without it the first floating-point instruction is a UsageFault), calls main.
   The vector table has every exception and interrupt of the STM32F411xE (86 lines) with the handler names of ST's startup_stm32f411xe.s; a
   handler the program does not define falls into Default_Handler. The chip starts on its 16 MHz HSI. */
extern unsigned _etext, _sdata, _edata, _sbss, _ebss, _estack;
int main(void);
void Default_Handler(void) { for (;;); }
void Reset_Handler(void) {
    unsigned *s = &_etext, *d = &_sdata;
    while (d < &_edata) *d++ = *s++;
    for (d = &_sbss; d < &_ebss;) *d++ = 0;
    *(volatile unsigned *)0xE000ED88 |= 0xFu << 20;
    __asm volatile("dsb\n isb" ::: "memory");
    main();
    for (;;);
}
#define W(n) void n(void) __attribute__((weak, alias("Default_Handler")))
W(NMI_Handler); W(HardFault_Handler); W(MemManage_Handler); W(BusFault_Handler); W(UsageFault_Handler); W(SVC_Handler); W(DebugMon_Handler);
W(PendSV_Handler); W(SysTick_Handler);
W(WWDG_IRQHandler); W(PVD_IRQHandler); W(TAMP_STAMP_IRQHandler); W(RTC_WKUP_IRQHandler); W(FLASH_IRQHandler); W(RCC_IRQHandler); W(EXTI0_IRQHandler);
W(EXTI1_IRQHandler); W(EXTI2_IRQHandler); W(EXTI3_IRQHandler); W(EXTI4_IRQHandler); W(DMA1_Stream0_IRQHandler); W(DMA1_Stream1_IRQHandler);
W(DMA1_Stream2_IRQHandler); W(DMA1_Stream3_IRQHandler); W(DMA1_Stream4_IRQHandler); W(DMA1_Stream5_IRQHandler); W(DMA1_Stream6_IRQHandler);
W(ADC_IRQHandler); W(EXTI9_5_IRQHandler); W(TIM1_BRK_TIM9_IRQHandler); W(TIM1_UP_TIM10_IRQHandler); W(TIM1_TRG_COM_TIM11_IRQHandler);
W(TIM1_CC_IRQHandler); W(TIM2_IRQHandler); W(TIM3_IRQHandler); W(TIM4_IRQHandler); W(I2C1_EV_IRQHandler); W(I2C1_ER_IRQHandler);
W(I2C2_EV_IRQHandler); W(I2C2_ER_IRQHandler); W(SPI1_IRQHandler); W(SPI2_IRQHandler); W(USART1_IRQHandler); W(USART2_IRQHandler);
W(EXTI15_10_IRQHandler); W(RTC_Alarm_IRQHandler); W(OTG_FS_WKUP_IRQHandler); W(DMA1_Stream7_IRQHandler); W(SDIO_IRQHandler); W(TIM5_IRQHandler);
W(SPI3_IRQHandler); W(DMA2_Stream0_IRQHandler); W(DMA2_Stream1_IRQHandler); W(DMA2_Stream2_IRQHandler); W(DMA2_Stream3_IRQHandler);
W(DMA2_Stream4_IRQHandler); W(OTG_FS_IRQHandler); W(DMA2_Stream5_IRQHandler); W(DMA2_Stream6_IRQHandler); W(DMA2_Stream7_IRQHandler);
W(USART6_IRQHandler); W(I2C3_EV_IRQHandler); W(I2C3_ER_IRQHandler); W(FPU_IRQHandler); W(SPI4_IRQHandler); W(SPI5_IRQHandler);
__attribute__((section(".isr_vector"), used)) void (*const vectors[102])(void) = {
    (void (*)(void))&_estack, Reset_Handler, NMI_Handler, HardFault_Handler, MemManage_Handler, BusFault_Handler, UsageFault_Handler, 0, 0, 0, 0,
    SVC_Handler, DebugMon_Handler, 0, PendSV_Handler, SysTick_Handler,
    WWDG_IRQHandler, PVD_IRQHandler, TAMP_STAMP_IRQHandler, RTC_WKUP_IRQHandler, FLASH_IRQHandler, RCC_IRQHandler, EXTI0_IRQHandler, EXTI1_IRQHandler,
    EXTI2_IRQHandler, EXTI3_IRQHandler, EXTI4_IRQHandler, DMA1_Stream0_IRQHandler, DMA1_Stream1_IRQHandler, DMA1_Stream2_IRQHandler,
    DMA1_Stream3_IRQHandler, DMA1_Stream4_IRQHandler, DMA1_Stream5_IRQHandler, DMA1_Stream6_IRQHandler, ADC_IRQHandler, 0, 0, 0, 0,
    EXTI9_5_IRQHandler, TIM1_BRK_TIM9_IRQHandler, TIM1_UP_TIM10_IRQHandler, TIM1_TRG_COM_TIM11_IRQHandler, TIM1_CC_IRQHandler, TIM2_IRQHandler,
    TIM3_IRQHandler, TIM4_IRQHandler, I2C1_EV_IRQHandler, I2C1_ER_IRQHandler, I2C2_EV_IRQHandler, I2C2_ER_IRQHandler, SPI1_IRQHandler,
    SPI2_IRQHandler, USART1_IRQHandler, USART2_IRQHandler, 0, EXTI15_10_IRQHandler, RTC_Alarm_IRQHandler, OTG_FS_WKUP_IRQHandler, 0, 0, 0, 0,
    DMA1_Stream7_IRQHandler, 0, SDIO_IRQHandler, TIM5_IRQHandler, SPI3_IRQHandler, 0, 0, 0, 0, DMA2_Stream0_IRQHandler, DMA2_Stream1_IRQHandler,
    DMA2_Stream2_IRQHandler, DMA2_Stream3_IRQHandler, DMA2_Stream4_IRQHandler, 0, 0, 0, 0, 0, 0, OTG_FS_IRQHandler, DMA2_Stream5_IRQHandler,
    DMA2_Stream6_IRQHandler, DMA2_Stream7_IRQHandler, USART6_IRQHandler, I2C3_EV_IRQHandler, I2C3_ER_IRQHandler, 0, 0, 0, 0, 0, 0, 0, FPU_IRQHandler,
    0, 0, SPI4_IRQHandler, SPI5_IRQHandler };
void *memcpy(void *d, const void *s, unsigned n) { char *a = d; const char *b = s; while (n--) *a++ = *b++; return d; }
void *memset(void *d, int c, unsigned n) { char *a = d; while (n--) *a++ = (char)c; return d; }
