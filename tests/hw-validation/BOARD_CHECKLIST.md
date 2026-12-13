# LPC1768 board checklist

Everything below is still to be checked on a real LPC1768 board. Nothing is ticked yet: the board is not available, so every item stays
unticked until it has been run on the board with the current firmware. Tick an item only after its board run matched the simulator, or after
the simulator was corrected to match the board. (Rule: when the board and the simulator disagree, the board is right.)

Earlier rounds (27-29 Nov 2026) ran older versions of some groups (R, U, T, P, Q, G, W, X, V, Y). The firmware has changed since, so they are
run again too.

## How to read this list

The chip comes first. If every register and peripheral behaves as on the real LPC1768, every program and every part wired to it behaves the same
too, including programs nobody has written yet. So the main measure is section 1 (the chip, register by register) and section 5 (each part
against its own data sheet). The examples in section 2 are only a last smoke test: passing them proves little on its own.

## 1. The chip: board-check firmware (one run covers all of these)

Flash `hw_validate.hex`, open a terminal at 9600 baud on UART0, save everything up to `END` as `board.txt`, then run
`node tests/hw-validation/compare.js board.txt`. Line meanings are in `README.md`.

- [ ] R1-R14: state the boot ROM leaves behind (PCONP, FLASHCFG, PLL, PCLKSEL, RSID), NVIC priority bits
- [ ] U1-U5: UART0 reset values, LSR / IIR
- [ ] T1-T5: timer periods, prescaler, PCLK divider
- [ ] P1-P14, Q11-Q46: PLL0 status bits, lock time, connect behaviour, PLOCK edges
- [ ] G1-G13: GPIO floating levels, pulls, FIOSET / FIOMASK / FIOCLR, read-after-write delay
- [ ] W1-W13, X11-X46, V11-V46, Y1-Y4: PWM1 shadow registers, LER, first edges
- [ ] S1-S34, Z1-Z10: SSP0 (SPI) reset values, loopback, overrun, interrupts, SSEL timing
- [ ] C0-C11: timer capture and counter mode (C0 = 21 means pins P1.26-P1.28 are free)
- [ ] A0-A19: RTC (needs the 32.768 kHz crystal), incl. A19 from NXP's alarm example
- [ ] H1-H14: watchdog in interrupt mode
- [ ] H20-H28: a real watchdog reset (the board restarts by itself and prints these lines and END)
- [ ] D1-D99, E1-E17: GPDMA, DAC, the ADC and UART2 as DMA request sources
- [ ] D90: DAC byte / halfword writes (question from NXP's DAC example)
- [ ] F1-F5: UART2 with its FIFOs off (FCR bit 0 = 0; the simulator now warns)
- [ ] K1-K4: ADC input AD0.0 (P0.23) with pull-up / pull-down / no pull (note what is wired to P0.23 on the board)
- [ ] B1-B34: the Cortex-M3 core: ID registers, FAULTMASK, faults (CFSR / BFAR), STIR, Sleep and Deep-sleep (PCON flags, PLL off), NVIC_SystemReset
- [ ] J1-J16: RIT (period, RIMASK, RITENCLR) and the legacy SPI0 (timing, SPIF / WCOL / ROVR / MODF; nothing wired to P0.15-P0.18)
- [ ] L1-L21: UART1 modem registers, loopback, FIFOLVL, auto-CTS / auto-RTS, RS-485 address modes and direction control (nothing wired to P0.20 / P0.22)
- [ ] N1-N8: CAN sleep / wake flags, IRCTRIM (read only), USBIntSt, CLKOUTCFG, I2CPADCFG, I2DATA_BUFFER

## 2. The 29 LPC1768 examples (last: a smoke test only)

Build each in the simulator, flash it, wire the same parts as its circuit, and compare what it does with the simulator.

- [ ] lpc_start: blink + button + UART0
- [ ] lpc_irq: Timer0 + GPIO interrupt + UART0
- [ ] lpc_rtc: date and time every second, midnight alarm
- [ ] lpc_wdt: button hangs the program, the watchdog resets it (reset cause + boot count)
- [ ] lpc_pll100: 100 MHz, SysTick blink, UART0 115200
- [ ] lpc_adc: potentiometer on P1.31
- [ ] lpc_i2c_eeprom: AT24C32 boot counter on I2C2
- [ ] lpc_knight: LED bar on P2.0-P2.9
- [ ] lpc_hcsr04: HC-SR04, Timer0 stopwatch
- [ ] lpc_hcsr04_capture: HC-SR04, Timer0 capture
- [ ] lpc_dht11: DHT11 on P2.0
- [ ] lpc_ldr_ntc: LDR + NTC modules on the ADC
- [ ] lpc_scope: timer interrupts and UART0 on a scope / logic analyser
- [ ] lpc_servo: servo on PWM1.1
- [ ] lpc_buzzer: scale on MAT2.0
- [ ] lpc_spi_595: 74HC595 with 8 LEDs
- [ ] lpc_spi_flash: W25Q32 erase / program / read
- [ ] lpc_spi_max7219: MAX7219 7-segment counter
- [ ] lpc_spi_mcp3008: MCP3008 with a pot and an LDR
- [ ] lpc_spi_sd: SD / SDHC card block write and read
- [ ] lpc_spi_tft: ST7735 TFT
- [ ] lpc_spi_matrix: 4 chained MAX7219 8x8 matrices
- [ ] lpc_dma_memcpy: memory to memory, fill, bus error
- [ ] lpc_dma_lli: linked list scatter / gather
- [ ] lpc_dma_uart: UART0 transmit and receive by DMA
- [ ] lpc_dma_adc: 64 ADC conversions by DMA
- [ ] lpc_dma_gpio: Timer0-paced DMA LED sweep
- [ ] lpc_dma_dac: 1 kHz sine from the DAC, read back by the ADC
- [ ] lpc_dma_tft: TFT fills streamed by DMA

## 3. "Wrong code fails like on a board" (added 12 Dec 2026 without a board)

- [ ] Button bounce: the debounced examples count one per press (lpc_start, lpc_irq), and a program without debounce counts more than one
- [ ] RAM at power-on is not all zeros (a board line for this is to be added before the round)
- [ ] RTC registers hold arbitrary values after the RTC loses power (A1, and lpc_wdt's boot count starts at 1)
- [ ] ADC reading with the pull-up left on is a little high with a pot (lpc_adc with its PINMODE line removed)
- [ ] Serial Monitor at the wrong baud rate shows garbage (the PC terminal at another rate shows the same)

## 4. Open questions from NXP's examples (`tools/nxp-check`)

- [ ] RTC alarm example: ILR |= 1 also clears the alarm flag (board line A19)

## 5. Parts against their real modules (only the modules you have)

For each module: a test program that goes through its data sheet (every command or register, timing, error cases), run on the board with the
real module and in the simulator with the model; the outputs must match. Not the example programs: those use only a few features.

- [ ] Inputs: pushbutton (bounce), potentiometer, keypad 4x4, slide switch
- [ ] Outputs: LED, RGB LED, LED bar, buzzer, servo
- [ ] Displays: LCD 16x2 (HD44780, 4-bit and 8-bit), LCD 16x2 with I2C backpack (PCF8574), 7-segment, 4-digit 7-segment, OLED SSD1306
- [ ] I2C: AT24Cxx EEPROM, MPU-6050, BMP280, BME280, DS3231, DS1307, BH1750
- [ ] Sensors: HC-SR04, DHT11, DHT22, PIR HC-SR501, LDR module, NTC module
- [ ] SPI: 74HC595, W25Q flash, MAX7219 (7-segment, 8x8, 4 chained), MCP3008, SD card, ST7735, ILI9341

