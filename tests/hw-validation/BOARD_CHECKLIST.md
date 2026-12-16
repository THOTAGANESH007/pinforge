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
- [ ] Parts group 2 (added 16 Dec 2026): IR obstacle sensor (range against the trimmer, grey and black objects), EC11 encoder (phase order, bounce), YF-S201 (pulses per litre), DS18B20 (search, conversion times, parasite power), HX711 + load cell (pulse counts, power-down, noise), VS1838B + remote (NEC codes of the real remote), A4988 + NEMA 17 (start rate and top speed with a ramp at 12 V, the stall, Vref to current), RC522 + card / key tag (UIDs, access bits, NAK values, timer timeout), NEO-M8N (sentences and time to fix outdoors), HC-05 (data mode, AT mode answers, STATE, LED patterns)
- [ ] Data sheet check (added 16 Dec 2026): the makers' own code on real parts gives what the simulator gives: `tests/fw/bp/bp_hx711_avia.c` / `lpc/t_hx711_avia.c` (Avia's HX711 driver) and `bp_ds_dallas.c` / `lpc/t_ds_dallas.c` (Dallas 1-Wire kit: two probes found, temperatures, ALARM SEARCH). Also measure a YF-S201's pulses a second at 2, 6 and 12 L/min against the maker's table (16, 49.3, 90.2)


# Blue Pill (STM32F103C8T6) board checklist

Added 14 Dec 2026, all unticked: the Blue Pill model was rebuilt from RM0008 Rev 21 and the data sheet (DS5319), not yet from a board. There
is no single board-check firmware for the Blue Pill yet: the chip firmware of `tests/t_bp.js` (`tests/fw/bp/bp_*.c`, results in `res[]`, read
them with the ST-Link debugger) covers most lines below; a board-check firmware that prints them on USART1 is to be written for the round.
Values the model had to guess are marked (estimate). Same rule as above: when the board and the simulator disagree, the board is right.

## 6. The chip (Blue Pill)

- [ ] BP-R1: RCC reset values: CR = 0x....83 (HSICAL is factory data), CFGR = 0, AHBENR = 0x14, CSR = 0x0C000000 after power-on (PORRSTF + PINRSTF)
- [ ] BP-R2: start-up times: HSE about 2 ms, PLL lock (model 200 us: the data sheet gives only a maximum, estimate), HSI 2 us, LSI 85 us, LSE about 2.5 s
- [ ] BP-R3: LSI frequency (model exactly 40 kHz, data sheet 30-60 kHz): measure an IWDG time-out
- [ ] BP-R4: ready interrupts (CIR), "cannot stop a clock in use", PLLMUL locked while the PLL runs, MCO output on PA8
- [ ] BP-G1: GPIO: IDR in analog mode reads 0, open-drain reads the pin, LCKR sequence, byte / half-word writes to ODR / BSRR
- [ ] BP-G2: PB3, PB4, PA15 stay JTAG pins (with their pulls) until AFIO_MAPR.SWJ_CFG releases them; AFIO writes are lost without AFIOEN
- [ ] BP-X1: EXTI: an edge sets PR only while IMR is set; a handler that clears IMR but not PR is entered again (RM0008 figure 21)
- [ ] BP-X2: EXTI event mode wakes WFE without setting PR; SWIER reads back and clears with PR
- [ ] BP-T1: TIM2-4 PWM edges and periods, PSC taking effect only at the next update, one-pulse mode, centre-aligned counting
- [ ] BP-T2: input capture with filter and prescaler, encoder mode, gated / trigger / external clock slave modes
- [ ] BP-T3: TIM1: outputs need BDTR.MOE, dead time, break input, repetition counter
- [ ] BP-T4: an ADC external trigger from a timer CC event: is CCxE needed (open question)?
- [ ] BP-A1: ADC: tSTAB (1 us) after ADON, calibration time (83 ADC clocks), SWSTART starts only with EXTTRIG = 1 and EXTSEL = 111
- [ ] BP-A2: ADC reading without calibration (model offsets +13 / -9 LSB: estimate)
- [ ] BP-A3: ADC sample-and-hold with a high source resistance read too briefly (model 8 pF, 1 kOhm: data sheet values); temperature sensor 1.43 V at 25 C, VREFINT 1.20 V
- [ ] BP-A4: EOC also set at the end of an injected group (model; check against JEOC only)
- [ ] BP-U1: USART: TXE / TC timing, ORE, NE / FE / PE, IDLE, LIN break, CTS / RTS flow control
- [ ] BP-I1: I2C SCL period with TRISE = 9 and with TRISE = 2 on a slow (10k) pull-up (scope on PB10 / PB6): the model lengthens every clock only when the rise is longer than TRISE
- [ ] BP-I2: I2C: STOP set while the last byte still waits in DR (TxE = 0): is that byte sent or lost (open question; the model sends it and warns)?
- [ ] BP-I3: I2C: the last received byte ACKed, then STOP: what the bus does when the slave's next bit is 0 (open question; the model warns)
- [ ] BP-I4: I2C: START set while STOP is still pending (a second STOP?)
- [ ] BP-S1: SPI: SCK rates of BR 0-7, modes 0-3, DFF, LSBFIRST, OVR, CRC, MODF
- [ ] BP-S2: SPI NSS output (SSOE = 1): NSS low while SPE = 1, high only after SPE is cleared (not after every frame)
- [ ] BP-S3: SPI: BSY right after a DR write; BR changed during a frame (the model only notes it)
- [ ] BP-D1: DMA1: cycles per transfer (model 5 AHB cycles: estimate), priorities, circular mode, HT / TC / TE
- [ ] BP-F1: flash: half-word program 52.5 us, page erase 20 ms, mass erase 40 ms (data sheet typical values), PGERR, the system memory (UID, F_SIZE)
- [ ] BP-F2: 72 MHz with 0 flash wait states: what really happens (the model only warns; wait states are not simulated)
- [ ] BP-P1: Stop mode wake-up time (model 3.6 us / 5.4 us with the regulator in low-power mode), Standby wake-up by WKUP (PA0), RAM lost in Standby
- [ ] BP-P2: RTC: RSF after a reset, PRL / ALR read back (the model reads 0: write-only per RM0008), alarm on EXTI line 17, BKP registers kept over a reset
- [ ] BP-W1: IWDG and WWDG time-outs, WWDG early wake-up (EWI) and window reset; RCC_CSR reset flags after each
- [ ] BP-C1: core: SysTick CALIB = 0x2328, SysTick VAL = 0 after reset (PM0056), 4 priority bits, BASEPRI / PRIGROUP, WFI / WFE
- [ ] BP-C2: DBGMCU_IDCODE reads 0 without a debugger (errata ES096) and the real value with the ST-Link attached
- [ ] BP-M1: CRC unit result for a known word; USB and CAN registers (not simulated) do not hang the program

## 7. The Blue Pill examples (last: a smoke test only)

- [ ] hdr, blank, blink, button, systick, uart, adc, irq, exti, demo (start-up group)
- [ ] lcd_clock, keypad_lcd, seg7_count, seg4_count, knight_rider, switch_led, buzzer_melody, rgb_fade, servo_sweep
- [ ] oled_hello, oled_anim, i2c_scan, mpu6050_read, bme280_oled, ds3231_lcd_clock, eeprom_counter (I2C2)
- [ ] hcsr04_distance, dht11_read, pir_motion, analog_sensors, scope_demo, relay_module, motor_l298n, stepper_28byj48
- [ ] spi_595, spi_max7219, spi_mcp3008, spi_flash, spi_tft (SPI1) and spi_sd (SPI2)

## 8. Parts on the Blue Pill

- [ ] HC-SR501 PIR: OUT high is 3.3 V (its own regulator) with VCC = 5 V, so PB0 is safe
- [ ] MAX7219 on 5 V driven by 3.3 V logic (VIH is 3.5 V in its data sheet): does it work reliably?
- [ ] SPI parts on SPI1 / SPI2 at the examples' clock rates (74HC595 1 MHz, MAX7219 1 MHz, MCP3008 500 kHz, W25Q 2 MHz, SD 250 kHz / 2 MHz, ST7735 4 MHz)
- [ ] Parts group 2 on the Blue Pill (added 16 Dec 2026): the 10 examples `irobst_counter`, `ec11_encoder`, `flow_meter`, `ds18b20_temp`, `hx711_scale`, `ir_remote`, `stepper_a4988`, `rfid_rc522` (SPI1 at 1 MHz), `gps_neom8n` (USART2), `bt_hc05` (USART2, the module on 5 V)
- [ ] A4988 VDD on 3.3 V with 3.3 V STEP / DIR / EN (the model's note says 5 V VDD needs 3.5 V highs)
- [ ] RC522 with RST left unconnected: does the module start (the model treats a floating RST as not running)?
- [ ] HC-05 VCC on 3.3 V: does the real module run below its printed 3.6 V (the model says no)?
