/* every register block of the STM32F103xB, for the coverage map: compiled with -g only to read the struct layouts back from the debug info */
#include "stm32f103xb.h"
#define V(t) t v_##t;
V(ADC_TypeDef) V(ADC_Common_TypeDef) V(AFIO_TypeDef) V(BKP_TypeDef) V(CAN_TypeDef) V(CRC_TypeDef) V(DBGMCU_TypeDef) V(DMA_Channel_TypeDef) V(DMA_TypeDef)
V(EXTI_TypeDef) V(FLASH_TypeDef) V(OB_TypeDef) V(GPIO_TypeDef) V(I2C_TypeDef) V(IWDG_TypeDef) V(PWR_TypeDef) V(RCC_TypeDef) V(RTC_TypeDef) V(SPI_TypeDef)
V(TIM_TypeDef) V(USART_TypeDef) V(USB_TypeDef) V(WWDG_TypeDef) V(NVIC_Type) V(SCB_Type) V(SysTick_Type) V(SCnSCB_Type)
