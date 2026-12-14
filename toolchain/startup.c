/* Start-up code for the STM32F103 (Blue Pill): copies .data, clears .bss, calls main. The vector table has every exception and interrupt of the
   medium-density part with the handler names of ST's startup_stm32f103xb.s; a handler the program does not define falls into Default_Handler. */
extern unsigned _etext, _sdata, _edata, _sbss, _ebss, _estack;
int main(void);
void Default_Handler(void) { for (;;); }
void Reset_Handler(void) {
    unsigned *s = &_etext, *d = &_sdata;
    while (d < &_edata) *d++ = *s++;
    for (d = &_sbss; d < &_ebss;) *d++ = 0;
    main();
    for (;;);
}
#define W(n) void n(void) __attribute__((weak, alias("Default_Handler")))
W(NMI_Handler); W(HardFault_Handler); W(MemManage_Handler); W(BusFault_Handler); W(UsageFault_Handler); W(SVC_Handler); W(DebugMon_Handler);
W(PendSV_Handler); W(SysTick_Handler);
W(WWDG_IRQHandler); W(PVD_IRQHandler); W(TAMPER_IRQHandler); W(RTC_IRQHandler); W(FLASH_IRQHandler); W(RCC_IRQHandler);
W(EXTI0_IRQHandler); W(EXTI1_IRQHandler); W(EXTI2_IRQHandler); W(EXTI3_IRQHandler); W(EXTI4_IRQHandler);
W(DMA1_Channel1_IRQHandler); W(DMA1_Channel2_IRQHandler); W(DMA1_Channel3_IRQHandler); W(DMA1_Channel4_IRQHandler); W(DMA1_Channel5_IRQHandler);
W(DMA1_Channel6_IRQHandler); W(DMA1_Channel7_IRQHandler); W(ADC1_2_IRQHandler); W(USB_HP_CAN1_TX_IRQHandler); W(USB_LP_CAN1_RX0_IRQHandler);
W(CAN1_RX1_IRQHandler); W(CAN1_SCE_IRQHandler); W(EXTI9_5_IRQHandler); W(TIM1_BRK_IRQHandler); W(TIM1_UP_IRQHandler); W(TIM1_TRG_COM_IRQHandler);
W(TIM1_CC_IRQHandler); W(TIM2_IRQHandler); W(TIM3_IRQHandler); W(TIM4_IRQHandler); W(I2C1_EV_IRQHandler); W(I2C1_ER_IRQHandler); W(I2C2_EV_IRQHandler);
W(I2C2_ER_IRQHandler); W(SPI1_IRQHandler); W(SPI2_IRQHandler); W(USART1_IRQHandler); W(USART2_IRQHandler); W(USART3_IRQHandler);
W(EXTI15_10_IRQHandler); W(RTC_Alarm_IRQHandler); W(USBWakeUp_IRQHandler);
__attribute__((section(".isr_vector"), used)) void (*const vectors[59])(void) = {
    (void (*)(void))&_estack, Reset_Handler, NMI_Handler, HardFault_Handler, MemManage_Handler, BusFault_Handler, UsageFault_Handler, 0, 0, 0, 0,
    SVC_Handler, DebugMon_Handler, 0, PendSV_Handler, SysTick_Handler,
    WWDG_IRQHandler, PVD_IRQHandler, TAMPER_IRQHandler, RTC_IRQHandler, FLASH_IRQHandler, RCC_IRQHandler,
    EXTI0_IRQHandler, EXTI1_IRQHandler, EXTI2_IRQHandler, EXTI3_IRQHandler, EXTI4_IRQHandler,
    DMA1_Channel1_IRQHandler, DMA1_Channel2_IRQHandler, DMA1_Channel3_IRQHandler, DMA1_Channel4_IRQHandler, DMA1_Channel5_IRQHandler,
    DMA1_Channel6_IRQHandler, DMA1_Channel7_IRQHandler, ADC1_2_IRQHandler, USB_HP_CAN1_TX_IRQHandler, USB_LP_CAN1_RX0_IRQHandler,
    CAN1_RX1_IRQHandler, CAN1_SCE_IRQHandler, EXTI9_5_IRQHandler, TIM1_BRK_IRQHandler, TIM1_UP_IRQHandler, TIM1_TRG_COM_IRQHandler,
    TIM1_CC_IRQHandler, TIM2_IRQHandler, TIM3_IRQHandler, TIM4_IRQHandler, I2C1_EV_IRQHandler, I2C1_ER_IRQHandler, I2C2_EV_IRQHandler,
    I2C2_ER_IRQHandler, SPI1_IRQHandler, SPI2_IRQHandler, USART1_IRQHandler, USART2_IRQHandler, USART3_IRQHandler,
    EXTI15_10_IRQHandler, RTC_Alarm_IRQHandler, USBWakeUp_IRQHandler };
void *memcpy(void *d, const void *s, unsigned n) { char *a = d; const char *b = s; while (n--) *a++ = *b++; return d; }
void *memset(void *d, int c, unsigned n) { char *a = d; while (n--) *a++ = (char)c; return d; }
