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
| 6 | nuc_fpu | The two sums should match the simulator exactly. Write down both cycle counts | 118.454865 in 11,627 cycles; 118.454903 in 531,257 cycles |
| 7 | nuc_100mhz | Write down both times. LD2 blinks 5 times a second after the switch. Text stays readable | 1,377 ms at 16 MHz, 220 ms at 100 MHz |
| 8 | nuc_oled | (SSD1306 OLED: GND to GND, VCC to 5V, SCL to D15, SDA to D14.) The text, the uptime counting, and the B1 count | The same |

**Send back:** the numbers from rows 5, 6 and 7, and anything that looks or behaves differently. Row 5 is expected to differ
(every chip has its own calibration values). Rows 6 and 7 tell how close the simulator's timing is to the real chip.

## Board runs (27 Dec 2026)

Two test programs ran on a real NUCLEO-F411RE (no wiring), and the same binaries ran in the simulator:

- `tests/hw-validation/nucleo_validate.c` (part 1). Covers identity and reset state, core and FPU timing at 16 MHz, exceptions, usage faults,
  bit-banding, CRC, GPIO, timers, ADC, USART and DMA, then 100 MHz with the flash accelerator (ART) off and on.
- `nucleo_validate2.c` (part 2). Covers where a loop sits in a flash line at 0, 3, 5 and 7 wait states with the prefetch and the caches
  off and on, single instructions and pairs, code in SRAM, lazy FP stacking and tail-chaining, the CRC reset, DMA sizes and FIFO,
  ADC prescalers and resolutions, and GPIO access speed.
- Board output: `board_f411_1.txt`, `board_f411_2.txt`.
- To rebuild a program and write its simulator output: `node tests/hw-validation/run-sim-f411.js [nucleo_validate2.c]`.
- To compare: `node tests/hw-validation/compare-f411.js board.txt expected.txt`.
- `tests/t_f411_board.js` (in run-all) checks both runs: 220 lines match the board and 17 are known differences (listed in the test).
  Before the fixes, 123 lines differed.

What the board showed, and the model now does:

- **Cortex-M4 timing**
  - UDIV costs one more cycle than on the M3 (n < d: 3). BX LR takes 2. There is no extra cycle for a POP right after a PUSH.
  - A 32-bit branch target at a halfword address costs 1 more, in flash too. In SRAM, a taken branch costs 1 more, or 2 onto a 32-bit
    instruction.
  - Loads and stores:
    - a load right after a store costs 3 in SRAM;
    - a store right after an SRAM load costs nothing more;
    - GPIO and the other AHB1 peripherals pipeline like SRAM, at 1 cycle each.
- **FPU**
  - VDIV and VSQRT run 14 cycles in their own unit while other instructions go on.
  - VMLA issues in 1 cycle and keeps the multiply-add unit busy 3.
  - A VMOV to a core register waits 1 cycle for the result just computed.
  - VLDR pipelines after a load.
- **Exceptions**
  - Entry takes 12 cycles; the return takes 7, including the BX.
  - Tail-chaining takes 6 cycles.
  - Stacking or unstacking the FP registers costs 17 cycles each way; lazy preservation costs 19.
- **Flash at 100 MHz (`T.flashTimingQ`)**
  - A line read takes LATENCY + 1 cycles, and there is one line buffer.
  - The fetch unit asks for the words 2 ahead, so a loop that reaches into the next line reads both lines on every pass.
  - The prefetch fills a separate buffer, and a demand read cancels it.
  - The I-cache keeps 64 lines and the D-cache 8.
  - Fitted on 54 loops: 45 are exact, 9 are off by 1 cycle a pass.
- **DMA2 memory-to-memory**: one item every 3 cycles, plus about 14 cycles at the start. A flash source adds about W x W / 5.15 cycles
  per new line at W = LATENCY + 1.
- **ADC**: EOC comes about 1.5 ADCCLK + 8 HCLK after the end of the conversion.
- **CRC**: the reset takes effect 3 cycles after the write. A data word written right after the reset is lost, so test part 1 read the
  CRC of 15 words instead of 16.

Still to do: the load-use stall after a pipelined GPIO load (G4), flash data reads at 7 WS (R2, R3), and the 1-cycle residues listed
in `tests/t_f411_board.js`.

## Board run, part 3: every peripheral, no wires (27 Dec 2026)

`tests/hw-validation/nucleo_validate3.c` checks every peripheral the simulator claims, without wires. The signals come from the chip:
- a pin's own pull-up or pull-down, switched by the program;
- a pin the program drives;
- a timer capturing its own output pin;
- a USART in single-wire half-duplex mode, hearing itself.

Groups: GPIO, EXTI and the NVIC, SPI1-5 as master, I2C1-3 as master on internal pull-ups, USART1 / USART6, the timers, the ADC, DMA,
DSP and FPU flags, MPU and faults, flash erase / program and errors, the RTC, Sleep / Stop / Standby, and both watchdogs. The chip resets
itself on purpose five times and carries on through the RTC backup registers.

Board output: `board_f411_3.txt`. At first 50 lines differed; now all agree, apart from chip notes. `tests/t_f411_board.js` checks all
three parts: 398 lines match.

What the board showed, and the model now does:
- **Bus**
  - 0x60000000-0xDFFFFFFF (no FSMC on the F411) is a bus error: a precise BusFault on a read, an imprecise one on a write, a HardFault
    when BusFault is off.
  - A reserved APB slot reads 0, with no fault.
- **Write buffer.** A store that clears a handler's own interrupt flag right before `bx lr` lands too late, so the handler runs twice.
  The board's RTC handlers that cleared EXTI->PR last ran twice.
- **GPIO**
  - IDR shows an output change one read later.
  - A pin that is not in analog mode is cut off from the ADC: it reads 20-300, not the pin level.
- **Timers**
  - The TIx input filter keeps using CCMRx bits 7:4 even when that channel is an output. So a capture of the timer's own PWM pin
    (OC1M = 6) is filtered like IC1F = 6, which is 25 cycles late.
  - A channel set as an input never drives its pin.
  - The first ETR edge after an SMCR write counts.
  - EGR.BG clears MOE even with BKE = 0.
  - A CEN write reaches the counter 7 cycles later.
- **SPI**
  - RXNE comes when the last bit is sampled, half a bit before the frame ends. The first frame starts 16 cycles after the DR write.
  - A master whose SCK is on no pin receives 0.
  - OVR clears on a DR read followed by an SR read, and that SR read still shows it.
  - MODF clears on an SR read followed by a CR1 write.
- **I2C**
  - The internal pull-ups make a working bus, in the page too.
  - SB comes 1 bit time after START; ADDR / AF come 8.5 bit times after the address.
- **USART**: a break in LIN mode also arrives as 0x00 with FE. In half-duplex mode the transmitter hears its own break.
- **Flash**
  - A write with PG = 0 sets PGSERR | PGPERR.
  - A wrong KEYR key is an imprecise bus error, and so is any key written after it.
- **RTC**
  - Reading SSR freezes TR and DR, and reading TR freezes DR, until DR is read.
  - RSF comes back 2 RTCCLK after it is cleared.
  - INITF comes about 4.5 RTCCLK after INIT.
  - The board's LSE started in 125 ms.
- **Low power**
  - The DWT counter stands still in Stop.
  - Waking from Standby sets WUF as well as SBF, and no RCC_CSR flag.
- **IWDG**: a PR / RLR write waits for the LSI. With the LSI off, PVU / RVU stay set until the watchdog is started.
- **SysTick CALIB** reads 0x40002904.

A version with six jumper wires (`nucleo_validate3w.c`, `run-sim-f411-3w.js`) is ready for a later run. It covers SPI and I2C slave
mode between two peripherals of the chip, and USART1 to USART6.
