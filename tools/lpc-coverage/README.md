# LPC1768 register coverage

Lists every register of the LPC1768 (from NXP's CMSIS header, so nothing is left out by hand) and checks each one against the simulator:
handled or not, and used by any test firmware, the board check or an example. Output: `docs/lpc1768-coverage.md`.

    python3 tools/lpc-coverage/extract.py /home/claude/scottellis/lpc17xx.cmsis.driver.library > /tmp/regs.json
    node tools/build.js && node tools/lpc-coverage/coverage.js /tmp/regs.json

Needs arm-none-eabi-gcc and `pip install pyelftools`. extract.py compiles `types.c` with debug info and reads the struct layouts back from it,
so unions (RBR / THR / DLL) and arrays (MR0-3, IP[35]) come out at the offsets the compiler uses. coverage.js asks the model at each address:
a written value that reads back, or an offset the model's source compares against (exact or in a small range). That is a heuristic, so the
report lists the registers checked by hand separately. "Modelled" means handled, not proven right: proof is the board (BOARD_CHECKLIST.md).

To count another build (for example the last pushed version), point PF_HTML at its built page; it then prints the table only:

    PF_HTML=/path/to/other/public/simulator/index.html node tools/lpc-coverage/coverage.js /tmp/regs.json

History: the version pushed as 327fc3d (live on 12 Dec 2026) handled 435 of the 905 registers (the scan says 565, but 130 of the GPIO
byte / halfword views were broken there: measured directly, 45 of 175 worked). On 12 Dec 2026: 601 (RTC 31, watchdog 5, GPIO views 130).
On 13 Dec 2026: 654 (Cortex-M3 core 27: fault status / address registers, ID registers, ICSR, VTOR, AIRCR, SCR, CCR, SHCSR, STIR, ICTR, IABR;
legacy SPI 5 and RIT 4; UART FIFOLVL 4, UART1 MSR / RS485CTRL / ADRMATCH / RS485DLY, I2C data buffers 3, I2CPADCFG, CANSLEEPCLR, CANWAKEFLAGS,
IRCTRIM, USBIntSt, CLKOUTCFG). The other 251 belong to CAN, I2S, motor-control PWM, QEI, Ethernet and USB, which have no model.

