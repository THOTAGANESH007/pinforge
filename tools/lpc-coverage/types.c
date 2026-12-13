/* every register block of the LPC1768, for the coverage map: compiled with -g only to read the struct layouts back from the debug info */
#include "LPC17xx.h"
#define V(t) t v_##t;
V(LPC_SC_TypeDef) V(LPC_PINCON_TypeDef) V(LPC_GPIO_TypeDef) V(LPC_GPIOINT_TypeDef) V(LPC_TIM_TypeDef) V(LPC_PWM_TypeDef) V(LPC_UART_TypeDef)
V(LPC_UART0_TypeDef) V(LPC_UART1_TypeDef) V(LPC_SPI_TypeDef) V(LPC_SSP_TypeDef) V(LPC_I2C_TypeDef) V(LPC_I2S_TypeDef) V(LPC_RIT_TypeDef) V(LPC_RTC_TypeDef)
V(LPC_WDT_TypeDef) V(LPC_ADC_TypeDef) V(LPC_DAC_TypeDef) V(LPC_MCPWM_TypeDef) V(LPC_QEI_TypeDef) V(LPC_CANAF_TypeDef) V(LPC_CANCR_TypeDef) V(LPC_CAN_TypeDef)
V(LPC_GPDMA_TypeDef) V(LPC_GPDMACH_TypeDef) V(LPC_USB_TypeDef) V(LPC_EMAC_TypeDef) V(NVIC_Type) V(SCB_Type) V(SysTick_Type)
