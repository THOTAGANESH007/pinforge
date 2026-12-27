# LPC1768 board checklist

Tick an item only after its board run matched the simulator, or after the simulator was corrected to match the board. (Rule: when the board
and the simulator disagree, the board is right.)

**Board run of 25 Dec 2026** (the user's LPC1768 board, `board10.txt`, the whole run up to END): about 340 of 420 lines matched at once. The simulator
was then corrected (SSP, watchdog, PLL lock bit, GPDMA, UART, SPI0, core ID registers, RSID, IRCTRIM) and 39 lines still differ. Of those:
- **This board, not the chip:** the RTC crystal does not run (A2-A19, H27); P2.0-P2.13 and P1.28 have LEDs / buttons on them (G1, G4, G7-G13, C0);
  the H28 line arrived garbled during the restart (its value, 0x5A5A1234, matches). To check these, use a board with a running 32.768 kHz crystal and
  free pins (or change `VP_PIN` at the top of `hw_validate.c`).
- **The chip varies from run to run:** right after PLL0 locks, PLOCK sometimes reads 0 for a moment (Q lines: every time, about 21 us after lock, for
  13 us; P3-P5, P10, P14: not every time). The model has the dip of the Q lines.
**Second run and part 2 (26 Dec 2026):** the same board ran the first firmware again (`board11.txt`: only 16 of 420 lines changed, all of them
PLL timing, RTC, ADC open pin and one UART flag race) and the new `hw_validate2.c` (`board2_1.txt`, lines M). Part 2 showed: every read of an APB
register waits for that peripheral's clock (16 reads take 168 / 232 / 392 cycles at PCLK = CCLK / 2 / 4, against 19 for RAM; now modelled for
all peripherals, T.busRd in lpc1768.js); the watchdog's 6-count start delay comes only after a reset or a clock change; WDTOF survives
NVIC_SystemReset (lesson 13.4 is right); an idle UART starts on the next edge of its bit clock (THRE reads 0 right after a write); the UART's
TX DMA request without FCR bit 3 is only "FIFO empty", with it "FIFO not full", and the GPDMA reads 16 bytes ahead of a peripheral, which is
what SrcAddr shows; a DACCNTVAL write restarts the DAC counter; the RIT period is exact; PLOCK dropped after lock in 5 of 10 starts.
- **Still open (not explained yet):** D57 / D60 (UART TX DMA in DMA mode moves 32 bytes), D72 / D75 bit 11, F1 (THRE right after the first write),
  F4 / F5 and E14 / E15 / E17 / D52 / J3 (timing), J16 (no mode fault with P0.16 pulled down on this board).

Earlier rounds (27-29 Nov 2026) ran older versions of some groups (R, U, T, P, Q, G, W, X, V, Y). The firmware has changed since, so they are
run again too.

## How to read this list

The chip comes first. If every register and peripheral behaves as on the real LPC1768, every program and every part wired to it behaves the same
too, including programs nobody has written yet. So the main measure is section 1 (the chip, register by register) and section 5 (each part
against its own data sheet). The examples in section 2 are only a last smoke test: passing them proves little on its own.

## 1. The chip: board-check firmware (one run covers all of these)

Flash `hw_validate.hex`, open a terminal at 9600 baud on UART0, save everything up to `END` as `board.txt`, then run
`node tests/hw-validation/compare.js board.txt`. Line meanings are in `README.md`.

- [x] R1-R14 (R7 / R9 are what the boot ROM and the reset button leave: reported): state the boot ROM leaves behind (PCONP, FLASHCFG, PLL, PCLKSEL, RSID), NVIC priority bits
- [x] U1-U5: UART0 reset values, LSR / IIR
- [x] T1-T5: timer periods, prescaler, PCLK divider
- [x] P1-P14, Q11-Q46 (lock about 45 us, the PLOCK dip modelled; P3-P5, P10, P14 vary on the chip): PLL0 status bits, lock time, connect behaviour, PLOCK edges
- [ ] G1-G13 (G2, G3, G5, G6 match; P2.7 and most of port 2 are wired to LEDs / buttons on this board): GPIO floating levels, pulls, FIOSET / FIOMASK / FIOCLR, read-after-write delay
- [x] W1-W13, X11-X46, V11-V46, Y1-Y4: PWM1 shadow registers, LER, first edges
- [x] S1-S34, Z1-Z10 (corrected: SSEL high for half a bit between CPHA = 0 words, start on a half-bit tick 7 PCLK after the DR write, SSP register reads 5 PCLK slower, an empty RX FIFO reads the old slot, MS writable while SSE = 1): SSP0 (SPI) reset values, loopback, overrun, interrupts, SSEL timing
- [ ] C0-C11 (C1-C10 match; P1.28 is driven on this board, so C11 needs a board where it is free): timer capture and counter mode (C0 = 21 means pins P1.26-P1.28 are free)
- [ ] A0-A19 (the RTC crystal does not run on this board): RTC (needs the 32.768 kHz crystal), incl. A19 from NXP's alarm example
- [x] H1-H14 (corrected: starts 6 counts after the feed, an interrupt-mode time-out clears WDEN and stops it): watchdog in interrupt mode
- [x] H20-H28 (corrected: the watchdog reset clears WDTOF; H27 needs the RTC crystal): a real watchdog reset (the board restarts by itself and prints these lines and END)
- [ ] D1-D99, E1-E17 (most corrected: register read-backs, addresses after a transfer, UART requests without FCR bit 3, request bits in DMACSoftBReq / SoftSReq, unit timing; open: D52, D57, D60, D72 / D75 bit 11, E14, E15, E17): GPDMA, DAC, the ADC and UART2 as DMA request sources
- [x] D90: DAC byte / halfword writes (question from NXP's DAC example)
- [ ] F1-F5 (corrected: FIFOs off still buffer 16 bytes; open: F1, F4 / F5 timing): UART2 with its FIFOs off (FCR bit 0 = 0; the simulator now warns)
- [x] K1-K4 (reported: an open pin reads 1600-2000): ADC input AD0.0 (P0.23) with pull-up / pull-down / no pull (note what is wired to P0.23 on the board)
- [x] B1-B34 (corrected: ID_MMFR0 / ID_MMFR2 / ID_ISAR4, RSID bit 4 after NVIC_SystemReset): the Cortex-M3 core: ID registers, FAULTMASK, faults (CFSR / BFAR), STIR, Sleep and Deep-sleep (PCON flags, PLL off), NVIC_SystemReset
- [ ] J1-J16 (corrected: SPI0 timing, a write while SPIF is set is a collision; open: J3, J16): RIT (period, RIMASK, RITENCLR) and the legacy SPI0 (timing, SPIF / WCOL / ROVR / MODF; nothing wired to P0.15-P0.18)
- [x] L1-L21 (corrected: MCR bits 3:2 read 0, FIFOLVL shows 16): UART1 modem registers, loopback, FIFOLVL, auto-CTS / auto-RTS, RS-485 address modes and direction control (nothing wired to P0.20 / P0.22)
- [x] N1-N8 (IRCTRIM = 0x97 on this chip): CAN sleep / wake flags, IRCTRIM (read only), USBIntSt, CLKOUTCFG, I2CPADCFG, I2DATA_BUFFER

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

## Part 3: code timing and 100 MHz (hw_validate3.c, 27 Dec 2026)
- `node tests/hw-validation/run-sim.js hw_validate3.c` writes hw_validate3.bin/.hex and expected_sim3.txt (125 lines, N100-N802).
- Same flashing and terminal as before (9600 8N1, nothing wired). The firmware switches to 100 MHz half way; UART0 stays at 9600.
- What it asks: flash wait states (FLASHTIM 0-5 at 4 MHz, 4-5 at 100 MHz) for straight code, 32-bit code, loops, flash data loads and
  branches; the same code from SRAM; back-to-back loads / stores / LDM / STM (the model costs 2 cycles a load; part 2 suggests N + 1);
  interrupt latency at each flash setting; APB reads at 100 MHz; GPDMA memory to memory at 4 and 100 MHz; PLL0 lock with M = 50.
- Before the board run the model has no flash wait-state timing at all (every N1sb setting gives the same count).
- Board runs: board3_1.txt and board3_2.txt (the same firmware twice: only N501-N503 and the PLL lock times differ between runs).
  Before: 67 lines differed. After the changes below: 21 (board3_1) / 18 (board3_2), all within about 6 %.

## Part 4: checks of the part 3 rules and plain C (hw_validate4.c, 27 Dec 2026)
- Lines N901-N952, the same 9600 terminal; no watchdog. Board run: board4_1.txt. 15 lines differed before the part 4 changes, 5 after
  (N903 / N907 code in RAM, N931 calls from flash at FLASHTIM 3: 8-9 % slower on the board; N942 / N947 within 2 %).
- WARNING found on the way: part 2 (hw_validate2.c) left WDMOD.WDTOF set. While WDTOF is set the boot ROM ignores P2.10, so Flash Magic
  "Failed to autobaud - step 1" on every later attempt, even with ISP + RESET. Fix on the board: hold ISP while plugging in USB (power-on
  clears WDTOF before the program runs). hw_validate.c and hw_validate2.c now clear WDTOF after END. Lesson lpc1768-13-4 says so.

## What changed in the model from parts 3 and 4 (core: all three boards; flash: per chip)
- Core (src/core/cortex-m.js): taken branch 2 cycles (1 + P, P = 1), 3 when the target is a 32-bit instruction mid-word outside flash;
  CBZ / CBNZ taken 3; BX 3; BL 2; POP {PC} / LDM with PC 1 + N + 3; load into PC + 3.
  Loads read in their last cycle. Neighbouring single loads pipeline (1 cycle) to fast memory on the same side (PPB or not); a load after
  a store, or using a base the previous load wrote, 2; a load from the word just stored 3 (write buffer); stores 1, 2 with a register offset,
  to flash / peripherals, or right after a load from the other side; LDM / STM 1 + N (+1 when popping what was just pushed); MLA / MLS 2 on
  the M3; UDIV / SDIV 4 + 1 per 4 bits of quotient length (2 when the divisor is 0 or larger). Code running from RAM: every other store or
  single-cycle load to that RAM + 1.
- Flash timing (T.flashTiming in the core): LPC1768 16-byte lines, FLASHTIM + 1 clocks a read, one read at a time, 8 lines kept, next line
  read 2 cycles before it is needed; loads from flash 2 or until the line arrives; exception entry reads the vector then the handler line;
  DMA reads FLASHTIM + 2 per new line. STM32F103 (8-byte lines, 2 kept with PRFTBE) and STM32F411 (16-byte lines, ART cache 64 + 8 with
  ICEN / DCEN, prefetch with PRFTEN) use the same model from their reference manuals, NOT yet checked on boards.
- GPDMA: burst overhead 1 per 4 transfers (was 2 + n/8). APB reads: PCLK/8 costs 38 extra (measured at 100 MHz).
- Phase-dependent lines that flipped (not model errors): test 1 W13 (the PWM pin level frozen by TCR = 2) and L8 (FIFOLVL a cycle before
  the first byte leaves the FIFO).

## Part 5: the last LPC1768 run (hw_validate5.c, 27 Dec 2026)
- Lines N2001-N2206: ADC (software start, CLKDIV, burst, overrun, hardware start from MAT0.1 rising / falling, MAT0.3, MAT1.0, MAT1.1),
  DAC P0.26 -> AD0.0 P0.23 with one optional wire, I2C2 START / address / STOP with nobody there, Timer0 at PCLK 100 MHz with MR0 = 0 / 1.
- Board run: board5_1.txt (the wire was not connected: N2019 = 0, the ADC lines read the open pin). After the changes: board and simulator agree.
- Model changes: ADC hardware start implemented (START 010-111, EDGE; was "not modelled"); a single ADC conversion takes 8 PCLK more than a
  burst one; Timer MR0 = 0 with reset on MR0 holds TC at 0 and never matches; I2C START one bit period, STOP two.
- The fastest square wave from a timer at CCLK 100 MHz is 25 MHz (PCLK = CCLK, MR0 = 1); MR0 = 0 stops the timer (board N2101-N2103).
- LPC1768 board validation is finished. Not checkable with this board: the RTC (its 32 kHz crystal does not run), CAN (needs a second node;
  CAN is not simulated either), the ADC against a known voltage (the wire was not connected).

## Part 6: GPIO pulls and interrupts, EINT, SSP1, I2C1, UART3, MPU, no wires (hw_validate6.c, 27 Dec 2026)
- Every signal comes from the chip itself: a pin's own pull-up / pull-down switched by PINMODE, SSP1 in loop-back, UART3 RXD held by its pull.
- Board run: board6_1.txt. On that board something outside the chip holds P0.15, P0.16, P2.11 and P2.12 high (G1, E1-E14); the runner
  (run-sim.js) and tests/t_lpc_board6.js give the simulated pins the same loads.
- Model changes:
  - GPIO interrupts and EINT see the pin level with its own pull resistor, and an output pin too (E9: an output set high sets IO0IntStatR;
    E15-E17: a pull-down holds EINT3 low in level mode). Edges are looked for after FIO writes and PINSEL / PINMODE writes.
  - UART RXD is also read from the pin: a falling edge starts a frame sampled mid-bit; all zeros with a low stop bit is a break
    (LSR BI + FE, one 0x00 in the FIFO), then the receiver waits for the line to go high (U4, U5).
- tests/t_lpc_board6.js: 49 lines match. Known, small: S2 / S8 (the first SSP frame at CPSR 2 starts about 20 cycles later on the
  board, as Z1 / Z2 of the first run), U1 (the phase of the UART bit clock when a byte is written: up to one bit). Board-specific: S14
  (a part on that board drives MISO1, P0.8).
