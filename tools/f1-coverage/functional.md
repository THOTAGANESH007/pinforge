## What the bits do (checked by hand against RM0008, tested in tests/t_bp.js)

The table above only shows that registers store and return the right bits. Below is what the model does with them, block by block.
"Tested" names the checks in `tests/t_bp.js` (firmware in `tests/fw/bp`). Everything here still has to be checked on a real Blue Pill:
see the BP lines in `tests/hw-validation/BOARD_CHECKLIST.md`.

### RCC (RM0008 chapter 7)
* Done: clock tree (HSI 8 MHz, HSE 8 MHz crystal, PLL from HSI/2 or HSE(/2) x2..x16, HPRE, PPRE1, PPRE2, ADCPRE; timers at 2 x PCLKx when
  the APB prescaler is not 1); start-up times from the data sheet (HSI 2 us, HSE 2 ms, PLL 200 us, LSI 85 us); the clock switch happens
  only once the new source is ready (SWS); PLLMUL / PLLSRC / PLLXTPRE / USBPRE locked while the PLL runs; HSION / HSEON / PLLON cannot be
  cleared while in use; HSEBYP only while the HSE is off (with the Blue Pill's crystal a bypassed HSE never becomes ready); ready flags
  and the RCC interrupt (CIR); CSR reset flags (power-on: PORRSTF + PINRSTF; SYSRESETREQ: SFTRSTF + PINRSTF; RMVF) and LSI; APB1RSTR /
  APB2RSTR reset the peripheral; every modelled block ignores writes and reads 0 without its enable bit; warnings above 72 MHz (PLL),
  36 MHz (PCLK1) and 14 MHz (ADC clock). Tested: RCC lines.
* Not modelled: the clock security system (CSSON is stored; a crystal never fails in the simulator), MCO only reports its frequency
  (T.mcoHz) to the page. BDCR: see the backup domain below.

### GPIO (9.1-9.2)
* Done: CRL / CRH / ODR / BSRR / BRR (word, half-word and byte access), IDR per pin mode (analog 0, input = pin, push-pull = own
  level, open-drain = pin while released, alternate function = the peripheral's level), LCKR key sequence, ports A-E (D and E do not
  reach the Blue Pill's headers), pins still owned by JTAG / SWD after reset (PA13, PA14, PA15, PB3, PB4) ignore their GPIO setting
  until AFIO_MAPR.SWJ_CFG releases them. Tested: GPIO lines.
* Not modelled: output speed (MODE 01 / 10 / 11 only selects "output"), the undefined level of a floating input (reads 0).

### AFIO (9.3-9.4)
* Done: no AFIO clock = writes lost (reported), EVCR (SEV gives a pulse on the selected pin), MAPR remaps of USART1-3, I2C1, SPI1, TIM1-4,
  CAN (pins only), SWJ_CFG (write-only); MAPR2 reads 0 (no TIM9-14 / FSMC on this part). Tested: AFIO lines.
* Stored only: PD01_REMAP, the ADC external-trigger remap bits (they select TIM8 events, which this part does not have).

### EXTI (10.2-10.3)
* Done: lines 0-15 from the pin AFIO selects (output pins fire too; analog pins never), PR only with IMR, SWIER, event mode (EMR wakes
  WFE without PR), line 11 / 15 events as ADC triggers. The request to the NVIC is PR itself (figure 21): clearing IMR in the handler
  does not stop it, only clearing PR does (step 3, found by tools/bp-audit). Tested: EXTI lines.
* Line 17 (RTC alarm) is driven by the RTC; line 16 (PVD) never fires (the supply is a steady 3.3 V); line 18 (USB) has no USB.

### TIM1 / TIM2-TIM4 (chapters 14, 15)
* Done: PSC / ARR (ARPE) / CCRx (OCxPE) preloads; up, down and center-aligned counting; UDIS, URS, OPM, UG, CCxG, TG, COMG, BG; output
  compare modes 0-7, polarity, enable, forced levels on the pin; input capture (TI1S, ICxPSC, ICxF filter, CCxOF, reading CCRx clears
  CCxIF); slave modes (encoder 1-3, reset, gated, trigger, external clock 1 and 2 with ETR polarity / prescaler); ITR0-3 per Table 82 / 86;
  master modes (TRGO); TIM1 MOE / AOE / OSSR / OSSI, complementary outputs with dead time, RCR, CCPC. Edges are stamped with the cycle of
  their counter step. Tested: TIM lines.
* DMA: UDE / CCxDE / TDE requests (CCDS), DMA bursts through DCR / DMAR. Tested: TIM2 update pattern generator, the DMAR burst.
* Not modelled yet: the BKIN pin (only BG / software break); OCxCE (ETR clear);
  OCxFE (it only shortens the reaction to a trigger by a few clocks); CCxS = 11 (TRC as capture input); the ETR digital filter (ETF).

### ADC1 / ADC2 (chapter 11)
* Done: power-up (tSTAB), the two software starts (second ADON write; SWSTART only with EXTTRIG + EXTSEL = 111), external triggers,
  conversion time (SMPx + 12.5 ADC clocks), regular sequence / scan / continuous / discontinuous, injected sequence (JL, results in JDR1..
  in conversion order, offsets, signed results), triggered and auto injection, alignment, analog watchdog, calibration (83 ADC clocks,
  "too soon after ADON" reported), the sample-and-hold capacitor charging through the source resistance (data sheet equation 1), the
  temperature sensor and VREFINT (TSVREFE), an offset without calibration (estimate). Tested: ADC lines.
* DMA (ADC1 only, tested with a circular scan buffer). Not modelled: dual ADC modes (DUALMOD, reported).

### USART1-3 (chapter 27)
* Done before this step: transmit / receive timing, TXE / TC / RXNE / ORE / PE / FE, frame formats, the TX pin check. This step: CR2 /
  CR3 / GTPR store exactly their bits.
* Step 2 (14 Dec 2026): IDLE, mute mode (idle line / address mark), LIN break detection (LBD), CTS / RTS flow control, EIE, SBK,
  DMA (DMAT / DMAR). Tested: the USART lines of t_bp. Stored only (reported): IrDA, smartcard, half-duplex, the synchronous clock; NE never
  happens (no line noise in the simulator).

### I2C1 / I2C2 (chapter 26)
* Done before this step: master mode (see README). This step: CR1 / CR2 / OAR1 store exactly their bits.
* Step 3 (tools/bp-audit): TRISE in the SCL timing (26.3.3: the high count waits for SCL only after TRISE PCLK1 periods, so a rise time
  longer than TRISE lengthens every clock); notes for TRISE below max rise + 1, TRISE / CCR written with PE = 1, CR1 written while START /
  STOP / PEC is set; warnings for STOP set while a byte still waits in DR (TxE = 0) and for an ACK on the last received byte.
* DMA requests (DMAEN) reach DMA1; LAST is stored (the automatic NACK after the last DMA byte is not generated). Not modelled: slave mode,
  SMBus, PEC, 10-bit addressing (left for later, as on the LPC1768).

### SPI1 / SPI2 (chapter 25; no I2S on this part)
* Done: master mode with the NSS rules (SSM / SSI / SSOE, MODF), BR from PCLK2 / PCLK1, CPOL / CPHA, 8 / 16 bit, LSBFIRST, TXE / RXNE /
  OVR / BSY, receive-only master, hardware CRC (CRCNEXT, CRCERR), interrupts, DMA, pins via AFIO (SPI1 remap), the page's SPI bus.
  Slave mode through T.spiSlave. A note when BR / CPOL / CPHA / LSBFIRST change during a frame (25.5.1). Step 4: the page's SPI parts
  on SPI1 / SPI2 (pins follow the SPI1 remap; NSS driven by the chip with SSOE). Tested: SPI lines, e2e_bp_spi.

### DMA1 (chapter 13)
* Done: 7 channels, the request table (Table 78), priorities, mem-to-mem, circular, increments, data sizes (Table 79), HT / TC / TE flags
  and interrupts, writes to CNDTR / CPAR / CMAR refused while EN = 1. The 5 cycles per transfer are an estimate (board line).

### Flash interface (PM0075) and system memory
* Done: ACR (latency check), unlock keys, page / mass erase and half-word programming with their times (the CPU stalls), PGERR, EOP,
  interrupts; F_SIZE, the unique ID (an example value) and the factory option bytes. Not modelled: wait states slowing the CPU, option
  byte programming, read / write protection.

### PWR, backup domain, RTC (chapters 5, 6, 18)
* Done: DBP write protection, Sleep / Stop / Standby (wake-up sources, HSI after Stop, SBF / WUF, RAM lost in Standby), EWUP (WKUP pin),
  RCC_BDCR (LSE start-up, RTCSEL once, BDRST), BKP_DR1-10, RTCCR (calibration, CCO / alarm / second output on PC13), tamper, the RTC
  (configuration mode, RTOFF, RSF after resets, second / alarm / overflow interrupts, EXTI line 17, wake from Stop and Standby).
  Tested: the BKP / RTC / PWR lines. PVD: the supply never drops, so PVDO stays 0.

### IWDG / WWDG (chapters 19, 20)
* Done: the IWDG keys, PR / RLR with PVU / RVU, LSI forced on, the reset (IWDGRSTF), running in Stop / Standby; the WWDG counter, window,
  EWI, both resets (WWDGRSTF). The LSI is taken as exactly 40 kHz (real chips: 30-60 kHz; board line).

### CRC, DBGMCU
* Done: the CRC-32 unit; DBGMCU IDCODE reads 0 without a debugger (errata), CR stored.

### Not simulated (an access is reported once): USB, CAN.
