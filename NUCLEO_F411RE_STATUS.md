# NUCLEO-F411RE in PinForge: status and real-board checklist

Status as of 24 Dec 2026. The board is the third one in the simulator's board list, with eight examples on the Community page.

## What is simulated

- **Core:** Cortex-M4F. All ARMv7E-M DSP instructions and the FPv4-SP floating-point unit (S0-S31, FPSCR, exact IEEE rounding,
  lazy stacking of the FPU registers in interrupts). Checked on 23,000 random instructions against another emulator (Unicorn).
- **Chip (STM32F411RE, RM0383):** clocks (HSI, HSE bypass from the ST-LINK, PLL up to 100 MHz, regulator scale, flash wait states),
  GPIO with alternate functions, SYSCFG + EXTI, USART1 / 2 / 6, TIM1-5 and TIM9-11 (TIM2 / TIM5 32-bit), SPI1-5, I2C1-3, ADC1
  (temperature sensor, VREFINT), DMA1 / DMA2, RTC with alarms and wake-up, watchdogs, flash erase / program, CRC, factory calibration
  values, unique ID.
- **Board (MB1136):** drawn at real size from photos. Morpho and Arduino headers, B1 USER (PC13), B2 RESET, LD2 (PA5), LD3 power,
  LD1 ST-LINK. USART2 goes to the Serial Monitor at 115200. Solder bridges as shipped: PA2 / PA3, PC14 / PC15 and PH0 / PH1 are not
  on the headers.
- **Tools:** compile target `stm32f411` (hard-float), the debugger (float variables, FPU registers, floating-point disassembly).

## Not simulated yet

USB OTG FS, SDIO, I2S, DWT / ITM trace. (Added 25 Dec 2026: the MPU, I2C and SPI slave mode between peripherals of the chip, tested with ST's own OneBoard examples.)

## Real-board checklist

How to test: the eight programs, built exactly as the simulator runs them, are in `real-board/nucleo-f411re/` (`<example>.bin`;
`node tools/export-bins.js` writes them again after the examples change). Plug the board in, copy a `.bin` onto the NUCLEO drive
that appears, then open the board's serial port at **115200** (any serial terminal). Run the same example in the simulator and
compare. Write down every difference.

| # | Example | On the real board, check | The simulator shows |
|---|---------|--------------------------|---------------------|
| 1 | nuc_start | LD2 blinks once a second. Each B1 press adds one to the count. "uptime" prints every 2 s | The same |
| 2 | nuc_button_irq | One count per press, even with a quick press. LD2 toggles on each press | The same |
| 3 | nuc_pwm_fade | LD2 fades up and down smoothly. One "breath" message every 2 s | The same |
| 4 | nuc_pot | (10k pot: ends on 3V3 and GND, middle on A0.) Reading goes from 0 to 4095 as you turn the knob; LD2 lights past half way | 0-4095, steady |
| 5 | nuc_temp | Write down your chip's TS_CAL1, TS_CAL2 and VREFINT_CAL (first line). Temperature about room temperature + 5 to 10 C. VDDA about 3.30 V | 959 / 1207 / 1501, 25 C (slider), 3.30 V |
| 6 | nuc_fpu | The two sums should match the simulator exactly. Write down both cycle counts | 118.454865 in 12,833 cycles; 118.454903 in 532,448 cycles |
| 7 | nuc_100mhz | Write down both times. LD2 blinks 5 times a second after the switch. Text stays readable | 1,754 ms at 16 MHz, 280 ms at 100 MHz |
| 8 | nuc_oled | (SSD1306 OLED: GND to GND, VCC to 5V, SCL to D15, SDA to D14.) The text, the uptime counting, and the B1 count | The same |

**Send back:** the numbers from rows 5, 6 and 7, and anything that looks or behaves differently. Row 5 is expected to differ
(every chip has its own calibration values). Rows 6 and 7 tell how close the simulator's timing is to the real chip.
