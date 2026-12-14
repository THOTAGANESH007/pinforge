# STM32F103 (Blue Pill) register coverage

Checks every register and every bit of the Blue Pill model against the reference manual, the way `tools/lpc-coverage` does it for the
LPC1768, and writes `docs/bluepill-coverage.md`.

* `extract.py` reads the register list (instances, offsets, sizes, bit fields) from ST's CMSIS header `stm32f103xb.h`
  (github.com/STMicroelectronics/cmsis_device_f1, with ARM's CMSIS core headers next to it). The struct layouts come from the debug info of
  `types.c`, so arrays and gaps are laid out by the compiler.
* `rmparse.py` reads RM0008 (Rev 21, as text: `pdftotext -layout RM0008.pdf rm.txt`): every register section, its offset, its reset value
  (with the bits the manual calls undefined) and the access type of every bit, taken from the register diagram by column (rw, r, w, rc_w0,
  rc_w1 ...); a bit the text calls reserved is reserved.
* `coverage.js` asks the simulator, on a fresh chip with every clock on: is the reset value right, does every rw bit store 0 and 1, do
  read-only bits ignore writes, can rc_w0 / rc_w1 flags not be set by software, do reserved and write-only bits read 0. RM0008 covers the
  whole F10x family: bits of peripherals this part does not have (TIM8RST, EXTI line 19 ...) are taken from ST's header as reserved. A few
  bits whose behaviour a write / read test cannot show are listed in `HAND` with the reason. `functional.md` (appended to the report) says,
  block by block, what the bits do in the model and what is not modelled.

```
python3 tools/f1-coverage/extract.py <folder with stm32f103xb.h and the CMSIS core headers> > /tmp/f1regs.json
python3 tools/f1-coverage/rmparse.py rm.txt > /tmp/rm.json
node tools/build.js && node tools/f1-coverage/coverage.js /tmp/f1regs.json /tmp/rm.json
```

Needs arm-none-eabi-gcc and `pip install pyelftools`. The documents are not in the repository (vendor sites are blocked from the
sandbox): ST's header comes from `raw.githubusercontent.com/STMicroelectronics/cmsis_device_f1/master/Include/stm32f103xb.h`, the CMSIS
core headers from `raw.githubusercontent.com/ARM-software/CMSIS_5/develop/CMSIS/Core/Include/`, RM0008 Rev 21 from a GitHub copy (git LFS:
`media.githubusercontent.com/media/HoaLu-NinhBinh-Citizens/C_Programming/HEAD/Referemce/ST/RM0008.pdf`) and the STM32F103x8 data sheet
DS5319 Rev 17 from `media.githubusercontent.com/media/PacktPublishing/Practical-Hardware-Pentesting/HEAD/bluepill/datasheets/stm32f103c8.pdf`.

History: before 13 Dec 2026 (git 6190080) 56 of the 166 modelled registers matched RM0008 bit by bit, 69 had issues (and RCC, AFIO, EXTI,
TIM and ADC did much less than their bits promise). After step 1 (13 Dec 2026): 221 registers modelled, 175 match, the rest are data
registers checked by the firmware tests; only RCC_BDCR is left (backup domain, step 2).
