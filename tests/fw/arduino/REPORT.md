# Ten sensors driven by their real Arduino libraries (27 Dec 2026)

Group 1, first ten sensors: DHT11, DHT22, HC-SR04, DS18B20, HX711, IR receiver, IR remote (NEC), RC522, MAX31865, MAX31856.

## How it was tested

- `tests/fw/arduino/` holds a small Arduino core for the Blue Pill (`Arduino.h`, `SPI.h`, `arduino_core.cpp`: 72 MHz from the crystal,
  pins PA0-PC15, millis / micros / delay / delayMicroseconds, pulseIn, attachInterrupt, SPI1) and ten open-source libraries copied
  **unmodified** from GitHub (`libs/SOURCES.txt` gives each repository and commit).
- `sketches/*.cpp` are small programs written the way each library's own examples use it. Each has a `MODE` switch that breaks it on
  purpose: wrong sensor type, wrong pin, wrong register value, wrong SPI mode, steps in the wrong order, reading too early or too often.
  `build_ard.sh` builds them (35 programs, kept in `tests/fw/out/ard_*`).
- `tests/e2e_sensor_libs.js` (80 checks, part of `tests/run-all.sh`) runs every program in the simulator with the part wired to the board, changes the part's settings while it
  runs (temperature, distance, weight, card, key presses), and compares what the library reports with what the library's own code and the
  part's data sheet say it must report.

The expected values come from three places: the library's code (how it scales and decodes), the data sheet (timing, registers, limits),
and, where the data sheet is silent, published measurements of genuine parts (named below).

## What was found and fixed in the simulator

| # | Where | What was wrong | Now |
|---|---|---|---|
| 1 | Core, all boards | Timers of the parts (a sensor's conversion, power-up time, a remote's frame...) were counted in CPU cycles at the clock of the moment they started. A program that switches 8 MHz to 72 MHz right after reset made them run 9 times too fast. The HX711's first reading came 44 ms after power-up instead of 400 ms. The simulator's clock (`simNow`) also counted the first 10 ms block at the old speed. | When the CPU clock changes, the parts' own timers keep their real time and the time line is re-anchored at that cycle (`T.schedRT`, `T.clkCheck`, `HOST.clock`). |
| 2 | MAX31865 | The settling rule after switching VBIAS on was 10.5 ms. Adafruit's library waits the data sheet's 10 ms, so **every library reading was 3 % low: 16.5 °C instead of 25 °C**. | The wait comes from data sheet note 4: 10.5 time constants of the input filter (430 ohm x 100 nF on the PT100 board = 0.45 ms). Started too early, the reading is low by the filter's average charge, not a fixed 3 %. |
| 3 | MAX31856 | The 1SHOT bit cleared the moment it was written. Adafruit's library polls that bit, so it read the registers at once: **0.00 °C on the first read**, then always the reading before. | 1SHOT stays 1 until the conversion is done (143 ms at 60 Hz, data sheet CR0 bit 6). A one-shot read now takes 151 ms and gives 100.00 °C. |
| 4 | DHT11 / DHT22 | A read returned the temperature of that moment. The DHT22 accepted reads 1 s after power-up. Reading too often gave no note. | Data sheets (Aosong DHT11 and AM2302): a read returns the measurement taken after the previous read, so a change shows one read later. DHT22 power-up time 2 s. A note when reads come closer than 1 s (DHT11) / 2 s (DHT22). |
| 5 | DS18B20 | Scratchpad byte 6 was always 0Ch. A conversion without the strong pull-up (parasite power) read +85 °C. | Byte 6 is 0Ch after power-up and after a failed conversion, else 10h minus the low 4 bits of the temperature; a failed conversion reads 07FFh (127.94 °C). This is how genuine Maxim parts behave (C. Petrich's study of DS18B20 parts) and what DallasTemperature checks to report "power-on reset" and "insufficient power". |
| 6 | HX711 | The power-down note told the user to keep SCK pulses short, even when the program called `power_down()` on purpose. | The note says this is how a power-down is asked for, and gives the advice only for the case it was not meant. |
| 7 | RC522 | The "MFCrypto1On still set" note said "from an earlier card"; it also happens when the same card fell back to IDLE after a NAK. | Wording covers both. |

Tests that changed with these fixes: `e2e_pin_sensors` (the DHT11 example shows a new temperature one read later), `e2e_parts3` (the MAX31865
settle check now uses a 1-shot in the same write as VBIAS), `e2e_parts2` (comment only: the parasite program reads before the conversion ends),
`t_equiv` (the Arduino programs are left out: they need the new Blue Pill clock and the DWT counter, which the frozen old chip lacks).

## Results, sensor by sensor (all pass now)

**DHT11 + DHT22** (Adafruit DHT): right readings (24 °C 50 %, 21.7 °C 63.4 %, -12.3 °C with the sign bit); a change shows one read later.
- DHT22 code on a DHT11: its 1.1 ms start is too short, no answer, NaN, the part says why.
- DHT11 code on a DHT22: it answers, and the bytes decoded the DHT11 way give -0.1 °C and 14.2 %, exactly as the library computes them.
- Wrong pin: NaN.
- Read right after power-up: NaN from both, with a note.
- Forced reads every 300 ms: the parts answer with the previous measurement and give a note.
- `begin()` left out: NaN before 2 s; after that the library's pull time is 0, so it times the bits one pulse early. The checksum still matches by chance, giving believable wrong numbers: 12.0 °C 25 %, 10.8 °C 31.7 %. The same happens on a board.
- Module pull-up off: still works (the library uses INPUT_PULLUP).
- No VCC: NaN.

**HC-SR04** (gamegine HCSR04): 100, 10, 2, 250 and 395 cm read 0.87 % short (99.1 cm at 100 cm). This is the library's own constant: it uses 58.82 µs/cm (340 m/s), and the part uses 343 m/s.
- 450 cm: 0, because the 38 ms "no echo" pulse is longer than the library waits.
- A new TRIG while that echo is still running: ignored, with a note.
- A 3 µs TRIG: no reading, with a note.
- TRIG and ECHO swapped: 0.
- ECHO on PA1: works, with a board warning (5 V on a pin that is not 5 V tolerant).
- HC-SR04 on 3.3 V: 0. The HC-SR04P on 3.3 V works.

**DS18B20 x 2** (OneWire + DallasTemperature): both probes found, family 28h, good CRC; 23.4375 and -10.0625 °C exact.
- Conversion times as the library polls them: 752 / 96 / 189 / 377 ms for 12 / 9 / 10 / 11 bits.
- Low bits dropped at lower resolutions.
- Read without a conversion: the probe sends 85 °C and the library turns it into -127 (it knows the power-up pattern).
- Write Scratchpad with the bytes in the wrong order: 11 bits instead of 9, and the alarm flag is set.
- No pull-up: no probes, -127, with a note.
- Parasite power: works with the library's strong pull-up. Without it (own code): 07FFh, -127, with a note.

**HX711** (bogde HX711):
- First reading 400 ms after power-up.
- tare: 0 g. 10 kg on the 50 kg cell: 10.000 kg.
- `set_gain(64)` only changes the read after the next one, which is a common mistake. The gain-64 value comes 400 ms later.
- `power_down()` and `power_up()`: no data while down, then 400 ms.
- An 80 µs SCK pulse: the chip powers down, with a note.
- Clocking again right after a reading: FFFFFFh, with a note (50 pulses).

**IR receiver + NEC remote** (IRremote's TinyIRReceiver):
- Key 5 (1Ch), "+" held (one frame, then three repeats every 108 ms), and EQ from address 5Ah: all decoded right, on 3.3 V and on 5 V.
- Wrong pin: nothing.
- Interrupts off for 3 ms at a time: frames lost.

**RC522** (miguelbalboa MFRC522):
- Version 92h. Card UID 93 4E 1B A6, SAK 08h.
- Key A FF..FF: block 4 read, written and read back ("PinForge test 01").
- Block 0 write: NAK. HLTA: no answer to REQA after it.
- READ without authentication: NAK. Wrong key: STATUS_TIMEOUT.
- The key tag: C2 7D 45 0E.
- RST pin wrong: no answer, with a note. Antenna off: no card. TReloadReg 0: no card.
- SPI mode 1: wrong version, with a note.
- 5 V on VCC: destroyed, with a note.

**MAX31865 + PT100** (Adafruit MAX31865):
- 25 °C gives code 8362 and 24.99 °C; -50 °C gives -49.99 °C. `readRTD()` takes 75 ms.
- 2-wire setting on the 3-wire probe: +0.5 °C (the leads are not cancelled), with a note.
- Probe open: 7FFFh and fault 80h. After `clearFault()` the next fault check finds the open probe again (20h).
- 1-shot together with VBIAS: reads a little low (8355), with a note.
- SPI mode 0: a note.

**MAX31856 + type K** (Adafruit MAX31856):
- 100.00 °C, cold junction 25.00 °C. A one-shot read takes 151 ms.
- Open probe: fault bit 0.
- Type J set for a K probe: 83.46 °C (the K voltage linearized as J).
- Continuous mode read at once: 0.00, then 100.00.
- 16-sample averaging: the conversion takes 643 ms, so the library times out (250 ms) and returns NaN.

## Assumptions to keep in mind

- MAX31865: the PT100 board's filter is taken as 100 nF across the RTD inputs (the data sheet's application circuit for a 100 ohm RTD;
  10 nF with a 4.3 k reference). If a board uses another value, only the settling time changes.
- DS18B20: byte 6 and the 07FFh failure follow genuine Maxim parts. Many clone probes behave differently; the data sheet only calls
  byte 6 "reserved".
- DHT11: the start signal is accepted from 15 ms (the data sheet asks for 18 ms; real parts accept a little less).
- Our small Arduino core is not STM32duino. `pulseIn` here counts CPU cycles, so it works with interrupts off (the HC-SR04 library turns
  them off). `delay()` sleeps between ticks to make the tests faster, and the timing is the same.

## Not done yet

- The other 14 sensors of group 1, and groups 2-4.
- These checks run on the Blue Pill only. The parts' models are shared by all three boards, and fix 1 was made for all three chips.
